//! Hakobune's server. One program that keeps libraries in a data folder (hakobune.db, see store.rs, with covers and
//! Backups next to it as in the desktop app's) and serves them to browsers: the
//! Hakobune interface itself (ui/, built in) and a small HTTP API under /api/v1. The work is done by
//! hakobune-core, the same code the desktop app runs; see core/.
//!
//! Settings come from the environment:
//!   HAKOBUNE_DATA   the data folder (default ./hakobune-data; /data in the container)
//!   HAKOBUNE_ADDR   where to listen (default 0.0.0.0:8550)
//!   HAKOBUNE_HOSTS  names it may be reached by besides IP addresses and localhost, comma-separated (hakobune.example.com)
//!   HAKOBUNE_URL    its address as people type it, https://hakobune.example.com; its name is answered to as well
//!   HAKOBUNE_OIDC_ISSUER, HAKOBUNE_OIDC_CLIENT_ID, HAKOBUNE_OIDC_CLIENT_SECRET   signing in with an OIDC provider (oidc.rs),
//!                with HAKOBUNE_URL + /api/v1/oidc/callback as the redirect address there
//!   HAKOBUNE_OIDC_NAME    what its button says: Sign in with ...
//!   HAKOBUNE_OIDC_SIGNUP  on: whoever the provider lets in gets an account (default off)
//!   HAKOBUNE_PASSWORDS    off: signing in with OIDC only (default on)
//!   HAKOBUNE_PROXIES  addresses of reverse proxies in front of it, comma-separated: from these X-Forwarded-For is believed
//!
//! Everything needs a login (people.rs) except the page itself, signing in, and asking whether this is a server. Each
//! account has a library folder of its own; the game list is shared.
//!   hakobune-server reset-password <name>   prints a link to choose a new password with
//!   hakobune-server export <name> <file>    writes this person's library as the desktop app's library.json
//!   hakobune-server import <name> <file>    puts one in the place of theirs

mod oidc;
mod people;
mod store;

use hakobune_core::{self as core, gamesdb};
use include_dir::{include_dir, Dir};
use oidc::{For, Oidc};
use people::{By, Login, No, People};
use serde_json::{json, Value};
use store::{New, News, Reader, Saved, Store};
use std::{
    borrow::Cow,
    collections::HashMap,
    io::{Cursor, Read, Write},
    net::IpAddr,
    panic::{catch_unwind, AssertUnwindSafe},
    path::{Path, PathBuf},
    sync::{Arc, LazyLock, Mutex, OnceLock},
    thread,
    time::{Duration, Instant},
};
use tiny_http::{Header, Method, Request, Response, Server};

/// The app's icon: the browser tab, and the home screen of a phone.
static ICON: &[u8] = include_bytes!("../../src-tauri/icons/128x128.png");
static UI: Dir<'static> = include_dir!("$CARGO_MANIFEST_DIR/../ui");
const VERSION: &str = env!("CARGO_PKG_VERSION");
/// Where the source code of this very server is (AGPL, section 13): its pages link there. Whoever runs a changed version sets
/// HAKOBUNE_SOURCE to their own.
static SOURCE: LazyLock<String> = LazyLock::new(|| source(std::env::var("HAKOBUNE_SOURCE").ok()));
const WORKERS: usize = 8;
const MAX_LIBRARY: u64 = 64_000_000;
const MAX_FILE: u64 = 40_000_000;
const MAX_IMPORT: u64 = 250_000_000;

struct Hakobune {
    dir: PathBuf,
    hosts: Vec<String>,
    proxies: Vec<IpAddr>,
    store: Arc<Store>,
    people: People,
    /// The server's own address, when it was told (HAKOBUNE_URL)
    url: Option<String>,
    oidc: Option<Oidc>,
    passwords: bool,
    /// the desktop app's sign-ins between Allow in the browser and the app fetching its token
    apps: Mutex<Vec<Asking>>,
    /// one save at a time
    saving: Mutex<()>,
    games: Arc<gamesdb::Progress>,
}

struct Asking {
    /// SHA-256 of the code
    code: String,
    challenge: String,
    person: String,
    name: String,
    since: Instant,
}

