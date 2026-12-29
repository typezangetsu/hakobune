//! Who may use this server: accounts, passwords, signed-in browsers, tokens and invites. Everything is in the database
//! (store.rs), which only the server can read. Passwords are kept as Argon2id; cookies, tokens and invites as SHA-256 of
//! a random 256-bit secret, so nobody can sign in with what the database holds. It isn't part of backups or exports.

use crate::store::{self, Store};
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ring::{digest, rand::{SecureRandom, SystemRandom}};
use serde::Deserialize;
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, OnceLock},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const DAY: u64 = 86_400;
/// A browser that hasn't been here for this long signs in again.
const SESSION: u64 = 30 * DAY;
const INVITE: u64 = 7 * DAY;
pub const SHORTEST: usize = 8;

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
pub struct Person {
    pub id: String,
    pub name: String,
    pub admin: bool,
    /// The first account: its library is the data folder itself, as it was before there were accounts.
    #[serde(default)]
    pub first: bool,
    #[serde(default)]
    pub password: Option<String>,
    /// The login at the OIDC provider that belongs to this account: issuer and subject.
    #[serde(default)]
    pub oidc: Option<(String, String)>,
    pub made: u64,
}

impl Person {
    pub fn dir(&self, data: &Path) -> PathBuf {
        if self.first { data.to_path_buf() } else { data.join("people").join(&self.id) }
    }
}

#[derive(Clone, PartialEq, Deserialize)]
pub struct Session {
    pub id: String,
    pub hash: String,
    pub person: String,
    pub agent: String,
    pub made: u64,
    pub seen: u64,
}

#[derive(Clone, PartialEq, Deserialize)]
pub struct Token {
    pub id: String,
    pub hash: String,
    pub person: String,
    pub name: String,
    /// made by the desktop app's Connect, not by hand
    #[serde(default)]
    pub desktop: bool,
    pub made: u64,
    pub seen: u64,
}

#[derive(Clone, PartialEq, Deserialize)]
pub struct Invite {
    pub hash: String,
    pub person: String,
    pub until: u64,
}

/// A library somebody else may open: whose, who may, and whether they may change it.
#[derive(Clone, PartialEq, Deserialize)]
pub struct Share {
    pub owner: String,
    pub person: String,
    pub edit: bool,
}

/// One side of a share, as the other side sees it.
#[derive(Debug, PartialEq)]
pub struct Shared {
    pub id: String,
    pub name: String,
    pub edit: bool,
}

/// All accounts. It's read from accounts.json once, where a server from before the database left one.
#[derive(Clone, Default, PartialEq, Deserialize)]
pub struct Book {
    pub people: Vec<Person>,
    #[serde(default)]
    pub sessions: Vec<Session>,
    #[serde(default)]
    pub tokens: Vec<Token>,
    #[serde(default)]
    pub invites: Vec<Invite>,
    #[serde(default)]
    pub shares: Vec<Share>,
}

/// What a request proved: whose it is, and by what.
#[derive(Clone)]
pub struct Login {
    pub person: Person,
    pub by: By,
}
#[derive(Clone, PartialEq)]
pub enum By {
    Session(String),
    Token(String),
}

#[derive(Debug, PartialEq)]
pub enum No {
    /// what to tell the person
    Said(String),
    /// too many wrong passwords: seconds to wait
    Wait(u64),
    /// the database can't be read or written
    Broken(String),
}
fn said<T>(s: &str) -> Result<T, No> {
    Err(No::Said(s.into()))
}

/// The accounts as last read, and the database's stamp then.
type Held = (Book, Option<i64>);

pub struct People {
    data: PathBuf,
    store: Arc<Store>,
    book: Mutex<Held>,
    tries: Mutex<HashMap<String, (u32, Instant)>>,
    /// one password at a time: each takes 19 MB and a good part of a second on a small machine
    hashing: Mutex<()>,
}

fn hold<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|p| p.into_inner())
}

pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

/// `n` random bytes as text for a link, cookie or token.
pub fn random(n: usize) -> String {
    let mut b = vec![0; n];
    SystemRandom::new().fill(&mut b).expect("the system has no random numbers");
    URL_SAFE_NO_PAD.encode(b)
}

pub fn sha(secret: &str) -> String {
    URL_SAFE_NO_PAD.encode(digest::digest(&digest::SHA256, secret.as_bytes()))
}

