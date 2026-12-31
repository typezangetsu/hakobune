/* The sidebar (everything owned, collections, goals, saved filters, platforms), goals, and the panel that is read before it
   is edited. Loaded before app.js, whose helpers it uses once the app runs. */

/* ---------- goals: "Every Kingdom Hearts, 7 of 12". What belongs to one comes from the game list (its words, platform and
   region), so new games join by themselves; games that don't belong can be left out (goal.skip). Kept in lib.goals. ---------- */
const Goals = (() => {
  const REGION = { PAL: ["Europe", "United Kingdom", "Australia", "Oceania", "The Netherlands", "France", "Spain", "Italy", "Germany", "World"], "NTSC-U": ["North America", "United States", "Canada", "World"], "NTSC-J": ["Japan", "Asia", "World"] };
  const key = t => words(oneTitle(t).replace(/\bI(?=\.\d)/g, "1")).filter(w => !/^(the|version|and)$/.test(w)).map(w => w === "zero" ? "0" : w).join(""), has = (t, want) => { const l = " " + words(t).join(" ") + " "; return want.every(w => l.includes(" " + w + " ")); };
  const done = new Map(); let show = "all";
  const all = () => lib.goals || [], open = () => ui.col !== "games" ? null : ui.goal === "new" ? draft : all().find(g => g.id === ui.goal);
  let draft = null;
  const sig = g => JSON.stringify([g.words, g.platform, g.region, g.skip, g.count]);
  /* One line per game. The same game under another name, remastered or in another edition is listed under the first release and
     doesn't add to the total; neither does a collection of games that are in the goal. Having one of those counts as having the game.
     The game list says what's in a collection (c) and what is another version of what (v), see games/ in the source; the rest is read from the names. */
  const SET = /\b(collection|trilogy|anthology|compilation|quadrilogy|(double|triple|twin|dual|combo) pack|\d+[- ]in[- ]1|bundle)\b/i;
  const AGAIN = /[\s:–-]+(hd( remaster(ed)?| version| edition)?|(pixel )?remaster(ed)?|international|final mix\+?|director'?s cut|dual ?shock ver(\.|sion)?|cloud( version)?|goty|game of the year|(collector'?s|special|limited|gold|deluxe|definitive|complete|ultimate|enhanced|standard|legendary|premium|platinum|day one|game of the year|goty|(\d+(st|nd|rd|th) )?anniversary|nintendo switch 2) edition)\s*$/i;
  function first(t) {                             // "Uncharted 2: Among Thieves: Collector's Edition" and "… Remastered" are both Uncharted 2: Among Thieves
    const off = (s, re) => { for (let l; re.test(s) && (l = s.replace(re, "").trim());) s = l; return s; };
    return off(off(off(String(t).replace(/\s*[([][^)\]]*[)\]]/g, "").trim() || t, AGAIN), /\s*:[^:]*\bedition\s*$/i), AGAIN);
  }
  function group(g, raw) {
    const at = new Map(raw.map(r => [r.k, r])), alone = new Set(g.count || []), up = new Map(raw.map(r => [r, r])), top = r => { while (up.get(r) !== r) r = up.get(r); return r; }, join = (a, b) => { if (a && b && !alone.has(a.k) && !alone.has(b.k) && !a.set && !b.set) up.set(top(a), top(b)); };
    for (const r of raw) r.set = !!r.g.c || SET.test(r.g.t);
    const firsts = new Map();
    for (const r of raw) {
      r.first = key(first(r.g.t));
      if (!r.set) { join(r, firsts.get(r.first)); firsts.set(r.first, r); } join(r, at.get(r.first));
    }
    for (const r of raw) if (r.g.v) join(r, at.get(key(r.g.v)) || firsts.get(key(r.g.v)));
    const sets = new Map(); for (const r of raw) if (!r.set || alone.has(r.k)) { const t = top(r); sets.set(t, [...(sets.get(t) || []), r]); }
    const year = r => Number(r.g.y) || 9999, lines = [...sets.values()].map(l => { l.sort((a, b) => !!a.g.v - !!b.g.v || (a.first !== a.k) - (b.first !== b.k) || year(a) - year(b) || a.g.t.length - b.g.t.length); return { ...l[0], alts: l.slice(1) }; });
    const named = new Map(); for (const l of lines) for (const r of [l, ...l.alts]) named.set(r.k, l); for (const l of lines) for (const r of [l, ...l.alts]) for (const n of [r.first, ...r.names]) if (!named.has(n)) named.set(n, l);
    const loose = [], later = raw.filter(r => r.set && !alone.has(r.k)), own = [];
    for (const r of later) { const all_ = (r.g.c || []).map(t => named.get(key(t)) || named.get(key(first(t)))), in_ = new Set(all_.filter(Boolean)); if (in_.size && (!g.platform || all_.every(Boolean))) for (const l of in_) l.alts.push(r); else own.push(r); }
    // on one platform the collection can be the only way to have some of its games, so it counts; over all platforms it's only an extra
    const counts = own.filter(r => g.platform).map(r => ({ ...r, alts: [] })), mine = new Map(counts.map(l => [l.k, l]));
    for (const l of [...counts]) { const in_ = [...new Set((l.g.c || []).map(t => mine.get(key(t))).filter(x => x && x !== l))]; if (in_.length) { counts.splice(counts.indexOf(l), 1); for (const x of in_) x.alts.push(l); } }
    for (const r of own) if (!g.platform) loose.push(r);
    return { lines: [...lines, ...counts], loose };
  }
  // the games of a goal: one line per game, whatever platforms and versions it came out on
  async function find(g) {
    const s = sig(g), had = done.get(g.id); if (had?.s === s && !(had.part && Date.now() - had.part > 15000)) return had.rows;      // part: a list couldn't be read then, so it's tried again
    const want = words(g.words), rows = new Map(), skip = new Set(g.skip || []); let part = 0; if (!want.length && !g.platform) return [];
    for (const p of g.platform ? [g.platform] : Object.keys(GAME_FILES)) {
      const l = await GameList.load(p).catch(() => null); if (!l) { part = Date.now(); continue; }
      for (const x of l.rows) {
        if (x.x || want.length && !has(x.t, want) || g.region && (x.r ? x.r !== g.region : !(x.b || []).some(b => REGION[g.region].includes(b[0])))) continue;
        const k = key(x.t), r = rows.get(k);
        if (r) { r.on.push(p); r.names.push(...(x.a || []).map(key)); if (!r.g.b && x.b) r.g = { ...x, c: x.c || r.g.c, v: x.v || r.g.v }; if (Number(x.y) < (Number(r.g.y) || 9999)) r.g = { ...r.g, y: x.y }; } else rows.set(k, { k, g: x, on: [p], names: [k, ...(x.a || []).map(key)] });
      }
    }
    const { lines, loose } = group(g, [...rows.values()]), order = (a, b) => (Number(a.g.y) || 9999) - (Number(b.g.y) || 9999) || byName(a.g.t, b.g.t);
    const out = lines.filter(l => !skip.has(l.k)).sort(order); for (const l of out) l.alts.sort(order); out.loose = loose.filter(l => !skip.has(l.k)).sort(order); out.left = new Set(lines.filter(l => skip.has(l.k)).flatMap(l => [l, ...l.alts]).flatMap(r => r.names));
    out.near = new Set(); if (g.platform && !want.length) for (const p of SISTERS[g.platform] || []) for (const x of (await GameList.load(p).catch(() => null))?.rows || []) if (!x.x) out.near.add(key(x.t));      // for what this platform's list lacks
    done.set(g.id, { s, rows: out, part }); return out;
  }
  function match(g, rows) {                       // what's here already, owned or wished for
    const want = words(g.words), named = new Map(), put = (n, l, as) => { const had = named.get(n); if (!had) named.set(n, [[l, as]]); else if (!had.some(x => x[0] === l)) had.push([l, as]); };
    for (const l of rows) put(l.k, l, ""); for (const l of rows) for (const n of l.names) if (!named.has(n)) put(n, l, "");
    for (const l of rows) for (const r of l.alts) { if (!named.has(r.k) || r.set) put(r.k, l, r.g.t); if (!r.set) for (const n of r.names) if (!named.has(n)) put(n, l, r.g.t); }
    const got = new Map(), wish = new Map(), extra = [], loose = new Map(), free = new Map((rows.loose || []).flatMap(r => r.names.map(n => [n, r])));
    for (const i of lib.games) {
      if (g.platform && i.platform !== g.platform || i.sold || i.borrowed) continue;
      const k = key(i.title), hit = named.get(k) || (named.get(key(first(i.title))) || []).map(([l]) => [l, i.title]);
      if (hit.length) { for (const [l, as] of hit) { const to = i.wish ? wish : got; if (!to.has(l.k) || to.get(l.k).as && !as) to.set(l.k, { i, as }); } continue; }
      if (free.has(k)) { if (!i.wish) loose.set(free.get(k).k, i); continue; }
      if (i.wish || (g.skip || []).includes(k) || rows.left?.has(k) || !(want.length ? has(i.title, want) : rows.near?.has(k)) || g.region && i.region && i.region !== g.region) continue;
      if (SET.test(i.title) && !g.platform) loose.set(i.id, i); else extra.push(i);
    }
    return { got, wish, extra, loose, have: got.size + extra.length, of: rows.length + extra.length };
  }
  const count = g => { const d = done.get(g.id); return d?.s === sig(g) ? match(g, d.rows) : null; };
  let asked = "";
  async function countAll() {                     // for the numbers in the sidebar, once each
    const s = all().map(g => g.id + sig(g)).join(); if (s === asked || !all().length || !await GameList.isReady()) return; asked = s;
    for (const g of all()) await find(g); render();
  }
  const save = async () => { await persist(); render(); };
  const forget = () => { done.clear(); asked = ""; };
  function start() { ui.goalEdit = false; draft = { id: uid(), name: "", words: "", platform: "", region: "" }; if (ui.sel || ui.isNew) closePanel(); ui.goal = "new"; render(); $("goal").querySelector("input")?.focus(); }
  function edit(g) {
    const box = h("form", { className: "goal-form" }), line = h("p", { className: "hint", textContent: " " });
    const pick = (label, k, list, any) => h("label", { className: "field" }, h("span", { textContent: label }), h("select", { name: k }, h("option", { value: "", textContent: any }), ...list.map(v => h("option", { value: v, textContent: v, selected: g[k] === v }))));
    const text = (label, k, ph) => h("label", { className: "field" }, h("span", { textContent: label }), h("input", { name: k, value: g[k] || "", placeholder: ph, autocomplete: "off", spellcheck: false }));
    const read = () => ({ ...g, ...Object.fromEntries(["words", "platform", "region"].map(k => [k, box.elements[k].value.trim()])), id: "try" });
    const name = t => t.words ? `Every ${t.words}` + (t.platform ? ` on ${t.platform}` : "") : `${t.region ? t.region + " " : ""}${t.platform} games`;
    box.append(text("Title contains", "words", "Kingdom Hearts"), pick("Platform", "platform", Object.keys(GAME_FILES), "Any"), pick("Region", "region", Object.keys(REGION), "Any"), text("Name", "name", "Chosen for you"), line,
      h("div", { className: "row" }, h("button", { className: "btn primary", textContent: g === draft ? "Create goal" : "Save" }), h("button", { type: "button", className: "btn quiet", textContent: "Cancel", onclick: () => { ui.goal = g === draft ? null : g.id; ui.goalEdit = false; draft = null; render(); } })));
    let turn = 0; const say = async () => { const t = read(), me = ++turn; if (!t.words && !t.platform) { line.textContent = "Type part of a title, or choose a platform."; return; } const rows = await find(t), m = match(t, rows); if (me === turn) line.textContent = m.of ? `${m.have} of ${m.of} games` : "No games found"; box.elements.name.placeholder = name(t); };
    box.addEventListener("input", say); box.addEventListener("submit", async e => {
      e.preventDefault(); const t = read(); if (!t.words && !t.platform) return; const n = box.elements.name.value.trim() || name(t);
      Object.assign(g, { words: t.words, platform: t.platform, region: t.region, name: n }); if (g === draft) (lib.goals ||= []).push(g); draft = null; ui.goal = g.id; ui.goalEdit = false; await find(g); save();
    });
    say(); return box;
  }
  let drawn = "";
  async function draw() {
    const g = open(), box = $("goal"); box.hidden = !g; if (!g) { drawn = ""; return; }
    if (ui.goal === "new" || ui.goalEdit) { const k = g.id + "edit"; if (drawn === k) return; drawn = k; box.replaceChildren(h("h2", { textContent: ui.goalEdit ? g.name : "New goal" }), edit(g)); return; }
    if (!await GameList.isReady()) { drawn = ""; const ask = h("div"); box.replaceChildren(h("h2", { textContent: g.name }), ask); GameList.prompt(ask, () => { asked = ""; render(); }); return; }
    const rows = await find(g); if (open() !== g) return; const m = match(g, rows); drawn = g.id;
    const have = [...rows.filter(r => m.got.has(r.k)).map(r => ({ r, ...m.got.get(r.k) })), ...m.extra.map(i => ({ i }))], miss = rows.filter(r => !m.got.has(r.k)), part = Math.round(m.have / (m.of || 1) * 100);
    const others = r => {                         // the other versions, and the way to have one count by itself
      const l = [...new Map((r?.alts || []).map(a => [a.k, a])).values()]; if (!l.length) return "";
      return h("details", { className: "alts" }, h("summary", { textContent: `${l.length} other version${l.length > 1 ? "s" : ""}` }), h("ul", {}, ...l.map(a => h("li", {}, h("span", { textContent: a.g.t + (a.g.y ? ` (${a.g.y})` : "") }),
        Visit.looking ? "" : h("button", { type: "button", className: "link", textContent: "Count it", title: "Gives it a place of its own in this goal", ariaLabel: `Count ${a.g.t} by itself`, onclick: () => setCount(a, true) })))));
    };
    const setCount = async (r, yes) => { g.count = yes ? [...(g.count || []), r.k] : g.count.filter(k => k !== r.k); if (!g.count.length) delete g.count; await find(g); await save(); if (yes) toast(`${r.g.t} counts by itself now`, false, { label: "Undo", run: () => setCount(r, false) }); };
    const card = ({ i, r, as }) => h("div", { className: "goal-card" }, h("button", { type: "button", className: "card", dataset: { id: i.id } }, h("span", { className: "stand" }, coverEl(i)), h("span", { className: "t", textContent: r && as ? r.g.t : i.title }), h("span", { className: "s", textContent: r && as ? `Have it as ${i.title}` : i.platform || "", title: r && as ? `Have it as ${i.title}, ${i.platform || ""}` : "" })), others(r));
    const gap = r => {
      const b = boxFor(r.g, g.region), c = h("span", { className: "cover gap" }, h("span", { className: "ph" }, initials(r.g.t))), w = m.wish.get(r.k); if (b) c.append(h("img", { src: boxUrl(b), alt: "", loading: "lazy", decoding: "async", onload: e => { const p = e.target; c.style.setProperty("--shape", p.naturalWidth / p.naturalHeight); p.classList.add("ready"); c.classList.add("seen"); }, onerror: e => e.target.remove() }));
      return h("div", { className: "goal-card" }, h("div", { className: "card gap-card" }, h("span", { className: "stand" }, c), h("span", { className: "t", textContent: r.g.t }), h("span", { className: "s", textContent: [r.on.length > 2 ? `${r.on.length} platforms` : r.on.join(", "), r.g.y].filter(Boolean).join(" · "), title: r.on.join(", ") }),
        Visit.looking ? "" : h("span", { className: "gap-do" }, w ? h("button", { type: "button", className: "link", textContent: "On your wishlist", onclick: () => { ui.goal = null; showShelf("wish", "all"); openPanel(w.id); } }) : h("button", { type: "button", className: "btn small", textContent: "Wishlist", title: "Add to the wishlist", onclick: async () => {
          const x = r.g, i = { id: uid(), title: x.t, platform: g.platform || (r.on.length === 1 ? r.on[0] : x.p), wish: true, added: today() }; if (x.y) i.year = Number(x.y); if (x.d) i.developer = x.d; if (x.g) i.genre = x.g; if (g.region) i.region = g.region;
          lib.games.push(i); await save(); toast(`Added ${x.t} to the wishlist`); } }), h("button", { type: "button", className: "btn small quiet leave", ariaLabel: `Leave ${r.g.t} out`, title: "Leave out: this one doesn't count for the goal", onclick: async () => { g.skip = [...(g.skip || []), r.k]; await find(g); await save(); toast(`${r.g.t} doesn't count for this goal`, false, { label: "Undo", run: async () => { g.skip = g.skip.filter(k => k !== r.k); await find(g); save(); } }); } }, icon("close")))), others(r));
    };
    const tab = (k, t, n) => h("button", { type: "button", className: "chip", ariaPressed: String(show === k), onclick: () => { show = k; draw(); } }, t, h("i", { textContent: n }));
    const extras = (rows.loose || []).map(r => m.loose.has(r.k) ? card({ i: m.loose.get(r.k) }) : gap(r)); for (const [k, i] of m.loose) if (!rows.loose.some(r => r.k === k)) extras.push(card({ i }));
    const top = $("main").scrollTop;
    box.replaceChildren(h("div", { className: "goal-head" }, h("h2", { textContent: g.name }), h("p", {}, h("b", { textContent: m.have }), ` of ${m.of}`), h("span", { className: "goal-do" }, h("button", { type: "button", className: "btn small quiet", textContent: "Change", onclick: () => { ui.goalEdit = true; render(); } }),
      h("button", { type: "button", className: "btn small quiet danger", textContent: "Delete", onclick: async () => { const at = lib.goals.indexOf(g); lib.goals.splice(at, 1); ui.goal = null; await save(); toast(`Deleted ${g.name}`, false, { label: "Undo", run: () => { lib.goals.splice(at, 0, g); ui.goal = g.id; save(); } }); } }))),
      h("div", { className: "goal-bar", role: "img", ariaLabel: `${part}%` }, h("i", { style: `width:${part}%` })), h("div", { className: "chips" }, tab("all", "All", m.of), tab("miss", "Missing", miss.length), tab("have", "Have", have.length)),
      h("div", { className: "grid" }, ...(show === "miss" ? [] : have.map(card)), ...(show === "have" ? [] : miss.map(gap))),
      extras.length && show === "all" ? h("div", { className: "goal-extra" }, h("h3", { textContent: "Collections" }), h("p", { className: "hint", textContent: "These hold several games and don't count for the total." }), h("div", { className: "grid" }, ...extras)) : "");
    $("main").scrollTop = top; markCurrent();
  }
  return { draw, start, forget, count, countAll, all, rowsOf: g => done.get(g.id)?.rows };
})();

