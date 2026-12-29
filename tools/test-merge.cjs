/* The rules for combining two copies of a library (ui/merge.js): node tools/test-merge.cjs */
const Merge = require("../ui/merge.js"), assert = require("assert");
let bad = 0, n = 0;
const test = (name, f) => { n++; try { f(); console.log("ok  ", name); } catch (e) { bad++; console.log("FAIL", name, e.message.slice(0, 600)); } };
const L = (games = [], more = {}) => ({ version: 2, lists: [], games, consoles: [], movies: [], music: [], books: [], comics: [], ...more });
const ico = { id: "a", title: "Ico", platform: "PlayStation 2" }, rez = { id: "b", title: "Rez" };
const run = (b, m, t) => { const was = JSON.stringify([b, m, t]), r = Merge.combine(b, m, t); assert.equal(JSON.stringify([b, m, t]), was, "an input was changed"); return r; };
const one = (b, m, t) => { const r = run(L([b]), L([m]), L([t])); return { it: r.lib.games[0], n: r.lib.games.length, fields: r.clashes.map(c => c.field).sort() }; };
const eq = assert.deepStrictEqual;

test("nothing changed", () => eq(run(L([ico]), L([ico]), L([ico])), { lib: L([ico]), clashes: [] }));
test("only theirs changed", () => eq(run(L([ico]), L([ico]), L([ico, rez])).lib, L([ico, rez])));
test("only mine changed", () => eq(run(L([ico]), L([ico, rez]), L([ico])).lib, L([ico, rez])));
test("both added a title", () => eq(run(L(), L([ico]), L([rez])).lib.games.map(i => i.id), ["b", "a"]));
test("two fields of one title", () => eq(one(ico, { ...ico, rating: 5 }, { ...ico, price: 10, priceCur: "EUR" }), { it: { ...ico, rating: 5, price: 10, priceCur: "EUR" }, n: 1, fields: [] }));
test("the same field: mine wins, and theirs is told", () => {
  const r = run(L([ico]), L([{ ...ico, rating: 5 }]), L([{ ...ico, rating: 2 }]));
  eq(r.lib.games[0].rating, 5); eq(r.clashes, [{ id: "a", title: "Ico", field: "rating", was: 2 }]);
});
test("the same change on both is no clash", () => eq(one(ico, { ...ico, rating: 5 }, { ...ico, rating: 5 }).fields, []));
test("a field emptied on one side stays empty", () => eq(one({ ...ico, notes: "x" }, ico, { ...ico, notes: "x", rating: 1 }).it, { ...ico, rating: 1 }));
test("a field emptied here, changed there", () => { const r = one({ ...ico, notes: "x" }, ico, { ...ico, notes: "y" }); eq(["notes" in r.it, r.fields], [false, ["notes"]]); });
test("a field that is undefined counts as empty", () => eq(one(ico, { ...ico, notes: undefined }, { ...ico, rating: 1 }), { it: { ...ico, rating: 1 }, n: 1, fields: [] }));

test("deleted here", () => eq(run(L([ico, rez]), L([rez]), L([ico, rez])).lib.games, [rez]));
test("deleted there", () => eq(run(L([ico, rez]), L([ico, rez]), L([rez])).lib.games, [rez]));
test("deleted on both", () => eq(run(L([ico]), L(), L()).lib.games, []));
test("deleted here, edited there: stays", () => eq(run(L([ico]), L(), L([{ ...ico, rating: 3 }])).lib.games, [{ ...ico, rating: 3 }]));
test("deleted there, edited here: stays", () => eq(run(L([ico]), L([{ ...ico, rating: 3 }]), L()).lib.games, [{ ...ico, rating: 3 }]));
test("a price or rating the app looked up doesn't bring a title back", () => eq(run(L([ico]), L([{ ...ico, value: 9, valueCur: "USD", valueAuto: true, valueOn: "2026-12-23", next: 3, imdb: 8 }]), L()).lib.games, []));
test("a value typed by hand does", () => eq(run(L([ico]), L([{ ...ico, value: 9, valueCur: "EUR", valueAuto: false }]), L()).lib.games.length, 1));