fn id() -> String {
    let mut b = [0; 8];
    SystemRandom::new().fill(&mut b).expect("the system has no random numbers");
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn hashed(password: &str) -> Result<String, No> {
    let mut salt = [0; 16];
    SystemRandom::new().fill(&mut salt).map_err(|_| No::Broken("no random numbers".into()))?;
    let salt = SaltString::encode_b64(&salt).map_err(|e| No::Broken(e.to_string()))?;
    Argon2::default().hash_password(password.as_bytes(), &salt).map(|h| h.to_string()).map_err(|e| No::Broken(e.to_string()))
}

fn matches(password: &str, hash: &str) -> bool {
    PasswordHash::new(hash).is_ok_and(|h| Argon2::default().verify_password(password.as_bytes(), &h).is_ok())
}

pub fn good_password(p: &str) -> Result<(), No> {
    if p.chars().count() < SHORTEST {
        return Err(No::Said(format!("The password needs at least {SHORTEST} characters.")));
    }
    if p.len() > 400 { said("That password is too long.") } else { Ok(()) }
}

/// A name as it's kept, or why it can't be one.
fn good_name(name: &str) -> Result<String, No> {
    let name = name.trim();
    if name.is_empty() {
        return said("Choose a username.");
    }
    if name.chars().count() > 40 || name.chars().any(|c| c.is_control() || c == '/' || c == '\\') {
        return said("A username has up to 40 characters, without slashes.");
    }
    Ok(name.to_string())
}

fn same(a: &str, b: &str) -> bool {
    a.trim().to_lowercase() == b.trim().to_lowercase()
}

impl Book {
    fn person(&self, id: &str) -> Option<&Person> {
        self.people.iter().find(|p| p.id == id)
    }
    fn person_mut(&mut self, id: &str) -> Result<&mut Person, No> {
        self.people.iter_mut().find(|p| p.id == id).ok_or_else(|| No::Said("That account isn't here any more.".into()))
    }
    fn free(&self, name: &str) -> Result<(), No> {
        if self.people.iter().any(|p| same(&p.name, name)) { said("That username is taken.") } else { Ok(()) }
    }
    fn tidy(&mut self) {
        let t = now();
        self.sessions.retain(|s| s.seen + SESSION > t);
        self.invites.retain(|i| i.until > t);
    }
    fn invite(&mut self, person: &str) -> String {
        let code = random(32);
        self.invites.retain(|i| i.person != person);
        self.invites.push(Invite { hash: sha(&code), person: person.into(), until: now() + INVITE });
        code
    }
    fn invited(&self, code: &str) -> Result<Person, No> {
        let (hash, t) = (sha(code), now());
        self.invites
            .iter()
            .find(|i| i.hash == hash && i.until > t)
            .and_then(|i| self.person(&i.person))
            .cloned()
            .ok_or_else(|| No::Said("This link was used already or is too old. Ask for a new one.".into()))
    }
    /// After an invite is used: it's over, and so is everything that was signed in before.
    fn fresh_start(&mut self, person: &str) {
        self.invites.retain(|i| i.person != person);
        self.sessions.retain(|s| s.person != person);
        self.tokens.retain(|t| t.person != person);
    }
    fn connect(&mut self, person: &str, who: &(String, String)) -> Result<(), No> {
        if self.people.iter().any(|p| p.id != person && p.oidc.as_ref() == Some(who)) {
            return said("That login belongs to another account here.");
        }
        self.person_mut(person)?.oidc = Some(who.clone());
        Ok(())
    }
    fn session(&mut self, person: &str, agent: &str) -> String {
        let secret = random(32);
        let t = now();
        self.sessions.push(Session { id: id(), hash: sha(&secret), person: person.into(), agent: agent.chars().take(200).collect(), made: t, seen: t });
        secret
    }
}

impl People {
    pub fn new(data: &Path, store: Arc<Store>) -> People {
        People { data: data.into(), store, book: Default::default(), tries: Default::default(), hashing: Mutex::new(()) }
    }

    /// The accounts as they are now; read again when another program changed them (hakobune-server reset-password on the
    /// server). A problem is an error and never "no accounts yet": that would offer the library to whoever comes first.
    fn book(&self) -> Result<MutexGuard<'_, Held>, No> {
        let mut held = hold(&self.book);
        let stamp = Some(self.store.stamp().map_err(No::Broken)?);
        if stamp != held.1 {
            *held = (self.store.book().map_err(No::Broken)?, stamp);
        }
        Ok(held)
    }

    /// Changes the accounts and writes them.
    fn change<T>(&self, f: impl FnOnce(&mut Book) -> Result<T, No>) -> Result<T, No> {
        self.change_with(|b, _| f(b))
    }
    fn change_with<T>(&self, f: impl FnOnce(&mut Book, &store::Change) -> Result<T, No>) -> Result<T, No> {
        let mut held = hold(&self.book);
        let (out, book) = self.store.change(No::Broken, |b, tx| {
            let out = f(b, tx)?;
            b.tidy();
            Ok(out)
        })?;
        // the stamp may be from before somebody else's change, which is in this book already: at worst it's read once more
        held.0 = book;
        Ok(out)
    }

    /// No accounts yet: the next visitor makes the first one.
    pub fn none_yet(&self) -> Result<bool, No> {
        Ok(self.book()?.0.people.is_empty())
    }

    pub fn first(&self, name: &str, password: &str, agent: &str) -> Result<String, No> {
        let name = good_name(name)?;
        good_password(password)?;
        if !self.none_yet()? {
            return said("This server has an account already.");
        }
        let hash = { let _one = hold(&self.hashing); hashed(password)? };
        self.change(|b| {
            if !b.people.is_empty() {
                return said("This server has an account already.");
            }
            let p = Person { id: id(), name, admin: true, first: true, password: Some(hash), oidc: None, made: now() };
            let secret = b.session(&p.id, agent);
            b.people.push(p);
            Ok(secret)
        })
    }

    /* ---------- signing in ---------- */

    /// Counts a try before it's checked, so many at once don't slip through. After the free ones each further try waits
    /// longer. Three counts: this name from this address, this address, and this name from anywhere (looser, so nobody
    /// can be locked out of their account for long by somebody else's guesses).
    fn knock(&self, keys: &[(String, u32, u64)]) -> Result<(), No> {
        let mut tries = hold(&self.tries);
        tries.retain(|_, (_, at)| at.elapsed() < Duration::from_secs(900));
        if tries.len() > 20_000 {
            return Err(No::Wait(60));
        }
        let wait = keys.iter().filter_map(|(k, free, most)| {
            let (n, at) = tries.get(k)?;
            let pause = 1u64.checked_shl(n.checked_sub(*free)?).unwrap_or(u64::MAX).min(*most);
            pause.checked_sub(at.elapsed().as_secs()).filter(|s| *s > 0)
        });
        if let Some(s) = wait.max() {
            return Err(No::Wait(s));
        }
        for (k, ..) in keys {
            let e = tries.entry(k.clone()).or_insert((0, Instant::now()));
            *e = (e.0 + 1, Instant::now());
        }
        Ok(())
    }

    fn keys(name: &str, from: &str) -> [(String, u32, u64); 3] {
        let name: String = name.trim().to_lowercase().chars().take(64).collect();
        [(format!("{from} {name}"), 5, 60), (format!("{from}/"), 20, 60), (format!("/{name}"), 100, 10)]
    }

    /// → the cookie's secret. The answer is the same, and takes as long, whether the name or the password was wrong.
    pub fn sign_in(&self, name: &str, password: &str, from: &str, agent: &str) -> Result<String, No> {
        let keys = Self::keys(name, from);
        self.knock(&keys)?;
        let person = self.book()?.0.people.iter().find(|p| same(&p.name, name)).cloned();
        let right = {
            static NOBODY: OnceLock<String> = OnceLock::new();
            let _one = hold(&self.hashing);
            let hash = match person.as_ref().and_then(|p| p.password.clone()) {
                Some(h) => h,
                None => NOBODY.get_or_init(|| hashed(&random(16)).unwrap_or_default()).clone(),
            };
            password.len() <= 1000 && matches(password, &hash) && person.as_ref().is_some_and(|p| p.password.is_some())
        };
        let (true, Some(person)) = (right, person) else {
            return said("The username or the password is wrong.");
        };
        let mut tries = hold(&self.tries);
        tries.remove(&keys[0].0);
        tries.remove(&keys[2].0);
        if let Some(e) = tries.get_mut(&keys[1].0) {
            e.0 = e.0.saturating_sub(1);
        }
        drop(tries);
        self.change(|b| {
            // the password may have been changed while this one was being checked
            if b.person_mut(&person.id)?.password != person.password {
                return said("The username or the password is wrong.");
            }
            Ok(b.session(&person.id, agent))
        })
    }

    /// Whose cookie or token this is. "Last seen" is written once an hour.
    pub fn login(&self, cookie: Option<&str>, token: Option<&str>) -> Result<Option<Login>, No> {
        let t = now();
        let book = self.book()?;
        let found = if let Some(secret) = token {
            let hash = sha(secret);
            book.0.tokens.iter().find(|x| x.hash == hash).map(|x| (x.person.clone(), By::Token(x.id.clone()), x.seen))
        } else if let Some(secret) = cookie {
            let hash = sha(secret);
            book.0.sessions.iter().find(|x| x.hash == hash && x.seen + SESSION > t).map(|x| (x.person.clone(), By::Session(x.id.clone()), x.seen))
        } else {
            None
        };
        let Some((person, by, seen)) = found else { return Ok(None) };
        let Some(person) = book.0.person(&person).cloned() else { return Ok(None) };
        drop(book);
        if seen + 3600 < t {
            // only a note: a disk that is full mustn't keep anybody from their library
            let noted = self.change(|b| {
                match &by {
                    By::Session(id) => b.sessions.iter_mut().filter(|x| x.id == *id).for_each(|x| x.seen = t),
                    By::Token(id) => b.tokens.iter_mut().filter(|x| x.id == *id).for_each(|x| x.seen = t),
                }
                Ok(())
            });
            if let Err(No::Broken(e)) = noted {
                eprintln!("The server's accounts: {e}");
            }
        }
        Ok(Some(Login { person, by }))
    }

    pub fn sign_out(&self, by: &By) -> Result<(), No> {
        self.change(|b| {
            match by {
                By::Session(id) => b.sessions.retain(|s| s.id != *id),
                By::Token(id) => b.tokens.retain(|t| t.id != *id),
            }
            Ok(())
        })
    }

    /* ---------- one's own account ---------- */

    pub fn devices(&self, person: &str) -> Result<(Vec<Session>, Vec<Token>), No> {
        let t = now();
        let b = self.book()?;
        Ok((
            b.0.sessions.iter().filter(|s| s.person == person && s.seen + SESSION > t).cloned().collect(),
            b.0.tokens.iter().filter(|t| t.person == person).cloned().collect(),
        ))
    }

    /// Signs one browser, app or token out; only one's own.
    pub fn drop_device(&self, person: &str, id: &str) -> Result<(), No> {
        self.change(|b| {
            b.sessions.retain(|s| s.person != person || s.id != id);
            b.tokens.retain(|t| t.person != person || t.id != id);
            Ok(())
        })
    }

    pub fn token(&self, person: &str, name: &str, desktop: bool) -> Result<String, No> {
        let name: String = name.trim().chars().filter(|c| !c.is_control()).take(60).collect();
        if name.is_empty() {
            return said("Give the token a name, such as the app it's for.");
        }
        let secret = format!("hakobune_{}", random(32));
        self.change(|b| {
            b.person_mut(person)?;
            if b.tokens.iter().filter(|t| t.person == person).count() >= 50 {
                return said("That's 50 tokens already. Remove some first.");
            }
            b.tokens.push(Token { id: id(), hash: sha(&secret), person: person.into(), name, desktop, made: now(), seen: now() });
            Ok(())
        })?;
        Ok(secret)
    }

    /* ---------- the login at an OIDC provider ---------- */

    /// Signs in the account that belongs to this login at the provider. On a new server it makes the first account; with
    /// `signup` it makes one for somebody new. `None`: nobody here has this login.
    pub fn oidc(&self, who: &(String, String), name: &str, signup: bool, agent: &str) -> Result<Option<String>, No> {
        self.change(|b| {
            let first = b.people.is_empty();
            let id = match b.people.iter().find(|p| p.oidc.as_ref() == Some(who)) {
                Some(p) => p.id.clone(),
                None if first || signup => {
                    let name: String = name.chars().filter(|c| !c.is_control() && !matches!(c, '/' | '\\')).take(34).collect();
                    let name = good_name(&name).unwrap_or_else(|_| "user".into());
                    // the name may be somebody else's here: it's only a name, so the new account gets a number
                    let name = (1..).map(|n| if n == 1 { name.clone() } else { format!("{name} {n}") }).find(|n| b.free(n).is_ok()).unwrap_or(name);
                    let p = Person { id: id(), name, admin: first, first, password: None, oidc: Some(who.clone()), made: now() };
                    b.people.push(p);
                    b.people[b.people.len() - 1].id.clone()
                }
                None => return Ok(None),
            };
            Ok(Some(b.session(&id, agent)))
        })
    }

    /// Uses an invite with a login at the provider in place of a password: from then on it is the way in, and an older
    /// password is gone.
    pub fn accept_oidc(&self, code: &str, who: &(String, String), agent: &str) -> Result<String, No> {
        self.change(|b| {
            let id = b.invited(code)?.id;
            b.connect(&id, who)?;
            b.person_mut(&id)?.password = None;
            b.fresh_start(&id);
            Ok(b.session(&id, agent))
        })
    }

    pub fn connect(&self, person: &str, who: &(String, String)) -> Result<(), No> {
        self.change(|b| b.connect(person, who))
    }

    pub fn disconnect(&self, person: &str) -> Result<(), No> {
        self.change(|b| {
            let p = b.person_mut(person)?;
            if p.password.is_none() {
                return said("Choose a password first, or there's no way in any more.");
            }
            p.oidc = None;
            Ok(())
        })
    }

    /// Is it really them? Asked before another way into the account is added, so a browser left open isn't enough.
    pub fn prove(&self, login: &Login, password: &str, from: &str) -> Result<(), No> {
        let Some(hash) = &login.person.password else { return Ok(()) };
        let keys = Self::keys(&login.person.name, from);
        self.knock(&keys)?;
        let _one = hold(&self.hashing);
        if password.len() > 1000 || !matches(password, hash) {
            return said("The current password is wrong.");
        }
        hold(&self.tries).remove(&keys[0].0);
        Ok(())
    }

    /// Signs the person's other browsers and desktop apps out; tokens made by hand stay.
    pub fn new_password(&self, login: &Login, old: &str, new: &str, from: &str) -> Result<(), No> {
        good_password(new)?;
        self.prove(login, old, from)?;
        let hash = { let _one = hold(&self.hashing); hashed(new)? };
        self.change(|b| {
            let p = b.person_mut(&login.person.id)?;
            if p.password != login.person.password {
                return said("The password was changed meanwhile.");
            }
            p.password = Some(hash);
            b.sessions.retain(|s| s.person != login.person.id || By::Session(s.id.clone()) == login.by);
            b.tokens.retain(|t| t.person != login.person.id || !t.desktop);
            Ok(())
        })
    }

    /* ---------- sharing a library ---------- */

    /// → who may open this person's library, and whose libraries this person may open
    pub fn shares(&self, person: &str) -> Result<(Vec<Shared>, Vec<Shared>), No> {
        let b = self.book()?;
        let seen = |id: &str, edit: bool| b.0.person(id).map(|p| Shared { id: p.id.clone(), name: p.name.clone(), edit });
        Ok((
            b.0.shares.iter().filter(|s| s.owner == person).filter_map(|s| seen(&s.person, s.edit)).collect(),
            b.0.shares.iter().filter(|s| s.person == person).filter_map(|s| seen(&s.owner, s.edit)).collect(),
        ))
    }

    /// Lets the account with this name open the owner's library, or changes what it may do there. The name is typed, not
    /// picked: who else has an account here is for admins to know.
    pub fn share(&self, owner: &str, name: &str, edit: bool) -> Result<(), No> {
        self.change(|b| {
            let Some(person) = b.people.iter().find(|p| same(&p.name, name.trim())).map(|p| p.id.clone()) else {
                return Err(No::Said(format!("There's no account called {}.", name.trim())));
            };
            if person == owner {
                return said("That's your own account.");
            }
            match b.shares.iter_mut().find(|s| s.owner == owner && s.person == person) {
                Some(s) => s.edit = edit,
                None => b.shares.push(Share { owner: owner.into(), person, edit }),
            }
            Ok(())
        })
    }

    /// Ends a share. Either side can: the owner takes it back, the other one leaves.
    pub fn unshare(&self, owner: &str, person: &str) -> Result<(), No> {
        self.change(|b| {
            b.shares.retain(|s| !(s.owner == owner && s.person == person));
            Ok(())
        })
    }

    /// The owner of a library this person may open, and whether they may change it.
    pub fn shared(&self, owner: &str, person: &str) -> Result<Option<(Person, bool)>, No> {
        let b = self.book()?;
        let share = b.0.shares.iter().find(|s| s.owner == owner && s.person == person);
        Ok(share.and_then(|s| Some((b.0.person(owner)?.clone(), s.edit))))
    }

    /* ---------- people, for admins ---------- */

    pub fn all(&self) -> Result<Vec<(Person, bool)>, No> {
        let b = self.book()?;
        let t = now();
        Ok(b.0.people.iter().map(|p| (p.clone(), b.0.invites.iter().any(|i| i.person == p.id && i.until > t))).collect())
    }

    /// → the new account's id and the code for its invite link
    pub fn add(&self, name: &str, admin: bool) -> Result<(String, String), No> {
        let name = good_name(name)?;
        self.change(|b| {
            b.free(&name)?;
            let p = Person { id: id(), name, admin, made: now(), ..Default::default() };
            let who = p.id.clone();
            b.people.push(p);
            let code = b.invite(&who);
            Ok((who, code))
        })
    }

    /// A new link to choose a password with. The old password works until the link is used.
    pub fn invite(&self, person: &str) -> Result<String, No> {
        self.change(|b| {
            b.person_mut(person)?;
            Ok(b.invite(person))
        })
    }

    pub fn invite_by_name(&self, name: &str) -> Result<String, No> {
        self.change(|b| match b.people.iter().find(|p| same(&p.name, name)).map(|p| p.id.clone()) {
            Some(id) => Ok(b.invite(&id)),
            None => Err(No::Said(format!("There's no account called {name}."))),
        })
    }

    /// The account with this name, for commands on the server itself.
    pub fn named(&self, name: &str) -> Result<Person, No> {
        self.book()?.0.people.iter().find(|p| same(&p.name, name)).cloned().ok_or_else(|| No::Said(format!("There's no account called {name}.")))
    }

    pub fn by_id(&self, id: &str) -> Result<Option<Person>, No> {
        Ok(self.book()?.0.people.iter().find(|p| p.id == id).cloned())
    }

    pub fn invited(&self, code: &str) -> Result<Person, No> {
        self.book()?.0.invited(code)
    }

    /// Uses an invite: sets the password, signs everything else out, signs this browser in.
    pub fn accept(&self, code: &str, password: &str, agent: &str) -> Result<String, No> {
        good_password(password)?;
        self.invited(code)?;
        let hash = { let _one = hold(&self.hashing); hashed(password)? };
        self.change(|b| {
            let who = b.invited(code)?.id;
            b.person_mut(&who)?.password = Some(hash);
            b.fresh_start(&who);
            Ok(b.session(&who, agent))
        })
    }

    pub fn set_admin(&self, person: &str, admin: bool) -> Result<(), No> {
        self.change(|b| {
            // somebody invited who never signed in can't look after the server yet
            if !admin && !b.people.iter().any(|p| p.admin && p.id != person && (p.password.is_some() || p.oidc.is_some())) {
                return said("The server needs at least one admin who can sign in.");
            }
            b.person_mut(person)?.admin = admin;
            Ok(())
        })
    }

    /// The account goes; its library stays on the server, set aside as people/removed-<id> with the titles in library.json.
    pub fn remove(&self, me: &str, person: &str) -> Result<(), No> {
        let (dir, aside) = (self.data.join("people").join(person), self.data.join("people").join(format!("removed-{person}")));
        let mut moved = false;
        let file = dir.join("library.json");
        let mut written = false;
        let done = self.change_with(|b, tx| {
            if person == me {
                return said("You can't remove your own account.");
            }
            if b.person_mut(person)?.first {
                return said("The first account can't be removed: its library is the server's own data folder.");
            }
            let no = |e: std::io::Error| No::Broken(format!("the library can't be set aside: {e}"));
            if let Some(text) = store::take_out(tx, person).map_err(No::Broken)? {
                fs::create_dir_all(&dir).map_err(no)?;
                written = true;
                fs::write(&file, text).map_err(no)?;
            }
            if dir.exists() {
                fs::rename(&dir, &aside).map_err(no)?;
                moved = true;
            }
            b.people.retain(|p| p.id != person);
            b.sessions.retain(|s| s.person != person);
            b.tokens.retain(|t| t.person != person);
            b.invites.retain(|i| i.person != person);
            b.shares.retain(|s| s.person != person && s.owner != person);
            Ok(())
        });
        // the accounts couldn't be saved, so this one is still there: its library goes back too
        if done.is_err() && moved {
            let _ = fs::rename(&aside, &dir);
        }
        if done.is_err() && written {
            let _ = fs::remove_file(&file);
        }
        done
    }
}