/* ---------- the sidebar ---------- */
const Side = (() => {
  const MAIN = ["platform", "manufacturer", "format"], mainFacet = () => facetsOf(ui.col).find(f => MAIN.includes(f.k)); let naming = "", more = false, drawing = false;
  const isOpen = () => ui.side ?? innerWidth > 1150;
  const row = (text, n, on, run, props = {}) => h("button", { type: "button", className: "side-row", ariaCurrent: String(!!on), onclick: run, ...props }, h("span", { className: "side-t", textContent: text }), h("span", { className: "n", textContent: n ?? "" }));
  const head = (t, add, tip) => h("div", { className: "side-head" }, h("span", { textContent: t }), add ? h("button", { type: "button", className: "side-add", title: tip, ariaLabel: tip, onclick: add }, icon("plus")) : "");
  const flat = f => JSON.stringify([Object.entries(f.ticks).map(([k, v]) => [k, [...v].sort()]).sort(), f.rating, f.from, f.to, f.q, f.sort, f.dir]), same = (a, b) => flat(a) === flat(b);      // in whichever order it was ticked
  function name(kind, ph, done, bad) {           // a name typed in place; bad: why it can't be that one
    if (naming !== kind) return "";
    const i = h("input", { className: "side-name", placeholder: ph, maxLength: 40, ariaLabel: ph, autocomplete: "off", spellcheck: false }), end = () => { naming = ""; draw(); }, was = $("side").querySelector(".side-name");
    if (was?.placeholder === ph) i.value = was.value;      // drawn again while somebody types, such as after a change from another device
    i.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); end(); } if (e.key === "Enter" && i.value.trim()) { e.preventDefault(); const t = i.value.trim().replace(/\s+/g, " "), no = bad?.(t); if (no) { toast(no, true); return; } naming = ""; done(t); } }); i.addEventListener("blur", () => { if (naming === kind && !drawing) end(); }); setTimeout(() => i.focus(), 0); return i;
  }
  const go = (shelf, list = "all") => { ui.goal = null; showShelf(shelf, list); };
  const filterState = () => { const f = filterNow(); return { ticks: Object.fromEntries(Object.entries(f.ticks).filter(x => x[1].length)), rating: f.rating, from: f.from, to: f.to, q: ui.q.trim(), sort: sortKey(), dir: dirOf(sortKey()) }; };
  function draw() {
    const box = $("side"); document.body.classList.toggle("side-open", isOpen()); $("side-btn").setAttribute("aria-expanded", String(isOpen())); box.inert = !isOpen(); if (!isOpen()) return;
    const at = document.activeElement?.closest?.("#side .side-row")?.dataset.key, top = box.scrollTop, on = s => !ui.goal && ui.shelf === s, n = f => lib[ui.col].filter(f).length || "", col = COLLECTIONS[ui.col];
    // the open collection has the menu to rename or delete it; without one open, Collection has it
    const own = (r, has) => has ? h("div", { className: "side-with" }, r, h("button", { type: "button", className: "side-more", title: "Collections: add, rename, delete", ariaLabel: "Collections: add, rename, delete", ariaExpanded: String(!$("list-menu").hidden), onclick: e => ListMenu.toggle(e.currentTarget) }, icon("down"))) : r;
    const lists = [...lib.lists].sort((a, b) => byName(a.name, b.name)), at_ = on("owned") && lists.some(l => l.id === ui.list) ? ui.list : "all";
    const kids = [...(Visit.others.length ? [head("Libraries"), ...[{ id: "", name: "" }, ...Visit.others].map(o => row(o.id ? Visit.whose(o.name) : "Mine", o.id && !o.edit ? "Look only" : "", o.id === Visit.id, () => Visit.go(o.id))), head("Collections")] : []),
      own(row("Collection", n(isOwned), on("owned") && ui.list === "all", () => go("owned")), at_ === "all"), ...lists.map(l => own(row(l.name, n(i => isOwned(i) && listOf(i) === l.id), on("owned") && ui.list === l.id, () => go("owned", l.id), { className: "side-row sub" }), at_ === l.id)),
      naming === "list" ? name("list", "Collection name", async t => { const id = addList(t); go("owned", id); await persist(); render(); }, t => listTaken(t) && "That name is taken.") : Visit.looking ? "" : h("button", { type: "button", className: "side-row new", textContent: "New collection", onclick: () => { naming = "list"; draw(); } }),
      row("Wishlist", n(isWish), on("wish"), () => go("wish")), row("Loans", n(onLoan), on("loans"), () => go("loans")), lib[ui.col].some(isSold) || on("sold") ? row("Sold", n(isSold), on("sold"), () => go("sold")) : ""];
    if (ui.col === "games") {
      kids.push(head("Goals", Visit.looking ? null : Goals.start, "New goal"));
      for (const g of Goals.all()) { const c = Goals.count(g), r = row(g.name, c ? `${c.have}/${c.of}` : "", ui.goal === g.id, () => { if (ui.sel || ui.isNew) closePanel(); ui.goal = g.id; ui.goalEdit = false; $("main").scrollTop = 0; render(); }, { className: "side-row goal-row" }); r.style.setProperty("--part", c && c.of ? c.have / c.of : 0); kids.push(r); }
      if (!Goals.all().length) kids.push(h("p", { className: "side-none", textContent: "A series or a whole platform to complete" })); Goals.countAll();
    }
    const saved = ui.saved[ui.col] ||= [], now = filterState(), any = filterCount() || ui.q.trim(), hit = saved.find(s => same(s.f, now));
    kids.push(head("Saved filters"));
    for (const s of saved) kids.push(h("div", { className: "side-both" }, row(s.name, "", !ui.goal && s === hit, () => { ui.goal = null; const f = structuredClone(s.f); if (s === hit) { delete ui.show[ui.col]; ui.q = ""; } else { ui.show[ui.col] = { ticks: f.ticks, rating: f.rating, from: f.from, to: f.to }; ui.q = f.q; ui.sort[sortId()] = f.sort; ui.dir[sortId()] = f.dir; } $("q").value = ui.q; Wall.reset(); keepUi(); render(); }),
      h("button", { type: "button", className: "side-x", title: `Remove ${s.name}`, ariaLabel: `Remove ${s.name}`, onclick: () => { const k = saved.indexOf(s); saved.splice(k, 1); keepUi(); draw(); toast(`Removed ${s.name}`, false, { label: "Undo", run: () => { saved.splice(k, 0, s); keepUi(); draw(); } }); } }, icon("close"))));
    if (naming === "filter") kids.push(name("filter", "Filter name", t => { saved.push({ id: uid(), name: t, f: filterState() }); keepUi(); draw(); }));
    else if (any && !hit) kids.push(h("button", { type: "button", className: "side-row new", textContent: "Save this filter", onclick: () => { naming = "filter"; draw(); } }));
    else if (!saved.length) kids.push(h("p", { className: "side-none", textContent: "Filter or search, then save it here" }));
    const f = mainFacet();
    if (f) {
      const c = new Map(), found = searching(), fits = passing(f.k); for (const i of items()) if (found(i) && fits(i)) { const v = facetValues(i, f.k)[0]; c.set(v, (c.get(v) || 0) + 1); }
      const list = [...c].sort((a, b) => !a[0] - !b[0] || b[1] - a[1] || byName(a[0], b[0])), most = Math.max(1, ...list.map(x => x[1])), t = filterNow().ticks; if (list.length) kids.push(head(f.label));
      for (const [v, k] of more ? list : list.slice(0, 14)) { const on = !ui.goal && t[f.k]?.includes(v), r = row(v || "Not set", k, on, e => { ui.goal = null; const now = t[f.k] || []; t[f.k] = e.ctrlKey || e.metaKey ? on ? now.filter(x => x !== v) : [...now, v] : on && now.length === 1 ? [] : [v]; Wall.reset(); $("main").scrollTop = 0; render(); }, { className: "side-row part-row", title: "Ctrl-click to choose several" }); r.style.setProperty("--part", k / most); kids.push(r); }
      if (list.length > 14) kids.push(h("button", { type: "button", className: "side-row new", textContent: more ? "Show fewer" : `Show all ${list.length}`, onclick: () => { more = !more; draw(); } }));
    }
    drawing = true; box.replaceChildren(...kids.filter(Boolean)); drawing = false; [...box.querySelectorAll(".side-row")].forEach((r, k) => { r.dataset.key = (r.textContent || "").replace(/[\d ]+(\/\d+)?$/, "") + (r.className); }); box.scrollTop = top;
    if (at) [...box.querySelectorAll(".side-row")].find(r => r.dataset.key === at)?.focus({ preventScroll: true });
  }
  return { draw, isOpen, toggle() { ui.side = !isOpen(); keepUi(); draw(); } };
})();

