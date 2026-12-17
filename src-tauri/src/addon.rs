// Installs the bundled Thunderbird add-on (Project Manager .xpi) into a Thunderbird profile.
// Thunderbird picks up <profile>/extensions/<add-on id>.xpi on its next start and asks the user to enable it.
// Vibecoded by Martin Lukacin
use crate::App;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

const XPI: &[u8] = include_bytes!("../resources/project-manager.xpi");
const VERSION: &str = include_str!("../resources/addon-version.txt");
const ID: &str = "project-sorter@local";

/// folders where Thunderbird keeps profiles.ini (Windows, Linux incl. snap/flatpak, macOS)
fn roots(app: &tauri::AppHandle) -> Vec<PathBuf> {
    let mut v = vec![];
    if let Ok(d) = app.path().data_dir() {
        v.push(d.join("Thunderbird")); // Windows: %APPDATA%\Thunderbird
    }
    if let Ok(h) = app.path().home_dir() {
        v.push(h.join(".thunderbird"));
        v.push(h.join("snap/thunderbird/common/.thunderbird"));
        v.push(h.join(".var/app/org.mozilla.Thunderbird/.thunderbird"));
        v.push(h.join("Library/Thunderbird"));
    }
    v.into_iter().filter(|p| p.join("profiles.ini").exists()).collect()
}

fn installed_version(profile: &Path) -> (String, bool) {
    let v: Value = fs::read_to_string(profile.join("extensions.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    if let Some(a) = v["addons"].as_array().and_then(|a| a.iter().find(|x| x["id"] == ID)) {
        return (a["version"].as_str().unwrap_or("").to_string(), a["active"].as_bool().unwrap_or(false));
    }
    (if profile.join("extensions").join(format!("{ID}.xpi")).exists() { "?".into() } else { String::new() }, false)
}

fn profiles(app: &tauri::AppHandle) -> Vec<Value> {
    let mut out = vec![];
    for root in roots(app) {
        let ini = fs::read_to_string(root.join("profiles.ini")).unwrap_or_default();
        let mut install_default = String::new();
        let mut sections: Vec<Vec<(String, String)>> = vec![];
        let mut kind = String::new();
        for line in ini.lines().map(str::trim) {
            if line.starts_with('[') {
                kind = line.to_string();
                if kind.starts_with("[Profile") {
                    sections.push(vec![]);
                }
            } else if let Some((k, v)) = line.split_once('=') {
                if kind.starts_with("[Install") && k == "Default" {
                    install_default = v.to_string();
                } else if kind.starts_with("[Profile") {
                    if let Some(s) = sections.last_mut() {
                        s.push((k.to_string(), v.to_string()));
                    }
                }
            }
        }
        for s in sections {
            let get = |k: &str| s.iter().find(|x| x.0 == k).map(|x| x.1.clone()).unwrap_or_default();
            let rel = get("IsRelative") != "0";
            let p = get("Path");
            if p.is_empty() {
                continue;
            }
            let path = if rel { root.join(&p) } else { PathBuf::from(&p) };
            if !path.exists() {
                continue;
            }
            let (ver, active) = installed_version(&path);
            let running = path.join("parent.lock").exists() || path.join("lock").symlink_metadata().is_ok();
            out.push(json!({
                "name": get("Name"), "path": path.to_string_lossy(), "default": (!install_default.is_empty() && install_default == p) || (install_default.is_empty() && get("Default") == "1"),
                "installed": ver, "active": active, "running": running,
            }));
        }
    }
    out
}

#[tauri::command]
pub fn addon_info(app: State<Arc<App>>) -> Value {
    json!({ "id": ID, "bundled": VERSION.trim(), "profiles": profiles(&app.handle) })
}

#[tauri::command]
pub fn addon_install(app: State<Arc<App>>, path: String) -> Result<Value, String> {
    // only into a profile that Thunderbird itself lists
    if !profiles(&app.handle).iter().any(|p| p["path"].as_str() == Some(path.as_str())) {
        return Err("unknown profile".into());
    }
    let dir = Path::new(&path).join("extensions");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(dir.join(format!("{ID}.xpi")), XPI).map_err(|e| e.to_string())?;
    Ok(addon_info(app))
}

#[tauri::command]
pub async fn addon_save(app: tauri::AppHandle) -> Result<String, String> {
    let mut d = app.dialog().file().add_filter("Thunderbird add-on", &["xpi"]).set_file_name(format!("project-manager-{}.xpi", VERSION.trim()));
    if let Ok(dir) = app.path().download_dir() {
        d = d.set_directory(dir);
    }
    let Some(p) = d.blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(String::new()) };
    fs::write(&p, XPI).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}
