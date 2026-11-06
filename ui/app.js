/* Shelf: catalogue of physical games or books. One core, two apps: config.js (APP) says which, with its fields and lookup.
   Everything lives in the app's own folder: data/library.json and data/covers/<id>.<ext>, so copying the folder moves it all.
   Storage goes through Store (below), the only part that talks to the desktop shell (Neutralino), so the shell can change. */
"use strict";
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- Store: app folder on disk (shell), or browser storage when opened as a plain page (development) ---------- */
const Store = (() => {
  const shell = typeof Neutralino !== "undefined" && typeof NL_PATH !== "undefined";
  let dir = "", covers = "";
  const mem = {};
  return {
    shell,
    async init() {
      if (!shell) return;
      Neutralino.init();
      dir = NL_PATH + "/data"; covers = dir + "/covers";
      for (const d of [dir, covers]) { try { await Neutralino.filesystem.createDirectory(d); } catch (e) { /* exists */ } }
    },
    get folder() { return shell ? dir : "(browser storage)"; },
    async load() {
      if (!shell) { try { return JSON.parse(localStorage.getItem("shelf-" + APP.kind) || "null"); } catch (e) { return null; } }
      try { return JSON.parse(await Neutralino.filesystem.readFile(dir + "/library.json")); } catch (e) { return null; }
    },
    async save(lib) {
      const text = JSON.stringify(lib, null, 1);
      if (!shell) { localStorage.setItem("shelf-" + APP.kind, text); return; }
      // write a temporary file, then swap it in, so a crash mid-write never leaves a half-written library
      await Neutralino.filesystem.writeFile(dir + "/library.json.tmp", text);
      try { await Neutralino.filesystem.remove(dir + "/library.json.bak"); } catch (e) {}
      try { await Neutralino.filesystem.move(dir + "/library.json", dir + "/library.json.bak"); } catch (e) {}
      await Neutralino.filesystem.move(dir + "/library.json.tmp", dir + "/library.json");
    },
    async putCover(name, bytes) {
      if (!shell) { mem[name] = bytes; return; }
      await Neutralino.filesystem.writeBinaryFile(covers + "/" + name, bytes);
    },
    async getCover(name) {
      if (!shell) return mem[name] || null;
      try { return await Neutralino.filesystem.readBinaryFile(covers + "/" + name); } catch (e) { return null; }
    },
    async delCover(name) {
      if (!shell) { delete mem[name]; return; }
      try { await Neutralino.filesystem.remove(covers + "/" + name); } catch (e) {}
    },
    async pickFile(title, filters) {
      if (!shell) return new Promise(res => { const i = el("input"); i.type = "file"; i.accept = filters.flatMap(f => f.extensions.map(x => "." + x)).join(",");
        i.onchange = async () => res(i.files[0] ? { name: i.files[0].name, bytes: await i.files[0].arrayBuffer(), text: await i.files[0].text() } : null); i.click(); });
      const [path] = await Neutralino.os.showOpenDialog(title, { filters }) || [];
      if (!path) return null;
      const isText = /\.(json|csv|txt)$/i.test(path);
      return { name: path.split(/[\\/]/).pop(), bytes: isText ? null : await Neutralino.filesystem.readBinaryFile(path), text: isText ? await Neutralino.filesystem.readFile(path) : null };
    },
    async saveFile(title, suggested, text) {
      if (!shell) { const a = el("a"); a.href = URL.createObjectURL(new Blob([text])); a.download = suggested; a.click(); return suggested; }
      const path = await Neutralino.os.showSaveDialog(title, { defaultPath: suggested });
      if (!path) return null;
      await Neutralino.filesystem.writeFile(path, text); return path;
    },
    async openFolder() { if (shell) await Neutralino.os.open(dir); },
    async setTitle(t) { document.title = t; if (shell) try { await Neutralino.window.setTitle(t); } catch (e) {} },
  };
})();

/* ---------- state ---------- */
let lib = { kind: APP.kind, version: 1, items: [] };
const urls = new Map();                         // cover file → blob: URL, made once per session
const ui = { q: "", group: "", sort: "title", editing: null, pendingCover: null };
try { Object.assign(ui, JSON.parse(localStorage.getItem("shelf-ui-" + APP.kind) || "{}"), { editing: null, pendingCover: null }); } catch (e) {}
const keepUi = () => { try { localStorage.setItem("shelf-ui-" + APP.kind, JSON.stringify({ q: ui.q, group: ui.group, sort: ui.sort })); } catch (e) {} };

