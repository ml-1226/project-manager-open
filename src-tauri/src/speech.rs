// Optional offline dictation (off until the user downloads it, nothing leaves the PC).
//
// * Nothing is bundled. Settings -> Dictation downloads PINNED files on a click: the whisper.cpp runtime (whisper-cli, MIT) from
//   GitHub Releases and ONE Whisper model (MIT) from Hugging Face. URLs + SHA-256 + sizes live in resources/speech-pins.json;
//   a file with another SHA-256 is deleted, an empty pin refuses the download. Same download/verify code as the local AI (ai.rs).
// * Stored in <local app data>/speech (PM_DATA_DIR: <data>/speech-local), not in the data folder (the model is 190-570 MB).
// * The UI records the microphone, converts it to 16 kHz mono 16-bit WAV and sends it here; whisper-cli runs once per recording
//   (model loaded from disk, nothing stays in memory afterwards, no server, no open port) and the text comes back.
// * Windows only for now: whisper.cpp publishes no Linux binary, so there is no pinned runtime for it.
// * The text is untrusted input like any other: the UI shows it in an editable box and the user decides what becomes a task or note.
// Vibecoded by Martin Lukacin
use crate::ai::{fetch_pinned, hide, pin_of, run_capture, sys_tool, Emit};
use base64::Engine;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Emitter;

const PINS: &str = include_str!("../resources/speech-pins.json");
/// a recording longer than this is refused (16 kHz * 2 bytes * seconds, plus the header)
const MAX_BYTES: usize = 16_000 * 2 * 600 + 4096;

fn pins() -> Value {
    serde_json::from_str(PINS).unwrap_or(Value::Null)
}
fn plat() -> &'static str {
    if cfg!(windows) { "win" } else { "linux" }
}
fn max_seconds() -> u64 {
    pins()["settings"]["max_seconds"].as_u64().unwrap_or(300).clamp(10, 600)
}

/// <local app data>/speech ; PM_DATA_DIR (testing) keeps it next to the test data
fn speech_dir() -> Option<PathBuf> {
    if let Some(d) = std::env::var("PM_DATA_DIR").ok().filter(|d| !d.trim().is_empty()) {
        return Some(PathBuf::from(d).join("speech-local"));
    }
    crate::scripts::local_dir().map(|d| d.join("speech"))
}

/// the ids of the pinned models, best first
fn model_ids() -> Vec<String> {
    let mut v: Vec<String> = pins()["models"].as_object().map(|m| m.keys().cloned().collect()).unwrap_or_default();
    v.sort_by_key(|k| if k == "accurate" { 0 } else { 1 });
    v
}

/// the model file of a pinned id (the name comes from the pins, never from the UI)
fn model_file(id: &str) -> Option<PathBuf> {
    let f = pins()["models"][id]["file"].as_str()?.to_string();
    if f.is_empty() || f.contains(['/', '\\']) || !f.ends_with(".bin") {
        return None;
    }
    Some(speech_dir()?.join("models").join(f))
}

fn pin_marker() -> Option<PathBuf> {
    Some(speech_dir()?.join("runtime").join(".pm-pin"))
}
fn runtime_current() -> bool {
    let want = pin_of(&pins()["runtime"][plat()]).ok().map(|p| p.1);
    match (pin_marker().and_then(|m| std::fs::read_to_string(m).ok()), want) {
        (Some(m), Some(p)) => m.trim().eq_ignore_ascii_case(&p),
        _ => false,
    }
}

/// file name of the runtime executable (tests on unix use a fake script)
fn exe_name() -> Option<String> {
    #[cfg(all(test, unix))]
    return Some("whisper-cli".into());
    #[allow(unreachable_code)]
    pins()["runtime"][plat()]["exe"].as_str().map(|s| s.to_string())
}

/// whisper-cli inside <speech>/runtime (the zip has a Release folder)
fn runtime_exe() -> Option<PathBuf> {
    let name = exe_name()?;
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
    find(&speech_dir()?.join("runtime"), &name, 2)
}

