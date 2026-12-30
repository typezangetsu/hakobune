"use strict";
/* What belongs to one copy, in its panel: what's included, and its history. The rules are in item.js. */

/* ---------- what's included: a button for each part, that goes from not known to there to missing ---------- */
function partsEl(item, form) {
  const tab = ui.col, box = h("div", { className: "field wide parts" }), MARK = [[true, "✓", "there"], [false, "✕", "missing"], [undefined, "?", "not known"]];
  const change = (run, back) => { run(); delete item.example; draw(); const b = back && [...box.querySelectorAll("[data-part]")].find(b => b.dataset.part === back); if (b) b.focus({ preventScroll: true }); if (lib[tab].includes(item)) { persist(); render(); document.querySelector(form ? "#fields" : "#read")?.querySelector(back ? `[data-part="${CSS.escape(back)}"]` : ".parts input")?.focus({ preventScroll: true }); } };
  function draw() {
    const sealed = Parts.sealed(tab, item), chips = Parts.list(tab, item).map(({ k, name, state }) => {
      const at = MARK.findIndex(m => m[0] === state), next = MARK[(at + 1) % 3], b = h("button", { type: "button", className: "part-chip", dataset: { part: k, state: MARK[at][2].split(" ")[0] }, title: `${name}: ${MARK[at][2]}. Click for “${next[2]}”.`, onclick: () => change(() => Parts.set(tab, item, k, next[0]), k) }, h("i", { textContent: MARK[at][1], ariaHidden: "true" }), name);
      b.setAttribute("aria-label", `${name}: ${MARK[at][2]}`); return b;
    });
    if (tab === "games" && (form || sealed)) { const b = h("button", { type: "button", className: "part-chip seal", dataset: { part: "sealed" }, textContent: "Sealed", onclick: () => change(() => Parts.seal(tab, item, !sealed), "sealed") }); b.setAttribute("aria-pressed", String(sealed)); chips.push(b); }
    const more = form ? h("input", { placeholder: "Add a part, such as a map", maxLength: 30, autocomplete: "off" }) : "";
    if (more) { more.setAttribute("aria-label", "Add a part"); more.addEventListener("keydown", e => { if (e.isComposing || e.key !== "Enter") return; e.preventDefault(); const k = Parts.find(tab, item, more.value); more.value = ""; if (k) change(() => Parts.set(tab, item, k, true)); }); more.addEventListener("change", () => { const k = Parts.find(tab, item, more.value); if (k) { more.value = ""; Parts.set(tab, item, k, true); delete item.example; if (lib[tab].includes(item)) { persist(); render(); } draw(); } }); }
    box.replaceChildren(h("span", { className: "parts-t" }, "What's included", h("small", { textContent: item.completeness || "" })), h("div", { className: "part-chips", role: "group", ariaLabel: "What's included" }, ...chips), more);
  }
  draw(); return box;
}

