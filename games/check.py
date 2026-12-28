#!/usr/bin/env python3
"""Checks the files in this folder: python3 games/check.py"""
import json, pathlib, sys

HERE, bad = pathlib.Path(__file__).parent, []
FIELDS = {
    "releases.json": ({"title": str, "platform": str, "region": str}, {"edition": str, "barcode": str, "year": int, "developer": str, "genre": str, "box": str}),
    "collections.json": ({"title": str, "games": list}, {}),
    "versions.json": ({"title": str, "of": str}, {}),
}
for name, (must, may) in FIELDS.items():
    seen = set()
    for e in json.loads((HERE / name).read_text()):
        at = f"{name}: {e.get('title')}"
        bad += [f"{at}: no {k}" for k in must if not e.get(k)]
        bad += [f"{at}: {k} isn't known or is the wrong kind" for k, v in e.items() if not isinstance(v, {**must, **may}.get(k, ()))]
        if e.get("region", "PAL") not in ("PAL", "NTSC-U", "NTSC-J"): bad.append(f"{at}: region")
        if not e.get("box", "https://").startswith("https://"): bad.append(f"{at}: box isn't an https address")
        if not e.get("barcode", "12345678").isdigit(): bad.append(f"{at}: barcode")
        key = (e.get("title"), e.get("platform"), e.get("region"), e.get("edition"))
        if key in seen: bad.append(f"{at}: twice")
        seen.add(key)
print("\n".join(bad) or "all good"); sys.exit(bool(bad))
