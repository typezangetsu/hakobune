# Hakobune's server

Keeps a library in one place and serves [Hakobune](../README.md) to every browser. For Docker, Windows,
macOS and Linux. Until 0.19.0 it was called Hitsu; see [Coming from Hitsu](#coming-from-hitsu).

> **It's in pre-alpha.** Everything needs a login, but it hasn't been tried by many yet: the home network or a VPN is
> still the better place for it than the open internet. Use HTTPS when it's reached from outside.

## Features

- Accounts, each with a library of its own: a username and password, or signing in with an OIDC provider (Authentik,
  Authelia, Keycloak, Pocket ID and others)
- Share a library with somebody else who has an account, to look at or to change
- The whole Hakobune interface in a browser: look-ups, barcodes, all views, stats and themes
- The desktop app connects to it under Settings → Library, keeps a full copy and sends its changes when the server can be
  reached. Update both at the same time
- One data folder: a database (SQLite, built in) for accounts and libraries, `covers/` with the pictures, and `Backups/` with a
  copy of the library for each day it changed; see [The data folder](#the-data-folder)
- One program with the interface built in, or a Docker image of about 20 MB that runs as user 1000
- Changes from two devices are combined; when both changed the same thing, the replaced version is kept in `Backups`
- Everything goes through a small [HTTP API](docs/api.md)

## Installation

### Docker

Save this as `compose.yaml` in a folder of its own:

```yaml
services:
  hakobune:
    image: ghcr.io/typezangetsu/hakobune:latest
    container_name: hakobune
    restart: unless-stopped
    ports:
      - "8550:8550"
    volumes:
      - ./data:/data
    environment:
      HAKOBUNE_HOSTS: ""   # names it's reached by besides IP addresses and localhost, comma-separated
```

```sh
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
```

To update: `docker compose pull && docker compose up -d`. The image runs on Intel/AMD and ARM (such as a Raspberry Pi with a
64-bit system). To build it yourself: `docker build -t hakobune -f server/Dockerfile .` in the repository's main folder.

Open `http://<the computer's address>:8550` in a browser. **Do it right away: whoever comes first
makes the first account, and becomes the admin.** The library lives in `./data` (the `/data` volume). The
container runs as user 1000; give that user the folder, or set `user:` in the compose file.

### With apt or pacman

Add [the package repository](https://github.com/typezangetsu/packages) once, install `hakobune-server`, then `sudo systemctl enable --now hakobune-server`.
The settings are in `/etc/hakobune-server.conf`, the library in `/var/lib/hakobune-server`.

### As a program

Download the `hakobune-server` file for Windows, macOS (Apple silicon) or Linux from [Releases](../../../releases) and start it. On
macOS and Linux, allow it to run first with `chmod +x`. The files are not signed yet, so Windows and macOS ask before the first start.

Or build it, with Rust installed (rustup.rs):

```sh
cd server
cargo build --release
./target/release/hakobune-server
```

The interface is built into the program, so the one file is all you need.

## The data folder

| | |
|---|---|
| `hakobune.db` | The accounts and everybody's library, a row for each title. Only the server's own user can read it. |
| `covers/` | Pictures, with small copies in `covers/small/` |
| `Backups/` | The library as JSON, as it was before the first change of each day and before it was replaced; the newest ten of a kind |
| `people/` | The pictures and backups of every account but the first |
| `accounts.json` | Only a note, so that a server from before 0.21.0 doesn't take the folder for a new one |

**Update from before 0.21.0:** nothing to do. The first start moves the accounts into the database, and each library when it's
first opened; the old `library.json` is kept in `Backups`. It can't go back to an older version by itself: copy the folder first
if you may want to.

**To back it up,** copy the whole folder. Stop the server for that, or leave it running and take the copy with a tool that makes
snapshots.

**Libraries go in and out as files**, also while the server runs, in the format of the desktop app's `library.json`:

```sh
hakobune-server export ann library.json    # with Docker: docker exec hakobune hakobune-server export ann /data/library.json
hakobune-server import ann library.json    # also takes a file from Backups; the library it replaces is kept there
```

The pictures aren't in that file. To bring a library over from the desktop app, connect the app under Settings → Library, which
sends both. Or copy its `library.json` and `covers/` into the data folder of an account that has no library yet.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `HAKOBUNE_DATA` | `./hakobune-data` (`/data` in Docker) | The data folder. Point it at an existing "Hakobune Data" folder to serve that library. |
| `HAKOBUNE_ADDR` | `0.0.0.0:8550` | Where it listens. `127.0.0.1:8550` keeps it to this computer (for a reverse proxy on the same machine). |
| `HAKOBUNE_URL` | empty | Its address as people type it, such as `https://hakobune.example.com`. Used in invite links and for OIDC. |
| `HAKOBUNE_PROXIES` | empty | IP addresses of the reverse proxies in front of it, comma-separated. Only from these it believes `X-Forwarded-For`, so that wrong passwords are counted per visitor and not for everyone together. |
| `HAKOBUNE_HOSTS` | empty | Names it may be reached by besides IP addresses and `localhost`, comma-separated, such as `hakobune.example.com`. |
| `HAKOBUNE_SOURCE` | `https://github.com/typezangetsu/hakobune` | Where "Source code" on its pages leads. If you run a changed version, put the address of your own source code here: the AGPL asks you to offer it to everybody who uses the server. |

The server answers only to IP addresses, `localhost` and the names in `HAKOBUNE_HOSTS`. That stops another website from
pointing a name of its own at your server and reading the library through your browser. If you reach it by name (a
reverse proxy, or a name in your router), add that name.

## Accounts

The first visitor makes the first account. It's the admin, and gets the library that's already in the data folder. Under
Settings, People an admin adds others and sends each an invite link: it opens a page to choose a password, works once and ends
after 7 days. Everyone has a library of their own, in `people/<id>/` in the data folder; when an account is removed, its library
stays there as `people/removed-<id>`.

Settings, Account has the password, the signed-in browsers and desktop apps, and tokens for scripts and other apps.

**Forgot a password:** an admin makes a new link under People. Without an admin, on the server:

```sh
docker exec hakobune hakobune-server reset-password <name>                            # Docker
sudo HAKOBUNE_DATA=/var/lib/hakobune-server hakobune-server reset-password <name>     # apt or pacman
```

The accounts are in the database, with passwords as Argon2id. Backups made by the server and exports don't
contain them; a copy of the whole data folder does, so keep that private.

### Signing in with OIDC

In your provider, make an OAuth2/OIDC application (confidential, authorization code) with this redirect address:

```
https://hakobune.example.com/api/v1/oidc/callback
```

Give the server these settings and restart it:

| Setting | What it is |
|---|---|
| `HAKOBUNE_URL` | Its address as people type it, such as `https://hakobune.example.com`. It answers to this name too. |
| `HAKOBUNE_OIDC_ISSUER` | The provider's issuer address. In Authentik `https://auth.example.com/application/o/<slug>/`, in Keycloak `https://auth.example.com/realms/<realm>`, in Authelia and Pocket ID their own address. |
| `HAKOBUNE_OIDC_CLIENT_ID`, `HAKOBUNE_OIDC_CLIENT_SECRET` | From the provider. |
| `HAKOBUNE_OIDC_NAME` | What the button says: "Sign in with …". |
| `HAKOBUNE_OIDC_SIGNUP` | `on`: whoever the provider lets in gets an account at the first sign-in. Off by default: people need an invite, or connect the login under Settings, Account. |
| `HAKOBUNE_PASSWORDS` | `off`: signing in with OIDC only. |

The provider has to sign with a key or certificate (RS256, ES256 or EdDSA), not with the shared secret (HS256). In Authentik,
choose a signing key in the provider. When something is missing or doesn't work, the server's log says what.

An account belongs to a login at the provider, never to a matching name or e-mail address.

## Behind a reverse proxy

The server speaks plain HTTP; HTTPS comes from a reverse proxy (Nginx Proxy Manager, Caddy, Traefik). Point the proxy at
port 8550, set `HAKOBUNE_URL` and `HAKOBUNE_PROXIES`, let it send `X-Forwarded-Proto` (these three do), and let large uploads through
(imports can be up to 250 MB). Barcode scanning by camera needs HTTPS. A login page of the proxy's own (forward auth) in front of
the server keeps the desktop app out; use OIDC instead. For Caddy:

```
hakobune.example.com {
    reverse_proxy 127.0.0.1:8550
}
```

## What's different from the desktop app

- Exports download in the browser instead of going to an Exports folder.
- Settings that belong to the interface (theme, currency, API keys) are kept per browser and person.
- Changes from other devices show up within half a minute, not at once.

## Coming from Hitsu

Up to 0.3.1 the server was a project of its own called Hitsu. The library, covers, accounts, passwords and tokens carry over;
the names change once. Make a copy of the data folder first.

- **Docker:** the image is now `ghcr.io/typezangetsu/hakobune`. Keep the same `/data` volume.
- **Settings:** `HITSU_` becomes `HAKOBUNE_` in every name, such as `HAKOBUNE_URL`. With an old name left, the server doesn't
  start and says what to change.
- **As a program:** without `HAKOBUNE_DATA` it looks in `./hakobune-data`, so rename `./hitsu-data` to that.
- **apt or pacman:** install `hakobune-server`, which replaces `hitsu`. Then move the data and carry your settings over from
  `/etc/hitsu.conf` (pacman keeps it as `/etc/hitsu.conf.pacsave`):

  ```sh
  sudo systemctl stop hakobune-server
  sudo cp -a /var/lib/hitsu/. /var/lib/hakobune-server/
  sudo chown -R hakobune-server: /var/lib/hakobune-server
  sudo systemctl enable --now hakobune-server
  ```
- **Desktop app:** update it at the same time. 0.18.0 can't talk to the new server, and 0.19.0 can't talk to Hitsu. It stays
  connected when the server's address stays the same.
- **Browsers** sign in once more.
- **Scripts:** the header `X-Hitsu` is now `X-Hakobune`. Tokens go on working.
