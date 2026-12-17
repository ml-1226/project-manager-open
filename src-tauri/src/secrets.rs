// Secrets (GitHub token …) in the OS credential store (Windows Credential Manager / Linux Secret Service) instead of
// settings.json – the data folder is synced with OneDrive, the credential store stays on this PC / user account.
use serde_json::Value;

const SERVICE: &str = "sk.lukacin.projectmanager";

fn entry(name: &str) -> Result<keyring::Entry, String> {
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("bad secret name".into());
    }
    keyring::Entry::new(SERVICE, name).map_err(|e| e.to_string())
}

pub fn get(name: &str) -> Option<String> {
    entry(name).ok()?.get_password().ok().filter(|s| !s.is_empty())
}

/// is a secret stored? (the value itself never goes back to the UI)
#[tauri::command]
pub fn secret_has(name: String) -> bool {
    get(&name).is_some()
}

/// store (value) or delete (empty / null) a secret
#[tauri::command]
pub fn secret_set(name: String, value: Option<Value>) -> Result<(), String> {
    let e = entry(&name)?;
    match value.as_ref().and_then(|v| v.as_str()).map(str::trim).filter(|s| !s.is_empty()) {
        Some(v) => e.set_password(v).map_err(|e| e.to_string()),
        None => match e.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(err) => Err(err.to_string()),
        },
    }
}
