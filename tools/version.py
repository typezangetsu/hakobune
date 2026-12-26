#!/usr/bin/env python3
"""The version number lives in src-tauri/Cargo.toml; the app, the installers and the packages take it from there, and the
shared core (core/) and the server (server/) are set to the same number.

  tools/version.py           print it
  tools/version.py 0.6.0     start a release: set it, and turn "Unreleased" in CHANGELOG.md into this version, dated today

0.MINOR.PATCH: something new raises MINOR, a build with only fixes raises PATCH. The stage (pre-alpha, alpha, beta) is STAGE in
ui/app.js. Every build that leaves this computer gets its own number and a git tag vX.Y.Z on its commit."""
import datetime, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
cargo, log, app = root / "src-tauri/Cargo.toml", root / "CHANGELOG.md", root / "ui/app.js"
text = cargo.read_text()
now = re.search(r'^version = "(.+?)"', text, re.M)[1]
if len(sys.argv) < 2:
    sys.exit(print(now))
new = sys.argv[1]
if not re.fullmatch(r"\d+\.\d+\.\d+", new) or tuple(map(int, new.split("."))) <= tuple(map(int, now.split("."))):
    sys.exit(f"{new} has to be three numbers and higher than {now}")
notes = log.read_text()
head, rest = notes.split("## Unreleased\n", 1)
if not rest.split("\n## ", 1)[0].strip():
    sys.exit("CHANGELOG.md has nothing under Unreleased")
stage = re.search(r'STAGE = "(.*?)"', app.read_text())[1]
log.write_text(f"{head}## Unreleased\n\n## {new} {stage} ({datetime.date.today()})\n{rest}")
# the desktop app, the shared core and the server carry the same number
for manifest in (cargo, root / "core/Cargo.toml", root / "server/Cargo.toml"):
    manifest.write_text(re.sub(r'^version = ".+?"', f'version = "{new}"', manifest.read_text(), count=1, flags=re.M))
for lock in (root / "src-tauri/Cargo.lock", root / "core/Cargo.lock", root / "server/Cargo.lock"):
    if lock.exists():
        lock.write_text(re.sub(r'(name = "(?:hakobune|hakobune-core|hakobune-server)"\nversion = )".+?"', rf'\1"{new}"', lock.read_text()))
print(f"{now} → {new}")
