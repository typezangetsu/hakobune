//! Memory Archive's desktop side: where the data folder is, and reading and writing it. The interface (ui/) does
//! everything else and reaches this only through the commands below.

use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
    sync::Arc,
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager, State,
};

mod gamesdb;
mod imports;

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

/// The covers folder, ending in a path separator, so the page can point the webview straight at a cover file.
#[tauri::command]
fn covers_dir(dir: State<'_, DataDir>) -> String {
    format!("{}{}", dir.0.join("covers").display(), std::path::MAIN_SEPARATOR)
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

/// File names chosen by the interface for exports; anything else is refused, so nothing can be written outside the
/// Exports folder.
fn export_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let ok = !name.is_empty()
        && name.len() <= 80
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    if !ok {
        return Err(format!("not an export name: {name}"));
    }
    let folder = dir.join("Exports");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    Ok(folder.join(name))
}

/// The export with covers (a zip the page puts together) arrives as raw bytes, its name in a header.
#[tauri::command]
fn export_bytes(dir: State<'_, DataDir>, request: Request) -> Result<String, String> {
    let name = request
        .headers()
        .get("name")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "missing export name".to_string())?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file as raw bytes".into());
    };
    let path = export_path(&dir.0, name)?;
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// CSV exports (and the example CSV) go to an "Exports" folder inside the data folder; returns the full path.
#[tauri::command]
fn export_file(dir: State<'_, DataDir>, name: String, text: String) -> Result<String, String> {
    let path = export_path(&dir.0, &name)?;
    fs::write(&path, text.as_bytes()).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// Opens the Exports folder in the system's file manager.
#[tauri::command]
fn show_exports(dir: State<'_, DataDir>) -> Result<(), String> {
    let folder = dir.0.join("Exports");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let opener = if cfg!(windows) {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    std::process::Command::new(opener)
        .arg(&folder)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// "Search on…" buttons: open a store's search for an item in the default browser. The page names the site and the
/// words; the address is built here, so nothing but these searches can be opened.
#[tauri::command]
fn open_search(site: String, query: String) -> Result<(), String> {
    let q: String = query
        .trim()
        .bytes()
        .take(200)
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            b' ' => "+".to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();
    if q.is_empty() {
        return Err("nothing to search for".into());
    }
    let url = match site.as_str() {
        "ebay-sold-com" => format!("https://www.ebay.com/sch/i.html?_nkw={q}&LH_Sold=1&LH_Complete=1"),
        "ebay-sold-de" => format!("https://www.ebay.de/sch/i.html?_nkw={q}&LH_Sold=1&LH_Complete=1"),
        "ebay-com" => format!("https://www.ebay.com/sch/i.html?_nkw={q}"),
        "ebay-de" => format!("https://www.ebay.de/sch/i.html?_nkw={q}"),
        "amazon-com" => format!("https://www.amazon.com/s?k={q}"),
        "amazon-de" => format!("https://www.amazon.de/s?k={q}"),
        "amazon-jp" => format!("https://www.amazon.co.jp/s?k={q}"),
        "pricecharting" => format!("https://www.pricecharting.com/search-products?q={q}&type=prices"),
        // an IMDb number (tt…) or a title
        "bluray" => format!("https://www.blu-ray.com/search/?quicksearch=1&quicksearch_keyword={q}&section=theatrical"),
        // where the keys in Settings come from
        "key-tmdb" => "https://www.themoviedb.org/settings/api".into(),
        "key-omdb" => "https://www.omdbapi.com/apikey.aspx".into(),
        "key-tvdb" => "https://thetvdb.com/api-information".into(),
        _ => return Err(format!("unknown site: {site}")),
    };
    let mut cmd = if cfg!(windows) {
        let mut c = std::process::Command::new("rundll32");
        c.arg("url.dll,FileProtocolHandler");
        c
    } else if cfg!(target_os = "macos") {
        std::process::Command::new("open")
    } else {
        std::process::Command::new("xdg-open")
    };
    let mut child = cmd.arg(&url).spawn().map_err(|e| e.to_string())?;
    // collect the helper when it ends, or it stays behind as a dead process until the app closes
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// Cover pictures found by the online lookup are downloaded here rather than in the page, because those sites don't
/// all let a web page read their images. Only https, only the lookup's own hosts (redirects to their file servers are
/// followed), at most 15 MB.
#[tauri::command]
async fn fetch_image(url: String) -> Result<Response, String> {
    const HOSTS: [&str; 9] = [
        "image.tmdb.org",
        "artworks.thetvdb.com",
        "images.launchbox-app.com",
        "static.tvmaze.com",
        "covers.openlibrary.org",
        "commons.wikimedia.org",
        "upload.wikimedia.org",
        "thumb.wikimedia.org",
        "archive.org",
    ];
    let host = url
        .strip_prefix("https://")
        .and_then(|rest| rest.split('/').next())
        .unwrap_or("");
    let allowed = HOSTS
        .iter()
        .any(|h| host == *h || host.ends_with(&format!(".{h}")));
    if !allowed {
        return Err(format!("not a lookup picture: {url}"));
    }
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Read;
        let resp = ureq::get(&url)
            .set("User-Agent", concat!("MemoryArchive/", env!("CARGO_PKG_VERSION"), " (personal catalogue app)"))
            .call()
            .map_err(|e| e.to_string())?;
        let mut bytes = Vec::new();
        resp.into_reader()
            .take(15_000_000)
            .read_to_end(&mut bytes)
            .map_err(|e| e.to_string())?;
        Ok::<Response, String>(Response::new(bytes))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Price and barcode look-ups that web pages can't make themselves (the services don't allow pages from other sites
/// to read their answers). Only https, only these hosts, at most 2 MB of text back. Keys the user entered in Settings
/// travel in the URL as each service expects, or as `auth`, a bearer token (TMDB's long key, TheTVDB). With `body` (JSON)
/// the request is a POST: TheTVDB's login.
#[tauri::command]
async fn fetch_text(url: String, auth: Option<String>, body: Option<String>) -> Result<String, String> {
    const HOSTS: [&str; 13] = [
        "api.themoviedb.org",
        "api4.thetvdb.com",
        "www.omdbapi.com",
        "en.wikipedia.org",
        "www.wikidata.org",
        "api.tvmaze.com",
        "openlibrary.org",
        "www.pricecharting.com",
        "api.upcitemdb.com",
        "api.upcdatabase.org",
        "go-upc.com",
        "api.barcodelookup.com",
        "www.googleapis.com",
    ];
    let host = url
        .strip_prefix("https://")
        .and_then(|rest| rest.split(['/', '?']).next())
        .unwrap_or("");
    if !HOSTS.contains(&host) {
        return Err(format!("not a lookup service: {host}"));
    }
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Read;
        let mut req = if body.is_some() { ureq::post(&url) } else { ureq::get(&url) }
            .set("User-Agent", concat!("MemoryArchive/", env!("CARGO_PKG_VERSION"), " (personal catalogue app)"))
            .set("Accept", "application/json");
        if let Some(token) = auth {
            req = req.set("Authorization", &format!("Bearer {token}"));
        }
        let answer = match body {
            Some(json) => req.set("Content-Type", "application/json").send_string(&json),
            None => req.call(),
        };
        let resp = match answer {
            Ok(r) => r,
            Err(ureq::Error::Status(code, r)) => {
                let body = r.into_string().unwrap_or_default();
                return Err(format!("{code}: {}", body.chars().take(300).collect::<String>()));
            }
            // the full message would show the address, and a key can be part of it
            Err(ureq::Error::Transport(t)) => return Err(format!("no connection ({})", t.kind())),
        };
        let mut text = String::new();
        resp.into_reader()
            .take(2_000_000)
            .read_to_string(&mut text)
            .map_err(|e| e.to_string())?;
        Ok::<String, String>(text)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The game list (gamesdb.rs): whether it's here and how the download is going, starting the download, and one
/// platform's games.
#[tauri::command]
fn games_status(dir: State<'_, DataDir>, progress: State<'_, Arc<gamesdb::Progress>>) -> String {
    gamesdb::status(&dir.0, &progress).to_string()
}

#[tauri::command]
fn games_fetch(dir: State<'_, DataDir>, progress: State<'_, Arc<gamesdb::Progress>>, date: String) {
    let (dir, progress) = (dir.0.clone(), Arc::clone(&progress));
    if !progress.start() {
        return;
    }
    std::thread::spawn(move || {
        let result = gamesdb::refresh(&dir, &progress, &date);
        progress.finish(result);
    });
}

#[tauri::command]
async fn games_platform(dir: State<'_, DataDir>, name: String) -> Result<String, String> {
    gamesdb::platform(&dir.0, &name)
}

/// Another app's export (a zipped CSV or a GAMEYE backup) arrives as raw bytes; see imports.rs.
#[tauri::command]
fn open_import(request: Request) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file as raw bytes".into());
    };
    imports::open_import(bytes)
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
            app.manage(DataDir(dir));
            app.manage(Arc::new(gamesdb::Progress::default()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            info, covers_dir, load, save, put_cover, get_cover, del_cover, export_file, show_exports, fetch_image,
            open_import, fetch_text, open_search, export_bytes, games_status, games_fetch,
            games_platform
        ])
        .run(tauri::generate_context!())
        .expect("Memory Archive failed to start");
}
