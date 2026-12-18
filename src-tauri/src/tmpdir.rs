// Scratch files (script runs, converter jobs, update downloads) live in ONE private per-user folder
// (<local app data>/tmp) instead of the shared system temp folder, and are swept on every start – the program keeps
// nothing behind after a crash or a killed process.
use std::path::PathBuf;
use std::time::{Duration, SystemTime};

/// <local app data>/tmp (per user, created on demand); falls back to a user-specific folder in the system temp
pub fn root() -> PathBuf {
    let d = crate::scripts::local_dir().map(|d| d.join("tmp")).unwrap_or_else(|| std::env::temp_dir().join(format!("pm-{}", std::env::var("USERNAME").or_else(|_| std::env::var("USER")).unwrap_or_default())));
    let _ = std::fs::create_dir_all(&d);
    restrict(&d);
    d
}

/// a named subfolder of the scratch folder (created)
pub fn sub(name: &str) -> PathBuf {
    let d = root().join(name);
    let _ = std::fs::create_dir_all(&d);
    d
}

#[cfg(unix)]
fn restrict(d: &std::path::Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(d, std::fs::Permissions::from_mode(0o700));
}
#[cfg(not(unix))]
fn restrict(_: &std::path::Path) {}

/// remove everything in the scratch folder older than `age` (0 = everything) + the leftovers older versions put into
/// the shared system temp folder. An update that is being applied (<10 min old) is not touched.
pub fn sweep(age: Duration) {
    let old = |p: &std::path::Path| std::fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| SystemTime::now().duration_since(t).ok()).is_some_and(|d| d >= age);
    let rm = |p: PathBuf| {
        if old(&p) {
            let _ = if p.is_dir() { std::fs::remove_dir_all(&p) } else { std::fs::remove_file(&p) };
        }
    };
    if let Ok(rd) = std::fs::read_dir(root()) {
        rd.flatten().for_each(|e| rm(e.path()));
    }
    let t = std::env::temp_dir();
    for n in ["project-manager-scripts", "project-manager-converter", "pm-update", "pm-shortcuts.ps1"] {
        rm(t.join(n));
    }
    if let Ok(rd) = std::fs::read_dir(&t) {
        rd.flatten().filter(|e| e.file_name().to_string_lossy().starts_with("pm-office-")).for_each(|e| rm(e.path()));
    }
}
