// Automatic backups of the data folder + restore.
// Backups go to <data folder>/_backups as <yyyy-mm-dd-hh-mm>/ copies of the whole data folder; the newest `keep` ones are kept.
// How often is the user's choice (`every_hours`, checked at start and then hourly by the UI); a second place (USB / a folder that
// OneDrive syncs) gets a copy of the newest backup and can be restored from. Restoring first backs up the current state.
use crate::{data, datasafe, stamp, S};
use crate::store::now_ms;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

/// one backup at a time (start-up check + hourly timer + the button must not write into the same folder together)
static BUSY: AtomicBool = AtomicBool::new(false);
struct Guard;
impl Guard {
    fn take() -> Option<Guard> {
        BUSY.compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire).ok().map(|_| Guard)
    }
}
impl Drop for Guard {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::Release);
    }
}

/// "yyyy-mm-dd-hh-mm" (a plain automatic / manual backup, the only kind that rotates)
fn is_stamp(n: &str) -> bool {
    let b = n.as_bytes();
    n.len() == 16 && b.iter().enumerate().all(|(i, c)| if matches!(i, 4 | 7 | 10 | 13) { *c == b'-' } else { c.is_ascii_digit() })
}

/// unix ms of a backup name (UTC) – the inverse of `stamp`
fn stamp_ms(n: &str) -> Option<u64> {
    let n = n.get(..16).filter(|h| is_stamp(h))?;
    let v = |a: usize, b: usize| n[a..b].parse::<i64>().ok();
    let (y, mo, d, h, mi) = (v(0, 4)?, v(5, 7)?, v(8, 10)?, v(11, 13)?, v(14, 16)?);
    let y2 = if mo <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let mp = if mo > 2 { mo - 3 } else { mo + 9 };
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    u64::try_from(days * 86400 + h * 3600 + mi * 60).ok().map(|s| s * 1000)
}

/// is a new automatic backup due? `every_hours` 24 (the default) = one per calendar day (UTC, like the names), otherwise the age
/// of the newest backup decides (10 minutes of slack so "every 6 h" does not slip to 7 h because of the hourly check)
fn is_due(newest: Option<&str>, now: u64, every_hours: u64) -> bool {
    let Some(last) = newest.and_then(stamp_ms) else { return true };
    if every_hours == 24 {
        return stamp(last)[..10] != stamp(now)[..10];
    }
    now.saturating_sub(last) + 600_000 >= every_hours.max(1) * 3_600_000
}

/// the second place must not lie inside the data folder (copying a folder into itself never ends)
fn mirror_ok(app: &S, m: &Path) -> Result<(), String> {
    let data_dir = PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone());
    let (a, b) = (fs::canonicalize(m).map_err(|e| e.to_string())?, fs::canonicalize(&data_dir).unwrap_or(data_dir));
    if a.starts_with(&b) || b.starts_with(&a) {
        return Err("the second place must not be inside the data folder (or contain it)".into());
    }
    Ok(())
}

/// copy one backup into the second place through "<name>.partial" (an interrupted copy never looks like a backup)
fn copy_to(src: &Path, m: &Path, name: &str) -> std::io::Result<PathBuf> {
    let to = m.join(name);
    if to.exists() {
        return Ok(to);
    }
    let tmp = m.join(format!("{name}{PARTIAL}"));
    let _ = fs::remove_dir_all(&tmp);
    if let Err(e) = copy_all(src, &tmp).and_then(|_| fs::rename(&tmp, &to)) {
        let _ = fs::remove_dir_all(&tmp);
        return Err(e);
    }
    Ok(to)
}

/// <data folder>/_backups – the program keeps nothing outside the data folder (copies skip this subfolder)
fn dir(app: &S) -> PathBuf {
    PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone()).join(datasafe::BACKUPS)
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
    let src = PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone());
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

/// automatic backup when one is due (see `is_due`), then keep only the newest `keep` plain ones; the second place gets the newest one
/// → { made, dir, mirrored, mirrorErr, busy }
#[tauri::command]
pub async fn backup_auto(app: S<'_>, keep: Option<usize>, mirror: Option<String>, every_hours: Option<u64>) -> Result<Value, String> {
    let Some(_g) = Guard::take() else { return Ok(json!({ "busy": true })) };
    migrate_legacy(&app);
    let d = dir(&app);
    let list = entries(&d);
    let made = if is_due(list.first().map(|(n, _)| n.as_str()), now_ms(), every_hours.unwrap_or(24)) { Some(make(&app, "")?) } else { None };
    let keep = keep.unwrap_or(14).max(1);
    rotate(&d, keep);
    // second place (USB / network drive / a folder synced by OneDrive): only when it is connected
    let (mut mirrored, mut mirror_err) = (None, None);
    if let Some(m) = mirror.filter(|m| !m.trim().is_empty()).map(PathBuf::from) {
        if !m.is_dir() {
            mirror_err = Some("not connected".to_string());
        } else if let Err(e) = mirror_ok(&app, &m) {
            mirror_err = Some(e);
        } else if let Some((name, src)) = entries(&d).into_iter().find(|(n, _)| is_stamp(n)) {
            match copy_to(&src, &m, &name) {
                Ok(to) => {
                    mirrored = Some(to.to_string_lossy().to_string());
                    rotate(&m, keep);
                }
                Err(e) => mirror_err = Some(e.to_string()),
            }
        }
    }
    Ok(json!({ "made": made.map(|p| p.to_string_lossy().to_string()), "dir": d.to_string_lossy(), "mirrored": mirrored, "mirrorErr": mirror_err }))
}

