// Project Manager Desktop – Rust (Tauri 2) backend: window, tray, local storage, Thunderbird bridge (127.0.0.1 only).
// Everything stays on this computer. Vibecoded by Martin Lukacin
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod addon;
mod ai;
mod speech;
mod autobackup;
mod datasafe;
mod extmods;
mod secrets;
mod bridge;
mod converter;
mod scripts;
mod scripts_lib;
mod script_runs;
mod updater;
mod xlsx;
mod office;
mod data;
mod excel;
mod files;
mod fsx;
mod store;
mod tmpdir;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use store::{now_ms, rnd, uid, Store};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, Theme, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
pub const DEFAULT_PORT: u16 = 47321;
pub const COLORS: [&str; 10] = ["#5b5fc7", "#e8590c", "#2f9e44", "#d6336c", "#1c7ed6", "#ae3ec9", "#f08c00", "#0ca678", "#7048e8", "#c92a2a"];

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    pub data_dir: String,
    pub token: String,
    pub port: u16,
    pub close_to_tray: Option<bool>,
    pub shortcut: Option<String>,
    #[serde(default)]
    pub sticky_shortcut: Option<String>,
    /// further global shortcuts of modules: name → accelerator ("inbox" → "CommandOrControl+Alt+I")
    #[serde(default)]
    pub extra_shortcuts: std::collections::BTreeMap<String, String>,
    /// "version|exe" the Windows shortcuts point to (updater::relink)
    #[serde(default)]
    pub linked: Option<String>,
}

pub struct App {
    pub handle: AppHandle,
    pub cfg: Mutex<Config>,
    cfg_path: PathBuf,
    pub store: Mutex<Store>,
    pub commands: Mutex<Vec<Value>>,
    pub bridge_seen: AtomicU64,
    pub bridge_gen: AtomicU64,
    pub bridge_port: bridge::PortSlot,
    pub bridge_error: Mutex<String>,
    /// pairing requests from the add-on: id → (status, created ms, client)
    pub pair: Mutex<std::collections::HashMap<String, (String, u64, String)>>,
    ui_ready: AtomicBool,
    start_hidden: bool,
    glass_window: AtomicBool,
    /// attachment requests sent to Thunderbird: request id → target folder
    pub downloads: Mutex<std::collections::HashMap<String, String>>,
    /// "task from e-mail" requests sent to Thunderbird: request id → created ms (the answer is handed to the UI and not stored)
    pub mail_req: Mutex<std::collections::HashMap<String, u64>>,
    /// secondary windows (sticky board, desktop notes) whose page has rendered (window_ready)
    pub ready_windows: Mutex<std::collections::HashSet<String>>,
}

impl App {
    pub fn bridge_status(&self) -> Value {
        let c = self.cfg.lock().unwrap_or_else(|e| e.into_inner());
        json!({"port": c.port, "token": c.token, "lastSeen": self.bridge_seen.load(Ordering::Relaxed),
            "error": *self.bridge_error.lock().unwrap_or_else(|e| e.into_inner()), "pending": self.commands.lock().unwrap_or_else(|e| e.into_inner()).len()})
    }
    fn save_cfg(&self) {
        let c = self.cfg.lock().unwrap_or_else(|e| e.into_inner()).clone();
        if let Some(d) = self.cfg_path.parent() {
            let _ = fs::create_dir_all(d);
        }
        // atomic (tmp + rename, previous copy as .bak): a power cut must never leave an empty config.json – the program would
        // forget the data folder and the add-on token
        let _ = store::write_bytes(&self.cfg_path, serde_json::to_string_pretty(&c).unwrap_or_default().as_bytes(), false);
    }
    fn close_to_tray(&self) -> bool {
        self.cfg.lock().unwrap_or_else(|e| e.into_inner()).close_to_tray.unwrap_or(true)
    }
    fn shortcut(&self) -> String {
        self.cfg.lock().unwrap_or_else(|e| e.into_inner()).shortcut.clone().unwrap_or_else(|| "CommandOrControl+Alt+Space".into())
    }
    /// global shortcut that opens the sticky-notes window
    fn sticky_shortcut(&self) -> String {
        self.cfg.lock().unwrap_or_else(|e| e.into_inner()).sticky_shortcut.clone().unwrap_or_else(|| "CommandOrControl+Alt+L".into())
    }
}

/// The web view runs in a private (in-memory) profile: no cookies, cache, localStorage, IndexedDB or history is
/// written to the user profile (what the UI remembers goes to the data folder – core/uistate.js). `PM_WEBVIEW_PROFILE=1`
/// brings the normal persistent profile back (only for debugging); every window must use the same setting.
fn webview_private() -> bool {
    std::env::var_os("PM_WEBVIEW_PROFILE").is_none()
}

pub(crate) type S<'a> = State<'a, Arc<App>>;

fn new_token() -> String {
    const A: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut r = rnd();
    let mut out = String::new();
    for i in 0..8 {
        if i == 4 {
            out.push('-');
        }
        out.push(A[(r % A.len() as u64) as usize] as char);
        r /= A.len() as u64;
        if r < 64 {
            r ^= rnd();
        }
    }
    out
}

pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}


// ---------------------------------------------------------------------
// commands for the UI
// ---------------------------------------------------------------------

#[tauri::command]
async fn pick_file(app: tauri::AppHandle, def: Option<String>) -> String {
    let mut d = app.dialog().file();
    if let Some(p) = def.filter(|p| !p.is_empty() && Path::new(p).exists()) {
        d = d.set_directory(p);
    }
    d.blocking_pick_file().and_then(|f| f.into_path().ok()).map(|p| p.to_string_lossy().to_string()).unwrap_or_default()
}

#[tauri::command]
fn save_settings(app: S, s: Value) -> Result<bool, String> {
    let mut st = app.store.lock().unwrap_or_else(|e| e.into_inner());
    let mut cur = st.read_json("settings.json", json!({}));
    if let (Some(c), Some(n)) = (cur.as_object_mut(), s.as_object()) {
        for (k, v) in n {
            c.insert(k.clone(), v.clone());
        }
    }
    st.write_json("settings.json", cur)?;
    drop(st);
    if let Some(theme) = s.get("theme").and_then(|t| t.as_str()) {
        apply_theme(&app.handle, theme);
    }
    Ok(true)
}