function toast(msg, err) {
  const t = $("toast"); t.textContent = msg; t.className = "toast" + (err ? " err" : ""); t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, err ? 5000 : 2600);
}
const mime = n => /\.png$/i.test(n) ? "image/png" : /\.webp$/i.test(n) ? "image/webp" : /\.gif$/i.test(n) ? "image/gif" : "image/jpeg";
async function coverURL(name) {
  if (!name) return null;
  if (urls.has(name)) return urls.get(name);
  const bytes = await Store.getCover(name);
  if (!bytes) return null;
  const u = URL.createObjectURL(new Blob([bytes], { type: mime(name) })); urls.set(name, u); return u;
}

/* ---------- the shelf ---------- */
const groupOf = it => (it[APP.groupBy] || "").trim();
const subtitle = it => APP.subtitle(it).filter(Boolean).join(" · ");
const text = it => [it.title, ...APP.fields.map(f => it[f.key])].join(" ").toLowerCase();

function visible() {
  const words = ui.q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = lib.items.filter(it => (!ui.group || groupOf(it) === ui.group) && words.every(w => text(it).includes(w)));
  const by = { title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" }),
    added: (a, b) => (b.added || "").localeCompare(a.added || ""), year: (a, b) => (+b.year || 0) - (+a.year || 0),
    group: (a, b) => groupOf(a).localeCompare(groupOf(b)) || a.title.localeCompare(b.title), price: (a, b) => (+b.price || 0) - (+a.price || 0) };
  return list.sort(by[ui.sort] || by.title);
}

function drawFilters() {
  const counts = {};
  for (const it of lib.items) { const g = groupOf(it); if (g) counts[g] = (counts[g] || 0) + 1; }
  const box = $("filters"); box.replaceChildren();
  const chip = (label, value, n) => { const b = el("button", "chip", label); b.type = "button"; b.setAttribute("aria-pressed", String(ui.group === value));
    if (n != null) b.append(el("span", "n", n)); b.onclick = () => { ui.group = ui.group === value ? "" : value; keepUi(); draw(); }; return b; };
  const groups = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
  if (groups.length < 2) { ui.group = groups.includes(ui.group) ? ui.group : ""; return; }
  box.append(chip("All", "", lib.items.length), ...groups.map(g => chip(g, g, counts[g])));
}

async function draw() {
  drawFilters();
  const list = visible(), grid = $("grid");
  $("count").textContent = lib.items.length ? `${lib.items.length} ${lib.items.length === 1 ? APP.singular : APP.plural}` : "";
  const value = list.reduce((s, it) => s + (+it.price || 0), 0);
  $("stats").textContent = list.length !== lib.items.length ? `${list.length} shown` : (value ? `Paid in total: ${value.toLocaleString(undefined, { style: "currency", currency: APP.currency })}` : "");
  $("empty").hidden = lib.items.length > 0;
  $("sort").value = ui.sort; $("q").value = ui.q;
  grid.replaceChildren(...list.map(it => {
    const c = el("button", "card"); c.type = "button"; c.dataset.id = it.id;
    const cov = el("div", "cover"); cov.append(el("span", "none", it.title));
    if (APP.badge && APP.badge(it)) cov.append(el("span", "badge", APP.badge(it)));
    c.append(cov, el("span", "t", it.title), el("span", "s", subtitle(it)));
    c.onclick = () => openEdit(it);
    if (it.cover) coverURL(it.cover).then(u => { if (u) { const img = el("img"); img.alt = ""; img.src = u; img.loading = "lazy"; cov.querySelector(".none").replaceWith(img); } });
    return c;
  }));
  if (lib.items.length && !list.length) grid.append(el("p", "hint", "Nothing matches."));
}

/* ---------- add / edit ---------- */
function field(f, value) {
  const wrap = el("label", "field" + (f.wide ? " wide" : "")); wrap.append(el("span", null, f.label + (f.required ? " *" : "")));
  let input;
  if (f.type === "textarea") { input = el("textarea"); input.rows = 3; }
  else if (f.options) {
    input = el("input"); input.setAttribute("list", "dl-" + f.key);
    const dl = el("datalist"); dl.id = "dl-" + f.key;
    const used = [...new Set(lib.items.map(i => i[f.key]).filter(Boolean))];
    for (const o of [...new Set([...f.options, ...used])]) { const op = el("option"); op.value = o; dl.append(op); }
    wrap.append(dl);
  } else { input = el("input"); input.type = f.type || "text"; if (f.type === "number") input.step = f.step || "1"; }
  input.name = f.key; input.value = value ?? ""; if (f.placeholder) input.placeholder = f.placeholder;
  wrap.insertBefore(input, wrap.querySelector("datalist")); return wrap;
}

async function showCover(name, bytes) {
  const box = $("cover-preview"); box.replaceChildren();
  let u = null;
  if (bytes) u = URL.createObjectURL(new Blob([bytes], { type: mime(name || ".jpg") }));
  else if (name) u = await coverURL(name);
  if (u) { const img = el("img"); img.alt = ""; img.src = u; box.append(img); } else box.append(el("span", null, "No cover"));
}