/// An answer: status, content type, body, and extra headers.
struct Answer {
    status: u16,
    kind: &'static str,
    body: Cow<'static, [u8]>,
    /// The same body compressed, where that was done already
    small: Option<&'static [u8]>,
    headers: Vec<(&'static str, String)>,
}

impl Answer {
    fn new(status: u16, kind: &'static str, body: impl Into<Vec<u8>>) -> Self {
        Answer { status, kind, body: Cow::Owned(body.into()), small: None, headers: Vec::new() }
    }
    fn json(v: serde_json::Value) -> Self {
        Answer::new(200, "application/json", v.to_string())
    }
    fn text(status: u16, msg: impl Into<String>) -> Self {
        Answer::new(status, "text/plain; charset=utf-8", msg.into())
    }
    fn bytes(kind: &'static str, body: Vec<u8>) -> Self {
        Answer::new(200, kind, body)
    }
    fn none() -> Self {
        Answer::new(204, "text/plain", Vec::new())
    }
    fn with(mut self, name: &'static str, value: impl Into<String>) -> Self {
        self.headers.push((name, value.into()));
        self
    }
}

/// Errors from the core are plain sentences; a missing file is a 404, anything else the user's request couldn't do.
fn failed(e: String) -> Answer {
    let missing = e.contains("No such file") || e.contains("cannot find the file") || e.contains("not found");
    Answer::text(if missing { 404 } else { 400 }, e)
}

/// A problem with accounts, for the person or for the log.
fn refused(no: No) -> Answer {
    match no {
        No::Said(s) => Answer::text(400, s),
        No::Wait(s) => Answer::text(429, format!("Too many wrong passwords. Try again in {s} seconds.")).with("Retry-After", s.to_string()),
        No::Broken(s) => {
            eprintln!("The server's accounts: {s}");
            Answer::text(500, "The server can't read or save its accounts. Its log says why.")
        }
    }
}

/// A web address, or ours.
fn source(set: Option<String>) -> String {
    let set = set.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    if let Some(s) = &set {
        if !(s.starts_with("https://") || s.starts_with("http://")) || s.contains(|c: char| c.is_whitespace() || "\"'<>".contains(c)) {
            eprintln!("HAKOBUNE_SOURCE: {s} isn't a web address, so the pages link to Hakobune's own source code");
            return source(None);
        }
    }
    set.unwrap_or_else(|| "https://github.com/typezangetsu/hakobune".into())
}

fn list(name: &str) -> Vec<String> {
    let all = std::env::var(name).unwrap_or_default();
    all.split(',').map(|h| h.trim().to_ascii_lowercase()).filter(|h| !h.is_empty()).collect()
}

/// `hakobune-server` alone is the server; anything after it is one of these.
fn command(dir: &Path, args: &[String]) -> i32 {
    // only where a server has been: a wrong HAKOBUNE_DATA mustn't make a new, empty one
    let open = || {
        if !["hakobune.db", "accounts.json"].iter().any(|f| dir.join(f).exists()) {
            return Err(No::Said(format!("There's no Hakobune server's data in {}. HAKOBUNE_DATA says where it is.", dir.display())));
        }
        let store = Arc::new(Store::open(dir).map_err(No::Broken)?);
        Ok((People::new(dir, Arc::clone(&store)), store))
    };
    let said = |r: Result<String, No>| match r {
        Ok(s) => {
            println!("{s}");
            0
        }
        Err(No::Said(s) | No::Broken(s)) => {
            eprintln!("{s}");
            1
        }
        Err(No::Wait(_)) => 1,
    };
    let whose = |name: &str| open().and_then(|(people, store)| people.named(name).map(|p| (p.dir(dir), p.id, store)));
    match args.iter().map(String::as_str).collect::<Vec<_>>().as_slice() {
        ["--version" | "-V"] => println!("Hakobune server {VERSION}"),
        ["reset-password", name] => return said(open().and_then(|(people, _)| people.invite_by_name(name)).map(|code| {
            format!("Open Hakobune in a browser with this at the end of its address, within 7 days:\n\n  /#invite={code}\n\nIt works once. {name} chooses a new password there and is signed out everywhere else.")
        })),
        ["export", name, file] => return said(whose(name).and_then(|(dir, id, store)| {
            let Some(l) = store.library(&id, &dir, Reader::Owner).map_err(No::Broken)? else { return Err(No::Said(format!("{name} has no library yet."))) };
            std::fs::write(file, l.text).map_err(|e| No::Said(format!("{file}: {e}")))?;
            Ok(format!("Written to {file}. The pictures are in {}", dir.join("covers").display()))
        })),
        ["import", name, file] => return said(whose(name).and_then(|(dir, id, store)| {
            let text = std::fs::read_to_string(file).map_err(|e| No::Said(format!("{file}: {e}")))?;
            let kept = store.replace(&id, &dir, &text).map_err(No::Said)?;
            let kept = if kept.is_empty() { String::new() } else { format!(" The one before is kept as {}.", dir.join(kept).display()) };
            Ok(format!("{name} has the library from {file} now.{kept}"))
        })),
        _ => {
            println!("Hakobune server {VERSION}\n\n  hakobune-server                          run the server (its settings are HAKOBUNE_... in the environment, see the README)\n  hakobune-server reset-password <name>    a link to choose a new password with\n  hakobune-server export <name> <file>     write this person's library to a file, as the desktop app's library.json\n  hakobune-server import <name> <file>     put a library.json, or one from Backups, in the place of theirs\n  hakobune-server --version");
            return i32::from(!matches!(args.first().map(String::as_str), Some("--help" | "-h" | "help")));
        }
    }
    0
}

fn main() {
    // settings from before 0.19.0: going on without them could mean an empty data folder and no login
    let old: Vec<String> = std::env::vars_os().filter_map(|(k, _)| k.into_string().ok()?.strip_prefix("HITSU_").map(|k| format!("  HITSU_{k} is now HAKOBUNE_{k}"))).collect();
    if !old.is_empty() {
        eprintln!("Hitsu is called Hakobune now, and its settings have new names. Change them, then start again:\n{}", old.join("\n"));
        std::process::exit(1);
    }
    let dir = PathBuf::from(std::env::var("HAKOBUNE_DATA").unwrap_or_else(|_| "hakobune-data".into()));
    let addr = std::env::var("HAKOBUNE_ADDR").unwrap_or_else(|_| "0.0.0.0:8550".into());
    let args: Vec<String> = std::env::args().skip(1).collect();
    if !args.is_empty() {
        std::process::exit(command(&dir, &args));
    }
    let mut hosts = list("HAKOBUNE_HOSTS");
    let env = |k: &str| std::env::var(k).ok();
    let url = env("HAKOBUNE_URL").and_then(|u| oidc::origin(&u));
    if let Some(name) = url.as_deref().and_then(|u| u.split_once("://")).map(|(_, h)| h.split(':').next().unwrap_or(h)) {
        hosts.push(name.to_string());
    }
    let oidc = Oidc::from(env).unwrap_or_else(|e| {
        eprintln!("{e}");
        None
    });
    let mut passwords = oidc::on(env("HAKOBUNE_PASSWORDS"), true);
    if !passwords && oidc.is_none() {
        eprintln!("HAKOBUNE_PASSWORDS is off, but so is signing in with OIDC: passwords stay on, or nobody could sign in.");
        passwords = true;
    }
    let proxies = list("HAKOBUNE_PROXIES").iter().filter_map(|p| p.parse().map_err(|_| eprintln!("HAKOBUNE_PROXIES: {p} isn't an IP address")).ok()).collect();
    if let Err(e) = std::fs::create_dir_all(dir.join("covers").join("small")) {
        eprintln!("The server can't use the data folder {}: {e}", dir.display());
        std::process::exit(1);
    }
    let store = match Store::open(&dir) {
        Ok(s) => Arc::new(s),
        Err(e) => {
            eprintln!("The server can't use its data in {}: {e}", dir.display());
            std::process::exit(1);
        }
    };
    let server = match Server::http(&addr) {
        Ok(s) => Arc::new(s),
        Err(e) => {
            eprintln!("The server can't listen on {addr}: {e}");
            std::process::exit(1);
        }
    };
    let hako = Arc::new(Hakobune { people: People::new(&dir, Arc::clone(&store)), store, dir, url, oidc, passwords, apps: Default::default(), hosts, proxies, saving: Mutex::new(()), games: Arc::new(gamesdb::Progress::default()) });
    LazyLock::force(&SOURCE);
    eprintln!("Hakobune server {VERSION} on http://{addr}, data in {}", hako.dir.display());
    match hako.people.none_yet() {
        Ok(true) => eprintln!("There are no accounts yet: open Hakobune in a browser and make the first one now. Whoever does becomes its admin."),
        Err(No::Broken(e)) => eprintln!("The server's accounts: {e}. Nobody can sign in until that's put right."),
        _ => {}
    }
    let workers: Vec<_> = (0..WORKERS)
        .map(|_| {
            let (server, hako) = (Arc::clone(&server), Arc::clone(&hako));
            thread::spawn(move || {
                for request in server.incoming_requests() {
                    // a mistake in one answer mustn't cost a worker
                    let _ = catch_unwind(AssertUnwindSafe(|| serve(&hako, request)));
                }
            })
        })
        .collect();
    for w in workers {
        let _ = w.join();
    }
}

fn serve(hako: &Hakobune, mut request: Request) {
    let answer = packed(answer(hako, &mut request), header(&request, "Accept-Encoding"), header(&request, "If-None-Match"));
    let size = answer.body.len();
    let mut resp = Response::new(answer.status.into(), Vec::new(), Cursor::new(answer.body), Some(size), None);
    let mut headers = vec![
        ("Content-Type", answer.kind.to_string()),
        ("X-Content-Type-Options", "nosniff".into()),
        ("Referrer-Policy", "no-referrer".into()),
        ("X-Frame-Options", "DENY".into()),
    ];
    headers.extend(answer.headers);
    for (name, value) in headers {
        if let Ok(h) = Header::from_bytes(name.as_bytes(), value.as_bytes()) {
            resp.add_header(h);
        }
    }
    // sent from a thread of its own, one for each connection at most: whoever asks and then takes the answer slowly, or not
    // at all, keeps no worker from the others
    thread::spawn(move || {
        let _ = request.respond(resp);
    });
}

/// A browser that already has this very page file gets a bare "304, unchanged"; text goes out compressed (the interface is
/// about a third of its size then), pictures and fonts already are.
fn packed(mut a: Answer, accepts: Option<&str>, has: Option<&str>) -> Answer {
    let tag = a.headers.iter().find(|h| h.0 == "ETag").map(|h| h.1.clone());
    if let (Some(tag), Some(has)) = (tag, has) {
        if has.split(',').any(|t| t.trim().trim_start_matches("W/") == tag.trim_start_matches("W/")) {
            a.status = 304;
            a.body = Cow::default();
            return a;
        }
    }
    let text = a.kind.starts_with("text/") || a.kind == "application/json";
    let gzip = accepts.is_some_and(|s| s.split(',').any(|e| e.trim().eq_ignore_ascii_case("gzip")));
    if text && a.body.len() > 1024 {
        a = a.with("Vary", "Accept-Encoding");
        if gzip {
            let small = a.small.map(Cow::Borrowed).or_else(|| gzipped(&a.body, flate2::Compression::default()).map(Cow::Owned));
            if let Some(small) = small {
                a.body = small;
                a = a.with("Content-Encoding", "gzip");
            }
        }
    }
    a
}

fn gzipped(body: &[u8], how: flate2::Compression) -> Option<Vec<u8>> {
    let mut gz = flate2::write::GzEncoder::new(Vec::new(), how);
    gz.write_all(body).and_then(|_| gz.finish()).ok()
}

fn header<'a>(request: &'a Request, name: &'static str) -> Option<&'a str> {
    request
        .headers()
        .iter()
        .find(|h| h.field.equiv(name))
        .map(|h| h.value.as_str())
}

/// Only names the server was told about, IP addresses and localhost: a web page somewhere else that points a name of its
/// own at this server's address (DNS rebinding) is turned away, so it can't read the library through your browser.
fn host_allowed(known: &[String], host: Option<&str>) -> bool {
    let Some(host) = host else { return false };
    let host = host.trim().to_ascii_lowercase();
    let name = if let Some(rest) = host.strip_prefix('[') {
        rest.split(']').next().unwrap_or("").to_string()
    } else {
        host.rsplit_once(':').map_or(host.as_str(), |(n, port)| if port.chars().all(|c| c.is_ascii_digit()) { n } else { host.as_str() }).to_string()
    };
    name == "localhost" || name.parse::<IpAddr>().is_ok() || known.contains(&name)
}

fn body(request: &mut Request, max: u64) -> Result<Vec<u8>, Answer> {
    if request.body_length().is_some_and(|n| n as u64 > max) {
        return Err(Answer::text(413, "too large"));
    }
    let mut bytes = Vec::new();
    request
        .as_reader()
        .take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| Answer::text(400, e.to_string()))?;
    if bytes.len() as u64 > max {
        return Err(Answer::text(413, "too large"));
    }
    Ok(bytes)
}

