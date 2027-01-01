# Changelog

Every change worth knowing, newest first. The app is in **pre-alpha**: anything can still change. Versions (agreed 2026-12-20):
`0.x.y` through pre-alpha and beta, `1.0.0` when it's ready for everyone. The middle number goes up for something new or changed
inside the app (features, views, layout); the last number for fixes and for changes outside the app (installers, texts,
packaging). Every build handed out has its own version and the git tag `vX.Y.Z`. (Builds up to 0.4.0 were handed out under their dates, showed 0.1.0 inside, and were numbered afterwards.)

## Unreleased

## 0.23.0 pre-alpha (2027-01-01)

### Added
- Settings, About: the license, a link to the source code, and the licenses of the libraries and fonts Hakobune is made with.
- Server: the sign-in page and the pages of passports link to the source code. `HAKOBUNE_SOURCE` sets another address, for a
  server that runs a changed version.

### Changed
- Licensed under AGPL-3.0-or-later, with an exception for app stores. Versions up to 0.22.1 stay available under GPL-3.0.
- Every download carries its license and the notices of the libraries in it.
- The mark next to Rotten Tomatoes scores is a red RT.
- Stats is a new page. On top, three graphs to swipe through: smooth lines for your five biggest platforms or formats, by month or
  in total; a row for each of them, to see your phases; and your most valuable covers on the day you bought them. Below, covers
  for what's most valuable, gained most, came in last or is rated best. Arrange lets you move, resize, hide and add boxes, for
  each tab on its own. There are 28 to choose from.
- The check for a new version reads zangetsu.dev.
- The setup from the first start can be run again from Settings, Library. It was called the welcome page and sat in About.
- Backlog: the lists stand under each other when there's little room, titles take up to two lines, and the button that marks
  something as started says Start in place of a play symbol.
- Sumi, Yoru and Tsubaki have new colours, close to the ones before.
- Grid: the scores and your rating stand in a box under the title, with a cell for each. Finished is a tick in the
  cover's top right corner; playing, backlog, paused and dropped are a dot in their own colour at the bottom left.
- The collection tabs have no numbers in front of their names.

### Fixed
- VHS theme: an open sidebar or item panel no longer covers the page.

## 0.22.1 pre-alpha (2026-12-31)

### Fixed
- Passport: on a phone the card was cut off on the right. It now fits the window it's in.
- Globe: a cover can be clicked while the globe still turns slowly after a spin. Before, a click did nothing for up to a second and a half.
- Import: a title whose history has photos gets its other photos back from an export with covers too.
- Sidebar: the name of a new collection or filter is no longer lost when something changes on another device while it's typed.

### Changed
- Wall and globe: drawn once a frame, however often the mouse reports, and each cover takes less work.
- Passport: the card holds still while another window is in use.
- Server: covers and other files go out without a wait of 40 ms each.

## 0.22.0 pre-alpha (2026-12-31)

### Added
- What's included: box, manual and inserts for games, and cables and controller for consoles, each there, missing or not known. Other
  parts can be added by name. Completeness is worked out from them; what was set before is kept.
- History: every item shows when it was bought, finished, lent and sold. Repairs, cleaning and memories can be added, with a date, a
  note, a cost and photos. A loan that ends stays in it. A cost here doesn't count towards what was paid.
- Passport: a holographic trading card for one item, that turns over and catches the light as you move it, to save as a picture or
  print as a plain card. With a server it can have a link and a QR code that open a page for anybody, with its pictures, details and
  what's included. It can be turned off again.
- Rarity: a field to set by hand, from Common to Very rare. The passport takes its colour from the condition, what's included and the
  rarity: steel, emerald, sapphire, amethyst, gold, and all the colours for the finest. Never from the value.
- CSV: columns for what's included and the history.

### Changed
- Server: the history and its photos are never sent to people a library is shared with. The server has to be updated for this too.

### Fixed
- Panel: the cover no longer flickers when the status or the stars are changed.

## 0.21.0 pre-alpha (2026-12-30)

### Changed
- Server: accounts and libraries are kept in a database (`hakobune.db`, SQLite, built in) instead of JSON files, and a save writes
  only the titles that changed. An update moves everything over by itself and keeps the old library in `Backups`. Going back to an
  older version needs a copy of the data folder from before. Pictures and `Backups` stay files, and the desktop app is as it was.
- Browsers and connected apps send only the titles that changed, and fetch only what changed on other devices, instead of the whole
  library each time. An older app or server goes on working with a newer one, with the whole library as before.

### Added
- Server: `hakobune-server export <name> <file>` and `import <name> <file>` write a library to a file and put one back, such as a
  copy from `Backups`.

### Fixed
- Wall and globe: a double click on a cover, or a second click while it glides, no longer leaves it halfway with another cover in the
  middle.

## 0.20.1 pre-alpha (2026-12-29)

