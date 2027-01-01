// Thunderbird bridge: a tiny HTTP/1.1 server on 127.0.0.1 only, protected by the pairing code (X-PM-Token).
// No external crates – std::net only. Vibecoded by Martin Lukacin
use crate::store::{now_ms, str_of, uid};
use crate::{App, COLORS, VERSION};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;
use tauri::Emitter;

const MAX_BODY: usize = 90 * 1024 * 1024; // attachments come base64-encoded

struct Req {
    method: String,
    path: String,
    token: String,
    body: Vec<u8>,
}

/// Body size without a valid pairing code: pairing / ping requests are tiny.
const MAX_BODY_UNPAIRED: usize = 64 * 1024;
/// Request line / one header line limit (read_line alone has none).
const MAX_LINE: u64 = 16 * 1024;

/// The add-on talks to 127.0.0.1 only. A web page open in the user's browser must not reach the bridge
/// (not even the unauthenticated pairing endpoints), so any http(s) Origin is refused; the add-on's own
/// origin is moz-extension://… or empty.
fn origin_ok(origin: &str) -> bool {
    let o = origin.trim().to_ascii_lowercase();
    !(o.starts_with("http://") || o.starts_with("https://") || o.starts_with("file:"))
}

/// DNS-rebinding guard: the Host header must name the loopback address.
fn host_ok(host: &str) -> bool {
    let h = host.trim().to_ascii_lowercase();
    if h.is_empty() {
        return true; // HTTP/1.0 client without Host
    }
    let name = if let Some(rest) = h.strip_prefix('[') { rest.split(']').next().unwrap_or("") } else { h.split(':').next().unwrap_or("") };
    matches!(name, "127.0.0.1" | "localhost" | "::1")
}

