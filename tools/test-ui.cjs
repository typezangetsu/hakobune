/* Checks of the interface in headless Chromium, under the same content policy as the app, with no data of its own left behind.
     npx playwright must be installed; node tools/test-ui.cjs [path to playwright] [path to chromium]
   It serves ui/ on 127.0.0.1 for as long as it runs. */
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require(process.argv[2] || "playwright");
const ui = path.join(__dirname, "../ui"), csp = JSON.parse(fs.readFileSync(path.join(__dirname, "../src-tauri/tauri.conf.json"))).app.security.csp;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const server = http.createServer((q, a) => {
  const f = path.join(ui, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/^\/$/, "/index.html"));
  if (!f.startsWith(ui) || !fs.existsSync(f)) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Content-Security-Policy": csp }); a.end(fs.readFileSync(f));
});
let bad = 0; const ok = (name, yes, got) => { if (!yes) bad++; console.log(yes ? "ok  " : "FAIL", name, yes ? "" : JSON.stringify(got)); };
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const b = await chromium.launch(process.argv[3] ? { executablePath: process.argv[3] } : {}), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errors = [];
  p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
  await p.route(/^https:/, r => r.abort());                         // no service is asked anything
 p.setDefaultTimeout(5000);
  // most checks are about the form and the toolbar: the panel opens ready to edit, with the sidebar closed. What's new in 0.20.0 has checks of its own at the end
  await p.addInitScript(() => addEventListener("load", () => { if (window.asIs) return; const was = openPanel; openPanel = (id, isNew) => { was(id, isNew); if (!isNew && !ui.editing && !$("edit-btn").hidden) $("edit-btn").click(); }; ui.side = false; render(); }));
  const url = `http://127.0.0.1:${server.address().port}/`, wait = ms => p.waitForTimeout(ms), ev = (f, x) => p.evaluate(f, x);
  // the welcome page: on a first start, never again after it's been left, and its choices are the real settings
  await p.goto(url); await wait(400);
  ok("a first start opens the welcome page", await ev(() => $("welcome").open && $("main").inert));
  await p.click('.choice:has-text("Music")'); await p.click('.choice:has-text("Yen")'); await p.click("#welcome-next");
  await p.click('#welcome-body .tile-btn:has-text("Washi")'); await p.click("#welcome-next"); await p.click("#welcome-next");
  await p.setInputFiles("#welcome-body input[type=file]", { name: "mine.csv", mimeType: "text/csv", buffer: Buffer.from("Title,Platform\nIco,PlayStation 2\n") }); await wait(300);
  ok("an import on the welcome page is counted", await ev(() => /Games 1/.test(document.querySelector(".welcome-have").textContent)), await ev(() => document.querySelector(".welcome-have")?.textContent));
  await ev(() => document.querySelectorAll("dialog:modal").forEach(d => d.close())); await p.click("#welcome-next"); await p.click("#welcome-next");
  ok("its choices are kept", await ev(() => !$("welcome").open && !$("main").inert && ui.theme === "washi" && ui.money.cur === "JPY" && ui.hiddenCols.join() === "music"), await ev(() => [ui.theme, ui.money.cur, ui.hiddenCols]));
  await ev(() => localStorage.removeItem("ma-library")); await p.reload(); await wait(300);
  ok("it doesn't come back by itself", await ev(() => !$("welcome").open)); await ev(() => { openSettings("library"); $("welcome-again").click(); });
  await p.evaluate(async () => { lib.games.push({ id: "g1", title: "Ico", platform: "PlayStation 2" }); render(); Welcome.close(); }); await wait(500);
  ok("the globe comes in with a wave", await ev(() => $("wall").classList.contains("waving") && $("wall").classList.contains("globe"))); await wait(2400);
  ok("and nothing of the wave stays", await ev(() => !document.querySelector(".wave") && !$("wall").classList.contains("waving") && +document.querySelector(".tile.center").style.opacity > .9), await ev(() => document.querySelector(".tile.center")?.style.opacity));
  { const pick = p.waitForEvent("filechooser"); await ev(() => { openSettings("themes"); $("tiles-import").click(); }); await (await pick).setFiles({ name: "sea.css", mimeType: "text/css", buffer: Buffer.from(":root { --background: #012; --foreground: #eef; }") }); await wait(300); }
  ok("a theme can be imported from a file", await ev(() => ui.themes.length === 1 && ui.theme === ui.themes[0].id && Look.nameOf(ui.themes[0].css) === "sea")); await ev(() => $("welcome-again").click());
  ok("names that other databases write differently are the same", await ev(() => [["Final Fantasy VII Dirge of Cerberus", "Dirge of Cerberus: Final Fantasy VII"], ["Pro Evolution Soccer 2011", "PES 2011: Pro Evolution Soccer"], ["Resident Evil 4", "Resident Evil 4 (2023)"]].every(([a, b]) => wordBag(a) === wordBag(b)) && wordBag("FIFA 10") !== wordBag("FIFA 11")));
  ok("a list's scroll bar has its own space, and a row's state isn't text to select", await ev(() => { const d = document.createElement("div"); d.style.cssText = "width:9rem;height:4rem;overflow:auto"; d.innerHTML = '<div style="height:20rem"><div class="batch-row"><i></i><i></i><i></i><span class="tag">Check</span></div></div>'; document.body.append(d); const w = getComputedStyle(d, "::-webkit-scrollbar").width, c = getComputedStyle(d.querySelector(".tag")).cursor; d.remove(); return [w, c].join(); }) === "10px,default");
  ok("a console's model without its colour and size", await ev(() => ["Metallic Silver Nintendo DS Lite", "Playstation 4 Pro 1TB Console", "New Nintendo 3DS LL Metallic Blue", "Black GameBoy Player", "Game Boy Light", "Game Boy Color"].map(consoleModel).join("|") === "Nintendo DS Lite|PlayStation 4 Pro|New Nintendo 3DS XL|Game Boy Player|Game Boy Light|Game Boy Color"), await ev(() => consoleModel("Game Boy Light")));
  ok("Settings opens it again", await ev(() => $("welcome").open && !settings.open)); await ev(() => { localStorage.clear(); localStorage.setItem("ma-ui", '{"welcomed":true}'); }); await p.reload(); await wait(400);


  // windows close with their Cancel button, under the content policy
  await ev(() => { ui.auto = false; lib.games.push({ id: "a", title: "Alpha", platform: "PlayStation 2", price: 10, priceCur: "EUR", added: today() }); ui.view = "list"; render(); openPanel("a"); });
  for (const [open, dlg] of [["sell", "sale"], ["scan-btn", "scan"]]) { await p.click("#" + open); await p.click(`#${dlg} [data-close]`); ok(`Cancel closes ${dlg}`, await ev(d => !$(d).open, dlg)); }

  // numbers in other countries' spelling
  const n = await ev(() => [["1.234,56", 1], ["1,234.56", 1], ["€ 12,50", 1], ["12.5", 1], ["1.234", 1], ["1,234", 0], ["8.125", 0], ["1.234.567", 1], ["0.125", 1], ["-5,5", 1], ["abc", 1]].map(([t, c]) => readNumber(t, !!c)));
  ok("numbers", JSON.stringify(n) === JSON.stringify([1234.56, 1234.56, 12.5, 12.5, 1234, 1234, 8.125, 1234567, .125, -5.5, null]), n);

  // a CSV never carries a formula, and comes back as it was
  const titles = ["=1+1", "+Anima", "@home", "-Minus", "'=x", "It's, \"quoted\"", "Plain"];
  const csv = await ev(async t => {
    const entries = t.map((title, k) => ({ colKey: "games", item: { id: "f" + k, title, price: 1234.5, priceCur: "EUR", added: today() } })), text = toCSV(["games"], entries);
    lib.games = []; offerCovers = () => {}; await importCSV(text); return { text, back: lib.games.map(i => i.title), price: lib.games[0].price };
  }, titles);
  ok("CSV comes back whole", JSON.stringify(csv.back) === JSON.stringify(titles) && csv.price === 1234.5, csv);
  ok("CSV holds no formula", !/(^|,|\n)"?[=+@-]/m.test(csv.text), csv.text);

  // a PriceCharting barcode brings its dollars as dollars
  const pc = await ev(async () => { const i = { id: "pc", title: "Beta", added: today() }; lib.games.push(i);
    await fillFrom(i, { title: "Beta", fields: { platform: "PlayStation 2", pcId: "77", value: 20, valueCur: "USD", valueAuto: true, valueOn: today() } }, "games", true); return i; });
  ok("PriceCharting value keeps its currency", pc.value === 20 && pc.valueCur === "USD" && pc.pcId === "77" && pc.valueAuto === true, pc);
  const typed = await ev(async () => { const i = { id: "pd", title: "Beta", value: 5, valueCur: "EUR", valueAuto: false, added: today() };
    await fillFrom(i, { title: "Beta", fields: { pcId: "77", value: 20, valueCur: "USD", valueAuto: true } }, "games", true); return i; });
  ok("a typed value stays", typed.value === 5 && typed.valueCur === "EUR" && typed.valueAuto === false, typed);

  // what was typed is saved when the panel closes straight away
  await ev(async () => { await saving; openPanel("pc"); }); await p.fill('#form [name="edition"]', "Platinum"); await ev(() => closePanel()); await wait(60);
  ok("an edit is saved at once on closing", await ev(() => JSON.parse(localStorage.getItem("ma-library")).games.find(i => i.id === "pc").edition === "Platinum"));
  // many changes in a row: the last one is on disk, with few writes
  const w = await ev(async () => { let c = 0; const was = Store.save; Store.save = async l => { c++; await new Promise(r => setTimeout(r, 20)); return was(l); }; for (let k = 0; k < 30; k++) { lib.games[0].notes = "n" + k; persist(); } await persist(); Store.save = was; return [c, JSON.parse(localStorage.getItem("ma-library")).games[0].notes]; });
  ok("saves are gathered", w[0] <= 3 && w[1] === "n29", w);
  // a picture given to a new item that's never added goes again
  const draft = await ev(async () => { openPanel(null, true); ui.draft.title = "Never"; await setCover(ui.draft, await shrink(await (await new Promise(r => { const c = document.createElement("canvas"); c.width = c.height = 9; c.getContext("2d"); c.toBlob(r); })))); const name = ui.draft.cover, had = !!localStorage.getItem("ma-cover-" + name); closePanel(); await new Promise(r => setTimeout(r, 50)); return [had, localStorage.getItem("ma-cover-" + name)]; });
  ok("an abandoned picture is removed", draft[0] && draft[1] === null, draft);
  // moving a new item to another tab keeps it
  const mv = await ev(async () => { lookupItem = async () => {}; openPanel(null, true); ui.draft.title = "Moved"; await moveTo(ui.draft, "games", "movies"); const r = [ui.col, ui.isNew, ui.draft.title]; closePanel(); ui.col = "games"; render(); return r; });
  ok("a new item moves to another tab", mv.join() === "movies,true,Moved", mv);

  // themes: the toolbar's menu, then one of your own: written as CSS, previewed, kept after a restart, changed and cancelled, removed
  const ground = () => ev(() => getComputedStyle(document.body).backgroundColor), look = () => ev(() => [ui.theme, document.documentElement.dataset.theme || ""].join(" "));
  ok("a new install starts with Hakobune", await look() === "hakobune dark", await look());
  await p.click("#theme-btn"); ok("the menu lists the themes, without VHS", await ev(() => [...document.querySelectorAll("#theme-rows .menu-t")].map(b => b.textContent).join()) === "Hakobune,Washi,Sumi,Yoru,Tsubaki,Cyberpunk");
  await p.click('#theme-rows [data-theme="washi"]'); ok("the toolbar's menu changes the theme", await look() === "washi light", await look());
  await p.keyboard.press("Escape"); await p.click("#settings-btn"); await p.click('[data-tab="about"]'); for (let k = 0; k < 5; k++) await p.click("#about-mark", { delay: 5 }); ok("five taps on the mark put VHS on", await look() === "vhs vhs", await look());
  await ev(() => settings.close()); await p.click("#theme-btn"); await p.click('#theme-rows [data-theme="sumi"]'); ok("and the menu takes it off", await look() === "sumi dark", await look());
  await p.keyboard.press("Escape"); ok("Esc closes the theme menu", await ev(() => $("theme-menu").hidden));
  const css = '/* @name: Mine */\n@media all { .search, .x:is(.y, .z) { letter-spacing: 3px; } }\n:root { --background: #eceff4; --foreground: #2e3440; --primary: oklch(0.6 0.1 240); }\n.dark { --background: #2e3440; --foreground: #eceff4; --card: 220 16% 22%; }\n.btn { font-style: italic; }';
  await p.emulateMedia({ colorScheme: "dark" }); await p.click("#theme-btn"); await p.click("#theme-new"); ok("a new theme starts as a copy of the one that's on", await ev(() => Look.nameOf($("sheet-css").value) === "My theme" && $("sheet-css").value.includes(/--primary: (#\w+)/.exec(BUILT_THEMES.find(t => t.id === "sumi").css)[0]))); await p.fill("#sheet-css", css); await wait(350);
  ok("a theme is previewed while it's written, and brings its name", await ground() === "rgb(46, 52, 64)" && await p.inputValue("#sheet-name") === "Mine", await ground());
  for (const [bad, why] of [["@import 'x.css'; :root{--a:b}", "@import"], [":root{--background:red} body{background:url(https://x.y/z.png)}", "url()"], ["body{color:red}", "no tokens"], [":root{--background:u\\72l(https://x.y/z)}", "an escaped url()"]]) {
    await p.fill("#sheet-css", bad); await wait(260); ok(`a theme with ${why} is refused`, await ev(() => $("sheet-save").disabled && $("sheet-note").textContent.length > 10)); }
  await p.fill("#sheet-css", css); await wait(260); await p.click("#sheet-save"); await p.reload(); await wait(400);
  ok("your own theme is kept", await ground() === "rgb(46, 52, 64)" && await ev(() => document.documentElement.dataset.theme === "dark" && Look.nameOf(ui.themes[0].css) === "Mine" && getComputedStyle(document.querySelector(".btn")).fontStyle === "italic" && getComputedStyle($("q")).letterSpacing === "3px"));
  await p.emulateMedia({ colorScheme: "light" }); await wait(100); ok("your own theme follows the system", await ground() === "rgb(236, 239, 244)", await ground());
  await p.click("#settings-btn"); await p.click('[data-tab="themes"]'); await p.click("[data-edit]"); await p.fill("#sheet-css", ":root { --background: #ff0000; }"); await wait(260); const tried = await ground(); await p.keyboard.press("Escape");
  ok("changing a theme can be cancelled", tried === "rgb(255, 0, 0)" && await ground() === "rgb(236, 239, 244)", tried);
  await p.click("#settings-btn"); await p.click("[data-remove]"); await p.click("[data-remove]"); ok("a theme can be removed", await ev(() => !ui.themes.length && ui.theme === "hakobune" && !$("own-rules")));
  for (const k of await ev(() => navTabs.map(b => b.dataset.tab))) { await p.click(`[data-tab="${k}"]`); ok(`Settings shows ${k}, alone and without a sideways scroll`, await ev(k => !$("sp-" + k).hidden && document.querySelectorAll(".settings section:not([hidden])").length === 1 && $("settings-body").scrollWidth <= $("settings-body").clientWidth, k)); }
  await ev(() => settings.close()); await p.click("#settings-btn"); ok("Settings opens where it was left", await ev(() => !$("sp-about").hidden)); await ev(() => settings.close());
  ok("looks from 0.8.0 carry over", await ev(() => { const a = Look.prefs({ theme: "dark" }), b = Look.prefs({ theme: "own-1", themes: [{ id: "own-1", name: "Nord", bg: "#2e3440", surface: "#3b4252", ink: "#eceff4", accent: "#88c0d0" }] }), c = Look.prefs({ theme: "vhs" });
    return a.theme === "sumi" && Look.prefs({ theme: "light" }).theme === "washi" && Look.prefs({ theme: "standard", mode: "light" }).theme === "washi" && Look.prefs({ theme: "crystal", mode: "system" }).theme === "hakobune" && Look.prefs({ theme: "old-kyle" }).theme === "tsubaki" && Look.prefs({}).theme === "hakobune" && Look.nameOf(b.themes[0].css) === "Nord" && !Look.read(b.themes[0].css).problem && b.theme === "own-1" && c.theme === "vhs"; }));

  // every view in every look: no errors, nothing wider than the window
  await ev(() => { for (const c in COLLECTIONS) { const base = k => ({ id: c + k, title: "Item " + k, platform: "PlayStation 2", condition: "Good", price: 5 + k, priceCur: "EUR", ...(k < 4 ? { lentTo: "Alexandros Papadopoulos", dueOn: "2020-01-01" } : {}), value: 9, valueCur: "EUR", added: today(), boughtOn: `20${10 + k % 10}-03-01` }); lib[c] = Array.from({ length: 60 }, (_, k) => ({ ...base(k), ...(k > 50 ? { wish: true, target: 9, targetCur: "EUR" } : k > 40 ? { sold: true, soldFor: 20, soldForCur: "EUR", soldOn: today() } : {}) })); } });
  const wide = [];
  for (const theme of ["hakobune", "washi", "vhs"]) for (const width of [420, 640, 840, 1100, 1600]) {
    await p.setViewportSize({ width, height: 800 });
    for (const col of ["games", "consoles", "movies", "music", "books", "comics"]) for (const view of ["wall", "grid", "list", "board", "stats"]) for (const shelf of ["owned", "wish", "loans", "sold"]) {
      const over = await ev(([theme, col, view, shelf]) => { Object.assign(ui, { theme, col, view, shelf }); applyTheme(); render(); return document.documentElement.scrollWidth - innerWidth; }, [theme, col, view, shelf]);
      if (over > 0) wide.push([theme, width, col, view, shelf, over].join(" "));
    }
  }
  ok("fits in every look and width", !wide.length, wide.slice(0, 8));

  // Sort is a button with a menu, on a phone too
  await p.setViewportSize({ width: 402, height: 716 });
  const sorted = await ev(async () => {
    Object.assign(ui, { theme: "hakobune", col: "games", view: "list", shelf: "owned", list: "all" }); applyTheme(); const keep = [lib.games, { ...ui.sort }, { ...ui.dir }];
    lib.games = ["B", "A", "C"].map((t, k) => ({ id: "srt" + k, title: t, added: `2026-01-0${k + 1}` })); render();
    const names = () => visible().map(i => i.title).join(""), pick = k => $("sort-menu").querySelector(`[data-sort="${k}"]`).click(), out = [$("sort").offsetWidth > 30]; $("sort").click();
    ui.sort = {}; ui.dir = {}; pick("added"); out.push(names()); pick("title"); out.push(names()); pick("title"); out.push(names(), !$("sort-menu").hidden); $("sort").click(); out.push($("sort-menu").hidden);
    [lib.games, ui.sort, ui.dir] = keep; render(); return out;
  });
  ok("Sort opens a menu; the same pick turns the order", JSON.stringify(sorted) === '[true,"CAB","ABC","CBA",true,true]', sorted);

  // scores are facts: on the poster and in Backlog, never in a box to type in
  const facts = await ev(async () => {
    const keep = [lib.movies, ui.keys, ask], out = [], film = { id: "fct", title: "Fact", kind: "Movie", status: "Watched", rating: 4.5, imdb: 6.8, rt: 73, tmdb: 66, imdbId: "tt0000001" };
    lib.movies = [film, { id: "fc2", title: "Later", status: "To watch", imdb: 7 }, { id: "fc3", title: "Plain", status: "Watched", rating: 3 }]; Object.assign(ui, { col: "movies", view: "grid", shelf: "owned", list: "all" }); render();
    const card = id => document.querySelector(`.card[data-id="${id}"]`); out.push(card("fct").querySelector(".marks").textContent, card("fc2").querySelector(".cover > .prog.todo").title, card("fct").querySelectorAll(".marks").length, card("fc3").querySelector(".marks").textContent);
    openPanel("fct"); out.push(document.querySelectorAll('#fields :is([name="imdb"], [name="rt"], [name="tmdb"])').length, $("panel-scores").textContent);
    ui.keys = { omdb: "k", tmdb: "k" }; ask = async u => /omdbapi/.test(u) ? { imdbRating: "8.1", Ratings: [{ Source: "Rotten Tomatoes", Value: "91%" }], imdbID: "tt0000002" } : { movie_results: [{ vote_average: 7.84, vote_count: 9 }] };
    const box = $("form").elements.imdbId; box.value = "tt0000002"; box.dispatchEvent(new Event("input", { bubbles: true })); box.dispatchEvent(new Event("change", { bubbles: true })); await new Promise(r => setTimeout(r, 100)); out.push([film.imdb, film.rt, film.tmdb].join());
    closePanel(); ui.view = "board"; render(); out.push(document.querySelector(".line .line-s")?.textContent);
    ui.view = "grid"; render(); const press = k => document.querySelector(`[data-mark="${k}"]`).click(); press("imdb"); press("prog"); out.push(card("fct").querySelector(".marks").textContent); press("imdb"); press("prog"); out.push(document.querySelectorAll('[data-mark][aria-pressed="true"]').length, !document.querySelector(".cover .marks"), getComputedStyle(document.querySelector(".tabs button"), "::before").content); [lib.movies, ui.keys, ask] = keep; ui.col = "games"; ui.view = "list"; render(); return out;
  });
  ok("scores are facts, on posters and in Backlog", JSON.stringify(facts) === '["4.5IMDb6.8RT73%TMDB66%","To watch",1,"★ 3",0,"IMDb6.8RT73%TMDB66%","8.1,91,78","IMDb7.0","4.5RT91%TMDB78%",5,true,"none"]', facts);

  // Stats: boxes move, change width, hide and come back, kept per tab; rows stay full
  const st = await ev(() => {
    const was = [lib.games, ui.stats], out = [], ids = () => [...document.querySelectorAll("[data-box]")].map(e => e.dataset.box), box = id => document.querySelector(`[data-box="${id}"]`), press = (id, how) => box(id).querySelector(`[data-how="${how}"]`).click(), saved = () => JSON.parse(localStorage.getItem("ma-ui")).stats;
    lib.games = Array.from({ length: 8 }, (_, k) => ({ id: "st" + k, title: "Stat " + k, platform: k % 2 ? "Wii" : "NES", status: "Finished", rating: 4, genre: "Action", year: 1990 + k, region: "PAL", price: 10, priceCur: "EUR", value: 12 + k, valueCur: "EUR", boughtOn: `2024-0${k + 1}-10` })); ui.stats = {};
    Object.assign(ui, { col: "games", view: "stats", shelf: "owned", list: "all" }); render(); out.push(ids()[0], document.querySelectorAll(".st-slide:not([inert]) .st-flow").length, document.querySelectorAll(".st-tools").length); $("st-arrange").click();
    const before = ids(), [a, b] = before.slice(3, 5); box(b).querySelector(".st-grip").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); out.push(ids()[3] === b && ids()[4] === a, saved().games.length >= before.length);
    press(b, "more"); out.push(saved().games.find(o => o.id === b).w); press(b, "hide"); out.push(ids().includes(b)); document.querySelector(`[data-add="${b}"]`).click(); out.push(ids().at(-1) === b);
    const cols = +$("stats").querySelector(".st-wall").style.gridTemplateColumns.match(/\d+/)[0]; let left = 0, gaps = 0; for (const e of document.querySelectorAll("[data-box]")) { const n = +e.style.gridColumn.match(/\d+/)[0]; if (!left) left = cols; if (n > left) { gaps++; left = cols; } left -= n; } out.push(gaps + left);
    document.querySelector("[data-graph=Phases]").click(); out.push(ui.stats.graph === "Phases" && document.querySelector(".st-slide:not([inert])").dataset.t === "Phases" && document.querySelector(".st-sub").hidden); render(); out.push(document.querySelector(".st-slide:not([inert])").dataset.t); document.querySelector("[data-graph=Lines]").click();
    $("st-reset").click(); out.push(ids().join() === before.join(), saved().games === undefined); $("st-arrange").click(); [lib.games, ui.stats] = was; ui.view = "list"; render(); return out;
  });
  ok("Stats can be arranged", JSON.stringify(st) === '["worth",2,0,true,true,3,false,true,0,true,"Phases",true,true]', st);

  // an edit swaps its own card and leaves every other one where it was; a new order still moves them
  const swap = await ev(() => {
    const was = lib.games, sort = ui.sort.games; lib.games = ["A", "B", "C", "D"].map(t => ({ id: "sw" + t, title: t, rating: 1 })); Object.assign(ui, { col: "games", view: "grid", shelf: "owned", list: "all" }); ui.sort.games = "title"; delete ui.dir.games; render();
    const ids = () => [...$("grid").children].map(e => e.dataset.id.slice(2)).join(""), first = [...$("grid").children]; lib.games[1].rating = 5; render(); const now = [...$("grid").children], out = [ids(), now.map((e, k) => e === first[k]).join()];
    lib.games[0].title = "Z"; render(); out.push(ids()); lib.games = was; ui.sort.games = sort; render(); return out;
  });
  ok("an edit redraws only its own card", JSON.stringify(swap) === '["ABCD","true,false,true,true","BCDA"]', swap);

  // two fingers zoom the Wall
  await p.setViewportSize({ width: 402, height: 716 });
  const zoomed = await ev(async () => {
    Object.assign(ui, { theme: "hakobune", col: "games", view: "wall", shelf: "owned" }); applyTheme(); render(); await new Promise(r => setTimeout(r, 200));
    const w = $("wall"), r = w.getBoundingClientRect(), y = r.top + 200, go = (type, id, x) => w.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: "touch", isPrimary: id === 11, clientX: x, clientY: y, button: type === "pointermove" ? -1 : 0 }));
    const size = () => Math.max(...[...document.querySelectorAll(".tile")].map(t => t.getBoundingClientRect().width)), out = [size()];
    const two = (a, b) => { go("pointerdown", 11, 200 - a); go("pointerdown", 12, 200 + a); for (let k = 1; k <= 10; k++) { const h = a + (b - a) * k / 10; go("pointermove", 11, 200 - h); go("pointermove", 12, 200 + h); } go("pointerup", 12, 200 + b); go("pointerup", 11, 200 - b); };
    two(150, 15); await new Promise(r => setTimeout(r, 500)); out.push(size()); two(15, 180); await new Promise(r => setTimeout(r, 500)); out.push(size()); return [...out, !!ui.sel];
  });
  ok("two fingers zoom the Wall out and back in", zoomed[1] < zoomed[0] * .4 && zoomed[2] > zoomed[1] * 3 && !zoomed[3], zoomed);

  // a globe at rest is one picture (a hidden tab loses the covers one by one); it goes when the Wall moves
  const stills = await ev(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), g = lib.games[0], was = [g.cover, g.shape], c = h("canvas", { width: 60, height: 80 }), x = c.getContext("2d"); x.fillStyle = "#f00"; x.fillRect(0, 0, 60, 80);
    for (const s of "sl") copies.set(`still-test.png|${s}|`, Promise.resolve(c.toDataURL())); urls.set("still-test.png", c.toDataURL()); g.cover = "still-test.png"; g.shape = .75; render(); await wait(300);
    const w = $("wall"), ph = w.querySelector(".photo"), wheel = d => w.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: d, clientX: 200, clientY: 400 })), out = [ph.hidden];
    for (let k = 0; k < 14; k++) wheel(240); for (let k = 0; k < 40 && ph.hidden; k++) await wait(100); out.push(ph.hidden);
    const px = ph.getContext("2d").getImageData(0, 0, ph.width, ph.height).data; let red = 0; for (let k = 0; k < px.length; k += 4) if (px[k] > 120 && px[k + 1] < 40 && px[k + 3] > 120) red++; out.push(red > 200);
    wheel(-240); await wait(60); out.push(ph.hidden); for (let k = 0; k < 14; k++) wheel(-240); await wait(900); out.push(ph.hidden);
    [g.cover, g.shape] = was; if (!was[0]) delete g.cover; if (!was[1]) delete g.shape; for (const s of "sl") copies.delete(`still-test.png|${s}|`); urls.delete("still-test.png"); render(); return out;
  });
  ok("a globe at rest is one still picture until it moves", JSON.stringify(stills) === "[true,false,true,true,true]", stills);

  // filters: ticks widen a field, fields narrow each other
  await p.setViewportSize({ width: 1400, height: 900 });
  // the globe answers a click while it still turns slowly after a spin. A press on a fast one only stops it
  { const zoomOut = () => ev(() => { closePanel(); for (let k = 0; k < 15; k++) $("wall").dispatchEvent(new KeyboardEvent("keydown", { key: "-", bubbles: true })); }), spin = async ms => { const b = await ev(() => { const r = $("wall").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.mouse.move(b[0] - 100, b[1]); await p.mouse.down(); for (let k = 1; k <= 8; k++) await p.mouse.move(b[0] - 100 + k * 25, b[1]); await p.mouse.up(); await wait(ms); const turning = await ev(() => $("wall").classList.contains("moving")); await p.mouse.move(b[0], b[1]); await p.mouse.down(); await p.mouse.up(); await wait(50); const open = await ev(() => { const o = !!ui.sel; closePanel(); return o; }); await wait(1800); return [turning, open]; };
    await zoomOut(); await wait(1500); const slow = await spin(550); ok("the globe can be clicked while it still turns slowly", slow[0] && slow[1], slow);
    await ev(() => { for (let k = 0; k < 15; k++) $("wall").dispatchEvent(new KeyboardEvent("keydown", { key: "0", bubbles: true })); }); await wait(1200); }
  // a second press while the Wall glides to an opened cover doesn't stop it on the way
  { await wait(500); const zoom = d => ev(d => { for (let k = 0; k < 14; k++) $("wall").dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: d, clientX: 400, clientY: 400 })); }, d); await ev(() => openPanel(document.querySelector(".tile.center").dataset.id)); await zoom(240); await wait(1800); const other = await ev(() => { const mid = document.querySelector(".tile.center"), w = $("wall").getBoundingClientRect(), t = [...document.querySelectorAll(".tile")].find(t => { const r = t.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return t.style.display !== "none" && t.dataset.id !== mid.dataset.id && x > w.left + 5 && x < w.right - 5 && document.elementFromPoint(x, y)?.closest(".tile") === t; }), r = t.getBoundingClientRect(); return [t.dataset.id, r.left + r.width / 2, r.top + r.height / 2]; });
    await p.mouse.move(other[1], other[2]); await p.mouse.down(); await p.mouse.up(); await wait(120); await p.mouse.down(); await p.mouse.up(); await wait(1600); const at = await ev(() => [ui.sel, document.querySelector(".tile.center").dataset.id]); ok("a double click on the globe brings that cover to the middle", at[0] === other[0] && at[1] === other[0], [other[0], ...at]); await zoom(-240); await ev(() => closePanel()); await wait(900); }
  await ev(() => { closePanel(); ui.picked.clear(); ui.show = {}; Object.assign(ui, { theme: "sumi", col: "games", shelf: "owned", view: "board", list: "", q: "" }); if ($("q")) $("q").value = "";
    const g = (id, title, platform, status, rating, year) => ({ id, title, platform, status, rating, year, added: today() });
    lib.games = [g("g1", "One", "PlayStation 2", "Backlog", 5, 2001), g("g2", "Two", "PlayStation 2", "Finished", 4, 2003), g("g3", "Three", "PlayStation 3", "Backlog", 2, 2008), g("g4", "Four", "Wii", "Backlog", 0, 2009), g("g5", "Five", "Wii", "Playing", 4, 2010), g("g6", "Six", "Wii", "", 0, 0)]; applyTheme(); render(); });
  const fl = await ev(() => { const t = (k, v) => { filterNow().ticks[k] = v; return visible().map(i => i.id).sort().join(); }, r = [t("platform", ["PlayStation 2", "PlayStation 3"]), t("status", ["Backlog"])]; filterNow().rating = 4; r.push(visible().map(i => i.id).join()); ui.show = {}; filterNow().from = 2009; r.push(visible().map(i => i.id).sort().join()); ui.show = {}; r.push(t("status", [""])); ui.show = {}; render(); return r; });
  ok("filters combine", JSON.stringify(fl) === JSON.stringify(["g1,g2,g3", "g1,g3", "g1", "g4,g5", "g6"]), fl);
  await p.click("#show"); await p.click('#filter-menu [data-key="platform|Wii"]'); ok("the Filter button counts", await ev(() => $("show-n").textContent === "1" && visible().length === 3)); await p.click('#filter-menu [data-key="clear"]'); await p.keyboard.press("Escape");
  ok("Clear all clears", await ev(() => !filterCount() && $("filter-menu").hidden && visible().length === 6));

  // Up next: added, dragged, moved with keys, started, finished, undone in bulk
  const line = () => ev(() => queue().map(i => i.id).join()), lanes = () => ev(() => ["now", "next", "wait"].map(k => [...$("lane-" + k).children].map(e => e.dataset.id).join("+")).join("|"));
  ok("the Backlog view has its three lists", await lanes() === "g5||g4+g1+g3", await lanes());
  for (const id of ["g1", "g3", "g4"]) { await p.click(`#lane-wait [data-id="${id}"] [data-do="add"]`); await wait(40); } ok("added to Up next in order", await line() === "g1,g3,g4", await line());
  const c1 = await p.locator('#lane-next [data-id="g4"] .grip').boundingBox(), c2 = await p.locator('#lane-next [data-id="g1"]').boundingBox();
  await p.mouse.move(c1.x + 8, c1.y + 8); await p.mouse.down(); await p.mouse.move(c1.x + 8, c2.y + 30, { steps: 5 }); await p.mouse.move(c1.x + 8, c2.y + 4, { steps: 5 }); await p.mouse.up(); await wait(80); ok("dragged to the top", await line() === "g4,g1,g3", await line());
  await p.focus('#lane-next [data-id="g4"] .grip'); await p.keyboard.press("ArrowDown"); await wait(60); ok("moved with the arrow keys", await line() === "g1,g4,g3", await line());
  // between the lists: dragged by the line itself with a mouse, with buttons and with the arrow keys
  const drag = async (id, to, up = true) => { const a = await p.locator(`.line[data-id="${id}"] .line-t`).boundingBox(), b = await p.locator(`.lane:has(#lane-${to}) h2`).boundingBox(); await p.mouse.move(a.x + 20, a.y + 8); await p.mouse.down(); await p.mouse.move(a.x + 40, a.y + 12, { steps: 3 }); await p.mouse.move(b.x + 40, b.y + 50, { steps: 6 }); if (up) await p.mouse.up(); else { await p.keyboard.press("Escape"); await p.mouse.up(); } await wait(220); };
  const was = await lanes(); await drag("g5", "wait"); ok("dragged from Playing now to Backlog", await lanes() === "|g1+g4+g3|g5" && await ev(() => !ui.sel && !document.querySelector(".ghost, .line-gap")), await lanes());
  await drag("g5", "now", false); ok("Esc lets go of it where it was", await lanes() === "|g1+g4+g3|g5", await lanes());
  await drag("g5", "now"); ok("and from Backlog to Playing now", await lanes() === was, await lanes());
  await p.click('#lane-now [data-id="g5"] [data-do="back"]'); await wait(60); await p.click('#lane-wait [data-id="g5"] [data-do="start"]'); await wait(60); ok("the buttons do the same", await lanes() === was, await lanes());
  await p.focus('#lane-now [data-id="g5"] .grip'); await p.keyboard.press("ArrowRight"); await wait(60); const mid = await lanes(); await p.keyboard.press("ArrowLeft"); await wait(60); ok("so do the arrow keys", mid === "|g1+g4+g3+g5|" && await lanes() === was, [mid, await lanes()]);
  await p.click('#lane-next [data-id="g1"] [data-do="start"]'); await wait(60); ok("Start moves it to Playing", await ev(() => lib.games[0].status === "Playing" && !lib.games[0].next) && await line() === "g4,g3", await line());
  await p.click('#lane-now [data-id="g1"] [data-do="finish"]'); await wait(60); ok("Finished sets the date", await ev(() => lib.games[0].status === "Finished" && lib.games[0].finishedOn === today()));
  ok("the order is kept on disk", await ev(() => JSON.parse(localStorage.getItem("ma-library")).games.filter(i => i.next).sort((a, b) => a.next - b.next).map(i => i.id).join() === "g4,g3"));
  ok("Up next is in the CSV", await ev(() => { const t = toCSV(["games"], lib.games.map(item => ({ colKey: "games", item }))); return /Up next/.test(t.split("\n")[0]); }));
  await p.click("#pick-btn"); const picks = new Set();
  if (await ev(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) await p.emulateMedia({ reducedMotion: "no-preference" });
  if (await p.textContent("#pick-name")) await p.click("#pick-again");
  ok("the pick stays secret while the covers rush by", await ev(() => !$("pick-name").textContent && $("pick-start").disabled && document.querySelectorAll(".reel-cell").length === 46));
  await p.click("#reel"); await wait(600); ok("a click skips to the pick, in the middle", await ev(() => { const a = document.querySelector(".won").getBoundingClientRect(), b = $("reel").getBoundingClientRect(); return !$("pick-start").disabled && Math.abs(a.left + a.width / 2 - b.left - b.width / 2) < 2; }));
  await p.click("#pick-again"); await wait(5700); ok("it stops by itself", await ev(() => !!$("pick-name").textContent && !!document.querySelector(".won")));
  await p.keyboard.press("Escape"); await p.click("#pick-btn"); for (let k = 0; k < 2; k++) { await p.click("#pick-again"); picks.add(await p.textContent("#pick-name")); await p.click("#pick-again"); } ok("Pick for me only picks what waits, each once", [...picks].sort().join() === "Four,Three", [...picks]); await p.keyboard.press("Escape");
  await ev(() => { ui.view = "list"; render(); for (const i of lib.games) ui.picked.add(i.id); renderBulk(); $("bulk-queue").click(); }); await wait(80);
  ok("bulk leaves started and finished ones alone", await line() === "g4,g3,g6" && await ev(() => lib.games[1].status === "Finished" && lib.games[4].status === "Playing"), await line()); await ev(() => { ui.picked.clear(); renderBulk(); });
  ok("no Backlog view where nothing has a status", await ev(() => { ui.view = "board"; ui.col = "consoles"; render(); const r = viewNow() === "grid" && document.querySelector('.seg [data-view="board"]').hidden; ui.col = "games"; render(); return r; }));

  // undo after a delete, for one and for several; the covers wait for it
  await ev(async () => { $("toast").hidden = true; Store.getCover = async () => null; for (const n of ["u1.jpg", "u2.jpg"]) await Store.putCover(n, new Uint8Array([1])); lib.games = ["a", "b", "c"].map((id, k) => ({ id, title: "Game " + id, platform: "Wii", added: today(), ...(k < 2 ? { cover: `u${k + 1}.jpg` } : {}), ...(k === 1 ? { status: "Backlog", next: 1 } : {}) })); Object.assign(ui, { col: "games", view: "list", shelf: "owned", list: "all" }); render(); openPanel("b"); });
  const games = () => ev(() => lib.games.map(i => i.id).join()), disk = n => ev(n => !!localStorage.getItem("ma-cover-" + n), n);
  await p.click("#delete"); await p.click("#delete"); await wait(80); ok("deleted, its cover still there", await games() === "a,c" && await disk("u2.jpg"), await games());
  await p.click("#toast button"); await wait(80); ok("Undo puts it back in its place", await games() === "a,b,c" && await ev(() => lib.games[1].next === 1 && !localStorage.getItem("ma-trash") && JSON.parse(localStorage.getItem("ma-library")).games.length === 3), await games());
  await ev(() => { ui.picked.add("a"); ui.picked.add("b"); render(); }); await p.click("#bulk-delete"); await p.click("#bulk-delete"); await wait(80); const left = await games(); await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press("Control+z"); await wait(80);
  ok("Ctrl+Z brings several back", left === "c" && await games() === "a,b,c", [left, await games()]);
  await ev(() => openPanel("a")); await p.click("#delete"); await p.click("#delete"); await wait(60); await ev(() => openPanel("b")); await p.click("#delete"); await p.click("#delete"); await wait(60);
  ok("the next delete lets go of the one before", !await disk("u1.jpg") && await disk("u2.jpg")); await p.reload(); await wait(400); ok("and the next start clears the last", !await disk("u2.jpg") && await games() === "c" && await ev(() => !localStorage.getItem("ma-trash")));

  // already owned: said while typing, and never in the way
  await ev(() => { ui.auto = false; lib.games = [{ id: "a", title: "Pokémon: Version II", platform: "Wii", region: "PAL", added: today() }, { id: "w", title: "Wanted", platform: "Wii", wish: true, added: today() }, { id: "s", title: "Gone", sold: true, added: today() }]; lib.books = [{ id: "k", title: "It", author: "King", added: today() }]; Object.assign(ui, { col: "games", view: "list", shelf: "owned" }); render(); startAdd(); });
  const twin = () => ev(() => $("twin").hidden ? "" : $("twin").textContent), put = (k, v) => p.fill(`#fields [name="${k}"]`, v), button = () => p.textContent("#create");
  await put("title", "pokemon 2"); ok("already owned", /already have this.*Wii · PAL/.test(await twin()) && await button() === "Add another copy", [await twin(), await button()]);
  await put("platform", "PlayStation 2"); ok("another version", /another version/.test(await twin()) && await button() === "Add game", await twin());
  await put("title", "Wanted"); await put("platform", ""); ok("on the wishlist", /On your wishlist already/.test(await twin()), await twin()); await p.click("#twin .link"); ok("and opens from there", await ev(() => ui.shelf === "wish" && ui.sel === "w" && !ui.isNew));
  await ev(() => { closePanel(); showShelf("owned", "all"); startAdd(); }); await put("title", "Gone"); ok("a sold one doesn't count", !await twin());
  ok("a book by someone else doesn't count", await ev(() => twinsOf("books", { title: "It", author: "Other" }).length === 0 && twinsOf("books", { title: "it" }).length === 1 && twinsOf("games", { title: "箱" }).length === 0));

  // somebody quick, or a slow computer: the title takes the cursor only while no other field has it
  await ev(() => { closePanel(); startAdd(); document.querySelector(".tags input").focus(); }); await wait(150); ok("the cursor stays in a field that's in use", await ev(() => document.activeElement === document.querySelector(".tags input")));
  await ev(() => { closePanel(); startAdd(); }); await wait(150); ok("otherwise it goes to the title", await ev(() => document.activeElement === $("form").elements.title));

  // tags: typed, taken off, one spelling, filtered, in bulk, in a CSV and back
  await put("title", "Tagged"); await p.fill(".tags input", "Co-op"); await p.keyboard.press("Enter"); await p.locator(".tags input").pressSequentially("signed, co-OP,"); ok("Enter and commas add tags, once each", await ev(() => ui.isNew && ui.draft.tags === "Co-op, signed"), await ev(() => ui.draft?.tags));
  await p.keyboard.press("Backspace"); await p.fill(".tags input", "Left <b>over"); await p.click("#create"); await wait(60); ok("what's still typed is kept", await ev(() => current()?.tags === "Co-op, Left <b>over"), await ev(() => current()?.tags));
  await p.click('.tag-chip button[aria-label*="Left"]'); ok("× takes one off, and it's saved", await ev(() => JSON.parse(localStorage.getItem("ma-library")).games.at(-1).tags === "Co-op"));
  await ev(() => { closePanel(); ui.picked.add("a"); render(); }); await p.fill("#bulk-tags", "CO-OP, gift"); await p.click("#bulk-apply"); await wait(60); ok("tags for several at once", await ev(() => lib.games[0].tags === "Co-op, gift"), await ev(() => lib.games[0].tags));
  ok("filter by tag", await ev(() => { filterNow().ticks.tags = ["gift"]; const r = visible().map(i => i.id).join(); ui.show = {}; return r === "a"; })); await p.click("#bulk-undo"); await wait(60); ok("bulk tags can be undone", await ev(() => !("tags" in lib.games[0]))); await ev(() => endBulk());
  ok("tags go through a CSV", await ev(async () => { const t = toCSV(["games"], [{ colKey: "games", item: { id: "x", title: "Round", tags: "Co-op, two words" } }]); await importCSV(t); return lib.games.at(-1).title === "Round" && lib.games.at(-1).tags === "Co-op, two words"; }));

  // HowLongToBeat: games only, by title alone
  const went = await ev(() => { const was = window.open, got = []; window.open = u => got.push(u); openPanel("a"); document.querySelector('[data-site="hltb"]').click(); window.open = was; const here = !document.querySelector('[data-site="hltb"]').hidden; closePanel(); ui.col = "books"; render(); openPanel("k"); const there = document.querySelector('[data-site="hltb"]').hidden; closePanel(); ui.col = "games"; render(); return [got[0], here, there]; });
  ok("HowLongToBeat", went[0].startsWith("https://howlongtobeat.com/?q=Pok%C3%A9mon") && went[1] && went[2], went);

  // Game Collecting: games and consoles only
  const gc = await ev(() => { const was = window.open, got = [], b = document.querySelector('[data-site="gamecollecting"]'); window.open = u => got.push(u); openPanel("a"); b.click(); window.open = was; const here = !b.hidden; closePanel(); ui.col = "books"; render(); openPanel("k"); const there = b.hidden; closePanel(); ui.col = "games"; render(); return [got[0], here, there]; });
  ok("Game Collecting", String(gc[0]).startsWith("https://gamecollecting.app/search?q=Pok%C3%A9mon") && gc[1] && gc[2], gc);

  // a gamecollecting.app export: its own currency and ids, regions told apart, titles already here refreshed, not added twice
  const gcx = await ev(async () => {
    const was = JSON.stringify(lib), head = "id,product-name,console-name,price-in-pennies,include-string,cost-basis-in-pennies,date-entered,folder,region,edition,currency,paid-in-pennies,paid-currency,target-in-pennies,target-currency,list-type,url,kind";
    const row = (id, t, con, val, reg, ed, paid, target, type, slug) => `${id},${t},${con},${val},"Item, Box, and Manual",999,2026-12-27,PS,${reg},${ed},EUR,${paid},${paid && "USD"},${target},${target && "EUR"},${type},https://gamecollecting.app/games/x/y/${slug}/standard?tier=complete,game`;
    const file = v => new File([[head, row(1, "Zeta (2023)", "PAL PlayStation Portable", v, "PAL", "Standard", 6000, "", "collection", "eu"), row(2, "Zeta Two [Gold Edition]", "PlayStation 3", 700, "NTSC", "Gold Edition", "", "", "collection", "us"), row(3, "Zeta Wish", "PlayStation 3", 900, "NTSC", "Standard", "", 500, "wishlist", "us")].join("\n")], "x.csv");
    lib.games.push({ id: "gz", title: "Zeta", platform: "PSP", pcId: "55", value: 9, valueCur: "USD", valueAuto: true, valueOn: "2026-01-01", added: today() });
    const n = lib.games.length; await importOther(file(1234)); await importOther(file(1500));
    const out = [lib.games.length - n, ...["gz"].map(id => lib.games.find(i => i.id === id)), lib.games.find(i => i.gcId === "2"), lib.games.find(i => i.gcId === "3")];
    lib = Object.assign(lib, JSON.parse(was)); await persist(); render(); return out; });
  ok("Game Collecting export", gcx[0] === 2 && gcx[1].value === 15 && gcx[1].valueCur === "EUR" && gcx[1].pcId === "55" && gcx[1].gcId === "1" && gcx[1].price === 60 && gcx[1].priceCur === "USD" && gcx[1].region === "PAL"
    && gcx[2].region === "NTSC-U" && gcx[2].edition === "Gold Edition" && !("pcId" in gcx[2]) && !("price" in gcx[2]) && gcx[3].wish === true && gcx[3].target === 5, gcx);

  // photos: added, opened, stepped through, made the cover and removed; they leave no files behind
  const pic = (w, t) => ev(([w, t]) => new Promise(r => { const c = document.createElement("canvas"); c.width = w; c.height = 60; const x = c.getContext("2d"); x.fillStyle = t; x.fillRect(0, 0, w, 60); c.toBlob(b => b.arrayBuffer().then(a => r([...new Uint8Array(a)]))); }), [w, t]);
  await ev(() => { delete Store.getCover; location.reload(); }).catch(() => {}); await wait(600);
  await ev(() => { Store.getCover = async n => { const d = localStorage.getItem("ma-cover-" + n); return d ? Uint8Array.from(atob(d.split(",")[1]), c => c.charCodeAt(0)).buffer : null; };      // the content policy stops the browser version's way
    ui.auto = false; lib.music = [{ id: "r1", title: "Animals", artist: "Pink Floyd", format: "Vinyl", catno: "SHVL 815", added: today() }, { id: "r2", title: "Homogenic", artist: "Björk", format: "CD", added: today() }]; Object.assign(ui, { col: "music", view: "wall", shelf: "owned" }); render(); openPanel("r1"); });
  const files = []; for (const [w, t] of [[40, "#a00"], [80, "#0a0"], [120, "#00a"]]) files.push({ name: t + ".png", mimeType: "image/png", buffer: Buffer.from(await pic(w, t)) });
  await p.setInputFiles("#shots-add", files); await wait(500); const stored = () => ev(() => Object.keys(localStorage).filter(k => k.includes("r1-")).length);
  ok("photos are added", await ev(() => lib.music[0].photos.length === 3 && document.querySelectorAll("#shots img").length === 3 && $("shots-n").textContent === " (3)") && await stored() === 3, await stored());
  await p.click("#shots button:nth-child(1)"); await wait(80); await p.keyboard.press("ArrowLeft"); await wait(80); ok("the window steps through them", await ev(() => $("shot").open && $("shot-n").textContent === "3 of 3" && $("shot-img").naturalWidth === 120), await ev(() => $("shot-n").textContent));
  await p.click("#shot-cover"); await wait(250); ok("a photo becomes the cover", await ev(() => lib.music[0].shape === 2 && lib.music[0].photos.length === 3 && $("shot-cover").disabled), await ev(() => lib.music[0]));
  await p.click("#shot-prev"); await wait(60); await p.click("#shot-cover"); await wait(250); ok("another takes its place", await stored() === 4 && await ev(() => lib.music[0].photos.length === 3), await stored());
  await p.click("#shot-remove"); await wait(40); ok("Remove asks first", await ev(() => lib.music[0].photos.length === 3)); await p.click("#shot-remove"); await wait(150); ok("then removes it", await stored() === 3 && await ev(() => lib.music[0].photos.length === 2)); await p.keyboard.press("Escape"); await wait(60);
  ok("Esc closes only the window", await ev(() => !$("shot").open && !$("panel").hidden));
  await p.setInputFiles('#cover-edit input[type="file"], .cover-edit input[type="file"]:not([multiple])', files[0]).catch(() => {}); await wait(250); await p.click("#shots button:nth-child(1)"); await wait(60); await p.click("#shot-cover"); await wait(250);
  ok("a cover of your own joins the photos", await ev(() => lib.music[0].photos.length === 3), await ev(() => lib.music[0])); await p.keyboard.press("Escape");
  const zipped = await ev(async () => { let z; const was = Store.exportBytes; Store.exportBytes = async (n, b) => { z = b; return n; }; await exportZip(); Store.exportBytes = was; const bytes = z instanceof Blob ? new Uint8Array(await z.arrayBuffer()) : new Uint8Array(z), zip = readZip(bytes), had = lib.music; closePanel(); lib.music = [];
    await importCSV(new TextDecoder().decode(await zip.get("library.csv")()), zip); const i = lib.music.find(x => x.title === "Animals"), got = await Promise.all((i.photos || []).map(n => Store.getCover(n))), r = [lib.music.length, i.catno, i.artist, !!i.cover, got.filter(Boolean).length, i.photos.some(n => had[0].photos.includes(n))]; lib.music = had; $("batch").close(); return r; });
  ok("a zip carries cover and photos there and back", JSON.stringify(zipped) === '[2,"SHVL 815","Pink Floyd",true,3,false]', zipped);
  // what a photo is of: chosen with a click or typed, grouped, searched, filtered, and through the zip
  await ev(() => { ui.view = "grid"; openPanel("r1"); }); await wait(60); await p.click("#shots button"); await wait(60); await p.click('#shot-kinds button:text-is("Poster")'); await wait(60); await p.keyboard.press("ArrowLeft"); await wait(60); await p.fill("#shot-kind", "Ticket: 1977"); await p.keyboard.press("Enter"); await wait(80);
  const kinds = await ev(() => [Object.values(lib.music[0].photoKinds).sort().join(), [...document.querySelectorAll(".shot-group > span")].map(e => e.textContent).join(), $("shot-kinds").querySelector('[aria-pressed="true"]').textContent]); ok("photos say what they're of", JSON.stringify(kinds) === '["Poster,Ticket 1977","Poster,Ticket 1977,Other","Ticket 1977"]', kinds);
  ok("and are found by it", await ev(() => { ui.q = "ticket"; const a = visible().length; ui.q = ""; filterNow().ticks.photoKinds = ["Poster"]; const b = visible().map(i => i.id).join(); ui.show = {}; return a === 1 && b === "r1"; })); await p.keyboard.press("Escape");
  const kz = await ev(async () => { let z; const was = Store.exportBytes; Store.exportBytes = async (n, b) => { z = b; return n; }; await exportZip(); Store.exportBytes = was; const zip = readZip(new Uint8Array(z instanceof Blob ? await z.arrayBuffer() : z)), had = lib.music; closePanel(); lib.music = [];
    await importCSV(new TextDecoder().decode(await zip.get("library.csv")()), zip); const i = lib.music.find(x => x.title === "Animals"), r = [i.photos.length, Object.values(i.photoKinds).sort().join(), Object.keys(i.photoKinds).every(n => i.photos.includes(n))]; lib.music = had; $("batch").close(); return r; });
  ok("and it goes through the zip", JSON.stringify(kz) === '[3,"Poster,Ticket 1977",true]', kz);

  // lending and borrowing
  await ev(() => { lib.games = [{ id: "g1", title: "Ico", platform: "PlayStation 2", price: 20, priceCur: "EUR", added: today() }, { id: "g2", title: "Okami", added: today() }]; Object.assign(ui, { col: "games", view: "grid", shelf: "owned", list: "all" }); render(); openPanel("g1"); });
  await p.click("#lend"); await p.fill("#loan-to", "Nikos"); await p.fill("#loan-due", "2020-01-05"); await p.keyboard.press("Enter"); await wait(80);
  ok("lent, and still in the collection", await ev(() => lib.games[0].lentTo === "Nikos" && lib.games[0].lentOn === today() && items().length === 2 && /2 games/.test($("count").textContent) && /: 1, 1 late$/.test(document.querySelector('[data-shelf="loans"]').title) && /Lent to Nikos · was due/.test(document.querySelector('[data-id="g1"]').textContent) && !$("returned").hidden && $("lend").hidden && !!document.querySelector('#fields [name="lentTo"]')), await ev(() => [lib.games[0], document.querySelector(`[data-shelf="loans"]`).title]));
  await p.click('[data-shelf="loans"]'); await p.click("#add"); ok("something borrowed isn't asked what it cost", await ev(() => !document.querySelector('#fields [name="price"]') && !!document.querySelector('#fields [name="borrowedFrom"]') && !document.querySelector('#fields [name="lentTo"]')));
  await p.fill('#fields [name="title"]', "Rez"); await p.fill('#fields [name="borrowedFrom"]', "Maria"); await p.click("#create"); await wait(60);
  ok("borrowed, and not counted as owned", await ev(() => items().length === 2 && owned("games").length === 2 && $("count").textContent === "1 lent out · 1 borrowed · ⚠ 1 late"), await ev(() => $("count").textContent));
  const lcsv = await ev(async () => { const had = lib.games; closePanel(); const t = toCSV(["games"], had.map(item => ({ colKey: "games", item }))); lib.games = []; showShelf("owned"); await importCSV(t); const r = lib.games.map(i => [i.title, i.lentTo, i.borrowed, i.borrowedFrom, i.dueOn].join("|")); lib.games = had; $("batch").close(); showShelf("loans"); return r; });
  ok("loans go through a CSV", JSON.stringify(lcsv) === '["Ico|Nikos|||2020-01-05","Okami||||","Rez||true|Maria|"]', lcsv);
  await ev(() => { $("toast").hidden = true; ui.money.loansSeen = ""; for (const c of ["consoles", "movies", "books", "comics"]) lib[c] = []; Loans.announce(); }); ok("what's late is said once", /Ico: Lent to Nikos/.test(await p.textContent("#toast"))); ok("not again", await ev(() => { $("toast").hidden = true; Loans.announce(); return $("toast").hidden; }));
  await ev(() => openPanel(lib.games[2].id)); await p.click("#returned"); await wait(80); ok("given back, it leaves", await ev(() => lib.games.length === 2)); await p.click("#toast button"); await wait(80); ok("and Undo brings it back", await ev(() => lib.games[2]?.borrowed));
  await ev(() => openPanel(lib.games[2].id)); await p.click("#got-it"); await wait(60); ok("bought, it's yours", await ev(() => isOwned(lib.games[2]) && !lib.games[2].borrowedFrom)); await ev(() => openPanel("g1")); await p.click("#returned"); await wait(60);
  ok("back again, nothing is left of the loan", await ev(() => !items().length && !("lentTo" in lib.games[0] || "dueOn" in lib.games[0])), await ev(() => lib.games[0])); await ev(() => { showShelf("owned"); for (const i of lib.games.slice(0, 2)) ui.picked.add(i.id); ui.view = "list"; render(); });
  await p.click("#bulk-lend"); await p.fill("#loan-to", "Sam"); await p.keyboard.press("Enter"); await wait(60); ok("several at once", await ev(() => lib.games.filter(isLent).length === 2)); await ev(() => { lib.games = []; ui.view = "grid"; });
  // music and comics: what counts as the same thing
  const tw = await ev(() => { lib.comics = [{ id: "c1", title: "Berserk", number: "1", added: today() }]; const t = (c, i) => twinsOf(c, { id: "x", ...i }).map(x => x.same).join(); return [t("music", { title: "Animals", artist: "Pink Floyd", format: "Vinyl" }), t("music", { title: "Animals", artist: "Pink Floyd", format: "CD" }), t("music", { title: "Animals", artist: "Martin Garrix" }), t("comics", { title: "Berserk", number: "1" }), t("comics", { title: "Berserk", number: "2" })]; });
  ok("records and volumes already owned", JSON.stringify(tw) === '["true","false","","true",""]', tw);
  const vols = await ev(() => ["Berserk, Vol. 3", "Saga #1", "One Piece 12", "Akira", "Invincible Volume Two", "Blade Runner 2049", "20th Century Boys", "Volta", "X-Men #1"].map(t => { const v = volumeOf({ title: t }); return [v.name, v.num, v.issue].join("|"); }));
  ok("volumes and issues are read", JSON.stringify(vols) === JSON.stringify(["Berserk|3|false", "Saga|1|true", "One Piece|12|false", "Akira||false", "Invincible|2|false", "Blade Runner 2049||false", "20th Century Boys||false", "Volta||false", "X-Men|1|true"]), vols);
  // lookups, with answers made up here
  const found = await ev(async () => { const asked = [], was = Store.fetchText, rg = (id, title, artist, count) => ({ id, title, count, "primary-type": "Album", "first-release-date": "1977-01-23", "artist-credit": [{ name: artist }], tags: [{ name: "progressive rock", count: 9 }, { name: "owned", count: 20 }] });
    Store.fetchText = async u => { asked.push(u); if (/release-group/.test(u)) return JSON.stringify({ "release-groups": [rg("a", "Animals", "Pink Floyd", 90), rg("b", "Animals", "Other", 1)] });
      if (/musicbrainz.*barcode/.test(u)) return JSON.stringify({ releases: [{ id: "p", title: "Animals", date: "2016", country: "XE", barcode: "5099902894423", media: [{ format: '12" Vinyl' }], "label-info": [{ "catalog-number": "PFRLP10", label: { name: "Pink Floyd Records" } }], "artist-credit": [{ name: "Pink Floyd" }], "release-group": { id: "a" } }] });
      if (/comics\.org/.test(u)) throw new Error("429"); return JSON.stringify({ docs: [] }); };
    const a = await findFor("music", { title: "Pink Floyd - Animals" }), b = await findFor("music", { title: "", barcode: "5099902894423" }); let c = ""; try { await findFor("comics", { title: "Saga #1" }); } catch (e) { c = lookupTrouble(e); } const n = asked.length; try { await findFor("comics", { title: "Saga #2" }); } catch (e) { c += "+"; }
    Store.fetchText = was; return [a.sure, a.list[0].fields.artist, a.list[0].fields.genre, a.list[0].year, b.sure, b.list[0].fields.country, b.list[0].fields.format, b.list[0].fields.catno, /only takes so many/.test(c) && c.endsWith("+"), asked.length === n]; });
  ok("music is found, and a busy comics database is left alone", JSON.stringify(found) === '[true,"Pink Floyd","Progressive rock",1977,true,"Europe","Vinyl","PFRLP10",true,true]', found);
  const dz = await ev(async () => { const was = Store.fetchText, wt = setTimeout, said = []; window.setTimeout = (f, ms, ...a) => wt(f, ms > 1000 ? 5 : ms, ...a); askBusy = h => said.push(h); let mbs = 0;
    Store.fetchText = async u => { if (/musicbrainz/.test(u)) { mbs++; throw new Error("503: busy"); } if (/deezer.*search/.test(u)) return JSON.stringify({ data: [{ id: 1, title: "Animals (2018 Remix)", artist: { name: "Pink Floyd" }, record_type: "album" }, { id: 2, title: "Animals", artist: { name: "Pink Floyd" }, record_type: "album", cover_xl: "https://cdn-images.dzcdn.net/x.jpg" }] }); if (/deezer.*album\/2/.test(u)) return JSON.stringify({ id: 2, release_date: "1977-01-23", genres: { data: [{ name: "Rock" }] } }); return "{}"; };
    const a = await findFor("music", { title: "Pink Floyd - Animals", format: "Vinyl" }), n = mbs; await a.list[0].more(); await findFor("music", { title: "Pink Floyd - Animals" }); Store.fetchText = was; window.setTimeout = wt; askBusy = null; mbBusyUntil = 0; return [a.sure, a.list[0].title, a.list[0].fields.year, a.list[0].fields.genre, a.list[0].image, /no pressings/.test(a.trouble), said.length > 0, n === mbs]; });
  ok("Deezer helps when MusicBrainz is busy", JSON.stringify(dz) === '[true,"Animals",1977,"Rock","https://cdn-images.dzcdn.net/x.jpg",true,true,true]', dz);
  // comics that were kept among the books
  await ev(() => { closePanel(); lib.comics = []; lib.books = [{ id: "b1", title: "Akira, Vol. 2", format: "Comic / manga", author: "Katsuhiro Otomo", added: today() }, { id: "b2", title: "Dune", format: "Paperback", added: today() }]; ui.col = "comics"; render(); });
  ok("Books offers its comics", await ev(() => !$("empty-move").hidden && /Move 1 here/.test($("empty-move").textContent)), await ev(() => $("empty-move").textContent)); await p.click("#empty-move"); await wait(80);
  ok("they move", await ev(() => lib.books.length === 1 && lib.comics[0].number === "2" && lib.comics[0].series === "Akira" && !lib.comics[0].format)); await p.click("#toast button"); await wait(80); ok("and Undo brings them back", await ev(() => !lib.comics.length && lib.books.map(i => i.id).join() === "b1,b2" && lib.books[0].format === "Comic / manga" && !lib.books[0].number), await ev(() => lib.books));
  await ev(() => { lib.games = [{ id: "a", title: "Alpha", added: today() }]; lib.books = []; ui.col = "games"; render(); });

  // a new version: said once, shown by the version, can be turned off; odd answers are ignored
  const ask = (text, over) => ev(async ([text, over]) => { Store.fetchText = async u => { window.asked = (window.asked || 0) + 1; return text; }; Object.assign(ui.updates, over); $("toast").hidden = true; await Updates.check(); return [$("version-new").hidden, $("version-new").textContent, $("toast").hidden ? "" : $("toast").textContent, window.asked]; }, [text, over || {}]);
  await ev(() => Updates.start("0.11.0")); let u = await ask('{"version":"0.12.0","note":"<b>New</b>"}'); ok("a new version is announced", !u[0] && u[1] === "0.12.0 is out" && /0\.12\.0 is out/.test(u[2]) && u[3] === 1, u);
  u = await ask("{}"); ok("once a day", u[3] === 1, u); u = await ask('{"version":"0.12.0"}', { checkedOn: "" }); ok("and said once", !u[0] && !u[2] && u[3] === 2, u);
  u = await ask('{"version":"<img>"}', { checkedOn: "" }); ok("an odd answer changes nothing", u[1] === "0.12.0 is out", u); u = await ask('{"version":"0.9.9"}', { checkedOn: "" }); ok("an older number isn't new", u[0], u);
  u = await ask('{"version":"0.13.0"}', { checkedOn: "", on: false }); ok("turned off, nothing is asked", u[3] === 4 && u[0], u); await ev(() => { ui.updates.on = true; $("toast").hidden = true; });

  // the list: a new column starts as the Sort menu has it, a second click turns it round; a score nobody has gets no column
  const heads = await ev(() => { const keep = lib.movies, sort = ui.sort, dir = ui.dir; lib.movies = [{ id: "m1", title: "A", tmdb: 80, added: today() }, { id: "m2", title: "B", added: today() }]; Object.assign(ui, { col: "movies", view: "list", shelf: "owned", list: "all", sort: {}, dir: {} }); render();
    const has = k => !!$("list-head").querySelector(`th[data-k="${k}"]`), click = k => { $("list-head").querySelector(`th[data-k="${k}"]`).click(); return dirOf(sortKey()); }, seen = [click("tmdb"), click("tmdb"), click("title"), has("tmdb")];
    delete lib.movies[0].tmdb; render(); seen.push(has("tmdb")); lib.movies = keep; ui.sort = sort; ui.dir = dir; render(); return seen; });
  ok("list columns start newest or best first, and empty scores hide", JSON.stringify(heads) === "[-1,1,1,true,false]", heads);
  ok("charts of counts use whole numbers", await ev(() => [1, 2, 3, 7, 10, 90].every(n => Number.isInteger(countStep(n)) && countStep(n) > 0)));

  // what's included, and the history
  await ev(() => { window.asIs = true; Object.assign(ui, { col: "games", view: "grid", shelf: "owned", list: "all" }); lib.games.push({ id: "cp", title: "Copy", platform: "PlayStation 2", completeness: "Complete in box", boughtOn: "2020-05-12", boughtFrom: "Ann", price: 5, priceCur: "EUR", added: today() }); render(); openPanel("cp"); ui.editing = false; refreshPanel(current()); }); await wait(200);
  const cp = () => ev(() => JSON.parse(JSON.stringify(lib.games.find(i => i.id === "cp"))));
  ok("what's included is read from the old text, without rewriting it", await ev(() => [...document.querySelectorAll("#read .part-chip")].map(b => b.dataset.part + b.dataset.state).join()) === "boxthere,manualthere,insertsthere" && !(await cp()).parts, await ev(() => $("read").innerText));
  await p.click('#read [data-part="inserts"]'); await wait(100); let c = await cp(); ok("a click says a part is missing, and keeps the focus", c.parts.inserts === false && c.completeness === "Game and case" && await ev(() => document.activeElement.dataset.part === "inserts"), c);
  await ev(() => { const i = lib.games.find(i => i.id === "cp"), c = document.createElement("canvas"); c.width = 30; c.height = 40; window.wasURL = coverURL; const u = c.toDataURL(); coverURL = async () => u; i.cover = "cp.png"; render(); }); await p.waitForSelector("#read .cover img.ready");
  await ev(() => { window.pic = document.querySelector("#read .cover img"); }); await p.click('#read [data-part="box"]');
  ok("a click on a part leaves the cover where it is", await ev(() => document.querySelector("#read .cover img") === pic && pic.classList.contains("ready")));
  await p.click('#read [data-part="box"]'); await p.click('#read [data-part="box"]'); await ev(() => { coverURL = wasURL; delete lib.games.find(i => i.id === "cp").cover; render(); });
  await p.click("#edit-btn"); await p.fill(".parts input", "Map"); await p.press(".parts input", "Enter"); await wait(100); c = await cp(); ok("a part of one's own can be added", c.parts.Map === true && await ev(() => document.querySelectorAll('#fields [data-part="Map"]').length === 1), c);
  await p.click('#fields [data-part="sealed"]'); c = await cp(); ok("sealed", c.completeness === "Sealed", c); await p.click('#fields [data-part="sealed"]'); await p.click('#fields [data-part="Map"]'); await p.click('#fields [data-part="Map"]'); c = await cp(); ok("and taken out again", !("Map" in c.parts) && c.completeness === "Complete in box", c); await p.click("#edit-btn");
  await p.click("#story-add"); await p.selectOption("#story-what", "Repaired"); await p.fill("#story-day", "31"); await p.selectOption("#story-month", "2"); await p.fill("#story-year", "2021"); await p.fill("#story-note", "New <b>battery</b>"); await p.fill("#story-cost", "12.5"); await p.click("#story-save");
  ok("a day that doesn't exist is refused", await ev(() => $("story").open && /doesn't exist/.test($("story-bad").textContent))); await p.fill("#story-day", ""); await p.setInputFiles("#story-photos", { name: "a.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") }); await wait(400); await p.click("#story-save"); await wait(300);
  c = await cp(); ok("a repair is in the history, with its cost and photo", c.history.length === 1 && c.history[0].on === "2021-02" && c.history[0].cost === 12.5 && /^history-/.test(c.history[0].photos[0]) && await ev(() => /Repaired/.test(document.querySelector(".story").innerText) && !document.querySelector(".story-what p b") && document.querySelectorAll(".story li").length === 2) && await ev(n => Store.getCover(n).then(b => !!b), c.history[0].photos[0]), c);
  ok("what was paid is as it was", c.price === 5 && await ev(() => amountIn(current(), "price", "EUR") === 5));
  await p.click("#lend"); await p.fill("#loan-to", "Bob"); await p.click('#loan-form [type="submit"]'); await wait(200); await p.click("#returned"); await wait(200); c = await cp(); ok("a loan that ended stays in the history", !c.lentTo && c.history[1].what === "Lent" && c.history[1].who === "Bob" && c.history[1].until === await ev(() => today()), c);
  const file = await ev(() => toCSV("games", [{ colKey: "games", item: lib.games.find(i => i.id === "cp") }])); await ev(async t => { lib.games = lib.games.filter(i => i.id !== "cp"); await importCSV(t); }, file); const back = await ev(() => lib.games.find(i => i.title === "Copy")); ok("parts and history come back from a CSV", JSON.stringify(back.parts) === JSON.stringify(c.parts) && back.history.length === 2 && back.history[0].note === "New <b>battery</b>" && back.history[1].who === "Bob", back);
  await ev(id => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); openPanel(id); ui.editing = false; refreshPanel(current()); }, back.id); await p.locator(".story li .link").last().click(); await p.click("#story-remove"); await p.click("#story-remove"); await wait(200); ok("an entry can be removed", await ev(() => current().history.length === 1), await ev(() => current().history));
  await p.click("#passport-btn"); await wait(400); ok("without a server the passport is a card to print, with no link", await ev(() => $("passport").open && $("passport-card").querySelector(".holo-face").width === 900 && $("passport-on").hidden && $("passport-link").hidden));
  { const turn = () => ev(() => document.querySelector(".holo-body").style.transform), r = await ev(() => { const r = document.querySelector(".holo").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), num = t => Number(/rotateY\((-?[\d.e-]+)/.exec(t)[1]); await p.mouse.move(...r); await p.mouse.down(); await p.mouse.move(r[0] + 60, r[1], { steps: 4 }); await wait(200); const held = num(await turn()); await p.mouse.move(r[0] + 900, r[1], { steps: 4 }); await wait(200); const far = num(await turn()); await p.mouse.up(); await p.mouse.move(2, 2); await wait(2500); const free = num(await turn());
    ok("the card follows a drag all the way round and comes to rest on a side", held > .1 && far > Math.PI && Math.abs(Math.sin(free)) < .4, [held, far, free]);
    { const side = async () => Math.cos(num(await turn())) > 0, was = await side(); await p.mouse.click(...r); await p.mouse.move(2, 2); await wait(1800); const tapped = await side(); await p.focus(".holo"); await p.keyboard.press("Enter"); await wait(1800); ok("a tap turns it over, and so does Enter", tapped !== was && await side() === was, [was, tapped]); }
    await p.emulateMedia({ reducedMotion: "reduce" }); let a = ""; for (let k = 0; k < 40 && a !== (a = await turn()); k++) await wait(200); await wait(500); ok("with less motion asked for it stays still", await turn() === a && Math.abs(Math.sin(num(a))) < .001, a); await p.emulateMedia({ reducedMotion: "no-preference" }); }
  { await ev(() => { window.asked = 0; window.print = () => { window.asked++; }; }); await p.click("#passport-print"); for (let k = 0; k < 60 && !await ev(() => window.asked); k++) await wait(100); const look = () => ev(() => { const r = $("print-card").getBoundingClientRect(); return [Math.round(r.height), [...document.body.children].filter(e => getComputedStyle(e).display !== "none").length, getComputedStyle(document.body, "::after").display].join(); });
    const hidden = await ev(() => getComputedStyle($("print-card")).display); await ev(() => dispatchEvent(new Event("afterprint"))); await p.emulateMedia({ media: "print" }); const first = await look(); await ev(() => dispatchEvent(new Event("afterprint"))); const again = await look(); await p.emulateMedia({ media: "screen" });
    ok("the print has the card alone, also when it is drawn again, and the screen doesn't show it", hidden === "none" && first === "480,1,none" && again === first, [hidden, first, again]); }
  { const was = p.viewportSize(), out = []; for (const [width, height] of [[390, 780], [320, 568], [768, 1024]]) { await p.setViewportSize({ width, height }); await wait(200); out.push(await ev(() => { const s = document.querySelector(".holo").getBoundingClientRect(), c = document.querySelector(".holo-seat").getBoundingClientRect(); return [c.left - s.left, s.right - c.right, c.width / c.height].map(v => Math.round(v * 100) / 100); })); }
    await p.setViewportSize(was); await wait(200); ok("the whole card fits its window on a phone", out.every(([l, r, a]) => l >= 8 && r >= 8 && Math.abs(a - 900 / 1257) < .01), out); }
  ok("closing it takes it away", await ev(async () => { $("passport").close(); await new Promise(r => setTimeout(r, 100)); return !document.querySelector(".holo") && !$("print-card") && !document.documentElement.classList.contains("printing"); }));
  await ev(() => { closePanel(); lib.games = lib.games.filter(i => i.title !== "Copy"); window.asIs = false; });
  ok("music has no parts", await ev(() => { ui.col = "music"; const f = COLLECTIONS.music.fields.some(f => f.k === "completeness"); ui.col = "games"; return !f && !Parts.has("music"); }));

  // speed with a big library
  await p.setViewportSize({ width: 1400, height: 900 });
  const t = await ev(() => { lib.movies = Array.from({ length: 2000 }, (_, k) => ({ id: "m" + k, title: "Film " + (k * 7919 % 2000), format: "DVD", price: k % 40, priceCur: "EUR", added: today() })); Object.assign(ui, { theme: "sumi", col: "movies", view: "list", shelf: "owned" }); applyTheme();
    const time = f => { const a = performance.now(); f(); return Math.round(performance.now() - a); }; render(); const list = time(render); lib.movies.forEach(i => ui.picked.add(i.id)); const picked = time(renderBulk), sort = time(visible); ui.picked.clear(); return { list, picked, sort }; });
  console.log("2,000 films, ms:", JSON.stringify(t)); ok("quick with 2,000 films", t.list < 1500 && t.picked < 100, t);

  // a library that can't be read is never written over
  await ev(() => localStorage.setItem("ma-library", '{"games":[{"id"')); await p.reload(); await wait(400);
  await ev(async () => { lib.games.push({ id: "z", title: "New", added: today() }); await persist(); });
  ok("an unreadable library isn't overwritten", await ev(() => localStorage.getItem("ma-library") === '{"games":[{"id"' && /Not saved/.test($("toast").textContent)));
  await ev(() => localStorage.setItem("ma-library", '{"version":2,"games":[null,{"id":"k","title":"Kept"}],"books":"x"}')); await p.reload(); await wait(400);
  ok("a library with odd parts opens", await ev(() => lib.games.length === 1 && Array.isArray(lib.books) && Array.isArray(lib.movies)));
  for (const kept of ["null", '{"col":"nothing"}', "{"]) { const q = await b.newPage(); q.on("pageerror", e => errors.push(e.message)); await q.addInitScript(k => localStorage.setItem("ma-ui", k), kept); await q.goto(p.url()); await wait(400); ok("damaged settings still open: " + kept, await q.evaluate(() => ui.col === "games")); await q.close(); }
  ok("no errors in the page", !errors.length, errors.slice(0, 5));
  await b.close(); server.close(); console.log(bad ? `${bad} failed` : "all passed"); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