fn is_sk(app: &AppHandle) -> bool {
    app.try_state::<Arc<App>>().map(|a| a.store.lock().unwrap_or_else(|e| e.into_inner()).read_json("settings.json", json!({})).get("lang").and_then(|v| v.as_str()) != Some("en")).unwrap_or(true)
}

/// the colour behind the page – it shows while a window opens or grows (maximize), so it has to match the theme
fn window_bg(dark: bool) -> tauri::window::Color {
    if dark { tauri::window::Color(23, 24, 29, 255) } else { tauri::window::Color(246, 247, 251, 255) }
}

fn apply_theme(app: &AppHandle, theme: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let forced = match theme {
            "dark" => Some(Theme::Dark),
            "light" => Some(Theme::Light),
            _ => None,
        };
        let _ = w.set_theme(forced);
        let glass = app.try_state::<Arc<App>>().map(|a| a.glass_window.load(Ordering::SeqCst)).unwrap_or(false);
        if !glass {
            let _ = w.set_background_color(Some(window_bg(forced.or_else(|| w.theme().ok()) == Some(Theme::Dark))));
        }
    }
}

#[tauri::command]
fn bridge_status(app: S) -> Value {
    app.bridge_status()
}

/// ask Thunderbird to send one attachment of a mail; it is saved into `dir` (event "attachment-saved")
#[tauri::command]
fn request_attachment(app: S, hmid: String, part: String, name: String, key: String, dir: String) -> Result<String, String> {
    if !std::path::Path::new(&dir).is_dir() {
        return Err("folder not found".into());
    }
    let req = uid("r");
    app.downloads.lock().unwrap_or_else(|e| e.into_inner()).insert(req.clone(), dir);
    let mut q = app.commands.lock().unwrap_or_else(|e| e.into_inner());
    q.push(json!({"id": uid("c"), "t": now_ms(), "type": "saveAttachment", "hmid": hmid, "part": part, "name": name, "key": key, "req": req}));
    Ok(req)
}
/// ask Thunderbird for the text of ONE mail (`hmid`, or "" = the mail selected in Thunderbird) for "task from e-mail".
/// The answer arrives at /api/mail-text and goes to the UI as the event "mail-text"; the app never writes it to disk.
#[tauri::command]
fn request_mail_text(app: S, hmid: String) -> Result<String, String> {
    if now_ms().saturating_sub(app.bridge_seen.load(Ordering::Relaxed)) > 15000 {
        return Err("Thunderbird is not connected".into());
    }
    let req = uid("m");
    let now = now_ms();
    {
        let mut m = app.mail_req.lock().unwrap_or_else(|e| e.into_inner());
        m.retain(|_, t| now.saturating_sub(*t) < 60_000);
        m.insert(req.clone(), now);
    }
    app.commands.lock().unwrap_or_else(|e| e.into_inner()).push(json!({"id": uid("c"), "t": now, "type": "mailText", "hmid": hmid.chars().take(300).collect::<String>(), "req": req}));
    Ok(req)
}
#[tauri::command]
fn bridge_command(app: S, cmd: Value) -> Value {
    let mut c = cmd;
    c["id"] = json!(uid("c"));
    c["t"] = json!(now_ms());
    let mut q = app.commands.lock().unwrap_or_else(|e| e.into_inner());
    q.push(c);
    let n = q.len();
    if n > 50 {
        q.drain(0..n - 50);
    }
    json!({"queued": true, "connected": now_ms().saturating_sub(app.bridge_seen.load(Ordering::Relaxed)) < 15000})
}

#[tauri::command]
fn pair_answer(app: S, id: String, ok: bool) {
    if let Some(r) = app.pair.lock().unwrap_or_else(|e| e.into_inner()).get_mut(&id) {
        r.0 = if ok { "approved".into() } else { "denied".into() };
    }
}

#[tauri::command]
fn new_pairing_token(app: S) -> Value {
    app.cfg.lock().unwrap_or_else(|e| e.into_inner()).token = new_token();
    app.save_cfg();
    app.bridge_status()
}

#[tauri::command]
fn set_port(app: S, port: u32) -> Value {
    if (1024..=65535).contains(&port) {
        app.cfg.lock().unwrap_or_else(|e| e.into_inner()).port = port as u16;
        app.save_cfg();
        bridge::start(app.inner().clone());
    }
    app.bridge_status()
}

#[tauri::command]
fn open_path(app: S, p: String) -> Result<(), String> {
    if p.is_empty() {
        return Ok(());
    }
    if runs_code(&p) {
        return Err("blocked: programs and scripts are not opened from the app – open the folder instead".into());
    }
    app.handle.opener().open_path(p, None::<&str>).map_err(|e| e.to_string())
}

