//! The server's database: hakobune.db in the data folder, readable by the server only. It holds the accounts (people.rs) and
//! everybody's library, a row for each title. Covers and Backups stay files. All SQL is in this file.
//!
//! A library comes in and goes out as the text the desktop app's library.json has. A library.json in somebody's folder (from
//! before the database, or copied there from the desktop app) is taken in when they have no library here yet, and kept in
//! Backups. An accounts.json from before is taken in as well, and leaves a note behind: a server from before the database
//! would otherwise find no accounts and offer the first one to whoever comes.
//!
//! The journal is SQLite's plain one, not WAL: that needs memory shared between programs, which a folder on another computer
//! doesn't have, and it leaves the newest changes outside hakobune.db.

use crate::people::{Book, Invite, Person, Session, Share, Token};
use hakobune_core as core;
use rusqlite::{params, Connection, OptionalExtension, Transaction, TransactionBehavior};
use serde::de::{Deserializer, Error as _, MapAccess, Visitor};
use serde_json::value::RawValue;
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
    time::Duration,
};

const FILE: &str = "hakobune.db";
const BEFORE: &str = "accounts.json";
const VERSION: i64 = 1;
/// What accounts.json says once the accounts are in the database. Older servers refuse it as "from a newer version".
const NOTE: &str = "{\"version\":2,\"people\":[],\"note\":\"The accounts are in hakobune.db since Hakobune 0.21.0.\"}\n";

const TABLES: &str = "
CREATE TABLE people (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, admin INTEGER NOT NULL, first INTEGER NOT NULL,
  password TEXT, issuer TEXT, subject TEXT, made INTEGER NOT NULL);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, hash TEXT NOT NULL, person TEXT NOT NULL, agent TEXT NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL);
CREATE TABLE tokens (
  id TEXT PRIMARY KEY, hash TEXT NOT NULL, person TEXT NOT NULL, name TEXT NOT NULL, desktop INTEGER NOT NULL,
  made INTEGER NOT NULL, seen INTEGER NOT NULL);
CREATE TABLE invites (hash TEXT PRIMARY KEY, person TEXT NOT NULL, until INTEGER NOT NULL);
CREATE TABLE shares (owner TEXT NOT NULL, person TEXT NOT NULL, edit INTEGER NOT NULL, PRIMARY KEY (owner, person));
-- whose, the text's fingerprint, and why an earlier version was opened, if one was
CREATE TABLE libraries (person TEXT PRIMARY KEY, seen TEXT NOT NULL, note TEXT NOT NULL);
-- the library's top level in its order: games, movies, version, ... A part with rows in items has its ids, in order, as value
CREATE TABLE parts (
  person TEXT NOT NULL, name TEXT NOT NULL, place INTEGER NOT NULL, listed INTEGER NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY (person, name));
CREATE TABLE items (
  person TEXT NOT NULL, part TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (person, part, id));
";

/// A change that is under way.
pub type Change<'a> = Transaction<'a>;

pub struct Store {
    data: PathBuf,
    db: Mutex<Connection>,
}

/// What a save did.
#[derive(Debug, PartialEq)]
pub enum Saved {
    /// the new fingerprint, and the name of the replaced version when it was kept
    Done { seen: u64, other: String },
    /// it changed since: this is the library as it is now
    Stale(core::Library),
}

fn hold(db: &Mutex<Connection>) -> MutexGuard<'_, Connection> {
    // a change that broke off was rolled back, so the database is as good as before
    db.lock().unwrap_or_else(|p| p.into_inner())
}

fn sql(e: rusqlite::Error) -> String {
    format!("{FILE}: {e}")
}

/// A change is whole or not at all, and nobody else (`hakobune-server reset-password`) writes in between.
fn begin(db: &mut Connection) -> Result<Transaction<'_>, String> {
    db.transaction_with_behavior(TransactionBehavior::Immediate).map_err(sql)
}

