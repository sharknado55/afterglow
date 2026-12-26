// New wallpapers. A recipe picks one shape, one bend and one finish, five colours, four amounts and a seed.
// f(p) is the shape seen through the bend, 0 (first colour) to 1 (last colour). R[0] holds the amounts, the other R are random, 0 to 1.
const MAKER = `
float osc(float x) { return .5 - .5 * cos(3.14159265 * x); }
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 spot(vec4 r, vec2 k) { return (r.xy * 2. - 1.) * k; }
#define BEND R[0].x
#define FINE R[0].y
#define DEEP R[0].w
float shade, rim;
float sweep(vec2 p) {
  float a = R[2].x * TAU, x = dot(p, vec2(cos(a), sin(a))) + .28 * N(3, p) + .25 * sin(go(.21) + R[2].y * TAU);
  return mix(1., .06 + .94 * ss(-1.15, .75, x), DEEP);
}
`;

const SHAPES = [
{ id: "folds", name: "Folds", glsl: `
float form(vec2 p) {
  p *= mix(.55, 1.7, FINE); float n = N(0, p * .8), h = 3.2 * p.y + 1.2 * n + go(.2) + TAU * R[3].x;
  float x = p.x + (.45 + .6 * R[3].y) * sin(h + .25 * sin(h)) + .25 * N(1, p * .8);
  return osc(x * (.9 + .6 * R[3].z) + .1 * n - sway(.05));
}` },
{ id: "rings", name: "Rings", glsl: `
float form(vec2 p) {
  vec2 d = p - spot(R[3], vec2(1.5, .8)); float r = length(d) + 1e-4, q = r * (1. + .10 * N(0, p)) * mix(1.6, 6., FINE) - run(.10, 1.), i = floor(q), s = q - i, a = atan(d.y, d.x);
  float l = .5 + .5 * sin(a * (R[3].z > .5 ? 2. : 1.) + (i + S * laps(.10, 1.)) * (.5 + R[3].w) + go(.3)), w = .03 + px * 4.;
  return (pow(s, 1.4) * (.22 + .78 * l) + .30 * gs(1. - s, .09) * l) * (1. - ss(1. - w, 1., s));
}` },
{ id: "sheets", name: "Sheets", glsl: `
float form(vec2 p) {
  p *= mix(.65, 1.5, FINE); float v = .08;
  for (int i = 0; i < 8; i++) {
    vec4 r = R[4 + i]; float K = float(i), x = mix(.8, 1.8, r.x) * p.x + r.y * TAU + go(.14 + .02 * K);
    float d = p.y + 2.5 - K * .64 - mix(.14, .36, r.z) * sin(x) - .07 * N(0, p * .8 + K * 2.), w = .004 + px, D = max(d, 0.);
    v *= 1. - .62 * exp(min(d, 0.) * 6.) * step(d, w);
    float g = .30 + .70 * (.5 + .5 * sin(1.3 * p.x + K * 1.7 + go(.4)));
    v = mix(v, .09 + .58 * g * exp(-D * 3.) + .26 * g * exp(-D * 30.) + .16 * exp(-D), ss(-w, w, d));
  }
  return v;
}` },
{ id: "smoke", name: "Smoke", glsl: `
float form(vec2 p) {
  vec2 q = p * mix(.7, 1.7, FINE) + R[3].xy * 9.;
  for (int i = 1; i < 6; i++) { float k = float(i); q += .66 / k * sin(k * 1.55 * q.yx + vec2(go(.2) + k, 1.7 * k - go(.16)) + R[4].xy * 6.); }
  return .5 + .5 * sin(1.4 * q.x + 1.1 * q.y);
}` },
{ id: "drops", name: "Drops", glsl: `
float form(vec2 p) {
  float s = 0.;
  for (int i = 0; i < 9; i++) {
    vec4 r = R[4 + i]; vec2 d = p - spot(r, vec2(1.75, 1.05)) - .16 * sin(vec2(go(.31), go(.27)) + r.zw * TAU); float a = mix(.10, .46, r.z * r.z) * mix(1.35, .75, FINE);
    s += a * a / (dot(d, d) + .003);
  }
  s *= s; return s / (s + 1.1);
}` },
{ id: "cells", name: "Cells", glsl: `
float form(vec2 p) {
  vec2 q = p * mix(.9, 3.2, FINE) + .22 * vec2(N(0, p), N(1, p)) + R[3].yz * 40., i = floor(q), f = q - i; float s = 0.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 g = vec2(float(x), float(y)), r = g + .5 + .36 * sin(go(.45) + TAU * vec2(h1(i + g), h1(i + g + 17.3))) - f; s += exp(-7. * dot(r, r));
  }
  float t = exp(-s * 1.5);
  return R[3].x > .5 ? t : 1. - t;
}` },
{ id: "facets", name: "Facets", glsl: `
float form(vec2 p) {
  vec2 q = p * mix(.8, 2.8, FINE) + R[3].yz * 40., i = floor(q), f = q - i; float s = 0., v = 0.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 g = vec2(float(x), float(y)), c = i + g, r = g + .5 + .40 * sin(go(.25) + TAU * vec2(h1(c), h1(c + 17.3))) - f; float a = h1(c + 5.1) * TAU, w = exp(-60. * dot(r, r)) + 1e-30;
    s += w; v += w * (.18 + .5 * h1(c + 9.7) + .55 * dot(r, vec2(cos(a), sin(a))));
  }
  return clamp(v / s, 0., 1.);
}` },
{ id: "threads", name: "Threads", glsl: `
float form(vec2 p) {
  float v = .10 * gs(p.y, .9);
  for (int k = 0; k < 3; k++) {
    vec4 e = R[4 + k * 2], g = R[5 + k * 2]; float K = float(k), h = e.x * TAU + go(k == 1 ? -.16 : .16), n = floor(mix(9., 34., FINE) * (1. - .2 * K));
    float mid = (K - 1.) * .42 + mix(.12, .36, e.y) * sin(mix(.9, 1.9, e.z) * p.x + h * 2.), sp = mix(.35, .75, e.w) * cos(mix(.8, 1.6, g.x) * p.x + h + .35 * sin(1.2 * p.x));
    float w = sqrt(sp * sp + .0012), t = (p.y - mid) / w, on = 1. - ss(.88, 1., abs(t)), d = abs(fract((t + .1 * sin(2.6 * p.x + 2. * t + h)) * n * .5) - .5) * 2. * w / n, lw = .0028 + px * .8, near = clamp(.12 / w, .25, 2.);
    v += (1. - .2 * K) * on * (.4 + .6 * (.5 + .5 * sin(2.2 * t + 1.5 * p.x + h + go(.5)))) * ((gs(d, lw) + .15 * gs(d, lw * 4.)) * (.40 + .30 * near) + .14 * near + .05) + .15 * near * exp(-abs(p.y - mid) / (w + .06) * 1.7);
  }
  return min(v, 1.);
}` },
{ id: "streaks", name: "Streaks", glsl: `
float form(vec2 p) {
  float b = p.y * mix(.6, 2.4, FINE) + .06 * p.x * p.x, a = p.x + .3 * sin(3. * b + go(.2));
  float v = Nd(0, vec2(a * .55, b * 1.7), vec2(-.1, 0.)) + .55 * N(1, vec2(a * .30 + 3., b * 3.4)) + .32 * Nd(2, vec2(a * .22, b * 6.), vec2(.1, 0.));
  return ss(-.35, 1.65, v);
}` },
{ id: "ripples", name: "Ripples", glsl: `
float form(vec2 p) {
  float v = 0.;
  for (int i = 0; i < 4; i++) { float r = length(p - spot(R[4 + i], vec2(1.9, 1.1))); v += sin(r * mix(3.5, 15., FINE) * mix(.8, 1.2, R[4 + i].w) - go(.8) + R[4 + i].z * TAU) / (1. + .5 * r); }
  return .5 + .5 * v * .6 / sqrt(1. + v * v * .36);
}` },
{ id: "spiral", name: "Spiral", glsl: `
float form(vec2 p) {
  vec2 d = p - spot(R[3], vec2(.9, .45)); float r = length(d) + .015, n = 1. + floor(R[3].z * 5.);
  return osc((n * atan(d.y, d.x) + (R[3].w > .5 ? 1. : -1.) * mix(2.5, 9., FINE) * log(r) + .7 * N(0, p) - go(.35)) / 3.14159265) * ss(0., .3, r);
}` },
{ id: "slats", name: "Slats", glsl: `
float form(vec2 p) {
  float P = mix(.68, .15, FINE), q = p.y / P + .10 * sin(p.x * 1.5 + go(.2)), i = floor(q), s = q - i, w = .02 + px / P * 1.5;
  float l = .5 + .5 * sin(mix(.9, 2., R[3].x) * p.x + i * (.6 + 1.6 * R[3].y) + go(.35) + .8 * N(0, p));
  return (pow(s, 1.5) * (.15 + .75 * l) + .32 * gs(1. - s, .07) * l + .06) * (1. - .85 * ss(1. - w, 1., s));
}` },
{ id: "silk", name: "Silk", glsl: `
float form(vec2 p) {                    // a falling sheet with soft folds and a thin bright hem
  p = p * mix(.75, 1.7, FINE) + vec2(R[3].x * 2., 0.); float x = p.x, g = go(.31) + R[3].y * TAU, hem = (R[3].z - .5) * .5 + .15 * sin(1.25 * x + g) + .05 * sin(2.9 * x - go(.62) + R[3].w * TAU);
#ifdef MIRRORED
  p.y = -abs(p.y); hem -= .25;            // a kaleidoscope shows one small wedge, so there is cloth on both sides of it
#endif
  float s = .1875 * cos(1.25 * x + g) + .145 * cos(2.9 * x - go(.62) + R[3].w * TAU), d = (hem - p.y) / sqrt(1. + s * s), w = .002 + px, y = -p.y;
  float back = .05 * (1. - .7 * exp(min(d, 0.) * 5.)); if (d < -w) return back;
  float u = y * (1.25 - .16 * sin(x)) + .26 * sin(.9 * x + g) + .22 * N(0, p * .7) + R[4].x * 4., a = 3.4 * u + .5 * x + g, k = cos(a), b = 7.3 * u - .9 * x - g + .8 * sin(a), c = 15. * u + 1.6 * x + go(.62) + 2.2 * N(1, p * .7);
  float h = .24 * sin(a) + .125 * sin(b) + .04 * sin(c), hu = .816 * k + .125 * cos(b) * (7.3 + 2.72 * k) + .6 * cos(c), hx = .12 * k + .125 * cos(b) * (.4 * k - .9) + .064 * cos(c);
  vec2 slope = vec2(hx + hu * (.234 * cos(.9 * x + g) - .16 * y * cos(x)), hu * (1.25 - .16 * sin(x)) + 1.1 * exp(-max(d, 0.) * 13.));
  vec3 n = normalize(vec3(-slope, 1.)); float lit = max(dot(n, vec3(-.371, .656, .656)), 0.), low = ss(-.40, .22, h), room = .55 + .55 * gs(x - R[3].x * 2. - .25 * sin(go(.31)), 1.4);
  float v = .06 + .16 * low + (.58 * pow(lit, 4.) + .16 * pow(max(dot(n, vec3(.324, -.811, .487)), 0.), 4.) + .12 * pow(lit, 40.)) * mix(.4, 1., low) * room;
  float on = ss(-w, w, d); rim += on * gs(d - .008, max(.0045, px * 1.2)) * (.45 + .40 * sin(1.7 * x - go(.62)) + .5 * lit * lit);   // the light on the edge is always the last colour
#ifdef RAISED
  v = .48 + .95 * h;                      // these finishes read the height of the cloth, not the light on it
#endif
  return mix(back, min(v, .86), on);
}` },
];                                     // new shapes go last, because a wallpaper's code holds their number

