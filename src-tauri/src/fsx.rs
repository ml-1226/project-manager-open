// File manager backend (module "files"): list a folder, places (drives, known folders), new folder, rename,
// copy / move (paste), delete to the Recycle Bin (+ restore = Undo), small text preview.
// Every change is started by the user in the UI; nothing is ever deleted permanently.
// Vibecoded by Martin Lukacin
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::Manager;

const MAX_ENTRIES: usize = 20_000;

fn mtime(m: &fs::Metadata) -> u64 {
    m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// hidden / system files (Windows attributes; dot files elsewhere)
fn is_hidden(name: &str, m: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        let _ = name;
        m.file_attributes() & (0x2 | 0x4) != 0
    }
    #[cfg(not(windows))]
    {
        let _ = m;
        name.starts_with('.')
    }
}

fn entry(p: &Path, m: &fs::Metadata, hidden: bool) -> Value {
    let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| p.to_string_lossy().to_string());
    let dir = m.is_dir();
    let ext = if dir { String::new() } else { p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default() };
    json!({ "name": name, "path": p.to_string_lossy(), "dir": dir, "ext": ext, "size": if dir { 0 } else { m.len() }, "modified": mtime(m), "hidden": hidden })
}

/// one folder: its entries (folders and files), parent, truncated flag
#[tauri::command]
pub async fn fs_list(path: String, hidden: Option<bool>) -> Result<Value, String> {
    let p = PathBuf::from(path.trim());
    if !p.is_dir() {
        return Err("folder not found".into());
    }
    let show_hidden = hidden.unwrap_or(false);
    let mut out = vec![];
    let mut truncated = false;
    for e in fs::read_dir(&p).map_err(|e| e.to_string())?.flatten() {
        let ep = e.path();
        // follow links / junctions for the type and size; fall back to the link itself
        let Ok(m) = fs::metadata(&ep).or_else(|_| e.metadata()) else { continue };
        let name = e.file_name().to_string_lossy().to_string();
        let h = is_hidden(&name, &m);
        if h && !show_hidden {
            continue;
        }
        out.push(entry(&ep, &m, h));
        if out.len() >= MAX_ENTRIES {
            truncated = true;
            break;
        }
    }
    let parent = p.parent().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    Ok(json!({ "path": p.to_string_lossy(), "parent": parent, "entries": out, "truncated": truncated }))
}

/// places for the side bar: drives + the user's known folders
#[tauri::command(async)]
pub fn fs_places(app: tauri::AppHandle) -> Value {
    let pr = app.path();
    let known = [
        ("home", pr.home_dir().ok()),
        ("desktop", pr.desktop_dir().ok()),
        ("documents", pr.document_dir().ok()),
        ("downloads", pr.download_dir().ok()),
    ];
    let known: Vec<Value> = known.into_iter().filter_map(|(k, p)| p.filter(|p| p.is_dir()).map(|p| json!({ "id": k, "path": p.to_string_lossy() }))).collect();
    let mut drives = vec![];
    if cfg!(windows) {
        for c in b'A'..=b'Z' {
            let root = format!("{}:\\", c as char);
            if Path::new(&root).is_dir() {
                drives.push(json!({ "id": root.clone(), "path": root }));
            }
        }
    } else {
        drives.push(json!({ "id": "/", "path": "/" }));
    }
    json!({ "known": known, "drives": drives })
}

fn clean_name(name: &str) -> Result<String, String> {
    let n = name.trim();
    if n.is_empty() || n == "." || n == ".." || n.chars().any(|c| r#"\/:*?"<>|"#.contains(c) || c.is_control()) {
        return Err("invalid name".into());
    }
    Ok(n.to_string())
}

/// `dir/name`, or "name (2)", "name (3)" … when it exists
fn unique(dir: &Path, name: &str) -> PathBuf {
    let p = dir.join(name);
    if !p.exists() {
        return p;
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 && !dir.join(name).is_dir() => (name[..i].to_string(), name[i..].to_string()),
        _ => (name.to_string(), String::new()),
    };
    for k in 2..10_000 {
        let q = dir.join(format!("{stem} ({k}){ext}"));
        if !q.exists() {
            return q;
        }
    }
    p
}

