/* Memory Archive: one app, four collections (Games, Consoles, Movies & TV, Books). All saving goes through Store: in the desktop app that is
   the Rust side (library.json and covers/ in the data folder next to the app); opened as a plain page (layout work) it
   is the browser's own storage. Every edit saves by itself; nothing to remember to press. */
"use strict";

const $ = id => document.getElementById(id);
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === "dataset") Object.assign(e.dataset, v); else if (v !== undefined) e[k] = v; }
  e.append(...kids.filter(k => k != null && k !== false)); return e;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };   // local date, not UTC

/* ---------- what each collection holds ---------- */
const CONDITION = ["", "Sealed", "New", "Like new", "Good", "Fair", "Poor"];
const PLATFORMS = ["PlayStation 5", "PlayStation 4", "PlayStation 3", "PlayStation 2", "PlayStation", "PSP", "PS Vita",
  "Nintendo Switch 2", "Nintendo Switch", "Wii U", "Wii", "GameCube", "Nintendo 64", "SNES", "NES", "Nintendo 3DS", "Nintendo DS",
  "Game Boy Advance", "Game Boy Color", "Game Boy", "Xbox Series X|S", "Xbox One", "Xbox 360", "Xbox", "PC",
  "Mega Drive", "Dreamcast", "Saturn", "Master System"];
const COLLECTIONS = {
  games: {
    label: "Games", one: "game", sub: i => i.platform,
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "platform", label: "Platform", list: "platforms" },
      { k: "edition", label: "Edition" },
      { k: "region", label: "Region", options: ["", "PAL", "NTSC-U", "NTSC-J", "Region free"] },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "completeness", label: "Completeness", options: ["", "Complete in box", "Game and case", "Game only", "Sealed"] },
      { k: "barcode", label: "Barcode (UPC / EAN)" },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      { k: "keepCur", label: "Currency", options: ["", "EUR", "USD", "JPY"], labels: { "": "As in Settings", EUR: "Always euro (€)", USD: "Always US dollar ($)", JPY: "Always yen (¥)" } },
      { k: "value", label: "Current value", type: "number" },
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "platform", "edition", "region", "condition", "completeness", "price", "value", "profit"],
  },
  consoles: {
    label: "Consoles", one: "console", sub: i => [i.manufacturer, i.edition].filter(Boolean).join(" · "),
    fields: [
      { k: "title", label: "Name", wide: true, required: true },
      { k: "manufacturer", label: "Maker", list: "makers" },
      { k: "model", label: "Model number" },
      { k: "edition", label: "Edition / colour" },
      { k: "region", label: "Region", options: ["", "PAL", "NTSC-U", "NTSC-J", "Region free"] },
      { k: "serial", label: "Serial number" },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "completeness", label: "Completeness", options: ["", "Complete in box", "Boxed, missing parts", "Console and cables", "Console only"] },
      { k: "modded", label: "Modified", options: ["", "No", "Yes"] },
      { k: "storage", label: "Storage" },
      { k: "barcode", label: "Barcode (UPC / EAN)" },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      { k: "keepCur", label: "Currency", options: ["", "EUR", "USD", "JPY"], labels: { "": "As in Settings", EUR: "Always euro (€)", USD: "Always US dollar ($)", JPY: "Always yen (¥)" } },
      { k: "value", label: "Current value", type: "number" },
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "manufacturer", "model", "edition", "region", "condition", "completeness", "price", "value", "profit"],
  },
  movies: {
    label: "Movies & TV", one: "title", many: "movies and shows", sub: i => [i.format, i.kind === "Movie" || !i.kind ? i.year : [i.kind, i.season].filter(Boolean).join(" ")].filter(Boolean).join(" · "),
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "kind", label: "Type", options: ["", "Movie", "TV series", "Season", "Complete series", "Mini-series", "Collection / box set"] },
      { k: "season", label: "Season(s)" },
      { k: "year", label: "Year", type: "number" },
      { k: "format", label: "Format", options: ["", "4K UHD", "4K UHD + Blu-ray", "Blu-ray", "Blu-ray 3D", "DVD", "VHS", "LaserDisc"] },
      { k: "edition", label: "Edition", list: "editions" },
      { k: "region", label: "Region", options: ["", "Region free", "A (Americas, East Asia)", "B (Europe, Africa, Oceania)", "C (Asia)", "DVD 1", "DVD 2", "DVD 3", "DVD 4", "DVD 5", "DVD 6"] },
      { k: "discs", label: "Discs", type: "number" },
      { k: "studio", label: "Studio / distributor" },
      { k: "director", label: "Director / creator" },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "barcode", label: "Barcode (UPC / EAN)" },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      { k: "keepCur", label: "Currency", options: ["", "EUR", "USD", "JPY"], labels: { "": "As in Settings", EUR: "Always euro (€)", USD: "Always US dollar ($)", JPY: "Always yen (¥)" } },
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "kind", "year", "format", "edition", "region", "condition", "price"],
  },
  books: {
    label: "Books", one: "book", sub: i => i.author,
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "author", label: "Author", wide: true },
      { k: "series", label: "Series" },
      { k: "format", label: "Format", options: ["", "Hardcover", "Paperback", "Mass market", "Box set", "Comic / manga"] },
      { k: "edition", label: "Edition" },
      { k: "language", label: "Language" },
      { k: "pages", label: "Pages", type: "number" },
      { k: "isbn", label: "ISBN" },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      { k: "keepCur", label: "Currency", options: ["", "EUR", "USD", "JPY"], labels: { "": "As in Settings", EUR: "Always euro (€)", USD: "Always US dollar ($)", JPY: "Always yen (¥)" } },
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "author", "series", "format", "language", "condition", "price"],
  },
};
const EDITIONS = ["Standard", "Steelbook", "Collector's edition", "Limited edition", "Special edition", "Director's cut", "Extended edition", "Criterion Collection", "Arrow Video", "Slipcover"];
const MAKERS = ["Sony", "Nintendo", "Microsoft", "Sega", "Atari", "NEC", "SNK", "Valve", "Panasonic", "Philips", "Bandai", "Analogue"];
const label = (col, k) => (COLLECTIONS[col].fields.find(f => f.k === k) || { label: k === "added" ? "Recently added" : k === "profit" ? "Profit" : k === "reached" ? "Price watch" : k }).label;
const NUMERIC = new Set(["price", "value", "profit", "pages", "year", "discs"]);
// profit: what a copy is worth now against what was paid for it, when both are known
const known = v => v !== "" && v != null && !isNaN(v);
/* Money: every amount is kept in the currency it was entered or imported in (price + priceCur, value + valueCur)
   and shown in the currency chosen in Settings, converted at the European Central Bank's rate of the day. An item
   can keep its own currency instead (keepCur, in its panel); totals are always in the Settings currency. */
const CURRENCIES = ["EUR", "USD", "JPY"];
const rateOf = cur => cur === "USD" ? 1 : ui.money.rates?.[cur];
const convert = (n, from, to) => from === to ? n : rateOf(from) && rateOf(to) ? n / rateOf(from) * rateOf(to) : undefined;
const roundIn = (n, cur) => n === undefined ? undefined : cur === "JPY" ? Math.round(n) : Math.round(n * 100) / 100;
const shownCur = i => i.keepCur || ui.money.cur;
const amountIn = (i, k, cur) => known(i[k]) ? roundIn(convert(Number(i[k]), i[k + "Cur"] || ui.money.cur, cur), cur) : undefined;
const profitIn = (i, cur) => { const v = amountIn(i, "value", cur), p = amountIn(i, "price", cur); return v !== undefined && p !== undefined ? roundIn(v - p, cur) : undefined; };
const profitOf = i => profitIn(i, ui.money.cur);
const MONEY = new Set(["price", "value", "profit", "target"]);
const valueOf = (i, k, cur = ui.money.cur) => k === "profit" ? profitIn(i, cur) : k === "reached" ? (reached(i) ? "Target reached" : "") : MONEY.has(k) ? amountIn(i, k, cur) : i[k];
const plain = (n, cur) => cur === "JPY" ? String(Math.round(n)) : n.toFixed(2);
const signed = (n, cur = ui.money.cur) => (n > 0 ? "+" : n < 0 ? "−" : "") + plain(Math.abs(n), cur);
const money = (n, cur) => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur }).format(n); } catch (e) { return `${n.toFixed(2)} ${cur}`; } };
// an import that couldn't tell an item's platform (or a console's maker) marks it, so it can be found and fixed
const CHECK_TEXT = { platform: "Platform unknown: the import couldn't tell which. Choose the right one.", manufacturer: "Maker unknown: the import couldn't tell which. Choose the right one." };

/* ---------- Store ---------- */
const T = window.__TAURI__;
const Store = T ? {
  where: () => T.core.invoke("info"),
  load: async () => { const t = await T.core.invoke("load"); return t ? JSON.parse(t) : null; },
  save: lib => T.core.invoke("save", { text: JSON.stringify(lib, null, 1) }),
  putCover: (name, bytes) => T.core.invoke("put_cover", bytes, { headers: { name } }),
  getCover: name => T.core.invoke("get_cover", { name }),           // → ArrayBuffer
  delCover: name => T.core.invoke("del_cover", { name }),
  exportFile: (name, text) => T.core.invoke("export_file", { name, text }),   // → full path
  exportBytes: (name, bytes) => T.core.invoke("export_bytes", bytes, { headers: { name } }),   // → full path
  showExports: () => T.core.invoke("show_exports"),
  fetchImage: url => T.core.invoke("fetch_image", { url }),          // → ArrayBuffer
  openImport: async bytes => JSON.parse(await T.core.invoke("open_import", bytes)),   // zip or GAMEYE backup → JSON
  fetchText: url => T.core.invoke("fetch_text", { url }),           // price and barcode services, see lib.rs
} : {
  where: async () => "this browser (development)",
  load: async () => { try { return JSON.parse(localStorage.getItem("ma-library") || "null"); } catch (e) { return null; } },
  save: async lib => localStorage.setItem("ma-library", JSON.stringify(lib)),
  putCover: async (name, bytes) => localStorage.setItem("ma-cover-" + name, await toDataURL(new Blob([bytes]))),
  getCover: async name => { const d = localStorage.getItem("ma-cover-" + name); return d ? (await fetch(d)).arrayBuffer() : null; },
  delCover: async name => localStorage.removeItem("ma-cover-" + name),
  // browser preview: a download instead of the Exports folder
  exportFile: async (name, text) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name }); a.click(); return name; },
  exportBytes: async (name, bytes) => { const a = h("a", { href: URL.createObjectURL(new Blob([bytes])), download: name }); a.click(); return name; },
  showExports: async () => {},
  fetchImage: async url => (await fetch(url)).arrayBuffer(),
  openImport: async () => { throw new Error("zips and GAMEYE backups open in the desktop app; in the browser, unzip the CSV first"); },
  fetchText: async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status}: ${(await r.text()).slice(0, 200)}`); return r.text(); },
};
const toDataURL = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });

/* ---------- state ---------- */
let lib = { version: 1, lists: [{ id: "main", name: "Collection" }], home: "main", games: [], consoles: [], movies: [], books: [] };
const pref = (() => { try { return JSON.parse(localStorage.getItem("ma-ui") || "{}"); } catch (e) { return {}; } })();
const ui = { shelf: pref.shelf === "wish" ? "wish" : "owned", col: pref.col || "games", view: pref.view || "wall", theme: pref.theme || "system", sort: pref.sort || { games: "title", books: "title" }, dir: pref.dir || {},
             money: { cur: "EUR", rates: {}, ratesOn: "", remind: true, remindDays: 30, remindedOn: "", ...(pref.money || {}) },
             keys: { pricecharting: "", googlebooks: "", upcdatabase: "", goupc: "", barcodelookup: "", ...(pref.keys || {}) },
             sources: { openlibrary: true, googlebooks: true, upcitemdb: true, upcdatabase: true, pricecharting: true, goupc: true, barcodelookup: true, ...(pref.sources || {}) },
             vhs: { fx: "full", noise: true, hs: true, scan: true, stamp: false, ...(pref.vhs || {}) }, hiddenCols: pref.hiddenCols || [],
             wallLabel: pref.wallLabel !== false, q: "", sel: null, isNew: false, draft: null };
ui.picked = new Set(); ui.list = "main";
const keepUi = () => { try { localStorage.setItem("ma-ui", JSON.stringify({ col: ui.col, view: ui.view, theme: ui.theme, sort: ui.sort, dir: ui.dir, shelf: ui.shelf, money: ui.money, keys: ui.keys, sources: ui.sources, vhs: ui.vhs, hiddenCols: ui.hiddenCols, wallLabel: ui.wallLabel })); } catch (e) {} };
// the open collection's items: the ones owned, or the wishlist (items marked wish: true)
const isWish = i => !!i.wish;
const items = () => lib[ui.col].filter(i => ui.shelf === "wish" ? isWish(i) : !isWish(i) && inList(i));
const owned = c => lib[c].filter(i => !i.wish && inList(i));
// Collections: every library starts with one ("main", named Collection) and can have more, each holding items from every
// tab. lib.home is the main one: it opens first, and new things go there when no other is open. An item without a
// list, or with one that's gone, is in the main one. ui.list is the open one, or "all". The wishlist stands apart.
const listOf = i => lib.lists.some(l => l.id === (i.list || "main")) ? i.list || "main" : lib.home;
const inList = i => ui.list === "all" || listOf(i) === ui.list;
const listName = id => id === "all" ? "All collections" : lib.lists.find(l => l.id === id)?.name || "Collection";
const intoList = () => ui.list === "all" ? lib.home : ui.list;
const putIn = (item, id) => { if (id === "main") delete item.list; else item.list = id; return item; };
const inListCount = id => Object.keys(COLLECTIONS).reduce((n, c) => n + lib[c].filter(i => !i.wish && (id === "all" || listOf(i) === id)).length, 0);
function addList(name) { const l = { id: uid(), name }; lib.lists.push(l); return l.id; }
const fieldsFor = item => COLLECTIONS[ui.col].fields.filter(f => item?.wish ? !f.owned : !f.wish);
// List columns: the wishlist swaps what was paid and the profit for the target price and whether it's been reached
const columnsNow = col => ui.shelf === "wish" ? [...col.columns.filter(c => c !== "price" && c !== "profit"), "target", "reached"] : col.columns;
const reached = i => { if (!i.wish) return false; const cur = ui.money.cur, v = amountIn(i, "value", cur), t = amountIn(i, "target", cur); return v !== undefined && t !== undefined && v <= t; };

function toast(msg, err) {
  const t = $("toast"); t.textContent = msg; t.className = "toast" + (err ? " err" : ""); t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), err ? 6000 : 2200);
}

let saving = Promise.resolve();
function persist() {
  // one save at a time, in order; the newest state always ends up on disk
  saving = saving.then(() => Store.save(lib)).then(() => { $("saved").textContent = "Saved"; },
    e => toast("Couldn't save: " + e, true));
  return saving;
}

/* ---------- covers. In the app the webview reads each cover straight from the covers folder (Tauri's asset
   protocol): nothing is copied into the page's memory and the webview caches and frees pictures itself. A replaced
   cover gets a new file name, so a cached old picture can't show. The browser preview keeps one blob URL per file. */
const urls = new Map();
const coversDir = T ? T.core.invoke("covers_dir").catch(() => null) : Promise.resolve(null);
const newCoverName = (item, bytes) => `${item.id}-${Date.now().toString(36)}.${bytes.ext || "jpg"}`;
async function setCover(item, bytes) {          // store a new picture and drop the one it replaces
  const name = newCoverName(item, bytes), old = item.cover;
  await Store.putCover(name, bytes); item.cover = name;
  if (old && old !== name) { Store.delCover(old).catch(() => {}); dropCopies(old); if (urls.has(old)) { URL.revokeObjectURL(urls.get(old)); urls.delete(old); } }
}
async function coverURL(name) {
  if (!name) return null;
  if (urls.has(name)) return urls.get(name);
  const dir = await coversDir;
  if (dir) { const u = T.core.convertFileSrc(dir + name); urls.set(name, u); return u; }
  try {
    const buf = await Store.getCover(name);
    if (!buf) return null;
    const url = URL.createObjectURL(new Blob([buf]));
    urls.set(name, url); return url;
  } catch (e) { return null; }
}
// Copies made once per cover and kept for the session (about 15 KB each): small ones (300 px tall) for the Wall when it's
// zoomed out or a globe, where hundreds are on screen, and in the VHS appearance copies with the washed-out colours and
// the blue and red edges already in the picture. As a CSS filter that look was worked out again for every cover on
// every frame, and the globe ran at 5 frames a second.
// The picture's bytes come through the Store, not from the cover's address: the app serves covers from another origin,
// and a canvas that has drawn one of those can't be read back.
const copies = new Map();
let baking = Promise.resolve();                  // one at a time, so making a hundred copies never holds up a frame for long
function wash(g, w, h, full) {                   // the same sums as CSS saturate(), contrast() and brightness()
  const [sat, con, bri] = full ? [.6, .86, 1.06] : [.8, .94, 1.02], d = g.getImageData(0, 0, w, h), p = d.data, add = 127.5 * (1 - con);
  for (let k = 0; k < p.length; k += 4) {
    const l = (.213 * p[k] + .715 * p[k + 1] + .072 * p[k + 2]) * (1 - sat);
    for (let c = 0; c < 3; c++) p[k + c] = ((l + p[k + c] * sat) * con + add) * bri;
  }
  g.putImageData(d, 0, 0);
  if (full) { g.fillStyle = "rgba(40,110,255,.32)"; g.fillRect(0, 0, 2, h); g.fillStyle = "rgba(255,40,60,.32)"; g.fillRect(w - 2, 0, 2, h); }
}
function copyURL(name, small, look) {
  const key = `${name}|${small ? "s" : "l"}|${look}`;
  if (copies.has(key)) return copies.get(key);
  const p = (async () => {
    try {
      const buf = await Store.getCover(name); if (!buf) return null;
      const bmp = await createImageBitmap(new Blob([buf]));
      const job = baking.then(async () => {
        const s = Math.min(1, (small ? 300 : 720) / bmp.height), w = Math.max(1, Math.round(bmp.width * s)), hh = Math.max(1, Math.round(bmp.height * s));
        const c = h("canvas", { width: w, height: hh }), g = c.getContext("2d", { willReadFrequently: !!look });
        g.drawImage(bmp, 0, 0, w, hh); bmp.close(); if (look) wash(g, w, hh, look === "full");
        const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .82));
        return blob && URL.createObjectURL(blob);
      });
      baking = job.catch(() => {});
      return await job || coverURL(name);
    } catch (e) { return coverURL(name); }
  })();
  copies.set(key, p); return p;
}
async function dropCopies(name) {                // a replaced or removed cover gives its copies' memory back
  for (const [k, p] of [...copies]) if (k.startsWith(name + "|")) { copies.delete(k); const u = await p; if (u && u.startsWith("blob:") && u !== urls.get(name)) URL.revokeObjectURL(u); }
}
function coverEl(item) {
  const box = h("div", { className: "cover" }, h("span", { className: "ph" }, initials(item.title)));
  if (item.cover) coverURL(item.cover).then(u => {
    if (!u) return;
    const img = h("img", { alt: "", decoding: "async" });
    img.onload = () => img.classList.add("ready"); img.src = u; box.append(img);
  });
  return box;
}
const initials = t => (t || "").trim() ? t.trim().split(/\s+/).slice(0, 3).map(w => w[0]).join("").toUpperCase() : "?";

// photos are scaled down to 900 px on the long side and stored as JPEG, so the folder stays small and quick to copy
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = h("canvas", { width: Math.round(bmp.width * s), height: Math.round(bmp.height * s) });
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  // WebP is about a third smaller than JPEG at the same look; where the webview can't write WebP it hands back
  // another format, and JPEG is used instead
  let blob = await new Promise(r => c.toBlob(r, "image/webp", .82));
  if (!blob || blob.type !== "image/webp") blob = await new Promise(r => c.toBlob(r, "image/jpeg", .86));
  const out = new Uint8Array(await blob.arrayBuffer()); out.ext = blob.type === "image/webp" ? "webp" : "jpg";
  return out;
}

/* ---------- list of what's shown ---------- */
function visible() {
  const q = ui.q.trim().toLowerCase(), col = COLLECTIONS[ui.col];
  let out = items().filter(i => !q || col.fields.some(f => String(i[f.k] ?? "").toLowerCase().includes(q)));
  const k = ui.sort[ui.col] || "title", dir = ui.dir[ui.col] || (k === "added" ? -1 : 1);
  out.sort((a, b) => {
    const x = valueOf(a, k), y = valueOf(b, k);
    if (x === y || (x == null && y == null)) return (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base", numeric: true });
    if (x == null || x === "") return 1; if (y == null || y === "") return -1;
    return (NUMERIC.has(k) ? x - y : String(x).localeCompare(String(y), undefined, { sensitivity: "base", numeric: true })) * dir;
  });
  return out;
}

/* ---------- render ---------- */
function render() {
  const col = COLLECTIONS[ui.col], list = visible();
  document.body.className = ui.col + (ui.sel || ui.isNew ? " panel-open" : "");
  for (const b of document.querySelectorAll(".tabs button")) { b.setAttribute("aria-selected", String(b.dataset.col === ui.col)); b.hidden = ui.hiddenCols.includes(b.dataset.col); }
  for (const b of document.querySelectorAll(".seg button[data-view]")) b.setAttribute("aria-checked", String(b.dataset.view === ui.view));
  for (const c of Object.keys(COLLECTIONS)) $("n-" + c).textContent = owned(c).length || "";
  for (const b of document.querySelectorAll(".shelf [data-shelf]")) b.setAttribute("aria-checked", String(b.dataset.shelf === (ui.shelf || "owned")));
  $("list-name").textContent = listName(ui.list);
  const wishN = lib[ui.col].filter(isWish).length, hits = lib[ui.col].filter(reached).length;
  $("n-wish").textContent = wishN ? (hits ? `${wishN} · ${hits} ✓` : wishN) : "";
  $("stats").hidden = ui.view !== "stats";
  $("q").placeholder = "Search " + (col.many || col.label.toLowerCase());

  const sortKeys = ["title", ...columnsNow(col).filter(k => k !== "title"), "added"];
  $("sort").replaceChildren(...sortKeys.map(k => h("option", { value: k, textContent: label(ui.col, k), selected: (ui.sort[ui.col] || "title") === k })));

  const empty = !items().length, none = !empty && !list.length;
  $("empty").hidden = !(empty || none);
  const wishing = ui.shelf === "wish";
  $("empty-title").textContent = empty ? (wishing ? "Your wishlist is empty" : `No ${col.many || col.label.toLowerCase()} yet`) : "Nothing matches";
  $("empty-text").textContent = empty ? (wishing ? `Add a ${col.one} you're looking for, with the price you'd pay for it. When its current value drops to that price, it's marked ✓.` : `Add your first ${col.one}: a ${col.fields[0].label.toLowerCase()} is enough, the rest can wait.`) : `No ${col.many || col.label.toLowerCase()} match “${ui.q}”.`;
  $("empty-add").textContent = empty ? `Add a ${col.one}` : "Clear search"; $("empty-add").dataset.act = empty ? "add" : "clear";

  const grid = ui.view === "grid", wall = ui.view === "wall", stats = ui.view === "stats";
  if (stats) { $("empty").hidden = true; renderStats(); }
  $("grid").hidden = !grid || !list.length; $("list").hidden = ui.view !== "list" || !list.length; $("wall").hidden = !wall || !list.length;
  // the Wall fills the page edge to edge, but only when it's showing: an empty collection keeps the normal page, so
  // the "No games yet" message sits in the same place in every view
  document.body.classList.toggle("view-wall", !$("wall").hidden);
  if (wall) Wall.set(list);
  else if (grid) {
    $("grid").replaceChildren(...list.map(i => h("button", { type: "button", className: "card", dataset: { id: i.id } },
      coverEl(i), h("span", { className: "t", textContent: i.title || "Untitled" }), h("span", { className: "s", textContent: (i.check ? "⚠ " : "") + (reached(i) ? "✓ Target reached · " : "") + (col.sub(i) || ""), title: i.check ? CHECK_TEXT[i.check] : "" }))));
  } else {
    const k = ui.sort[ui.col] || "title", dir = ui.dir[ui.col] || 1;
    const allOn = list.length && list.every(i => ui.picked.has(i.id));
    $("list-head").replaceChildren(h("th", { className: "pick" }, h("input", { type: "checkbox", className: "pick-all", checked: !!allOn, ariaLabel: "Select all shown" })), h("th", { className: "thumb" }), ...columnsNow(col).map(c => h("th", {
      textContent: label(ui.col, c), className: NUMERIC.has(c) ? "num" : "", dataset: { k: c },
      ariaSort: c === k ? (dir > 0 ? "ascending" : "descending") : "none" })));
    $("list-body").replaceChildren(...list.map(i => h("tr", { dataset: { id: i.id }, tabIndex: 0, className: ui.picked.has(i.id) ? "picked" : "" },
      h("td", { className: "pick" }, h("input", { type: "checkbox", className: "pick-one", checked: ui.picked.has(i.id), ariaLabel: "Select " + (i.title || "item") })),
      h("td", { className: "thumb" }, coverEl(i)),
      ...columnsNow(col).map(c => {
        const cur = shownCur(i), v = valueOf(i, c, cur), cash = MONEY.has(c);
        let text = cash && known(v) ? (c === "profit" ? signed(v, cur) : plain(v, cur)) + (i.keepCur ? " " + cur : "") : (v ?? "");
        if (c === i.check) text = "⚠ " + text;
        return h("td", { className: [NUMERIC.has(c) ? "num" : "", c === "profit" && v ? (v > 0 ? "gain" : "loss") : "", c === "reached" && v ? "gain" : "", c === i.check ? "check" : ""].join(" ").trim(),
          textContent: text, title: c === i.check ? CHECK_TEXT[i.check] : String(text) });
      }))));
  }
  markCurrent(); renderBulk();
  if (ui.shelf === "wish") {
    const n = items().length, hit = items().filter(reached).length, cur = ui.money.cur, want = items().reduce((s, i) => s + (amountIn(i, "target", cur) || 0), 0);
    $("count").textContent = n ? [`${n} on the wishlist`, want && `${money(want, cur)} in target prices`, hit && `✓ ${hit} at or below target`].filter(Boolean).join(" · ") : "";
    return;
  }
  const total = items().length, cur = ui.money.cur, sum = f => items().reduce((s, i) => s + (Number(f(i)) || 0), 0);
  const spent = sum(i => amountIn(i, "price", cur)), worth = sum(i => amountIn(i, "value", cur)), both = items().filter(i => profitOf(i) !== undefined), profit = both.reduce((s, i) => s + profitOf(i), 0);
  const unsure = items().filter(i => i.check).length;
  $("count").textContent = total ? [`${total} ${total === 1 ? col.one : col.many || col.label.toLowerCase()}`, spent && `${money(spent, cur)} spent`, worth && `worth ${money(worth, cur)} now`,
    both.length && `${profit >= 0 ? "profit" : "loss"} ${money(Math.abs(profit), cur)} on ${both.length} with both prices`, unsure && `⚠ ${unsure} to check`].filter(Boolean).join(" · ") : "";
}
function markCurrent() {
  for (const e of document.querySelectorAll("[data-id]")) e.setAttribute("aria-current", String(e.dataset.id === ui.sel));
}

