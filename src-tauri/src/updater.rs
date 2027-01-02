// Updates from GitHub Releases: check the latest release of a repository, download the asset (the installer
// "…-setup.exe", the bare exe of the portable app, or a zip of the whole app folder) and install it after the app exits. HTTP goes through PowerShell on Windows
// (system proxy and certificates) / curl elsewhere – no extra TLS stack in the exe.
// Vibecoded by Martin Lukacin
use serde_json::{json, Value};
use std::path::PathBuf;
use std::process::{Command, Stdio};

fn hidden(c: &mut Command) {
    crate::ai::clean_env(c);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let _ = c;
}
fn allowed(url: &str) -> bool {
    url.starts_with("https://api.github.com/") || url.starts_with("https://github.com/") || url.starts_with("https://objects.githubusercontent.com/")
}

/// GET url → body (text). token optional (private repository). octet = binary asset download into `out`.
pub(crate) fn http(url: &str, token: &str, accept: &str, out: Option<&PathBuf>) -> Result<String, String> {
    if !allowed(url) {
        return Err("only github.com URLs".into());
    }
    let mut c;
    let mut curl_cfg: Option<String> = None;
    if cfg!(windows) {
        let ps = r#"$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
$h=@{'User-Agent'='ProjectManager-Updater'; 'Accept'=$env:PM_ACCEPT; 'X-GitHub-Api-Version'='2022-11-28'}
if ($env:PM_TOKEN) { $h['Authorization'] = 'Bearer ' + $env:PM_TOKEN }
if ($env:PM_OUT) { Invoke-WebRequest -UseBasicParsing -Uri $env:PM_URL -Headers $h -OutFile $env:PM_OUT; 'ok' }
else { $r = Invoke-WebRequest -UseBasicParsing -Uri $env:PM_URL -Headers $h; [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) }"#;
        c = Command::new("powershell");
        c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps]);
    } else {
        // the token goes to curl on stdin (-K -), never as an argument other users' `ps` could show
        c = Command::new("curl");
        c.args(["-sSfL", "-K", "-", "-H", "User-Agent: ProjectManager-Updater", "-H"]).arg(format!("Accept: {accept}"));
        if let Some(o) = out {
            c.arg("-o").arg(o);
        }
        c.arg(url);
        curl_cfg = (!token.is_empty()).then(|| format!("header = \"Authorization: Bearer {token}\"\n"));
    }
    c.env("PM_URL", url).env("PM_TOKEN", token).env("PM_ACCEPT", accept).env("PM_OUT", out.map(|o| o.to_string_lossy().to_string()).unwrap_or_default());
    c.stdin(if curl_cfg.is_some() { Stdio::piped() } else { Stdio::null() }).stdout(Stdio::piped()).stderr(Stdio::piped());
    hidden(&mut c);
    let mut child = c.spawn().map_err(|e| e.to_string())?;
    if let (Some(cfg), Some(mut si)) = (curl_cfg, child.stdin.take()) {
        use std::io::Write;
        let _ = si.write_all(cfg.as_bytes());
    }
    let o = child.wait_with_output().map_err(|e| e.to_string())?;
    if !o.status.success() {
        let e = String::from_utf8_lossy(&o.stderr).to_string();
        return Err(e.lines().find(|l| !l.trim().is_empty()).unwrap_or("download failed").chars().take(300).collect());
    }
    Ok(String::from_utf8_lossy(&o.stdout).to_string())
}

