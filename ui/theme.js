/* Runs before the page is drawn, so the chosen look never flashes another one first. app.js uses it too.
   A theme of your own is four colours (background, panels, text, accent) on top of Light or Dark, whichever is nearer
   to its background; the shades in between are worked out here. */
const Look = (() => {
  const rgb = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16));
  const lum = c => rgb(c).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((n, v, k) => n + v * [.2126, .7152, .0722][k], 0);
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const mix = (a, b, part) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, k) => Math.round(v * part + y[k] * (1 - part)).toString(16).padStart(2, "0")).join(""); };
  const fade = (c, a) => `rgba(${rgb(c).join(", ")}, ${a})`;
  const COLOURS = { bg: "Background", surface: "Panels", ink: "Text", accent: "Accent" };
  const valid = t => !!t && typeof t === "object" && typeof t.id === "string" && Object.keys(COLOURS).every(k => /^#[0-9a-f]{6}$/i.test(t[k]));
  const base = t => contrast(t.bg, "#ffffff") > contrast(t.bg, "#000000") ? "dark" : "light";
  const vars = t => ({ "--bg": t.bg, "--surface": t.surface, "--ink": t.ink, "--ink2": mix(t.ink, t.bg, .7), "--ink3": mix(t.ink, t.bg, .54), "--line": fade(t.ink, .13), "--fill": fade(t.ink, .06), "--fill2": fade(t.ink, .1),
    "--accent": t.accent, "--on-accent": contrast(t.accent, "#ffffff") >= contrast(t.accent, "#0b0b0d") ? "#ffffff" : "#0b0b0d", "--glass": fade(t.surface, .78) });
  const preview = t => ({ "--pb": t.bg, "--ps": t.surface, "--pi": t.ink, "--p2": mix(t.ink, t.bg, .5), "--pf": mix(t.ink, t.surface, .12), "--pl": mix(t.ink, t.surface, .15), "--pa": t.accent });
  let set = [];
  // name: system, light, dark, vhs, crystal, or a theme of your own; answers with the look it's built on
  function apply(name, own) {
    const de = document.documentElement, t = typeof name === "object" ? name : (Array.isArray(own) ? own : []).find(x => valid(x) && x.id === name);
    for (const k of set) de.style.removeProperty(k); set = [];
    const on = t ? base(t) : ["light", "dark", "vhs", "crystal"].includes(name) ? name : "system";
    if (on === "system") delete de.dataset.theme; else de.dataset.theme = on;
    if (t) for (const [k, v] of Object.entries(vars(t))) { de.style.setProperty(k, v); set.push(k); }
    return on;
  }
  return { COLOURS, valid, contrast, preview, apply };
})();
try { const p = JSON.parse(localStorage.getItem("ma-ui") || "{}"); Look.apply(p.theme, p.themes); } catch (e) {}