impl Store {
    pub fn open(data: &Path) -> Result<Store, String> {
        let path = data.join(FILE);
        crate::people::private(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        // `hakobune-server reset-password` run as root mustn't leave a file the server can't use; SQLite gives its journal the
        // same owner
        #[cfg(unix)]
        if let (Ok(folder), Ok(file)) = (fs::metadata(data), fs::metadata(&path)) {
            use std::os::unix::fs::{chown, MetadataExt};
            if folder.uid() != file.uid() {
                let _ = chown(&path, Some(folder.uid()), Some(folder.gid()));
            }
        }
        let mut db = Connection::open(&path).map_err(sql)?;
        db.busy_timeout(Duration::from_secs(10)).map_err(sql)?;
        db.pragma_update(None, "synchronous", "FULL").map_err(sql)?;
        let tx = begin(&mut db)?;
        match tx.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).map_err(sql)? {
            0 => {
                tx.execute_batch(TABLES).map_err(sql)?;
                tx.pragma_update(None, "user_version", VERSION).map_err(sql)?;
            }
            VERSION => {}
            _ => return Err(format!("{FILE} comes from a newer version")),
        }
        let store = |db| Store { data: data.into(), db: Mutex::new(db) };
        if !read_book(&tx)?.people.is_empty() {
            tx.commit().map_err(sql)?;
            let store = store(db);
            store.leave_note()?;
            return Ok(store);
        }
        let before = match fs::read(data.join(BEFORE)) {
            Ok(b) => b,
            Err(e) if e.kind() == ErrorKind::NotFound => {
                tx.commit().map_err(sql)?;
                return Ok(store(db));
            }
            Err(e) => return Err(format!("{BEFORE}: {e}")),
        };
        // never "no accounts yet" when there were some: that would offer the library to whoever comes first
        let version = serde_json::from_slice::<serde_json::Value>(&before).map_err(|e| format!("{BEFORE} is damaged: {e}"))?["version"].as_u64();
        if version == Some(2) {
            return Err(format!("{FILE} has no accounts, but {BEFORE} says there were some. Put {FILE} back from a backup, or empty the data folder to start anew"));
        }
        let book: Book = serde_json::from_slice(&before).map_err(|e| format!("{BEFORE} is damaged: {e}"))?;
        if version != Some(1) {
            return Err(format!("{BEFORE} comes from a newer version"));
        }
        if book.people.is_empty() {
            return Err(format!("{BEFORE} holds no accounts"));
        }
        write_book(&tx, &Book::default(), &book)?;
        if read_book(&tx)? != book {
            return Err(format!("the accounts in {BEFORE} didn't arrive in {FILE} as they were; nothing was changed"));
        }
        tx.commit().map_err(sql)?;
        let store = store(db);
        store.leave_note()?;
        Ok(store)
    }

    /// Puts the note in the place of accounts.json, where it isn't yet.
    fn leave_note(&self) -> Result<(), String> {
        let path = self.data.join(BEFORE);
        if fs::read(&path).is_ok_and(|b| b == NOTE.as_bytes()) {
            return Ok(());
        }
        let _ = fs::remove_file(self.data.join("accounts.lock"));
        let tmp = self.data.join("accounts.json.tmp");
        fs::write(&tmp, NOTE).and_then(|_| fs::rename(&tmp, &path)).map_err(|e| format!("{BEFORE}: {e}"))
    }

    /* ---------- accounts ---------- */

    /// A number that changes when another program changed the database.
    pub fn stamp(&self) -> Result<i64, String> {
        hold(&self.db).query_row("PRAGMA data_version", [], |r| r.get(0)).map_err(sql)
    }

    pub fn book(&self) -> Result<Book, String> {
        read_book(&hold(&self.db))
    }

