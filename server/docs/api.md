# Server API (v1)

What the server answers under `/api/v1`. The Hakobune interface uses exactly this, nothing hidden. **It isn't stable yet:**
it may still change while the server is in pre-alpha.

## Rules

- Every request that changes something (`PUT`, `POST`, `DELETE`) needs the header `X-Hakobune: 1`; without it the answer
  is `403`. A plain form or another website's page can't send that header without asking first, and the server never agrees.
- Requests by a name the server wasn't told about (`HAKOBUNE_HOSTS`) get `421`.
- Errors come back as a plain sentence with a `4xx` or `5xx` status.
- Everything needs a login, or the answer is `401`. Only `GET info` and signing in work without one.
- Wrong passwords have to wait after a few tries: `429` with `Retry-After`.

## Signing in

**A script or another app** uses a token, made under Settings, Account: `Authorization: Bearer hakobune_…`. It opens the library
of the person who made it, and nothing about accounts (`403`).

```sh
curl -H "Authorization: Bearer hakobune_…" http://192.168.1.10:8550/api/v1/library
```

**A browser** has a cookie, `hakobune` (`__Host-hakobune` over HTTPS), which ends after 30 days without a visit.

| Request | Answer |
|---|---|
| `GET /api/v1/session` | `{"first":…,"person":…,"passwords":…,"url":…,"oidc":…}`: `first` is true while there are no accounts; `person` is `{"id","name","admin"}` or null. |
| `POST /api/v1/session` | Body `{"name","password"}`. `204` with the cookie. |
| `DELETE /api/v1/session` | Signs out: this browser, or the token that was sent. |
| `POST /api/v1/session/first` | Body `{"name","password"}`. Makes the first account, once. |
| `POST /api/v1/session/invite` | Body `{"code"}`: `{"name","new"}`, whose invite it is. With `password` too: uses it and signs in. |
| `POST /api/v1/oidc/start` | Body `{}`, `{"for":"invite","code"}` or `{"for":"link","password"}`. `{"url"}`: where the browser goes. It comes back to `GET /api/v1/oidc/callback`. |

**An app on the same computer** can sign in through the browser, as the desktop app does (`core/src/signin.rs`). It
listens on `127.0.0.1`, and opens `<server>/#app=<port>.<challenge>.<state>.<name>`: the challenge is the SHA-256 of a random
secret, base64url without padding (PKCE, S256); the state is random, 16 to 64 characters; the name is the computer's, percent-encoded
and without dots. After Allow the browser opens `http://127.0.0.1:<port>/?state=…&code=…`, or `error=cancelled` in place of the code. The app checks the state and sends
`POST /api/v1/session/app` with `{"code","verifier"}` within two minutes; the answer is `{"token","person"}`.

A page or app that holds one person's library sends that person's id as `X-Hakobune-Person`. When somebody else is signed in, the
answer is `401` and nothing is saved.

## Account and people

Only with the cookie. People is for admins.

| Request | Answer |
|---|---|
| `GET /api/v1/account` | Name, whether there's a password and an OIDC login, signed-in browsers and tokens. |
| `PUT /api/v1/account/password` | Body `{"old","new"}`. Signs the other browsers and desktop apps out. |
| `DELETE /api/v1/account/oidc` | Disconnects the OIDC login. |
| `POST /api/v1/account/tokens` | Body `{"name"}`. `{"token"}`, shown only this once. |
| `POST /api/v1/account/apps` | Body `{"challenge","name"}`. `{"code"}`: Allow was pressed for an app. |
| `DELETE /api/v1/account/devices/<id>` | Signs a browser, app or token out. |
| `GET /api/v1/people` | Everybody: id, name, admin, whether they have signed in yet. |
| `POST /api/v1/people` | Body `{"name","admin"}`. `{"id","code"}`; the invite link is `<server>/#invite=<code>`. |
| `POST /api/v1/people/<id>/invite` | `{"code"}`: a new link. The old one ends. |
| `PUT /api/v1/people/<id>` | Body `{"admin":true}` or `false`. |
| `DELETE /api/v1/people/<id>` | Removes the account and keeps its library on the server. |

## Sharing

Only with the cookie. Everybody decides about their own library.

| Request | Answer |
|---|---|
| `GET /api/v1/account/shares` | `{"to":[…],"from":[…]}`, each `{"id","name","edit"}`: who may open this library, and whose libraries this person may open. |
| `POST /api/v1/account/shares` | Body `{"name","edit"}`: lets that account open this library; with `edit` true also change it. Again with the same name changes `edit`. |
| `DELETE /api/v1/account/shares/to/<id>` | Stops sharing with them. |
| `DELETE /api/v1/account/shares/from/<id>` | Leaves their library. |

A shared library answers at `/api/v1/shared/<owner's id>/…`, with everything under Library (except `info`) and Covers below.
Titles come without `history` and `passport`, and pictures whose names start with `history-` aren't there. What is sent for a title
keeps both as its owner has them; new entries in `history` are added.

## Passports

A title with a `passport` (22 to 64 letters, digits, `-` or `_`, at random) can be read by anybody who has that code, without signing in:

| Request | Answer |
|---|---|
| `GET /api/v1/passport/<code>` | `{"tab":"games","item":{…},"pictures":["name"]}`: only what describes the title. No prices, people, dates, notes or history. `404` when no title has that code. |
| `GET /api/v1/passport/<code>/<name>` | One of those pictures. |

