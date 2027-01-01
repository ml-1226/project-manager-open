// Snapshots of script results (module "scripts"): after a run the result files (plots, tables) are copied to
// <data>/script-runs/<script>/<time>/ so that two runs can be compared later, even when the script overwrites its output.
// Only small result files are copied (limits below); the snapshot folder is only ever created / deleted by these commands.
use crate::S;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

const EXTS: [&str; 9] = ["png", "svg", "jpg", "jpeg", "csv", "tsv", "txt", "json", "xlsx"];
const SKIP_DIRS: [&str; 7] = ["python", "site-packages", "lib", "__pycache__", "node_modules", "script-runs", "_backups"];
const MAX_FILE: u64 = 8 * 1024 * 1024;
const MAX_TOTAL: u64 = 24 * 1024 * 1024;
const MAX_FILES: usize = 60;
const MAX_DEPTH: usize = 4;
pub const FOLDER: &str = "script-runs";

fn safe_key(s: &str) -> String {
    let k: String = s.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '_' }).take(60).collect();
    let k = k.trim_matches('.').to_string();
    if k.is_empty() { "script".into() } else { k }
}
fn mtime_ms(m: &fs::Metadata) -> u64 {
    m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn collect(root: &Path, dir: &Path, depth: usize, skip: &Path, since: u64, out: &mut Vec<(PathBuf, String, u64)>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    let mut items: Vec<_> = rd.flatten().collect();
    items.sort_by_key(|e| e.file_name());
    for e in items {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_symlink() || name.starts_with('.') || name.starts_with("~$") {
            continue;
        }
        if ft.is_dir() {
            if depth < MAX_DEPTH && !p.starts_with(skip) && !SKIP_DIRS.contains(&name.to_lowercase().as_str()) {
                collect(root, &p, depth + 1, skip, since, out);
            }
            continue;
        }
        let ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
        if !EXTS.contains(&ext.as_str()) {
            continue;
        }
        let Ok(m) = e.metadata() else { continue };
        if m.len() > MAX_FILE || (since > 0 && mtime_ms(&m) < since) {
            continue;
        }
        let rel = p.strip_prefix(root).map(|r| r.to_string_lossy().replace('\\', "/")).unwrap_or(name);
        out.push((p, rel, m.len()));
    }
}

/// copies the result files of `out_dir` that are newer than `since` (ms) into `<base>/<key>/<stamp>/`
pub fn snapshot_in(base: &Path, key: &str, out_dir: &str, since: u64, stamp: u64) -> Result<Value, String> {
    let root = PathBuf::from(out_dir.trim());
    if !root.is_dir() {
        return Err("not a folder".into());
    }
    let dest = base.join(safe_key(key)).join(stamp.to_string());
    let mut found = vec![];
    collect(&root, &root, 0, base, since, &mut found);
    let (mut total, mut files, mut skipped) = (0u64, vec![], 0usize);
    fs::create_dir_all(&dest).map_err(|e| e.to_string())?;
    for (p, rel, size) in found {
        if files.len() >= MAX_FILES || total + size > MAX_TOTAL {
            skipped += 1;
            continue;
        }
        let to = dest.join(&rel);
        if let Some(d) = to.parent() {
            if fs::create_dir_all(d).is_err() {
                skipped += 1;
                continue;
            }
        }
        if fs::copy(&p, &to).is_err() {
            skipped += 1;
            continue;
        }
        total += size;
        let ext = to.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
        files.push(json!({ "rel": rel, "size": size, "ext": ext, "path": to.to_string_lossy() }));
    }
    if files.is_empty() {
        let _ = fs::remove_dir_all(&dest);
        return Ok(json!({ "dir": "", "files": [], "skipped": skipped }));
    }
    Ok(json!({ "dir": dest.to_string_lossy(), "files": files, "skipped": skipped, "bytes": total }))
}

/// deletes a snapshot folder – only inside <base>
pub fn delete_in(base: &Path, dir: &str) -> Result<(), String> {
    let (Ok(b), Ok(d)) = (fs::canonicalize(base), fs::canonicalize(dir)) else { return Ok(()) };
    if d == b || !d.starts_with(&b) {
        return Err("not a snapshot".into());
    }
    fs::remove_dir_all(d).map_err(|e| e.to_string())
}

fn base(app: &S) -> PathBuf {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).dir.join(FOLDER)
}

/// result files of a run → snapshot folder; { dir, files:[{rel,size,ext,path}], skipped } (dir "" when nothing was copied)
#[tauri::command(async)]
pub fn run_snapshot(app: S, key: String, out_dir: String, since: Option<u64>) -> Result<Value, String> {
    snapshot_in(&base(&app), &key, &out_dir, since.unwrap_or(0), crate::store::now_ms())
}

#[tauri::command(async)]
pub fn run_snapshot_delete(app: S, dir: String) -> Result<(), String> {
    delete_in(&base(&app), &dir)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn copies_only_results_and_deletes_only_inside() {
        let t = std::env::temp_dir().join(format!("pm-snap-{}", std::process::id()));
        let (out, base) = (t.join("out"), t.join("data").join(FOLDER));
        fs::create_dir_all(out.join("sub")).unwrap();
        fs::create_dir_all(out.join("python")).unwrap();
        fs::write(out.join("a.csv"), "x;y\n1;2\n").unwrap();
        fs::write(out.join("sub").join("p.png"), [0u8; 10]).unwrap();
        fs::write(out.join("run.py"), "print(1)").unwrap();
        fs::write(out.join("python").join("b.csv"), "x").unwrap();
        let r = snapshot_in(&base, "library:my script.py", out.to_str().unwrap(), 0, 111).unwrap();
        let names: Vec<String> = r["files"].as_array().unwrap().iter().map(|f| f["rel"].as_str().unwrap().to_string()).collect();
        assert_eq!(names, vec!["a.csv", "sub/p.png"]);
        let dir = r["dir"].as_str().unwrap().to_string();
        assert!(Path::new(&dir).join("sub").join("p.png").is_file());
        // a result folder inside the base is never scanned (no snapshot of snapshots)
        let again = snapshot_in(&base, "k", base.parent().unwrap().to_str().unwrap(), 0, 222).unwrap();
        assert_eq!(again["files"].as_array().unwrap().len(), 0);
        // nothing newer than `since` → nothing copied, no empty folder left
        let none = snapshot_in(&base, "k", out.to_str().unwrap(), u64::MAX, 333).unwrap();
        assert_eq!(none["dir"], "");
        assert!(delete_in(&base, out.to_str().unwrap()).is_err());
        assert!(delete_in(&base, &dir).is_ok());
        assert!(!Path::new(&dir).exists());
        let _ = fs::remove_dir_all(&t);
    }
}
