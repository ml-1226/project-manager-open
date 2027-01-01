// Generic data commands for all UI modules (collections, per-record files, JSON documents).
// A new feature module in the UI uses these – no new Rust code is needed. Vibecoded by Martin Lukacin
use crate::store::{check_name, Store};
use crate::{App, VERSION};
use serde_json::{json, Map, Value};
use std::sync::Arc;
use tauri::{Emitter, State, Window};

type S<'a> = State<'a, Arc<App>>;

fn prefix(col: &str) -> String {
    col.chars().next().unwrap_or('x').to_string()
}

fn doc_name(name: &str) -> Result<String, String> {
    let n = check_name(name)?;
    if n == "config" {
        return Err("reserved".into());
    }
    Ok(format!("{n}.json"))
}

/// Everything the UI needs at start: the collections the modules asked for + settings, mirror, bridge.
#[tauri::command(async)]
pub fn get_data(app: S, collections: Vec<String>, docs: Option<Vec<String>>) -> Result<Value, String> {
    let dir = app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone();
    let mut out = Map::new();
    {
        let mut st = app.store.lock().unwrap_or_else(|e| e.into_inner());
        for c in &collections {
            let c = check_name(c)?;
            out.insert(c.to_string(), Value::Array(st.list(c)));
        }
        let mut d = Map::new();
        for n in docs.unwrap_or_default() {
            let f = doc_name(&n)?;
            d.insert(n, st.read_json(&f, Value::Null));
        }
        out.insert("docs".into(), Value::Object(d));
        out.insert("settings".into(), st.read_json("settings.json", json!({"theme": "auto", "accent": "#6366f1", "lang": "sk"})));
        out.insert("mirror".into(), st.read_json("mail-mirror.json", Value::Null));
    }
    out.insert("version".into(), json!(VERSION));
    out.insert("dataDir".into(), json!(dir));
    out.insert("bridge".into(), app.bridge_status());
    Ok(Value::Object(out))
}

/// JSON files changed on disk from outside since the app read them (OneDrive, restored backup) – the UI reloads then
#[tauri::command(async)]
pub fn data_stale(app: S, collections: Vec<String>, docs: Option<Vec<String>>) -> Vec<String> {
    let mut names: Vec<String> = collections.into_iter().filter(|c| check_name(c).is_ok()).map(|c| format!("{c}.json")).collect();
    names.extend(docs.unwrap_or_default().iter().filter_map(|d| doc_name(d).ok()));
    names.push("settings.json".into());
    app.store.lock().unwrap_or_else(|e| e.into_inner()).stale(&names)
}

#[tauri::command(async)]
pub fn col_list(app: S, col: String) -> Result<Vec<Value>, String> {
    Ok(app.store.lock().unwrap_or_else(|e| e.into_inner()).list(check_name(&col)?))
}
#[tauri::command(async)]
pub fn col_save(app: S, w: Window, col: String, item: Value) -> Result<Value, String> {
    let r = {
    let c = check_name(&col)?;
    app.store.lock().unwrap_or_else(|e| e.into_inner()).save(c, item, &prefix(c))
    };
    if r.is_ok() {
        changed(&app, &w, &col);
    }
    r
}
#[tauri::command(async)]
pub fn col_upsert(app: S, w: Window, col: String, items: Vec<Value>) -> Result<Vec<Value>, String> {
    let r = {
    let c = check_name(&col)?;
    app.store.lock().unwrap_or_else(|e| e.into_inner()).upsert(c, items, &prefix(c))
    };
    if r.is_ok() {
        changed(&app, &w, &col);
    }
    r
}
#[tauri::command(async)]
pub fn col_remove(app: S, w: Window, col: String, ids: Vec<String>) -> Result<usize, String> {
    let r = {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).remove(check_name(&col)?, &ids)
    };
    if r.is_ok() {
        changed(&app, &w, &col);
    }
    r
}
#[tauri::command(async)]
pub fn col_replace(app: S, w: Window, col: String, items: Vec<Value>) -> Result<(), String> {
    let r = {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).replace(check_name(&col)?, items)
    };
    if r.is_ok() {
        changed(&app, &w, &col);
    }
    r
}
/// delete (set = null) or update (set = {...}) all records where field == value
#[tauri::command(async)]
pub fn col_where(app: S, w: Window, col: String, field: String, value: Value, set: Option<Value>) -> Result<Vec<String>, String> {
    let r = {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).where_eq(check_name(&col)?, &field, &value, set.filter(|s| !s.is_null()))
    };
    if r.is_ok() {
        changed(&app, &w, &col);
    }
    r
}

#[tauri::command(async)]
pub fn file_read(app: S, col: String, id: String, ext: String) -> Result<String, String> {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).read_file(&col, &id, &ext)
}
#[tauri::command(async)]
pub fn file_write(app: S, col: String, id: String, ext: String, text: String) -> Result<(), String> {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).write_file(&col, &id, &ext, &text)
}
#[tauri::command(async)]
pub fn file_remove(app: S, col: String, id: String, ext: String) -> Result<(), String> {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).remove_file(&col, &id, &ext)
}
#[tauri::command(async)]
pub fn file_search(app: S, col: String, ext: String, q: String) -> Result<Vec<Value>, String> {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).search_files(&col, &ext, &q)
}