### Fixed
- List: a click on a column's name sorts at once and is remembered.
- Goals: a game opens from a goal whichever collection was open before, and the arrow keys go to the goal's next game. Choosing a
  collection, searching or filtering leaves the goal. A goal counts again after the game list is updated, and tries again when
  part of the list couldn't be read. "New goal" starts empty while another goal is being changed, a goal no longer stays over
  another tab, and the bar for ticked titles no longer lies over it.
- Panel: the stars take several presses of an arrow key in a row, and a renamed collection shows its new name.
- Sidebar: a new collection can't get a name that is already taken.
- CSV import: an inch mark, as in 12" LP, no longer swallows the rows after it.
- Sorting: titles without a value for the sorted field stay in order of title.
- Saved filters: one shows as chosen in whichever order its values were ticked.
- Game list: an update that can't be finished leaves the list that was there.
- Connected to a server: covers removed during a sync are no longer sometimes forgotten, and nothing of the connection stays behind
  after Disconnect.
- Server: too many connections at once, or one that breaks off early, no longer stop it from answering. A request with endless
  headers is refused, instead of filling the memory. Removing a person whose account can't be saved puts their library back.

### Changed
- The app rests while it's left alone: the line under the open tab used to have the window drawn ten times a second or more.
- List: with 1,500 titles, searching and sorting take 10 to 20 ms instead of 130 to 500. Only the rows near the window are drawn.
- Opening another tab in the Grid takes a third to half as long, and Stats, the filter menu and opening a title are quicker too.
- Server: the interface is compressed once and not for every visit, so pages open sooner. An app connected to a server no longer
  goes through the whole library every half minute when nothing changed.

## 0.20.0 pre-alpha (2026-12-29)

### Added
- **Sidebar** with your collections, goals, saved filters and platforms, and how much of the collection each platform is. The
  button beside the search opens and closes it.
- **Goals** for games: a series, a platform or both, such as "Every Kingdom Hearts" or "Resident Evil on PlayStation 3". A goal
  shows what you have and what is missing; a missing game goes on the wishlist with one click. Remasters, other editions and
  collections are listed under the first release and don't add to the total, and having one of them counts as having the game.
  "Count it" gives a version a place of its own, and × leaves a game out.
- **Saved filters**: a filter or search kept under a name.
- List: group by platform, status, region and more, with a count and a value for each group, and a Columns menu to choose what's shown.
- **Our own game list** (`games/`), for games the LaunchBox list lacks and for what's in a collection. It starts with Black Ops 6 on
  PlayStation 5 and Dark Souls Trilogy.
- Games and consoles: "Search on" has Game Collecting, which has separate prices for PAL copies.

### Changed
- The panel opens to read: the cover, what it's worth and your copy. Edit turns it into the form.
- Covers: when a game's own platform has no box in the list, the box of the same game on a sister platform is used, and the panel
  says which platform it's from.

## 0.19.1 pre-alpha (2026-12-26)

### Changed
- Settings: the server isn't described as something for home only.

### Fixed
- List: a click on Added, IMDb, Rotten Tomatoes or TMDB starts with the newest or best, as the Sort menu does, and the TMDB
  column hides while no film has a score, like the other two.
- Stats: charts that count titles show whole numbers only on their scale.
- Scan many: closing the window while it adds and pressing Add again no longer adds titles twice.
- Settings kept by the browser that are damaged no longer stop the app from opening.
- Small copies of covers are written whole or not at all, so a cut-off one can't stay.
- Server: the last admin who can sign in can't be made a normal user while the only other admin hasn't used the invite yet.

## 0.19.0 pre-alpha (2026-12-26)