/* ---------- Wall ----------
   The collection on an endless honeycomb (odd rows shifted half a cover), wrapped both ways, so it can be dragged or
   scrolled any direction forever. One cover always rests in the middle at full size; the rest shrink and fade with
   their distance from it, and the smaller ones are packed closer (like the Apple Watch home screen), so the edges stay
   full. A drag follows the pointer 1:1; on release the Wall projects where the flick was heading, picks the cover
   nearest that point and springs there carrying the release speed. A press while it's moving only stops it. Only the
   covers on screen exist as elements, and each stays tied to its spot on the Wall while that spot is on screen
   (so a moving, zooming or spinning Wall never swaps titles between elements or reloads their pictures). Reduced motion: no distortion, and it jumps instead of gliding. */
// a faint film grain over the Wall's light and shadow: dark radial gradients have too few shades of near-black and show
// rings (banding); random +-1 shade noise breaks them up
(() => {
  const c = document.createElement("canvas"); c.width = c.height = 160; const g = c.getContext("2d"), d = g.createImageData(160, 160);
  for (let k = 0; k < d.data.length; k += 4) { const v = Math.random() < .5 ? 0 : 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 2 + Math.random() * 4; }
  g.putImageData(d, 0, 0); document.documentElement.style.setProperty("--grain", `url(${c.toDataURL()})`);
})();
const Wall = (() => {
  const root = $("wall"), label = $("wall-label");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const K = .34;                 // how fast covers shrink with distance (in covers from the middle)
  const DECEL = .998;            // scroll-view deceleration per ms, used to project a flick
  const RESPONSE = 640;          // spring response (ms), critically damped: no overshoot; slow enough to glide into place
  const ZMIN = .16;              // zoomed all the way out: the Wall curves into a globe
  let list = [], TW = 300, th = 400, px = 340, py = 440, C = 1, R = 1, vw = 0, vh = 0;
  let z = 1, zt = 1, ZMAX = 1.7; // zoom (1 = the normal Wall); all the way in, one cover fills the view
  let cam = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, target = null, raf = 0, last = 0, wheelT = 0;
  let live = new Map(), spare = [], drag = null, centerEl = null, pressEl = null, placed = false, key = "", picked = null, stay = null;
  const mod = (a, n) => ((a % n) + n) % n;

  function geometry() {
    const ratio = { books: 2 / 3, movies: 2 / 3, consoles: 1 }[ui.col] || 3 / 4;
    th = Math.round(Math.max(240, Math.min(640, vh * .52))); TW = Math.round(th * ratio);
    root.style.setProperty("--tw", TW + "px");       // titles on covers without a picture scale with the cover
    const gap = Math.max(6, Math.round(TW * .035)); px = TW + gap; py = th + gap;
    ZMAX = Math.max(1.05, vh * .9 / th); zt = Math.min(zt, ZMAX); z = Math.min(z, ZMAX);
    const n = Math.max(1, list.length);
    // a fixed wide shape, so resizing the window or opening the panel never re-arranges the covers
    C = Math.max(1, Math.round(Math.sqrt(n * 1.8 * py / px)));
    R = Math.max(1, Math.ceil(n / C));
  }
  // centre of cell (i, j) in world coordinates; odd rows sit half a cover to the right
  const cellXY = (i, j) => ({ x: i * px + (mod(j, 2) ? px / 2 : 0) + TW / 2, y: j * py + th / 2 });
  const camFor = p => ({ x: p.x - vw / 2, y: p.y - vh / 2 });
  // the cell whose centre is nearest a world point
  function nearest(wx, wy) {
    const j0 = Math.round((wy - th / 2) / py); let best = null, bd = Infinity;
    for (const j of [j0 - 1, j0, j0 + 1]) {
      const i = Math.round((wx - TW / 2 - (mod(j, 2) ? px / 2 : 0)) / px), c = cellXY(i, j);
      const d = Math.hypot(c.x - wx, c.y - wy); if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  const snapTarget = (from) => camFor(nearest(from.x + vw / 2, from.y + vh / 2));

  function moveTo(t, keepVel) {
    if (still.matches) { cam = t; target = null; vel = { x: 0, y: 0 }; draw(); return; }
    target = t; if (!keepVel) vel = { x: 0, y: 0 }; kick();
  }
  function centerOn(k, animate) {
    const i = k % C, j = Math.floor(k / C), c = cellXY(i, j), W = C * px, H = R * py;
    const want = camFor(c);
    // of all the wrapped copies of that cover, go to the one nearest the current view (rows wrap in pairs: keep the
    // half-cover shift the same)
    const H2 = R % 2 ? 2 * H : H;
    want.x += Math.round((cam.x - want.x) / W) * W; want.y += Math.round((cam.y - want.y) / H2) * H2;
    if (animate) moveTo(want); else { cam = want; target = null; vel = { x: 0, y: 0 }; draw(); }
  }

  function measure() { vw = root.clientWidth; vh = root.clientHeight; }
  function set(items) {
    list = items;
    const k2 = ui.col + "|" + items.map(i => i.id).join(",");
    const same = k2 === key; key = k2;
    const ow = TW; measure(); geometry();
    // a new list (other collection, search, re-sort after an edit) or a new cover size: the open item, or else the
    // first, goes in the middle
    if (!placed || !same || ow !== TW) { placed = true; if (list.length) centerOn(Math.max(0, list.findIndex(i => i.id === (ui.sel || stay))), false); }
    stay = null;
    draw();
  }

  function newTile() {
    const t = h("div", { className: "tile" }, h("span", { className: "ph" })); t.img = null; t.cover = null; root.append(t); return t;
  }
  function fill(t, item, small) {                // small: "s" or "", plus the VHS look the picture should carry
    if (t.itemId === item.id && t.cover === (item.cover || null) && t.small === small && t.title === item.title) return;
    const same = t.itemId === item.id && t.cover === (item.cover || null) && t.small === small;
    t.small = small; t.title = item.title; t.classList.toggle("bare", !item.cover);
    t.querySelector(".ph").textContent = item.title || "Untitled";
    if (same) return;                            // only the title changed
    t.itemId = item.id; t.dataset.id = item.id; t.cover = item.cover || null;
    if (!item.cover) { t.img?.remove(); t.img = null; t.classList.remove("wait"); return; }
    // keep the old picture until the new one is decoded, so a cover never shows blank for a frame; a brand-new tile
    // stays invisible until then (its light placeholder flashed white as covers came round the globe)
    const want = item.cover;
    if (!t.img) t.classList.add("wait");
    const drop = () => { if (t.cover !== want) return; t.img?.remove(); t.img = null; t.classList.remove("wait"); t.classList.add("bare"); };   // no picture: show the title, never the last cover
    const look = small.slice(1);
    (small === "-" ? coverURL(want) : copyURL(want, small[0] === "s", look)).then(async u => {
      if (t.cover !== want || t.small !== small) return;
      if (!u) return drop();
      const img = h("img", { alt: "", draggable: false, src: u, className: look && u !== urls.get(want) ? "baked" : "" });
      try { await img.decode(); } catch (_) { return drop(); }
      if (t.cover !== want || t.small !== small) return;
      t.img?.remove(); t.img = img; t.append(img); t.classList.remove("wait");
    });
  }
  // CSS 4x4 matrices, column-major as matrix3d() takes them
  const M = {
    mul(a, b) { const r = new Array(16); for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) { let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + w] * b[c * 4 + k]; r[c * 4 + w] = v; } return r; },
    t: (x, y, zz) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, zz, 1],
    s: k => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    rx: a => { const c = Math.cos(a), n = Math.sin(a); return [1, 0, 0, 0, 0, c, n, 0, 0, -n, c, 0, 0, 0, 0, 1]; },
    ry: a => { const c = Math.cos(a), n = Math.sin(a); return [c, 0, -n, 0, 0, 1, 0, 0, n, 0, c, 0, 0, 0, 0, 1]; },
    p: d => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / d, 0, 0, 0, 1],
  };

  function draw() {
    if (root.hidden || !list.length) { for (const t of live.values()) { t.style.display = "none"; spare.push(t); } live.clear(); label.hidden = true; return; }
    const n = list.length, cx = vw / 2, cy = vh / 2, flat = still.matches;
    // zooming in flattens the Wall (one cover, no shrinking); zooming out wraps it round a real sphere: every cover
    // sits on the surface and turns away from you toward the edge, the far side is hidden, and dragging spins it
    const zin = z > 1 ? Math.min(1, (z - 1) / (ZMAX - 1)) : 0;
    const Kz = flat ? 0 : K * (1 - zin);
    const g0 = z < 1 && !flat ? (1 - z) / (1 - ZMIN) : 0, g = g0 * g0 * (3 - 2 * g0);   // how much globe (eased)
    // globe radius on screen: huge (so, flat) as the zoom-out starts, a ball filling most of the height at the end
    const Rg = g > 0 ? Math.min(4e4, Math.min(vw, vh) * .44 / Math.pow(g, 1.5)) : Infinity, P = Rg * 2.6;  // P: camera distance
    const reach = u => Kz < 1e-3 ? u + 1 : (Math.exp(Kz * (u + 1)) - 1) / Kz + 1;
    const arc = half => Rg * Math.asin(Math.min(1, (half + TW * z) / Rg)) / z;            // world px to the visible edge
    let rx = reach(vw / 2 / (px * z)) + 1, ry = reach(vh / 2 / (py * z)) + 1;
    if (g > 0) { rx = Math.min(80, Math.max(rx * (1 - g), arc(vw / 2) / px / (g > .5 ? .5 : 1)) + 2); ry = Math.min(60, Math.max(ry * (1 - g), arc(vh / 2) / py) + 2); }
    const fx = document.documentElement.classList;   // zoomed out or a globe: small copies; VHS: washed-out ones (see copyURL)
    const small = (zt < .95 || g > 0 ? "s" : "-") + (fx.contains("fx-full") ? "full" : fx.contains("fx-light") ? "light" : "");
    const wc = { x: cam.x + cx, y: cam.y + cy };
    const j0 = Math.floor((wc.y - th / 2) / py - ry), j1 = Math.ceil((wc.y - th / 2) / py + ry);
    const i0 = Math.floor((wc.x - TW / 2) / px - rx - 1), i1 = Math.ceil((wc.x - TW / 2) / px + rx);
    const shown = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = cellXY(i, j), dx = (c.x - wc.x) * z, dy = (c.y - wc.y) * z;   // flat offset on screen
      const d = Math.hypot(dx / (px * z), dy / (py * z));                     // distance from the middle, in covers
      // the Wall: smaller with distance, positions packed to follow the sizes (Apple Watch home screen)
      const s1 = 1 / (1 + Kz * d), pack = Kz < 1e-3 || d < 1e-4 ? 1 : Math.log(1 + Kz * d) / (Kz * d);
      let sx, sy, s, o = Math.max(.14, 1 / (1 + .95 * Math.pow(d, 1.35)) + zin * .5), tf = "", sbase = 1, zi = Math.round(1000 - d * 10);
      if (g > 0) {
        // on the sphere: rows are latitudes; along a row the spacing stays even, so rows near the poles hold fewer
        // covers (lon is divided by cos(lat)), just like tiles on a real ball
        const bx = dx * (pack + (1 - pack) * g), by = dy * (pack + (1 - pack) * g), sb = (s1 + (1 - s1) * g) * z;
        const lat = by / Rg; if (Math.abs(lat) > Math.PI / 2 - .05) continue;
        const cl = Math.cos(lat), lon = bx / (Rg * cl); if (Math.abs(lon) > Math.PI / 2) continue;   // far side
        const facing = cl * Math.cos(lon);
        const X = Rg * cl * Math.sin(lon), Y = Rg * Math.sin(lat), Zr = Rg * (facing - 1), f = P / (P - Zr);
        sx = cx + X * f; sy = cy + Y * f; s = sb * f;
        o += (.12 + .88 * Math.pow(facing, .8) - o) * g;
        zi = Math.round(1000 * facing);
        // the camera's perspective is part of each cover's own matrix, not a property on the Wall that changes every
        // frame: the covers keep their layers while the globe forms, zooms and spins
        tf = [M.t(cx, cy, 0), M.p(P), M.t(0, 0, -Rg), M.ry(lon), M.rx(-lat), M.t(0, 0, Rg)].reduce(M.mul);
        sbase = sb;
      } else {
        sx = cx + dx * pack; sy = cy + dy * pack; s = s1 * z;
      }
      o = Math.min(1, o);
      const hw = TW * s / 2, hh = th * s / 2;
      if (s < .02 || o < .03 || sx + hw < 0 || sx - hw > vw || sy + hh < 0 || sy - hh > vh) continue;
      const k = mod(mod(j, R) * C + mod(i, C), C * R);
      shown.push({ key: i + "," + j, item: list[k % n], i, j, sx, sy, s, o, zi, tf, sbase, d });
    }
    // each spot keeps its element while it stays on screen; spots that left hand theirs to the new ones
    const next = new Map();
    for (const c of shown) { const t = live.get(c.key); if (t) { live.delete(c.key); next.set(c.key, t); c.t = t; } }
    for (const t of live.values()) spare.push(t);
    let best = null, bestD = Infinity;
    for (const c of shown) {
      const t = c.t || spare.pop() || newTile(); next.set(c.key, t); fill(t, c.item, small);
      const press = t === pressEl ? .95 : 1;                            // pressed: shrinks the moment it's touched
      if (t.style.display) t.style.display = "";
      t.style.width = TW + "px"; t.style.height = th + "px";
      t.style.transform = c.tf
        ? `matrix3d(${M.mul(c.tf, M.mul(M.s(c.sbase * press), M.t(-TW / 2, -th / 2, 0))).join(",")})`
        : `translate3d(${c.sx - TW * c.s * press / 2}px, ${c.sy - th * c.s * press / 2}px, 0) scale(${c.s * press})`;
      t.style.opacity = c.o; t.style.zIndex = c.zi;
      t.sx = c.sx; t.sy = c.sy; t.sc = c.s; t.ci = c.i; t.cj = c.j;
      if (c.d < bestD) { bestD = c.d; best = t; }
    }
    for (const t of spare) if (t.style.display !== "none") t.style.display = "none";
    live = next;
    if (centerEl !== best) { centerEl?.classList.remove("center"); best?.classList.add("center"); centerEl = best; }
    // the light on the spotlight cover only while the Wall rests flat: during a spin or as a globe the middle cover
    // changes every few frames, and its fading sheen showed as white flicker
    root.classList.toggle("moving", !!(drag || target || z !== zt));
    root.classList.toggle("globe", g > .02);
    showLabel();
  }

  function showLabel() {
    // the title shows only for the cover resting in the spotlight: not on hover, not while the Wall moves or zooms,
    // and not while the side panel already shows it
    const t = !ui.wallLabel || drag || target || z !== zt || z < .95 || ui.sel || ui.isNew ? null : centerEl;   // none on the globe
    if (!t) { label.hidden = true; return; }
    const item = list.find(i => i.id === t.dataset.id); if (!item) { label.hidden = true; return; }
    label.querySelector("b").textContent = item.title || "Untitled";
    label.querySelector("span").textContent = COLLECTIONS[ui.col].sub(item) || "";
    label.hidden = false;
    const lw = label.offsetWidth, y = t.sy + (th / 2) * t.sc + 10;
    label.style.transform = `translate(${Math.round(Math.max(8, Math.min(vw - lw - 8, t.sx - lw / 2)))}px, ${Math.round(Math.min(y, vh - label.offsetHeight - 8))}px)`;
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(48, now - (last || now)); last = now;
    if (target) {
      // critically damped spring toward the target, starting with whatever speed the flick had
      const w = 2 * Math.PI / RESPONSE;
      for (let left = dt; left > 0; left -= 8) {
        const h2 = Math.min(8, left);
        for (const a of ["x", "y"]) { vel[a] += (-w * w * (cam[a] - target[a]) - 2 * w * vel[a]) * h2; cam[a] += vel[a] * h2; }
      }
      if (Math.hypot(cam.x - target.x, cam.y - target.y) < .3 && Math.hypot(vel.x, vel.y) < .01) { cam = target; target = null; vel = { x: 0, y: 0 }; }
    }
    if (z !== zt) { z += (zt - z) * (1 - Math.exp(-dt / 90)); if (Math.abs(zt - z) < .001) z = zt; }
    draw();
    if (target || z !== zt) kick(); else last = 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const moving = () => !!target;

  root.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const wasMoving = moving();
    target = null; vel = { x: 0, y: 0 }; clearTimeout(wheelT);
    try { root.setPointerCapture(e.pointerId); } catch (_) {}
    root.focus({ preventScroll: true }); root.classList.remove("kbd");
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cam: { ...cam }, moved: false, stop: wasMoving, touch: e.pointerType !== "mouse",
             hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
    // feedback on the press itself; a touch has no hover, so the press also shows the title
    if (!wasMoving) pressEl = e.target.closest(".tile");
    draw();
  });
  root.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < (drag.touch ? 10 : 6)) return;   // hysteresis before it counts as a drag
    if (!drag.moved) { drag.moved = true; root.classList.add("dragging"); label.hidden = true; pressEl = null; }
    cam.x = drag.cam.x - dx / z; cam.y = drag.cam.y - dy / z;
    drag.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp }); if (drag.hist.length > 6) drag.hist.shift();
    draw();
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, pressed = pressEl; drag = null; pressEl = null; root.classList.remove("dragging");
    if (d.moved) {
      // release speed over the last ~80 ms; project where it would coast to, settle on the cover nearest that point
      const now = e.timeStamp, hs = d.hist.filter(p => now - p.t < 80), a = hs[0], b = hs[hs.length - 1];
      const v = a && b && b.t > a.t ? { x: -(b.x - a.x) / (b.t - a.t) / z, y: -(b.y - a.y) / (b.t - a.t) / z } : { x: 0, y: 0 };
      const f = DECEL / (1 - DECEL);
      vel = v; moveTo(snapTarget({ x: cam.x + v.x * f, y: cam.y + v.y * f }), true);
    } else if (d.stop) {
      moveTo(snapTarget(cam));                                      // stopped mid-glide: settle where it is
    } else if (e.type === "pointerup") {
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest(".tile") || pressed;
      // a cover can show up more than once (the wrap repeats the list); glide to the one that was clicked
      if (t) { picked = { id: t.dataset.id, i: t.ci, j: t.cj }; openPanel(t.dataset.id); }
    }
    draw();
  };
  root.addEventListener("pointerup", end);
  root.addEventListener("pointercancel", end);
  // scrolling zooms (in toward one cover, out to the globe); sideways scrolling and Shift+scroll still pan
  function zoomTo(v) {
    zt = Math.max(ZMIN, Math.min(ZMAX, v));
    if (still.matches) { z = zt; draw(); } else kick();
  }
  root.addEventListener("wheel", e => {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? vh : 1;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      target = null; vel = { x: 0, y: 0 };
      cam.x += (e.deltaX || e.deltaY) * k / z; draw();
      clearTimeout(wheelT); wheelT = setTimeout(() => moveTo(snapTarget(cam)), 140);
      return;
    }
    zoomTo(zt * Math.exp(-e.deltaY * k * (e.ctrlKey ? .01 : .0015)));   // ctrlKey = trackpad pinch
  }, { passive: false });
  root.addEventListener("keydown", e => {
    if (typing(e.target) && e.target !== root) return;
    const step = { ArrowLeft: [-px, 0], ArrowRight: [px, 0], ArrowUp: [-px / 2, -py], ArrowDown: [px / 2, py] }[e.key];
    if (step && !(ui.sel || ui.isNew)) {
      e.preventDefault(); root.classList.add("kbd"); const from = target || cam;
      moveTo(snapTarget({ x: from.x + step[0], y: from.y + step[1] }), true);
    } else if (e.key === "Enter" && centerEl) { e.preventDefault(); openPanel(centerEl.dataset.id); }
    else if ((e.key === "+" || e.key === "=") && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomTo(zt * 1.25); }
    else if (e.key === "-" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomTo(zt / 1.25); }
    else if (e.key === "0" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomTo(1); }
  });
  new ResizeObserver(() => {
    const ow = vw, oh = vh, otw = TW; measure();
    if (!ow) return;
    geometry();
    if (TW !== otw) { if (list.length) centerOn(Math.max(0, list.findIndex(i => i.id === (ui.sel || centerEl?.dataset.id))), false); return; }
    cam.x -= (vw - ow) / 2; cam.y -= (vh - oh) / 2;              // keep the same cover in the middle
    if (target) { target.x -= (vw - ow) / 2; target.y -= (vh - oh) / 2; }
    draw();
  }).observe(root);
  still.addEventListener("change", draw);

  function focus(id) {
    const p = picked; picked = null;
    if (p && p.id === id) { moveTo(camFor(cellXY(p.i, p.j))); return; }
    const k = list.findIndex(i => i.id === id); if (k >= 0) centerOn(k, true);
  }
  return { set, draw, focus,
           stayAt: id => { stay = id; },         // the next list (after a delete) opens here, not back at the first cover
           reset: () => { placed = false; } };
})();

