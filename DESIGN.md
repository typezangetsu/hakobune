# Memory Archive

One portable desktop app, **Memory Archive**, for physical collections: Games, Consoles and Books, each its own
collection inside the app, switched with a tab at the top. Name from Kingdom Hearts (Castle Oblivion / Re:coded).
Changed 2026-11-06 (evening): one app instead of two (Games and Books apps), so there is one thing to install, move and
back up.

## Decided (2026-11-06)

- **Shell:** Tauri 2 (Rust). Private GitHub repo; GitHub Actions builds Windows, macOS and Linux (portable builds +
  installers). The changelog lives in the repo.
- **Collections:** Games | Consoles | Books tabs (Consoles added 2026-11-06: maker, model number, edition/colour,
  region, serial, condition, completeness, modified, storage); in Settings each can be hidden, at least one stays, so
  someone who only has books sees only Books; search, filters, Wishlist, Lent and Stats work per collection, plus a combined
  Stats view.
- **Data:** inside the app's own folder (library.json holding both collections + covers/), so it moves, backs up and can be given away as one
  folder. Backup = one file with everything (covers included); restore merges; CSV export for spreadsheets.
- **Metadata (optional, when online):** books from Open Library (ISBN or title), games from Wikidata/Wikipedia. No API keys
  built in. Offline: fill in by hand; everything stored locally.
- **Physical-only fields.** Games: platform, edition, region, condition, completeness, bought from/on, price, notes, own
  photo. Books: author, series, format, edition, language, pages, ISBN, condition, bought from/on, price, notes, own photo.
- **Main view:** the Wall (below) by default; Wall | Grid | List switch (List is a sortable table).
- **Wall view** (2026-11-06, the default view): next to Grid | List. The whole window is covers only, no text, packed
  edge to edge like the Apple Watch app honeycomb: covers are full size in the middle and shrink toward the edges, and
  the field loops in both directions (scroll or drag up, down, left, right forever, the "360 carousel"), carrying
  momentum when flicked. Hovering a cover (or keyboard focus) shows its title and platform; clicking opens the side
  panel. It fills up as the collection grows. With reduced motion: a plain scrolling wall, no shrinking or momentum.
- **Look:** clean neutral by default, light and dark following the system; optional hollow.men styling in two variants,
  Yellow and B&W.
- **Item detail:** side panel from the right; Esc closes, arrow keys go to the next item; editing in the same panel.
- **Extras:** Lent to… (who, since when, "lent out" filter), Wishlist (kept apart from owned), Barcode scan (webcam or
  typed/pasted on desktop), Stats (per platform/format, money spent, growth over time).

## Planned (2026-11-06)

- **PriceCharting.** Free for everyone: an "Open on PriceCharting" link per item (a search for title + platform), no
  account needed. Optional, for people with a paid PriceCharting subscription: paste their own API token in Settings;
  each item can then be matched to a PriceCharting product (by title + platform, or by barcode/UPC), and its current
  loose / complete / new price is shown, picked by the item's completeness, with the collection's total value in
  Stats and a "Refresh values" action. The API only has current prices (no history) and its terms require stored
  prices to be deleted when the subscription ends: prices live apart from the user's own data and are cleared when the
  token is removed. Never a built-in token.
- **Library import.** CSV with a column-matching step (spreadsheets, other apps' exports, PriceCharting collection
  CSVs), plus the app's own backup file. Duplicates (same title + platform) are offered for skipping.

## Later

- Phone: Tauri 2 Android build with the official barcode-scanner plugin (companion scanner or full app; undecided).
  iOS would need a Mac and an Apple developer account.

## Status

- 2026-11-06: first working version: Games | Books, Grid | List, search and sort, side panel with autosave, own cover
  photos, portable data folder (Rust side in src-tauri/src/lib.rs); the Wall as the default view; touch: press feedback,
  tap to open, flick to glide. Next: online lookup (Open Library, Wikidata),
  backup/restore and CSV, Lent to, Wishlist, Stats, barcode, the hollow.men themes.
