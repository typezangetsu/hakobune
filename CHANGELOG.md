# Changelog

Every change worth knowing, newest first. Versions follow `major.minor.patch`; a release is a git tag `vX.Y.Z`.

## Unreleased

### Added
- One app with two collections, Games and Books (tabs at the top), each with its own fields for physical copies.
- Grid of covers and a sortable List; search; sort by any column or by recently added.
- Side panel from the right to add and edit: changes save by themselves, Esc closes, arrow keys go to the next item;
  Delete asks a second time on the button itself.
- Your own cover photo per item (scaled down to keep the folder small).
- Data is saved in a "Memory Archive Data" folder next to the app (library.json + covers/), so the app and its data move
  together; installed copies keep it in the system's app data folder instead. The previous save is kept as
  library.json.bak.
- Clean, neutral look that follows the system's light or dark mode.
- Project start: Tauri 2 shell, the app icon (the zangetsu eye), and builds for Windows, macOS and
  Linux on GitHub Actions.