// ---------------------------------------------------------------------------------------------------- status
#[tauri::command]
pub fn speech_status() -> Value {
    let p = pins();
    let rt = pin_of(&p["runtime"][plat()]);
    let rt_ok = runtime_exe().is_some();
    let models: Vec<Value> = model_ids()
        .iter()
        .map(|id| {
            let m = &p["models"][id.as_str()];
            json!({ "id": id, "name": m["name"], "size": m["size"], "license": m["license"], "installed": model_file(id).is_some_and(|f| f.is_file()) })
        })
        .collect();
    let any_model = models.iter().any(|m| m["installed"] == true);
    json!({
        // no pinned runtime for this system (Linux) = not available
        "supported": rt.is_ok() && cfg!(windows),
        "ready": rt_ok && any_model,
        "runtime": { "installed": rt_ok, "update": rt_ok && rt.is_ok() && !runtime_current(), "tag": p["runtime"]["tag"], "license": p["runtime"]["license"], "size": p["runtime"][plat()]["size"] },
        "models": models,
        "installing": INSTALLING.load(Ordering::SeqCst),
        "maxSeconds": max_seconds(),
        "dir": speech_dir().map(|d| d.to_string_lossy().to_string()),
    })
}

// ---------------------------------------------------------------------------------------------------- install
static INSTALLING: AtomicBool = AtomicBool::new(false);

fn emit(h: &tauri::AppHandle, step: &str, done: u64, total: u64) {
    let _ = h.emit("speech-progress", json!({"step": step, "done": done, "total": total}));
}

fn install_runtime(emit: Emit) -> Result<(), String> {
    let p = pins();
    let dir = speech_dir().ok_or("no data folder")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    if runtime_exe().is_some() && runtime_current() {
        return Ok(());
    }
    let rt = &p["runtime"][plat()];
    let archive = dir.join("runtime.zip");
    fetch_pinned(emit, "runtime", rt, &archive)?;
    emit("unpack", 0, 0);
    let tmp = dir.join("runtime.tmp");
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    // bsdtar (Windows 10+) unpacks zip too and refuses paths that leave the target folder
    let mut c = Command::new(sys_tool("tar"));
    c.arg("-xf").arg(&archive).arg("-C").arg(&tmp).stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::piped());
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
        return Err("runtime: whisper-cli not found in the archive".into());
    }
    if let (Some(m), Ok((_, sha, _))) = (pin_marker(), pin_of(rt)) {
        std::fs::write(m, sha).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn install_model(emit: Emit, id: &str) -> Result<(), String> {
    let mf = model_file(id).ok_or("unknown model")?;
    if mf.is_file() {
        return Ok(());
    }
    fetch_pinned(emit, "model", &pins()["models"][id], &mf)
}

/// download the runtime (when missing / outdated) and the chosen model, verify both
#[tauri::command]
pub async fn speech_install(app: tauri::AppHandle, model: String) -> Result<(), String> {
    if !model_ids().contains(&model) {
        return Err("unknown model".into());
    }
    if INSTALLING.swap(true, Ordering::SeqCst) {
        return Err("already installing".into());
    }
    crate::ai::ai_cancel_reset();
    let h = app.clone();
    let r = tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let em = |step: &str, done: u64, total: u64| emit(&h, step, done, total);
        install_runtime(&em)?;
        install_model(&em, &model)
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);
    INSTALLING.store(false, Ordering::SeqCst);
    match &r {
        Ok(()) => emit(&app, "done", 0, 0),
        Err(e) => {
            let _ = app.emit("speech-progress", json!({"step": "error", "msg": e}));
        }
    }
    r
}

#[tauri::command]
pub fn speech_cancel() {
    crate::ai::ai_cancel();
}

/// delete one downloaded model (id), or everything (no id: runtime + all models)
#[tauri::command]
pub fn speech_remove(model: Option<String>) -> Result<(), String> {
    if INSTALLING.load(Ordering::SeqCst) {
        return Err("installing".into());
    }
    let _busy = run_lock().lock().map_err(|_| "busy".to_string())?; // not while a recording is being transcribed
    match model {
        Some(id) => match model_file(&id) {
            Some(f) if f.is_file() => std::fs::remove_file(f).map_err(|e| e.to_string()),
            Some(_) => Ok(()),
            None => Err("unknown model".into()),
        },
        None => match speech_dir() {
            Some(d) if d.is_dir() => std::fs::remove_dir_all(d).map_err(|e| e.to_string()),
            _ => Ok(()),
        },
    }
}

// ---------------------------------------------------------------------------------------------------- transcribe
fn run_lock() -> &'static Mutex<()> {
    static L: Mutex<()> = Mutex::new(());
    &L
}