function openEdit(it) {
  ui.editing = it || null; ui.pendingCover = null;
  $("edit-title").textContent = it ? "Edit " + APP.singular : "Add a " + APP.singular;
  $("delete-btn").hidden = !it;
  $("lookup").hidden = false; $("results").replaceChildren(); $("lookup-hint").textContent = APP.lookupHint;
  $("lookup-q").value = ""; $("lookup-q").placeholder = APP.lookupPlaceholder; $("lookup-label").textContent = it ? "Look it up again (replaces the details)" : "Look it up";
  $("fields").replaceChildren(...[{ key: "title", label: "Title", required: true, wide: true }, ...APP.fields].map(f => field(f, it ? it[f.key] : f.default)));
  showCover(it && it.cover);
  $("edit").showModal();
  (it ? $("fields").querySelector("input") : $("lookup-q")).focus();
}

async function lookup() {
  const q = $("lookup-q").value.trim(); if (!q) return;
  const hint = $("lookup-hint"), box = $("results"); hint.textContent = "Searching…"; box.replaceChildren();
  let found = [];
  try { found = await APP.lookup(q); }
  catch (e) { hint.textContent = "Couldn't reach the internet. Fill the details in yourself; nothing is lost."; return; }
  hint.textContent = found.length ? "Pick one to fill in the form (you can change anything afterwards)." : "Nothing found. Try fewer words, or fill it in yourself.";
  box.replaceChildren(...found.map(r => {
    const li = el("li"), b = el("button"); b.type = "button";
    const img = r.thumb ? Object.assign(el("img"), { src: r.thumb, alt: "", loading: "lazy" }) : el("span", "ph");
    const t = el("span"); t.append(el("b", null, r.title), el("span", null, r.sub || ""));
    b.append(img, t); b.onclick = () => pick(r); li.append(b); return li;
  }));
}

async function pick(r) {
  const form = $("edit-form");
  for (const [k, v] of Object.entries(r.fields)) if (v != null && v !== "" && form.elements[k]) form.elements[k].value = v;
  $("results").replaceChildren(); $("lookup-hint").textContent = r.cover ? "Fetching the cover…" : "Filled in. Check and save.";
  if (r.cover) {
    try {
      const res = await fetch(r.cover); if (!res.ok) throw 0;
      const bytes = await res.arrayBuffer(); if (bytes.byteLength < 1000) throw 0;   // Open Library answers a 1×1 gif when it has no cover
      const ext = (res.headers.get("content-type") || "").includes("png") ? ".png" : ".jpg";
      ui.pendingCover = { ext, bytes }; await showCover("x" + ext, bytes);
      $("lookup-hint").textContent = "Filled in. Check and save.";
    } catch (e) { $("lookup-hint").textContent = "Filled in, but the cover couldn't be fetched. You can add your own photo."; }
  }
}

async function save(ev) {
  ev.preventDefault();
  const form = $("edit-form"), title = form.elements.title.value.trim();
  form.elements.title.setAttribute("aria-invalid", String(!title));
  if (!title) { form.elements.title.focus(); return; }
  const it = ui.editing || { id: uid(), added: today() };
  it.title = title;
  for (const f of APP.fields) { const v = form.elements[f.key].value.trim(); if (v) it[f.key] = f.type === "number" ? +v : v; else delete it[f.key]; }
  if (ui.pendingCover) {
    if (ui.pendingCover.clear) { if (it.cover) { await Store.delCover(it.cover); urls.delete(it.cover); } delete it.cover; }
    else { const name = it.id + "-" + Date.now().toString(36) + ui.pendingCover.ext;
      await Store.putCover(name, ui.pendingCover.bytes); if (it.cover) { await Store.delCover(it.cover); urls.delete(it.cover); } it.cover = name; }
  }
  if (!ui.editing) lib.items.push(it);
  await persist(); $("edit").close(); toast(ui.editing ? "Saved." : `Added “${it.title}”.`); draw();
}

async function remove() {
  const it = ui.editing; if (!it || !confirm(`Delete “${it.title}” from your shelf?`)) return;
  lib.items = lib.items.filter(x => x !== it);
  if (it.cover) { await Store.delCover(it.cover); urls.delete(it.cover); }
  await persist(); $("edit").close(); toast(`Deleted “${it.title}”.`); draw();
}

async function persist() {
  lib.saved = new Date().toISOString();
  try { await Store.save(lib); } catch (e) { toast("Couldn't save: is the app folder read-only? " + (e.message || e), true); throw e; }
}

