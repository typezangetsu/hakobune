# Hakobune's own game list

Games that the [LaunchBox Games Database](https://gamesdb.launchbox-app.com) doesn't have, and what it doesn't say about the ones it has.
Hakobune reads these files first and LaunchBox's list after them. Other apps may use them too.

- `releases.json`: games LaunchBox lacks, one entry per release: `title`, `platform`, `region` (PAL, NTSC-U or NTSC-J), and when known `edition`, `barcode`, `year`, `developer`, `genre` and `box`, the https address of a picture of the front.
- `collections.json`: which games are in a collection. `title` is the name on the box, `games` are the titles as the game list has them.
- `versions.json`: a title that is another version of a game (`of`) although its name doesn't say so. Remastered, HD and "… Edition" releases are recognised without it.

## Rules

- One line per entry. The platform is written as Hakobune has it, such as `PlayStation 5`.
- Only what LaunchBox lacks. Once it has a game under the same title, its entry is used and ours can go.
- Facts come from the box, from collectors and from Wikidata, and aren't copied out of another database. What isn't known is left out.
- A picture is one somebody took of their own copy. If its owner asks, it's removed.

A game missing? Open an issue with what's on the box.
