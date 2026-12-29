/* Only changes travel: node server/tools/test-changes.cjs <server program>
   Two devices change one library at random, with the page's own rules (ui/merge.js) and the server's (server/src/store.rs).
   After every step all three must hold the same library. */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), { isDeepStrictEqual: eq } = require("util"), Merge = require("../../ui/merge.js");
const bin = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), "hako-changes-")), port = 26000 + Math.floor(Math.random() * 900);
let failed = 0, cookie = ""; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)?.slice(0, 900)}`); if (!pass) failed++; };
const ask = async (method, p, body, headers = {}) => { const r = await fetch(`http://127.0.0.1:${port}/api/v1/${p}`, { method, body: body && JSON.stringify(body), headers: { "X-Hakobune": "1", Cookie: cookie, ...headers } }), t = await r.text(); let json = null; try { json = JSON.parse(t); } catch (e) {} return { status: r.status, t, json, set: r.headers.get("set-cookie") || "" }; };
const clone = v => JSON.parse(JSON.stringify(v)); let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;

class Device {
  constructor(name) { this.name = name; this.lib = null; this.base = null; this.seen = ""; this.most = 0; this.whole = 0; }
  take(r) { let theirs = r.changes ? Merge.apply(this.base, r.changes) : (this.whole++, JSON.parse(r.text)); if (!theirs) throw new Error("the changes don't fit: " + JSON.stringify(r.changes).slice(0, 300)); this.lib = this.base ? Merge.combine(this.base, this.lib, theirs).lib : clone(theirs); this.base = theirs; this.seen = r.seen; }
  async pull() { const r = await ask("GET", "library/changes?since=" + this.seen); if (r.status !== 200) throw new Error(r.status + r.t); if (r.json.seen !== this.seen) this.take(r.json); }
  async save() {
    for (let n = 0; n < 5; n++) {
      const c = clone(Merge.changes(this.base, this.lib)), r = await ask("PATCH", "library", c, { "X-Hakobune-Seen": this.seen, "X-Hakobune-Date": "2026-12-30" }); this.most = Math.max(this.most, JSON.stringify(c).length);
      if (r.status === 409) { this.take(r.json); continue; } if (r.status !== 200) throw new Error(r.status + r.t + JSON.stringify(c).slice(0, 300));
      this.base = Merge.apply(this.base, c); this.seen = r.json.seen; return;
    }
    throw new Error("never saved");
  }
  edit(step) {
    const l = this.lib, tab = ["games", "books"][rnd(2)], c = l[tab], i = c[rnd(c.length || 1)], at = c.indexOf(i);
    switch (rnd(12)) {
      case 0: case 1: c.push({ id: this.name + step, title: "Neu \"é\" 箱舟 \\ " + step, price: step + .5 }); break;
      case 2: c.unshift({ id: this.name + step, title: "first" }); break;
      case 3: case 4: if (i) c.splice(at, 1); break;
      case 5: if (i) { c.splice(at, 1); l[tab === "games" ? "books" : "games"].push(i); } break;
      case 6: c.reverse(); break;
      case 7: l.goals = l.goals ? undefined : [{ id: "goal" + step, name: "Every Ico" }]; if (!l.goals) delete l.goals; break;
      case 8: l.lists.push({ id: this.name + "l" + step, name: "List" }); break;
      case 9: if (i) delete i.price; break;
      default: if (i) { i.rating = rnd(6); i.photos = [step + ".jpg"]; }
    }
  }
}
(async () => {
  const server = spawn(bin, [], { env: { ...process.env, HAKOBUNE_DATA: data, HAKOBUNE_ADDR: `127.0.0.1:${port}` }, stdio: ["ignore", "ignore", "pipe"] }), stop = setTimeout(() => server.kill(), 60000);
  await new Promise((res, rej) => { server.stderr.on("data", d => /on http/.test(d) && res()); server.once("exit", c => rej(new Error("the server exited " + c))); });
  try {
    cookie = (await ask("POST", "session/first", { name: "ann", password: "anns password" })).set.split(";")[0];
    ok("no library yet: changes have nothing to go on", (await ask("PATCH", "library", { names: [] })).status === 422 && (await ask("GET", "library/changes?since=1")).status === 204);
    const start = { version: 2, lists: [], games: Array.from({ length: 300 }, (_, k) => ({ id: "g" + k, title: "Game " + k, notes: "n".repeat(100) })), consoles: [], movies: [], music: [], books: [], comics: [] };
    await ask("PUT", "library", start); const a = new Device("a"), b = new Device("b"); await a.pull(); await b.pull();
    let same = 0; const steps = 250, now = async () => JSON.parse((await ask("GET", "library")).json.text);
    for (let n = 0; n < steps; n++) {
      for (let k = rnd(3); k >= 0; k--) a.edit(n * 10 + k); if (rnd(2)) b.edit(n * 10 + 5);      // often both, without knowing of each other
      await a.save(); await b.save(); await a.pull(); const s = await now(); if (eq(clone(a.lib), s) && eq(clone(b.lib), s)) same++; else if (same === n) console.log("     first difference at step", n);
    }
    ok(`after ${steps} rounds of changes on two devices everybody has the same library`, same === steps, same);
    ok("and only the first look took the whole of it", a.whole === 1 && b.whole === 1, [a.whole, b.whole]);
    const before = a.seen; a.lib.games[0].rating = 4; a.lib.games[0].notes = "one change"; const c = Merge.changes(a.base, a.lib); await a.save(); ok("one title changed: that title is sent", JSON.stringify(c).length < 700 && c.lists.games.put.length === 1 && !c.lists.games.order, JSON.stringify(c).length);
    const got = await ask("GET", "library/changes?since=" + before); ok("and that title is what the other one gets", got.t.length < 700 && got.json.changes.lists.games.put[0].notes === "one change", got.t);
    const l = await now(); ok("changes that don't fit are refused, and change nothing", (await ask("PATCH", "library", { names: ["games"], lists: { games: { put: [], gone: [], count: 1 } } }, { "X-Hakobune-Seen": a.seen })).status === 422 && (await ask("PATCH", "library", [1], { "X-Hakobune-Seen": a.seen })).status === 400 && eq(await now(), l));
    ok("a version nobody knows gets everything", !!(await ask("GET", "library/changes?since=abc")).json.text && !!(await ask("GET", "library/changes")).json.text && !!(await ask("PATCH", "library", { names: [] }, { "X-Hakobune-Seen": "abc" })).json.text);
  } catch (e) { ok("the test ran to its end", false, String(e.stack)); }
  clearTimeout(stop); server.removeAllListeners("exit"); server.kill(); await new Promise(r => server.once("exit", r)); fs.rmSync(data, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
