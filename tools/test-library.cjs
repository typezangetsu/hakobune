/* Checks of the sidebar, goals, saved filters, grouping, columns, the panel that is read first and what the game list fills in,
   in headless Chromium: node tools/test-library.cjs [path to playwright] [path to chromium]
   The game lists are made up here; nothing is asked of any service. Serves ui/ on 127.0.0.1 for as long as it runs. */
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
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);
const EU = [["Europe", "eu.jpg"]], US = [["North America", "us.jpg"]];
const LISTS = {
  ps2: [{ t: "Saga", y: "2002", b: EU }, { t: "Saga: Final Mix", y: "2003", a: ["Saga"], b: [["Japan", "jp.jpg"]] }, { t: "Saga II", y: "2005", a: ["Saga"], b: EU }, { t: "Saga II: Final Mix+", y: "2007" }, { t: "Saga II: Final Mix", y: "2007" }, { t: "Saga Hack", x: 1 }, { t: "Lone Game", y: "2001", b: US }],
  ps3: [{ t: "Saga HD 1.5 ReMIX", y: "2013", c: ["Saga", "Saga II"], b: EU }, { t: "Saga II HD", y: "2012", b: EU }, { t: "Saga: Second Verse", y: "2014", v: "Saga II", b: EU }, { t: "Saga Anthology", y: "2015" }],
  ps4: [{ t: "Saga III", y: "2019", b: EU }, { t: "Saga III: Gold Edition", y: "2020", b: EU }, { t: "Newer", y: "2024", d: "Studio", g: "Action", b: EU }, { t: "Later", y: "2020", b: EU }],
  ps5: [{ t: "Newer", y: "2024", r: "PAL" }],
};
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const b = await chromium.launch(process.argv[3] ? { executablePath: process.argv[3] } : {}), p = await b.newPage({ viewport: { width: 1500, height: 900 } }), errors = [];
  p.setDefaultTimeout(5000); p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
  await p.route(/^https:/, r => r.abort());
  const url = `http://127.0.0.1:${server.address().port}/`, wait = ms => p.waitForTimeout(ms), ev = (f, x) => p.evaluate(f, x);
  await p.addInitScript(l => { if (!localStorage.getItem("ma-ui")) localStorage.setItem("ma-ui", '{"welcomed":true,"view":"list","updates":{"on":false}}'); addEventListener("load", () => { Store.gamesStatus = async () => '{"ready":true,"about":{"games":9,"on":"2026-12-27"}}'; Store.gamesPlatform = async n => JSON.stringify(l[n] || []); Store.getCover = async n => { const d = localStorage.getItem("ma-cover-" + n); return d ? Uint8Array.from(atob(d.split(",")[1]), c => c.charCodeAt(0)).buffer : null; }; }); }, LISTS);
  const game = (id, title, platform, more = {}) => ({ id, title, platform, added: "2026-01-01", ...more });
  const set = async games => { await ev(async g => { closePanel(); Object.assign(ui, { col: "games", shelf: "owned", list: "all", view: "list", q: "", goal: null, show: {} }); $("q").value = ""; lib.games = g; lib.goals = []; await persist(); render(); }, games); await wait(60); };
  await p.goto(url); await wait(400);

  // columns: the two that are yours to fill in are always there, empty ones start switched off and can be switched on
  await set([game("a", "Saga", "PlayStation 2", { value: 20, valueCur: "EUR", price: 5, priceCur: "EUR" }), game("b", "Lone Game", "PlayStation 2")]);
  const heads = () => ev(() => [...document.querySelectorAll("#list-head th[data-k]")].map(t => t.dataset.k).join());
  ok("Status and My rating show while nothing is filled in", await heads() === "title,platform,status,rating,price,value,profit", await heads());
  await p.click(".cols summary"); same("the Columns menu lists every column, empty ones off", await ev(() => [...document.querySelectorAll("#cols input")].map(i => i.dataset.c + (i.checked ? "+" : "")).join()), "platform+,status+,rating+,edition,region,condition,completeness,price+,value+,profit+");
  await p.click('#cols [data-c="region"]'); await p.click('#cols [data-c="status"]'); ok("an empty column can be switched on, and Status off", await heads() === "title,platform,rating,region,price,value,profit", await heads());
  await p.reload(); await wait(400); ok("and it stays that way", await heads() === "title,platform,rating,region,price,value,profit", await heads());
  await ev(() => { ui.offCols = {}; ui.onCols = {}; keepUi(); openPanel("a"); }); await wait(80); ok("beside an open panel only what fits is shown", await heads() === "title,platform,value,profit", await heads());

  await p.setViewportSize({ width: 1280, height: 800 }); await ev(() => { ui.side = true; render(); }); await wait(80); same("with the sidebar open too, in a small window, the List still fits", [await heads(), await ev(() => document.querySelector("#list-head").closest("table").getBoundingClientRect().right <= $("panel").getBoundingClientRect().left + 1)], ["title,platform,value", true]);
  await ev(() => { lib.games[0].title = "A name that is long enough to need all the room there is, and more"; for (const k of ["edition", "region", "condition", "completeness"]) lib.games[0][k] = "Collector's Edition"; }); const side = [];
  for (const width of [1280, 1366, 1500, 1720, 1900, 2150]) { await p.setViewportSize({ width, height: 800 }); const over = await ev(() => { render(); return $("main").scrollWidth - $("main").clientWidth; }); if (over > 0) side.push([width, over]); } same("no sideways scroll beside the panel and the sidebar at any width", side, []);
  await ev(() => { lib.games[0].title = "Saga"; for (const k of ["edition", "region", "condition", "completeness"]) delete lib.games[0][k]; render(); });
  ok("the counts in the sidebar line up", await ev(() => new Set([...document.querySelectorAll("#side .side-row:not(.new) .n")].filter(e => e.textContent).map(e => Math.round(e.getBoundingClientRect().right))).size === 1)); await p.setViewportSize({ width: 1500, height: 900 }); await ev(() => { ui.side = undefined; render(); });

  // the panel is read first, and edited when asked
  same("the panel opens to read", await ev(() => [$("panel").classList.contains("reading"), document.querySelectorAll("#fields input").length, /€20/.test($("read").textContent), $("edit-btn").textContent]), [true, 0, true, "Edit"]);
  await p.click("#edit-btn"); await p.fill('#form [name="edition"]', "Platinum"); await p.click("#edit-btn"); await wait(80);
  ok("Edit turns it into the form, Done back, and it's saved", await ev(() => $("panel").classList.contains("reading") && /Platinum/.test($("read").textContent) && JSON.parse(localStorage.getItem("ma-library")).games[0].edition === "Platinum"));
  await ev(() => closePanel());

  // groups in the List
  await set([game("a", "Saga", "PlayStation 2", { value: 20, valueCur: "EUR" }), game("b", "Newer", "PlayStation 5"), game("c", "Lone Game", "PlayStation 2")]);
  await p.selectOption("#group", "platform"); await wait(60);
  same("the List is grouped, with a count and a value", await ev(() => [...document.querySelectorAll("tr.group")].map(r => r.textContent)), ["PlayStation 22 · €20.00", "PlayStation 51"]);
  ok("the column it's grouped by goes", !(await heads()).includes("platform")); await p.selectOption("#group", ""); await wait(60); ok("and None ungroups it", await ev(() => !document.querySelector("tr.group")));

  // saved filters
  await ev(() => { filterNow().ticks.platform = ["PlayStation 2"]; render(); }); await p.click('.side-row.new:text-is("Save this filter")'); await p.fill(".side-name", "Old ones"); await p.keyboard.press("Enter"); await wait(60);
  const old = p.locator('.side-row:has-text("Old ones")'); ok("a filter is kept under its name, and marked while it's on", await old.getAttribute("aria-current") === "true"); await old.click(); await wait(60); ok("a click takes it off", await ev(() => visible().length === 3)); await old.click(); await wait(60); ok("and puts it on", await ev(() => visible().length === 2));
  await p.reload(); await wait(400); ok("it's there after a restart", await old.count() === 1); await p.hover(".side-both"); await p.click(".side-x"); await wait(60); ok("and can be removed", await old.count() === 0); await p.click("#toast button"); await wait(60); ok("with Undo", await old.count() === 1);

  // the menu to rename or delete a collection, also when the sidebar is open
  await p.click('.side-row.new:text-is("New collection")'); await p.fill(".side-name", "Loft"); await p.keyboard.press("Enter"); await wait(100); await p.click(".side-more"); await p.click('#list-menu .menu-row:has-text("Rename Loft")'); await p.fill("#list-menu input", "Attic"); await p.keyboard.press("Enter"); await wait(100);
  ok("a collection is made and renamed from the sidebar", await ev(() => lib.lists.length === 1 && lib.lists[0].name === "Attic" && ui.list === lib.lists[0].id && /Attic/.test($("side").textContent)));
  await p.click(".side-more"); await p.click('#list-menu .menu-row:has-text("Delete Attic")'); await p.click('#list-menu .btn.danger'); await wait(100); ok("and deleted there", await ev(() => !lib.lists.length && $("list-menu").hidden && ui.list === "all"));

  // goals
  await set([game("a", "Saga", "PlayStation 2"), game("b", "Saga III: Gold Edition", "PlayStation 4")]);
  await p.click('.side-add[aria-label="New goal"]'); await p.fill('.goal-form [name="words"]', "Saga"); await wait(400);
  ok("a new goal says how far it is", /^2 of 3 games$/.test(await p.textContent(".goal-form .hint")), await p.textContent(".goal-form .hint")); await p.click('.goal-form .btn.primary'); await wait(400);
  const at = () => ev(() => { const g = lib.goals[0], m = Goals.count(g); return [m.have, m.of, Goals.rowsOf(g).map(r => r.g.t + ":" + r.alts.map(a => a.g.t).join("+")).join("|")]; });
  same("remasters, editions and collections are listed under the first release", await at(), [2, 3, "Saga:Saga: Final Mix+Saga HD 1.5 ReMIX|Saga II:Saga II: Final Mix++Saga II HD+Saga HD 1.5 ReMIX+Saga: Second Verse|Saga III:Saga III: Gold Edition"]);
  ok("the goal shows them, and a collection it knows nothing about apart", await ev(() => document.querySelector("#goal h2").textContent === "Every Saga" && /Have it as Saga III: Gold Edition/.test($("goal").textContent) && /Saga Anthology/.test(document.querySelector(".goal-extra").textContent) && !/Saga Hack/.test($("goal").textContent)), await ev(() => $("goal").textContent));
  await ev(async () => { lib.games.push({ id: "c", title: "Saga HD 1.5 ReMIX", platform: "PlayStation 3", added: today() }); await persist(); render(); }); await wait(200); same("a collection ticks off the games in it", (await at()).slice(0, 2), [3, 3]);
  ok("a game you have yourself comes before the collection's", await ev(() => { const m = Goals.count(lib.goals[0]); return m.got.get("saga").i.id === "a" && m.got.get("saga2").as === "Saga HD 1.5 ReMIX"; }));
  await p.locator(".alts summary").nth(1).click(); await p.locator('.alts[open] li:has-text("Second Verse") button').click(); await wait(200); same("another version can count by itself", (await at()).slice(0, 2), [3, 4]);
  await p.click("#toast button"); await wait(200); same("with Undo", [await at().then(x => x[1]), await ev(() => "count" in lib.goals[0])], [3, false]);
  await ev(async () => { lib.games = lib.games.filter(i => i.id === "b"); await persist(); render(); }); await wait(200);
  await p.click('.gap-do .leave[aria-label="Leave Saga out"]'); await wait(200); same("a game left out takes its other versions with it", await at().then(x => [x[0], x[1], /Final Mix\|/.test(x[2])]), [1, 2, false]);
  await p.click('.gap-card:has-text("Saga II") .btn:text-is("Wishlist")'); await wait(200); ok("a missing game goes on the wishlist", await ev(() => lib.games.some(i => i.wish && i.title === "Saga II") && /On your wishlist/.test($("goal").textContent)));
  await p.reload(); await wait(500); same("goals are kept in the library", await ev(() => [lib.goals.length, lib.goals[0].skip]), [1, ["saga"]]);
  await ev(async () => { lib.goals = [{ id: "x", name: "PS3", words: "Saga", platform: "PlayStation 3", region: "" }, { id: "y", name: "PS5", words: "", platform: "PlayStation 5", region: "PAL" }]; lib.games = [{ id: "n", title: "Later", platform: "PlayStation 5", added: today() }]; ui.goal = "x"; render(); }); await wait(600);
  same("on one platform a collection counts when its games aren't there", await ev(() => Goals.rowsOf(lib.goals[0]).map(r => r.g.t)), ["Saga II HD", "Saga HD 1.5 ReMIX", "Saga Anthology"]);
  same("a game this platform's list lacks counts through its sister", await ev(() => { const m = Goals.count(lib.goals[1]); return [m.have, m.of, m.extra.map(i => i.title).join()]; }), [1, 2, "Later"]);
  await ev(() => adopt({ ...lib, goals: [] })); await wait(100); ok("a goal deleted on another device closes", await ev(() => ui.goal === null && $("goal").hidden && !$("list").hidden));

  // covers from a sister platform
  const f = await ev(async () => { const a = await findGames({ title: "Newer", platform: "PlayStation 5", region: "PAL" }), c = await findGames({ title: "Later", platform: "PlayStation 5" }), d = await findGames({ title: "Newer", platform: "PlayStation 4" }); return [a, c, d].map(r => [r.sure, r.list[0].boxOf, r.list[0].fields.platform, r.list[0].fields.year || 0, /eu\.jpg$/.test(r.list[0].image || "")]); });
  same("the same title's box on a sister platform is taken, and said", f, [[true, "PlayStation 4", "PlayStation 5", 2024, true], [true, "PlayStation 4", "PlayStation 5", 0, true], [true, "", "PlayStation 4", 2024, true]]);
  const cover = await ev(async () => { const png = await new Promise(r => { const c = document.createElement("canvas"); c.width = 30; c.height = 40; c.getContext("2d").fillRect(0, 0, 30, 40); c.toBlob(x => x.arrayBuffer().then(r)); }); const i = { id: "q", title: "Newer", platform: "PlayStation 5", added: today() }; lib.games = [i]; Store.fetchImage = async () => png; const r = await findGames(i); await fillFrom(i, r.list[0], "games", false); render(); openPanel("q"); const out = [i.coverOf, i.platform, document.querySelector(".cover-of")?.textContent]; await setCover(i, await shrink(new Blob([png]))); return [...out, "coverOf" in i]; });
  same("the panel says whose cover it is, until there's another", cover, ["PlayStation 4", "PlayStation 5", "Cover of the PlayStation 4 version Change", false]);

  // over the titles in a narrow window, the sidebar goes once something is chosen
  await p.setViewportSize({ width: 402, height: 800 }); await ev(() => { closePanel(); ui.side = false; ui.goal = null; render(); }); await p.click("#side-btn"); await wait(250); const open = await ev(() => Side.isOpen()); await p.click('.side-row:has-text("Wishlist")'); await wait(100);
  same("on a phone the sidebar closes after a choice", [open, await ev(() => [Side.isOpen(), ui.shelf])], [true, [false, "wish"]]);
  for (const width of [360, 402]) { await p.setViewportSize({ width, height: 800 }); await wait(80); ok(`the toolbar's first row holds Add at ${width}`, await ev(() => Math.abs($("add").getBoundingClientRect().top - $("side-btn").getBoundingClientRect().top) < 4)); }

  // a long list: only the rows near the window exist, and everything still works as with all of them
  await p.setViewportSize({ width: 1500, height: 900 });
  await set(Array.from({ length: 900 }, (_, k) => game("n" + k, "Game " + String(k).padStart(3, "0"), k % 2 ? "NES" : "SNES", { edition: k === 700 ? "The only edition with a name this long" : "" }))); await wait(80);
  const rows = () => ev(() => [...document.querySelectorAll("#list-body tr[data-id]")].map(r => r.dataset.id));
  let near = await rows(); ok("a long list draws the rows near the window", near[0] === "n0" && near.length > 20 && near.length < 120, near.length);
  ok("its columns are as wide as the longest text needs", await ev(() => { const th = $("list-head").querySelector('[data-k="edition"]').getBoundingClientRect().width, s = h("span", { textContent: lib.games[700].edition }); s.style.cssText = "position:absolute;white-space:nowrap;font:" + getComputedStyle($("list-body").querySelector("td.num, td:nth-child(3)")).font; document.body.append(s); const w = s.getBoundingClientRect().width; s.remove(); return th >= w; }));
  await ev(() => { $("main").scrollTop = $("main").scrollHeight; }); await wait(120); near = await rows(); same("scrolled to the end, the last row is there and nothing is below it", [near.at(-1), await ev(() => { const r = [...$("list-body").children].at(-1); return r.dataset.id; })], ["n899", "n899"]);
  await ev(() => { $("main").scrollTop = $("main").scrollHeight / 2; }); await wait(120); ok("halfway, the window is full of rows", await ev(() => { const m = $("main").getBoundingClientRect(); return [m.top + 80, m.top + m.height / 2, m.bottom - 60].every(y => document.elementFromPoint(m.left + m.width / 2, y)?.closest("tr[data-id]")); }));
  await ev(() => openPanel("n850")); await wait(900); ok("an item far away is brought into view when it opens", await ev(() => { const r = $("list-body").querySelector('[data-id="n850"]')?.getBoundingClientRect(), m = $("main").getBoundingClientRect(); return !!r && r.top >= m.top && r.bottom <= m.bottom && $("list-body").querySelector('[aria-current="true"]').dataset.id === "n850"; }));
  await ev(() => document.activeElement.blur()); await p.keyboard.press("ArrowDown"); await wait(500); same("the arrow keys go on from there", await ev(() => [ui.sel, $("list-body").querySelectorAll('[aria-current="true"]').length]), ["n851", 1]); await ev(() => closePanel()); await wait(60);
  await ev(() => { $("main").scrollTop = 0; }); await wait(120); await p.click('#list-body tr[data-id="n2"] .pick-one'); await ev(() => { $("main").scrollTop = 20000; }); await wait(150); const far = (await rows())[25]; await p.click(`#list-body tr[data-id="${far}"] .pick-one`, { modifiers: ["Shift"] }); await wait(60);
  same("Shift picks the rows between, also those not drawn", await ev(() => ui.picked.size), +far.slice(1) - 1); await ev(() => { $("main").scrollTop = 0; }); await wait(120); same("and they show it when they come back", await ev(() => [1, 2, 9].map(k => { const r = $("list-body").querySelector(`[data-id="n${k}"]`); return r.classList.contains("picked") && r.querySelector(".pick-one").checked; })), [false, true, true]); await ev(() => { ui.picked.clear(); render(); });
  await p.click('#list-head th[data-k="title"]'); await wait(80); same("sorting turns the whole list round", (await rows())[0], "n899"); await ev(() => { ui.dir = {}; });
  await ev(() => { ui.group.games = "platform"; render(); }); await wait(60); same("groups count all their items", await ev(() => $("list-body").querySelector("tr.group span").textContent), "450"); await ev(() => { ui.group.games = ""; });
  await p.fill("#q", "Game 00"); await wait(80); same("a short result is drawn whole", [(await rows()).length, await ev(() => document.querySelectorAll(".list-size, .list-gap").length)], [10, 0]); await p.fill("#q", ""); await wait(60);

  // the line under the tab moves once a second while the window is in use, and nothing runs when it isn't
  const glide = () => ev(async () => { const at = () => document.querySelector(".tabs").style.getPropertyValue("--glide"), a = at(); await new Promise(r => setTimeout(r, 1300)); return at() !== a; });
  await ev(() => { document.hasFocus = () => true; dispatchEvent(new Event("focus")); }); ok("the line under the tab moves", await glide()); await ev(() => { document.hasFocus = () => false; dispatchEvent(new Event("blur")); }); ok("and rests while another window is in use", !await glide());
  ok("nothing else is animated while the app is left alone", await ev(() => document.getAnimations().filter(a => a.playState === "running").length === 0));

  // things that once went wrong
  await p.setViewportSize({ width: 1500, height: 900 }); await ev(() => { ui.side = true; ui.sort = {}; ui.dir = {}; });
  await set([game("a", "One", "NES"), game("b", "Two", "SNES")]); await ev(() => { ui.saved.games = []; filterNow().ticks.platform = ["NES", "SNES"]; render(); }); await p.click('#side .side-row.new:has-text("Save this filter")'); await p.fill("#side .side-name", "Nintendo"); await p.keyboard.press("Enter"); await ev(() => { filterNow().ticks.platform = ["SNES", "NES"]; render(); });
  same("a saved filter is recognised in whichever order it was ticked", await ev(() => [...$("side").querySelectorAll('.side-both .side-row[aria-current="true"]')].map(r => r.querySelector(".side-t").textContent)), ["Nintendo"]); await ev(() => { ui.saved.games = []; delete ui.show.games; render(); });
  const two = () => [game("a", "Saga", "PlayStation 2", { rating: 3, year: 2002, valueCur: "EUR", value: 5 }), game("b", "Newer", "PlayStation 5", { year: 2024 }), game("c", "Lone Game", "PlayStation 2", { wish: true })], sagas = { id: "g", name: "Every Saga", words: "Saga", platform: "", region: "" };
  const goal = async () => { await ev(g => { lib.goals = [g]; ui.goal = "g"; ui.goalEdit = false; render(); }, sagas); await p.waitForSelector("#goal .card[data-id]"); };
  await set(two()); await p.click('#list-head th[data-k="title"]'); await wait(60);
  same("a click on a column's name sorts at once, and is remembered", await ev(() => [[...document.querySelectorAll("#list-body tr")].map(r => r.dataset.id).join(), $("list-head").querySelector('[data-k="title"]').getAttribute("aria-sort"), JSON.parse(localStorage.getItem("ma-ui")).dir.games]), ["a,b", "descending", -1]); await ev(() => { ui.dir = {}; });
  await set(two()); await ev(() => showShelf("wish", "all")); await goal(); await p.click("#goal .card[data-id]"); await wait(80); same("a goal's game opens, whatever was open before", await ev(() => ui.sel), "a");
  await set([...two(), game("d", "Saga II", "PlayStation 2"), game("e", "Saga Also", "PlayStation 2")]); await goal(); await p.click('#goal .card[data-id="a"]'); await ev(() => document.activeElement.blur()); await p.keyboard.press("ArrowRight"); await wait(80); same("in a goal the arrow keys go to its next game", await ev(() => ui.sel), "d"); await p.keyboard.press("ArrowRight"); await wait(80); await p.keyboard.press("ArrowRight"); await wait(80); same("and stop at the last one", await ev(() => ui.sel), "e");
  await set(two()); await goal(); await ev(() => { lib.lists = [{ id: "l1", name: "For sale" }]; render(); }); await wait(60); await p.click("#side .side-more"); await p.click('#list-menu .menu-row:has-text("For sale")'); await wait(80); same("the collections menu leaves the goal", await ev(() => [ui.goal, ui.list, $("goal").hidden]), [null, "l1", true]);
  await set(two()); await goal(); await p.fill("#q", "Newer"); await wait(80); same("searching leaves the goal and shows what's found", await ev(() => [ui.goal, [...document.querySelectorAll("#list-body tr")].map(r => r.dataset.id).join()]), [null, "b"]);
  await set(two()); await ev(() => { ui.picked.add("a"); render(); }); await goal(); same("the bar for ticked titles isn't over a goal", await ev(() => $("bulk").hidden), true); await ev(() => ui.picked.clear());
  await set(two()); await goal(); await p.click("#goal .goal-do .btn"); await wait(60); await ev(() => Goals.start()); await wait(60); same("New goal is new, also while another is being changed", await ev(() => $("goal").querySelector("h2").textContent), "New goal");
  await set(two()); await goal(); await p.click('#goal .card[data-id="a"]'); await ev(() => { const was = lookupItem; lookupItem = () => {}; moveTo(current(), "games", "movies").finally(() => { lookupItem = was; }); }); await wait(150); same("no goal over another tab after a title moves there", await ev(() => [ui.col, $("goal").hidden]), ["movies", true]); await ev(() => { lib.movies = []; closePanel(); });
  await set(two()); await ev(() => openPanel("a")); await p.focus("#read .stars"); await p.keyboard.press("ArrowRight"); await wait(80); await p.keyboard.press("ArrowRight"); await wait(80); same("stars go on with the arrow keys in the panel", await ev(() => [ui.sel, lib.games.find(i => i.id === "a").rating]), ["a", 4]);
  await p.selectOption('#read [name="status"]', "Finished"); await wait(450); same("a status chosen while reading is saved", await ev(() => JSON.parse(localStorage.getItem("ma-library")).games[0].status), "Finished");
  await ev(() => { lib.lists = [{ id: "l1", name: "For sale" }]; lib.games[0].list = "l1"; openPanel("a"); }); await wait(60); await ev(() => { document.activeElement.blur(); lib.lists[0].name = "Swaps"; render(); }); await wait(60); ok("the panel follows a collection's new name", await ev(() => /Swaps/.test($("read").textContent)));
  await set(two()); await ev(() => { lib.lists = [{ id: "l1", name: "For sale" }]; render(); }); for (const name of ["for sale", "Wishlist"]) { await p.click('.side-row.new:has-text("New collection")'); await p.fill(".side-name", name); await p.keyboard.press("Enter"); await wait(80); await p.keyboard.press("Escape"); await wait(40); } same("the sidebar doesn't make a second collection by one name", await ev(() => lib.lists.map(l => l.name)), ["For sale"]);
  const kept = await ev(async () => { lib.lists = []; const was = Store.gamesPlatform, g = { id: "z", name: "", words: "Zeta", platform: "PlayStation 3", region: "" }, l = {}; lib.goals = [g]; ui.goal = "z";
    const n = async () => { render(); await new Promise(r => setTimeout(r, 120)); return $("goal").querySelector(".goal-head p")?.textContent; };
    Store.gamesPlatform = async f => f === "ps3" ? '[{"t":"Zeta One","y":"2007"}]' : was(f); GameList.reload(); const a = await n(); Store.gamesPlatform = async f => f === "ps3" ? '[{"t":"Zeta One","y":"2007"},{"t":"Zeta Two","y":"2009"}]' : was(f); GameList.reload(); const b = await n(); Store.gamesPlatform = was; GameList.reload(); lib.goals = []; ui.goal = null; render(); return [a, b]; });
  same("a goal counts again after the game list is updated", kept, ["0 of 1", "0 of 2"]);
  const csv = await ev(async () => { lib.games = []; ui.shelf = "owned"; ui.list = "all"; await importCSV('Title,Platform,Notes\r\nSaga,PlayStation 2,a 12" box\r\nNewer,PlayStation 5,"said ""hi"", twice"\r\n'); if ($("batch").open) $("batch").close(); return lib.games.map(i => [i.title, i.notes]); });
  same("an inch mark in a CSV doesn't swallow the rows after it", csv, [["Saga", 'a 12" box'], ["Newer", 'said "hi", twice']]);
  const blank = await ev(() => { lib.games = ["D", "B", "C", "A"].map((t, k) => ({ id: t, title: t, platform: "PC", added: "2026-01-01", ...(k % 2 ? { region: "" } : {}) })); ui.sort.games = "region"; const l = visible().map(i => i.title).join(""); ui.sort = {}; return l; }); same("titles without the sorted field stay in order of title", blank, "ABCD");

  // every look and width
  await set([game("a", "Saga", "PlayStation 2", { value: 20, valueCur: "EUR" }), game("b", "Saga III: Gold Edition", "PlayStation 4")]); await ev(() => { lib.goals = [{ id: "x", name: "Every Saga with a name that is rather long", words: "Saga", platform: "", region: "" }]; render(); }); await wait(300);
  // drawn again while a name is being typed, as after a change from another device
  await p.setViewportSize({ width: 1500, height: 900 }); await ev(() => { ui.side = true; closePanel(); render(); [...document.querySelectorAll("#side .side-row.new")].find(b => b.textContent === "New collection").click(); }); await wait(60); await p.keyboard.type("Half a na"); await ev(() => render()); await wait(60); await p.keyboard.type("me");
  same("a name typed in the sidebar stays when the sidebar is drawn again", await ev(() => [...document.querySelectorAll("#side .side-name")].map(i => i.value)), ["Half a name"]); await p.keyboard.press("Escape"); await wait(40); ok("and Escape leaves it", await ev(() => !document.querySelector("#side .side-name")));
  // an export with covers and back: photos of the title and photos of its history
  same("a title comes back from an export with its photos and those of its history", await ev(async () => {
    const pic = await new Promise(r => Object.assign(document.createElement("canvas"), { width: 4, height: 4 }).toBlob(async b => r(new Uint8Array(await b.arrayBuffer())), "image/png")), was = lib.games, i = { id: "x", title: "Photographed", platform: "PC", cover: "x.png", photos: ["x-p1.png"], history: [{ id: "h", what: "Repaired", on: "2025", photos: ["history-1.png"] }] };
    lib.games = []; await importCSV(toCSV(["games"], [{ colKey: "games", item: i }], true), new Map(["covers/x.png", "photos/x-p1.png", "photos/history-1.png"].map(n => [n, async () => new Uint8Array(pic)]))); const g = lib.games[0]; lib.games = was; render(); return [!!g.cover, g.photos?.length, g.history?.[0].photos?.length];
  }), [true, 1, 1]);
  const wide = [];
  for (const theme of ["hakobune", "washi", "sumi", "yoru", "tsubaki", "cyberpunk"]) for (const width of [360, 402, 640, 840, 1100, 1600, 2150]) {
    await p.setViewportSize({ width, height: 800 });
    for (const how of ["goal", "edit", "list", "panel"]) for (const side of [true, false]) {
      const over = await ev(async ([theme, how, side]) => { Object.assign(ui, { theme, side, goal: how === "goal" || how === "edit" ? "x" : null, goalEdit: how === "edit" }); applyTheme(); if (how === "panel") openPanel("a"); else if (ui.sel) closePanel(); render(); await new Promise(r => setTimeout(r, 15)); return document.documentElement.scrollWidth - innerWidth; }, [theme, how, side]);
      if (over > 0) wide.push([theme, width, how, side, over].join(" "));
    }
  }
  ok("fits in every look and width", !wide.length, wide.slice(0, 8));
  ok("no errors in the page", !errors.length, errors.slice(0, 5));
  await b.close(); server.close(); console.log(bad ? `${bad} failed` : "all passed"); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(String(e.message || e).slice(0, 700)); process.exit(1); });