    /// Changes the accounts: `f` gets them as they are now. An error from it, or a problem with saving, changes nothing.
    pub fn change<T, E>(&self, broken: impl Fn(String) -> E, f: impl FnOnce(&mut Book, &Transaction) -> Result<T, E>) -> Result<(T, Book), E> {
        let mut db = hold(&self.db);
        let tx = begin(&mut db).map_err(&broken)?;
        let was = read_book(&tx).map_err(&broken)?;
        let mut book = was.clone();
        let out = f(&mut book, &tx)?;
        write_book(&tx, &was, &book).and_then(|_| tx.commit().map_err(sql)).map_err(&broken)?;
        // from the first account on; when it can't be written now, the next start does it
        if was.people.is_empty() && !book.people.is_empty() {
            if let Err(e) = self.leave_note() {
                eprintln!("The server's accounts: {e}");
            }
        }
        Ok((out, book))
    }

    /* ---------- libraries ---------- */

    /// The library's fingerprint; None when there is no library yet.
    pub fn seen(&self, person: &str, dir: &Path) -> Result<Option<u64>, String> {
        let mut db = hold(&self.db);
        take_in(&mut db, person, dir)?;
        seen(&db, person)
    }

    pub fn library(&self, person: &str, dir: &Path) -> Result<Option<core::Library>, String> {
        let mut db = hold(&self.db);
        take_in(&mut db, person, dir)?;
        let tx = db.transaction().map_err(sql)?;
        read(&tx, person)
    }

    /// Saves a library when it's still the one `was` stands for (or there is none). Only what changed is written. The first
    /// save of a day keeps the version before in Backups; `keep` keeps it there in any case, and its name is returned.
    pub fn save(&self, person: &str, dir: &Path, was: Option<u64>, text: &str, date: &str, keep: bool) -> Result<Saved, String> {
        let new = Parts::of(text)?;
        let mut db = hold(&self.db);
        take_in(&mut db, person, dir)?;
        let tx = begin(&mut db)?;
        let now = seen(&tx, person)?;
        let mut other = String::new();
        if now.is_some() {
            if now != was {
                return read(&tx, person)?.map(Saved::Stale).ok_or_else(|| "the library disappeared while it was being saved".into());
            }
            let before = || read(&tx, person).map(|l| l.unwrap().text.into_bytes());
            if keep {
                other = core::set_aside(dir, "library-other", &before()?)?;
            }
            core::keep_day(dir, date, before)?;
        }
        let seen = write(&tx, person, &new, "")?;
        tx.commit().map_err(sql)?;
        Ok(Saved::Done { seen, other })
    }

    /// Puts another library in the place of somebody's, for `hakobune-server import`. The one before is kept in Backups.
    pub fn replace(&self, person: &str, dir: &Path, text: &str) -> Result<String, String> {
        let now = self.seen(person, dir)?;
        match self.save(person, dir, now, text, "", true)? {
            Saved::Done { other, .. } => Ok(other),
            Saved::Stale(_) => Err("somebody saved this library at the same moment. Try again".into()),
        }
    }
}

/// A JSON object, as every library is.
pub fn is_library(text: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(text).is_ok_and(|v| v.is_object())
}

/// Takes somebody's library out of the database, as text, when their account goes.
pub fn take_out(tx: &Transaction, person: &str) -> Result<Option<String>, String> {
    let text = read(tx, person)?.map(|l| l.text);
    for table in ["items", "parts", "libraries"] {
        tx.execute(&format!("DELETE FROM {table} WHERE person = ?1"), [person]).map_err(sql)?;
    }
    Ok(text)
}

/// A library.json in their folder becomes their library, when they have none here yet. The file is kept in Backups.
fn take_in(db: &mut Connection, person: &str, dir: &Path) -> Result<(), String> {
    if seen(db, person)?.is_some() || !dir.join("library.json").exists() {
        return Ok(());
    }
    let Some(l) = core::read_library(dir)? else { return Ok(()) };
    let parts = Parts::of(&l.text)?;
    let tx = begin(db)?;
    write(&tx, person, &parts, &l.note)?;
    let kept = core::set_aside(dir, "library-before-database", l.text.as_bytes())?;
    tx.commit().map_err(sql)?;
    for old in ["library.json", "library.json.bak"] {
        let _ = fs::remove_file(dir.join(old));
    }
    eprintln!("A library.json moved into {FILE}. It's kept as {}", dir.join(kept).display());
    Ok(())
}

