{
const $ = id => document.getElementById(id);
const canvas = $("stage"), root = document.documentElement;
const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

function sorry(text) { const s = $("sorry"), b = document.createElement("button"); s.textContent = text; b.textContent = "Reload"; b.onclick = () => location.reload(); s.append(b); s.style.display = "grid"; $("ui").style.display = "none"; }

// ---------- springs, the same ones as in Serenity Kit ----------
const springs = new Set();
class Spring {
  constructor(x, [z, k]) { this.x = this.goal = x; this.v = 0; this.z = z; this.k = k; springs.add(this); }
  step(dt) {
    if (still.matches) { this.x = this.goal; this.v = 0; return; }
    if (this.x === this.goal && !this.v) return;
    for (let n = Math.ceil(dt / .004), h = dt / n; n--;) { this.v += (-this.k * (this.x - this.goal) - 2 * this.z * Math.sqrt(this.k) * this.v) * h; this.x += this.v * h; }
    if (Math.abs(this.x - this.goal) < .0004 && Math.abs(this.v) < .004) { this.x = this.goal; this.v = 0; }
  }
  jump(x) { this.x = this.goal = x; this.v = 0; }
}
const M = { follow: [.82, 380], pop: [.62, 520], drip: [.70, 330], front: [.72, 900], back: [.78, 260], calm: [.90, 200], glide: [1, 400] };

// ---------- colours ----------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
function table(scene) {
  const n = 1024, raw = new Float32Array(n * 3), r = Math.round(n * scene.smooth * 3), w = [], out = new Uint8Array(n * 4);
  const stops = scene.stops.map(([p, c]) => [p, rgb(c)]);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); let j = 1; while (j < stops.length - 1 && stops[j][0] < t) j++;
    const [a, ca] = stops[j - 1], [b, cb] = stops[j];
    for (let c = 0; c < 3; c++) raw[i * 3 + c] = mix(ca[c], cb[c], clamp((t - a) / (b - a), 0, 1));
  }
  let sum = 0; for (let k = -r; k <= r; k++) { const g = Math.exp(-.5 * (k / (n * scene.smooth)) ** 2); w.push(g); sum += g; }
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) {
    let s = 0; for (let k = -r; k <= r; k++) s += w[k + r] * raw[(scene.cyclic ? (i + k + n) % n : clamp(i + k, 0, n - 1)) * 3 + c];
    out[i * 4 + c] = Math.round(s / sum * 255);
  } out[i * 4 + 3] = 255; }
  return out;
}
function turned(hex, h) {     // the same hue turn as in the shader
  const c = rgb(hex).map(x => x ** 2.2), dot = (r, v) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
  const l = [[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]].map(r => Math.cbrt(dot(r, c)));
  let [L, a, b] = [[.2104542553,.7936177850,-.0040720468],[1.9779984951,-2.4285922050,.4505937099],[.0259040371,.7827717662,-.8086757660]].map(r => dot(r, l));
  [a, b] = [a * Math.cos(h) - b * Math.sin(h), a * Math.sin(h) + b * Math.cos(h)];
  const k = [L + .3963377774 * a + .2158037573 * b, L - .1055613458 * a - .0638541728 * b, L - .0894841775 * a - 1.2914855480 * b].map(x => x ** 3);
  return [[4.0767416621,-3.3077115913,.2309699292],[-1.2684380046,2.6097574011,-.3413193965],[-.0041960863,-.7034186147,1.7076147010]].map(r => clamp(dot(r, k), 0, 1) ** (1 / 2.2));
}
const css = c => `rgb(${c.map(x => Math.round(x * 255)).join(" ")})`;

// ---------- state ----------
const PARAMS = [
  { id: "flow", name: "Flow", min: 0, max: 100, start: 40, show: v => v + "%" },
  { id: "liquid", name: "Stir", min: 0, max: 100, start: 50, show: v => v + "%" },
  { id: "hue", name: "Colour", min: -180, max: 180, start: 0, show: v => v + "°" },
  { id: "zoom", name: "Zoom", min: 60, max: 260, start: 100, show: v => v + "%" },
  { id: "grain", name: "Grain", min: 0, max: 200, start: 100, show: v => v + "%" },
];
const SIZES = [
  { id: "4k", name: "4K", w: 3840, h: 2160 }, { id: "2k", name: "2K", w: 2560, h: 1440 },
  { id: "hd", name: "Full HD", w: 1920, h: 1080 }, { id: "phone", name: "Phone", say: "for phone", w: 1440, h: 3120 },
];
const st = { scene: 0, size: LITE ? 3 : 0, kind: "picture", fps: 60, every: false, aa: !LITE, paused: false, seeds: SCENES.map(() => 0), mouse: true, met: false };
const FIRST = SCENES.length, ROOM = BEADS - FIRST;      // the presets come first, then up to ROOM made wallpapers
for (const p of PARAMS) st[p.id] = p.start;
const soft = {}; for (const p of PARAMS) soft[p.id] = new Spring(p.start, M.calm);
if (still.matches) st.flow = 0;

function chance(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function numbers(s, seed) {   // seed 0 is the wallpaper as it was first drawn
  const first = ORIGINALS[s.id], i = s.made ? 77 : SCENES.indexOf(s), W = new Float32Array(84), R = new Float32Array(208);
  if (!seed && first) { W.set(first.w); R.set(first.d); return { W, R }; }
  const q = chance(seed * 7919 + i * 131 + 5), r = (a, b) => a + (b - a) * q();
  s.noise.forEach((f, n) => { for (let k = 0; k < 7; k++) { const a = r(0, 6.2832), g = f * r(.5, 1.3); W.set([g * Math.cos(a), g * Math.sin(a), r(0, 6.2832)], (n * 7 + k) * 3); } });
  if (s.data) R.set(s.data(r).slice(0, 208));
  if (s.made) amounts(R, s.made);
  return { W, R };
}

if (!gl) sorry("This page draws with WebGL 2, which isn't available right now. Restart the browser or turn on hardware acceleration, then reload.");
else start();

function start() {
// ---------- graphics card ----------
const waits = gl.getExtension("KHR_parallel_shader_compile");
const halves = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
gl.bindVertexArray(gl.createVertexArray());
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
function begin(frag) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vertexOf(frag)], [gl.FRAGMENT_SHADER, frag]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); }
  gl.linkProgram(p); return p;
}
function done(p) {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const e = gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(p); console.error(e); return null; }
  const at = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; at[n.replace("[0]", "")] = gl.getUniformLocation(p, n); }
  return { p, at };
}
const make = f => done(begin(HEADLESS(f))), HEADLESS = f => f;
const field = make(FIELD), mixer = make(MIX), blur = make(BLUR), glass = make(GLASS), finish = make(FINISH);
if (!field || !mixer || !blur || !glass || !finish) return sorry("Your graphics driver refused to build this page's effects. Updating the driver or the browser usually fixes it.");

function target(w, h, kind = "byte", mips = false) {
  const t = { w: 0, h: 0, tex: gl.createTexture(), fb: gl.createFramebuffer(), size(w, h) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (kind === "half") gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  } }; t.size(w, h); return t;
}
const use = q => { gl.useProgram(q.p); return q.at; };
const tex = (loc, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };
const draw = (t, x = 0, y = 0, w = t ? t.w : canvas.width, h = t ? t.h : canvas.height) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(x, y, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };

let water = [target(192, 108, halves ? "half" : "byte"), target(192, 108, halves ? "half" : "byte")];
const sceneA = target(16, 16, "byte", true), smooth = target(16, 16, "byte", true), sceneB = target(16, 16, "byte"), both = target(16, 16, "byte", true);
const fog = [target(320, 180), target(320, 180)], atlas = target(1280, 960);

