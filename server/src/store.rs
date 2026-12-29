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
use serde::{
    de::{Deserializer, Error as _, MapAccess, Visitor},
    Deserialize,
};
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
const VERSION: i64 = 2;
/// How many saves back a device may be and still get only what changed since.
const KEPT: i64 = 500;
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
-- whose, the text's fingerprint, how many saves there were, and why an earlier version was opened, if one was
CREATE TABLE libraries (person TEXT PRIMARY KEY, seen TEXT NOT NULL, rev INTEGER NOT NULL, note TEXT NOT NULL);
-- the library's top level in its order: games, movies, version, ... A part with rows in items has its ids, in order, as value.
-- rev, here and in items: the save that last changed it. born: the save since which it has been there, with or without rows
CREATE TABLE parts (
  person TEXT NOT NULL, name TEXT NOT NULL, place INTEGER NOT NULL, listed INTEGER NOT NULL, value TEXT NOT NULL,
  rev INTEGER NOT NULL, born INTEGER NOT NULL,
  PRIMARY KEY (person, name));
CREATE TABLE items (
  person TEXT NOT NULL, part TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, rev INTEGER NOT NULL,
  PRIMARY KEY (person, part, id));
-- the latest saves with their fingerprints, and what was deleted in them: for devices that ask what's new since one of them
CREATE TABLE saves (person TEXT NOT NULL, rev INTEGER NOT NULL, seen TEXT NOT NULL, PRIMARY KEY (person, rev));
CREATE TABLE gone (
  person TEXT NOT NULL, part TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL,
  PRIMARY KEY (person, part, id));
";

/// Since version 2: titles with a page of their own for anybody who has its code.
const PASSPORTS: &str = "
CREATE TABLE passports (code TEXT PRIMARY KEY, person TEXT NOT NULL, part TEXT NOT NULL, id TEXT NOT NULL);
CREATE INDEX passports_of ON passports (person, part, id);
";

/// What a title holds for its owner alone: nobody who opens a shared library is sent it, or can change it.
const PRIVATE: [&str; 2] = ["history", "passport"];

/// Whom a library is read or saved for.
#[derive(Clone, Copy, PartialEq)]
pub enum Reader {
    Owner,
    Guest,
}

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
    /// it changed since the version these changes are for
    Stale(News),
    /// these changes don't fit the library here: the whole one is needed
    Unfit,
}

/// What a device doesn't have yet.
#[derive(Debug, PartialEq)]
pub enum News {
    /// JSON in the form of `Changes`, and the library's fingerprint with them
    Changes { text: String, seen: u64 },
    /// that device's version is too old, or from somewhere else
    All(core::Library),
}

/// What a device sends.
pub enum New<'a> {
    Whole(&'a str),
    Changes(&'a str),
}

/// The difference between two versions of a library, in either direction; ui/merge.js makes and applies the same.
#[derive(Deserialize)]
struct Changes<'a> {
    /// the whole top level, in its order; what isn't in `values` or `lists` is as it was
    names: Vec<String>,
    #[serde(borrow, default)]
    values: HashMap<String, &'a RawValue>,
    #[serde(borrow, default)]
    lists: HashMap<String, ListChanges<'a>>,
}

