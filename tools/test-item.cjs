/* What's included with a copy, and its history (ui/item.js): node tools/test-item.cjs */
const { Parts, Rank, Story } = require("../ui/item.js"), Merge = require("../ui/merge.js"), assert = require("assert"), eq = assert.deepStrictEqual;
let bad = 0, n = 0; const test = (name, f) => { n++; try { f(); console.log("ok  ", name); } catch (e) { bad++; console.log("FAIL", name, e.message.slice(0, 600)); } };
const g = (completeness, parts) => ({ id: "a", title: "Ico", ...(completeness ? { completeness } : {}), ...(parts ? { parts } : {}) });
const L = i => ({ version: 2, lists: [], games: i ? [i] : [], consoles: [], movies: [], music: [], books: [], comics: [] });

test("what the old texts say", () => {
  eq(Parts.of("games", g("Complete in box")), { box: true, manual: true, inserts: true }); eq(Parts.of("games", g("Game and case")), { box: true }); eq(Parts.of("games", g("Game only")), { box: false, manual: false, inserts: false });
  eq(Parts.of("games", g("Sealed")), { box: true, manual: true, inserts: true }); eq(Parts.of("games", g()), {}); eq(Parts.of("games", g("Something else")), {});
  eq(Parts.of("consoles", g("Complete in box")), { box: true, manual: true, cables: true, controller: true }); eq(Parts.of("consoles", g("Boxed, missing parts")), { box: true }); eq(Parts.of("consoles", g("Console and cables")), { box: false, cables: true });
});
test("every text stays itself when its parts are saved", () => { for (const [tab, texts] of [["games", ["Complete in box", "Game and case", "Game only"]], ["consoles", ["Complete in box", "Boxed, missing parts", "Console and cables", "Console only"]]]) for (const t of texts) { const i = g(t), k = "Map"; Parts.set(tab, i, k, true); eq([i.completeness, i.parts.Map], [t, true]); Parts.set(tab, i, k); eq(i.completeness, t); } });
test("a click changes the text with it", () => {
  const i = g("Complete in box"); Parts.set("games", i, "inserts", false); eq([i.completeness, i.parts], ["Game and case", { box: true, manual: true, inserts: false }]);
  Parts.set("games", i, "inserts"); eq(i.completeness, "Complete in box"); for (const k of ["box", "manual"]) Parts.set("games", i, k); eq(i, { id: "a", title: "Ico" });
});
test("a named part that's missing makes it incomplete", () => { const i = g("Complete in box"); Parts.set("games", i, "Map", false); eq(i.completeness, "Game and case"); });
test("sealed", () => { const i = g("Game and case"); Parts.seal("games", i, true); eq([i.completeness, Parts.sealed("games", i), Parts.of("games", i).manual], ["Sealed", true, true]); Parts.seal("games", i, false); eq(i.completeness, "Complete in box"); });
test("a text changed by something that doesn't know parts wins, and named parts stay", () => eq(Parts.of("games", g("Game only", { box: true, manual: true, Map: true })), { box: false, manual: false, inserts: false, Map: true }));
test("names", () => { eq(Parts.find("games", g(), " manual "), "manual"); eq(Parts.find("games", g("", { Map: true }), "map"), "Map"); eq(Parts.find("games", g(), "Art, book"), "Art book"); eq(Parts.find("games", g(), "__proto__"), ""); });
test("to a CSV and back", () => {
  const i = g("Complete in box"); Parts.set("games", i, "manual", false); Parts.set("games", i, "Map", true); const t = Parts.say("games", i); eq(t, "Box, no Manual, Inserts, Map");
  const j = g("Game and case"); Parts.take("games", j, t); eq(j, i); const k = g(); Parts.take("games", k, t); eq(k, i); const m = { id: "m" }; Parts.take("movies", m, t); eq(m, { id: "m" });
});
const both = (b, m, t) => { const was = JSON.stringify([b, m, t]), r = Merge.combine(L(b), L(m), L(t)); eq(JSON.stringify([b, m, t]), was); return [r.lib.games[0], r.clashes.map(c => c.field)]; };
const with_ = (i, ...c) => { i = JSON.parse(JSON.stringify(i)); for (const [k, v] of c) Parts.set("games", i, k, v); return i; };
test("two devices, two parts: both count", () => { const b = g("Complete in box"), [i, lost] = both(b, with_(b, ["manual", false]), with_(b, ["inserts", false])); eq([i.parts, i.completeness, lost], [{ box: true, manual: false, inserts: false }, "Game and case", []]); });
test("two devices, the same part: mine, and it's told", () => { const b = g("Game and case"), [i, lost] = both(b, with_(b, ["manual", true]), with_(b, ["manual", false])); eq([i.parts.manual, i.completeness, lost], [true, "Complete in box", ["completeness"]]); });
test("one device doesn't know parts", () => { const b = with_(g("Complete in box"), ["Map", true]), [i] = both(b, with_(b, ["manual", false]), { ...b, completeness: "Game only" }); eq([i.parts, i.completeness], [{ box: false, manual: false, inserts: false, Map: true }, "Game only"]); });