// ---------- wallpapers get built one after the other, so the first is there at once ----------
const programs = new Map();     // made wallpapers with the same shape, bend and finish share one
function program(s) {
  const key = s.key || s.id; let p = programs.get(key); if (!p) programs.set(key, p = { key, glsl: s.glsl, prog: null, wait: null, bad: false });
  if (programs.size > 90) for (const [k, o] of programs) if (o.prog && o !== p && k.includes(".") && !works.some(w => w.p === o)) { gl.deleteProgram(o.prog.p); programs.delete(k); break; }
  return p;
}
function colours(t, s) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1024, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, table(s)); }
function work(s, seed, T = 0) {
  const t = gl.createTexture(); colours(t, s);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { lut: t, nums: numbers(s, seed), p: program(s), scale: 0, T };
}
const works = []; SCENES.forEach((s, i) => works.push(work(s, st.seeds[i])));
function build(w) { if (w.prog || w.wait || w.bad) return; w.wait = begin(COMMON + w.glsl + MAIN); }
function built(w, force) {
  if (w.prog) return true; if (!w.wait) return false;
  if (!force && waits && !gl.getProgramParameter(w.wait, waits.COMPLETION_STATUS_KHR)) return false;
  w.prog = done(w.wait); w.wait = null; w.bad = !w.prog;
  return !!w.prog;
}
const clock = () => { const d = new Date(); return (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400; };      // how much of the day is over, for wallpapers that follow it
function paint(i, to, o = {}) {
  const w = o.as?.w || works[i], a = use(w.p.prog), s = o.as?.s || SCENES[i], asp = o.asp || W / H, z = soft.zoom.x / 100;
  tex(a.F, 0, o.bead ? blank.tex : water[0].tex); tex(a.L, 1, w.lut); tex(a.P, 3, o.once?.tex || blank.tex); gl.uniform1f(a.aa, o.once ? o.looks || 5 : 0);
  gl.uniform1f(a.T, w.T); gl.uniform1f(a.day, clock()); gl.uniform1f(a.asp, asp); gl.uniform1f(a.zoom, o.bead ? 1 : z); gl.uniform1f(a.hue, soft.hue.x * Math.PI / 180);
  gl.uniform1f(a.twist, o.twist || 0); gl.uniform1f(a.liquid, halves ? soft.liquid.x / 50 * mouse.x : 0); gl.uniform1f(a.flip, o.flip ? 1 : 0); gl.uniform1f(a.px, 2 / (o.tall || to.h) / z);
  gl.uniform2f(a.M, o.bead ? 0 : lean[0].x, o.bead ? 0 : lean[1].x); gl.uniform2f(a.org, trip.org[0], trip.org[1]);
  if (o.bead) gl.uniform4f(a.hand, 0, 0, 0, 0); else gl.uniform4f(a.hand, (hand[0].x / W * 2 - 1) * asp / z + lean[0].x * .03, (hand[1].x / H * 2 - 1) / z + lean[1].x * .03, hand[2].x, hand[3].x);
  const k = o.bead ? 1 : clamp((1.25 - asp) / .7, 0, 1); gl.uniform2f(a.at, s.at[0] * k, s.at[1] * k);
  gl.uniform4fv(a.tile, o.tile || [0, 0, 1, 1]); gl.uniform3fv(a.W, w.nums.W); gl.uniform4fv(a.R, w.nums.R); gl.uniform4fv(a.rip, o.bead ? calm : rips);
  o.at ? draw(to, ...o.at) : draw(to);
}
const mouse = new Spring(1, M.calm);     // 0 while the picture ignores the pointer
const blank = target(2, 2, halves ? "half" : "byte"), calm = new Float32Array(16), rips = new Float32Array(16);
gl.bindFramebuffer(gl.FRAMEBUFFER, blank.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
for (const t of water) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clear(gl.COLOR_BUFFER_BIT); }

// ---------- size of things ----------
let W = innerWidth, H = innerHeight, dpr = 1;
function measure() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, LITE ? 2.5 : 2);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const long = 320; W > H ? fog.forEach(f => f.size(long, Math.max(8, Math.round(long * H / W)))) : fog.forEach(f => f.size(Math.max(8, Math.round(long * W / H)), long));
  for (const p of panels) p.place(); sliders.forEach(s => s.fit());
}
// The picture is drawn at up to 2K and gets smaller only where the graphics card can't keep up.
const top = () => Math.min(2560 / Math.max(W, H), dpr * 1.34);
let slow = 0, fine = 0, lid = 9, lidUntil = 0;
// On a phone the picture stays sharp: it is drawn less often before it gets much smaller. Each step is a size and how many frames one picture lasts.
const STEPS = [[1, 1], [.82, 1], [.82, 2], [.68, 2], [.6, 3]], least = () => Math.min(dpr, 1.5);
const load = { step: 1, from: 1, was: 0, sum: 0, n: 0, good: 0, limit: 21, wait: 5000, until: 0, left: 0, owed: 0 };
function ease(ms, now) {
  if (ms > 200 || busy || trip.v.x < 1 || now < 1500) { load.sum = load.n = 0; return; }
  load.sum += ms; if (++load.n < 30) return; const mean = load.sum / 30, l = load; l.sum = l.n = 0;
  if (mean > l.limit) {
    l.good = 0; if (!l.was) { l.was = mean; l.from = l.step; }
    if (l.step - l.from >= 2 && mean > l.was * .92) { l.step = l.from; l.limit = l.was * 1.25; l.was = 0; }      // drawing less didn't help: the phone itself holds the frame rate down, to save power
    else if (l.step < STEPS.length - 1) { l.step++; l.until = now + l.wait; l.wait = Math.min(l.wait * 2, 60000); }
  } else { l.was = 0; if (now > l.until && l.step && ++l.good > 5) { l.good = 0; l.step--; } }
}
const sharp = () => LITE ? Math.max(least(), dpr * STEPS[load.step][0]) : works[st.scene].scale || 1;
function pace(ms, now) {
  if (LITE) return ease(ms, now); const w = works[st.scene]; if (!w.scale) w.scale = Math.min(top(), 1920 / Math.max(W, H), dpr);
  if (ms > 200 || busy || trip.v.x < 1) return;
  if (ms > 21) { fine = 0; if (++slow > 10) { slow = 0; if (st.aa && w.looks !== 3) { w.looks = 3; w.rest = now + 30000; return; } lid = w.scale * .97; lidUntil = now + 12000; w.scale = Math.max(.5, w.scale * .84); } }
  else { slow = Math.max(0, slow - .25); if (++fine > 80) { fine = 0; if (now > lidUntil) lid = 9; if (w.looks === 3 && now > w.rest && w.scale >= top() * .99) w.looks = 5; w.scale = Math.min(top(), lid, w.scale * 1.1); } }
}

// ---------- pointer ----------
let touchedAt = 0; for (const n of ["pointerdown", "pointermove", "pointerup", "scroll", "wheel", "keydown", "click", "resize"]) addEventListener(n, () => { touchedAt = performance.now(); }, { capture: true, passive: true });
const ptr = { x: W / 2, y: H / 2, px: W / 2, py: H / 2, on: false, over: false, down: false, last: -9e9 };
const lean = [new Spring(0, M.calm), new Spring(0, M.calm)];
const hand = [new Spring(W / 2, M.calm), new Spring(H / 2, M.calm), new Spring(0, M.calm), new Spring(0, M.pop)];      // where a wallpaper feels the pointer, how much, and how far it is pressed
const head = [new Spring(W / 2, M.front), new Spring(H / 2, M.front)], tail = [new Spring(W / 2, M.back), new Spring(H / 2, M.back)], ball = new Spring(0, M.pop);
const toP = (x, y) => [(x / W * 2 - 1) * W / H, y / H * 2 - 1];
let ring = 0; const side = x => x / W * 2 - 1;      // where a sound comes from
function ripple(x, y, k = 1) { const [a, b] = toP(x, y); rips.set([a, b, 0, still.matches ? 0 : k], ring * 4); ring = (ring + 1) % 4; }
addEventListener("pointermove", e => {
  if (!ptr.on) { for (const [s, v] of [[head[0], e.clientX], [head[1], e.clientY], [tail[0], e.clientX], [tail[1], e.clientY]]) s.jump(v); ptr.px = e.clientX; ptr.py = e.clientY; }
  ptr.on = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.last = performance.now(); ptr.over = e.target === canvas || ptr.down;
}, { passive: true });
canvas.addEventListener("pointerdown", e => {
  canvas.setPointerCapture(e.pointerId); ptr.down = ptr.on = ptr.over = true; ptr.x = ptr.px = e.clientX; ptr.y = ptr.py = e.clientY; ptr.last = performance.now();
  if (e.pointerType !== "mouse") for (const [s, v] of [[head[0], e.clientX], [head[1], e.clientY], [tail[0], e.clientX], [tail[1], e.clientY]]) s.jump(v);
  if (panels.some(p => p.open)) close(); ripple(e.clientX, e.clientY); if (!LITE) ball.v += 260; sfx.play("splash", side(e.clientX));
});
for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, e => { ptr.down = false; if (e.pointerType !== "mouse") ptr.on = false; });
root.addEventListener("pointerleave", () => { ptr.on = false; });
canvas.addEventListener("dblclick", () => LIVE || hide(!hidden));

const ghost = { x: 0, y: 0 };
function stir(dt, now) {
  const asp = W / H; let a = toP(ptr.px, ptr.py), b = toP(ptr.x, ptr.y), force = ptr.down ? 1.15 : .62, size = ptr.down ? .30 : .22;
  if (now - ptr.last > 2600 && !still.matches && !st.paused && !SCENES[st.scene].solid) {        // nobody there: something swims by itself, unless that would bend a hard shape
    const t = now / 1000, x = Math.sin(t * .37) * .8 * asp, y = Math.sin(t * .53 + 1) * .7; a = [ghost.x, ghost.y]; b = [x, y]; ghost.x = x; ghost.y = y; force = 1; size = .34;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > .2) a = b;
  } else { ghost.x = b[0]; ghost.y = b[1]; }
  ptr.px = ptr.x; ptr.py = ptr.y; if (!st.mouse) force = 0;
  const q = use(field), t = water[0]; tex(q.F, 0, t.tex); gl.uniform2f(q.cell, 1 / t.w, 1 / t.h); gl.uniform2f(q.a, ...a); gl.uniform2f(q.b, ...b);
  gl.uniform2f(q.push, clamp((b[0] - a[0]) * force, -.16, .16), clamp((b[1] - a[1]) * force, -.16, .16)); gl.uniform1f(q.asp, asp); gl.uniform1f(q.keep, Math.pow(.18, dt)); gl.uniform1f(q.size, size);
  draw(water[1]); water.reverse();
}

