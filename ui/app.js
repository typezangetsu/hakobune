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
const ui = { col: pref.col || "games", view: pref.view || "wall", sort: pref.sort || { games: "title", books: "title" }, dir: pref.dir || {},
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

  const grid = ui.view === "grid", wall = ui.view === "wall";
  document.body.classList.add("view-" + ui.view);
  $("grid").hidden = !grid || !list.length; $("list").hidden = ui.view !== "list" || !list.length; $("wall").hidden = !wall || !list.length;
  if (wall) Wall.set(list);
  else if (grid) {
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

/* ---------- Wall ----------
   The collection laid out on an endless honeycomb (odd rows shifted half a cover), wrapped in both directions, so it can
   be dragged or scrolled any way forever. Only the covers in view exist as elements (a small pool, reused every frame).
   Covers are full size in the middle and shrink and fade toward the edges, like the Apple Watch home screen. A drag
   follows the pointer 1:1 from where it was grabbed; letting go keeps the speed and slows down like a scroll view;
   pressing during the glide only stops it. Reduced motion: no shrinking, no glide. */
const Wall = (() => {
  const root = $("wall"), label = $("wall-label");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const TW = 150, GAP = 24, DECEL = 0.998;            // tile width (px), gap, scroll-view deceleration per ms
  let list = [], ratio = 3 / 4, th = 200, px = 174, py = 224, C = 1, R = 1;
  let vw = 0, vh = 0, cam = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, target = null, raf = 0, last = 0;
  let pool = [], drag = null, hoverEl = null, centerEl = null, pressEl = null, placed = false, key = "";
  const mod = (a, n) => ((a % n) + n) % n;

  function geometry() {
    ratio = ui.col === "books" ? 2 / 3 : 3 / 4; th = Math.round(TW / ratio); px = TW + GAP; py = th + GAP;
    const n = Math.max(1, list.length);
    // as square as the window: columns ≈ √(n · (screen width / screen height) · (row pitch / column pitch))
    C = Math.max(1, Math.round(Math.sqrt(n * ((vw || 1200) / (vh || 700)) * (py / px))));
    R = Math.max(1, Math.ceil(n / C));
  }
  const cell = k => ({ x: (k % C) * px + (Math.floor(k / C) % 2 ? px / 2 : 0), y: Math.floor(k / C) * py });

  function centerOn(k, animate) {
    const c = cell(k);
    // of all the wrapped copies of that cell, go to the one nearest the current view
    const W = C * px, H = R * py, want = { x: c.x + TW / 2 - vw / 2, y: c.y + th / 2 - vh / 2 };
    want.x += Math.round((cam.x - want.x) / W) * W; want.y += Math.round((cam.y - want.y) / H) * H;
    if (animate && !still.matches) { target = want; vel = { x: 0, y: 0 }; kick(); } else { cam = want; target = null; draw(); }
  }

  function set(items) {
    list = items;
    const k2 = ui.col + "|" + items.map(i => i.id).join(",");
    const same = k2 === key; key = k2;
    measure(); geometry();
    // a new list (other collection, search, re-sort after an edit) puts the open item, or else the first, in the middle
    if (!placed || !same) { placed = true; if (list.length) centerOn(Math.max(0, list.findIndex(i => i.id === ui.sel)), false); }
    draw();
  }

  function measure() { vw = root.clientWidth; vh = root.clientHeight; }

  function tileFor(n) {
    while (pool.length <= n) {
      const t = h("div", { className: "tile" }, h("span", { className: "ph" }));
      t.img = null; t.cover = null; root.append(t); pool.push(t);
    }
    return pool[n];
  }

  function fill(t, item) {
    if (t.itemId === item.id && t.cover === (item.cover || null)) return;
    t.itemId = item.id; t.dataset.id = item.id; t.cover = item.cover || null;
    t.querySelector(".ph").textContent = initials(item.title);
    if (t.img) { t.img.remove(); t.img = null; }
    if (item.cover) {
      const want = item.cover;
      coverURL(want).then(u => {
        if (!u || t.cover !== want) return;
        const img = h("img", { alt: "", draggable: false, decoding: "async", src: u }); t.img = img; t.append(img);
      });
    }
  }

  function draw() {
    if (root.hidden || !list.length) { for (const t of pool) t.style.display = "none"; label.hidden = true; return; }
    const n = list.length, cx = vw / 2, cy = vh / 2, flat = still.matches;
    const j0 = Math.floor((cam.y - py) / py), j1 = Math.ceil((cam.y + vh + py) / py);
    const i0 = Math.floor((cam.x - px * 1.5) / px), i1 = Math.ceil((cam.x + vw + px) / px);
    let used = 0, best = null, bestD = Infinity;
    for (let j = j0; j <= j1; j++) {
      const shift = mod(j, 2) ? px / 2 : 0;
      for (let i = i0; i <= i1; i++) {
        const k = mod(mod(j, R) * C + mod(i, C), C * R), item = list[k % n];
        const x = i * px + shift - cam.x, y = j * py - cam.y;
        const mx = x + TW / 2, my = y + th / 2;
        const dx = (mx - cx) / (vw / 2), dy = (my - cy) / (vh / 2), d = Math.min(1.25, Math.hypot(dx, dy * .9));
        const s = flat ? 1 : Math.max(.42, 1 - .42 * d * d);
        const o = flat ? 1 : Math.max(0, Math.min(1, 1.35 - d * .7));
        if (mx < -TW || mx > vw + TW || my < -th || my > vh + th) continue;
        const t = tileFor(used++);
        fill(t, item);
        const sp = t === pressEl ? s * .95 : s;                 // pressed: shrinks the moment it's touched
        t.style.display = ""; t.style.width = TW + "px"; t.style.height = th + "px";
        // pull shrunken tiles a little toward the middle so the edges stay packed
        const pull = flat ? 0 : (1 - s) * .35;
        t.style.transform = `translate3d(${x + (cx - mx) * pull}px, ${y + (cy - my) * pull}px, 0) scale(${sp})`;
        t.style.opacity = o; t.classList.toggle("current", item.id === ui.sel);
        t.sx = mx + (cx - mx) * pull; t.sy = my + (cy - my) * pull; t.sc = s;
        const dc = Math.hypot(mx - cx, my - cy); if (dc < bestD) { bestD = dc; best = t; }
      }
    }
    for (let k = used; k < pool.length; k++) pool[k].style.display = "none";
    if (centerEl !== best) { centerEl?.classList.remove("center"); best?.classList.add("center"); centerEl = best; }
    if (hoverEl && hoverEl.style.display === "none") hoverEl = null;
    showLabel();
  }

  function showLabel() {
    const t = drag?.moved ? null : hoverEl;
    if (!t) { label.hidden = true; return; }
    const item = list.find(i => i.id === t.dataset.id); if (!item) { label.hidden = true; return; }
    label.querySelector("b").textContent = item.title || "Untitled";
    label.querySelector("span").textContent = COLLECTIONS[ui.col].sub(item) || "";
    label.hidden = false;
    const lw = label.offsetWidth, y = t.sy + (th / 2) * t.sc + 8;
    label.style.transform = `translate(${Math.round(t.sx - lw / 2)}px, ${Math.round(Math.min(y, vh - label.offsetHeight - 8))}px)`;
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(48, now - (last || now)); last = now;
    let moving = false;
    if (target) {
      // critically damped approach (no overshoot) to a cover picked with the keyboard or the side panel
      const f = 1 - Math.exp(-dt / 90);
      cam.x += (target.x - cam.x) * f; cam.y += (target.y - cam.y) * f;
      if (Math.abs(target.x - cam.x) < .5 && Math.abs(target.y - cam.y) < .5) { cam = target; target = null; } else moving = true;
    } else if (!drag && (Math.abs(vel.x) > .01 || Math.abs(vel.y) > .01)) {
      cam.x += vel.x * dt; cam.y += vel.y * dt;
      const k = Math.pow(DECEL, dt); vel.x *= k; vel.y *= k; moving = true;
    } else vel = { x: 0, y: 0 };
    draw();
    if (moving) kick(); else last = 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  root.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const gliding = target || Math.abs(vel.x) > .05 || Math.abs(vel.y) > .05;
    target = null; vel = { x: 0, y: 0 };
    try { root.setPointerCapture(e.pointerId); } catch (_) {}
    root.focus({ preventScroll: true });
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cam: { ...cam }, moved: false, stop: gliding, touch: e.pointerType !== "mouse",
             hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
    // feedback on the press itself, not on release; a touch has no hover, so the press also shows the title
    if (!gliding) { pressEl = e.target.closest(".tile"); if (drag.touch) hoverEl = pressEl; }
    draw();
  });
  root.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) {
      const t = e.target.closest?.(".tile");
      if (t !== hoverEl) { hoverEl = t; showLabel(); }
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < (drag.touch ? 10 : 6)) return;   // hysteresis before it counts as a drag
    if (!drag.moved) { drag.moved = true; root.classList.add("dragging"); label.hidden = true; pressEl = null; if (drag.touch) hoverEl = null; }
    cam.x = drag.cam.x - dx; cam.y = drag.cam.y - dy;
    drag.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp }); if (drag.hist.length > 6) drag.hist.shift();
    draw();
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, pressed = pressEl; drag = null; pressEl = null; root.classList.remove("dragging");
    if (d.touch) hoverEl = null;
    if (d.moved) {
      // velocity over the last ~80 ms of the drag, handed straight to the glide
      const now = e.timeStamp, h2 = d.hist.filter(p => now - p.t < 80), a = h2[0], b = h2[h2.length - 1];
      if (!still.matches && a && b && b.t > a.t) { vel = { x: -(b.x - a.x) / (b.t - a.t), y: -(b.y - a.y) / (b.t - a.t) }; kick(); }
    } else if (!d.stop && e.type === "pointerup") {
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest(".tile") || pressed;
      if (t) openPanel(t.dataset.id);
    }
    draw();
  };
  root.addEventListener("pointerup", end);
  root.addEventListener("pointercancel", end);
  root.addEventListener("pointerleave", () => { if (!drag) { hoverEl = null; showLabel(); } });
  root.addEventListener("wheel", e => {
    e.preventDefault(); target = null; vel = { x: 0, y: 0 };
    const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? vh : 1;
    cam.x += (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k; cam.y += (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k;
    hoverEl = null; draw();
  }, { passive: false });
  root.addEventListener("keydown", e => {
    if (typing(e.target) && e.target !== root) return;
    const step = { ArrowLeft: [-px, 0], ArrowRight: [px, 0], ArrowUp: [0, -py], ArrowDown: [0, py] }[e.key];
    if (step && !(ui.sel || ui.isNew)) {
      e.preventDefault(); const from = target || cam; target = { x: from.x + step[0], y: from.y + step[1] }; vel = { x: 0, y: 0 };
      if (still.matches) { cam = target; target = null; draw(); } else kick();
    } else if (e.key === "Enter" && centerEl) { e.preventDefault(); openPanel(centerEl.dataset.id); }
  });
  new ResizeObserver(() => {
    const ow = vw, oh = vh; measure();
    if (!ow) return;
    cam.x -= (vw - ow) / 2; cam.y -= (vh - oh) / 2;              // keep the same cover in the middle
    if (target) { target.x -= (vw - ow) / 2; target.y -= (vh - oh) / 2; }
    draw();
  }).observe(root);
  still.addEventListener("change", draw);

  return { set, draw, focus: id => { const k = list.findIndex(i => i.id === id); if (k >= 0) centerOn(k, true); },
           reset: () => { placed = false; } };
})();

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
  if (id !== openPanel.last) $("panel-body").scrollTop = 0;   // each item starts at the top (title first)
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
  ui.col = b.dataset.col; $("q").value = ui.q = ""; keepUi(); Wall.reset(); render(); $("main").scrollTop = 0;
});
for (const b of document.querySelectorAll(".seg button")) b.addEventListener("click", () => { ui.view = b.dataset.view; keepUi(); render(); });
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
