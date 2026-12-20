//! Hakobune's desktop side: where the data folder is, and reading and writing it. The interface (ui/) does
//! everything else and reaches this only through the commands below.

use std::{
    fs,
    hash::{Hash, Hasher},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager, State,
};

mod gamesdb;
mod imports;

const DATA_FOLDER: &str = "Hakobune Data";
/// What a portable copy's folder was called under the app's earlier names: Hako until 0.13.0, Memory Archive until 0.9.0.
/// One that's there stays in use.
const OLD_DATA_FOLDERS: [&str; 2] = ["Hako Data", "Memory Archive Data"];
const BACKUPS: &str = "Backups";
const USER_AGENT: &str = concat!("Hakobune/", env!("CARGO_PKG_VERSION"), " (personal catalogue app)");

struct DataDir(PathBuf);

/// What library.json held when this window last read or wrote it, to notice when something else changed it.
#[derive(Default)]
struct Seen(Mutex<Option<u64>>);

fn fingerprint(bytes: &[u8]) -> u64 {
    let mut h = std::collections::hash_map::DefaultHasher::new();
    bytes.hash(&mut h);
    h.finish()
}

/// Every request goes through one of these: https only, also after a redirect, and a service that stops answering is
/// given up on instead of holding up every lookup after it.
pub(crate) fn web(whole: Option<u64>) -> ureq::Agent {
    let b = ureq::AgentBuilder::new()
        .https_only(true)
        .user_agent(USER_AGENT)
        .timeout_connect(Duration::from_secs(15))
        .timeout_read(Duration::from_secs(30));
    match whole {
        Some(secs) => b.timeout(Duration::from_secs(secs)).build(),
        None => b.build(),
    }
}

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

/// Covers and exports are named by the interface: a plain file name, nothing else, so no command can reach outside its
/// own folder.
fn plain_name(name: &str) -> Result<&str, String> {
    let ok = !name.is_empty()
        && name.len() <= 80
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    if ok {
        Ok(name)
    } else {
        Err(format!("not a file name: {name}"))
    }
}

fn cover_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    Ok(dir.join("covers").join(plain_name(name)?))
}

fn export_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let path = dir.join("Exports").join(plain_name(name)?);
    fs::create_dir_all(dir.join("Exports")).map_err(|e| e.to_string())?;
    Ok(path)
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

/// The library's text, and a note when it isn't simply library.json. An unreadable library.json is set aside in Backups
/// and the version before it is used; when that can't be read either it's an error, and the page then saves nothing.
#[tauri::command(async)]
fn load(dir: State<'_, DataDir>, seen: State<'_, Seen>) -> Result<Option<(String, String)>, String> {
    read_library(&dir.0, &seen)
}

fn read_library(dir: &Path, seen: &Seen) -> Result<Option<(String, String)>, String> {
    let bytes = match fs::read(dir.join("library.json")) {
        Ok(b) => b,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };
    *seen.0.lock().unwrap() = Some(fingerprint(&bytes));
    let why = match library_text(bytes.clone()) {
        Ok(text) => return Ok(Some((text, String::new()))),
        Err(why) => why,
    };
    let before = fs::read(dir.join("library.json.bak"))
        .map_err(|e| e.to_string())
        .and_then(library_text)
        .map_err(|_| format!("library.json is damaged ({why}), and so is the version before it"))?;
    let aside = set_aside(dir, "library-damaged", &bytes)?;
    Ok(Some((before, format!("library.json was damaged, so the version saved before it was opened. The damaged file is kept as {aside}"))))
}

fn library_text(bytes: Vec<u8>) -> Result<String, String> {
    let text = String::from_utf8(bytes).map_err(|e| e.to_string())?;
    match serde_json::from_str::<serde_json::Value>(&text) {
        Ok(v) if v.is_object() => Ok(text),
        Ok(_) => Err("it isn't a library".into()),
        Err(e) => Err(e.to_string()),
    }
}

/// Keeps a copy in Backups under a name of its own; returns that name. Only the newest ten of a kind stay.
fn set_aside(dir: &Path, kind: &str, bytes: &[u8]) -> Result<String, String> {
    let at = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis());
    back_up(dir, kind, &at.to_string(), bytes)
}

fn back_up(dir: &Path, kind: &str, when: &str, bytes: &[u8]) -> Result<String, String> {
    let folder = dir.join(BACKUPS);
    let name = format!("{kind}-{when}.json");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    fs::write(folder.join(&name), bytes).map_err(|e| e.to_string())?;
    let mut all: Vec<PathBuf> = fs::read_dir(&folder)
        .map_err(|e| e.to_string())?
        .flatten()
        .map(|f| f.path())
        .filter(|p| {
            let n = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            n.strip_prefix(kind)
                .and_then(|r| r.strip_prefix('-')?.strip_suffix(".json"))
                .is_some_and(|w| !w.is_empty() && w.chars().all(|c| c.is_ascii_digit() || c == '-'))
        })
        .collect();
    all.sort();
    for old in all.iter().take(all.len().saturating_sub(10)) {
        let _ = fs::remove_file(old);
    }
    Ok(format!("{BACKUPS}/{name}"))
}