### Changed
- **Hitsu, the server, is part of Hakobune now**: one project, one name and one version for both. Update the app and the server
  together, as 0.18.0 and Hitsu don't work with 0.19.0. The library, accounts, passwords and tokens carry over; the Docker image, the
  package (`hakobune-server`) and the settings (`HAKOBUNE_…`) have new names. What to change:
  [server/README.md](server/README.md#coming-from-hitsu).

### Added
- On the server: **somebody else's library**, when its owner shares it. It opens from the menu next to Collection, to look at or to
  change; a line under the toolbar says whose it is. Sharing is in Settings, Account. The desktop app keeps to your own.

### Fixed
- Windows: the program can be removed without a window, so `winget uninstall --silent` works.
- Adding a title: the cursor no longer jumps to Title when another field is in use already, which on a slow computer cut
  off what was being typed.
- A picture over 15 MB from the web is refused with a message; before, half of it was saved as a broken cover.
- Screen readers: the number of days for the price reminder has a name.

## 0.18.0 pre-alpha (2026-12-24)

### Added
- **Signing in to Hitsu.** Hitsu 0.3.0 has accounts. Connect opens the browser: sign in there, press Allow, and the app is
  connected; it never sees the password. A connection from before asks to sign in once. While signed out, changes are kept
  and sent afterwards.
- On Hitsu: a sign-in page, and Account and People in Settings. The first account is made on the welcome page.

## 0.17.0 pre-alpha (2026-12-23)

### Added
- **Connect to Hitsu** (Settings, Library): the desktop app shares its library with a Hitsu server on the home network, and
  so with a phone and other computers. A full copy stays on the computer, covers included: without the server everything
  goes on working, and changes are sent when it's back. When both sides already have titles, they can be combined, or
  either one used; both are kept in Backups first. The bottom bar shows how the connection is doing.
- **A welcome page** on the first start: what to keep track of and the currency, a theme, the connection to Hitsu, bringing
  in a collection from PriceCharting, GAMEYE or a CSV, and what the parts of the app do. It opens again from Settings, About.
- **Import theme** (Settings, Themes, and the welcome page): a theme from a CSS file.
- More covers are found after an import: names written in another order or with a short form, "Remake", games listed twice,
  and consoles with their colour or size in the name. When only a sister platform has the box, that one can be picked.
- On Hitsu, changes from two devices are combined instead of one replacing the other: rate a game on the phone and edit
  its price on the PC, and both stay. When both changed the same thing, the later one stays and the other version is
  kept in Backups. Something deleted on one device but edited on the other stays.
- On Hitsu, an open page shows changes from other devices within half a minute, and a save that couldn't get through
  goes out by itself when the server is back.

### Fixed
- The scroll bar no longer lies over buttons at the edge of a list (seen on Linux).

## 0.16.1 pre-alpha (2026-12-22)

### Fixed
- A small 0 no longer shows at the bottom of covers without IMDb, Rotten Tomatoes or TMDB scores.
- Look-ups can't be led to a server that isn't one of theirs by an address made to look like it. It matters most on
  Hitsu, where anyone who can reach the server could ask it for such an address.
- Editing a title in a big collection no longer makes the Grid and List pause: with 5,000 games it took over half a second.

## 0.16.0 pre-alpha (2026-12-22)

### Changed
- One layout for every theme: the one Crystal had, now with rounded corners (windows, menus, the Backlog lists and
  the title on the Wall stay square). Themes change colours, rounding and type, and all of them are written in the format your own themes use. Themes: Hakobune (was Crystal), Washi (new, light), Sumi (was Meridian,
  and Standard in the dark), Yoru (was Nightwalker), Tsubaki (was Midnight Magenta) and Cyberpunk, which stays square.
  Kanagawa Wave and Napster are gone, and so are the System, Light and Dark buttons; the theme you had becomes its successor.
- The bottom bar and Stats show plain totals, without counting which items have a price.
- Filter and Sort are two icon buttons, on phones too, where Sort was missing. Pick the same thing to sort by again and the
  order turns around.
- Posters in the Grid show the IMDb, Rotten Tomatoes and TMDB scores, your own rating and a mark for finished, under way,
  paused, dropped or still to do. Backlog shows the scores and your rating too. Settings > Library has a button for each, to show or hide it.
- IMDb and Rotten Tomatoes ratings can't be typed any more: they come from the lookup. TMDB's score is new, with a TMDB key.
  Correct a title's IMDb number and its ratings are fetched again.
- Collection, Wishlist, Loans and Sold stand a little apart from Games, Consoles and the other kinds, without
  numbers beside them (point at one to see its count).
- On a wide window the views (Wall, Grid, List…) always sit beside the search.
- The side panel is tidier: ratings right under the title, and every button beside the cover, which has a cross to remove it.
- Backlog: drag anything between Playing now, Up next and Backlog (with a mouse from anywhere on the line, with a finger by its
  handle), or use the new buttons: start straight from Backlog, and put back what you're playing.
- Pick for me opens like a loot case: covers rush past, slow down and stop on what to play, watch or read next. The colour
  shows how long it has been waiting, gold for three years or more. Click to skip; the sound can be turned off.
- A new theme starts as a copy of the one you're wearing, and can also set the heading colours, the glow and the scanlines.
- On a phone every line of the toolbar is full: all six types on one line, the views as icons beside the search. Covers stay
  two to a row on small phones.
- Backlog with nothing in the collection shows only the invitation to add something.
- About explains the whole name: 箱舟, "ark", written "box boat".
- The desktop app's file and look-up code moved into a shared core (`core/`), ready for Hitsu, the self-hosted server
  (its own repository, first release 0.1.0). The interface can also run inside Hitsu. Nothing changes in the app itself.

### Fixed
- On a touch screen two fingers zoom the Wall, all the way out to the globe and back in.
- The globe no longer flickers when you come back to it from another browser tab.
- Adding the examples shows how far it is and the examples as they arrive, and saves along the way: a page closed or
  reloaded partway used to leave nothing at all.

## 0.15.0 pre-alpha (2026-12-21)

### Added
- Six more themes: Cyberpunk, and Nightwalker, Kanagawa Wave, Midnight Magenta, Meridian and Napster.
- A theme of your own can set light and dark in one block: `:root, .dark { … }`.

### Changed
- Crystal is the theme a new install starts with. System, Light and Dark stay at the top of the theme menu; picking one
  there switches to Standard in that mode.
- Licensed under GPL-3.0.
- The examples use real titles for games (100, retro to new), films (60) and books (58), with
  their platforms, years, developers, directors and authors; their covers are still drawn and marked as examples.

## 0.14.1 pre-alpha (2026-12-20)

### Added
- A Windows `.msi` next to the `setup.exe`, for installing for everyone on a PC or on managed PCs. Both use the same library.

## 0.14.0 pre-alpha (2026-12-20)

### Changed
- Hako is now called Hakobune (箱舟, "ark", written "box boat"). The icon stays, and so does your library, where it is. On Windows and
  macOS it installs next to Hako: start it once, check that your library is there, then remove Hako without deleting its data.
- Wishlist, Loans and Sold are back next to your collections.

## 0.13.0 pre-alpha (2026-12-20)

### Added
- Lending and borrowing. "Lend…" in an item's panel, or for several in the List, asks who, since when and, if you like, when it's
  due back. Lent items stay in your collection, marked with who has them. Add something you've borrowed in the new Loans view; it
  isn't counted as yours, and "I gave it back" takes it out again. Anything late is shown in red, and Hako says so once when it starts.
- Photos can say what they're of: manual, poster, map, booklet and so on, with a list that fits each tab, or words of your own.
  They're grouped by that in the panel, and search and the filter find them.
- Deezer as a second source for music. MusicBrainz is often too busy to answer; Hako now says so while it tries again, then
  takes the album, year, genre and cover from Deezer. Pressings still come only from MusicBrainz.

### Changed
- Comics is now called Graphic novels. Exports from 0.12.0 still import.
- Wishlist, Loans and Sold sit next to the views, apart from your collections.

### Fixed
- A music lookup could stay on "Searching…" for half a minute and then fail.

## 0.12.0 pre-alpha (2026-12-20)

### Added
- A Music tab for vinyl, CDs, cassettes and more: artist, label, catalogue number, vinyl size, and a condition for the disc and
  one for the sleeve. Titles ("Pink Floyd - Animals") and barcodes are looked up on MusicBrainz. With a format or catalogue number
  filled in, the pressings are listed to pick from. Discogs is next to the shops.
- A Comics tab for manga, single issues and collected editions: series, volume or issue, type, writer, artist, publisher and
  grade, with a Backlog of its own. "Berserk, Vol. 3" looks for a volume, "Saga #1" for an issue. Details come from Open Library,
  the Grand Comics Database and AniList. The Grand Comics Database, used for
  single issues, allows only a handful of lookups an hour; Hako says so when it has to wait. Volumes don't have that limit. If you
  have comics among your books, the empty tab offers to move them over.
- Photos: as many as you like per item, below the cover. Click one to see it large, step through them with the arrow keys, use
  one as the cover or remove it. They go into the export with covers and back.

### Changed
- In windows narrower than about 1,600 pixels the toolbar has two rows: the tabs on top, search, views and filters below.

### Fixed
- A long button at the bottom of an item's panel no longer runs off its edge.

## 0.11.0 pre-alpha (2026-12-20)

### Added
- HowLongToBeat, next to the shops in a game's panel: opens the site with that game searched for.
- Undo after a delete, for one item or many: a button in the message, or Ctrl+Z. It works until you delete something else or
  close the app, and brings the cover back too.
- Hako says so when you add something you already have, or that's on your wishlist, with a link to it. Another version (a
  different platform, edition or region) is mentioned separately. You can always add it anyway.
