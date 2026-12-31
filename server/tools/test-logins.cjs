/* Logins, over HTTP: node server/tools/test-logins.cjs <server program>
   Starts the server on 127.0.0.1 with a data folder of its own and tries every route in src/main.rs without a login, with a
   made-up one, with a token, and with somebody else's. The routes are read from the source, so a new one is tried too. */
const { spawn, execFileSync, spawnSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const bin = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), "hako-logins-")), port = 21000 + Math.floor(Math.random() * 1000);
let failed = 0; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };
const ask = (method, p, { body, cookie, token, headers = {} } = {}) => new Promise((res, rej) => {
  const b = body === undefined ? null : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  const r = http.request({ host: "127.0.0.1", port, method, path: "/api/v1/" + p, headers: { ...(method === "GET" ? {} : { "X-Hakobune": "1" }), ...(b ? { "Content-Length": b.length } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: "Bearer " + token } : {}), ...headers } }, a => {
    const all = []; a.on("data", d => all.push(d)); a.on("end", () => { const text = Buffer.concat(all).toString(); let json = null; try { json = JSON.parse(text); } catch (e) {} res({ status: a.statusCode, text, json, set: (a.headers["set-cookie"] || [])[0] || "", headers: a.headers }); });
  }); r.on("error", rej); r.end(b || undefined);
});
const jar = r => r.set.split(";")[0];

