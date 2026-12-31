"use strict";
/* What belongs to one copy, as plain rules: nothing here touches the page or the disk. node tools/test-item.cjs

   Parts: what's included with a copy. item.parts is { box: true, manual: false, Map: true }: there, missing; not named means not known.
   item.completeness, a text the filters, prices, exports and older versions go by, is worked out from them. When the
   two disagree the text was changed by something that doesn't know parts (an import, an older version), and the text wins. */
const Parts = (() => {
  const OWN = { games: { box: "Box", manual: "Manual", inserts: "Inserts" }, consoles: { box: "Box", manual: "Manual", cables: "Cables", controller: "Controller" } }, SEALED = "Sealed";
  const has = tab => Object.prototype.hasOwnProperty.call(OWN, tab), own = tab => Object.keys(OWN[tab]), usual = (tab, k) => own(tab).includes(k), name = (tab, k) => usual(tab, k) ? OWN[tab][k] : k;
  const every = (tab, v) => Object.fromEntries(own(tab).map(k => [k, v]));
  const plain = p => p && typeof p === "object" && !Array.isArray(p) ? Object.fromEntries(Object.entries(p).filter(([k, v]) => k !== "__proto__" && typeof v === "boolean")) : {};
  function text(tab, p) {
    const complete = p.box && p.manual && !Object.values(p).includes(false);
    if (complete) return "Complete in box";
    if (p.box) return tab === "games" ? "Game and case" : "Boxed, missing parts";
    if (p.box === false) return tab === "games" ? "Game only" : p.cables ? "Console and cables" : "Console only";
    return "";
  }
  const read = (tab, t) => t === "Complete in box" || t === SEALED && tab === "games" ? every(tab, true) : t === "Game and case" || t === "Boxed, missing parts" ? { box: true }
    : t === "Console and cables" ? { box: false, cables: true } : t === "Game only" || t === "Console only" ? every(tab, false) : {};
  const sealed = (tab, i) => tab === "games" && i.completeness === SEALED;
  function of(tab, i) {
    const p = plain(i.parts), t = i.completeness || "";
    if (!sealed(tab, i) && text(tab, p) === t) return p;
    return { ...read(tab, t), ...Object.fromEntries(Object.entries(p).filter(([k]) => !usual(tab, k))) };      // the parts somebody named themselves aren't in that text
  }
  function keep(tab, i, p, seal) {
    if (Object.keys(p).length) i.parts = p; else delete i.parts;
    const t = seal ? SEALED : text(tab, p); if (t) i.completeness = t; else delete i.completeness;
  }
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  // a part by the name somebody typed: one of the usual ones, one that's there already, or a new one
  const find = (tab, i, n) => { n = String(n || "").replace(/[,;|\s]+/g, " ").trim().slice(0, 30).trim(); return own(tab).find(k => same(OWN[tab][k], n)) || Object.keys(of(tab, i)).find(k => same(k, n)) || (n === "__proto__" ? "" : n); };
  // state: true there, false missing, undefined not known; a part that isn't one of the usual ones is then gone
  function set(tab, i, k, state) { const p = of(tab, i); if (state === undefined) delete p[k]; else p[k] = state; keep(tab, i, p); }
  const seal = (tab, i, on) => keep(tab, i, of(tab, i), on);
  // → [{ k, name, state }], the usual ones first
  const list = (tab, i) => { const p = of(tab, i); return [...own(tab), ...Object.keys(p).filter(k => !usual(tab, k))].map(k => ({ k, name: name(tab, k), state: p[k] })); };
  // for a CSV and for reading: "Box, Manual, no Inserts"
  const say = (tab, i) => has(tab) ? list(tab, i).filter(x => x.state !== undefined).map(x => x.state ? x.name : `no ${x.name}`).join(", ") : "";
  function take(tab, i, t) {
    if (!has(tab)) return; const p = {}; for (const w of String(t).split(/[,;]/).map(w => w.trim()).filter(Boolean)) { const no = /^no\s+/i.test(w), k = find(tab, {}, w.replace(/^no\s+/i, "")); if (k) p[k] = !no; }
    if (sealed(tab, i)) i.parts = p; else if (!i.completeness || text(tab, p) === i.completeness) keep(tab, i, p);
  }
  // both sides changed it: part by part, and mine where both changed the same one. → what was replaced, or null
  function combine(tab, out, base, mine, theirs) {
    const [b, m, t] = [base, mine, theirs].map(i => of(tab, i)), p = {}; let lost = false;
    for (const k of new Set([...Object.keys(b), ...Object.keys(m), ...Object.keys(t)])) { const v = m[k] === b[k] ? t[k] : m[k]; if (m[k] !== b[k] && t[k] !== b[k] && m[k] !== t[k]) lost = true; if (v !== undefined) p[k] = v; }
    keep(tab, out, p, sealed(tab, mine) === sealed(tab, base) ? sealed(tab, theirs) : sealed(tab, mine)); return lost;
  }
  return { has, of, set, seal, sealed, list, find, say, take, combine };
})();