const BENDS = [
{ id: "flow", name: "Flow", glsl: `vec2 bend(vec2 p) { return p + .55 * BEND * vec2(N(3, p), N(3, p.yx + 4.)); }` },
{ id: "swirl", name: "Swirl", glsl: `vec2 bend(vec2 p) {
  vec2 c = spot(R[1], vec2(1.1, .6)), q = p - c; float a = (BEND * 5.5 + .15 * sin(go(.2))) * exp(-length(q) * 1.25), s = sin(a), k = cos(a); return c + mat2(k, s, -s, k) * q; }` },
{ id: "wave", name: "Wave", glsl: `vec2 bend(vec2 p) {
  p += BEND * .34 * vec2(sin(2.6 * p.y + go(.3) + R[1].x * TAU), sin(2.2 * p.x - go(.25) + R[1].y * TAU)); return p + BEND * .09 * sin(vec2(7. * p.y, 6. * p.x) + go(.4) + R[1].zw * TAU); }` },
{ id: "mirror", name: "Mirror", glsl: `vec2 bend(vec2 p) {
  vec2 q = p - spot(R[1], vec2(.5, .25)); float s = TAU / (3. + floor(R[1].z * 5.)), r = length(q), a = abs(mod(atan(q.y, q.x) + sway(.03) + R[1].w * TAU, s) - s * .5); return r * vec2(cos(a), sin(a)) + (BEND * 1.6 - .8) * vec2(.8, .3); }` },
{ id: "orbs", name: "Orbs", glsl: `vec2 bend(vec2 p) {
  for (int i = 0; i < 6; i++) {
    vec4 r = R[40 + i]; vec2 d = p - spot(r, vec2(1.6, .85)) - .05 * sin(go(.3) + r.zw * TAU); float a = mix(.14, .60, r.z * r.z), l = length(d) / a;
    if (l < 1.) { float z = sqrt(1. - l * l), k = pow(l, 9.); rim += k * (.10 + .42 * pow(abs(dot(d / a, vec2(.5, .866))), 2.)) * ss(1., 1. - 2.5 * px / a, l); shade *= 1. - .25 * k; return p - d * z * mix(.35, 1.5, BEND); }
    shade *= 1. - .35 * exp(-(l - 1.) * 9.);
  }
  return p; }` },
{ id: "tunnel", name: "Tunnel", glsl: `vec2 bend(vec2 p) {
  vec2 q = ax(p - spot(R[1], vec2(.6, .3)), R[1].z * 360.); float r = length(q); shade *= ss(0., .6, r); return vec2(abs(atan(q.y, q.x)) * .8 - 1.2, log(r + .06) * mix(.5, 1.7, BEND) - sway(.08)); }` },
{ id: "reeds", name: "Reeds", glsl: `vec2 bend(vec2 p) {
  float a = R[1].x * TAU, P = mix(.10, .42, R[1].y); vec2 u = vec2(cos(a), sin(a)); float z = dot(p, u) / P, s = z - floor(z) - .5;
  shade *= (.60 + .52 * pow(s + .5, 1.3)) * (1. - .4 * gs(s + .5, .07)); rim += gs(.5 - s, .035) * .10; return p + u * s * (.4 + 7. * s * s) * P * BEND * 3.2; }` },
];

