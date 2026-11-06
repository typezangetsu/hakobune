/* Memory Archive: one app, two collections (Games, Books). All saving goes through Store: in the desktop app that is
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
const today = () => new Date().toISOString().slice(0, 10);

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
      { k: "boughtFrom", label: "Bought from" },
      { k: "boughtOn", label: "Bought on", type: "date" },
      { k: "price", label: "Price", type: "number" },
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "platform", "edition", "region", "condition", "completeness", "price"],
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
      { k: "boughtFrom", label: "Bought from" },
      { k: "boughtOn", label: "Bought on", type: "date" },
      { k: "price", label: "Price", type: "number" },
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "author", "series", "format", "language", "condition", "price"],
  },
};
const label = (col, k) => (COLLECTIONS[col].fields.find(f => f.k === k) || { label: k === "added" ? "Recently added" : k }).label;
const NUMERIC = new Set(["price", "pages"]);

/* ---------- Store ---------- */
const T = window.__TAURI__;
const Store = T ? {
  where: () => T.core.invoke("info"),
  load: async () => { const t = await T.core.invoke("load"); return t ? JSON.parse(t) : null; },
  save: lib => T.core.invoke("save", { text: JSON.stringify(lib, null, 1) }),
  putCover: (name, bytes) => T.core.invoke("put_cover", bytes, { headers: { name } }),
  getCover: name => T.core.invoke("get_cover", { name }),           // → ArrayBuffer
  delCover: name => T.core.invoke("del_cover", { name }),
} : {
  where: async () => "this browser (development)",
  load: async () => { try { return JSON.parse(localStorage.getItem("ma-library") || "null"); } catch (e) { return null; } },
  save: async lib => localStorage.setItem("ma-library", JSON.stringify(lib)),
  putCover: async (name, bytes) => localStorage.setItem("ma-cover-" + name, await toDataURL(new Blob([bytes]))),
  getCover: async name => { const d = localStorage.getItem("ma-cover-" + name); return d ? (await fetch(d)).arrayBuffer() : null; },
  delCover: async name => localStorage.removeItem("ma-cover-" + name),
};
const toDataURL = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });

/* ---------- state ---------- */
let lib = { version: 1, games: [], books: [] };
const pref = (() => { try { return JSON.parse(localStorage.getItem("ma-ui") || "{}"); } catch (e) { return {}; } })();
const ui = { col: pref.col || "games", view: pref.view || "grid", sort: pref.sort || { games: "title", books: "title" }, dir: pref.dir || {},
             q: "", sel: null, isNew: false, draft: null };
const keepUi = () => { try { localStorage.setItem("ma-ui", JSON.stringify({ col: ui.col, view: ui.view, sort: ui.sort, dir: ui.dir })); } catch (e) {} };
const items = () => lib[ui.col];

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

/* ---------- covers: one blob URL per file, made once ---------- */
const urls = new Map();
async function coverURL(name) {
  if (!name) return null;
  if (urls.has(name)) return urls.get(name);
  try {
    const buf = await Store.getCover(name);
    if (!buf) return null;
    const url = URL.createObjectURL(new Blob([buf]));
    urls.set(name, url); return url;
  } catch (e) { return null; }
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
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .86));
  return new Uint8Array(await blob.arrayBuffer());
}

