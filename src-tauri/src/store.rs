// Project Manager Desktop – generic local storage.
// Every feature module stores its records in a "collection" (<name>.json, array of objects with "id")
// and optional per-record files (<name>/<id>.<ext>, e.g. notes/<id>.md, boards/<id>.excalidraw).
// Nothing here knows about tasks, notes or inputs – new modules need no Rust changes.
// Atomic writes (tmp + rename) with one .bak copy of the previous version. Vibecoded by Martin Lukacin
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

static SEQ: AtomicU64 = AtomicU64::new(0);

/// Cheap, non-cryptographic random number (ids only).
pub fn rnd() -> u64 {
    use std::collections::hash_map::RandomState;
    use std::hash::{BuildHasher, Hasher};
    let mut h = RandomState::new().build_hasher();
    h.write_u64(now_ms());
    h.write_u64(SEQ.fetch_add(1, Ordering::Relaxed));
    h.finish()
}

fn base36(mut n: u64) -> String {
    const D: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    if n == 0 {
        return "0".into();
    }
    let mut v = Vec::new();
    while n > 0 {
        v.push(D[(n % 36) as usize]);
        n /= 36;
    }
    v.reverse();
    String::from_utf8(v).unwrap()
}

pub fn uid(prefix: &str) -> String {
    let r = base36(rnd());
    format!("{}{}{}", prefix, base36(now_ms()), &r[..r.len().min(5)])
}

pub fn str_of(v: &Value, k: &str) -> String {
    match v.get(k) {
        Some(Value::String(x)) => x.clone(),
        Some(Value::Null) | None => String::new(),
        Some(o) => o.to_string(),
    }
}

/// collection / file names: lowercase letters, digits and "-" only (no paths)
pub fn check_name(n: &str) -> Result<&str, String> {
    if !n.is_empty() && n.len() <= 40 && n.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        Ok(n)
    } else {
        Err(format!("bad name: {n}"))
    }
}
fn check_id(id: &str) -> Result<&str, String> {
    if !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        Ok(id)
    } else {
        Err("bad id".into())
    }
}
fn check_ext(e: &str) -> Result<&str, String> {
    match e {
        "md" | "txt" | "json" | "excalidraw" | "csv" => Ok(e),
        _ => Err(format!("bad extension: {e}")),
    }
}

fn with_suffix(file: &Path, suffix: &str) -> PathBuf {
    let mut p = file.as_os_str().to_owned();
    p.push(suffix);
    PathBuf::from(p)
}

/// JSON-like files (collections, settings, boards) are only worth keeping as a backup when they still parse;
/// other text files when they are not empty.
fn worth_backup(file: &Path) -> bool {
    let Ok(t) = fs::read_to_string(file) else { return false };
    let json_like = matches!(file.extension().and_then(|e| e.to_str()), Some("json") | Some("excalidraw"));
    if json_like {
        serde_json::from_str::<Value>(&t).is_ok()
    } else {
        !t.trim().is_empty()
    }
}

/// `trusted`: the file on disk is the one this program read or wrote last (it parsed then) – no need to parse it again
/// before keeping it as the .bak
fn write_atomic(file: &Path, text: &str, trusted: bool) -> std::io::Result<()> {
    write_bytes(file, text.as_bytes(), trusted)
}

/// Windows: another program (OneDrive, antivirus, the search indexer) may hold the file open for a moment – renaming
/// onto it then fails with "access denied" / "sharing violation". Try again a few times before giving up.
fn retry<T>(mut f: impl FnMut() -> std::io::Result<T>) -> std::io::Result<T> {
    let mut last = None;
    for i in 0..6 {
        match f() {
            Ok(v) => return Ok(v),
            Err(e) if matches!(e.kind(), std::io::ErrorKind::NotFound | std::io::ErrorKind::InvalidData) => return Err(e),
            Err(e) => last = Some(e),
        }
        if i < 5 {
            std::thread::sleep(std::time::Duration::from_millis(40 * (i + 1)));
        }
    }
    Err(last.unwrap())
}