test("a price keeps its own currency", () => {
  const r = one({ ...ico, price: 10, priceCur: "USD" }, { ...ico, price: 10, priceCur: "EUR" }, { ...ico, price: 12, priceCur: "USD" });
  eq([r.it.price, r.it.priceCur, r.fields], [10, "EUR", ["price", "priceCur"]]);
});
test("two looked-up values are no clash", () => eq(one(ico, { ...ico, value: 9, valueCur: "USD", valueAuto: true }, { ...ico, value: 8, valueCur: "USD", valueAuto: true }).fields, []));
test("sold here, lent out there: sold, and not lent", () => {
  const r = one(ico, { ...ico, sold: true, soldOn: "2026-12-23", soldFor: 20, soldForCur: "EUR" }, { ...ico, lentTo: "Sora", lentOn: "2026-12-22" });
  eq(r.it, { ...ico, sold: true, soldOn: "2026-12-23", soldFor: 20, soldForCur: "EUR" }); assert(r.fields.includes("lentTo"));
});
test("got it here, target price changed there", () => eq(one({ ...ico, wish: true, target: 5, targetCur: "EUR" }, { ...ico, target: 5, targetCur: "EUR" }, { ...ico, wish: true, target: 7, targetCur: "EUR" }).it, { ...ico, target: 7, targetCur: "EUR" }));
test("two new covers: one, with its own shape", () => eq(one({ ...ico, cover: "1.jpg", shape: 1 }, { ...ico, cover: "2.jpg" }, { ...ico, cover: "3.jpg", shape: 1.4 }).it, { ...ico, cover: "2.jpg" }));

test("tags from both", () => eq(one({ ...ico, tags: "co-op, old" }, { ...ico, tags: "co-op, old, signed" }, { ...ico, tags: "co-op, rare" }), { it: { ...ico, tags: "co-op, rare, signed" }, n: 1, fields: [] }));
test("photos from both", () => eq(one({ ...ico, photos: ["1", "2"] }, { ...ico, photos: ["1", "2", "3"], photoKinds: { 3: "Back" } }, { ...ico, photos: ["2", "4"], photoKinds: { 4: "Disc" } }).it, { ...ico, photos: ["2", "4", "3"], photoKinds: { 3: "Back", 4: "Disc" } }));

const book = { id: "c", title: "Berserk 3" };
test("moved to another tab here, edited there", () => {
  const r = run(L([], { books: [book] }), L([], { comics: [book] }), L([], { books: [{ ...book, rating: 4 }] })).lib; eq([r.books, r.comics], [[], [{ ...book, rating: 4 }]]);
});
test("moved here, deleted there: stays", () => eq(run(L([], { books: [book] }), L([], { comics: [book] }), L()).lib.comics, [book]));
test("collections: one renamed, one added, one removed", () => {
  const A = { id: "x", name: "Shelf" }, B = { id: "y", name: "Box" }, C = { id: "z", name: "Loft" };
  eq(run(L([], { lists: [A, B] }), L([], { lists: [{ ...A, name: "Top shelf" }, B, C] }), L([], { lists: [A] })).lib.lists, [{ ...A, name: "Top shelf" }, C]);
});
test("goals: a new one on each device, and one changed in two places", () => {
  const kh = { id: "k", name: "KH", words: "Kingdom Hearts", skip: ["a"] }, sly = { id: "s", name: "Sly", words: "Sly" }, re = { id: "r", name: "RE", words: "Resident Evil" };
  eq(run(L([], { goals: [kh] }), L([], { goals: [{ ...kh, skip: ["a", "b"] }, sly] }), L([], { goals: [{ ...kh, name: "Every KH", skip: ["a", "c"] }, re] })).lib.goals, [{ ...kh, name: "Every KH", skip: ["a", "c", "b"] }, re, sly]);
  eq(run(L([], { goals: [kh, sly] }), L([], { goals: [sly] }), L([], { goals: [kh, sly] })).lib.goals, [sly]); eq("goals" in run(L(), L(), L()).lib, false);
  eq(Merge.differs(L([], { goals: [kh] }), L([], { goals: [{ ...kh, name: "x" }, sly] })), 2);
});
test("settings of the library that this version doesn't know are kept", () => eq(run(L(), L(), L([], { later: { a: 1 } })).lib.later, { a: 1 }));