const SEEN = `
float f(vec2 p) { shade = 1.; rim = 0.; return clamp(form(ax(bend(p), R[0].z)), 0., 1.); }
`, LIT = `
vec3 face(vec2 p, float v, float k) { const float e = .008; float a = f(p + vec2(e, 0.)) - v, b = f(p + vec2(0., e)) - v; vec2 g = vec2(a, b) / e; f(p); return normalize(vec3(-g * k / (1. + .16 * length(g)), 1.)); }
const vec3 SUN = vec3(-.4767, -.6674, .5721);
float shine(vec3 n, float k) { return pow(clamp(dot(n, normalize(SUN + vec3(0., 0., 1.))), 0., 1.), k); }
`;
const FINISHES = [
{ id: "glow", name: "Glow", glsl: `
vec3 scene(vec2 p) { float v = f(p); return pal(pow(v, 1.15) * sweep(p) * shade) + rim * pal(.95); }` },
{ id: "satin", name: "Satin", glsl: LIT + `
vec3 scene(vec2 p) {
  float v = f(p), l = sweep(p); vec3 n = face(p, v, .75); float d = clamp(dot(n, SUN), 0., 1.);
  return pal((.10 + .60 * v + .34 * d) * mix(.35, 1., l)) * (.22 + 1.05 * d) * (.4 + .6 * l) * shade + pal(1.) * (shine(n, 42.) * .5 * l + rim);
}` },
{ id: "chrome", name: "Chrome", glsl: LIT + `
vec3 scene(vec2 p) {
  float v = f(p), l = sweep(p); vec3 n = face(p, v, 1.1); float e = osc(1.5 * n.x + 1.9 * n.y + .7 * v + .3 * p.y + sway(.05) + R[2].z * 2.);
  return pal(ss(.04, .96, e) * mix(.25, 1., l) * shade) + pal(1.) * (shine(n, 60.) * .7 + rim);
}` },
{ id: "velvet", name: "Velvet", glsl: LIT + `
vec3 scene(vec2 p) {
  float v = f(p), l = sweep(p); vec3 n = face(p, v, 1.2); float k = 1. - n.z, side = .5 + .5 * dot(n.xy, SUN.xy) * 1.4;
  return pal((.05 + .42 * v) * (.3 + .7 * l)) * .75 * shade + pal(.48 + .45 * v) * pow(clamp(k * 1.5, 0., 1.), 1.3) * clamp(side, 0., 1.2) * (.25 + .85 * l) * shade + pal(1.) * rim;
}` },
{ id: "prism", name: "Prism", glsl: `
vec3 scene(vec2 p) {
  vec2 d = (.022 + .030 * length(p)) * normalize(p + vec2(.13, .07)); vec3 o = vec3(0.), sum = vec3(0.);
  for (int i = 0; i < 5; i++) { float k = float(i) / 4.; vec3 w = vec3(gs(k - .05, .32), gs(k - .5, .28), gs(k - .95, .32)); o += pal(pow(f(p + d * (k - .5) * 2.), 1.1) * sweep(p) * shade) * w; sum += w; }
  return o / sum + rim * pal(.95);
}` },
{ id: "lines", name: "Lines", glsl: `
vec3 scene(vec2 p) {
  const float e = .006; float v = f(p), a = f(p + vec2(e, 0.)) - v, b = f(p + vec2(0., e)) - v, n = 9. + floor(R[2].w * 11.), x = v * n + run(.12, 1.), l = sweep(p); f(p);
  float d = (.5 - abs(fract(x) - .5)) / (n * length(vec2(a, b)) / e + .5), t = .0024 + px * .7;
  return (pal(v * l * .42) * .55 + pal(.35 + .65 * v) * (gs(d, t) + .22 * gs(d, t * 4.5)) * (.18 + .82 * l)) * shade + rim * pal(.95);
}` },
{ id: "dots", name: "Dots", glsl: `
vec3 scene(vec2 p) {
  float s = mix(.026, .062, R[2].w); vec2 q = ax(p, 45.) / s, i = floor(q) + .5; vec2 c = ax(i * s, -45.);
  float v = f(c) * sweep(c) * shade, r = length(q - i), a = max(px / s * 1.2, .05), k = .08 + .46 * sqrt(v);
  return pal(v * .40) * .45 + pal(.22 + .78 * v) * ss(k + a, k - a, r) + rim * pal(.9);
}` },
];

