"use strict";
/* The passport of one title: what anybody may know about it. Used by the page a passport's link opens (passport.html), which gets it
   from the server, and by the app, which draws the card to print. The server decides what leaves it (TOLD in server/src/main.rs). */
const Passport = (() => {
  const ROWS = [["platform", "Platform"], ["manufacturer", "Maker"], ["model", "Model number"], ["author", "Author"], ["artist", "Artist"], ["director", "Director"], ["series", "Series"], ["number", "Number"], ["season", "Season"], ["kind", "Kind"], ["format", "Format"], ["size", "Size"], ["discs", "Discs"], ["edition", "Edition"], ["region", "Region"],
    ["condition", "Condition"], ["sleeve", "Sleeve condition"], ["grade", "Grade"], ["completeness", "Completeness"], ["storage", "Storage"], ["modded", "Modded"], ["year", "Year"], ["developer", "Developer"], ["studio", "Studio"], ["publisher", "Publisher"], ["label", "Label"], ["catno", "Catalogue number"], ["country", "Country"], ["language", "Language"], ["genre", "Genre"]];
  const code = () => { const b = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_"); };
  const rows = i => ROWS.filter(([k]) => ["string", "number"].includes(typeof i[k]) && i[k] !== "").map(([k, l]) => [l, String(i[k])]);
  const included = (tab, i) => Parts.has(tab) ? Parts.list(tab, i).filter(p => p.state !== undefined) : [];
  // the page itself
  async function page() {
    const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, main = document.querySelector("main"), id = location.hash.slice(1), say = t => main.replaceChildren(el("p", { className: "none", textContent: t }));
    if (!/^[\w-]{22,64}$/.test(id)) return say("This link isn't complete.");
    let r; try { r = await fetch("api/v1/passport/" + id); } catch (e) { return say("The server can't be reached. Try again later."); }
    if (r.status === 404) return say("There's no passport here. Its owner may have turned it off."); if (!r.ok) return say("This passport can't be shown now. Try again later.");
    const { tab, item, pictures } = await r.json(), pic = n => `api/v1/passport/${id}/${encodeURIComponent(n)}`, parts = included(tab, item); document.title = item.title || "Item passport";
    const big = el("img", { alt: item.title || "" }), show = n => { big.src = pic(n); }; if (pictures.length) show(pictures[0]);
    { let img = null; if (pictures.length) { img = new Image(); img.src = pic(pictures[0]); await img.decode().catch(() => { img = null; }); } Holo.badge(document.querySelector(".top"), { tab, item, img, link: location.href }); }
    main.replaceChildren(...(pictures.length > 1 ? [el("div", { className: "pics" }, el("div", { className: "big" }, big), pictures.length > 1 ? el("div", { className: "small" }, ...pictures.map((n, k) => { const b = el("button", { type: "button", onclick: () => show(n) }, el("img", { src: pic(n), alt: "" })); b.setAttribute("aria-label", `Picture ${k + 1} of ${pictures.length}`); return b; })) : "")] : []),
      el("div", {}, el("p", { className: "kind", textContent: "Item passport" }), el("h1", { textContent: item.title || "Untitled" }), parts.length ? el("section", {}, el("h2", { textContent: "What's included" }), el("ul", { className: "parts" }, ...parts.map(p => el("li", { className: p.state ? "there" : "missing", textContent: p.state ? p.name : `${p.name}, missing` })))) : "",
        el("dl", {}, ...rows(item).filter(([l]) => !(l === "Completeness" && parts.length)).map(([l, t]) => el("div", {}, el("dt", { textContent: l }), el("dd", { textContent: t })))), el("p", { className: "from", textContent: "Made with Hakobune" })));
  }
  // the card to print, 6 × 4 inches at 300 dpi. link: "" without a server
  function card(tab, i, img, link) {
    const W = 1800, H = 1200, M = 90, c = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = c.getContext("2d"), font = (w, s) => { g.font = `${w} ${s}px system-ui, sans-serif`; }; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.textBaseline = "alphabetic";
    const fit = (t, w) => { if (g.measureText(t).width <= w) return t; while (t && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trimEnd() + "…"; };
    let x = M; if (img) { const s = Math.min(560 / img.naturalWidth, (H - 2 * M) / img.naturalHeight), w = img.naturalWidth * s; g.drawImage(img, M, M, w, img.naturalHeight * s); x = M + w + 70; }
    const right = W - M, wide = right - x; g.fillStyle = "#111"; font(650, 76); let y = M + 60; const lines = []; let now = "";
    for (const w of String(i.title || "Untitled").split(/\s+/)) { if (now && g.measureText(now + " " + w).width > wide) { lines.push(now); now = w; } else now = now ? now + " " + w : w; } lines.push(now); if (lines.length > 3) lines.splice(2, lines.length, lines.slice(2).join(" "));
    for (const l of lines) { g.fillText(fit(l, wide), x, y); y += 88; }
    const size = 330, parts = included(tab, i), qr = link ? qrcode(0, "M") : null, bottom = H - M - (qr ? size + 40 : 0);
    if (parts.length) { font(400, 40); y += 6; let at = x; for (const p of parts) { const t = `${p.state ? "✓" : "✕"} ${p.name}`, w = g.measureText(t).width; if (at > x && at + w > right) { at = x; y += 58; } g.fillStyle = p.state ? "#111" : "#8a1f1f"; g.fillText(fit(t, wide), at, y); at += w + 44; } y += 72; }
    font(400, 40); for (const [l, t] of rows(i).filter(([l]) => !(l === "Completeness" && parts.length) && l !== "Genre")) { if (y > bottom) break; g.fillStyle = "#666"; g.fillText(fit(l, 360), x, y); g.fillStyle = "#111"; g.fillText(fit(t, wide - 390), x + 390, y); y += 58; }
    if (qr) { qr.addData(link); qr.make(); const n = qr.getModuleCount(), s = Math.floor(size / n), at = right - s * n, top = H - M - s * n; g.fillStyle = "#000"; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(at + k * s, top + r * s, s, s); }
    return c;
  }
  return { code, rows, included, page, card };
})();
if (document.documentElement.dataset.page === "passport") Passport.page();
