# Changelog

Every change worth knowing, newest first. Versions follow `major.minor.patch`; a release is a git tag `vX.Y.Z`.

## Unreleased

### Fixed
- The side panel scrolled only its fields and kept the previous item's position, hiding the Title: now the whole panel
  scrolls and every item opens at the top.

### Added
- **Wall**, the main view and what the app opens on: covers only, packed edge to edge in a honeycomb, endless in every
  direction. Drag (mouse or finger) or scroll any way; a flick keeps gliding and slows down; covers are full size in
  the middle and smaller toward the edges; hovering (or pressing, on a touchscreen) shows title and platform; a click
  or tap opens it, a tap during a glide only stops it. Arrow keys move one cover, Enter opens the one in the middle.
  With reduced motion: no shrinking and no glide.
- Touchscreens: covers react the moment they're pressed, no grey tap flash, no double-tap zoom delay, no hover effects
  left stuck after a tap.
- One app with two collections, Games and Books (tabs at the top), each with its own fields for physical copies.
- Grid of covers and a sortable List as the other two views; search; sort by any column or by recently added.
- Side panel from the right to add and edit: changes save by themselves, Esc closes, arrow keys go to the next item;
  Delete asks a second time on the button itself.
- Your own cover photo per item (scaled down to keep the folder small).
- Data is saved in a "Memory Archive Data" folder next to the app (library.json + covers/), so the app and its data move
  together; installed copies keep it in the system's app data folder instead. The previous save is kept as
  library.json.bak.
- Clean, neutral look that follows the system's light or dark mode.
- Project start: Tauri 2 shell, the app icon (the zangetsu eye), and builds for Windows, macOS and
  Linux on GitHub Actions.
