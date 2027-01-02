// Converter: runs the converter engine (Python: PyMuPDF / Windows OCR / pdf2docx / MS Word) as a separate,
// windowless process and streams its JSON-lines progress to the UI ("conv-event"). The engine is found
// automatically next to the app; the older CAD Converter v6 exe works as a fallback for OCR / PDF → Word.
// Vibecoded by Martin Lukacin
use crate::S;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const ENGINE_EXE: &str = "pm-converter-engine.exe";

struct Job {
    child: Option<Arc<Mutex<Child>>>,
    cancel: PathBuf,
}
fn jobs() -> &'static Mutex<HashMap<String, Job>> {
    static J: OnceLock<Mutex<HashMap<String, Job>>> = OnceLock::new();
    J.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Engine, // pm-converter-engine.exe (all tools)
    Python, // pm_engine.py run with Python (all tools, for testing without building)
    Legacy, // Converter_V6.exe --ocr (OCR + PDF → Word only)
}

fn kind_of(p: &Path) -> Kind {
    let n = p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
    if n.ends_with(".py") {
        Kind::Python
    } else if n.starts_with("converter_v") || n.starts_with("cad") {
        Kind::Legacy
    } else {
        Kind::Engine
    }
}

fn candidates(app: &crate::App, custom: &str) -> Vec<PathBuf> {
    let mut v = vec![];
    if !custom.trim().is_empty() {
        v.push(PathBuf::from(custom.trim()));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            v.push(d.join("converter").join(ENGINE_EXE));
            v.push(d.join(ENGINE_EXE));
            v.push(d.join("converter-engine").join("pm_engine.py"));
        }
    }
    let data = app.store.lock().unwrap_or_else(|e| e.into_inner()).dir.clone();
    v.push(data.join("converter").join(ENGINE_EXE));
    v
}

fn find(app: &crate::App) -> Option<PathBuf> {
    let custom = app.store.lock().unwrap_or_else(|e| e.into_inner()).read_json("settings.json", json!({})).get("converterEngine").and_then(|v| v.as_str()).unwrap_or("").to_string();
    candidates(app, &custom).into_iter().find(|p| p.is_file())
}

fn python_for(script: &Path) -> PathBuf {
    // the Python shipped with the app has every library the engine needs
    if let Some(p) = crate::scripts::bundled_python() {
        return p;
    }
    let dir = script.parent().unwrap_or(Path::new("."));
    for p in [dir.join(".venv").join("Scripts").join("python.exe"), dir.join(".venv").join("bin").join("python3")] {
        if p.is_file() {
            return p;
        }
    }
    PathBuf::from(if cfg!(windows) { "python" } else { "python3" })
}

fn command(engine: &Path, args: &[&str]) -> Command {
    let mut c = if kind_of(engine) == Kind::Python {
        let mut c = Command::new(python_for(engine));
        c.arg("-X").arg("utf8").arg(engine);
        c
    } else {
        Command::new(engine)
    };
    crate::ai::clean_env(&mut c);
    c.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).env("PYTHONIOENCODING", "utf-8");
    if let Some(d) = engine.parent() {
        c.current_dir(d);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c
}

/// engine status for the Converter page
#[tauri::command]
pub async fn conv_info(app: S<'_>) -> Result<Value, String> {
    let Some(p) = find(&app) else {
        return Ok(json!({"found": false}));
    };
    let path = p.to_string_lossy().to_string();
    let k = kind_of(&p);
    if k == Kind::Legacy {
        return Ok(json!({"found": true, "path": path, "kind": "legacy", "tools": ["pdf2word", "ocr"], "langs": {}, "word": false}));
    }
    let out = tauri::async_runtime::spawn_blocking(move || command(&p, &["--info"]).output()).await.map_err(|e| e.to_string())?;
    match out {
        Ok(o) => {
            let line = String::from_utf8_lossy(&o.stdout).lines().find(|l| l.contains("\"info\"")).unwrap_or("").to_string();
            match serde_json::from_str::<Value>(&line) {
                Ok(mut v) => {
                    v["found"] = json!(true);
                    v["path"] = json!(path);
                    v["kind"] = json!(if k == Kind::Python { "python" } else { "engine" });
                    Ok(v)
                }
                Err(_) => Ok(json!({"found": true, "path": path, "broken": true,
                    "error": String::from_utf8_lossy(&o.stderr).chars().rev().take(1500).collect::<String>().chars().rev().collect::<String>()})),
            }
        }
        Err(e) => Ok(json!({"found": true, "path": path, "broken": true, "error": e.to_string()})),
    }
}

