/* Stats of what's in the collection (what was sold keeps its own page, see renderStats in app.js, where the chart helpers
   live too). Every box is one entry in BOXES; which ones show, in what order and how wide is kept per collection in
   ui.stats and changed under Arrange: drag a box by its handle, pull its corner, or use the arrow keys and buttons. */
const Stats = (() => {
  const WIDTHS = [2, 3, 4, 6], GROUP = { games: "platform", consoles: "manufacturer", movies: "format", music: "format", books: "format", comics: "kind" };
  let arranging = false, held = null, c = null, width = 1;
  const whole = s => s.replace(/[.,]00(?=\D*$)/, ""), first = (...ks) => ks.find(k => c.has(k) && c.all.some(i => i[k]));

  /* what the boxes read from: made once for each drawing */
  function read() {
    const col = COLLECTIONS[ui.col], all = owned(ui.col), cur = ui.money.cur, key = GROUP[ui.col], m = n => money(n, cur);
    const val = (i, k) => amountIn(i, k, cur), sum = (l, k) => l.reduce((s, i) => s + (val(i, k) || 0), 0);
    const count = f => { const q = new Map(); for (const i of all) for (const k of [f(i)].flat()) if (k) q.set(k, (q.get(k) || 0) + 1); return [...q].sort((a, b) => b[1] - a[1]); };
    return { col, all, cur, key, m, val, sum, count, ms: n => (n > 0 ? "+" : n < 0 ? "−" : "") + m(Math.abs(n)), has: k => col.fields.some(f => f.k === k), when: i => (i.boughtOn || i.added || "").slice(0, 7),
      both: all.filter(i => profitOf(i) !== undefined), name: n => n === 1 ? col.one : col.many || col.label.toLowerCase() };
  }
  const byYear = l => l.filter(([y]) => /^\d{4}$/.test(y)).sort((a, b) => a[0].localeCompare(b[0]));
  const bars = (t, rows, fmt = String) => rows.length ? rankBars(t, rows.slice(0, 7), fmt) : "", field = k => c.count(i => i[k]), card = (t, inside, cls = "") => `<section class="st-card ${cls}"><h3>${esc(t)}</h3>${inside}</section>`;
  const sorted = (l, f) => l.filter(i => known(f(i))).sort((a, b) => f(b) - f(a));

  const BOXES = {
    worth: { t: () => "Worth over time", w: 6, on: true, min: 3, draw: w => main(w) },
    top: { t: () => "Most valuable", w: 3, on: true, items: () => sorted(c.all, i => c.val(i, "value")), say: i => whole(c.m(c.val(i, "value"))) },
    gains: { t: () => "Biggest gains", w: 3, on: true, cls: "pos", items: () => sorted(c.both.filter(i => profitOf(i) > 0), profitOf), say: i => whole(c.ms(profitOf(i))) },
    status: { t: () => "Status", w: 2, on: true, draw: () => c.has("status") && donut("Status", field("status")) },
    ratings: { t: () => "My ratings", w: 2, on: true, draw: () => c.all.some(i => known(i.rating)) && columns("My ratings", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [`${n / 2}`, c.all.filter(i => i.rating === n / 2).length])) },
    numbers: { t: () => "In numbers", w: 2, on: true, draw: () => numbers() },
    latest: { t: () => "Latest additions", w: 3, on: true, items: () => c.all.filter(i => /^\d{4}-\d\d/.test(c.when(i))).sort((a, b) => (b.boughtOn || b.added).localeCompare(a.boughtOn || a.added)), say: i => new Date(c.when(i) + "-15T12:00").toLocaleDateString(undefined, { month: "short", year: "numeric" }) },
    best: { t: () => "My favourites", w: 3, on: true, items: () => sorted(c.all, i => i.rating).filter(i => i.rating >= 3.5), say: i => starsText(i.rating) },
    genre: { t: () => "Genre", w: 2, on: true, draw: () => c.has("genre") && bars("Genre", c.count(i => (i.genre || "").split(",")[0].trim())) },
    copies: { t: () => "Your copies", w: 2, on: true, draw: () => copies() },
    scatter: { t: () => "Paid against worth now", w: 2, on: true, draw: () => scatter(c.all, c.cur) },
    years: { t: () => "Bought or added, by year", w: 2, on: true, draw: () => columns("Bought or added, by year", byYear(c.count(i => c.when(i).slice(0, 4)))) },
    decades: { t: () => "Released, by decade", w: 2, on: true, draw: () => columns("Released, by decade", byYear(c.count(i => /^\d{4}/.test(i.year || "") ? String(i.year).slice(0, 3) + "0" : "")).map(([y, n]) => [y + "s", n])) },
    people: { t: () => { const k = first("developer", "director", "artist", "author"); return k ? label(ui.col, k) : "People"; }, w: 2, on: true, draw: () => { const k = first("developer", "director", "artist", "author"); return k && bars(label(ui.col, k), field(k)); } },
    group: { t: () => label(ui.col, c.key), w: 2, draw: () => bars(label(ui.col, c.key), field(c.key)) },
    played: { t: () => "Most played", w: 3, items: () => c.has("hours") ? sorted(c.all, i => known(i.hours) ? Number(i.hours) : undefined) : [], say: i => `${i.hours} h` },
    waiting: { t: () => "Waiting longest", w: 3, items: () => c.all.filter(i => waiting(i) && c.when(i)).sort((a, b) => c.when(a).localeCompare(c.when(b))), say: i => c.when(i).slice(0, 4) },
    losses: { t: () => "Biggest losses", w: 3, cls: "neg", items: () => sorted(c.both.filter(i => profitOf(i) < 0), i => -profitOf(i)), say: i => whole(c.ms(profitOf(i))) },
    finished: { t: () => `${FLOW[ui.col]?.done || "Finished"}, by year`, w: 2, draw: () => c.has("finishedOn") && columns(`${FLOW[ui.col]?.done || "Finished"}, by year`, byYear(c.count(i => (i.finishedOn || "").slice(0, 4)))) },
    spent: { t: () => "Spent, by year", w: 2, draw: () => { const q = new Map(); for (const i of c.all) { const y = c.when(i).slice(0, 4), p = c.val(i, "price"); if (y && p) q.set(y, (q.get(y) || 0) + p); } return bars("Spent, by year", byYear([...q]).reverse(), n => whole(c.m(Math.round(n)))); } },
    from: { t: () => "Where you bought them", w: 2, draw: () => c.has("boughtFrom") && bars("Where you bought them", field("boughtFrom")) },
    paid: { t: () => "What you paid", w: 2, draw: () => histogram("What you paid", c.all.map(i => c.val(i, "price")).filter(known), n => whole(c.m(n))) },
    value: { t: () => "What it's worth now", w: 2, draw: () => histogram("What it's worth now", c.all.map(i => c.val(i, "value")).filter(known), n => whole(c.m(n))) },
    profit: { t: () => "Profit per item", w: 2, draw: () => histogram("Profit per item", c.both.map(profitOf), n => whole(c.ms(n)), true) },
    rarity: { t: () => "Rarity", w: 2, draw: () => c.has("rarity") && bars("Rarity", field("rarity")) },
    language: { t: () => "Language", w: 2, draw: () => c.has("language") && bars("Language", field("language")) },
    series: { t: () => "Series", w: 2, draw: () => c.has("series") && bars("Series", field("series")) },
    tags: { t: () => "Tags", w: 2, draw: () => bars("Tags", c.count(i => Array.isArray(i.tags) ? i.tags : [])) },
  };
  const SHOWN = n => n <= 2 ? 3 : n === 3 ? 5 : n === 4 ? 7 : 10;

  function copies() {
    const parts = ["region", "condition", "completeness", "sleeve"].filter(c.has).map(k => [label(ui.col, k), field(k).slice(0, 3)]).filter(([, l]) => l.length).slice(0, 3), inner = l => { const t = document.createElement("template"); t.innerHTML = rankBars("", l, String); return t.content.querySelector(".st-bars").outerHTML; };
    return parts.length && card("Your copies", `<div class="st-parts">${parts.map(([t, l]) => `<div><span class="st-tk">${esc(t)}</span>${inner(l)}</div>`).join("")}</div>`);
  }
  function numbers() {
    const l = c.all, prices = l.map(i => c.val(i, "price")).filter(known).sort((a, b) => a - b), rated = l.filter(i => known(i.rating)), tot = k => l.reduce((s, i) => s + (Number(i[k]) || 0), 0), yrs = l.filter(i => /^\d{4}/.test(i.year || "")).sort((a, b) => String(a.year).localeCompare(String(b.year))), dear = sorted(l, i => c.val(i, "price"))[0];
    const rows = [prices.length && ["Average price", c.m(prices.reduce((a, b) => a + b, 0) / prices.length)], dear && ["Most paid", c.m(c.val(dear, "price")), dear], rated.length && ["Average rating", starsText((rated.reduce((s, i) => s + i.rating, 0) / rated.length).toFixed(1))],
      c.has("hours") && tot("hours") && ["Hours played", tot("hours").toLocaleString("en")], c.has("pages") && tot("pages") && ["Pages", tot("pages").toLocaleString("en")], c.has("discs") && tot("discs") && ["Discs", tot("discs").toLocaleString("en")], yrs.length && ["Oldest", String(yrs[0].year), yrs[0]], yrs.length > 1 && ["Newest", String(yrs.at(-1).year), yrs.at(-1)]].filter(Boolean);
    return rows.length && card("In numbers", `<dl class="st-facts">${rows.map(([k, v, i]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}${i ? `<small>${esc(i.title)}</small>` : ""}</dd></div>`).join("")}</dl>`);
  }

  /* ---- the main chart: a line for each of the five biggest platforms (or formats) above, then the same with a row each, and the covers themselves ---- */
  const curve = p => {                           // through every point, and never above or below the points themselves
    const n = p.length, d = [], t = []; for (let k = 0; k < n - 1; k++) d.push((p[k + 1][1] - p[k][1]) / (p[k + 1][0] - p[k][0]));
    for (let k = 0; k < n; k++) t.push(k === 0 ? d[0] : k === n - 1 ? d[n - 2] : d[k - 1] * d[k] <= 0 ? 0 : 2 * d[k - 1] * d[k] / (d[k - 1] + d[k]));
    return `M${p[0].map(v => v.toFixed(1))}` + p.slice(1).map((b, k) => { const a = p[k], s = (b[0] - a[0]) / 3; return `C${[a[0] + s, a[1] + t[k] * s, b[0] - s, b[1] - t[k + 1] * s, b[0], b[1]].map(v => v.toFixed(1))}`; }).join("");
  };
  // each month blends with the ones around it; ends: what lies past them mirrors what's inside (total), or is nothing (by month)
  const soften = (v, s, ends) => { const n = v.length, r = Math.ceil(s * 3), at = k => k >= 0 && k < n ? v[k] : !ends ? 0 : k < 0 ? 2 * v[0] - v[Math.min(n - 1, -k)] : 2 * v[n - 1] - v[Math.max(0, 2 * (n - 1) - k)]; return v.map((_, k) => { let a = 0, b = 0; for (let j = -r; j <= r; j++) { const g = Math.exp(-j * j / (2 * s * s)); a += g * at(k + j); b += g; } return Math.max(0, a / b); }); };
  function main(w) {
    const { all, m, sum, when, key } = c, profit = c.both.reduce((s, i) => s + profitOf(i), 0), lent = all.filter(isLent).length, wish = lib[ui.col].filter(isWish), hit = wish.filter(reached).length;
    const made = ui.list === "all" ? lib[ui.col].filter(isSold).map(i => madeIn(i, c.cur)).filter(known) : [], made1 = made.reduce((a, b) => a + b, 0);
    const fact = (k, v, sub, cls = "") => `<div class="${cls}"><span class="st-tk">${esc(k)}</span><b>${esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
    const head = `<div class="st-sum">${fact("Worth now", m(sum(all, "value")), "", "big")}${fact(profit >= 0 ? "Profit" : "Loss", c.ms(profit), "", profit >= 0 ? "pos" : "neg")}${fact("Spent", m(sum(all, "price")))}${made.length ? fact("From sales", c.ms(made1), "", made1 >= 0 ? "pos" : "neg") : ""}${fact(c.col.label, String(all.length))}${wish.length ? fact("Wishlist", String(wish.length), hit ? `${hit} at target` : "") : ""}${lent ? fact("Lent out", String(lent)) : ""}</div>`;
    const dated = all.filter(i => /^\d{4}-(0[1-9]|1[0-2])$/.test(when(i)) && when(i) >= "1950" && when(i) < String(new Date().getFullYear() + 2) && (known(c.val(i, "value")) || known(c.val(i, "price")))), months = dated.map(when).sort(), seq = [];
    if (dated.length) for (let [y, k] = months[0].split("-").map(Number), q; (q = `${y}-${String(k).padStart(2, "0")}`) <= months.at(-1) && seq.length < 1200; k === 12 ? (y++, k = 1) : k++) seq.push(q);
    if (dated.length < 3 || seq.length < 3) return `<section class="st-card st-main">${head}<p class="st-note">The chart appears once three or more have a price or value and were bought in different months.</p></section>`;
    // without a single value the graphs go by what was paid
    const k0 = all.some(i => known(c.val(i, "value"))) ? "value" : "price", worth = k0 === "value", total = ui.stats.mode === "total", by = new Map(); for (const i of all) { const g = i[key] || "Not set"; by.set(g, [...(by.get(g) || []), i]); }
    const groups = [...by].map(([name, l]) => ({ name, l, v: sum(l, "value"), p: sum(l, "price"), top: sum(l, k0) })).sort((a, b) => b.top - a.top || b.p - a.p).slice(0, 5), s = Math.max(1.4, Math.min(5, seq.length / 20));
    for (const g of groups) { const up = {}, paid = {}; for (const i of g.l) { const q = when(i); up[q] = (up[q] || 0) + (c.val(i, k0) || 0); paid[q] = (paid[q] || 0) + (c.val(i, "price") || 0); } g.by = seq.map(q => up[q] || 0); g.paid = seq.map(q => paid[q] || 0); let a = 0, b = 0; g.sum = g.by.map(v => a += v); g.paidSum = g.paid.map(v => b += v); }
    const side = w >= 760, W = Math.max(260, side ? w - 40 - 304 : w - 40), H = side ? 380 : 300, T = 14, B = 24, bot = H - B, n = seq.length, short = v => whole(m(v));
    const jan = seq.map((q, k) => [q, k]).filter(([q]) => q.endsWith("-01")), skip = L => Math.ceil(jan.length / Math.max(1, (W - L) / 48));
    const axis = (x, L) => jan.filter((_, k) => k % skip(L) === 0).map(([q, k]) => `<text x="${x(k)}" y="${H - 5}" class="st-ax" text-anchor="middle">${q.slice(0, 4)}</text>`).join("");
    const rule = (L, y, cls) => `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" class="${cls}"/>`, tick = (L, v, y) => rule(L, y, "st-grid-l") + `<text x="${L - 8}" y="${y + 3}" class="st-ax" text-anchor="end">${esc(short(v))}</text>`;
    const shape = (v, x, y, z) => { const d = curve(v.map((q, k) => [x(k), y(q)])); return [d, `${d}L${x(n - 1)},${z}L${x(0)},${z}Z`]; };
    // a strip for every month on top: the pointer gets a line and the month's own amounts, not the smoothed ones
    const hits = (x, L, v, paid) => { const bw = (W - L) / n; return `<line class="st-cross" x1="0" x2="0" y1="${T}" y2="${bot}" visibility="hidden"/>` + seq.map((q, k) => { const l = groups.filter(g => g[v][k] || g[paid][k]).map(g => `${g.name} ${worth ? `${m(g[v][k])}, spent ` : ""}${m(g[paid][k])}`); return `<rect class="st-hit" x="${(x(k) - bw / 2).toFixed(1)}" y="${T}" width="${Math.max(2, bw).toFixed(1)}" height="${bot - T}" data-x="${x(k).toFixed(1)}" data-tip="${esc(`${q}: ${l.join(" · ") || "nothing bought"}`)}"/>`; }).join(""); };
    const draw = (what, inside) => `<svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="${esc(`${what}, by ${label(ui.col, key).toLowerCase()}`)}">${inside}</svg>`, slides = [], L = 56, x = k => L + k / (n - 1) * (W - L - 8);

    const lines = groups.map(g => soften(total ? g.sum : g.by, s, total)), max = Math.max(1, ...lines.flat()) * 1.04, y = v => bot - v / max * (bot - T), step = niceStep(max, 4); let grid = ""; for (let v = step; v <= max; v += step) grid += tick(L, v, y(v));
    slides.push({ t: "Lines", say: (total ? "What you owned by then" : "What you bought") + (worth ? ", at today's value, smoothed." : ", at what you paid, smoothed.") + " Point at a month for the exact amounts.",
      html: draw("Bought over time", grid + lines.map((v, k) => { const [d, f] = shape(v, x, y, bot); return `<g class="c${k + 1}" data-g="${k}"><path class="st-fill" d="${f}"/><path class="st-flow" d="${d}"/></g>`; }).reverse().join("") + rule(L, bot, "st-base") + axis(x, L) + (total ? hits(x, L, "sum", "paidSum") : hits(x, L, "by", "paid"))) });

    // phases: a row each, and a high one reaches into the row above
    const rows = groups.map(g => soften(g.by, s * .8, false)), most = Math.max(1, ...rows.flat()), x1 = k => 8 + k / (n - 1) * (W - 16), lift = rows.length > 1 ? 44 : 0, high = (bot - T - lift) / rows.length;
    slides.push({ t: "Phases", say: `A row for each ${label(ui.col, key).toLowerCase()}, so you see when each phase was.`,
      html: draw("Phases over time", rows.map((v, k) => { const z = T + lift + high * (k + 1) - 6, [d, f] = shape(v, x1, q => z - q / most * (high - 10 + lift * .9), z); return `<g class="c${k + 1}" data-g="${k}"><path class="st-behind" d="${f}"/><path class="st-ridge" d="${f}"/><path class="st-flow" d="${d}"/></g>`; }).join("") + axis(x1, 8) + hits(x1, 8, "by", "paid")) });

    // covers: the most valuable first; one that would hide another is left out
    const day = i => Date.parse((i.boughtOn || i.added).slice(0, 10).padEnd(10, "-15")), priced = dated.filter(i => i.cover && c.val(i, k0) > 0 && day(i)).sort((a, b) => c.val(b, k0) - c.val(a, k0)).slice(0, 400);
    if (priced.length >= 3) {
      const t0 = Math.min(...priced.map(day)), t1 = Math.max(...priced.map(day)), tall = side ? 64 : 44, placed = [], room = W - L, hi = c.val(priced[0], k0);
      const size = i => { const r = i.shape || .72, q = tall / Math.sqrt(Math.max(r, .72)); return [q * r, q]; }, put = lo => { placed.length = 0; const f = v => hi > lo ? Math.log(v / lo) / Math.log(hi / lo) : .5, Y = v => bot - 10 - tall / 2 - f(v) * (bot - T - 10 - tall);
        for (const i of priced) { const v = c.val(i, k0); if (v < lo || placed.length >= 40) break; const [cw, ch] = size(i), X = L + 4 + (t1 > t0 ? (day(i) - t0) / (t1 - t0) : .5) * (room - cw - 4), top = Y(v) - ch / 2; if (placed.some(q => { const ox = Math.min(X + cw, q.X + q.cw) - Math.max(X, q.X), oy = Math.min(top + ch, q.top + q.ch) - Math.max(top, q.top); return ox > 0 && oy > 0 && ox * oy > .2 * Math.min(cw * ch, q.cw * q.ch); })) continue; placed.push({ i, v, X, top, cw, ch }); } return Y; };
      put(Math.max(hi / 20, c.val(priced.at(-1), k0))); const lo = placed.at(-1).v, Y = put(lo), marks = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.log10(hi); e++) for (const q of [1, 2, 5]) { const v = q * 10 ** e; if (v >= lo && v <= hi) marks.push(tick(L, v, Y(v))); }
      const xd = k => L + 4 + (t1 > t0 ? (Date.parse(seq[k] + "-01") - t0) / (t1 - t0) : .5) * (room - 44) + 20, g = i => groups.findIndex(g => g.l.includes(i));
      slides.push({ t: "Covers", say: `The most valuable ones, on the day you bought them. The higher, the more ${worth ? "they're worth" : "you paid"}.`.replace("The most valuable ones", worth ? "The most valuable ones" : "The most expensive ones"),
        html: draw("Covers over time", marks.join("") + rule(L, bot, "st-base") + jan.filter((_, k) => k % skip(L) === 0).filter(([, k]) => xd(k) >= L).map(([q, k]) => `<text x="${xd(k).toFixed(1)}" y="${H - 5}" class="st-ax" text-anchor="middle">${q.slice(0, 4)}</text>`).join(""))
          + [...placed].reverse().map(({ i, v, X, top, cw, ch }) => `<button type="button" class="st-pin" data-open="${esc(i.id)}" data-g="${g(i)}" aria-label="${esc(i.title)}" data-tip="${esc(`${i.title}: ${worth ? `${m(v)}${known(c.val(i, "price")) ? `, spent ${m(c.val(i, "price"))}` : ""}` : m(v)}`)}" style="left:${(X / W * 100).toFixed(2)}%;top:${(top / H * 100).toFixed(2)}%;width:${(cw / W * 100).toFixed(2)}%"></button>`).join("") });
    }
    const at = Math.min(slides.length - 1, Math.max(0, slides.findIndex(q => q.t === ui.stats.graph))), mode = (k, t) => `<button type="button" class="btn small" data-mode="${k}" aria-pressed="${(k === "total") === total}">${t}</button>`;
    return `<section class="st-card st-main${side ? " st-wide" : ""}">${head}<div class="st-modes" role="group" aria-label="Graph">${slides.map(q => `<button type="button" class="btn small" data-graph="${q.t}" aria-pressed="${q === slides[at]}">${q.t}</button>`).join("")}<span class="st-say" aria-live="polite">${esc(slides[at].say)}</span><div class="st-sub" role="group" aria-label="What the lines show"${at ? " hidden" : ""}>${mode("month", "By month")}${mode("total", "Total")}</div></div>
      <div class="st-reel-w"><div class="st-reel" id="st-reel">${slides.map((q, k) => `<div class="st-slide" data-t="${q.t}" data-say="${esc(q.say)}"${k === at ? "" : " inert"}>${q.html}</div>`).join("")}</div></div>
      <ul class="st-key">${groups.map((g, k) => `<li class="c${k + 1}" data-g="${k}"><button type="button"><i></i><span>${esc(g.name)}</span><b>${esc(m(g.top))}</b><small><span>${g.l.length} ${esc(c.name(g.l.length))}</span>${worth ? `<span>spent ${esc(m(g.p))}</span>` : ""}</small></button></li>`).join("")}</ul></section>`;
  }

  // the graphs lie side by side and are swiped, or changed with the buttons; only the one in view can be reached
  let aim = null;                     // on its way to this one: what it passes doesn't count
  const slide = (k, smooth) => { const r = $("st-reel"); aim = k; if (r) r.scrollTo({ left: k * r.clientWidth, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" }); };
  function shown(k) {
    const r = $("st-reel"), all = [...r.children], s = all[k]; if (!s || !s.inert) return; const box = r.closest(".st-main");
    all.forEach(e => { e.inert = e !== s; }); ui.stats.graph = s.dataset.t; keepUi(); box.querySelector(".st-say").textContent = s.dataset.say; box.querySelector(".st-sub").hidden = k > 0;
    for (const b of box.querySelectorAll("[data-graph]")) b.setAttribute("aria-pressed", String(b.dataset.graph === s.dataset.t));
  }

  /* ---- which boxes, in what order, how wide ---- */
  const usual = () => Object.keys(BOXES).filter(k => BOXES[k].on).map(id => ({ id, w: BOXES[id].w }));
  const order = () => { const l = ui.stats[ui.col]; return Array.isArray(l) ? l.filter((o, k) => o && Object.hasOwn(BOXES, o.id) && l.findIndex(x => x?.id === o.id) === k).map(o => ({ id: o.id, w: WIDTHS.includes(o.w) ? o.w : BOXES[o.id].w })) : usual(); };
  const keepOrder = l => { ui.stats[ui.col] = l; keepUi(); render(); };
  const filled = id => { const b = BOXES[id]; if (b.items) return b.items().length > 0; Box.w = 300; return !!b.draw(600); };
  // rows are always full: what's left of a row goes to its narrowest boxes
  function rows(l, cols) {
    const out = []; let row = [], left = cols; const close = () => { while (row.length && left > 0) { row.reduce((a, b) => b.span < a.span ? b : a).span++; left--; } if (row.length > 1 && row.some(o => o.id === "worth")) for (const o of row) o.tall = 2; else if (row.some(o => !BOXES[o.id].items)) for (const o of row) o.tall = 1; out.push(...row); row = []; left = cols; };
    for (const o of l) { const min = BOXES[o.id].min || 2, span = cols === 1 ? 1 : cols === 2 ? (o.w >= 4 ? 2 : 1) : Math.max(min, o.w); if (span > left) close(); row.push({ ...o, span }); left -= span; if (!left) close(); }
    close(); return out;
  }
  function box(o, unit) {
    const b = BOXES[o.id], w = o.span * unit + (o.span - 1) * 12; Box.w = Math.max(200, w - 36) / 1.15; Box.h = 210; let el;
    if (b.items) {
      const ratio = parseFloat(getComputedStyle($("main")).getPropertyValue("--ratio")) || .75, n = Math.max(3, Math.min(SHOWN(Math.round(w / 180)), Math.floor(w / 78))), size = k => Math.max(1, 1.75 - .25 * k), shape = i => i.shape || ratio, all = b.items();
      const line = (l, f) => { const r = h("div", { className: "st-row-c" }, ...l.map((i, k) => { const e = h("button", { type: "button", className: "st-it " + (b.cls || ""), title: i.title, dataset: { open: i.id } }, coverEl(i, true), h("b", { textContent: b.say(i) }), h("span", { textContent: i.title })); e.style.setProperty("--f", shape(i) * f(k)); e.firstChild.load?.(); return e; })); for (let k = l.length; k < 3; k++) { const e = h("i"); e.style.flex = `${ratio} 1 0`; r.append(e); } return r; };      // one or two covers don't fill the whole box
      el = h("section", { className: "st-card st-covers" }, h("h3", { textContent: b.t() }));
      // next to a chart its height is given: as many covers as make them about this high, and next to the big graph two or three rows
      if (!o.tall) el.append(line(all.slice(0, n), size));
      else {
        el.classList.toggle("tall", o.tall === 2); const room = w - 36; let at = 0;
        const row = (high, f) => { const l = []; let sum = 0; while (at < all.length && l.length < 14) { l.push(all[at++]); sum += shape(l.at(-1)) * f(l.length - 1); if (l.length > 2 && (room - 12 * (l.length - 1)) / sum * f(0) <= high) break; } return l; };
        const wide = room >= 420, first = row(o.tall === 1 ? 185 : wide ? 210 : 130, size); el.append(line(first, size)); for (let k = o.tall === 1 ? 0 : wide ? 1 : 2; k > 0 && at < all.length; k--) { const was = at, l = row(wide ? 150 : 110, () => 1); if (l.length < 3) { at = was; break; } el.append(line(l, () => 1)); }
      }
    } else { const t = document.createElement("template"); t.innerHTML = b.draw(w); el = t.content.firstElementChild; }
    for (const e of el.querySelectorAll(".st-pin")) { const cv = coverEl(lib[ui.col].find(i => i.id === e.dataset.open)); e.append(cv); cv.load?.(); }
    el.dataset.box = o.id; el.style.gridColumn = `span ${o.span}`; if (held === o.id) el.classList.add("held");
    if (arranging) el.append(tools(o), h("i", { className: "st-pull", title: "Pull to change the width" }));
    return el;
  }
  const btn = (ic, text, how, off) => { const e = h("button", { type: "button", className: "icon", title: text, ariaLabel: text, dataset: { how }, disabled: !!off }); e.append(ic.length < 2 ? ic : icon(ic)); return e; };
  function tools(o) {
    const t = BOXES[o.id].t(), at = WIDTHS.indexOf(o.w), low = WIDTHS.findIndex(w => w >= (BOXES[o.id].min || 2));
    return h("div", { className: "st-tools" }, Object.assign(btn("grip", `Move ${t}: drag, or use the arrow keys`, "move"), { className: "icon st-grip" }), h("span", { className: "st-name", textContent: t }), btn("−", `Make ${t} narrower`, "less", at <= low), btn("+", `Make ${t} wider`, "more", at === WIDTHS.length - 1), btn("close", `Hide ${t}`, "hide"));
  }
  function render() {
    c = read(); const l = order(), have = l.filter(o => filled(o.id)), page = $("main"), pad = getComputedStyle(page); width = page.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    const cols = width < 620 ? 1 : width < 960 ? 2 : 6, unit = (width - (cols - 1) * 12) / cols, off = arranging ? Object.keys(BOXES).filter(id => !l.some(o => o.id === id) && filled(id)) : [];
    const edit = h("button", { type: "button", className: "btn small", id: "st-arrange", ariaPressed: String(arranging), textContent: arranging ? "Done" : "Arrange" });
    const bar = h("div", { className: "st-bar-top" + (arranging ? "" : " rest") }, arranging && h("span", { className: "st-note", textContent: "Drag a box by its handle, pull its corner to change the width." }), arranging && h("button", { type: "button", className: "btn small", id: "st-reset", textContent: "Start over", disabled: !ui.stats[ui.col] }), edit);
    const tray = off.length > 0 && h("div", { className: "st-tray" }, h("span", { className: "st-tk", textContent: "Add" }), ...off.map(id => h("button", { type: "button", className: "btn small", dataset: { add: id }, textContent: "+ " + BOXES[id].t() })));
    const wall = h("div", { className: "st-wall" + (arranging ? " arranging" : "") }, ...rows(have, cols).map(o => box(o, unit))); wall.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    $("stats").style.cssText = ""; $("stats").replaceChildren(...[bar, tray, wall, h("div", { className: "st-tip", id: "st-tip", hidden: true })].filter(Boolean));
    const reel = $("st-reel"); if (reel) { slide([...reel.children].findIndex(e => !e.inert)); reel.addEventListener("scroll", () => { const k = reel.scrollLeft / (reel.clientWidth || 1); if (!reel.isConnected || Math.abs(k - Math.round(k)) > .05 || (aim !== null && aim !== Math.round(k))) return; aim = null; shown(Math.round(k)); }, { passive: true }); for (const ev of ["pointerdown", "wheel", "touchstart"]) reel.addEventListener(ev, () => { aim = null; }, { passive: true }); }
    Box.drawn = page.clientWidth + "x" + page.clientHeight;
  }
  const focusOn = (id, how) => $("stats").querySelector(`[data-box="${id}"] [data-how="${how}"]:not(:disabled), [data-box="${id}"] .st-grip`)?.focus({ preventScroll: true });
  const move = (id, by) => { const l = order(), shown = l.filter(o => filled(o.id)), to = shown[shown.findIndex(o => o.id === id) + by]; if (!to) return; const k = l.findIndex(o => o.id === to.id), [o] = l.splice(l.findIndex(x => x.id === id), 1); l.splice(k, 0, o); keepOrder(l); };
  const size = (id, w) => { const l = order(), o = l.find(x => x.id === id); if (!o || o.w === w || w < (BOXES[id].min || 2)) return; o.w = w; keepOrder(l); };
  const light = g => { const wall = $("stats").querySelector(".st-main"); if (!wall) return; wall.classList.toggle("lit", g != null); for (const e of wall.querySelectorAll("[data-g]")) e.classList.toggle("hot", e.dataset.g === g); };

  const page = document.getElementById("stats");      // not $: app.js loads after this file, because it may open on Stats
  page.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "st-arrange") { arranging = !arranging; render(); $("st-arrange").focus({ preventScroll: true }); }
    else if (b.id === "st-reset") { delete ui.stats[ui.col]; keepUi(); render(); $("st-arrange").focus({ preventScroll: true }); }
    else if (b.dataset.add) { const id = b.dataset.add; keepOrder([...order(), { id, w: BOXES[id].w }]); $("stats").querySelector(`[data-box="${id}"]`)?.scrollIntoView({ block: "nearest" }); focusOn(id, "move"); }
    else if (b.dataset.graph) { const all = [...$("st-reel").children], k = all.findIndex(e => e.dataset.t === b.dataset.graph); if (all[k]) { shown(k); slide(k, true); } }
    else if (b.dataset.mode) { ui.stats.mode = b.dataset.mode; keepUi(); render(); page.querySelector(`[data-mode="${b.dataset.mode}"]`)?.focus({ preventScroll: true }); }
    else if (b.dataset.open) { if (!arranging) openPanel(b.dataset.open); }
    else if (b.dataset.how) {
      const id = b.closest("[data-box]").dataset.box, how = b.dataset.how, o = order().find(x => x.id === id); if (how === "hide") { keepOrder(order().filter(x => x.id !== id)); $("st-arrange").focus({ preventScroll: true }); }
      else if (how === "less" || how === "more") { size(id, WIDTHS[WIDTHS.indexOf(o.w) + (how === "more" ? 1 : -1)]); focusOn(id, how); }
    }
  });
  page.addEventListener("keydown", e => {
    const g = e.target.closest?.(".st-grip"), by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!g || !by) return;
    e.preventDefault(); e.stopPropagation(); const id = g.closest("[data-box]").dataset.box; move(id, by); focusOn(id, "move"); $("stats").querySelector(`[data-box="${id}"]`)?.scrollIntoView({ block: "nearest" });
  });
  for (const ev of ["pointerover", "focusin"]) page.addEventListener(ev, e => light(e.target.closest(".st-key [data-g]")?.dataset.g));
  page.addEventListener("pointerleave", () => light(null));
  // moving and resizing: the page is drawn again when the box lands somewhere else, so the pointer is followed from the window
  page.addEventListener("pointerdown", e => {
    const grip = e.target.closest(".st-grip"), pull = e.target.closest(".st-pull"); if (!arranging || (!grip && !pull) || e.button || !e.isPrimary) return; e.preventDefault();
    const el = e.target.closest("[data-box]"), id = el.dataset.box, was = JSON.stringify(ui.stats[ui.col] ?? null), r0 = el.getBoundingClientRect(), x0 = e.clientX; let over = id, raf = 0, x = x0, y = e.clientY;
    const at = () => document.elementFromPoint(x, y)?.closest?.("#stats [data-box]")?.dataset.box;
    held = id; el.classList.add("held"); document.body.classList.add("dragging");
    const step = () => {
      raf = 0;
      if (pull) { const cols = width < 620 ? 1 : width < 960 ? 2 : 6, want = (r0.width + x - x0 + 12) / (width + 12) * 6, low = BOXES[id].min || 2; if (cols > 1) size(id, WIDTHS.filter(w => w >= low).reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a)); return; }
      const box = $("main").getBoundingClientRect(), edge = y < box.top + 48 ? -14 : y > box.bottom - 48 ? 14 : 0; if (edge) { $("main").scrollTop += edge; raf = requestAnimationFrame(step); }
      const now = at(); if (!now || now === over) return; over = now; if (now === id) return;
      const l = order(), to = l.findIndex(o => o.id === now), [o] = l.splice(l.findIndex(q => q.id === id), 1); l.splice(to, 0, o); keepOrder(l); over = at();      // what's under the pointer after the move doesn't count until it changes
    };
    const go = ev => { x = ev.clientX; y = ev.clientY; raf ||= requestAnimationFrame(step); };
    const end = back => { cancelAnimationFrame(raf); removeEventListener("pointermove", go); removeEventListener("pointerup", up); removeEventListener("pointercancel", stop); removeEventListener("keydown", esc1, true); held = null; document.body.classList.remove("dragging"); if (back) { const v = JSON.parse(was); if (v) ui.stats[ui.col] = v; else delete ui.stats[ui.col]; keepUi(); } render(); focusOn(id, "move"); };
    const up = () => end(false), stop = () => end(true), esc1 = ev => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); end(true); } };
    addEventListener("pointermove", go); addEventListener("pointerup", up); addEventListener("pointercancel", stop); addEventListener("keydown", esc1, true);
  });
  return { render, leave: () => { arranging = false; } };
})();