/* ---------- history ---------- */
const Past = (() => {
  let item = null, entry = null, fresh = [], names = [], busy = 0;
  // "12 May 2024", "May 2024", "2024"
  const when = on => { const [y, m, d] = String(on || "").split("-"); return !y ? "" : !m ? y : new Date(Number(y), m - 1, Number(d) || 1, 12).toLocaleDateString(undefined, { year: "numeric", month: d ? "short" : "long", ...(d ? { day: "numeric" } : {}) }); };
  function line(l, i) {
    const cur = shownCur(i), paid = l.cost === undefined ? "" : money(roundIn(convert(l.cost, l.costCur || cur, cur), cur) ?? l.cost, convert(l.cost, l.costCur || cur, cur) === undefined ? l.costCur : cur);
    const text = [l.what, l.from && `from ${l.from}`, l.to && `to ${l.to}`].filter(Boolean).join(" ") + (l.until ? `, back ${when(l.until)}` : l.due ? `, due back ${when(l.due)}` : "");
    const shots = (l.photos || []).map(n => { const b = h("button", { type: "button", title: "Open", onclick: () => Photos.view(i, l.photos, n) }); b.setAttribute("aria-label", "Open photo"); copyURL(n, true, "").then(u => { if (u) b.append(h("img", { src: u, alt: "", draggable: false })); }); return b; });
    return h("li", {}, h("span", { className: "story-on", textContent: when(l.on) || "No date" }), h("div", { className: "story-what" }, h("b", { textContent: text }), l.note ? h("p", { textContent: l.note }) : "", shots.length ? h("div", { className: "story-shots" }, ...shots) : ""),
      h("span", { className: "story-end" }, paid, l.own ? h("button", { type: "button", className: "link", textContent: "Change", ariaLabel: `Change ${text}`, onclick: () => open(i, l.own) }) : ""));
  }
  function el(i) {
    if (Visit.id || i.wish) return "";
    const l = Story.lines(i, ui.col);
    return h("section", { className: "story", ariaLabel: "History" }, h("div", { className: "story-head" }, l.length ? h("h3", { textContent: "History" }) : "", h("button", { type: "button", className: "btn small quiet", id: "story-add", textContent: "Add to history", onclick: () => open(i) })), l.length ? h("ol", {}, ...l.map(x => line(x, i))) : "");
  }
  const V = id => $("story-" + id);
  function wire() {
    if (wire.done) return; wire.done = true; const dlg = $("story");
    V("form").addEventListener("submit", e => { e.preventDefault(); keep(); });
    dlg.addEventListener("close", () => { dropFiles(fresh); fresh = []; item = entry = null; });
    V("remove").addEventListener("click", () => { const b = V("remove"); if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "Really remove?"; return; } remove(); });
    V("photos").addEventListener("change", async e => { const files = [...e.target.files], i = item; e.target.value = ""; busy++; let bad = 0;
      for (const f of files) try { const bytes = await shrink(f, 1800), n = `history-${uid()}.${bytes.ext}`; await Store.putCover(n, bytes); if (item !== i) { dropFiles([n]); continue; } fresh.push(n); names.push(n); shots(); } catch (x) { bad++; }
      busy--; if (bad) toast(`${bad} couldn't be read as a picture`, true); });
  }
  function shots() {
    V("shots").replaceChildren(...names.map(n => { const b = h("button", { type: "button", title: "Take this photo out", onclick: () => { names = names.filter(x => x !== n); shots(); } }); b.setAttribute("aria-label", "Take this photo out"); copyURL(n, true, "").then(u => { if (u) b.prepend(h("img", { src: u, alt: "" })); }); b.append(h("i", { textContent: "×", ariaHidden: "true" })); return b; })); V("shots").hidden = !names.length;
  }
  function open(i, e) {
    wire(); flushEdit(); item = i; entry = e || null; fresh = []; names = [...(e?.photos || [])]; const [y, m, d] = String(e ? e.on || "" : today()).split("-"), cur = e?.costCur || shownCur(i);
    V("title").textContent = e ? `Change the history of ${i.title}` : `Add to the history of ${i.title}`; const what = e?.what || "", kinds = [...Story.KINDS, ...(what && !Story.KINDS.includes(what) ? [what] : [])];
    V("what").replaceChildren(...kinds.map(k => h("option", { value: k, textContent: k, selected: k === (what || "Repaired") })));
    V("month").replaceChildren(h("option", { value: "", textContent: "—" }), ...Array.from({ length: 12 }, (_, k) => h("option", { value: k + 1, textContent: new Date(2024, k, 15).toLocaleDateString(undefined, { month: "long" }), selected: k + 1 === Number(m) })));
    V("year").value = y || ""; V("day").value = d ? Number(d) : ""; V("note").value = e?.note || ""; V("cost").value = e?.cost ?? ""; V("cost").dataset.cur = cur; V("cost-t").textContent = `Cost (${cur}, optional)`; V("bad").textContent = "";
    V("remove").hidden = !e; V("remove").classList.remove("armed"); V("remove").textContent = "Remove"; V("save").textContent = e ? "Save" : "Add"; shots(); $("story").showModal(); V("what").focus();
  }
  // the entry as it is in the library now: another device may have replaced it while the window was open
  const at = () => Story.entries(item).find(e => e.id === entry?.id);
  const here = i => Object.keys(COLLECTIONS).some(c => lib[c].includes(i));
  async function done(text, gone) { const i = item; fresh = []; $("story").close(); delete i.example; if (here(i)) { await persist(); render(); } if (current() === i) refreshPanel(i); if (gone.length) dropFiles(gone); toast(text); }
  async function keep() {
    if (busy) { V("bad").textContent = "The photos are still being added."; return; }
    if (!here(item)) { $("story").close(); toast("That title isn't in the library any more", true); return; }
    const on = Story.date(V("year").value, V("month").value, V("day").value); if (on === null) { V("bad").textContent = "That date doesn't exist. A year alone, or a month and a year, is fine too."; V("year").focus(); return; }
    const was = at(), e = { ...(was || { id: entry?.id || uid() }), what: V("what").value }, note = V("note").value.trim(), cost = V("cost").value.trim();
    for (const [k, v] of [["on", on], ["note", note], ["photos", names.length ? [...names] : ""]]) if (v) e[k] = v; else delete e[k];
    if (cost !== "" && Number(cost) >= 0) { e.cost = Number(cost); e.costCur = V("cost").dataset.cur; } else { delete e.cost; delete e.costCur; }
    const gone = [...(was?.photos || []), ...fresh].filter(n => !names.includes(n)), all = Array.isArray(item.history) ? item.history : [];
    item.history = was ? all.map(x => x === was ? e : x) : [...all, e]; await done(entry ? "History changed" : "Added to the history", gone);
  }
  async function remove() { const was = at(), gone = [...new Set([...(was?.photos || []), ...fresh])]; if (was) { item.history = item.history.filter(e => e !== was); if (!item.history.length) delete item.history; } await done("Removed from the history", gone); }
  return { el, open };
})();

