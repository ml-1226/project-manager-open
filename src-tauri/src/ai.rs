// Optional local AI assistant (off by default, nothing leaves the PC).
//
// * Nothing is bundled. Settings → AI downloads two PINNED files on a click: the llama.cpp runtime (llama-server, MIT) from
//   GitHub Releases and one small GGUF model (Apache-2.0) from Hugging Face. The exact URLs + SHA-256 + sizes live in
//   resources/ai-pins.json; a file whose SHA-256 differs is deleted, an empty pin (not filled yet) refuses the download.
// * Everything is stored in <local app data>/ai (not in the data folder: the model is ~1 GB and that folder may sync to OneDrive).
// * The model is loaded on demand: llama-server starts on 127.0.0.1 (random port, random API key, no web UI) at the first
//   question and is stopped again after a few idle minutes and when the app exits. No other network traffic.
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
fn sys_tool(name: &str) -> PathBuf {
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

fn hide(c: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let _ = c;
}

/// one pinned file: Ok((url, sha256, size)) or why it cannot be used yet
fn pin_of(v: &Value) -> Result<(String, String, u64), String> {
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

fn model_file() -> Option<PathBuf> {
    let f = pins()["model"]["file"].as_str()?.to_string();
    if f.is_empty() || f.contains(['/', '\\']) || !f.ends_with(".gguf") {
        return None;
    }
    Some(ai_dir()?.join("model").join(f))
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
        "runtime": { "installed": rt_ok, "tag": p["runtime"]["tag"], "license": p["runtime"]["license"], "size": p["runtime"][plat()]["size"] },
        "model": { "installed": model_ok, "name": p["model"]["name"], "file": p["model"]["file"], "license": p["model"]["license"], "size": p["model"]["size"], "source": p["model"]["source"] },
        "pinsError": rt.err().or(md.err()),
        "running": running(),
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

type Emit<'a> = &'a dyn Fn(&str, u64, u64);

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
fn fetch_pinned(emit: Emit, step: &str, v: &Value, dest: &Path) -> Result<(), String> {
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
    if runtime_exe().is_some() {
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
    let _ = std::fs::remove_dir_all(dir.join("runtime"));
    std::fs::rename(&tmp, dir.join("runtime")).map_err(|e| e.to_string())?;
    if runtime_exe().is_none() {
        return Err("runtime: llama-server not found in the archive".into());
    }
    Ok(())
}

fn install_model(emit: Emit) -> Result<(), String> {
    let mf = model_file().ok_or("bad model pin")?;
    if mf.is_file() {
        return Ok(());
    }
    fetch_pinned(emit, "model", &pins()["model"], &mf)
}

/// download the runtime (zip / tar.gz) and the model, verify both, unpack the runtime
#[tauri::command]
pub async fn ai_install(app: tauri::AppHandle) -> Result<(), String> {
    if INSTALLING.swap(true, Ordering::SeqCst) {
        return Err("already installing".into());
    }
    CANCEL.store(false, Ordering::SeqCst);
    let h = app.clone();
    let r = tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let em = |step: &str, done: u64, total: u64| emit(&h, step, done, total);
        install_runtime(&em)?;
        install_model(&em)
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

/// stop the server and delete everything downloaded (runtime + model)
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

/// start llama-server on demand → (port, key); waits until the model is loaded
fn ensure_server() -> Result<(u16, String), String> {
    let mut g = srv().lock().map_err(|e| e.to_string())?;
    if let Some(s) = g.as_mut() {
        if s.child.try_wait().ok().flatten().is_none() {
            return Ok((s.port, s.key.clone()));
        }
        *g = None;
    }
    let exe = runtime_exe().ok_or("not-installed")?;
    let model = model_file().filter(|f| f.is_file()).ok_or("not-installed")?;
    let p = pins();
    let port = free_port()?;
    let key = crate::updater::sha256_hex(format!("{}-{}-{:p}-{}", crate::store::now_ms(), std::process::id(), &port, port).as_bytes());
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).div_ceil(2).clamp(2, 8);
    let mut c = Command::new(&exe);
    c.current_dir(exe.parent().unwrap_or(Path::new(".")));
    c.arg("-m").arg(&model).args(["--host", "127.0.0.1", "--port"]).arg(port.to_string()).args(["--api-key", &key, "-t"]).arg(threads.to_string());
    for a in p["settings"]["args"].as_array().into_iter().flatten().filter_map(|a| a.as_str()) {
        c.arg(a);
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
    loop {
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            let log = tail.lock().map(|t| t.clone()).unwrap_or_default();
            return Err(format!("llama-server exited ({st}): {}", log.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("")));
        }
        if matches!(http_local(port, "GET", "/health", &key, None, Duration::from_secs(2)), Ok((200, _))) {
            break;
        }
        if t0.elapsed() > Duration::from_secs(240) {
            let _ = child.kill();
            let _ = child.wait();
            return Err("llama-server did not start in time".into());
        }
        std::thread::sleep(Duration::from_millis(400));
    }
    *g = Some(Srv { child, port, key: key.clone() });
    Ok((port, key))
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
#[tauri::command]
pub async fn ai_ask(system: String, user: String, schema: Option<Value>, max_tokens: Option<u32>, idle_min: Option<u64>) -> Result<String, String> {
    if system.len() + user.len() > 24_000 {
        return Err("prompt too long".into());
    }
    if let Some(m) = idle_min {
        IDLE_MS.store(m.clamp(1, 60) * 60_000, Ordering::SeqCst);
    }
    tauri::async_runtime::spawn_blocking(move || ask_blocking(&system, &user, schema, max_tokens)).await.map_err(|e| e.to_string())?
}

fn ask_blocking(system: &str, user: &str, schema: Option<Value>, max_tokens: Option<u32>) -> Result<String, String> {
    idle_watch();
    let _one = ask_lock().lock().map_err(|e| e.to_string())?;
    let (port, key) = ensure_server()?;
    LAST_USE.store(crate::store::now_ms(), Ordering::SeqCst);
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
    let (st, text) = http_local(port, "POST", "/v1/chat/completions", &key, Some(&body.to_string()), Duration::from_secs(300))?;
    LAST_USE.store(crate::store::now_ms(), Ordering::SeqCst);
    if st != 200 {
        return Err(format!("llama-server {st}: {}", text.chars().take(300).collect::<String>()));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| format!("bad answer: {e}"))?;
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
mod tests {
    use super::*;

    #[test]
    fn pins_file_is_valid_and_hosts_are_allowed() {
        let p = pins();
        assert!(p["model"]["file"].as_str().is_some_and(|f| f.ends_with(".gguf")));
        assert!(p["settings"]["args"].is_array());
        for v in [&p["runtime"]["win"], &p["runtime"]["linux"], &p["model"]] {
            let u = v["url"].as_str().unwrap_or("");
            assert!(u.is_empty() || HOSTS.iter().any(|h| u.starts_with(h)), "{u}");
        }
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

    /// whole path with a fake llama-server (python3): start on demand, API key, JSON schema is sent, answer, stop
    #[cfg(unix)]
    #[test]
    fn fake_server_end_to_end() {
        use std::os::unix::fs::PermissionsExt;
        let base = std::env::temp_dir().join(format!("pm-ai-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::env::set_var("PM_DATA_DIR", &base);
        let rt = base.join("ai-local").join("runtime");
        std::fs::create_dir_all(&rt).unwrap();
        std::fs::create_dir_all(base.join("ai-local").join("model")).unwrap();
        std::fs::write(model_file().unwrap(), b"not a model").unwrap();
        let py = r#"#!/usr/bin/env python3
import sys, json
from http.server import BaseHTTPRequestHandler, HTTPServer
a = sys.argv; port = int(a[a.index("--port") + 1]); key = a[a.index("--api-key") + 1]
class H(BaseHTTPRequestHandler):
    def log_message(self, *x): pass
    def send(self, code, body):
        b = body.encode(); self.send_response(code); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        self.send(200, "{}") if self.headers.get("Authorization") == "Bearer " + key or self.path == "/health" else self.send(401, "{}")
    def do_POST(self):
        if self.headers.get("Authorization") != "Bearer " + key: return self.send(401, "no key")
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        ok = "json_schema" in req.get("response_format", {})
        txt = "<think>x</think>" + json.dumps({"schema": ok, "user": req["messages"][1]["content"]})
        self.send(200, json.dumps({"choices": [{"message": {"content": txt}}]}))
HTTPServer(("127.0.0.1", port), H).serve_forever()
"#;
        let exe = rt.join("llama-server");
        std::fs::write(&exe, py).unwrap();
        std::fs::set_permissions(&exe, std::fs::Permissions::from_mode(0o755)).unwrap();
        assert!(!running());
        let a = ask_blocking("sys", "hello", Some(json!({"type": "object"})), Some(50)).unwrap();
        let v: Value = serde_json::from_str(&a).unwrap();
        assert_eq!(v, json!({"schema": true, "user": "hello"})); // <think> removed, schema forwarded, key accepted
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
        let base = std::env::temp_dir().join(format!("pm-ai-real-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::env::set_var("PM_DATA_DIR", &base);
        let seen = std::sync::Mutex::new(Vec::<String>::new());
        let em = |s: &str, _d: u64, _t: u64| seen.lock().unwrap().push(s.to_string());
        install_runtime(&em).unwrap();
        let steps = seen.lock().unwrap().clone();
        assert!(steps.contains(&"runtime".to_string()) && steps.contains(&"verify".to_string()) && steps.contains(&"unpack".to_string()), "{steps:?}");
        let exe = runtime_exe().expect("llama-server found");
        let o = Command::new(&exe).arg("--version").output().unwrap();
        let out = format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr));
        assert!(o.status.success() && out.contains("version"), "{out}");
        // second call is a no-op
        install_runtime(&em).unwrap();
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
        let base = std::env::var("PM_AI_TEST_DIR").map(PathBuf::from).unwrap_or_else(|_| std::env::temp_dir().join(format!("pm-ai-real-model-{}", std::process::id())));
        std::env::set_var("PM_DATA_DIR", &base);
        let em = |s: &str, d: u64, t: u64| if s != "verify" || d == t { eprintln!("  {s} {d}/{t}") };
        install_runtime(&em).unwrap();
        install_model(&em).unwrap();
        let rss = |pid: u32| std::fs::read_to_string(format!("/proc/{pid}/status")).unwrap_or_default().lines().find(|l| l.starts_with("VmRSS")).unwrap_or("").to_string();
        let t0 = Instant::now();
        let a = ask_blocking("Answer in Slovak, one short sentence.", "What does a power-system engineer study?", None, Some(60)).unwrap();
        eprintln!("first answer (incl. model load) {:.1}s: {a}", t0.elapsed().as_secs_f32());
        let pid = srv().lock().unwrap().as_ref().unwrap().child.id();
        eprintln!("llama-server after first answer: {}", rss(pid));
        let t1 = Instant::now();
        let a = ask_blocking("Answer in Slovak, one short sentence.", "Why is voltage control important in a grid?", None, Some(60)).unwrap();
        eprintln!("second answer {:.1}s: {a}", t1.elapsed().as_secs_f32());
        eprintln!("llama-server RSS: {}", rss(pid));
        stop();
        assert!(!a.is_empty());
    }
}