/// atomic write of a text / binary file (tmp + rename, previous text version kept as .bak)
pub fn write_bytes(file: &Path, bytes: &[u8], trusted: bool) -> std::io::Result<()> {
    use std::io::Write;
    if let Some(d) = file.parent() {
        fs::create_dir_all(d)?;
    }
    let tmp = with_suffix(file, ".tmp");
    let res = (|| {
        // flush to disk before the rename, otherwise a power cut can leave an empty file under the final name
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        // never replace the last good .bak with a damaged file
        if file.exists() && (trusted || worth_backup(file)) {
            let _ = fs::copy(file, with_suffix(file, ".bak"));
        }
        retry(|| fs::rename(&tmp, file))
    })();
    if res.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    res
}

fn merge(into: &mut Map<String, Value>, from: Map<String, Value>) {
    for (k, v) in from {
        into.insert(k, v);
    }
}

/// size + modification time of a file as it was when read / written – tells whether someone else changed it since
/// (OneDrive sync from another PC, a restored backup, a hand edit)
type Stamp = Option<(SystemTime, u64)>;

fn stamp_of(p: &Path) -> Stamp {
    fs::metadata(p).ok().and_then(|m| Some((m.modified().ok()?, m.len())))
}

pub struct Store {
    pub dir: PathBuf,
    cache: HashMap<String, (Value, Stamp)>,
    /// files whose cached value came from the main file itself (not from the .bak, not a default) – see write_atomic
    clean: std::collections::HashSet<String>,
    /// files that exist but could not be read (locked by another program): never overwritten with a default / empty list
    unreadable: std::collections::HashSet<String>,
}

impl Store {
    pub fn new(dir: PathBuf) -> Self {
        let _ = fs::create_dir_all(&dir);
        Store { dir, cache: HashMap::new(), clean: Default::default(), unreadable: Default::default() }
    }

    /// any JSON document in the data folder (settings.json, mail-mirror.json, input-templates.json …)
    /// The cache is used only while the file on disk is the one we read / wrote last; a file changed from outside is
    /// read again, so the next save merges into it instead of overwriting it with old data.
    pub fn read_json(&mut self, name: &str, def: Value) -> Value {
        let f = self.dir.join(name);
        let now = stamp_of(&f);
        if let Some((v, st)) = self.cache.get(name) {
            if *st == now {
                return v.clone();
            }
        }
        let bak = with_suffix(&f, ".bak");
        let mut v = def;
        self.clean.remove(name);
        self.unreadable.remove(name);
        for (i, p) in [f.clone(), bak].iter().enumerate() {
            let read = retry(|| fs::read_to_string(p));
            if i == 0 && matches!(&read, Err(e) if !matches!(e.kind(), std::io::ErrorKind::NotFound | std::io::ErrorKind::InvalidData)) {
                // exists, but cannot be read now: do not treat it as empty (the next save would wipe it) and do not cache that
                self.unreadable.insert(name.to_string());
            }
            if let Ok(t) = read {
                match serde_json::from_str::<Value>(&t) {
                    Ok(j) => {
                        v = j;
                        if i == 0 && now.is_some() {
                            self.clean.insert(name.to_string());
                        }
                        break;
                    }
                    // the main file is damaged: keep it for a manual look before the next save replaces it
                    Err(_) if i == 0 && !t.trim().is_empty() => {
                        let _ = fs::write(with_suffix(&f, ".corrupt"), &t);
                    }
                    Err(_) => {}
                }
            }
        }
        if self.unreadable.contains(name) {
            self.cache.remove(name);
        } else {
            self.cache.insert(name.to_string(), (v.clone(), now));
        }
        v
    }

    pub fn write_json(&mut self, name: &str, v: Value) -> Result<(), String> {
        let text = serde_json::to_string_pretty(&v).map_err(|e| e.to_string())?;
        let f = self.dir.join(name);
        // the file is there but was locked when we tried to read it: look again, refuse to overwrite what we never saw
        if self.unreadable.contains(name) {
            self.read_json(name, Value::Null);
            if self.unreadable.contains(name) {
                return Err(format!("{name} is locked by another program (OneDrive / antivirus?) – not saved, try again in a moment"));
            }
        }
        let trusted = self.clean.contains(name) && matches!(self.cache.get(name), Some((_, st)) if st.is_some() && *st == stamp_of(&f));
        let r = write_atomic(&f, &text, trusted).map_err(|e| e.to_string());
        // after a failed write the cache must not pretend the disk has the new data
        match r {
            Ok(()) => {
                self.cache.insert(name.to_string(), (v, stamp_of(&f)));
                self.clean.insert(name.to_string());
            }
            Err(_) => {
                self.cache.remove(name);
                self.clean.remove(name);
            }
        };
        r
    }

