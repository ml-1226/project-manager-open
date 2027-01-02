// Optional local AI assistant (off by default, nothing leaves the PC).
//
// * Nothing is bundled. Settings → AI downloads two PINNED files on a click: the llama.cpp runtime (llama-server, MIT) from
//   GitHub Releases and one small GGUF model (Apache-2.0) from Hugging Face. The exact URLs + SHA-256 + sizes live in
//   resources/ai-pins.json; a file whose SHA-256 differs is deleted, an empty pin (not filled yet) refuses the download.
// * Everything is stored in <local app data>/ai (not in the data folder: the model is ~1 GB and that folder may sync to OneDrive).
// * The model is loaded on demand: llama-server starts on 127.0.0.1 (random port, random API key, no web UI) at the first
//   question and is stopped again after a few idle minutes and when the app exits. No other network traffic.
// * Windows runtime = the llama.cpp Vulkan build (one ZIP with the GPU backend AND the CPU backends). Setting "auto": the first
//   Vulkan GPU that `llama-server --list-devices` reports gets the whole model (-ngl all); no GPU, a failed start or a failed
//   request = the same model on the CPU (the reason is remembered until the setting changes). Setting "cpu": never the GPU.
// * The answers are untrusted text: the UI shows them as plain text, or validates them (blocks) before use.
// Vibecoded by Martin Lukacin
use crate::updater::Sha256;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::Emitter;

const PINS: &str = include_str!("../resources/ai-pins.json");
/// the only hosts a pinned URL may point to (redirects of these hosts are followed, the SHA-256 decides anyway)
const HOSTS: [&str; 2] = ["https://github.com/", "https://huggingface.co/"];

fn pins() -> Value {
    serde_json::from_str(PINS).unwrap_or(Value::Null)
}
fn plat() -> &'static str {
    if cfg!(windows) { "win" } else { "linux" }
}

/// <local app data>/ai ; PM_DATA_DIR (testing) keeps it next to the test data
pub fn ai_dir() -> Option<PathBuf> {
    if let Some(d) = std::env::var("PM_DATA_DIR").ok().filter(|d| !d.trim().is_empty()) {
        return Some(PathBuf::from(d).join("ai-local"));
    }
    crate::scripts::local_dir().map(|d| d.join("ai"))
}

/// Windows: the tools that ship with Windows 10+ (System32\curl.exe, tar.exe = bsdtar, which also reads zip) – never a lookalike earlier in PATH
pub(crate) fn sys_tool(name: &str) -> PathBuf {
    if cfg!(windows) {
        if let Some(root) = std::env::var_os("SystemRoot") {
            let p = PathBuf::from(root).join("System32").join(format!("{name}.exe"));
            if p.is_file() {
                return p;
            }
        }
    }
    PathBuf::from(name)
}

/// Linux AppImage: AppRun puts its own (older) libraries first in LD_LIBRARY_PATH; system tools (curl, tar, python, llama-server…)
/// started from here would load them and fail ("undefined symbol: nghttp2_…"). Drop the entries that point inside $APPDIR for child processes.
pub(crate) fn clean_env(c: &mut Command) {
    #[cfg(unix)]
    {
        let Some(appdir) = std::env::var_os("APPDIR").filter(|d| !d.is_empty()).map(PathBuf::from) else { return };
        for var in ["LD_LIBRARY_PATH", "LD_PRELOAD", "PYTHONHOME", "PYTHONPATH", "GIO_EXTRA_MODULES", "GST_PLUGIN_PATH", "GST_PLUGIN_SYSTEM_PATH"] {
            let Some(val) = std::env::var_os(var) else { continue };
            let keep: Vec<PathBuf> = std::env::split_paths(&val).filter(|p| !p.as_os_str().is_empty() && !p.starts_with(&appdir)).collect();
            match std::env::join_paths(keep) {
                Ok(v) if !v.is_empty() => c.env(var, v),
                _ => c.env_remove(var),
            };
        }
    }
    let _ = c;
}

pub(crate) fn hide(c: &mut Command) {
    clean_env(c);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let _ = c;
}

/// one pinned file: Ok((url, sha256, size)) or why it cannot be used yet
pub(crate) fn pin_of(v: &Value) -> Result<(String, String, u64), String> {
    let url = v["url"].as_str().unwrap_or("").to_string();
    let sha = v["sha256"].as_str().unwrap_or("").to_lowercase();
    let size = v["size"].as_u64().unwrap_or(0);
    if url.is_empty() || sha.is_empty() || size == 0 {
        return Err("pins-empty".into());
    }
    if !HOSTS.iter().any(|h| url.starts_with(h)) || url.contains(' ') {
        return Err("pin-host".into());
    }
    if sha.len() != 64 || !sha.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("pin-sha".into());
    }
    Ok((url, sha, size))
}

/// the pin of a model: the default one, or the optional bigger one ("quality", Settings → AI)
fn model_pin(quality: bool) -> Value {
    pins()[if quality { "model_quality" } else { "model" }].clone()
}
fn model_file_of(quality: bool) -> Option<PathBuf> {
    let f = model_pin(quality)["file"].as_str()?.to_string();
    if f.is_empty() || f.contains(['/', '\\']) || !f.ends_with(".gguf") {
        return None;
    }
    Some(ai_dir()?.join("model").join(f))
}
fn model_file() -> Option<PathBuf> {
    model_file_of(false)
}
fn quality_installed() -> bool {
    model_file_of(true).is_some_and(|f| f.is_file())
}
/// which model answers: the quality one only when the user chose it AND it is downloaded (else the default – never an error)
fn pick_quality(want: bool, installed: bool) -> bool {
    want && installed
}
static WANT_QUALITY: AtomicBool = AtomicBool::new(false);

/// `<ai>/runtime/.pm-pin` holds the SHA-256 of the archive the runtime was unpacked from. A runtime without it (1.2.1 CPU build) or with
/// another hash is OUTDATED: it still works, but Settings offers the update (the new pin may be a different build, e.g. Vulkan instead of CPU).
fn pin_marker() -> Option<PathBuf> {
    Some(ai_dir()?.join("runtime").join(".pm-pin"))
}
fn marker_matches(marker: Option<&str>, pin_sha: Option<&str>) -> bool {
    matches!((marker, pin_sha), (Some(m), Some(p)) if m.trim().eq_ignore_ascii_case(p))
}
fn runtime_current() -> bool {
    let want = pin_of(&pins()["runtime"][plat()]).ok().map(|p| p.1);
    marker_matches(pin_marker().and_then(|m| std::fs::read_to_string(m).ok()).as_deref(), want.as_deref())
}

