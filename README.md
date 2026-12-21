<img src="packaging/art/hakobune-header.png" alt="箱 HAKOBUNE" width="100%">

# Hakobune (箱舟)

A free desktop app for cataloguing what's on your shelves: games, consoles, movies and TV, music, books and graphic novels.
For Windows, macOS and Linux.

<p>
	<img src="docs/screenshots/wall.png" width="32%" alt="Wall">
	<img src="docs/screenshots/grid.png" width="32%" alt="Grid with an item open">
	<img src="docs/screenshots/stats.png" width="32%" alt="Stats">
</p>
<p>
	<img src="docs/screenshots/movies-wall.png" width="32%" alt="Movies: Wall">
	<img src="docs/screenshots/movies-grid.png" width="32%" alt="Movies: Grid with Blade Runner open">
	<img src="docs/screenshots/movies-stats.png" width="32%" alt="Movies: Stats">
</p>
<p>
	<img src="docs/screenshots/books-wall.png" width="32%" alt="Books: Wall">
	<img src="docs/screenshots/books-grid.png" width="32%" alt="Books: Grid with The King in Yellow open">
	<img src="docs/screenshots/books-stats.png" width="32%" alt="Books: Stats">
</p>

## Features

- Six collections in one app, each with the fields that matter for it (platform and region, format and edition, ISBN, pressing…)
- Look up titles, covers and details online, by title or barcode, or scan many barcodes in a row
- Box art that matches the platform and region you own
- Wall, Grid, List, Backlog and Stats views
- Play status, ratings, an "Up next" list and "Pick for me"
- Wishlist, lending and borrowing with due dates, and Sold with profit
- Your own photos next to the cover: manual, poster, map, damage…
- Import from CSV, PriceCharting and GAMEYE; export everything with covers
- Themes: Crystal, Standard (system, light or dark), VHS, Cyberpunk and five from qui, or your own CSS theme
- Works offline; the library is one folder you can move, back up or hand over

## Installation

Download the newest version from the [Releases page](../../releases). It's pre-alpha, so back up now and then
(Settings → Import and export → Export everything with covers).

- **Windows:** the `setup.exe` installs it for you alone, no admin rights needed; the `.msi` installs it for everyone on the PC
  (needs admin rights; for managed PCs and tools that expect an MSI); the `portable.exe` runs as is. It isn't signed yet, so Windows asks first:
  More info → Run anyway.
- **macOS:** open the `.dmg` and drag Hakobune into Applications (one app for Intel and Apple silicon). It isn't notarized yet:
  the first time, System Settings → Privacy & Security → Open Anyway.
- **Linux:**
  - Ubuntu, Debian, Linux Mint, Pop!_OS: the `.deb`.
  - Fedora, openSUSE: the `.rpm`.
  - Arch, CachyOS, EndeavourOS, Manjaro: the `.pkg.tar.zst` from the release (`sudo pacman -U` it), or build it with `packaging/arch/PKGBUILD`.
  - Anything else: the `.AppImage` runs as is.

## Hitsu (self-hosted server)

Hitsu (櫃, "chest") will keep your library on a computer at home and serve Hakobune to every browser on your network,
with the same data folder as the desktop app. It lives in its own repository and isn't handed out yet; testers get it
once it has accounts. Coming: the desktop app connecting to it, then accounts and shared libraries.

## Contributing

Hakobune is in pre-alpha, so plenty will still change. Found something broken or odd? Open an [issue](../../issues) with a
screenshot, what you clicked, and the version from the bottom right corner. Ideas are welcome there too. Pull requests go
against `main`; say what they change and how you checked it. How the code is laid out and how to run it: [CONTRIBUTING.md](CONTRIBUTING.md).

What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Thanks

Titles, covers and details come from services that are free to ask, each with its own rules: Wikipedia and Wikidata, TVmaze,
[MusicBrainz](https://musicbrainz.org) and the Cover Art Archive, Deezer, [Open Library](https://openlibrary.org), the
[Grand Comics Database](https://www.comics.org) (CC BY-SA 4.0), AniList and the LaunchBox Games Database; with keys of your own
also TMDB, TheTVDB, OMDb and PriceCharting.

## Credits

The Nightwalker, Kanagawa Wave, Midnight Magenta (qui's The Kyle), Meridian and Napster themes are the colour tokens of [qui](https://github.com/autobrr/qui)'s free themes, by autobrr.

## License

Hakobune is free software under the [GNU General Public License v3.0](LICENSE): you may use, study, change and share it,
and anything you build from it and hand out must stay under the same license. The fonts in `ui/fonts` keep their own licenses.