test("the rank of a copy", () => {
  const r = (condition, completeness, rarity, tab = "games") => Rank.name(tab, { condition, completeness, rarity });
  eq([r("Fair", "Game only"), r("Good", "Complete in box"), r("Like new", "Complete in box"), r("Good", "Complete in box", "Rare"), r("Like new", "Complete in box", "Rare"), r("Sealed", "Sealed", "Rare")], Rank.NAMES);
  eq([r(), r("Good", "Sealed"), r("Sealed", "Sealed", "Very rare"), r("Good", "Complete in box", "Common"), r("Good", undefined, "", "books"), r("Near mint (NM)", undefined, undefined, "music"), r("?", "?", "?")], ["Steel", "Amethyst", "Prism", "Emerald", "Emerald", "Sapphire", "Steel"]);
  eq(Rank.of("games", { condition: "Good", value: 5000, price: 5000 }), Rank.of("games", { condition: "Good" }));
});
test("two devices add to one history", () => { const e = id => ({ id, what: "Repaired", on: "2024" }), b = { ...g(), history: [e("1")] }; eq(both(b, { ...b, history: [e("1"), e("2")] }, { ...b, history: [e("3")] })[0].history.map(x => x.id), ["3", "2"]); eq("history" in both(b, g(), b)[0], false); });
test("two devices change one entry", () => { const e = { id: "1", what: "Repaired", cost: 5, costCur: "EUR" }, b = { ...g(), history: [e] }, [i, lost] = both(b, { ...b, history: [{ ...e, note: "battery" }] }, { ...b, history: [{ ...e, cost: 900, costCur: "JPY" }] }); eq([i.history, lost], [[{ ...e, note: "battery", cost: 900, costCur: "JPY" }], []]); });
test("the lines of a history", () => {
  const i = { ...g(), boughtOn: "2020-03-01", boughtFrom: "Flea market", price: 5, priceCur: "EUR", finishedOn: "2020-04-02", sold: true, soldOn: "2024-01-01", soldTo: "Ann", history: [{ id: "1", what: "Repaired", on: "2020-03" }, { id: "2", what: "Memory", note: "x" }, { id: "3", what: "Lent", who: "Bob", on: "2020-04-02", until: "2020-05-01" }] };
  eq(Story.lines(i, "games").map(l => l.what), ["Sold", "Lent", "Finished", "Repaired", "Bought", "Memory"]); eq(Story.lines(g(), "games"), []); eq(Story.lines({ ...g(), wish: true, price: 3 }, "games"), []); eq(Story.lines({ ...g(), history: "?" }, "games"), []);
});
test("a loan that ended", () => { const i = { ...g(), lentTo: "Bob", lentOn: "2024-01-01" }; Story.ended(i, "x", "2024-02-01"); eq(i.history, [{ id: "x", what: "Lent", who: "Bob", until: "2024-02-01", on: "2024-01-01" }]); const j = g(); Story.ended(j, "x", ""); eq("history" in j, false); });
test("dates", () => eq([["2024", "", ""], ["2024", "5", ""], ["2024", "5", "2"], ["2024", "2", "29"], ["2023", "2", "29"], ["", "", ""], ["", "5", ""], ["2024", "", "3"], ["24", "", ""]].map(a => Story.date(...a)), ["2024", "2024-05", "2024-05-02", "2024-02-29", null, "", null, null, null]));
test("a history to a CSV and back", () => { const l = [{ id: "1", on: "2024-05", what: "Repaired", cost: 12.5, costCur: "EUR", photos: ["history-a.jpg", "history-b.png"], note: "New battery | and \\n a\nsecond line" }, { id: "1", on: "2024-05-01", until: "2024-06-01", what: "Lent", who: "Bob" }]; eq(Story.read(Story.write({ history: l }), () => "1"), l); eq(Story.read("nonsense", () => "1"), []); });
test("a part may have any name", () => { const i = {}; Parts.set("games", i, "constructor", true); eq(Parts.say("games", i), "constructor"); eq(Parts.say("games", { completeness: "Game and case", parts: { box: true, manual: false, toString: true } }), "Box, no Manual, toString"); });
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