const KNOBS = [
  { id: "bendy", name: "Bend", min: 0, max: 100, show: v => v + "%" },
  { id: "fine", name: "Detail", min: 0, max: 100, show: v => v + "%" },
  { id: "angle", name: "Angle", min: -180, max: 180, show: v => v + "°" },
  { id: "deep", name: "Shadow", min: 0, max: 100, show: v => v + "%" },
];

// ---------- colours, mixed so they never turn grey ----------
const lab = hex => {
  const c = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2), l = [[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]].map(r => Math.cbrt(r[0] * c[0] + r[1] * c[1] + r[2] * c[2]));
  return [[.2104542553,.7936177850,-.0040720468],[1.9779984951,-2.4285922050,.4505937099],[.0259040371,.7827717662,-.8086757660]].map(r => r[0] * l[0] + r[1] * l[1] + r[2] * l[2]);
};
const unlab = ([L, a, b]) => {
  for (let k = 1; ; k -= .04) {          // less colourful until a screen can show it
    const l = [L + .3963377774 * a * k + .2158037573 * b * k, L - .1055613458 * a * k - .0638541728 * b * k, L - .0894841775 * a * k - 1.2914855480 * b * k].map(x => x ** 3);
    const c = [[4.0767416621,-3.3077115913,.2309699292],[-1.2684380046,2.6097574011,-.3413193965],[-.0041960863,-.7034186147,1.7076147010]].map(r => r[0] * l[0] + r[1] * l[1] + r[2] * l[2]);
    if (k < .04 || c.every(x => x > -.003 && x < 1.003)) return "#" + c.map(x => Math.round(Math.min(1, Math.max(0, x)) ** (1 / 2.2) * 255).toString(16).padStart(2, "0")).join("");
  }
};
const lch = (L, C, h) => unlab([L, C * Math.cos(h * Math.PI / 180), C * Math.sin(h * Math.PI / 180)]);
const hueOf = c => { const [, a, b] = lab(c); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; }, vivid = c => { const [, a, b] = lab(c); return Math.hypot(a, b); };
function ramp(five) {
  const l = five.map(lab), out = [];
  for (let i = 0; i <= 24; i++) { const x = i / 6, j = Math.min(3, Math.floor(x)), t = x - j; out.push([i / 24, unlab(l[j].map((v, k) => v + (l[j + 1][k] - v) * t))]); }
  return out;
}
function palette(q, not = -999) {        // q() is a chance from 0 to 1
  const r = (a, b) => a + (b - a) * q(); let h = r(0, 360); for (let i = 0; i < 8 && (Math.abs((h - not + 540) % 360 - 180) < 50 || (h > 80 && h < 135 && q() < .8)); i++) h = r(0, 360);
  const way = q() < .5 ? 1 : -1, kind = q();
  const at = (d, L, C) => {               // dark yellow turns to mud, so shadows roll on to red or teal and yellow itself stays light
    let g = ((h + way * d) % 360 + 360) % 360; const y = g > 62 && g < 135;
    if (y && L < .5) g = g < 98 ? 36 : 172; else if (y && L < .74) L = Math.min(.80, L + .16); return lch(L, C, g); };
  if (kind < .34) return [at(20, r(.07, .13), .04), at(12, r(.28, .38), .17), at(0, r(.52, .62), .24), at(-14, r(.74, .82), .15), at(-24, .96, .035)];             // one colour, burning white
  if (kind < .64) { const d = r(55, 120); return [at(-10, r(.08, .15), .05), at(0, r(.34, .44), .18), at(d * .45, r(.56, .64), .22), at(d, r(.72, .80), .17), at(d + 15, .95, .05)]; } // neighbours, like a sunset
  if (kind < .80) { const d = r(140, 200); return [at(0, r(.08, .14), .05), at(0, r(.40, .50), .20), at(d * .5, r(.24, .34), .10), at(d, r(.66, .74), .20), at(d + 10, .95, .05)]; }     // two opposites with dark between
  if (kind < .92) return [at(0, .13, .05), at(70, .45, .20), at(150, .66, .20), at(225, .80, .16), at(290, .93, .08)];                                             // all round the wheel
  return [at(0, r(.86, .92), .05), at(15, r(.76, .82), .11), at(35, r(.64, .70), .17), at(60, r(.78, .84), .12), at(80, .97, .025)];                              // pale
}