/// a document in ONLYOFFICE Desktop Editors (when installed)
#[tauri::command]
fn office_open(path: String) -> Result<(), String> {
    let f = Path::new(&path);
    let ext = f.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if !f.is_file() || !["docx", "doc", "docm", "xlsx", "xls", "xlsm", "pptx", "ppt", "odt", "ods", "odp", "csv", "rtf", "txt", "pdf"].contains(&ext.as_str()) {
        return Err("not a document".into());
    }
    let exe = ["ProgramFiles", "ProgramFiles(x86)"]
        .iter()
        .filter_map(|v| std::env::var_os(v))
        .map(|d| Path::new(&d).join("ONLYOFFICE").join("DesktopEditors").join("DesktopEditors.exe"))
        .find(|p| p.is_file())
        .ok_or("ONLYOFFICE not installed")?;
    std::process::Command::new(exe).arg(f).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// files that would run code when "opened" (a link in a note, a task attachment …) – shown in the folder instead
fn runs_code(p: &str) -> bool {
    const EXT: &[&str] = &[
        "exe", "com", "scr", "pif", "bat", "cmd", "ps1", "psm1", "psd1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "hta", "msi", "msp", "msc",
        "lnk", "url", "reg", "cpl", "jar", "dll", "appref-ms", "application", "gadget", "sh", "desktop", "appimage", "run",
    ];
    let name = Path::new(p.trim()).file_name().map(|n| n.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    let name = name.trim_end_matches(['.', ' ']);
    match name.rsplit_once('.') {
        Some((_, e)) => EXT.contains(&e),
        None => is_executable(Path::new(p.trim())),
    }
}
#[cfg(unix)]
fn is_executable(p: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    p.is_file() && fs::metadata(p).map(|m| m.permissions().mode() & 0o111 != 0).unwrap_or(false)
}
#[cfg(not(unix))]
fn is_executable(_: &Path) -> bool {
    false
}

#[tauri::command]
fn open_url(app: S, url: String) -> Result<(), String> {
    let l = url.to_ascii_lowercase();
    if l.starts_with("http://") || l.starts_with("https://") || l.starts_with("mailto:") || l.starts_with("msteams:") {
        app.handle.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
    } else {
        Err("blocked".into())
    }
}

#[tauri::command]
async fn pick_folder(app: tauri::AppHandle, def: Option<String>) -> String {
    let mut d = app.dialog().file();
    if let Some(p) = def.filter(|p| !p.is_empty() && Path::new(p).exists()) {
        d = d.set_directory(p);
    }
    d.blocking_pick_folder().and_then(|f| f.into_path().ok()).map(|p| p.to_string_lossy().to_string()).unwrap_or_default()
}

/// folders that must never be used as the data folder itself (home, Desktop, Documents, Downloads …)
pub fn special_dirs(h: &AppHandle) -> Vec<PathBuf> {
    let p = h.path();
    [p.home_dir(), p.desktop_dir(), p.document_dir(), p.download_dir(), p.picture_dir(), p.video_dir(), p.audio_dir(), p.public_dir()]
        .into_iter()
        .flatten()
        .collect()
}

fn copy_missing(from: &Path, to: &Path) -> std::io::Result<()> {
    copy_missing_in(from, to, 0)
}

/// copy what is missing in `to`; never follows links (OneDrive / junction loops) and stops at a sane depth,
/// so a bad folder choice ends in an error instead of endless recursion
fn copy_missing_in(from: &Path, to: &Path, depth: u32) -> std::io::Result<()> {
    if depth > 24 {
        return Err(std::io::Error::new(std::io::ErrorKind::Other, "folders nested too deeply"));
    }
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)? {
        let e = e?;
        let t = e.file_type()?;
        if t.is_symlink() || (depth == 0 && e.file_name() == datasafe::BACKUPS) {
            continue; // backups stay where they are – never copied into a backup / a new data folder
        }
        let (a, b) = (e.path(), to.join(e.file_name()));
        if t.is_dir() {
            if a == to {
                continue; // the destination lies inside the source
            }
            copy_missing_in(&a, &b, depth + 1)?;
        } else if !b.exists() {
            fs::copy(&a, &b)?;
        }
    }
    Ok(())
}

/// size of a folder for the "copy data" confirmation: { files, bytes, tooBig } (counting stops at the backup limits)
#[tauri::command]
async fn data_dir_stats(app: S<'_>) -> Result<Value, String> {
    let cur = PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone());
    let (files, bytes, big) = datasafe::stats(&cur);
    Ok(json!({ "dir": cur.to_string_lossy(), "files": files, "bytes": bytes, "tooBig": big }))
}

#[tauri::command]
async fn move_data_dir(app: S<'_>, dir: String, copy: Option<bool>) -> Result<Value, String> {
    if !dir.is_empty() {
        let cur = PathBuf::from(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone());
        // never the Desktop / Documents / home itself – a subfolder of it
        let new = datasafe::safe_dir(Path::new(&dir), &special_dirs(&app.handle));
        fs::create_dir_all(&new).map_err(|e| format!("cannot use the folder {}: {e}", new.display()))?;
        // only switching by default (opens the data already there, or starts empty); copying is an explicit option
        let (cc, nc) = (fs::canonicalize(&cur).ok(), fs::canonicalize(&new).ok());
        if cc != nc && copy.unwrap_or(false) {
            if let (Some(c), Some(n)) = (&cc, &nc) {
                if n.starts_with(c) {
                    return Err(format!("the new folder {} is inside the current data folder – choose a separate folder", new.display()));
                }
                if c.starts_with(n) {
                    return Err(format!("the new folder {} contains the current data folder – choose a separate folder", new.display()));
                }
            }
            if cur.exists() {
                if datasafe::too_big(&cur) {
                    return Err(format!("the current data folder {} is unusually large (more than {} files or 1 GB) – copy it by hand and keep the old folder", cur.display(), datasafe::MAX_FILES));
                }
                copy_missing(&cur, &new).map_err(|e| format!("copying the data failed: {e}"))?;
            }
        }
        app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir = new.to_string_lossy().to_string();
        app.save_cfg();
        data::reopen(&app, new);
    }
    Ok(json!({"dataDir": app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone()}))
}

/// y-m-d h:m from a unix time (UTC), no date crate needed
pub fn stamp(ms: u64) -> String {
    let secs = ms / 1000;
    let days = (secs / 86400) as i64;
    let (h, m) = ((secs % 86400) / 3600, (secs % 3600) / 60);
    let z = days + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let mo = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if mo <= 2 { 1 } else { 0 };
    format!("{y:04}-{mo:02}-{d:02}-{h:02}-{m:02}")
}

#[tauri::command(async)]
fn backup(app: S) -> Result<String, String> {
    let dir = app.cfg.lock().unwrap_or_else(|e| e.into_inner()).data_dir.clone();
    if datasafe::too_big(Path::new(&dir)) {
        return Err(format!("the data folder {dir} is unusually large (more than {} files or 1 GB) – not copying it", datasafe::MAX_FILES));
    }
    let dest = format!("{dir} backup {}", stamp(now_ms()));
    copy_missing(Path::new(&dir), Path::new(&dest)).map_err(|e| e.to_string())?;
    Ok(dest)
}