`passport.html#<code>` shows it.
`403`: it may only be looked at, or a token was used. `410`: it isn't shared, or not any more.

## Library

| Request | Answer |
|---|---|
| `GET /api/v1/info` | `{"app":"Hakobune","version":"0.23.0","logins":true,"source":"https://…"}`: its version and where its source code is; signed in also `data`, the folder of this library. |
| `GET /api/v1/library` | `204` when there's no library yet, else `{"text":…,"note":…,"seen":…}`: `text` is the library as JSON; `note` is empty, or says why an earlier version was opened (a `library.json` that was taken in was damaged); `seen` is the library's fingerprint. |
| `PUT /api/v1/library` | Body: the library as JSON (an object, up to 64 MB). Headers: `X-Hakobune-Seen` (the `seen` you last got), `X-Hakobune-Date` (today, `YYYY-MM-DD`, for the daily backup), `X-Hakobune-Merge: 1` (you can combine, see below) and `X-Hakobune-Keep: 1` (keep the version this save replaces in Backups). Answer: `{"other":…,"seen":…}`; `other` is empty, or names the kept version. |
| `GET /api/v1/library/seen` | `{"seen":…}`, or `204` when there's no library yet: a quick way to ask whether anything changed. |
| `GET /api/v1/library/changes?since=<seen>` | What changed since the version with that fingerprint: `{"changes":…,"seen":…}`, see below. The whole library, as `GET /api/v1/library` gives it, when the server doesn't know that version (any more: it remembers the last 500 saves). `204` when there's no library yet. |
| `PATCH /api/v1/library` | Body: only the changes, see below. Headers as with `PUT`; `X-Hakobune-Merge` isn't needed. Answer as with `PUT`. |

When the library changed since your `seen`, nothing is saved and the answer is `409`: with `X-Hakobune-Merge: 1` it holds
the library as it is now, in the form `GET /api/v1/library` gives it, else a sentence. Combine it with yours, starting
from the version both came from, and send the result with the new `seen`. Hakobune's rules are in `ui/merge.js`; send
`X-Hakobune-Keep: 1` when your version replaces something the other side had changed too.

### Changes

What makes one version of a library the next, in both directions:

```json
{
  "names": ["version", "lists", "games", "movies"],
  "values": { "version": 2 },
  "lists": { "games": { "put": [{ "id": "a", "title": "Ico" }], "gone": ["b"], "order": ["c", "a"], "count": 2 } }
}
```

- `names`: the library's whole top level, in its order. What isn't in `values` or `lists` stays as it was.
- `values`: parts that are replaced as a whole. A list that wasn't there before goes here too.
- `lists`: for lists of things that each have an `id` of their own. `put` holds the new and changed ones, complete; `gone` the
  ids of the deleted ones; `order` all ids, needed only when it isn't the old order with the new ones after it; `count` how
  many there are then.

`PATCH` answers `409` when the library changed since your `X-Hakobune-Seen`, with what `library/changes` gives for it: combine
that with yours and send again. It answers `422` when the changes don't fit the library it has: send the whole one with `PUT`.
`ui/merge.js` has both sides of this (`changes`, `apply`).

### Format

The server keeps each title as it was sent, without the spaces between. The library's format is the desktop app's `library.json`: an object with `version` and one list per tab (`games`,
`consoles`, `movies`, `music`, `books`, `comics`) plus `lists` (your collections).

## Covers

Cover names are plain file names (letters, digits, `.`, `-`, `_`; up to 80 characters). A changed picture gets a new
name, so covers can be cached for good.

| Request | Answer |
|---|---|
| `GET /api/v1/covers` | The names of all covers and photos: `["…"]`. |
| `GET /api/v1/covers/<name>` | The picture. |
| `PUT /api/v1/covers/<name>` | Body: the picture's bytes (up to 40 MB). `204`. |
| `DELETE /api/v1/covers/<name>` | Removes the picture and its small copy. `204`. |
| `GET /api/v1/covers/small` | The names that have a small copy: `["…"]`. |
| `GET` / `PUT /api/v1/covers/small/<name>` | A small copy (360 px tall), made by the interface. |

## Look-ups

The services Hakobune looks things up in don't let web pages read their answers, so the server asks for the page. Only
these services and their picture servers are reachable, only over HTTPS.

| Request | Answer |
|---|---|
| `POST /api/v1/fetch/text` | Body: `{"url":…,"auth":…,"body":…}` (`auth`: a bearer token; `body`: JSON to POST). The service's answer as text, up to 2 MB. |
| `GET /api/v1/fetch/image?url=…` | A cover picture from a look-up, up to 15 MB. |
| `GET /api/v1/search?site=…&q=…` | `{"url":…}`: the address of a store's search ("Search on…"). |

## Game list and imports

| Request | Answer |
|---|---|
| `GET /api/v1/games/status` | Whether the game list (LaunchBox Games Database) is downloaded, and how a download is going. |
| `POST /api/v1/games/fetch?date=YYYY-MM-DD` | Starts downloading the game list (about 110 MB). `204`. |
| `GET /api/v1/games/platform?name=…` | One platform's games. |
| `POST /api/v1/import` | Body: a zipped CSV or a GAMEYE backup (up to 250 MB). The rows as JSON. |
