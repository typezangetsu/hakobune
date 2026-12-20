# Hakobune (箱舟)

<img src="packaging/art/hakobune.png" alt="箱 HAKOBUNE" width="400">

A portable desktop app for cataloguing physical collections: games, consoles, movies and TV, music,
books and graphic novels. The library is one folder, so it can be moved, backed up or given to someone as a whole. Works offline; looking up titles and covers online
is optional.

Windows, macOS and Linux. Built with [Tauri 2](https://tauri.app) (Rust) and a plain HTML/CSS/JS interface.

Design decisions: [DESIGN.md](DESIGN.md) · what changed: [CHANGELOG.md](CHANGELOG.md) · stage: pre-alpha, versions with `tools/version.py`

Titles, covers and details come from services that are free to ask, each with its own rules: Wikipedia and Wikidata, TVmaze,
[MusicBrainz](https://musicbrainz.org) and the Cover Art Archive, Deezer, [Open Library](https://openlibrary.org), the
[Grand Comics Database](https://www.comics.org) (CC BY-SA 4.0), AniList and the LaunchBox Games Database; with keys of your own
also TMDB, TheTVDB, OMDb and PriceCharting.

## Layout

| Path | What |
|---|---|
| `ui/` | The interface (HTML, CSS, JS); no build step |
| `src-tauri/` | The desktop shell (Rust): window, file access, packaging |
| `src-tauri/icons/` | App icons, drawn by `packaging/icon/make.html`, then `npx tauri icon` |
| `tools/` | `version.py` sets the version; `test-ui.cjs` checks the interface in headless Chromium |
| `.github/workflows/build.yml` | Builds for all three systems on every push to `main` |

## Getting a build

Download a version from the **Releases** page. Every push to `main` builds on GitHub Actions, and each version's files are
put on Releases from that build.

- Windows: the setup `.exe` installs it; the portable `.exe` runs as is. Not signed, so SmartScreen asks: More info → Run anyway.
- macOS: the `.dmg` (one app for Intel and Apple silicon). Not notarized, so the first start needs System Settings → Privacy &
  Security → Open Anyway.
- Linux: the `.AppImage` runs as is; `.deb` and `.rpm` install it; `packaging/arch/PKGBUILD` makes a pacman package.

## Where the library is

A portable copy keeps it in `Hakobune Data` next to the app. An installed one uses the system's app data folder
(`space.zangetsu.memoryarchive`, from its first name, so that libraries stay where they are); the status bar shows which. In it: `library.json`, `library.json.bak` (the save before), `covers/`,
`Exports/`, `Game list/`, and `Backups/`: one copy a day, and any version that was damaged or changed outside the app. To go back to a
backup, close the app and put the copy in place of `library.json`.

## Testing and helping

Something broken or odd: open an issue with a screenshot, what you clicked, and the version from the bottom right corner.
Changes are welcome as pull requests against `main`; say what it fixes and how you checked it.

## Working on it locally

The interface can be opened straight in a browser (`ui/index.html`) for layout work; data then lives in the browser.
Running the real app locally needs Rust and the Tauri prerequisites (https://tauri.app/start/prerequisites/), then
`npm ci` and `npm run tauri dev`.

Tests: `cargo test` in `src-tauri/` (files, imports, game list) and `node tools/test-ui.cjs` (interface).