- Tags, as many per item as you like, on every tab. Search and filter by them, add them to several items at once, and they
  go into the exports and back.
- A note by the version number when a new version is out. Once a day Hako reads the newest version number from zangetsu.space;
  nothing about you or your library is sent, and nothing installs by itself. Settings, About turns it off.

### Fixed
- Messages no longer cover the bar for editing several items when it takes two rows.

## 0.10.0 pre-alpha (2026-12-20)

### Changed
- The app is now called **Hako**, Japanese for "box". New icon: 箱. Your library, covers, keys and
  settings stay where they are and are used as before, also in a portable copy's "Memory Archive Data" folder.
- The old status filter is now a Filter button: tick any mix of status, platform, genre, region, condition and more, with a
  lowest rating and a range of years. Each choice shows how many it would leave. Every tab keeps its own until you close the app.

### Added
- A Backlog view for games, movies and books: what you're playing now, what's up next, and everything still waiting. Drag
  Up next into order, or use the arrow keys. Start, Finish and Resume change the status; Finish also fills in the date.
- "Pick for me" picks something at random from what's waiting, within your search and filters.
- "Add to Up next" in an item's panel and for several at once. The place in line is in the CSV export too.

## 0.9.0 pre-alpha (2026-12-20)

### Added
- A theme button in the toolbar: System, Light or Dark, and under it the themes, with a picture of each.
- Themes of your own are now written as CSS in a sheet at the side, with the whole app wearing the theme as you type. It's
  the format shadcn/ui uses, so themes made for it can be pasted in. "Copy AI prompt" copies instructions an AI
  chat can write one from. A theme can hold a light and a dark side, fonts, corners and chart colours. Themes made in 0.8.0
  are carried over.