fn seen(db: &Connection, person: &str) -> Result<Option<u64>, String> {
    let s: Option<String> = db.query_row("SELECT seen FROM libraries WHERE person = ?1", [person], |r| r.get(0)).optional().map_err(sql)?;
    s.map(|s| u64::from_str_radix(&s, 16).map_err(|e| format!("{FILE}: {e}"))).transpose()
}

fn read(db: &Connection, person: &str) -> Result<Option<core::Library>, String> {
    let note: Option<String> = db.query_row("SELECT note FROM libraries WHERE person = ?1", [person], |r| r.get(0)).optional().map_err(sql)?;
    let (Some(note), Some(seen)) = (note, seen(db, person)?) else { return Ok(None) };
    let mut items = rows(db, person)?;
    let mut parts = db.prepare_cached("SELECT name, listed, value FROM parts WHERE person = ?1 ORDER BY place").map_err(sql)?;
    let parts = parts.query_map([person], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).and_then(Iterator::collect::<rusqlite::Result<Vec<(String, bool, String)>>>).map_err(sql)?;
    let mut all = Parts(Vec::new());
    for (name, listed, value) in parts {
        let part = if listed {
            let ids: Vec<String> = serde_json::from_str(&value).map_err(|e| format!("{FILE}: {name}: {e}"))?;
            let mut list = Vec::with_capacity(ids.len());
            for id in ids {
                let key = (name.clone(), id);
                let data = items.remove(&key).ok_or_else(|| format!("{FILE}: {name}: {} is missing", key.1))?;
                list.push((key.1, data));
            }
            Part::List(list)
        } else {
            Part::Value(value)
        };
        all.0.push((name, part));
    }
    Ok(Some(core::Library { text: all.text(), note, seen }))
}

fn rows(db: &Connection, person: &str) -> Result<HashMap<(String, String), String>, String> {
    let mut q = db.prepare_cached("SELECT part, id, data FROM items WHERE person = ?1").map_err(sql)?;
    let all = q.query_map([person], |r| Ok(((r.get(0)?, r.get(1)?), r.get(2)?))).and_then(Iterator::collect);
    all.map_err(sql)
}

/// Writes what differs from the rows that are there.
fn write(tx: &Transaction, person: &str, new: &Parts, note: &str) -> Result<u64, String> {
    let mut old = rows(tx, person)?;
    let mut run = || -> rusqlite::Result<u64> {
        let mut put = tx.prepare_cached("INSERT OR REPLACE INTO items (person, part, id, data) VALUES (?1, ?2, ?3, ?4)")?;
        let mut part = tx.prepare_cached("INSERT INTO parts (person, name, place, listed, value) VALUES (?1, ?2, ?3, ?4, ?5)")?;
        tx.execute("DELETE FROM parts WHERE person = ?1", [person])?;
        for (place, (name, what)) in new.0.iter().enumerate() {
            match what {
                Part::Value(v) => part.execute(params![person, name, place as i64, false, v])?,
                Part::List(list) => {
                    for (id, data) in list {
                        if old.remove(&(name.clone(), id.clone())).as_ref() != Some(data) {
                            put.execute(params![person, name, id, data])?;
                        }
                    }
                    let ids = serde_json::json!(list.iter().map(|(id, _)| id).collect::<Vec<_>>()).to_string();
                    part.execute(params![person, name, place as i64, true, ids])?
                }
            };
        }
        let mut gone = tx.prepare_cached("DELETE FROM items WHERE person = ?1 AND part = ?2 AND id = ?3")?;
        for (name, id) in old.keys() {
            gone.execute(params![person, name, id])?;
        }
        let seen = core::fingerprint(new.text().as_bytes());
        tx.execute("INSERT OR REPLACE INTO libraries (person, seen, note) VALUES (?1, ?2, ?3)", params![person, format!("{seen:016x}"), note])?;
        Ok(seen)
    };
    run().map_err(sql)
}