/// The query string's value for `key`, percent-decoded.
fn query(url: &str, key: &str) -> Option<String> {
    let q = url.split_once('?')?.1;
    q.split('&').find_map(|pair| {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        (decode(k) == key).then(|| decode(v))
    })
}

fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'+' => out.push(b' '),
            b'%' if i + 2 < b.len() => {
                match u8::from_str_radix(std::str::from_utf8(&b[i + 1..i + 3]).unwrap_or("zz"), 16) {
                    Ok(v) => {
                        out.push(v);
                        i += 2;
                    }
                    Err(_) => out.push(b'%'),
                }
            }
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn answer(hako: &Hakobune, request: &mut Request) -> Answer {
    if !host_allowed(&hako.hosts, header(request, "Host")) {
        return Answer::text(421, "The server doesn't answer to this name. Add it to HAKOBUNE_HOSTS.");
    }
    let url = request.url().to_string();
    let path = url.split('?').next().unwrap_or("").to_string();
    let method = request.method().clone();
    let Some(api) = path.strip_prefix("/api/v1/") else {
        return if method == Method::Get || method == Method::Head { page(&path) } else { Answer::text(405, "not here") };
    };
    // Changes need a header a plain form or another site's page can't send without asking first (CORS), and the server never
    // says yes to another site.
    if method != Method::Get && method != Method::Head && header(request, "X-Hakobune") != Some("1") {
        let old = header(request, "X-Hitsu").is_some();
        return Answer::text(403, if old { "This server needs Hakobune 0.19.0 or newer. Update the app." } else { "missing the X-Hakobune header" });
    }
    let method = if method == Method::Head { Method::Get } else { method };
    let parts: Vec<&str> = api.split('/').collect();
    match (&method, parts.as_slice()) {
        (Method::Get, ["passport", code]) => return passport(hako, code, None),
        (Method::Get, ["passport", code, name]) => return passport(hako, code, Some(name)),
        _ => {}
    }
    if let Some(a) = open_to_all(hako, request, &method, &parts) {
        return a;
    }
    let login = match login(hako, request) {
        Ok(Some(l)) => l,
        Ok(None) => return Answer::text(401, "Sign in first. The Hakobune app needs version 0.19.0 or newer for that."),
        Err(no) => return refused(no),
    };
    // The page says whose library it holds. When somebody else has signed in meanwhile (another tab of the same browser),
    // one person's titles must not end up in the other's library.
    if header(request, "X-Hakobune-Person").is_some_and(|p| p != login.person.id) {
        return Answer::text(401, "Somebody else is signed in here in this browser now.");
    }
    if let Some(a) = accounts(hako, request, &method, &parts, &login) {
        return a;
    }
    if let ["shared", owner, rest @ ..] = parts.as_slice() {
        return shared(hako, request, &method, owner, rest, &url, &login);
    }
    let dir = login.person.dir(&hako.dir);
    if let Err(e) = std::fs::create_dir_all(dir.join("covers").join("small")) {
        return Answer::text(500, format!("this account's folder can't be used: {e}"));
    }
    library(hako, request, &method, &parts, &url, (&dir, &login.person.id), &login, None)
}

/// Somebody else's library, at shared/<their id>/…: the library and its covers, nothing more. Looking is `GET`; everything
/// else needs their leave to change it. Asked for anew at each request, so a share that ended is over at once.
fn shared(hako: &Hakobune, request: &mut Request, method: &Method, owner: &str, parts: &[&str], url: &str, me: &Login) -> Answer {
    // a token was made for one library, before or without this share
    if matches!(me.by, By::Token(_)) {
        return Answer::text(403, "A token opens only the library of the person who made it.");
    }
    if !matches!(parts, ["library" | "covers", ..]) {
        return Answer::text(404, "no such API");
    }
    let (person, edit) = match hako.people.shared(owner, &me.person.id) {
        Ok(Some(s)) => s,
        Ok(None) => return not_shared(),
        Err(no) => return refused(no),
    };
    if !edit && method != &Method::Get {
        return only_looking();
    }
    let dir = person.dir(&hako.dir);
    if edit {
        if let Err(e) = std::fs::create_dir_all(dir.join("covers").join("small")) {
            return Answer::text(500, format!("this account's folder can't be used: {e}"));
        }
    }
    library(hako, request, method, parts, url, (&dir, owner), me, Some(owner))
}