/* ---------- side panel ---------- */
function fieldEl(f, item) {
  const cur = shownCur(item), v = (MONEY.has(f.k) ? amountIn(item, f.k, cur) : item[f.k]) ?? (known(item[f.k]) ? item[f.k] : "") ?? "";
  let input;
  if (f.options) input = h("select", { name: f.k }, ...[...f.options, ...(v && !f.options.includes(v) ? [v] : [])].map(o => h("option", { value: o, textContent: f.labels?.[o] ?? (o || "—"), selected: o === v })));
  else if (f.type === "textarea") input = h("textarea", { name: f.k, value: v, rows: 4 });
  else input = h("input", { name: f.k, value: v, type: f.type || "text", step: MONEY.has(f.k) ? (cur === "JPY" ? "1" : "0.01") : undefined, min: f.type === "number" ? "0" : undefined });
  if (f.list) input.setAttribute("list", f.list);
  if (f.k === "title") input.placeholder = "Required";
  const extra = [];
  if (f.k === "target" && reached(item)) extra.push(h("small", { className: "note good", textContent: `✓ The current value (${money(amountIn(item, "value", ui.money.cur), ui.money.cur)}) is at or below your target.` }));
  if (f.k === "target" && !known(item.value) && (ui.col === "games" || ui.col === "consoles")) extra.push(h("small", { className: "note", textContent: "Needs a current value to watch: from a PriceCharting export, a barcode lookup with a PriceCharting token, or typed in." }));
  if (f.k === item.check) { input.classList.add("check"); extra.push(h("small", { className: "note warn", textContent: "⚠ " + CHECK_TEXT[item.check] })); }
  return h("label", { className: "field" + (f.wide ? " wide" : "") }, h("span", { textContent: f.label + (MONEY.has(f.k) ? ` (${cur})` : "") }), input, ...extra);
}

// the item's fields, and with more than one collection, which one it's in
function panelFields(item) {
  const out = fieldsFor(item).map(f => fieldEl(f, item));
  if (lib.lists.length > 1 && !item.wish) out.splice(1, 0, h("label", { className: "field wide" }, h("span", { textContent: "Collection" }),
    h("select", { name: "in-list" }, ...lib.lists.map(l => h("option", { value: l.id, textContent: l.name, selected: l.id === listOf(item) })))));
  return out;
}
function openPanel(id, isNew) {
  const col = COLLECTIONS[ui.col];
  ui.sel = isNew ? null : id; ui.isNew = !!isNew;
  ui.draft = isNew ? { id: uid(), title: "", added: today(), ...(ui.shelf === "wish" ? { wish: true } : putIn({}, intoList())) } : null;
  const item = isNew ? ui.draft : items().find(i => i.id === id);
  if (!item) return closePanel();
  $("panel-title").textContent = isNew ? `New ${col.one}` : item.title || "Untitled";
  $("fields").replaceChildren(...panelFields(item));
  $("got-it").hidden = !item.wish || ui.isNew;
  $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
  $("photo-clear").hidden = !item.cover;
  $("delete").hidden = isNew; $("delete").classList.remove("armed"); $("delete").textContent = "Delete";
  $("create").hidden = !isNew; $("create").textContent = item.wish ? "Add to wishlist" : `Add ${col.one}`;
  $("saved").textContent = "";
  if (id !== openPanel.last) { $("panel-body").scrollTop = 0; $("lookup-results").replaceChildren(); $("lookup-note").textContent = ""; }   // each item starts at the top (title first)
  openPanel.last = isNew ? null : id;
  const p = $("panel"); p.inert = false; p.classList.add("open");
  render();
  if (isNew) setTimeout(() => $("form").elements.title.focus(), 60);
  else if (ui.view === "wall") Wall.focus(id);
  else document.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function closePanel() {
  const back = ui.sel;
  ui.sel = null; ui.isNew = false; ui.draft = null;
  const p = $("panel"); p.classList.remove("open"); p.inert = true;
  render();
  if (back && ui.view === "wall") $("wall").focus({ preventScroll: true });
  else if (back) document.querySelector(`[data-id="${CSS.escape(back)}"]`)?.focus({ preventScroll: true });
}
const current = () => ui.isNew ? ui.draft : lib[ui.col].find(i => i.id === ui.sel);   // not items(): it may just have moved to another collection

function readField(f, el) {
  const raw = el.value.trim();
  if (raw === "") return undefined;
  return f.type === "number" ? Number(raw) : raw;
}

let editTimer = 0;
$("form").addEventListener("input", e => {
  if (e.target.name === "in-list") {
    const item = current(); if (!item) return;
    putIn(item, e.target.value); if (ui.isNew) return;
    persist(); render(); if (!inList(item)) toast(`${item.title} moved to ${listName(e.target.value)}`); return;
  }
  const f = COLLECTIONS[ui.col].fields.find(x => x.k === e.target.name), item = current();
  if (!f || !item) return;
  const v = readField(f, e.target);
  if (v === undefined) delete item[f.k]; else item[f.k] = v;
  if (f.k === "title") delete item.example;                          // renamed: it's yours now, so exports include it and "Remove examples" leaves it
  if (MONEY.has(f.k)) { if (v === undefined) delete item[f.k + "Cur"]; else item[f.k + "Cur"] = shownCur(item); }   // typed in the currency shown
  if (f.k === "value") item.valueAuto = false;                       // typed by hand: an import won't overwrite it
  if (f.k === "keepCur") { clearTimeout(editTimer); persist(); render(); if (!ui.isNew) openPanel(item.id); return; }
  if (f.k === item.check && v && v !== "Unknown") { delete item.check; e.target.classList.remove("check"); e.target.closest(".field").querySelector(".warn")?.remove(); }
  e.target.closest(".field").classList.toggle("invalid", f.required && !v);
  if (f.k === "title") $("panel-title").textContent = v || (ui.isNew ? `New ${COLLECTIONS[ui.col].one}` : "Untitled");
  if (ui.isNew) return;                      // a new item is kept only once it's added
  if (!item.title) { $("saved").textContent = "A title is needed"; return; }
  $("saved").textContent = "Saving…";
  clearTimeout(editTimer);
  editTimer = setTimeout(async () => { if (f.k === "title") await redrawPoster(item); persist(); render(); }, 350);
});

$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (!ui.isNew) return;
  const item = ui.draft;
  if (!item.title) { const t = $("form").elements.title; t.closest(".field").classList.add("invalid"); t.focus(); return; }
  lib[ui.col].push(item);
  persist(); toast(item.wish ? `Added ${item.title} to the wishlist` : `Added ${item.title}`);
  ui.isNew = false; openPanel(item.id);
});

$("photo").addEventListener("change", async e => {
  const file = e.target.files[0], item = current(); e.target.value = "";
  if (!file || !item) return;
  try {
    await setCover(item, await shrink(file)); delete item.example; $("photo-clear").hidden = false;
    $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
    if (!ui.isNew) { await persist(); render(); }
  } catch (err) { toast("Couldn't use that picture: " + err, true); }
});
$("photo-clear").addEventListener("click", async () => {
  const item = current(); if (!item || !item.cover) return;
  const name = item.cover; delete item.cover; $("photo-clear").hidden = true;
  $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
  if (!ui.isNew) { await persist(); render(); await Store.delCover(name).catch(() => {}); dropCopies(name); }
});

// Delete asks twice by itself (the button turns red for 3 s) instead of a dialog
$("delete").addEventListener("click", async () => {
  const b = $("delete"), item = current(); if (!item) return;
  if (!b.classList.contains("armed")) {
    b.classList.add("armed"); b.textContent = "Click again to delete";
    clearTimeout(b.t); b.t = setTimeout(() => { b.classList.remove("armed"); b.textContent = "Delete"; }, 3000); return;
  }
  const shown = visible(), at = shown.findIndex(i => i.id === item.id);
  Wall.stayAt((shown[at + 1] || shown[at - 1])?.id);
  lib[ui.col] = lib[ui.col].filter(i => i.id !== item.id);
  closePanel(); await persist();
  if (item.cover) { Store.delCover(item.cover).catch(() => {}); dropCopies(item.cover); }
  toast(`Deleted ${item.title || "item"}`);
});
$("close").addEventListener("click", closePanel);

/* ---------- bar, collection and keys ---------- */
const startAdd = () => openPanel(null, true);
$("add").addEventListener("click", startAdd);
$("empty-add").addEventListener("click", e => { if (e.currentTarget.dataset.act === "clear") { $("q").value = ui.q = ""; render(); } else startAdd(); });
for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => {
  if (ui.col === b.dataset.col) return;
  if (ui.sel || ui.isNew) closePanel();
  // switching collection is instant: the new covers replace the old ones in place, no fade
  ui.col = b.dataset.col; ui.picked.clear(); bulkUndo = null; $("q").value = ui.q = ""; keepUi(); Wall.reset(); render(); $("main").scrollTop = 0;
});
// switching view (Wall, Grid, List, Stats): a short plain cross-fade of the content; the header stays put
function swap(change) {
  if (!document.startViewTransition) { change(); return; }
  document.startViewTransition(change);
}
for (const b of document.querySelectorAll(".seg button[data-view]")) b.addEventListener("click", () => {
  if (ui.view === b.dataset.view) return;
  swap(() => { ui.view = b.dataset.view; keepUi(); render(); });
});
$("q").addEventListener("input", e => { ui.q = e.target.value; render(); });
$("sort").addEventListener("change", e => { ui.sort[ui.col] = e.target.value; delete ui.dir[ui.col]; keepUi(); render(); });
$("list-head").addEventListener("click", e => {
  const k = e.target.closest("th")?.dataset.k; if (!k) return;
  ui.dir[ui.col] = ui.sort[ui.col] === k ? -(ui.dir[ui.col] || 1) : 1; ui.sort[ui.col] = k; keepUi(); render();
});
$("main").addEventListener("click", e => { const t = e.target.closest("[data-id]"); if (t && !t.classList.contains("tile")) openPanel(t.dataset.id); });
$("list-body").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset.id) openPanel(e.target.dataset.id); });

const typing = el => el && (el.matches("input, textarea, select") || el.isContentEditable);
document.addEventListener("keydown", e => {
  const mod = e.ctrlKey || e.metaKey;
  if (settings.open) return;                       // the Settings window handles its own keys (Esc closes it)
  if (e.key === "Escape") {
    if (ListMenu.close()) e.preventDefault();
    else if (ui.sel || ui.isNew) { e.preventDefault(); closePanel(); }
    else if (!$("bulk").hidden) { e.preventDefault(); endBulk(); }
    else if (document.activeElement === $("q") && ui.q) { $("q").value = ui.q = ""; render(); }
    return;
  }
  if (mod && e.key.toLowerCase() === "n") { e.preventDefault(); startAdd(); return; }
  if (mod && e.key.toLowerCase() === "f") { e.preventDefault(); $("q").focus(); $("q").select(); return; }
  if (typing(document.activeElement)) return;
  if (e.key === "/") { e.preventDefault(); $("q").focus(); return; }
  // arrow keys step through the collection while the panel is open
  if (ui.sel && ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(e.key)) {
    const list = visible(), i = list.findIndex(x => x.id === ui.sel);
    const next = list[i + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1)];
    if (next) { e.preventDefault(); openPanel(next.id); }
  }
});

