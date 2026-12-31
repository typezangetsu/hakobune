#!/usr/bin/env python3
"""ui/licenses.txt: Hakobune's own license, then the notices of everything built into the programs. It's part of the interface,
so every download carries it (Settings, About, Licenses; /licenses.txt on a server).

  tools/licenses.py           write it (needs cargo, and the internet for libraries that aren't here yet)
  tools/licenses.py --check   end with an error when it's out of date, or when a library's license isn't one listed here

Run it after a change to a Cargo.lock, ui/vendor or ui/fonts."""
import collections, json, pathlib, re, subprocess, sys

root = pathlib.Path(__file__).resolve().parent.parent
out = root / "ui/licenses.txt"
TARGETS = {"src-tauri": ["x86_64-pc-windows-msvc", "aarch64-apple-darwin", "x86_64-apple-darwin", "x86_64-unknown-linux-gnu"],
           "server": ["x86_64-pc-windows-msvc", "aarch64-apple-darwin", "x86_64-unknown-linux-gnu", "x86_64-unknown-linux-musl", "aarch64-unknown-linux-musl"]}
# the ones we may use, all fit for the AGPL. Where a library offers a choice, the first of these it has is taken
KNOWN = ["MIT", "MIT-0", "Zlib", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "Apache-2.0", "Unicode-3.0", "BSL-1.0", "CC0-1.0", "Unlicense", "MPL-2.0", "CDLA-Permissive-2.0"]
FILE = re.compile(r"(licen[sc]e|copying|unlicense|copyright)", re.I)
MIT = """Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE."""


def crates():
    """Every library linked into a program, by name and version; not what only builds or tests it."""
    found = {}
    for part, targets in TARGETS.items():
        for target in targets:
            text = subprocess.run(["cargo", "metadata", "--locked", "--format-version", "1", "--filter-platform", target], cwd=root / part, check=True, stdout=subprocess.PIPE).stdout
            meta = json.loads(text)
            packages, nodes = {p["id"]: p for p in meta["packages"]}, {n["id"]: n for n in meta["resolve"]["nodes"]}
            todo, done = [meta["resolve"]["root"]], set()
            while todo:
                at = todo.pop()
                if at in done:
                    continue
                done.add(at)
                todo += [d["pkg"] for d in nodes[at]["deps"] if any(k["kind"] is None for k in d["dep_kinds"])]
            for i in done:
                if not packages[i]["name"].startswith("hakobune"):
                    found[packages[i]["name"], packages[i]["version"]] = packages[i]
    return [found[k] for k in sorted(found)]


def chosen(p, texts):
    """The licenses taken for a library: one of each choice ("OR"), all where they add up ("AND"). One whose text it brings along
    comes first."""
    said = re.sub(r" WITH LLVM-exception", "", p["license"] or "").replace("/", " OR ")
    picked = []
    for part in re.split(r" AND (?![^(]*\))", said):
        names = re.sub(r"[()]", "", part).split(" OR ")
        have = [k for k in KNOWN if k in [n.strip() for n in names]]
        if not have:
            sys.exit(f"{p['name']} {p['version']}: license {p['license']!r} isn't in KNOWN. Check that it fits the AGPL first.")
        picked.append(next((k for k in have if any(is_for(k, t) for t in texts)), have[0]))
    return picked


def is_for(name, text):
    """Is this the text of that license?"""
    t = " ".join(text.split()).lower()
    return {"MIT": "permission is hereby granted, free of charge" in t and "shall be included" in t, "MIT-0": "permission is hereby granted, free of charge" in t and "shall be included" not in t, "Apache-2.0": "apache license" in t and "version 2.0" in t, "MPL-2.0": "mozilla public license" in t,
            "Zlib": "this software is provided 'as-is'" in t or "provided \"as is\"" in t and "altered source versions" in t, "ISC": "permission to use, copy, modify, and" in t,
            "Unicode-3.0": "unicode" in t, "CC0-1.0": "cc0" in t or "creative commons" in t, "Unlicense": "public domain" in t, "BSL-1.0": "boost software license" in t,
            "CDLA-Permissive-2.0": "community data license agreement" in t}.get(name, "redistribution and use" in t or "permission to use" in t)


