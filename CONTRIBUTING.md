# Working on Hakobune

Design decisions: [DESIGN.md](DESIGN.md). Versions: `tools/version.py X.Y.Z` starts a release; the rules for which number goes up are at the top of [CHANGELOG.md](CHANGELOG.md).

## Layout

| Path | What |
|---|---|
| `ui/` | The interface (HTML, CSS, JS); no build step |
| `src-tauri/` | The desktop shell (Rust): window, file access, packaging |
| `src-tauri/icons/` | App icons, drawn by `packaging/icon/make.html`, then `npx tauri icon` |
| `tools/` | `version.py` sets the version; `test-ui.cjs` checks the interface in headless Chromium |
| `.github/workflows/build.yml` | Builds for all three systems on every push to `main` |

## Where the library is

A portable copy keeps it in `Hakobune Data` next to the app. An installed one uses the system's app data folder
(`space.zangetsu.memoryarchive`, from its first name, so that libraries stay where they are); the status bar shows which. In it: `library.json`, `library.json.bak` (the save before), `covers/`,
`Exports/`, `Game list/`, and `Backups/`: one copy a day, and any version that was damaged or changed outside the app. To go back to a
backup, close the app and put the copy in place of `library.json`.

## Working on it locally

The interface can be opened straight in a browser (`ui/index.html`) for layout work; data then lives in the browser.
Running the real app locally needs Rust and the Tauri prerequisites (https://tauri.app/start/prerequisites/), then
`npm ci` and `npm run tauri dev`.

Tests: `cargo test` in `src-tauri/` (files, imports, game list) and `node tools/test-ui.cjs` (interface).
