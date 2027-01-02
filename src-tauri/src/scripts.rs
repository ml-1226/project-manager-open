// Scripts: runs Python scripts (post-processing, PowerFactory engine mode) as a windowless process and
// streams their output to the UI ("script-event"). Scripts meant for the PowerFactory GUI are written to a
// fixed runner file that a ComPython object in PowerFactory points to.
// Vibecoded by Martin Lukacin
use crate::S;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::Emitter;

fn runs() -> &'static Mutex<HashMap<String, Arc<Mutex<Child>>>> {
    static R: OnceLock<Mutex<HashMap<String, Arc<Mutex<Child>>>>> = OnceLock::new();
    R.get_or_init(|| Mutex::new(HashMap::new()))
}

/// stdin of runs started with `interactive` (step-by-step run: the script waits for a line from the app)
fn stdins() -> &'static Mutex<HashMap<String, std::process::ChildStdin>> {
    static R: OnceLock<Mutex<HashMap<String, std::process::ChildStdin>>> = OnceLock::new();
    R.get_or_init(|| Mutex::new(HashMap::new()))
}

/// The app's own data folder (%LOCALAPPDATA%\sk.lukacin.projectmanager): survives updates and uninstalling,
/// so the Python copied / downloaded from Settings → Python lives here.
pub fn local_dir() -> Option<PathBuf> {
    let base = if cfg!(windows) { std::env::var_os("LOCALAPPDATA").map(PathBuf::from) } else { std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local").join("share")) };
    base.map(|b| b.join("sk.lukacin.projectmanager"))
}

/// Python of the app: <app folder>/python (portable app, older installs) or <local data>/python (installed app)
pub fn bundled_python() -> Option<PathBuf> {
    let mut dirs = vec![];
    if let Some(d) = std::env::current_exe().ok().and_then(|e| e.parent().map(|p| p.join("python"))) {
        dirs.push(d);
    }
    if let Some(d) = local_dir() {
        dirs.push(d.join("python"));
    }
    dirs.into_iter().flat_map(|d| [d.join("python.exe"), d.join("bin").join("python3")]).find(|p| p.is_file())
}

/// "C:\...\python.exe", "python", "py -3.11" → program + leading arguments; empty = the bundled Python
fn interpreter(spec: &str) -> (String, Vec<String>) {
    let s = spec.trim();
    if s.is_empty() {
        if let Some(p) = bundled_python() {
            return (p.to_string_lossy().to_string(), vec![]);
        }
    }
    let s = if s.is_empty() { if cfg!(windows) { "python" } else { "python3" } } else { s };
    if Path::new(s).is_file() {
        return (s.to_string(), vec![]);
    }
    let s = s.trim_matches('"');
    if Path::new(s).is_file() {
        return (s.to_string(), vec![]);
    }
    let mut it = s.split_whitespace().map(String::from);
    (it.next().unwrap_or_default(), it.collect())
}

fn command(spec: &str) -> Command {
    let (prog, pre) = interpreter(spec);
    let mut c = Command::new(prog);
    crate::ai::clean_env(&mut c);
    c.args(pre).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped())
        .env("PYTHONIOENCODING", "utf-8").env("PYTHONUNBUFFERED", "1").env("MPLBACKEND", "Agg");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c
}

