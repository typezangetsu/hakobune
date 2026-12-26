/* Sharing a library, in a real browser: node server/tools/test-sharing.cjs <server program> [playwright module] [folder for pictures]
   Ann shares hers with Bob in Settings; Bob opens it, first to look at and then to change, and goes back to his own. */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { chromium } = require(process.argv[3] || "playwright"), bin = process.argv[2], pics = process.argv[4];
const data = fs.mkdtempSync(path.join(os.tmpdir(), "hako-share-")), port = 23000 + Math.floor(Math.random() * 1000), url = `http://127.0.0.1:${port}/`;
let failed = 0; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };
const ask = (method, p, { body, cookie } = {}) => new Promise((res, rej) => { const b = body && Buffer.from(JSON.stringify(body)), r = http.request({ host: "127.0.0.1", port, method, path: "/api/v1/" + p, headers: { "X-Hakobune": "1", ...(b ? { "Content-Length": b.length } : {}), ...(cookie ? { Cookie: cookie } : {}) } }, a => { let t = ""; a.on("data", d => t += d); a.on("end", () => res({ status: a.statusCode, text: t, cookie: (a.headers["set-cookie"] || [""])[0].split(";")[0] })); }); r.on("error", rej); r.end(b); });
const until = async (pg, f, x, ms = 12000) => { for (const end = Date.now() + ms; ;) { try { if (await pg.evaluate(f, x)) return; } catch (e) { if (!/navigation|destroyed|not defined/.test(String(e))) throw e; } if (Date.now() > end) throw new Error("waited too long for " + f); await pg.waitForTimeout(60); } };
const games = [["Ico", "PlayStation 2", "Finished"], ["Okami", "PlayStation 2", "Backlog"], ["Rez", "Dreamcast", "Playing"], ["Ape Escape", "PlayStation", "Backlog"]].map(([title, platform, status], n) => ({ id: "g" + n, title, platform, status, price: 20 + n, priceCur: "EUR", rating: 4, tags: "shelf", added: "2026-12-01" }));
(async () => {
  const server = spawn(bin, [], { env: { ...process.env, HAKOBUNE_DATA: data, HAKOBUNE_ADDR: `127.0.0.1:${port}` }, stdio: ["ignore", "ignore", "pipe"] }), stop = setTimeout(() => server.kill(), 100000);
  await new Promise(r => server.stderr.on("data", d => /on http/.test(d) && r())); const b = await chromium.launch(), errors = [];
  try {
    const ann = (await ask("POST", "session/first", { body: { name: "ann", password: "anns password" } })).cookie, add = JSON.parse((await ask("POST", "people", { cookie: ann, body: { name: "bob" } })).text), bob = (await ask("POST", "session/invite", { body: { code: add.code, password: "bobs password" } })).cookie;
    await ask("PUT", "library", { cookie: ann, body: { version: 2, lists: [{ id: "l1", name: "For sale" }], games } }); await ask("PUT", "library", { cookie: bob, body: { version: 2, lists: [], games: [{ id: "b", title: "Tetris", platform: "Game Boy" }] } });
    const lib = async c => JSON.parse(JSON.parse((await ask("GET", "library", { cookie: c })).text).text);
    const open = async (cookie, phone) => { const c = await b.newContext({ viewport: phone ? { width: 390, height: 800 } : { width: 1280, height: 800 }, isMobile: !!phone, hasTouch: !!phone }); await c.addCookies([{ name: "hakobune", value: cookie.split("=")[1], url }]); await c.addInitScript(() => { if (!localStorage.getItem("ma-ui")) localStorage.setItem("ma-ui", JSON.stringify({ welcomed: true, view: "grid", auto: false })); });
      const p = await c.newPage(); p.on("pageerror", e => errors.push(e.message)); p.puts = []; p.on("request", r => { if (/^(PUT|DELETE)$/.test(r.method())) p.puts.push(r.method() + " " + new URL(r.url()).pathname); }); await p.route(/^https:/, r => r.abort()); await p.goto(url); await inside(p); return p; };
    const inside = p => until(p, () => typeof Sign !== "undefined" && Sign.me && document.readyState === "complete" && lib.games.length > 0).then(() => p.waitForTimeout(300));
    const shot = async (p, n) => { if (pics) await p.screenshot({ path: path.join(pics, n + ".png") }); };

    // Ann shares, in Settings
    const a = await open(ann); await a.evaluate(() => openSettings("account")); await until(a, () => document.querySelector('[aria-label="Username of the person to share with"]'));
    const typed = a.locator('[aria-label="Username of the person to share with"]'), text = p => p.evaluate(() => $("sp-account").innerText);
    await typed.fill("nobody"); await typed.press("Enter"); await until(a, () => /There's no account called nobody/.test($("sp-account").innerText)); ok("a name nobody has is said", true);
    await typed.fill("Bob"); await typed.press("Enter"); await until(a, () => document.querySelector('[aria-label="What bob can do"]')); await a.evaluate(() => document.querySelector('[aria-label="What bob can do"]').scrollIntoView({ block: "center" })); await shot(a, "settings");
    ok("Bob is in Ann's list, and can look", await a.evaluate(() => document.querySelector('[aria-label="What bob can do"]').value === ""));

    // Bob looks
    const p = await open(bob), ev = (f, x) => p.evaluate(f, x);
    ok("Bob starts in his own library", await ev(() => lib.games[0].title === "Tetris" && $("visit").hidden && Visit.others.length === 1));
    await p.click("#list-menu-btn"); await shot(p, "menu"); await p.locator("#list-menu .menu-row", { hasText: "ann’s" }).click(); await until(p, () => typeof Visit !== "undefined" && Visit.name === "ann" && lib.games.length === 4); await p.waitForTimeout(400); await shot(p, "look");
    ok("he opens Ann's from the collections menu, and the page says whose it is", await ev(() => !$("visit").hidden && /ann’s library\s*Look only/.test($("visit-t").innerText)), await ev(() => $("visit-t").innerText));
    const seen = () => ev(() => ["add", "delete", "sell", "queue", "lend", "photo-clear", "create", "bulk"].filter(k => $(k).checkVisibility()));
    p.puts.length = 0; await ev(() => openPanel("g1")); await p.waitForTimeout(400); await shot(p, "panel");
    ok("a title opens with what is known about it, and nothing to change it with", !(await seen()).length && await ev(() => !$("fields").querySelector("input, select, textarea, button") && /PlayStation 2/.test($("fields").innerText) && /4 of 5/.test($("fields").innerText)), [await seen(), await ev(() => $("fields").innerText)]);
    await ev(() => closePanel()); await p.keyboard.press("Control+n"); ok("the shortcut for a new title does nothing", await ev(() => !ui.isNew));
    for (const v of ["list", "board", "wall", "stats"]) { await ev(v => { ui.view = v; render(); }, v); await p.waitForTimeout(300); await shot(p, v); }
    await ev(() => { ui.view = "board"; render(); }); ok("Backlog has no handles or buttons", await ev(() => document.querySelectorAll(".line").length === 3 && ![...document.querySelectorAll(".line .grip, .line [data-do]")].some(e => e.checkVisibility())));
    await ev(() => { ui.view = "grid"; render(); ListMenu.toggle(); }); ok("the menu offers no new collection", await ev(() => !/New collection/.test($("list-menu").innerText) && /Mine/.test($("list-menu").innerText)), await ev(() => $("list-menu").innerText)); await ev(() => ListMenu.close());
    await ev(async () => { lib.games[0].title = "Changed"; await persist(); }); ok("nothing was sent to the server while looking", !p.puts.length && (await lib(ann)).games[0].title === "Ico", p.puts);
    await ev(() => openSettings("covers")); ok("Settings leaves out what changes a library", await ev(() => !$("st-covers").checkVisibility() && !$("st-barcodes").checkVisibility() && $("sp-covers").hidden)); await ev(() => { showTab("data"); }); ok("importing and examples too", await ev(() => !$("csv-import-label").checkVisibility() && !$("examples-add").checkVisibility() && $("zip-export").checkVisibility())); await shot(p, "data"); await ev(() => settings.close());

    // Bob may change it
    await a.selectOption('[aria-label="What bob can do"]', "1"); await a.waitForTimeout(400); await p.reload(); await until(p, () => typeof Visit !== "undefined" && Visit.edit && lib.games.length === 4); await p.waitForTimeout(300);
    ok("allowed to change it, Bob has all the buttons", await ev(() => $("add").checkVisibility() && /Can change/.test($("visit-t").innerText)));
    await ev(async () => { lib.games.push({ id: "n", title: "Vib-Ribbon", platform: "PlayStation" }); await persist(); }); ok("his change is in Ann's library, not in his", (await lib(ann)).games.some(g => g.title === "Vib-Ribbon") && !(await lib(bob)).games.some(g => g.title === "Vib-Ribbon"));
    await a.evaluate(async () => { await Others.look(); }); ok("Ann's open page gets it", await a.evaluate(() => lib.games.some(g => g.title === "Vib-Ribbon")));
    await a.selectOption('[aria-label="What bob can do"]', ""); await a.waitForTimeout(400); await ev(() => { lib.games[0].title = "No"; persist(); }); await until(p, () => typeof Visit !== "undefined" && Visit.name && Visit.looking && lib.games[0]?.title === "Ico"); ok("when he may only look again, the page says so and shows what is there", (await lib(ann)).games[0].title === "Ico");
    await p.click("#visit-back"); await until(p, () => typeof Visit !== "undefined" && Sign.me && !Visit.id && lib.games[0]?.title === "Tetris"); ok("Back to mine opens his own", true);

    // it ends
    await ev(id => Visit.go(id), await ev(() => Visit.others[0].id)); await until(p, () => typeof Visit !== "undefined" && Visit.name === "ann" && lib.games.length === 5); await a.click('#sp-account .rows .btn.danger:has-text("Stop")'); await a.click('#sp-account .rows .btn.danger:has-text("Stop sharing?")'); await a.waitForTimeout(400);
    await ev(() => { Others.look(); }); await until(p, () => typeof Visit !== "undefined" && Sign.me && !Visit.id && lib.games[0]?.title === "Tetris"); await until(p, () => /isn't shared with you any more/.test($("toast").innerText)); ok("when Ann stops, Bob is back in his own library and told why", (await lib(bob)).games.length === 1);

    // on a phone
    await ask("POST", "account/shares", { cookie: ann, body: { name: "bob", edit: false } }); const m = await open(bob, true); await m.evaluate(() => Visit.go(Visit.others[0].id)); await until(m, () => typeof Visit !== "undefined" && Visit.name === "ann" && lib.games.length === 5); await m.waitForTimeout(400); await shot(m, "phone");
    ok("on a phone nothing is wider than the screen", await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth && $("visit").scrollWidth <= innerWidth)); await m.evaluate(() => openSettings("account")); await until(m, () => /Shared with you/i.test($("sp-account").innerText)); await m.evaluate(() => [...document.querySelectorAll("#sp-account h3")].find(h => /Shared with/.test(h.textContent)).scrollIntoView({ block: "center" })); await shot(m, "phone-settings");
    ok("the pages ran without errors", !errors.length, errors);
  } catch (e) { ok("the test ran to its end", false, String(e.stack)); }
  clearTimeout(stop); await b.close(); server.kill(); await new Promise(r => server.once("exit", r)); fs.rmSync(data, { recursive: true, force: true }); console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
