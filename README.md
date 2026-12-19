# Memory Archive

A portable desktop app for cataloguing physical collections: **Games** and **Books**. Everything stays in one folder
next to the app, so it can be moved, backed up or given to someone as a whole. Works offline; looking up titles and
covers online is optional.

Windows, macOS and Linux. Built with [Tauri 2](https://tauri.app) (Rust) and a plain HTML/CSS/JS interface.

Design decisions: [DESIGN.md](DESIGN.md) · what changed: [CHANGELOG.md](CHANGELOG.md) · stage: pre-alpha, versions with `tools/version.py`

## Layout

| Path | What |
|---|---|
| `ui/` | The interface (HTML, CSS, JS); no build step |
| `src-tauri/` | The desktop shell (Rust): window, file access, packaging |
| `src-tauri/icons/` | App icons, drawn by `packaging/icon/make.html`, then `npx tauri icon` |
| `.github/workflows/build.yml` | Builds for all three systems on every push to `main` |

## Getting a build

Every push to `main` builds on GitHub Actions: open the run under **Actions** and download the file for your system
from **Artifacts**. A tag like `v0.2.0` also creates a draft release with the installers.

- Windows: `memory-archive.exe` runs as is (portable); the `.msi` / setup `.exe` install it.
- macOS: the `.dmg` (one app for Intel and Apple silicon). Unsigned for now: right-click → Open the first time.
- Linux: the `.AppImage` runs as is; `.deb` and `.rpm` install it.

## Working on it locally

The interface can be opened straight in a browser (`ui/index.html`) for layout work; data then lives in the browser.
Running the real app locally needs Rust and the Tauri prerequisites (https://tauri.app/start/prerequisites/), then
`npm ci` and `npm run tauri dev`.