test("never met: everything from both", () => eq(run(null, L([ico]), L([rez])).lib.games.map(i => i.id).sort(), ["a", "b"]));
test("never met: the same id is one title with both sides' fields", () => eq(run(null, L([{ ...ico, rating: 5 }]), L([{ ...ico, notes: "x" }])).lib.games, [{ ...ico, notes: "x", rating: 5 }]));
test("never met: the same title under two ids stays two", () => eq(run(null, L([ico]), L([{ ...ico, id: "q" }])).lib.games.length, 2));
test("changes waiting are counted by title", () => eq([Merge.differs(L([ico, rez]), L([ico, rez])), Merge.differs(L([ico, rez]), L([{ ...ico, rating: 1, notes: "x" }, book])), Merge.differs(null, L([ico]))], [0, 3, 1]));
test("a damaged copy doesn't stop it", () => eq(run(null, { games: [null, 5, { title: "no id" }, ico] }, { games: "?" }).lib.games, [ico]));
test("odd names can't reach the page's own objects", () => { const t = JSON.parse('{"games":[{"id":"__proto__","title":"x","__proto__":{"bad":1}}]}'); Merge.combine(null, L(), t); eq({}.bad, undefined); });

// Random edits on two devices: whoever sends first, both end up with the same library and nothing goes missing unasked
test("2,000 random pairs of edits end up the same on both devices", () => {
  let s = 7; const rnd = n => (s = (s * 1664525 + 1013904223) >>> 0) % n, clone = v => JSON.parse(JSON.stringify(v));
  for (let r = 0; r < 2000; r++) {
    const base = L(Array.from({ length: 6 }, (_, k) => ({ id: "g" + k, title: "G" + k, rating: 1 })));
    const change = tag => { const l = clone(base); for (let k = 0; k < 1 + rnd(5); k++) { const c = l[Merge.TABS[rnd(2)]], i = c[rnd(c.length || 1)]; switch (rnd(5)) { case 0: c.push({ id: tag + r + k, title: tag }); break; case 1: if (i) c.splice(c.indexOf(i), 1); break; case 2: if (i) { c.splice(c.indexOf(i), 1); l.music.push(i); } break; case 3: if (i) i.rating = rnd(9); break; default: if (i) i["f" + rnd(3)] = tag; } } return l; };
    const A = change("a"), B = change("b"), server = A, atB = run(base, B, server).lib, atA = run(A, A, atB).lib;      // A sent first; B combines and sends; A takes that
    eq(atA, atB); eq(run(atB, atB, atB).lib, atB);
    const ids = Merge.TABS.flatMap(c => atB[c].map(i => i.id)); eq(ids.length, new Set(ids).size);
    for (const [x, y] of [[A, B], [B, A]]) for (const c of Merge.TABS) for (const i of x[c]) if (!base.games.some(b => b.id === i.id) && !y.x) assert(ids.includes(i.id), "a new title went missing");
  }
});
test("changes: what makes one version the next", () => {
  const now = { ...L([rez, { ...ico, rating: 1 }]), goals: [{ id: "g" }] }, c = Merge.changes(L([ico]), now); eq(c.lists.games.put.map(i => i.id), ["b", "a"]); eq(Merge.apply(L([ico]), c), now);
  assert(Merge.none(Merge.changes(now, JSON.parse(JSON.stringify(now))), now) && !Merge.none(c, L([ico])));
  eq(Merge.apply(L([ico]), Merge.changes(L([ico, rez]), L([ico, rez, { id: "c" }]))), null); eq(Merge.apply({}, Merge.changes(L([ico]), L([ico, rez]))), null);
});
test("5,000 titles in well under a second", () => {
  const b = L(Array.from({ length: 5000 }, (_, k) => ({ id: "g" + k, title: "Game " + k, platform: "SNES", price: k, priceCur: "EUR", notes: "n".repeat(80) }))), m = JSON.parse(JSON.stringify(b)), t = JSON.parse(JSON.stringify(b)); m.games[1].rating = 1; t.games[2].rating = 1;
  const at = Date.now(); Merge.combine(b, m, t); const ms = Date.now() - at; console.log("     ", ms, "ms"); assert(ms < 1000, ms + " ms");
});
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
