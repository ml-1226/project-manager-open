// Offline copies of ArtCraft's web editors (GridCraft = spreadsheets, WordCraft = documents; MIT / Apache-2.0), shown
// inside the app. Downloaded from their GitHub releases (checked by SHA-256), then served from disk by the pmoffice://
// protocol with a content policy that does not let them reach the network. Updates only on request; the version before
// stays on disk, so a bad release can be rolled back (they are alpha software).
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

struct Editor {
    id: &'static str,
    version: &'static str,
    mb: f64,
    sha256: &'static str,
}
const EDITORS: [Editor; 2] = [
    Editor { id: "gridcraft", version: "0.20.0", mb: 13.7, sha256: "0ae1cc078775c692fcdb1f034367024d56f41cd143d9e47086f1b63796f07e4e" },
    Editor { id: "wordcraft", version: "0.20.2", mb: 40.5, sha256: "c77ff469f15e4e998dabd7dfacd8f2b9b3cec2fdb88309b9dc3bd96dcfc6ad63" },
];

/// the content policy of every page served here: only its own files – nothing from or to the internet
pub const CSP: &str = "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; object-src 'none'; form-action 'none'";

fn editor(id: &str) -> Option<&'static Editor> {
    EDITORS.iter().find(|e| e.id == id)
}

// next to the program (a copied installation), else where office_install puts them
fn dirs(app: &AppHandle) -> Vec<PathBuf> {
    let mut v = vec![];
    if let Some(d) = std::env::current_exe().ok().and_then(|e| e.parent().map(|p| p.join("office"))) {
        v.push(d);
    }
    if let Ok(d) = app.path().app_local_data_dir() {
        v.push(d.join("office"));
    }
    v
}

fn installed(app: &AppHandle, id: &str) -> Option<PathBuf> {
    dirs(app).into_iter().map(|d| d.join(id)).find(|d| d.join("index.html").is_file())
}

// the version an installed folder holds (written on install; without the note it is the built-in one)
fn version_of(dir: &Path, e: &Editor) -> String {
    std::fs::read_to_string(dir.join("pm-version.txt")).map(|s| s.trim().to_string()).ok().filter(|v| valid_version(v)).unwrap_or_else(|| e.version.into())
}

fn valid_version(v: &str) -> bool {
    !v.is_empty() && v.len() < 20 && v.split('.').all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
}

fn newer(a: &str, b: &str) -> bool {
    let n = |v: &str| v.split('.').map(|p| p.parse::<u64>().unwrap_or(0)).collect::<Vec<_>>();
    n(a) > n(b)
}

fn previous(app: &AppHandle, id: &str) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join("office").join(format!("{id}.prev"))).filter(|d| d.join("index.html").is_file())
}

#[tauri::command]
pub fn office_status(app: AppHandle) -> Value {
    json!(EDITORS
        .iter()
        .map(|e| {
            let dir = installed(&app, e.id);
            let version = dir.as_deref().map(|d| version_of(d, e)).unwrap_or_else(|| e.version.into());
            json!({ "id": e.id, "version": version, "mb": e.mb, "installed": dir.is_some(), "previous": previous(&app, e.id).map(|d| version_of(&d, e)) })
        })
        .collect::<Vec<_>>())
}

struct Package {
    version: String,
    sha256: String,
    mb: f64,
}

// the web package of a release: "latest" or a version; GitHub's own SHA-256 of the file
fn release(e: &Editor, version: Option<&str>) -> Result<Package, String> {
    let which = version.map(|v| format!("tags/v{v}")).unwrap_or_else(|| "latest".into());
    let url = format!("https://api.github.com/repos/storytold/{}/releases/{which}", e.id);
    let r: Value = serde_json::from_str(&crate::updater::http(&url, "", "application/vnd.github+json", None)?).map_err(|x| x.to_string())?;
    let version = r["tag_name"].as_str().unwrap_or("").trim_start_matches('v').to_string();
    if !valid_version(&version) {
        return Err("no release version".into());
    }
    let name = format!("{}-web-{version}.zip", e.id);
    let a = r["assets"].as_array().and_then(|a| a.iter().find(|x| x["name"] == name.as_str())).ok_or("the release has no web package")?;
    let sha256 = a["digest"].as_str().and_then(|d| d.strip_prefix("sha256:")).filter(|d| d.len() == 64).ok_or("the release has no checksum")?.to_lowercase();
    Ok(Package { version, sha256, mb: (a["size"].as_f64().unwrap_or(0.0) / 1048576.0 * 10.0).round() / 10.0 })
}

/// newer releases of the installed editors: [{ id, version, latest, mb }]
#[tauri::command]
pub async fn office_check(app: AppHandle) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut out = vec![];
        for e in &EDITORS {
            let Some(dir) = installed(&app, e.id) else { continue };
            let version = version_of(&dir, e);
            let p = release(e, None)?;
            if newer(&p.version, &version) {
                out.push(json!({ "id": e.id, "version": version, "latest": p.version, "mb": p.mb }));
            }
        }
        Ok(json!(out))
    })
    .await
    .map_err(|x| x.to_string())?
}