/// (re)register every global shortcut: quick task, sticky notes, the modules' extra ones.
/// Returns those Windows refused (usually taken by another program).
fn register_shortcuts(h: &AppHandle, app: &App) -> Vec<String> {
    let mut failed = vec![];
    let gs = h.global_shortcut();
    let _ = gs.unregister_all();
    let mut seen = std::collections::HashSet::new();
    let mut list = vec![app.shortcut(), app.sticky_shortcut()];
    list.extend(app.cfg.lock().unwrap_or_else(|e| e.into_inner()).extra_shortcuts.values().cloned());
    for s in list {
        if !s.is_empty() && seen.insert(s.clone()) {
            if let Err(e) = gs.register(s.as_str()) {
                eprintln!("shortcut {s}: {e}");
                failed.push(s);
            }
        }
    }
    failed
}

#[tauri::command]
fn notify(app: S, title: String, body: String) {
    let _ = app.handle.notification().builder().title(title).body(body).show();
}

#[tauri::command]
fn app_options(app: S) -> Value {
    json!({"closeToTray": app.close_to_tray(), "shortcut": app.shortcut(), "stickyShortcut": app.sticky_shortcut(), "extraShortcuts": app.cfg.lock().unwrap_or_else(|e| e.into_inner()).extra_shortcuts.clone(),
        "autostart": app.handle.autolaunch().is_enabled().unwrap_or(false), "platform": std::env::consts::OS})
}

#[tauri::command]
fn set_app_options(app: S, o: Value) -> Result<Value, String> {
    if let Some(b) = o.get("closeToTray").and_then(|v| v.as_bool()) {
        app.cfg.lock().unwrap_or_else(|e| e.into_inner()).close_to_tray = Some(b);
    }
    let mut failed: Vec<String> = vec![];
    let s1 = o.get("shortcut").and_then(|v| v.as_str()).map(|s| s.trim().to_string());
    let s2 = o.get("stickyShortcut").and_then(|v| v.as_str()).map(|s| s.trim().to_string());
    let ex: Option<Vec<(String, String)>> = o.get("extraShortcuts").and_then(|v| v.as_object())
        .map(|m| m.iter().map(|(k, v)| (k.clone(), v.as_str().unwrap_or("").trim().to_string())).collect());
    if s1.is_some() || s2.is_some() || ex.is_some() {
        // check every new accelerator first, so a typo does not leave the old ones unregistered
        let mut all: Vec<&String> = s1.iter().chain(s2.iter()).collect();
        if let Some(e) = &ex { all.extend(e.iter().map(|(_, v)| v)); }
        // only the shortcuts changed now are reported as refused by Windows, not other ones that were taken before
        let changed: Vec<String> = all.iter().map(|s| s.to_string()).collect();
        for s in all {
            if !s.is_empty() && s.parse::<tauri_plugin_global_shortcut::Shortcut>().is_err() {
                return Err(format!("shortcut: {s}"));
            }
        }
        {
            let mut cfg = app.cfg.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(a) = s1 { cfg.shortcut = Some(a); }
            if let Some(b) = s2 { cfg.sticky_shortcut = Some(b); }
            // an empty value is kept: it means "switched off", a module must not put its default back
            for (k, v) in ex.unwrap_or_default() {
                cfg.extra_shortcuts.insert(k, v);
            }
        }
        failed = register_shortcuts(&app.handle, &app).into_iter().filter(|s| changed.contains(s)).collect();
    }
    if let Some(b) = o.get("autostart").and_then(|v| v.as_bool()) {
        let al = app.handle.autolaunch();
        let r = if b { al.enable() } else { al.disable() };
        r.map_err(|e| format!("autostart: {e}"))?;
    }
    app.save_cfg();
    if !failed.is_empty() {
        return Err(format!("shortcut: {}", failed.join(", ")));
    }
    Ok(app_options(app))
}

/// The UI calls this after its first render, so the window never flashes white.
#[tauri::command]
fn ui_ready(app: S) {
    if !app.ui_ready.swap(true, Ordering::SeqCst) && !app.start_hidden {
        show_main(&app.handle);
    }
}

/// UI scale for different screen sizes / resolutions (native webview zoom, keeps the whiteboard exact)
#[tauri::command]
fn set_zoom(app: S, z: f64) {
    if let Some(w) = app.handle.get_webview_window("main") {
        let _ = w.set_zoom(z.clamp(0.7, 1.6));
    }
}

/// small always-on-top window with the sticky notes (like Microsoft Sticky Notes)
/// a project in its own window (e.g. on the second monitor) – the same app, opened on that project
#[tauri::command]
async fn open_project_window(app: S<'_>, id: String, title: String) -> Result<(), String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("bad id".into());
    }
    let label = format!("proj-{}", id.replace(['-', '_'], ""));
    if let Some(w) = app.handle.get_webview_window(&label) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(&app.handle, &label, WebviewUrl::App(format!("index.html#project={id}").into()))
        .incognito(webview_private())
        .title(format!("{title} – Project Manager"))
        .inner_size(1100.0, 800.0)
        .min_inner_size(520.0, 400.0)
        .decorations(false)
        .shadow(true)
        .background_color(window_bg(app.handle.get_webview_window("main").and_then(|w| w.theme().ok()) == Some(Theme::Dark)))
        .on_navigation(|url| is_internal(url))
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// a module's tool in its own small always-on-top window ("#tool=<name>", registry `windows`)
fn open_tool_window(h: &AppHandle, name: &str) -> Result<(), String> {
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("bad name".into());
    }
    let label = format!("tool-{name}");
    if let Some(w) = h.get_webview_window(&label) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    let dark = h.get_webview_window("main").and_then(|w| w.theme().ok()) == Some(Theme::Dark);
    WebviewWindowBuilder::new(h, &label, WebviewUrl::App(format!("index.html#tool={name}").into()))
        .incognito(webview_private())
        .title("Project Manager")
        .inner_size(390.0, 700.0)
        .min_inner_size(300.0, 420.0)
        .decorations(false)
        .shadow(true)
        .visible(false) // shown by the page once it has rendered
        .always_on_top(true)
        .background_color(window_bg(dark))
        .on_navigation(|url| is_internal(url))
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}
// async: creating a WebView2 window on the main thread blocks
#[tauri::command]
async fn tool_window(app: S<'_>, name: String) -> Result<(), String> {
    open_tool_window(&app.handle, &name)
}