/// llama-server executable inside <ai>/runtime (any depth: tar.gz archives have a top folder)
fn runtime_exe() -> Option<PathBuf> {
    let name = pins()["runtime"][plat()]["exe"].as_str()?.to_string();
    fn find(dir: &Path, name: &str, depth: u8) -> Option<PathBuf> {
        for e in std::fs::read_dir(dir).ok()?.flatten() {
            let p = e.path();
            if p.is_file() && p.file_name().is_some_and(|n| n == name) {
                return Some(p);
            }
            if depth > 0 && p.is_dir() {
                if let Some(f) = find(&p, name, depth - 1) {
                    return Some(f);
                }
            }
        }
        None
    }
    find(&ai_dir()?.join("runtime"), &name, 2)
}

// ---------------------------------------------------------------------------------------------------- status
#[tauri::command]
pub fn ai_status() -> Value {
    let p = pins();
    let rt = pin_of(&p["runtime"][plat()]);
    let md = pin_of(&p["model"]);
    let model_ok = model_file().is_some_and(|f| f.is_file());
    let rt_ok = runtime_exe().is_some();
    json!({
        "supported": cfg!(any(windows, target_os = "linux")),
        "ready": model_ok && rt_ok,
        "runtime": { "installed": rt_ok, "update": rt_ok && rt.is_ok() && !runtime_current(), "tag": p["runtime"]["tag"], "license": p["runtime"]["license"], "size": p["runtime"][plat()]["size"] },
        "model": { "installed": model_ok, "name": p["model"]["name"], "file": p["model"]["file"], "license": p["model"]["license"], "size": p["model"]["size"], "source": p["model"]["source"] },
        "quality": { "available": !p["model_quality"].is_null() && pin_of(&p["model_quality"]).is_ok(), "installed": quality_installed(), "name": p["model_quality"]["name"], "file": p["model_quality"]["file"], "license": p["model_quality"]["license"], "size": p["model_quality"]["size"], "source": p["model_quality"]["source"], "using": running_quality() },
        "pinsError": rt.err().or(md.err()),
        "running": running(),
        "compute": compute_status(),
        "installing": INSTALLING.load(Ordering::SeqCst),
        "idleMin": p["settings"]["idle_min"].as_u64().unwrap_or(2),
        "dir": ai_dir().map(|d| d.to_string_lossy().to_string()),
    })
}

// ---------------------------------------------------------------------------------------------------- install
static INSTALLING: AtomicBool = AtomicBool::new(false);
static CANCEL: AtomicBool = AtomicBool::new(false);

fn emit(h: &tauri::AppHandle, step: &str, done: u64, total: u64) {
    let _ = h.emit("ai-progress", json!({"step": step, "done": done, "total": total}));
}

pub(crate) type Emit<'a> = &'a dyn Fn(&str, u64, u64);

fn sha_of_file(path: &Path, emit: Emit, step: &str) -> Result<String, String> {
    let total = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let mut f = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut s = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    let (mut done, mut last) = (0u64, Instant::now());
    loop {
        let n = f.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        s.update(&buf[..n]);
        done += n as u64;
        if last.elapsed() > Duration::from_millis(400) {
            emit(step, done, total);
            last = Instant::now();
        }
    }
    Ok(s.finish_hex())
}

/// download `url` to `dest` with curl (resumable, https only), progress = size of the partial file
fn download(emit: Emit, step: &str, url: &str, size: u64, dest: &Path) -> Result<(), String> {
    let part = dest.with_extension("part");
    if std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0) != size {
        let mut c = Command::new(sys_tool("curl"));
        c.args(["-sSfL", "--proto", "=https", "--proto-redir", "=https", "--max-redirs", "5", "--retry", "3", "-C", "-", "-A", "ProjectManager-AI", "-o"]).arg(&part).arg(url);
        c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped());
        hide(&mut c);
        let mut child = c.spawn().map_err(|e| format!("curl: {e}"))?;
        loop {
            if CANCEL.load(Ordering::SeqCst) {
                let _ = child.kill();
                let _ = child.wait();
                return Err("cancelled".into());
            }
            match child.try_wait().map_err(|e| e.to_string())? {
                Some(s) if s.success() => break,
                Some(_) => {
                    let mut e = String::new();
                    if let Some(mut se) = child.stderr.take() {
                        let _ = se.read_to_string(&mut e);
                    }
                    return Err(e.lines().find(|l| !l.trim().is_empty()).unwrap_or("download failed").chars().take(300).collect());
                }
                None => {
                    emit(step, std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0), size);
                    std::thread::sleep(Duration::from_millis(500));
                }
            }
        }
    }
    emit(step, size, size);
    std::fs::rename(&part, dest).map_err(|e| e.to_string())
}

/// download + verify one pinned file; a wrong hash deletes it
pub(crate) fn fetch_pinned(emit: Emit, step: &str, v: &Value, dest: &Path) -> Result<(), String> {
    let (url, sha, size) = pin_of(v)?;
    if let Some(d) = dest.parent() {
        std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    download(emit, step, &url, size, dest)?;
    let got = sha_of_file(dest, emit, "verify")?;
    if got != sha || std::fs::metadata(dest).map(|m| m.len()).unwrap_or(0) != size {
        let _ = std::fs::remove_file(dest);
        return Err(format!("sha256-mismatch: expected {sha}, got {got}"));
    }
    Ok(())
}

/// runtime: download (pinned, SHA-256 verified) + unpack into <ai>/runtime
fn install_runtime(emit: Emit) -> Result<(), String> {
    let p = pins();
    let dir = ai_dir().ok_or("no data folder")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    if runtime_exe().is_some() && runtime_current() {
        return Ok(());
    }
    let rt = &p["runtime"][plat()];
    let name = if rt["url"].as_str().unwrap_or("").ends_with(".zip") { "runtime.zip" } else { "runtime.tar.gz" };
    let archive = dir.join(name);
    fetch_pinned(emit, "runtime", rt, &archive)?;
    emit("unpack", 0, 0);
    let tmp = dir.join("runtime.tmp");
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    // bsdtar (Windows 10+) unpacks zip too; both refuse paths that leave the target folder
    let mut c = Command::new(sys_tool("tar"));
    c.arg("-xf").arg(&archive).arg("-C").arg(&tmp).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped());
    hide(&mut c);
    let o = c.output().map_err(|e| format!("tar: {e}"))?;
    let _ = std::fs::remove_file(&archive);
    if !o.status.success() {
        let _ = std::fs::remove_dir_all(&tmp);
        return Err(format!("unpack: {}", String::from_utf8_lossy(&o.stderr).lines().next().unwrap_or("failed")));
    }
    stop(); // an old llama-server that is still running locks its files
    let _ = std::fs::remove_dir_all(dir.join("runtime"));
    std::fs::rename(&tmp, dir.join("runtime")).map_err(|e| e.to_string())?;
    if runtime_exe().is_none() {
        return Err("runtime: llama-server not found in the archive".into());
    }
    if let (Some(m), Ok((_, sha, _))) = (pin_marker(), pin_of(rt)) {
        std::fs::write(m, sha).map_err(|e| e.to_string())?;
    }
    // a new runtime = a new look at the GPUs: the earlier probe (made with the old CPU build) must not survive the update
    if let Ok(mut c) = compute().lock() {
        c.devices = None;
        c.probe = None;
        c.fallback = None;
    }
    Ok(())
}

