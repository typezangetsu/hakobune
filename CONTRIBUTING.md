# Working on Hakobune

Design decisions: [DESIGN.md](DESIGN.md). Versions: `tools/version.py X.Y.Z` starts a release; the rules for which number goes up are at the top of [CHANGELOG.md](CHANGELOG.md).

## Layout

| Path | What |
|---|---|
| `ui/` | The interface (HTML, CSS, JS); no build step |
| `games/` | Our own game list: what the LaunchBox list lacks, see its [README](games/README.md) |
| `core/` | The shared core (Rust): data folder, look-ups, game list, imports; used by the desktop app and the server |
| `src-tauri/` | The desktop shell (Rust): window, where the data folder is, packaging |
| `server/` | The server (Rust): `src/main.rs` the API and the page, `src/people.rs` accounts, `src/oidc.rs` signing in with a provider; `docs/api.md`, `Dockerfile`, `packaging/`, its tests in `tools/`. `vendor/tiny_http` has changes, each marked "Hakobune" |
| `src-tauri/icons/` | App icons, drawn by `packaging/icon/make.html`, then `npx tauri icon` |
| `tools/` | `version.py` sets the version; `test-ui.cjs` and `test-library.cjs` check the interface in headless Chromium, `test-merge.cjs` the rules for combining two copies of a library (`ui/merge.js`), `test-item.cjs` those for what's included and the history (`ui/item.js`) |
| `ui/licenses.txt` | The license and the notices of every library and font, written by `tools/licenses.py`. Run that after a change to a `Cargo.lock`, `ui/vendor` or `ui/fonts` |
| `.github/workflows/build.yml` | Builds and tests the app and the server for all three systems on every push to `main`; `image.yml` publishes the Docker image with a release |

## Where the library is

A portable copy keeps it in `Hakobune Data` next to the app. An installed one uses the system's app data folder
(`space.zangetsu.memoryarchive`, from its first name, so that libraries stay where they are); the status bar shows which. In it: `library.json`, `library.json.bak` (the save before), `covers/`,
`Exports/`, `Game list/`, and `Backups/`: one copy a day, and any version that was damaged or changed outside the app. To go back to a
backup, close the app and put the copy in place of `library.json`.

## Working on it locally

The interface can be opened straight in a browser (`ui/index.html`) for layout work; data then lives in the browser.
Running the real app locally needs Rust and the Tauri prerequisites (https://tauri.app/start/prerequisites/), then
`npm ci` and `npm run tauri dev`.

Tests: `cargo test` in `core/` (files, imports, game list) and `src-tauri/`; `node tools/test-ui.cjs` and `node tools/test-library.cjs` (interface), `python3 games/check.py` (our game list), `node tools/test-merge.cjs` (combining).

The server needs only Rust: `cargo run` in `server/` starts it on port 8550 with its library in `server/hakobune-data`. Tests: `cargo test` there,
and `node server/tools/test-….cjs server/target/release/hakobune-server` (what each one needs is in its first lines).

## Licensing of contributions

- Contributions are made under `AGPL-3.0-or-later`, including the [exception for app stores](LICENSE-EXCEPTION.md).
- You keep the copyright to what you write. There is no CLA.
- Sign off each commit with `git commit -s`. The line it adds says that you wrote the change or may pass it on under this license
  (the [Developer Certificate of Origin](https://developercertificate.org)).
- A new dependency needs a license that fits the AGPL. The mobile apps can't contain third-party code under the GPL, AGPL or
  LGPL, as the exception for app stores can't cover it, so `core/` and `ui/` can't either.