/// Constant-time comparison of the pairing code.
fn token_eq(a: &str, b: &str) -> bool {
    let (a, b) = (a.to_ascii_lowercase(), b.to_ascii_lowercase());
    if a.len() != b.len() {
        return false;
    }
    a.bytes().zip(b.bytes()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn read_line_limited<R: BufRead>(r: &mut R, line: &mut String) -> Option<usize> {
    let n = r.by_ref().take(MAX_LINE).read_line(line).ok()?;
    if n as u64 >= MAX_LINE && !line.ends_with('\n') {
        return None;
    }
    Some(n)
}

fn read_req(stream: &mut TcpStream, token_cfg: &str) -> Option<Req> {
    let mut r = BufReader::new(stream.try_clone().ok()?);
    let mut line = String::new();
    read_line_limited(&mut r, &mut line)?;
    let mut it = line.split_whitespace();
    let method = it.next()?.to_string();
    let path = it.next()?.split('?').next()?.to_string();
    let (mut len, mut token, mut hsize) = (0usize, String::new(), 0usize);
    let (mut origin, mut host) = (String::new(), String::new());
    loop {
        let mut h = String::new();
        let n = read_line_limited(&mut r, &mut h)?;
        hsize += n;
        if n == 0 || hsize > 64 * 1024 {
            return None;
        }
        let h = h.trim_end();
        if h.is_empty() {
            break;
        }
        if let Some((k, v)) = h.split_once(':') {
            match k.trim().to_ascii_lowercase().as_str() {
                "content-length" => len = v.trim().parse().unwrap_or(0),
                "x-pm-token" => token = v.trim().to_string(),
                "origin" => origin = v.trim().to_string(),
                "host" => host = v.trim().to_string(),
                _ => {}
            }
        }
    }
    if len > MAX_BODY || !origin_ok(&origin) || !host_ok(&host) {
        return None;
    }
    // only a paired add-on may send big bodies (attachments); nobody else makes us allocate 90 MB
    if len > MAX_BODY_UNPAIRED && (token.is_empty() || !token_eq(&token, token_cfg)) {
        return None;
    }
    let mut body = vec![0u8; len];
    r.read_exact(&mut body).ok()?;
    Some(Req { method, path, token, body })
}

fn respond(stream: &mut TcpStream, code: u16, v: &Value) {
    let body = v.to_string();
    let reason = match code {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        401 => "Unauthorized",
        429 => "Too Many Requests",
        404 => "Not Found",
        500 => "Internal Server Error",
        _ => "Error",
    };
    let head = format!(
        "HTTP/1.1 {code} {reason}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type, X-PM-Token\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(body.as_bytes());
    let _ = stream.flush();
}

/// Projects coming from the add-on are linked by name; unknown names become new projects.
fn sync_projects(app: &App, list: &Value) -> bool {
    let mut st = app.store.lock().unwrap_or_else(|e| e.into_inner());
    let mut projects = st.list("projects");
    let mut changed = false;
    let n0 = projects.len();
    for (i, p) in list.as_array().cloned().unwrap_or_default().iter().enumerate() {
        let name = str_of(p, "name");
        if name.trim().is_empty() {
            continue;
        }
        if let Some(ex) = projects.iter_mut().find(|x| str_of(x, "name").to_lowercase() == name.to_lowercase()) {
            if ex.get("mailLinked") != Some(&json!(true)) {
                ex["mailLinked"] = json!(true);
                changed = true;
            }
            continue;
        }
        let color = p.get("color").and_then(|c| c.as_str()).map(String::from).unwrap_or_else(|| COLORS[(n0 + i) % COLORS.len()].to_string());
        projects.push(json!({"id": uid("p"), "name": name, "color": color, "status": "active", "phase": "", "client": "", "grid": "",
            "framework": "", "description": "", "folderPath": "", "milestones": [], "mailLinked": true, "created": now_ms(), "updated": now_ms()}));
        changed = true;
    }
    if changed {
        let _ = st.replace("projects", projects);
    }
    changed
}

/// What the add-on sends for "task from e-mail", cut to sane sizes (the text is untrusted and goes only to the UI event, never to disk).
fn mail_text_event(body: &Value) -> Value {
    let cut = |k: &str, n: usize| -> String { str_of(body, k).chars().take(n).collect() };
    let err = cut("error", 200);
    if !err.is_empty() {
        return json!({"req": cut("req", 40), "error": err});
    }
    let dates: Vec<Value> = body.get("dates").and_then(|d| d.as_array()).map(|a| {
        a.iter().take(8).map(|d| json!({"date": str_of(d, "date").chars().take(10).collect::<String>(), "snippet": str_of(d, "snippet").chars().take(160).collect::<String>()})).collect()
    }).unwrap_or_default();
    json!({"req": cut("req", 40), "hmid": cut("hmid", 300), "subject": cut("subject", 300), "from": cut("from", 200), "date": cut("date", 40),
        "project": cut("project", 120), "text": cut("text", 6000), "dates": dates})
}

fn project_id(app: &App, name: &str) -> String {
    let n = name.to_lowercase();
    app.store.lock().unwrap_or_else(|e| e.into_inner()).list("projects").iter().find(|x| str_of(x, "name").to_lowercase() == n).map(|x| str_of(x, "id")).unwrap_or_default()
}

fn handle(app: &App, mut stream: TcpStream) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(20)));
    let token_cfg = app.cfg.lock().unwrap_or_else(|e| e.into_inner()).token.clone();
    let Some(req) = read_req(&mut stream, &token_cfg) else {
        return respond(&mut stream, 400, &json!({"ok": false}));
    };
    if req.method == "OPTIONS" {
        return respond(&mut stream, 204, &json!({}));
    }
    let paired = !req.token.is_empty() && token_eq(&req.token, &token_cfg);
    if req.path == "/api/ping" && req.method == "GET" {
        return respond(&mut stream, 200, &json!({"ok": true, "app": "Project Manager Desktop", "version": VERSION, "paired": paired}));
    }
    // automatic pairing: the add-on asks, the user approves in the app, the add-on receives the code
    if req.path == "/api/pair" && req.method == "POST" {
        let body: Value = serde_json::from_slice(&req.body).unwrap_or(json!({}));
        let client: String = str_of(&body, "client").chars().take(60).collect();
        let mut map = app.pair.lock().unwrap_or_else(|e| e.into_inner());
        map.retain(|_, r| now_ms().saturating_sub(r.1) < 5 * 60_000);
        if map.values().filter(|r| r.0 == "pending").count() >= 3 {
            return respond(&mut stream, 429, &json!({"ok": false, "error": "too many requests"}));
        }
        // the id is the only secret the add-on holds while it waits for approval: 2 random words, not a timestamp
        let id = format!("pr{}{}", uid(""), uid(""));
        map.insert(id.clone(), ("pending".into(), now_ms(), client.clone()));
        drop(map);
        crate::show_main(&app.handle);
        let _ = app.handle.emit("pair-request", json!({"id": id, "client": if client.is_empty() { "Thunderbird".into() } else { client }, "version": str_of(&body, "version")}));
        return respond(&mut stream, 200, &json!({"ok": true, "id": id}));
    }
    if let Some(id) = req.path.strip_prefix("/api/pair/") {
        let mut map = app.pair.lock().unwrap_or_else(|e| e.into_inner());
        let st = map.get(id).map(|r| r.0.clone()).unwrap_or_else(|| "unknown".into());
        if st == "approved" {
            map.remove(id);
            let c = app.cfg.lock().unwrap_or_else(|e| e.into_inner());
            return respond(&mut stream, 200, &json!({"ok": true, "status": "approved", "token": c.token, "port": c.port}));
        }
        if st == "denied" {
            map.remove(id);
        }
        return respond(&mut stream, 200, &json!({"ok": true, "status": st}));
    }
    if !paired {
        return respond(&mut stream, 401, &json!({"ok": false, "error": "bad pairing code"}));
    }
    app.bridge_seen.store(now_ms(), Ordering::Relaxed);
    let _ = app.handle.emit("bridge", app.bridge_status());
    let body: Value = if req.body.is_empty() { json!({}) } else {
        match serde_json::from_slice(&req.body) {
            Ok(v) => v,
            Err(e) => return respond(&mut stream, 400, &json!({"ok": false, "error": e.to_string()})),
        }
    };
    match (req.method.as_str(), req.path.as_str()) {
        ("POST", "/api/sync") => {
            let mut mirror = body.clone();
            mirror["received"] = json!(now_ms());
            let _ = app.store.lock().unwrap_or_else(|e| e.into_inner()).write_json("mail-mirror.json", mirror);
            sync_projects(app, &body["projects"]);
            let _ = app.handle.emit("data-changed", json!({"what": "mirror"}));
            respond(&mut stream, 200, &json!({"ok": true}))
        }
        ("POST", "/api/task") => {
            let pid = project_id(app, &str_of(&body, "project"));
            let mut title = str_of(&body, "title");
            if title.is_empty() {
                title = body.get("mail").map(|m| str_of(m, "subject")).unwrap_or_default();
            }
            if title.is_empty() {
                title = "Task".into();
            }
            let title: String = title.chars().take(300).collect();
            let t = json!({"projectId": pid, "title": title, "status": "todo", "priority": 1, "due": str_of(&body, "due"),
                "notes": str_of(&body, "notes"), "mail": body.get("mail").cloned().unwrap_or(Value::Null), "order": now_ms()});
            let saved = app.store.lock().unwrap_or_else(|e| e.into_inner()).save("tasks", t, "t");
            match saved {
                Ok(t) => {
                    let _ = app.handle.emit("data-changed", json!({"what": "tasks"}));
                    crate::show_main(&app.handle);
                    let _ = app.handle.emit("navigate", json!({"view": "project", "projectId": str_of(&t, "projectId"), "tab": "tasks", "taskId": str_of(&t, "id")}));
                    respond(&mut stream, 200, &json!({"ok": true, "id": str_of(&t, "id")}))
                }
                Err(e) => respond(&mut stream, 400, &json!({"ok": false, "error": e})),
            }
        }
        // a mail → a question to the client (rfi), a DNO/TSO comment or an Inbox item (modules of the app)
        ("POST", "/api/record") => {
            let col = str_of(&body, "col");
            if !["rfi", "comments", "inbox"].contains(&col.as_str()) {
                return respond(&mut stream, 400, &json!({"ok": false, "error": "col"}));
            }
            let mut item = body.get("item").cloned().unwrap_or(json!({}));
            if !item.is_object() {
                return respond(&mut stream, 400, &json!({"ok": false, "error": "item"}));
            }
            item["projectId"] = json!(project_id(app, &str_of(&body, "project")));
            if let Some(m) = body.get("mail") {
                item["mail"] = m.clone();
            }
            let saved = app.store.lock().unwrap_or_else(|e| e.into_inner()).save(&col, item, &col[..1]);
            match saved {
                Ok(r) => {
                    let _ = app.handle.emit("data-changed", json!({"what": col}));
                    respond(&mut stream, 200, &json!({"ok": true, "id": str_of(&r, "id")}))
                }
                Err(e) => respond(&mut stream, 400, &json!({"ok": false, "error": e})),
            }
        }
        ("POST", "/api/note") => {
            let pid = project_id(app, &str_of(&body, "project"));
            let mut title: String = str_of(&body, "title").chars().take(200).collect();
            if title.is_empty() {
                title = "Note".into();
            }
            let src = if str_of(&body, "source").is_empty() { "thunderbird".to_string() } else { str_of(&body, "source") };
            let r = {
                let mut st = app.store.lock().unwrap_or_else(|e| e.into_inner());
                st.save("notes", json!({"projectId": pid, "title": title, "source": src}), "n")
                    .and_then(|n| st.write_file("notes", &str_of(&n, "id"), "md", &str_of(&body, "text")).map(|_| n))
            };
            match r {
                Ok(n) => {
                    let _ = app.handle.emit("data-changed", json!({"what": "notes"}));
                    respond(&mut stream, 200, &json!({"ok": true, "id": str_of(&n, "id")}))
                }
                Err(e) => respond(&mut stream, 400, &json!({"ok": false, "error": e})),
            }
        }
        // an attachment the app asked for (request_attachment) – written into the folder the user picked
        ("POST", "/api/attachment") => {
            let req = str_of(&body, "req");
            let Some(dir) = app.downloads.lock().unwrap_or_else(|e| e.into_inner()).remove(&req) else {
                return respond(&mut stream, 404, &json!({"ok": false, "error": "unknown request"}));
            };
            let err = str_of(&body, "error");
            if !err.is_empty() {
                let _ = app.handle.emit("attachment-saved", json!({"req": req, "error": err}));
                return respond(&mut stream, 200, &json!({"ok": true}));
            }
            use base64::Engine;
            let data = match base64::engine::general_purpose::STANDARD.decode(str_of(&body, "data").as_bytes()) {
                Ok(d) => d,
                Err(e) => return respond(&mut stream, 400, &json!({"ok": false, "error": e.to_string()})),
            };
            match crate::files::write_unique(&dir, &str_of(&body, "name"), &data) {
                Ok(path) => {
                    let _ = app.handle.emit("attachment-saved", json!({"req": req, "path": path, "key": str_of(&body, "key")}));
                    respond(&mut stream, 200, &json!({"ok": true, "path": path}))
                }
                Err(e) => {
                    let _ = app.handle.emit("attachment-saved", json!({"req": req, "error": e}));
                    respond(&mut stream, 500, &json!({"ok": false, "error": e}))
                }
            }
        }
        // "task from e-mail": the text of one mail the app asked for → straight to the UI (event), not stored
        ("POST", "/api/mail-text") => {
            let req = str_of(&body, "req");
            if app.mail_req.lock().unwrap_or_else(|e| e.into_inner()).remove(&req).is_none() {
                return respond(&mut stream, 404, &json!({"ok": false, "error": "unknown request"}));
            }
            let _ = app.handle.emit("mail-text", mail_text_event(&body));
            respond(&mut stream, 200, &json!({"ok": true}))
        }
        // the add-on's settings form (generated from its options page) + current values
        ("POST", "/api/addon-settings") => {
            let mut v = body.clone();
            v["received"] = json!(now_ms());
            let _ = app.store.lock().unwrap_or_else(|e| e.into_inner()).write_json("addon-settings.json", v);
            let _ = app.handle.emit("data-changed", json!({"col": "addon-settings"}));
            respond(&mut stream, 200, &json!({"ok": true}))
        }
        ("GET", "/api/commands") => {
            let out: Vec<Value> = std::mem::take(&mut *app.commands.lock().unwrap_or_else(|e| e.into_inner()));
            respond(&mut stream, 200, &json!({"ok": true, "commands": out}))
        }
        _ => respond(&mut stream, 404, &json!({"ok": false})),
    }
}