fn not_shared() -> Answer {
    Answer::text(410, "This library isn't shared with you any more.")
}

fn only_looking() -> Answer {
    Answer::text(403, "You can look at this library, not change it.")
}

/// The secret in a "Bearer" header. Other kinds belong to a reverse proxy in front and mean nothing here.
fn bearer(request: &Request) -> Option<String> {
    let (kind, secret) = header(request, "Authorization")?.trim().split_once(' ')?;
    kind.eq_ignore_ascii_case("bearer").then(|| secret.trim().to_string())
}

fn over_https(request: &Request) -> bool {
    header(request, "X-Forwarded-Proto").is_some_and(|p| p.trim().eq_ignore_ascii_case("https"))
}

/// Over https the browser itself makes sure that no other name under the same domain can set this cookie (__Host-).
fn cookie_name(request: &Request) -> &'static str {
    if over_https(request) { "__Host-hakobune" } else { "hakobune" }
}

fn cookie(request: &Request, name: &str) -> Option<String> {
    header(request, "Cookie")?.split(';').find_map(|c| c.trim().split_once('=').filter(|(k, _)| *k == name).map(|(_, v)| v.to_string()))
}

fn set_cookie(a: Answer, request: &Request, name: &str, value: &str, seconds: u32) -> Answer {
    let secure = if over_https(request) { "; Secure" } else { "" };
    a.with("Set-Cookie", format!("{name}={value}; Path=/; HttpOnly; SameSite=Lax; Max-Age={seconds}{secure}"))
}

/// Signs this browser in (or out, with no secret).
fn with_cookie(a: Answer, request: &Request, secret: Option<&str>) -> Answer {
    set_cookie(a, request, cookie_name(request), secret.unwrap_or(""), if secret.is_some() { 400 * 86_400 } else { 0 })
}

/// Holds the state of a sign-in that is on its way to the provider and back.
fn state_name(request: &Request) -> &'static str {
    if over_https(request) { "__Host-hakobune-oidc" } else { "hakobune-oidc" }
}

/// Begins signing in with the provider: {for: "invite", code} uses an invite, {for: "link", password} connects the login
/// to the account that is signed in, nothing signs in. → {url}, where the page then goes.
fn oidc_start(hako: &Hakobune, request: &Request, ask: &Value) -> Answer {
    let Some(oidc) = &hako.oidc else { return Answer::text(404, "Signing in with OIDC isn't set up on this server.") };
    let s = |k: &str| ask[k].as_str().unwrap_or("");
    let purpose = match s("for") {
        "" => For::SignIn,
        "invite" => match hako.people.invited(s("code")) {
            Ok(_) => For::Invite(s("code").to_string()),
            Err(no) => return refused(no),
        },
        "link" => match login(hako, request) {
            Ok(Some(me)) if matches!(me.by, By::Session(_)) => {
                // with passwords off nobody can type one, and the login at the provider is what counts
                if hako.passwords {
                    if let Err(no) = hako.people.prove(&me, s("password"), &from(hako, request)) {
                        return refused(no);
                    }
                }
                For::Link(me.person.id)
            }
            Ok(_) => return Answer::text(401, "Sign in first."),
            Err(no) => return refused(no),
        },
        _ => return Answer::text(400, "for: invite, link or nothing"),
    };
    match oidc.start(purpose) {
        Ok((url, state)) => set_cookie(Answer::json(json!({ "url": url })), request, state_name(request), &state, 600),
        Err(e) => {
            eprintln!("OIDC: {e}");
            Answer::text(502, format!("{} can't be reached or isn't set up right. The server's log says why.", oidc.name))
        }
    }
}

/// The browser comes back from the provider. It goes on to the page; when something went wrong, with one word for what
/// (#oidc=...), which the page has a sentence for. The details are in the log only.
fn oidc_back(hako: &Hakobune, request: &Request) -> Answer {
    let go = |word: &str| {
        let to = if word.is_empty() { "/".to_string() } else { format!("/#oidc={word}") };
        Answer::new(302, "text/plain", Vec::new()).with("Location", to).with("Cache-Control", "no-store")
    };
    let end = |a: Answer| set_cookie(a, request, state_name(request), "", 0);
    let Some(oidc) = &hako.oidc else { return go("failed") };
    let url = request.url();
    let q = |k: &str| query(url, k);
    let code = q("code").filter(|_| q("error").is_none());
    let from = from(hako, request);
    let (who, purpose) = match oidc.finish(&q("state").unwrap_or_default(), cookie(request, state_name(request)).as_deref(), q("iss").as_deref(), code.as_deref()) {
        Ok(x) => x,
        Err(_) if q("error").as_deref() == Some("access_denied") => return end(go("cancelled")),
        Err(e) => {
            let said: String = q("error").unwrap_or_default().chars().filter(|c| !c.is_control()).take(80).collect();
            eprintln!("OIDC sign-in refused, from {from}: {e} {said}");
            return end(go("failed"));
        }
    };
    let agent = header(request, "User-Agent").unwrap_or("");
    let login_there = (who.issuer, who.subject);
    let people = &hako.people;
    let r = match purpose {
        For::SignIn => people.oidc(&login_there, &who.name, oidc.signup, agent),
        For::Invite(code) => people.accept_oidc(&code, &login_there, agent).map(Some),
        // only while the same person is still signed in here
        For::Link(id) => match login(hako, request) {
            Ok(Some(me)) if me.person.id == id => return end(match people.connect(&id, &login_there) {
                Ok(()) => go("linked"),
                Err(No::Said(_)) => go("taken"),
                Err(no) => refused(no),
            }),
            _ => return end(go("failed")),
        },
    };
    end(match r {
        Ok(Some(secret)) => with_cookie(go(""), request, Some(&secret)),
        Ok(None) => {
            eprintln!("OIDC sign-in refused, from {from}: {:?} (subject {:?}) has no account here", who.name, login_there.1);
            go("unknown")
        }
        Err(No::Said(_)) => go("taken"),
        Err(no) => refused(no),
    })
}

fn login(hako: &Hakobune, request: &Request) -> Result<Option<Login>, No> {
    match bearer(request) {
        Some(token) => hako.people.login(None, Some(&token)),
        None => hako.people.login(cookie(request, cookie_name(request)).as_deref(), None),
    }
}

