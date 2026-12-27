// Everything the graphics card does besides drawing a wallpaper.
// Phones and tablets get simpler glass, so the graphics card has more left for the wallpaper. ?lite in the address tries that anywhere.
// Only the wallpaper, for programs that put a web page behind the desktop: with ?live in the address, or when the page finds itself inside one (Lively, Wallpaper Engine).
const ASKED = new URLSearchParams(location.search), LIVE = ASKED.has("live") || !!window.chrome?.webview || "wallpaperRegisterAudioListener" in window, EVERY = LIVE ? Math.min(1440, Math.max(0, Number(ASKED.get("every")) || 0)) : 0;
const LITE = /[?&]lite\b/.test(location.search) || matchMedia("(pointer: coarse)").matches;
const VERT = `#version 300 es
out vec2 uv;
void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
// A shape with a place() works some things out once for the whole picture instead of for every pixel. The same code then runs here, up to where the pixels begin.
const vertexOf = f => f.includes("#define ONCE flat in") ? f.slice(0, f.indexOf(MAIN)).replace("in vec2 uv; out vec4 o;", "out vec2 uv;").replace("#define ONCE flat in", "#define EARLY\n#define ONCE flat out") + VERT.slice(VERT.indexOf("void main")).replace("{", "{ place();") : VERT;

const HEAD = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
`;

// The water: each point holds how far the picture is pushed there. It spreads, calms down, and the pointer drags it along.
const FIELD = HEAD + `
uniform sampler2D F; uniform vec2 cell, a, b, push; uniform float asp, keep, size;
void main() {
  vec2 d = texture(F, uv).xy, q = uv - vec2(d.x / asp, -d.y) * .06;
  vec2 m = texture(F, q).xy * .5 + (texture(F, q + vec2(cell.x, 0.)).xy + texture(F, q - vec2(cell.x, 0.)).xy + texture(F, q + vec2(0., cell.y)).xy + texture(F, q - vec2(0., cell.y)).xy) * .125;
  vec2 p = vec2((uv.x * 2. - 1.) * asp, 1. - 2. * uv.y), ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.), r = length(p - a - ab * t) / size;
  m = m * keep + push * exp(-r * r);
  float l = length(m); if (l > .34) m *= .34 / l;
  o = vec4(m, 0., 1.);
}`;

// One wallpaper spreads through the other like a drop, bending both along its edge.
const MIX = HEAD + `
uniform sampler2D A, B; uniform vec2 org; uniform float asp, grow, T;
void main() {
  vec2 p = vec2((uv.x * 2. - 1.) * asp, 1. - 2. * uv.y), q = p - org; float r = length(q) + 1e-4, an = atan(q.y, q.x);
  float wob = .5 * sin(an * 3. + T * 1.3) + .3 * sin(an * 5. - T * 1.7) + .2 * sin(an * 8. + T * 2.3);
  float d = r - grow * (1. + .10 * wob) + .02;
  vec2 n = q / r; float w = .26, t = clamp(1. + d / w, 0., 1.);
  float by = d < 0. ? -(1. - sqrt(max(1. - t * t, 0.))) * .55 : .10 * exp(-d * 7.);
  vec2 k = vec2(n.x / asp * .5, -n.y * .5) * by; vec3 c;
  if (d < 0.) { c = vec3(texture(B, uv + k * 1.10).r, texture(B, uv + k).g, texture(B, uv + k * .90).b); c += .20 * t * t * t * abs(dot(n, vec2(.5, .866))); }
  else c = texture(A, uv + k).rgb * (1. - .35 * exp(-d * 12.));
  c = mix(c, vec3(1.), .55 * exp(-d * d * 26000.) * (.25 + .75 * abs(dot(n, vec2(.5, .866)))));
  o = vec4(c, 1.);
}`;

const BLUR = HEAD + `
uniform sampler2D S; uniform vec2 by; uniform float lod;
void main() {
  vec3 c = textureLod(S, uv, lod).rgb * .2;
  for (int i = 1; i < 5; i++) { float w = i == 1 ? .162 : i == 2 ? .118 : i == 3 ? .076 : .044; c += (textureLod(S, uv + by * float(i), lod).rgb + textureLod(S, uv - by * float(i), lod).rgb) * w; }
  o = vec4(c, 1.);
}`;