fn emit(h: &AppHandle, id: &str, mut v: Value) {
    v["job"] = json!(id);
    let _ = h.emit("conv-event", v);
}

/// start a conversion job; progress arrives as "conv-event" {job, t: start|progress|done|error|cancelled|end|exit}
#[tauri::command]
pub fn conv_run(app: S, job: Value) -> Result<String, String> {
    let engine = find(&app).ok_or("engine not found")?;
    let id = crate::store::uid("cv");
    let tmp = crate::tmpdir::sub("converter");
    let cancel = tmp.join(format!("{id}.cancel"));
    let _ = std::fs::remove_file(&cancel);
    let h = app.handle.clone();
    let files = job.get("files").and_then(|f| f.as_array()).cloned().unwrap_or_default();
    if files.is_empty() {
        return Err("no files".into());
    }
    if kind_of(&engine) == Kind::Legacy {
        legacy(h, id.clone(), engine, job, cancel.clone());
        return Ok(id);
    }
    let mut j = job.clone();
    j["cancel"] = json!(cancel.to_string_lossy());
    let jf = tmp.join(format!("{id}.json"));
    std::fs::write(&jf, serde_json::to_vec(&j).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let mut child = command(&engine, &["--job", &jf.to_string_lossy()]).spawn().map_err(|e| format!("cannot start the engine: {e}"))?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let stderr = child.stderr.take();
    let child = Arc::new(Mutex::new(child));
    jobs().lock().unwrap_or_else(|e| e.into_inner()).insert(id.clone(), Job { child: Some(child.clone()), cancel: cancel.clone() });
    let id2 = id.clone();
    std::thread::spawn(move || {
        // stderr is drained in its own thread so a chatty library can never block the engine
        let err_buf = Arc::new(Mutex::new(String::new()));
        let eb = err_buf.clone();
        let et = stderr.map(|s| std::thread::spawn(move || {
            for l in BufReader::new(s).lines().map_while(Result::ok) {
                let mut b = eb.lock().unwrap_or_else(|e| e.into_inner());
                if b.len() < 20000 {
                    b.push_str(&l);
                    b.push('\n');
                }
            }
        }));
        let mut ended = false;
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Ok(v) = serde_json::from_str::<Value>(&line) {
                ended |= v.get("t").and_then(|t| t.as_str()) == Some("end");
                emit(&h, &id2, v);
            }
        }
        let code = child.lock().unwrap_or_else(|e| e.into_inner()).wait().ok().and_then(|s| s.code()).unwrap_or(-1);
        if let Some(t) = et {
            let _ = t.join();
        }
        let err = err_buf.lock().unwrap_or_else(|e| e.into_inner()).clone();
        if !ended {
            // crashed before finishing: tell the UI what stderr said
            let tail: String = err.lines().filter(|l| !l.contains("Warning")).collect::<Vec<_>>().join("\n");
            let tail: String = tail.chars().rev().take(1500).collect::<String>().chars().rev().collect();
            emit(&h, &id2, json!({"t": "error", "file": -1, "msg": if tail.is_empty() { format!("engine stopped (exit code {code})") } else { tail }}));
        }
        emit(&h, &id2, json!({"t": "exit", "code": code}));
        let _ = std::fs::remove_file(&jf);
        let _ = std::fs::remove_file(&cancel);
        jobs().lock().unwrap_or_else(|e| e.into_inner()).remove(&id2);
    });
    Ok(id)
}