### Changed
- Settings has tabs: Themes, Library, Prices, Covers and details, Barcodes, Import and export, About. It opens on the one
  used last. The pictures for System, Light and Dark fill the width.
- The standard look is plainer: one flat toolbar, text tabs, drawn icons for the views, thin lines in place of shadows and
  see-through bars, small corners, tighter rows, shorter texts. The four totals in Stats are one strip.
- Covers are loaded once. Going to another view or tab and back shows the same pictures at once, without fading in again.
  Small copies are kept on disk (about 15 KB each) for the grid, the list and the Wall.
- VHS: the date stamp is in the toolbar's empty corner, off the titles.

### Fixed
- VHS was slow: the static, scanlines, tint and dark corners are drawn in far fewer layers, and hold still while you scroll
  or turn the Wall.
- Changing view or tab froze the window for up to half a second with large collections.

## 0.8.0 pre-alpha (2026-12-19)

### Added
- Themes of your own: Settings → Appearance → Theme → "New theme…". Pick four colours and watch the app change while you do;
  a hint says so when the text gets hard to read. They can be edited and removed later.

### Changed
- Appearance has Match the system, Light and Dark as before, and a list under them with VHS, Crystal and your own themes,
  each with a small drawing of the app in that look. The VHS options show only while VHS is on.

## 0.7.1 pre-alpha (2026-12-19)

### Fixed
- A library file that can't be read was opened as an empty library, and the next change saved over it. Now the version before it
  is opened and the damaged file is kept; if neither can be read, nothing is saved.
- Two open windows, or a synced folder, overwrote each other's changes without a word. The other version is now kept in Backups,
  and a message says so.
- Cancel in the barcode window and in "Mark as sold" did nothing.
- A current value from a PriceCharting barcode is in dollars but was taken as the currency in Settings, and wasn't kept up to
  date afterwards.
- Imports dropped amounts written like 1.234,56 or 1,234.56.
- A service that stopped answering held up every lookup after it; it's now given up on after a while.
- Windows: the installed app kept its library inside the program's own folder. New installs use the user's app data folder; a library
  already in the old place stays in use.
- macOS: the app is sealed with a local signature, so a downloaded copy can be allowed in System Settings instead of being called damaged.
- The last thing typed could be lost when the window was closed right after it, and a photo given to a new item that was never
  added stayed in the covers folder.

### Added
- The data folder has a Backups folder: a copy of the library from before the first change of each day, the last ten days.

### Changed
- Faster with big libraries: sorting, drawing the List and selecting many. Saving no longer holds up the window.
- Security: updated the zip, XML and SQLite libraries; requests are https only, also after a redirect; the page may do less; texts
  that look like formulas are made harmless in CSV files; temporary import files can't be redirected.
- Exact versions of all libraries and build steps are recorded, and the tests run on every build.

## 0.7.0 pre-alpha (2026-12-19)

### Added
- **Sold**: "Mark as sold…" in an item's panel, or for several at once in the List, asks for the price, costs, date and buyer. The
  item leaves the collection and its totals, and stays under Sold (next to Wishlist, once something is sold) with the profit made.
  Several items sold together for one price share it by their current values. "Back in collection" undoes it.
- Stats under Sold: sales, costs and profit, by year and by buyer, best sales and losses. CSV files have the sale's columns.

### Changed
- A lookup that finds nothing says which tab it searched and offers to move the item to another one, for a game started under
  Movies & TV, for example. With the game list on the computer it recognises a game by itself.

### Fixed
- The "Download the game list" button in the panel was cut off after "Download".
- Closing the panel while the game list downloaded left "Unpacking the game list…" and the button there for good. A new panel
  now starts clean, and a message says when the list is ready.
- Esc in the barcode window closed the panel behind it and left the window open.

## 0.6.0 pre-alpha (2026-12-19)

### Added
- **Scan many**: scan a whole shelf, barcode after barcode, with a hand scanner, the camera or by typing. Every code gets a
  row at once and is looked up in the background, with its cover and details. Games, consoles, films and books can be mixed.
  Codes nobody knows take a typed title; misread codes, codes scanned twice and things already in the library are pointed out.
  Region, condition and completeness can be set for all of them. The list is kept when the window is closed. It's under
  Add → Scan many, and in the scan window.