/// only plain automatic backups (yyyy-mm-dd-hh-mm) rotate; "… before restore" copies stay until deleted by hand
fn rotate(d: &Path, keep: usize) {
    // leftovers of an interrupted copy
    if let Ok(rd) = fs::read_dir(d) {
        for e in rd.flatten().filter(|e| e.file_name().to_string_lossy().ends_with(PARTIAL)) {
            let _ = fs::remove_dir_all(e.path());
        }
    }
    for (_, p) in entries(d).into_iter().filter(|(n, _)| is_stamp(n)).skip(keep) {
        let _ = fs::remove_dir_all(p);
    }
}

#[tauri::command]
pub async fn backup_now(app: S<'_>) -> Result<String, String> {
    let Some(_g) = Guard::take() else { return Err("another backup is running".into()) };
    make(&app, "").map(|p| p.to_string_lossy().to_string())
}

/// { dir, items: [{ name, path, size }], mirror?: { dir, connected, items: [{ name, size }] } }
#[tauri::command(async)]
pub fn backup_list(app: S, mirror: Option<String>) -> Value {
    let d = dir(&app);
    let mut v = json!({ "dir": d.to_string_lossy(), "items": entries(&d).into_iter().map(|(n, p)| json!({ "name": n, "path": p.to_string_lossy(), "size": size_of(&p) })).collect::<Vec<_>>() });
    if let Some(m) = mirror.filter(|m| !m.trim().is_empty()) {
        let mp = PathBuf::from(&m);
        let connected = mp.is_dir();
        let items: Vec<Value> = if connected { entries(&mp).into_iter().filter(|(n, _)| is_stamp(n)).map(|(n, p)| json!({ "name": n, "size": size_of(&p) })).collect() } else { vec![] };
        v["mirror"] = json!({ "dir": m, "connected": connected, "items": items });
    }
    v
}

/// copy a backup over the data folder (files missing in the backup stay); the current state is backed up first
#[tauri::command(async)]
pub fn backup_restore(app: S, name: String, from: Option<String>) -> Result<String, String> {
    if name.contains(['/', '\\', ':']) || name.contains("..") {
        return Err("bad name".into());
    }
    // `from` = the second place (a USB drive / OneDrive folder): only plain backups made by this program can be restored from there
    let src = match from.filter(|f| !f.trim().is_empty()) {
        Some(f) => {
            if !is_stamp(&name) {
                return Err("bad name".into());
            }
            PathBuf::from(f).join(&name)
        }
        None => dir(&app).join(&name),
    };
    if !src.is_dir() {
        return Err("backup not found".into());
    }
    let Some(_g) = Guard::take() else { return Err("another backup is running".into()) };
    let safety = make(&app, " pred-obnovou")?;
    let data_dir = PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone());
    copy_all(&src, &data_dir).map_err(|e| e.to_string())?;
    data::reopen(&app, data_dir);
    Ok(safety.to_string_lossy().to_string())
}

#[tauri::command(async)]
pub fn backup_delete(app: S, name: String) -> Result<(), String> {
    if name.contains(['/', '\\', ':']) || name.contains("..") || name.is_empty() {
        return Err("bad name".into());
    }
    fs::remove_dir_all(dir(&app).join(name)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stamp_roundtrip_and_shape() {
        assert!(is_stamp("2026-12-19-10-05"));
        assert!(!is_stamp("2026-12-19-10-05 pred-obnovou"));
        assert!(!is_stamp("2026-12-19_10-05x"));
        assert!(!is_stamp("notes"));
        for ms in [0u64, 951_782_400_000, 1_766_142_300_000, 1_782_864_000_000] {
            let s = stamp(ms);
            assert_eq!(stamp_ms(&s), Some(ms / 60_000 * 60_000), "{s}");
        }
        assert_eq!(stamp_ms("2026-12-19-10-05 pred-obnovou"), stamp_ms("2026-12-19-10-05"));
        assert_eq!(stamp_ms("žžžžžžžžžžžžžžžžž"), None);
    }

    #[test]
    fn due_daily_is_calendar_day_others_by_age() {
        let t = |s: &str| stamp_ms(s).unwrap();
        let last = "2026-12-18-09-05";
        assert!(!is_due(Some(last), t("2026-12-18-23-59"), 24));
        assert!(is_due(Some(last), t("2026-12-19-00-01"), 24));
        assert!(is_due(None, t("2026-12-19-00-01"), 24));
        assert!(!is_due(Some(last), t("2026-12-18-14-00"), 6));
        assert!(is_due(Some(last), t("2026-12-18-15-00"), 6)); // 5 h 55 min + slack
        assert!(!is_due(Some(last), t("2026-12-24-09-00"), 168));
        assert!(is_due(Some(last), t("2026-12-25-09-00"), 168));
    }
}