/// language: "auto" or a two/three letter code (goes to a command line argument, so nothing else is accepted)
fn lang_ok(l: &str) -> bool {
    l == "auto" || ((2..=3).contains(&l.len()) && l.chars().all(|c| c.is_ascii_lowercase()))
}

/// Ok(seconds) when `b` is a 16 kHz mono 16-bit PCM WAV (what the UI sends) – whisper-cli must not get anything else
fn wav_seconds(b: &[u8]) -> Result<f64, String> {
    if b.len() < 44 || &b[0..4] != b"RIFF" || &b[8..12] != b"WAVE" || &b[12..16] != b"fmt " {
        return Err("not a WAV file".into());
    }
    let u16at = |i: usize| u16::from_le_bytes([b[i], b[i + 1]]);
    let u32at = |i: usize| u32::from_le_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]]);
    let (fmt, ch, rate, bits) = (u16at(20), u16at(22), u32at(24), u16at(34));
    if fmt != 1 || ch != 1 || rate != 16_000 || bits != 16 {
        return Err("the recording must be 16 kHz mono 16-bit PCM".into());
    }
    Ok((b.len() - 44) as f64 / 32_000.0)
}

/// encoder context for a recording of `secs` seconds (50 frames per second + 3 s of room), 1500 = the whole 30 s window
fn audio_ctx(secs: f64) -> u32 {
    (((secs + 3.0) * 50.0).ceil() as u32).clamp(384, 1500)
}

/// the prompt is only a vocabulary hint (project names, terms); control characters and length are cut
fn clean_prompt(p: &str) -> String {
    p.chars().filter(|c| !c.is_control()).take(300).collect::<String>().trim().to_string()
}

/// Whisper invents a sentence ("Titulky vytvoril …", "Thanks for watching") for silence – those are not text
fn is_hallucination(t: &str) -> bool {
    let n: String = t.to_lowercase().chars().filter(|c| c.is_alphanumeric() || c.is_whitespace()).collect();
    let n = n.split_whitespace().collect::<Vec<_>>().join(" ");
    n.is_empty()
        || ["titulky vytvoril", "titulky vytvořil", "thanks for watching", "thank you for watching", "subtitles by", "amara org", "ďakujem za pozornosť", "dakujem za pozornost"].iter().any(|h| n.starts_with(h) && n.len() < h.len() + 30)
}