/* ---------- appearance: Match the system, Light, Dark or VHS (the window's title bar follows) ---------- */
const vhsOn = () => ui.theme === "vhs";
function applyTheme() {
  const t = ui.theme, de = document.documentElement, fx = t === "vhs" && ui.vhs.fx !== "off";
  if (t === "light" || t === "dark" || t === "vhs") de.dataset.theme = t; else delete de.dataset.theme;
  de.classList.toggle("fx-light", fx && ui.vhs.fx === "light");
  de.classList.toggle("fx-full", fx && ui.vhs.fx !== "light");
  for (const k of ["noise", "hs", "scan", "stamp"]) de.classList.toggle("fx-" + k, fx && !!ui.vhs[k]);
  $("static-btn").setAttribute("aria-pressed", String(!!ui.vhs.noise)); $("static-btn").title = ui.vhs.noise ? "Turn the static off" : "Turn the static on";
  for (const b of document.querySelectorAll(".theme-pick [data-theme]")) b.setAttribute("aria-checked", String(b.dataset.theme === t));
  $("vhs-opts").disabled = t !== "vhs";
  try { T?.window.getCurrentWindow().setTheme(t === "system" ? null : t === "vhs" ? "light" : t); } catch (e) {}
  Footage.set(fx && !!ui.vhs.noise, fx && !!ui.vhs.stamp); Wall.draw();
}
/* VHS footage: grain is a small canvas of random greys, redrawn about 20 times a second and stretched over the window,
   so it reads soft like tape noise; the date stamp is a camcorder's, bottom left. Both stop when switched off. */