/// Where a request comes from, for counting wrong passwords: the last address a known proxy vouches for.
fn from(hako: &Hakobune, request: &Request) -> String {
    let Some(peer) = request.remote_addr().map(|a| a.ip().to_canonical()) else { return "?".into() };
    let said = header(request, "X-Forwarded-For").filter(|_| hako.proxies.contains(&peer));
    let real = said.and_then(|f| f.split(',').rev().filter_map(|a| a.trim().parse::<IpAddr>().ok()).find(|a| !hako.proxies.contains(a)));
    match real.unwrap_or(peer).to_canonical() {
        // one connection at home or a server has a whole /64 of these: all of it counts as one place
        IpAddr::V6(a) if !a.is_loopback() => {
            let s = a.segments();
            format!("{:x}:{:x}:{:x}:{:x}::/64", s[0], s[1], s[2], s[3])
        }
        a => a.to_string(),
    }
}

fn asked(request: &mut Request) -> Result<Value, Answer> {
    let b = body(request, 20_000)?;
    serde_json::from_slice(&b).map_err(|e| Answer::text(400, e.to_string()))
}

/// What works without a login: is this a server, and signing in.
fn open_to_all(hako: &Hakobune, request: &mut Request, method: &Method, parts: &[&str]) -> Option<Answer> {
    let people = &hako.people;
    let signs_in = matches!((method, parts), (Method::Post, ["session"] | ["session", "first"] | ["session", "invite"] | ["session", "app"] | ["oidc", "start"]));
    let ask = if signs_in {
        // tiny_http has read a body this small already. A larger one would be read here, and a few strangers sending
        // theirs very slowly could keep every worker busy.
        if request.body_length().is_none_or(|n| n > 1024) {
            return Some(Answer::text(413, "too large"));
        }
        match asked(request) {
            Ok(v) => v,
            Err(a) => return Some(a),
        }
    } else {
        Value::Null
    };
    let s = |k: &str| ask[k].as_str().unwrap_or("");
    let agent = header(request, "User-Agent").unwrap_or("").to_string();
    let signed_in = |r: Result<String, No>| match r {
        Ok(secret) => with_cookie(Answer::none(), request, Some(&secret)),
        Err(no) => refused(no),
    };
    if !hako.passwords && signs_in && (parts == ["session"] || parts == ["session", "first"] || !ask["password"].is_null()) && parts[0] == "session" {
        return Some(Answer::text(403, "Passwords are off on this server."));
    }
    Some(match (method, parts) {
        (Method::Post, ["oidc", "start"]) => oidc_start(hako, request, &ask),
        (Method::Get, ["oidc", "callback"]) => oidc_back(hako, request),
        (Method::Get, ["info"]) => {
            let mut v = json!({ "app": "Hakobune", "version": VERSION, "logins": true, "source": *SOURCE });
            if let Ok(Some(l)) = login(hako, request) {
                v["data"] = json!(l.person.dir(&hako.dir).display().to_string());
            }
            Answer::json(v)
        }
        (Method::Get, ["session"]) => {
            let state = people.none_yet().and_then(|first| Ok((first, login(hako, request)?)));
            match state {
                Ok((first, l)) => Answer::json(json!({
                    "first": first, "passwords": hako.passwords, "url": hako.url,
                    "oidc": hako.oidc.as_ref().map(|o| json!({ "name": o.name, "url": o.url })),
                    "person": l.map(|l| json!({ "id": l.person.id, "name": l.person.name, "admin": l.person.admin })),
                }))
                .with("Cache-Control", "no-store"),
                Err(no) => refused(no),
            }
        }
        (Method::Post, ["session"]) => {
            let from = from(hako, request);
            let r = people.sign_in(s("name"), s("password"), &from, &agent);
            if r.is_err() {
                eprintln!("sign-in refused, from {from}");
            }
            signed_in(r)
        }
        // the app brings the code from the browser and the secret behind its challenge (PKCE); each code works once
        (Method::Post, ["session", "app"]) => {
            let mut apps = hako.apps.lock().unwrap_or_else(|p| p.into_inner());
            apps.retain(|a| a.since.elapsed() < Duration::from_secs(120));
            let code = people::sha(s("code"));
            let found = apps.iter().position(|a| a.code == code).map(|n| apps.remove(n));
            drop(apps);
            let Some(a) = found.filter(|a| people::sha(s("verifier")) == a.challenge) else {
                return Some(Answer::text(400, "That sign-in is too old or was used already. Connect once more in Hakobune."));
            };
            let made = people.token(&a.person, &a.name, true).and_then(|token| Ok((people.login(None, Some(&token))?, token)));
            match made {
                Ok((Some(l), token)) => Answer::json(json!({ "token": token, "person": { "id": l.person.id, "name": l.person.name } })).with("Cache-Control", "no-store"),
                Ok((None, _)) => Answer::text(400, "That account isn't here any more."),
                Err(no) => refused(no),
            }
        }
        (Method::Post, ["session", "first"]) => signed_in(people.first(s("name"), s("password"), &agent)),
        // without a password: whose invite is this?
        (Method::Post, ["session", "invite"]) if ask["password"].is_null() => {
            people.invited(s("code")).map_or_else(refused, |p| Answer::json(json!({ "name": p.name, "new": p.password.is_none() })))
        }
        (Method::Post, ["session", "invite"]) => signed_in(people.accept(s("code"), s("password"), &agent)),
        _ => return None,
    })
}