fn install_model(emit: Emit, quality: bool) -> Result<(), String> {
    let mf = model_file_of(quality).ok_or("bad model pin")?;
    if mf.is_file() {
        return Ok(());
    }
    fetch_pinned(emit, "model", &model_pin(quality), &mf)
}

/// download the runtime (zip / tar.gz) and the model, verify both, unpack the runtime
#[tauri::command]
pub async fn ai_install(app: tauri::AppHandle, quality: Option<bool>) -> Result<(), String> {
    let quality = quality.unwrap_or(false);
    if INSTALLING.swap(true, Ordering::SeqCst) {
        return Err("already installing".into());
    }
    CANCEL.store(false, Ordering::SeqCst);
    let h = app.clone();
    let r = tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let em = |step: &str, done: u64, total: u64| emit(&h, step, done, total);
        install_runtime(&em)?;
        install_model(&em, quality)
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);
    INSTALLING.store(false, Ordering::SeqCst);
    match &r {
        Ok(()) => emit(&app, "done", 0, 0),
        Err(e) => {
            let _ = app.emit("ai-progress", json!({"step": "error", "msg": e}));
        }
    }
    r
}

#[tauri::command]
pub fn ai_cancel() {
    CANCEL.store(true, Ordering::SeqCst);
}
/// the speech module shares the download code (and its cancel flag): a new download starts with the flag cleared
pub(crate) fn ai_cancel_reset() {
    CANCEL.store(false, Ordering::SeqCst);
}

/// delete only the optional quality model (the default model and the runtime stay)
#[tauri::command]
pub fn ai_remove_quality() -> Result<(), String> {
    if INSTALLING.load(Ordering::SeqCst) {
        return Err("installing".into());
    }
    if running_quality() {
        stop();
    }
    match model_file_of(true) {
        Some(f) if f.is_file() => std::fs::remove_file(f).map_err(|e| e.to_string()),
        _ => Ok(()),
    }
}

/// stop the server and delete everything downloaded (runtime + models)
#[tauri::command]
pub fn ai_remove() -> Result<(), String> {
    if INSTALLING.load(Ordering::SeqCst) {
        return Err("installing".into());
    }
    stop();
    match ai_dir() {
        Some(d) if d.is_dir() => std::fs::remove_dir_all(d).map_err(|e| e.to_string()),
        _ => Ok(()),
    }
}

// ---------------------------------------------------------------------------------------------------- server
struct Srv {
    child: Child,
    port: u16,
    key: String,
    /// the GPU this server uses (None = CPU)
    gpu: Option<Dev>,
    /// it holds the quality model
    quality: bool,
}
fn srv() -> &'static Mutex<Option<Srv>> {
    static S: OnceLock<Mutex<Option<Srv>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(None))
}
fn ask_lock() -> &'static Mutex<()> {
    static L: OnceLock<Mutex<()>> = OnceLock::new();
    L.get_or_init(|| Mutex::new(()))
}
static LAST_USE: AtomicU64 = AtomicU64::new(0);
static IDLE_MS: AtomicU64 = AtomicU64::new(120_000);

fn running_quality() -> bool {
    srv().lock().map(|mut g| g.as_mut().is_some_and(|s| s.quality && s.child.try_wait().ok().flatten().is_none())).unwrap_or(false)
}

fn running() -> bool {
    srv().lock().map(|mut g| g.as_mut().is_some_and(|s| s.child.try_wait().ok().flatten().is_none())).unwrap_or(false)
}

/// stop the model (free its RAM); called on idle, on removal and when the app exits
pub fn stop() {
    if let Ok(mut g) = srv().lock() {
        if let Some(mut s) = g.take() {
            let _ = s.child.kill();
            let _ = s.child.wait();
        }
    }
}
#[tauri::command]
pub fn ai_stop() {
    stop();
}

fn idle_watch() {
    static ONCE: OnceLock<()> = OnceLock::new();
    ONCE.get_or_init(|| {
        std::thread::spawn(|| loop {
            std::thread::sleep(Duration::from_secs(10));
            let busy = ask_lock().try_lock().is_err();
            if !busy && running() && crate::store::now_ms().saturating_sub(LAST_USE.load(Ordering::SeqCst)) > IDLE_MS.load(Ordering::SeqCst) {
                stop();
            }
        });
    });
}

fn free_port() -> Result<u16, String> {
    let l = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    l.local_addr().map(|a| a.port()).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------------------------------- compute device (GPU / CPU)
/// a device from `llama-server --list-devices`, e.g. "Vulkan0: AMD Radeon(TM) 780M Graphics (8192 MiB, 7900 MiB free)"
#[derive(Clone, Debug, PartialEq)]
pub struct Dev {
    id: String,
    name: String,
    total_mib: u64,
    free_mib: u64,
}

/// GPU devices (the CPU backend is not a GPU) from the output of `--list-devices`; "(none)" / garbage = empty
fn parse_devices(out: &str) -> Vec<Dev> {
    let mut v = Vec::new();
    for l in out.lines() {
        let l = l.trim();
        let Some((id, rest)) = l.split_once(": ") else { continue };
        if id.is_empty() || id.len() > 24 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') || !id.chars().last().is_some_and(|c| c.is_ascii_digit()) {
            continue;
        }
        if id.to_ascii_uppercase().starts_with("CPU") {
            continue;
        }
        let Some((name, mem)) = rest.rsplit_once(" (") else { continue };
        let nums: Vec<u64> = mem.split(|c: char| !c.is_ascii_digit()).filter(|x| !x.is_empty()).filter_map(|x| x.parse().ok()).collect();
        if nums.len() < 2 {
            continue;
        }
        v.push(Dev { id: id.to_string(), name: name.trim().to_string(), total_mib: nums[0], free_mib: nums[1] });
    }
    v
}