/// back to the version that was installed before the last update
#[tauri::command]
pub fn office_rollback(app: AppHandle, id: String) -> Result<(), String> {
    let e = editor(&id).ok_or("unknown editor")?;
    let prev = previous(&app, e.id).ok_or("no previous version")?;
    let dest = prev.with_file_name(e.id);
    let aside = prev.with_file_name(format!("{}.old", e.id));
    let _ = std::fs::remove_dir_all(&aside);
    if dest.exists() {
        std::fs::rename(&dest, &aside).map_err(|x| x.to_string())?;
    }
    std::fs::rename(&prev, &dest).map_err(|x| x.to_string())?;
    if aside.exists() {
        std::fs::rename(&aside, &prev).map_err(|x| x.to_string())?;
    }
    Ok(())
}

fn copy_dir(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for e in std::fs::read_dir(from)? {
        let e = e?;
        let target = to.join(e.file_name());
        if e.file_type()?.is_dir() {
            copy_dir(&e.path(), &target)?;
        } else {
            std::fs::copy(e.path(), target)?;
        }
    }
    Ok(())
}

fn unpack(app: &AppHandle, e: &Editor, version: Option<String>) -> Result<(), String> {
    // the built-in version is checked against the sum in this file, any other against the release's own
    let (version, sha256) = match version.filter(|v| v != e.version) {
        Some(v) => {
            if !valid_version(&v) {
                return Err("bad version".into());
            }
            let p = release(e, Some(&v))?;
            (p.version, p.sha256)
        }
        None => (e.version.to_string(), e.sha256.to_string()),
    };
    let err = |x: std::io::Error| x.to_string();
    let tmp = crate::tmpdir::root().join(format!("office-{}", e.id));
    let _ = std::fs::remove_dir_all(&tmp);
    let files = tmp.join("x");
    std::fs::create_dir_all(&files).map_err(err)?;
    let zip = tmp.join("web.zip");
    let url = format!("https://github.com/storytold/{0}/releases/download/v{version}/{0}-web-{version}.zip", e.id);
    crate::updater::http(&url, "", "application/octet-stream", Some(&zip))?;
    if crate::updater::sha256_hex(&std::fs::read(&zip).map_err(err)?) != sha256 {
        return Err("SHA-256 mismatch – not installed".into());
    }
    // Windows' own tar reads zip files
    let tar = std::env::var_os("SystemRoot").map(|r| PathBuf::from(r).join("System32").join("tar.exe")).unwrap_or_else(|| "tar".into());
    let mut c = std::process::Command::new(tar);
    crate::ai::clean_env(&mut c);
    c.arg("-xf").arg(&zip).arg("-C").arg(&files);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    if !c.status().map_err(err)?.success() {
        return Err("unpacking failed".into());
    }
    let root = std::iter::once(files.clone())
        .chain(std::fs::read_dir(&files).map_err(err)?.flatten().map(|d| d.path()))
        .find(|d| d.join("index.html").is_file())
        .ok_or("no index.html in the package")?;
    let base = app.path().app_local_data_dir().map_err(|x| x.to_string())?.join("office");
    let (dest, fresh, prev) = (base.join(e.id), base.join(format!("{}.new", e.id)), base.join(format!("{}.prev", e.id)));
    let _ = std::fs::remove_dir_all(&fresh);
    copy_dir(&root, &fresh).map_err(err)?;
    std::fs::write(fresh.join("pm-version.txt"), &version).map_err(err)?;
    // swap only once the new files are complete; the old ones stay for a rollback
    if dest.join("index.html").is_file() && version_of(&dest, e) != version {
        let _ = std::fs::remove_dir_all(&prev);
        std::fs::rename(&dest, &prev).map_err(err)?;
    }
    let _ = std::fs::remove_dir_all(&dest);
    std::fs::rename(&fresh, &dest).map_err(err)?;
    let _ = std::fs::remove_dir_all(&tmp);
    Ok(())
}

#[tauri::command]
pub async fn office_install(app: AppHandle, id: String, version: Option<String>) -> Result<(), String> {
    let e = editor(&id).ok_or("unknown editor")?;
    tauri::async_runtime::spawn_blocking(move || unpack(&app, e, version)).await.map_err(|x| x.to_string())?
}

#[cfg(test)]
mod tests {
    #[test]
    fn versions() {
        assert!(super::newer("0.20.10", "0.20.2"));
        assert!(super::newer("1.0", "0.99.9"));
        assert!(!super::newer("0.20.0", "0.20.0"));
        assert!(super::valid_version("0.20.2"));
        assert!(!super::valid_version("../x") && !super::valid_version("0..1") && !super::valid_version(""));
    }
}

/// pmoffice://: /wrap.html and the files of an installed editor, /<id>/<file>
pub fn serve(app: &AppHandle, path: &str) -> (u16, &'static str, Vec<u8>) {
    let path = path.trim_start_matches('/');
    if path == "wrap.html" {
        return (200, "text/html; charset=utf-8", include_bytes!("office_wrap.html").to_vec());
    }
    let Some((id, file)) = path.split_once('/') else { return (404, "text/plain", b"not found".to_vec()) };
    if editor(id).is_none() || file.contains("..") || file.contains('\\') || file.contains(':') || file.starts_with('/') {
        return (400, "text/plain", b"bad path".to_vec());
    }
    let Some(base) = installed(app, id) else { return (404, "text/plain", b"not installed".to_vec()) };
    let f = base.join(file);
    let mime = match f.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "wasm" => "application/wasm",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    };
    match std::fs::read(&f) {
        Ok(b) => (200, mime, b),
        Err(_) => (404, "text/plain", b"not found".to_vec()),
    }
}