#[derive(Deserialize)]
struct ListChanges<'a> {
    /// titles that are new or different
    #[serde(borrow, default)]
    put: Vec<&'a RawValue>,
    #[serde(default)]
    gone: Vec<String>,
    /// all ids, when they aren't simply the old order with the new ones after it
    #[serde(default)]
    order: Option<Vec<String>>,
    /// how many there are then, to notice when both sides didn't start from the same
    count: usize,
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
                tx.execute_batch(TABLES).and_then(|_| tx.execute_batch(PASSPORTS)).map_err(sql)?;
                tx.pragma_update(None, "user_version", VERSION).map_err(sql)?;
            }
            1 => {
                tx.execute_batch(PASSPORTS).map_err(sql)?;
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

    pub fn library(&self, person: &str, dir: &Path, who: Reader) -> Result<Option<core::Library>, String> {
        let mut db = hold(&self.db);
        take_in(&mut db, person, dir)?;
        let tx = db.transaction().map_err(sql)?;
        read(&tx, person, who)
    }

    /// The title that has this passport: the account it belongs to, the tab it is in, and the title.
    pub fn passport(&self, code: &str) -> Result<Option<(String, String, String)>, String> {
        let db = hold(&self.db);
        let q = "SELECT i.person, i.part, i.data FROM passports p JOIN items i ON i.person = p.person AND i.part = p.part AND i.id = p.id WHERE p.code = ?1";
        db.query_row(q, [code], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).optional().map_err(sql)
    }

    /// What changed since the version `was` stands for.
    pub fn news(&self, person: &str, dir: &Path, was: Option<u64>, who: Reader) -> Result<Option<News>, String> {
        let mut db = hold(&self.db);
        take_in(&mut db, person, dir)?;
        let tx = db.transaction().map_err(sql)?;
        news(&tx, person, was, who)
    }

    /// Saves a library when it's still the one `was` stands for (or there is none). Only what changed is written. The first
    /// save of a day keeps the version before in Backups; `keep` keeps it there in any case, and its name is returned.
    pub fn save(&self, person: &str, dir: &Path, was: Option<u64>, new: New, date: &str, keep: bool, who: Reader) -> Result<Saved, String> {
        let whole = if let New::Whole(text) = new { Some(Parts::of(text)?) } else { None };
        let mut db = hold(&self.db);
        take_in(&mut db, person, dir)?;
        let tx = begin(&mut db)?;
        let now = seen(&tx, person)?;
        let mut other = String::new();
        if now.is_some() && now != was {
            return news(&tx, person, was, who)?.map(Saved::Stale).ok_or_else(|| "the library disappeared while it was being saved".into());
        }
        let new = match (whole, new) {
            (Some(p), _) => p,
            (None, New::Changes(text)) if now.is_some() => match parts(&tx, person)?.with(text)? {
                Some(p) => p,
                None => return Ok(Saved::Unfit),
            },
            _ => return Ok(Saved::Unfit),
        };
        let new = if who == Reader::Guest { new.with_private(parts(&tx, person)?)? } else { new };
        if now.is_some() {
            let before = || parts(&tx, person).map(|p| p.text().into_bytes());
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
        match self.save(person, dir, now, New::Whole(text), "", true, Reader::Owner)? {
            Saved::Done { other, .. } => Ok(other),
            _ => Err("somebody saved this library at the same moment. Try again".into()),
        }
    }
}

/// A JSON object, as every library is.
pub fn is_library(text: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(text).is_ok_and(|v| v.is_object())
}

/// Takes somebody's library out of the database, as text, when their account goes.
pub fn take_out(tx: &Transaction, person: &str) -> Result<Option<String>, String> {
    let text = read(tx, person, Reader::Owner)?.map(|l| l.text);
    for table in ["items", "parts", "libraries", "saves", "gone", "passports"] {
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

fn read(db: &Connection, person: &str, who: Reader) -> Result<Option<core::Library>, String> {
    let note: Option<String> = db.query_row("SELECT note FROM libraries WHERE person = ?1", [person], |r| r.get(0)).optional().map_err(sql)?;
    let (Some(note), Some(seen)) = (note, seen(db, person)?) else { return Ok(None) };
    let all = parts(db, person)?;
    let all = if who == Reader::Guest { all.without_private() } else { all };
    Ok(Some(core::Library { text: all.text(), note, seen }))
}

/// A row of parts.
struct Head {
    name: String,
    listed: bool,
    value: String,
    rev: i64,
    born: i64,
}

fn heads(db: &Connection, person: &str) -> Result<Vec<Head>, String> {
    let mut q = db.prepare_cached("SELECT name, listed, value, rev, born FROM parts WHERE person = ?1 ORDER BY place").map_err(sql)?;
    let all = q.query_map([person], |r| Ok(Head { name: r.get(0)?, listed: r.get(1)?, value: r.get(2)?, rev: r.get(3)?, born: r.get(4)? })).and_then(Iterator::collect);
    all.map_err(sql)
}

fn ids(name: &str, value: &str) -> Result<Vec<String>, String> {
    serde_json::from_str(value).map_err(|e| format!("{FILE}: {name}: {e}"))
}

fn parts(db: &Connection, person: &str) -> Result<Parts, String> {
    let mut items = rows(db, person)?;
    let mut all = Parts(Vec::new());
    for Head { name, listed, value, .. } in heads(db, person)? {
        let part = if listed {
            let ids = ids(&name, &value)?;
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
    Ok(all)
}

/// What changed since the save that left the library as `was`; everything, when that save isn't known here.
fn news(db: &Connection, person: &str, was: Option<u64>, who: Reader) -> Result<Option<News>, String> {
    let since: Option<i64> = match was {
        Some(w) => db.query_row("SELECT max(rev) FROM saves WHERE person = ?1 AND seen = ?2", params![person, format!("{w:016x}")], |r| r.get(0)).map_err(sql)?,
        None => None,
    };
    let (Some(since), Some(seen)) = (since, seen(db, person)?) else { return Ok(read(db, person, who)?.map(News::All)) };
    let run = |q: &str| -> rusqlite::Result<Vec<(String, String, String)>> { db.prepare_cached(q)?.query_map(params![person, since], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect() };
    let mut new = run("SELECT part, id, data FROM items WHERE person = ?1 AND rev > ?2").map_err(sql)?;
    if who == Reader::Guest {
        new.iter_mut().for_each(|n| n.2 = hide(&n.2));
    }
    let gone = run("SELECT part, id, '' FROM gone WHERE person = ?1 AND rev > ?2").map_err(sql)?;
    let text = |s: &str| serde_json::Value::from(s).to_string();
    let (mut names, mut values, mut lists) = (Vec::new(), Vec::new(), Vec::new());
    for Head { name, listed, value, rev, born } in heads(db, person)? {
        if !listed {
            if rev > since {
                values.push(format!("{}:{}", text(&name), if who == Reader::Guest { hide_all(&value) } else { value }));
            }
        } else {
            let put: HashMap<&str, &str> = new.iter().filter(|n| n.0 == name).map(|n| (n.1.as_str(), n.2.as_str())).collect();
            if rev > since || !put.is_empty() {
                let ids = ids(&name, &value)?;
                let put: Vec<&str> = ids.iter().filter_map(|i| put.get(i.as_str()).copied()).collect();
                // a list that wasn't there then: all of its titles are new, so it goes as a whole
                if born > since {
                    values.push(format!("{}:[{}]", text(&name), put.join(",")));
                    names.push(name);
                    continue;
                }
                let gone: Vec<&str> = gone.iter().filter(|g| g.0 == name).map(|g| g.1.as_str()).collect();
                let order = if rev > since { format!(",\"order\":{value}") } else { String::new() };
                lists.push(format!("{}:{{\"put\":[{}],\"gone\":{}{order},\"count\":{}}}", text(&name), put.join(","), serde_json::json!(gone), ids.len()));
            }
        }
        names.push(name);
    }
    let text = format!("{{\"names\":{},\"values\":{{{}}},\"lists\":{{{}}}}}", serde_json::json!(names), values.join(","), lists.join(","));
    Ok(Some(News::Changes { text, seen }))
}

fn rows(db: &Connection, person: &str) -> Result<HashMap<(String, String), String>, String> {
    let mut q = db.prepare_cached("SELECT part, id, data FROM items WHERE person = ?1").map_err(sql)?;
    let all = q.query_map([person], |r| Ok(((r.get(0)?, r.get(1)?), r.get(2)?))).and_then(Iterator::collect);
    all.map_err(sql)
}

/// Writes what differs from the rows that are there.
fn write(tx: &Transaction, person: &str, new: &Parts, note: &str) -> Result<u64, String> {
    let mut old = rows(tx, person)?;
    let heads: HashMap<String, Head> = heads(tx, person)?.into_iter().map(|h| (h.name.clone(), h)).collect();
    let rev = 1 + tx.query_row("SELECT rev FROM libraries WHERE person = ?1", [person], |r| r.get::<_, i64>(0)).optional().map_err(sql)?.unwrap_or(0);
    // a part that is as it was keeps the number of the save that wrote it
    let was = |name: &str, listed: bool| heads.get(name).filter(|h| h.listed == listed);
    let rev_of = |name: &str, listed: bool, value: &str| was(name, listed).filter(|h| h.value == value).map_or(rev, |h| h.rev);
    let born_of = |name: &str, listed: bool| was(name, listed).map_or(rev, |h| h.born);
    let mut run = || -> rusqlite::Result<u64> {
        let mut changed: Vec<(&str, &str, &str)> = Vec::new();
        let mut put = tx.prepare_cached("INSERT OR REPLACE INTO items (person, part, id, data, rev) VALUES (?1, ?2, ?3, ?4, ?5)")?;
        let mut back = tx.prepare_cached("DELETE FROM gone WHERE person = ?1 AND part = ?2 AND id = ?3")?;
        let mut part = tx.prepare_cached("INSERT INTO parts (person, name, place, listed, value, rev, born) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")?;
        tx.execute("DELETE FROM parts WHERE person = ?1", [person])?;
        for (place, (name, what)) in new.0.iter().enumerate() {
            match what {
                Part::Value(v) => part.execute(params![person, name, place as i64, false, v, rev_of(name, false, v), born_of(name, false)])?,
                Part::List(list) => {
                    for (id, data) in list {
                        let was = old.remove(&(name.clone(), id.clone()));
                        if was.as_ref() != Some(data) {
                            put.execute(params![person, name, id, data, rev])?;
                            changed.push((name, id, data));
                        }
                        if was.is_none() {
                            back.execute(params![person, name, id])?;
                        }
                    }
                    let ids = serde_json::json!(list.iter().map(|(id, _)| id).collect::<Vec<_>>()).to_string();
                    part.execute(params![person, name, place as i64, true, ids, rev_of(name, true, &ids), born_of(name, true)])?
                }
            };
        }
        let mut gone = tx.prepare_cached("DELETE FROM items WHERE person = ?1 AND part = ?2 AND id = ?3")?;
        let mut note_gone = tx.prepare_cached("INSERT OR REPLACE INTO gone (person, part, id, rev) VALUES (?1, ?2, ?3, ?4)")?;
        for (name, id) in old.keys() {
            gone.execute(params![person, name, id])?;
            note_gone.execute(params![person, name, id, rev])?;
        }
        // the codes last: a title that moved to another tab was just taken out of the one it was in
        let mut end = tx.prepare_cached("DELETE FROM passports WHERE person = ?1 AND part = ?2 AND id = ?3")?;
        for (name, id) in old.keys().map(|(n, i)| (n.as_str(), i.as_str())).chain(changed.iter().map(|c| (c.0, c.1))) {
            end.execute(params![person, name, id])?;
        }
        let mut start = tx.prepare_cached("INSERT OR IGNORE INTO passports (code, person, part, id) VALUES (?1, ?2, ?3, ?4)")?;
        for (name, id, data) in changed {
            if let Some(code) = passport_in(data) {
                start.execute(params![code, person, name, id])?;
            }
        }
        let seen = core::fingerprint(new.text().as_bytes());
        let text = format!("{seen:016x}");
        tx.execute("INSERT OR REPLACE INTO libraries (person, seen, rev, note) VALUES (?1, ?2, ?3, ?4)", params![person, text, rev, note])?;
        tx.execute("INSERT INTO saves (person, rev, seen) VALUES (?1, ?2, ?3)", params![person, rev, text])?;
        for table in ["saves", "gone"] {
            tx.execute(&format!("DELETE FROM {table} WHERE person = ?1 AND rev <= ?2"), params![person, rev - KEPT])?;
        }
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

impl Part {
    fn of(raw: &RawValue) -> Part {
        serde_json::from_str::<Vec<&RawValue>>(raw.get()).ok().and_then(|l| named(&l)).map_or_else(|| Part::Value(tight(raw.get())), Part::List)
    }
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
            let part = Part::of(raw);
            // a name that is there twice: the last one counts, as everywhere in JSON
            match all.iter_mut().find(|(n, _)| *n == name) {
                Some(p) => p.1 = part,
                None => all.push((name, part)),
            }
        }
        Ok(Parts(all))
    }

    /// The library with these changes; None when they are for another one than this.
    fn with(self, changes: &str) -> Result<Option<Parts>, String> {
        let mut c: Changes = serde_json::from_str(changes).map_err(|e| format!("those aren't changes to a library: {e}"))?;
        let mut old: HashMap<String, Part> = self.0.into_iter().collect();
        let mut all = Vec::with_capacity(c.names.len());
        for name in c.names {
            let part = match (c.values.remove(&name), c.lists.remove(&name), old.remove(&name)) {
                (Some(v), None, _) => Part::of(v),
                (None, None, Some(p)) => p,
                (None, Some(l), Some(Part::List(was))) => match l.on(was) {
                    Some(l) => Part::List(l),
                    None => return Ok(None),
                },
                _ => return Ok(None),
            };
            all.push((name, part));
        }
        Ok((c.values.is_empty() && c.lists.is_empty()).then_some(Parts(all)))
    }

    fn without_private(self) -> Parts {
        Parts(self.0.into_iter().map(|(name, part)| (name, match part {
            Part::Value(v) => Part::Value(hide_all(&v)),
            Part::List(l) => Part::List(l.into_iter().map(|(id, data)| (id, hide(&data))).collect()),
        })).collect())
    }

    /// What a guest saves, with what they weren't shown put back. A loan they ended is added to the history.
    fn with_private(self, was: Parts) -> Result<Parts, String> {
        let mut old: HashMap<String, String> = HashMap::new();
        for (name, part) in was.0 {
            match part {
                Part::List(l) => old.extend(l),
                Part::Value(v) if hide_all(&v) != v => return Err(format!("{name} can only be changed by the owner: it holds something that isn't shown to anybody else")),
                Part::Value(_) => {}
            }
        }
        Ok(Parts(self.0.into_iter().map(|(name, part)| (name, match part {
            Part::List(l) => Part::List(l.into_iter().map(|(id, data)| {
                let data = put_back(data, old.get(&id).map(String::as_str));
                (id, data)
            }).collect()),
            Part::Value(v) => Part::Value(hide_all(&v)),
        })).collect()))
    }

    fn take(&mut self, name: &str) -> Option<Part> {
        self.0.iter().position(|(n, _)| n == name).map(|at| self.0.remove(at).1)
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

/// A title without what only its owner sees. (A backslash: a name can be written with escapes.)
fn hide(data: &str) -> String {
    if !data.contains('\\') && !PRIVATE.iter().any(|k| data.contains(k)) {
        return data.into();
    }
    let Ok(mut all) = Parts::of(data) else { return data.into() };
    let had = PRIVATE.iter().filter(|k| all.take(k).is_some()).count();
    if had == 0 { data.into() } else { all.text() }
}

/// The same for a list that is kept in one piece.
fn hide_all(value: &str) -> String {
    match serde_json::from_str::<Vec<&RawValue>>(value) {
        Ok(l) if l.iter().any(|i| i.get().starts_with('{')) => format!("[{}]", l.iter().map(|i| hide(i.get())).collect::<Vec<_>>().join(",")),
        _ => value.into(),
    }
}

/// A title as a guest sends it, with its owner's part of it as it was.
fn put_back(data: String, was: Option<&str>) -> String {
    if was == Some(data.as_str()) {
        return data;
    }
    let (Ok(mut new), Ok(mut old)) = (Parts::of(&data), Parts::of(was.unwrap_or("{}"))) else { return data };
    let sent = new.take("history");
    new.take("passport");
    let history = match (old.take("history"), sent) {
        (Some(Part::List(mut l)), Some(Part::List(more))) => {
            let have: HashSet<String> = l.iter().map(|e| e.0.clone()).collect();
            l.extend(more.into_iter().filter(|e| !have.contains(&e.0)));
            Some(Part::List(l))
        }
        (Some(h), _) => Some(h),
        (None, sent) => sent.filter(|s| matches!(s, Part::List(_))),
    };
    new.0.extend(history.map(|h| ("history".into(), h)));
    new.0.extend(old.take("passport").map(|p| ("passport".into(), p)));
    new.text()
}

/// The code of a title's passport, long enough that nobody guesses one.
fn passport_in(data: &str) -> Option<String> {
    if !data.contains("passport") {
        return None;
    }
    let item: serde_json::Value = serde_json::from_str(data).ok()?;
    let code = item["passport"].as_str()?;
    ((22..=64).contains(&code.len()) && code.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')).then(|| code.into())
}

impl ListChanges<'_> {
    fn on(self, was: Vec<(String, String)>) -> Option<Vec<(String, String)>> {
        let mut put = named(&self.put)?;
        let new: HashMap<&str, usize> = put.iter().enumerate().map(|(n, p)| (p.0.as_str(), n)).collect();
        let gone: HashSet<&str> = self.gone.iter().map(String::as_str).collect();
        let mut used = vec![false; put.len()];
        let mut list = Vec::with_capacity(self.count.min(was.len() + put.len()));
        for (id, data) in was {
            if gone.contains(id.as_str()) {
                continue;
            }
            match new.get(id.as_str()) {
                Some(n) => {
                    used[*n] = true;
                    list.push((id, put[*n].1.clone()));
                }
                None => list.push((id, data)),
            }
        }
        let mut n = 0;
        put.retain(|_| {
            n += 1;
            !used[n - 1]
        });
        list.extend(put);
        if let Some(order) = self.order {
            let mut by: HashMap<String, String> = list.into_iter().collect();
            if order.len() != by.len() {
                return None;
            }
            list = order.into_iter().map(|id| by.remove(&id).map(|d| (id, d))).collect::<Option<_>>()?;
        }
        (list.len() == self.count).then_some(list)
    }
}

/// The titles with their ids, when each has one of its own. Otherwise the list is kept in one piece.
fn named(list: &[&RawValue]) -> Option<Vec<(String, String)>> {
    #[derive(Deserialize)]
    struct Id {
        id: String,
    }
    let mut used = HashSet::new();
    list.iter()
        .map(|i| {
            let id = i.get().starts_with('{').then(|| serde_json::from_str::<Id>(i.get()).ok())??.id;
            (!id.is_empty() && used.insert(id.clone())).then(|| (id, tight(i.get())))
        })
        .collect()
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
            other => panic!("{other:?}"),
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
        let seen = done(s.save("p", &d, None, New::Whole(text), "", false, Reader::Owner).unwrap());
        let l = s.library("p", &d, Reader::Owner).unwrap().unwrap();
        assert_eq!(l.text, want);
        assert!(l.seen == seen && seen == core::fingerprint(want.as_bytes()) && s.seen("p", &d).unwrap() == Some(seen));
        assert_eq!(done(s.save("p", &d, Some(seen), New::Whole(want), "", false, Reader::Owner).unwrap()), seen, "the same library has the same fingerprint");
        for bad in ["", "[]", "{", "{} x", "\"a\"", "{\"a\":}", "null"] {
            assert!(s.save("p", &d, Some(seen), New::Whole(bad), "", false, Reader::Owner).is_err(), "{bad}");
        }
        assert_eq!(s.library("p", &d, Reader::Owner).unwrap().unwrap().text, want);
        assert!(s.library("other", &d.join("other"), Reader::Owner).unwrap().is_none());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_save_writes_only_what_changed_and_refuses_an_old_version() {
        let d = place("save");
        let s = Store::open(&d).unwrap();
        let lib = |titles: &[(usize, &str)]| format!("{{\"games\":[{}]}}", titles.iter().map(|(i, t)| format!("{{\"id\":\"{i}\",\"title\":\"{t}\"}}")).collect::<Vec<_>>().join(","));
        let one = done(s.save("p", &d, None, New::Whole(&lib(&[(1, "Ico"), (2, "Rez"), (3, "Okami")])), "2026-12-29", false, Reader::Owner).unwrap());
        assert!(backups(&d, "library-").is_empty(), "nothing was there before");
        let written = || hold(&s.db).total_changes();
        let before = written();
        // one changed, one gone, one new, another order: three items and what goes with them, whatever the size
        let two = done(s.save("p", &d, Some(one), New::Whole(&lib(&[(4, "Journey"), (3, "Okami"), (1, "ICO")])), "2026-12-29", false, Reader::Owner).unwrap());
        assert!(written() - before <= 14, "{}", written() - before);
        assert_eq!(s.library("p", &d, Reader::Owner).unwrap().unwrap().text, lib(&[(4, "Journey"), (3, "Okami"), (1, "ICO")]));
        assert_eq!(fs::read_to_string(d.join("Backups/library-2026-12-29.json")).unwrap(), lib(&[(1, "Ico"), (2, "Rez"), (3, "Okami")]));
        for old in [Some(one), None] {
            assert!(matches!(s.save("p", &d, old, New::Whole("{}"), "", false, Reader::Owner).unwrap(), Saved::Stale(n) if matches!(&n, News::Changes { seen, .. } | News::All(core::Library { seen, .. }) if *seen == two)));
        }
        let Saved::Done { other, .. } = s.save("p", &d, Some(two), New::Whole("{}"), "2026-12-29", true, Reader::Owner).unwrap() else { panic!() };
        assert_eq!(fs::read_to_string(d.join(other)).unwrap(), lib(&[(4, "Journey"), (3, "Okami"), (1, "ICO")]));
        assert_eq!(hold(&s.db).query_row("SELECT count(*) FROM items", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn changes_go_both_ways() {
        let d = place("changes");
        let s = Store::open(&d).unwrap();
        let start = "{\"version\":2,\"games\":[{\"id\":\"a\",\"t\":1},{\"id\":\"b\"},{\"id\":\"c\"}],\"odd\":[{\"x\":1}],\"lists\":[]}";
        let one = done(s.save("p", &d, None, New::Whole(start), "", false, Reader::Owner).unwrap());
        let text = || s.library("p", &d, Reader::Owner).unwrap().unwrap().text;
        let change = |was, c: &str| s.save("p", &d, Some(was), New::Changes(c), "", false, Reader::Owner);
        // one changed, one gone, one new; a value; a part that is new and one that goes
        let two = done(change(one, "{\"names\":[\"version\",\"games\",\"odd\",\"goals\"],\"values\":{\"version\":3,\"goals\":[ {\"id\":\"g\"} ]},\"lists\":{\"games\":{\"put\":[{\"id\":\"d\"},{\"id\": \"a\",\"t\":2}],\"gone\":[\"b\"],\"count\":3}}}").unwrap());
        let now = "{\"version\":3,\"games\":[{\"id\":\"a\",\"t\":2},{\"id\":\"c\"},{\"id\":\"d\"}],\"odd\":[{\"x\":1}],\"goals\":[{\"id\":\"g\"}]}";
        assert!(text() == now && two == core::fingerprint(now.as_bytes()), "{}", text());
        // another order
        let three = done(change(two, "{\"names\":[\"version\",\"games\",\"odd\",\"goals\"],\"lists\":{\"games\":{\"order\":[\"d\",\"a\",\"c\"],\"count\":3}}}").unwrap());
        let last = now.replace("{\"id\":\"a\",\"t\":2},{\"id\":\"c\"},{\"id\":\"d\"}", "{\"id\":\"d\"},{\"id\":\"a\",\"t\":2},{\"id\":\"c\"}");
        assert_eq!(text(), last);
        // what a device that has an older version is told brings it to the same library
        for (was, before) in [(one, start), (two, now), (three, last.as_str())] {
            let Some(News::Changes { text: c, seen }) = s.news("p", &d, Some(was), Reader::Owner).unwrap() else { panic!() };
            assert!(seen == three && Parts::of(before).unwrap().with(&c).unwrap().unwrap().text() == last, "{c}");
            assert!(was != three || c == "{\"names\":[\"version\",\"games\",\"odd\",\"goals\"],\"values\":{},\"lists\":{}}", "{c}");
        }
        assert!(matches!(s.news("p", &d, Some(7), Reader::Owner).unwrap(), Some(News::All(_))) && matches!(s.news("p", &d, None, Reader::Owner).unwrap(), Some(News::All(_))));
        assert!(matches!(change(one, "{\"names\":[]}").unwrap(), Saved::Stale(News::Changes { .. })));
        // changes for another library, and nonsense: nothing is written
        for unfit in ["{\"names\":[\"nope\"]}", "{\"names\":[],\"values\":{\"x\":1}}", "{\"names\":[\"games\"],\"lists\":{\"games\":{\"count\":4}}}", "{\"names\":[\"games\"],\"lists\":{\"games\":{\"order\":[\"a\",\"a\",\"c\"],\"count\":3}}}", "{\"names\":[\"version\"],\"lists\":{\"version\":{\"count\":0}}}", "{\"names\":[\"games\"],\"lists\":{\"games\":{\"put\":[{\"t\":1}],\"count\":3}}}", "{\"names\":[\"games\",\"games\"]}"] {
            assert_eq!(change(three, unfit).unwrap(), Saved::Unfit, "{unfit}");
        }
        assert!(change(three, "[]").is_err() && change(three, "").is_err() && text() == last);
        assert_eq!(s.save("new", &d.join("new"), None, New::Changes("{\"names\":[]}"), "", false, Reader::Owner).unwrap(), Saved::Unfit);
        // a title that was deleted and comes back isn't told as deleted
        done(change(three, "{\"names\":[\"games\"],\"lists\":{\"games\":{\"put\":[{\"id\":\"b\"}],\"count\":4}}}").unwrap());
        assert!(matches!(s.news("p", &d, Some(one), Reader::Owner).unwrap(), Some(News::Changes { text, .. }) if text.contains("\"gone\":[]")));
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn what_is_private_stays_with_the_owner() {
        let d = place("private");
        let s = Store::open(&d).unwrap();
        let code = "abcdefghijklmnopqrstuv";
        let item = format!("{{\"id\":\"a\",\"history\":[{{\"id\":\"1\",\"note\":\"secret\"}}],\"t\":1,\"passport\":\"{code}\"}}");
        let start = format!("{{\"games\":[{item},{{\"id\":\"b\"}}],\"books\":[]}}");
        let one = done(s.save("p", &d, None, New::Whole(&start), "", false, Reader::Owner).unwrap());
        let shown = |who| s.library("p", &d, who).unwrap().unwrap();
        assert!(shown(Reader::Owner).text == start && shown(Reader::Guest).text == "{\"games\":[{\"id\":\"a\",\"t\":1},{\"id\":\"b\"}],\"books\":[]}" && shown(Reader::Guest).seen == one);
        assert_eq!(s.passport(code).unwrap().unwrap(), ("p".to_string(), "games".to_string(), item.clone()));
        // a guest saves everything they have, moves the title to another tab, and ends a loan
        let two = done(s.save("p", &d, Some(one), New::Whole("{\"games\":[{\"id\":\"b\"}],\"books\":[{\"id\":\"a\",\"t\":2,\"passport\":\"another-one-somebody-made-up\",\"history\":[{\"id\":\"2\"},{\"id\":\"1\",\"note\":\"changed\"}]}]}"), "", false, Reader::Guest).unwrap());
        let kept = format!("{{\"id\":\"a\",\"t\":2,\"history\":[{{\"id\":\"1\",\"note\":\"secret\"}},{{\"id\":\"2\"}}],\"passport\":\"{code}\"}}");
        assert_eq!(shown(Reader::Owner).text, format!("{{\"games\":[{{\"id\":\"b\"}}],\"books\":[{kept}]}}"));
        assert_eq!(s.passport(code).unwrap().unwrap(), ("p".to_string(), "books".to_string(), kept));
        assert!(s.passport("another-one-somebody-made-up").unwrap().is_none());
        // changes, both ways
        let Some(News::Changes { text, .. }) = s.news("p", &d, Some(one), Reader::Guest).unwrap() else { panic!() };
        assert!(text.contains("\"t\":2") && !text.contains("secret") && !text.contains(code), "{text}");
        done(s.save("p", &d, Some(two), New::Changes("{\"names\":[\"games\",\"books\"],\"lists\":{\"games\":{\"put\":[{\"id\":\"b\",\"t\":1}],\"count\":1}}}"), "", false, Reader::Guest).unwrap());
        assert!(shown(Reader::Owner).text.contains("secret") && !shown(Reader::Guest).text.contains("secret"));
        assert_eq!(hide_all("[{\"\\u0068istory\":1,\"x\":2},{\"history\":2}]"), "[{\"x\":2},{}]");
        // without its code, or its title, the page is gone
        s.save("p", &d, Some(shown(Reader::Owner).seen), New::Whole("{\"games\":[]}"), "", false, Reader::Owner).unwrap();
        assert!(s.passport(code).unwrap().is_none());
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn a_database_from_before_passports_opens() {
        let d = place("before");
        drop(Store::open(&d).unwrap());
        let db = Connection::open(d.join(FILE)).unwrap();
        db.execute_batch("DROP TABLE passports; PRAGMA user_version = 1").unwrap();
        drop(db);
        assert!(Store::open(&d).unwrap().passport("x").unwrap().is_none());
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn only_the_latest_saves_are_remembered() {
        let d = place("many");
        let s = Store::open(&d).unwrap();
        let first = done(s.save("p", &d, None, New::Whole("{\"n\":-1}"), "", false, Reader::Owner).unwrap());
        let mut was = first;
        for n in 0..KEPT {
            let list = if n % 2 == 0 { "{\"id\":\"a\"}" } else { "" };
            was = done(s.save("p", &d, Some(was), New::Whole(&format!("{{\"n\":{n},\"games\":[{list}]}}")), "", false, Reader::Owner).unwrap());
        }
        assert!(matches!(s.news("p", &d, Some(first), Reader::Owner).unwrap(), Some(News::All(_))));
        let count = |t: &str| hold(&s.db).query_row(&format!("SELECT count(*) FROM {t}"), [], |r| r.get::<_, i64>(0)).unwrap();
        assert!(count("saves") == KEPT && count("gone") <= 1);
        let _ = fs::remove_dir_all(d);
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
        let l = s.library("q", &q, Reader::Owner).unwrap().unwrap();
        assert!(l.text == "{\"games\":[]}" && l.note.contains("damaged") && !backups(&q, "library-damaged-").is_empty());
        s.save("q", &q, Some(l.seen), New::Whole("{}"), "", false, Reader::Owner).unwrap();
        assert_eq!(s.library("q", &q, Reader::Owner).unwrap().unwrap().note, "");
        // one that can't be read at all stays where it is, and is never "no library yet"
        let r = d.join("people").join("r");
        fs::create_dir_all(&r).unwrap();
        fs::write(r.join("library.json"), "{").unwrap();
        assert!(s.library("r", &r, Reader::Owner).is_err() && s.save("r", &r, None, New::Whole("{}"), "", false, Reader::Owner).is_err() && r.join("library.json").exists());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_replaced_library_is_kept() {
        let d = place("replace");
        let s = Store::open(&d).unwrap();
        assert_eq!(s.replace("p", &d, "{\"games\":[]}").unwrap(), "");
        let kept = s.replace("p", &d, "{}").unwrap();
        assert!(fs::read_to_string(d.join(kept)).unwrap() == "{\"games\":[]}" && s.replace("p", &d, "no").is_err());
        assert_eq!(s.library("p", &d, Reader::Owner).unwrap().unwrap().text, "{}");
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