/// Python version + which of the given modules are importable
#[tauri::command]
pub async fn script_python_info(python: String, modules: Vec<String>) -> Value {
    let mods: Vec<String> = modules.into_iter().filter(|m| m.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.')).collect();
    let code = format!(
        "import sys, json, importlib.util as u\nprint(json.dumps({{'version': sys.version.split()[0], 'exe': sys.executable, 'mods': {{m: u.find_spec(m) is not None for m in {:?}}}}}))",
        mods
    );
    let r = tauri::async_runtime::spawn_blocking(move || command(&python).arg("-c").arg(code).output()).await;
    match r {
        Ok(Ok(o)) if o.status.success() => serde_json::from_slice::<Value>(String::from_utf8_lossy(&o.stdout).trim().as_bytes()).unwrap_or(json!({"error": "no answer"})),
        Ok(Ok(o)) => json!({"error": String::from_utf8_lossy(&o.stderr).trim().chars().take(800).collect::<String>()}),
        Ok(Err(e)) => json!({"error": e.to_string()}),
        Err(e) => json!({"error": e.to_string()}),
    }
}

/// run `python [-u] <code as file name> args…` (or `python args…` when code is empty, e.g. pip install)
#[tauri::command]
pub fn script_run(app: S, python: String, code: Option<String>, name: String, args: Vec<String>, cwd: Option<String>, interactive: Option<bool>) -> Result<String, String> {
    let id = crate::store::uid("sr");
    let mut c = command(&python);
    if interactive.unwrap_or(false) {
        c.stdin(Stdio::piped());
    }
    let mut tmp_file: Option<PathBuf> = None;
    if let Some(code) = code.filter(|c| !c.is_empty()) {
        let dir = crate::tmpdir::sub("scripts");
        let safe: String = name.chars().map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' }).collect();
        let f = dir.join(format!("{safe}_{id}.py"));
        std::fs::write(&f, code).map_err(|e| e.to_string())?;
        c.arg("-u").arg(&f);
        tmp_file = Some(f);
    }
    c.args(&args);
    if let Some(d) = cwd.filter(|d| Path::new(d).is_dir()) {
        c.current_dir(d);
    }
    let mut child = c.spawn().map_err(|e| format!("Python could not be started ({}): {e}", interpreter(&python).0))?;
    let out = child.stdout.take();
    let err = child.stderr.take();
    if let Some(si) = child.stdin.take() {
        stdins().lock().unwrap_or_else(|e| e.into_inner()).insert(id.clone(), si);
    }
    let child = Arc::new(Mutex::new(child));
    runs().lock().unwrap_or_else(|e| e.into_inner()).insert(id.clone(), child.clone());
    let h = app.handle.clone();
    let id2 = id.clone();
    std::thread::spawn(move || {
        let pipe = |r: Option<Box<dyn std::io::Read + Send>>, t: &'static str, h: tauri::AppHandle, id: String| {
            std::thread::spawn(move || {
                if let Some(r) = r {
                    for l in BufReader::new(r).lines().map_while(Result::ok) {
                        let _ = h.emit("script-event", json!({"run": id, "t": t, "line": l}));
                    }
                }
            })
        };
        let a = pipe(out.map(|x| Box::new(x) as Box<dyn std::io::Read + Send>), "out", h.clone(), id2.clone());
        let b = pipe(err.map(|x| Box::new(x) as Box<dyn std::io::Read + Send>), "err", h.clone(), id2.clone());
        let _ = a.join();
        let _ = b.join();
        let code = child.lock().unwrap_or_else(|e| e.into_inner()).wait().ok().and_then(|s| s.code()).unwrap_or(-1);
        let _ = h.emit("script-event", json!({"run": id2, "t": "exit", "code": code}));
        runs().lock().unwrap_or_else(|e| e.into_inner()).remove(&id2);
        stdins().lock().unwrap_or_else(|e| e.into_inner()).remove(&id2);
        if let Some(f) = tmp_file {
            let _ = std::fs::remove_file(f);
        }
    });
    Ok(id)
}

#[tauri::command]
pub fn script_cancel(id: String) {
    stdins().lock().unwrap_or_else(|e| e.into_inner()).remove(&id);
    if let Some(c) = runs().lock().unwrap_or_else(|e| e.into_inner()).get(&id).cloned() {
        let _ = c.lock().unwrap_or_else(|e| e.into_inner()).kill();
    }
}