/// One's own account, and for admins everybody's. A token reaches the library only: whoever finds one can't make
/// themselves at home with it.
fn accounts(hako: &Hakobune, request: &mut Request, method: &Method, parts: &[&str], me: &Login) -> Option<Answer> {
    if !matches!(parts, ["session" | "account" | "people", ..]) {
        return None;
    }
    let people = &hako.people;
    if (method, parts) == (&Method::Delete, &["session"]) {
        return Some(people.sign_out(&me.by).map_or_else(refused, |_| with_cookie(Answer::none(), request, None)));
    }
    let By::Session(here) = &me.by else {
        return Some(Answer::text(403, "A token can't be used for accounts. Sign in in a browser."));
    };
    if parts[0] == "people" && !me.person.admin {
        return Some(Answer::text(403, "Only an admin can do that."));
    }
    let ask = if matches!(method, Method::Post | Method::Put) && request.body_length() != Some(0) {
        match asked(request) {
            Ok(v) => v,
            Err(a) => return Some(a),
        }
    } else {
        Value::Null
    };
    let s = |k: &str| ask[k].as_str().unwrap_or("");
    let id = me.person.id.as_str();
    let done = |r: Result<(), No>| r.map_or_else(refused, |_| Answer::none());
    let code = |r: Result<String, No>| r.map_or_else(refused, |c| Answer::json(json!({ "code": c })));
    Some(match (method, parts) {
        (Method::Get, ["account"]) => match people.devices(id) {
            Ok((browsers, tokens)) => Answer::json(json!({
                "name": me.person.name, "admin": me.person.admin, "password": me.person.password.is_some(), "oidc": me.person.oidc.is_some(),
                "browsers": browsers.iter().map(|b| json!({ "id": b.id, "agent": b.agent, "made": b.made, "seen": b.seen, "here": b.id == *here })).collect::<Vec<_>>(),
                "tokens": tokens.iter().map(|t| json!({ "id": t.id, "name": t.name, "desktop": t.desktop, "made": t.made, "seen": t.seen })).collect::<Vec<_>>(),
            }))
            .with("Cache-Control", "no-store"),
            Err(no) => refused(no),
        },
        (Method::Put, ["account", "password"]) if !hako.passwords => Answer::text(403, "Passwords are off on this server."),
        (Method::Delete, ["account", "oidc"]) if !hako.passwords => Answer::text(400, "Passwords are off on this server, so this is the only way in."),
        (Method::Delete, ["account", "oidc"]) => done(people.disconnect(id)),
        (Method::Put, ["account", "password"]) => {
            let from = from(hako, request);
            done(people.new_password(me, s("old"), s("new"), &from))
        }
        (Method::Post, ["account", "tokens"]) => people.token(id, s("name"), false).map_or_else(refused, |t| Answer::json(json!({ "token": t }))),
        // Allow was pressed for the desktop app on this computer
        (Method::Post, ["account", "apps"]) => {
            let (challenge, name) = (s("challenge"), s("name").trim());
            if challenge.len() != 43 || name.is_empty() {
                return Some(Answer::text(400, "missing challenge or name"));
            }
            let secret = people::random(32);
            let mut apps = hako.apps.lock().unwrap_or_else(|p| p.into_inner());
            apps.retain(|a| a.since.elapsed() < Duration::from_secs(120));
            if apps.len() >= 100 {
                apps.remove(0);
            }
            apps.push(Asking { code: people::sha(&secret), challenge: challenge.into(), person: id.into(), name: name.into(), since: Instant::now() });
            Answer::json(json!({ "code": secret })).with("Cache-Control", "no-store")
        }
        (Method::Delete, ["account", "devices", which]) => done(people.drop_device(id, which)),
        // who may open this library, and whose this person may open
        (Method::Get, ["account", "shares"]) => match people.shares(id) {
            Ok((to, from)) => {
                let list = |l: Vec<people::Shared>| l.into_iter().map(|s| json!({ "id": s.id, "name": s.name, "edit": s.edit })).collect::<Vec<_>>();
                Answer::json(json!({ "to": list(to), "from": list(from) })).with("Cache-Control", "no-store")
            }
            Err(no) => refused(no),
        },
        (Method::Post, ["account", "shares"]) => done(people.share(id, s("name"), ask["edit"] == true)),
        (Method::Delete, ["account", "shares", "to", who]) => done(people.unshare(id, who)),
        (Method::Delete, ["account", "shares", "from", who]) => done(people.unshare(who, id)),
        (Method::Get, ["people"]) => match people.all() {
            Ok(all) => Answer::json(json!(all
                .iter()
                .map(|(p, invited)| json!({ "id": p.id, "name": p.name, "admin": p.admin, "first": p.first, "made": p.made, "ready": p.password.is_some() || p.oidc.is_some(), "invited": invited }))
                .collect::<Vec<_>>()))
            .with("Cache-Control", "no-store"),
            Err(no) => refused(no),
        },
        (Method::Post, ["people"]) => people.add(s("name"), ask["admin"] == true).map_or_else(refused, |(id, code)| Answer::json(json!({ "id": id, "code": code }))),
        (Method::Post, ["people", who, "invite"]) => code(people.invite(who)),
        (Method::Put, ["people", who]) => match ask["admin"].as_bool() {
            Some(admin) => done(people.set_admin(who, admin)),
            None => Answer::text(400, "missing admin: true or false"),
        },
        (Method::Delete, ["people", who]) => {
            let _one = hako.saving.lock().unwrap_or_else(|p| p.into_inner());
            done(people.remove(id, who))
        }
        _ => Answer::text(404, "no such API"),
    })
}

/// How the names of the photos in a history start (ui/copy.js).
const HISTORY: &str = "history-";
/// What a passport tells about a title. Nothing else leaves the server without signing in: no prices, people, dates,
/// notes, history or place.
const TOLD: [&str; 33] = [
    "title", "platform", "manufacturer", "model", "edition", "region", "condition", "completeness", "rarity", "parts", "sleeve", "grade", "year", "developer", "publisher", "genre",
    "author", "artist", "director", "studio", "series", "number", "season", "kind", "format", "size", "discs", "label", "catno", "country", "language", "storage", "modded",
];

/// A title's passport, for anybody who has its code: `passport/<code>`, and its pictures at `passport/<code>/<name>`.
fn passport(hako: &Hakobune, code: &str, picture: Option<&str>) -> Answer {
    let none = || Answer::text(404, "There's no passport here (any more).").with("Cache-Control", "no-store");
    let (person, tab, data) = match hako.store.passport(code) {
        Ok(Some(p)) => p,
        Ok(None) => return none(),
        Err(e) => return Answer::text(500, e),
    };
    let item: Value = serde_json::from_str(&data).unwrap_or(Value::Null);
    let private = |n: &str| n.to_ascii_lowercase().starts_with(HISTORY) || item["photoKinds"][n] == "Serial number";
    let photos = item["photos"].as_array().into_iter().flatten().filter_map(Value::as_str);
    let pictures: Vec<&str> = item["cover"].as_str().into_iter().chain(photos).filter(|n| !private(n)).collect();
    if let Some(name) = picture {
        if !pictures.contains(&name) {
            return none();
        }
        return match hako.people.by_id(&person) {
            // not kept by the browser: when the passport is turned off, so are its pictures
            Ok(Some(p)) => Answer { headers: Vec::new(), ..file(core::cover_path(&p.dir(&hako.dir), name), name) }.with("Cache-Control", "no-store").with("Content-Security-Policy", "default-src 'none'; sandbox"),
            Ok(None) => none(),
            Err(no) => refused(no),
        };
    }
    let told: serde_json::Map<String, Value> = TOLD.iter().filter_map(|k| item.get(*k).map(|v| (k.to_string(), v.clone()))).collect();
    Answer::json(json!({ "tab": tab, "item": told, "pictures": pictures })).with("Cache-Control", "no-store")
}

