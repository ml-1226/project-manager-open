// File helpers for modules: multi-select, file info, folder sweep, show in Explorer. Read-only on the user's files.
// Vibecoded by Martin Lukacin
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn mtime(m: &fs::Metadata) -> u64 {
    m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}

#[tauri::command]
pub async fn pick_files(app: tauri::AppHandle, def: Option<String>) -> Vec<String> {
    let mut d = app.dialog().file();
    if let Some(p) = def.filter(|p| !p.is_empty() && Path::new(p).exists()) {
        d = d.set_directory(p);
    }
    d.blocking_pick_files()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|f| f.into_path().ok())
        .map(|p| p.to_string_lossy().to_string())
        .collect()
}

/// size / modified / exists for a list of paths (dashboard)
#[tauri::command(async)]
pub fn file_stats(paths: Vec<String>) -> Vec<Value> {
    paths
        .into_iter()
        .take(5000)
        .map(|p| match fs::metadata(&p) {
            Ok(m) => json!({"path": p, "exists": true, "size": m.len(), "modified": mtime(&m), "dir": m.is_dir()}),
            Err(_) => json!({"path": p, "exists": false}),
        })
        .collect()
}

/// recursive list of files in a folder (max depth 6, max 20 000 files), optional extension filter
#[tauri::command]
pub async fn scan_folder(path: String, exts: Option<Vec<String>>) -> Result<Value, String> {
    let root = PathBuf::from(&path);
    if !root.is_dir() {
        return Err("not a folder".into());
    }
    let exts: Vec<String> = exts.unwrap_or_default().into_iter().map(|e| e.to_lowercase()).collect();
    let mut out = vec![];
    let mut stack = vec![(root.clone(), 0usize)];
    let mut truncated = false;
    while let Some((dir, depth)) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            let Ok(ft) = e.file_type() else { continue };
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || name.starts_with("~$") {
                continue;
            }
            if ft.is_dir() {
                if depth < 6 {
                    stack.push((p, depth + 1));
                }
                continue;
            }
            let ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
            if !exts.is_empty() && !exts.contains(&ext) {
                continue;
            }
            let m = e.metadata().ok();
            out.push(json!({
                "path": p.to_string_lossy(), "name": name, "ext": ext,
                "rel": p.strip_prefix(&root).map(|r| r.to_string_lossy().to_string()).unwrap_or_default(),
                "size": m.as_ref().map(|m| m.len()).unwrap_or(0), "modified": m.as_ref().map(mtime).unwrap_or(0),
            }));
            if out.len() >= 20000 {
                truncated = true;
                break;
            }
        }
        if truncated {
            break;
        }
    }
    Ok(json!({"files": out, "truncated": truncated}))
}

/// open Explorer with the file selected
#[tauri::command]
pub fn reveal_path(app: tauri::AppHandle, p: String) -> Result<(), String> {
    app.opener().reveal_item_in_dir(&p).map_err(|e| e.to_string())
}

/// text formats modules may export/import via dialogs
const TEXT_EXTS: [&str; 8] = ["json", "csv", "txt", "py", "svg", "html", "ics", "md"];
const BIN_EXTS: [&str; 6] = ["docx", "zip", "pdf", "png", "xlsx", "xlsm"];