/// CAD Converter v6 has only `--ocr IN OUT [--lang xx] [--force]`; one process per file
fn legacy(h: AppHandle, id: String, exe: PathBuf, job: Value, cancel: PathBuf) {
    jobs().lock().unwrap_or_else(|e| e.into_inner()).insert(id.clone(), Job { child: None, cancel: cancel.clone() });
    std::thread::spawn(move || {
        let tool = job["tool"].as_str().unwrap_or("").to_string();
        let o = job["options"].clone();
        let files = job["files"].as_array().cloned().unwrap_or_default();
        let (mut ok, mut failed) = (0, 0);
        for (i, f) in files.iter().enumerate() {
            let (fin, fout) = (f["in"].as_str().unwrap_or(""), f["out"].as_str().unwrap_or(""));
            if cancel.exists() {
                emit(&h, &id, json!({"t": "cancelled", "file": i}));
                failed += 1;
                continue;
            }
            emit(&h, &id, json!({"t": "start", "file": i, "name": Path::new(fin).file_name().map(|n| n.to_string_lossy().to_string())}));
            if tool != "ocr" && tool != "pdf2word" {
                emit(&h, &id, json!({"t": "error", "file": i, "msg": "CAD Converter v6 can only do OCR and PDF → Word from here. Build the converter engine for the other tools."}));
                failed += 1;
                continue;
            }
            emit(&h, &id, json!({"t": "progress", "file": i, "msg": "CAD Converter v6 is working…", "p": null}));
            let lang = o["lang"].as_str().unwrap_or("sk").to_string();
            let mut args: Vec<String> = vec!["--ocr".into(), fin.into(), fout.into(), "--lang".into(), lang];
            if o["force"].as_bool() == Some(true) {
                args.push("--force".into());
            }
            let t0 = Instant::now();
            let a: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
            let errf = format!("{fout}.error.txt");
            let _ = std::fs::remove_file(&errf);
            let res = command(&exe, &a).stdout(Stdio::null()).stderr(Stdio::null()).spawn().and_then(|mut c| {
                loop {
                    if let Some(s) = c.try_wait()? {
                        return Ok(s.code().unwrap_or(-1));
                    }
                    if cancel.exists() {
                        let _ = c.kill();
                        return Ok(-9);
                    }
                    std::thread::sleep(Duration::from_millis(300));
                }
            });
            match res {
                Ok(0) => {
                    ok += 1;
                    emit(&h, &id, json!({"t": "done", "file": i, "outputs": [fout], "seconds": t0.elapsed().as_secs()}));
                }
                Ok(-9) => {
                    failed += 1;
                    emit(&h, &id, json!({"t": "cancelled", "file": i}));
                }
                Ok(code) => {
                    failed += 1;
                    let msg = std::fs::read_to_string(&errf).unwrap_or_else(|_| format!("CAD Converter ended with code {code}"));
                    let _ = std::fs::remove_file(&errf);
                    emit(&h, &id, json!({"t": "error", "file": i, "msg": msg}));
                }
                Err(e) => {
                    failed += 1;
                    emit(&h, &id, json!({"t": "error", "file": i, "msg": e.to_string()}));
                }
            }
        }
        emit(&h, &id, json!({"t": "end", "ok": ok, "failed": failed}));
        emit(&h, &id, json!({"t": "exit", "code": 0}));
        let _ = std::fs::remove_file(&cancel);
        jobs().lock().unwrap_or_else(|e| e.into_inner()).remove(&id);
    });
}

/// stop after the current page (the engine checks the cancel file); hard stop after 10 s
#[tauri::command]
pub fn conv_cancel(id: String) {
    let (cancel, child) = match jobs().lock().unwrap_or_else(|e| e.into_inner()).get(&id) {
        Some(j) => (j.cancel.clone(), j.child.clone()),
        None => return,
    };
    let _ = std::fs::write(&cancel, b"1");
    if let Some(c) = child {
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_secs(10));
            if let Ok(mut ch) = c.lock() {
                if ch.try_wait().ok().flatten().is_none() {
                    let _ = ch.kill();
                }
            }
        });
    }
}