#[tauri::command(async)]
pub fn fs_mkdir(dir: String, name: String) -> Result<String, String> {
    let d = PathBuf::from(&dir);
    if !d.is_dir() {
        return Err("folder not found".into());
    }
    let p = unique(&d, &clean_name(&name)?);
    fs::create_dir(&p).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// Create a folder tree under an existing `base` (project template: project folder + sub-folders). Idempotent: folders that exist stay
/// untouched. Every path is relative, with "/" or "\\" between valid names – no "..", no drive, nothing outside `base`. Returns the folders created (with `dry` = true: the ones that would be, nothing is created).
#[tauri::command(async)]
pub fn fs_ensure_dirs(base: String, rels: Vec<String>, dry: Option<bool>) -> Result<Vec<String>, String> {
    let b = PathBuf::from(&base);
    if !b.is_dir() {
        return Err("folder not found".into());
    }
    if rels.len() > 200 {
        return Err("too many folders".into());
    }
    let mut made = Vec::new();
    for r in rels {
        let mut p = b.clone();
        for part in r.split(['/', '\\']).filter(|x| !x.trim().is_empty()) {
            p.push(clean_name(part)?);
        }
        if p == b || p.is_dir() {
            continue;
        }
        if dry != Some(true) {
            fs::create_dir_all(&p).map_err(|e| e.to_string())?;
        }
        made.push(p.to_string_lossy().to_string());
    }
    Ok(made)
}

#[tauri::command(async)]
pub fn fs_rename(path: String, name: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    let parent = p.parent().ok_or("no parent")?;
    let to = parent.join(clean_name(&name)?);
    if to == p {
        return Ok(path);
    }
    // a pure case change (a.pdf → A.pdf) is allowed on Windows even though "exists" says yes
    let case_only = to.to_string_lossy().to_lowercase() == p.to_string_lossy().to_lowercase();
    if to.exists() && !case_only {
        return Err("exists".into());
    }
    fs::rename(&p, &to).map_err(|e| e.to_string())?;
    Ok(to.to_string_lossy().to_string())
}

fn copy_rec(from: &Path, to: &Path) -> std::io::Result<()> {
    if fs::metadata(from)?.is_dir() {
        fs::create_dir_all(to)?;
        for e in fs::read_dir(from)? {
            let e = e?;
            copy_rec(&e.path(), &to.join(e.file_name()))?;
        }
    } else {
        fs::copy(from, to)?;
    }
    Ok(())
}

/// paste: copy or move `paths` into `dir`. Returns [{ from, to }] (for Undo) and errors per item.
#[tauri::command]
pub async fn fs_paste(paths: Vec<String>, dir: String, mode: String) -> Result<Value, String> {
    let d = PathBuf::from(&dir);
    if !d.is_dir() {
        return Err("folder not found".into());
    }
    let mv = mode == "move";
    let mut done = vec![];
    let mut errors = vec![];
    for src in paths {
        let s = PathBuf::from(&src);
        let Some(name) = s.file_name().map(|n| n.to_string_lossy().to_string()) else { continue };
        if !s.exists() {
            errors.push(json!({ "path": src, "error": "not found" }));
            continue;
        }
        // never into itself (folder → its own subfolder)
        if d.starts_with(&s) {
            errors.push(json!({ "path": src, "error": "into itself" }));
            continue;
        }
        if mv && s.parent() == Some(d.as_path()) {
            continue; // already there
        }
        let to = unique(&d, &name);
        let r = if mv {
            fs::rename(&s, &to).or_else(|_| copy_rec(&s, &to).and_then(|_| if s.is_dir() { fs::remove_dir_all(&s) } else { fs::remove_file(&s) }))
        } else {
            copy_rec(&s, &to)
        };
        match r {
            Ok(_) => done.push(json!({ "from": src, "to": to.to_string_lossy() })),
            Err(e) => errors.push(json!({ "path": src, "error": e.to_string() })),
        }
    }
    Ok(json!({ "done": done, "errors": errors }))
}

/// delete = move to the Recycle Bin (never permanent)
#[tauri::command]
pub async fn fs_trash(paths: Vec<String>) -> Result<(), String> {
    let ps: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).filter(|p| p.exists()).collect();
    if ps.is_empty() {
        return Ok(());
    }
    trash::delete_all(&ps).map_err(|e| e.to_string())
}

/// Undo of fs_trash: restore the most recently deleted items with these original paths
#[tauri::command]
pub async fn fs_untrash(paths: Vec<String>) -> Result<usize, String> {
    #[cfg(any(windows, all(unix, not(target_os = "macos"), not(target_os = "ios"), not(target_os = "android"))))]
    {
        use trash::os_limited;
        let want: Vec<String> = paths.iter().map(|p| p.to_lowercase()).collect();
        let mut items: Vec<trash::TrashItem> = os_limited::list().map_err(|e| e.to_string())?
            .into_iter()
            .filter(|it| want.contains(&it.original_path().to_string_lossy().to_lowercase()))
            .collect();
        // newest first, one per original path
        items.sort_by(|a, b| b.time_deleted.cmp(&a.time_deleted));
        let mut seen = std::collections::HashSet::new();
        items.retain(|it| seen.insert(it.original_path().to_string_lossy().to_lowercase()));
        let n = items.len();
        if n > 0 {
            os_limited::restore_all(items).map_err(|e| e.to_string())?;
        }
        Ok(n)
    }
    #[cfg(not(any(windows, all(unix, not(target_os = "macos"), not(target_os = "ios"), not(target_os = "android")))))]
    {
        let _ = paths;
        Err("not supported".into())
    }
}

