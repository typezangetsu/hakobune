"use strict";
/* The passport as a boarding pass for the ark, that tilts under the pointer: the item over a sea made of the bars of the mark, the mark as a
   seal over the corner of its cover, and a stub to tear off. await Holo.badge(box, {tab, item, img, link}) puts one in a box:
   → { still() → a canvas with it seen straight on, stop() }. What is drawn where comes from two flat pictures: art (the colours) and foil
   (red: how much foil, green: the sea or plain, blue: raised). A shader lights them by the angle. Without WebGL 2 the art is shown as it is. */
const Holo = (() => {
  const W = 900, H = 1390, EDGE = 26, TEAR = 1064, NOTCH = 24, SEA = 800;
  const SHADE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D art, foil; uniform vec2 tilt; uniform float time, live; uniform vec3 tint;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// the colours of the mark, round and round
vec3 iris(float t) { t = fract(t) * 5.; vec3 c[6] = vec3[6](vec3(.24, .87, .83), vec3(.49, .69, 1.), vec3(.66, .59, 1.), vec3(1., .54, .85), vec3(1., .80, .55), vec3(.24, .87, .83)); int k = int(t); return mix(c[k], c[k + 1], smoothstep(0., 1., t - float(k))); }
// one row of bars: where a slow wave is above the water line. Returns how much of the pixel is bar, and which bar row it is
float bars(vec2 px, float row, float mid, float thick, float slide) {
  float a = .0105, b = .0231, p = row * .62 + slide, q = row * -1.13 - slide * 1.7, x = px.x;
  float level = mix(1.1, -.6, smoothstep(120., ${SEA}., px.y - 30. * sin(x * .007 + slide)));
  float f = sin(a * x + p) + .62 * sin(b * x + q) - level, g = abs(a * cos(a * x + p) + .62 * b * cos(b * x + q)) + .0025, inside = f / g;
  float d = length(vec2(max(thick - inside, 0.), px.y - mid)); return 1. - smoothstep(thick - .9, thick + .9, d);
}
void main() {
  vec2 size = vec2(${W}., ${H}.), px = uv * size, e = 1. / size; vec4 a = texture(art, uv), m = texture(foil, uv); if (a.a < .01) discard;
  float angle = dot(tilt, vec2(1.5, 1.2)), band = dot(px, vec2(.00062, .00034)) + angle;
  // the light: a soft beam that crosses the card as it turns
  float beam = dot(px / size - .5, vec2(.9, .45)) + dot(tilt, vec2(2.1, 1.5)), hot = exp(-beam * beam * 7.);
  float row = floor(px.y / 21.), mid = (row + .5) * 21., bar = bars(px, row, mid, 6., dot(tilt, vec2(2.4, .8)) + live * time * .05);
  float spark = pow(.5 + .5 * cos(6.2832 * (hash(vec2(row, 3.)) + angle * 2.2)), 4.), deep = smoothstep(60., ${SEA}., px.y);
  vec3 sea = iris(band + row * .006) * bar * (1. - smoothstep(${SEA - 60}., ${SEA + 30}., px.y)) * (.16 + .20 * deep + .75 * hot + .35 * spark * deep);
  // raised parts: their edges catch the light, by the slope of the mask around them
  vec2 slope = vec2(0.); for (int i = 1; i <= 3; i++) { float d = float(i) * 1.1; slope += vec2(texture(foil, uv + vec2(d, 0.) * e).b - texture(foil, uv - vec2(d, 0.) * e).b, texture(foil, uv + vec2(0., d) * e).b - texture(foil, uv - vec2(0., d) * e).b) / 3.; }
  float rake = -dot(slope, normalize(vec2(-.6, -.8) + tilt * 3.));
  vec3 metal = iris(band * 1.15) * (.80 + .30 * hot) + .22 * hot; metal += max(rake, 0.) * .55; metal *= 1. - .45 * max(-rake, 0.);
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
  // the strongest colour of the cover, for the light around the badge
  function tintOf(img) {
    if (!img) return [.36, .24, 1]; const c = Object.assign(document.createElement("canvas"), { width: 24, height: 24 }), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data, sum = [0, 0, 0]; let all = .001;
    for (let k = 0; k < d.length; k += 4) { const [r, b, l] = [d[k], d[k + 1], d[k + 2]], hi = Math.max(r, b, l), w = ((hi - Math.min(r, b, l)) / 255) ** 2; sum[0] += r * w; sum[1] += b * w; sum[2] += l * w; all += w; }
    const v = sum.map(x => x / all / 255), hi = Math.max(...v); return hi < .05 || all < 2 ? [.36, .24, 1] : v.map(x => x / hi);
  }
  function drawn({ tab, item, img, link }, tint, mark) {
    const [art, a] = sheet(), [foil, f] = sheet(), both = run => { run(a); run(f); }, L = 64, R = W - 64;
    const fit = (g, t, w) => { if (g.measureText(t).width <= w) return t; while (t && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trimEnd() + "…"; }, space = (g, v) => { if ("letterSpacing" in g) g.letterSpacing = v; };
    const shine = run => { a.fillStyle = a.strokeStyle = "#c9b8ff"; f.fillStyle = f.strokeStyle = "#f0f"; both(run); }, stamp = (x, y, side) => { if (!mark) return; for (const [g, c] of [[a, "#c9b8ff"], [f, "#f0f"]]) { const [t, k] = [Object.assign(document.createElement("canvas"), { width: side, height: side })].map(c => [c, c.getContext("2d")])[0]; k.imageSmoothingQuality = "high"; k.drawImage(mark, 0, 0, side, side); k.globalCompositeOperation = "source-in"; k.fillStyle = c; k.fillRect(0, 0, side, side); g.drawImage(t, x, y); } };
    f.fillStyle = "#000"; f.fillRect(0, 0, W, H); a.fillStyle = "#0a0912"; round(a, 0, 0, W, H, EDGE); a.fill();
    // the sea, from under the name to above the title
    f.fillStyle = "#ff0"; f.fillRect(6, 126, W - 12, SEA - 80);
    shine(g => { g.lineWidth = 3; round(g, 2.5, 2.5, W - 5, H - 5, EDGE - 2); g.stroke(); });
    shine(g => { g.font = `400 48px ${HEAD}`; g.textBaseline = "middle"; g.fillText("HAKOBUNE", L, 70); g.textBaseline = "alphabetic"; });
    a.textAlign = "right"; a.fillStyle = "#b9b8d0"; a.font = `400 27px ${CAPS}`; space(a, "4px"); a.fillText("ITEM PASSPORT", R + 4, 79); space(a, "0px"); a.textAlign = "left";
    // the cover, with lit corners, and the seal over its lower corner
    const most = [600, 600], cy = 462; let w = 420, h = 560; if (img) { const s = Math.min(most[0] / img.naturalWidth, most[1] / img.naturalHeight); w = img.naturalWidth * s; h = img.naturalHeight * s; } const x = (W - w) / 2, y = cy - h / 2;
    if (img || !mark) { a.save(); a.shadowColor = "rgba(0,0,0,.85)"; a.shadowBlur = 46; a.shadowOffsetY = 14; a.fillStyle = "#0a0912"; a.fillRect(x, y, w, h); a.restore(); f.fillStyle = "#000"; f.fillRect(x - 12, y - 12, w + 24, h + 24); a.fillStyle = "#0a0912"; a.fillRect(x - 12, y - 12, w + 24, h + 24); }
    if (img) { a.imageSmoothingQuality = "high"; a.drawImage(img, x, y, w, h); f.fillStyle = "#0f0"; f.fillRect(x, y, w, h);
      shine(g => { g.lineWidth = 4; const o = 14, n = 46; for (const [px, py, sx, sy] of [[x - o, y - o, 1, 1], [x + w + o, y - o, -1, 1], [x - o, y + h + o, 1, -1], [x + w + o, y + h + o, -1, -1]]) { g.beginPath(); g.moveTo(px + n * sx, py); g.lineTo(px, py); g.lineTo(px, py + n * sy); g.stroke(); } });
      const side = 176, sx = Math.min(x + w - side * .62, W - side - 26), sy = y + h - side * .74; a.fillStyle = "#0a0912"; f.fillStyle = "#000"; both(g => { round(g, sx, sy, side, side, 34); g.fill(); }); shine(g => { g.lineWidth = 3; round(g, sx + 1.5, sy + 1.5, side - 3, side - 3, 33); g.stroke(); }); stamp(sx + 4, sy + 4, side - 8);
    } else if (mark) { a.fillStyle = "#0a0912"; f.fillStyle = "#000"; both(g => { round(g, W / 2 - 250, cy - 250, 500, 500, 90); g.fill(); }); shine(g => { g.lineWidth = 3; round(g, W / 2 - 248.5, cy - 248.5, 497, 497, 89); g.stroke(); }); stamp(W / 2 - 230, cy - 230, 460); }
    // the title: one or two lines, as large as they fit
    const title = String(item.title || "Untitled"), wide = R - L; let lines = [title], size = 82; const set = g => { g.font = `400 ${size}px ${CAPS}`; }, width = t => { set(a); return a.measureText(t).width; };
    while (size > 60 && width(title) > wide) size -= 2;
    if (width(title) > wide) { const words = title.split(/\s+/), cut = k => [words.slice(0, k).join(" "), words.slice(k).join(" ")]; size = 62; if (words.length > 1) { let best = 1; for (let k = 1; k < words.length; k++) if (Math.max(...cut(k).map(width)) < Math.max(...cut(best).map(width))) best = k; lines = cut(best); } while (size > 44 && Math.max(...lines.map(width)) > wide) size -= 2; }
    const sub = [item.platform || item.manufacturer || item.author || item.artist || item.director || item.format, item.year].filter(Boolean).join("  ·  "); let base = TEAR - 48; if (sub) { a.font = `400 31px ${MONO}`; a.fillStyle = "#b9b8d0"; a.fillText(fit(a, sub, wide), L, base); base -= 58; }
    for (const l of lines.reverse()) { shine(g => { set(g); g.fillText(fit(g, l, wide), L, base); }); base -= size * 1.04; }
    // the tear: holes along the line, a notch at both ends
    a.globalCompositeOperation = "destination-out"; for (const nx of [0, W]) { a.beginPath(); a.arc(nx, TEAR, NOTCH, 0, 7); a.fill(); } for (let k = NOTCH + 22; k < W - NOTCH - 14; k += 24) { a.beginPath(); a.arc(k, TEAR, 3.6, 0, 7); a.fill(); } a.globalCompositeOperation = "source-over"; a.fillStyle = "#3b3856"; for (let k = NOTCH + 30; k < W - NOTCH - 24; k += 24) a.fillRect(k, TEAR - 1.5, 8, 3);
    a.save(); round(a, 0, 0, W, H, EDGE); a.clip(); f.save(); round(f, 0, 0, W, H, EDGE); f.clip(); shine(g => { g.lineWidth = 3; for (const nx of [0, W]) { g.beginPath(); g.arc(nx, TEAR, NOTCH + 1.5, 0, 7); g.stroke(); } }); a.restore(); f.restore();
    // the stub: what a buyer or an insurer asks, and the code
    const middle = (TEAR + H) / 2; let edge = R;
    if (link) { const qr = qrcode(0, "M"); qr.addData(link); qr.make(); const n = qr.getModuleCount(), cell = Math.max(4, Math.floor(262 / (n + 8))), side = cell * (n + 8), qx = R - side, qy = Math.round(middle - side / 2); f.fillStyle = "#000"; f.fillRect(qx, qy, side, side); a.fillStyle = "#f4f3fb"; a.fillRect(qx, qy, side, side); a.fillStyle = "#06050c"; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) a.fillRect(qx + (k + 4) * cell, qy + (r + 4) * cell, cell, cell); edge = qx - 36; }
    const parts = Passport.included(tab, item), rows = [...parts.length ? [["Included", parts.filter(p => p.state).map(p => p.name).join(", ") || "Nothing"], ["Missing", parts.filter(p => !p.state).map(p => p.name).join(", ")]] : [["Complete", item.completeness]], ["Condition", item.condition], ["Region", item.region], ["Edition", item.edition], ["Format", item.format]].filter(r => r[1]).slice(0, 5), gap = 50; let at = middle - (rows.length - 1) * gap / 2 + 9;
    for (const [l, t] of rows) { a.font = `400 25px ${CAPS}`; space(a, "2.5px"); a.fillStyle = "#8583a3"; a.fillText(l.toUpperCase(), L, at); space(a, "0px"); a.font = `400 27px ${MONO}`; a.fillStyle = "#eceafa"; a.fillText(fit(a, String(t), edge - L - 186), L + 186, at); at += gap; }
    return [art, foil];
  }
  function light(canvas, art, foil, tint) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: false }); if (!gl) return null;
    const pro = gl.createProgram(); for (const [kind, text] of [[gl.VERTEX_SHADER, FLAT], [gl.FRAGMENT_SHADER, SHADE]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } gl.attachShader(pro, s); }
    gl.linkProgram(pro); if (!gl.getProgramParameter(pro, gl.LINK_STATUS)) return null; gl.useProgram(pro);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const p = gl.getAttribLocation(pro, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    [art, foil].forEach((c, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); });
    const U = n => gl.getUniformLocation(pro, n); gl.uniform1i(U("art"), 0); gl.uniform1i(U("foil"), 1); gl.uniform3fv(U("tint"), tint); const uT = U("tilt"), uS = U("time"), uL = U("live");
    return { draw(x, y, t, live) { if (gl.isContextLost()) return; gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(uT, x, y); gl.uniform1f(uS, t); gl.uniform1f(uL, live ? 1 : 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }, end() { gl.getExtension("WEBGL_lose_context")?.loseContext(); } };
  }
  // seen flat, on a dark ground with its light around it
  function framed(card, tint) { const pad = 110, c = Object.assign(document.createElement("canvas"), { width: W + 2 * pad, height: H + 2 * pad }), g = c.getContext("2d"), rgb = tint.map(v => Math.round(v * 150)); g.fillStyle = "#08070f"; g.fillRect(0, 0, c.width, c.height); g.save(); g.shadowColor = `rgb(${rgb.join()})`; g.shadowBlur = 80; g.fillStyle = "#08070f"; round(g, pad + 4, pad + 4, W - 8, H - 8, EDGE); g.fill(); g.restore(); g.drawImage(card, pad, pad, W, H); return c; }
  async function badge(box, what) {
    const mark = await ready(), tint = tintOf(what.img), [art, foil] = drawn(what, tint, mark), el = (cls, css, tag = "div") => { const e = document.createElement(tag); e.className = cls; e.style.cssText = css; return e; }, rgb = tint.map(v => Math.round(v * 255)).join();
    const stage = el("holo", "position:relative;display:grid;place-items:center;perspective:1100px;padding:2.25rem 1rem 3rem;overflow:hidden;background:radial-gradient(60% 55% at 50% 48%, rgba(" + rgb + ",.20), transparent 75%), #08070f;touch-action:pan-y;user-select:none;-webkit-user-select:none;cursor:grab"), body = el("holo-body", `position:relative;height:min(35rem,64vh,128vw);aspect-ratio:${W}/${H};transform-style:preserve-3d;will-change:transform`);
    const shadow = el("holo-shadow", "position:absolute;inset:4% 3% -3%;border-radius:2rem;background:#000;opacity:.7;filter:blur(26px);transform:translateZ(-60px)"), glow = el("holo-glow", `position:absolute;inset:0;border-radius:${EDGE / W * 100}% / ${EDGE / H * 100}%;box-shadow:0 0 3.5rem rgba(${rgb},.32);transform:translateZ(-9px)`);
    const hole = side => `radial-gradient(circle at ${side} ${TEAR / H * 100}%, transparent ${NOTCH / H * 64}vh, #000 0)`, notched = `-webkit-mask:${hole("0")}, ${hole("100%")};-webkit-mask-composite:source-in;mask:${hole("0")}, ${hole("100%")};mask-composite:intersect;`;
    const edges = [-8, -6, -4, -2].map(z => el("holo-edge", `position:absolute;inset:0;border-radius:${EDGE / W * 100}% / ${EDGE / H * 100}%;border:2px solid ${z < -6 ? "#332f4d" : "#6f68a0"};${notched}transform:translateZ(${z}px)`));
    const face = el("holo-face", "position:absolute;inset:0;width:100%;height:100%;display:block", "canvas"); Object.assign(face, { width: W, height: H }); let gl = light(face, art, foil, tint);
    if (!gl) { const again = Object.assign(el("holo-face", face.style.cssText, "canvas"), { width: W, height: H }); again.getContext("2d").drawImage(art, 0, 0); body.append(shadow, glow, ...edges, again); } else body.append(shadow, glow, ...edges, face);
    stage.append(body); stage.setAttribute("role", "img"); stage.setAttribute("aria-label", `The passport of ${what.item.title || "this item"}`); box.replaceChildren(stage);
    // each axis is a spring that starts from where it is, so it can be caught at any moment
    const calm = matchMedia("(prefers-reduced-motion: reduce)"), axis = () => ({ at: 0, v: 0, to: 0 }), X = axis(), Y = axis(), MOST = .5; let grab = null, over = null, frame = 0, last = 0, stopped = false; const start = performance.now();
    const soft = v => Math.abs(v) <= MOST ? v : Math.sign(v) * (MOST + (Math.abs(v) - MOST) * .35 / (1 + (Math.abs(v) - MOST) * 2)), step = (s, dt, damp, resp) => { const w = 6.2832 / resp; s.v += (w * w * (s.to - s.at) - 2 * damp * w * s.v) * dt; s.at += s.v * dt; };
    function tick(now) {
      frame = 0; if (stopped || !stage.isConnected && now - start > 1000) return end(); const t = (now - start) / 1000, dt = Math.min(.12, (now - last) / 1000 || .016), steps = Math.ceil(dt / .012); last = now;
      if (!grab) { const idle = calm.matches ? 0 : 1; X.to = over ? over[0] : idle * (.2 * Math.sin(t * .66) + .07 * Math.sin(t * 1.07)); Y.to = over ? over[1] : idle * (.09 * Math.sin(t * .47 + 1) + .03); for (const s of [X, Y]) for (let k = 0; k < steps; k++) step(s, dt / steps, over || calm.matches ? 1 : .82, calm.matches ? .3 : over ? .45 : .9); }
      body.style.transform = `rotateY(${X.at}rad) rotateX(${-Y.at}rad)`; shadow.style.transform = `translate3d(${-X.at * 50}px, ${Y.at * 40 + 10}px, -60px)`; gl?.draw(X.at, Y.at, t, !calm.matches);
      if (!calm.matches || grab || Math.abs(X.v) + Math.abs(Y.v) + Math.abs(X.to - X.at) + Math.abs(Y.to - Y.at) > .002) ask(); else { X.at = X.to; Y.at = Y.to; X.v = Y.v = 0; body.style.transform = `rotateY(${X.at}rad) rotateX(${-Y.at}rad)`; }
    }
    const ask = () => { if (!frame && !stopped && !document.hidden) frame = requestAnimationFrame(tick); }, wake = () => { last = performance.now(); ask(); };
    stage.addEventListener("pointerdown", e => { if (e.button) return; stage.setPointerCapture(e.pointerId); stage.style.cursor = "grabbing"; grab = { x: e.clientX, y: e.clientY, X: X.at, Y: Y.at, t: e.timeStamp }; X.v = Y.v = 0; wake(); });
    stage.addEventListener("pointermove", e => {
      if (grab) { const nx = soft(grab.X + (e.clientX - grab.x) / 260), ny = soft(grab.Y + (e.clientY - grab.y) / 260), dt = Math.max(.004, (e.timeStamp - grab.t) / 1000); X.v = X.v * .6 + (nx - X.at) / dt * .4; Y.v = Y.v * .6 + (ny - Y.at) / dt * .4; X.at = nx; Y.at = ny; grab.t = e.timeStamp; }
      else if (e.pointerType === "mouse" && !calm.matches) { const r = stage.getBoundingClientRect(); over = [((e.clientX - r.left) / r.width - .5) * .7, ((e.clientY - r.top) / r.height - .5) * .5]; } wake();
    });
    const drop = () => { if (!grab) return; grab = null; stage.style.cursor = "grab"; X.v = Math.max(-6, Math.min(6, X.v)); Y.v = Math.max(-6, Math.min(6, Y.v)); if (calm.matches) X.v = Y.v = 0; wake(); }; stage.addEventListener("pointerup", drop); stage.addEventListener("pointercancel", drop); stage.addEventListener("pointerleave", () => { over = null; wake(); });
    document.addEventListener("visibilitychange", wake); wake();
    function end() { if (stopped) return; stopped = true; cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", wake); gl?.end(); gl = null; }
    return { gl: !!gl, still() { if (!gl) return framed(art, tint); gl.draw(.16, .07, 0, false); return framed(face, tint); }, stop: end };
  }
  return { badge };
})();