/* ---------- the panel, to read: the cover, what it's worth and your copy. Edit turns it into the form. ---------- */
const Read = (() => {
  let was = "";
  function draw(item, again) {
    const p = $("panel"), on = !!item && !ui.isNew && !Visit.looking && !ui.editing; p.classList.toggle("reading", on); $("edit-btn").hidden = !item || ui.isNew || Visit.looking; $("edit-btn").textContent = on ? "Edit" : "Done";
    if (!on) { was = ""; $("read").replaceChildren(); return; }
    const sig = JSON.stringify(item) + listName(listOf(item)) + ui.money.cur + ui.money.ratesOn; if (sig === was && !again) return;
    const box = $("read"); if (box.contains(document.activeElement) && box.querySelector("select:focus") && item.id === draw.id) { was = ""; return; }
    was = sig; const stars = item.id === draw.id && !!box.querySelector(".stars:focus"); draw.id = item.id;
    const cur = shownCur(item), v = amountIn(item, "value", cur), paid = amountIn(item, "price", cur), gain = v !== undefined && paid !== undefined ? v - paid : undefined, F = COLLECTIONS[ui.col].fields, field = k => F.find(f => f.k === k && showsField(f, item));
    const quick = ["status", "rating"].map(field).filter(Boolean).map(f => fieldEl(f, item));
    const from = item.valueFrom === "gamecollecting" ? "Game Collecting" : item.valueFrom === "pricecharting" || item.pcId && item.valueAuto ? "PriceCharting" : "";
    const worth = item.sold || item.borrowed ? "" : v === undefined ? "" : h("div", { className: "worth" }, h("span", { className: "worth-l", textContent: "Value" }), h("b", { textContent: money(v, cur) }), gain !== undefined && paid ? h("span", { className: "worth-g " + (gain < 0 ? "loss" : "gain"), textContent: `${gain < 0 ? "−" : "+"}${money(Math.abs(gain), cur)}  ${gain < 0 ? "−" : "+"}${Math.abs(gain / paid * 100).toFixed(0)}%` }) : "",
      from || item.valueOn ? h("small", { textContent: [from, item.valueOn && day(item.valueOn)].filter(Boolean).join(", ") }) : "");
    const inBox = Parts.has(ui.col) && !item.wish, skip = new Set([...(inBox ? ["completeness"] : []), "title", "status", "rating", "value", "keepCur", "notes", "tags", "year", "developer", "platform"]), rows = factsOf(item).filter(([f]) => !skip.has(f.k)).map(([f, t]) => [f.k === "price" ? "Paid" : f.k === "boughtOn" ? "Bought" : f.k === "boughtFrom" ? "Bought from" : f.label, t]);
    if (listOf(item)) rows.push(["Collection", listName(listOf(item))]); if (item.added) rows.push(["Added", day(item.added)]);
    const tags = tagsOf(item);
    box.replaceChildren(h("div", { className: "read-cover" }, coverAgain(item, box, true)), item.coverOf && item.cover ? h("p", { className: "read-sub cover-of" }, `Cover of the ${item.coverOf} version `, h("button", { type: "button", className: "link", textContent: "Change", onclick: () => { $("edit-btn").click(); $("lookup-btn").click(); } })) : "", h("p", { className: "read-sub", textContent: [item.platform || item.manufacturer || item.author || item.artist || item.director, item.year, item.developer].filter(Boolean).join(" · ") }), worth,
      quick.length ? h("div", { className: "read-quick" }, ...quick) : "", inBox ? partsEl(item) : "", h("dl", { className: "read-rows" }, ...rows.map(([l, t]) => h("div", {}, h("dt", { textContent: l }), h("dd", { textContent: t })))),
      tags.length ? h("div", { className: "read-tags" }, ...tags.map(t => h("span", { className: "tag", textContent: t }))) : "", item.notes ? h("p", { className: "read-notes", textContent: item.notes }) : "", Past.el(item));
    if (stars) box.querySelector(".stars")?.focus({ preventScroll: true });      // or the next arrow key would go to the next title
  }
  return { draw };
})();