/// A file only the server's own user may read, made when it isn't there yet.
pub fn private(path: &Path) -> std::io::Result<fs::File> {
    let mut o = fs::OpenOptions::new();
    o.create(true).truncate(false).write(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut o, 0o600);
    o.open(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("hako-people-{name}-{}", random(6)));
        fs::create_dir_all(&d).unwrap();
        d
    }
    const PW: &str = "correct horse";
    fn open(d: &Path) -> People {
        People::new(d, Arc::new(Store::open(d).unwrap()))
    }

    #[test]
    fn the_first_account_is_the_admin_and_there_is_only_one_first() {
        let d = place("first");
        let p = open(&d);
        assert!(p.none_yet().unwrap());
        assert!(p.first("ann", "short", "").is_err() && p.first(" ", PW, "").is_err());
        let s = p.first(" Ann ", PW, "Firefox").unwrap();
        let l = p.login(Some(&s), None).unwrap().unwrap();
        assert!(l.person.admin && l.person.first && l.person.name == "Ann" && l.person.dir(&d) == d);
        assert!(p.first("bob", PW, "").is_err() && !p.none_yet().unwrap());
        let file = fs::read(d.join("hakobune.db")).unwrap();
        let has = |t: &str| file.windows(t.len()).any(|w| w == t.as_bytes());
        assert!(!has(PW) && !has(&s) && has("$argon2id$"));
        #[cfg(unix)]
        assert_eq!(std::os::unix::fs::PermissionsExt::mode(&fs::metadata(d.join("hakobune.db")).unwrap().permissions()) & 0o777, 0o600);
        // opened again it's the same
        assert!(open(&d).login(Some(&s), None).unwrap().is_some());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_damaged_or_missing_file_is_never_an_empty_one() {
        let d = place("damaged");
        open(&d).first("ann", PW, "").unwrap();
        // the database is gone, the note says there were accounts
        fs::remove_file(d.join("hakobune.db")).unwrap();
        assert!(Store::open(&d).is_err() && Store::open(&d).is_err());
        for bad in ["", "{", "{\"version\":1,\"people\":[]}", "{\"version\":9,\"people\":[]}", "{\"version\":1}"] {
            fs::write(d.join("accounts.json"), bad).unwrap();
            assert!(Store::open(&d).is_err(), "{bad}");
            assert_eq!(fs::read_to_string(d.join("accounts.json")).unwrap(), bad);
        }
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn accounts_from_before_the_database_are_taken_in() {
        let d = place("before");
        let (hash, t) = (hashed(PW).unwrap(), now());
        let old = serde_json::json!({ "version": 1, "people": [
            { "id": "a", "name": "ann", "admin": true, "first": true, "password": hash, "made": 1 },
            { "id": "b", "name": "bob", "admin": false, "oidc": ["https://auth.example", "7"], "made": 2 }],
            "sessions": [{ "id": "s", "hash": sha("cookie"), "person": "a", "agent": "Firefox", "made": t, "seen": t }],
            "tokens": [{ "id": "t", "hash": sha("token"), "person": "b", "name": "pc", "made": t, "seen": t }],
            "shares": [{ "owner": "a", "person": "b", "edit": true }] });
        fs::write(d.join("accounts.json"), old.to_string()).unwrap();
        for _ in 0..2 {
            let p = open(&d);
            assert!(p.sign_in("ann", PW, "x", "").is_ok() && p.oidc(&("https://auth.example".into(), "7".into()), "", false, "").unwrap().is_some());
            assert!(p.login(Some("cookie"), None).unwrap().unwrap().person.first && p.login(None, Some("token")).unwrap().unwrap().person.id == "b");
            assert!(p.shared("a", "b").unwrap().unwrap().1);
            // a server from before the database reads this as "from a newer version" and lets nobody in
            let note: serde_json::Value = serde_json::from_slice(&fs::read(d.join("accounts.json")).unwrap()).unwrap();
            assert!(note["version"] == 2 && !note.to_string().contains("argon2"));
        }
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn wrong_passwords_wait_longer_and_names_are_not_told() {
        let d = place("wrong");
        let p = open(&d);
        p.first("ann", PW, "").unwrap();
        let wrong = p.sign_in("ann", "nope", "a", "").unwrap_err();
        assert_eq!(wrong, p.sign_in("nobody", "nope", "b", "").unwrap_err());
        assert!(p.sign_in("ANN", PW, "a", "").is_ok());
        for _ in 0..5 {
            assert!(matches!(p.sign_in("ann", "nope", "a", ""), Err(No::Said(_))));
        }
        assert!(matches!(p.sign_in("ann", PW, "a", ""), Err(No::Wait(_))));
        // from somewhere else the right password still works
        assert!(p.sign_in("ann", PW, "c", "").is_ok());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn an_invite_works_once_and_signs_the_rest_out() {
        let d = place("invite");
        let p = open(&d);
        let ann = p.first("ann", PW, "").unwrap();
        let (bob, code) = p.add("Bob", false).unwrap();
        assert!(p.add("bob", false).is_err() && p.sign_in("bob", "", "x", "").is_err());
        assert_eq!(p.invited(&code).unwrap().name, "Bob");
        let s = p.accept(&code, "bobs password", "").unwrap();
        assert!(p.accept(&code, "another one", "").is_err());
        let t = p.token(&bob, "phone", false).unwrap();
        assert!(p.login(None, Some(&t)).unwrap().is_some() && p.login(Some(&t), None).unwrap().is_none());
        let old = p.invite(&bob).unwrap();
        let again = p.invite(&bob).unwrap();
        assert!(p.accept(&old, "third password", "").is_err());
        p.accept(&again, "third password", "").unwrap();
        assert!(p.login(Some(&s), None).unwrap().is_none() && p.login(None, Some(&t)).unwrap().is_none());
        assert!(p.login(Some(&ann), None).unwrap().is_some());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_new_password_signs_the_other_devices_out() {
        let d = place("new");
        let p = open(&d);
        let a = p.first("ann", PW, "").unwrap();
        let b = p.sign_in("ann", PW, "x", "").unwrap();
        let l = p.login(Some(&a), None).unwrap().unwrap();
        let (app, pc) = (p.token(&l.person.id, "app", false).unwrap(), p.token(&l.person.id, "pc", true).unwrap());
        assert!(p.new_password(&l, "wrong", "a new password", "x").is_err());
        p.new_password(&l, PW, "a new password", "x").unwrap();
        let on = |c, t| p.login(c, t).unwrap().is_some();
        assert!(on(Some(a.as_str()), None) && !on(Some(b.as_str()), None) && on(None, Some(app.as_str())) && !on(None, Some(pc.as_str())));
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn people_are_removed_but_their_library_stays() {
        let d = place("remove");
        let p = open(&d);
        let a = p.first("ann", PW, "").unwrap();
        let ann = p.login(Some(&a), None).unwrap().unwrap().person.id;
        let (bob, code) = p.add("bob", true).unwrap();
        assert!(p.set_admin(&ann, false).is_err(), "bob is an admin too, but can't sign in yet");
        let s = p.accept(&code, PW, "").unwrap();
        let (dir, aside) = (d.join("people").join(&bob), d.join("people").join(format!("removed-{bob}")));
        fs::create_dir_all(dir.join("covers")).unwrap();
        p.store.replace(&bob, &dir, "{\"games\":[{\"id\":\"a\"}]}").unwrap();
        assert!(p.remove(&ann, &ann).is_err() && p.remove(&bob, &ann).is_err());
        p.set_admin(&bob, false).unwrap();
        assert!(p.set_admin(&ann, false).is_err());
        // the library can't be set aside: account and library both stay
        fs::create_dir_all(aside.join("covers")).unwrap();
        assert!(p.remove(&ann, &bob).is_err() && dir.join("covers").exists() && !dir.join("library.json").exists());
        assert!(p.login(Some(&s), None).unwrap().is_some() && p.store.library(&bob, &dir, crate::store::Reader::Owner).unwrap().unwrap().text.contains("\"a\""));
        fs::remove_dir_all(&aside).unwrap();
        p.remove(&ann, &bob).unwrap();
        assert!(p.login(Some(&s), None).unwrap().is_none() && p.store.library(&bob, &dir, crate::store::Reader::Owner).unwrap().is_none() && !dir.exists());
        assert_eq!(fs::read_to_string(aside.join("library.json")).unwrap(), "{\"games\":[{\"id\":\"a\"}]}");
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_library_is_shared_one_way_and_ends_with_the_account() {
        let d = place("share");
        let p = open(&d);
        let a = p.first("ann", PW, "").unwrap();
        let ann = p.login(Some(&a), None).unwrap().unwrap().person.id;
        let (bob, _) = p.add("bob", false).unwrap();
        assert!(p.shared(&ann, &bob).unwrap().is_none());
        assert!(p.share(&ann, "carl", false).is_err() && p.share(&ann, "ann", false).is_err());
        p.share(&ann, " BOB ", false).unwrap();
        assert!(!p.shared(&ann, &bob).unwrap().unwrap().1 && p.shared(&bob, &ann).unwrap().is_none());
        p.share(&ann, "bob", true).unwrap();
        assert!(p.shared(&ann, &bob).unwrap().unwrap().1);
        let (to, from) = p.shares(&ann).unwrap();
        assert!(to.len() == 1 && to[0].name == "bob" && from.is_empty() && p.shares(&bob).unwrap().1[0].name == "ann");
        p.unshare(&ann, &bob).unwrap();
        assert!(p.shared(&ann, &bob).unwrap().is_none());
        p.share(&ann, "bob", true).unwrap();
        p.share(&bob, "ann", true).unwrap();
        p.remove(&ann, &bob).unwrap();
        assert!(p.shares(&ann).unwrap() == (vec![], vec![]));
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }

    #[test]
    fn a_login_at_the_provider_belongs_to_one_account() {
        let p = open(&place("oidc"));
        let at = |s: &str| ("https://auth.example".to_string(), s.to_string());
        let who = |s: Option<String>| p.login(s.as_deref(), None).unwrap().unwrap().person;
        let ann = who(p.oidc(&at("1"), "ann", false, "").unwrap());
        assert!(ann.admin && ann.first && ann.password.is_none(), "a new server: the first account");
        assert!(p.oidc(&at("2"), "ann", false, "").unwrap().is_none(), "a matching name is not a matching account");
        let other = who(p.oidc(&at("2"), "Ann", true, "").unwrap());
        assert!(other.id != ann.id && other.name == "Ann 2" && !other.admin && !other.first);
        assert_eq!(who(p.oidc(&at("1"), "renamed", true, "").unwrap()).id, ann.id);
        assert!(p.oidc(&("https://evil.example".into(), "1".into()), "ann", false, "").unwrap().is_none(), "another provider's 1 is somebody else");

        let (_, code) = p.add("Bob", false).unwrap();
        assert!(p.accept_oidc(&code, &at("1"), "").is_err(), "Ann's login can't become Bob's too");
        let bob = who(p.accept_oidc(&code, &at("3"), "").ok());
        assert!(bob.name == "Bob" && p.accept_oidc(&code, &at("4"), "").is_err(), "an invite works once");
        assert!(p.connect(&bob.id, &at("1")).is_err());
        assert!(p.disconnect(&bob.id).is_err(), "the only way in stays");
        assert!(p.sign_in("Bob", "", "a", "").is_err(), "no password is not an empty password");
        let code = p.invite(&bob.id).unwrap();
        p.accept(&code, "bobs password", "").unwrap();
        p.disconnect(&bob.id).unwrap();
        assert!(p.oidc(&at("3"), "Bob", false, "").unwrap().is_none());
    }

    #[test]
    fn a_reset_from_the_command_line_is_noticed() {
        let d = place("reset");
        let server = open(&d);
        server.first("ann", PW, "").unwrap();
        let code = open(&d).invite_by_name("ANN").unwrap();
        assert_eq!(server.invited(&code).unwrap().name, "ann");
        assert!(open(&d).invite_by_name("eve").is_err());
        let _ = fs::remove_dir_all(d); // Windows keeps an open database
    }
}
