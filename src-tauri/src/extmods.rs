// External modules: folders with module.json + module.js (+ manual.md) next to the program (<app>\modules) and in the
// data folder (<data>\modules – synced with OneDrive, so a module written once is on every PC). The UI loads the code
// at start (core/extmods.js); nothing has to be built or released for a new module.
use crate::S;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

fn dirs(app: &crate::App) -> Vec<(&'static str, PathBuf)> {
    let mut v = vec![];
    if let Some(d) = std::env::current_exe().ok().and_then(|e| e.parent().map(|p| p.join("modules"))) {
        v.push(("app", d));
    }
    let data = PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone()).join("modules");
    let _ = fs::create_dir_all(&data);
    v.push(("data", data));
    v
}

fn read(p: &Path) -> Option<String> {
    fs::read_to_string(p).ok().map(|s| s.trim_start_matches('\u{feff}').to_string())
}

/// every module folder: { dir, source, manifest, code, manual, error }
#[tauri::command(async)]
pub fn modules_list(app: S) -> Value {
    let mut out = vec![];
    for (src, d) in dirs(&app) {
        let Ok(rd) = fs::read_dir(&d) else { continue };
        let mut ents: Vec<_> = rd.flatten().filter(|e| e.path().is_dir()).collect();
        ents.sort_by_key(|e| e.file_name());
        for e in ents {
            let p = e.path();
            let Some(mj) = read(&p.join("module.json")) else { continue };
            let manifest: Value = match serde_json::from_str(&mj) {
                Ok(v) => v,
                Err(err) => {
                    out.push(json!({ "dir": p.to_string_lossy(), "source": src, "error": format!("module.json: {err}") }));
                    continue;
                }
            };
            let entry = manifest["main"].as_str().unwrap_or("module.js").replace(['/', '\\'], "");
            out.push(json!({
                "dir": p.to_string_lossy(), "source": src, "manifest": manifest,
                "code": read(&p.join(&entry)), "manual": read(&p.join("manual.md")), "manualEn": read(&p.join("manual.en.md")),
            }));
        }
    }
    json!({ "dirs": dirs(&app).iter().map(|(s, d)| json!({ "source": s, "path": d.to_string_lossy() })).collect::<Vec<_>>(), "modules": out })
}

/// pmmod:// protocol – serves the files of module folders to the UI (WebView2 does not run modules from blob: URLs):
/// http://pmmod.localhost/<app|data>/<id>/<file>  (only module folders, no "..", text files)
pub fn serve(app: &crate::App, path: &str) -> (u16, &'static str, Vec<u8>) {
    let parts: Vec<&str> = path.trim_start_matches('/').splitn(3, '/').collect();
    if parts.len() != 3 || parts[2].contains("..") || parts[2].contains('\\') || !parts[1].chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        return (400, "text/plain", b"bad path".to_vec());
    }
    let Some((_, base)) = dirs(app).into_iter().find(|(s, _)| *s == parts[0]) else { return (404, "text/plain", b"no source".to_vec()) };
    let f = base.join(parts[1]).join(parts[2]);
    let mime = match f.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "md" | "txt" => "text/plain; charset=utf-8",
        _ => return (403, "text/plain", b"type".to_vec()),
    };
    match fs::read(&f) {
        Ok(b) => (200, mime, b),
        Err(_) => (404, "text/plain", b"not found".to_vec()),
    }
}

/// a new module from the template in <data>\modules\<id>
#[tauri::command]
pub fn modules_scaffold(app: S, id: String, files: Value) -> Result<String, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        return Err("id: a-z, 0-9, -".into());
    }
    let d = PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone()).join("modules").join(&id);
    if d.exists() {
        return Err("exists".into());
    }
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    for (name, text) in files.as_object().ok_or("files")? {
        if name.contains(['/', '\\']) || name.contains("..") {
            continue;
        }
        fs::write(d.join(name), text.as_str().unwrap_or("")).map_err(|e| e.to_string())?;
    }
    Ok(d.to_string_lossy().to_string())
}