const Footage = (() => {
  const c = $("ft-noise"), g = c.getContext("2d"), img = g.createImageData(c.width, c.height);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let grain = false, last = 0, clock = 0;
  // it fades out toward the middle, so the static sits at the edges. The fade is in the grain's own alpha: as a CSS mask
  // it was worked out over the whole window on every frame
  const fade = new Uint8Array(c.width * c.height).map((_, k) => {
    const x = ((k % c.width + .5) / c.width - .5) / .7, y = ((Math.floor(k / c.width) + .5) / c.height - .5) / .65;
    return 255 * Math.max(0, Math.min(1, (Math.hypot(x, y) - .35) / .65));
  });
  function paint() { const p = img.data; for (let i = 0; i < p.length; i += 4) { p[i] = p[i + 1] = p[i + 2] = 72 + Math.random() * 112 | 0; p[i + 3] = fade[i >> 2]; } g.putImageData(img, 0, 0); }
  function loop(t) { if (!grain) return; if (t - last > 50) { paint(); last = t; } requestAnimationFrame(loop); }
  function tick() {
    const d = new Date(), mon = ["JAN.", "FEB.", "MAR.", "APR.", "MAY", "JUN.", "JUL.", "AUG.", "SEP.", "OCT.", "NOV.", "DEC."][d.getMonth()];
    $("ft-stamp").textContent = `${mon} ${d.getDate()} ${d.getFullYear()}  ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  return { set(noise, stamp) {
    if (noise && !grain) { grain = true; paint(); if (!still.matches) requestAnimationFrame(loop); } else if (!noise) grain = false;
    clearInterval(clock); if (stamp) { tick(); clock = setInterval(tick, 15000); }
  } };
})();

/* ---------- settings ---------- */
const settings = $("settings");
function syncSettings() {
  applyTheme();
  for (const c of document.querySelectorAll("[data-vhs]")) { if (c.type === "checkbox") c.checked = !!ui.vhs[c.dataset.vhs]; else c.value = ui.vhs[c.dataset.vhs]; }
  $("wall-label-on").checked = ui.wallLabel;
  const shown = Object.keys(COLLECTIONS).filter(k => !ui.hiddenCols.includes(k));
  $("col-toggles").replaceChildren(...Object.keys(COLLECTIONS).map(k => {
    const on = !ui.hiddenCols.includes(k), n = lib[k].length;
    const box = h("input", { type: "checkbox", checked: on, disabled: on && shown.length === 1, dataset: { col: k } });
    return h("label", { className: "check" }, box, ` ${COLLECTIONS[k].label}`, h("span", { className: "n", textContent: n ? ` ${n}` : "" }));
  }));
  const col = COLLECTIONS[ui.col];
  $("examples-add").textContent = "Add 100 examples to every tab";
  $("csv-export").textContent = `Export ${col.label} as CSV`;
  $("csv-import-label").firstChild.textContent = "Import…";
  $("money-cur").value = ui.money.cur;
  $("money-remind").checked = ui.money.remind !== false;
  $("money-remind-days").value = ui.money.remindDays || 30; $("money-remind-days").disabled = ui.money.remind === false;
  for (const el of document.querySelectorAll("[data-key]")) el.value = ui.keys[el.dataset.key] || "";
  for (const el of document.querySelectorAll("[data-source]")) el.checked = ui.sources[el.dataset.source] !== false;
  $("pc-status").textContent = ui.keys.pricecharting ? (ui.money.autoOn ? `Updated automatically, last on ${ui.money.autoOn}.` : "Current values will update automatically.") : "";
  $("money-rate").textContent = ui.money.ratesOn ? `Rates of ${ui.money.ratesOn}: 1 US$ = ${ui.money.rates.EUR} € = ${ui.money.rates.JPY} ¥.` : "No exchange rates yet: they're fetched when you're online.";
  $("csv-example").textContent = "Save an example CSV";
  $("csv-folder").hidden = !T;
}
$("settings-btn").addEventListener("click", () => { syncSettings(); settings.showModal(); });
settings.addEventListener("click", e => { if (e.target === settings) settings.close(); });   // click outside the card
$("settings-btn").addEventListener("keydown", e => e.stopPropagation());
document.querySelector(".theme-pick").addEventListener("click", e => {
  const b = e.target.closest("[data-theme]"); if (!b) return;
  ui.theme = b.dataset.theme; keepUi(); applyTheme();
});
$("static-btn").addEventListener("click", () => { ui.vhs.noise = !ui.vhs.noise; keepUi(); applyTheme(); syncSettings(); });
$("vhs-opts").addEventListener("change", e => { const k = e.target.dataset.vhs; if (!k) return; ui.vhs[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; keepUi(); applyTheme(); });
$("money-remind").addEventListener("change", e => { ui.money.remind = e.target.checked; keepUi(); syncSettings(); });
$("money-remind-days").addEventListener("change", e => { ui.money.remindDays = Math.min(365, Math.max(1, Math.round(Number(e.target.value)) || 30)); e.target.value = ui.money.remindDays; keepUi(); });
for (const el of document.querySelectorAll("[data-key]")) el.addEventListener("change", () => { ui.keys[el.dataset.key] = el.value.trim(); keepUi(); syncSettings(); if (el.dataset.key === "pricecharting" && ui.keys.pricecharting) PriceUpdates.run(true); });
for (const el of document.querySelectorAll("[data-source]")) el.addEventListener("change", () => { ui.sources[el.dataset.source] = el.checked; keepUi(); });
$("money-cur").addEventListener("change", async e => {
  ui.money.cur = e.target.value; keepUi();
  if (!rateOf(ui.money.cur)) await refreshRates();
  if (!rateOf(ui.money.cur)) toast("Couldn't get today's exchange rates: amounts in other currencies show as they were entered until you're online", true);
  render(); syncSettings();
  if (ui.sel) openPanel(ui.sel);
});
$("wall-label-on").addEventListener("change", e => { ui.wallLabel = e.target.checked; keepUi(); Wall.draw(); });
$("col-toggles").addEventListener("change", e => {
  const k = e.target.dataset.col; if (!k) return;
  ui.hiddenCols = e.target.checked ? ui.hiddenCols.filter(c => c !== k) : [...ui.hiddenCols, k];
  if (ui.hiddenCols.includes(ui.col)) { if (ui.sel || ui.isNew) closePanel(); ui.col = Object.keys(COLLECTIONS).find(c => !ui.hiddenCols.includes(c)); Wall.reset(); }
  keepUi(); render(); syncSettings();
});

/* ---------- start ---------- */
(async () => {
  applyTheme();
  $("platforms").replaceChildren(...PLATFORMS.map(p => h("option", { value: p })));
  $("makers").replaceChildren(...MAKERS.map(p => h("option", { value: p })));
  $("editions").replaceChildren(...EDITIONS.map(p => h("option", { value: p })));
  try {
    const saved = await Store.load();
    if (saved && typeof saved === "object") lib = { ...lib, ...saved };
    if (!Array.isArray(lib.lists) || !lib.lists.length) lib.lists = [{ id: "main", name: "Collection" }];
    if (!lib.lists.some(l => l.id === lib.home)) lib.home = lib.lists[0].id;
    ui.list = lib.home;
    // amounts saved before they carried their currency were in the Settings currency of the time
    for (const c of Object.keys(COLLECTIONS)) for (const i of lib[c] || []) {
      if (known(i.price) && !i.priceCur) i.priceCur = ui.money.cur;
      if (i.valueUsd) { i.value = i.valueUsd; i.valueCur = "USD"; i.valueAuto = true; delete i.valueUsd; }
      else if (known(i.value) && !i.valueCur) i.valueCur = ui.money.cur;
    }
  } catch (e) { toast("Couldn't read the library: " + e, true); }
  try { $("where").textContent = "Saved in " + await Store.where(); } catch (e) {}
  try { $("about").textContent = `Memory Archive ${T ? "v" + await T.app.getVersion() : "(browser preview)"}. Your library and covers live in the data folder${T ? "" : " of this browser"}: ${$("where").textContent.replace(/^Saved in /, "")}`; } catch (e) {}
  if (ui.money.ratesOn !== today()) refreshRates().then(ok => ok && render());   // once a day, for the conversions
  PriceUpdates.start(); setTimeout(announceTargets, 1500);
  if (ui.hiddenCols.includes(ui.col)) ui.col = Object.keys(COLLECTIONS).find(c => !ui.hiddenCols.includes(c)) || "games";
  if (!COLLECTIONS[ui.col]) ui.col = "games";
  render();
})();

/* ---------- examples: 100 made-up items with generated poster art, to try the Wall and the globe with a full library.
   Each is marked example: true; "Remove examples" deletes exactly those (and their covers) and nothing else. ---------- */
const EX_A = ["Last", "Silent", "Hollow", "Crimson", "Northern", "Paper", "Glass", "Iron", "Midnight", "Electric", "Distant", "Golden",
  "Broken", "Velvet", "Burning", "Frozen", "Hidden", "Wild", "Neon", "Quiet", "Lunar", "Salt", "Amber", "Restless"];
const EX_B = ["Signal", "Harbor", "Kingdom", "Orchard", "Engine", "Tide", "Garden", "Circuit", "Lantern", "Frontier", "Echo", "Atlas",
  "Meridian", "Comet", "Canyon", "Archive", "Voyage", "Monarch", "Reverie", "Station", "Horizon", "Cathedral", "Static", "Mirage"];
const EX_PEOPLE = ["A. Moreau", "K. Tanaka", "L. Okafor", "M. Lindqvist", "S. Varga", "R. Castell", "E. Novak", "J. Halloran", "N. Petrakis", "I. Duarte"];
function exRand(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
async function exPoster(title, ratio, rnd, marked = true) {
  const W = 600, H = Math.round(W / ratio), c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), h1 = Math.floor(rnd() * 360), h2 = (h1 + 30 + rnd() * 120) % 360, dark = rnd() < .6;
  const bg = g.createLinearGradient(0, 0, W * rnd(), H);
  bg.addColorStop(0, `hsl(${h1} ${45 + rnd() * 40}% ${dark ? 14 : 62}%)`); bg.addColorStop(1, `hsl(${h2} ${40 + rnd() * 45}% ${dark ? 30 : 38}%)`);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const style = Math.floor(rnd() * 4);
  g.globalCompositeOperation = "screen";
  for (let k = 0; k < 6 + rnd() * 10; k++) {
    g.fillStyle = g.strokeStyle = `hsla(${(h1 + rnd() * 80) % 360} 90% ${50 + rnd() * 30}% / ${.12 + rnd() * .35})`;
    const x = rnd() * W, y = rnd() * H * .75, r = 20 + rnd() * W * .45;
    if (style === 0) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    else if (style === 1) { g.lineWidth = 4 + rnd() * 26; g.beginPath(); g.arc(W / 2, H * .38, r, 0, 7); g.stroke(); }
    else if (style === 2) { g.save(); g.translate(x, y); g.rotate(rnd() * 3.14); g.fillRect(-r, -6 - rnd() * 30, r * 2, 12 + rnd() * 60); g.restore(); }
    else { g.beginPath(); g.moveTo(x, y); g.lineTo(x + r, y + r * 1.4); g.lineTo(x - r, y + r * 1.2); g.closePath(); g.fill(); }
  }
  g.globalCompositeOperation = "source-over";
  const shade = g.createLinearGradient(0, H * .5, 0, H); shade.addColorStop(0, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0,.7)");
  g.fillStyle = shade; g.fillRect(0, H * .5, W, H * .5);
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.font = `700 ${Math.round(W * .1)}px system-ui, sans-serif`;
  const words = title.toUpperCase().split(" "); let y = H - W * .09 - (words.length - 1) * W * .105;
  for (const w of words) { g.fillText(w, W * .07, y, W * .86); y += W * .105; }
  g.font = `600 ${Math.round(W * .03)}px system-ui, sans-serif`; g.fillStyle = "rgba(255,255,255,.7)"; if (marked) g.fillText("EXAMPLE", W * .07, W * .09);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .85));
  return new Uint8Array(await blob.arrayBuffer());
}
// An example's cover is a generated poster with its title painted on, so it's drawn again when the title changes. The
// seed keeps the same artwork; a photo or a looked-up cover replaces the poster for good.
const posterRatio = colKey => ({ books: 2 / 3, movies: 2 / 3, consoles: 1 })[colKey] || 3 / 4;
const hasPoster = i => !!i.cover && (i.cover === `${i.id}.jpg` || i.cover.startsWith(`${i.id}-poster`));
async function redrawPoster(item) {
  if (!hasPoster(item)) return;
  const colKey = Object.keys(COLLECTIONS).find(c => lib[c].includes(item)) || ui.col, title = item.title;
  item.posterSeed ??= Math.floor(Math.random() * 4294967295);
  try {
    const bytes = await exPoster(title, posterRatio(colKey), exRand(item.posterSeed), !!item.example);
    if (item.title !== title || !hasPoster(item)) return;      // changed again meanwhile
    const old = item.cover, name = `${item.id}-poster-${Date.now().toString(36)}.jpg`;
    await Store.putCover(name, bytes); item.cover = name;
    Store.delCover(old).catch(() => {}); dropCopies(old);
    if (current() === item) $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
  } catch (e) { /* the old poster stays */ }
}
// 100 examples in every collection, with every field filled the way a real collection would be: prices and current
// values (some bought in yen or dollars), purchase dates over the last years, regions, conditions, editions,
// barcodes, notes, and 12 wishlist items each with target prices (some already reached).
const EX_SHOPS = ["Flea market", "eBay", "Local game shop", "Amazon", "Gift", "Car boot sale", "Retro fair", "Facebook Marketplace", "Vinted", "Charity shop"];
const EX_NOTES = ["Small crease on the cover", "Bought with the strategy guide", "Manual has a coffee stain", "Still smells like the shop", "Spine faded", "Signed by a friend", "Disc like new", "Price sticker on the back"];
const EX_EDITIONS = { games: ["Platinum", "Collector's Edition", "Limited Edition", "Greatest Hits", "Game of the Year", "Steelbook"], consoles: ["Black", "White", "Crystal", "Limited colour", "Bundle"],
  movies: EDITIONS, books: ["First edition", "Second printing", "Anniversary edition", "Illustrated", "Book club"] };
const EX_MONEY = { games: [6, 70], consoles: [45, 420], movies: [3, 45], books: [4, 35] };
async function addExamples() {
  const rnd = exRand(Date.now()), btn = $("examples-add"); btn.disabled = true;
  const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
  const dateBack = years => { const d = new Date(Date.now() - rnd() * years * 365 * 864e5); return d.toISOString().slice(0, 10); };
  const digits = n => Array.from({ length: n }, () => Math.floor(rnd() * 10)).join("");
  let made = 0;
  try {
    for (const colKey of Object.keys(COLLECTIONS)) {
      const col = COLLECTIONS[colKey], ratio = posterRatio(colKey), [lo, hi] = EX_MONEY[colKey];
      for (let n = 0; n < 100; n++) {
        const title = pick(EX_A) + " " + pick(EX_B), wish = n >= 88;
        const item = { id: uid(), title, example: true, posterSeed: Math.floor(rnd() * 4294967295) };
        for (const f of col.fields) {
          if (f.k === "title" || f.k === "keepCur" || (wish ? f.owned : f.wish)) continue;
          if (f.options) { const opts = f.options.filter(Boolean); if (opts.length && rnd() < .93) item[f.k] = opts[Math.floor(Math.pow(rnd(), 1.6) * opts.length)]; continue; }
          if (f.k === "platform") item.platform = pick(PLATFORMS.slice(0, 20));
          else if (f.k === "manufacturer") item.manufacturer = pick(MAKERS.slice(0, 5));
          else if (f.k === "edition") { if (rnd() < .45) item.edition = pick(EX_EDITIONS[colKey]); }
          else if (f.k === "barcode") item.barcode = "0" + digits(11);
          else if (f.k === "isbn") item.isbn = "978" + digits(10);
          else if (f.k === "boughtFrom") item.boughtFrom = pick(EX_SHOPS);
          else if (f.k === "boughtOn") item.boughtOn = dateBack(9);
          else if (f.k === "notes") { if (rnd() < .3) item.notes = pick(EX_NOTES); }
          else if (f.k === "author" || f.k === "director") item[f.k] = pick(EX_PEOPLE);
          else if (f.k === "studio") item.studio = pick(["Criterion", "Arrow Video", "Warner Bros.", "Studio Ghibli", "Second Sight", "Eureka"]);
          else if (f.k === "series") { if (rnd() < .5) item.series = pick(EX_B) + " Cycle"; }
          else if (f.k === "language") item.language = pick(["English", "English", "Greek", "Japanese", "French"]);
          else if (f.k === "model") item.model = pick(["SCPH", "DOL", "AGS", "CUH", "HAC", "NUS"]) + "-" + digits(4);
          else if (f.k === "serial") item.serial = digits(2) + pick(["A", "B", "K", "X"]) + digits(7);
          else if (f.k === "storage") item.storage = pick(["8 MB memory card", "120 GB", "500 GB", "1 TB", "2 TB", "None"]);
          else if (f.k === "season") item.season = String(1 + Math.floor(rnd() * 6));
          else if (f.k === "year") item.year = 1975 + Math.floor(rnd() * 51);
          else if (f.k === "pages") item.pages = 120 + Math.floor(rnd() * 780);
          else if (f.k === "discs") item.discs = 1 + Math.floor(Math.pow(rnd(), 3) * 8);
        }
        // money: what it cost, and what it's worth now (most hold or grow, some lose); a few bought abroad
        const paid = Math.round(Math.exp(between(Math.log(lo), Math.log(hi))) * 100) / 100;
        const worth = Math.round(paid * Math.exp((rnd() + rnd() + rnd()) / 3 * 2.2 - .75) * 100) / 100;
        const cur = rnd() < .08 ? "JPY" : rnd() < .1 ? "USD" : ui.money.cur, conv = c => convert(1, ui.money.cur, c) || 1;
        if (!wish) { item.price = cur === "JPY" ? Math.round(paid * conv("JPY")) : Math.round(paid * conv(cur) * 100) / 100; item.priceCur = cur; if (cur !== ui.money.cur && rnd() < .5) item.keepCur = cur; }
        if (rnd() < .92 || wish) { item.value = worth; item.valueCur = ui.money.cur; item.valueOn = today(); }
        if (wish) { item.wish = true; item.target = Math.round(worth * between(.75, 1.25) * 100) / 100; item.targetCur = ui.money.cur; }
        item.added = item.boughtOn || dateBack(2);
        const name = `${item.id}.jpg`;
        await Store.putCover(name, await exPoster(title, ratio, exRand(item.posterSeed)));
        item.cover = name; putIn(item, wish ? "main" : intoList()); lib[colKey].push(item); made++;
        btn.textContent = `Adding examples… ${made}/400`;
      }
    }
    await persist(); render(); toast("Added 100 examples to every tab, 12 of each on the wishlist");
  } catch (err) { await persist(); render(); toast("Couldn't add all the examples: " + err, true); }
  finally { btn.disabled = false; btn.textContent = "Add 100 examples to every tab"; }
}
async function removeExamples() {
  let gone = 0;
  for (const c of Object.keys(COLLECTIONS)) {
    const keep = [];
    for (const i of lib[c]) { if (i.example) { gone++; if (i.cover) await Store.delCover(i.cover).catch(() => {}); } else keep.push(i); }
    lib[c] = keep;
  }
  if (ui.sel && !current()) closePanel();
  await persist(); render(); toast(gone ? `Removed ${gone} examples` : "No examples to remove");
}
$("examples-add").addEventListener("click", () => { settings.close(); addExamples(); });
$("examples-remove").addEventListener("click", () => { settings.close(); removeExamples(); });

/* ---------- CSV: export, import, example. Columns are the field names as shown in the app (Title, Platform, …);
   import also accepts the internal names, in any order and any case. Excel-friendly: UTF-8 with a BOM, CRLF, and
   files saved by European Excel (semicolons) read fine. ---------- */
const csvCell = v => { const t = v == null ? "" : String(v); return /[",;\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
/* CSV: one tab or all of them in one file. Every file has a Section column (Games, Consoles…), a Collection column (the
   name of the collection the item is in) and a Wishlist column (Yes for wished-for items), so everything comes back
   where it was. Columns are the fields' names; amounts are written in the currency each item is shown in. A CSV can't
   hold pictures: "Export everything with covers" makes a zip of the CSV and the covers, with a Cover column. */
const colLabel = k => k === "added" ? "Added" : k;
function csvColumns(colKeys) {
  const cols = [];
  for (const c of colKeys) for (const f of COLLECTIONS[c].fields) if (!cols.includes(f.label)) cols.push(f.label);
  return ["Section", "Collection", ...cols, "Added", "Wishlist"];
}
function toCSV(colKeys, entries, covers) {    // entries: [{ colKey, item }]
  colKeys = [].concat(colKeys);
  const head = [...csvColumns(colKeys), ...(covers ? ["Cover"] : [])];
  const cell = (colKey, i, h0) => {
    if (h0 === "Section") return COLLECTIONS[colKey].label;
    if (h0 === "Collection") return i.wish ? "" : listName(listOf(i));
    if (h0 === "Cover") return i.cover;
    if (h0 === "Added") return i.added;
    if (h0 === "Wishlist") return i.wish ? "Yes" : "";
    const f = COLLECTIONS[colKey].fields.find(x => x.label === h0); if (!f) return "";
    return MONEY.has(f.k) ? amountIn(i, f.k, shownCur(i)) : i[f.k];
  };
  return "\ufeff" + [head.map(csvCell).join(","), ...entries.map(({ colKey, item }) => head.map(h0 => csvCell(cell(colKey, item, h0))).join(","))].join("\r\n") + "\r\n";
}
/* A zip with the files stored as they are (covers are compressed already), and reading one back, also when another
   program packed it again with compression. */
const crc32 = (() => { const t = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; }); return b => { let c = ~0; for (let k = 0; k < b.length; k++) c = t[(c ^ b[k]) & 255] ^ (c >>> 8); return ~c >>> 0; }; })();
function makeZip(files) {                      // files: [{ name, bytes }]
  const parts = [], dir = []; let at = 0, dirLen = 0;
  for (const { name, bytes } of files) {
    const nm = new TextEncoder().encode(name), crc = crc32(bytes);
    const head = (sig, size) => { const d = new DataView(new ArrayBuffer(size)); d.setUint32(0, sig, true); return d; };
    const l = head(0x04034b50, 30); l.setUint16(4, 20, true); l.setUint16(6, 0x800, true); l.setUint16(12, 0x21, true);
    l.setUint32(14, crc, true); l.setUint32(18, bytes.length, true); l.setUint32(22, bytes.length, true); l.setUint16(26, nm.length, true);
    const c = head(0x02014b50, 46); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, bytes.length, true); c.setUint32(24, bytes.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, at, true);
    parts.push(l, nm, bytes); dir.push(c, nm); at += 30 + nm.length + bytes.length; dirLen += 46 + nm.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, at, true);
  const out = new Uint8Array(at + dirLen + 22); let o = 0;
  for (const p of [...parts, ...dir, e]) { const b = p instanceof DataView ? new Uint8Array(p.buffer) : p; out.set(b, o); o += b.length; }
  return out;
}
function readZip(bytes) {                      // → Map of name → async () => bytes
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), files = new Map(); let e = bytes.length - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return files;
  let p = d.getUint32(e + 16, true);
  for (let n = d.getUint16(e + 10, true); n > 0 && p + 46 <= bytes.length && d.getUint32(p, true) === 0x02014b50; n--) {
    const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true);
    files.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl)), async () => {
      const from = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = bytes.slice(from, from + size);
      if (how === 0) return raw;
      return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    });
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return files;
}
async function exportZip() {
  const entries = Object.keys(COLLECTIONS).flatMap(colKey => lib[colKey].filter(i => !i.example).map(item => ({ colKey, item })));
  if (!entries.length) { toast("Nothing to export: no items of your own yet"); return; }
  toast("Packing the covers…");
  try {
    const files = [{ name: "library.csv", bytes: new TextEncoder().encode(toCSV(Object.keys(COLLECTIONS), entries, true)) }]; let missing = 0;
    for (const { item } of entries) if (item.cover) {
      const buf = await Store.getCover(item.cover).catch(() => null);
      if (buf) files.push({ name: "covers/" + item.cover, bytes: new Uint8Array(buf) }); else missing++;
    }
    const where = await Store.exportBytes(`memory-archive-${today()}.zip`, makeZip(files));
    toast(`Exported ${entries.length} with ${files.length - 1} covers to ${where}${missing ? ` (${missing} covers couldn't be read)` : ""}`, missing > 0);
  } catch (e) { toast("Couldn't export: " + (e.message || e), true); }
}
function parseCSV(text) {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0], sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ""));
}
const csvName = (colKey, what) => `${what}-${colKey}-${today()}.csv`;
const dupKey = (colKey, i) => [i.title, i.platform || i.author || i.format || i.manufacturer || ""].map(v => String(v || "").trim().toLowerCase()).join("|");
async function exportCSV(all) {
  const keys = all ? Object.keys(COLLECTIONS) : [ui.col];
  const entries = keys.flatMap(colKey => lib[colKey].filter(i => !i.example).map(item => ({ colKey, item })));
  if (!entries.length) { toast(all ? "Nothing to export: no items of your own yet" : `Nothing to export: ${COLLECTIONS[ui.col].label} has no items of your own yet`); return; }
  const name = all ? `memory-archive-all-${today()}.csv` : csvName(ui.col, "memory-archive");
  try { const where = await Store.exportFile(name, toCSV(keys, entries)); toast(`Exported ${entries.length} to ${where}`); }
  catch (e) { toast("Couldn't export: " + e, true); }
}async function exampleCSV() {
  const colKey = ui.col;
  const sample = {
    games: [{ title: "The Legend of Zelda: Ocarina of Time", platform: "Nintendo 64", region: "PAL", condition: "Good", completeness: "Complete in box", boughtFrom: "Flea market", boughtOn: "2024-05-12", price: 45, notes: "Gold cartridge" },
            { title: "Metal Gear Solid", platform: "PlayStation", edition: "Platinum", region: "PAL", condition: "Fair", completeness: "Game and case", price: 12.5 }],
    consoles: [{ title: "PlayStation 2 Slim", manufacturer: "Sony", model: "SCPH-90004", edition: "Black", region: "PAL", condition: "Good", completeness: "Console and cables", modded: "No", storage: "8 MB memory card", price: 60 },
               { title: "Game Boy Advance SP", manufacturer: "Nintendo", model: "AGS-001", edition: "Cobalt blue", region: "PAL", condition: "Like new", completeness: "Complete in box", modded: "Yes", notes: "Backlit screen mod" }],
    movies: [{ title: "Blade Runner", kind: "Movie", year: 1982, format: "4K UHD", edition: "Steelbook", region: "Region free", discs: 3, studio: "Warner Bros.", director: "Ridley Scott", condition: "New", price: 29.99 },
             { title: "Twin Peaks", kind: "Complete series", season: "1-3", format: "Blu-ray", region: "B (Europe, Africa, Oceania)", discs: 21, director: "David Lynch, Mark Frost", condition: "Good" }],
    books: [{ title: "Dune", author: "Frank Herbert", series: "Dune", format: "Paperback", language: "English", pages: 617, isbn: "9780441172719", condition: "Good", price: 9.99 },
            { title: "Akira, Vol. 1", author: "Katsuhiro Otomo", series: "Akira", format: "Comic / manga", language: "English", pages: 364, isbn: "9781935429005", condition: "Like new" }],
  };
  // the example has every collection, so it shows the Collection column too; the last game is on the wishlist
  sample.games.push({ title: "Panzer Dragoon Saga", platform: "Saturn", region: "PAL", completeness: "Complete in box", target: 400, wish: true });
  const entries = Object.keys(COLLECTIONS).flatMap(k => sample[k].map(r => ({ colKey: k, item: { added: today(), ...r } })));
  try { const where = await Store.exportFile(`example-all-collections.csv`, toCSV(Object.keys(COLLECTIONS), entries)); toast(`Saved an example CSV to ${where}`); if (T) Store.showExports().catch(() => {}); }
  catch (e) { toast("Couldn't save the example: " + e, true); }
}
async function importCSV(text, zip) {          // zip: the files of an export with covers, see readZip
  const rows = parseCSV(text);
  if (rows.length < 2) { toast("That file has no rows under its header", true); return; }
  const norm = t => String(t || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  const heads = rows[0].map(norm), wishAt = heads.indexOf("wishlist"), coverAt = heads.indexOf("cover");
  // which tab a row belongs to: its Section cell (name or key), else the open one
  const byCol = {}; for (const [k, c] of Object.entries(COLLECTIONS)) { byCol[norm(k)] = k; byCol[norm(c.label)] = k; byCol[norm(c.one)] = k; byCol[norm(c.many || "")] = k; }
  byCol.movies = "movies"; byCol.tv = "movies"; byCol.movie = "movies"; byCol.book = "books"; byCol.game = "games"; byCol.console = "consoles";
  // files saved before there could be several collections had the section in their Collection column
  let colAt = heads.indexOf("section"), listAt = heads.indexOf("collection");
  if (colAt < 0 && listAt >= 0 && rows.slice(1).every(r => !String(r[listAt] || "").trim() || byCol[norm(r[listAt])])) { colAt = listAt; listAt = -1; }
  const listFor = name => { name = String(name || "").trim().slice(0, 40); if (!name) return intoList(); return lib.lists.find(l => l.name.toLowerCase() === name.toLowerCase())?.id || addList(name); };
  const same = (colKey, i) => dupKey(colKey, i) + (i.wish ? "|w" : "|" + listOf(i));
  const maps = {};
  const fieldMap = colKey => maps[colKey] ||= (() => {
    const m = new Map(); for (const f of COLLECTIONS[colKey].fields) { m.set(norm(f.label), f); m.set(norm(f.k), f); }
    m.set("added", { k: "added" }); m.set("dateadded", { k: "added" }); m.set("name", COLLECTIONS[colKey].fields[0]); return m;
  })();
  const used = new Set(), counts = {}, seen = {};
  let dup = 0, untitled = 0, covers = 0;
  // a cover from the zip, for a new item or one already here without its own
  const bringCover = async (item, r) => {
    const name = zip && coverAt >= 0 ? String(r[coverAt] || "").trim() : "", get = name && zip.get("covers/" + name); if (!get || (item.cover && !hasPoster(item))) return;
    try { const bytes = await get(); (await createImageBitmap(new Blob([bytes]))).close(); bytes.ext = /\.(webp|png)$/i.exec(name)?.[1].toLowerCase() || "jpg"; await setCover(item, bytes); covers++; } catch (e) { /* not a picture: the item comes without it */ }
  };
  for (const r of rows.slice(1)) {
    if (!r.some(c => String(c).trim())) continue;
    const colKey = colAt >= 0 ? byCol[norm(r[colAt])] || ui.col : ui.col, m = fieldMap(colKey);
    const item = { id: uid(), added: today() };
    rows[0].forEach((h0, i) => {
      const f = m.get(norm(h0)); if (!f) return; used.add(i);
      const raw = String(r[i] ?? "").trim(); if (!raw) return;
      if (f.type === "number") { const n = Number(raw.replace(/[^\d.,-]/g, "").replace(",", ".")); if (!Number.isNaN(n)) item[f.k] = n; }
      else if (f.options) item[f.k] = f.options.find(o => o.toLowerCase() === raw.toLowerCase()) || raw;
      else item[f.k] = raw;
    });
    if (!item.title) { untitled++; continue; }
    for (const k of ["price", "value", "target"]) if (known(item[k])) item[k + "Cur"] = item.keepCur || ui.money.cur;
    if (wishAt >= 0 ? /^(yes|y|true|1|x|wishlist)$/i.test(String(r[wishAt] || "").trim()) : ui.shelf === "wish") item.wish = true;
    else putIn(item, listAt >= 0 ? listFor(r[listAt]) : intoList());
    // what was here before the import, so each row matches one item and two copies of a game stay two
    const here = seen[colKey] ||= lib[colKey].reduce((m2, i) => { const k = same(colKey, i); m2.has(k) ? m2.get(k).push(i) : m2.set(k, [i]); return m2; }, new Map());
    const twin = here.get(same(colKey, item))?.shift(); if (twin) { dup++; await bringCover(twin, r); continue; }
    await bringCover(item, r); lib[colKey].push(item); counts[colKey] = (counts[colKey] || 0) + 1;
  }
  for (const at of [colAt, listAt, wishAt, zip ? coverAt : -1]) if (at >= 0) used.add(at);
  // a file of every tab has columns that only some of them use: only a name no tab knows is worth mentioning
  const ignored = rows[0].filter((h0, i) => !used.has(i) && String(h0).trim() && !Object.keys(COLLECTIONS).some(k => fieldMap(k).has(norm(h0))));
  const added = Object.values(counts).reduce((a, b) => a + b, 0);
  if (added || covers) { await persist(); render(); }
  const into = Object.entries(counts).map(([k, n]) => `${n} into ${COLLECTIONS[k].label}`).join(", ");
  toast([added ? `Imported ${into}` : "Nothing new to import", covers && `${covers} covers`, dup && `${dup} already there`, untitled && `${untitled} without a title`, ignored.length && `ignored columns: ${ignored.join(", ")}`].filter(Boolean).join(" · "), !added && !dup);
}
$("zip-export").addEventListener("click", () => { settings.close(); exportZip(); });
$("csv-export").addEventListener("click", () => { settings.close(); exportCSV(false); });
$("csv-export-all").addEventListener("click", () => { settings.close(); exportCSV(true); });
$("csv-example").addEventListener("click", () => { settings.close(); exampleCSV(); });
$("csv-folder").addEventListener("click", () => Store.showExports().catch(e => toast("Couldn't open the folder: " + e, true)));
$("csv-import").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) { settings.close(); importOther(f); } });

/* ---------- moving in from another app: a PriceCharting collection export (collection.zip, or the CSV inside it) or
   a GAMEYE restore point (.ged). Games and consoles go to their own collections whichever tab is open. An item that
   is already here (same title, edition and platform, ignoring accents, punctuation and "Version") is not added
   again: its empty fields are filled in, and PriceCharting's market value is refreshed, so importing a newer
   PriceCharting export updates the values. Nothing you typed is overwritten. ---------- */
function platformFrom(name) {
  let region = "", n = String(name || "").trim();
  const m = n.match(/^(PAL|JP)\s+(.*)$/); if (m) { region = m[1] === "PAL" ? "PAL" : "NTSC-J"; n = m[2]; }
  const key = n.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const map = { playstation: "PlayStation", playstation1: "PlayStation", playstation2: "PlayStation 2", playstation3: "PlayStation 3",
    playstation4: "PlayStation 4", playstation5: "PlayStation 5", psp: "PSP", playstationvita: "PS Vita", psvita: "PS Vita",
    nintendods: "Nintendo DS", nintendo3ds: "Nintendo 3DS", gameboy: "Game Boy", gameboycolor: "Game Boy Color", gameboyadvance: "Game Boy Advance",
    gamecube: "GameCube", nintendo64: "Nintendo 64", supernintendo: "SNES", snes: "SNES", nes: "NES", wii: "Wii", wiiu: "Wii U",
    nintendoswitch: "Nintendo Switch", nintendoswitch2: "Nintendo Switch 2", xbox: "Xbox", xbox360: "Xbox 360", xboxone: "Xbox One",
    xboxseriesx: "Xbox Series X|S", segagenesis: "Mega Drive", segamegadrive: "Mega Drive", segadreamcast: "Dreamcast", dreamcast: "Dreamcast",
    segasaturn: "Saturn", segamastersystem: "Master System", pcgames: "PC", pc: "PC" };
  return { platform: map[key] || n, region };
}
const makerOf = p => /^(PlayStation|PSP|PS )/.test(p) ? "Sony" : /^(Nintendo|Game Boy|GameCube|Wii|SNES|NES)/.test(p) ? "Nintendo"
  : /^Xbox/.test(p) ? "Microsoft" : /^(Mega Drive|Dreamcast|Saturn|Master System)/.test(p) ? "Sega" : "";
const splitEdition = t => { const m = String(t || "").trim().match(/^(.*?)\s*\[([^\]]+)\]$/); return m ? [m[1], m[2]] : [String(t || "").trim(), ""]; };
function boxed(colKey, { box, manual, sealed }) {
  const g = colKey === "games";
  if (sealed) return g ? "Sealed" : "Complete in box";
  if (box && manual) return "Complete in box";
  if (box) return g ? "Game and case" : "Boxed, missing parts";
  return g ? "Game only" : "Console only";
}
function placeItem(colKey, platform, item) {
  const k = colKey === "games" ? "platform" : "manufacturer", v = colKey === "games" ? platform : makerOf(platform);
  item[k] = v || "Unknown"; if (!v) item.check = k;
  return { colKey, item };
}
const PC_CONDITION = { "normal wear": "Good", "like new": "Like new", mint: "Like new", new: "New", sealed: "Sealed", "heavy wear": "Fair", damaged: "Poor" };
function fromPriceCharting(r) {
  const { platform, region } = platformFrom(r["console-name"]);
  const [title, edition] = splitEdition(r["product-name"]);
  const colKey = /console/i.test(r.folder || "") || /\bconsole\b/i.test(title) ? "consoles" : "games";
  const inc = String(r["include-string"] || "").toLowerCase(), cents = k => Number(r[k]) > 0 ? Number(r[k]) / 100 : undefined;
  return placeItem(colKey, platform, {
    title, edition, region,
    condition: PC_CONDITION[String(r["condition-string"] || "").toLowerCase()] || r["condition-string"] || "",
    completeness: boxed(colKey, { box: inc.includes("box"), manual: inc.includes("manual"), sealed: /\b(new|sealed)\b/.test(inc) && !inc.includes("item") }),
    price: cents("cost-basis-in-pennies"), priceCur: cents("cost-basis-in-pennies") ? "USD" : undefined,
    value: cents("price-in-pennies"), valueCur: cents("price-in-pennies") ? "USD" : undefined, valueAuto: cents("price-in-pennies") ? true : undefined, valueOn: today(),
    boughtOn: /^\d{4}-\d\d-\d\d$/.test(r["date-purchased"] || "") ? r["date-purchased"] : "",
    added: /^\d{4}-\d\d-\d\d$/.test(r["date-entered"] || "") ? r["date-entered"] : "",
    notes: r.notes || "", pcId: r.id || "",
  });
}
// GAMEYE stores platforms and countries as numbers; these are the ones read from real GAMEYE backups so far
const GE_PLATFORM = { 4: "Game Boy", 5: "Game Boy Advance", 8: "Nintendo DS", 11: "PlayStation 2", 12: "PlayStation 3", 13: "PSP",
  39: "Game Boy Color", 41: "Nintendo 3DS", 46: "PlayStation 4", 105: "PlayStation 5" };
const GE_REGION = { 3: "NTSC-J", 15: "PAL" };   // ids 1 and 5 held PAL copies too, so they say nothing reliable
function fromGameye(r) {
  const [title, edition] = splitEdition(r.title);
  const platform = GE_PLATFORM[r.platform] || "", mask = Number(r.mask) || 0;
  const colKey = r.category === 1 || /\bconsole\b/i.test(title) ? "consoles" : "games";
  const notes = r.note || "";
  return placeItem(colKey, platform, {
    title, edition, region: GE_REGION[r.country] || "",
    completeness: boxed(colKey, { box: !!(mask & 2), manual: !!(mask & 4) }),
    price: Number(r.paid) > 0 ? Number(r.paid) / 100 : undefined, priceCur: Number(r.paid) > 0 ? ui.money.cur : undefined,
    added: r.created ? new Date(r.created * 1000).toISOString().slice(0, 10) : "", notes,
  });
}
// Matching across apps: titles are compared as words with accents, punctuation and "Version" dropped and roman
// numerals read as numbers ("Kingdom Hearts II" = "Kingdom Hearts 2"), and never across regions (a PAL and a
// Japanese copy stay two items). If that finds nothing, a looser match also drops a trailing "… Edition" and words
// like "The", "Remake", "Console" or "1TB", but only when it points at exactly one item and the editions agree
// (one side has none, or they start with the same word), so two different copies are never merged.
const ROMAN = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10" };
// Japanese Pokémon titles as GAMEYE lists them ("Pocket Monsters Gin") against PriceCharting's ("Pokemon Silver")
const ALIAS = { pocket: "", monsters: "pokemon", gin: "silver", kin: "gold", midori: "green", aka: "red", ao: "blue" };
const fold = v => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = v => fold(v).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map(w => ROMAN[w] || w);
const platformKey = i => words(i.platform || i.manufacturer).join("");
const exactKey = (c, i) => [c, words(i.title).filter(w => w !== "version").join(""), words(i.edition).join(""), platformKey(i)].join("|");
const looseKey = (c, i) => [c, words(i.title).map(w => w in ALIAS ? ALIAS[w] : w).filter(w => w && !/^(version|the|remake|remastered|console|\d+(gb|tb))$/.test(w))
  .join(" ").replace(/( \w+)? edition$/, "").replace(/ /g, ""), platformKey(i)].join("|");
const sameRegion = (a, b) => !a.region || !b.region || a.region === b.region;
const sameEdition = (a, b) => !a.edition || !b.edition || words(a.edition)[0] === words(b.edition)[0];
function findSame(colKey, item, addedNow) {
  const list = lib[colKey].filter(i => !addedNow.has(i.id) && sameRegion(i, item));
  if (item.pcId) { const m = list.find(i => i.pcId === item.pcId); if (m) return m; }
  const ek = exactKey(colKey, item), exact = list.find(i => exactKey(colKey, i) === ek); if (exact) return exact;
  const lk = looseKey(colKey, item), loose = list.filter(i => looseKey(colKey, i) === lk && sameEdition(i, item));
  return loose.length === 1 ? loose[0] : null;
}
const FRESH_VALUE = new Set(["value", "valueCur", "valueAuto", "valueOn"]);
async function refreshRates() {             // European Central Bank rates of the day, via Frankfurter
  try {
    const r = await getJSON("https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,JPY");
    if (r.rates?.EUR) { ui.money.rates = { USD: 1, ...r.rates }; ui.money.ratesOn = r.date || today(); keepUi(); return true; }
  } catch (e) {}
  return false;
}
async function importOther(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const binary = (bytes[0] === 0x50 && bytes[1] === 0x4b) || new TextDecoder().decode(bytes.slice(0, 15)) === "SQLite format 3";
  let rows;
  try {
    let text = binary ? null : new TextDecoder().decode(bytes);
    const zip = binary && bytes[0] === 0x50 ? readZip(bytes) : null;
    if (zip?.has("library.csv")) return importCSV(new TextDecoder().decode(await zip.get("library.csv")()), zip);
    if (binary) {
      const r = await Store.openImport(bytes);
      if (r.kind === "gameye") { rows = r.rows.filter(x => x.title).map(fromGameye); } else text = r.text;
    }
    if (text != null) {
      const t = parseCSV(text), head = t[0]?.map(x => x.trim().toLowerCase()) || [];
      if (!head.includes("product-name") || !head.includes("console-name")) return importCSV(text);
      rows = t.slice(1).filter(r => r.some(Boolean)).map(r => fromPriceCharting(Object.fromEntries(head.map((k, i) => [k, (r[i] ?? "").trim()]))));
    }
  } catch (e) { toast("Couldn't read that file: " + (e.message || e), true); return; }
  const valued = rows.some(r => r.item.valueAuto);
  const counts = { games: 0, consoles: 0 }; let updated = 0, same = 0;
  const addedNow = new Set();
  for (const { colKey, item } of rows) {
    if (!item.title) continue;
    for (const k of Object.keys(item)) if (item[k] === "" || item[k] == null) delete item[k];
    const old = findSame(colKey, item, addedNow);
    if (old) {
      let changed = false;
      for (const [k, v] of Object.entries(item)) {
        if (k === "added") continue;
        // current values follow the newest import unless one was typed by hand; everything else only fills gaps
        const fresh = FRESH_VALUE.has(k) ? old.valueAuto !== false : k === "pcId";
        if (fresh ? old[k] !== v : old[k] == null || old[k] === "") { old[k] = v; changed = true; }
      }
      changed ? updated++ : same++;
    } else {
      item.id = uid(); item.added ||= today(); putIn(item, intoList()); lib[colKey].push(item); addedNow.add(item.id); counts[colKey]++;
    }
  }
  if (counts.games || counts.consoles || updated || valued) { await persist(); render(); setTimeout(announceTargets, 4000); }
  const unsure = rows.filter(r => r.item.check && lib[r.colKey].includes(r.item)).length;
  const added = [counts.games && `${counts.games} ${counts.games === 1 ? "game" : "games"}`, counts.consoles && `${counts.consoles} ${counts.consoles === 1 ? "console" : "consoles"}`].filter(Boolean).join(" and ");
  toast([added ? `Imported ${added}` : "Nothing new to import", updated && `${updated} already here, filled in`, same && `${same} unchanged`,
    unsure && `⚠ ${unsure} with an unknown platform, marked to check`, valued && "current values updated"].filter(Boolean).join(" · "));
  return { added: counts, updated, same };
}

/* ---------- wishlist: switch with Collection / Wishlist next to the tabs. A wished-for item has a target price
   instead of what was paid; once its current value is at or below the target it's marked ✓ (in the list, on its
   cover, in its panel), and the app says so when it starts and after current values change. "I bought it" moves it
   into the collection with today's date. ---------- */
function showShelf(shelf, list = ui.list) {
  if (ui.sel || ui.isNew) closePanel();
  ui.shelf = shelf; ui.list = list; ui.picked.clear(); bulkUndo = null; keepUi(); Wall.reset(); render(); $("main").scrollTop = 0;
}
for (const b of document.querySelectorAll(".shelf [data-shelf]")) b.addEventListener("click", () => {
  const shelf = b.dataset.shelf; if ((ui.shelf || "owned") !== shelf) showShelf(shelf); else if (shelf === "owned") ListMenu.toggle();
});

/* ---------- the collections menu (▾ next to the open collection's name): switch, add, rename, choose the main one,
   delete. Deleting a collection never deletes its items: they move to the main one. ---------- */
const ListMenu = (() => {
  const box = $("list-menu"), btn = $("list-menu-btn"); let mode = "";
  const row = (text, run, props = {}, ...kids) => { const b = h("button", { type: "button", className: "menu-row", ...props }, h("span", { className: "menu-t", textContent: text }), ...kids); b.addEventListener("click", run); return b; };
  const save = async () => { await persist(); render(); };
  function nameForm(value, label, done) {
    const input = h("input", { value, maxLength: 40, ariaLabel: "Collection name", placeholder: "Name, such as For sale", autocomplete: "off", spellcheck: false }), note = h("small", { className: "menu-note" });
    const f = h("form", { className: "menu-form" }, input, h("div", { className: "row" }, h("button", { className: "btn small primary", textContent: label }), h("button", { type: "button", className: "btn small quiet", textContent: "Cancel", onclick: () => draw("") })), note);
    f.addEventListener("submit", e => {
      e.preventDefault(); const name = input.value.trim().replace(/\s+/g, " ");
      if (!name) { note.textContent = "Type a name first."; return; }
      if (name.toLowerCase() !== value.toLowerCase() && [...lib.lists.map(l => l.name), "Wishlist", "All collections"].some(n => n.toLowerCase() === name.toLowerCase())) { note.textContent = "That name is taken."; return; }
      done(name);
    });
    setTimeout(() => { input.focus(); input.select(); }, 0);
    return f;
  }
  function draw(m) {
    mode = m;
    const open = ui.shelf === "wish" ? null : ui.list, one = lib.lists.find(l => l.id === open), home = lib.home, many = lib.lists.length > 1;
    const entry = (id, name) => row(name, () => { close(); showShelf("owned", id); }, { ariaCurrent: String(id === open) },
      ...(many && id === home ? [h("span", { className: "tag", textContent: "Main" })] : []), h("span", { className: "n", textContent: inListCount(id) || "" }));
    const kids = [...lib.lists.map(l => entry(l.id, l.name)), ...(many ? [entry("all", "All collections")] : []), h("hr")];
    if (mode === "new") kids.push(nameForm("", "Create", async name => { const id = addList(name); close(); showShelf("owned", id); await save(); toast(`Created ${name}`); }));
    else if (mode === "rename" && one) kids.push(nameForm(one.name, "Rename", async name => { one.name = name; close(); await save(); }));
    else if (mode === "delete" && one) {
      const n = inListCount(one.id);
      kids.push(h("div", { className: "menu-form" }, h("small", { className: "menu-note", textContent: n ? `Delete ${one.name}? Its ${n} ${n === 1 ? "item moves" : "items move"} to ${listName(home)}.` : `Delete ${one.name}? It's empty.` }),
        h("div", { className: "row" }, h("button", { type: "button", className: "btn small danger", textContent: "Delete collection", onclick: async () => {
          const gone = one.id;
          for (const c of Object.keys(COLLECTIONS)) for (const i of lib[c]) if (!i.wish && listOf(i) === gone) putIn(i, home);
          lib.lists = lib.lists.filter(l => l.id !== gone); close(); showShelf("owned", home); await save(); toast(`Deleted ${one.name}`);
        } }), h("button", { type: "button", className: "btn small quiet", textContent: "Cancel", onclick: () => draw("") }))));
    } else {
      kids.push(row("New collection…", () => draw("new")));
      if (one) kids.push(row(`Rename ${one.name}…`, () => draw("rename")));
      if (one && one.id !== home) kids.push(row(`Make ${one.name} the main one`, async () => { lib.home = one.id; close(); await save(); toast(`${one.name} is now the main collection: it opens first`); }), row(`Delete ${one.name}…`, () => draw("delete"), { className: "menu-row danger" }));
    }
    box.replaceChildren(...kids);
  }
  function open() {
    draw(""); box.hidden = false; btn.setAttribute("aria-expanded", "true");
    const r = btn.parentElement.getBoundingClientRect();
    box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + "px"; box.style.top = r.bottom + 6 + "px";
    box.querySelector("[aria-current=true]")?.focus({ preventScroll: true });
  }
  function close() { box.hidden = true; btn.setAttribute("aria-expanded", "false"); }
  btn.addEventListener("click", () => box.hidden ? open() : close());
  document.addEventListener("pointerdown", e => { if (!box.hidden && !box.contains(e.target) && !e.target.closest(".shelf")) close(); });
  box.addEventListener("keydown", e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step || e.target.matches("input")) return;
    e.preventDefault(); e.stopPropagation(); const all = [...box.querySelectorAll("button")]; all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
  });
  return { toggle: () => box.hidden ? open() : close(), close: () => { if (box.hidden) return false; if (mode) draw(""); else { close(); btn.focus(); } return true; } };
})();
$("got-it").addEventListener("click", async () => {
  const item = current(); if (!item?.wish) return;
  delete item.wish; item.boughtOn = today(); putIn(item, lib.home);
  await persist(); closePanel(); render();
  toast(`${item.title} moved to ${listName(lib.home)}. Add what you paid in its panel.`);
});
function announceTargets() {
  const hits = Object.keys(COLLECTIONS).flatMap(c => lib[c].filter(reached));
  if (!hits.length) return;
  const sig = hits.map(i => i.id + ":" + i.value).sort().join(",");
  if (sig === ui.money.targetsSeen) return;                    // say it once per change, not on every start
  ui.money.targetsSeen = sig; keepUi();
  toast(hits.length === 1 ? `✓ ${hits[0].title} is at or below your target price` : `✓ ${hits.length} wishlist items are at or below your target price`);
}

