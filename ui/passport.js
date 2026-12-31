"use strict";
/* The passport of one title: what anybody may know about it. Used by the page a passport's link opens (passport.html), which gets it
   from the server, and by the pass itself (holo.js). The server decides what leaves it (TOLD in server/src/main.rs). */
const Passport = (() => {
  const ROWS = [["platform", "Platform"], ["manufacturer", "Maker"], ["model", "Model number"], ["author", "Author"], ["artist", "Artist"], ["director", "Director"], ["series", "Series"], ["number", "Number"], ["season", "Season"], ["kind", "Kind"], ["format", "Format"], ["size", "Size"], ["discs", "Discs"], ["edition", "Edition"], ["region", "Region"],
    ["condition", "Condition"], ["sleeve", "Sleeve condition"], ["grade", "Grade"], ["completeness", "Completeness"], ["rarity", "Rarity"], ["storage", "Storage"], ["modded", "Modded"], ["year", "Year"], ["developer", "Developer"], ["studio", "Studio"], ["publisher", "Publisher"], ["label", "Label"], ["catno", "Catalogue number"], ["country", "Country"], ["language", "Language"], ["genre", "Genre"]];
  const code = () => { const b = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_"); };
  const rows = i => ROWS.filter(([k]) => ["string", "number"].includes(typeof i[k]) && i[k] !== "").map(([k, l]) => [l, String(i[k])]);
  const included = (tab, i) => Parts.has(tab) ? Parts.list(tab, i).filter(p => p.state !== undefined) : [];
  // the page itself
  async function page() {
    const source = document.querySelector('meta[name="hakobune-source"]')?.content; if (source) document.getElementById("source").href = source;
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
  return { code, rows, included, page };
})();
if (document.documentElement.dataset.page === "passport") Passport.page();