def made():
    libs, texts, plain = crates(), collections.OrderedDict(), {}
    folder = lambda p: pathlib.Path(p["manifest_path"]).parent
    read = lambda f: "\n".join(l.rstrip() for l in f.read_text(errors="replace").replace("\r", "").replace("\f", "").strip("\ufeff\n").split("\n")).strip("\n")
    files = {id(p): [read(f) for f in sorted(folder(p).iterdir()) if FILE.match(f.name) and f.is_file()] for p in libs}
    # the same words for everybody: for the few libraries that come without a file
    for p in libs:
        for t in files[id(p)]:
            for name in ("Apache-2.0", "MPL-2.0"):
                if is_for(name, t) and len(t) > 9000 and t.lstrip().lower().startswith(("apache license", "mozilla public license")):
                    plain.setdefault(name, t)

    def add(text, who):
        texts.setdefault(" ".join(text.split()), [text, []])[1].append(who)

    for p in libs:
        who = f"{p['name']} {p['version']}" + (f" ({p['repository']})" if p["repository"] else "") + (", with changes" if root in folder(p).parents else "")
        for notice in sorted(folder(p).glob("NOTICE*")):
            add(read(notice), who)
        for name in chosen(p, files[id(p)]):
            own = [t for t in files[id(p)] if is_for(name, t)]
            if own:
                add(own[0], who)
            elif name in plain:
                add(plain[name], who)
            elif name == "MIT":
                add(f"MIT License\n\nCopyright (c) {', '.join(re.sub(r' *<.*?>', '', a) for a in p['authors']) or 'the authors of ' + p['name']}\n\n{MIT}", who)
            else:
                near = [t for q in libs if q["repository"] == p["repository"] or q["name"].split("-")[0] == p["name"].split("-")[0] for t in files[id(q)] if is_for(name, t)]
                if not near:
                    sys.exit(f"{who}: no text of {name} found")
                add(near[0], who)
    add(read(root / "ui/vendor/ZXING-LICENSE.txt"), "ZXing for JavaScript (https://github.com/zxing-js/library)")
    add("The MIT License\n\nCopyright (c) 2009 Kazuhiko Arase\n\n" + MIT, "QR Code Generator for JavaScript (http://www.d-project.com/)")
    for f in sorted((root / "ui/fonts").glob("*-OFL.txt")):
        add(read(f), {"JetBrainsMono": "JetBrains Mono, with fewer characters", "ShareTechMono": "Share Tech Mono", "WorkbenchWide": "Workbench Wide, a wider version of Workbench"}[f.name[:-8]] + " (font)")
    rule = "=" * 100
    parts = ["Hakobune\nCopyright (C) 2026 zangetsu\n\nHakobune is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version, with the additional permission below. It comes WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n\nSource code: https://github.com/typezangetsu/hakobune\n\nCovers, logos and names of games, films, music, books and services belong to their owners and aren't under this license.\n\nBelow: the additional permission, the license, and the licenses of the libraries and fonts Hakobune is made with.",
             read(root / "LICENSE-EXCEPTION.md"), read(root / "LICENSE")]
    parts += [f"Used in Hakobune:\n  " + "\n  ".join(who) + "\n\n" + text for text, who in texts.values()]
    return f"\n\n{rule}\n\n".join(parts) + "\n", len(libs), len(texts)


text, n, m = made()
if "--check" in sys.argv:
    sys.exit(0 if out.exists() and out.read_text() == text else "ui/licenses.txt is out of date: run tools/licenses.py")
out.write_text(text)
print(f"{out.relative_to(root)}: {n} libraries, {m} texts, {len(text) // 1024} KB")