- What a barcode service answered is remembered, so the same code doesn't use up the day's free lookups.

### Changed
- When a barcode service asks for a pause, the app waits and goes on by itself.

### Fixed
- The globe showed holes, whole rows of them, until its small covers were made. They are now made while the Wall is open, and
  a cover that isn't ready yet shows as a plain plate.
- ISBN lookups on Open Library and the daily exchange rates did nothing: both called a function that no longer existed.

## 0.5.0 pre-alpha (2026-12-19)

### Added
- The version and stage show in the status bar and under Settings → About.

### Changed
- Crystal appearance, redone after the look of the hollow.men sites: hairline boxes with lit corners, monospace type, small
  capitals, numbered tabs, scanlines, and one rainbow for headings and the open tab. The crescent around the globe is gone.
- VHS and Crystal switch view at once, without a fade.

### Fixed
- Switching view, tab or collection froze the window for up to a second with a few hundred covers: every cover was decoded at
  once. The Grid and List now load a cover when it comes near the window.
- VHS: scrolling the List ran at 10 to 20 frames a second, now 60. The washed-out look of the covers there is one flat layer
  instead of a filter worked out for every cover on every frame, and the static holds still while the page scrolls.
- Opening a big library from an older version once read every cover at the same time to learn its shape; it now does so one by one
  in the background.
- List: covers and checkboxes no longer slide over the column headings while scrolling.
- The note about the game list gave a wrong size: the download is 110 MB, and about 20 MB of it is kept, not 60.

## 0.4.0 pre-alpha (2026-12-19)

### Added
- Covers keep their real shape everywhere: wide SNES and Nintendo 64 boxes, narrow PSP and Switch ones, square discs. In
  the Grid they stand on one line; on the Wall and the globe each sits whole in its place.