/* ---------- the passport: a card to print, and with a server a page of its own that a link and a QR code open ---------- */
const PassportDlg = (() => {
  let item = null, tab = "", holo = null, turn = 0;
  const P = id => $("passport-" + id), base = () => H ? location.origin + location.pathname.replace(/[^/]*$/, "") : Sync.on ? Sync.url + "/" : "", link = () => item.passport && base() ? `${base()}passport.html#${item.passport}` : "";
  const picture = async () => { const buf = item.cover && await Store.getCover(item.cover).catch(() => null); if (!buf) return null; const u = URL.createObjectURL(new Blob([buf])), img = new Image(); try { img.src = u; await img.decode(); return img; } catch (e) { return null; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } };
  async function draw() {
    const mine = ++turn, on = !!item.passport, l = link(), can = !!base(); P("on").hidden = !can; P("on").textContent = on ? "Turn the link off" : "Make a link"; P("link").hidden = P("copy").hidden = !l; P("link").value = l;
    P("say").textContent = !can ? "Shows the pictures, details and what's included. Connected to a Hakobune server, it can also have a link and a QR code." : on ? `Anybody with this link or the QR code can see this title and its pictures, without signing in. Never the price, dates, people, notes or history. It opens for whoever can reach ${new URL(base()).host}.` : "A link and a QR code open a page with this title, its pictures, details and what's included, without signing in. Never the price, dates, people, notes or history.";
    P("rank").textContent = `${Rank.name(tab, item)}. The colour goes by condition, what's included and rarity.`; const img = await picture(); if (mine !== turn) return; const next = await Holo.badge(P("card"), { tab, item, img, link: l }); if (mine !== turn) return next.stop(); holo?.stop(); holo = next;
  }
  const bytes = async () => new Uint8Array(await (await new Promise(r => holo.still().toBlob(r, "image/png"))).arrayBuffer());
  async function flip() {
    const i = item, b = P("on"); b.disabled = true;
    try {
      if (!i.passport && T) { const v = (await T.core.invoke("server", { what: "check", with: { url: Sync.url } })).version.split(".").map(Number); if (v[0] === 0 && v[1] < 22) { toast("The server needs Hakobune 0.22.0 or newer for this", true); return; } }
      if (i.passport) delete i.passport; else i.passport = Passport.code(); delete i.example;
      await persist(); if (unsaved && !T) return; if (T) { await Sync.now(); if (Sync.kind !== "ok") toast("Saved here. The server gets it when it can be reached again.", true); } render(); if (item === i) await draw();
    } catch (e) { toast(String(e.message || e), true); } finally { b.disabled = false; }
  }
  function wire() {
    if (wire.done) return; wire.done = true; P("on").addEventListener("click", flip);
    P("copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(P("link").value); toast("Link copied"); } catch (e) { P("link").select(); toast("Press Ctrl+C to copy the link"); } });
    P("save").addEventListener("click", async () => { if (holo) try { toast(`Saved to ${await Store.exportBytes(`passport-${(item.title || "item").normalize("NFKD").replace(/[^\w]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).toLowerCase() || "item"}.png`, await bytes())}`); } catch (e) { toast("Couldn't save: " + (e.message || e), true); } });
    // the card stays until the dialog closes: a browser may draw the page again for every choice in its print dialog. On the screen it isn't shown
    P("print").addEventListener("click", async () => { if (!holo) return; const img = new Image(); img.id = "print-card"; img.src = holo.paper().toDataURL("image/png"); await img.decode().catch(() => {}); $("print-card")?.remove(); document.body.append(img); document.documentElement.classList.add("printing"); print(); });
    $("passport").addEventListener("close", () => { holo?.stop(); item = holo = null; turn++; document.documentElement.classList.remove("printing"); $("print-card")?.remove(); P("card").replaceChildren(); });
  }
  return { open(i) { wire(); flushEdit(); item = i; tab = ui.col; $("passport").showModal(); draw(); } };
})();