const GRAIN = `
float rnd(vec2 p, float s) { vec3 q = fract(vec3(p.xyx) * .1031 + s); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bell(vec2 p, float s) { return (rnd(p, s) + rnd(p, s + .17) + rnd(p, s + .39) + rnd(p, s + .71) - 2.) * 1.73; }
vec3 grainy(vec3 c, vec2 at, float amount, float s) {
  float l = dot(c, vec3(.3333));
  vec3 g = vec3(bell(at, s)) * .75 + vec3(bell(at, s + 1.3), bell(at, s + 2.7), bell(at, s + 3.9)) * .35;
  return c + g * amount * (.22 + .78 * sqrt(l) * (1.15 - .6 * l)) + (rnd(at, s + 5.1) - .5) / 255.;
}`;

// The page itself: the wallpaper, then one sheet of liquid glass whose parts melt together where they come close.
const MOST = 14, BEADS = 48;
const GLASS = HEAD + (LITE ? "#define LITE\n" : "") + GRAIN + `
uniform sampler2D S, B, Z;
uniform vec2 size; uniform float dpr, grain, seed, ui, dim; uniform int count;
uniform vec4 box[${MOST}], kind[${MOST}];      // middle and half size; corner, frost, accent, melt
uniform vec4 cur, all, high; uniform float curR;      // all: the part of the page that has glass in it; high: the button in the top corner, apart so the empty page between them stays cheap
uniform vec3 accent;
uniform vec3 bead[${BEADS}]; uniform vec4 dock, sel;
float one(vec2 p, vec4 b, float r) { vec2 q = abs(p - b.xy) - b.zw + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float drop(vec2 p) { vec2 ab = cur.zw - cur.xy; float t = clamp(dot(p - cur.xy, ab) / max(dot(ab, ab), .001), 0., 1.); return length(p - cur.xy - ab * t) - curR; }
float away(vec2 p) {
  float d = 1e4;
  for (int i = 0; i < count; i++) if (box[i].z > .5) d = melt(d, one(p, box[i], kind[i].x), kind[i].w);
  if (curR > .5) d = melt(d, drop(p), 30.);
  return d;
}
vec2 to(vec2 p) { return vec2(p.x / size.x, 1. - p.y / size.y); }
vec3 see(vec2 p, float f) { vec2 u = to(p); return mix(texture(S, u).rgb, texture(B, u).rgb, f); }
void main() {
  vec2 p = vec2(uv.x, 1. - uv.y) * size, t1 = .5 / size;
#ifdef LITE
  vec3 c = texture(S, uv).rgb;
#else
  vec3 m = texture(S, uv).rgb, a1 = texture(S, uv + t1).rgb, a2 = texture(S, uv - t1).rgb, a3 = texture(S, uv + vec2(t1.x, -t1.y)).rgb, a4 = texture(S, uv + vec2(-t1.x, t1.y)).rgb;
  vec3 c = m * .4 + (a1 + a2 + a3 + a4) * .15;
#endif
  c = grainy(c, floor(gl_FragCoord.xy), grain, seed);
  c *= 1. - ui * dim * smoothstep(.45, 1.05, p.y / size.y) * (1. - .35 * p.x / size.x);
  if ((p.x < all.x || p.y < all.y || p.x > all.z || p.y > all.w) && (p.x < high.x || p.y < high.y || p.x > high.z || p.y > high.w)) { o = vec4(c, 1.); return; }
  float d = away(p);
  if (d > 60.) { o = vec4(c, 1.); return; }
  c *= 1. - .30 * exp(-max(d, 0.) / 11.);
  if (d < 1.) {
    float W = 1e-5, frost = 0., tint = 0., least = 0., bulb = 0.;
    for (int i = 0; i < count; i++) if (box[i].z > .5) {
      float w = exp(-max(one(p, box[i], kind[i].x), -12.) / 5.);
      W += w; frost += w * kind[i].y; tint += w * kind[i].z; least += w * 2. * min(box[i].z, box[i].w);
    }
    if (curR > .5) { float w = exp(-max(drop(p), -12.) / 5.); W += w; least += w * 2. * curR; bulb = w; }
    frost /= W; tint /= W; least /= W; bulb /= W;
    float inside = max(-d, 0.), rim = clamp(least * .42, 1., 30.), t = clamp(1. - inside / rim, 0., 1.);
#ifdef LITE
    vec2 n = vec2(away(p + vec2(1.5, 0.)), away(p + vec2(0., 1.5))) - d;
#else
    vec2 n = vec2(away(p + vec2(1.5, 0.)) - away(p - vec2(1.5, 0.)), away(p + vec2(0., 1.5)) - away(p - vec2(0., 1.5)));
#endif
    n /= max(length(n), .001);
    vec2 by = -(1. - sqrt(max(1. - t * t, 0.))) * min(72., least * .95) * n, apart = by * (.10 + .30 * abs(n.x * n.y));
    by -= bulb * (p - (cur.xy + cur.zw) * .5) * .32;
#ifdef LITE
    vec3 g = see(p + by * .55, frost);
#else
    vec3 g = vec3(see(p + by + apart, frost).r, see(p + by, frost).g, see(p + by - apart, frost).b);
#endif
    float grey = dot(g, vec3(.299, .587, .114));
    g = clamp(mix(vec3(grey), g, 1.25), 0., 1.);
    float words = 1. - bulb; float l = dot(g, vec3(.299, .587, .114));
    g *= mix(1., (min(l, .40) + max(l - .40, 0.) * .3) / max(l, .001), words);        // keeps white words readable on bright pictures
    g = mix(g, vec3(.039, .055, .078), words * (.12 + .30 * smoothstep(.6, 1., frost)));
    g = mix(g, accent, tint * .76);
    g += .045 + .035 * (1. - smoothstep(0., 60., inside)) * step(n.y, 0.);
    float facing = abs(dot(n, vec2(.5, .866))), edge = 1. - smoothstep(.6, 1.7, inside);
    g += (.10 + .55 * facing) * edge + .10 * facing * t * t * t;
    if (sel.w > .5) {                                      // the drop under the chosen wallpaper
      float s = one(p, vec4((sel.x + sel.y) * .5, sel.z, (sel.y - sel.x) * .5, sel.w), sel.w);
      if (p.x > dock.x && p.x < dock.y) g += (.20 + .30 * exp(-abs(s) * 1.1) * step(p.y, sel.z)) * smoothstep(.6, -.6, s);
    }
    c = mix(c, min(g, 1.), smoothstep(.6, -.6, d));
    int i = int(floor((p.x - bead[0].x) / 56. + .5));
    if (abs(p.y - dock.z) < dock.w && i >= 0 && i < ${BEADS} && bead[i].z >= 1.) {
      vec2 q = (p - bead[i].xy) / max(bead[i].z, .01); float r = min(dot(q, q), 1.);
      float z = sqrt(max(1. - r, 0.)), f = 1. - z;
      vec2 u = .5 + q * (.30 + .19 * f), z0 = vec2(float(i % 8), float(i / 8));
      vec3 k = vec3(texture(Z, (z0 + u + q * .012 * f) / vec2(8., 6.)).r, texture(Z, (z0 + u) / vec2(8., 6.)).g, texture(Z, (z0 + u - q * .012 * f) / vec2(8., 6.)).b);
      float lit = max(dot(vec3(q, z), normalize(vec3(-.45, -.7, .55))), 0.);
      k = k * (1.05 - .45 * f * f) + .55 * pow(lit, 26.) + .30 * pow(f, 3.) * (.35 + .65 * abs(dot(q, vec2(.5, .866))));
      float cut = smoothstep(dock.x + 2., dock.x + 14., p.x) * (1. - smoothstep(dock.y - 14., dock.y - 2., p.x));
      c = mix(c, min(k, 1.), smoothstep(1., 1. - 2.6 / bead[i].z, sqrt(r)) * cut);
    }
  }
  o = vec4(c + (rnd(gl_FragCoord.xy, seed + 9.) - .5) / 255., 1.);
}`;

// For downloads: takes a picture drawn at twice the size, shrinks it in linear light and adds the grain.
const FINISH = HEAD + GRAIN + `
uniform sampler2D S; uniform float grain; uniform vec2 off;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy), k = i * 2; vec3 c = vec3(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += pow(texelFetch(S, k + ivec2(x, y), 0).rgb, vec3(2.2));
  o = vec4(clamp(grainy(pow(c * .25, vec3(1. / 2.2)), vec2(i) + off, grain, .37), 0., 1.), 1.);
}`;