/// look into PDFs / images (page kinds, title-block text) for the app's suggestions – one engine process for all files.
/// Result: array in the order of `files`, each `{pages, items, sample}` or `{error}`; `[]` when the engine cannot do it.
#[tauri::command]
pub async fn conv_scan(app: S<'_>, files: Vec<String>) -> Result<Value, String> {
    let Some(p) = find(&app) else {
        return Ok(json!([]));
    };
    if files.is_empty() || files.len() > 200 || kind_of(&p) == Kind::Legacy {
        return Ok(json!([]));
    }
    let jf = crate::tmpdir::sub("converter").join(format!("{}.scan.json", crate::store::uid("sc")));
    let job = json!({"files": files.iter().map(|f| json!({"in": f})).collect::<Vec<_>>()});
    std::fs::write(&jf, serde_json::to_vec(&job).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let jf2 = jf.clone();
    let out = tauri::async_runtime::spawn_blocking(move || command(&p, &["--scan", &jf2.to_string_lossy()]).output()).await.map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&jf);
    let o = out.map_err(|e| e.to_string())?;
    let mut res: Vec<Value> = vec![json!({"error": "engine has no scan"}); files.len()];
    for line in String::from_utf8_lossy(&o.stdout).lines() {
        if let Ok(v) = serde_json::from_str::<Value>(line) {
            if v.get("t").and_then(|t| t.as_str()) == Some("scan") {
                if let Some(i) = v.get("file").and_then(|i| i.as_u64()).map(|i| i as usize).filter(|i| *i < res.len()) {
                    res[i] = v;
                }
            }
        }
    }
    Ok(Value::Array(res))
}

/// existing output files (to warn before overwriting)
#[tauri::command(async)]
pub fn conv_exists(paths: Vec<String>) -> Vec<String> {
    paths.into_iter().filter(|p| Path::new(p).exists()).collect()
}

// engine sources are part of the app: one click puts them next to the app, build_engine.bat makes the exe
const SRC: [(&str, &str); 4] = [
    ("pm_engine.py", include_str!("../../converter-engine/pm_engine.py")),
    ("ocr.py", include_str!("../../converter-engine/ocr.py")),
    ("requirements.txt", include_str!("../../converter-engine/requirements.txt")),
    ("build_engine.bat", include_str!("../../converter-engine/build_engine.bat")),
];
/// write the engine sources into `<dir>/converter-engine` (default: the folder of the app); returns that folder
#[tauri::command]
pub fn conv_export_source(dir: Option<String>) -> Result<String, String> {
    let base = match dir.filter(|d| !d.is_empty()) {
        Some(d) => PathBuf::from(d),
        None => std::env::current_exe().map_err(|e| e.to_string())?.parent().ok_or("no app folder")?.to_path_buf(),
    };
    let out = base.join("converter-engine");
    std::fs::create_dir_all(&out).map_err(|e| format!("{}: {e}", out.display()))?;
    for (name, text) in SRC {
        // .bat files need Windows line endings
        let body = if name.ends_with(".bat") { text.replace("\r\n", "\n").replace('\n', "\r\n") } else { text.to_string() };
        std::fs::write(out.join(name), body).map_err(|e| e.to_string())?;
    }
    Ok(out.to_string_lossy().to_string())
}

/// install a Windows OCR language pack (e.g. "en-US"); Windows asks for administrator rights (UAC)
#[tauri::command]
pub fn conv_install_ocr_lang(tag: String) -> Result<(), String> {
    if tag.is_empty() || tag.len() > 12 || !tag.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("bad language tag".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let inner = format!(
            "Write-Host 'Installing Windows OCR language {tag}…'; Add-WindowsCapability -Online -Name 'Language.OCR~~~{tag}~0.0.1.0'; Write-Host 'Done - click Check again in Project Manager.'; Start-Sleep 4"
        );
        Command::new("powershell")
            .args(["-NoProfile", "-Command", &format!("Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile','-Command',\"{}\"", inner.replace('"', "`\""))])
            .creation_flags(0x0800_0000)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Err(format!("Windows only ({tag})"))
    }
}