// ---------- glass: every button and panel is one part of the same liquid ----------
const presses = new Map();
class Part { constructor(el, o = {}) { this.el = el; this.o = o; this.press = new Spring(1, M.pop); presses.set(el, this.press); } }
const parts = [new Part($("dock"), { still: true }), new Part($("pause")), new Part($("mix")), new Part($("plus")), new Part($("tuneOpen")), new Part($("save"), { tint: 1 }), new Part($("sizeOpen"))], star = new Part($("star"));
for (const p of [...parts, star]) if (!p.o.still) {
  p.el.addEventListener("pointerdown", () => { p.press.goal = .93; });
  for (const n of ["pointerup", "pointerleave", "pointercancel"]) p.el.addEventListener(n, () => { p.press.goal = p.el.matches(":hover") && n === "pointerup" ? 1.05 : 1; });
  p.el.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") p.press.goal = 1.05; });
}
class Panel {                 // pulled out of the button that opens it, like a drop
  constructor(el, from, corner = 32) { this.el = el; this.from = from; this.corner = corner; this.v = new Spring(0, M.drip); this.tall = new Spring(0, M.drip); this.open = false; this.box = [0, 0, 0, 0]; }
  place() {
    const low = $("low").getBoundingClientRect(), f = this.from.getBoundingClientRect(), w = this.el.offsetWidth, h = this.el.offsetHeight;
    const x = clamp(f.left + f.width / 2 - w / 2, low.left, low.right - w); this.el.style.right = "auto"; this.el.style.left = x - low.left + "px"; this.el.style.bottom = low.bottom - f.top + 14 + "px";
    this.box = [x + w / 2, f.top - 14 - h / 2, w / 2, h / 2]; this.v.x > .3 && this.open ? this.tall.goal = h : this.tall.jump(h);
    const t = $("name").querySelector("h1").getBoundingClientRect(), last = $("name").querySelector("h1").lastElementChild, g = $("star").getBoundingClientRect(); this.nears = x + w > g.left - 14 && x < g.right + 14 && f.top - 28 - h < g.bottom; this.covers = !!last && x < Math.max(last.getBoundingClientRect().right, t.left + 300) && f.top - 14 - h < t.bottom;
  }
  set(open) { if (open === this.open) return; if (open) this.place(); this.open = open; this.v.goal = open ? 1 : 0; this.el.classList.toggle("open", open); this.from.setAttribute("aria-expanded", open); this.el.inert = !open; }
  part() {
    const v = this.v.x; if (v < .004 && !this.open) { this.el.style.visibility = "hidden"; return null; }
    const f = this.from.getBoundingClientRect(), s = [f.left + f.width / 2, f.top + f.height / 2, f.width / 2, f.height / 2], B = this.box, h = this.tall.x, b = [B[0], B[1] + B[3] - h / 2, B[2], h / 2];
    const go = clamp(v * 1.25, 0, 1.2), grow = clamp(v * 1.15 - .1, 0, 1.06);
    const r = [mix(s[0], b[0], go), mix(s[1], b[1], Math.min(go, 1.04)), mix(s[2] * .8, b[2], grow), mix(s[3] * .8, b[3], grow)], e = this.el.style;
    e.clipPath = h < B[3] * 2 - .5 ? `inset(${B[3] * 2 - h}px 0 0 0)` : ""; e.visibility = "visible"; e.opacity = clamp(v * 3 - 1.7, 0, 1); e.transform = `translate(${r[0] - b[0]}px, ${r[1] - b[1]}px) scale(${mix(.8, 1, clamp(v, 0, 1.04))})`;
    return [r, [mix(s[3] * .8, this.corner, clamp(v, 0, 1)), clamp(v * 1.4, 0, 1), 0, 22]];
  }
}
const panels = [new Panel($("tune"), $("tuneOpen")), new Panel($("sizes"), $("sizeOpen"))];
panels.forEach(p => { p.el.inert = true; });
const close = () => panels.forEach(p => p.set(false));
panels.forEach(p => p.from.addEventListener("click", () => { const o = !p.open; close(); p.set(o); if (o && p.el === $("sizes")) flowTo(st.size, true); }));

const shown = new Spring(1, M.follow); let hidden = false;
function hide(on) { hidden = on; shown.goal = on ? 0 : 1; if (on) { close(); say("Double-click or press H to bring the controls back"); } $("low").inert = document.querySelector("#ui > header").inert = on; }

// messages
const note = new Spring(0, M.pop); let noteEnd = 0;
function say(text, ms = 3200) { if (LIVE) return; const t = $("toast"); t.textContent = text; note.goal = 1; note.v += 3; noteEnd = performance.now() + ms; }

// ---------- dock ----------
const dock = $("dock"), row = dock.firstElementChild;

const selF = new Spring(0, M.front), selB = new Spring(0, M.back), tip = new Spring(0, M.drip), tipX = new Spring(0, M.follow); let tipOf = -1;
const beads = [];
function addBead(s) {
  const b = { el: document.createElement("button"), pop: new Spring(0, M.pop), big: new Spring(0, M.pop), hover: false }; b.el.ariaLabel = s.name; row.append(b.el); beads.push(b);
  b.el.addEventListener("click", () => { const r = b.el.getBoundingClientRect(); go(beads.indexOf(b), r.left + 28, r.top + 36); });
  b.el.addEventListener("pointerenter", e => { if (e.pointerType !== "mouse") return; const i = beads.indexOf(b); b.hover = true; if (tip.goal === 0) tipX.jump(i); tipX.goal = i; tipOf = i; $("tip").textContent = SCENES[i].name; tip.goal = 1; });
  b.el.addEventListener("pointerleave", () => { b.hover = false; tip.goal = 0; });
}
SCENES.forEach(addBead);

// ---------- title: every letter is its own weight and thickens near the pointer ----------
let letters = [];
function title(i, first) {
  const old = letters; letters = []; const h = $("name").querySelector("h1");
  h.textContent = ""; h.classList.toggle("tail", /[gjpqy]/.test(SCENES[i].name)); h.setAttribute("aria-label", SCENES[i].name);
  [...SCENES[i].name].forEach((c, k) => {
    const el = document.createElement("span"); el.textContent = c; el.ariaHidden = "true"; h.append(el);
    const l = { el, up: new Spring(0, [.66, 210]), w: new Spring(100, [.8, 120]), wait: performance.now() + (first ? 250 : 90) + k * 45, last: "" };
    letters.push(l);
  });
  old.forEach(l => { springs.delete(l.up); springs.delete(l.w); });
  $("name").querySelector("p").textContent = SCENES[i].text;
}
function letterFrame(now) {
  for (const l of letters) {
    if (now > l.wait) l.up.goal = 1;
    if (l.up.goal && l.up.x > .02) { const r = l.x === undefined || now - l.at > 400 ? (l.at = now, l.box = l.el.getBoundingClientRect()) : l.box; const d = Math.hypot(ptr.x - r.left - r.width / 2, ptr.y - r.top - r.height / 2) / (r.height * 1.1); l.x = 1; l.w.goal = 640 + (ptr.on ? 330 * Math.exp(-d * d) : 0); }
    const v = l.up.x, s = `${Math.round(clamp(l.w.x, 100, 1000) / 4) * 4}|${v.toFixed(3)}`;
    if (s !== l.last) { l.last = s; l.el.style.fontVariationSettings = `"wght" ${s.split("|")[0]}, "ROND" 100`; l.el.style.transform = `translateY(${(1 - v) * 55}%) scale(${mix(.7, 1, v)}, ${mix(1.25, 1, v)})`; l.el.style.opacity = clamp(v * 1.6, 0, 1); }
  }
}