/* ---------- a library's text and its parts ---------- */

enum Part {
    /// titles or collections: id and JSON
    List(Vec<(String, String)>),
    Value(String),
}

/// A library's top level, in its order. Titles keep their exact JSON, without the spaces between.
struct Parts(Vec<(String, Part)>);

impl Parts {
    fn of(text: &str) -> Result<Parts, String> {
        let no = |e: serde_json::Error| format!("that isn't a library: {e}");
        let mut from = serde_json::Deserializer::from_str(text);
        let top = from.deserialize_map(Top).map_err(no)?;
        from.end().map_err(no)?;
        let mut all: Vec<(String, Part)> = Vec::new();
        for (name, raw) in top {
            let part = match serde_json::from_str::<Vec<&RawValue>>(raw.get()) {
                Ok(list) if list.iter().all(|i| i.get().starts_with('{')) => Part::List(named(&list)),
                _ => Part::Value(tight(raw.get())),
            };
            // a name that is there twice: the last one counts, as everywhere in JSON
            match all.iter_mut().find(|(n, _)| *n == name) {
                Some(p) => p.1 = part,
                None => all.push((name, part)),
            }
        }
        Ok(Parts(all))
    }

    fn text(&self) -> String {
        let mut out = String::from("{");
        for (n, (name, part)) in self.0.iter().enumerate() {
            if n > 0 {
                out.push(',');
            }
            out += &serde_json::Value::from(name.as_str()).to_string();
            out.push(':');
            match part {
                Part::Value(v) => out += v,
                Part::List(list) => {
                    out.push('[');
                    for (n, (_, data)) in list.iter().enumerate() {
                        if n > 0 {
                            out.push(',');
                        }
                        out += data;
                    }
                    out.push(']');
                }
            }
        }
        out.push('}');
        out
    }
}

/// Each title's own id, or a made-up one (#4) where it has none or somebody else has it already.
fn named(list: &[&RawValue]) -> Vec<(String, String)> {
    #[derive(serde::Deserialize)]
    struct Id {
        id: Option<serde_json::Value>,
    }
    let own: Vec<Option<String>> = list.iter().map(|i| serde_json::from_str::<Id>(i.get()).ok()?.id?.as_str().map(str::to_string)).collect();
    let mut taken: HashSet<String> = own.iter().flatten().cloned().collect();
    let mut used = HashSet::new();
    let ids: Vec<String> = own
        .into_iter()
        .enumerate()
        .map(|(n, id)| match id.filter(|id| used.insert(id.clone())) {
            Some(id) => id,
            None => {
                let id = (n..).map(|n| format!("#{n}")).find(|id| !taken.contains(id)).unwrap();
                taken.insert(id.clone());
                id
            }
        })
        .collect();
    ids.into_iter().zip(list.iter().map(|i| tight(i.get()))).collect()
}

/// JSON without the spaces and line breaks between its parts. It was parsed before, so quotes and backslashes are in order.
fn tight(json: &str) -> String {
    let (mut out, mut quoted, mut escaped) = (String::with_capacity(json.len()), false, false);
    for c in json.chars() {
        if quoted {
            out.push(c);
            quoted = escaped || c != '"';
            escaped = c == '\\' && !escaped;
        } else if !matches!(c, ' ' | '\n' | '\r' | '\t') {
            out.push(c);
            quoted = c == '"';
        }
    }
    out
}

