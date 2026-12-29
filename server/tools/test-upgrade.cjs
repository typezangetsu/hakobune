/* The data folder of Hitsu 0.3.0, the server's name before 0.19.0: node server/tools/test-upgrade.cjs <server program>
   hitsu-0.3.0 was written by that version: two accounts with a title each, a cover and a token. Works on a copy. */
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const bin = process.argv[2], was = path.join(__dirname, "hitsu-0.3.0"), data = fs.mkdtempSync(path.join(os.tmpdir(), "hako-upgrade-")), port = 25000 + Math.floor(Math.random() * 900);
let failed = 0; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };
const ask = async (method, p, { body, cookie, token, headers = {} } = {}) => { const r = await fetch(`http://127.0.0.1:${port}/api/v1/${p}`, { method, body: body && JSON.stringify(body), headers: { "X-Hakobune": "1", ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: "Bearer " + token } : {}), ...headers } }), b = Buffer.from(await r.arrayBuffer()); return { status: r.status, bytes: b, text: b.toString(), cookie: (r.headers.get("set-cookie") || "").split(";")[0] }; };
const titles = r => JSON.parse(JSON.parse(r.text).text).games.map(g => g.title).join();
const library = require("./library.cjs");
(async () => {
  fs.cpSync(was, data, { recursive: true }); const token = fs.readFileSync(path.join(was, "token.txt"), "utf8");
  const old = spawnSync(bin, [], { env: { ...process.env, HITSU_DATA: data, HITSU_OIDC_ISSUER: "https://a.example" }, timeout: 3000 });
  ok("settings under their old names: it doesn't start and says what they're called now", old.status === 1 && /HITSU_DATA is now HAKOBUNE_DATA/.test(old.stderr) && /HAKOBUNE_OIDC_ISSUER/.test(old.stderr) && !/a\.example/.test(old.stderr), [old.status, String(old.stderr)]);
  const server = spawn(bin, [], { env: { ...process.env, HAKOBUNE_DATA: data, HAKOBUNE_ADDR: `127.0.0.1:${port}` }, stdio: ["ignore", "ignore", "pipe"] }), stop = setTimeout(() => server.kill(), 30000);
  await new Promise((res, rej) => { server.stderr.on("data", d => /on http/.test(d) && res()); server.once("exit", c => rej(new Error("the server exited " + c))); });
  try {
    ok("the accounts are there", JSON.parse((await ask("GET", "session")).text).first === false);
    const ann = await ask("POST", "session", { body: { name: "ann", password: "anns password" } }), bob = await ask("POST", "session", { body: { name: "bob", password: "bobs password" } });
    ok("both sign in with their passwords", ann.status === 204 && bob.status === 204, [ann.text, bob.text]);
    ok("each has their own library", titles(await ask("GET", "library", ann)) === "Ico" && titles(await ask("GET", "library", bob)) === "Rez");
    ok("the cover is the same", (await ask("GET", "covers/ico.png", ann)).bytes.equals(fs.readFileSync(path.join(was, "covers/ico.png"))));
    ok("ann is still the admin", (await ask("GET", "people", ann)).status === 200 && (await ask("GET", "people", bob)).status === 403);
    ok("a token from before still works", token.startsWith("hitsu_") && titles(await ask("GET", "library", { token })) === "Ico");
    ok("a wrong password doesn't", (await ask("POST", "session", { body: { name: "ann", password: "bobs password" } })).status !== 204);
    ok("accounts and libraries are in the database, the old library is in Backups", /"version":2/.test(fs.readFileSync(path.join(data, "accounts.json"), "utf8")) && !fs.existsSync(path.join(data, "library.json")) && fs.readdirSync(path.join(data, "Backups")).some(f => f.startsWith("library-before-database-")) && [null, "bob"].every(n => library(data, n)));
    const app = await ask("PUT", "library", { token, body: { version: 2, games: [] }, headers: { "X-Hakobune": "0", "X-Hitsu": "1" } });
    ok("an app from before is told to update, and changes nothing", app.status === 403 && /0\.19\.0 or newer/.test(app.text) && titles(await ask("GET", "library", ann)) === "Ico", app.text);
  } finally { clearTimeout(stop); server.removeAllListeners("exit"); server.kill(); fs.rmSync(data, { recursive: true, force: true }); }
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