/// A library and what it's looked up with. `dir` and `whose` are the signed-in person's own folder and id, or those of `owner`,
/// who shares it.
#[allow(clippy::too_many_arguments)]
fn library(hako: &Hakobune, request: &mut Request, method: &Method, parts: &[&str], url: &str, (dir, whose): (&Path, &str), me: &Login, owner: Option<&str>) -> Answer {
    let who = if owner.is_some() { Reader::Guest } else { Reader::Owner };
    // the photos in a history are its owner's alone, like the history
    if owner.is_some() && matches!(parts, ["covers", name] | ["covers", "small", name] if name.to_ascii_lowercase().starts_with(HISTORY)) {
        return Answer::text(404, "not found");
    }
    let seen_by = |names: Vec<String>| names.into_iter().filter(|n| owner.is_none() || !n.to_ascii_lowercase().starts_with(HISTORY)).collect::<Vec<_>>();
    match (method, parts) {
        (Method::Get, ["library"]) => match hako.store.library(whose, dir, who) {
            Ok(None) => Answer::none(),
            Ok(Some(l)) => told(&l),
            Err(e) => Answer::text(500, e),
        },
        (Method::Get, ["library", "seen"]) => match hako.store.seen(whose, dir) {
            Ok(None) => Answer::none(),
            Ok(Some(seen)) => Answer::json(json!({ "seen": format!("{seen:016x}") })),
            Err(e) => Answer::text(500, e),
        },
        // what changed since the version the asker has, or everything when that one isn't known any more
        (Method::Get, ["library", "changes"]) => match hako.store.news(whose, dir, query(url, "since").and_then(|s| u64::from_str_radix(&s, 16).ok()), who) {
            Ok(None) => Answer::none(),
            Ok(Some(n)) => new_to(&n),
            Err(e) => Answer::text(500, e),
        },
        (Method::Put | Method::Patch, ["library"]) => save_library(hako, request, (dir, whose), me, owner),
        (Method::Get, ["covers"]) => Answer::json(json!(seen_by(core::covers(dir)))),
        (Method::Get, ["covers", "small"]) => Answer::json(json!(seen_by(core::small_covers(dir)))),
        (Method::Get, ["covers", "small", name]) => file(core::small_path(dir, name), name),
        (Method::Put, ["covers", "small", name]) => match body(request, MAX_FILE) {
            Ok(b) => core::put_small(dir, name, &b).map_or_else(failed, |_| Answer::none()),
            Err(a) => a,
        },
        (Method::Get, ["covers", name]) => file(core::cover_path(dir, name), name),
        (Method::Put, ["covers", name]) => match body(request, MAX_FILE) {
            Ok(b) => core::put_cover(dir, name, &b).map_or_else(failed, |_| Answer::none()),
            Err(a) => a,
        },
        (Method::Delete, ["covers", name]) => core::del_cover(dir, name).map_or_else(failed, |_| Answer::none()),
        (Method::Get, ["search"]) => {
            let (site, q) = (query(url, "site").unwrap_or_default(), query(url, "q").unwrap_or_default());
            core::search_url(&site, &q).map_or_else(failed, |u| Answer::json(json!({ "url": u })))
        }
        (Method::Get, ["fetch", "image"]) => match core::fetch_image(&query(url, "url").unwrap_or_default()) {
            Ok(b) => Answer::bytes("application/octet-stream", b),
            Err(e) => Answer::text(502, e),
        },
        (Method::Post, ["fetch", "text"]) => {
            let ask = match body(request, 1_000_000).map(|b| serde_json::from_slice::<serde_json::Value>(&b)) {
                Ok(Ok(v)) => v,
                Ok(Err(e)) => return Answer::text(400, e.to_string()),
                Err(a) => return a,
            };
            let s = |k: &str| ask.get(k).and_then(|v| v.as_str()).map(str::to_string);
            match core::fetch_text(&s("url").unwrap_or_default(), s("auth").as_deref(), s("body").as_deref()) {
                Ok(t) => Answer::new(200, "text/plain; charset=utf-8", t),
                Err(e) => Answer::text(502, e),
            }
        }
        (Method::Post, ["import"]) => match body(request, MAX_IMPORT) {
            Ok(b) => core::imports::open_import(&b).map_or_else(|e| Answer::text(400, e), |t| Answer::new(200, "application/json", t)),
            Err(a) => a,
        },
        (Method::Get, ["games", "status"]) => Answer::new(200, "application/json", gamesdb::status(&hako.dir, &hako.games).to_string()),
        (Method::Post, ["games", "fetch"]) => {
            let date = query(url, "date").unwrap_or_default();
            if hako.games.start() {
                let (dir, games) = (hako.dir.clone(), Arc::clone(&hako.games));
                thread::spawn(move || {
                    let result = gamesdb::refresh(&dir, &games, &date);
                    games.finish(result);
                });
            }
            Answer::none()
        }
        (Method::Get, ["games", "platform"]) => {
            gamesdb::platform(&hako.dir, &query(url, "name").unwrap_or_default()).map_or_else(failed, |t| Answer::new(200, "application/json", t))
        }
        _ => Answer::text(404, "no such API"),
    }
}

/// Saves the library. The page sends the fingerprint of what it last read or wrote as X-Hakobune-Seen. When it
/// changed since (another device), nothing is saved: the answer is 409 with the
/// library as it is now, for the page to combine with its own and send again (X-Hakobune-Merge: 1 says it can; a page from
/// before 0.2.0 gets a sentence to show). With PATCH only what changed is sent, and a 409 holds only what changed here
/// since; 422 asks for the whole library instead. X-Hakobune-Keep: 1 keeps the version this save replaces in Backups, for when both
/// sides had changed the same thing; the answer names it.
fn save_library(hako: &Hakobune, request: &mut Request, (dir, whose): (&Path, &str), me: &Login, owner: Option<&str>) -> Answer {
    let who = if owner.is_some() { Reader::Guest } else { Reader::Owner };
    let seen = header(request, "X-Hakobune-Seen").and_then(|s| u64::from_str_radix(s.trim(), 16).ok());
    let date = header(request, "X-Hakobune-Date").unwrap_or("").to_string();
    let merges = header(request, "X-Hakobune-Merge") == Some("1");
    let keep = header(request, "X-Hakobune-Keep") == Some("1");
    let bytes = match body(request, MAX_LIBRARY) {
        Ok(b) => b,
        Err(a) => return a,
    };
    let part = request.method() == &Method::Patch;
    let text = match String::from_utf8(bytes) {
        Ok(t) if store::is_library(&t) => t,
        _ => return Answer::text(400, "that isn't a library"),
    };
    let _one = hako.saving.lock().unwrap_or_else(|p| p.into_inner());
    // removed while this was on its way: nothing is written into a folder that was just set aside
    if !matches!(login(hako, request), Ok(Some(l)) if l.person.id == me.person.id) {
        return Answer::text(401, "Sign in first.");
    }
    if let Some(owner) = owner {
        match hako.people.shared(owner, &me.person.id) {
            Ok(Some((_, true))) => {}
            Ok(Some(_)) => return only_looking(),
            Ok(None) => return not_shared(),
            Err(no) => return refused(no),
        }
    }
    match hako.store.save(whose, dir, seen, if part { New::Changes(&text) } else { New::Whole(&text) }, &date, keep, who) {
        Ok(Saved::Done { seen, other }) => Answer::json(json!({ "other": other, "seen": format!("{seen:016x}") })),
        Ok(Saved::Unfit) => Answer::text(422, "These changes are for another version of the library. Send the whole one."),
        Ok(Saved::Stale(n)) if part => Answer { status: 409, ..new_to(&n) },
        Ok(Saved::Stale(_)) if merges => match hako.store.library(whose, dir, who) {
            Ok(Some(l)) => Answer { status: 409, ..told(&l) },
            Ok(None) => Answer::text(500, "the library disappeared while it was being saved"),
            Err(e) => Answer::text(500, e),
        },
        Ok(Saved::Stale(_)) => Answer::text(409, "The library was changed on another device since this page opened it. Reload the page, then make the change again."),
        Err(e) => Answer::text(500, e),
    }
}

/// What a device doesn't have yet: {changes, seen}, or the whole library.
fn new_to(n: &News) -> Answer {
    match n {
        // made here, so it's put in as it is
        News::Changes { text, seen } => Answer::new(200, "application/json", format!("{{\"changes\":{text},\"seen\":\"{seen:016x}\"}}")),
        News::All(l) => told(l),
    }
}