/// Reads an object's names and values in their order.
struct Top;
impl<'de> Visitor<'de> for Top {
    type Value = Vec<(String, &'de RawValue)>;
    fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        f.write_str("an object")
    }
    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
        let mut all = Vec::new();
        while let Some(entry) = map.next_entry()? {
            all.push(entry);
            if all.len() > 1000 {
                return Err(A::Error::custom("too many parts"));
            }
        }
        Ok(all)
    }
}

/* ---------- the accounts' tables ---------- */

fn read_book(db: &Connection) -> Result<Book, String> {
    fn all<T>(db: &Connection, q: &str, f: impl FnMut(&rusqlite::Row) -> rusqlite::Result<T>) -> Result<Vec<T>, String> {
        db.prepare_cached(q).and_then(|mut q| q.query_map([], f)?.collect()).map_err(sql)
    }
    Ok(Book {
        people: all(db, "SELECT id, name, admin, first, password, issuer, subject, made FROM people ORDER BY rowid", |r| {
            let (issuer, subject): (Option<String>, Option<String>) = (r.get(5)?, r.get(6)?);
            Ok(Person { id: r.get(0)?, name: r.get(1)?, admin: r.get(2)?, first: r.get(3)?, password: r.get(4)?, oidc: issuer.zip(subject), made: r.get(7)? })
        })?,
        sessions: all(db, "SELECT id, hash, person, agent, made, seen FROM sessions ORDER BY rowid", |r| {
            Ok(Session { id: r.get(0)?, hash: r.get(1)?, person: r.get(2)?, agent: r.get(3)?, made: r.get(4)?, seen: r.get(5)? })
        })?,
        tokens: all(db, "SELECT id, hash, person, name, desktop, made, seen FROM tokens ORDER BY rowid", |r| {
            Ok(Token { id: r.get(0)?, hash: r.get(1)?, person: r.get(2)?, name: r.get(3)?, desktop: r.get(4)?, made: r.get(5)?, seen: r.get(6)? })
        })?,
        invites: all(db, "SELECT hash, person, until FROM invites ORDER BY rowid", |r| Ok(Invite { hash: r.get(0)?, person: r.get(1)?, until: r.get(2)? }))?,
        shares: all(db, "SELECT owner, person, edit FROM shares ORDER BY rowid", |r| Ok(Share { owner: r.get(0)?, person: r.get(1)?, edit: r.get(2)? }))?,
    })
}