- Movies and series with your own keys (Settings → Covers and details): TMDB for sharp posters and better matches (the
  season's own poster for "Title Season 2"), TheTVDB, asked first for series, and OMDb for IMDb and Rotten Tomatoes
  ratings. A key is tried as soon as it's entered. "Get ratings" fetches them for what's already in the library; a
  rating typed by hand is never replaced. Without keys, Wikipedia as before.
- Blu-ray.com next to the store searches for movies and series: opens its search for the title, by IMDb number when known.
- Crystal appearance: near-black with the hollow.men crystal's teal, violet and pink. Zoomed out, the broken crescent
  holds the globe of covers.
- Your own collections, as categories: "Collection" always shows everything you own in a tab, and the ▾ next to it holds
  collections you make, such as "Game Boy" or "For sale", with items from any tab. Put an item in one with the Collection
  field in its panel, or many at once with bulk edit. Deleting one leaves its items in Collection.

### Changed
- New icon: the crystal.

## 0.3.0 pre-alpha (2026-12-18)

### Added
- Covers and details by themselves: add a title and the cover, year, developer or director and genre are looked up. One
  clear match is used; otherwise the app asks which one it is. Nothing typed in is overwritten. Can be switched off in
  Settings → Covers and details.
- Game boxes match the platform (a PS3 game gets its PS3 box) and the region, from the LaunchBox Games Database: 29
  platforms, downloaded once (about 110 MB) and searched on the computer itself. Change an item's platform or region and
  a looked-up box changes with it. Movies, series and consoles come from Wikipedia, Wikidata and TVmaze.
- "Add many at once…" (in the panel for a new item): paste a list of titles, one a line, see what was found, add them all.
- "Fill in missing covers…" in Settings, the same after an import, and "Look up…" for selected items in bulk edit.
- Status (Backlog, Playing, Finished… for games; To watch, To read… for the rest), your rating in half stars, the date
  finished and hours played. Filter by status at the top, sort by rating, set the status in bulk; Stats has both.

### Changed
- A looked-up book no longer gets an ISBN: the lookup can't know which edition is on the shelf.

## 0.2.0 pre-alpha (2026-12-18)

### Added
- "Export everything with covers" (Settings): one zip with the list and every picture. Import… puts it all back: tab,
  collection, wishlist and cover. CSV files now have a Section column (the tab) and a Collection column; older ones
  still import.
- Bulk edit: "Delete" for everything selected (click twice), "Move to" another collection, and Esc closes the bar.

### Changed
- Stats fill the whole window: as many columns as fit, every box the same size, and rows stretch to the bottom of the
  window when there's room.
- An example you rename or give a cover is yours from then on: exports include it and "Remove examples" leaves it.

### Fixed
- Importing keeps two copies of the same item apart instead of dropping the second as a duplicate.
- Globe: smooth again on Linux, above all in VHS (5 → 60 frames a second at 3412 x 1377). The small copies of the covers
  never worked in the installed app, so full-size pictures were spinning; the VHS colours are now painted into the
  copies once instead of filtering every cover on every frame; no soft shadows on the globe; the static fades out
  toward the middle without a mask over the whole window.
- Narrow windows: the app fits down to 360 px wide (it needed 900, so a tiled window cut off its right side). The VHS
  toolbar wraps too, the status line no longer breaks in two, and the side panel takes the full width.
- Renaming an example redraws the title on its generated poster, and a looked-up cover replaces that poster.
- A cover-less item is a plain card with its full title on the Wall and the globe, not an empty dark spot, and a new
  title shows on it straight away. "Remove" next to the photo is now "Remove photo": it never removed the item.
- Deleting an item leaves the Wall where it was, on the next cover, instead of jumping back to the first one.
- Store search (eBay, Amazon, PriceCharting): a note says the page opened in the browser, and quick repeat clicks no
  longer open a pile of tabs.

## 0.1.0 pre-alpha (2026-12-18)

### Added
- **Settings** (⚙ in the top bar, replaces the ◐ menu): Appearance, VHS effects, which collections are shown, the Wall's
  title label, import/export, examples, and About (version and where the data lives).
- **Import from other collection apps**: the Import button in Settings also takes exports from other collection
  apps (a zipped or plain CSV export, or a backup file). Games and consoles go to their own collections; platform,
  region, edition, completeness, condition, price paid, purchase date and notes carry over. Items already in the
  library are matched and filled in instead of added twice; nothing typed by hand is overwritten. An item whose
  platform (or a console's maker) couldn't be read comes in as "Unknown" and is marked ⚠ until it's set.
- **Prices in euro, US dollar or yen** (Settings → Prices): every price paid, current value and profit is kept in the
  currency it was entered or imported in and shown converted to the chosen one at the European Central Bank's rate
  of the day (fetched once a day). An item can keep its own currency instead (Currency, in its panel). A **Profit**
  column (current value minus what you paid), and the status bar adds up spent, worth now and profit. Importing a
  newer export refreshes current values, except ones typed by hand.
- **Keeping current values current**: with a PriceCharting API token (paid subscription, Settings → Prices) the
  values of items that came from a PriceCharting export update once a day. Without one, a reminder says how old the
  values are and how to refresh them with a new export, once they're older than a set number of days (30 to start
  with; Settings → Prices; can be switched off).
- **Barcodes**: a Barcode field on games, consoles and movies, and "Scan a barcode…" in the panel: a barcode scanner
  or typed digits, or the camera. Books are looked up by ISBN on Open Library and Google Books; everything else on
  PriceCharting, UPCitemdb, UPC Database, Go-UPC and Barcode Lookup, in that order, each marked Free, Free key or
  Paid in Settings → Barcode lookup, where keys go and services can be switched off.
- **Wishlist**: Collection / Wishlist next to the tabs, in every collection. A wished-for item has a target price;
  when its current value is at or below it, it's marked ✓ in the list, on its cover and in its panel, and the app
  says so once. "I bought it" moves it into the collection.
- **Stats** view: headline totals (count, spent, worth now, profit), the collection's value over time against what
  was spent, donut charts of platform or format, region, condition and completeness, histograms of what was paid,
  what it's worth and the profit per item, paid against worth item by item, purchases by year, and the most
  valuable items and biggest gains and losses. Every mark has a tooltip; colours follow the theme.
- **Lighter on memory and disk**: covers are read by the window straight from the covers folder instead of being
  copied into the app's memory, and new covers are saved as WebP (about half the size of the JPEGs before; older
  covers stay as they are). A replaced cover's old file is deleted. The Windows build no longer makes a second (MSI)
  installer next to the setup program and the portable exe.
- **Search by title on eBay, Amazon and PriceCharting** from an item's panel: opens the browser on the store's search
  for the title (plus platform, maker, format or author). "eBay sold" shows sold listings, what copies really went
  for. Euro uses ebay.de / amazon.de, yen amazon.co.jp, US dollar the .com sites.
- **CSV for every collection at once**: "Export everything as CSV" writes all four collections to one file with a
  Collection column; Import… sends each row to the collection it names (or the open one). A Wishlist column keeps
  wished-for items on the wishlist both ways. The example CSV now shows all four collections.
- **VHS static** is fainter, fades in, and stays at the edges of the picture; a Static switch on the toolbar turns
  it off and on.
- **Examples for every collection**: "Add 100 examples" now fills all four collections, with every field set
  (prices and current values, some bought in yen or dollars, dates, regions, conditions, editions, barcodes, notes)
  and 12 wishlist items each, so the Wall, the globe and Stats can be tried with full collections.
- Switching view eases more gently: the old view settles back and fades while the new one rises into place.
- **Bulk edit** in the List view: tick items (shift-click ticks a run, the header box ticks everything shown), then
  set region and edition on all of them at once, or remove the edition. Undo puts each item back as it was.