/// save dialog → write binary data given as base64 (Word reports, archives). Returns the path, "" when cancelled.
#[tauri::command]
pub async fn save_b64(app: tauri::AppHandle, name: String, ext: String, b64: String, path: Option<String>) -> Result<String, String> {
    use base64::Engine;
    let ext = ext.to_lowercase();
    if !BIN_EXTS.contains(&ext.as_str()) { return Err("ext".into()); }
    let data = base64::engine::general_purpose::STANDARD.decode(b64.trim()).map_err(|e| e.to_string())?;
    if data.len() > 200 * 1024 * 1024 { return Err("too large".into()); }
    let p = match path.filter(|p| !p.trim().is_empty()) {
        Some(p) => PathBuf::from(p),
        None => {
            let safe: String = name.chars().map(|c| if r#"/:*?"<>|"#.contains(c) { '_' } else { c }).collect();
            let mut d = app.dialog().file().add_filter(ext.to_uppercase(), &[ext.as_str()]).set_file_name(format!("{safe}.{ext}"));
            if let Ok(dir) = tauri::Manager::path(&app).document_dir() { d = d.set_directory(dir); }
            let Some(p) = d.blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(String::new()) };
            p
        }
    };
    fs::write(&p, data).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// PDF (base64) → private scratch folder → the system PDF viewer, which has the print dialog ("Print" in the export window).
/// The file is swept with the other scratch files on the next start. Returns the path.
#[tauri::command]
pub async fn print_pdf(app: tauri::AppHandle, name: String, b64: String) -> Result<String, String> {
    use base64::Engine;
    let data = base64::engine::general_purpose::STANDARD.decode(b64.trim()).map_err(|e| e.to_string())?;
    if data.len() > 200 * 1024 * 1024 { return Err("too large".into()); }
    if !data.starts_with(b"%PDF-") { return Err("not a PDF".into()); }
    let safe: String = name.chars().map(|c| if c.is_control() || r#"\/:*?"<>|"#.contains(c) { '_' } else { c }).take(80).collect();
    let safe = if safe.trim().is_empty() { "print".to_string() } else { safe.trim().to_string() };
    // a new name every time: a viewer that still has the previous print open would block the overwrite
    let stamp = std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let p = crate::tmpdir::sub("print").join(format!("{safe}_{stamp}.pdf"));
    fs::write(&p, data).map_err(|e| e.to_string())?;
    app.opener().open_path(p.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// save dialog → write UTF-8 text (exports). Returns the path, or "" when cancelled.
#[tauri::command]
pub async fn save_text(app: tauri::AppHandle, name: String, ext: String, content: String, path: Option<String>) -> Result<String, String> {
    let ext = ext.to_lowercase();
    if !TEXT_EXTS.contains(&ext.as_str()) { return Err("ext".into()); }
    if content.len() > 20 * 1024 * 1024 { return Err("too large".into()); }
    // path chosen in the app's own file picker, or the Windows save dialog
    let p = match path.filter(|p| !p.trim().is_empty()) {
        Some(p) => PathBuf::from(p),
        None => {
            let safe: String = name.chars().map(|c| if r#"\/:*?"<>|"#.contains(c) { '_' } else { c }).collect();
            let mut d = app.dialog().file().add_filter(ext.to_uppercase(), &[ext.as_str()]).set_file_name(format!("{safe}.{ext}"));
            if let Ok(dir) = tauri::Manager::path(&app).document_dir() { d = d.set_directory(dir); }
            let Some(p) = d.blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(String::new()) };
            p
        }
    };
    // CSV gets a BOM so Excel reads diacritics correctly
    let data = if ext == "csv" { format!("\u{feff}{content}") } else { content };
    fs::write(&p, data).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// open dialog → read UTF-8 text (imports). null when cancelled.
#[tauri::command]
pub async fn open_text(app: tauri::AppHandle, exts: Vec<String>) -> Result<Option<Value>, String> {
    let exts: Vec<String> = exts.into_iter().map(|e| e.to_lowercase()).filter(|e| TEXT_EXTS.contains(&e.as_str())).collect();
    if exts.is_empty() { return Err("ext".into()); }
    let refs: Vec<&str> = exts.iter().map(|s| s.as_str()).collect();
    let Some(p) = app.dialog().file().add_filter(exts.join(", ").to_uppercase(), &refs).blocking_pick_file().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    if fs::metadata(&p).map(|m| m.len()).unwrap_or(0) > 20 * 1024 * 1024 { return Err("too large".into()); }
    let bytes = fs::read(&p).map_err(|e| e.to_string())?;
    // UTF-8 (with/without BOM); fall back to Windows-1250-ish lossy decode
    let text = String::from_utf8(bytes.clone()).unwrap_or_else(|_| String::from_utf8_lossy(&bytes).to_string());
    Ok(Some(json!({"path": p.to_string_lossy(), "name": p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), "text": text.trim_start_matches('\u{feff}')})))
}

/// write bytes as `dir/name`; an existing file is never overwritten ("name (2).ext" …). Returns the full path.
pub fn write_unique(dir: &str, name: &str, data: &[u8]) -> Result<String, String> {
    let d = Path::new(dir);
    if dir.is_empty() || !d.is_dir() {
        return Err("folder not found".into());
    }
    let clean: String = name.chars().map(|c| if r#"\/:*?"<>|"#.contains(c) || c.is_control() { '_' } else { c }).collect();
    let clean = clean.trim().trim_end_matches(['.', ' ']).to_string();
    let clean: String = if clean.is_empty() || clean.chars().all(|c| c == '.') { "attachment".to_string() } else { clean.chars().take(150).collect() };
    let (stem, ext) = match clean.rfind('.') {
        Some(i) if i > 0 => (clean[..i].to_string(), clean[i..].to_string()),
        _ => (clean.clone(), String::new()),
    };
    // create_new: never overwrite, even when two attachments with the same name arrive at once
    for k in 1..1000 {
        let p: PathBuf = if k == 1 { d.join(&clean) } else { d.join(format!("{stem} ({k}){ext}")) };
        match fs::OpenOptions::new().write(true).create_new(true).open(&p) {
            Ok(mut f) => {
                use std::io::Write;
                f.write_all(data).map_err(|e| e.to_string())?;
                return Ok(p.to_string_lossy().to_string());
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("too many files with the same name".into())
}

/// image file → data URL (for previews of script outputs); png / jpg / svg / gif, max 25 MB
#[tauri::command]
pub async fn image_data_url(path: String) -> Result<String, String> {
    use base64::Engine;
    let p = PathBuf::from(&path);
    let ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        _ => return Err("not an image".into()),
    };
    let m = fs::metadata(&p).map_err(|e| e.to_string())?;
    if m.len() > 25 * 1024 * 1024 {
        return Err("too large".into());
    }
    let b = fs::read(&p).map_err(|e| e.to_string())?;
    Ok(format!("data:{};base64,{}", mime, base64::engine::general_purpose::STANDARD.encode(b)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn write_unique_never_overwrites_and_cleans_names() {
        let d = std::env::temp_dir().join(format!("pm-files-{}-{}", std::process::id(), crate::store::rnd()));
        fs::create_dir_all(&d).unwrap();
        let dir = d.to_string_lossy().to_string();
        let a = write_unique(&dir, "report.pdf", b"1").unwrap();
        let b = write_unique(&dir, "report.pdf", b"2").unwrap();
        assert!(a.ends_with("report.pdf") && b.ends_with("report (2).pdf"));
        assert_eq!(fs::read(&a).unwrap(), b"1");
        // path separators and dots-only names cannot escape or collide with "." / ".."
        let c = write_unique(&dir, "..\\..\\evil.txt", b"x").unwrap();
        assert!(Path::new(&c).starts_with(&d));
        let e = write_unique(&dir, "..", b"x").unwrap();
        assert!(e.ends_with("attachment"));
        assert!(write_unique("", "x", b"").is_err());
        let _ = fs::remove_dir_all(d);
    }
}