// ---------- names ----------
const WORDS = [["Ember","Cinder","Poppy","Garnet","Flare","Coral","Rust","Blush","Scarlet"],["Amber","Saffron","Dune","Honey","Solar","Copper","Marigold","Glint","Sienna"],["Moss","Fern","Lime","Meadow","Verde","Sprout","Clover","Olive","Canopy"],["Jade","Lagoon","Mint","Reef","Kelp","Fjord","Spruce","Tidal","Glacier"],["Abyss","Cobalt","Azure","Drift","Sonar","Marina","Glaze","Zephyr","Deep"],["Dusk","Iris","Nebula","Violet","Indigo","Orbit","Twilight","Quasar","Lilac"],["Orchid","Peony","Magenta","Neon","Fuchsia","Velour","Bloom","Rosé","Plum"]];
const SAY = { flow: "drifting", swirl: "wound up", wave: "on a swell", mirror: "in a kaleidoscope", orbs: "through glass orbs", tunnel: "down a tunnel", reeds: "behind reeded glass" };
const FEEL = { glow: "Glowing", satin: "Satin", chrome: "Chrome", velvet: "Velvet", prism: "Split", lines: "Fine-lined", dots: "Dotted" };

// ---------- recipes ----------
let lately = [];
const DRAPE = { bend: "flow", finish: "glow", bendy: 20, fine: 30, angle: 30, deep: 10 }, RED = ["#080002", "#5a0310", "#d30f2a", "#ff7a66", "#ffb84d"];      // Silk picked by hand starts out as plain silk, not as a surprise
function roll() {
  const q = Math.random, pick = l => l[Math.floor(q() * l.length)], r = (a, b) => Math.round(a + (b - a) * q());
  let shape; do shape = pick(SHAPES).id; while (lately.includes(shape)); lately = [shape, ...lately].slice(0, 5);
  const finish = q() < .8 ? pick(["glow", "satin", "satin", "chrome", "velvet", "prism"]) : pick(["lines", "dots"]), colours = palette(q, roll.hue); roll.hue = hueOf(colours[2]);
  if (shape === "threads") return { ...{ shape, bend: pick(["flow", "swirl", "wave", "mirror", "orbs"]), finish: pick(["glow", "glow", "prism"]) }, ...rest(colours) };
  if (shape === "silk") return { ...{ shape, bend: pick(["flow", "flow", "swirl", "wave", "mirror", "orbs", "tunnel", "reeds"]), finish: pick(["glow", "glow", "satin", "chrome", "velvet", "prism"]) }, ...rest(colours) };
  return { shape, bend: pick(BENDS).id, finish, ...rest(colours) };
  function rest(colours) { return { colours, seed: 1 + Math.floor(q() * 1.6e6), word: Math.floor(q() * 9), bendy: r(15, 80), fine: q() < .7 ? r(5, 45) : r(45, 85), angle: r(-180, 180), deep: r(30, 80) }; }
}
const PARTS = { shape: SHAPES, bend: BENDS, finish: FINISHES };
const b36 = (n, w) => Math.round(n).toString(36).padStart(w, "0");
const codeOf = m => "m" + Object.keys(PARTS).map(k => b36(PARTS[k].findIndex(p => p.id === m[k]), 1)).join("") + b36(m.word, 1) + b36(m.seed, 5) + b36(m.bendy, 2) + b36(m.fine, 2) + b36(m.angle + 180, 2) + b36(m.deep, 2) + m.colours.map(c => c.slice(1)).join("");
function readCode(s) {
  if (!/^m[0-9a-z]{17}[0-9a-f]{30}$/.test(s || "")) return null;
  const n = (a, w) => parseInt(s.substr(a, w), 36), m = {}; let i = 1;
  for (const k in PARTS) { const p = PARTS[k][n(i++, 1)]; if (!p) return null; m[k] = p.id; }
  m.word = n(4, 1) % 9; m.seed = n(5, 5); m.bendy = Math.min(100, n(10, 2)); m.fine = Math.min(100, n(12, 2)); m.angle = Math.min(180, n(14, 2) - 180); m.deep = Math.min(100, n(16, 2));
  m.colours = [0, 1, 2, 3, 4].map(k => "#" + s.substr(18 + k * 6, 6)); return m;
}
const amounts = m => [m.bendy / 100, m.fine / 100, m.angle, m.deep / 100];
function dress(m) {                      // from a recipe to something the page can draw
  const [a, b, c] = Object.keys(PARTS).map(k => PARTS[k].find(p => p.id === m[k])), s = { made: m, key: `${a.id}.${b.id}.${c.id}`, glsl: (b.id === "mirror" ? "#define MIRRORED\n" : "") + (c.id === "chrome" || c.id === "lines" ? "#define RAISED\n" : "") + MAKER + a.glsl + "\n" + b.glsl + SEEN + c.glsl, noise: [1.1, 1.7, 2.6, .8], smooth: .02, at: [0, 0], grain: .022, data: r => Array.from({ length: 208 }, () => r(0, 1)) };
  tint(s); s.text = `${FEEL[c.id]} ${a.name.toLowerCase()} ${SAY[b.id]}`; return s;
}
function tint(s) {
  const m = s.made, best = m.colours.map(c => [vivid(c), c]).sort((x, y) => y[0] - x[0])[0][1], [L, x, y] = lab(best);
  s.stops = ramp(m.colours); s.accent = unlab([Math.min(.82, Math.max(.62, L)), x, y]); s.id = codeOf(m);
  s.pale = m.colours.reduce((t, c) => t + lab(c)[0], 0) / 5 > .7; const h = hueOf(best); s.name = WORDS[h < 12 ? 6 : h < 45 ? 0 : h < 115 ? 1 : h < 165 ? 2 : h < 220 ? 3 : h < 268 ? 4 : h < 315 ? 5 : 6][m.word];
}