- **VHS** appearance: an old file-sharing client from around 1999 under a camcorder recording. Grey bevelled windows,
  an icon toolbar (Wall, Grid, List, Add, Settings), a search row, tabbed collections, a dense table with a navy
  selection, a segmented status bar, and the side panel and Settings as windows with navy title strips. Over it all:
  a cold blue-grey wash, soft washed-out covers, red and blue fringes on text and covers, grain, dark corners and red
  head-switching lines along the bottom. Footage strength (Full, Light, Off), grain, head-switching lines, scanlines
  and a camcorder date stamp are set in Settings.
- **CSV import and export** per collection, plus "Save an example CSV" with two filled-in rows to copy the format from.
  Exports go to an Exports folder in the data folder (with a button to open it). Import matches columns by name in any
  order or case, reads semicolon files from European Excel, skips rows already in the collection and says which
  columns it ignored.
- **Online lookup** in the side panel: books from Open Library, games, consoles, movies and series from Wikidata. Pick a
  result to fill the empty fields (your own entries are never overwritten) and, when the item has no cover yet, the
  cover picture (downloaded by the app itself).
- Collections can be hidden in Settings (their items stay).
- **Movies & TV**, a fourth collection (DVD, Blu-ray, 4K UHD, VHS, LaserDisc): movie or series / season / box set,
  season(s), year, format, edition (steelbook, collector's, Criterion…), Blu-ray and DVD regions, discs,
  studio/distributor, director/creator, condition, purchase details; 2:3 poster covers.
- Wall zoom: scroll in until one cover fills the view, scroll out and the Wall bends into a real 3D globe (covers sit
  on the sphere and turn away toward its edge, the far side is hidden, dragging spins it); zoomed out further, with smaller covers, so the ball reads round instead of faceted) (also `+`, `-`, `0`;
  trackpad pinch). Sideways scroll and Shift+scroll still pan.
- Examples (in the ◐ menu): "Add 100 examples" fills the open collection with made-up titles and generated poster
  art, to try the Wall and globe with a full library; "Remove examples" deletes exactly those and nothing else.
- Changing view or collection cross-fades the content instead of switching at once (header stays put).
- **Consoles**, a third collection next to Games and Books: maker, model number, edition/colour, region, serial
  number, condition, completeness, modified, storage, purchase details.
- Wall lighting: a soft spotlight on the cover in the middle and the edges falling into shadow; covers move through the
  light as the Wall moves.
- Appearance (◐ in the top bar): Match the system, Light or Dark; the window's title bar follows. The hollow.men
  Yellow and B&W themes will join this menu.
- **Wall**, the main view and what the app opens on: covers only, endless in every direction. One cover always rests
  in the middle at full size; the others get smaller and fade out the further they are, packed closer toward the
  edges so the screen stays full. Cover size follows the window height (big on large and ultrawide screens). Drag
  (mouse or finger) or scroll any way; a flick settles on the cover it was heading for, a slow drag or the scroll
  wheel on the nearest one. Hovering (or pressing, on a touchscreen) shows title and platform; a click or tap opens it,
  a tap while it moves only stops it. Arrow keys move one cover, Enter opens the one in the middle. Reduced motion: no
  shrinking, and it jumps instead of gliding.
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

### Changed
- Wall: the title label no longer follows the pointer; it shows only under the cover resting in the spotlight, fades in
  once the Wall stops, and hides while it moves, zooms or the side panel is open.
- Wall: covers sit closer together and the middle one is bigger; darker edges and a stronger spotlight and shadow on
  the middle cover; snapping glides in more slowly.

### Fixed
- Globe: covers no longer blink out as grey squares while it spins; the zoomed-out Wall and the globe use small
  copies of the covers, and the title label no longer shows on the globe.
- Switching collection is instant (no fade); switching view is a short plain fade. In VHS, covers waiting for
  their picture are dark, so nothing flashes white.
- Wall: no white flicker while spinning the globe or moving across the Wall, and a cover that fails to load shows
  the title instead of the previous cover.
- Wall: covers flickered while zooming out from one poster and while spinning the globe. Each cover on screen now keeps
  its own element (it no longer swaps titles and reloads its picture every frame), a new picture replaces the old one
  only once it's decoded, and the 3D perspective is built into each cover instead of changing on the Wall every frame.
- Wall: rings (banding) in the dark glow and vignette; a faint grain now smooths them.
- Wall: the spotlight flickered when the Wall came to rest on a cover. The light no longer uses a blend mode: a glow
  sits behind the covers and the middle cover gets its own sheen, which fades in.
- Wall: clicking a cover away from the middle could glide to a different cover (another copy of the same title, or a
  neighbour): it now glides to the exact cover clicked.
- Wall: the hover label could stay on a cover that had moved away, or hang off the side of the window.
- The empty-collection message sat higher in Wall than in Grid and List.
- Dropdown lists were white with light text in dark mode.
- The side panel scrolled only its fields and kept the previous item's position, hiding the Title: now the whole panel
  scrolls and every item opens at the top.