/// A library as the page gets it.
fn told(l: &core::Library) -> Answer {
    Answer::json(json!({ "text": l.text, "note": l.note, "seen": format!("{:016x}", l.seen) }))
}

fn kind_of(name: &str) -> &'static str {
    match name.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "txt" => "text/plain; charset=utf-8",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        _ => "application/octet-stream",
    }
}

/// A cover or small copy. Their names change whenever the picture does, so browsers may keep them for good.
fn file(path: Result<PathBuf, String>, name: &str) -> Answer {
    match path.and_then(|p| std::fs::read(&p).map_err(|e| e.to_string())) {
        Ok(b) => {
            // a picture is shown as a picture only; an SVG can't run anything from here
            let kind = kind_of(name);
            Answer::bytes(if kind.starts_with("image/") { kind } else { "application/octet-stream" }, b)
                .with("Cache-Control", "private, max-age=31536000, immutable")
                .with("Vary", "Cookie, Authorization")
                .with("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
        }
        Err(e) => failed(e),
    }
}

/// A file of the interface, ready to send: made on its first visit and kept, as it never changes while the server runs.
struct Page {
    body: Cow<'static, [u8]>,
    small: Option<Vec<u8>>,
    tag: String,
}

impl Page {
    /// index.html is told it runs on a server, and which version it is; both pages where the source code is.
    fn made(name: &str, bytes: &'static [u8]) -> Page {
        let source = format!("<head>\n<meta name=\"hakobune-source\" content=\"{}\">", SOURCE.replace('&', "&amp;"));
        let body = if name == "passport.html" {
            Cow::Owned(String::from_utf8_lossy(bytes).replacen("<head>", &source, 1).into_bytes())
        } else if name == "index.html" {
            let html = String::from_utf8_lossy(bytes).replacen("<head>", &format!("{source}\n<meta name=\"hakobune-server\" content=\"{VERSION}\">\n<link rel=\"icon\" type=\"image/png\" href=\"icon.png\">\n<link rel=\"apple-touch-icon\" href=\"icon.png\">"), 1);
            Cow::Owned(html.into_bytes())
        } else {
            Cow::Borrowed(bytes)
        };
        let small = kind_of(name).starts_with("text/").then(|| gzipped(&body, flate2::Compression::best())).flatten();
        // no-cache: the browser asks every time, and is told "unchanged" by this tag (see packed)
        Page { tag: format!("W/\"{:016x}\"", core::fingerprint(&body)), body, small }
    }
}

/// The interface, built into the program.
static PAGES: LazyLock<HashMap<String, (&'static [u8], OnceLock<Page>)>> = LazyLock::new(|| {
    fn all(d: &'static Dir<'static>, into: &mut HashMap<String, (&'static [u8], OnceLock<Page>)>) {
        for f in d.files() {
            into.insert(f.path().to_string_lossy().replace('\\', "/"), (f.contents(), OnceLock::new()));
        }
        d.dirs().for_each(|d| all(d, into));
    }
    let mut found = HashMap::new();
    all(&UI, &mut found);
    found
});

fn page(path: &str) -> Answer {
    let rel = path.trim_start_matches('/');
    let rel = if rel.is_empty() { "index.html" } else { rel };
    if rel.split('/').any(|p| p.is_empty() || p == ".." || p.starts_with('.')) {
        return Answer::text(404, "not found");
    }
    // browsers also ask for /favicon.ico by themselves; they go by the type, not the name
    if rel == "icon.png" || rel == "favicon.ico" {
        return Answer::bytes("image/png", ICON.to_vec()).with("Cache-Control", "public, max-age=86400");
    }
    let Some((bytes, ready)) = PAGES.get(rel) else {
        return Answer::text(404, "not found");
    };
    let p = ready.get_or_init(|| Page::made(rel, bytes));
    let a = Answer { body: Cow::Borrowed(&p.body), small: p.small.as_deref(), ..Answer::bytes(kind_of(rel), Vec::new()) };
    // the desktop app's rules (tauri.conf.json), with the API next to the page in place of the app's own channels
    a.with("Cache-Control", "no-cache").with("ETag", &p.tag).with(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; \
         connect-src 'self' https://api.frankfurter.dev; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_source_code_is_a_web_address() {
        let ours = source(None);
        assert_eq!(source(Some(" https://example.com/mine ".into())), "https://example.com/mine");
        for bad in ["", "javascript:alert(1)", "https://example.com/\"><script>", "example.com"] {
            assert_eq!(source(Some(bad.into())), ours, "{bad}");
        }
    }

    #[test]
    fn only_known_names_are_answered() {
        let h = ["hakobune.example.com".to_string()];
        for ok in ["192.168.1.10:8550", "127.0.0.1", "localhost:8550", "[::1]:8550", "hakobune.example.com", "HAKOBUNE.example.com:443"] {
            assert!(host_allowed(&h, Some(ok)), "{ok}");
        }
        for bad in ["evil.example", "evil.example:8550", "192.168.1.10.evil.example", ""] {
            assert!(!host_allowed(&h, Some(bad)), "{bad}");
        }
        assert!(!host_allowed(&h, None));
    }

    #[test]
    fn query_values_are_decoded() {
        assert_eq!(query("/x?site=hltb&q=Final+Fantasy%20VII", "q").as_deref(), Some("Final Fantasy VII"));
        assert_eq!(query("/x?url=https%3A%2F%2Fa.b%2Fc", "url").as_deref(), Some("https://a.b/c"));
        assert_eq!(query("/x?a=1", "b"), None);
        assert_eq!(decode("100%"), "100%");
        assert_eq!(decode("%zz"), "%zz");
    }

    #[test]
    fn page_files_are_compressed_and_not_sent_twice() {
        let whole = page("/app.js").body;
        let a = packed(page("/app.js"), Some("br, gzip"), None);
        let mut back = Vec::new();
        flate2::read::GzDecoder::new(&a.body[..]).read_to_end(&mut back).unwrap();
        assert!(back == whole && a.body.len() * 2 < whole.len());
        assert!(packed(page("/app.js"), None, None).body == whole);
        let tag = a.headers.iter().find(|h| h.0 == "ETag").unwrap().1.clone();
        let again = packed(page("/app.js"), Some("gzip"), Some(&tag));
        assert_eq!((again.status, again.body.len()), (304, 0));
        assert_eq!(packed(page("/app.js"), None, Some("\"old\"")).status, 200);
    }

    #[test]
    fn the_page_is_served_and_told_it_runs_on_a_server() {
        let a = page("/");
        assert_eq!(a.status, 200);
        assert!(String::from_utf8_lossy(&a.body).contains("<meta name=\"hakobune-server\""));
        assert_eq!(page("/app.js").kind, "text/javascript; charset=utf-8");
        for bad in ["/../Cargo.toml", "/.git/config", "/nope.js", "//etc/passwd"] {
            assert_eq!(page(bad).status, 404, "{bad}");
        }
    }
}
