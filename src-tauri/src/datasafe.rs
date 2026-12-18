// Guards for the data folder: it must be a folder of its own, never a drive root, the user's home, Desktop,
// Documents, Downloads … (a backup / copy of such a folder would copy the whole user profile), and a backup refuses
// to copy an unusually large folder. Vibecoded by Martin Lukacin
use std::fs;
use std::path::{Component, Path, PathBuf};

pub const SUBFOLDER: &str = "Project Manager Data";
/// automatic backups live in this subfolder of the data folder (and are left out of every copy / size count)
pub const BACKUPS: &str = "_backups";
/// a backup of more than this many files / bytes is refused (the data folder of the app is JSON, notes and a few images)
pub const MAX_FILES: u64 = 20_000;
pub const MAX_BYTES: u64 = 1 << 30;

fn norm(p: &Path) -> Vec<String> {
    p.components()
        .filter(|c| !matches!(c, Component::CurDir))
        .map(|c| c.as_os_str().to_string_lossy().to_lowercase().trim_end_matches(['\\', '/']).to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// `p` is one of the `special` folders or contains one of them (home, drive root, C:\Users, …), or has no parent at all
pub fn is_unsafe(p: &Path, special: &[PathBuf]) -> bool {
    let n = norm(p);
    // "", "C:", "C:\", "/" – a root has at most a prefix and a root component
    if n.len() <= 1 || p.parent().is_none() {
        return true;
    }
    special.iter().filter(|s| !s.as_os_str().is_empty()).any(|s| {
        let sn = norm(s);
        !sn.is_empty() && sn.len() >= n.len() && sn[..n.len()] == n[..]
    })
}

/// the folder that is really used: `dir` itself when it is fine, else `dir/Project Manager Data`
pub fn safe_dir(dir: &Path, special: &[PathBuf]) -> PathBuf {
    if is_unsafe(dir, special) {
        dir.join(SUBFOLDER)
    } else {
        dir.to_path_buf()
    }
}

/// (files, bytes, over the limit) – counting stops as soon as MAX_FILES / MAX_BYTES is exceeded
pub fn stats(dir: &Path) -> (u64, u64, bool) {
    fn walk(d: &Path, files: &mut u64, bytes: &mut u64, top: bool) -> bool {
        let Ok(rd) = fs::read_dir(d) else { return false };
        for e in rd.flatten() {
            if top && e.file_name() == BACKUPS {
                continue;
            }
            let Ok(t) = e.file_type() else { continue };
            if t.is_symlink() {
                continue;
            }
            if t.is_dir() {
                if walk(&e.path(), files, bytes, false) {
                    return true;
                }
            } else {
                *files += 1;
                *bytes += e.metadata().map(|m| m.len()).unwrap_or(0);
                if *files > MAX_FILES || *bytes > MAX_BYTES {
                    return true;
                }
            }
        }
        false
    }
    let (mut f, mut b) = (0, 0);
    let big = walk(dir, &mut f, &mut b, true);
    (f, b, big)
}

/// true when the folder has more than MAX_FILES files or MAX_BYTES bytes
pub fn too_big(dir: &Path) -> bool {
    stats(dir).2
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sp() -> Vec<PathBuf> {
        ["C:\\Users\\me", "C:\\Users\\me\\Desktop", "C:\\Users\\me\\Documents", "C:\\Users\\me\\Downloads"].iter().map(PathBuf::from).collect()
    }

    #[test]
    #[cfg(windows)]
    fn special_folders_are_unsafe() {
        for p in ["C:\\", "C:", "C:\\Users", "C:\\Users\\me", "C:\\Users\\me\\Desktop", "c:\\users\\ME\\documents\\", "C:\\Users\\me\\Downloads"] {
            assert!(is_unsafe(Path::new(p), &sp()), "{p}");
        }
    }

    #[test]
    #[cfg(windows)]
    fn own_folders_are_fine() {
        for p in ["C:\\Users\\me\\Documents\\Project Manager Data", "D:\\Data\\PM", "C:\\Users\\me\\OneDrive\\PM"] {
            assert!(!is_unsafe(Path::new(p), &sp()), "{p}");
        }
        assert_eq!(safe_dir(Path::new("C:\\Users\\me\\Desktop"), &sp()), PathBuf::from("C:\\Users\\me\\Desktop\\Project Manager Data"));
    }

    #[test]
    #[cfg(not(windows))]
    fn unix_paths() {
        let s: Vec<PathBuf> = ["/home/me", "/home/me/Desktop", "/home/me/Documents"].iter().map(PathBuf::from).collect();
        for p in ["/", "/home", "/home/me", "/home/me/Desktop", "/home/me/Documents/"] {
            assert!(is_unsafe(Path::new(p), &s), "{p}");
        }
        for p in ["/home/me/Documents/Project Manager Data", "/data/pm", "/home/me/.local/share/pm"] {
            assert!(!is_unsafe(Path::new(p), &s), "{p}");
        }
        assert_eq!(safe_dir(Path::new("/home/me/Desktop"), &s), PathBuf::from("/home/me/Desktop/Project Manager Data"));
    }

    #[test]
    fn backups_subfolder_is_not_counted() {
        let d = std::env::temp_dir().join(format!("pm-bk-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(d.join(BACKUPS).join("2026-01-01-00-00")).unwrap();
        fs::write(d.join(BACKUPS).join("2026-01-01-00-00").join("x.json"), "{}").unwrap();
        fs::write(d.join("tasks.json"), "[]").unwrap();
        assert_eq!(stats(&d).0, 1);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn too_big_counts_files() {
        let d = std::env::temp_dir().join(format!("pm-big-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(d.join("a")).unwrap();
        fs::write(d.join("a").join("x.json"), "{}").unwrap();
        assert!(!too_big(&d));
        let _ = fs::remove_dir_all(&d);
    }
}