const library = require("./library.cjs");
(async () => {
  // a library from before there were accounts
  fs.writeFileSync(path.join(data, "library.json"), JSON.stringify({ version: 2, games: [{ id: "a", title: "Ico" }] }));
  const server = spawn(bin, [], { env: { ...process.env, HAKOBUNE_DATA: data, HAKOBUNE_ADDR: `127.0.0.1:${port}`, HAKOBUNE_PROXIES: "127.0.0.1" }, stdio: ["ignore", "ignore", "pipe"] });
  const stop = setTimeout(() => server.kill(), 60000); let log = "";
  await new Promise((res, rej) => { server.stderr.on("data", d => { log += d; if (/on http/.test(log)) res(); }); server.on("exit", c => rej(new Error("the server exited " + c))); });
  try {
    const src = fs.readFileSync(path.join(__dirname, "../src/main.rs"), "utf8").split("#[cfg(test)]")[0];
    // a passport is for whoever has its code (test-sharing.cjs has what it may show); with any other there is nothing
    { const got = []; for (const p of ["passport/x.png", "passport/x.png/x.png", "passport/" + "a".repeat(24)]) got.push((await ask("GET", p)).status); ok("no passport without its code", got.every(s => s === 404), got); }
    const open = new Set(["GET passport/x.png", "GET passport/x.png/x.png", "GET info", "GET session", "POST session", "POST session/first", "POST session/invite", "POST session/app", "POST oidc/start", "GET oidc/callback"]);
    const routes = [...src.matchAll(/\(Method::(\w+), \[([^\]]+)\]/g)].map(m => [m[1].toUpperCase(), m[2].split(",").map(s => s.trim()).map(s => s.startsWith('"') ? s.slice(1, -1) : "x.png").join("/")]);
    routes.push(["DELETE", "session"]);
    const closed = routes.filter(([m, p]) => !open.has(`${m} ${p}`));
    ok("the routes are found in the source", closed.length >= 25 && routes.length - closed.length >= 5, routes.length);
    const all = async (how, want) => { const bad = []; for (const [m, p] of closed) { const r = await ask(m, p, { ...how, body: m === "GET" || m === "DELETE" ? undefined : {} }); if (r.status !== want || r.text.includes("Ico")) bad.push(`${m} ${p} ${r.status}`); } return bad; };

    ok("before the first account nothing is answered", !(await all({}, 401)).length, await all({}, 401));
    let s = await ask("GET", "session"); ok("a new server asks for the first account", s.json.first === true && s.json.person === null, s);
    ok("signing in needs the X-Hakobune header", (await ask("POST", "session/first", { body: { name: "ann", password: "anns password" }, headers: { "X-Hakobune": "0" } })).status === 403);
    const two = await Promise.all(["ann", "eve"].map(name => ask("POST", "session/first", { body: { name, password: "a long password" } })));
    ok("of two first accounts at once only one is made", two.filter(r => r.status === 204).length === 1 && two.filter(r => r.status === 400).length === 1, two.map(r => r.status));
    const won = two.find(r => r.status === 204), ann = jar(won), name = two.indexOf(won) ? "eve" : "ann";
    ok("the cookie can't be read by a page", /HttpOnly/.test(won.set) && /SameSite=Lax/.test(won.set) && !/Secure/.test(won.set), won.set);
    ok("the first account has the library that was there", (await ask("GET", "library", { cookie: ann })).text.includes("Ico"));
    for (const [what, how] of [["without a login", {}], ["with a made-up cookie", { cookie: "hakobune=abc" }], ["with a made-up token", { token: "hakobune_abc" }], ["with a made-up token next to a real cookie", { token: "hakobune_abc", cookie: ann }]]) { const bad = await all(how, 401); ok(`every route is closed ${what}`, !bad.length, bad); }
    const i = await ask("GET", "info"); ok("a stranger learns that this is the server, not where its data is", i.json.app === "Hakobune" && !("data" in i.json), i.json);
    ok("and where its source code is, on every page", /^https:/.test(i.json.source) && (await Promise.all(["/", "/passport.html"].map(async u => (await (await fetch(`http://127.0.0.1:${port}${u}`)).text()).includes(`<meta name="hakobune-source" content="${i.json.source}">`)))).every(Boolean) && (await fetch(`http://127.0.0.1:${port}/licenses.txt`)).ok);

    const https = await ask("POST", "session", { body: { name, password: "a long password" }, headers: { "X-Forwarded-Proto": "https" } });
    ok("over https the cookie is for https and this name only", /^__Host-hakobune=/.test(https.set) && /; Secure/.test(https.set) && /Path=\//.test(https.set) && !/Domain/.test(https.set), https.set);

    // a second person
    const add = await ask("POST", "people", { cookie: ann, body: { name: "Bob" } }); ok("an admin adds someone and gets an invite", add.status === 200 && add.json.code.length > 40, add);
    ok("the invite says whose it is", (await ask("POST", "session/invite", { body: { code: add.json.code } })).json?.name === "Bob");
    ok("a short password isn't taken", (await ask("POST", "session/invite", { body: { code: add.json.code, password: "short" } })).status === 400);
    const bob = jar(await ask("POST", "session/invite", { body: { code: add.json.code, password: "bobs password" } }));
    ok("the invite signs Bob in and works once", /^hakobune=./.test(bob) && (await ask("POST", "session/invite", { body: { code: add.json.code, password: "eves password" } })).status === 400);
    ok("Bob starts with an empty library", (await ask("GET", "library", { cookie: bob })).status === 204);
    const put = await ask("PUT", "library", { cookie: bob, body: { version: 2, games: [{ id: "b", title: "Rez" }] }, headers: { "X-Hakobune-Date": "2026-12-24" } });
    await ask("PUT", "covers/bob.png", { cookie: bob, body: "bobs picture" });
    ok("his library is his own, his pictures are in his own folder", put.status === 200 && library(data, "Bob").includes("Rez") && fs.existsSync(path.join(data, "people", add.json.id, "covers", "bob.png")), put);
    ok("neither sees the other's library or covers", !(await ask("GET", "library", { cookie: ann })).text.includes("Rez") && (await ask("GET", "covers/bob.png", { cookie: ann })).status === 404 && !(await ask("GET", "library", { cookie: bob })).text.includes("Ico") && !(await ask("GET", "covers", { cookie: ann })).json.length);
    ok("a page that holds one person's library can't save into another's", (await ask("PUT", "library", { cookie: ann, body: { version: 2, games: [] }, headers: { "X-Hakobune-Person": add.json.id } })).status === 401 && (await ask("GET", "library", { cookie: ann })).text.includes("Ico"));
    ok("the game list is shared", (await ask("GET", "games/status", { cookie: bob })).text === (await ask("GET", "games/status", { cookie: ann })).text);
    const admin = []; for (const [m, p] of closed.filter(r => r[1].startsWith("people"))) admin.push((await ask(m, p, { cookie: bob, body: m === "GET" || m === "DELETE" ? undefined : {} })).status);
    ok("what admins do is closed to Bob", admin.length >= 5 && admin.every(x => x === 403), admin);

    // sharing: Ann's library, for Bob
    const annId = (await ask("GET", "session", { cookie: ann })).json.person.id, at = p => `shared/${annId}/${p}`, put2 = (p, how, body, headers = {}) => ask("PUT", at(p), { ...how, body, headers });
    const lib = async how => (await ask("GET", at("library"), how)), share = (cookie, name, edit) => ask("POST", "account/shares", { cookie, body: { name, edit } });
    await ask("PUT", "covers/ann.png", { cookie: ann, body: "anns picture" });
    ok("a library that isn't shared can't be opened, by its owner's id either", (await lib({ cookie: bob })).status === 410 && (await ask("GET", at("covers/ann.png"), { cookie: bob })).status === 410 && (await put2("library", { cookie: bob }, { version: 2 })).status === 410);
    ok("a stranger gets nowhere near it", (await lib({})).status === 401);
    ok("sharing needs an account by that name, and not one's own", (await share(ann, "nobody", false)).status === 400 && (await share(ann, name, false)).status === 400);
    ok("Ann lets Bob look", (await share(ann, "bob", false)).status === 204 && (await ask("GET", "account/shares", { cookie: bob })).json.from[0].id === annId);
    const look = await lib({ cookie: bob });
    ok("Bob sees her library and covers", look.text.includes("Ico") && (await ask("GET", at("covers/ann.png"), { cookie: bob })).text === "anns picture", look);
    const no = []; for (const [m, p] of [["PUT", "library"], ["PUT", "covers/x.png"], ["DELETE", "covers/ann.png"], ["PUT", "covers/small/ann.png"]]) no.push((await ask(m, at(p), { cookie: bob, body: m === "PUT" ? { version: 2 } : undefined, headers: { "X-Hakobune-Seen": look.json.seen } })).status);
    ok("looking changes nothing", no.every(x => x === 403) && (await ask("GET", "covers/ann.png", { cookie: ann })).status === 200, no);
    const past = []; for (const p of ["account", "people", "games/status", "fetch/image?url=x", "shared/" + annId + "/library", "covers/../accounts.json", "covers/%2e%2e%2faccounts.json"]) past.push((await ask("GET", at(p), { cookie: bob })).status);
    ok("a share opens the library and its covers, nothing else", past.every(x => x >= 400), past);
    ok("it goes one way", (await ask("GET", `shared/${add.json.id}/library`, { cookie: ann })).status === 410);
    await share(ann, "bob", true); const wrote = await put2("library", { cookie: bob }, { version: 2, games: [{ id: "a", title: "Ico" }, { id: "c", title: "Okami" }] }, { "X-Hakobune-Seen": look.json.seen, "X-Hakobune-Person": add.json.id });
    ok("Bob can change it when she says so, and his own stays as it was", wrote.status === 200 && (await ask("GET", "library", { cookie: ann })).text.includes("Okami") && !(await ask("GET", "library", { cookie: bob })).text.includes("Okami"), wrote);
    ok("changes from both are noticed", (await put2("library", { cookie: bob }, { version: 2, games: [] }, { "X-Hakobune-Seen": look.json.seen, "X-Hakobune-Merge": "1" })).status === 409);
    const bobTok = await ask("POST", "account/tokens", { cookie: bob, body: { name: "t" } }); ok("a token opens only its owner's library", (await lib({ token: bobTok.json.token })).status === 403);
    for (const t of (await ask("GET", "account", { cookie: bob })).json.tokens) await ask("DELETE", "account/devices/" + t.id, { cookie: bob });
    await ask("DELETE", "account/shares/to/" + add.json.id, { cookie: ann }); ok("a share that ended is over at once", (await lib({ cookie: bob })).status === 410);
    await share(ann, "bob", true); await ask("DELETE", "account/shares/from/" + annId, { cookie: bob }); ok("Bob can leave by himself", (await lib({ cookie: bob })).status === 410 && !(await ask("GET", "account/shares", { cookie: ann })).json.to.length);

    // tokens
    const tok = (await ask("POST", "account/tokens", { cookie: bob, body: { name: "phone" } })).json.token;
    ok("a token opens the library of the person who made it", (await ask("GET", "library", { token: tok })).text.includes("Rez"));
    const annTok = (await ask("POST", "account/tokens", { cookie: ann, body: { name: "script" } })).json.token, reach = [];
    for (const [m, p] of closed.filter(r => /^(people|account)/.test(r[1]))) reach.push((await ask(m, p, { token: annTok, body: m === "GET" || m === "DELETE" ? undefined : {} })).status);
    ok("no token reaches accounts, not even an admin's", reach.length >= 9 && reach.every(x => x === 403), reach);
    const acc = (await ask("GET", "account", { cookie: bob })).json;
    await ask("DELETE", "account/devices/" + acc.tokens[0].id, { cookie: ann }); ok("nobody signs out somebody else's token", (await ask("GET", "library", { token: tok })).status === 200);
    await ask("DELETE", "account/devices/" + acc.tokens[0].id, { cookie: bob }); ok("a removed token is over at once", (await ask("GET", "library", { token: tok })).status === 401);
    ok("no answer or file holds a password, cookie or token", ![JSON.stringify(acc), fs.readFileSync(path.join(data, "hakobune.db"), "latin1"), fs.readFileSync(path.join(data, "accounts.json"), "utf8")].some(t => ["bobs password", bob.split("=")[1], tok, annTok].some(x => t.includes(x))) && !JSON.stringify(acc).includes("hash"));

    // the desktop app: Allow in the browser, a code, and the secret behind the challenge
    const crypto = require("crypto"), verifier = crypto.randomBytes(48).toString("base64url"), challenge = crypto.createHash("sha256").update(verifier).digest("base64url"), allow = async () => (await ask("POST", "account/apps", { cookie: bob, body: { challenge, name: "desk" } })).json.code;
    let c = await allow(); const stolen = await ask("POST", "session/app", { body: { code: c, verifier: "x".repeat(64) } }), after = await ask("POST", "session/app", { body: { code: c, verifier } });
    ok("a code is worth nothing without the app's secret, and is spent by trying", stolen.status === 400 && after.status === 400, [stolen.status, after.status]);
    c = await allow(); const desk = await ask("POST", "session/app", { body: { code: c, verifier } }); ok("the app gets a token for the person who pressed Allow", desk.json?.person.name === "Bob" && (await ask("GET", "library", { token: desk.json.token })).text.includes("Rez"), desk);
    ok("the code works once", (await ask("POST", "session/app", { body: { code: c, verifier } })).status === 400); ok("the app can sign itself out", (await ask("DELETE", "session", { token: desk.json.token })).status === 204 && (await ask("GET", "library", { token: desk.json.token })).status === 401);

    // guessing
    const guess = async (who, from) => (await ask("POST", "session", { body: { name: who, password: "nope nope" }, headers: { "X-Forwarded-For": from } }));
    const tries = []; for (let n = 0; n < 7; n++) tries.push(await guess(name, "203.0.113.5"));
    ok("guessing has to wait after a few tries", tries.slice(0, 5).every(r => r.status === 400) && tries[6].status === 429 && +tries[6].headers["retry-after"] > 0, tries.map(r => r.status));
    ok("somebody else's guesses don't lock the owner out", (await ask("POST", "session", { body: { name, password: "a long password" }, headers: { "X-Forwarded-For": "203.0.113.9" } })).status === 204);
    const a1 = await guess(name, "203.0.113.20"), a2 = await guess("nobody at all", "203.0.113.21"); ok("a wrong name and a wrong password get the same answer", a1.status === a2.status && a1.text === a2.text, [a1.text, a2.text]);
    ok("the log says where refused sign-ins came from", /sign-in refused, from 203\.0\.113\.5/.test(log) && !log.includes("nope nope"));

    const v6 = []; for (let n = 0; n < 24; n++) v6.push((await guess("user" + n, `2001:db8:1:2::${n + 1}`)).status); ok("a whole IPv6 network counts as one place", v6.slice(0, 20).every(s => s === 400) && v6[23] === 429, v6);
    ok("a stranger can't send much", (await ask("POST", "session", { body: { name: "x".repeat(2000), password: "y" } })).status === 413);

    // from the command line
    const out = execFileSync(bin, ["reset-password", "bob"], { env: { ...process.env, HAKOBUNE_DATA: data } }).toString(), code = /#invite=(\S+)/.exec(out)?.[1];
    const back = await ask("POST", "session/invite", { body: { code, password: "a third password" } });
    ok("hakobune-server reset-password gives a link, and using it signs the old browser out", back.status === 204 && (await ask("GET", "library", { cookie: bob })).status === 401 && (await ask("GET", "library", { cookie: jar(back) })).text.includes("Rez"), out);
    let code2 = 0; try { execFileSync(bin, ["--nonsense"], { env: { ...process.env, HAKOBUNE_DATA: data }, timeout: 3000, stdio: "ignore" }); } catch (e) { code2 = e.status; } ok("an unknown command doesn't start a server", code2 === 1, code2);

    // leaving
    const out1 = await ask("DELETE", "session", { cookie: jar(back) }); ok("signing out ends the login on the server", out1.status === 204 && /Max-Age=0/.test(out1.set) && (await ask("GET", "library", { cookie: jar(back) })).status === 401);
    ok("removing Bob sets his library aside", (await ask("DELETE", "people/" + add.json.id, { cookie: ann })).status === 204 && fs.readFileSync(path.join(data, "people", "removed-" + add.json.id, "library.json"), "utf8").includes("Rez") && library(data, "Bob") === null);

    // the library as a file, while the server runs
    const run = (...a) => spawnSync(bin, a, { env: { ...process.env, HAKOBUNE_DATA: data }, encoding: "utf8", timeout: 5000 }), out2 = path.join(data, "out.json"), who = (await ask("GET", "account", { cookie: ann })).json.name, got = run("export", who.toUpperCase(), out2); if (got.status !== 0) throw new Error("export: " + got.stderr + got.stdout + got.error); const lib2 = JSON.parse(fs.readFileSync(out2, "utf8"));
    ok("export writes a library to a file", got.status === 0 && lib2.games.length > 0 && JSON.stringify(lib2) === library(data), got.stderr);
    lib2.games.push({ id: "new", title: "Okami" }); fs.writeFileSync(out2, JSON.stringify(lib2, null, 1)); const took = run("import", who, out2);
    ok("import puts one in its place, and the running server has it", took.status === 0 && /Backups/.test(took.stdout) && (await ask("GET", "library", { cookie: ann })).text.includes("Okami"), [took.stdout, took.stderr]);
    fs.writeFileSync(out2, "[1]"); ok("import refuses what isn't a library, and names nobody knows", run("import", who, out2).status === 1 && run("export", "nobody", out2).status === 1 && library(data).includes("Okami"));
    const none = fs.mkdtempSync(path.join(os.tmpdir(), "hako-none-")); ok("commands make no server's data where there is none", spawnSync(bin, ["export", "ann", out2], { env: { ...process.env, HAKOBUNE_DATA: none } }).status === 1 && !fs.readdirSync(none).length); fs.rmdirSync(none);
    const lost = data + "-lost"; for (const [what, f] of [["is gone", d => fs.rmSync(d)], ["is damaged", d => fs.writeFileSync(d, "x".repeat(5000))]]) {
      fs.cpSync(data, lost, { recursive: true }); f(path.join(lost, "hakobune.db")); const r = spawnSync(bin, [], { env: { ...process.env, HAKOBUNE_DATA: lost, HAKOBUNE_ADDR: "127.0.0.1:0" }, encoding: "utf8", timeout: 4000 }); fs.rmSync(lost, { recursive: true });
      ok(`when the database ${what} the server doesn't start, so nobody becomes the first`, r.status === 1 && /hakobune\.db/.test(r.stderr), [r.status, r.stderr]);
    }
  } catch (e) { ok("the test ran to its end", false, String(e.stack)); }
  clearTimeout(stop); server.removeAllListeners("exit"); server.kill(); await new Promise(r => server.once("exit", r)); fs.rmSync(data, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
