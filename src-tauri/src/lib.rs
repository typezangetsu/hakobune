//! Memory Archive's desktop side: where the data folder is, and reading and writing it. The interface (ui/) does
//! everything else and reaches this only through the commands below.

use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager, State,
};

const DATA_FOLDER: &str = "Memory Archive Data";

struct DataDir(PathBuf);

/// Portable first: a "Memory Archive Data" folder next to the app (next to the .exe, the .AppImage, or the .app on
/// macOS), so the app and its data move, back up and get handed on together. An installed copy (Program Files, the
/// per-user Programs folder, /Applications, /usr, /opt), or a place that can't be written, keeps its data in the
/// system's per-user app data folder instead, where uninstalling can't take it along.
fn data_dir(app: &AppHandle) -> PathBuf {
    if let Some(dir) = portable_dir() {
        if writable(&dir) {
            return dir;
        }
    }
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from(DATA_FOLDER));
    let _ = fs::create_dir_all(dir.join("covers"));
    dir
}

fn portable_dir() -> Option<PathBuf> {
    if let Some(image) = std::env::var_os("APPIMAGE") {
        return Some(PathBuf::from(image).parent()?.join(DATA_FOLDER));
    }
    let exe = std::env::current_exe().ok()?;
    let mut base = exe.parent()?.to_path_buf();
    if cfg!(target_os = "macos") {
        if let Some(bundle) = exe
            .ancestors()
            .find(|p| p.extension().is_some_and(|e| e == "app"))
        {
            base = bundle.parent()?.to_path_buf();
        }
    }
    if installed(&base) {
        return None;
    }
    Some(base.join(DATA_FOLDER))
}

fn installed(base: &Path) -> bool {
    if cfg!(windows) {
        let roots = [
            std::env::var_os("ProgramFiles").map(PathBuf::from),
            std::env::var_os("ProgramFiles(x86)").map(PathBuf::from),
            std::env::var_os("LOCALAPPDATA").map(|p| PathBuf::from(p).join("Programs")),
        ];
        roots.into_iter().flatten().any(|root| base.starts_with(root))
    } else if cfg!(target_os = "macos") {
        base.starts_with("/Applications") || base.file_name().is_some_and(|n| n == "Applications")
    } else {
        base.starts_with("/usr") || base.starts_with("/opt")
    }
}

fn writable(dir: &Path) -> bool {
    if fs::create_dir_all(dir.join("covers")).is_err() {
        return false;
    }
    let probe = dir.join(".write-test");
    let ok = fs::write(&probe, b"ok").is_ok();
    let _ = fs::remove_file(&probe);
    ok
}

/// Cover files are named by the interface (item id + extension); anything else is refused, so no command can reach
/// outside the covers folder.
fn cover_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let ok = !name.is_empty()
        && name.len() <= 80
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    if ok {
        Ok(dir.join("covers").join(name))
    } else {
        Err(format!("not a cover name: {name}"))
    }
}

#[tauri::command]
fn info(dir: State<'_, DataDir>) -> String {
    dir.0.display().to_string()
}

#[tauri::command]
fn load(dir: State<'_, DataDir>) -> Result<Option<String>, String> {
    match fs::read_to_string(dir.0.join("library.json")) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Write a temporary file first and swap it in, keeping the previous version as library.json.bak, so a crash or a
/// full disk mid-write never leaves a half-written library.
#[tauri::command]
fn save(dir: State<'_, DataDir>, text: String) -> Result<(), String> {
    let lib = dir.0.join("library.json");
    let tmp = dir.0.join("library.json.tmp");
    fs::write(&tmp, text.as_bytes()).map_err(|e| e.to_string())?;
    if lib.exists() {
        fs::copy(&lib, dir.0.join("library.json.bak")).map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp, &lib).map_err(|e| e.to_string())
}

/// The image arrives as raw bytes (no JSON round trip); its file name comes in the "name" header.
#[tauri::command]
fn put_cover(dir: State<'_, DataDir>, request: Request) -> Result<(), String> {
    let name = request
        .headers()
        .get("name")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "missing cover name".to_string())?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the image as raw bytes".into());
    };
    fs::write(cover_path(&dir.0, name)?, bytes).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_cover(dir: State<'_, DataDir>, name: String) -> Result<Response, String> {
    fs::read(cover_path(&dir.0, &name)?)
        .map(|bytes| Response::new(bytes))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn del_cover(dir: State<'_, DataDir>, name: String) -> Result<(), String> {
    match fs::remove_file(cover_path(&dir.0, &name)?) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = data_dir(app.handle());
            app.manage(DataDir(dir));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            info, load, save, put_cover, get_cover, del_cover
        ])
        .run(tauri::generate_context!())
        .expect("Memory Archive failed to start");
}
