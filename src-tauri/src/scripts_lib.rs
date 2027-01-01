// Script library: built-in scripts (embedded in the exe), the user's library (<data>/scripts/library),
// the "scripts" folder next to the exe and any extra folders from Settings – scanned for *.py.
// A file in the user's library with the name of a built-in replaces it (edited built-in, "reset" deletes it).
// Vibecoded by Martin Lukacin
use crate::S;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

// The public edition ships no built-in scripts: load your own (library folder / extra folders in Settings → Python).
const BUILTIN: &[(&str, &str)] = &[];

fn lib_dir(app: &S) -> PathBuf {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).dir.join("scripts").join("library")
}
fn mtime(p: &Path) -> u64 {
    fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}
fn scan(dir: &Path, source: &str, out: &mut Vec<Value>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    let mut files: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.is_file() && p.extension().map(|x| x.eq_ignore_ascii_case("py")).unwrap_or(false)).collect();
    files.sort();
    for p in files.into_iter().take(500) {
        let name = p.file_name().unwrap().to_string_lossy().to_string();
        if name.starts_with('_') || name == "pm_pf_run.py" {
            continue;
        }
        let Ok(content) = fs::read_to_string(&p) else { continue };
        if content.len() > 2_000_000 {
            continue;
        }
        out.push(json!({"file": name, "path": p.to_string_lossy(), "source": source, "dir": dir.to_string_lossy(), "content": content, "modified": mtime(&p)}));
    }
}
fn safe_name(n: &str) -> Result<String, String> {
    let n = n.trim();
    let base: String = n.chars().map(|c| if r#"<>:"/\|?*"#.contains(c) || c.is_control() { '_' } else { c }).collect();
    let base = base.trim_matches(|c| c == '.' || c == ' ').to_string();
    if base.is_empty() {
        return Err("empty name".into());
    }
    Ok(if base.to_lowercase().ends_with(".py") { base } else { format!("{base}.py") })
}

/// every script: built-in, library (user), package (exe folder) and extra folders
#[tauri::command(async)]
pub fn script_lib_list(app: S, folders: Vec<String>) -> Value {
    let mut out = vec![];
    for (f, c) in BUILTIN {
        out.push(json!({"file": f, "path": "", "source": "builtin", "content": c, "modified": 0}));
    }
    let lib = lib_dir(&app);
    let _ = fs::create_dir_all(&lib);
    scan(&lib, "library", &mut out);
    if let Some(d) = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join("scripts"))) {
        scan(&d, "package", &mut out);
    }
    for f in folders.iter().filter(|f| !f.trim().is_empty()).take(20) {
        let p = PathBuf::from(f.trim());
        if p != lib {
            scan(&p, "folder", &mut out);
        }
    }
    json!({"library": lib.to_string_lossy(), "scripts": out})
}

/// save into the user's library (new script, edited built-in, imported file); returns the path
#[tauri::command(async)]
pub fn script_lib_save(app: S, file: String, content: String, overwrite: Option<bool>) -> Result<String, String> {
    let dir = lib_dir(&app);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = safe_name(&file)?;
    let mut p = dir.join(&name);
    if p.exists() && !overwrite.unwrap_or(false) {
        let stem = name.trim_end_matches(".py").to_string();
        let mut i = 2;
        while p.exists() {
            p = dir.join(format!("{stem} ({i}).py"));
            i += 1;
        }
    }
    let tmp = p.with_extension("py.tmp");
    fs::write(&tmp, content.as_bytes()).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &p).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// write back to a script file in a scanned folder (only *.py, only an existing file)
#[tauri::command(async)]
pub fn script_file_write(path: String, content: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.is_file() || !p.extension().map(|x| x.eq_ignore_ascii_case("py")).unwrap_or(false) {
        return Err("not a .py file".into());
    }
    fs::write(&p, content.as_bytes()).map_err(|e| e.to_string())
}

/// delete from the user's library only
#[tauri::command(async)]
pub fn script_lib_delete(app: S, file: String) -> Result<(), String> {
    let p = lib_dir(&app).join(safe_name(&file)?);
    if p.is_file() {
        fs::remove_file(&p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// rename a script in the user's library (fails if the new name exists); returns the new path
#[tauri::command(async)]
pub fn script_lib_rename(app: S, from: String, to: String) -> Result<String, String> {
    let dir = lib_dir(&app);
    let a = dir.join(safe_name(&from)?);
    let b = dir.join(safe_name(&to)?);
    if !a.is_file() {
        return Err("not in the library".into());
    }
    if b.exists() && b != a {
        return Err("a script with this name already exists".into());
    }
    fs::rename(&a, &b).map_err(|e| e.to_string())?;
    Ok(b.to_string_lossy().to_string())
}