/* How special a copy is, for the colours of its passport: from its condition, what's included and how rare its owner says it
   is. Never from what it's worth: a passport doesn't tell that, by its colour either. */
const Rank = (() => {
  const NAMES = ["Steel", "Emerald", "Sapphire", "Amethyst", "Gold", "Prism"], RARITY = ["", "Common", "Uncommon", "Rare", "Very rare"];
  const FINE = ["Sealed", "New", "Like new", "Mint (M)", "Near mint (NM)"], FAIR = ["Good", "Very good plus (VG+)", "Very good (VG)"];
  // 0 to 5, an index into NAMES
  function of(tab, i) {
    const sealed = i.condition === "Sealed" || i.completeness === "Sealed", state = sealed || FINE.includes(i.condition) ? 2 : FAIR.includes(i.condition) ? 1 : 0;
    const whole = sealed ? 3 : !Parts.has(tab) ? state : i.completeness === "Complete in box" ? 2 : ["Game and case", "Boxed, missing parts"].includes(i.completeness) ? 1 : 0;
    const points = state + whole + Math.max(0, RARITY.indexOf(i.rarity || "") - 1); return points < 2 ? 0 : Math.min(5, points - 2 || 1);
  }
  return { NAMES, RARITY, of, name: (tab, i) => NAMES[of(tab, i)] };
})();

/* The history of one copy: item.history holds what was added by hand and loans that ended, [{ id, on, what, who, until, cost,
   costCur, photos, note }]. When it was bought, finished, lent or sold comes from the item's own fields, so each of those
   has one place. on is a day, a month (2024-05) or only a year. It's personal: a server never gives it to anybody but the owner. */
