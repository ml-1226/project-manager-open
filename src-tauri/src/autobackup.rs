// Automatic daily backups of the data folder + restore.
// Backups go to a local folder (next to config.json, not into OneDrive) as <yyyy-mm-dd-hh-mm>/ copies of the
// whole data folder; the newest `keep` ones are kept. Restoring first backs up the current state ("… before restore").
use crate::{data, datasafe, stamp, S};
use crate::store::now_ms;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

/// <data folder>/_backups – the program keeps nothing outside the data folder (copies skip this subfolder)
fn dir(app: &S) -> PathBuf {
    PathBuf::from(app.cfg.lock().unwrap().data_dir.clone()).join(datasafe::BACKUPS)
}

/// versions up to 1.0.3 kept the backups next to config.json (outside the data folder): move them in, once
fn migrate_legacy(app: &S) {
    let Some(old) = app.cfg_path.parent().map(|p| p.join("backups")).filter(|p| p.is_dir()) else { return };
    let new = dir(app);
    let mut ok = true;
    for (name, p) in entries(&old) {
        let to = new.join(&name);
        if !to.exists() && copy_all(&p, &to).is_err() {
            ok = false;
            let _ = fs::remove_dir_all(&to);
        }
    }
    if ok {
        let _ = fs::remove_dir_all(&old);
    }
}

/// a backup is copied into "<name>.partial" and renamed when complete – an interrupted copy never counts as today's backup
const PARTIAL: &str = ".partial";

fn copy_all(from: &Path, to: &Path) -> std::io::Result<u64> {
    fs::create_dir_all(to)?;
    let mut n = 0;
    for e in fs::read_dir(from)? {
        let e = e?;
        if e.file_name() == datasafe::BACKUPS || e.file_type()?.is_symlink() {
            continue; // backups of backups / links that could lead out of the folder
        }
        let (a, b) = (e.path(), to.join(e.file_name()));
        if e.file_type()?.is_dir() {
            n += copy_all(&a, &b)?;
        } else {
            n += fs::copy(&a, &b)?;
        }
    }
    Ok(n)
}

fn size_of(p: &Path) -> u64 {
    fs::read_dir(p).map(|rd| rd.flatten().map(|e| match e.file_type() {
        Ok(t) if t.is_dir() => size_of(&e.path()),
        _ => e.metadata().map(|m| m.len()).unwrap_or(0),
    }).sum()).unwrap_or(0)
}

/// backups, newest first: { name, path, size, auto }
fn entries(d: &Path) -> Vec<(String, PathBuf)> {
    let mut v: Vec<(String, PathBuf)> = fs::read_dir(d).map(|rd| rd.flatten().filter(|e| e.path().is_dir())
        .map(|e| (e.file_name().to_string_lossy().to_string(), e.path()))
        .filter(|(n, _)| !n.ends_with(PARTIAL)).collect()).unwrap_or_default();
    v.sort_by(|a, b| b.0.cmp(&a.0));
    v
}

fn make(app: &S, suffix: &str) -> Result<PathBuf, String> {
    let src = PathBuf::from(app.cfg.lock().unwrap().data_dir.clone());
    if datasafe::too_big(&src) {
        return Err(format!("the data folder {} is unusually large (more than {} files or 1 GB) – backup skipped; check Settings → Data folder", src.display(), datasafe::MAX_FILES));
    }
    let dest = dir(app).join(format!("{}{suffix}", stamp(now_ms())));
    let mut tmp = dest.as_os_str().to_owned();
    tmp.push(PARTIAL);
    let tmp = PathBuf::from(tmp);
    let _ = fs::remove_dir_all(&tmp);
    let done = copy_all(&src, &tmp).and_then(|_| {
        if dest.exists() {
            // second backup within the same minute: merge into the existing one
            let r = copy_all(&tmp, &dest);
            let _ = fs::remove_dir_all(&tmp);
            r.map(|_| ())
        } else {
            fs::rename(&tmp, &dest)
        }
    });
    if let Err(e) = done {
        let _ = fs::remove_dir_all(&tmp);
        return Err(e.to_string());
    }
    Ok(dest)
}

/// once a day (on start): back up unless today's backup exists, then keep only the newest `keep` automatic ones
#[tauri::command]
pub async fn backup_auto(app: S<'_>, keep: Option<usize>, mirror: Option<String>) -> Result<Value, String> {
    migrate_legacy(&app);
    let d = dir(&app);
    let today = stamp(now_ms())[..10].to_string();
    let list = entries(&d);
    let made = if list.iter().any(|(n, _)| n.starts_with(&today)) { None } else { Some(make(&app, "")?) };
    let keep = keep.unwrap_or(14).max(1);
    rotate(&d, keep);
    // second place (external / network drive): only when it is connected; the newest backup is copied there too
    let mut mirrored = None;
    if let Some(m) = mirror.map(PathBuf::from).filter(|m| m.is_dir()) {
        if let Some((name, src)) = entries(&d).into_iter().find(|(n, _)| n.len() == 16) {
            let to = m.join(&name);
            if !to.exists() && copy_all(&src, &to).is_ok() {
                mirrored = Some(to.to_string_lossy().to_string());
            }
            rotate(&m, keep);
        }
    }
    Ok(json!({ "made": made.map(|p| p.to_string_lossy().to_string()), "dir": d.to_string_lossy(), "mirrored": mirrored }))
}

/// only plain automatic backups (yyyy-mm-dd-hh-mm) rotate; "… before restore" copies stay until deleted by hand
fn rotate(d: &Path, keep: usize) {
    // leftovers of an interrupted copy
    if let Ok(rd) = fs::read_dir(d) {
        for e in rd.flatten().filter(|e| e.file_name().to_string_lossy().ends_with(PARTIAL)) {
            let _ = fs::remove_dir_all(e.path());
        }
    }
    for (_, p) in entries(d).into_iter().filter(|(n, _)| n.len() == 16 && n.as_bytes()[4] == b'-').skip(keep) {
        let _ = fs::remove_dir_all(p);
    }
}

#[tauri::command]
pub async fn backup_now(app: S<'_>) -> Result<String, String> {
    make(&app, "").map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn backup_list(app: S) -> Value {
    let d = dir(&app);
    json!({ "dir": d.to_string_lossy(), "items": entries(&d).into_iter().map(|(n, p)| json!({ "name": n, "path": p.to_string_lossy(), "size": size_of(&p) })).collect::<Vec<_>>() })
}

/// copy a backup over the data folder (files missing in the backup stay); the current state is backed up first
#[tauri::command]
pub fn backup_restore(app: S, name: String) -> Result<String, String> {
    if name.contains(['/', '\\']) || name.contains("..") {
        return Err("bad name".into());
    }
    let src = dir(&app).join(&name);
    if !src.is_dir() {
        return Err("backup not found".into());
    }
    let safety = make(&app, " pred-obnovou")?;
    let data_dir = PathBuf::from(app.cfg.lock().unwrap().data_dir.clone());
    copy_all(&src, &data_dir).map_err(|e| e.to_string())?;
    data::reopen(&app, data_dir);
    Ok(safety.to_string_lossy().to_string())
}

#[tauri::command]
pub fn backup_delete(app: S, name: String) -> Result<(), String> {
    if name.contains(['/', '\\']) || name.contains("..") || name.is_empty() {
        return Err("bad name".into());
    }
    fs::remove_dir_all(dir(&app).join(name)).map_err(|e| e.to_string())
}