pub fn open_sticky_window(h: &AppHandle) -> Result<(), String> {
    if let Some(w) = h.get_webview_window("sticky") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(h, "sticky", WebviewUrl::App("index.html#sticky".into()))
        .incognito(webview_private())
        .title(if is_sk(h) { "Project Manager – lístky" } else { "Project Manager – sticky notes" })
        .inner_size(380.0, 560.0)
        .min_inner_size(280.0, 300.0)
        .decorations(false)
        .shadow(true)
        .visible(false) // shown by the page itself once it has rendered (no white flash)
        .always_on_top(true)
        .on_navigation(|url| is_internal(url))
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}
/// how a desktop note sits on the screen: "top" = always on top (floating), "normal", "bottom" = stays on the
/// desktop under other windows (like a widget); locked = cannot be moved or resized
fn apply_note_mode(w: &tauri::WebviewWindow, mode: &str, locked: bool) {
    let _ = w.set_always_on_top(mode == "top");
    let _ = w.set_always_on_bottom(mode == "bottom");
    let _ = w.set_resizable(!locked);
}
fn note_label(id: &str) -> Result<String, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("bad id".into());
    }
    Ok(format!("note-{id}"))
}
/// one sticky note as its own small frameless window on the desktop (like Microsoft Sticky Notes).
/// Must not run on the main thread (WebView2 creation would block) – callers spawn it.
pub fn open_note_window(h: &AppHandle, id: &str, mode: &str, locked: bool) -> Result<(), String> {
    let label = note_label(id)?;
    let app = h.state::<Arc<App>>();
    if let Some(w) = h.get_webview_window(&label) {
        if app.ready_windows.lock().unwrap_or_else(|e| e.into_inner()).contains(&label) {
            apply_note_mode(&w, mode, locked);
            let _ = w.show();
            let _ = w.set_focus();
            return Ok(());
        }
        // a window whose page never finished loading (empty, stuck) is created again
        let _ = w.destroy();
    }
    app.ready_windows.lock().unwrap_or_else(|e| e.into_inner()).remove(&label);
    WebviewWindowBuilder::new(h, &label, WebviewUrl::App(format!("index.html#note={id}").into()))
        .incognito(webview_private())
        .title(if is_sk(h) { "Project Manager – lístok" } else { "Project Manager – sticky note" })
        .inner_size(290.0, 290.0)
        .min_inner_size(180.0, 140.0)
        .decorations(false)
        .shadow(true)
        .visible(false)
        .skip_taskbar(true)
        .always_on_top(mode == "top")
        .always_on_bottom(mode == "bottom")
        .resizable(!locked)
        .on_navigation(|url| is_internal(url))
        .build()
        .map_err(|e| e.to_string())?;
    // safety net: a note that does not report ready is still shown (then Alt+F4 / tray → close notes work)
    let h2 = h.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(6));
        let ready = h2.state::<Arc<App>>().ready_windows.lock().unwrap_or_else(|e| e.into_inner()).contains(&label);
        if !ready {
            if let Some(w) = h2.get_webview_window(&label) {
                let _ = w.show();
            }
        }
    });
    Ok(())
}
fn destroy_note(app: &App, label: &str) {
    use tauri_plugin_window_state::{AppHandleExt, StateFlags};
    // remember position / size before the window goes away
    let _ = app.handle.save_window_state(StateFlags::all() - StateFlags::VISIBLE - StateFlags::DECORATIONS);
    if let Some(w) = app.handle.get_webview_window(label) {
        let _ = w.destroy();
    }
    app.ready_windows.lock().unwrap_or_else(|e| e.into_inner()).remove(label);
}
#[tauri::command]
fn note_window(app: S, id: String, open: bool, on_top: Option<bool>, mode: Option<String>, locked: Option<bool>) -> Result<(), String> {
    let label = note_label(&id)?;
    if open {
        let h = app.handle.clone();
        let mode = mode.unwrap_or_else(|| if on_top.unwrap_or(false) { "top".into() } else { "normal".into() });
        let locked = locked.unwrap_or(false);
        tauri::async_runtime::spawn(async move {
            let _ = open_note_window(&h, &id, &mode, locked);
        });
        return Ok(());
    }
    destroy_note(&app, &label);
    Ok(())
}
/// close every desktop note window (switching the feature off, tray menu)
#[tauri::command]
fn close_note_windows(app: S) {
    close_all_notes(&app);
}
fn close_all_notes(app: &App) {
    let labels: Vec<String> = app.handle.webview_windows().into_keys().filter(|l| l.starts_with("note-")).collect();
    for l in labels {
        destroy_note(app, &l);
    }
}
#[tauri::command]
fn note_on_top(app: S, id: String, on: bool) {
    if let Some(w) = app.handle.get_webview_window(&format!("note-{id}")) {
        apply_note_mode(&w, if on { "top" } else { "normal" }, false);
    }
}
/// mode "top" | "normal" | "bottom", locked = no moving / resizing
#[tauri::command]
fn note_mode(app: S, id: String, mode: String, locked: bool) {
    if let Some(w) = app.handle.get_webview_window(&format!("note-{id}")) {
        apply_note_mode(&w, &mode, locked);
    }
}
#[tauri::command]
fn show_app(app: S) {
    show_main(&app.handle);
}