const Story = (() => {
  const KINDS = ["Repaired", "Cleaned", "Modified", "Graded", "Moved", "Memory"];
  const entries = i => Array.isArray(i.history) ? i.history.filter(e => e && typeof e === "object" && typeof e.id === "string" && e.id) : [];
  const files = i => entries(i).flatMap(e => Array.isArray(e.photos) ? e.photos : []).filter(n => typeof n === "string");
  const money = (i, k) => i[k] === undefined || i[k] === "" || i[k] === null || isNaN(i[k]) ? {} : { cost: Number(i[k]), costCur: i[k + "Cur"] };
  // → newest first, and what has no date last; own: the entry, when it can be changed here
  function lines(i, tab) {
    const out = [], add = (what, on, more) => out.push({ what, on: on || "", ...more });
    if (!i.wish && !i.borrowed && (i.boughtOn || i.boughtFrom || money(i, "price").cost)) add("Bought", i.boughtOn, { from: i.boughtFrom, ...money(i, "price") });
    if (i.finishedOn && !i.wish) add(tab === "movies" ? "Watched" : "Finished", i.finishedOn);
    if (i.lentTo && !i.sold) add("Lent", i.lentOn, { to: i.lentTo, due: i.dueOn });
    if (i.borrowed) add("Borrowed", i.borrowedOn, { from: i.borrowedFrom, due: i.dueOn });
    if (i.sold) add("Sold", i.soldOn, { to: i.soldTo, ...money(i, "soldFor") });
    for (const e of entries(i)) add(String(e.what || "Memory"), e.on, { ...(e.who ? { [e.what === "Borrowed" ? "from" : "to"]: e.who } : {}), until: e.until, note: e.note, photos: e.photos, ...money(e, "cost"), own: e });
    const order = ["Bought", "Borrowed"], first = l => order.includes(l.what) ? 0 : l.what === "Sold" ? 2 : 1;
    const key = l => l.on.padEnd(10, "-99");      // some time that month: after its days, so never before the day it was bought
    return out.map((l, n) => [l, n]).sort(([a, x], [b, y]) => !a.on - !b.on || (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : first(b) - first(a) || y - x)).map(x => x[0]);
  }
  // before the fields of a loan are emptied
  function ended(i, id, today) {
    const lent = !!i.lentTo; if (!lent && !(i.borrowed && i.borrowedFrom)) return; const e = { id, what: lent ? "Lent" : "Borrowed", who: lent ? i.lentTo : i.borrowedFrom, until: today }, on = lent ? i.lentOn : i.borrowedOn; if (on) e.on = on;
    i.history = [...(Array.isArray(i.history) ? i.history : []), e];
  }
  // a date from its three boxes: "" when there's none, null when there's no such day
  function date(y, m, d) {
    y = String(y || "").trim(); m = Number(m) || 0; d = String(d || "").trim(); if (!y && !m && !d) return "";
    if (!/^\d{4}$/.test(y) || y < "1000" || d && !m) return null; const two = n => String(n).padStart(2, "0"); if (!m) return y; if (!d) return `${y}-${two(m)}`;
    const n = Number(d); return Number.isInteger(n) && n > 0 && n <= new Date(Date.UTC(+y, m, 0)).getUTCDate() ? `${y}-${two(m)}-${two(n)}` : null;
  }
  // for a CSV: a line for each, "2024-05-12 | | Repaired | | 12 EUR | photo.jpg | New battery"
  const COLS = ["on", "until", "what", "who", "cost", "photos", "note"], put = v => String(v ?? "").replace(/\s*\|\s*/g, "/").replace(/\s+/g, " ");
  const write = i => entries(i).map(e => COLS.map(k => k === "note" ? String(e.note || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n") : k === "cost" ? (e.cost === undefined ? "" : `${e.cost} ${e.costCur || ""}`.trim()) : k === "photos" ? (e.photos || []).join(" ") : put(e[k])).join(" | ")).join("\n");
  const DAY = /^\d{4}(-\d\d(-\d\d)?)?$/;
  function read(text, id) {
    return String(text || "").split(/\r?\n/).map(l => l.split("|")).filter(c => c.length >= COLS.length).map(c => {
      const v = [...c.slice(0, 6), c.slice(6).join("|")].map(t => t.trim()), e = { id: id() }, cost = /^(\d+(?:\.\d+)?)(?:\s+([A-Z]{3}))?$/.exec(v[4]);
      for (const [k, n] of [["on", 0], ["until", 1]]) if (DAY.test(v[n])) e[k] = v[n]; e.what = v[2].slice(0, 40) || "Memory"; if (v[3]) e.who = v[3]; if (cost) { e.cost = Number(cost[1]); if (cost[2]) e.costCur = cost[2]; }
      if (v[5]) e.photos = v[5].split(/\s+/); if (v[6]) e.note = v[6].replace(/\\(n|\\)/g, (_, x) => x === "n" ? "\n" : "\\"); return e;
    });
  }
  return { KINDS, entries, files, lines, ended, date, write, read };
})();
if (typeof module === "object") module.exports = { Parts, Rank, Story };