// ---------- changing the wallpaper ----------
const trip = { v: new Spring(1, [1, 11]), from: 0, org: [0, 0] }; let next = null;
trip.v.x = trip.v.goal = 1;
function go(i, x = W / 2, y = H / 2, swap) {      // swap: another version of the wallpaper in that place
  if (i === st.scene && !swap) return ripple(x, y, .8);
  if (busy) { if (swap) gl.deleteTexture(swap.w.lut); return; }
  if (next?.swap) gl.deleteTexture(next.swap.w.lut);
  build((swap?.w || works[i]).p); next = { i, x, y, swap }; selF.goal = selB.goal = i;
}
// Draws a made wallpaper very small and tries other numbers while it is too dark, too flat, too bright or too busy.
const eye = target(96, 54), look = new Uint8Array(96 * 54 * 4);
function judge(w, s) {
  let best = null, last = -1;
  for (let k = 0; k < 9; k++) {
    const m = k ? { ...s.made, seed: 1 + Math.floor(Math.random() * 1.6e6) } : s.made; if (k) w.nums = numbers({ ...s, made: m }, m.seed);
    paint(0, eye, { as: { w, s }, bead: true, asp: 16 / 9, tall: lettered(s.made) ? 54 : 1080 }); gl.readPixels(0, 0, 96, 54, gl.RGBA, gl.UNSIGNED_BYTE, look);
    let sum = 0, sq = 0, rough = 0, was = 0; const n = 96 * 54;
    for (let j = 0; j < n; j++) { const v = (look[j * 4] * .3 + look[j * 4 + 1] * .55 + look[j * 4 + 2] * .15) / 255; sum += v; sq += v * v; if (j % 96) rough += Math.abs(v - was); was = v; }
    const mean = sum / n, spread = Math.sqrt(Math.max(0, sq / n - mean * mean)), noise = rough / n;
    const score = Math.min(1, spread / .13) * Math.min(1, mean / .13) * Math.min(1, Math.max(0, (.90 - mean) / .12)) * Math.min(1, .16 / Math.max(noise, .001));
    if (score > last) { last = score; best = { m, nums: w.nums }; } if (score > .97) break;
  }
  w.nums = best.nums; s.made = best.m; tint(s);
}
function add(s) { SCENES.push(s); works.push(work(s, s.made.seed)); addBead(s); }
function drop(i) {
  gl.deleteTexture(works[i].lut); const b = beads[i]; b.el.remove(); springs.delete(b.pop); springs.delete(b.big); for (const l of [works, SCENES, beads]) l.splice(i, 1);
  if (trip.from === i) trip.from = st.scene; for (const [o, k] of [[trip, "from"], [st, "scene"], [next || {}, "i"]]) if (o[k] > i) o[k]--;
  for (const s of [selF, selB]) if (s.goal > i) { s.goal--; s.x--; } tip.goal = 0; tipOf = -1; keep();
}
let ahead = null, doomed = null;       // the next new wallpaper, built before anybody asks for it; the one being removed
const ready = () => !busy && !next && trip.v.x > .6;
function fresh(part) {
  if (!ready()) return; const s = part ? dress({ ...roll(), ...basic(part, SCENES[st.scene].id), ...part }) : ahead || dress(roll()), r = $("plus").getBoundingClientRect(); if (!part) ahead = null;
  if (SCENES.length - FIRST >= ROOM) drop(SCENES.findIndex((o, i) => o.made && i !== st.scene && i !== trip.from));
  add(s); LIVE ? go(SCENES.length - 1, W * Math.random(), H * Math.random()) : go(SCENES.length - 1, r.left + r.width / 2, r.top + r.height / 2); next.judge = true; showMaker();
  if (!st.met && !LIVE) { st.met = true; setTimeout(() => say("Shape it yourself in Make", 4200), 1500); }
}
function change(part, x, y) {          // the current made wallpaper with something else about it, or a new one started from a preset
  const now = next?.swap?.s.made || SCENES[next ? next.i : st.scene].made; if (!now) return fresh(part); if (busy) return;
  const s = dress({ ...now, ...part }), i = next ? next.i : st.scene; if (i !== st.scene) return;
  go(i, x, y, { w: work(s, s.made.seed), s }); next.judge = !part.colours; showMaker();
}
const slide = new Spring(0, M.follow); let sliding = false;      // brings the chosen wallpaper into the dock's view
function follow(i, now) { const to = clamp(10 + 56 * (i + .5) - dock.clientWidth / 2, 0, dock.scrollWidth - dock.clientWidth); if (now) { slide.jump(to); dock.scrollLeft = to; } else { slide.jump(dock.scrollLeft); slide.goal = to; sliding = true; } }
for (const n of ["wheel", "pointerdown"]) dock.addEventListener(n, () => { sliding = false; }, { passive: true });
let outgoing = null;                   // the version of the current wallpaper that is leaving
function arrive() {
  if (!next) return; const { i, x, y, swap } = next, w = swap?.w || works[i], s = swap?.s || SCENES[i];
  if (!built(w.p, !waits)) { if (w.p.bad) { say(`${s.name} can't be drawn on this graphics card`); next = null; selF.goal = selB.goal = st.scene; if (swap) gl.deleteTexture(w.lut); else if (s.made) drop(i); showMaker(); } return; }
  if (next.judge) judge(w, s); next = null; sfx.play("morph", side(x)); if (outgoing) gl.deleteTexture(outgoing.w.lut); outgoing = null; const called = SCENES[st.scene].name;
  if (swap) { outgoing = { w: works[i], s: SCENES[i] }; w.T = works[i].T; w.scale = works[i].scale; works[i] = w; SCENES[i] = s; beads[i].el.ariaLabel = s.name; }
  if (s.made) for (const k of KNOBS) knobs[k.id].jump(s.made[k.id] ?? 0);
  trip.from = st.scene; trip.org = toP(x, y); trip.v.x = 0; trip.v.v = .8; trip.v.goal = 1;
  if (still.matches) trip.v.jump(1);
  if (st.scene !== i || called !== s.name) title(i); else $("name").querySelector("p").textContent = s.text; st.scene = i; colour(); keep(); showMaker();
  follow(i);
  beads.forEach((b, k) => b.el.setAttribute("aria-pressed", k === i));
  address();
}
// Every preset has a page of its own, w/field/ for one, so a pasted link shows that wallpaper. That page only sends people here, where the address stays the same.
const HOME = location.pathname.replace(/[^/]*$/, ""), PAGES = !LIVE && !window.claude && location.protocol.startsWith("http"); for (const l of document.querySelectorAll("link[href]")) l.href = l.href;      // the links must not follow the address
function address() { const s = SCENES[st.scene], to = PAGES ? HOME + (s.made ? "" : `w/${s.id}/`) + location.search + (s.made ? "#" + s.id : "") : "#" + s.id; if (PAGES ? location.pathname + location.search + location.hash !== to : location.hash !== to) try { history.replaceState(null, "", to); } catch {} }
let accent = [0, .6, 1];
function colour() {
  document.body.classList.toggle("pale", !!SCENES[st.scene].pale);      // white words need a little shade behind them on a light wallpaper
  accent = turned(SCENES[st.scene].accent, st.hue * Math.PI / 180);
  const l = accent.map(x => x ** 2.2), light = .2126 * l[0] + .7152 * l[1] + .0722 * l[2];
  root.style.setProperty("--accent", css(accent)); root.style.setProperty("--on", light > .36 ? "#0b1220" : "#fff"); sliders.forEach(s => s.wake());
}
const step = d => go((( next ? next.i : st.scene) + d + SCENES.length) % SCENES.length, d > 0 ? W * .92 : W * .08, H * .5);
let rolled = 0;
canvas.addEventListener("wheel", e => { e.preventDefault(); if (LIVE) return; const n = performance.now(); if (n - rolled < 520 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return; rolled = n; step(e.deltaY + e.deltaX > 0 ? 1 : -1); }, { passive: false });
dock.addEventListener("wheel", e => { if (dock.scrollWidth > dock.clientWidth && !e.deltaX) { e.preventDefault(); dock.scrollLeft += e.deltaY; } }, { passive: false });
addEventListener("hashchange", () => { const i = fromHash(); if (i >= 0) go(i); });
addEventListener("keydown", e => {
  if (LIVE) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input")) { if (e.key === "Escape") close(); return; }
  if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1); else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
  else if (e.key === "h" || e.key === "H") hide(!hidden); else if (e.key === "n" || e.key === "N") fresh(); else if (e.key === "m" || e.key === "M") { sound(!sfx.on); say(sfx.on ? "Sound on" : "Sound off", 1400); } else if (e.key === "Escape") { const p = panels.find(p => p.open); close(); p?.from.focus(); }
});

// ---------- buttons ----------
const PAUSE = "M9 5v14M15 5v14", PLAY = "M8 5l11 7-11 7z";
function pause(on) { st.paused = on; $("pause").querySelector("path").setAttribute("d", on ? PLAY : PAUSE); $("pause").setAttribute("aria-label", on ? "Play" : "Pause"); }
$("pause").onclick = () => pause(!st.paused);
let turns = 0;
$("mix").onclick = () => {
  if (!ready()) return;
  const i = st.scene, s = SCENES[i], seed = 1 + Math.floor(Math.random() * 99999), r = $("mix").getBoundingClientRect(); turns++; $("mix").firstElementChild.style.transition = "transform .7s cubic-bezier(.3,1.5,.5,1)"; $("mix").firstElementChild.style.transform = `rotate(${turns * 180}deg)`;
  if (s.made) return change({ seed }, r.left + 28, r.top + 28);
  st.seeds[i] = seed; go(i, r.left + 28, r.top + 28, { w: work(s, seed), s });
};
$("plus").onclick = () => fresh();

// ---------- the switch for the pointer ----------
function react(on, quiet) { st.mouse = on; mouse.goal = on ? 1 : 0; $("mouse").setAttribute("aria-checked", on); $("slides").children[1].classList.toggle("off", !on); if (!quiet) keep(); }
$("mouse").onclick = () => react(!st.mouse);
function even(on, quiet) { st.aa = on; $("aa").setAttribute("aria-checked", on); if (!quiet) keep(); }
$("aa").onclick = () => even(!st.aa);
function sound(on, quiet) { if (quiet) sfx.on = on; else sfx.set(on); $("sound").setAttribute("aria-checked", on); if (!quiet) keep(); }
$("sound").onclick = () => sound(!sfx.on);
const quiet = "#sound, #mix, #plus, #dock button";      // these change the wallpaper, which has its own sound
root.addEventListener("click", e => { const b = e.target.closest?.("button"); if (b && !b.matches(quiet)) sfx.play("tap", side(e.clientX || W / 2)); }, true);