/// the GPU to use: the one with the most memory
fn pick_gpu(devs: &[Dev]) -> Option<Dev> {
    devs.iter().max_by_key(|d| d.total_mib).cloned()
}

/// run a command, collect stdout + stderr, kill it after `limit`
pub(crate) fn run_capture(c: &mut Command, limit: Duration) -> Result<String, String> {
    c.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    hide(c);
    let mut child = c.spawn().map_err(|e| e.to_string())?;
    let drain = |p: Option<Box<dyn Read + Send>>| {
        std::thread::spawn(move || {
            let mut s = String::new();
            if let Some(mut p) = p {
                let mut b = Vec::new();
                let _ = p.by_ref().take(1 << 20).read_to_end(&mut b);
                s = String::from_utf8_lossy(&b).to_string();
            }
            s
        })
    };
    let (o, e) = (drain(child.stdout.take().map(|p| Box::new(p) as Box<dyn Read + Send>)), drain(child.stderr.take().map(|p| Box::new(p) as Box<dyn Read + Send>)));
    let t0 = Instant::now();
    loop {
        if child.try_wait().map_err(|e| e.to_string())?.is_some() {
            break;
        }
        if t0.elapsed() > limit {
            let _ = child.kill();
            let _ = child.wait();
            return Err("timeout".into());
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    Ok(format!("{}\n{}", o.join().unwrap_or_default(), e.join().unwrap_or_default()))
}

/// GPUs + a note for the diagnostics in Settings. `--verbose` makes llama.cpp print which backends it loaded (or why not):
/// "load_backend: loaded Vulkan backend from …", "ggml_vulkan: Found 1 Vulkan devices" / "No devices found"
fn list_devices(exe: &Path) -> (Vec<Dev>, String) {
    let mut c = Command::new(exe);
    c.current_dir(exe.parent().unwrap_or(Path::new("."))).args(["--verbose", "--list-devices"]);
    match run_capture(&mut c, Duration::from_secs(40)) {
        Ok(o) => (parse_devices(&o), probe_note(&o)),
        Err(e) => (Vec::new(), format!("{}: {e}", exe.display())),
    }
}

/// the useful part of the output (the log lines, not the whole screen), at most ~2 KB
fn probe_note(out: &str) -> String {
    let t: String = out.lines().map(|l| l.trim_end()).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n");
    if t.len() <= 2000 {
        return t;
    }
    let cut = t.ceil_char_boundary(t.len() - 2000);
    format!("…{}", &t[cut..])
}

#[derive(Default, Clone)]
struct Compute {
    /// "auto" | "cpu" (the user's setting)
    mode: String,
    /// GPUs seen by the last probe (None = not probed yet)
    devices: Option<Vec<Dev>>,
    /// output of that probe (diagnostics shown in Settings)
    probe: Option<String>,
    /// why the GPU was dropped for the CPU (until the setting changes / the app restarts)
    fallback: Option<String>,
    /// speed of the last answer
    tps: Option<f64>,
    prompt_tps: Option<f64>,
    load_s: Option<f64>,
}
fn compute() -> &'static Mutex<Compute> {
    static C: OnceLock<Mutex<Compute>> = OnceLock::new();
    C.get_or_init(|| Mutex::new(Compute { mode: "auto".into(), ..Default::default() }))
}

fn compute_status() -> Value {
    let c = compute().lock().map(|c| c.clone()).unwrap_or_default();
    let using = srv().lock().ok().and_then(|mut g| g.as_mut().and_then(|s| if s.child.try_wait().ok().flatten().is_none() { Some(s.gpu.clone()) } else { None }));
    json!({
        "mode": c.mode,
        "using": using.as_ref().map(|g| if g.is_some() { "gpu" } else { "cpu" }),
        "gpu": using.as_ref().and_then(|g| g.as_ref()).map(|g| json!({"id": g.id, "name": g.name, "totalMib": g.total_mib})),
        "devices": c.devices.as_ref().map(|d| d.iter().map(|g| json!({"id": g.id, "name": g.name, "totalMib": g.total_mib, "freeMib": g.free_mib})).collect::<Vec<_>>()),
        "fallback": c.fallback,
        "probe": c.probe,
        "tps": c.tps, "promptTps": c.prompt_tps, "loadSec": c.load_s,
    })
}

/// look for GPUs (a process of its own, ~1 s); the result is shown in Settings → AI
#[tauri::command]
pub async fn ai_probe() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        if let Some(exe) = runtime_exe() {
            let (d, note) = list_devices(&exe);
            if let Ok(mut c) = compute().lock() {
                c.devices = Some(d);
                c.probe = Some(note);
            }
        }
        compute_status()
    })
    .await
    .unwrap_or(Value::Null)
}

/// "auto" | "cpu"; a change drops an earlier GPU failure (the user may have updated the driver) and restarts a running server
fn set_mode(mode: &str) {
    let mode = if mode == "cpu" { "cpu" } else { "auto" };
    let changed = compute().lock().map(|mut c| {
        let ch = c.mode != mode;
        if ch {
            c.mode = mode.to_string();
            c.fallback = None;
        }
        ch
    });
    if changed.unwrap_or(false) {
        stop();
    }
}

// ---------------------------------------------------------------------------------------------------- start
/// start llama-server on demand → (port, key); waits until the model is loaded.
/// GPU first (setting "auto" and a Vulkan GPU found); when it does not start, the same model on the CPU.
fn ensure_server() -> Result<(u16, String), String> {
    let mut g = srv().lock().map_err(|e| e.to_string())?;
    let quality = pick_quality(WANT_QUALITY.load(Ordering::SeqCst), quality_installed());
    if let Some(s) = g.as_mut() {
        if s.child.try_wait().ok().flatten().is_none() {
            if s.quality == quality {
                return Ok((s.port, s.key.clone()));
            }
            // another model was chosen in Settings: the old server goes, the next start loads the chosen one
            let _ = s.child.kill();
            let _ = s.child.wait();
        }
        *g = None;
    }
    let exe = runtime_exe().ok_or("not-installed")?;
    let model = model_file_of(quality).filter(|f| f.is_file()).ok_or("not-installed")?;
    let (mode, failed) = compute().lock().map(|c| (c.mode.clone(), c.fallback.is_some())).unwrap_or(("auto".into(), false));
    let mut gpu = None;
    if mode != "cpu" && !failed {
        let (devs, note) = list_devices(&exe);
        gpu = pick_gpu(&devs);
        if let Ok(mut c) = compute().lock() {
            c.devices = Some(devs);
            c.probe = Some(note);
        }
    }
    let t0 = Instant::now();
    let started = match gpu.clone() {
        Some(d) => match spawn_server(&exe, &model, Some(&d), quality) {
            Ok(s) => Ok(s),
            Err(e) => {
                if let Ok(mut c) = compute().lock() {
                    c.fallback = Some(e.chars().take(300).collect());
                }
                spawn_server(&exe, &model, None, quality)
            }
        },
        None => spawn_server(&exe, &model, None, quality),
    };
    let s = started?;
    if let Ok(mut c) = compute().lock() {
        c.load_s = Some(t0.elapsed().as_secs_f64());
    }
    let r = (s.port, s.key.clone());
    *g = Some(s);
    Ok(r)
}