/* ---------- stats: one collection at a time (owned items only). Headline tiles, then charts drawn as inline SVG:
   donuts for what the collection is made of (8 colours in a fixed order, the rest folded into "Other"), histograms
   of what was paid, what it's worth and the profit on each item, the collection's value over time, paid against
   worth item by item, and purchases by year. Every mark has a tooltip; colours come from CSS tokens per theme. ---------- */
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const niceStep = (span, n) => { const raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || p * 10; };
function donut(title, rows) {          // rows: [[label, count]] sorted desc
  const total = rows.reduce((a, r) => a + r[1], 0); if (!total) return "";
  const top = rows.slice(0, 7), rest = rows.slice(7).reduce((a, r) => a + r[1], 0);
  if (rest) top.push(["Other", rest]);
  const R = 70, r = 46, C = 90; let a0 = -Math.PI / 2, segs = "";
  top.forEach(([k, n], idx) => {
    const a1 = a0 + n / total * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0, gap = top.length > 1 ? .012 : 0;
    const s0 = a0 + gap, s1 = a1 - gap, pt = (rad, a) => `${(C + rad * Math.cos(a)).toFixed(2)},${(C + rad * Math.sin(a)).toFixed(2)}`;
    const d = top.length === 1 ? `M${C},${C - R}A${R},${R} 0 1 1 ${C - .01},${C - R}L${C - .01},${C - r}A${r},${r} 0 1 0 ${C},${C - r}Z`
      : `M${pt(R, s0)}A${R},${R} 0 ${large} 1 ${pt(R, s1)}L${pt(r, s1)}A${r},${r} 0 ${large} 0 ${pt(r, s0)}Z`;
    const cls = k === "Other" || k === "Not set" ? "c-other" : `c${idx + 1}`;
    segs += `<path class="${cls}" d="${d}" data-tip="${esc(k)}: ${n} (${Math.round(n / total * 100)}%)"/>`;
    a0 = a1;
  });
  const legend = top.map(([k, n], idx) => `<li><i class="${k === "Other" || k === "Not set" ? "c-other" : `c${idx + 1}`}"></i><span>${esc(k)}</span><b>${Math.round(n / total * 100)}%</b></li>`).join("");
  return `<section class="st-card st-donut"><h3>${esc(title)}</h3><div class="st-donut-body"><svg viewBox="0 0 180 180" role="img" aria-label="${esc(title)}">${segs}
    <text x="90" y="88" class="st-c-big">${total}</text><text x="90" y="106" class="st-c-small">items</text></svg><ul class="st-legend">${legend}</ul></div></section>`;
}
function histogram(title, values, fmt, diverging) {
  if (values.length < 2) return "";
  let lo = Math.min(...values), hi = Math.max(...values); if (!diverging) lo = Math.min(0, lo);
  const step = niceStep(hi - lo || 1, 10), start = Math.floor(lo / step) * step, nb = Math.max(1, Math.ceil((hi - start) / step + 1e-9));
  const bins = Array.from({ length: nb }, (_, b) => ({ a: start + b * step, n: 0 }));
  for (const v of values) bins[Math.min(nb - 1, Math.floor((v - start) / step))].n++;
  const W = Box.w, H = Box.h, L = 30, B = 22, max = Math.max(...bins.map(b => b.n)), bw = (W - L) / nb;
  const yStep = niceStep(max, 4); let grid = "";
  for (let y = 0; y <= max; y += yStep) { const yy = H - B - y / max * (H - B - 10); grid += `<line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" class="st-grid-l"/><text x="${L - 6}" y="${yy + 3}" class="st-ax" text-anchor="end">${y}</text>`; }
  const bars = bins.map((b, k) => {
    const h0 = b.n / max * (H - B - 10), x = L + k * bw + 1, cls = diverging ? (b.a + step / 2 < 0 ? "c-neg" : "c-pos") : "c1";
    return `<rect class="${cls}" x="${x.toFixed(1)}" y="${(H - B - h0).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.max(0, h0).toFixed(1)}" rx="2" data-tip="${esc(fmt(b.a))} to ${esc(fmt(b.a + step))}: ${b.n} item${b.n === 1 ? "" : "s"}"/>`;
  }).join("");
  const ticks = [0, Math.floor(nb / 2), nb].map(k => `<text x="${L + k * bw}" y="${H - 6}" class="st-ax" text-anchor="${k === 0 ? "start" : k === nb ? "end" : "middle"}">${esc(fmt(start + k * step))}</text>`).join("");
  const zero = diverging && start < 0 && start + nb * step > 0 ? `<line class="st-zero" x1="${L + (-start / step) * bw}" x2="${L + (-start / step) * bw}" y1="6" y2="${H - B}"/>` : "";
  return `<section class="st-card"><h3>${esc(title)}</h3><svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="${esc(title)}">${grid}${bars}${zero}${ticks}</svg></section>`;
}
function valueOverTime(all, cur) {
  // month by month: what had been spent so far, and what the items owned by then are worth now
  const dated = all.filter(i => /^\d{4}-\d\d/.test(i.boughtOn || i.added || "")).map(i => ({ m: (i.boughtOn || i.added).slice(0, 7), p: amountIn(i, "price", cur) || 0, v: amountIn(i, "value", cur) || 0 }));
  if (dated.length < 3) return "";
  const months = [...new Set(dated.map(d => d.m))].sort(); const first = months[0], last = months[months.length - 1];
  const seq = []; for (let [y, m] = first.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= last; m === 12 ? (y++, m = 1) : m++) seq.push(`${y}-${String(m).padStart(2, "0")}`);
  let sp = 0, wv = 0; const pts = seq.map(m => { for (const d of dated) if (d.m === m) { sp += d.p; wv += d.v; } return { m, sp, wv }; });
  const W = Box.ww, H = Box.h - 24, L = 64, B = 24, T = 12, max = Math.max(...pts.map(p => Math.max(p.sp, p.wv))) || 1, n = pts.length;
  const x = k => L + (n === 1 ? 0 : k / (n - 1) * (W - L - 8)), y = v => H - B - v / max * (H - B - T);
  const line = key => pts.map((p, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
  const yStep = niceStep(max, 4); let grid = "";
  for (let v = 0; v <= max; v += yStep) grid += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="st-grid-l"/><text x="${L - 6}" y="${y(v) + 3}" class="st-ax" text-anchor="end">${esc(money(v, cur).replace(/[.,]00$/, ""))}</text>`;
  const jan = seq.map((m, k) => [m, k]).filter(([m]) => m.endsWith("-01")), skip = Math.ceil(jan.length / Math.max(1, (W - L) / 42));
  const years = jan.filter((_, k) => k % skip === 0).map(([m, k]) => `<text x="${x(k)}" y="${H - 6}" class="st-ax" text-anchor="middle">${m.slice(0, 4)}</text>`).join("");
  const area = `${line("wv")}L${x(n - 1)},${H - B}L${x(0)},${H - B}Z`;
  const hit = pts.map((p, k) => `<rect class="st-hit" x="${(x(k) - (W - L) / n / 2).toFixed(1)}" y="${T}" width="${Math.max(2, (W - L) / n).toFixed(1)}" height="${H - B - T}" data-x="${x(k).toFixed(1)}" data-tip="${p.m}: spent ${esc(money(p.sp, cur))} · worth now ${esc(money(p.wv, cur))}"/>`).join("");
  const lp = pts[n - 1];
  return `<section class="st-card st-time"><h3>Value over time</h3><ul class="st-legend st-legend-row"><li><i class="c1"></i><span>Worth now, of what you owned by then</span></li><li><i class="c2"></i><span>Spent so far</span></li></ul>
    <svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="Value over time">${grid}<path class="st-area" d="${area}"/><path class="st-line l1" d="${line("wv")}"/><path class="st-line l2" d="${line("sp")}"/>
    <circle class="st-dot c1" cx="${x(n - 1)}" cy="${y(lp.wv)}" r="4"/><circle class="st-dot c2" cx="${x(n - 1)}" cy="${y(lp.sp)}" r="4"/>${years}<line class="st-cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>${hit}</svg></section>`;
}
function scatter(all, cur) {
  const pts = all.map(i => [i, amountIn(i, "price", cur), amountIn(i, "value", cur)]).filter(p => p[1] !== undefined && p[2] !== undefined);
  if (pts.length < 3) return "";
  const W = Box.w, H = Box.h - 36, L = 40, B = 24, T = 10, max = Math.max(...pts.flatMap(p => [p[1], p[2]])) || 1;
  const x = v => L + v / max * (W - L - 8), y = v => H - B - v / max * (H - B - T);
  const st = niceStep(max, 4); let grid = "";
  for (let v = 0; v <= max; v += st) grid += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="st-grid-l"/><text x="${L - 6}" y="${y(v) + 3}" class="st-ax" text-anchor="end">${Math.round(v)}</text><text x="${x(v)}" y="${H - 6}" class="st-ax" text-anchor="middle">${Math.round(v)}</text>`;
  const dots = pts.map(([i, pd, wv]) => `<circle class="st-pt ${wv >= pd ? "c-pos" : "c-neg"}" cx="${x(pd).toFixed(1)}" cy="${y(wv).toFixed(1)}" r="4.5" data-tip="${esc(i.title)}: paid ${esc(money(pd, cur))}, worth ${esc(money(wv, cur))}"/>`).join("");
  return `<section class="st-card"><h3>Paid against worth now</h3><svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="Paid against worth now">${grid}
    <line class="st-even" x1="${x(0)}" y1="${y(0)}" x2="${x(max)}" y2="${y(max)}"/><text x="${x(max) - 4}" y="${y(max) + 14}" class="st-ax" text-anchor="end">break-even</text>${dots}</svg>
    <p class="st-note">Above the line: worth more than you paid. Across: what you paid; up: what it's worth.</p></section>`;
}
function columns(title, rows) {
  if (!rows.length) return "";
  const W = Box.w, H = Box.h, L = 26, B = 22, max = Math.max(...rows.map(r => r[1])), bw = (W - L) / rows.length;
  const st = niceStep(max, 4); let grid = "";
  for (let v = 0; v <= max; v += st) { const yy = H - B - v / max * (H - B - 10); grid += `<line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" class="st-grid-l"/><text x="${L - 6}" y="${yy + 3}" class="st-ax" text-anchor="end">${v}</text>`; }
  const every = Math.ceil(rows.length / 8);
  const bars = rows.map(([k, n], idx) => { const h0 = n / max * (H - B - 10), xx = L + idx * bw + 1;
    return `<rect class="c1" x="${xx.toFixed(1)}" y="${(H - B - h0).toFixed(1)}" width="${Math.max(1, bw - 3).toFixed(1)}" height="${h0.toFixed(1)}" rx="2" data-tip="${esc(k)}: ${n}"/>` +
      (idx % every === 0 ? `<text x="${(xx + bw / 2).toFixed(1)}" y="${H - 6}" class="st-ax" text-anchor="middle">${esc(k)}</text>` : ""); }).join("");
  return `<section class="st-card"><h3>${esc(title)}</h3><svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="${esc(title)}">${grid}${bars}</svg></section>`;
}
function rankBars(title, rows, fmt, signedCls) {
  if (!rows.length) return "";
  const top = Math.max(...rows.map(r => Math.abs(r[1]))) || 1;
  return `<section class="st-card"><h3>${esc(title)}</h3><div class="st-bars">${rows.map(([k, n]) => `<div class="st-row" data-tip="${esc(k)}: ${esc(fmt(n))}"><span class="st-k">${esc(k)}</span><span class="st-bar"><i class="${signedCls ? (n < 0 ? "c-neg" : "c-pos") : "c1"}" style="width:${Math.max(2, Math.abs(n) / top * 100)}%"></i></span><span class="st-n">${esc(fmt(n))}</span></div>`).join("")}</div></section>`;
}
const Box = { w: 340, ww: 1200, h: 150, span: 1, drawn: "" };     // the space inside a chart's box, set by renderStats
new ResizeObserver(() => requestAnimationFrame(() => { const m = $("main"); if (ui.view === "stats" && Box.drawn !== m.clientWidth + "x" + m.clientHeight) renderStats(); })).observe($("main"));
function renderStats() {
  const col = COLLECTIONS[ui.col], all = owned(ui.col), cur = ui.money.cur, m = n => money(n, cur);
  const count = f => { const mp = new Map(); for (const i of all) { const k = f(i) || "Not set"; mp.set(k, (mp.get(k) || 0) + 1); } return [...mp].sort((a, b) => (a[0] === "Not set") - (b[0] === "Not set") || b[1] - a[1]); };
  const sumIn = k => all.reduce((s, i) => s + (amountIn(i, k, cur) || 0), 0);
  const withBoth = all.filter(i => profitOf(i) !== undefined), profit = withBoth.reduce((s, i) => s + profitOf(i), 0);
  const wish = lib[ui.col].filter(isWish), hit = wish.filter(reached).length;
  const tile = (k, v, sub, cls = "") => `<div class="st-tile ${cls}"><span class="st-tk">${esc(k)}</span><b>${esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
  const groupKey = { games: "platform", consoles: "manufacturer", movies: "format", books: "format" }[ui.col];
  const byValue = all.filter(i => amountIn(i, "value", cur) !== undefined).sort((a, b) => amountIn(b, "value", cur) - amountIn(a, "value", cur));
  const gains = withBoth.slice().sort((a, b) => profitOf(b) - profitOf(a));
  const years = count(i => (i.boughtOn || i.added || "").slice(0, 4)).filter(([y]) => /^\d{4}$/.test(y)).sort((a, b) => a[0].localeCompare(b[0]));
  const has = k => col.fields.some(f => f.k === k);
  const short = n => money(n, cur).replace(/[.,]00(?=\D*$)/, "");
  if (!all.length) { $("stats").innerHTML = `<p class="st-empty">Stats appear once ${esc(col.many || col.label.toLowerCase())} are in the collection.</p>`; return; }
  // The page is filled edge to edge with equal boxes: as many columns as fit, every row the same height (stretched to the
  // bottom of the window when there's room), and Value over time takes the cells that would be left over.
  const charts = () => [
    valueOverTime(all, cur),
    donut(label(ui.col, groupKey), count(i => i[groupKey])),
    has("region") ? donut("Region", count(i => i.region)) : "",
    has("condition") ? donut("Condition", count(i => i.condition)) : "",
    has("completeness") ? donut("Completeness", count(i => i.completeness)) : "",
    ui.col === "movies" ? donut("Type", count(i => i.kind)) : "",
    ui.col === "books" ? donut("Language", count(i => i.language)) : "",
    histogram("What you paid", all.map(i => amountIn(i, "price", cur)).filter(v => v !== undefined), short),
    histogram("What it's worth now", all.map(i => amountIn(i, "value", cur)).filter(v => v !== undefined), short),
    histogram("Profit per item", withBoth.map(profitOf), n => (n > 0 ? "+" : "") + short(n), true),
    scatter(all, cur),
    columns("Bought or added, by year", years),
    rankBars("Most valuable", byValue.slice(0, 10).map(i => [i.title, amountIn(i, "value", cur)]), m),
    rankBars("Biggest gains", gains.filter(i => profitOf(i) > 0).slice(0, 8).map(i => [i.title, profitOf(i)]), n => signed(n), true),
    rankBars("Biggest losses", gains.filter(i => profitOf(i) < 0).slice(-8).reverse().map(i => [i.title, profitOf(i)]), n => signed(n), true)].filter(Boolean);
  const main = $("main"), rem = parseFloat(getComputedStyle(document.documentElement).fontSize), pad = getComputedStyle(main), gap = .75 * rem;
  const wide = main.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight), cols = Math.max(1, Math.min(6, Math.floor((wide + gap) / (23 * rem + gap))));
  Box.span = 1; const list = charts(), first = list[0]?.includes("st-time") ? 1 : 0, rest = list.length - first;
  Box.span = first ? cols - rest % cols : 1; const rows = Math.ceil((rest + (first ? Box.span : 0)) / cols);
  const tiles = wide < 46 * rem ? 2 : 1, free = main.clientHeight - parseFloat(pad.paddingTop) * 2 - tiles * 6.75 * rem - (tiles + rows) * gap;
  const high = Math.max(20 * rem, Math.min(34 * rem, free / rows)), cell = (wide - (cols - 1) * gap) / cols;
  Box.w = (cell - 2.25 * rem) / 1.15; Box.ww = (cell * Box.span + (Box.span - 1) * gap - 2.25 * rem) / 1.15; Box.h = (high - 4.25 * rem) / 1.15;
  $("stats").style.cssText = `--st-cols:${cols};--st-row:${high.toFixed(1)}px;--st-span:${Box.span}`; Box.drawn = main.clientWidth + "x" + main.clientHeight;
  $("stats").innerHTML = `<div class="st-tiles">${tile(col.label, String(all.length), wish.length ? `${wish.length} on the wishlist${hit ? `, ${hit} at target` : ""}` : "")}${tile("Spent", m(sumIn("price")), `${all.filter(i => known(i.price)).length} with a price`)}${tile("Worth now", m(sumIn("value")), `${all.filter(i => known(i.value)).length} with a current value`)}${tile(profit >= 0 ? "Profit" : "Loss", (profit >= 0 ? "+" : "−") + m(Math.abs(profit)), `on ${withBoth.length} with both prices`, profit >= 0 ? "pos" : "neg")}</div>
    <div class="st-grid">${charts().join("")}</div>
    <div class="st-tip" id="st-tip" hidden></div>`;
}
// one tooltip for every chart: follows the pointer over anything with data-tip; the value-over-time chart also
// draws a crosshair at the hovered month
$("stats").addEventListener("pointermove", e => {
  const tip = $("st-tip"); if (!tip) return;
  const t = e.target.closest("[data-tip]"), svg = e.target.closest("svg"), cross = svg?.querySelector(".st-cross");
  if (cross) { if (t?.dataset.x) { cross.setAttribute("x1", t.dataset.x); cross.setAttribute("x2", t.dataset.x); cross.setAttribute("visibility", "visible"); } else cross.setAttribute("visibility", "hidden"); }
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip; tip.hidden = false;
  const box = $("stats").getBoundingClientRect(), x = e.clientX - box.left + $("stats").scrollLeft, y = e.clientY - box.top;
  tip.style.transform = `translate(${Math.min(x + 14, box.width - tip.offsetWidth - 8)}px, ${y + 16}px)`;
});
$("stats").addEventListener("pointerleave", () => { const tip = $("st-tip"); if (tip) tip.hidden = true; for (const c of document.querySelectorAll(".st-cross")) c.setAttribute("visibility", "hidden"); });

/* ---------- bulk edit: in the List view, tick items (shift-click ticks a run), then set region and edition on all
   of them at once. Undo puts back exactly what each item had. ---------- */
let bulkUndo = null, lastPick = -1;
function renderBulk() {
  const col = COLLECTIONS[ui.col], n = [...ui.picked].filter(id => items().some(i => i.id === id)).length;
  $("bulk").hidden = ui.view !== "list" || !n;
  if ($("bulk").hidden) return;
  $("bulk-n").textContent = `${n} ${n === 1 ? col.one : col.many || col.label.toLowerCase()} selected`;
  const reg = col.fields.find(f => f.k === "region");
  $("bulk-region-wrap").hidden = !reg;
  if (reg && $("bulk-region").dataset.col !== ui.col) {
    $("bulk-region").replaceChildren(h("option", { value: "\u0000keep", textContent: "Leave as it is" }), ...reg.options.map(o => h("option", { value: o, textContent: o || "None" })));
    $("bulk-region").dataset.col = ui.col;
  }
  const eds = new Set([...items().map(i => i.edition).filter(Boolean), ...(ui.col === "movies" ? EDITIONS : [])]);
  $("bulk-editions").replaceChildren(...[...eds].sort().map(e => h("option", { value: e })));
  $("bulk-apply").textContent = `Apply to ${n}`;
  $("bulk-undo").hidden = !bulkUndo;
  $("bulk-delete").textContent = $("bulk-delete").classList.contains("armed") ? `Click again to delete ${n}` : `Delete ${n}`;
  $("bulk-list-wrap").hidden = lib.lists.length < 2 || ui.shelf === "wish";
  const sig = lib.lists.map(l => l.id + l.name).join("|");
  if ($("bulk-list").dataset.sig !== sig) { $("bulk-list").replaceChildren(h("option", { value: "", textContent: "Leave where it is" }), ...lib.lists.map(l => h("option", { value: l.id, textContent: l.name }))); $("bulk-list").dataset.sig = sig; }
}
$("list").addEventListener("click", e => {
  const box = e.target.closest("input.pick-one, input.pick-all, td.pick, th.pick"); if (!box) return;
  e.stopPropagation();                                          // ticking never opens the panel
  const list = visible();
  if (box.matches(".pick-all, th.pick")) {
    const on = !list.every(i => ui.picked.has(i.id));
    for (const i of list) on ? ui.picked.add(i.id) : ui.picked.delete(i.id);
  } else {
    const id = box.closest("tr").dataset.id, at = list.findIndex(i => i.id === id), on = !ui.picked.has(id);
    const run = e.shiftKey && lastPick >= 0 ? list.slice(Math.min(at, lastPick), Math.max(at, lastPick) + 1) : [list[at]];
    for (const i of run) on ? ui.picked.add(i.id) : ui.picked.delete(i.id);
    lastPick = at;
  }
  bulkUndo = null; render();
}, true);
$("bulk-edition").addEventListener("input", () => { if ($("bulk-edition").value) $("bulk-edition-clear").checked = false; });
$("bulk-edition-clear").addEventListener("change", e => { if (e.target.checked) $("bulk-edition").value = ""; });
$("bulk-apply").addEventListener("click", async () => {
  const col = COLLECTIONS[ui.col], region = $("bulk-region-wrap").hidden ? "\u0000keep" : $("bulk-region").value;
  const edition = $("bulk-edition").value.trim(), clearEd = $("bulk-edition-clear").checked;
  const to = $("bulk-list-wrap").hidden ? "" : $("bulk-list").value;
  if (region === "\u0000keep" && !edition && !clearEd && !to) { toast("Choose what to change first", true); return; }
  const picked = items().filter(i => ui.picked.has(i.id));
  bulkUndo = picked.map(i => ({ i, region: i.region, edition: i.edition, list: i.list }));
  for (const i of picked) {
    if (region !== "\u0000keep") { if (region) i.region = region; else delete i.region; }
    if (edition) i.edition = edition; else if (clearEd) delete i.edition;
    if (to) putIn(i, to);
  }
  $("bulk-list").value = "";
  await persist(); render();
  const what = [region !== "\u0000keep" && (region ? `region ${region}` : "no region"), edition ? `edition “${edition}”` : clearEd && "no edition"].filter(Boolean).join(" and ");
  const n = `${picked.length} ${picked.length === 1 ? col.one : col.many || col.label.toLowerCase()}`;
  toast([what && `Set ${what} on ${n}`, to && `${what ? "moved them" : `Moved ${n}`} to ${listName(to)}`].filter(Boolean).join(" and "));
});
$("bulk-undo").addEventListener("click", async () => {
  if (!bulkUndo) return;
  for (const { i, region, edition, list } of bulkUndo) {
    if (list === undefined) delete i.list; else i.list = list;
    if (region === undefined) delete i.region; else i.region = region;
    if (edition === undefined) delete i.edition; else i.edition = edition;
  }
  bulkUndo = null; await persist(); render(); toast("Undone");
});
function endBulk() { ui.picked.clear(); bulkUndo = null; $("bulk-edition").value = ""; $("bulk-edition-clear").checked = false; $("bulk-delete").classList.remove("armed"); render(); }
$("bulk-done").addEventListener("click", endBulk);
// like Delete in the panel: the first click arms it, the second within 3 s deletes
$("bulk-delete").addEventListener("click", async () => {
  const b = $("bulk-delete"), gone = items().filter(i => ui.picked.has(i.id)); if (!gone.length) return;
  if (!b.classList.contains("armed")) { b.classList.add("armed"); renderBulk(); clearTimeout(b.t); b.t = setTimeout(() => { b.classList.remove("armed"); renderBulk(); }, 3000); return; }
  clearTimeout(b.t); const ids = new Set(gone.map(i => i.id)), col = COLLECTIONS[ui.col];
  lib[ui.col] = lib[ui.col].filter(i => !ids.has(i.id));
  if (ids.has(ui.sel)) closePanel();
  endBulk(); await persist();
  for (const i of gone) if (i.cover) { Store.delCover(i.cover).catch(() => {}); dropCopies(i.cover); }
  toast(`Deleted ${gone.length} ${gone.length === 1 ? col.one : col.many || col.label.toLowerCase()}`);
});

/* ---------- keeping current values current. With a PriceCharting API token (paid subscription, Settings → Prices)
   every item that came from a PriceCharting export (or was matched by barcode) is updated once a day, one request a
   second. Without one, a reminder says how old the values are and how to update them (export the collection from
   PriceCharting again and import it) once they're older than the interval set in Settings (30 days to start with);
   "Later" asks again after the same interval. Checked when the app starts and every hour while it's open. ---------- */
const PC_API = "https://www.pricecharting.com/api/product";
// which PriceCharting price fits the copy: sealed = new, complete = complete in box, otherwise loose
const pcPriceKey = i => /sealed/i.test(i.completeness || "") || i.condition === "Sealed" ? "new-price" : /complete in box/i.test(i.completeness || "") ? "cib-price" : "loose-price";
const PriceUpdates = (() => {
  let timer = 0, running = false;
  const tracked = () => ["games", "consoles"].flatMap(c => lib[c]).filter(i => i.pcId && i.valueAuto !== false);
  const oldest = () => tracked().map(i => i.valueOn).filter(Boolean).sort()[0];
  const daysSince = d => d ? Math.floor((Date.parse(today()) - Date.parse(d)) / 864e5) : Infinity;
  function remind(force) {
    if (ui.keys.pricecharting || ui.money.remind === false || !tracked().length) return;
    const every = Math.max(1, Number(ui.money.remindDays) || 30), on = oldest(), days = on ? daysSince(on) : null;
    if (!force && (days < every || daysSince(ui.money.remindedOn) < every)) return;
    $("remind-text").textContent = `Current values are from ${on}${days ? ` (${days} day${days === 1 ? "" : "s"} ago)` : " (today)"}. To update them, export your collection from PriceCharting again and import it here. Automatic updates need a PriceCharting API subscription (paid); its token goes in Settings → Prices.`;
    $("remind").hidden = false;
  }
  async function run(force) {
    const token = ui.keys.pricecharting; if (!token || running) return;
    if (!force && ui.money.autoOn === today()) return;
    running = true; let done = 0, failed = 0, firstErr = "";
    const list = tracked();
    for (const i of list) {
      try {
        const r = JSON.parse(await Store.fetchText(`${PC_API}?t=${encodeURIComponent(token)}&id=${encodeURIComponent(i.pcId)}`));
        if (r.status && r.status !== "success") throw new Error(r["error-message"] || r.status);
        const cents = Number(r[pcPriceKey(i)]);
        if (cents > 0) { i.value = cents / 100; i.valueCur = "USD"; i.valueAuto = true; i.valueOn = today(); done++; }
      } catch (e) { failed++; firstErr ||= String(e.message || e); if (/401|403|invalid|token/i.test(firstErr)) break; }
      $("where").textContent = `Updating current values… ${done + failed} of ${list.length}`;
      await new Promise(r => setTimeout(r, 1100));
    }
    running = false;
    if (done) { ui.money.autoOn = today(); keepUi(); await persist(); render(); announceTargets(); }
    try { $("where").textContent = "Saved in " + await Store.where(); } catch (e) {}
    if (done || failed) toast([done && `Current values updated for ${done}`, failed && `${failed} couldn't be updated (${firstErr})`].filter(Boolean).join(" · "), !done);
  }
  return {
    run, remind,
    start() {
      clearInterval(timer);
      timer = setInterval(() => { remind(); run(); }, 60 * 60 * 1000);
      remind(); run();
    },
  };
})();
$("remind-import").addEventListener("click", () => { $("remind").hidden = true; ui.money.remindedOn = today(); keepUi(); $("csv-import").click(); });
$("remind-later").addEventListener("click", () => { $("remind").hidden = true; ui.money.remindedOn = today(); keepUi(); });
$("remind-off").addEventListener("click", () => { $("remind").hidden = true; ui.money.remind = false; keepUi(); toast("No more reminders. Turn them back on in Settings → Prices."); });