// ---------- sliders: a white pill that swells into clear glass while it is held ----------
const sliders = [];
class Slider {
  constructor(p, host = $("slides"), own) {        // own: reads and writes something else than the page's settings
    this.own = own || { get: () => st[p.id], set: v => { st[p.id] = v; soft[p.id].goal = v; } };
    this.p = p; this.held = false; const d = document.createElement("div"); d.className = "slide";
    d.innerHTML = `<div><label for="p-${p.id}">${p.name}</label><output></output></div><input type="range" id="p-${p.id}" min="${p.min}" max="${p.max}"><canvas></canvas>`;
    host.append(d); [this.out, this.input, this.c] = [d.querySelector("output"), d.querySelector("input"), d.querySelector("canvas")];
    this.knob = new Spring(this.part(), M.follow); this.tail = new Spring(this.part(), M.pop); this.lift = new Spring(0, M.pop); this.awake = 2;
    this.input.oninput = () => this.pick(+this.input.value);
    const at = e => { const r = this.c.getBoundingClientRect(); return (e.clientX - r.left - 17) / (r.width - 34); }; let grip = 0;
    this.c.onpointerdown = e => { this.c.setPointerCapture(e.pointerId); const w = this.c.clientWidth - 34, a = at(e); grip = Math.abs(a - this.knob.x) * w < 34 ? this.knob.x - a : 0; this.held = true; this.lift.goal = 1; this.move(a + grip); };
    this.c.onpointermove = e => { if (this.held) this.move(at(e) + grip); };
    this.c.onpointerup = this.c.onpointercancel = () => { this.held = false; this.lift.goal = 0; this.knob.goal = this.part(); keep(); this.wake(); };
    this.set();
  }
  part() { return (this.own.get() - this.p.min) / (this.p.max - this.p.min); }
  move(a) { const k = clamp(a, 0, 1), over = a - k; this.pick(Math.round(mix(this.p.min, this.p.max, k)), true); this.knob.k = 2600; this.knob.z = 1; this.knob.goal = k + over / (1 + Math.abs(over) * 12) * .25; }
  pick(v, held) { if (this.p.id === "hue" && Math.abs(v) < 5) v = 0; this.own.set(v); this.set(held); if (this.p.id === "hue") colour(); if (!held) keep(); }
  set(held) { const v = this.own.get(); this.out.textContent = this.p.show(v); this.input.value = v; if (!held) { [this.knob.z, this.knob.k] = M.follow; this.knob.goal = this.part(); } this.wake(); }
  wake() { this.awake = 2; }
  fit() { this.w = this.c.clientWidth; this.c.width = this.w * dpr; this.c.height = 48 * dpr; this.wake(); }
  frame() {
    this.tail.goal = this.knob.x;
    if (this.knob.v || this.tail.v || this.lift.v || this.lift.x !== this.lift.goal) this.wake();
    if (!this.awake || !this.w) return; this.awake--;
    const g = this.c.getContext("2d"), w0 = this.w, mid = 24, x = 17 + (w0 - 34) * this.knob.x, drag = clamp((this.knob.x - this.tail.x) * (w0 - 34), -70, 70), lift = this.lift.x, clear = clamp(lift, 0, 1);
    const pull = Math.abs(drag) * (.12 + .24 * clear), w = 34 + 30 * lift + pull, h = (24 + 20 * lift) * (1 - .22 * Math.min(pull / w, .5)), L = x - w / 2 - drag * .12, T = mid - h / 2;
    const pill = (l, t, a, b) => { g.beginPath(); g.roundRect(l, t, Math.max(a, 0), Math.max(b, 0), Math.max(Math.min(a, b) / 2, 0)); }, white = a => `rgb(255 255 255 / ${a})`;
    const light = css(accent.map(c => mix(c, 1, .2)));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w0, 48);
    pill(0, 17, w0, 14); g.fillStyle = "rgb(0 0 0 / .28)"; g.fill(); g.strokeStyle = white(.1); g.lineWidth = 1; g.stroke();
    let fill;
    if (this.p.id === "hue") { fill = g.createLinearGradient(0, 0, w0, 0); for (let i = 0; i <= 12; i++) fill.addColorStop(i / 12, css(turned(SCENES[st.scene].accent, (i / 6 - 1) * Math.PI))); pill(0, 17, w0, 14); }
    else { fill = g.createLinearGradient(0, 0, Math.max(x, 1), 0); fill.addColorStop(0, css(accent)); fill.addColorStop(1, light); pill(0, 17, clamp(x, 14, w0), 14); }
    g.fillStyle = fill; g.fill();
    for (let i = 1; i < 5; i++) { const o = i * (1.2 + 1.3 * clear); pill(L - o, T - o + 2, w + 2 * o, h + 2 * o); g.fillStyle = "rgb(0 0 0 / .07)"; g.fill(); }
    if (clear > 0) {
      g.save(); pill(L, T, w, h); g.clip(); g.globalAlpha = clear; g.fillStyle = "#2a3140"; g.fillRect(L, T, w, h);
      const bulge = 7 + (h * .62 - 14) / 2 * clear, R = L + w; g.beginPath(); g.moveTo(L, mid - 7); g.bezierCurveTo(L + w * .2, mid - bulge * 1.25, R - w * .2, mid - bulge * 1.25, R, mid - 7); g.lineTo(R, mid + 7); g.bezierCurveTo(R - w * .2, mid + bulge * 1.25, L + w * .2, mid + bulge * 1.25, L, mid + 7); g.closePath();
      g.fillStyle = "rgb(0 0 0 / .34)"; g.fill(); g.clip(); const front = x + bulge * (.5 + .5 * clamp(drag / 24, -1, 1));
      if (this.p.id === "hue") { g.fillStyle = fill; g.fillRect(L, T, w, h); } else { pill(L - h, mid - bulge, front - L + h, bulge * 2); g.fillStyle = css(accent.map(c => mix(c, 1, .3))); g.fill(); }
      g.restore(); g.save(); pill(L, T, w, h); g.clip(); g.globalAlpha = clear; const s = g.createLinearGradient(0, T, 0, T + h); s.addColorStop(0, white(.34)); s.addColorStop(.42, white(.05)); s.addColorStop(.7, white(0)); s.addColorStop(1, white(.22)); g.fillStyle = s; g.fillRect(L, T, w, h); g.restore();
    }
    if (clear < 1) { pill(L, T, w, h); g.fillStyle = white(1 - clear); g.fill(); }
    if (clear > 0) { const s = g.createLinearGradient(L, T, L + w, T + h); s.addColorStop(0, white(.95)); s.addColorStop(.35, white(.25)); s.addColorStop(.65, white(.15)); s.addColorStop(1, white(.75)); g.globalAlpha = clear; pill(L + .7, T + .7, w - 1.4, h - 1.4); g.strokeStyle = s; g.lineWidth = 1.4; g.stroke(); g.globalAlpha = 1; }
  }
}
for (const p of PARAMS) sliders.push(new Slider(p));
$("reset").onclick = () => {
  if (tab === "make") return remove();
  for (const p of PARAMS) { st[p.id] = p.start; soft[p.id].goal = p.start; } sliders.forEach(s => s.set()); colour(); react(true);
  const s = SCENES[st.scene]; if (st.seeds[st.scene] && ready()) { st.seeds[st.scene] = 0; go(st.scene, W * .7, H * .5, { w: work(s, 0), s }); } keep();
};

// ---------- Make: pick a shape, a bend, a finish, colours and amounts ----------
const knobs = {}; for (const k of KNOBS) knobs[k.id] = new Spring(50, M.calm);
let tab = "make"; const mine = () => next?.swap?.s.made || SCENES[next ? next.i : st.scene]?.made;
function touched() { const s = SCENES[st.scene]; tint(s); address(); }
function strip(d) {                    // a row that scrolls sideways and fades where there is more
  d.addEventListener("wheel", e => { if (!e.deltaX && d.scrollWidth > d.clientWidth) { e.preventDefault(); d.scrollLeft += e.deltaY; } }, { passive: false });
  const fade = () => { d.classList.toggle("more", d.scrollLeft + d.clientWidth < d.scrollWidth - 4); d.classList.toggle("less", d.scrollLeft > 4); }; d.addEventListener("scroll", fade, { passive: true }); return fade;
}
const rows = Object.entries(PARTS).map(([key, list]) => {
  const d = document.createElement("div"), pill = document.createElement("i"); d.className = "chips"; d.role = "group"; d.ariaLabel = key; d.append(pill);
  for (const p of key === "shape" ? [...list.slice(12).reverse(), ...list.slice(0, 12)] : list) { const b = document.createElement("button"); b.textContent = p.name; b.dataset.id = p.id; d.append(b); b.onclick = () => { const r = b.getBoundingClientRect(); if (mine()?.[key] !== p.id) change({ [key]: p.id }, r.left + r.width / 2, r.top + r.height / 2); }; }
  const fade = strip(d); $("rows").append(d); return { key, d, pill, fade };
});
const wells = [0, 1, 2, 3, 4].map(k => {
  const l = document.createElement("label"), c = document.createElement("input"); c.type = "color"; c.ariaLabel = `Colour ${k + 1} of 5, dark to light`; l.append(c); $("wells").append(l);
  c.oninput = () => { const s = SCENES[st.scene]; if (!s.made || next) return; s.made.colours[k] = c.value; tint(s); colours(works[st.scene].lut, s); l.style.background = c.value; colour(); }; c.onchange = () => { if (SCENES[st.scene].made) { touched(); keep(); showMaker(); } };
  return { l, c };
});
const dyes = DYES.map(({ name, colours: c }) => {
  const b = document.createElement("button"); b.ariaLabel = b.title = name; b.style.background = `linear-gradient(100deg, ${c.map((h, k) => `${h} ${8 + k * 21}%`).join()})`; $("dyes").append(b);
  b.onclick = () => { const r = b.getBoundingClientRect(); if (mine() && mine().colours.join() !== c.join()) change({ colours: [...c] }, r.left + r.width / 2, r.top + r.height / 2); }; return { b, all: c.join() };
}), dyesFade = strip($("dyes"));
$("dye").onclick = () => { const r = $("dye").getBoundingClientRect(), c = palette(Math.random, roll.hue); roll.hue = hueOf(c[2]); if (mine()) change({ colours: c }, r.left + 22, r.top + 22); };
for (const k of KNOBS) sliders.push(new Slider(k, $("knobs"), { get: () => mine()?.[k.id] ?? Math.min(50, k.max), set: v => { const m = SCENES[st.scene].made; if (!m) return; m[k.id] = v; if (next?.swap) next.swap.s.made[k.id] = v; knobs[k.id].goal = v; touched(); } }));
function showMaker() {
  const m = mine(); $("tune").classList.toggle("blank", !m); $("own").inert = !m; $("reset").textContent = tab === "tune" ? "Reset" : "Remove"; $("reset").style.visibility = tab === "make" && !m ? "hidden" : "";
  for (const r of rows) {
    let on = null; for (const b of r.d.querySelectorAll("button")) { const yes = m?.[r.key] === b.dataset.id; b.setAttribute("aria-pressed", yes); if (yes) on = b; }
    r.pill.style.opacity = on ? 1 : 0; if (on && on.offsetWidth) { r.pill.style.transform = `translateX(${on.offsetLeft}px)`; r.pill.style.width = on.offsetWidth + "px"; if (on.offsetLeft < r.d.scrollLeft + 20 || on.offsetLeft + on.offsetWidth > r.d.scrollLeft + r.d.clientWidth - 20) r.d.scrollTo({ left: on.offsetLeft - r.d.clientWidth / 2 + on.offsetWidth / 2, behavior: still.matches ? "auto" : "smooth" }); } r.fade();
  }
  const worn = m?.colours.join(); for (const { b, all } of dyes) { const yes = all === worn; if (yes && b.ariaPressed !== "true" && (b.offsetLeft < $("dyes").scrollLeft + 20 || b.offsetLeft + b.offsetWidth > $("dyes").scrollLeft + $("dyes").clientWidth - 20)) $("dyes").scrollTo({ left: b.offsetLeft - $("dyes").clientWidth / 2 + b.offsetWidth / 2, behavior: still.matches ? "auto" : "smooth" }); b.ariaPressed = yes; } dyesFade();
  if (m) wells.forEach((w, k) => { w.c.value = m.colours[k]; w.l.style.background = m.colours[k]; }); sliders.slice(PARAMS.length).forEach(s => {
    if (s.p.only) { const d = s.c.parentNode, away = !m || !s.p.only(m); if (d.hidden !== away) { d.hidden = away; s.fit(); if (panels[0].open) panels[0].place(); } }      // an amount only some of them have
    s.held || s.set();
  });
}
function show(t) {
  tab = t; $("tune").dataset.tab = t; for (const b of $("tabs").querySelectorAll("button")) b.setAttribute("aria-selected", b.dataset.t === t);
  $("make").scrollTop = $("tuning").scrollTop = 0; sliders.forEach(s => s.fit()); if (panels[0].open) panels[0].place(); showMaker();
}
for (const b of $("tabs").querySelectorAll("button")) b.onclick = () => show(b.dataset.t);
for (const d of [$("make"), $("tuning")]) {            // only what is under the tabs scrolls, and it fades where there is more
  const ends = () => { d.classList.toggle("up", d.scrollTop > 4); d.classList.toggle("down", d.scrollTop + d.clientHeight < d.scrollHeight - 14); }, see = new ResizeObserver(ends);
  d.addEventListener("scroll", ends, { passive: true }); for (const e of [d, ...d.children]) see.observe(e);
}
$("tuneOpen").addEventListener("click", () => { sliders.forEach(s => s.fit()); showMaker(); });
function remove() { if (!ready() || !SCENES[st.scene].made || doomed) return; doomed = SCENES[st.scene]; go(st.scene === SCENES.length - 1 ? st.scene - 1 : st.scene + 1, W * .5, H * .9); }