/// The accounts are few, so a table with a change in it is written anew.
fn write_book(tx: &Transaction, was: &Book, book: &Book) -> Result<(), String> {
    let run = || -> rusqlite::Result<()> {
        if was.people != book.people {
            tx.execute("DELETE FROM people", [])?;
            for p in &book.people {
                let (issuer, subject) = p.oidc.as_ref().map(|(i, s)| (i, s)).unzip();
                tx.execute("INSERT INTO people (id, name, admin, first, password, issuer, subject, made) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)", params![p.id, p.name, p.admin, p.first, p.password, issuer, subject, p.made])?;
            }
        }
        if was.sessions != book.sessions {
            tx.execute("DELETE FROM sessions", [])?;
            for s in &book.sessions {
                tx.execute("INSERT INTO sessions (id, hash, person, agent, made, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6)", params![s.id, s.hash, s.person, s.agent, s.made, s.seen])?;
            }
        }
        if was.tokens != book.tokens {
            tx.execute("DELETE FROM tokens", [])?;
            for t in &book.tokens {
                tx.execute("INSERT INTO tokens (id, hash, person, name, desktop, made, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)", params![t.id, t.hash, t.person, t.name, t.desktop, t.made, t.seen])?;
            }
        }
        if was.invites != book.invites {
            tx.execute("DELETE FROM invites", [])?;
            for i in &book.invites {
                tx.execute("INSERT INTO invites (hash, person, until) VALUES (?1, ?2, ?3)", params![i.hash, i.person, i.until])?;
            }
        }
        if was.shares != book.shares {
            tx.execute("DELETE FROM shares", [])?;
            for s in &book.shares {
                tx.execute("INSERT INTO shares (owner, person, edit) VALUES (?1, ?2, ?3)", params![s.owner, s.person, s.edit])?;
            }
        }
        Ok(())
    };
    run().map_err(sql)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("hako-store-{name}-{}", crate::people::random(6)));
        fs::create_dir_all(&d).unwrap();
        d
    }
    fn done(s: Saved) -> u64 {
        match s {
            Saved::Done { seen, .. } => seen,
            Saved::Stale(l) => panic!("stale: {}", l.text),
        }
    }
    fn backups(dir: &Path, kind: &str) -> Vec<PathBuf> {
        fs::read_dir(dir.join(core::BACKUPS)).map_or(vec![], |d| d.flatten().map(|f| f.path()).filter(|p| p.file_name().unwrap().to_string_lossy().starts_with(kind)).collect())
    }

    #[test]
    fn a_library_comes_back_as_it_was_without_the_spaces() {
        let text = "{ \"version\" : 2,\n \"games\": [ {\"id\":\"b\", \"title\":\"a \\\" b \\\\\", \"n\": 1.50, \"z\":1, \"a\":2}, {\"id\":\"a\",\"title\":\"箱  舟\\u0041\"}, {\"title\":\"no id\"}, {\"id\":\"a\"}, {\"id\":7}, {\"id\":\"#2\"} ],\n \"movies\": [], \"odd\": [1, {\"x\": 2}], \"lists\": [{\"id\":\"l\"}], \"ui\": {\"b\": [ ], \"a\": null} }";
        let want = "{\"version\":2,\"games\":[{\"id\":\"b\",\"title\":\"a \\\" b \\\\\",\"n\":1.50,\"z\":1,\"a\":2},{\"id\":\"a\",\"title\":\"箱  舟\\u0041\"},{\"title\":\"no id\"},{\"id\":\"a\"},{\"id\":7},{\"id\":\"#2\"}],\"movies\":[],\"odd\":[1,{\"x\":2}],\"lists\":[{\"id\":\"l\"}],\"ui\":{\"b\":[],\"a\":null}}";
        let d = place("same");
        let s = Store::open(&d).unwrap();
        let seen = done(s.save("p", &d, None, text, "", false).unwrap());
        let l = s.library("p", &d).unwrap().unwrap();
        assert_eq!(l.text, want);
        assert!(l.seen == seen && seen == core::fingerprint(want.as_bytes()) && s.seen("p", &d).unwrap() == Some(seen));
        assert_eq!(done(s.save("p", &d, Some(seen), want, "", false).unwrap()), seen, "the same library has the same fingerprint");
        for bad in ["", "[]", "{", "{} x", "\"a\"", "{\"a\":}", "null"] {
            assert!(s.save("p", &d, Some(seen), bad, "", false).is_err(), "{bad}");
        }
        assert_eq!(s.library("p", &d).unwrap().unwrap().text, want);
        assert!(s.library("other", &d.join("other")).unwrap().is_none());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_save_writes_only_what_changed_and_refuses_an_old_version() {
        let d = place("save");
        let s = Store::open(&d).unwrap();
        let lib = |titles: &[(usize, &str)]| format!("{{\"games\":[{}]}}", titles.iter().map(|(i, t)| format!("{{\"id\":\"{i}\",\"title\":\"{t}\"}}")).collect::<Vec<_>>().join(","));
        let one = done(s.save("p", &d, None, &lib(&[(1, "Ico"), (2, "Rez"), (3, "Okami")]), "2026-12-29", false).unwrap());
        assert!(backups(&d, "library-").is_empty(), "nothing was there before");
        let written = || hold(&s.db).total_changes();
        let before = written();
        // one changed, one gone, one new, another order: three items, the part's two writes, the library's one
        let two = done(s.save("p", &d, Some(one), &lib(&[(4, "Journey"), (3, "Okami"), (1, "ICO")]), "2026-12-29", false).unwrap());
        assert!(written() - before <= 7, "{}", written() - before);
        assert_eq!(s.library("p", &d).unwrap().unwrap().text, lib(&[(4, "Journey"), (3, "Okami"), (1, "ICO")]));
        assert_eq!(fs::read_to_string(d.join("Backups/library-2026-12-29.json")).unwrap(), lib(&[(1, "Ico"), (2, "Rez"), (3, "Okami")]));
        for old in [Some(one), None] {
            assert!(matches!(s.save("p", &d, old, "{}", "", false).unwrap(), Saved::Stale(l) if l.seen == two));
        }
        let Saved::Done { other, .. } = s.save("p", &d, Some(two), "{}", "2026-12-29", true).unwrap() else { panic!() };
        assert_eq!(fs::read_to_string(d.join(other)).unwrap(), lib(&[(4, "Journey"), (3, "Okami"), (1, "ICO")]));
        assert_eq!(hold(&s.db).query_row("SELECT count(*) FROM items", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_library_file_is_taken_in_once() {
        let d = place("take");
        fs::write(d.join("library.json"), "{\"games\": [ {\"id\":\"a\"} ]}").unwrap();
        fs::write(d.join("library.json.bak"), "{}").unwrap();
        let s = Store::open(&d).unwrap();
        let seen = s.seen("p", &d).unwrap().unwrap();
        assert!(!d.join("library.json").exists() && !d.join("library.json.bak").exists());
        assert_eq!(fs::read_to_string(&backups(&d, "library-before-database-")[0]).unwrap(), "{\"games\": [ {\"id\":\"a\"} ]}");
        // one that is put there later doesn't replace anything
        fs::write(d.join("library.json"), "{}").unwrap();
        assert!(s.seen("p", &d).unwrap() == Some(seen) && d.join("library.json").exists());
        // a damaged one: the version before it, and a note until the next save
        let q = d.join("people").join("q");
        fs::create_dir_all(&q).unwrap();
        fs::write(q.join("library.json"), "{\"games\":[").unwrap();
        fs::write(q.join("library.json.bak"), "{\"games\":[]}").unwrap();
        let l = s.library("q", &q).unwrap().unwrap();
        assert!(l.text == "{\"games\":[]}" && l.note.contains("damaged") && !backups(&q, "library-damaged-").is_empty());
        s.save("q", &q, Some(l.seen), "{}", "", false).unwrap();
        assert_eq!(s.library("q", &q).unwrap().unwrap().note, "");
        // one that can't be read at all stays where it is, and is never "no library yet"
        let r = d.join("people").join("r");
        fs::create_dir_all(&r).unwrap();
        fs::write(r.join("library.json"), "{").unwrap();
        assert!(s.library("r", &r).is_err() && s.save("r", &r, None, "{}", "", false).is_err() && r.join("library.json").exists());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_replaced_library_is_kept() {
        let d = place("replace");
        let s = Store::open(&d).unwrap();
        assert_eq!(s.replace("p", &d, "{\"games\":[]}").unwrap(), "");
        let kept = s.replace("p", &d, "{}").unwrap();
        assert!(fs::read_to_string(d.join(kept)).unwrap() == "{\"games\":[]}" && s.replace("p", &d, "no").is_err());
        assert_eq!(s.library("p", &d).unwrap().unwrap().text, "{}");
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_newer_or_damaged_database_is_left_alone() {
        let d = place("newer");
        drop(Store::open(&d).unwrap());
        Connection::open(d.join(FILE)).unwrap().pragma_update(None, "user_version", 9).unwrap();
        assert!(Store::open(&d).err().unwrap().contains("newer version"));
        fs::write(d.join(FILE), "this is not a database, and long enough to be looked at as one").unwrap();
        assert!(Store::open(&d).is_err());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }
}