/* ---------- list of what's shown ---------- */
function visible() {
  const q = ui.q.trim().toLowerCase(), col = COLLECTIONS[ui.col];
  let out = items().filter(i => !q || col.fields.some(f => String(i[f.k] ?? "").toLowerCase().includes(q)));
  const k = ui.sort[ui.col] || "title", dir = ui.dir[ui.col] || (k === "added" ? -1 : 1);
  out.sort((a, b) => {
    const x = a[k], y = b[k];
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
  for (const b of document.querySelectorAll(".tabs button")) b.setAttribute("aria-selected", String(b.dataset.col === ui.col));
  for (const b of document.querySelectorAll(".seg button")) b.setAttribute("aria-checked", String(b.dataset.view === ui.view));
  $("n-games").textContent = lib.games.length || ""; $("n-books").textContent = lib.books.length || "";
  $("q").placeholder = "Search " + col.label.toLowerCase();

  const sortKeys = ["title", ...col.columns.filter(k => k !== "title"), "added"];
  $("sort").replaceChildren(...sortKeys.map(k => h("option", { value: k, textContent: label(ui.col, k), selected: (ui.sort[ui.col] || "title") === k })));

  const empty = !items().length, none = !empty && !list.length;
  $("empty").hidden = !(empty || none);
  $("empty-title").textContent = empty ? `No ${col.label.toLowerCase()} yet` : "Nothing matches";
  $("empty-text").textContent = empty ? `Add your first ${col.one}: a title is enough, the rest can wait.` : `No ${col.label.toLowerCase()} match “${ui.q}”.`;
  $("empty-add").textContent = empty ? `Add a ${col.one}` : "Clear search"; $("empty-add").dataset.act = empty ? "add" : "clear";

  const grid = ui.view === "grid";
  $("grid").hidden = !grid || !list.length; $("list").hidden = grid || !list.length;
  if (grid) {
    $("grid").replaceChildren(...list.map(i => h("button", { type: "button", className: "card", dataset: { id: i.id } },
      coverEl(i), h("span", { className: "t", textContent: i.title || "Untitled" }), h("span", { className: "s", textContent: col.sub(i) || "" }))));
  } else {
    const k = ui.sort[ui.col] || "title", dir = ui.dir[ui.col] || 1;
    $("list-head").replaceChildren(h("th", { className: "thumb" }), ...col.columns.map(c => h("th", {
      textContent: label(ui.col, c), className: NUMERIC.has(c) ? "num" : "", dataset: { k: c },
      ariaSort: c === k ? (dir > 0 ? "ascending" : "descending") : "none" })));
    $("list-body").replaceChildren(...list.map(i => h("tr", { dataset: { id: i.id }, tabIndex: 0 },
      h("td", { className: "thumb" }, coverEl(i)),
      ...col.columns.map(c => h("td", { className: NUMERIC.has(c) ? "num" : "", textContent: c === "price" && i.price != null && i.price !== "" ? Number(i.price).toFixed(2) : (i[c] ?? ""), title: i[c] ?? "" })))));
  }
  markCurrent();
  const total = items().length, spent = items().reduce((s, i) => s + (Number(i.price) || 0), 0);
  $("count").textContent = total ? `${total} ${total === 1 ? col.one : col.label.toLowerCase()}` + (spent ? ` · ${spent.toFixed(2)} spent` : "") : "";
}
function markCurrent() {
  for (const e of document.querySelectorAll("[data-id]")) e.setAttribute("aria-current", String(e.dataset.id === ui.sel));
}

/* ---------- side panel ---------- */
function fieldEl(f, item) {
  const v = item[f.k] ?? "";
  let input;
  if (f.options) input = h("select", { name: f.k }, ...f.options.map(o => h("option", { value: o, textContent: o || "—", selected: o === v })));
  else if (f.type === "textarea") input = h("textarea", { name: f.k, value: v, rows: 4 });
  else input = h("input", { name: f.k, value: v, type: f.type || "text", step: f.k === "price" ? "0.01" : undefined, min: f.type === "number" ? "0" : undefined });
  if (f.list) input.setAttribute("list", f.list);
  if (f.k === "title") input.placeholder = "Required";
  return h("label", { className: "field" + (f.wide ? " wide" : "") }, h("span", { textContent: f.label }), input);
}

function openPanel(id, isNew) {
  const col = COLLECTIONS[ui.col];
  ui.sel = isNew ? null : id; ui.isNew = !!isNew;
  ui.draft = isNew ? { id: uid(), title: "", added: today() } : null;
  const item = isNew ? ui.draft : items().find(i => i.id === id);
  if (!item) return closePanel();
  $("panel-title").textContent = isNew ? `New ${col.one}` : item.title || "Untitled";
  $("fields").replaceChildren(...col.fields.map(f => fieldEl(f, item)));
  $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
  $("photo-clear").hidden = !item.cover;
  $("delete").hidden = isNew; $("delete").classList.remove("armed"); $("delete").textContent = "Delete";
  $("create").hidden = !isNew; $("create").textContent = `Add ${col.one}`;
  $("saved").textContent = "";
  const p = $("panel"); p.inert = false; p.classList.add("open");
  render();
  if (isNew) setTimeout(() => $("form").elements.title.focus(), 60);
  else document.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function closePanel() {
  const back = ui.sel;
  ui.sel = null; ui.isNew = false; ui.draft = null;
  const p = $("panel"); p.classList.remove("open"); p.inert = true;
  render();
  if (back) document.querySelector(`[data-id="${CSS.escape(back)}"]`)?.focus({ preventScroll: true });
}
const current = () => ui.isNew ? ui.draft : items().find(i => i.id === ui.sel);

function readField(f, el) {
  const raw = el.value.trim();
  if (raw === "") return undefined;
  return f.type === "number" ? Number(raw) : raw;
}

let editTimer = 0;
$("form").addEventListener("input", e => {
  const f = COLLECTIONS[ui.col].fields.find(x => x.k === e.target.name), item = current();
  if (!f || !item) return;
  const v = readField(f, e.target);
  if (v === undefined) delete item[f.k]; else item[f.k] = v;
  e.target.closest(".field").classList.toggle("invalid", f.required && !v);
  if (f.k === "title") $("panel-title").textContent = v || (ui.isNew ? `New ${COLLECTIONS[ui.col].one}` : "Untitled");
  if (ui.isNew) return;                      // a new item is kept only once it's added
  if (!item.title) { $("saved").textContent = "A title is needed"; return; }
  $("saved").textContent = "Saving…";
  clearTimeout(editTimer);
  editTimer = setTimeout(() => { persist(); render(); }, 350);
});

$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (!ui.isNew) return;
  const item = ui.draft;
  if (!item.title) { const t = $("form").elements.title; t.closest(".field").classList.add("invalid"); t.focus(); return; }
  items().push(item);
  persist(); toast(`Added ${item.title}`);
  ui.isNew = false; openPanel(item.id);
});

$("photo").addEventListener("change", async e => {
  const file = e.target.files[0], item = current(); e.target.value = "";
  if (!file || !item) return;
  try {
    const bytes = await shrink(file), name = item.id + ".jpg";
    await Store.putCover(name, bytes);
    if (urls.has(name)) { URL.revokeObjectURL(urls.get(name)); urls.delete(name); }
    item.cover = name; $("photo-clear").hidden = false;
    $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
    if (!ui.isNew) { await persist(); render(); }
  } catch (err) { toast("Couldn't use that picture: " + err, true); }
});
$("photo-clear").addEventListener("click", async () => {
  const item = current(); if (!item || !item.cover) return;
  const name = item.cover; delete item.cover; $("photo-clear").hidden = true;
  $("cover-preview").replaceWith(Object.assign(coverEl(item), { id: "cover-preview", className: "cover big" }));
  if (!ui.isNew) { await persist(); render(); await Store.delCover(name).catch(() => {}); }
});

// Delete asks twice by itself (the button turns red for 3 s) instead of a dialog
$("delete").addEventListener("click", async () => {
  const b = $("delete"), item = current(); if (!item) return;
  if (!b.classList.contains("armed")) {
    b.classList.add("armed"); b.textContent = "Click again to delete";
    clearTimeout(b.t); b.t = setTimeout(() => { b.classList.remove("armed"); b.textContent = "Delete"; }, 3000); return;
  }
  lib[ui.col] = items().filter(i => i.id !== item.id);
  closePanel(); await persist();
  if (item.cover) Store.delCover(item.cover).catch(() => {});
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
  ui.col = b.dataset.col; $("q").value = ui.q = ""; keepUi(); render(); $("main").scrollTop = 0;
});
for (const b of document.querySelectorAll(".seg button")) b.addEventListener("click", () => { ui.view = b.dataset.view; keepUi(); render(); });
$("q").addEventListener("input", e => { ui.q = e.target.value; render(); });
$("sort").addEventListener("change", e => { ui.sort[ui.col] = e.target.value; delete ui.dir[ui.col]; keepUi(); render(); });
$("list-head").addEventListener("click", e => {
  const k = e.target.closest("th")?.dataset.k; if (!k) return;
  ui.dir[ui.col] = ui.sort[ui.col] === k ? -(ui.dir[ui.col] || 1) : 1; ui.sort[ui.col] = k; keepUi(); render();
});
$("main").addEventListener("click", e => { const t = e.target.closest("[data-id]"); if (t) openPanel(t.dataset.id); });
$("list-body").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset.id) openPanel(e.target.dataset.id); });

const typing = el => el && (el.matches("input, textarea, select") || el.isContentEditable);
document.addEventListener("keydown", e => {
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === "Escape") {
    if (ui.sel || ui.isNew) { e.preventDefault(); closePanel(); }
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

/* ---------- start ---------- */
(async () => {
  $("platforms").replaceChildren(...PLATFORMS.map(p => h("option", { value: p })));
  try {
    const saved = await Store.load();
    if (saved && typeof saved === "object") lib = { version: 1, games: [], books: [], ...saved };
  } catch (e) { toast("Couldn't read the library: " + e, true); }
  try { $("where").textContent = "Saved in " + await Store.where(); } catch (e) {}
  if (!COLLECTIONS[ui.col]) ui.col = "games";
  render();
})();