// ---------- sizes ----------
const pickF = new Spring(0, M.front), pickB = new Spring(0, M.back);
const flowTo = (i, jump) => { for (const s of [pickF, pickB]) jump ? s.jump(i) : s.goal = i; };
SIZES.forEach((s, i) => {
  const b = document.createElement("button"), t = document.createElement("small"); b.textContent = s.name; t.textContent = `${s.w} × ${s.h}`; b.append(t); $("list").append(b);
  b.onclick = () => { st.size = i; flowTo(i); label(); keep(); if (st.kind === "picture") setTimeout(close, 260); };
});
const long = matchMedia("(min-width: 701px)");
const seconds = () => SIZES[st.size].id === "phone" ? 14 : 20;      // some phones take no more than 15 seconds
function label(text) {
  const s = SIZES[st.size], L = long.matches, says = st.kind === "live" ? (L ? "Copy live link" : "Copy link") : st.kind === "video" ? (L ? "Download video" : "Save video") : L ? "Download " + (s.say || s.name) : s.say ? "Save" : "Save " + s.name.replace("Full ", "");
  $("save").lastElementChild.textContent = text || says; $("save").setAttribute("aria-label", text || (st.kind === "live" ? "Copy live link" : `Download ${s.say || s.name}${st.kind === "video" ? " video" : ""}`));
  [...$("list").querySelectorAll("button")].forEach((b, i) => b.setAttribute("aria-pressed", i === st.size)); $("loop").textContent = `A ${seconds()} second loop at ${st.fps} fps`;
}
function choose(kind) {        // a picture, a looping video or a link to the live wallpaper
  st.kind = kind; $("sizes").dataset.kind = kind; for (const b of $("kinds").querySelectorAll("button")) b.setAttribute("aria-selected", b.dataset.k === kind);
  $("fps").setAttribute("aria-checked", st.fps === 60); $("every").setAttribute("aria-checked", st.every); label(); if (panels[1].open) panels[1].place();
}
for (const b of $("kinds").querySelectorAll("button")) b.onclick = () => { if (!busy) { choose(b.dataset.k); keep(); } };
$("fps").onclick = () => { st.fps = st.fps === 60 ? 30 : 60; choose(st.kind); keep(); };
$("every").onclick = () => { st.every = !st.every; choose(st.kind); keep(); };
long.addEventListener("change", () => label());

// ---------- downloads: the frame on screen, drawn again in tiles at full size ----------
let busy = false, downloads = null, inside = !!window.claude?.use; const filled = new Spring(0, M.glide);
if (inside) window.claude.use("downloads").then(d => { downloads = d; }).catch(() => {});
const frame = () => new Promise(r => document.hidden ? setTimeout(r, 8) : requestAnimationFrame(r));
async function render(size, tell = () => {}) {
  const { w, h } = size, n = 480, big = target(n * 2, n * 2), neat = target(n * 2, n * 2), small = target(n, n), c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"), i = st.scene, buf = new Uint8ClampedArray(n * n * 4), all = Math.ceil(w / n) * Math.ceil(h / n); let k = 0;
  if (!g) throw new Error("canvas");
  for (let y = 0; y < h; y += n) for (let x = 0; x < w; x += n) {
    const o = { asp: w / h, tall: h, flip: true, tile: [x / w, y / h, n / w, n / h] }; paint(i, big, o); if (st.aa) paint(i, neat, { ...o, once: big });
    const a = use(finish); tex(a.S, 0, st.aa ? neat.tex : big.tex); gl.uniform1f(a.grain, SCENES[i].grain * soft.grain.x / 100 * Math.min(1, Math.max(w, h) / 2400 + .3)); gl.uniform2f(a.off, x, y); draw(small);
    gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, buf); g.putImageData(new ImageData(buf, n, n), x, y); tell(++k / all); await frame();
  }
  for (const t of [big, neat, small]) { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); }
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("png")), "image/png"));
}
let job = null;                        // the video being made
async function video(size, tell) {
  const s = SCENES[st.scene], w = works[st.scene], asp = size.w / size.h, z = soft.zoom.x / 100, k = clamp((1.25 - asp) / .7, 0, 1), time = seconds(), pixels = size.w * size.h; job = { stop: false };
  try {
    return await film.make({ glsl: s.glsl, lut: table(s), nums: { W: w.nums.W.slice(), R: w.nums.R.slice() }, w: size.w, h: size.h, fps: st.fps, seconds: time, M: [lean[0].x, lean[1].x], at: [s.at[0] * k, s.at[1] * k],
      values: { T: w.T, day: clock(), LEN: Math.max(14, time * soft.flow.x / 40), asp, zoom: z, hue: soft.hue.x * Math.PI / 180, px: 2 / size.h / z }, grain: s.grain * soft.grain.x / 100 * Math.min(1, Math.max(size.w, size.h) / 2400 + .3) * .7,
      bitrate: Math.round((pixels > 8e6 ? 38 : pixels > 4e6 ? 28 : pixels > 3e6 ? 26 : 16) * (st.fps === 60 ? 1 : .65)) * 1e6, aa: st.aa, sharp: LITE || st.aa || pixels > 8e6 ? 1 : pixels > 3e6 ? 1.5 : 2 }, tell, job);
  } finally { job = null; }
}
function liveLink() {          // carries everything that isn't as it comes, because the page behind the desktop has a memory of its own
  const q = PARAMS.filter(p => st[p.id] !== p.start).map(p => `&${p.id}=${st[p.id]}`), s = SCENES[st.scene]; if (!s.made && st.seeds[st.scene]) q.push("&seed=" + st.seeds[st.scene]); if (!st.mouse) q.push("&mouse=0"); if (!st.aa) q.push("&aa=0"); if (st.every) q.push("&every=10");
  return (inside || !location.protocol.startsWith("http") ? "https://sharknado55.github.io/afterglow/" : location.origin + HOME) + "?live" + q.join("") + "#" + s.id;
}
async function copyLive() {
  const link = liveLink(); let ok = true;
  try { await navigator.clipboard.writeText(link); } catch { const t = document.createElement("textarea"); t.value = link; document.body.append(t); t.select(); ok = document.execCommand("copy"); t.remove(); }
  if (ok) { close(); say("Link copied. Add it in Lively Wallpaper", 4200); } else say("The browser blocked copying. Allow the clipboard for this page and try again.", 5200);
}
$("save").onclick = async () => {
  if (job) { job.stop = true; return; }
  if (busy || next || trip.v.x < .98) return;
  if (st.kind === "live") return copyLive();
  if (inside && !downloads) return say("Downloads aren't available in this view. Sign in to Claude and open the page again.", 5200);
  const moving = st.kind === "video"; busy = true; close(); const size = SIZES[st.size], name = `afterglow-${SCENES[st.scene].name.toLowerCase().replace("é", "e")}-${size.id}.${moving ? "mp4" : "png"}`;
  if (moving) { label("Stop 0%"); say("Making your loop. Keep this page open", 5000); }
  try {
    const blob = moving ? await video(size, p => { filled.goal = p; label(`Stop ${Math.floor(p * 100)}%`); }) : await render(size, p => { filled.goal = p; label(`${long.matches ? "Drawing " : ""}${Math.round(p * 100)}%`); });
    if (downloads) await downloads.save({ filename: name, data: blob });
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    say(`${size.name} ${moving ? "video" : "wallpaper"} saved`); ripple(W / 2, H / 2, 1); sfx.play("morph");
  } catch (e) {
    if (e?.code === "declined") say("Download cancelled");
    else if (e?.code === "stopped") say("Video stopped");
    else if (e?.code === "no_encoder") say(typeof VideoEncoder === "undefined" ? "This browser can't make videos. Open the page in Chrome or Edge." : `This device can't make ${size.name} video at ${st.fps} fps. Try ${st.fps === 60 ? "30 fps or " : ""}a smaller size.`, 5600);
    else if (e?.code === "rate_limited") say("Too many downloads at once. Wait a moment, then try again.", 5000);
    else if (e?.code === "host_unavailable") say("This app can't save files. Open the page in a browser to download.", 5200);
    else { console.error(e); say(moving ? "The video couldn't be made. Try a smaller size." : st.size === 0 ? "The 4K picture didn't fit in memory. Pick 2K and try again." : "The picture couldn't be saved. Try a smaller size.", 5200); }
  }
  busy = false; filled.goal = 0; filled.jump(0); label();
};