fn spawn_server(exe: &Path, model: &Path, gpu: Option<&Dev>, quality: bool) -> Result<Srv, String> {
    let p = pins();
    let port = free_port()?;
    let key = crate::updater::sha256_hex(format!("{}-{}-{:p}-{}", crate::store::now_ms(), std::process::id(), &port, port).as_bytes());
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).div_ceil(2).clamp(2, 8);
    let mut c = Command::new(exe);
    c.current_dir(exe.parent().unwrap_or(Path::new(".")));
    c.arg("-m").arg(model).args(["--host", "127.0.0.1", "--port"]).arg(port.to_string()).args(["--api-key", &key, "-t"]).arg(threads.to_string());
    let strs = |v: &Value| v.as_array().into_iter().flatten().filter_map(|a| a.as_str().map(|s| s.to_string())).collect::<Vec<_>>();
    for a in strs(&p["settings"]["args"]) {
        c.arg(a);
    }
    match gpu {
        Some(d) => {
            // the whole model on the GPU when it fits (weights + a margin for the context), else llama.cpp decides (partial offload)
            let need = model.metadata().map(|m| m.len() / 1048576).unwrap_or(0) + 700;
            c.args(["--device", &d.id, "-ngl", if d.free_mib >= need { "all" } else { "auto" }]);
            for a in strs(&p["settings"]["args_gpu"]) {
                c.arg(a);
            }
        }
        None => {
            for a in strs(&p["settings"]["args_cpu"]) {
                c.arg(a);
            }
        }
    }
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped());
    hide(&mut c);
    let mut child = c.spawn().map_err(|e| format!("llama-server: {e}"))?;
    // keep the tail of stderr for the error message (a thread drains the pipe so the server never blocks on it)
    let tail = std::sync::Arc::new(Mutex::new(String::new()));
    if let Some(mut se) = child.stderr.take() {
        let t = tail.clone();
        std::thread::spawn(move || {
            let mut buf = [0u8; 4096];
            while let Ok(n) = se.read(&mut buf) {
                if n == 0 {
                    break;
                }
                if let Ok(mut t) = t.lock() {
                    t.push_str(&String::from_utf8_lossy(&buf[..n]));
                    let len = t.len();
                    if len > 4000 {
                        let cut = t.ceil_char_boundary(len - 4000);
                        t.drain(..cut);
                    }
                }
            }
        });
    }
    let t0 = Instant::now();
    // a GPU start that hangs (driver) must not block the answer for minutes: the CPU is the fallback
    let limit = Duration::from_secs(if gpu.is_some() { 120 } else { 240 });
    loop {
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            let log = tail.lock().map(|t| t.clone()).unwrap_or_default();
            return Err(format!("llama-server exited ({st}): {}", log.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("")));
        }
        if matches!(http_local(port, "GET", "/health", &key, None, Duration::from_secs(2)), Ok((200, _))) {
            break;
        }
        if t0.elapsed() > limit {
            let _ = child.kill();
            let _ = child.wait();
            return Err("llama-server did not start in time".into());
        }
        std::thread::sleep(Duration::from_millis(400));
    }
    Ok(Srv { child, port, key, gpu: gpu.cloned(), quality })
}

// ---------------------------------------------------------------------------------------------------- local HTTP
/// minimal HTTP/1.1 client for 127.0.0.1 (no TLS, no dependency): → (status, body)
fn http_local(port: u16, method: &str, path: &str, key: &str, body: Option<&str>, timeout: Duration) -> Result<(u16, String), String> {
    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], port));
    let mut s = TcpStream::connect_timeout(&addr, Duration::from_secs(3)).map_err(|e| e.to_string())?;
    s.set_read_timeout(Some(timeout)).ok();
    s.set_write_timeout(Some(Duration::from_secs(10))).ok();
    let b = body.unwrap_or("");
    let req = format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAuthorization: Bearer {key}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{b}", b.len());
    s.write_all(req.as_bytes()).map_err(|e| e.to_string())?;
    let mut raw = Vec::new();
    s.take(8 << 20).read_to_end(&mut raw).map_err(|e| e.to_string())?;
    parse_response(&raw)
}

fn parse_response(raw: &[u8]) -> Result<(u16, String), String> {
    let sep = raw.windows(4).position(|w| w == b"\r\n\r\n").ok_or("bad response")?;
    let head = String::from_utf8_lossy(&raw[..sep]).to_string();
    let status = head.split_whitespace().nth(1).and_then(|c| c.parse::<u16>().ok()).ok_or("bad status")?;
    let chunked = head.lines().any(|l| l.to_ascii_lowercase().starts_with("transfer-encoding:") && l.to_ascii_lowercase().contains("chunked"));
    let body = &raw[sep + 4..];
    let body = if chunked { dechunk(body)? } else { body.to_vec() };
    Ok((status, String::from_utf8_lossy(&body).to_string()))
}

fn dechunk(mut b: &[u8]) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    loop {
        let eol = b.windows(2).position(|w| w == b"\r\n").ok_or("bad chunk")?;
        let n = usize::from_str_radix(String::from_utf8_lossy(&b[..eol]).split(';').next().unwrap_or("").trim(), 16).map_err(|_| "bad chunk size")?;
        b = &b[eol + 2..];
        if n == 0 {
            return Ok(out);
        }
        if b.len() < n + 2 {
            return Err("truncated chunk".into());
        }
        out.extend_from_slice(&b[..n]);
        b = &b[n + 2..];
    }
}