    /// names of the JSON files in the data folder (collections and documents; not backups) – for the start-up warm-up
    pub fn json_files(&self) -> Vec<String> {
        let Ok(rd) = fs::read_dir(&self.dir) else { return vec![] };
        let mut v: Vec<String> = rd.flatten()
            .filter(|e| e.path().extension().and_then(|x| x.to_str()) == Some("json") && e.metadata().map(|m| m.is_file() && m.len() < 32 << 20).unwrap_or(false))
            .filter_map(|e| e.file_name().to_str().map(String::from))
            .filter(|n| n.strip_suffix(".json").is_some_and(|b| check_name(b).is_ok()))
            .collect();
        v.sort();
        v
    }

    /// read a JSON file into the cache unless it is there already (the UI asks for it a moment later)
    pub fn warm(&mut self, name: &str) {
        if !self.cache.contains_key(name) && self.dir.join(name).is_file() {
            self.read_json(name, Value::Null);
        }
    }

    /// names of the loaded JSON files that were changed on disk by someone else since we read / wrote them
    /// (`only`: just these file names; empty = all)
    pub fn stale(&self, only: &[String]) -> Vec<String> {
        let mut v: Vec<String> = self.cache.iter()
            .filter(|(n, (_, st))| (only.is_empty() || only.contains(n)) && stamp_of(&self.dir.join(n)) != *st)
            .map(|(n, _)| n.clone()).collect();
        v.sort();
        v
    }

    // ---------- collections ----------
    pub fn list(&mut self, name: &str) -> Vec<Value> {
        match self.read_json(&format!("{name}.json"), json!([])) {
            Value::Array(a) => a,
            _ => vec![],
        }
    }

    pub fn replace(&mut self, name: &str, arr: Vec<Value>) -> Result<(), String> {
        self.write_json(&format!("{name}.json"), Value::Array(arr))
    }

    /// insert or merge one record; a record without id gets a new id + created
    pub fn save(&mut self, name: &str, item: Value, prefix: &str) -> Result<Value, String> {
        let out = self.upsert(name, vec![item], prefix)?;
        Ok(out.into_iter().next().unwrap_or(Value::Null))
    }

    /// insert or merge many records at once (one write)
    pub fn upsert(&mut self, name: &str, items: Vec<Value>, prefix: &str) -> Result<Vec<Value>, String> {
        let mut arr = self.list(name);
        let now = now_ms();
        let mut out = Vec::with_capacity(items.len());
        for item in items {
            let mut item = match item {
                Value::Object(m) => m,
                _ => continue,
            };
            let id = match item.get("id") {
                Some(Value::String(x)) if !x.is_empty() => x.clone(),
                _ => {
                    let id = uid(prefix);
                    item.insert("id".into(), json!(id));
                    item.insert("created".into(), json!(now));
                    id
                }
            };
            item.insert("updated".into(), json!(now));
            match arr.iter().position(|x| x.get("id").and_then(|v| v.as_str()) == Some(id.as_str())) {
                Some(i) => {
                    let mut m = arr[i].as_object().cloned().unwrap_or_default();
                    merge(&mut m, item);
                    arr[i] = Value::Object(m);
                    out.push(arr[i].clone());
                }
                None => {
                    let v = Value::Object(item);
                    arr.push(v.clone());
                    out.push(v);
                }
            }
        }
        self.replace(name, arr)?;
        Ok(out)
    }