#[tauri::command(async)]
pub fn doc_read(app: S, name: String) -> Result<Value, String> {
    let f = doc_name(&name)?;
    Ok(app.store.lock().unwrap_or_else(|e| e.into_inner()).read_json(&f, Value::Null))
}
#[tauri::command(async)]
pub fn doc_write(app: S, w: Window, name: String, value: Value) -> Result<(), String> {
    let r = {
    let f = doc_name(&name)?;
    app.store.lock().unwrap_or_else(|e| e.into_inner()).write_json(&f, value)
    };
    if r.is_ok() {
        changed(&app, &w, &name);
    }
    r
}

/// tell other windows (main ↔ sticky notes) that a collection changed
fn changed(app: &App, w: &Window, col: &str) {
    let _ = app.handle.emit("data-changed", json!({"col": col, "from": w.label()}));
}

/// what the UI remembers (view modes, sort orders, box layout …): one small JSON in the data folder instead of the
/// web view's localStorage – nothing stays in the user profile
const UI_STATE: &str = "ui-state.json";
#[tauri::command(async)]
pub fn ui_state_get(app: S) -> Value {
    app.store.lock().unwrap_or_else(|e| e.into_inner()).read_json(UI_STATE, json!({}))
}
/// patch: key → string (set) or null (remove); keys are merged into the file so several windows do not overwrite each other
#[tauri::command(async)]
pub fn ui_state_set(app: S, patch: Map<String, Value>) -> Result<(), String> {
    let mut st = app.store.lock().unwrap_or_else(|e| e.into_inner());
    let mut cur = match st.read_json(UI_STATE, json!({})) {
        Value::Object(o) => o,
        _ => Map::new(),
    };
    for (k, v) in patch {
        if k.is_empty() || k.len() > 200 {
            continue;
        }
        match v {
            Value::String(s) if s.len() <= 2 * 1024 * 1024 => {
                cur.insert(k, Value::String(s));
            }
            Value::Null => {
                cur.remove(&k);
            }
            _ => {}
        }
    }
    st.write_json(UI_STATE, Value::Object(cur))
}

pub fn reopen(app: &App, dir: std::path::PathBuf) {
    *app.store.lock().unwrap_or_else(|e| e.into_inner()) = Store::new(dir);
}

// ---------- binary media (GIFs, images) stored in <col>/<id>.<ext> ----------
fn media_ext(e: &str) -> Result<String, String> {
    let e = e.to_lowercase();
    match e.as_str() {
        "gif" | "png" | "jpg" | "jpeg" | "webp" => Ok(e),
        _ => Err(format!("unsupported image type: {e}")),
    }
}
fn media_path(app: &App, col: &str, id: &str, ext: &str) -> Result<std::path::PathBuf, String> {
    let ok_id = !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !ok_id {
        return Err("bad id".into());
    }
    let dir = app.store.lock().unwrap_or_else(|e| e.into_inner()).dir.join(check_name(col)?);
    Ok(dir.join(format!("{id}.{}", media_ext(ext)?)))
}
/// copy an image file chosen by the user into the data folder
#[tauri::command(async)]
pub fn blob_import(app: S, col: String, id: String, path: String) -> Result<Value, String> {
    let ext = std::path::Path::new(&path).extension().map(|e| e.to_string_lossy().to_string()).unwrap_or_default();
    let dst = media_path(&app, &col, &id, &ext)?;
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    if bytes.len() > 40 * 1024 * 1024 {
        return Err("file larger than 40 MB".into());
    }
    std::fs::create_dir_all(dst.parent().unwrap()).map_err(|e| e.to_string())?;
    crate::store::write_bytes(&dst, &bytes, false).map_err(|e| e.to_string())?;
    Ok(json!({"ext": media_ext(&ext)?, "size": bytes.len()}))
}
/// store pasted image data (base64)
#[tauri::command(async)]
pub fn blob_write(app: S, col: String, id: String, ext: String, b64: String) -> Result<usize, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()).map_err(|e| e.to_string())?;
    let dst = media_path(&app, &col, &id, &ext)?;
    std::fs::create_dir_all(dst.parent().unwrap()).map_err(|e| e.to_string())?;
    crate::store::write_bytes(&dst, &bytes, false).map_err(|e| e.to_string())?;
    Ok(bytes.len())
}
/// read an image as base64 (the UI turns it into a blob URL; works offline, no extra protocol)
#[tauri::command(async)]
pub fn blob_read(app: S, col: String, id: String, ext: String) -> Result<String, String> {
    use base64::Engine;
    let p = media_path(&app, &col, &id, &ext)?;
    let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}
#[tauri::command(async)]
pub fn blob_remove(app: S, col: String, id: String, ext: String) -> Result<(), String> {
    let p = media_path(&app, &col, &id, &ext)?;
    if p.exists() {
        let mut d = p.as_os_str().to_owned();
        d.push(".deleted");
        std::fs::rename(&p, std::path::PathBuf::from(d)).map_err(|e| e.to_string())?;
    }
    Ok(())
}
