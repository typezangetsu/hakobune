//! Hakobune's desktop side: where the data folder is, and the commands the interface (ui/) reaches it through. The
//! work itself (reading and writing the library and covers, look-ups, the game list, imports) is in hakobune-core,
//! which the server shares.

use hakobune_core::{self as core, Seen};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Arc,
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager, State,
};

const DATA_FOLDER: &str = "Hakobune Data";
/// What a portable copy's folder was called under the app's earlier names: Hako until 0.13.0, Memory Archive until 0.9.0.
/// One that's there stays in use.
const OLD_DATA_FOLDERS: [&str; 2] = ["Hako Data", "Memory Archive Data"];

struct DataDir(PathBuf);
/// The system's folder for this user and app, for what mustn't travel with a portable data folder: the server's token.
struct Keys(PathBuf);

/// Portable first: a "Hakobune Data" folder next to the app (next to the .exe, the .AppImage, or the .app on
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

fn data_folder(base: &Path) -> PathBuf {
    let now = base.join(DATA_FOLDER);
    std::iter::once(now.clone())
        .chain(OLD_DATA_FOLDERS.iter().map(|name| base.join(name)))
        .find(|dir| dir.join("library.json").exists())
        .unwrap_or(now)
}

fn portable_dir() -> Option<PathBuf> {
    if let Some(image) = std::env::var_os("APPIMAGE") {
        return Some(data_folder(PathBuf::from(image).parent()?));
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
    let dir = data_folder(&base);
    // 0.7.0 and earlier didn't recognise the Windows installer's folder; a library already there stays in use
    if installed(&base) && !dir.join("library.json").exists() {
        return None;
    }
    Some(dir)
}

fn installed(base: &Path) -> bool {
    if cfg!(windows) {
        let roots = [
            std::env::var_os("ProgramFiles").map(PathBuf::from),
            std::env::var_os("ProgramFiles(x86)").map(PathBuf::from),
            std::env::var_os("LOCALAPPDATA").map(|p| PathBuf::from(p).join("Programs")),
        ];
        // the installer's default is %LOCALAPPDATA%\Hakobune; wherever it went, it leaves its uninstaller there
        base.join("uninstall.exe").exists() || roots.into_iter().flatten().any(|root| base.starts_with(root))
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

/// Files arrive as raw bytes (no JSON round trip), with the file name in the "name" header.
fn named_bytes<'a>(request: &'a Request) -> Result<(&'a str, &'a [u8]), String> {
    let name = request
        .headers()
        .get("name")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "missing file name".to_string())?;
    match request.body() {
        InvokeBody::Raw(bytes) => Ok((name, bytes)),
        _ => Err("expected the file as raw bytes".into()),
    }
}

/// The covers folder, ending in a path separator, so the page can point the webview straight at a cover file.
#[tauri::command]
fn covers_dir(dir: State<'_, DataDir>) -> String {
    format!("{}{}", dir.0.join("covers").display(), std::path::MAIN_SEPARATOR)
}

#[tauri::command]
fn info(dir: State<'_, DataDir>) -> String {
    dir.0.display().to_string()
}

/// The library's text, and a note when it isn't simply library.json (see core::read_library).
#[tauri::command(async)]
fn load(dir: State<'_, DataDir>, seen: State<'_, Seen>) -> Result<Option<(String, String)>, String> {
    core::read_library_for(&dir.0, &seen)
}

/// Saves the library; returns the name of a version something else had saved meanwhile, or "" (see core::write_library).
#[tauri::command(async)]
fn save(dir: State<'_, DataDir>, seen: State<'_, Seen>, text: String, date: String) -> Result<String, String> {
    core::write_library_for(&dir.0, &seen, &text, &date)
}

#[tauri::command(async)]
fn put_cover(dir: State<'_, DataDir>, request: Request) -> Result<(), String> {
    let (name, bytes) = named_bytes(&request)?;
    core::put_cover(&dir.0, name, bytes)
}

#[tauri::command(async)]
fn get_cover(dir: State<'_, DataDir>, name: String) -> Result<Response, String> {
    core::get_cover(&dir.0, &name).map(Response::new)
}

#[tauri::command(async)]
fn put_small(dir: State<'_, DataDir>, request: Request) -> Result<(), String> {
    let (name, bytes) = named_bytes(&request)?;
    core::put_small(&dir.0, name, bytes)
}

#[tauri::command(async)]
fn small_covers(dir: State<'_, DataDir>) -> Vec<String> {
    core::small_covers(&dir.0)
}

#[tauri::command]
fn del_cover(dir: State<'_, DataDir>, name: String) -> Result<(), String> {
    core::del_cover(&dir.0, &name)
}

/// The export with covers: a zip the page puts together.
#[tauri::command(async)]
fn export_bytes(dir: State<'_, DataDir>, request: Request) -> Result<String, String> {
    let (name, bytes) = named_bytes(&request)?;
    core::write_export(&dir.0, name, bytes)
}

/// CSV exports (and the example CSV).
#[tauri::command(async)]
fn export_file(dir: State<'_, DataDir>, name: String, text: String) -> Result<String, String> {
    core::write_export(&dir.0, &name, text.as_bytes())
}

/// Opens the Exports folder in the system's file manager.
#[tauri::command]
fn show_exports(dir: State<'_, DataDir>) -> Result<(), String> {
    let folder = dir.0.join("Exports");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    run_helper(std::process::Command::new(if cfg!(windows) { "explorer" } else { OPENER }).arg(&folder))
}

const OPENER: &str = if cfg!(target_os = "macos") { "open" } else { "xdg-open" };

fn run_helper(cmd: &mut std::process::Command) -> Result<(), String> {
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    // collect the helper when it ends, or it stays behind as a dead process until the app closes
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// "Search on…" buttons: open a store's search for an item in the default browser (core::search_url builds it).
#[tauri::command]
fn open_search(site: String, query: String) -> Result<(), String> {
    open_page(&core::search_url(&site, &query)?)
}

/// Settings, About: the source code. A changed version that is handed out puts its own address here and in ui/app.js.
#[tauri::command]
fn open_source() -> Result<(), String> {
    open_page("https://github.com/typezangetsu/hakobune")
}

/// In the default browser. Only addresses made in the core, never one the page chose.
fn open_page(url: &str) -> Result<(), String> {
    if cfg!(windows) {
        run_helper(std::process::Command::new("rundll32").arg("url.dll,FileProtocolHandler").arg(url))
    } else {
        run_helper(std::process::Command::new(OPENER).arg(url))
    }
}

/// Cover pictures from the online lookup (see core::fetch_image).
#[tauri::command]
async fn fetch_image(url: String) -> Result<Response, String> {
    tauri::async_runtime::spawn_blocking(move || core::fetch_image(&url).map(Response::new))
        .await
        .map_err(|e| e.to_string())?
}

/// Look-ups web pages can't make themselves (see core::fetch_text).
#[tauri::command]
async fn fetch_text(url: String, auth: Option<String>, body: Option<String>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || core::fetch_text(&url, auth.as_deref(), body.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}

/// The game list (gamesdb.rs): whether it's here and how the download is going, starting the download, and one
/// platform's games.
#[tauri::command]
fn games_status(dir: State<'_, DataDir>, progress: State<'_, Arc<hakobune_core::gamesdb::Progress>>) -> String {
    hakobune_core::gamesdb::status(&dir.0, &progress).to_string()
}

#[tauri::command]
fn games_fetch(dir: State<'_, DataDir>, progress: State<'_, Arc<hakobune_core::gamesdb::Progress>>, date: String) {
    let (dir, progress) = (dir.0.clone(), Arc::clone(&progress));
    if !progress.start() {
        return;
    }
    std::thread::spawn(move || {
        let result = hakobune_core::gamesdb::refresh(&dir, &progress, &date);
        progress.finish(result);
    });
}

#[tauri::command]
async fn games_platform(dir: State<'_, DataDir>, name: String) -> Result<String, String> {
    hakobune_core::gamesdb::platform(&dir.0, &name)
}

/// The connection to a server: everything the page asks of it, by name (see core::server).
#[tauri::command]
async fn server(dir: State<'_, DataDir>, keys: State<'_, Keys>, what: String, with: serde_json::Value) -> Result<serde_json::Value, String> {
    let (dir, keys) = (dir.0.clone(), keys.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        let answer = core::server::call(&dir, &keys, &what, &with)?;
        // signing in happens in the browser; without one the page shows the address to open by hand
        if what == "signin" {
            let _ = answer["open"].as_str().map(open_page);
        }
        Ok(answer)
    })
        .await
        .map_err(|e| e.to_string())?
}

/// Another app's export (a zipped CSV or a GAMEYE backup) arrives as raw bytes; see imports.rs.
#[tauri::command(async)]
fn open_import(request: Request) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file as raw bytes".into());
    };
    hakobune_core::imports::open_import(bytes)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = data_dir(app.handle());
            // the webview may read the covers folder and nothing else (see covers_dir)
            let covers = dir.join("covers");
            let _ = fs::create_dir_all(&covers);
            app.asset_protocol_scope().allow_directory(&covers, true)?;
            app.manage(Keys(app.path().app_local_data_dir()?));
            app.manage(DataDir(dir));
            app.manage(Seen::default());
            app.manage(Arc::new(hakobune_core::gamesdb::Progress::default()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            info, covers_dir, load, save, put_cover, get_cover, del_cover, put_small, small_covers, export_file, show_exports, fetch_image,
            open_import, fetch_text, open_search,
            open_source, export_bytes, games_status, games_fetch,
            games_platform, server
        ])
        .run(tauri::generate_context!())
        .expect("Hakobune failed to start");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("ma-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn portable_library_from_before_the_rename_stays_in_use() {
        let base = folder("rename");
        assert_eq!(data_folder(&base), base.join("Hakobune Data"));
        fs::create_dir_all(base.join("Memory Archive Data")).unwrap();
        assert_eq!(data_folder(&base), base.join("Hakobune Data")); // an empty old folder holds nothing to keep
        fs::write(base.join("Memory Archive Data/library.json"), "{}").unwrap();
        assert_eq!(data_folder(&base), base.join("Memory Archive Data"));
        fs::create_dir_all(base.join("Hako Data")).unwrap();
        fs::write(base.join("Hako Data/library.json"), "{}").unwrap();
        assert_eq!(data_folder(&base), base.join("Hako Data")); // the newer of two old ones
        fs::create_dir_all(base.join("Hakobune Data")).unwrap();
        fs::write(base.join("Hakobune Data/library.json"), "{}").unwrap();
        assert_eq!(data_folder(&base), base.join("Hakobune Data"));
        let _ = fs::remove_dir_all(&base);
    }
}