/* ---------- backup, restore, spreadsheet ---------- */
const b64 = buf => { let s = ""; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => { const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a.buffer; };

async function backup() {
  const covers = {};
  for (const it of lib.items) if (it.cover) { const b = await Store.getCover(it.cover); if (b) covers[it.cover] = b64(b); }
  const file = JSON.stringify({ shelf: APP.kind, made: new Date().toISOString(), library: lib, covers });
  const path = await Store.saveFile("Save a backup", `shelf-${APP.kind}-backup-${today()}.json`, file);
  if (path) toast("Backup saved: everything, covers included, in one file.");
}

async function restore() {
  const f = await Store.pickFile("Choose a Shelf backup", [{ name: "Shelf backup", extensions: ["json"] }]);
  if (!f) return;
  let data; try { data = JSON.parse(f.text); } catch (e) { return toast("That file isn't a Shelf backup.", true); }
  if (!data || data.shelf !== APP.kind || !data.library || !Array.isArray(data.library.items))
    return toast(data && data.shelf ? `That's a ${data.shelf} backup; this is the ${APP.kind} app.` : "That file isn't a Shelf backup.", true);
  const mode = lib.items.length ? (confirm(`Restore ${data.library.items.length} ${APP.plural}?\n\nOK = add them to what's here (duplicates are skipped)\nCancel = stop`) ? "merge" : null) : "merge";
  if (!mode) return;
  const have = new Set(lib.items.map(i => i.id)); let n = 0;
  for (const it of data.library.items) {
    if (have.has(it.id)) continue;
    if (it.cover && data.covers[it.cover]) await Store.putCover(it.cover, unb64(data.covers[it.cover])); else delete it.cover;
    lib.items.push(it); n++;
  }
  await persist(); draw(); toast(`Restored ${n} ${n === 1 ? APP.singular : APP.plural}.`);
}

async function csv() {
  const cols = ["title", ...APP.fields.map(f => f.key), "added"], head = ["Title", ...APP.fields.map(f => f.label), "Added"];
  const q = v => { const s = v == null ? "" : String(v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [head, ...visible().map(it => cols.map(c => it[c]))].map(r => r.map(q).join(","));
  const path = await Store.saveFile("Export a spreadsheet", `shelf-${APP.kind}-${today()}.csv`, "﻿" + rows.join("\r\n"));
  if (path) toast("Spreadsheet saved (opens in Excel, Numbers or LibreOffice).");
}

/* ---------- wiring ---------- */
function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem("shelf-theme", t); } catch (e) {} }

async function main() {
  await Store.init();
  try { setTheme(localStorage.getItem("shelf-theme") || "dark"); } catch (e) {}
  document.documentElement.style.setProperty("--ratio", APP.ratio);
  $("app-title").textContent = APP.title; await Store.setTitle(APP.windowTitle);
  lib = (await Store.load()) || lib; lib.items = lib.items || [];
  let qt; $("q").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { ui.q = e.target.value; keepUi(); draw(); }, 120); });
  $("sort").onchange = e => { ui.sort = e.target.value; keepUi(); draw(); };
  $("add-btn").onclick = () => openEdit(null);
  $("lookup-go").onclick = lookup;
  $("lookup-q").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); lookup(); } });
  $("edit-form").addEventListener("submit", save);
  $("delete-btn").onclick = remove;
  document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => $("edit").close());
  $("photo-btn").onclick = async () => {
    const f = await Store.pickFile("Choose a photo", [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp"] }]);
    if (!f || !f.bytes) return;
    const ext = "." + (f.name.split(".").pop() || "jpg").toLowerCase().replace("jpeg", "jpg");
    ui.pendingCover = { ext, bytes: f.bytes }; showCover("x" + ext, f.bytes);
  };
  $("photo-clear").onclick = () => { ui.pendingCover = { clear: true }; showCover(null); };
  const menu = $("menu"), mb = $("menu-btn");
  const closeMenu = () => { menu.hidden = true; mb.setAttribute("aria-expanded", "false"); };
  mb.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; mb.setAttribute("aria-expanded", String(!menu.hidden)); if (!menu.hidden) menu.querySelector("button").focus(); };
  document.addEventListener("click", e => { if (!menu.contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeMenu();
    if (e.key === "/" && document.activeElement === document.body) { e.preventDefault(); $("q").focus(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n" && !$("edit").open) { e.preventDefault(); openEdit(null); }
  });
  menu.onclick = async e => {
    const act = e.target.dataset && e.target.dataset.act; if (!act) return; closeMenu();
    if (act === "backup") backup(); else if (act === "restore") restore(); else if (act === "csv") csv();
    else if (act === "theme") setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
    else if (act === "folder") { if (Store.shell) Store.openFolder(); else toast("Data folder: " + Store.folder); }
  };
  if (Store.shell) Neutralino.events.on("windowClose", () => Neutralino.app.exit());
  draw();
}
main();
