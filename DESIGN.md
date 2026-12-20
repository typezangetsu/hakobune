# Hakobune (箱舟, "ark", written "box boat"; Hako until 0.13.0, Memory Archive until 0.9.0)

One portable desktop app, **Hakobune**, for physical collections: Games, Consoles, Movies & TV, Music, Books and Graphic novels, each its own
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
- **Metadata (optional, when online):** books from Open Library (ISBN or title), games from the LaunchBox Games Database (local copy, boxes per platform and region), the rest from Wikipedia/Wikidata/TVmaze. With the user's own keys also TMDB, TheTVDB (movies, series) and OMDb (IMDb and Rotten Tomatoes ratings). Blu-ray.com is a link only: it has no API and its robots.txt closes the search to programs. No API keys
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

- **PriceCharting** (decided 2026-11-06: the user has no subscription). An "Open on PriceCharting" link per item (a
  search for title + platform), free, no account. The paid-API price lookup (user's own token, current prices only,
  prices deleted when the subscription ends) stays a maybe for other users, not built now.
- **Library import**, in this order: spreadsheets (CSV, with a column-matching step), PriceCharting (its free
  collection tracker exports the collection from account settings → "export collection"), GAMEYE (its export to a
  spreadsheet; owned / wishlist / for-sale lists, regions since v5). Plus the app's own backup file. Duplicates (same
  title + platform) are offered for skipping. Before building each importer: a real export file from the user, since
  neither PriceCharting nor GAMEYE documents its columns.

## Later

- Self-hosting (asked for 2026-11-06): the same app as a web app on a server, with Docker Compose or bare metal. Plan:
  the Store layer gets a third backend (HTTP to a small server, likely the same Rust code built as a standalone
  binary serving ui/ and the data folder), so desktop, Docker and bare metal share one data format and a library can
  move between them. Login, once it's reachable by more than one person: built-in accounts, or single sign-on with
  Authentik or any other OpenID Connect provider (Authelia, Keycloak, Pocket ID…), or a reverse proxy's forward auth
  (trusted user header, like the hollow.men apps behind NPM + Authentik).
- Phone and tablet (changed 2026-11-06): a PWA instead of a native app. The self-hosted version is installable from the
  browser ("Add to Home Screen") on Android and iOS, with no app store, Mac or developer account; the camera scans
  barcodes in the browser (needs HTTPS, which the self-hosted setup has anyway). Same touch-first Wall.
- Movies & TV: built 2026-11-13 as the fourth collection (movies and series: type, season(s), year, format, edition,
  region, discs, studio, director/creator, condition, purchase details; 2:3 covers).
- Backlog management (asked for 2026-11-13): track what is still unplayed / unread. Per item a status (Backlog,
  Playing / Reading, Finished, Abandoned, plus On hold), with start and finish dates; an "Up next" list the user
  orders by hand; Backlog filters on the Wall, Grid and List; Stats for backlog size over time, finished per year and
  how long items sit in the backlog. Applies to Games and Books (and Movies once it exists); wishlist items stay out.
  Ideas from similar tools (2026-11-13; no Steam or other account linking, everything typed or looked up per item):
  a "Playing now" board, a short Kanban-style column so only a few things are in progress at once; time to beat
  (hours, typed in or looked up from HowLongToBeat, which has no official API) with "shortest first" sorting and the
  backlog's total hours; a score (critic or own rating) to help choose; combined filters (length, score, platform,
  status) to plan what's next; "Pick for me", a random pick from the backlog within the current filters.

## Status

- 2026-11-13: Settings window, VHS appearance, CSV import/export with an example file, online lookup (Open Library,
  Wikidata; covers fetched by the Rust side, hosts allow-listed), hideable collections, Movies & TV, Wall zoom and the 3D
  globe, 100 generated examples.

- 2026-11-06: first working version: Games | Books, Grid | List, search and sort, side panel with autosave, own cover
  photos, portable data folder (Rust side in src-tauri/src/lib.rs); the Wall as the default view; touch: press feedback,
  tap to open, flick to glide. Next: online lookup (Open Library, Wikidata),
  backup/restore and CSV, Lent to, Wishlist, Stats, barcode, the hollow.men themes.
- 2026-12-19: versions (`0.minor.patch`, stage pre-alpha, `tools/version.py`); the Crystal appearance follows the look of the hollow.men sites, not the crystal itself, which is only the app icon.
- 2026-12-20 (0.12.0): Music and Comics & manga as tabs of their own, rather than formats of other tabs: a record has a pressing and
  two conditions, a comic has a volume or issue and perhaps a grade. Photos of an item are files in `covers/` next to the cover, named
  in `photos`; the cover stays one picture, and a photo used as the cover is copied. Music fills in the album by itself; pressings
  are only offered, because guessing the wrong one would put wrong facts in. The Grand Comics Database allows a limited
  number of questions an hour, so its answers are kept while the app is open and it's left alone for half an hour once it says stop.
- 2026-12-20 (0.13.0): Loans is one view for both directions, because the question is the same: what has to go back, and when. A lent item
  is still owned (`lentTo`), so it stays in Collection and its totals; a borrowed one (`borrowed: true`) counts nowhere else and leaves
  the library when it's returned. What a photo is of is kept in `photoKinds`, by file name, with free text allowed. Deezer is only asked
  when MusicBrainz fails, and its label and barcode are left out: they belong to the streaming release, not to the copy on the shelf.
  Comics & manga became Graphic novels (the user's wording); the key in the library stays `comics`.