/* ---------- barcodes: type it, scan it with a barcode scanner (it types like a keyboard and presses Enter) or with
   the camera, then look it up. Books use their ISBN; everything else asks the barcode services switched on in
   Settings → Barcode lookup, in order, until one knows the code. ---------- */
const isIsbn = c => /^(97[89])\d{10}$/.test(c) || /^\d{9}[\dX]$/i.test(c);
const KNOWN_PLATFORMS = [...PLATFORMS].sort((a, b) => b.length - a.length);
function guessPlatform(title) {         // "Kingdom Hearts III - PlayStation 4 (PS4)" → title + platform
  const ps = { ps5: "PlayStation 5", ps4: "PlayStation 4", ps3: "PlayStation 3", ps2: "PlayStation 2", "nintendo switch": "Nintendo Switch", "xbox series x": "Xbox Series X|S" };
  let t = String(title || ""), platform = "";
  for (const p of KNOWN_PLATFORMS) if (t.toLowerCase().includes(p.toLowerCase())) { platform = p; break; }
  if (!platform) for (const [k, v] of Object.entries(ps)) if (new RegExp(`\\b${k}\\b`, "i").test(t)) { platform = v; break; }
  if (platform) t = t.replace(new RegExp(`\\s*[-–:(\\[]?\\s*(${platform.replace(/[|]/g, "\\|")}|${Object.keys(ps).join("|")})\\s*[)\\]]?`, "ig"), " ");
  return { title: t.replace(/\s+/g, " ").replace(/[\s\-–:,]+$/, "").trim(), platform, raw: String(title || "").replace(/\s+/g, " ").trim() };
}
const BARCODE_SOURCES = [
  { id: "openlibrary", name: "Open Library", books: true, async find(code) {
      const r = await getJSON(`https://openlibrary.org/search.json?isbn=${code}&fields=title,author_name,first_publish_year,number_of_pages_median,publisher,cover_i&limit=1`);
      const d = r.docs?.[0]; if (!d) return null;
      return { title: d.title, fields: { author: (d.author_name || []).join(", "), pages: d.number_of_pages_median, isbn: code },
        thumb: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-S.jpg` : "", image: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : "" };
    } },
  { id: "googlebooks", name: "Google Books", books: true, async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://www.googleapis.com/books/v1/volumes?q=isbn:${code}&maxResults=1${ui.keys.googlebooks ? "&key=" + encodeURIComponent(ui.keys.googlebooks) : ""}`));
      const v = r.items?.[0]?.volumeInfo; if (!v) return null;
      return { title: [v.title, v.subtitle].filter(Boolean).join(": "), fields: { author: (v.authors || []).join(", "), pages: v.pageCount, isbn: code, language: v.language }, thumb: v.imageLinks?.smallThumbnail?.replace(/^http:/, "https:") || "" };
    } },
  { id: "pricecharting", name: "PriceCharting", needs: "pricecharting", async find(code) {
      const r = JSON.parse(await Store.fetchText(`${PC_API}?t=${encodeURIComponent(ui.keys.pricecharting)}&upc=${code}`));
      if (r.status !== "success" || !r["product-name"]) return null;
      const { platform, region } = platformFrom(r["console-name"]), [title, edition] = splitEdition(r["product-name"]);
      const item = { platform, region, edition, barcode: code, pcId: String(r.id), valueAuto: true, valueCur: "USD", valueOn: today() };
      const cents = Number(r["cib-price"] || r["loose-price"]); if (cents > 0) item.value = cents / 100;
      return { title, fields: item, detail: [r["console-name"], cents > 0 && `about US$${(cents / 100).toFixed(2)} complete`].filter(Boolean).join(" · ") };
    } },
  { id: "upcitemdb", name: "UPCitemdb", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`));
      const it = r.items?.[0]; if (!it) return null;
      const g = guessPlatform(it.title);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: it.brand }, thumb: it.images?.[0] || "", detail: it.brand || "" };
    } },
  { id: "upcdatabase", name: "UPC Database", needs: "upcdatabase", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://api.upcdatabase.org/product/${code}?apikey=${encodeURIComponent(ui.keys.upcdatabase)}`));
      const t = r.title || r.description; if (!r.success && !t) return null; if (!t) return null;
      const g = guessPlatform(t);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: r.brand }, detail: r.brand || "" };
    } },
  { id: "goupc", name: "Go-UPC", needs: "goupc", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://go-upc.com/api/v1/code/${code}?key=${encodeURIComponent(ui.keys.goupc)}`));
      const pr = r.product; if (!pr?.name) return null;
      const g = guessPlatform(pr.name);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: pr.brand }, thumb: pr.imageUrl || "", detail: [pr.brand, pr.category].filter(Boolean).join(" · ") };
    } },
  { id: "barcodelookup", name: "Barcode Lookup", needs: "barcodelookup", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://api.barcodelookup.com/v3/products?barcode=${code}&key=${encodeURIComponent(ui.keys.barcodelookup)}`));
      const pr = r.products?.[0]; if (!pr?.title) return null;
      const g = guessPlatform(pr.title);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: pr.brand }, thumb: pr.images?.[0] || "", detail: [pr.brand, pr.category].filter(Boolean).join(" · ") };
    } },
];
async function lookupBarcode(code) {
  code = String(code || "").replace(/[^0-9Xx]/g, "").toUpperCase();
  if (code.length < 8) { $("lookup-note").textContent = "That doesn't look like a barcode: UPC and EAN codes have 8 to 13 digits."; return; }
  const item = current(); if (!item) return;
  const books = ui.col === "books" || isIsbn(code);
  if (ui.col === "books") item.isbn = code; else item.barcode = code;
  refreshPanel(item); if (!ui.isNew) persist();
  const sources = BARCODE_SOURCES.filter(s => !!s.books === books && ui.sources[s.id] !== false && (!s.needs || ui.keys[s.needs]));
  $("lookup-results").replaceChildren(); const tried = [];
  for (const s of sources) {
    $("lookup-note").textContent = `Looking up ${code} on ${s.name}…`;
    try {
      const r = await s.find(code); tried.push(s.name);
      if (r) {
        r.image = r.image && /^https:\/\/covers\.openlibrary\.org\//.test(r.image) ? r.image : undefined;   // only covers the app may download
        if (ui.col !== "games" && r.raw) r.title = r.raw;                  // a console's name includes its platform
        for (const k of Object.keys(r.fields)) if (r.fields[k] == null || r.fields[k] === "") delete r.fields[k];
        $("lookup-note").textContent = `Found on ${s.name}. Pick it to fill the empty fields, or use Look up online for more details.`;
        const b = h("button", { type: "button" }, h("span", { className: "th" }), h("span", {}, h("b", { textContent: r.title }), h("small", { textContent: [s.name, r.detail].filter(Boolean).join(" · ") })));
        if (r.thumb) b.querySelector(".th").style.backgroundImage = `url("${r.thumb}")`;
        b.addEventListener("click", () => applyLookup(r));
        $("lookup-results").replaceChildren(b);
        return;
      }
    } catch (e) { tried.push(`${s.name} (${String(e.message || e).slice(0, 80)})`); }
  }
  const off = BARCODE_SOURCES.filter(s => !!s.books === books && s.needs && !ui.keys[s.needs]).map(s => s.name);
  $("lookup-note").textContent = `${code} wasn't found on ${tried.join(", ") || "any service"}.` + (off.length ? ` More services can be added in Settings → Barcode lookup (${off.join(", ")}: these need a key).` : "");
}
// the scan window: a field that a barcode scanner types into, and the camera
const scanDlg = $("scan");
let camReader = null;
function stopCamera() { try { camReader?.reset(); } catch (e) {} camReader = null; $("scan-video").hidden = true; $("scan-cam").textContent = "Use the camera"; }
$("scan-btn").addEventListener("click", () => { $("scan-code").value = ""; $("scan-note").textContent = ""; scanDlg.showModal(); $("scan-code").focus(); });
scanDlg.addEventListener("close", stopCamera);
$("scan-form").addEventListener("submit", e => { e.preventDefault(); const c = $("scan-code").value.trim(); if (!c) return; scanDlg.close(); lookupBarcode(c); });
function loadZXing() {
  return window.ZXing ? Promise.resolve() : new Promise((ok, no) => document.head.appendChild(h("script", { src: "vendor/zxing.min.js", onload: ok, onerror: () => no(new Error("the scanner library didn't load")) })));
}
$("scan-cam").addEventListener("click", async () => {
  if (camReader) return stopCamera();
  $("scan-note").textContent = "Starting the camera…";
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("this system doesn't let the app use a camera");
    await loadZXing();
    camReader = new ZXing.BrowserMultiFormatReader();
    $("scan-video").hidden = false; $("scan-cam").textContent = "Stop the camera";
    $("scan-note").textContent = "Hold the barcode up to the camera, flat and well lit.";
    await camReader.decodeFromVideoDevice(undefined, $("scan-video"), res => {
      if (!res) return;
      const c = res.getText(); stopCamera(); scanDlg.close(); lookupBarcode(c);
    });
  } catch (e) { stopCamera(); $("scan-note").textContent = "The camera didn't start: " + (e.message || e) + ". A barcode scanner, or typing the digits, works too."; }
});