#[tauri::command]
fn open_sticky(app: S) -> Result<(), String> {
    let h = app.handle.clone();
    tauri::async_runtime::spawn(async move {
        let _ = open_sticky_window(&h);
    });
    Ok(())
}
fn apply_glass(w: &tauri::WebviewWindow, mode: &str) {
    use tauri::window::{Effect, EffectsBuilder};
    let fx = match mode {
        "mica" => Some(EffectsBuilder::new().effect(Effect::Mica).build()),
        "acrylic" => Some(EffectsBuilder::new().effect(Effect::Acrylic).build()),
        _ => None,
    };
    let _ = w.set_effects(fx);
}
/// "ok" = applied now, "restart" = the window has to be re-created (transparency is fixed when it is built)
#[tauri::command]
fn set_glass(app: S, mode: String) -> String {
    let Some(w) = app.handle.get_webview_window("main") else { return "ok".into() };
    if mode != "off" && !app.glass_window.load(Ordering::SeqCst) {
        return "restart".into();
    }
    apply_glass(&w, &mode);
    "ok".into()
}
#[tauri::command]
fn restart_app(app: S) {
    app.handle.restart();
}
/// a secondary window (sticky board / note) shows itself after its first render
#[tauri::command]
fn window_ready(app: S, w: tauri::WebviewWindow) {
    app.ready_windows.lock().unwrap_or_else(|e| e.into_inner()).insert(w.label().to_string());
    let _ = w.show();
    let _ = w.set_focus();
}
#[tauri::command]
fn window_ctl(w: tauri::WebviewWindow, action: String) {
    match action.as_str() {
        "min" => { let _ = w.minimize(); }
        "close" => { let _ = w.close(); }
        "top-on" => { let _ = w.set_always_on_top(true); }
        "top-off" => { let _ = w.set_always_on_top(false); }
        _ => {}
    }
}
#[tauri::command]
fn sticky_on_top(app: S, on: bool) {
    if let Some(w) = app.handle.get_webview_window("sticky") {
        let _ = w.set_always_on_top(on);
    }
}

#[tauri::command]
fn quit(app: S) {
    app.handle.exit(0);
}

// ---------------------------------------------------------------------
// setup
// ---------------------------------------------------------------------

fn load_app(handle: &AppHandle, start_hidden: bool) -> Arc<App> {
    // development / testing: PM_DATA_DIR=<folder> runs on a separate data folder with its own config
    // (the user's real config and data are not touched)
    let dev_dir = std::env::var("PM_DATA_DIR").ok().filter(|d| !d.trim().is_empty());
    let cfg_path = match &dev_dir {
        Some(d) => PathBuf::from(d).join("config.dev.json"),
        None => handle.path().app_config_dir().unwrap_or_else(|_| PathBuf::from(".")).join("config.json"),
    };
    let read = |p: &Path| fs::read_to_string(p).ok().and_then(|t| serde_json::from_str::<Config>(&t).ok());
    let mut bak_path = cfg_path.clone().into_os_string();
    bak_path.push(".bak");
    let mut cfg: Config = read(&cfg_path).or_else(|| {
        // damaged config.json: keep it for a look and continue with the last good copy instead of forgetting the data folder
        if cfg_path.exists() {
            let _ = fs::copy(&cfg_path, cfg_path.with_extension("json.corrupt"));
        }
        read(Path::new(&bak_path))
    }).unwrap_or_default();
    if let Some(d) = &dev_dir {
        cfg.data_dir = d.clone();
    }
    if cfg.data_dir.is_empty() {
        let base = handle.path().document_dir().or_else(|_| handle.path().home_dir()).unwrap_or_else(|_| PathBuf::from("."));
        cfg.data_dir = base.join("Project Manager Data").to_string_lossy().to_string();
    }
    // a config that points at the Desktop / Documents / home / a drive root (picked by mistake) would make the app
    // copy and back up the whole profile: use a subfolder of it instead
    if dev_dir.is_none() {
        let fixed = datasafe::safe_dir(Path::new(&cfg.data_dir), &special_dirs(handle));
        if fixed != Path::new(&cfg.data_dir) {
            eprintln!("data folder {} is a system folder – using {}", cfg.data_dir, fixed.display());
            cfg.data_dir = fixed.to_string_lossy().to_string();
        }
    }
    if cfg.token.is_empty() {
        cfg.token = new_token();
    }
    if cfg.port == 0 {
        cfg.port = DEFAULT_PORT;
    }
    let store = Store::new(PathBuf::from(&cfg.data_dir));
    let app = Arc::new(App {
        handle: handle.clone(),
        cfg: Mutex::new(cfg),
        cfg_path,
        store: Mutex::new(store),
        commands: Mutex::new(vec![]),
        bridge_seen: AtomicU64::new(0),
        bridge_gen: AtomicU64::new(0),
        bridge_port: bridge::PortSlot::new(),
        bridge_error: Mutex::new(String::new()),
        pair: Mutex::new(Default::default()),
        ui_ready: AtomicBool::new(false),
        start_hidden,
        glass_window: AtomicBool::new(false),
        downloads: Mutex::new(std::collections::HashMap::new()),
        mail_req: Mutex::new(std::collections::HashMap::new()),
        ready_windows: Mutex::new(Default::default()),
    });
    app.save_cfg();
    app
}

fn is_internal(url: &tauri::Url) -> bool {
    match url.scheme() {
        "tauri" | "asset" | "ipc" | "data" | "blob" | "about" => true,
        "http" | "https" => matches!(url.host_str(), Some("tauri.localhost") | Some("ipc.localhost") | Some("localhost") | Some("pmoffice.localhost")) && url.port().is_none(),
        _ => false,
    }
}

/// first start of a new version: desktop / Start menu / taskbar shortcuts and "start with Windows" follow this exe
fn adopt_shortcuts(app: Arc<App>) {
    let Ok(exe) = std::env::current_exe() else { return };
    let linked = app.cfg.lock().unwrap_or_else(|e| e.into_inner()).linked.clone();
    let Some(now) = updater::relink(linked.as_deref(), &exe, env!("CARGO_PKG_VERSION")) else { return };
    std::thread::spawn(move || {
        updater::adopt_folders(linked.as_deref(), &exe);
        let auto = app.handle.autolaunch();
        if auto.is_enabled().unwrap_or(false) {
            let _ = auto.enable();
        }
        if updater::make_shortcuts(&exe) {
            app.cfg.lock().unwrap_or_else(|e| e.into_inner()).linked = Some(now);
            app.save_cfg();
        }
    });
}