/// one line to the stdin of a step-by-step run ("next" = one more block, "all" = to the end)
#[tauri::command]
pub fn script_input(id: String, text: String) -> Result<(), String> {
    let text: String = text.chars().filter(|c| !c.is_control()).take(40).collect();
    let mut m = stdins().lock().unwrap_or_else(|e| e.into_inner());
    let si = m.get_mut(&id).ok_or("the run is not waiting for input")?;
    si.write_all(format!("{text}\n").as_bytes()).and_then(|_| si.flush()).map_err(|e| e.to_string())
}

/// the fixed file a ComPython object in PowerFactory runs: <data>/scripts/pm_pf_run.py
#[tauri::command]
pub fn script_runner_file(app: S, content: Option<String>) -> Result<String, String> {
    let dir = app.store.lock().unwrap_or_else(|e| e.into_inner()).dir.join("scripts");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let f = dir.join("pm_pf_run.py");
    if let Some(c) = content {
        std::fs::write(&f, c).map_err(|e| e.to_string())?;
    } else if !f.exists() {
        std::fs::write(&f, "# Project Manager: the script chosen in Scripts → Run in PowerFactory is written here.\n").map_err(|e| e.to_string())?;
    }
    Ok(f.to_string_lossy().to_string())
}

/// the Python that ships with the app (path + version), for Settings → Python
#[tauri::command]
pub async fn py_runtime() -> Value {
    let Some(p) = bundled_python() else { return json!({"bundled": false}) };
    let path = p.to_string_lossy().to_string();
    let r = tauri::async_runtime::spawn_blocking(move || {
        command("").arg("-c").arg("import sys, json; print(json.dumps({'version': sys.version.split()[0]}))").output()
    })
    .await;
    let version = match r {
        Ok(Ok(o)) => serde_json::from_slice::<Value>(String::from_utf8_lossy(&o.stdout).trim().as_bytes()).ok().and_then(|v| v["version"].as_str().map(String::from)).unwrap_or_default(),
        _ => String::new(),
    };
    let local = local_dir().is_some_and(|d| p.starts_with(d));
    json!({"bundled": true, "path": path, "version": version, "local": local})
}

// ---- Settings → Python: no Python next to the app (installed app, deleted folder) → copy an existing one or download one.
// Progress goes to the UI as "py-install" events { t: step | log | done | error, msg }.

fn py_event(h: &tauri::AppHandle, t: &str, msg: &str) {
    let _ = h.emit("py-install", json!({"t": t, "msg": msg}));
}

fn hide(c: &mut Command) {
    crate::ai::clean_env(c);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let _ = c;
}