// ---------- remembering ----------
const KEY = "afterglow";
const plain = () => ({ scene: SCENES[st.scene].id, size: SIZES[st.size].id, kind: st.kind, fps: st.fps, every: st.every, aa: st.aa, seeds: Object.fromEntries(SCENES.slice(0, FIRST).map((s, i) => [s.id, st.seeds[i]])), made: SCENES.slice(FIRST).map(s => s.id), mouse: st.mouse, sound: sfx.on, met: st.met, ...Object.fromEntries(PARAMS.map(p => [p.id, st[p.id]])) });
function keep() { if (LIVE) return; try { localStorage.setItem(KEY, JSON.stringify(plain())); } catch {} window.claude?.hot?.snapshot?.(plain); }
function fromHash() {         // a link can carry a whole made wallpaper
  const h = location.hash.slice(1), i = SCENES.findIndex(s => s.id === h), m = i < 0 && readCode(h); if (!m) return i;
  if (SCENES.length - FIRST >= ROOM) drop(SCENES.findIndex((o, k) => o.made && k !== st.scene && k !== trip.from)); add(dress(m)); return SCENES.length - 1;
}
function recall(d) {
  if (LIVE) { d = { scene: "halo", mouse: ASKED.get("mouse") !== "0", aa: ASKED.get("aa") !== "0", sound: false, met: true, seeds: { [location.hash.slice(1)]: parseInt(ASKED.get("seed")) } }; for (const p of PARAMS) d[p.id] = ASKED.has(p.id) ? Number(ASKED.get(p.id)) : p.start; }
  else if (!d) try { d = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (d) {
    for (const p of PARAMS) if (Number.isFinite(d[p.id])) { st[p.id] = clamp(Math.round(d[p.id]), p.min, p.max); soft[p.id].jump(st[p.id]); }
    SCENES.forEach((s, i) => { if (Number.isInteger(d.seeds?.[s.id])) st.seeds[i] = d.seeds[s.id]; works[i].nums = numbers(s, st.seeds[i]); });
    if (Array.isArray(d.made)) for (const c of d.made.slice(-ROOM)) { const m = readCode(c); if (m) add(dress(m)); }
    st.met = !!d.met; if (d.mouse === false) { react(false, true); mouse.jump(0); } if (d.sound === false) sound(false, true);
    if (["picture", "video", "live"].includes(d.kind)) st.kind = d.kind; if (d.fps === 30) st.fps = 30; st.every = d.every === true; if (typeof d.aa === "boolean") st.aa = d.aa;
    st.size = Math.max(0, SIZES.findIndex(s => s.id === d.size)); st.scene = Math.max(0, SCENES.findIndex(s => s.id === d.scene));
  }
  const h = fromHash(); if (h >= 0) st.scene = h; const m = SCENES[st.scene].made; if (m) for (const k of KNOBS) knobs[k.id].jump(m[k.id] ?? 0);
}

// ---------- every frame ----------
const dim = new Spring(.42, M.calm), seen = i => { const x = 10 + 56 * i - dock.scrollLeft; return x > -56 && x < dock.clientWidth; };
const box = new Float32Array(MOST * 4), kind = new Float32Array(MOST * 4), bead = new Float32Array(BEADS * 3);
let before = 0, turnOf = 0, seed = 0, edges = [];
function gather(now) {
  const list = [], S = shown.x, drop = (1 - S) * 240; $("low").style.transform = S < 1 ? `translateY(${drop}px)` : ""; $("low").style.opacity = clamp(S * 1.4, 0, 1); document.querySelector("#ui > header").style.opacity = clamp(S, 0, 1);
  for (const p of parts) if (!p.o.still) p.el.style.transform = Math.abs(p.press.x - 1) < .001 ? "" : `scale(${p.press.x})`;
  const rects = parts.map(p => p.el.getBoundingClientRect());
  if (S > .02) {
    parts.forEach((p, i) => { const r = rects[i]; list.push([[r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2], [Math.min(r.width, r.height) / 2, p.o.still ? .55 : .35, p.o.tint ? 1 : 0, 18]]); });
    for (const p of panels) { const q = p.part(); if (q) list.push(q); }
    const gone = clamp(Math.max(0, ...panels.map(p => p.covers ? p.v.x : 0)), 0, 1), s = $("name").style; s.opacity = 1 - clamp(gone * 2, 0, 1); s.transform = gone > .002 ? `translateY(${gone * 40}px) scale(${1 - gone * .1})` : ""; // the title makes room for a panel over it
  }
  // the button in the corner draws itself back in when a panel or a message needs its place
  const e = star.el, wide = e.offsetWidth / 2, tall = e.offsetHeight / 2, at = e.parentNode.getBoundingClientRect(), sx = at.left + e.offsetLeft - e.parentNode.offsetLeft + wide, sy = at.top + at.height / 2;
  const by = clamp(Math.max(0, ...panels.map(p => p.nears ? p.v.x : 0), W / 2 + $("toast").offsetWidth / 2 > sx - wide - 14 ? note.x : 0) * 1.6, 0, 1), left = (1 - by) * clamp(S, 0, 1), sk = star.press.x * mix(.5, 1, left);
  e.style.opacity = clamp(left * 2 - 1, 0, 1); e.style.visibility = left < .02 ? "hidden" : ""; e.style.transform = Math.abs(sk - 1) < .001 ? "" : `scale(${sk})`; high = [0, 0, -1, -1];
  if (left > .02) { list.push([[sx, sy, wide * sk * left, tall * sk * left], [tall * sk * left, .35, 0, 18]]); high = [sx - wide - 62, sy - tall - 62, sx + wide + 62, sy + tall + 62]; }
  // the name of what the pointer is over, dripping up out of the dock
  const D = rects[0], tEl = $("tip");
  if (tip.x > .01 && tipOf >= 0 && S > .9) {
    const w = tEl.offsetWidth / 2, x = clamp(D.left + 10 + 56 * (tipX.x + .5) - dock.scrollLeft, w + 8, W - w - 8), v = tip.x, y = mix(D.top + 26, D.top - 36, v), k = clamp(v * 1.2, .2, 1.05);
    list.push([[x, y, w * k, 22 * k], [22 * k, .5, 0, 20]]); tEl.style.visibility = "visible"; tEl.style.opacity = clamp(v * 2.5 - 1.2, 0, 1); tEl.style.transform = `translate(${x - w}px, ${y - 22}px)`;
  } else tEl.style.visibility = "hidden";
  const nEl = $("toast"); if (now > noteEnd) note.goal = 0;
  if (note.x > .01) { const w = nEl.offsetWidth / 2, y0 = 20 + 26, y = mix(-50, y0, note.x); list.push([[W / 2, y, w * clamp(note.x, .3, 1.04), 26], [26, .6, 0, 18]]); nEl.style.visibility = "visible"; nEl.style.opacity = clamp(note.x * 2 - .8, 0, 1); nEl.style.transform = `translate(-50%, ${y - y0}px)`; } else nEl.style.visibility = "hidden";
  box.fill(0); kind.fill(0); list.slice(0, MOST).forEach(([b, k], i) => { box.set(b, i * 4); kind.set(k, i * 4); });
  bead.fill(0); beads.forEach((b, i) => { b.big.goal = i === st.scene ? 1 : b.hover ? .7 : 0; bead.set([D.left + 10 + 56 * (i + .5) - dock.scrollLeft, D.top + 36, S > .02 ? Math.max(0, b.pop.x) * (20 + 4 * b.big.x) : 0], i * 3); });
  edges = [D.left, D.right, D.top + 36, 40];
  area = [1e5, 1e5, -1e5, -1e5]; const grow = (x, y, w, h) => { area = [Math.min(area[0], x - w - 62), Math.min(area[1], y - h - 62), Math.max(area[2], x + w + 62), Math.max(area[3], y + h + 62)]; };
  for (const [b] of list) if (b[0] !== sx || b[1] !== sy) grow(...b); if (ball.x > .5) for (const [x, y] of [[head[0].x, head[1].x], [tail[0].x, tail[1].x]]) grow(x, y, ball.x, ball.x);
  return Math.min(list.length, MOST);
}
let area = [0, 0, 0, 0], high = [0, 0, -1, -1], gone = false, laterBuild = 0;
function tick(ms) {
  if (gone) return; requestAnimationFrame(tick); if (document.hidden) { before = ms; return; }
  const raw = ms - before, dt = Math.min(raw / 1000, .05); before = ms; if (dt <= 0) return;
  for (const s of springs) s.step(dt);
  pace(raw, ms); if (sliding) { dock.scrollLeft = slide.x; if (slide.x === slide.goal) sliding = false; }
  const cur = built(works[st.scene].p, !waits);
  if (cur) {
    let p = null; for (const q of programs.values()) if (q.wait) { p = q; break; }
    if (p) built(p, !waits); else if (!next && (!LITE || ms > laterBuild) && (!LIVE || EVERY)) { laterBuild = ms + 500; const w = !LIVE && (works.find((w, i) => !w.p.prog && !w.p.bad && seen(i)) || works.find((w, i) => i < FIRST && !w.p.prog && !w.p.bad)); if (w) build(w.p); else { ahead ||= dress(roll()); p = program(ahead); if (p.bad) ahead = null; else build(p); } }
  } else if (works[st.scene].p.bad) { say(`${SCENES[st.scene].name} can't be drawn on this graphics card`); go((st.scene + 1) % SCENES.length); }
  arrive();
  const made = SCENES[st.scene].made; if (made) amounts(works[st.scene].nums.R, Object.fromEntries(KNOBS.map(k => [k.id, knobs[k.id].x])));
  if (doomed && !next && !busy && trip.v.x > .995) { const i = SCENES.indexOf(doomed); doomed = null; if (i >= 0 && i !== st.scene) { drop(i); showMaker(); } }
  let same = false;                    // this frame keeps the last picture
  if (cur && !busy) {
    const speed = st.paused ? 0 : soft.flow.x / 40 * dt; for (const w of works) w.T += speed; if (outgoing) outgoing.w.T += speed;
    for (let i = 0; i < 4; i++) { rips[i * 4 + 2] += dt * 1.25; rips[i * 4 + 3] *= Math.pow(.16, dt); }
    lean[0].goal = ptr.on && st.mouse ? ptr.x / W * 2 - 1 : 0; lean[1].goal = ptr.on && st.mouse ? ptr.y / H * 2 - 1 : 0;
    if (ptr.on) { if (hand[2].x < .02) { hand[0].jump(ptr.x); hand[1].jump(ptr.y); } hand[0].goal = ptr.x; hand[1].goal = ptr.y; }
    hand[2].goal = ptr.on && st.mouse ? 1 : 0; hand[3].goal = ptr.down && st.mouse ? 1 : 0;
    const v = trip.v.x, moving = v < .995; load.owed += dt;
    same = LITE && !moving && !!shownTex && --load.left > 0;
    if (!same) {
    load.left = STEPS[load.step][1]; if (halves) stir(load.owed, ms); load.owed = 0;
    const k = sharp() * (moving ? .72 : 1), w = Math.max(16, Math.round(W * k)), h = Math.max(16, Math.round(H * k)); let S = sceneA;
    sceneA.size(w, h); paint(st.scene, sceneA, { twist: moving ? (1 - v) * .9 : 0 });
    const from = trip.from === st.scene ? outgoing : null; if (moving && (from?.w || works[trip.from]).p.prog) {
      sceneB.size(w, h); both.size(w, h); paint(trip.from, sceneB, { twist: -v * .8, as: from });
      const a = use(mixer); tex(a.A, 0, sceneB.tex); tex(a.B, 1, sceneA.tex); gl.uniform2f(a.org, ...trip.org); gl.uniform1f(a.asp, W / H); gl.uniform1f(a.T, ms / 1000);
      gl.uniform1f(a.grow, v * 1.12 * (Math.hypot(W / H + Math.abs(trip.org[0]), 1 + Math.abs(trip.org[1])) + .3)); draw(both); S = both;
    } else if (!moving && outgoing) { gl.deleteTexture(outgoing.w.lut); outgoing = null; }
    if (!moving && st.aa) { smooth.size(w, h); paint(st.scene, smooth, { once: sceneA, looks: LITE ? 3 : works[st.scene].looks }); S = smooth; }
    if (!LITE || shown.x > .01 || note.x > .01) {      // the blurred copy is only for the glass
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.tex); gl.generateMipmap(gl.TEXTURE_2D);
    const b = use(blur); tex(b.S, 0, S.tex); gl.uniform1f(b.lod, Math.max(0, Math.log2(S.w / fog[0].w))); gl.uniform2f(b.by, 2 / fog[0].w, 0); draw(fog[0]);
    tex(b.S, 0, fog[0].tex); gl.uniform1f(b.lod, 0); gl.uniform2f(b.by, 0, 2 / fog[0].h); draw(fog[1]);
    }
    shownTex = S.tex;
    for (let k = 0; k < SCENES.length; k++) { turnOf = (turnOf + 1) % SCENES.length; if (works[turnOf].p.prog && seen(turnOf)) { paint(turnOf, atlas, { bead: true, flip: true, asp: 1, tall: 160, at: [turnOf % 8 * 160, Math.floor(turnOf / 8) * 160, 160, 160] }); beads[turnOf].pop.goal = 1; break; } }
    }
  }
  if (cur && !shownTex) return;
  if (same && ms - touchedAt > 700) { let calm = true; for (const s of springs) if (s.v || s.x !== s.goal) { calm = false; break; } if (calm && letters.every(l => ms > l.wait)) return; }      // nothing on the page moves either
  letterFrame(ms); sliders.forEach(s => s.frame());
  const n = gather(ms); $("save").firstElementChild.style.transform = `scaleX(${filled.x})`;
  { const a = Math.min(pickF.x, pickB.x), b = Math.max(pickF.x, pickB.x), p = $("pick").style, h = 56 * (1 + b - a), thin = 14 * clamp((h - 56) / (h + 56), 0, 1); p.transform = `translateY(${a * 56}px)`; p.height = h + "px"; p.left = p.right = thin * 2 + "px"; }
  head[0].goal = tail[0].goal = ptr.x; head[1].goal = tail[1].goal = ptr.y; ball.goal = !LITE && ptr.on && ptr.over && st.mouse && !still.matches ? (ptr.down ? 40 : 26) : 0;
  const far = Math.hypot(head[0].x - tail[0].x, head[1].x - tail[1].x), R = Math.max(0, ball.x) * (1 - .42 * clamp(far / (far + 90), 0, 1));
  if (!shownTex) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(.012, .016, .04, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
  const g = use(glass); tex(g.S, 0, shownTex); tex(g.B, 1, fog[1].tex); tex(g.Z, 2, atlas.tex);
  gl.uniform2f(g.size, W, H); gl.uniform1f(g.dpr, dpr); gl.uniform1f(g.grain, SCENES[st.scene].grain * soft.grain.x / 100 * .75); seed = st.paused || busy ? seed : (seed + .137) % 1; gl.uniform1f(g.seed, seed); gl.uniform1f(g.ui, clamp(shown.x, 0, 1)); dim.goal = SCENES[st.scene].pale ? .64 : .42; gl.uniform1f(g.dim, dim.x); $("plus").classList.toggle("wait", !!next?.judge);
  gl.uniform1i(g.count, n); gl.uniform4fv(g.box, box); gl.uniform4fv(g.kind, kind); gl.uniform3f(g.accent, ...accent); gl.uniform4f(g.cur, head[0].x, head[1].x, tail[0].x, tail[1].x); gl.uniform1f(g.curR, R);
  gl.uniform3fv(g.bead, bead); gl.uniform4f(g.dock, ...edges); gl.uniform4f(g.all, ...area); gl.uniform4f(g.high, ...high);
  const a = Math.min(selF.x, selB.x), z = Math.max(selF.x, selB.x), wide = z - a, tall = 28 * (1 - .42 * clamp(wide / (wide + 2), 0, 1)), x0 = edges[0] + 10 - dock.scrollLeft; gl.uniform4f(g.sel, x0 + 56 * a, x0 + 56 * (z + 1), edges[2], shown.x > .02 ? tall : 0);
  draw(null);
}
let shownTex = null;
canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); gone = true; sorry("The graphics card was reset. Your settings are kept."); });

function boot(d) {
  if (LIVE) { root.classList.add("alone"); hidden = true; shown.jump(0); if (EVERY) setInterval(() => fresh(), EVERY * 60000); }
  recall(d); selF.jump(st.scene); selB.jump(st.scene); trip.from = st.scene; even(st.aa, true); sliders.forEach(s => s.set()); choose(st.kind); show(tab); measure(); build(works[st.scene].p); colour(); title(st.scene, true);
  beads.forEach((b, k) => b.el.setAttribute("aria-pressed", k === st.scene)); addEventListener("resize", measure); document.fonts?.ready.then(measure);
  follow(st.scene, true); if (location.hash) address(); requestAnimationFrame(t => { before = t; tick(t + 16); });
}
window.afterglow = { st, works, render, SIZES, go, hide, trip, fresh, change, show, SCENES, dress, roll, work, paint, judge, programs, load, sharp, video, liveLink };      // for trying things in the console
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}
}
