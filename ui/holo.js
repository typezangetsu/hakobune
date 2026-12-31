"use strict";
/* The passport as a trading card that tilts under the pointer and turns over: the cover in a window with the bars of the mark over it, what a
   buyer asks and the code below, and the mark in a swirl of the same bars on the back. await Holo.badge(box, {tab, item, img, link}) puts one in
   a box: → { still() → a canvas with it seen straight on, paper() → both sides to print, dark on white, to fold in the middle, stop() }. What is
   drawn where comes from two flat pictures: art (the colours) and foil (red: how much foil, green: the bars or plain, blue: raised). A shader
   lights them by the angle. Without WebGL 2 the art is shown as it is. */
const Holo = (() => {
  // FRONT and BACK: where the bars start, are at their fullest, and end. EYE: the middle of the swirl. RIM: the frame. ART: the window with the cover
  const W = 900, H = 1257, EDGE = 44, RIM = 17, ART = [48, 108, W - 96, 688], LOW = 1096, FRONT = [440, 900, 880], BACK = [240, 700, LOW], EYE = 520, THICK = 10;
  // the colours by rank (Rank in item.js), on dark and on paper: steel, emerald, sapphire, amethyst, gold, and all the colours of the mark
  const INKS = [["#7f879b", "#c3cad8", "#f1f3f8", "#a7aec0", "#8a91a6"], ["#17a765", "#5fe39a", "#c4ffd8", "#2fd0a4", "#0f8f5c"], ["#2563f5", "#5fa8ff", "#c4e4ff", "#3cc0ff", "#2a55e0"], ["#8338f5", "#b98aff", "#eed6ff", "#d45cff", "#6d2fe6"], ["#d98c12", "#ffd166", "#fff2c0", "#ffb53d", "#c67a14"], ["#3dded4", "#7db0ff", "#a896ff", "#ff8ad8", "#ffcc8c"]],
    PRINT = [["#5c6377", "#7b8296", "#8d94a6", "#6a7186", "#565d70"], ["#0c7a48", "#128f57", "#1aa36a", "#0b8468", "#0a6b43"], ["#1b4fd0", "#2c69cf", "#2f86d8", "#1f74c4", "#1c46b8"], ["#6427c8", "#7a46d8", "#9a52d6", "#a038c4", "#5722b4"], ["#a8690a", "#bd7a10", "#c98d1e", "#b8700f", "#97600c"], ["#0b8f88", "#2c69cf", "#6647cc", "#c0308a", "#bb6a1c"]];
  const rgbOf = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16) / 255), ring = l => [...l, l[0]];
  const SHADE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D art, foil; uniform vec2 tilt; uniform float time, live; uniform vec3 tint, deep3, pal[6];
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// the colours of the card's rank, round and round
vec3 iris(float t) { t = fract(t) * 5.; int k = int(t); return mix(pal[k], pal[k + 1], smoothstep(0., 1., t - float(k))); }
// one row of bars: where a slow wave is above the water line. Returns how much of the pixel is bar, and which bar row it is
float bars(vec2 px, float row, float mid, float thick, float slide) {
  float a = .0105, b = .0231, p = row * .62 + slide, q = row * -1.13 - slide * 1.7, x = px.x;
  float level = mix(1.1, -.6, smoothstep(deep3.x, deep3.y, px.y - 30. * sin(x * .007 + slide)));
  float f = sin(a * x + p) + .62 * sin(b * x + q) - level, g = abs(a * cos(a * x + p) + .62 * b * cos(b * x + q)) + .0025, inside = f / g;
  float d = length(vec2(max(thick - inside, 0.), px.y - mid)); return 1. - smoothstep(thick - .9, thick + .9, d);
}
// the swirl on the back: the same bars, where one of its arms passes. The middle stays free for the mark
float arm(float x, float y, float turn) { vec2 c = (vec2(x, y) - vec2(450., ${EYE}.)) / 100.; float r = length(c); return sin(3. * atan(c.y, c.x) - 9.5 * log(r + .3) + turn) + .1 - 4. * smoothstep(2.6, 2.1, r); }
vec3 swirl(vec2 px, float row, float mid, float band, float hot, float turn) {
  float f = arm(px.x, mid, turn), g = abs(arm(px.x + 1., mid, turn) - arm(px.x - 1., mid, turn)) * .5 + .0025, d = length(vec2(max(6. - f / g, 0.), px.y - mid)), bar = 1. - smoothstep(5.1, 6.9, d);
  vec2 c = (vec2(px.x, mid) - vec2(450., ${EYE}.)) / 100.; float r = length(c), glint = pow(.5 + .5 * cos(atan(c.y, c.x) - 3.2 * log(r + .3) + band * 9.), 3.);
  return iris(band * 1.2 + r * .09) * bar * (.30 + .55 * glint + .45 * hot) * (1. - smoothstep(${LOW - 86}., ${LOW}., px.y));
}
void main() {
  vec2 size = vec2(${W}., ${H}.), px = uv * size, e = 1. / size; vec4 a = texture(art, uv), m = texture(foil, uv); if (a.a < .01) discard;
  float angle = dot(tilt, vec2(1.5, 1.2)), band = dot(px, vec2(.00062, .00034)) + angle;
  // the light: a soft beam that crosses the card as it turns
  float beam = dot(px / size - .5, vec2(.9, .45)) + dot(tilt, vec2(2.1, 1.5)), hot = exp(-beam * beam * 7.);
  float row = floor(px.y / 21.), mid = (row + .5) * 21., bar = bars(px, row, mid, 6., dot(tilt, vec2(2.4, .8)) + live * time * .05);
  float spark = pow(.5 + .5 * cos(6.2832 * (hash(vec2(row, 3.)) + angle * 2.2)), 4.), deep = smoothstep(deep3.x - 60., deep3.y, px.y);
  vec3 sea = iris(band + row * .006) * bar * (1. - smoothstep(deep3.z - 90., deep3.z, px.y)) * (.16 + .20 * deep + .75 * hot + .35 * spark * deep);
  if (deep3.z > 1000.) sea = swirl(px, row, mid, band, hot, dot(tilt, vec2(1.6, .5)) + live * time * .10);
  // raised parts: their edges catch the light, by the slope of the mask around them
  vec2 slope = vec2(0.); for (int i = 1; i <= 3; i++) { float d = float(i) * 1.1; slope += vec2(texture(foil, uv + vec2(d, 0.) * e).b - texture(foil, uv - vec2(d, 0.) * e).b, texture(foil, uv + vec2(0., d) * e).b - texture(foil, uv - vec2(0., d) * e).b) / 3.; }
  float rake = -dot(slope, normalize(vec2(-.6, -.8) + tilt * 3.));
  vec3 metal = iris(band * 1.15) * (.80 + .30 * hot) + .22 * hot; metal += max(rake, 0.) * .55; metal *= 1. - .45 * max(-rake, 0.);
  // the frame: pressed with small bars, each with a light of its own
  vec2 q = abs(px - size * .5) - size * .5 + ${EDGE}.; float rim = ${EDGE}. - length(max(q, 0.)) - min(max(q.x, q.y), 0.);
  if (rim < ${RIM + 1}.) {
    float n = floor(px.y / 9.), len = 26. + 22. * hash(vec2(n, 1.)), at = px.x + 60. * hash(vec2(n, 5.)), cell = floor(at / len), x = at - (cell + .5) * len, d = length(vec2(max(abs(x) - len * .5 + 5.5, 0.), px.y - (n + .5) * 9.));
    float dash = 1. - smoothstep(2.4, 4., d), lit = pow(.5 + .5 * cos(6.2832 * (hash(vec2(n, cell)) + angle * 1.6 + live * time * .04)), 3.); metal = metal * mix(.50, .78 + .55 * lit + .25 * hot, dash) + dash * lit * .12;
  }
  float picture = step(.5, m.g) * (1. - m.r); vec3 body = a.rgb + picture * (vec3(.10, .10, .13) * hot + iris(band) * hot * .05);
  vec3 col = mix(body, mix(metal, a.rgb + sea, m.g), m.r);
  float t = mod(time, 8.) / 1.5, s = dot(uv, vec2(.8, .35)) - t * 1.7 + .3; col += live * exp(-s * s * 260.) * (.05 + .25 * m.r * (1. - m.g) + .5 * m.r * m.g * bar);
  o = vec4(col * a.a, a.a);
}`, FLAT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
  const sheet = () => { const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = c.getContext("2d"); return [c, g]; };
  const CAPS = '"Crystal Caps", ui-monospace, "DejaVu Sans Mono", monospace', MONO = '"Crystal Mono", ui-monospace, "DejaVu Sans Mono", monospace', HEAD = '"Crystal Head", "Crystal Caps", ui-monospace, monospace';
  // the letters and the mark, once. The mark's own ground is dark, so its brightness says where its bars are
  let kit = null; const ready = () => kit ||= (async () => {
    await Promise.all([["Crystal Head", "WorkbenchWide"], ["Crystal Mono", "JetBrainsMono"], ["Crystal Caps", "ShareTechMono-400"]].map(async ([n, f]) => { try { document.fonts.add(await new FontFace(n, `url("fonts/${f}.woff2")`).load()); } catch { /* the next face in the list */ } }));
    try { const i = new Image(); i.src = "mark-bars.png"; await i.decode(); const c = Object.assign(document.createElement("canvas"), { width: i.naturalWidth, height: i.naturalHeight }), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height); for (let k = 0; k < d.data.length; k += 4) { const v = Math.max(d.data[k], d.data[k + 1], d.data[k + 2]); d.data[k + 3] = Math.max(0, Math.min(255, (v - 60) * 1.6)) * d.data[k + 3] / 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255; } g.putImageData(d, 0, 0); return c; } catch { return null; }
  })();
  const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  // the shape of the card, i pixels inside its edge. The frame, the glow and the thickness all follow it
  const outline = (g, i = 0) => round(g, i, i, W - 2 * i, H - 2 * i, EDGE - i);
  // the strongest colour of the cover, for the light around the badge
  function tintOf(img) {
    if (!img) return [.36, .24, 1]; const c = Object.assign(document.createElement("canvas"), { width: 24, height: 24 }), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data, sum = [0, 0, 0]; let all = .001;
    for (let k = 0; k < d.length; k += 4) { const [r, b, l] = [d[k], d[k + 1], d[k + 2]], hi = Math.max(r, b, l), w = ((hi - Math.min(r, b, l)) / 255) ** 2; sum[0] += r * w; sum[1] += b * w; sum[2] += l * w; all += w; }
    const v = sum.map(x => x / all / 255), hi = Math.max(...v); return hi < .05 || all < 2 ? [.36, .24, 1] : v.map(x => x / hi);
  }
  // the same bars as the shader draws, standing still
  function sea(g, colour, most, [top, full, end], first) {
    g.save(); g.fillStyle = colour; for (let row = first / 21; row * 21 < end; row++) {
      const y = (row + .5) * 21, over = x => { const t = Math.max(0, Math.min(1, (y - 30 * Math.sin(x * .007) - top) / (full - top))); return Math.sin(.0105 * x + row * .62) + .62 * Math.sin(.0231 * x - row * 1.13) - (1.1 - 1.7 * t * t * (3 - 2 * t)); }; g.globalAlpha = most * Math.max(0, Math.min(1, (end - y) / 90)) * (.45 + .55 * Math.min(1, y / full));
      for (let x = 6, from = null; x <= W - 6; x++) { const on = x < W - 6 && over(x) > 0; if (on && from === null) from = x; if (!on && from !== null) { if (x - from > 14) { g.beginPath(); g.roundRect(from, y - 6, x - from, 12, 6); g.fill(); } from = null; } }
    } g.restore();
  }
  // the swirl, standing still
  function swirl(g, colour, most) {
    const arm = (x, y) => { const [u, v] = [(x - 450) / 100, (y - EYE) / 100], r = Math.hypot(u, v), t = Math.max(0, Math.min(1, (2.6 - r) / .5)); return Math.sin(3 * Math.atan2(v, u) - 9.5 * Math.log(r + .3)) + .1 - 4 * t * t * (3 - 2 * t); };
    g.save(); outline(g, RIM); g.clip(); g.fillStyle = colour; for (let row = 0; row * 21 < LOW; row++) { const y = (row + .5) * 21; g.globalAlpha = most * Math.min(1, (LOW - y) / 86); for (let x = 0, from = null; x <= W; x++) { const on = x < W && arm(x, y) > 0; if (on && from === null) from = x; if (!on && from !== null) { if (x - from > 12) { g.beginPath(); g.roundRect(from, y - 6, x - from, 12, 6); g.fill(); } from = null; } } } g.restore();
  }
  // the code, in the bars of the mark: each run of dark squares is one bar
  function code(a, link, right, middle, paper) {
    const qr = qrcode(0, "M"); qr.addData(link); qr.make(); const n = qr.getModuleCount(), cell = Math.max(4, Math.floor(272 / (n + 8))), side = cell * (n + 8), x = right - side, y = Math.round(middle - side / 2), at = k => (k + 4) * cell, dark = (r, k) => qr.isDark(r, k) && !(r < 7 && (k < 7 || k >= n - 7) || r >= n - 7 && k < 7);
    a.fillStyle = paper ? "#fff" : "#f4f3fb"; round(a, x, y, side, side, 20); a.fill(); const ink = a.createLinearGradient(x, y, x + side, y + side); ["#07504c", "#1b3f8c", "#40279a", "#7c1660"].forEach((c, k) => ink.addColorStop(k / 3, c)); a.fillStyle = ink;
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (dark(r, k)) { let e = k; while (e + 1 < n && dark(r, e + 1)) e++; round(a, x + at(k), y + at(r) + cell * .06, (e - k + 1) * cell, cell * .88, cell * .44); a.fill(); k = e; }
    for (const [r, k] of [[0, 0], [0, n - 7], [n - 7, 0]]) { const [px, py] = [x + at(k), y + at(r)]; a.beginPath(); a.roundRect(px, py, 7 * cell, 7 * cell, 2 * cell); a.roundRect(px + cell, py + cell, 5 * cell, 5 * cell, 1.2 * cell); a.fill("evenodd"); round(a, px + 2 * cell, py + 2 * cell, 3 * cell, 3 * cell, .9 * cell); a.fill(); }
    return x;
  }
  function drawn({ tab, item, img, link }, tint, mark, look = "dark", back = false) {
    const paper = look === "paper", GROUND = paper ? "#fff" : "#0a0912", LABEL = paper ? "#6d6a86" : "#8583a3", TEXT = paper ? "#15131f" : "#eceafa";
    const [art, a] = sheet(), [foil, f] = sheet(), both = run => { run(a); run(f); }, L = 48, R = W - 48;
    const fit = (g, t, w) => { if (g.measureText(t).width <= w) return t; while (t && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trimEnd() + "…"; }, space = (g, v) => { if ("letterSpacing" in g) g.letterSpacing = v; };
    // where no shader lights it, the colours of the mark run across it
    const run = a.createLinearGradient(0, 0, W, H * .55); ring((paper ? PRINT : INKS)[Rank.of(tab, item)]).forEach((c, k) => run.addColorStop(k / 5, c));
    const shine = run2 => { a.fillStyle = a.strokeStyle = run; f.fillStyle = f.strokeStyle = "#f0f"; both(run2); }, stamp = (x, y, side) => { if (!mark) return; for (const [g, c] of [[a, run], [f, "#f0f"]]) { const [t, k] = [Object.assign(document.createElement("canvas"), { width: side, height: side })].map(c => [c, c.getContext("2d")])[0]; k.imageSmoothingQuality = "high"; k.drawImage(mark, 0, 0, side, side); k.globalCompositeOperation = "source-in"; k.fillStyle = c; k.translate(-x, -y); k.fillRect(x, y, side, side); g.drawImage(t, x, y); } };
    f.fillStyle = "#000"; f.fillRect(0, 0, W, H); a.fillStyle = GROUND; outline(a); a.fill();
    // the ground isn't empty: fine engraved lines, like currents, in the colour of the rank. They catch some of the light
    const fine = (paper ? PRINT : INKS)[Rank.of(tab, item)][1]; for (const [g, c, o] of [[a, fine, paper ? .3 : .24], [f, "#f00", .3]]) {
      g.save(); outline(g, RIM); g.clip(); g.strokeStyle = c; g.globalAlpha = o; g.lineWidth = 1.7; g.beginPath();
      for (let y = -156; y < H + 160; y += 13) for (let x = 0; x <= W; x += 5) g[x ? "lineTo" : "moveTo"](x, y + 46 * Math.sin(x * .0062 + y * .0052) + 20 * Math.sin(x * .0135 - y * .0085 + 1) + 7 * Math.sin(x * .03 + y * .02));
      g.stroke(); g.restore();
    }
    // the frame. Where no shader lights it, its small bars are drawn
    const frame = () => { shine(g => { g.beginPath(); g.roundRect(0, 0, W, H, EDGE); g.roundRect(RIM, RIM, W - 2 * RIM, H - 2 * RIM, EDGE - RIM); g.fill("evenodd"); }); if (look === "dark") return; a.save(); a.beginPath(); a.roundRect(0, 0, W, H, EDGE); a.roundRect(RIM, RIM, W - 2 * RIM, H - 2 * RIM, EDGE - RIM); a.clip("evenodd"); a.fillStyle = paper ? "rgba(255,255,255,.6)" : "rgba(8,7,15,.45)"; for (let y = 8; y < H; y += 9) { a.fillRect(0, y, W, 2); for (let x = (y * 37) % 40; x < W; x += 28 + (y * 13 + x) % 20) a.fillRect(x, y - 7, 2.5, 7); } a.restore(); };
    if (back) {
      // the other side: the mark in the eye of a swirl
      f.fillStyle = "#ff0"; f.save(); outline(f, RIM); f.clip(); f.fillRect(0, 0, W, LOW); f.restore(); if (look !== "dark") swirl(a, run, paper ? .55 : .6);
      stamp(W / 2 - 232, EYE - 232, 464); frame();
      // the name fills the space below the swirl, from edge to edge
      a.font = `400 100px ${HEAD}`; const big = Math.floor(100 * (W - 2 * L) / a.measureText("HAKOBUNE").width);
      shine(g => { g.textAlign = "center"; g.font = `400 ${big}px ${HEAD}`; const m = g.measureText("HAKOBUNE"); g.fillText("HAKOBUNE", W / 2, (LOW + H - RIM) / 2 - 14 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); g.textAlign = "left"; }); return [art, foil];
    }
    frame(); const hole = (x, y, w, h, r) => { a.fillStyle = GROUND; f.fillStyle = "#000"; both(g => { round(g, x, y, w, h, r); g.fill(); }); };
    // the title on top: one line, or two small ones when it is very long
    const title = String(item.title || "Untitled"), wide = R - L, set = (g, px) => { g.font = `400 ${px}px ${CAPS}`; }, width = t => a.measureText(t).width; let lines = [title], size = 54; set(a, 34);
    if (width(title) > wide) { const words = title.split(/\s+/), cut = k => [words.slice(0, k).join(" "), words.slice(k).join(" ")], most = k => Math.max(...cut(k).map(width)); size = 34; if (words.length > 1) { let best = 1; for (let k = 2; k < words.length; k++) if (most(k) < most(best)) best = k; lines = cut(best); } }
    for (set(a, size); size > 26 && Math.max(...lines.map(width)) > wide; set(a, size)) size--;
    shine(g => { set(g, size); lines.forEach((t, k) => g.fillText(fit(g, t, wide), L, lines.length > 1 ? 54 + k * 36 : 62 + size * .32)); });
    // the window. The cover fills it when little is lost; a very wide or very tall one stands whole before a blur of itself
    const [ax, ay, aw, ah] = ART; a.save(); round(a, ax, ay, aw, ah, 14); a.clip(); a.imageSmoothingQuality = "high";
    if (img) {
      const iw = img.naturalWidth, ih = img.naturalHeight, near = iw / ih / (aw / ah), fills = near > .45 && near < 1.18, s = fills ? Math.max(aw / iw, ah / ih) : Math.min((aw - 60) / iw, (ah - 100) / ih), [w, h] = [iw * s, ih * s];
      if (fills) a.drawImage(img, ax + (aw - w) / 2, ay + (ah - h) * .3, w, h);
      else { const t = Object.assign(document.createElement("canvas"), { width: 14, height: 12 }); t.getContext("2d").drawImage(img, 0, 0, 14, 12); a.drawImage(t, ax - 60, ay - 60, aw + 120, ah + 120); a.fillStyle = "rgba(8,7,15,.35)"; a.fillRect(ax, ay, aw, ah); a.shadowColor = "rgba(0,0,0,.7)"; a.shadowBlur = 50; a.shadowOffsetY = 18; a.drawImage(img, ax + (aw - w) / 2, ay + (ah - 24 - h) / 2, w, h); }
    }
    a.restore(); f.fillStyle = img ? "rgb(120,255,0)" : "#ff0"; round(f, ax, ay, aw, ah, 14); f.fill();
    if (look === "flat" || !img) { a.save(); round(a, ax, ay, aw, ah, 14); a.clip(); if (look !== "dark") sea(a, run, img ? .35 : .6, FRONT, 105); a.restore(); }
    if (!img && mark) { hole(W / 2 - 230, ay + 90, 460, 460, 80); stamp(W / 2 - 210, ay + 110, 420); }
    shine(g => { g.lineWidth = 5; round(g, ax - 2, ay - 2, aw + 4, ah + 4, 16); g.stroke(); });
    // what it is, in a bar over the lower edge of the window
    const what = [item.platform || item.manufacturer || item.author || item.artist || item.director || item.format, item.year].filter(Boolean).join("  ·  ");
    if (what) { a.font = `400 27px ${MONO}`; const w = Math.min(W - 160, Math.max(420, width(what) + 90)), x = (W - w) / 2; hole(x, ay + ah - 28, w, 56, 28); shine(g => { g.lineWidth = 4; round(g, x, ay + ah - 28, w, 56, 28); g.stroke(); }); a.textAlign = "center"; a.fillStyle = TEXT; a.fillText(fit(a, what, w - 60), W / 2, ay + ah + 9); a.textAlign = "left"; }
    // what a buyer or an insurer asks, and the code. The lines behind stop short of these small words
    const words = (t, x, y) => { f.font = a.font; f.textAlign = a.textAlign; f.strokeStyle = "#000"; a.strokeStyle = GROUND; both(g => { g.lineWidth = 12; g.lineJoin = "round"; g.strokeText(t, x, y); }); f.textAlign = "left"; a.fillText(t, x, y); };
    const middle = 994; let edge = R; if (link) { edge = code(a, link, R + 2, middle, paper) - 24; f.fillStyle = "#000"; f.fillRect(edge, middle - 160, R + 10 - edge, 320); }
    const parts = Passport.included(tab, item), rows = [...parts.length ? [["Included", parts.filter(p => p.state).map(p => p.name).join(", ") || "Nothing"], ["Missing", parts.filter(p => !p.state).map(p => p.name).join(", ")]] : [["Complete", item.completeness]], ["Condition", item.condition], ["Rarity", item.rarity], ["Region", item.region], ["Edition", item.edition], ["Format", item.format === what.split("  ·  ")[0] ? "" : item.format]].filter(r => r[1]).slice(0, 5), gap = Math.min(66, 250 / rows.length), room = edge - L - 154; let at = middle + 9 - (rows.length - 1) * gap / 2;
    for (const [l, t] of rows) { a.font = `400 25px ${CAPS}`; a.fillStyle = LABEL; words(l.toUpperCase(), L, at); a.fillStyle = TEXT; let px = 28; do a.font = `400 ${px}px ${MONO}`; while (width(String(t)) > room && px-- > 21); words(fit(a, String(t), room), L + 154, at); at += gap; }
    shine(g => { g.font = `400 34px ${HEAD}`; g.fillText("HAKOBUNE", L, H - 50); }); a.fillStyle = LABEL; a.font = `400 24px ${CAPS}`; a.textAlign = "right"; words("ITEM PASSPORT", R, H - 52); a.textAlign = "left";
    return [art, foil];
  }
  function light(canvas, sides, tint, inks) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: false }); if (!gl) return null;
    const pro = gl.createProgram(); for (const [kind, text] of [[gl.VERTEX_SHADER, FLAT], [gl.FRAGMENT_SHADER, SHADE]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } gl.attachShader(pro, s); }
    gl.linkProgram(pro); if (!gl.getProgramParameter(pro, gl.LINK_STATUS)) return null; gl.useProgram(pro);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const p = gl.getAttribLocation(pro, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    sides.flat().forEach((c, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); });
    const U = n => gl.getUniformLocation(pro, n); const uA = U("art"), uF = U("foil"), uD = U("deep3"); gl.uniform3fv(U("tint"), tint); gl.uniform3fv(U("pal"), ring(inks).flatMap(rgbOf)); const uT = U("tilt"), uS = U("time"), uL = U("live");
    return { draw(x, y, t, live, back = false) { if (gl.isContextLost()) return; gl.uniform1i(uA, back ? 2 : 0); gl.uniform1i(uF, back ? 3 : 1); gl.uniform3fv(uD, back ? BACK : FRONT); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(uT, x, y); gl.uniform1f(uS, t); gl.uniform1f(uL, live ? 1 : 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }, end() { gl.getExtension("WEBGL_lose_context")?.loseContext(); } };
  }
  // seen flat, on a dark ground with its light around it
  function framed(card, tint) { const pad = 110, c = Object.assign(document.createElement("canvas"), { width: W + 2 * pad, height: H + 2 * pad }), g = c.getContext("2d"), rgb = tint.map(v => Math.round(v * 150)); g.fillStyle = "#08070f"; g.fillRect(0, 0, c.width, c.height); g.save(); g.shadowColor = `rgb(${rgb.join()})`; g.shadowBlur = 80; g.fillStyle = "#08070f"; g.translate(pad, pad); outline(g, 1); g.fill(); g.restore(); g.drawImage(card, pad, pad, W, H); return c; }
  async function badge(box, what) {
    const mark = await ready(), rank = Rank.of(what.tab, what.item), inks = INKS[rank], tint = rank < 5 ? rgbOf(inks[rank ? 0 : 1]) : tintOf(what.img), el = (cls, css, tag = "div") => { const e = document.createElement(tag); e.className = cls; e.style.cssText = css; return e; }, rgb = tint.map(v => Math.round(v * 255)).join();
    const stage = el("holo", "position:relative;container-type:inline-size;display:grid;place-items:center;padding:2.25rem 1rem 3rem;overflow:hidden;background:radial-gradient(60% 55% at 50% 48%, rgba(" + rgb + ",.20), transparent 75%), #08070f;touch-action:pan-y;user-select:none;-webkit-user-select:none;cursor:grab"), seat = el("holo-seat", `position:relative;height:min(35rem,64vh,100vw);height:min(35rem,64vh,${100 * H / W}cqw);aspect-ratio:${W}/${H};perspective:1100px`), fill = "position:absolute;inset:0;width:100%;height:100%;display:block", body = el("holo-body", fill + ";transform-style:preserve-3d;will-change:transform");
    // the light behind it stays where it is and only narrows as the card turns. Just the blur is drawn: the shape itself is far outside the canvas
    const pad = 200, k = .25, far = 4000, glow = Object.assign(el("holo-glow", `position:absolute;left:${-pad / W * 100}%;top:${-pad / H * 100}%;width:${(W + 2 * pad) / W * 100}%;height:${(H + 2 * pad) / H * 100}%`, "canvas"), { width: (W + 2 * pad) * k, height: (H + 2 * pad) * k }); { const g = glow.getContext("2d"); g.shadowColor = `rgba(${rgb},.6)`; g.shadowBlur = 190 * k; g.shadowOffsetX = far; g.translate(pad * k - far, pad * k); g.scale(k, k); g.fillStyle = "#000"; outline(g, 1); g.fill(); }
    // its thickness: the shape in layers, and two sides that close it when it's seen edge on
    const layers = []; for (let z = -THICK / 2 + 1; z < THICK / 2; z += 1.5) { const c = Object.assign(el("holo-edge", `${fill};transform:translateZ(${z}px)`, "canvas"), { width: W / 2, height: H / 2 }), g = c.getContext("2d"); g.scale(.5, .5); outline(g, 2); g.fillStyle = "#0a0912"; g.fill(); g.lineWidth = 4; g.lineJoin = "round"; g.strokeStyle = rank < 5 ? `rgb(${rgbOf(inks[0]).map(v => Math.round(v * 150)).join()})` : "#5f588c"; g.stroke(); layers.push(c); }
    for (const side of [0, 100]) layers.push(el("holo-side", `position:absolute;left:${side}%;top:${EDGE / H * 100}%;height:${(H - 2 * EDGE) / H * 100}%;width:${THICK}px;margin-left:${-THICK / 2}px;transform:rotateY(90deg);background:linear-gradient(90deg,#8f86c9,#4b4478 30% 70%,#8f86c9)`));
    const canvas = () => Object.assign(el("holo-face", fill, "canvas"), { width: W, height: H }); let face = canvas(), gl = light(face, [drawn(what, tint, mark), drawn(what, tint, mark, "dark", true)], tint, inks), flat = null, shown = null; if (!gl) { face = canvas(); flat = [false, true].map(b => drawn(what, tint, mark, "flat", b)[0]); }
    const hint = el("holo-hint", `position:absolute;left:0;right:0;bottom:1rem;margin:0;text-align:center;font:400 .75rem/1 ${CAPS};letter-spacing:.1em;color:#8583a3;pointer-events:none;transition:opacity .4s`, "p"); hint.textContent = "Drag or tap to turn it over";
    body.append(...layers, face); seat.append(glow, body); stage.append(seat, hint); stage.tabIndex = 0; stage.setAttribute("role", "button"); stage.setAttribute("aria-label", `The passport of ${what.item.title || "this item"}. Turn it over`); box.replaceChildren(stage);
    // each axis is a spring that starts from where it is, so it can be caught at any moment. Sideways it turns all the way round and comes to rest on a side (base)
    const calm = matchMedia("(prefers-reduced-motion: reduce)"), axis = () => ({ at: 0, v: 0, to: 0 }), X = axis(), Y = axis(), MOST = .5, HALF = Math.PI; let base = 0, grab = null, over = null, frame = 0, last = 0, stopped = false; const start = performance.now();
    const soft = v => Math.abs(v) <= MOST ? v : Math.sign(v) * (MOST + (Math.abs(v) - MOST) * .35 / (1 + (Math.abs(v) - MOST) * 2)), step = (s, dt, damp, resp) => { const w = 6.2832 / resp; s.v += (w * w * (s.to - s.at) - 2 * damp * w * s.v) * dt; s.at += s.v * dt; };
    function pose(t) {
      const back = Math.cos(X.at) < 0; body.style.transform = `rotateX(${-Y.at}rad) rotateY(${X.at}rad)`; glow.style.transform = `scaleX(${.25 + .75 * Math.abs(Math.cos(X.at))})`;
      if (back !== shown) { shown = back; face.style.transform = `${back ? "rotateY(180deg) " : ""}translateZ(${THICK / 2}px)`; if (flat) { const g = face.getContext("2d"); g.clearRect(0, 0, W, H); g.drawImage(flat[+back], 0, 0); } } gl?.draw(Math.sin(X.at) * (back ? -1 : 1), Y.at, t, !calm.matches, back);
    }
    function tick(now) {
      frame = 0; if (stopped || !stage.isConnected && now - start > 1000) return end(); const t = (now - start) / 1000, dt = Math.min(.12, (now - last) / 1000 || .016), steps = Math.ceil(dt / .012); last = now;
      if (!grab) { const idle = calm.matches ? 0 : 1, turning = Math.abs(X.at - base) > .8; X.to = base + (over ? over[0] : idle * (.2 * Math.sin(t * .66) + .07 * Math.sin(t * 1.07))); Y.to = over ? over[1] : idle * (.09 * Math.sin(t * .47 + 1) + .03); for (const s of [X, Y]) for (let k = 0; k < steps; k++) step(s, dt / steps, over && !turning || calm.matches ? 1 : .82, calm.matches ? .3 : over && !turning ? .45 : .9); }
      if (!calm.matches && document.hasFocus() || grab || over || Math.abs(X.v) + Math.abs(Y.v) + Math.abs(X.to - X.at) + Math.abs(Y.to - Y.at) > .002) ask(); else { X.at = X.to; Y.at = Y.to; X.v = Y.v = 0; } pose(t);
    }
    const ask = () => { if (!frame && !stopped && !document.hidden) frame = requestAnimationFrame(tick); }, wake = () => { last = performance.now(); ask(); };
    const turn = way => { base += way * HALF; hint.style.opacity = 0; if (calm.matches) { X.at = base; X.v = 0; } wake(); };
    stage.addEventListener("keydown", e => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); turn(1); } });
    stage.addEventListener("pointerdown", e => { if (e.button) return; stage.setPointerCapture(e.pointerId); stage.style.cursor = "grabbing"; grab = { x: e.clientX, y: e.clientY, X: X.at, Y: Y.at, t: e.timeStamp, since: e.timeStamp, far: 0 }; X.v = Y.v = 0; wake(); });
    stage.addEventListener("pointermove", e => {
      if (grab) { const nx = grab.X + (e.clientX - grab.x) / 150, ny = soft(grab.Y + (e.clientY - grab.y) / 260), dt = Math.max(.004, (e.timeStamp - grab.t) / 1000); X.v = X.v * .6 + (nx - X.at) / dt * .4; Y.v = Y.v * .6 + (ny - Y.at) / dt * .4; X.at = nx; Y.at = ny; grab.t = e.timeStamp; grab.far = Math.max(grab.far, Math.hypot(e.clientX - grab.x, e.clientY - grab.y)); }
      else if (e.pointerType === "mouse" && !calm.matches) { const r = stage.getBoundingClientRect(); over = [((e.clientX - r.left) / r.width - .5) * .7, ((e.clientY - r.top) / r.height - .5) * .5]; } wake();
    });
    // let go: it lands on the side its swing carries it to. A tap turns it over
    const drop = e => { if (!grab) return; const g = grab, held = e.timeStamp - g.t > 90; grab = null; stage.style.cursor = "grab"; X.v = held ? 0 : Math.max(-16, Math.min(16, X.v)); Y.v = held ? 0 : Math.max(-6, Math.min(6, Y.v)); if (e.type === "pointerup" && g.far < 6 && e.timeStamp - g.since < 400) return turn(e.clientX < stage.getBoundingClientRect().left + stage.clientWidth / 2 ? -1 : 1); const was = base; base = Math.round((X.at + X.v * .16) / HALF) * HALF; if (base !== was) hint.style.opacity = 0; if (calm.matches) X.v = Y.v = 0; wake(); };
    stage.addEventListener("pointerup", drop); stage.addEventListener("pointercancel", drop); stage.addEventListener("pointerleave", () => { over = null; wake(); });
    document.addEventListener("visibilitychange", wake); addEventListener("focus", wake); wake();
    function end() { if (stopped) return; stopped = true; cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", wake); removeEventListener("focus", wake); gl?.end(); gl = null; }
    return { gl: !!gl, still() { if (!gl) return framed(drawn(what, tint, mark, "flat")[0], tint); gl.draw(.16, .07, 0, false); return framed(face, tint); }, paper() { const c = Object.assign(document.createElement("canvas"), { width: 2 * W, height: H }), g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 2 * W, H); [false, true].forEach((b, k) => g.drawImage(drawn(what, tint, mark, "paper", b)[0], k * W, 0)); return c; }, stop: end };
  }
  return { badge };
})();