fn build_tray(app: &AppHandle, sk: bool) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", if sk { "Otvoriť Project Manager" } else { "Open Project Manager" }, true, None::<&str>)?;
    let quick = MenuItem::with_id(app, "quick", if sk { "＋ Rýchla úloha" } else { "＋ Quick task" }, true, None::<&str>)?;
    let sticky = MenuItem::with_id(app, "sticky", if sk { "🗒 Lístky" } else { "🗒 Sticky notes" }, true, None::<&str>)?;
    let today = MenuItem::with_id(app, "today", if sk { "Dnes" } else { "Today" }, true, None::<&str>)?;
    let notes_close = MenuItem::with_id(app, "notes_close", if sk { "Zavrieť lístky na ploche" } else { "Close desktop notes" }, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", if sk { "Ukončiť" } else { "Quit" }, true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&open, &today, &quick, &sticky, &notes_close, &sep, &quit])?;
    TrayIconBuilder::with_id("main")
        .icon(app.default_window_icon().cloned().expect("icon"))
        .tooltip("Project Manager")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "open" => show_main(app),
            "today" => {
                show_main(app);
                let _ = app.emit("navigate", json!({"view": "today"}));
            }
            "quick" => {
                show_main(app);
                let _ = app.emit("quick-add", json!({}));
            }
            "sticky" => {
                let h = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = open_sticky_window(&h);
                });
            }
            "notes_close" => {
                // safety net: closes every desktop note; the app marks them as "not on the desktop"
                let a = app.state::<Arc<App>>();
                close_all_notes(&a);
                let _ = app.emit("notes-closed", json!({}));
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

fn main() {
    let start_hidden = std::env::args().any(|a| a == "--hidden");
    tauri::Builder::default()
        // module files for the UI (core/extmods.js imports http://pmmod.localhost/<source>/<id>/module.js)
        .register_uri_scheme_protocol("pmmod", |ctx, req| {
            let app = ctx.app_handle().state::<Arc<App>>();
            let (status, mime, body) = extmods::serve(&app, req.uri().path());
            tauri::http::Response::builder()
                .status(status)
                .header("Content-Type", mime)
                .header("Access-Control-Allow-Origin", "*")
                .header("Cache-Control", "no-store")
                .body(body)
                .unwrap()
        })
        // the offline document editors (office.rs): their own origin and a policy without network access
        .register_uri_scheme_protocol("pmoffice", |ctx, req| {
            let (status, mime, body) = office::serve(ctx.app_handle(), req.uri().path());
            tauri::http::Response::builder()
                .status(status)
                .header("Content-Type", mime)
                .header("Content-Security-Policy", office::CSP)
                .header("X-Content-Type-Options", "nosniff")
                .body(body)
                .unwrap()
        })
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        // position and size are remembered, visibility not (autostart with --hidden must stay hidden)
        .plugin(tauri_plugin_window_state::Builder::default().with_state_flags(tauri_plugin_window_state::StateFlags::all() - tauri_plugin_window_state::StateFlags::VISIBLE - tauri_plugin_window_state::StateFlags::DECORATIONS).build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, sc, ev| {
                    if ev.state() != ShortcutState::Pressed {
                        return;
                    }
                    // sticky notes → notes window; a module's shortcut → "global-shortcut" {name}; else quick task
                    let me = app.state::<Arc<App>>();
                    let is = |s: &str| s.parse::<tauri_plugin_global_shortcut::Shortcut>().map(|x| &x == sc).unwrap_or(false);
                    let extra = me.cfg.lock().unwrap_or_else(|e| e.into_inner()).extra_shortcuts.iter().find(|(_, v)| is(v)).map(|(k, _)| k.clone());
                    if is(&me.sticky_shortcut()) {
                        let h = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = open_sticky_window(&h);
                        });
                    } else if let Some(tool) = extra.as_deref().and_then(|n| n.strip_prefix("tool-")) {
                        // "tool-<name>": the tool's own window, without bringing up the whole app
                        let (h, tool) = (app.clone(), tool.to_string());
                        tauri::async_runtime::spawn(async move {
                            let _ = open_tool_window(&h, &tool);
                        });
                    } else if let Some(name) = extra {
                        show_main(app);
                        let _ = app.emit("global-shortcut", json!({ "name": name }));
                    } else {
                        show_main(app);
                        let _ = app.emit("quick-add", json!({}));
                    }
                })
                .build(),
        )
        .setup(move |a| {
            let handle = a.handle().clone();
            // clean-up of old scratch files (reads the whole system temp folder) must not delay the window: own thread
            std::thread::spawn(|| tmpdir::sweep(std::time::Duration::from_secs(600)));
            let app = load_app(&handle, start_hidden);
            a.manage(app.clone());
            bridge::start(app.clone());

            let settings = app.store.lock().unwrap_or_else(|e| e.into_inner()).read_json("settings.json", json!({}));
            let sk = settings.get("lang").and_then(|v| v.as_str()) != Some("en");
            let dark = settings.get("theme").and_then(|v| v.as_str()) == Some("dark");

            // Windows 11 look: Mica / Acrylic behind a slightly see-through UI (Settings → Appearance)
            let glass = settings.get("glass").and_then(|v| v.as_str()).unwrap_or("off").to_string();
            let glass_on = glass != "off";
            app.glass_window.store(glass_on, Ordering::SeqCst);
            let w = WebviewWindowBuilder::new(a, "main", WebviewUrl::App("index.html".into()))
                .incognito(webview_private())
                .title("Project Manager")
                .inner_size(1440.0, 900.0)
                .min_inner_size(800.0, 560.0)
                .decorations(false)
                .shadow(true)
                .visible(false)
                .transparent(glass_on)
                .background_color(if glass_on { tauri::window::Color(0, 0, 0, 0) } else { window_bg(dark) })
                .on_navigation(|url| {
                    if is_internal(url) {
                        return true;
                    }
                    false
                })
                .build()?;
            apply_theme(&handle, settings.get("theme").and_then(|v| v.as_str()).unwrap_or("auto"));
            // our own title bar: the saved window state of older versions must not bring the Windows frame back
            let _ = w.set_decorations(false);
            if glass_on {
                apply_glass(&w, &glass);
            }

            let app2 = app.clone();
            w.on_window_event(move |e| {
                if let WindowEvent::CloseRequested { api, .. } = e {
                    if app2.close_to_tray() {
                        api.prevent_close();
                        if let Some(w) = app2.handle.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    }
                }
            });

            if let Err(e) = build_tray(&handle, sk) {
                eprintln!("tray: {e}");
            }
            register_shortcuts(&handle, &app);
            // not for development and test runs
            if cfg!(all(windows, not(debug_assertions))) && std::env::var_os("PM_DATA_DIR").is_none() {
                adopt_shortcuts(app.clone());
            }
            // sticky notes that live on the desktop come back with the app (also when it starts hidden in the tray)
            // experimental (off by default): only when enabled in Settings → Sticky notes
            let desk_on = settings.get("stickyDesktop").and_then(|v| v.as_bool()) == Some(true);
            for n in if desk_on { app.store.lock().unwrap_or_else(|e| e.into_inner()).list("stickies") } else { vec![] } {
                if n.get("desktop").and_then(|v| v.as_bool()) == Some(true) {
                    let id = store::str_of(&n, "id");
                    let top = n.get("onTop").and_then(|v| v.as_bool()).unwrap_or(false);
                    let mode = n.get("mode").and_then(|v| v.as_str()).map(String::from).unwrap_or_else(|| if top { "top".into() } else { "normal".into() });
                    let locked = n.get("locked").and_then(|v| v.as_bool()).unwrap_or(false);
                    let h2 = handle.clone();
                    // not on the main thread: creating a WebView2 window there blocks (empty, frozen note)
                    tauri::async_runtime::spawn(async move {
                        let _ = open_note_window(&h2, &id, &mode, locked);
                    });
                }
            }
            // while the web view starts (the slow part), read the data files into the store cache – the first get_data then
            // only copies them (a data folder in OneDrive may have to fetch the files first). One file per lock, so a
            // request from the UI is never kept waiting for more than one file.
            let app_w = app.clone();
            std::thread::spawn(move || {
                let names = app_w.store.lock().unwrap_or_else(|e| e.into_inner()).json_files();
                for n in names {
                    app_w.store.lock().unwrap_or_else(|e| e.into_inner()).warm(&n);
                }
            });
            // safety net: show the window even if the UI never reports ready
            let app3 = app.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(4));
                if !app3.ui_ready.swap(true, Ordering::SeqCst) && !app3.start_hidden {
                    show_main(&app3.handle);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            data::get_data, data::data_stale, data::col_list, data::col_save, data::col_upsert, data::col_remove, data::col_replace, data::col_where,
            data::file_read, data::file_write, data::file_remove, data::file_search, data::doc_read, data::doc_write,
            data::blob_import, data::blob_write, data::blob_read, data::blob_remove,
            excel::export_inputs, save_settings, bridge_status, bridge_command, request_mail_text, pair_answer, new_pairing_token, set_port,
            open_path, open_url, pick_folder, pick_file, move_data_dir, data_dir_stats, backup, notify, app_options, set_app_options, set_zoom, ui_ready, quit, open_sticky, sticky_on_top, note_window, note_on_top, note_mode, close_note_windows, show_app, window_ready, window_ctl, set_glass, restart_app, request_attachment, converter::conv_info, converter::conv_run, converter::conv_cancel, converter::conv_exists, converter::conv_scan, converter::conv_export_source, converter::conv_install_ocr_lang, scripts::script_python_info, scripts::script_run, scripts::script_cancel, scripts::script_input, scripts::script_runner_file, scripts::py_runtime, scripts::py_adopt, scripts::py_install, scripts::py_remove, scripts_lib::script_lib_list, scripts_lib::script_lib_save, scripts_lib::script_lib_delete, scripts_lib::script_file_write, scripts_lib::script_lib_rename, data::ui_state_get, data::ui_state_set, updater::update_check, updater::update_text, updater::update_install, xlsx::xlsx_save, script_runs::run_snapshot, script_runs::run_snapshot_delete,
            addon::addon_info, addon::addon_install, addon::addon_save,
            files::pick_files, files::file_stats, files::scan_folder, files::reveal_path, files::save_text, files::save_b64, files::print_pdf, files::open_text, files::image_data_url,
            fsx::fs_list, fsx::fs_places, fsx::fs_mkdir, fsx::fs_ensure_dirs, fsx::fs_rename, fsx::fs_paste, fsx::fs_trash, fsx::fs_untrash, fsx::fs_read_text, fsx::fs_read_b64,
            autobackup::backup_auto, autobackup::backup_now, autobackup::backup_list, autobackup::backup_restore, autobackup::backup_delete, extmods::modules_list, extmods::modules_scaffold, open_project_window, tool_window, office_open, office::office_status, office::office_install, office::office_check, office::office_rollback, secrets::secret_has, secrets::secret_set,
            ai::ai_status, ai::ai_install, ai::ai_cancel, ai::ai_remove, ai::ai_remove_quality, ai::ai_ask, ai::ai_stop, ai::ai_probe,
            speech::speech_status, speech::speech_install, speech::speech_cancel, speech::speech_remove, speech::speech_transcribe
        ])
        .build(tauri::generate_context!())
        .expect("error while building Project Manager")
        .run(|_app, ev| {
            // the local AI server (if it was started) must not outlive the app
            if matches!(ev, tauri::RunEvent::Exit) {
                ai::stop();
            }
        });
}

#[cfg(test)]
mod open_tests {
    use super::runs_code;
    #[test]
    fn programs_are_not_opened() {
        for p in ["C:\\x\\a.EXE", "a.bat", "d/e.ps1", "x.lnk", "a.exe.", "/tmp/a.AppImage", "a.js"] {
            assert!(runs_code(p), "{p}");
        }
        for p in ["C:\\x\\report.pdf", "notes.md", "a.xlsx", "C:\\data", "/tmp"] {
            assert!(!runs_code(p), "{p}");
        }
    }
}

#[cfg(test)]
mod copy_tests {
    use super::*;

    #[test]
    fn copy_into_own_subfolder_terminates() {
        let d = std::env::temp_dir().join(format!("pm-copy-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(d.join("notes")).unwrap();
        fs::write(d.join("tasks.json"), "[]").unwrap();
        fs::write(d.join("notes").join("a.md"), "x").unwrap();
        let dest = d.join("new");
        copy_missing(&d, &dest).unwrap();
        assert!(dest.join("tasks.json").exists() && dest.join("notes").join("a.md").exists());
        assert!(!dest.join("new").exists(), "must not copy the destination into itself");
        let _ = fs::remove_dir_all(&d);
    }
}
