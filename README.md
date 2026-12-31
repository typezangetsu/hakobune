<img src="packaging/art/hakobune-header.png" alt="箱 HAKOBUNE" width="100%">

# Hakobune (箱舟)

**An ark for the things you own.** Games, consoles, films, music, books and graphic novels in one library that stays yours.
Free, for Windows, macOS and Linux, and as a [server](#server) for every browser.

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

> **Hakobune is in pre-alpha and changes fast.** New versions come often and may break things, your library included. Export a
> copy often (Settings → Import and export → Export everything with covers), and always before you update.

## Features

- Six collections in one app, each with the fields that matter for it (platform and region, format and edition, ISBN, pressing…)
- Look up titles, covers and details online, by title or barcode, or scan many barcodes in a row
- Box art that matches the platform and region you own
- Wall, Grid, List, Backlog and Stats views, with a sidebar for collections, platforms and filters you saved
- Goals: a series or a whole platform to complete, with what you have and what is missing
- Play status, ratings, an "Up next" list and "Pick for me"
- Wishlist, lending and borrowing with due dates, and Sold with profit
- What's included with each game or console: box, manual, inserts, cables, and parts you name yourself
- A history for every item: bought, finished, lent, repaired, sold, and your own memories. Only you can see it
- A passport for an item: a trading card in the colour of its rarity, to save or print, and with a server a page that a link or QR code opens
- Your own photos next to the cover: manual, poster, map, damage…
- Import from CSV, PriceCharting and GAMEYE; export everything with covers
- Themes: Hakobune, Washi (light), Sumi, Yoru, Tsubaki and Cyberpunk, or your own CSS theme
- Connects to a [server](#server) of your own, so a phone and other computers share the same library
- Works offline; the library is one folder you can move, back up or hand over

## Installation

Download the newest version from the [Releases page](../../releases).

- **Windows:** the `setup.exe` installs it for you alone, no admin rights needed; the `.msi` installs it for everyone on the PC
  (needs admin rights; for managed PCs and tools that expect an MSI); the `portable.exe` runs as is. It isn't signed yet, so Windows asks first:
  More info → Run anyway.
- **macOS:** open the `.dmg` and drag Hakobune into Applications (one app for Intel and Apple silicon). It isn't notarized yet:
  the first time, System Settings → Privacy & Security → Open Anyway.
- **Linux:**
  - With apt or pacman, updates included: see [the package repository](https://github.com/typezangetsu/packages).
  - Ubuntu, Debian, Linux Mint, Pop!_OS: the `.deb`.
  - Fedora, openSUSE: the `.rpm`.
  - Arch, CachyOS, EndeavourOS, Manjaro: the `.pkg.tar.zst` from the release (`sudo pacman -U` it), or build it with `packaging/arch/PKGBUILD`.
  - Anything else: the `.AppImage` runs as is.

## Server

Hakobune also runs as a server, on a NAS or any computer that stays on. It keeps the library there and serves Hakobune
to every browser on your network, phones included. The desktop app connects to it under Settings → Library and keeps a full
copy, so it works without the server too. Each person has an account and a library of their own, and can share it with
somebody else there.

```yaml
services:
  hakobune:
    image: ghcr.io/typezangetsu/hakobune:latest
    container_name: hakobune
    restart: unless-stopped
    ports:
      - "8550:8550"
    volumes:
      - ./data:/data   # give this folder to user 1000
```

Then open `http://<the computer's address>:8550` right away: whoever comes first makes the first account and becomes the admin.
Without Docker, settings, signing in with OIDC, and moving from Hitsu, its earlier name: [server/README.md](server/README.md).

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

## License

Copyright (C) 2026 zangetsu. Hakobune is free software under the [GNU Affero General Public License](LICENSE), version 3 or any
later version (`AGPL-3.0-or-later`): you may use, study, change and share it. What you build from it and hand out, or let others
use over a network, must stay under the same license, with its source code available to them.

[An exception](LICENSE-EXCEPTION.md) allows distributing it through app stores, whose terms would otherwise be in the way.

Versions up to 0.22.1 were released under the GNU General Public License v3.0 and stay available under it.

The libraries and fonts in it keep their own licenses, listed in [ui/licenses.txt](ui/licenses.txt). Covers, logos and names of
games, films, music, books and services, such as those in the screenshots, belong to their owners and aren't under this license.