/// %VAR% in a path → its value (e.g. %OneDriveCommercial%\Standards\x.pdf), so stored paths work on every PC.
/// %APPDIR% = the folder of Project Manager.exe (documents shipped with the program in docs\)
pub fn expand(p: &str) -> String {
    let p = if p.to_ascii_uppercase().contains("%APPDIR%") {
        let dir = std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.to_string_lossy().to_string())).unwrap_or_default();
        let i = p.to_ascii_uppercase().find("%APPDIR%").unwrap_or(0);
        format!("{}{}{}", &p[..i], dir, &p[i + 8..])
    } else {
        p.to_string()
    };
    let p = p.as_str();
    let mut out = String::new();
    let mut rest = p;
    while let Some(i) = rest.find('%') {
        out.push_str(&rest[..i]);
        let after = &rest[i + 1..];
        match after.find('%') {
            Some(j) if j > 0 && after[..j].chars().all(|c| c.is_ascii_alphanumeric() || c == '_') => {
                out.push_str(&std::env::var(&after[..j]).unwrap_or_else(|_| format!("%{}%", &after[..j])));
                rest = &after[j + 1..];
            }
            _ => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

/// whole file as base64 (PDF viewer); max 80 MB. Returns { path (expanded), name, size, b64 }
#[tauri::command]
pub async fn fs_read_b64(path: String) -> Result<Value, String> {
    use base64::Engine;
    let p = PathBuf::from(expand(path.trim()));
    let m = fs::metadata(&p).map_err(|_| format!("not found: {}", p.to_string_lossy()))?;
    if m.len() > 80 * 1024 * 1024 {
        return Err("too large".into());
    }
    let b = fs::read(&p).map_err(|e| e.to_string())?;
    let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    Ok(json!({ "path": p.to_string_lossy(), "name": name, "size": m.len(), "modified": mtime(&m), "b64": base64::engine::general_purpose::STANDARD.encode(b) }))
}

/// text preview (first `max` bytes, default 64 kB) of a small text-like file
#[tauri::command]
pub async fn fs_read_text(path: String, max: Option<usize>) -> Result<Value, String> {
    use std::io::Read;
    let max = max.unwrap_or(64 * 1024).min(20 * 1024 * 1024);
    let mut f = fs::File::open(&path).map_err(|e| e.to_string())?;
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    let mut buf = vec![0u8; max.min(len as usize)];
    f.read_exact(&mut buf).map_err(|e| e.to_string())?;
    if buf.iter().take(4096).any(|&b| b == 0) {
        return Err("binary".into());
    }
    let text = String::from_utf8_lossy(&buf).to_string();
    Ok(json!({ "text": text.trim_start_matches('\u{feff}'), "truncated": (len as usize) > max, "size": len }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ensure_dirs_creates_tree_once_and_refuses_escapes() {
        let base = std::env::temp_dir().join(format!("pm-ensure-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        let b = base.to_string_lossy().to_string();
        let dry = fs_ensure_dirs(b.clone(), vec!["Proj/x".into()], Some(true)).unwrap();
        assert_eq!(dry.len(), 1);
        assert!(!base.join("Proj").exists());
        let made = fs_ensure_dirs(b.clone(), vec!["Proj".into(), "Proj/01 Inputs/Grid".into(), "Proj\\02 Model".into()], None).unwrap();
        assert_eq!(made.len(), 3);
        assert!(base.join("Proj").join("01 Inputs").join("Grid").is_dir());
        assert!(base.join("Proj").join("02 Model").is_dir());
        // second run changes nothing
        assert!(fs_ensure_dirs(b.clone(), vec!["Proj/01 Inputs/Grid".into()], None).unwrap().is_empty());
        assert!(fs_ensure_dirs(b.clone(), vec!["../evil".into()], None).is_err());
        assert!(fs_ensure_dirs(b.clone(), vec!["a/C:/b".into()], None).is_err());
        assert!(fs_ensure_dirs(format!("{b}/missing"), vec!["x".into()], None).is_err());
        let _ = fs::remove_dir_all(&base);
    }
}