/// run a command, send the tail of its output to the UI as log lines
fn run_logged(h: &tauri::AppHandle, mut c: Command) -> Result<(), String> {
    c.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    hide(&mut c);
    let o = c.output().map_err(|e| e.to_string())?;
    let text = format!("{}\n{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr));
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    for l in &lines[lines.len().saturating_sub(6)..] {
        py_event(h, "log", l);
    }
    if o.status.success() { Ok(()) } else { Err(format!("exit code {}", o.status.code().unwrap_or(-1))) }
}

fn finish(h: &tauri::AppHandle, r: Result<(), String>) -> Result<(), String> {
    match &r {
        Ok(()) => py_event(h, "done", ""),
        Err(e) => py_event(h, "error", e),
    }
    r
}

/// the Python folder: the given folder itself, or one that has a `python` subfolder
fn python_folder(p: &Path) -> Option<PathBuf> {
    [p.to_path_buf(), p.join("python")].into_iter().find(|d| d.join("python.exe").is_file())
}

fn target_dir() -> Result<PathBuf, String> {
    let dst = local_dir().ok_or("no local data folder")?.join("python");
    if dst.exists() {
        return Err("There is a Python folder in the local data folder already – remove it first (Settings → Python)".into());
    }
    Ok(dst)
}

/// copy a Python folder of an earlier installation (e.g. the old portable app) next to the app's data
#[tauri::command]
pub async fn py_adopt(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let h = app.clone();
    let r = tauri::async_runtime::spawn_blocking(move || {
        let src = python_folder(Path::new(path.trim().trim_matches('"'))).ok_or("There is no python.exe in that folder")?;
        let dst = target_dir()?;
        py_event(&app, "step", "copy");
        std::fs::create_dir_all(&dst).map_err(|e| e.to_string())?;
        let mut c = Command::new("robocopy");
        c.arg(&src).arg(&dst).args(["/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/R:2", "/W:1"]);
        c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        hide(&mut c);
        let code = c.status().map_err(|e| e.to_string())?.code().unwrap_or(16);
        if code >= 8 {
            let _ = std::fs::remove_dir_all(&dst);
            return Err(format!("copy failed (robocopy {code})"));
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);
    finish(&h, r)
}

const PBS_TAG: &str = "20241219";
/// SHA-256 of that archive, pinned here (checked against the download, not against a file from the same server)
const PBS_SHA256: &str = "de7e417d1abc46f187790a06a1a691532793f509e0b7f8be79cec25c5fb5f108";
const PBS_FILE: &str = "cpython-3.12.8%2B20241219-x86_64-pc-windows-msvc-install_only.tar.gz"; // python-build-standalone (astral-sh)

/// download Python 3.12 (python-build-standalone, SHA-256 checked) and the libraries of the converter and scripts
#[tauri::command]
pub async fn py_install(app: tauri::AppHandle) -> Result<(), String> {
    let h = app.clone();
    let r = tauri::async_runtime::spawn_blocking(move || {
        if !cfg!(windows) {
            return Err("Only on Windows".to_string());
        }
        let dst = target_dir()?;
        let base = dst.parent().ok_or("no folder")?.to_path_buf();
        let tmp = base.join("python-setup");
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
        let result = (|| {
            py_event(&app, "step", "download");
            let url = format!("https://github.com/astral-sh/python-build-standalone/releases/download/{PBS_TAG}/{PBS_FILE}");
            let file = tmp.join("python.tar.gz");
            crate::updater::http(&url, "", "application/octet-stream", Some(&file))?;
            let data = std::fs::read(&file).map_err(|e| e.to_string())?;
            if crate::updater::sha256_hex(&data) != PBS_SHA256 {
                return Err("SHA-256 of the downloaded Python does not match – not installed".to_string());
            }
            py_event(&app, "step", "extract");
            let mut c = Command::new("tar");
            c.arg("-xzf").arg(&file).arg("-C").arg(&tmp);
            run_logged(&app, c)?;
            std::fs::rename(tmp.join("python"), &dst).map_err(|e| e.to_string())?;
            py_event(&app, "step", "packages");
            // the libraries of the converter engine (the build-only tool pyinstaller is left out)
            let req: String = include_str!("../../converter-engine/requirements.txt").lines().filter(|l| !l.to_lowercase().starts_with("pyinstaller")).collect::<Vec<_>>().join("\n");
            let reqf = tmp.join("requirements.txt");
            std::fs::write(&reqf, req).map_err(|e| e.to_string())?;
            let mut c = Command::new(dst.join("python.exe"));
            c.args(["-m", "pip", "install", "--disable-pip-version-check", "--no-warn-script-location", "-r"]).arg(&reqf);
            run_logged(&app, c)?;
            // matplotlib is used by the scripts, not by the engine
            let mut c = Command::new(dst.join("python.exe"));
            c.args(["-m", "pip", "install", "--disable-pip-version-check", "--no-warn-script-location", "matplotlib", "lxml"]);
            run_logged(&app, c)
        })();
        let _ = std::fs::remove_dir_all(&tmp);
        if result.is_err() {
            let _ = std::fs::remove_dir_all(&dst);
        }
        result
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);
    finish(&h, r)
}

/// remove the Python of the local data folder (the copy / download from Settings → Python)
#[tauri::command]
pub async fn py_remove() -> Result<(), String> {
    let d = local_dir().ok_or("no local data folder")?.join("python");
    if d.is_dir() {
        std::fs::remove_dir_all(&d).map_err(|e| e.to_string())?;
    }
    Ok(())
}