    pub fn remove(&mut self, name: &str, ids: &[String]) -> Result<usize, String> {
        let arr = self.list(name);
        let n = arr.len();
        let keep: Vec<Value> = arr.into_iter().filter(|x| !ids.iter().any(|id| x.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))).collect();
        let removed = n - keep.len();
        self.replace(name, keep)?;
        Ok(removed)
    }

    /// records where field == value: delete them (set = None) or merge `set` into them; returns affected ids
    pub fn where_eq(&mut self, name: &str, field: &str, value: &Value, set: Option<Value>) -> Result<Vec<String>, String> {
        let arr = self.list(name);
        let mut ids = vec![];
        let mut out = Vec::with_capacity(arr.len());
        for mut x in arr {
            if x.get(field) == Some(value) {
                ids.push(str_of(&x, "id"));
                match &set {
                    None => continue,
                    Some(Value::Object(s)) => {
                        if let Some(m) = x.as_object_mut() {
                            merge(m, s.clone());
                            m.insert("updated".into(), json!(now_ms()));
                        }
                    }
                    _ => {}
                }
            }
            out.push(x);
        }
        if !ids.is_empty() {
            self.replace(name, out)?;
        }
        Ok(ids)
    }

    // ---------- per-record files ----------
    fn file_path(&self, col: &str, id: &str, ext: &str) -> Result<PathBuf, String> {
        Ok(self.dir.join(check_name(col)?).join(format!("{}.{}", check_id(id)?, check_ext(ext)?)))
    }
    pub fn read_file(&self, col: &str, id: &str, ext: &str) -> Result<String, String> {
        let p = self.file_path(col, id, ext)?;
        match retry(|| fs::read_to_string(&p)) {
            Ok(t) => Ok(t),
            // a missing file is an empty note; an unreadable one must not look empty (saving it would replace the text)
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
            Err(e) => Err(e.to_string()),
        }
    }
    pub fn write_file(&self, col: &str, id: &str, ext: &str, text: &str) -> Result<(), String> {
        let p = self.file_path(col, id, ext)?;
        write_atomic(&p, text, false).map_err(|e| e.to_string())
    }
    /// files are never really deleted – renamed to *.deleted so a mistake can be undone by hand
    pub fn remove_file(&self, col: &str, id: &str, ext: &str) -> Result<(), String> {
        let p = self.file_path(col, id, ext)?;
        if p.exists() {
            let mut d = p.as_os_str().to_owned();
            d.push(".deleted");
            fs::rename(&p, PathBuf::from(d)).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
    /// full-text search in <col>/*.<ext>; returns [{id, snippet}]
    pub fn search_files(&self, col: &str, ext: &str, q: &str) -> Result<Vec<Value>, String> {
        let dir = self.dir.join(check_name(col)?);
        let ext = check_ext(ext)?;
        let terms: Vec<String> = q.to_lowercase().split_whitespace().map(String::from).collect();
        let mut out = vec![];
        if terms.is_empty() {
            return Ok(out);
        }
        let Ok(rd) = fs::read_dir(&dir) else { return Ok(out) };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let Some(id) = name.strip_suffix(&format!(".{ext}")) else { continue };
            let Ok(text) = fs::read_to_string(e.path()) else { continue };
            let low = text.to_lowercase();
            if !terms.iter().all(|t| low.contains(t.as_str())) {
                continue;
            }
            let snippet = low
                .find(terms[0].as_str())
                .map(|i| {
                    let chars: Vec<char> = text.chars().collect();
                    let ci = low[..i].chars().count();
                    let b = (ci + 80).min(chars.len());
                    let a = ci.saturating_sub(40).min(b);
                    chars[a..b].iter().collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ")
                })
                .unwrap_or_default();
            out.push(json!({"id": id, "snippet": snippet}));
            if out.len() >= 50 {
                break;
            }
        }
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp_dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pm-store-{tag}-{}-{}", std::process::id(), rnd()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn save_and_reload() {
        let d = tmp_dir("reload");
        let mut s = Store::new(d.clone());
        let r = s.save("tasks", json!({"title": "a"}), "t").unwrap();
        let mut s2 = Store::new(d.clone());
        assert_eq!(s2.list("tasks").len(), 1);
        assert_eq!(str_of(&s2.list("tasks")[0], "id"), str_of(&r, "id"));
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn corrupt_main_does_not_overwrite_good_backup() {
        let d = tmp_dir("bak");
        let mut s = Store::new(d.clone());
        s.replace("tasks", vec![json!({"id": "a"})]).unwrap();
        s.replace("tasks", vec![json!({"id": "a"}), json!({"id": "b"})]).unwrap(); // .bak = 1 record
        fs::write(d.join("tasks.json"), "{ broken").unwrap(); // simulated damage
        let mut s2 = Store::new(d.clone());
        assert_eq!(s2.list("tasks").len(), 1, "falls back to .bak");
        assert!(d.join("tasks.json.corrupt").exists(), "damaged file is kept");
        s2.replace("tasks", vec![json!({"id": "a"}), json!({"id": "c"})]).unwrap();
        let bak: Value = serde_json::from_str(&fs::read_to_string(d.join("tasks.json.bak")).unwrap()).unwrap();
        assert_eq!(bak.as_array().unwrap().len(), 1, "the good .bak survives a write over a damaged file");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn damage_after_our_own_write_is_not_kept_as_backup() {
        let d = tmp_dir("bak2");
        let mut s = Store::new(d.clone());
        s.replace("tasks", vec![json!({"id": "a"})]).unwrap();
        s.replace("tasks", vec![json!({"id": "a"}), json!({"id": "b"})]).unwrap(); // trusted write: .bak = 1 record
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(d.join("tasks.json"), "{ broken").unwrap(); // damaged from outside after our write (other stamp)
        s.replace("tasks", vec![json!({"id": "z"})]).unwrap();
        let bak: Value = serde_json::from_str(&fs::read_to_string(d.join("tasks.json.bak")).unwrap()).unwrap();
        assert_eq!(bak.as_array().unwrap().len(), 1, "a damaged file never replaces the good .bak");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn warm_up_fills_the_cache_without_changing_anything() {
        let d = tmp_dir("warm");
        let mut s = Store::new(d.clone());
        s.replace("tasks", vec![json!({"id": "a"})]).unwrap();
        fs::write(d.join("notes.json"), r#"[{"id":"n"}]"#).unwrap();
        fs::write(d.join("tasks.json.bak"), "[]").unwrap();
        let mut s2 = Store::new(d.clone());
        assert_eq!(s2.json_files(), vec!["notes.json".to_string(), "tasks.json".to_string()]);
        for n in s2.json_files() { s2.warm(&n); }
        assert!(s2.stale(&[]).is_empty(), "warmed files are current");
        assert_eq!(s2.list("notes").len(), 1);
        assert_eq!(s2.list("tasks").len(), 1);
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn outside_change_is_picked_up_not_overwritten() {
        let d = tmp_dir("ext");
        let mut s = Store::new(d.clone());
        s.save("tasks", json!({"id": "a", "title": "mine"}), "t").unwrap();
        assert!(s.stale(&[]).is_empty());
        // another PC (OneDrive) adds a record
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(d.join("tasks.json"), r#"[{"id":"a","title":"mine"},{"id":"b","title":"from OneDrive"}]"#).unwrap();
        assert_eq!(s.stale(&[]), vec!["tasks.json".to_string()]);
        s.save("tasks", json!({"id": "c", "title": "new"}), "t").unwrap();
        let ids: Vec<String> = s.list("tasks").iter().map(|x| str_of(x, "id")).collect();
        assert_eq!(ids, vec!["a", "b", "c"]);
        assert!(s.stale(&[]).is_empty());
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn no_tmp_left_and_text_files_roundtrip() {
        let d = tmp_dir("tmp");
        let s = Store::new(d.clone());
        s.write_file("notes", "n1", "md", "# hi").unwrap();
        s.write_file("notes", "n1", "md", "# hi 2").unwrap();
        assert_eq!(s.read_file("notes", "n1", "md").unwrap(), "# hi 2");
        assert!(!d.join("notes").join("n1.md.tmp").exists());
        assert_eq!(fs::read_to_string(d.join("notes").join("n1.md.bak")).unwrap(), "# hi");
        assert!(s.write_file("../x", "n1", "md", "").is_err());
        assert!(s.write_file("notes", "../n1", "md", "").is_err());
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn unreadable_file_is_never_overwritten_with_an_empty_list() {
        let d = tmp_dir("lock");
        // a directory in place of the file: exists, cannot be read (stands in for a file locked by OneDrive / antivirus)
        fs::create_dir_all(d.join("tasks.json")).unwrap();
        let mut s = Store::new(d.clone());
        assert!(s.list("tasks").is_empty());
        assert!(s.save("tasks", json!({"title": "x"}), "t").is_err(), "not saved over something that was never read");
        assert!(s.read_file("notes", "n1", "md").unwrap().is_empty(), "missing note = empty");
        fs::create_dir_all(d.join("notes").join("n2.md")).unwrap();
        assert!(s.read_file("notes", "n2", "md").is_err(), "unreadable note is an error, not an empty text");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn binary_write_is_atomic_and_leaves_no_tmp() {
        let d = tmp_dir("bin");
        let f = d.join("media").join("a.png");
        write_bytes(&f, &[1, 2, 3, 255], false).unwrap();
        write_bytes(&f, &[9, 9], false).unwrap();
        assert_eq!(fs::read(&f).unwrap(), vec![9, 9]);
        assert!(!with_suffix(&f, ".tmp").exists());
        let _ = fs::remove_dir_all(d);
    }
}