/// Write a temporary file first and swap it in, keeping the previous version as library.json.bak, so a crash or a
/// full disk mid-write never leaves a half-written library. The first save of a day also keeps a copy in Backups. When
/// something else changed the file meanwhile (a second window, a synced folder), that version is kept there too, and its
/// name is returned so the page can say so.
#[tauri::command(async)]
fn save(dir: State<'_, DataDir>, seen: State<'_, Seen>, text: String, date: String) -> Result<String, String> {
    write_library(&dir.0, &seen, &text, &date)
}

fn write_library(dir: &Path, seen: &Seen, text: &str, date: &str) -> Result<String, String> {
    let mut seen = seen.0.lock().unwrap();
    let (lib, tmp) = (dir.join("library.json"), dir.join("library.json.tmp"));
    let mut file = fs::File::create(&tmp).map_err(|e| e.to_string())?;
    file.write_all(text.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    drop(file);
    let mut other = String::new();
    match fs::read(&lib) {
        Ok(now) => {
            if *seen != Some(fingerprint(&now)) {
                other = set_aside(dir, "library-other", &now)?;
            }
            let day = date.len() == 10 && date.chars().all(|c| c.is_ascii_digit() || c == '-');
            if day && !dir.join(BACKUPS).join(format!("library-{date}.json")).exists() {
                back_up(dir, "library", date, &now)?;
            }
            fs::write(dir.join("library.json.bak"), &now).map_err(|e| e.to_string())?;
        }
        Err(e) if e.kind() == ErrorKind::NotFound => {}
        Err(e) => return Err(e.to_string()),
    }
    fs::rename(&tmp, &lib).map_err(|e| e.to_string())?;
    *seen = Some(fingerprint(text.as_bytes()));
    Ok(other)
}

#[tauri::command(async)]
fn put_cover(dir: State<'_, DataDir>, request: Request) -> Result<(), String> {
    let (name, bytes) = named_bytes(&request)?;
    fs::write(cover_path(&dir.0, name)?, bytes).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn get_cover(dir: State<'_, DataDir>, name: String) -> Result<Response, String> {
    fs::read(cover_path(&dir.0, &name)?)
        .map(Response::new)
        .map_err(|e| e.to_string())
}

/// Small copies of the covers, for the views that show many at once. The page makes them; losing them costs nothing.
fn small_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    Ok(dir.join("covers").join("small").join(plain_name(name)?))
}

#[tauri::command(async)]
fn put_small(dir: State<'_, DataDir>, request: Request) -> Result<(), String> {
    let (name, bytes) = named_bytes(&request)?;
    fs::create_dir_all(dir.0.join("covers").join("small")).map_err(|e| e.to_string())?;
    fs::write(small_path(&dir.0, name)?, bytes).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn small_covers(dir: State<'_, DataDir>) -> Vec<String> {
    let Ok(files) = fs::read_dir(dir.0.join("covers").join("small")) else {
        return Vec::new();
    };
    files.flatten().filter_map(|f| f.file_name().into_string().ok()).collect()
}

#[tauri::command]
fn del_cover(dir: State<'_, DataDir>, name: String) -> Result<(), String> {
    let _ = fs::remove_file(small_path(&dir.0, &name)?);
    match fs::remove_file(cover_path(&dir.0, &name)?) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// The export with covers: a zip the page puts together.
#[tauri::command(async)]
fn export_bytes(dir: State<'_, DataDir>, request: Request) -> Result<String, String> {
    let (name, bytes) = named_bytes(&request)?;
    write_export(&dir.0, name, bytes)
}

/// CSV exports (and the example CSV).
#[tauri::command(async)]
fn export_file(dir: State<'_, DataDir>, name: String, text: String) -> Result<String, String> {
    write_export(&dir.0, &name, text.as_bytes())
}

/// Exports go to an "Exports" folder inside the data folder; returns the full path.
fn write_export(dir: &Path, name: &str, bytes: &[u8]) -> Result<String, String> {
    let path = export_path(dir, name)?;
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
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
        // a barcode, or artist and title
        "discogs" => format!("https://www.discogs.com/search/?type=all&q={q}"),
        "hltb" => format!("https://howlongtobeat.com/?q={q}"),
        // where the keys in Settings come from
        "key-tmdb" => "https://www.themoviedb.org/settings/api".into(),
        "key-omdb" => "https://www.omdbapi.com/apikey.aspx".into(),
        "key-tvdb" => "https://thetvdb.com/api-information".into(),
        _ => return Err(format!("unknown site: {site}")),
    };
    if cfg!(windows) {
        run_helper(std::process::Command::new("rundll32").arg("url.dll,FileProtocolHandler").arg(&url))
    } else {
        run_helper(std::process::Command::new(OPENER).arg(&url))
    }
}

/// Cover pictures found by the online lookup are downloaded here rather than in the page, because those sites don't
/// all let a web page read their images. Only https, only the lookup's own hosts (redirects to their file servers are
/// followed), at most 15 MB.
#[tauri::command]
async fn fetch_image(url: String) -> Result<Response, String> {
    const HOSTS: [&str; 13] = [
        "image.tmdb.org",
        "artworks.thetvdb.com",
        "images.launchbox-app.com",
        "static.tvmaze.com",
        "covers.openlibrary.org",
        "commons.wikimedia.org",
        "upload.wikimedia.org",
        "thumb.wikimedia.org",
        "archive.org",
        "coverartarchive.org",
        "files1.comics.org",
        "s4.anilist.co",
        "dzcdn.net",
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
        let resp = web(Some(90))
            .get(&url)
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
/// the request is a POST: TheTVDB's login, AniList's questions.
#[tauri::command]
async fn fetch_text(url: String, auth: Option<String>, body: Option<String>) -> Result<String, String> {
    const HOSTS: [&str; 18] = [
        "api.themoviedb.org",
        "api4.thetvdb.com",
        "www.omdbapi.com",
        "en.wikipedia.org",
        "www.wikidata.org",
        "api.tvmaze.com",
        "openlibrary.org",
        "musicbrainz.org",
        "api.deezer.com",
        "www.comics.org",
        "graphql.anilist.co",
        "www.pricecharting.com",
        "api.upcitemdb.com",
        "api.upcdatabase.org",
        "go-upc.com",
        "api.barcodelookup.com",
        "www.googleapis.com",
        // the newest version number, see Updates in app.js
        "zangetsu.space",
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
        let web = web(Some(45));
        let mut req = if body.is_some() { web.post(&url) } else { web.get(&url) }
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
#[tauri::command(async)]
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
            app.manage(Seen::default());
            app.manage(Arc::new(gamesdb::Progress::default()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            info, covers_dir, load, save, put_cover, get_cover, del_cover, put_small, small_covers, export_file, show_exports, fetch_image,
            open_import, fetch_text, open_search, export_bytes, games_status, games_fetch,
            games_platform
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
    fn backups(dir: &Path, kind: &str) -> usize {
        fs::read_dir(dir.join(BACKUPS)).map_or(0, |d| d.flatten().filter(|f| f.file_name().to_string_lossy().starts_with(kind)).count())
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

    #[test]
    fn a_damaged_library_falls_back_and_is_kept() {
        let (dir, seen) = (folder("damaged"), Seen::default());
        assert_eq!(read_library(&dir, &seen).unwrap(), None);
        write_library(&dir, &seen, r#"{"games":[1]}"#, "2026-12-19").unwrap();
        write_library(&dir, &seen, r#"{"games":[1,2]}"#, "2026-12-19").unwrap();
        fs::write(dir.join("library.json"), r#"{"games":[1,"#).unwrap();
        let (text, note) = read_library(&dir, &seen).unwrap().unwrap();
        assert_eq!(text, r#"{"games":[1]}"#);
        assert!(note.contains("Backups/library-damaged-"));
        assert_eq!(backups(&dir, "library-damaged-"), 1);
        fs::write(dir.join("library.json.bak"), "").unwrap();
        assert!(read_library(&dir, &seen).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn another_windows_changes_are_kept_and_days_are_backed_up() {
        let (dir, a, b) = (folder("two"), Seen::default(), Seen::default());
        write_library(&dir, &a, r#"{"v":1}"#, "2026-12-01").unwrap();
        read_library(&dir, &b).unwrap();
        assert_eq!(write_library(&dir, &a, r#"{"v":2}"#, "2026-12-01").unwrap(), "");
        let kept = write_library(&dir, &b, r#"{"v":3}"#, "2026-12-01").unwrap();
        assert_eq!(fs::read_to_string(dir.join(&kept)).unwrap(), r#"{"v":2}"#);
        for day in 2..20 {
            write_library(&dir, &b, r#"{"v":4}"#, &format!("2026-12-{day:02}")).unwrap();
        }
        assert_eq!(backups(&dir, "library-2026"), 10);
        assert_eq!(backups(&dir, "library-other-"), 1);
        assert!(dir.join("Backups/library-2026-12-19.json").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn names_cannot_leave_their_folder() {
        let dir = folder("names");
        for bad in ["", "..", "../x", "a/b", "a\\b", ".hidden", "C:x"] {
            assert!(cover_path(&dir, bad).is_err() && small_path(&dir, bad).is_err() && export_path(&dir, bad).is_err(), "{bad}");
        }
        assert!(cover_path(&dir, "abc-1.webp").is_ok());
        let _ = fs::remove_dir_all(&dir);
    }
}