/// (Re)start the listener. A generation counter lets an old listener thread stop after a port change.
pub fn start(app: Arc<App>) {
    let gen = app.bridge_gen.fetch_add(1, Ordering::SeqCst) + 1;
    let port = app.cfg.lock().unwrap_or_else(|e| e.into_inner()).port;
    // wake up a previous listener blocked in accept()
    if let Some(old) = app.bridge_port.swap_port(port) {
        let _ = TcpStream::connect_timeout(&format!("127.0.0.1:{old}").parse().unwrap(), Duration::from_millis(200));
    }
    match TcpListener::bind(("127.0.0.1", port)) {
        Ok(l) => {
            *app.bridge_error.lock().unwrap_or_else(|e| e.into_inner()) = String::new();
            std::thread::spawn(move || {
                for s in l.incoming() {
                    if app.bridge_gen.load(Ordering::SeqCst) != gen {
                        break;
                    }
                    if let Ok(s) = s {
                        let a = app.clone();
                        std::thread::spawn(move || handle(&a, s));
                    }
                }
            });
        }
        Err(e) => {
            *app.bridge_error.lock().unwrap_or_else(|e| e.into_inner()) =
                if e.kind() == std::io::ErrorKind::AddrInUse { format!("port {port} is in use") } else { e.to_string() };
            let _ = app.handle.emit("bridge", app.bridge_status());
        }
    }
}