/// latest release of owner/repo (pre: include pre-releases) → tag, notes, assets
#[tauri::command]
pub async fn update_check(repo: String, token: Option<String>, pre: Option<bool>) -> Result<Value, String> {
    let repo = repo.trim().trim_start_matches("https://github.com/").trim_end_matches('/').trim_end_matches(".git").to_string();
    if !repo.contains('/') || repo.split('/').count() != 2 || repo.chars().any(|c| !(c.is_ascii_alphanumeric() || "-_./".contains(c))) {
        return Err("repo must be owner/name".into());
    }
    // the GitHub token lives in the Windows Credential Manager (Settings → Updates)
    let token = token.filter(|t| !t.is_empty()).or_else(|| crate::secrets::get("github-token")).unwrap_or_default();
    let pre = pre.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        let url = if pre { format!("https://api.github.com/repos/{repo}/releases?per_page=10") } else { format!("https://api.github.com/repos/{repo}/releases/latest") };
        let body = http(&url, &token, "application/vnd.github+json", None)?;
        let v: Value = serde_json::from_str(body.trim()).map_err(|e| format!("bad answer: {e}"))?;
        let r = if pre { v.as_array().and_then(|a| a.iter().find(|r| !r["draft"].as_bool().unwrap_or(false)).cloned()).unwrap_or(Value::Null) } else { v };
        if r.is_null() || r["tag_name"].is_null() {
            return Err("no release".into());
        }
        let assets: Vec<Value> = r["assets"].as_array().cloned().unwrap_or_default().into_iter().map(|a| json!({
            "name": a["name"], "size": a["size"], "url": a["url"], "download": a["browser_download_url"],
        })).collect();
        Ok(json!({"tag": r["tag_name"], "name": r["name"], "notes": r["body"], "html": r["html_url"], "published": r["published_at"], "pre": r["prerelease"], "assets": assets}))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// small text asset (e.g. <asset>.sha256)
#[tauri::command]
pub async fn update_text(url: String, token: Option<String>) -> Result<String, String> {
    // the GitHub token lives in the Windows Credential Manager (Settings → Updates)
    let token = token.filter(|t| !t.is_empty()).or_else(|| crate::secrets::get("github-token")).unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        let dir = crate::tmpdir::sub("update");
        let f = dir.join("check.txt");
        http(&url, &token, "application/octet-stream", Some(&f))?;
        std::fs::read_to_string(&f).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// download the asset, verify SHA-256 (if given), then swap the files after the app exits and start it again
#[tauri::command]
pub async fn update_install(app: tauri::AppHandle, url: String, name: String, token: Option<String>, sha256: Option<String>) -> Result<(), String> {
    // the GitHub token lives in the Windows Credential Manager (Settings → Updates)
    let token = token.filter(|t| !t.is_empty()).or_else(|| crate::secrets::get("github-token")).unwrap_or_default();
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let dir = exe.parent().ok_or("no app folder")?.to_path_buf();
    let lname = name.to_lowercase();
    let appimage = lname.ends_with(".appimage");
    if !(lname.ends_with(".exe") || lname.ends_with(".zip") || appimage) {
        return Err("asset must be .exe, .zip or .AppImage".into());
    }
    let tmp = crate::tmpdir::root().join("update");
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    // the NSIS installer (per user, no admin): installs over the existing installation and starts the app again
    let setup = lname.ends_with(".exe") && lname.contains("setup");
    let file = tmp.join(if lname.ends_with(".zip") { "update.zip" } else if appimage { "update.AppImage" } else if setup { "Project-Manager-setup.exe" } else { "update.exe" });
    {
        let (u, t, f) = (url.clone(), token.clone(), file.clone());
        tauri::async_runtime::spawn_blocking(move || http(&u, &t, "application/octet-stream", Some(&f))).await.map_err(|e| e.to_string())??;
    }
    let data = std::fs::read(&file).map_err(|e| e.to_string())?;
    if data.len() < 100_000 {
        return Err("download too small".into());
    }
    // the checksum is mandatory: a release without a .sha256 asset is never installed
    let Some(h) = sha256.map(|s| s.trim().to_lowercase()).filter(|s| s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit())) else {
        let _ = std::fs::remove_dir_all(&tmp);
        return Err("the release has no SHA-256 checksum – update not installed".into());
    };
    if crate::updater::sha256_hex(&data) != h {
        let _ = std::fs::remove_dir_all(&tmp);
        return Err("SHA-256 mismatch – update not installed".into());
    }
    #[cfg(target_os = "linux")]
    if appimage {
        return install_appimage(&app, &file);
    }
    if !cfg!(windows) {
        return Err("self-update is only available on Windows and for the Linux AppImage".into());
    }
    let q = |p: &std::path::Path| p.to_string_lossy().replace('\'', "''");
    if setup {
        // /S silent, /R start the app when done; the install folder comes from the previous installation
        // (else %LOCALAPPDATA%\Project Manager). If the installer fails, this version starts again.
        let ps = format!(
            r#"$ErrorActionPreference='Continue'
try {{ Wait-Process -Id {pid} -Timeout 90 -ErrorAction SilentlyContinue }} catch {{}}
Start-Sleep -Milliseconds 600
$p = Start-Process -FilePath '{file}' -ArgumentList '/S','/R' -Wait -PassThru
if (-not $p -or $p.ExitCode -ne 0) {{ Start-Process -FilePath '{exe}' }}
"#,
            exe = q(&exe), file = q(&file), pid = std::process::id()
        );
        script(&tmp.join("apply-update.ps1"), &ps)?.spawn().map_err(|e| e.to_string())?;
        app.exit(0);
        return Ok(());
    }
    let ps = format!(
        r#"$ErrorActionPreference='Continue'
$exe='{exe}'; $dir='{dir}'; $file='{file}'; $tmp='{tmp}'
try {{ Wait-Process -Id {pid} -Timeout 90 -ErrorAction SilentlyContinue }} catch {{}}
Start-Sleep -Milliseconds 600
for ($i = 0; $i -lt 30; $i++) {{
  try {{
    if ($file -like '*.zip') {{
      $x = Join-Path $tmp 'x'; Remove-Item $x -Recurse -Force -ErrorAction SilentlyContinue
      Expand-Archive -Path $file -DestinationPath $x -Force
      $src = $x; $it = @(Get-ChildItem $x)
      if ($it.Count -eq 1 -and $it[0].PSIsContainer) {{ $src = $it[0].FullName }}
      Copy-Item -Path (Join-Path $src '*') -Destination $dir -Recurse -Force -ErrorAction Stop
    }} else {{
      Copy-Item $exe ($exe + '.bak') -Force -ErrorAction SilentlyContinue
      Copy-Item $file $exe -Force -ErrorAction Stop
    }}
    break
  }} catch {{ Start-Sleep -Seconds 1 }}
}}
Start-Process -FilePath $exe
"#,
        exe = q(&exe), dir = q(&dir), file = q(&file), tmp = q(&tmp), pid = std::process::id()
    );
    script(&tmp.join("apply-update.ps1"), &ps)?.spawn().map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}

/// Linux AppImage: $APPIMAGE = the running .AppImage file → replace it (rename in the same folder = atomic, the running
/// instance keeps its mounted image) and start the new one after this process has exited
#[cfg(target_os = "linux")]
fn install_appimage(app: &tauri::AppHandle, file: &std::path::Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let target = std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|p| p.is_file()).ok_or("not running from an AppImage – update manually")?;
    let dir = target.parent().ok_or("no AppImage folder")?;
    let new = dir.join(".pm-update.AppImage");
    std::fs::copy(file, &new).map_err(|e| e.to_string())?;
    std::fs::set_permissions(&new, std::fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
    std::fs::rename(&new, &target).map_err(|e| {
        let _ = std::fs::remove_file(&new);
        e.to_string()
    })?;
    let _ = std::fs::remove_dir_all(file.parent().unwrap_or(file));
    let mut sh = Command::new("sh");
    crate::ai::clean_env(&mut sh);
    sh.args(["-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.3; done; exec \"$2\"", "pm-update"])
        .arg(std::process::id().to_string())
        .arg(&target)
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}

/// a hidden PowerShell running `code` from the file `path`; it lives on when the app exits
fn script(path: &std::path::Path, code: &str) -> Result<Command, String> {
    // UTF-8 with BOM so Windows PowerShell 5 reads non-ASCII paths correctly
    let mut bytes = vec![0xEF, 0xBB, 0xBF];
    bytes.extend_from_slice(code.as_bytes());
    std::fs::write(path, bytes).map_err(|e| e.to_string())?;
    let mut c = Command::new("powershell");
    c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File"]).arg(path);
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    // not DETACHED_PROCESS: PowerShell without a console ends before it runs a line (updates never got applied)
    hidden(&mut c);
    Ok(c)
}

fn version(v: &str) -> Vec<u32> {
    v.split('.').map(|n| n.parse().unwrap_or(0)).collect()
}

/// After an update (or when the app folder moved) the shortcuts point to the running exe. `linked` is what they
/// pointed to last time ("version|path"); returns the new value, None = nothing to do. An older copy started
/// by hand never takes them over.
pub fn relink(linked: Option<&str>, exe: &std::path::Path, ver: &str) -> Option<String> {
    let now = format!("{ver}|{}", exe.display());
    if linked == Some(now.as_str()) {
        return None;
    }
    if let Some((v, p)) = linked.and_then(|l| l.split_once('|')) {
        if version(v) > version(ver) && std::path::Path::new(p).is_file() {
            return None;
        }
    }
    Some(now)
}

/// From the portable app to the installed one: folders that lived next to the old exe (the bundled Python,
/// own modules, scripts, office editors, docs) move next to the installed exe – once, only when missing there.
/// Same drive = an instant rename; else robocopy moves them (can take a minute for Python).
pub fn adopt_folders(linked: Option<&str>, exe: &std::path::Path) {
    let Some(old) = linked.and_then(|l| l.split_once('|')).map(|(_, p)| std::path::PathBuf::from(p)) else { return };
    let (Some(from), Some(to)) = (old.parent(), exe.parent()) else { return };
    if from == to || !to.join("uninstall.exe").is_file() || !from.is_dir() {
        return;
    }
    for name in ["python", "converter-engine", "converter", "modules", "scripts", "office", "docs"] {
        let (src, dst) = (from.join(name), to.join(name));
        if !src.is_dir() || dst.exists() {
            continue;
        }
        if std::fs::rename(&src, &dst).is_err() {
            let mut c = Command::new("robocopy");
            c.arg(&src).arg(&dst).args(["/E", "/MOVE", "/NFL", "/NDL", "/NJH", "/NJS", "/R:2", "/W:1"]);
            c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
            hidden(&mut c);
            let _ = c.status();
        }
    }
}

pub fn make_shortcuts(exe: &std::path::Path) -> bool {
    let file = crate::tmpdir::root().join("shortcuts.ps1");
    script(&file, include_str!("../resources/shortcuts.ps1")).ok().and_then(|mut c| c.env("PM_EXE", exe).status().ok()).is_some_and(|s| s.success())
}

// ---- SHA-256 (FIPS 180-4), small and dependency-free; incremental, so a 1 GB model can be hashed without loading it into RAM
const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

pub struct Sha256 {
    h: [u32; 8],
    buf: Vec<u8>,
    len: u64,
}
impl Sha256 {
    pub fn new() -> Self {
        Sha256 { h: [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], buf: Vec::with_capacity(64), len: 0 }
    }
    fn block(h: &mut [u32; 8], ch: &[u8]) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([ch[4 * i], ch[4 * i + 1], ch[4 * i + 2], ch[4 * i + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let mut v = *h;
        for i in 0..64 {
            let s1 = v[4].rotate_right(6) ^ v[4].rotate_right(11) ^ v[4].rotate_right(25);
            let ch_ = (v[4] & v[5]) ^ (!v[4] & v[6]);
            let t1 = v[7].wrapping_add(s1).wrapping_add(ch_).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = v[0].rotate_right(2) ^ v[0].rotate_right(13) ^ v[0].rotate_right(22);
            let mj = (v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]);
            let t2 = s0.wrapping_add(mj);
            v = [t1.wrapping_add(t2), v[0], v[1], v[2], v[3].wrapping_add(t1), v[4], v[5], v[6]];
        }
        for i in 0..8 {
            h[i] = h[i].wrapping_add(v[i]);
        }
    }
    pub fn update(&mut self, mut data: &[u8]) {
        self.len = self.len.wrapping_add(data.len() as u64);
        if !self.buf.is_empty() {
            let take = (64 - self.buf.len()).min(data.len());
            self.buf.extend_from_slice(&data[..take]);
            data = &data[take..];
            if self.buf.len() == 64 {
                let b = std::mem::take(&mut self.buf);
                Self::block(&mut self.h, &b);
            }
        }
        let mut chunks = data.chunks_exact(64);
        for ch in &mut chunks {
            Self::block(&mut self.h, ch);
        }
        self.buf.extend_from_slice(chunks.remainder());
    }
    pub fn finish_hex(mut self) -> String {
        let bits = self.len.wrapping_mul(8);
        let mut pad = vec![0x80u8];
        while (self.buf.len() + pad.len()) % 64 != 56 {
            pad.push(0);
        }
        pad.extend_from_slice(&bits.to_be_bytes());
        let len = self.len;
        self.update(&pad);
        self.len = len;
        self.h.iter().map(|x| format!("{x:08x}")).collect()
    }
}
pub fn sha256_hex(data: &[u8]) -> String {
    let mut s = Sha256::new();
    s.update(data);
    s.finish_hex()
}

#[cfg(test)]
mod tests {
    #[cfg(windows)]
    #[test]
    fn restart_script_runs() {
        let mark = std::env::temp_dir().join(format!("pm-script-test-{}", std::process::id()));
        let file = mark.with_extension("ps1");
        let code = format!("Set-Content -LiteralPath '{}' -Value ok", mark.display());
        assert!(super::script(&file, &code).unwrap().status().unwrap().success());
        assert!(mark.is_file());
        let _ = (std::fs::remove_file(&mark), std::fs::remove_file(&file));
    }
    #[test]
    fn shortcuts_follow_the_newest() {
        let me = std::env::current_exe().unwrap();
        let first = super::relink(None, &me, "0.22.0").unwrap();
        assert_eq!(super::relink(Some(&first), &me, "0.22.0"), None); // nothing changed
        assert!(super::relink(Some(&first), &me, "0.23.0").is_some()); // updated
        assert_eq!(super::relink(Some(&first), std::path::Path::new("old.exe"), "0.9.0"), None); // old copy
    }
    #[test]
    fn folders_move_to_the_installation() {
        let base = std::env::temp_dir().join(format!("pm-adopt-{}", std::process::id()));
        let (old, new) = (base.join("portable"), base.join("installed"));
        std::fs::create_dir_all(old.join("python").join("Lib")).unwrap();
        std::fs::write(old.join("python").join("python.exe"), b"x").unwrap();
        std::fs::create_dir_all(&new).unwrap();
        let linked = format!("0.22.0|{}", old.join("Project Manager.exe").display());
        super::adopt_folders(Some(&linked), &new.join("Project Manager.exe")); // not installed: nothing moves
        assert!(old.join("python").is_dir());
        std::fs::write(new.join("uninstall.exe"), b"x").unwrap();
        super::adopt_folders(Some(&linked), &new.join("Project Manager.exe"));
        assert!(new.join("python").join("python.exe").is_file() && !old.join("python").exists());
        let _ = std::fs::remove_dir_all(&base);
    }
    #[test]
    fn sha() {
        assert_eq!(super::sha256_hex(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        assert_eq!(super::sha256_hex(b""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
        // incremental = one shot, also across block borders
        let data: Vec<u8> = (0..1000u32).map(|i| (i * 7 % 251) as u8).collect();
        let mut h = super::Sha256::new();
        for part in data.chunks(37) {
            h.update(part);
        }
        assert_eq!(h.finish_hex(), super::sha256_hex(&data));
        assert_eq!(super::sha256_hex(&vec![b'a'; 1_000_000]), "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
    }
}