// ---------------------------------------------------------------------------------------------------- ask
/// one question to the local model → the text of the answer. `schema` (JSON schema) forces a valid JSON answer.
/// `device`: "auto" (GPU when there is one, else CPU) | "cpu"
#[tauri::command]
pub async fn ai_ask(system: String, user: String, schema: Option<Value>, max_tokens: Option<u32>, idle_min: Option<u64>, device: Option<String>, quality: Option<bool>) -> Result<String, String> {
    if system.len() + user.len() > 24_000 {
        return Err("prompt too long".into());
    }
    if let Some(m) = idle_min {
        IDLE_MS.store(m.clamp(1, 60) * 60_000, Ordering::SeqCst);
    }
    tauri::async_runtime::spawn_blocking(move || {
        set_mode(device.as_deref().unwrap_or("auto"));
        WANT_QUALITY.store(quality.unwrap_or(false), Ordering::SeqCst);
        ask_blocking(&system, &user, schema, max_tokens)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn ask_blocking(system: &str, user: &str, schema: Option<Value>, max_tokens: Option<u32>) -> Result<String, String> {
    idle_watch();
    let _one = ask_lock().lock().map_err(|e| e.to_string())?;
    let mut body = json!({
        "model": "local", "stream": false, "cache_prompt": true,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "max_tokens": max_tokens.unwrap_or(512).clamp(16, 1024),
        "temperature": 0.2, "top_p": 0.8, "top_k": 20,
        "chat_template_kwargs": {"enable_thinking": false},
    });
    if let Some(s) = schema {
        body["response_format"] = json!({"type": "json_schema", "json_schema": {"name": "answer", "strict": true, "schema": s}});
    }
    let body = body.to_string();
    let mut tried_gpu_again = false;
    let (st, text) = loop {
        let (port, key) = ensure_server()?;
        LAST_USE.store(crate::store::now_ms(), Ordering::SeqCst);
        let on_gpu = srv().lock().ok().and_then(|g| g.as_ref().map(|s| s.gpu.is_some())).unwrap_or(false);
        let r = http_local(port, "POST", "/v1/chat/completions", &key, Some(&body), Duration::from_secs(300));
        // a GPU that dies in the middle of a request (driver reset, out of memory): once, the same question on the CPU
        let bad = match &r {
            Ok((st, _)) => *st >= 500,
            Err(_) => true,
        };
        if bad && on_gpu && !tried_gpu_again {
            tried_gpu_again = true;
            let why = match &r {
                Ok((st, t)) => format!("GPU request failed ({st}): {}", t.chars().take(160).collect::<String>()),
                Err(e) => format!("GPU request failed: {e}"),
            };
            stop();
            if let Ok(mut c) = compute().lock() {
                c.fallback = Some(why);
            }
            continue;
        }
        break r?;
    };
    LAST_USE.store(crate::store::now_ms(), Ordering::SeqCst);
    if st != 200 {
        return Err(format!("llama-server {st}: {}", text.chars().take(300).collect::<String>()));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| format!("bad answer: {e}"))?;
    if let Ok(mut c) = compute().lock() {
        c.tps = v["timings"]["predicted_per_second"].as_f64().filter(|x| x.is_finite() && *x > 0.0).or(c.tps);
        c.prompt_tps = v["timings"]["prompt_per_second"].as_f64().filter(|x| x.is_finite() && *x > 0.0).or(c.prompt_tps);
    }
    let mut a = v["choices"][0]["message"]["content"].as_str().ok_or("empty answer")?.to_string();
    // a thinking model may still prepend <think>…</think>
    if let (Some(i), Some(j)) = (a.find("<think>"), a.find("</think>")) {
        if i < j {
            a.replace_range(i..j + 8, "");
        }
    }
    Ok(a.trim().to_string())
}

#[cfg(test)]
pub(crate) static ENV_LOCK: Mutex<()> = Mutex::new(());

#[cfg(test)]
mod tests {
    #[cfg(unix)]
    #[test]
    fn clean_env_drops_appdir_libs() {
        std::env::set_var("APPDIR", "/tmp/pm-appdir");
        std::env::set_var("LD_LIBRARY_PATH", "/tmp/pm-appdir/usr/lib:/opt/x/lib:/tmp/pm-appdir/lib64");
        let mut c = std::process::Command::new("sh");
        super::clean_env(&mut c);
        let o = c.args(["-c", "printf %s \"$LD_LIBRARY_PATH\""]).output().unwrap();
        assert_eq!(String::from_utf8_lossy(&o.stdout), "/opt/x/lib");
        std::env::set_var("LD_LIBRARY_PATH", "/tmp/pm-appdir/usr/lib");
        let mut c = std::process::Command::new("sh");
        super::clean_env(&mut c);
        let o = c.args(["-c", "printf %s \"${LD_LIBRARY_PATH-unset}\""]).output().unwrap();
        assert_eq!(String::from_utf8_lossy(&o.stdout), "unset");
    }
    use super::*;

    #[test]
    fn pins_file_is_valid_and_hosts_are_allowed() {
        let p = pins();
        assert!(p["model"]["file"].as_str().is_some_and(|f| f.ends_with(".gguf")));
        assert!(p["settings"]["args"].is_array());
        assert!(p["model_quality"]["file"].as_str().is_some_and(|f| f.ends_with(".gguf")));
        assert_ne!(p["model"]["file"], p["model_quality"]["file"]);
        for v in [&p["runtime"]["win"], &p["runtime"]["linux"], &p["model"], &p["model_quality"]] {
            let u = v["url"].as_str().unwrap_or("");
            assert!(u.is_empty() || HOSTS.iter().any(|h| u.starts_with(h)), "{u}");
        }
    }
    #[test]
    fn quality_model_only_when_chosen_and_downloaded() {
        assert!(!pick_quality(false, true));
        assert!(!pick_quality(true, false));
        assert!(pick_quality(true, true));
        assert_ne!(model_pin(true)["file"], model_pin(false)["file"]);
        assert!(pin_of(&model_pin(true)).is_ok());
    }
    #[test]
    fn empty_or_bad_pin_is_refused() {
        assert_eq!(pin_of(&json!({"url": "", "sha256": "", "size": 0})), Err("pins-empty".into()));
        let ok = "a".repeat(64);
        assert_eq!(pin_of(&json!({"url": "https://evil.example/x", "sha256": ok, "size": 5})), Err("pin-host".into()));
        assert_eq!(pin_of(&json!({"url": "http://github.com/x", "sha256": ok, "size": 5})), Err("pin-host".into()));
        assert_eq!(pin_of(&json!({"url": "https://github.com/x", "sha256": "zz", "size": 5})), Err("pin-sha".into()));
        assert!(pin_of(&json!({"url": "https://huggingface.co/x", "sha256": ok, "size": 5})).is_ok());
    }
    #[test]
    fn http_parsing_plain_and_chunked() {
        let plain = b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
        assert_eq!(parse_response(plain).unwrap(), (200, "ok".to_string()));
        let ch = b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n6;x=1\r\n world\r\n0\r\n\r\n";
        assert_eq!(parse_response(ch).unwrap(), (200, "hello world".to_string()));
        assert!(parse_response(b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n9\r\nshort\r\n").is_err());
    }
    #[test]
    fn local_client_talks_to_a_fake_server_and_sends_the_key() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let t = std::thread::spawn(move || {
            let (mut c, _) = l.accept().unwrap();
            let mut buf = [0u8; 2048];
            let n = c.read(&mut buf).unwrap();
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            let body = r#"{"choices":[{"message":{"content":"hi"}}]}"#;
            c.write_all(format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{body}", body.len()).as_bytes()).unwrap();
            req
        });
        let (st, body) = http_local(port, "POST", "/v1/chat/completions", "k3y", Some("{}"), Duration::from_secs(5)).unwrap();
        let req = t.join().unwrap();
        assert_eq!(st, 200);
        assert!(body.contains("\"hi\""));
        assert!(req.starts_with("POST /v1/chat/completions HTTP/1.1") && req.contains("Authorization: Bearer k3y"));
    }

    #[test]
    fn old_runtime_is_detected_by_the_marker() {
        let sha = "ab".repeat(32);
        assert!(marker_matches(Some(&format!("{sha}\n")), Some(&sha)));
        assert!(marker_matches(Some(&sha.to_uppercase()), Some(&sha)));
        assert!(!marker_matches(None, Some(&sha)), "1.2.1 runtime has no marker");
        assert!(!marker_matches(Some(&"cd".repeat(32)), Some(&sha)), "another build is pinned now");
        assert!(!marker_matches(Some(&sha), None));
    }

    #[test]
    fn device_list_parsing() {
        let out = "ggml_vulkan: Found 1 Vulkan devices:\nAvailable devices:\n  Vulkan0: AMD Radeon(TM) 780M Graphics (8192 MiB, 7900 MiB free)\n  CPU: AMD Ryzen 7 8845HS (31000 MiB, 20000 MiB free)\n";
        let d = parse_devices(out);
        assert_eq!(d, vec![Dev { id: "Vulkan0".into(), name: "AMD Radeon(TM) 780M Graphics".into(), total_mib: 8192, free_mib: 7900 }]);
        assert!(parse_devices("Available devices:\n  (none)\n").is_empty());
        assert!(parse_devices("").is_empty());
        // --verbose prints load_backend / ggml_vulkan lines before the list
        let v = "0.00.030 I ggml_vulkan: Found 1 Vulkan devices:\r\n0.00.031 I load_backend: loaded Vulkan backend from C:\\x\\ggml-vulkan.dll\r\nAvailable devices:\r\n  Vulkan0: AMD Radeon(TM) 780M Graphics (8192 MiB, 7900 MiB free)\r\n";
        assert_eq!(parse_devices(v).len(), 1);
        assert!(probe_note(v).contains("loaded Vulkan backend") && !probe_note(v).contains('\r'));
        assert!(probe_note(&"x".repeat(5000)).len() < 2100);
        assert!(parse_devices("error: unknown argument: --list-devices").is_empty());
        let two = parse_devices("  Vulkan0: Intel(R) UHD (2048 MiB, 2000 MiB free)\n  Vulkan1: NVIDIA RTX (6144 MiB, 5000 MiB free)\n");
        assert_eq!(pick_gpu(&two).unwrap().id, "Vulkan1");
        assert_eq!(pick_gpu(&[]), None);
    }

    /// whole path with a fake llama-server (python3): GPU chosen, its flags, answer + stats, CPU mode, GPU that does not start → CPU, stop
    #[cfg(unix)]
    #[test]
    fn fake_server_end_to_end() {
        let _env = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner()); // the tests share the process environment (PM_DATA_DIR)
        use std::os::unix::fs::PermissionsExt;
        let base = std::env::temp_dir().join(format!("pm-ai-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::env::set_var("PM_DATA_DIR", &base);
        let rt = base.join("ai-local").join("runtime");
        std::fs::create_dir_all(&rt).unwrap();
        std::fs::create_dir_all(base.join("ai-local").join("model")).unwrap();
        std::fs::write(model_file().unwrap(), b"not a model").unwrap();
        let failflag = base.join("gpu-fails");
        let py = format!(
            r#"#!/usr/bin/env python3
import sys, json, os
a = sys.argv
if "--list-devices" in a:
    print("Available devices:\n  Vulkan0: Fake GPU (4096 MiB, 4000 MiB free)"); sys.exit(0)
if "Vulkan0" in a and os.path.exists({failflag:?}):
    sys.stderr.write("ggml_vulkan: out of device memory\n"); sys.exit(3)
from http.server import BaseHTTPRequestHandler, HTTPServer
port = int(a[a.index("--port") + 1]); key = a[a.index("--api-key") + 1]
class H(BaseHTTPRequestHandler):
    def log_message(self, *x): pass
    def send(self, code, body):
        b = body.encode(); self.send_response(code); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        self.send(200, "{{}}") if self.headers.get("Authorization") == "Bearer " + key or self.path == "/health" else self.send(401, "{{}}")
    def do_POST(self):
        if self.headers.get("Authorization") != "Bearer " + key: return self.send(401, "no key")
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        ok = "json_schema" in req.get("response_format", {{}})
        if "crash" in req["messages"][1]["content"] and "Vulkan0" in a: return self.send(500, "device lost")
        txt = "<think>x</think>" + json.dumps({{"schema": ok, "user": req["messages"][1]["content"], "args": a[1:]}})
        self.send(200, json.dumps({{"choices": [{{"message": {{"content": txt}}}}], "timings": {{"predicted_per_second": 21.5, "prompt_per_second": 140.0}}}}))
HTTPServer(("127.0.0.1", port), H).serve_forever()
"#,
            failflag = failflag.to_string_lossy()
        );
        let exe = rt.join("llama-server");
        std::fs::write(&exe, py).unwrap();
        std::fs::set_permissions(&exe, std::fs::Permissions::from_mode(0o755)).unwrap();
        let ask = |u: &str| -> Value { serde_json::from_str(&ask_blocking("sys", u, Some(json!({"type": "object"})), Some(50)).unwrap()).unwrap() };
        let has = |v: &Value, x: &str| v["args"].as_array().unwrap().iter().any(|a| a == x);
        assert!(!running());

        // 1. auto + a GPU: the whole model on it, GPU flags, no CPU-only flags
        set_mode("auto");
        let v = ask("hello");
        assert_eq!((v["schema"].clone(), v["user"].clone()), (json!(true), json!("hello"))); // <think> removed, schema forwarded, key accepted
        assert!(has(&v, "Vulkan0") && has(&v, "all") && has(&v, "-fa") && !has(&v, "--no-repack") && !has(&v, "none"), "{v}");
        let st = compute_status();
        assert_eq!(st["using"], "gpu");
        assert_eq!(st["gpu"]["name"], "Fake GPU");
        assert_eq!(st["tps"], 21.5);
        assert_eq!(st["devices"][0]["id"], "Vulkan0");
        assert!(st["probe"].as_str().unwrap().contains("Fake GPU"), "{st}");

        // 2. a request that dies on the GPU: once on the CPU, the reason is kept, the GPU is not tried again
        let v = ask("crash please");
        assert!(has(&v, "none") && has(&v, "--no-repack") && !has(&v, "Vulkan0"), "{v}");
        let st = compute_status();
        assert_eq!(st["using"], "cpu");
        assert!(st["fallback"].as_str().unwrap().contains("device lost"), "{st}");
        let v = ask("again");
        assert!(has(&v, "none"), "stays on the CPU after a failure");

        // 3. the setting changes: the failure is forgotten, the server restarts on the GPU; "cpu" never uses it
        set_mode("cpu");
        assert!(!running());
        assert!(compute_status()["fallback"].is_null());
        let v = ask("cpu please");
        assert!(has(&v, "none") && !has(&v, "Vulkan0"));
        assert_eq!(compute_status()["using"], "cpu");
        set_mode("auto");
        assert!(has(&ask("gpu again"), "Vulkan0"));

        // 4. the GPU server does not even start: CPU, with the reason
        stop();
        std::fs::write(&failflag, b"x").unwrap();
        let v = ask("start fails");
        assert!(has(&v, "none"), "{v}");
        assert!(compute_status()["fallback"].as_str().unwrap().contains("out of device memory"), "{}", compute_status());
        assert!(running());
        stop();
        assert!(!running());
        let _ = std::fs::remove_dir_all(&base);
    }

    /// real download of the pinned runtime (network; `cargo test -- --ignored real_runtime`): curl, SHA-256, unpack, find llama-server, run it
    #[cfg(unix)]
    #[test]
    #[ignore]
    fn real_runtime_download_and_start() {
        let _env = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner()); // the tests share the process environment (PM_DATA_DIR)
        let base = std::env::temp_dir().join(format!("pm-ai-real-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::env::set_var("PM_DATA_DIR", &base);
        let seen = std::sync::Mutex::new(Vec::<String>::new());
        let em = |s: &str, _d: u64, _t: u64| seen.lock().unwrap_or_else(|e| e.into_inner()).push(s.to_string());
        install_runtime(&em).unwrap();
        let steps = seen.lock().unwrap_or_else(|e| e.into_inner()).clone();
        assert!(steps.contains(&"runtime".to_string()) && steps.contains(&"verify".to_string()) && steps.contains(&"unpack".to_string()), "{steps:?}");
        let exe = runtime_exe().expect("llama-server found");
        let o = Command::new(&exe).arg("--version").output().unwrap();
        let out = format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr));
        assert!(o.status.success() && out.contains("version"), "{out}");
        // second call is a no-op
        install_runtime(&em).unwrap();
        assert!(runtime_current());
        assert_eq!(seen.lock().unwrap_or_else(|e| e.into_inner()).iter().filter(|x| *x == "unpack").count(), 1);
        // an old runtime (no marker, as after 1.2.1) is replaced on the next install
        std::fs::remove_file(pin_marker().unwrap()).unwrap();
        assert!(!runtime_current() && ai_status()["runtime"]["update"] == true);
        install_runtime(&em).unwrap();
        assert!(runtime_current() && ai_status()["runtime"]["update"] == false);
        assert_eq!(seen.lock().unwrap_or_else(|e| e.into_inner()).iter().filter(|x| *x == "unpack").count(), 2);
        // a wrong hash is refused and the file deleted
        let mut bad = pins()["runtime"][plat()].clone();
        bad["sha256"] = json!("0".repeat(64));
        let dest = base.join("ai-local").join("bad.bin");
        let e = fetch_pinned(&em, "runtime", &bad, &dest).unwrap_err();
        assert!(e.starts_with("sha256-mismatch"), "{e}");
        assert!(!dest.exists());
        let _ = std::fs::remove_dir_all(&base);
    }

    /// real model: download (SHA-256 checked), start llama-server, ask, measure RAM + speed
    /// `PM_AI_TEST_DIR=/some/dir cargo test real_model -- --ignored --nocapture` (keeps the download there for the next run)
    #[cfg(target_os = "linux")]
    #[test]
    #[ignore]
    fn real_model_download_and_ask() {
        let _env = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner()); // the tests share the process environment (PM_DATA_DIR)
        let base = std::env::var("PM_AI_TEST_DIR").map(PathBuf::from).unwrap_or_else(|_| std::env::temp_dir().join(format!("pm-ai-real-model-{}", std::process::id())));
        std::env::set_var("PM_DATA_DIR", &base);
        let em = |s: &str, d: u64, t: u64| if s != "verify" || d == t { eprintln!("  {s} {d}/{t}") };
        install_runtime(&em).unwrap();
        install_model(&em, false).unwrap();
        let rss = |pid: u32| std::fs::read_to_string(format!("/proc/{pid}/status")).unwrap_or_default().lines().find(|l| l.starts_with("VmRSS")).unwrap_or("").to_string();
        let t0 = Instant::now();
        let a = ask_blocking("Answer in Slovak, one short sentence.", "What does a power-system engineer study?", None, Some(60)).unwrap();
        eprintln!("first answer (incl. model load) {:.1}s: {a}", t0.elapsed().as_secs_f32());
        let pid = srv().lock().unwrap_or_else(|e| e.into_inner()).as_ref().unwrap().child.id();
        eprintln!("llama-server after first answer: {}", rss(pid));
        let t1 = Instant::now();
        let a = ask_blocking("Answer in Slovak, one short sentence.", "Why is voltage control important in a grid?", None, Some(60)).unwrap();
        eprintln!("second answer {:.1}s: {a}", t1.elapsed().as_secs_f32());
        eprintln!("llama-server RSS: {}", rss(pid));
        stop();
        assert!(!a.is_empty());
    }
}