fn transcribe_blocking(wav: &[u8], lang: &str, model: Option<&str>, prompt: &str) -> Result<Value, String> {
    if !lang_ok(lang) {
        return Err("bad language".into());
    }
    let secs = wav_seconds(wav)?;
    if secs > max_seconds() as f64 {
        return Err(format!("too-long: {secs:.0} s > {} s", max_seconds()));
    }
    let exe = runtime_exe().ok_or("not-installed")?;
    let ids = model_ids();
    let id = model.filter(|m| ids.iter().any(|i| i == m) && model_file(m).is_some_and(|f| f.is_file())).map(|m| m.to_string()).or_else(|| ids.iter().find(|i| model_file(i).is_some_and(|f| f.is_file())).cloned()).ok_or("not-installed")?;
    let mf = model_file(&id).ok_or("not-installed")?;
    let _one = run_lock().lock().map_err(|_| "busy".to_string())?;
    let dir = crate::tmpdir::sub("speech");
    let stem = format!("rec-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
    let wavp = dir.join(format!("{stem}.wav"));
    let outb = dir.join(&stem);
    std::fs::write(&wavp, wav).map_err(|e| e.to_string())?;
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(2, 8);
    let mut c = Command::new(&exe);
    // greedy decoding + an encoder window that fits the recording (the default is a fixed 30 s): on real Slovak speech 2.7x faster and not worse
    // (11.1 % -> 9.5 % wrong words, measured with large-v3-turbo on FLEURS sk)
    let ac = audio_ctx(secs).to_string();
    c.arg("-m").arg(&mf).arg("-f").arg(&wavp).args(["-l", lang, "-nt", "-np", "-sns", "-bs", "1", "-bo", "1", "-ac", &ac, "-t", &threads.to_string(), "-otxt", "-of"]).arg(&outb);
    let pr = clean_prompt(prompt);
    if !pr.is_empty() {
        c.arg("--prompt").arg(pr);
    }
    if let Some(d) = exe.parent() {
        c.current_dir(d); // the DLLs next to it
    }
    let t0 = std::time::Instant::now();
    let limit = Duration::from_secs(60 + (secs as u64) * 6);
    let run = run_capture(&mut c, limit);
    let txt = std::fs::read(outb.with_extension("txt")).ok().map(|b| String::from_utf8_lossy(&b).to_string());
    let _ = std::fs::remove_file(&wavp);
    let _ = std::fs::remove_file(outb.with_extension("txt"));
    let log = run?;
    let txt = txt.ok_or_else(|| format!("no-output: {}", log.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("").chars().take(200).collect::<String>()))?;
    // one line per segment -> one text
    let text = txt.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect::<Vec<_>>().join(" ");
    let text = if is_hallucination(&text) { String::new() } else { text };
    Ok(json!({ "text": text, "ms": t0.elapsed().as_millis() as u64, "seconds": (secs * 10.0).round() / 10.0, "model": id }))
}

/// wav_b64 = 16 kHz mono 16-bit PCM WAV; lang = "auto" | "sk" | "en" …; model = "fast" | "accurate" (default: the best one installed)
#[tauri::command]
pub async fn speech_transcribe(wav_b64: String, lang: String, model: Option<String>, prompt: Option<String>) -> Result<Value, String> {
    if wav_b64.len() > MAX_BYTES * 4 / 3 + 16 {
        return Err("too-long".into());
    }
    let wav = base64::engine::general_purpose::STANDARD.decode(wav_b64.trim()).map_err(|e| format!("bad audio: {e}"))?;
    tauri::async_runtime::spawn_blocking(move || transcribe_blocking(&wav, &lang, model.as_deref(), prompt.as_deref().unwrap_or("")))
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wav(secs: f64, rate: u32, ch: u16, bits: u16) -> Vec<u8> {
        let n = (secs * rate as f64) as usize * (bits as usize / 8) * ch as usize;
        let mut b = Vec::new();
        b.extend(b"RIFF");
        b.extend(((36 + n) as u32).to_le_bytes());
        b.extend(b"WAVEfmt ");
        b.extend(16u32.to_le_bytes());
        b.extend(1u16.to_le_bytes());
        b.extend(ch.to_le_bytes());
        b.extend(rate.to_le_bytes());
        b.extend((rate * ch as u32 * bits as u32 / 8).to_le_bytes());
        b.extend((ch * bits / 8).to_le_bytes());
        b.extend(bits.to_le_bytes());
        b.extend(b"data");
        b.extend((n as u32).to_le_bytes());
        b.extend(vec![0u8; n]);
        b
    }

    #[test]
    fn pins_are_valid() {
        let p = pins();
        assert!(pin_of(&p["runtime"]["win"]).is_ok());
        for id in model_ids() {
            assert!(pin_of(&p["models"][id.as_str()]).is_ok(), "{id}");
            assert!(p["models"][id.as_str()]["url"].as_str().unwrap().contains("/resolve/"), "{id}: pin the revision");
            assert!(p["models"][id.as_str()]["url"].as_str().unwrap().ends_with(p["models"][id.as_str()]["file"].as_str().unwrap()));
        }
        assert_eq!(model_ids()[0], "accurate");
    }

    #[test]
    fn wav_checks() {
        assert!((wav_seconds(&wav(2.5, 16000, 1, 16)).unwrap() - 2.5).abs() < 1e-6);
        assert!(wav_seconds(&wav(1.0, 44100, 1, 16)).is_err());
        assert!(wav_seconds(&wav(1.0, 16000, 2, 16)).is_err());
        assert!(wav_seconds(&wav(1.0, 16000, 1, 8)).is_err());
        assert!(wav_seconds(b"RIFFxxxxWAVE").is_err());
        assert!(wav_seconds(&[]).is_err());
    }

    #[test]
    fn encoder_window() {
        assert_eq!(audio_ctx(0.5), 384);
        assert_eq!(audio_ctx(10.0), 650);
        assert_eq!(audio_ctx(27.0), 1500);
        assert_eq!(audio_ctx(300.0), 1500);
    }

    #[test]
    fn language_and_prompt() {
        for ok in ["auto", "sk", "en", "fil"] {
            assert!(lang_ok(ok), "{ok}");
        }
        for bad in ["", "SK", "s", "skkk", "-m", "sk;x", "s k", "../x"] {
            assert!(!lang_ok(bad), "{bad}");
        }
        assert_eq!(clean_prompt("a\nb\u{0}c "), "abc");
        assert_eq!(clean_prompt(&"x".repeat(900)).len(), 300);
    }

    #[test]
    fn silence_inventions_are_dropped() {
        for h in ["", "  ", "...", "Titulky vytvoril Jirka Bohuš.", "Thanks for watching!", "Ďakujem za pozornosť."] {
            assert!(is_hallucination(h), "{h}");
        }
        for ok in ["Zavolať DNO kvôli modelu.", "Ďakujem za pozornosť a pošli mi prosím report k projektu do piatku.", "Thanks for watching the file, please send the G99 form to the DNO tomorrow"] {
            assert!(!is_hallucination(ok), "{ok}");
        }
    }

    /// whole path with a fake whisper-cli (python3): arguments, text file -> one text, silence -> "", missing model, too long, bad language
    #[cfg(unix)]
    #[test]
    fn fake_cli_end_to_end() {
        use std::os::unix::fs::PermissionsExt;
        let _env = crate::ai::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let base = std::env::temp_dir().join(format!("pm-speech-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::env::set_var("PM_DATA_DIR", &base);
        let rt = base.join("speech-local").join("runtime").join("Release");
        std::fs::create_dir_all(&rt).unwrap();
        std::fs::create_dir_all(base.join("speech-local").join("models")).unwrap();
        let exe = rt.join(exe_name().unwrap());
        let py = r#"#!/usr/bin/env python3
import sys, os
a = sys.argv
g = lambda k: a[a.index(k) + 1]
wav = open(g("-f"), "rb").read()
assert wav[:4] == b"RIFF"
lang = g("-l"); prompt = g("--prompt") if "--prompt" in a else ""
say = os.environ.get("FAKE_SAY")
ac = g("-ac")
text = "SILENCE" if len(wav) < 2000 else "Zavolať DNO.\nPotom poslať report. lang=%s prompt=%s t=%s nt=%s ac=%s bs=%s" % (lang, prompt, g("-t"), "-nt" in a, ac, g("-bs"))
if text == "SILENCE": text = "Titulky vytvoril Jirka."
open(g("-of") + ".txt", "w", encoding="utf8").write(text + "\n")
"#;
        std::fs::write(&exe, py).unwrap();
        std::fs::set_permissions(&exe, std::fs::Permissions::from_mode(0o755)).unwrap();
        // no model yet
        assert_eq!(transcribe_blocking(&wav(1.0, 16000, 1, 16), "sk", None, "").unwrap_err(), "not-installed");
        std::fs::write(model_file("fast").unwrap(), b"not a model").unwrap();
        let r = transcribe_blocking(&wav(1.0, 16000, 1, 16), "sk", Some("accurate"), "Projekt Alfa\nG99").unwrap();
        let t = r["text"].as_str().unwrap();
        assert!(t.starts_with("Zavolať DNO. Potom poslať report."), "{t}"); // lines joined, UTF-8 kept
        assert!(t.contains("lang=sk") && t.contains("prompt=Projekt AlfaG99") && t.contains("nt=True") && t.contains("ac=384") && t.contains("bs=1"), "{t}");
        assert_eq!(r["model"], "fast"); // "accurate" is not installed -> the installed one
        // silence: the invented subtitle credit is not a text
        assert_eq!(transcribe_blocking(&wav(0.01, 16000, 1, 16), "auto", None, "").unwrap()["text"], "");
        // refused before anything runs
        assert!(transcribe_blocking(&wav(1.0, 16000, 1, 16), "-m", None, "").is_err());
        assert!(transcribe_blocking(&wav(1.0, 8000, 1, 16), "sk", None, "").is_err());
        assert!(transcribe_blocking(&wav(max_seconds() as f64 + 5.0, 16000, 1, 16), "sk", None, "").unwrap_err().starts_with("too-long"));
        // no scratch file is left behind
        let left = std::fs::read_dir(crate::tmpdir::sub("speech")).unwrap().count();
        assert_eq!(left, 0);
        // status + remove
        let s = speech_status();
        assert_eq!(s["ready"], true);
        speech_remove(Some("fast".into())).unwrap();
        assert_eq!(speech_status()["ready"], false);
        speech_remove(None).unwrap();
        assert!(!base.join("speech-local").exists());
        let _ = std::fs::remove_dir_all(&base);
    }
}