pub struct PortSlot(std::sync::Mutex<Option<u16>>);
impl PortSlot {
    pub fn new() -> Self {
        PortSlot(std::sync::Mutex::new(None))
    }
    fn swap_port(&self, p: u16) -> Option<u16> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).replace(p)
    }
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn web_pages_are_refused_add_on_is_not() {
        assert!(!origin_ok("https://evil.example"));
        assert!(!origin_ok("HTTP://localhost:3000"));
        assert!(origin_ok("moz-extension://1234-abcd"));
        assert!(origin_ok(""));
    }

    #[test]
    fn host_must_be_loopback() {
        assert!(host_ok("127.0.0.1:8765"));
        assert!(host_ok("localhost:8765"));
        assert!(host_ok("[::1]:8765"));
        assert!(host_ok(""));
        assert!(!host_ok("evil.example:8765"));
        assert!(!host_ok("127.0.0.1.evil.example"));
        assert!(!host_ok("192.168.1.5:8765"));
    }

    fn parse(raw: &str, token: &str) -> Option<Req> {
        let l = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = l.local_addr().unwrap().port();
        let raw = raw.to_string();
        let w = std::thread::spawn(move || {
            let mut c = TcpStream::connect(("127.0.0.1", port)).unwrap();
            let _ = c.write_all(raw.as_bytes());
            std::thread::sleep(Duration::from_millis(300));
        });
        let (mut s, _) = l.accept().unwrap();
        s.set_read_timeout(Some(Duration::from_millis(250))).unwrap();
        let r = read_req(&mut s, token);
        let _ = w.join();
        r
    }

    #[test]
    fn read_req_filters() {
        let ok = "POST /api/pair HTTP/1.1\r\nHost: 127.0.0.1:1\r\nOrigin: moz-extension://x\r\nContent-Length: 2\r\n\r\n{}";
        assert_eq!(parse(ok, "tok").map(|r| r.path), Some("/api/pair".to_string()));
        assert!(parse(&ok.replace("moz-extension://x", "https://evil.example"), "tok").is_none());
        assert!(parse(&ok.replace("127.0.0.1:1", "evil.example"), "tok").is_none());
        // big body only with the pairing code
        let big = "POST /api/sync HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 5000000\r\n\r\n";
        assert!(parse(big, "tok").is_none());
        // header line without end is cut off
        let long = format!("GET /{} HTTP/1.1\r\n\r\n", "a".repeat(20_000));
        assert!(parse(&long, "tok").is_none());
    }

    #[test]
    fn mail_text_is_cut_and_never_keeps_unknown_fields() {
        let big = "x".repeat(20000);
        let d: Vec<Value> = (0..20).map(|i| json!({"date": "2026-12-20-and-more", "snippet": big, "n": i})).collect();
        let e = mail_text_event(&json!({"req": "m1", "text": big, "subject": big, "dates": d, "attachmentData": "secret"}));
        assert_eq!(e["text"].as_str().unwrap().len(), 6000);
        assert_eq!(e["subject"].as_str().unwrap().len(), 300);
        assert_eq!(e["dates"].as_array().unwrap().len(), 8);
        assert_eq!(e["dates"][0]["date"], "2026-12-20");
        assert_eq!(e["dates"][0]["snippet"].as_str().unwrap().len(), 160);
        assert!(e.get("attachmentData").is_none());
        let e = mail_text_event(&json!({"req": "m1", "error": "no mail", "text": "ignored"}));
        assert_eq!(e, json!({"req": "m1", "error": "no mail"}));
    }

    #[test]
    fn token_compare() {
        assert!(token_eq("AbC123", "abc123"));
        assert!(!token_eq("abc123", "abc124"));
        assert!(!token_eq("abc", "abcd"));
        assert!(!token_eq("", "abc"));
    }
}