/* ---------- search the stores by title: opens the browser on eBay (sold listings or for sale), Amazon or
   PriceCharting, searching the title plus what tells copies apart (platform, maker, format or author). The store
   follows the currency in Settings: euro → .de, yen → amazon.co.jp, otherwise .com. ---------- */
function searchWords(item) {
  const extra = { games: item.platform, consoles: item.manufacturer && !String(item.title).toLowerCase().includes(String(item.manufacturer).toLowerCase()) ? item.manufacturer : "",
    movies: item.format, books: item.author }[ui.col];
  return [item.title, item.edition, extra && extra !== "Unknown" ? extra : ""].filter(Boolean).join(" ");
}
$("search-on").addEventListener("click", async e => {
  const b = e.target.closest("[data-site]"), item = current(); if (!b || !item) return;
  if (!(item.title || "").trim()) { $("lookup-note").textContent = "Type a title first."; return; }
  const cur = ui.money.cur, base = b.dataset.site;
  const site = base === "pricecharting" ? base : base === "amazon" ? (cur === "EUR" ? "amazon-de" : cur === "JPY" ? "amazon-jp" : "amazon-com") : `${base}-${cur === "EUR" ? "de" : "com"}`;
  const q = searchWords(item);
  b.disabled = true; setTimeout(() => { b.disabled = false; }, 2500);      // one click, one tab
  if (T) { try { await T.core.invoke("open_search", { site, query: q }); toast(`Opened ${b.textContent} in your browser`); } catch (err) { toast("Couldn't open the browser: " + err, true); } }
  else {
    const enc = encodeURIComponent(q).replace(/%20/g, "+"), urls = { "ebay-sold-de": `https://www.ebay.de/sch/i.html?_nkw=${enc}&LH_Sold=1&LH_Complete=1`, "ebay-sold-com": `https://www.ebay.com/sch/i.html?_nkw=${enc}&LH_Sold=1&LH_Complete=1`,
      "ebay-de": `https://www.ebay.de/sch/i.html?_nkw=${enc}`, "ebay-com": `https://www.ebay.com/sch/i.html?_nkw=${enc}`, "amazon-de": `https://www.amazon.de/s?k=${enc}`,
      "amazon-com": `https://www.amazon.com/s?k=${enc}`, "amazon-jp": `https://www.amazon.co.jp/s?k=${enc}`, pricecharting: `https://www.pricecharting.com/search-products?q=${enc}&type=prices` };
    window.open(urls[site], "_blank", "noopener");
  }
});

/* ---------- online lookup: Open Library for books, Wikidata for games, consoles, movies and series. Search by the
   title typed in; pick a result to fill the empty fields (your own entries are never overwritten) and, when the item
   has no cover yet, the picture. ---------- */
const WD = "https://www.wikidata.org/w/api.php?origin=*&format=json&";
const WD_TYPES = {
  games: ["Q7889"],
  consoles: ["Q8076", "Q941818", "Q1137264"],
  movies: ["Q11424", "Q5398426", "Q1259759", "Q506240", "Q202866", "Q24862", "Q63952888", "Q581714", "Q117467246", "Q24856"],
};
const SERIES = new Set(["Q5398426", "Q1259759", "Q63952888", "Q581714", "Q117467246"]);
const commons = (file, w) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`;
async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`); return r.json(); }
async function lookupBooks(q) {
  const d = await getJSON(`https://openlibrary.org/search.json?limit=8&fields=title,author_name,first_publish_year,isbn,number_of_pages_median,cover_i,series&q=${encodeURIComponent(q)}`);
  return (d.docs || []).map(b => ({
    title: b.title, detail: [b.author_name?.slice(0, 2).join(", "), b.first_publish_year].filter(Boolean).join(" · "),
    thumb: b.cover_i && `https://covers.openlibrary.org/b/id/${b.cover_i}-S.jpg`, image: b.cover_i && `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`,
    fields: { author: b.author_name?.slice(0, 3).join(", "), pages: b.number_of_pages_median, isbn: (b.isbn || []).find(i => i.length === 13) || b.isbn?.[0], series: b.series?.[0] },
  }));
}
async function lookupWikidata(q, colKey) {
  const s = await getJSON(WD + `action=wbsearchentities&language=en&uselang=en&type=item&limit=25&search=${encodeURIComponent(q)}`);
  const ids = (s.search || []).map(x => x.id); if (!ids.length) return [];
  const e = await getJSON(WD + `action=wbgetentities&props=labels|descriptions|claims&languages=en&ids=${ids.join("|")}`);
  const val = (en, p) => (en.claims?.[p] || []).map(c => c.mainsnak?.datavalue?.value).filter(Boolean);
  const types = new Set(WD_TYPES[colKey]);
  // Wikidata files things under many specific types ("home video game console", "anime television series"…), so a
  // matching description counts too
  const desc = { games: /video game/i, consoles: /console/i, movies: /\bfilm\b|movie|television series|tv series|miniseries|anime/i }[colKey];
  const hits = ids.map(id => e.entities[id]).filter(en => en && (val(en, "P31").some(v => types.has(v.id)) || desc.test(en.descriptions?.en?.value || ""))).slice(0, 8);
  const refs = new Set(); for (const en of hits) for (const p of ["P400", "P178", "P57", "P272", "P176"]) for (const v of val(en, p)) refs.add(v.id);
  const names = new Map();
  if (refs.size) { const l = await getJSON(WD + `action=wbgetentities&props=labels&languages=en&ids=${[...refs].slice(0, 50).join("|")}`); for (const [id, en] of Object.entries(l.entities || {})) names.set(id, en.labels?.en?.value); }
  const nm = (en, p, n = 3) => val(en, p).map(v => names.get(v.id)).filter(Boolean).slice(0, n);
  return hits.map(en => {
    const year = val(en, "P577").map(v => v.time?.slice(1, 5)).filter(Boolean).sort()[0], img = val(en, "P3383")[0] || val(en, "P18")[0];   // film poster, else the main image
    const series = val(en, "P31").some(v => SERIES.has(v.id));
    const r = { title: en.labels?.en?.value || q, thumb: img && commons(img, 120), image: img && commons(img, 900), fields: {} };
    if (colKey === "games") { const pl = nm(en, "P400", 4); r.detail = [pl.join(", "), nm(en, "P178", 1)[0], year].filter(Boolean).join(" · "); if (pl.length === 1) r.fields.platform = pl[0]; }
    if (colKey === "consoles") { const mk = nm(en, "P176", 1)[0]; r.detail = [mk, year].filter(Boolean).join(" · "); r.fields.manufacturer = mk; }
    if (colKey === "movies") {
      const dir = nm(en, "P57", 2).join(", "); r.detail = [series ? "Series" : "Movie", year, dir].filter(Boolean).join(" · ");
      Object.assign(r.fields, { kind: series ? "TV series" : "Movie", year: year && Number(year), director: dir || undefined, studio: nm(en, "P272", 1)[0] });
    }
    if (!r.detail) r.detail = en.descriptions?.en?.value || "";
    return r;
  });
}
function refreshPanel(item) {
  const col = COLLECTIONS[ui.col];
  $("fields").replaceChildren(...panelFields(item));
  $("got-it").hidden = !item.wish || ui.isNew;
  $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
  $("photo-clear").hidden = !item.cover;
  $("panel-title").textContent = item.title || (ui.isNew ? `New ${col.one}` : "Untitled");
}
async function applyLookup(r) {
  const item = current(); if (!item) return;
  const col = COLLECTIONS[ui.col]; let filled = 0;
  item.title = r.title; delete item.example;
  for (const [k, v] of Object.entries(r.fields)) if (v != null && v !== "" && (item[k] == null || item[k] === "") && col.fields.some(f => f.k === k)) { item[k] = v; filled++; }
  $("lookup-results").replaceChildren(); $("lookup-note").textContent = "";
  let coverNote = "";
  if (r.image && (!item.cover || hasPoster(item))) {
    $("lookup-note").textContent = "Getting the cover…";
    try {
      await setCover(item, await shrink(new Blob([await Store.fetchImage(r.image)]))); coverNote = " and the cover";
    } catch (e) { coverNote = " (couldn't get the cover: " + e + ")"; await redrawPoster(item); }
    $("lookup-note").textContent = "";
  } else if (r.image) coverNote = " (kept your own cover)";
  else await redrawPoster(item);
  refreshPanel(item);
  if (!ui.isNew) { await persist(); render(); }
  toast(`Filled ${filled} field${filled === 1 ? "" : "s"}${coverNote}`);
}
$("lookup-btn").addEventListener("click", async () => {
  const item = current(), q = (item?.title || "").trim();
  if (!q) { $("lookup-note").textContent = "Type a title first, then look it up."; $("form").elements.title.focus(); return; }
  const btn = $("lookup-btn"); btn.disabled = true; $("lookup-note").textContent = "Searching…"; $("lookup-results").replaceChildren();
  try {
    const res = ui.col === "books" ? await lookupBooks(q) : await lookupWikidata(q, ui.col);
    $("lookup-note").textContent = res.length ? `${res.length} found on ${ui.col === "books" ? "Open Library" : "Wikidata"}; pick one to fill the empty fields` : `Nothing found for “${q}”. Try a shorter title.`;
    $("lookup-results").replaceChildren(...res.map(r => {
      const b = h("button", { type: "button" }, h("span", { className: "th" }), h("span", {}, h("b", { textContent: r.title }), h("small", { textContent: r.detail || "" })));
      if (r.thumb) b.querySelector(".th").style.backgroundImage = `url("${r.thumb}")`;
      b.addEventListener("click", () => applyLookup(r));
      return b;
    }));
  } catch (e) { $("lookup-note").textContent = "The lookup didn't work (offline?): " + e.message; }
  finally { btn.disabled = false; }
});

// The toolbar wraps in narrow windows: keep --bar-h (the side panel's top) equal to its real height
{ const bar = document.querySelector(".bar"), root = document.documentElement;
  const fit = () => root.style.setProperty("--bar-h", bar.offsetHeight + "px");
  if (bar && "ResizeObserver" in window) { new ResizeObserver(fit).observe(bar, { box: "border-box" }); new MutationObserver(fit).observe(root, { attributes: true, attributeFilter: ["data-theme"] }); fit(); } }
