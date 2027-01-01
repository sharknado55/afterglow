// The wallpapers. Each is one GLSL function: scene(p) gives linear light at p, where p.y runs -1 (top) to 1 (bottom).
// N(k,p) is smooth noise, pal(t) reads the wallpaper's colours, R[] holds its random numbers.
// Things move with go(speed) inside a sine, run(speed, period) for anything else that repeats, and sway(speed) where nothing does.
// On the page all three are just time times speed. In a looping video each one ends where it began (see video.js).
const BURN = [[0,"#010104"],[.10,"#070414"],[.20,"#1f0a48"],[.33,"#2413a8"],[.48,"#1b3cff"],[.63,"#2389ff"],[.77,"#6cc8ff"],[.89,"#c8f0ff"],[1,"#fbfeff"]];

const COMMON = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv; out vec4 o;
uniform float T, asp, zoom, hue, twist, liquid, flip, px, day;
uniform vec2 M, org, at;
uniform vec4 tile;
uniform vec4 hand;                     // the pointer: where it is, how much it counts, how far it is pressed
uniform sampler2D F, L;
uniform vec3 W[28];
uniform vec4 R[52];
uniform vec4 rip[4];
const float TAU = 6.2831853;
const vec3 EMBER = vec3(1., .30, .09);
#ifdef LOOP
uniform float S, LEN;                  // how far through the loop, 0 to 1, and how long it lasts
float laps(float c, float per) { float n = c * LEN / per; return abs(n) < .3 ? 0. : sign(n) * max(1., floor(abs(n) + .5)); }
#define run(c, per) (T * (c) + S * (per) * laps(c, per))
#define sway(c) (T * (c) + (c) * LEN / TAU * sin(TAU * S))
#else
const float S = 0.;
#define laps(c, per) 0.
#define run(c, per) (T * (c))
#define sway(c) (T * (c))
#endif
#define go(c) run(c, TAU)
float ss(float a, float b, float x) { return smoothstep(a, b, x); }
float gs(float x, float w) { x /= w; return exp(-x * x); }
float Nd(int k, vec2 p, vec2 d) {      // the same noise while it drifts by d
  float s = 0.;
  for (int i = 0; i < 7; i++) { vec3 w = W[k * 7 + i]; s += sin(w.x * p.x + w.y * p.y + w.z + go((float(i) - 3.) * .11 + dot(w.xy, d))); }
  return s * .3402;
}
float N(int k, vec2 p) { return Nd(k, p, vec2(0.)); }
vec2 ax(vec2 p, float deg) { float a = radians(deg), c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, -p.x * s + p.y * c); }
vec2 dry;                              // where a pixel is before the water moves the picture, for things that stay put
vec2 push(vec2 p) {                     // what the water does to a point of the screen
  p -= texture(F, vec2(p.x / asp * .5 + .5, .5 - p.y * .5)).xy * liquid;
  for (int i = 0; i < 4; i++) {        // rings running out from a tap
    if (rip[i].w < .004) continue;
    vec2 q = p - rip[i].xy; float r = length(q) + 1e-4, w = r - rip[i].z;
    p -= q / r * rip[i].w * exp(-w * w * 40.) * sin(w * 20.) * .11 * liquid;
  }
  return p;
}
vec3 pal(float t) { return pow(textureLod(L, vec2(clamp(t, 0., 1.) * .999 + .0005, .5), 0.).rgb, vec3(2.2)); }
`;

const MAIN = `
vec3 turn(vec3 c, float h) {           // turns the hue without changing how light a colour looks
  if (abs(h) < .001) return c;
  vec3 l = pow(max(mat3(.4122214708,.2119034982,.0883024619,.5363325363,.6806995451,.2817188376,.0514459929,.1073969566,.6299787005) * c, 0.), vec3(1. / 3.));
  vec3 k = mat3(.2104542553,1.9779984951,.0259040371,.7936177850,-2.4285922050,.7827717662,-.0040720468,.4505937099,-.8086757660) * l;
  float s = sin(h), q = cos(h);
  k.yz = vec2(k.y * q - k.z * s, k.y * s + k.z * q);
  l = mat3(1.,1.,1.,.3963377774,-.1055613458,-.0894841775,.2158037573,-.0638541728,-1.2914855480) * k;
  return clamp(mat3(4.0767416621,-1.2684380046,-.0041960863,-3.3077115913,2.6097574011,-.7034186147,.2309699292,-.3413193965,1.7076147010) * (l * l * l), 0., 1.);
}
vec3 see(vec2 at01) {                 // the picture at one point of the canvas
  vec2 u = tile.xy + at01 * tile.zw;
  vec2 p = vec2((u.x * 2. - 1.) * asp, 1. - 2. * u.y);
  if (flip > .5) p.y = 2. * u.y - 1.;
  dry = p; p = push(p);
  if (abs(twist) > .001) {             // a wallpaper arriving or leaving winds up around the tap
    vec2 q = p - org; float r = length(q), a = twist * 1.5 * exp(-r * r * .7), c = cos(a), s = sin(a);
    p = org + mat2(c, s, -s, c) * q * (1. + .35 * twist); dry = org + mat2(c, s, -s, c) * (dry - org) * (1. + .35 * twist);
  }
  p = p / zoom + M * .03 + at; dry = dry / zoom + M * .03 + at;
  vec3 c = clamp(scene(p), 0., 1.);
  return turn(c, hue);
}
uniform sampler2D P; uniform float aa;
void main() {                          // aa: how many looks a pixel on an edge gets, or 0. P is then the picture as it was drawn with one look each
  int n = 1; vec2 dot1 = vec2(0.);
#ifdef LETTERED
  if (aa > .5) { o = vec4(texelFetch(P, ivec2(gl_FragCoord.xy), 0).rgb, 1.); return; }      // letters come with smooth edges, and nearly every pixel of them is one
#endif
  if (aa > .5) {
    ivec2 i = ivec2(gl_FragCoord.xy), e = textureSize(P, 0) - 1; vec3 c = texelFetch(P, i, 0).rgb, d = vec3(0.);      // an edge is a sudden step; a soft slope has the same step on both sides and is left alone
    for (int k = 0; k < 2; k++) { ivec2 q = ivec2(1 - k, k); d = max(d, abs(texelFetch(P, min(i + q, e), 0).rgb + texelFetch(P, max(i - q, ivec2(0)), 0).rgb - 2. * c)); }
    if (max(d.r, max(d.g, d.b)) < .045) { o = vec4(c, 1.); return; }
    n = int(aa); dot1 = 1. / vec2(e + 1);
  }
  vec3 s = vec3(0.);
  for (int k = 0; k < n; k++) { float f = float(k); s += see(uv + (n == 1 ? vec2(0.) : vec2((f + .5) / aa - .5, fract((f * 2. + .5) / aa) - .5) * 1.15) * dot1); }
  o = vec4(pow(s / float(n), vec3(1. / 2.2)), 1.);
}`;

// ---------- two built around an afterburner. The maker uses them too: with MADE they take their numbers from a recipe and hand over a brightness ----------
const JET = `
const vec3 INK = vec3(.0002, .0004, .0012), NAVY = vec3(.004, .016, .085), BLUE = vec3(.012, .11, 1.), SKY = vec3(.07, .40, 1.), ICE = vec3(.60, .86, 1.);
float rn(float n) { return fract(sin(n * 91.17 + 3.1) * 4375.5453); }
float flicker() { return 1. + .09 * sin(go(9.)) + .06 * sin(go(14.3) + 1.); }
`;
const MACH = JET + `
#ifdef MADE
#define GAP mix(.40, .15, FINE)
#define SWEEP mix(.72, 1.55, R[3].x)
#define DEPTH mix(.20, .46, R[3].y)
#define FLAMES (R[3].z < .2 ? 1. : R[3].z < .75 ? 2. : 3.)
#define OWN floor(R[3].w * 50.)
#else
#define GAP .235
#define SWEEP 1.16
#define DEPTH .36
#define FLAMES 2.
#define OWN 0.
#endif
#ifdef LOOP
#define KINDS max(abs(laps(.32, 1.)), 1.)
#else
#define KINDS 24.
#endif
vec4 beam(vec2 q, float w0, float len, float ph) {      // q.x across, q.y back from where it starts: threads of fire racing away through long diamonds
  float u = q.y / len; if (u < 0. || u > 1. || abs(q.x) > w0 * 5.) return vec4(0.);
  q.x += w0 * (1.1 * u * Nd(0, vec2(ph, q.y * 1.3), vec2(0., -2.2)) + .35 * sqrt(u) * Nd(1, vec2(ph, q.y * 2.1), vec2(0., -3.6)));
  float x = abs(q.x), lick = Nd(1, vec2(q.x * 7. + ph, q.y * 1.5), vec2(0., -3.4)), w = max(w0 * pow(1. - u, .5) * (1. + .16 * lick * ss(0., .35, u)), 1e-4), e = x / w, aa = px / w * 1.2;
  float c = pow(u, .86) * 8. + .40 + .05 * sin(go(5.) + ph) + .03 * sin(go(8.3)), k = abs(c - floor(c + .5)) * 2., fade = pow(1. - u, 1.1) * (.92 + .08 * sin(go(11.) + ph * 3.));
  float th = q.x / w * 4.6 + ph + 1.9 * Nd(1, vec2(q.x * 3., q.y * .9), vec2(0., -4.2)), fil = pow(.5 + .5 * sin(th), 7.) + .7 * pow(.5 + .5 * sin(th * 1.9 + 2. + 1.3 * lick), 9.);
  float gust = .70 + .42 * sin(q.y * 7. - go(13.) + ph + lick) * ss(0., .25, u), body = 1. - ss(.80 - aa - .25 * u, 1. + aa, e), dd = e / .60 + k * 1.55, dia = 1. - ss(.92 - aa * 2., 1. + aa * 2., dd);
  vec3 col = BLUE * (.45 + .45 * fade) + SKY * max(.30 * (1. - e * e) * gust, -.2) + SKY * gs(e - .95, .13 + aa) * .55 * gust + mix(SKY, ICE, fade) * fil * (.30 + .75 * fade) * gust + ICE * gs(e - k * 1.15, .06 + aa) * .35 * fade;
  col += (ICE * .55 * dia + (ICE + .9) * exp(-dd * dd * 1.6) * 1.25) * (.12 + .95 * fade);
  return vec4(max(col, 0.) * (.22 + .80 * fade), body * ss(0., .18, 1. - u + .10 * lick * u));
}
// one swept blade: dep is how deep a point lies behind its front edge, hot how much of the fire it sees
vec3 plate(float dep, float x, float hot, float tip, float side, float wave, float sheen) {
  vec3 f = INK + NAVY * side * tip * (.42 * exp(-dep * 4.5) + .16 * max(sheen, 0.));
  f += (BLUE * (.75 * exp(-dep * 13.) + .35 * exp(-dep * 42.)) * hot + vec3(.16, .03, .80) * .06 * exp(-dep * 7. - x * 1.2) * tip) * side * tip;
  return f + (ICE * 1.25 * hot + SKY * .30 * tip * wave + BLUE * .10) * tip * side * (gs(dep - .004, .0030 + px) + .30 * exp(-dep * 85.));
}
vec3 mach(vec2 q) {                    // q.y runs forward, along the flight
  float x = sqrt(q.x * q.x + .0009) - .012, s = sign(q.x), y = q.y, side = mix(.42, 1., ss(-.02, .02, q.x)), glow = flicker(), sw = SWEEP, tail = .66 - DEPTH, many = FLAMES, under = 1. - ss(-px, px, (y - .66 + sw * x) / sqrt(1. + sw * sw));      // nothing shows ahead of the first blade
  float mv = run(.32, 1.), st = floor(mv), fr = mv - st, a = 1e9; vec3 col = INK + NAVY * .35 * exp(-length(q) * 1.4);
  for (int i = 0; i < 13; i++) {       // blades sliding out from under the first one, every next one on top. Each leaves it lying parallel and then opens
    float h = float(i) + fr - 1., id = mod(float(i) - st, KINDS) + OWN, y0 = tail + .16 - GAP * h - .010 * h * h, w = sw + (.36 * rn(id * 1.7 + 2.) - .10 + .05 * h) * ss(0., 1.7, h - .16 / GAP), span = (1.05 + .9 * rn(id + 20. + s)) * (1. - .015 * h), d = (y - y0 + w * x) / sqrt(1. + w * w);
    float on = (1. - ss(-px, px, d)) * under; if (on <= 0.) continue;
    float hot = exp(-x * 3. - abs(y0 + .25) * .8) * glow, tip = 1. - ss(span * .25, span, x), wave = .62 + .75 * pow(.5 + .5 * sin(x * 3.2 - go(2.4) + id * 1.1), 4.);
    col = mix(col, plate(max(-d, 0.), x, hot, tip, side, wave, .5 + .5 * N(0, vec2(x * .8 + id, d * 2.))), on);
  }
  for (int i = 0; i < 3; i++) {        // the fire
    if (float(i) >= many) break;
    float at0 = (float(i) - .5 * (many - 1.)) * .132; vec2 b = vec2(q.x - at0, tail - sw * abs(at0) + .05 - y); a = min(a, abs(q.x - at0)); b.x += .035 * M.x * b.y * b.y;
    float u = b.y / 2.7, o = max(abs(b.x) - .015, 0.); col += (BLUE * .34 * exp(-o * 13.) + vec3(.011, .002, .056) * exp(-o * 4.)) * ss(-.06, .05, u) * exp(-max(u, 0.) * 2.6) * glow;
    vec4 v = beam(b, .040, 2.7, float(i) * 3.7); col = mix(col, v.rgb, v.a);
  }
  float n = sqrt(1. + sw * sw), d = (y - .66 + sw * x) / n, e = (y - tail + sw * x) / n, on = (1. - ss(-px, px, d)) * ss(-px, px, e), in0 = max(e, 0.);      // the first blade lies on top, and the fire comes out from under it
  col *= mix(1., .35 + .65 * ss(0., .10, -e), step(e, 0.) * ss(.03, .10, a));
  float near = exp(-a * a * 190.) * glow, by = exp(-a * 7.) * glow; vec3 f = plate(max(-d, 0.), x, .55 * exp(-x * 2.2), 1. - ss(.5, 1.9, x), side, .8 + .5 * pow(.5 + .5 * sin(x * 3.2 - go(2.4)), 4.), .5 + .5 * N(0, vec2(x * .8, d * 2.)));
  f += BLUE * (.55 * by * exp(-in0 * 11.) + .9 * near * exp(-in0 * 20.)) + SKY * near * .9 * exp(-in0 * 45.) + (ICE * (1.7 * near + .55 * by) + 1.1 * near + SKY * .16 * (1. - ss(.3, 1.5, x)) * side) * (gs(in0 - .003, .0032 + px) + .25 * exp(-in0 * 70.));
  return mix(col, f, on) + (ICE * .55 + SKY * .5) * near * exp(-abs(e) * 30.) * (1. - on);
}
`;
const CORE = JET + `
#ifdef MADE
#define RINGS floor(mix(3., 8.99, FINE))
#define TURN vec2(mix(.28, .54, R[3].x), -mix(.16, .52, R[3].y))
#define PLATES floor(mix(20., 44., R[3].z))
#define MOST 12
#else
#define RINGS 6.
#define TURN vec2(.40, -.36)
#define PLATES 34.
#define MOST 10
#endif
#if defined(MADE) && !defined(GLOW) && !defined(DOTS)
#define STEPS 8                        // these finishes look at every point several times
#else
#define STEPS 14
#endif
const vec3 KEY = vec3(-.62, .62, .48), LIP = vec3(.03, .24, 1.), JETS = vec3(.018, .20, 1.); const float END = -2.64;
float hit(vec3 o, vec3 d, float z0, float r0, float z1, float r1, float way) {      // where a ray meets a ring that runs from z0 back to z1
  float s = (r0 - r1) / (z0 - z1), q = r0 + s * (o.z - z0), A = dot(d.xy, d.xy) - s * s * d.z * d.z, B = dot(o.xy, d.xy) - s * d.z * q, D = B * B - A * (dot(o.xy, o.xy) - q * q); if (D < 0.) return 1e9;
  float t = (way * sqrt(D) - B) / A, z = o.z + t * d.z; return t > 0. && z <= z0 && z >= z1 ? t : 1e9;
}
float rad(float i) { return .965 * pow(.419, min(i / RINGS, 1.)) * pow(.70, max(i - RINGS, 0.)); }      // past the last big ring, four small flat ones close it down to the hottest point
float back(float i) { float j = max(i - RINGS, 0.); i = min(i / RINGS, 1.); return -1.56 * i - 1.08 * i * i - .03 * j; }
vec3 fire(vec2 v) {                    // the far end, seen through the rings
  float q = length(v), a = atan(v.y, v.x); vec2 u = v / max(q, 1e-3);
  float net = exp(-8. * abs(N(0, v * 1.7 + .35 * vec2(N(1, v * 1.1), N(1, v.yx * 1.3 + 3.))))) + .6 * exp(-9. * abs(Nd(1, v * 1.25 + 5., vec2(.5, .3)))), th = pow(.5 + .5 * sin(a * 15. + 2.2 * Nd(1, u * 1.2, vec2(.8, .6)) + q * 2. - go(3.)), 5.) * ss(.12, .5, q);
  return BLUE * .75 + SKY * (.35 + .75 * net) + ICE * (.8 * net * th + .55 * th) * ss(1.1, .3, q) + (ICE + .7) * 1.5 * exp(-q * q * 5.5);
}
vec3 core(vec2 c) {                    // c.x, c.y on the screen, 0 in the middle of the mouth
  float ya = TURN.x + .10 * M.x + .035 * sin(go(.33)), pt = TURN.y - .08 * M.y + .025 * sin(go(.47) + 1.), cy = cos(ya), sy = sin(ya), cp = cos(pt), sp = sin(pt), glow = flicker(), best = 1e9, many = RINGS, total = many + 4., seen = total, lead = 1. - .63 * (1. - pow(.419, 1. / many)); int which = -1;
  mat3 view = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(1., 0., 0., 0., cp, sp, 0., -sp, cp); vec3 o = view * vec3(0., 0., 3.6), d = view * normalize(vec3(c, -2.55));
  if (length(o.xy + d.xy * (END - o.z) / d.z) > .42) seen = many;      // the small rings only matter to a ray that gets that far
  float r0 = .965, z0 = 0., shrink = pow(.419, 1. / many);
  for (int i = 0; i < MOST; i++) {
    float h = float(i); if (h >= seen) break; float z1 = back(h + 1.), t = hit(o, d, z0, r0, z1, r0 * (h < many ? lead : .84), 1.); if (t < best) { best = t; which = i; }
    r0 *= h < many ? shrink : .70; z0 = z1;
  }      // the inside of each ring
  float ts = hit(o, d, 0., 1.03, -2.4, 1.42, -1.); if (ts < best) { best = ts; which = 50; }
  r0 = .965; float hi = 1.03;
  for (int i = 0; i <= MOST; i++) {    // the steps between them, and the fire at the end
    float h = float(i); if (h > seen) break; float t = (back(h) - o.z) / d.z, r = length(o.xy + t * d.xy), lo = h < total ? r0 : 0.; if (t > 0. && t < best && r <= hi + .003 && r >= lo - .003) { best = t; which = h < total ? 20 + i : 40; }
    hi = r0 * (h < many ? lead : .84); r0 *= h < many ? shrink : .70;
  }
  vec3 col = INK + NAVY * .16 * exp(-length(c + vec2(1.2, .55))), x = o + d * best; float r = length(x.xy), a = atan(x.y, x.x); vec2 u = x.xy / max(r, 1e-4); vec3 tg = vec3(-u.y, u.x, 0.);
  if (which >= 0 && which < 20) {      // overlapping plates, lit by the fire behind them
    float h = float(which), k = min(h / (many - 1.), 1.), small = step(many, h), g = a / TAU * (PLATES - 2. * h) + .37 * h, id = floor(g), f = g - id, z = (back(h) - x.z) / (back(h) - back(h + 1.));
    vec3 n = normalize(vec3(-u, .10) + tg * (f - .5) * .42 + vec3(0., 0., .035 * sin(x.z * 40.) * ss(0., .5, k))), L = vec3(0., 0., END + .25) - x; float l = length(L), fall = (1. - .62 * small) / (1. + l * l * 2.6); L /= l;
    col = INK + (BLUE * 1.7 * max(dot(n, L), 0.) + BLUE * .30) * fall * (.88 + .12 * rn(id + 17. * k)) + mix(SKY, ICE, k) * pow(max(dot(reflect(d, n), L), 0.), 5.) * .75 * fall + SKY * pow(k, 3.) * fall * 1.1;
    col *= (.62 + .38 * ss(-.02, .20, f) * ss(1.02, .86, f)) * (.60 + .40 * ss(0., .55, z) + .25 * z) * glow;
    col += mix(LIP, ICE, .7 * k) * (.16 + .55 * k) * (.55 * gs(z, .07 + .05 * k) + .45 * exp(-z * 5.)) * (.45 + .55 * max(dot(vec3(u, 0.), KEY), 0.) + .4 * k) * (1. - .35 * small);
  } else if (which >= 20 && which < 40) {                    // a step faces away from the fire
    float h = float(which - 20), k = min(h / (many - 1.), 1.), lo = rad(h), hi = which == 20 ? 1.03 : rad(h - 1.) * (h <= many ? lead : .84), w = (r - lo) / (hi - lo); col = INK + BLUE * (.02 + .22 * k) + mix(LIP, ICE, .6 * k) * (.10 + .50 * k) * exp(-w * 2.6) * glow * (which == 20 ? .35 : 1.);
    if (which == 20) col += (SKY * .22 + NAVY * 2.) * pow(max(dot(vec3(u, 0.), KEY), 0.), 2.) * gs(w - .6, .35);
  } else if (which == 40) col = fire(x.xy / rad(total)) * glow;
  else if (which == 50) {              // the outside, dark satin
    float g = a / TAU * 30., id = floor(g), f = g - id; vec3 n = normalize(vec3(u, .16) + tg * (f - .5) * .55); float df = max(dot(n, KEY), 0.);
    col = INK + (NAVY * .85 * df * (.6 + .4 * rn(id)) + vec3(.08, .136, .256) * pow(max(dot(reflect(d, n), KEY), 0.), 9.)) * (.25 + .75 * ss(0., .05, f) * ss(1., .96, f)) * exp(x.z * .55);
    col += SKY * .16 * pow(1. - max(dot(-d, normalize(vec3(u, .16))), 0.), 4.) * exp(x.z * 1.2) + SKY * .25 * gs(x.z, .014) * (.25 + .75 * df);
  }
  if (x.z < END + .02 && which != 50) col += (SKY * .8 + ICE * .7) * exp(-r * r * 60.) * glow;      // light spilling from the hottest point
  float A = dot(d.xy, d.xy), B = dot(o.xy, d.xy), D = B * B - A * (dot(o.xy, o.xy) - .8464);      // the jet: a volume of light that leaves the engine and passes us
  if (D > 0.) {
    float sq = sqrt(D), t0 = max((-B - sq) / A, .05), t1 = min(min((sq - B) / A, best), 9.); vec3 sum = vec3(0.);
    if (t1 > t0) {
      float dt = (t1 - t0) / float(STEPS), j = .5;
#if STEPS > 8
      j = fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584))));
#endif
      for (int i = 0; i < STEPS; i++) {
        vec3 x = o + d * (t0 + dt * (float(i) + j)); float z = x.z - END, r = length(x.xy), w = mix(.42, .80, ss(-.2, 2.6, z)) - .07 * max(z - 2.6, 0.); if (z < .5 || r > w * 1.2) continue;
        float an = atan(x.y, x.x), tw = Nd(1, vec2(x.x * 1.1 - x.y * .7, z * .42), vec2(0., -2.8)), e = r / max(w * (1. + .05 * tw * ss(.8, 2.5, z)), .05), c = z / 1.02 - .05 + .04 * sin(go(5.)), k = abs(c - floor(c + .5)) * 2.;
        float fil = (pow(.5 + .5 * sin(an * 5. + 2. * tw), 9.) * 2.2 + pow(.5 + .5 * sin(an * 8. - 2.6 * tw + z), 12.) * 1.6) * ss(.05, .50, e), body = 1. - ss(.30, 1., e);
        sum += (JETS * body * (.30 + .9 * fil) + (JETS * 1.7 + SKY * .35) * gs(e - .70, .15) * (.10 + .62 * fil) * (.75 + .5 * sin(z * 4. - go(12.) + tw)) + vec3(.10, .95, 1.9) * exp(-pow(e / .30 + k * 1.7, 2.) * 1.5)
          + JETS * 2.1 * exp(-pow(e / .55 + k * 1.1, 2.) * 1.4) + JETS * .5 * gs(e - k * .95, .22) * body) * exp(-max(z - 1., 0.) * .46) * ss(.5, 2.2, z);
      }
      col = col * exp(-dot(sum, vec3(.12)) * dt) + sum * dt * .62 * glow;
    }
  }
  return col;
}
`;

// ---------- four moody ones. The maker uses them too: with MADE they take their numbers from a recipe ----------
const VIGIL = `
#ifdef MADE
#define WALLS floor(mix(3., 9.99, FINE))
#define WIDE mix(.70, 1.45, R[3].x)
#define SWAY mix(.55, 1.55, R[3].y)
#define OWN (R[3].z * TAU)
#define K1 1.3
#if defined(SATIN) || defined(CHROME) || defined(VELVET)
#define SOFT                           // these feel their way over the surface in small steps, and would trip over a sharp edge
#endif
#else
#define WALLS 6.
#define WIDE 1.
#define SWAY 1.
#define OWN 0.
#define K1 1.
#endif
float vigil(vec2 q) {                  // dark walls, one in front of another, each with a gap in it. The light is behind the last one
#ifdef SOFT
  float w = .018;
#else
  float w = max(px * 1.4, .0015);
#endif
  float see = 1., dim = 1., v = 0., breath = .80 + .20 * sin(go(.31));
  for (int i = int(WALLS) - 1; i >= 0; i--) {              // from the nearest back
    float k = float(i), n = k * 6. / WALLS, y = q.y - .05 * k * sin(k * 1.9), late = go(.31) - k * .55, a = y * 1.5 + n * .26 + OWN + .25 * sin(late), b = y * 3.1 - k * .9 - go(.31) + OWN * 2.;
    float mid = SWAY * (.20 * sin(a) + .05 * sin(b)) + (.035 * n) * sin(k * 2.2 + OWN) + .022 * n * M.x, sl = SWAY * (.30 * cos(a) + .155 * cos(b));
    float gap = WIDE * (.075 + .105 * n + .022 * n * n) * (1. + .16 * sin(late)) * (.35 + .65 * exp(-y * y * (.9 - .09 * n)));
    float x = q.x - mid, side = x < 0. ? -1. : 1., d = (abs(x) - gap) / sqrt(1. + sl * sl), on = ss(-w, w, d);
    if (on > 0.) {
      float D = max(d, 0.), near = exp(-y * y * .75), deep = exp(-n * .27), turn1 = side < 0. ? 1. : .55, uneven = 1. + .16 * N(1, (vec2(D * 5., y * .9) + k * 2.) * K1);
      float lit = deep * near * turn1 * (.42 * exp(-D * 3.0) + .40 * exp(-D * 15.)) * uneven + .060 * exp(-D * 1.1) * near + deep * near * turn1 * .55 * gs(D - .003, .004 + px);
      v += see * on * dim * lit * breath; see *= 1. - on;
    }
    dim *= 1. - .30 * exp(-max(-d, 0.) * 8.) * (1. - on);
    if (see < .004) break;
  }
  vec2 f = vec2(q.x * 2.2 - .5 * q.y, q.y * .9); f += .30 * vec2(N(0, f), N(0, f.yx + 3.));      // fog drifting across the light
  float haze = ss(-.75, .85, N(1, f * 1.3 * K1) + .45 * N(0, f * 3.1 + 2.)), core = exp(-pow(q.y + .10, 2.) * 2.6);
  v += see * dim * (.13 + 1.10 * core * (.46 + .54 * haze)) * breath;
  return v + .085 * exp(-dot(q * vec2(1.5, .75), q * vec2(1.5, .75)) * 1.6) * breath * (.7 + .5 * haze);      // it hangs in the air in front as well
}
`;
const UMBER = `
#ifdef MADE
#define BRUSH mix(.42, .15, FINE)
#define TALL mix(.55, 1.45, R[3].x)
#define LONG mix(.75, 1.45, R[3].y)
#define OWN (R[3].z * TAU)
#define BAND mix(.75, 1.6, R[3].w)
#define COAT float
#if defined(SATIN) || defined(CHROME) || defined(VELVET)
#define SOFT                           // these feel their way over the surface in small steps, and would trip over a sharp edge
#endif
#else
#define BRUSH .27
#define TALL 1.
#define LONG 1.
#define OWN 0.
#define BAND 1.
#define COAT vec3
#endif
vec4 rnd4(vec2 c) { vec4 h = fract(vec4(c.xyxy) * vec4(.1031, .1030, .0973, .1099)); h += dot(h, h.wzxy + 33.33); return fract((h.xxyz + h.yzzw) * h.zywx); }
COAT paint(vec2 c, vec4 h) {           // the colour a brush picks up. c.x runs along the sweep and c.y across it
  float n = .55 * sin(1.1 * c.x + 1.9 * c.y + go(.31) + OWN) + .45 * sin(2.3 * c.x - 1.4 * c.y + 2.), m = .55 * sin(1.7 * c.x + 3.7 * c.y - go(.31) + 1.) + .45 * sin(2.9 * c.x - 5.3 * c.y + 4. + OWN), k = h.x - .5, t = c.y + .07 * n + (h.y - .5) * .13;
  float along = exp(-pow(c.x + .05 + .15 * sin(go(.31)), 2.) * .62), light = gs(t + .02, (.155 + .05 * m) * BAND) * along * (1. + .25 * n) + k * .20, low = ss(-.2, 1., m + k), under = gs(t - .37 * BAND - .08 * m, .15) * ss(-.7, .8, n + k), over = gs(t + .60 * BAND, .18) * ss(-.2, .9, m + k), seam = gs(t - .185 * BAND, .050 + .02 * n) * along * ss(-.8, .2, m - k) * .95;
#ifdef MADE
  float v = mix(mix(mix(.03, .12, low), .28, under), .19, over); v = mix(mix(mix(v, .60, ss(.10, .36, light)), .76, ss(.34, .66, light)), .98, ss(.76, 1.06, light + .10 * gs(t + .06, .06)));
  return mix(v, .50, step(.4, seam));
#else
  vec3 col = mix(vec3(.0018, .0019, .0016), vec3(.0036, .0098, .0066), low); col = mix(col, vec3(.0095, .044, .027), under); col = mix(col, vec3(.0050, .020, .0125), over);
  col = mix(col, vec3(.085, .030, .008), ss(.10, .36, light)); col = mix(col, vec3(.400, .165, .030), ss(.34, .66, light)); col = mix(col, vec3(.740, .560, .330), ss(.76, 1.06, light + .10 * gs(t + .06, .06)));
  return mix(col, vec3(.150, .007, .006), seam);
#endif
}
COAT umber(vec2 q, out vec2 g, out float wet, out float streak) {      // the paint, which way it leans, how wet it is and how light the hairs of the brush left it
  float a = 1.55 * LONG * q.x + go(.31) + OWN, b = 3.2 * LONG * q.x - go(.31) + 1.2 * q.y;                      // one long wave, with a smaller one riding on it
  float sl = TALL * LONG * (.57 * cos(a) + .22 * cos(b)); vec2 f = vec2(q.x + .22 * q.y, (q.y + TALL * (.37 * sin(a) + .07 * sin(b))) / sqrt(1. + .45 * sl * sl)), dir = normalize(vec2(1., -sl)), side = vec2(-dir.y, dir.x);
  COAT col = COAT(0.); g = vec2(0.); wet = 0.; streak = 0.; float see = 1., size = BRUSH * .66 * .66 * .66 * .66; int first = 4;
#ifdef SOFT
  first = 1; size = BRUSH * .66;       // broad strokes only
#endif
  for (int l = first; l >= 0 && see > .02; l--) {              // five brushes, from the finest on top to the widest, until the canvas is covered
    float fl = float(l), reach = 6.4 - .35 * fl; vec2 cell = vec2(size * reach, size), off = vec2(.37, .21) * fl, at0 = f / cell + off, id0 = floor(at0 - vec2(.5, 0.));      // a stroke never reaches past the middle of the next cell, so two columns are enough
    for (int j = 5; j >= 0 && see > .02; j--) {
      vec2 id = id0 + vec2(j % 2, j / 2 - 1); vec4 h = rnd4(id + 71. * fl + 200.);
      vec2 c = id + .5 + (h.xy - .5) * vec2(.44, .7); float age = fract(run(.06, 1.) + h.z), life = ss(0., .25, age) * ss(1., .70, age);      // every stroke is laid down, slides on and is painted over
      vec2 u = at0 - c; u.x -= (age - .5) * .28; if (abs(u.y) > .85 || abs(u.x) > .74) continue;
      vec4 h2 = rnd4(id.yx + 37. * fl + 500.); if (l > 1 && h2.w > .62) continue;
      u.y += (h.w - .5) * .7 * u.x * u.x + .10 * sin(u.x * 4. + h.x * 6.);
      float wide = (.34 + .22 * h2.x) * (.30 + .70 * life), len = .60 * life + .02, v = u.y / wide;
      if (abs(v) > 1.05 || abs(u.x) > len + .12) continue;
      float f1 = v * 9. + h2.y * 40. + .8 * sin(u.x * 5. + h.w * 6.), f2 = v * 23. + h2.z * 40. + .9 * sin(u.x * 4.), f3 = v * 51. + h.w * 40., fine = ss(.0040, .0012, px / size * .1);
      float hair = .5 * sin(f1) + .32 * sin(f2) + .18 * sin(f3) * fine, tail = u.x + .07 * hair + .05 * v * v;
      float on = ss(1., .90 - px / (wide * size), abs(v)) * ss(len, len - .05, tail) * ss(-len - .02, -len + .03, u.x - .03 * v * v + .02 * hair);
      on *= mix(1., ss(-.15, .25, hair + .35 - .75 * ss(.1, 1., tail / len)), ss(-.2, .5, tail / len));                  // the brush runs dry
#ifdef SOFT
      on = ss(1., .50, abs(v)) * ss(len, len - .16, tail) * ss(-len, -len + .16, u.x);
#endif
#if defined(MADE) && !defined(SOFT)
      if (on < .5) continue; on = see;                     // halfway between two colours of a recipe lies a third, so here a stroke covers or it doesn't
#else
      if (on < .003) continue; on *= .95 * see;
#endif
      see -= on; float ridge = .30 * cos(f1) + .42 * cos(f2) + .35 * cos(f3) * fine + 1.7 * v * v * v * v * v, thick = 1. + .30 * hair; COAT k = paint((c - off) * cell + vec2(u.x * cell.x * .75, 0.), h2);
#ifndef MADE
      k *= thick;
#endif
      col += on * k; streak += on * thick; g += on * (side * ridge + dir * ss(len - .08, len, tail)); wet += on * (.4 + .6 * h2.w);
    }
    size /= .66;
  }
  if (see > .02) { col += see * .7 * paint(f, vec4(.5)); streak += see; }
  return col;
}
`;
const TEMPEST = `
#ifdef MADE
#define CUTS mix(34., 104., FINE)
#define WIND (mix(.45, 1.25, R[3].x) * (R[3].y < .5 ? -1. : 1.))
#define ROOM mix(.45, .85, R[3].z)
#define K1 1.35
#else
#define CUTS 66.
#define WIND -.95
#define ROOM .62
#define K1 1.
#endif
float puff(float n) { return sqrt(n * n + .012); }                        // round on top, with a crease where two meet
float cloud(vec2 o) {                  // how far the storm stands out. o is measured from its middle, and everything is wound around that
  float r2 = dot(o, o) + .03, a = WIND * log(r2) + .10 * sin(go(.31)), c = cos(a), s = sin(a); vec2 w = vec2(o.x * c + o.y * s, o.y * c - o.x * s); w += .16 * vec2(N(0, w * 1.1), N(0, w.yx * 1.1 + 4.));
  return .55 * puff(Nd(0, w * 1.35, vec2(.05, .01))) + .30 * puff(Nd(1, w * 1.35 * K1, vec2(.07, .0))) + .16 * puff(Nd(1, w * 3.1 * K1 + 3., vec2(.05, .02))) + .07 * puff(Nd(1, w.yx * 6.3 * K1 + 1., vec2(.03, .02)));
}
float cut(float c, float tone, float w) {                                 // one set of lines. The brighter the place, the wider the cut
  float f = abs(fract(c) - .5) * 2., e = clamp(w * 2., .02, 1.);
  return mix(ss(1. - tone - e, 1. - tone + e, f) * ss(.03, .12, tone), tone, ss(.35, .7, w));
}
float lamp(vec2 o, vec2 from) {        // how much light reaches a place. from: the way to the light
  float r = sqrt(dot(o, o) + .004); return (.10 + 1.25 * gs(r - ROOM, .52) * (.45 + .55 * dot(o / r, normalize(from)))) * (1. + .14 * sin(go(.31))) * ss(.02, .40, r);
}
vec2 tempest(vec2 o, vec2 from) {      // how light a place is, and whether a line is cut there
  const float E = .008; float r = sqrt(dot(o, o) + .004), h = cloud(o); vec2 g = vec2(cloud(o + vec2(E, 0.)) - h, cloud(o + vec2(0., E)) - h) / E;
  vec3 n = normalize(vec3(-g * 1.25, 1.)); from *= .877;
  float lit = max(dot(n, normalize(vec3(from, .42))), 0.), back = max(dot(n, normalize(vec3(-from * 1.09, .15))), 0.), low = ss(.10, .62, h), tone = clamp((1.55 * lit * lit * lit * low + .16 * back * back + .02) * lamp(o, from), 0., .93);
  float c = (r - .30 * h) * CUTS, wc = length(o / r - .30 * g) * CUTS * px;                                       // the lines run round the middle and bend over the form
  float d = (o.x * .86 - o.y * .50 + .26 * h) * CUTS * .92, wd = length(vec2(.86 + .26 * g.x, -.50 + .26 * g.y)) * CUTS * .92 * px;
  float hand = 1. + .16 * sin(d * .9 + 3. * sin(floor(c) * 2.3)) + .10 * sin(d * .23 + floor(c) * 1.7);      // no hand cuts evenly
  return vec2(tone, max(cut(c, clamp(tone * 1.12 * hand, 0., .95), wc), cut(d, clamp((tone - .34) * .95, 0., .8), wd) * .9));
}
`;
const CINDER = `
#ifdef MADE
#define GAP mix(.52, .19, FINE)
#define ALIVE mix(-.10, .35, R[3].x)
#define SPILL 2.6
#if defined(SATIN) || defined(CHROME) || defined(VELVET)
#define SOFT                           // these feel their way over the surface in small steps, and would trip over a sharp edge
#endif
#define BITE mix(.4, 1.5, R[3].y)
#define K1 1.4
#else
#define GAP .33
#define ALIVE -.18
#define SPILL 1.
#define BITE 1.
#define K1 1.
#endif
float when(vec2 q) {                   // the order in which the paper burns
  vec2 w = q + .16 * vec2(N(0, q * 1.2 + 2.), N(0, q.yx * 1.2));
  float bite = N(1, w * 2.1 * K1), nip = N(1, w.yx * 5.2 * K1 + 2.), fine = N(1, w * 13. * K1);      // it goes in bites: round hollows with sharp points left between them
  return .40 * (w.x * .62 + w.y * .78) + .30 * N(0, w * 1.05) - BITE * (.100 * sqrt(bite * bite + .004) + .034 * sqrt(nip * nip + .004)) - .011 * sqrt(fine * fine + .006);
}
vec3 cinder(vec2 q, vec2 l, float room, out vec3 paper) {      // the fire, and the paper by itself. l: the way to the light
  const float E = .004; float h = when(q); vec2 g = vec2(when(q + vec2(E, 0.)) - h, when(q + vec2(0., E)) - h) / E;
  float len = max(length(g), .16), t = run(.045, 1.), u = h / GAP - t + 40., k = floor(u), f = u - k, n = k + t - 40.; vec2 dir = g / len;
  float own = f * GAP / len, above = (1. - f) * GAP / len, w = max(px * 1.4, .0012), own2 = mix(own, f * GAP / .52, ss(.0, .05, own)), above2 = mix(above, (1. - f) * GAP / .52, ss(.0, .05, above));      // how far it is to this sheet's own burning edge, and to the edge of the sheet above
  float wind = .35 * sin(go(.6) + 2.4 * q.x - 1.3 * q.y) + ALIVE, hot = ss(-.15, .85, N(1, (q * .8 + n * .9) * K1) + wind), hot2 = ss(-.15, .85, N(1, (q * .8 + (n + 1.) * .9) * K1) + wind);      // most of it is out; a breath of wind lights a stretch
  float flick = .80 + .20 * sin(go(2.2) + 9. * N(1, q * 3. * K1)), pulp = N(1, q * 13. * K1 + 4.), fibre = N(1, q * 29. * K1 + 2. * pulp), coal = ss(-.7, .5, N(1, q * 23. * K1 + 7.) + .5 * N(1, q.yx * 47. * K1)), face = dot(-dir, l), curl = exp(-own2 * 9.);      // the edge lifts as it dries
#ifdef SOFT
  pulp = fibre = 0.; w = max(w, .004);
#endif
  paper = vec3(.0068, .0063, .0066) * (1. + .10 * fibre + .10 * pulp) * room;
  paper *= 1. + 2.0 * curl * max(face, 0.) - .5 * curl * max(-face, 0.); paper *= 1. - .88 * exp(-own2 * 34.);
  paper += vec3(.026, .025, .026) * gs(own - .014, .006) * (.35 + .65 * max(face, 0.)) * (.6 + .4 * pulp) * room;      // a thread of grey ash
  paper *= 1. - .82 * exp(-above2 * 11.);                                  // under the next sheet it is dark
  vec3 c = vec3(.85, .17, .025) * hot2 * flick * (.050 * exp(-above2 * 7.) + .16 * exp(-above2 * 26.)) * (.8 + .3 * fibre) * SPILL + vec3(.75, .10, .012) * hot * flick * .10 * exp(-own2 * 20.);      // but for the glow of its edge
  float line = gs(own, .0042 + w) * (.12 + .88 * coal), line2 = gs(above, .0042 + w) * (.12 + .88 * coal);
  return c + (vec3(1.5, .34, .045) * line + vec3(1.1, .75, .30) * gs(own, .0018 + w) * hot * hot) * hot * flick + (vec3(1.5, .34, .045) * line2 + vec3(1.1, .75, .30) * gs(above, .0018 + w) * hot2 * hot2) * hot2 * flick;
}
`;

// ---------- letters. Each sign is a few strokes between 15 points, three across and five down, so it stays sharp at any size ----------
// They go from little ink to much. A letter as heavy as n of 10 is picked from those that start at FROM[n]; the last 21 are whole letters.
const SIGNS = "dd,44 aa,11 44,68,ad,9b,68 4a,56 6b,38 89,35 9b,0d d2,02 2d,02 1d,0e 2c,07 27 7d,0c ce,02 2c ce,0c 26 6e,0c 2e 68,c0 0e e2,c1 1e 9b,02 0c 68 ce,c0 07 72 2e,0c c7 7e e2,02 2e ec c0,02 2e ec c0 c2,0c 02 68,0c 02 28 86 6e,02 06 68 8e ec,1d,0c ce e2".split(","), FROM = [0, 1, 3, 6, 9, 13, 17, 20, 22, 24, 26], WHOLE = 10;
const packed = s => { const n = [0, 0]; s.split(" ").forEach((k, i) => { n[i >> 2] |= (parseInt(k[0], 16) | parseInt(k[1], 16) << 4) << (i % 4) * 8; }); return `uvec2(${n.map(x => (x >>> 0) + "u")})`; };
const LETTERS = `
#ifndef LETTERED
#define LETTERED
uvec2 signAt(int n) { switch (n) { ${SIGNS.map((s, i) => `case ${i}: return ${packed(s)};`).join(" ")} } return uvec2(0u); }      // a list would be slow: some graphics cards copy all of it for every pixel
uvec2 anyLetter(float h) { return signAt(${WHOLE} + int(h * ${(SIGNS.length - WHOLE - .01).toFixed(2)})); }
uvec2 signFor(float v, float h) { float n = clamp(floor(v * 10.5), 0., 9.); vec2 f = ${FROM.slice(0, 9).map((f, i) => `n < ${i + 1}. ? vec2(${f}., ${FROM[i + 1] - f}.) : `).join("")}vec2(${FROM[9]}., ${FROM[10] - FROM[9]}.); return signAt(int(f.x + h * f.y * .999)); }
const float LINE = 1.75;                // how much higher than wide the place of one letter is
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float seg(vec2 q, vec2 a, vec2 b) { vec2 d = b - a, e = q - a; return length(e - d * clamp(dot(e, d) / max(dot(d, d), 1e-5), 0., 1.)); }
vec2 knot(uint n) { return vec2(float(n % 3u) - 1., float(n / 3u) - 2.) * vec2(.28, .29); }
float stroke(uvec2 g, vec2 q) {         // how far it is to the nearest stroke of a sign
  float d = 9.; for (int i = 0; i < 6; i++) { uint s = ((i < 4 ? g.x : g.y) >> uint(i % 4 * 8)) & 255u; if (s == 0u) break; d = min(d, seg(q, knot(s & 15u), knot(s >> 4))); }
  return d;
}
float rune(float h, float much, vec2 q) {      // nobody's alphabet: grown from a number, the same on both sides, joints rounded
  q.x = abs(q.x); float d = 9., n = 2. + floor(much * 2.99); vec2 a = vec2(0., (floor(fract(h * 7.13) * 3.) - 1.) * .29);
  for (float i = 0.; i < n; i++) {
    float r = fract(h * (31.7 + i * 17.3) + i * .37), t = fract(r * 13.7); vec2 b = vec2((floor(r * 2.99)) * .16, (floor(t * 4.99) - 2.) * .27); if (distance(a, b) < .1) b.y = a.y > 0. ? a.y - .40 : a.y + .40;
    float e = seg(q, a, b), k = clamp(.5 + .5 * (d - e) / .09, 0., 1.); d = mix(d, e, k) - .09 * k * (1. - k); a = b;
  }
  if (fract(h * 91.3) > .55) d = min(d, abs(length(q - vec2(0., (fract(h * 53.1) - .5) * .5)) - .11));
  return d;
}
float beatOf(float h, float speed) { return floor(mod(run(speed, 16.) + h * 16., 16.)); }      // a count from 0 to 15, out of step from letter to letter
vec2 ink(float d, float w, float one) { // the stroke itself, and its glow. one: how big a pixel is in the letter's own measure
  float a = max(one * .8, .012); return vec2(ss(w + a, w - a, d) * min(1., w / (one * .6)), exp(-max(d - w, 0.) * 8.));
}
float inside(vec2 q) { return ss(.5, .34, abs(q.x)) * ss(.5, .38, abs(q.y) / LINE); }      // nothing may reach over the edge of its own place
vec2 under(vec2 c) { vec2 s = (c - M * .03 - at) * zoom; return c + (push(s) - s) / zoom; }      // the picture flows under the letters, which stay where they are
vec2 letter(vec2 q, float v, float h, float alien, float w, float one) {      // one letter, as heavy as v is bright
  if (v < .035) return vec2(0.); 
  float d = alien > .5 ? rune(h, v, q) : stroke(signFor(v, h), q); return ink(d, w, one) * inside(q);
}
#endif
`;
const HOST = LETTERS + `
#ifdef MADE
#define TURNS mix(1.6, 3.6, FINE)
#define MANY (14. + floor(R[6].x * 22.))
#define ODD R[6].y * 50.
#define TOUCH ax(hand.xy, R[0].z)
#if defined(ASCII) || defined(ALIEN)
#define THICK mix(.0025, .0130, R[51].y)
#else
#define THICK 0.
#endif
#else
#define TURNS 2.55
#define MANY 26.
#define ODD 3.
#define TOUCH hand.xy
#define THICK .0055                       // so a feeler is never thinner than a letter
#endif
vec4 four(float n) { vec4 q = fract(n * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
float wrap(float a) { return a - TAU * floor(a / TAU + .5); }
float sick, blood;                     // how far a place is taken over, and how much of what runs through it is red
float host(vec2 p, vec2 b) {           // something lies curled up at b, breathes, and feels its way outwards
  float fit = clamp(asp * 1.25, .55, 1.); vec2 d = (p - b) / fit, h = (TOUCH - b) / fit; d += .035 * vec2(N(0, d * 1.3), N(0, d.yx * 1.3 + 4.)) * (1. + .25 * sin(go(.62))); d *= 1. - .04 * sin(go(.62)) - .10 * hand.w;
  float r = length(d) + 1e-4, a = atan(d.y, d.x), a1 = a < 0. ? a + TAU : a, hr = length(h) + .05, ha = atan(h.y, h.x), v = 0., near = 0.; blood = 0.;
  float last = TURNS * TAU, per = .54 / TURNS, c0 = .07, outer = c0;
  for (float n = 0.; n < 5.; n++) {     // the body, turn by turn
    float t = a1 + n * TAU; if (t > last) break; float rs = c0 + per * t / TAU, far = t / last; if (far < .93) outer = rs;
    float w = per * .47 * ss(-.02, .10, far) * pow(max(1. - ss(.55, 1.04, far), 0.), .8), long1 = c0 * t + per / TAU * t * t * .5, x = (r - rs) / max(w, 1e-4); near = max(near, ss(w + .07, w, abs(r - rs)));
    if (abs(x) > 1.) continue; float ring = abs(fract(long1 / .075 - run(.35, 1.) - .12 * x * x) - .5) * 2., gulp = pow(.5 + .5 * sin(long1 * 4.2 - go(1.25)), 6.), z = sqrt(1. - x * x);
    float lit = max(dot(vec3(d / r * x, z), vec3(-.45, -.62, .64)), 0.), tone = (.14 + .74 * lit * lit + .24 * pow(z, 3.)) * (.30 + .70 * ss(.04, .55, ring)) * (.72 + .28 * far) + .42 * gulp * z;
    v = max(v, tone); blood = max(blood, gulp * z * .95);
  }
  if (r > outer - .02 && r < outer + 1.5 + hand.z) {                // feelers
    float step1 = TAU / MANY, i0 = floor(a / step1);
    for (float k = -2.; k < 3.; k++) {
      float i = mod(i0 + k + MANY, MANY); vec4 o = four(i + ODD);
      float base = (i + .8 * (o.x - .5)) * step1, e = r - outer + .02, long2 = mix(.08, 1.25, o.y * o.y) * (1. + .10 * sin(go(.45) + o.w * TAU)), hunt = hand.z * ss(.10, .75, exp(-pow(wrap(ha - base) / .65, 2.)) * ss(3.2, 1.3, hr)) * step(outer, hr);
      long2 = mix(long2, max(hr - outer, .1) * (.72 + .30 * o.z), hunt); if (e > long2) continue;
      float f1 = 3. + 4. * o.z, s1 = e * f1 - go(.62) + o.w * TAU, loose = ss(0., .5, e), th = base + loose * .30 * sin(s1); th += hunt * wrap(ha + .10 * (o.x - .5) - th) * ss(0., max(hr - outer, .1), e);
      float slope = r * loose * .30 * f1 * cos(s1) * (1. - hunt), left = 1. - e / long2, w = (.006 + .017 * o.w) * (.25 + .75 * left) + .012 * exp(-e * 14.) + THICK, away = abs(wrap(a - th)) * r / sqrt(1. + slope * slope);
      float pulse = pow(.5 + .5 * sin(e * 11. + go(1.57) + o.z * TAU), 8.); v = max(v, ss(w + .007, w - .003, away) * (.34 + .30 * left + .40 * pulse)); blood = max(blood, ss(w + .007, 0., away) * pulse * .5 * exp(-e * 2.)); near = max(near, ss(.035 + .05 * left, .0, away - w) * ss(0., .08, long2 - e));
    }
  }
  sick = near; return min(v, 1.);
}
`;
const DRAIN = `
#ifndef DRAINED
#define DRAINED
#ifdef MADE
#define HOLE mix(.12, .26, R[7].x)
#else
#define HOLE .20
#endif
vec2 spot1;                            // the middle of the letter a pixel belongs to
void drain(vec2 d, float many, out vec2 q, out float h, out float one) {      // lines of text around a middle. They shrink as they get closer to it, so every letter keeps its shape
  float r = length(d) + 1e-4, a = atan(d.x, -d.y), step1 = TAU / many, row = log(r / HOLE) / (step1 * LINE) + run(.55, 8.), j = floor(row), own = hash(vec2(mod(j, 8.), 4.));
  float turn1 = go(.31) + own * TAU, u = (a + turn1) / step1, i = floor(u); q = vec2(u - i - .5, -(row - j - .5) * LINE); h = hash(vec2(mod(i, many), mod(j, 8.) + 9.));
  float R1 = HOLE * exp((j + .5 - run(.55, 8.)) * step1 * LINE), A = (i + .5) * step1 - turn1; spot1 = R1 * vec2(sin(A), -cos(A)); one = px / (r * step1);
}
#endif
`, PULL = LETTERS + DRAIN + `
#ifdef MADE
#define WINDS (1. + floor(R[7].y * 3.99))
#define TIGHT mix(2., 6., FINE)
#else
#define WINDS 2.
#define TIGHT 3.4
#endif
float pull(vec2 d) {                   // light going round and in
  float r = length(d) + 1e-4, a = atan(d.y, d.x), x = log(r / HOLE), n = N(0, d * .8);
  float arm = .5 + .5 * sin(WINDS * a + TIGHT * x + go(.62) + 1.1 * n), arm2 = .5 + .5 * sin((WINDS + 1.) * a + 1.53 * TIGHT * x + go(.94) + 1.6 * N(1, d * .6)), side = .62 + .38 * dot(d / r, vec2(-.8, -.6));
  return ss(-.02, .10, x) * clamp(exp(-x * .85) * (.30 + .95 * arm * arm) * side * 1.25 + .34 * pow(arm2, 3.) * side * exp(-x * .35) + .45 * exp(-x * 9.), 0., 1.);
}
`;
const PAGES = `
#ifdef MADE
#define CLOSE mix(.8, 3.2, FINE)
#else
#define CLOSE 1.55
#endif
vec2 pages(vec2 q) {                    // how dark it is in the folds of a page, and how close to an edge
  float u = q.y * CLOSE + .42 * N(0, q * .75) + .34 * sin(1.25 * q.x + go(.31)) + .10 * sin(3.1 * q.x - go(.62)), j = floor(u), f = u - j, l = .5 + .5 * sin(1.5 * q.x + j * 2.1 + go(.45) + N(1, q * .6));
  return vec2(pow(1. - f, 2.4) * (.45 + .70 * l) + .30 * pow(f, 7.) * (1. - l), exp(-f * 5.) * l);
}
`;
const LOOM = `
#ifndef WOVEN1
#define WOVEN1
struct Thread { float weft, body, round1, ink, h, lamp; vec2 f, q, i; float one; };
Thread loom(vec2 p, float w, out vec2 middle) {      // two sets of threads, and the crossing a pixel belongs to
  Thread t; vec2 u = vec2(.42, .91); float a = 3.1 * dot(p, u) + 1.1 * N(0, p * .75 + 4.) + .5 * sin(1.1 * p.x - .6 * p.y + go(.31));      // the cloth hangs in soft folds
  float lit = .5 + .5 * cos(a + .7); t.lamp = .16 + 1.05 * pow(lit, 1.8) + .55 * pow(lit, 16.); vec2 q = p + u * .085 * sin(a) + .03 * vec2(N(1, p * .8), N(1, p.yx * .8 + 3.)); q = ax(q, 9.) / w; t.q = q; t.i = floor(q); t.f = q - t.i - .5; t.one = px / w; middle = ax((t.i + .5) * w, -9.); return t;
}
void weave(inout Thread t, float v) {   // which thread lies on top here, and the letters running along it
  const float L = .44; float turn1 = (mod(t.i.x + 2. * t.i.y, 5.) + .5) / 5.; t.weft = step(turn1, v * 1.1 - .05); bool flat1 = t.weft > .5;
  float line = flat1 ? t.i.y : t.i.x + 71., own = hash(vec2(line, 5.)), along = flat1 ? t.q.x : t.q.y, across = flat1 ? t.f.y : -t.f.x, step1 = flat1 ? t.f.x : t.f.y;
  float u = along / L + (own > .5 ? 1. : -1.) * run(.8, 32.) + own * 32., n = floor(u), a = max(t.one * 1.2, .02); t.h = hash(vec2(mod(n, 32.), line));
  t.body = ss(.47 + a, .47 - a, abs(across)); t.round1 = sqrt(max(1. - across * across * 3.6, 0.)) * (.62 + .38 * cos(3.14159 * step1));
  vec2 g = vec2(u - n - .5, across / L); t.ink = t.h < .10 ? 0. : ink(stroke(anyLetter(fract(t.h * 7.7)), g), .055, t.one / L).x * inside(g);
}
#endif
`;
const CROWD = `
#ifdef MADE
#define TAUT mix(.75, 1.9, FINE)
#define ODDS (TAU * R[5])
#define HAWK ax(hand.xy, R[0].z)
#else
#define TAUT 1.15
#define ODDS vec4(0., 1., 1.1, 2.4)
#define HAWK hand.xy
#endif
float crowd(vec2 p, out float way) {    // how close they fly, and which way
  vec2 d = p - HAWK; float r = length(d) + 1e-3, scare = hand.z * (.26 + .14 * hand.w); p -= d / r * scare * exp(-r * r / (scare * scare * 2.2 + 1e-4)) * 1.25; float gone = 1. - ss(1.15, .55, r / max(scare, 1e-3)) * hand.z;      // the pointer is a hawk
  vec2 q = ax(p, -16.) * 1.05; for (int i = 1; i < 4; i++) { float k = float(i); q += .36 / k * sin(k * 1.7 * q.yx + vec2(go(.31) + k, 2. * k - go(.31))); }
  float mid = .34 * sin(TAUT * q.x + go(.31) + ODDS.x) + .09 * sin(3.1 * q.x - go(.62)), slope = .34 * TAUT * cos(TAUT * q.x + go(.31) + ODDS.x), thick = .44 + .20 * sin(1.25 * q.x - go(.31) + ODDS.y) + .08 * sin(2.7 * q.x + go(.62)), e = (q.y - mid) / thick, x = abs(e);
  float body = ss(1.12, .70, x), fold1 = gs(e - .72 * sin(2.3 * q.x - go(.62)), .15), fold2 = gs(e + .78 * sin(1.7 * q.x + go(.31) + ODDS.z), .11), fold3 = gs(e - .88 * sin(3.1 * q.x + go(.31) + ODDS.w), .07), wave = .5 + .5 * sin(4.2 * q.x + 2. * q.y - go(1.25));      // it folds over itself like a sheet, and is thickest along the folds
  way = atan(slope, 1.) - radians(16.) + .55 * N(1, p * 1.2) + scare * 2.2 * exp(-r * 3.) * sign(d.y + .001);
  return gone * (body * (.20 + .10 * wave) + ss(1.3, .9, x) * (.66 * fold1 * (.45 + .55 * wave) + .55 * fold2 * (1. - .5 * wave) + .42 * fold3) + .09 * exp(-e * e * .35));
}
`, FLOCK = `
vec4 bird(vec2 p, float w, float layer, float turnA, out vec2 s) {      // one letter in the flock: each keeps its own place, a little off the line
  vec2 m = vec2(run(mix(.035, .060, layer), w * 32.), 0.), g = (p + m) / w + 3.7 * layer, i = floor(g), f = g - i - .5, h = vec2(hash(vec2(mod(i.x, 32.), i.y) + 17. * layer), hash(vec2(mod(i.x, 32.), i.y) + 51. + 9. * layer));
  vec2 off = (h - .5) * .34 + .07 * sin(vec2(go(1.25), go(.94)) + h * TAU), c = under((i + .5 - 3.7 * layer) * w - m); float way, d = clamp(crowd(c, way), 0., 1.); s = vec2(0.);
  if (d > .05 + .50 * h.y * h.x + .10 * h.x) { float size = mix(.36, .62, d) * (.8 + .4 * h.y); vec2 q = (f - off) / size; q = ax(q, degrees(way) + 26. * (h.x - .5)); s = ink(stroke(anyLetter(h.x), q), .05 + .05 * d, px / (w * size)) * ss(.5, .40, abs(f.x)) * ss(.5, .40, abs(f.y)); }
  return vec4(d, h, way);
}
`;

const SCENES = [
{ id: "halo", name: "Halo", text: "Light sliding over rings of ribbed glass", accent: "#2f8cff", grain: .03, noise: [1.7], stops: BURN, smooth: .02, at: [.75, .3], glsl: `
float lit(vec2 p) {
  float n = N(0, p), d = .8 * p.x - .6 * p.y + .16 * n + .24 * sin(go(.33));
  float b = gs(d + .10, .40) + .50 * gs(d + 1.35, .26) + .60 * gs(d - 1.05, .24);
  return .05 + b * (.72 + .28 * sin(2.4 * p.x + 3.1 * p.y + n + go(.4)));
}
vec3 scene(vec2 p) {
  vec2 c = vec2(1.32, .78) + M * .10 + .03 * vec2(sin(go(.23)), cos(go(.31))), d = p - c;
  float r = length(d) + 1e-4, P = .235, q = r / P, i = floor(q), s = q - i, t = s - .5;
  vec2 u = d / r; vec3 o = vec3(0.);
  float glow = clamp(.45 + .75 * (u.x * .8 - u.y * .6), 0., 1.2);
  for (int ch = 0; ch < 3; ch++) {
    float k = ch == 0 ? -.055 : ch == 1 ? 0. : .06;
    float rr = (i + .5) * P + (t * (2. + 4. * t * t) + k * (1. + 5. * t * t)) * P * 1.25 + .05 * sin(1.9 * i + go(.5));
    float v = lit(c + u * rr);
    v *= (.50 + .62 * pow(s, 1.5)) * (1. - .55 * gs(s, .10));
    v += gs(1. - s, .035) * (.10 + .60 * glow * v);
    o[ch] = pal(v)[ch];
  }
  float w = .8 * p.x - .6 * p.y + .24 * sin(go(.33));
  return o + EMBER * gs(s - .93, .035) * (gs(w + .62, .13) * .28 + gs(w - .62, .11) * .22);
}` },
{ id: "strand", name: "Strand", text: "Sheets of glowing thread, twisted until they burn white", accent: "#3b7bff", grain: .014, noise: [1.1], stops: BURN, smooth: .02, at: [0, 0],
  data: r => [[-.05,.30,1.25,.62,1.05,r(0,6),64,1],[.22,.24,1.7,.40,1.55,r(0,6),44,.75],[-.38,.20,1.45,.34,1.30,r(0,6),36,.55]].flat(), glsl: `
vec3 scene(vec2 p) {
  vec2 q = ax(p, -14.); float a = q.x, b = q.y, n = N(0, p), v = .10 * gs(b, .8) * (1. + .5 * n), em = 0.;
  for (int k = 0; k < 3; k++) {
    vec4 e = R[k * 2], g = R[k * 2 + 1];
    float ph = g.y + go(k == 1 ? -.16 : .16);
    float mid = e.x + e.y * sin(e.z * a + ph * 2.), slope = e.y * e.z * cos(e.z * a + ph * 2.);
    float sp = e.w * cos(g.x * a + ph + .35 * sin(1.2 * a)), w = sqrt(sp * sp + .0009), t = (b - mid) / w;
    float t2 = t + .10 * sin(2.6 * a + 2. * t + ph);
    float ins = 1. - ss(.86, 1., abs(t));
    float d = abs(fract(t2 * g.z * .5) - .5) * 2. * w / g.z / sqrt(1. + slope * slope);
    float depth = .35 + .65 * (.5 + .5 * sin(2.2 * t + 1.5 * a + ph + go(.5))), press = clamp(.10 / w, .25, 2.2);
    float lw = max(.0015, px * .55);
    float line = gs(d, lw) * .0015 / lw + .16 * gs(d, .006);
    v += g.w * ins * depth * (line * (.42 + .34 * press) + .16 * press + .05);
    v += g.w * .20 * press * exp(-abs(b - mid) / (w + .05) * 1.6);
    em += g.w * line * ins * ss(.62, .95, -t * sign(sp)) * .42;
  }
  v *= 1. - .45 * ss(1.1, 2., abs(p.x));
  return pal(v) + em * EMBER;
}` },
{ id: "burner", name: "Burner", text: "A jet of blue fire and its shock diamonds", accent: "#2389ff", grain: .022, noise: [2.2, 5], stops: BURN, smooth: .02, at: [0, 0],
  data: r => [[23,r(0,6),.5,0],[47,r(0,6),.35,0],[91,r(0,6),.25,0],[170,r(0,6),.16,0]].flat(), glsl: `
vec3 scene(vec2 p) {
  vec2 q = ax(p, -24.); float a = q.x, u = (a + 2.05) / 4., up = clamp(u, 0., 2.);
  const vec2 roll = vec2(-.35, .16);
  float b = q.y - .03 + (.022 * Nd(0, p, roll) + .012 * Nd(1, p, roll)) * pow(min(up, 1.), 1.3) * 2.;
  float c = (a + 1.62) / (.60 + .05 * u) - .06 * sin(go(.7)), cell = c - floor(c + .5);
  float fade = exp(-1.15 * up) * (1. + .06 * sin(go(7.) + c) + .04 * sin(go(11.3)));
  float w = .27 * (1. + .13 * cos(TAU * cell)) * max(1. + .55 * u, .3), e = abs(b) / w, th = 0.;
  for (int i = 0; i < 4; i++) th += R[i].z * sin(R[i].x * b / (1. + .8 * up) + R[i].y + 1.5 * sin(1.3 * a + R[i].x - go(1.2 + .3 * float(i))));
  float body = 1. / (1. + exp((e - .95) * 6.));
  float v = body * (.36 + .07 * th) * (.5 + .5 * fade) + .30 * gs(e, 1.75) * (1. + .25 * th) + .22 * gs(e - .97, .10) * (.6 + .4 * fade);
  float x = abs(e - 1.75 * abs(cell));
  v += (.10 * gs(x, .09) + .17 * gs(x, .30)) * body * fade;
  float dia = sqrt(cell * cell * 6.25 + .004) + sqrt(e * e * 5.29 + .004);
  v += fade * (.50 * exp(-pow(dia / .62, 2.4)) + .36 * exp(-dia)) + .16 * gs(e, .20) * fade;
  v *= 1. - .55 * ss(.75, 1.15, u);
  float em = gs(e - 1.10, .13) * clamp(.30 + .5 * th, 0., 1.) * ss(.35, .9, u) * .20 + gs(e - .55, .22) * gs(abs(cell) - .5, .13) * fade * .10;
  return pal(v) + em * EMBER;
}` },
{ id: "nacre", name: "Nacre", text: "Oil on dark water, folding through every colour", accent: "#28c7a2", grain: .02, noise: [1.4, 1.6, 1.7, 3.4], cyclic: true, smooth: .016,
  stops: [[0,"#03060c"],[.10,"#041a1e"],[.24,"#0a6a5e"],[.36,"#3fd6ac"],[.46,"#e6fbe0"],[.54,"#ffd99a"],[.63,"#f58a6a"],[.73,"#c23f86"],[.84,"#4a2690"],[.93,"#0c0f38"],[1,"#03060c"]], at: [0, 0], glsl: `
float hill(vec2 p) {
  vec2 q = p + .50 * vec2(N(0, p), N(1, p + 3.));
  q += .22 * vec2(sin(2.3 * q.y + go(.21)), cos(2.6 * q.x - go(.17)));
  return N(2, q) + .20 * N(3, q);
}
vec3 scene(vec2 p) {
  p = ax(p, 24.) * vec2(1.25, 2.3); float e = .01, h = hill(p);
  vec2 g = vec2(hill(p + vec2(e, 0.)) - h, hill(p + vec2(0., e)) - h) / e;
  vec3 n = normalize(vec3(-g * .55, 1.));
  float side = dot(n.xy, normalize(vec2(-.5, -.8)));
  float t = .55 * h + .30 * side + .07 * p.x + sway(.02);
  vec3 film = pal(fract(t)), under = pal(fract(t + .18));
  float lit = ss(-.45, .55, side);
  float spec = pow(clamp(dot(n, normalize(vec3(-.46, -.62, .64))), 0., 1.), 34.);
  float line = gs(fract(t) - .47, .010) * lit;
  return film * (.10 + 1.05 * lit) + under * .22 * ss(.1, .8, -side) + (film * 1.1 + vec3(.03)) * (spec * .42 + line * .30);
}` },
{ id: "ribbon", name: "Ribbon", text: "Liquid folds in pink, white and violet", accent: "#ff8fe6", grain: .075, noise: [1.5, 1.3, 3.2, 1.6], cyclic: true, smooth: .011, at: [0, 0],
  stops: [[0,"#040507"],[.17,"#040509"],[.25,"#0d0668"],[.30,"#2c1fc0"],[.345,"#a08cf0"],[.385,"#fff2ff"],[.42,"#fff0fc"],[.47,"#ff9cec"],[.52,"#f585ec"],[.575,"#8a5cf4"],[.625,"#3f4cff"],[.68,"#3344ff"],[.72,"#8a62f0"],[.765,"#f98ae8"],[.80,"#ff96e8"],[.84,"#ffeafc"],[.875,"#c4b0ff"],[.915,"#3a22c4"],[.96,"#0a0540"],[1,"#040507"]], glsl: `
float hair(float t, float c, float w) { return gs(t - c, w) + .25 * (t < c ? gs(t - c, w * 9.) : 0.); }
vec3 scene(vec2 p) {
  float w1 = N(0, p), w2 = N(1, p); vec2 q = ax(p, 37.); float a = q.x + .10 * N(2, p), b = q.y;
  float still = 5. * b + 1.25 * w1 + .5 * a, ph = still + go(.22), fp = ph + .22 * sin(ph);
  float h = a + (.80 + .30 * w2) * sin(fp) + .26 * w1;
  float t = h * (.46 + .05 * w2) + .17 * N(3, p) + .10 + .085 * sin(.5 * still + go(.11) + 1.3 * a + 1.5 * w2) - sway(.03);
  float tip = gs(cos(fp), .36);
  t += .0035 * sin(95. * t + 6. * w2) * gs(sin(1.7 * w1 + 2.2 * t), .5);
  float f = fract(t), m = .012 * w1;
  float l = .9 * hair(f, .405 + m, .0022) + .5 * hair(f, .455 + m, .0016) + .6 * hair(f, .735 + m, .0018) + .8 * hair(f, .80 + m, .0025);
  return pal(f) + l * tip * vec3(.75, .62, .85);
}` },
{ id: "current", name: "Current", text: "Blue light trails, folded like cloth", accent: "#0a8cff", grain: .008, noise: [1.2, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#000003"],[.10,"#00061c"],[.28,"#001c78"],[.46,"#0040d4"],[.64,"#0068ff"],[.80,"#0a94ff"],[.92,"#62bcff"],[1,"#c4e6ff"]],
  data: r => { const d = []; for (let k = 0; k < 17; k++) d.push(-1.75 + 3.3 * (k + r(-.3, .3)) / 16, r(.1, 2.1), r(1.4, 3.2), r(.10, .42), r(.30, .80), r(-.09, .09), r(0, 1) < .8 ? -1 : 1, 0);
    d.push(.02,.52,1.15,.17,1.5,-.05,-1,0, .92,.10,1.2,.18,1.35,-.06,-1,0, -.80,1.15,1,.12,1,.05,-1,0, .12,.75,1.9,.05,1.5,.02,-1,0);
    for (let k = 0; k < 9; k++) d.push(r(-.9, .9), r(-.8, 1.1), r(.25, .6), r(.03, .07)); return d; }, glsl: `
vec3 scene(vec2 p) {
  vec2 q = ax(p, 28.); float n = N(0, p), a = q.x, b = q.y + .05 * n, v = 0.;
  for (int k = 0; k < 21; k++) {
    vec4 e = R[k * 2], g = R[k * 2 + 1]; float K = float(k);
    float body = clamp((e.y + .16 * sin(go(.45) + K * 1.7) - a) / e.z, 0., 1.);
    if (body <= 0.) continue;
    float d = g.z * (b - e.x - .03 * sin(go(.31) + K * 2.3) - g.y * a - .05 * a * a * sin(K));
    float soft = .010 + .035 * body * (.5 + .5 * sin(1.3 * a + K + go(.4)));
    if (d < -soft) continue;
    float U = max(d, 0.) / (e.w * (.12 + .88 * pow(body, .7)));
    float env = ss(0., .25, body) * (1. - .6 * ss(.6, 1., body)) * (k % 3 == 0 ? 1. + .55 * gs(body - .42 - .2 * sin(go(.5) + K), .16) : 1.);
    float arc = 1. + (.13 + .10 * sin(K)) * sin((a + 2.6 * d - 1.4 * d * d) * 21. + 3. * n + K * 2.1 - go(1.1)) * ss(.15, 1., U);
    v += g.x * ss(-soft, soft * .6, d) * (.62 * exp(-U * 1.3) + .55 * exp(-U * 9.)) * env * arc;
  }
  float haze = .5 + .5 * sin(2.6 * p.x - 1.1 * p.y + 1.8 * n - go(.3));
  v = v * (.45 + .75 * haze) + .10 * haze;
  v *= 1. - .6 * ss(.8, 2.2, p.x + .35 * p.y);
  for (int k = 0; k < 9; k++) {
    vec4 h = R[42 + k]; vec2 z = (vec2(a, b) - h.xy) / h.zw; float e = length(z), end = ss(.75, 1., z.x);
    v += gs((e - 1.) * (.16 * end + h.w * (1. - end) + .03), .0028) * (.05 + .22 * end);
  }
  return pal(1.04 * (1. - exp(-1.45 * v)));
}` },
{ id: "molten", name: "Molten", text: "Wavy glass over a gradient of heat", accent: "#f0913a", grain: .012, noise: [1.2, 2], smooth: .014, at: [0, 0],
  stops: [[0,"#020308"],[.10,"#050a18"],[.19,"#0c2a9c"],[.25,"#1c5cd8"],[.32,"#3cc4dc"],[.40,"#d4e4e2"],[.50,"#e4e2de"],[.57,"#ecd860"],[.65,"#e08a2c"],[.74,"#cc4218"],[.83,"#5c1a0c"],[.91,"#170a06"],[1,"#060302"]], glsl: `
vec3 scene(vec2 p) {
  vec2 z = ax(p, 50.); float a = z.x, b = z.y, n = N(0, p), P = .66;
  float wave = .085 * sin(6.3 * a + .9 * b + .35 * n - go(.5)), q = (b + wave) / P + .12, i = floor(q), m = q - i - .5;
  float s = m * 2. / .74, e = abs(s), line = m - wave / P * 1.55;
  float off = .13 * sin(i * 2.4 + .6 + go(.25)) + .13 * n + .13 * sin(1.5 * a + i * 1.9 + go(.35));
  float bend = pow(min(e, 1.), 14.) * sign(s); vec3 o;
  for (int c = 0; c < 3; c++) { float d = c == 0 ? -.010 : c == 1 ? 0. : .012; o[c] = pal(.5 - .92 * line + off + d + bend * (.42 + d * 6.))[c]; }
  float aa = max(.015, px * 6.);
  o *= 1. - ss(1. - aa, 1., e);
  o += clamp(gs(e - .975, .016) * (s < 0. ? .35 + .3 * n : .75 + .25 * n), 0., 1.) * vec3(.80, .86, .95);
  return o + gs(e - 1.075, .0045) * clamp(.10 + .22 * N(1, p), 0., 1.);
}` },
{ id: "petal", name: "Petal", text: "Warm sheets with one lit edge each", accent: "#ff7d6b", grain: .02, noise: [1.2, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#12030d"],[.16,"#3a0822"],[.32,"#7d1236"],[.48,"#c92a46"],[.62,"#f4604c"],[.76,"#ff9f6a"],[.89,"#ffd9ac"],[1,"#fff8ea"]],
  data: r => Array.from({ length: 8 }, (_, i) => [-1.42 + i * .40 + r(-.06, .06), r(.14, .30), r(.9, 1.7), r(0, 6)]).flat(), glsl: `
vec3 scene(vec2 p) {
  vec2 q = ax(p, -28.); float a = q.x, b = q.y; vec3 c = pal(.10 + .10 * ss(-1., 1., a));
  for (int i = 0; i < 8; i++) {
    vec4 r = R[i]; float K = float(i);
    float x = r.z * a + r.w + go(.14 + .02 * K), edge = r.x + r.y * sin(x) + .06 * N(0, p + K * 2.);
    float slope = r.y * r.z * cos(x), d = (b - edge) / sqrt(1. + slope * slope), w = max(px * 1.2, .002);
    c *= 1. - .62 * exp(min(d, 0.) * 6.5) * step(d, w);
    float glow = .55 + .45 * sin(1.4 * a + K * 1.3 + go(.4)), D = max(d, 0.);
    float v = .13 + .035 * K * .6 + .56 * glow * exp(-D * 3.4) + .20 * exp(-D * 1.1) + .34 * glow * exp(-D * 42.) - .10 * slope;
    v += .035 * sin(9. * D + 3. * N(1, p * .6 + K));
    c = mix(c, pal(v), ss(-w, w, d));
  }
  return c;
}` },
{ id: "flute", name: "Flute", text: "Indigo light behind reeded glass", accent: "#6a5cff", grain: .055, noise: [1.3], smooth: .02, at: [1.05, .3],
  stops: [[0,"#010103"],[.14,"#04030f"],[.32,"#160e6a"],[.50,"#2c1fd0"],[.60,"#4a36c8"],[.74,"#8c78c4"],[.88,"#c4b4dc"],[1,"#d8cce8"]], data: r => Array.from({ length: 64 }, () => r(0, 6.28)), glsl: `
float beam(float p) { float f = fract(p / TAU); return ss(0., .62, f) * (1. - ss(.66, .92, f)); }
vec3 scene(vec2 p) {
  vec2 q = ax(p, -33.); float a = q.x, b = q.y + .035 * a * a + .012 * sin(2. * a), P = .385;
  float z = b / P + .22, i = floor(z), s = z - i; int k = clamp(int(i) + 32, 0, 63);
  vec2 g = (p + M * .12 - vec2(-.60 + .2 * sin(go(.21)), .02 + .10 * p.x)) / vec2(1.55, .74);
  float env = ss(.42, 1.75, length(g)) * .95 + .22 * ss(.25, 1., -p.y);
  float fall = a + .65 * s * P;
  float b1 = beam(4.1 * (fall + .16 * s * s) + 2. * i + 1.9 - go(.45)), b2 = beam(-8.5 * (fall - .22 * s) + R[k / 4][k % 4] - go(.6));
  float m = sin(1.1 * i + .8 * a), v = env * (.10 + .92 * b1 * (.55 + .45 * m * m) + .34 * b2);
  v *= (.50 + .62 * pow(s, 1.2)) * (1. - .55 * gs(s - .04, .10));
  v += (gs(s, .020) * .55 + gs(1. - s, .050)) * (.10 + .62 * ss(.05, 1., env * (.55 + .5 * N(0, p)) + .10));
  return pal(v);
}` },
{ id: "rush", name: "Rush", text: "Violet streaks at full speed", accent: "#a44cf6", grain: .010, noise: [1], smooth: .02, at: [0, 0],
  stops: [[0,"#000001"],[.10,"#020010"],[.26,"#0a0078"],[.40,"#2008e0"],[.52,"#5a22f4"],[.64,"#a44cf6"],[.78,"#d49cfa"],[.90,"#ecd0fd"],[1,"#f6eaff"]],
  data: r => { const d = []; [[4.3,.30],[9.1,.22],[17,.15],[31,.07],[58,.035]].forEach(([f, g]) => d.push(f, r(0, 6.28), g, 0));
    for (let i = 0; i < 15; i++) { const thin = i > 11, y = -1.5 + 2.9 * ((i * 7) % 15) / 14; d.push(i % 2 ? r(1, 2) : r(-1.7, .2), y + r(-.1, .1), r(.55, 1.1), thin ? .018 : r(.06, .24) * (Math.abs(y) > 1 ? 1.4 : .8), thin ? .45 : r(.5, 1.1), 0, 0, 0); } return d; }, glsl: `
vec3 scene(vec2 p) {
  vec2 q = ax(p, -23.); float a = q.x, b = q.y + .035 * a * abs(a) + .03 * N(0, p * .7), off = 0.;
  for (int i = 0; i < 5; i++) { vec4 k = R[i]; off += k.z * sin(k.x * b + k.y + .4 * sin(k.x * .37 * b) + go(.35 + .12 * float(i))); }
  float fan = ss(-1.05, -.2, b), sa = a + off * (.25 + .95 * fan);
  sa += .085 * sin(170. * b + 7. * sin(4. * b)) * gs(b - .12 - .25 * a, .30) * fan;
  float v = 0.;
  for (int i = 0; i < 15; i++) {
    vec4 e = R[5 + i * 2]; float g = R[6 + i * 2].x, y = (b - e.y) / e.w;
    v += g * exp(-pow(abs(sa - e.x - .16 * sin(go(.6) + float(i) * 1.9)) / e.z, 2.6) - y * y);
  }
  float st = .5 + .5 * sin(13. * b + 2.2 * sin(5.3 * b + 1.) + go(.2));
  v += .30 * fan * (1. - ss(-1.3, .75, sa - .9 * b)) * pow(st, 1.5) + .16 * fan * ss(.7, 1.9, sa) * st;
  return pal(v * .92);
}` },
{ id: "veil", name: "Veil", text: "Curtains of cold light, hung in the dark", accent: "#35e0b0", grain: .02, noise: [1.1, 2], smooth: .02, at: [0, 0],
  stops: [[0,"#02040a"],[.12,"#04101c"],[.26,"#1b1550"],[.40,"#1e4a8c"],[.54,"#0f9a98"],[.68,"#22d69a"],[.82,"#8df7c0"],[1,"#f2fff4"]],
  data: r => Array.from({ length: 4 }, (_, i) => [-.18 + i * .36 + r(-.06, .06), r(.10, .22), r(1.3, 2.4), r(0, 6)]).flat(), glsl: `
vec3 scene(vec2 p) {
  vec2 q = ax(p, -16.); vec3 c = pal(.05 + .05 * N(0, p));
  for (int i = 0; i < 4; i++) {
    vec4 r = R[i]; float K = float(i), x = q.x + .10 * N(1, q * .5 + K);
    float base = r.z * x + r.w, f = base + go(.22), g = 2.7 * base + go(.894), fold = x + .34 * sin(f) + .10 * sin(g);
    float hem = r.x + r.y * sin(f + .8) + .05 * sin(3.1 * base + go(.682)), d = hem - q.y, D = max(d, 0.);
    float dens = 1. / (.35 + abs(1. + .34 * r.z * cos(f) + .27 * r.z * cos(g)));
    float ray = .62 + .22 * sin(fold * 41. + K) + .16 * sin(fold * 97. + 2. * K + go(1.));
    float I = ss(-.01, .05, d) * exp(-D * (1.5 + .5 * sin(fold * 9.))) * ray * dens * (.62 - .07 * K);
    I *= .55 + .45 * sin(x * 1.7 + K * 2. - go(.3));
    vec3 tone = pal(clamp(.80 - D * .52, .2, .8));
    c += tone * I * .95 + vec3(.75, 1., .85) * gs(d - .02, .022) * I * .55;
  }
  return 1. - exp(-c * 1.25);
}` },
{ id: "prism", name: "Prism", text: "White rings split into a spectrum", accent: "#5b6cff", grain: .03, noise: [1.6], stops: BURN, smooth: .02, at: [0, 0], glsl: `
vec2 rings(float a, float b) {
  vec2 p = ax(vec2(a, b), 45.) + .05 * vec2(sin(go(.4)), cos(go(.33))); float n = N(0, p), br = .04 * sin(go(.5));
  float r1 = length((p - vec2(-.12, .02)) / vec2(1.22, .98)) + .11 * n + br, r2 = length((p - vec2(.10, .05)) / vec2(.72, .60)) - .08 * n - br;
  float r3 = length(p - vec2(2.35, 1.1)) + .05 * n;
  return vec2(gs(r1 - 1., .085) + gs(r3 - .82, .09), gs(r2 - 1., .060));
}
vec3 scene(vec2 p) {
  vec2 z = ax(p, -45.); float a = z.x, P = .60, q = z.y / P + .42, i = floor(q), s = (q - i) * 2. - 1., c = (i + .08) * P;
  float f = fract(q * 20.); f = min(f, 1. - f); float rib = 1. - ss(0., max(.045, px * 25.), f);
  float A = .80 * a + .14 * sin(i * 2.1 + .5 + go(.3)) + .10 * s * s, B = .8 * c + .5 * P * (2.5 * s + .5 * s * s * s * s * s) + rib * .16;
  vec3 rgb = vec3(0.), sum = vec3(0.);
  for (int k = 0; k < 9; k++) {
    float l = float(k) / 8.; vec3 w = vec3(gs(l - .08, .30) + .25 * gs(l - 1., .13), gs(l - .47, .24), gs(l - .86, .25));
    vec2 r = rings(A, B + (l - .5) * (.19 + .20 * s * s));
    rgb += (r.x + r.y * vec3(.30, .13, .80)) * w; sum += w;
  }
  rgb /= sum; vec3 o = pow(max(rgb, 0.), vec3(1.9, 1.75, 1.05)); o.b += .02 * rgb.b;
  float e = 1. - abs(s), seam = gs(e - .035, .028) * clamp(gs(sin(1.05 * a + 1.9 * i + .6 - go(.5)), .30) - .02, 0., 1.);
  o = o * (1. - .75 * gs(e, .05)) + seam * vec3(.55, .66, .95);
  return o + rib * (.012 + .05 * clamp(N(0, p + vec2(3., 0.)), 0., 1.)) * vec3(.35, .5, 1.);
}` },
{ id: "silk", name: "Silk", text: "One sheet of red satin, falling through the dark", accent: "#f0213a", grain: .02, noise: [1.1, 1.8], smooth: .02, at: [.25, 0],
  stops: [[0,"#030001"],[.14,"#160004"],[.30,"#48000e"],[.48,"#9c051c"],[.64,"#dc0f2b"],[.80,"#ff2f35"],[.92,"#ff7a66"],[1,"#ffe0cf"]], glsl: `
float cloth(vec2 q) {                  // how high the cloth stands: a few deep folds, fanning out
  float u = q.y * (1.25 - .22 * q.x) + .26 * sin(.9 * q.x + go(.31)) + .22 * N(0, q * .7);
  float k = sin(3.4 * u + .5 * q.x + go(.31));
  return .24 * k + .125 * sin(7.3 * u - .9 * q.x - go(.31) + 1.3 + .8 * k) + .040 * sin(15. * u + 1.6 * q.x + go(.62) + 2.2 * N(1, q * .7)) + .012 * sin(31. * u - 2. * q.x + 3. * N(0, q));
}
vec3 scene(vec2 p) {
  vec2 q = ax(p - vec2(.10, .12), 34.); float a = q.x, b = -q.y;
  float hem = -.10 + .15 * sin(1.25 * a + .6 + go(.31)) + .05 * sin(2.9 * a - go(.62)), slope = .1875 * cos(1.25 * a + .6 + go(.31)) + .145 * cos(2.9 * a - go(.62));
  float d = (b - hem) / sqrt(1. + slope * slope), w = max(px * 1.4, .002), D = max(d, 0.);
  vec3 back = pal(.05 + .10 * exp(-length(p - vec2(.6, -.3)) * 1.2)) * (1. - .7 * exp(min(d, 0.) * 5.));
  if (d < -w) return back;
  vec2 s = vec2(a, b); float h = cloth(s); const float E = .012;
  vec2 g = vec2(cloth(s + vec2(E, 0.)) - h, cloth(s + vec2(0., E)) - h) / E; g.y += 1.1 * exp(-D * 13.);
  vec3 n = normalize(vec3(-g, 1.)), l = normalize(vec3(-.35, .62, .62));
  float lit = max(dot(n, l), 0.), sat = pow(lit, 4.), hot = pow(lit, 60.), low = ss(-.40, .22, h), back2 = pow(max(dot(n, normalize(vec3(.3, -.75, .45))), 0.), 4.);
  float room = .30 + .85 * gs(a - .15 - .25 * sin(go(.31)), 1.25);
  float v = .05 + .17 * low + (.62 * sat + .20 * back2) * mix(.40, 1., low) * room;
  vec3 c = pal(v) + hot * low * room * vec3(1., .40, .28) * .8;
  float glint = .10 + 1.3 * sat + 3. * hot + 1.2 * pow(.5 + .5 * sin(1.7 * a - go(.62)), 6.);
  c += vec3(1., .52, .15) * gs(D - .008, max(.0045, px * 1.2)) * glint * room;
  return 1. - exp(-mix(back, c, ss(-w, w, d)) * 1.25);
}` },
{ id: "horns", name: "Horns", solid: true, text: "Red lacquer and a slow gold light", accent: "#ff2a3c", grain: .02, noise: [1.3, 2], smooth: .02, at: [0, 0],
  stops: [[0,"#020001"],[.14,"#140004"],[.30,"#44000c"],[.48,"#94041a"],[.64,"#dc102c"],[.78,"#ff4a40"],[.90,"#ffae86"],[1,"#fff3e4"]], glsl: `
vec3 room(vec3 r) {                    // what the lacquer mirrors: a tall red light, a gold one that travels, a dim floor
  float tall = ss(.16, .02, abs(r.x + .52)) * ss(-.9, -.2, -r.y) * ss(1., .6, abs(r.y)), t = -.10 + .50 * sin(go(.62));
  return pal(.10 + .16 * ss(.7, -.9, r.y)) + vec3(1., .52, .40) * tall * 1.2 + vec3(1., .38, .06) * (2.6 * gs(r.y - t, .16) + .30) * ss(.30, .62, r.x) * ss(.99, .80, r.x) + vec3(.9, .02, .04) * .55 * pow(max(-r.y, 0.), 3.);
}
vec3 scene(vec2 p) {
  float z = clamp(asp * .90, .40, 1.); vec2 q = (p - vec2(.48 * ss(.7, 1.6, asp), .02)) / vec2(z, 1.); float side = q.x < 0. ? -1. : 1.;
  float far = length((q - vec2(0., .1)) * vec2(.75, .9)); vec3 c = pal(.03 + .46 * exp(-far * far * 1.5) * (.85 + .15 * sin(go(.62)))) * .75;
  float s = (1.25 - q.y) / 2.12, sway = .012 * sin(go(.62) + 2. * s), k = clamp(s, 0., 1.);   // each horn: a middle line that swings out and back, thinning to a point
  float mid = .20 + .74 * sin(2.25 * k) * (1. - .28 * k) + .10 * k * k * k + sway * k, bend = (1.665 * cos(2.25 * k) * (1. - .28 * k) - .207 * sin(2.25 * k) + .30 * k * k) / 2.12;
  float thick = .335 * pow(max(1. - k, 0.), .66) * (1. - .12 * k) + .0005, run1 = 1. / sqrt(1. + bend * bend), x = (abs(q.x) - mid) * run1 / thick;
  float d = max((abs(x) - 1.) * thick, (s - 1.) * 2.12), w = max(px * 1.4, .002) / z;
  c *= 1. - .60 * exp(-max(d, 0.) * 6.);
  if (d < w) {
    x = clamp(x, -1., 1.); float up = sqrt(max(1. - x * x, 0.)); vec3 n = normalize(vec3(vec2(run1, bend * run1) * x, up + .02)); n.x *= side;
    vec3 v = reflect(vec3(0., 0., -1.), n); float f = pow(1. - n.z, 4.);
    vec3 m = pal(.06 + .50 * pow(max(dot(n, normalize(vec3(-.55, -.45, .6))), 0.), 1.6)) + room(v) * (.55 + .8 * f);
    m += vec3(1., .42, .09) * pow(1. - n.z, 6.) * 1.9 * (.10 + gs(k - .5 - .5 * sin(go(.31) + side * .5), .22));
    m *= ss(1.02, .15, q.y); c = mix(c, m, ss(w, -w, d));
  }
  return 1. - exp(-c * 1.3);
}` },
{ id: "frame", name: "Frame", solid: true, text: "Molten red and gold, hung on a crimson wall", accent: "#ffb03a", grain: .03, noise: [1.5, 1.7, 1.9, 3.2], smooth: .02, at: [0, 0],
  stops: [[0,"#0a0002"],[.16,"#3a0009"],[.32,"#8e0418"],[.48,"#dc1a26"],[.62,"#ff5a1f"],[.76,"#ffa52e"],[.89,"#ffdc86"],[1,"#fffaea"]], glsl: `
vec3 scene(vec2 p) {
  float A = .58 * clamp(asp * 1.35, .62, 1.), B = .026; vec2 q = p - vec2(0., -.12); vec2 u = abs(q); float box = max(u.x, u.y), w = max(px * 1.4, .002);
  float brush = N(3, p * vec2(1.2, 14.)) + .7 * N(2, p * vec2(3., 46.)) * N(1, p * 1.5);
  vec3 c = vec3(.30, .002, .011) * (1. + .07 * brush + .12 * N(0, p * .8)) * (1.35 - .85 * ss(.2, 2.1, length(p - vec2(-.5, -.7))));
  vec2 o = max(abs(q - vec2(.035, .075)) - A, 0.); c *= 1. - .72 * exp(-length(o) * 7.);
  c += vec3(1., .012, .010) * .14 * exp(-length(max(u - A - B, 0.)) * 4.) * (.8 + .2 * sin(go(.62)));
  if (box < A + B + w) {
    float top = u.x > u.y ? sign(q.x) : 2. * sign(q.y), t = (box - A) / B, turnd = atan(q.y, q.x);
    float face = top == 2. ? .35 : top == -2. ? 1. : top == -1. ? .8 : .5, bev = t < .25 ? 1.35 - face : t > .75 ? face : .62;
    float glint = pow(.5 + .5 * cos(turnd - go(.62)), 24.) + .5 * pow(.5 + .5 * cos(turnd - go(.62) + 3.1), 24.);
    vec3 gold = mix(vec3(.26, .075, .008), vec3(1., .52, .12), bev) * .78 + vec3(1., .82, .5) * glint * (.4 + .9 * bev);
    c = mix(c, gold, ss(w, -w, box - A - B));
    if (box < A + w) {
      vec2 s = q / A * 1.05, k = vec2(N(0, s * 1.1), N(1, s * 1.1)); k = vec2(N(1, s * .9 + 1.1 * k), N(2, s * .9 - 1.1 * k + 3.));
      float v = N(3, s * .35 + .55 * k), e = .5 + .5 * sin(3.4 * v + 2.2 * k.x + go(.31)), ridge = pow(1. - abs(sin(2.6 * v + 3. * k.y)), 5.);
      vec3 m = pal(.10 + .62 * e * e + .16 * (.5 + .5 * k.y) + .28 * ridge) * (.85 + .3 * k.x); m *= 1. - .75 * exp(-(A - box) * 16.) ; 
      c = mix(c, m, ss(w, -w, box - A));
    }
  }
  return clamp(c, 0., 1.);
}` },
{ id: "smoke", name: "Smoke", text: "Red smoke rising off a gold ember", accent: "#ff3b30", grain: .02, noise: [1.1, 1.9], smooth: .02, at: [0, 0],
  stops: [[0,"#020001"],[.14,"#160003"],[.30,"#4c0009"],[.48,"#a30716"],[.64,"#ee2222"],[.78,"#ff6a2c"],[.90,"#ffc06a"],[1,"#fff4dc"]], glsl: `
vec2 arm(float a) { return vec2(cos(a), sin(a)); }
vec2 by(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec3 scene(vec2 p) {
  vec2 q = p - vec2(.45 * ss(.7, 1.6, asp), 0.); float up = clamp((1.15 - q.y) / 2.2, 0., 1.2), n = N(0, vec2(q.x * .6, q.y * .9)); vec3 c = pal(.03 + .06 * exp(-dot(q, q)));
  for (int k = 0; k < 2; k++) {        // each plume is a folded sheet, drawn as threads so close they melt together
    float K = float(k), I = 0., rise = 2.6 * up, A = up * (.25 + up), wide = .75 + .3 * K, soft = .005 + .012 * up, f = -.5 + .5 / 26.;
    if (abs(q.x) > A * (.9 + .5 * wide + 2. * (2.4 + wide) / 26.) + .06 * up + .16 * up * abs(n) + 2. * soft + .06) continue;
    vec2 a = arm(1.5 * rise - go(.62) + K * 2.9 + 1.9 * f), b = arm(2.9 * rise - go(.94) + 4.2 * f + K * 1.7), e = arm(4. * rise - go(1.25) + 5. * f), h = arm(9. * f + K * 2. + rise), ta = arm(1.9 / 26.), tb = arm(4.2 / 26.), te = arm(5. / 26.), th = arm(9. / 26.);
    for (int i = 0; i < 26; i++) {     // four hands turn a little for each thread, instead of a sine each
      float x = A * (.60 * a.y + .30 * b.y + wide * f) + .06 * e.y * up + .16 * up * n + .03 * f;
      float gap = abs(A * (1.14 * a.x + 1.26 * b.x + wide) + .30 * e.x * up + .03) / 26., wd = soft * soft + gap * gap, far = q.x - x;
      float near = max(1. - .25 * far * far / wd, 0.); near *= near; I += near * near * (.0062 + .0246 * up) * inversesqrt(wd) * (.6 + .4 * h.x);
      a = by(a, ta); b = by(b, tb); e = by(e, te); h = by(h, th); f += 1. / 26.;
    }
    float glow = exp(-up * 2.3); I *= .20 / (.40 + up * .5); I *= ss(1.3, .85, up);
    c += pal(clamp(.24 + .30 * I + .42 * glow, 0., .92)) * I * (.55 + 1.5 * glow);
  }
  float r = length((q - vec2(0., 1.02)) * vec2(1., 1.3)); c += vec3(1., .022, .010) * exp(-r * 2.7) * (.75 + .2 * sin(go(.94))) + vec3(1., .62, .25) * exp(-r * r * 40.) * 1.2;
  return 1. - exp(-c * 1.4);
}` },
{ id: "waiting", name: "Waiting", solid: true, text: "A pale blue evening through the windscreen", accent: "#8fb0c8", grain: .035, noise: [.7, 1.1, 1.7], smooth: .02, at: [.30, 0],
  stops: [[0,"#0b111d"],[.12,"#161f31"],[.24,"#1f2d43"],[.36,"#2b3d55"],[.48,"#3b526b"],[.60,"#56728b"],[.72,"#7e98ac"],[.84,"#abc0ce"],[.93,"#cddce5"],[1,"#eaf1f4"]],
  data: r => {                         // four hazy layers (where each starts to climb, left and right, and how steeply), then five faint lights (x, y, size, strength)
    const d = []; for (let k = 0; k < 4; k++) d.push([.30, .05, -.42, -.98][k] + r(-.16, .16), [.42, .72, 1.02, 1.42][k] + r(-.16, .16), [.26, .50, .85, 1.5][k] * r(.75, 1.25), [.22, .46, .80, 1.4][k] * r(.75, 1.25));
    for (let i = 0; i < 5; i++) d.push([-1.22, -.62, -.16, .70, 1.18][i] + r(-.16, .16), [-.26, .02, .15, .12, -.06][i] + r(-.05, .05), [.060, .040, .022, .024, .044][i] * r(.8, 1.2), r(.6, 1));
    return d;
  }, glsl: `
float climb(float z) { return log(1. + exp(z * 11.)) / 11.; }
vec3 scene(vec2 p) {
  float x = p.x, z = clamp(asp * .95, .50, 1.), H = .20, n = N(0, p * .9), m = N(1, p * vec2(.8, 1.3)); vec2 s = (p - vec2(.22 + .05 * sin(go(.31)), -.80)) * vec2(.52, .85);
  float t = .64 + .28 * exp(-dot(s, s)) + .02 * n; vec3 c = pal(t); p.x = .30 + (x - .30) / z;   // on a phone the street closes in
  for (int k = 0; k < 4; k++) {        // far to near, each a little darker and softer, like mist over a street
    vec4 l = R[k]; float K = float(k), soft = .065 + .025 * K, top = H - .10 + .085 * K - l.z * climb(l.x - p.x) - l.w * climb(p.x - l.y) + .05 * m + .035 * sin(go(.31) + 1.7 * K + 1.3 * x), d = p.y - top;
    c = mix(c, pal(.665 - .115 * K + (.09 - .01 * K) * ss(.02, .45, d) - .13 * ss(.15, .75, d) + .025 * m), ss(-soft, soft, d) * .94);
  }
  for (int i = 4; i < 9; i++) {
    vec4 l = R[i]; float f = float(i), r = length((p - l.xy - .012 * vec2(sin(go(.31) + f), cos(go(.31) + 2. * f))) * vec2(z, 1.)) / l.z;
    c += (vec3(1., .86, .74) * .62 * exp(-r * r * 1.6) + vec3(1., .66, .50) * .13 * exp(-r * .62)) * l.w * (.8 + .2 * sin(go(.62) + 2.4 * f)) * (1. - c);
  }
  p.x = x; float d = p.y - (.62 + .034 * (x - .5) * (x - .5) - .035 * x), e = max(d, 0.), w = .012, lit = .5 + .5 * sin(.9 * x - go(.31) + .8);
  vec3 dash = pal(.11 + .26 * ss(.03, .30, e) * (.75 + .25 * lit) + .10 * exp(-e * 60.) * lit + .02 * n);
  float fold = p.y - (.80 + .05 * (x - .2) * (x - .2) + .02 * x); dash = mix(dash, pal(.20 + .16 * ss(0., .25, fold) + .10 * exp(-max(fold, 0.) * 30.) * (1. - lit)), ss(-w, w, fold));
  c = mix(c, dash, ss(-w, w, d));
  return c;
}` },
{ id: "eclipse", name: "Eclipse", solid: true, text: "A black sun whose light tells the time of day", accent: "#6f9dff", grain: .03, noise: [2.2, 4.5], smooth: .02, at: [0, 0],
  stops: [[0,"#010103"],[.12,"#02040b"],[.26,"#050c22"],[.42,"#0b2055"],[.58,"#1d4bb0"],[.72,"#4f8cf0"],[.85,"#a9cdff"],[1,"#fbfdff"]],
  data: r => [r(.92, 1.06), r(0, 6.28), r(0, 6.28), r(.8, 1.25)], glsl: `
vec3 scene(vec2 p) {                   // the light stands where the sun does: left at six in the morning, top at noon, right at six, bottom at midnight
  float R0 = min(.70, asp * .80) * R[0].x, r = length(p) + 1e-4, d = (r - R0) / R0; vec2 u = p / r, sun = vec2(-sin(day * TAU), cos(day * TAU)) + M * vec2(asp, 1.) * 1.7; sun /= max(length(sun), .05);
  float c = dot(u, sun), wide = pow(max(.5 + .5 * c, 0.), 2.6), near = pow(max(.5 + .5 * c, 0.), 18.), o = max(d, 0.), beat = 1. + .07 * sin(go(.62) + R[0].y), out1 = ss(-.003, .003, d);
  vec2 s = p - sun * R0 * 1.004; float far = length(s) / R0; const vec3 ICE = vec3(.62, .80, 1.), SKY = vec3(.10, .32, 1.), DEEP = vec3(.012, .05, .26);
  float ray = max(1. + .55 * N(0, u * 2.1 + .25 * o) + .30 * N(1, u * 3.) * ss(0., .4, o), .15);     // the light around it, combed into soft rays
  vec3 col = DEEP * (.45 * wide * exp(-o * 3.) * ray + .012) + SKY * ((.012 + .16 * wide) * exp(-o * 13.) + .16 * near * exp(-o * 4.5) * ray + .62 * beat * exp(-far * 7.) + .022 * exp(-far * 2.2));
  col = (col + ICE * .8 * beat * exp(-far * 14.)) * out1;
  float w = .0020 + .0075 * near * beat, rim = exp(-pow(d / w, 2.)), soft = .22 * exp(-abs(d) / (w * 3.5));     // the edge itself
  col += (mix(SKY * .9, mix(ICE, vec3(1.), near), ss(0., .75, wide)) * rim + mix(SKY, ICE * vec3(.6, .85, 1.), near) * soft) * (.07 + .85 * wide + 3. * near);
  col += (1. - out1) * (SKY * (.030 * wide * exp(d * 14.) + .16 * near * exp(d * 26.) + .010 * exp(-far * 3.)) + DEEP * .008);      // a little spills over the edge
  col += ICE * (vec3(2.2) * exp(-far * far * 700.) + .6 * exp(-far * 28.) * vec3(.55, .8, 1.)) * beat;
  return 1. - exp(-col * 1.5);
}` },
{ id: "field", name: "Field", text: "Lines of force, parting around your hand", accent: "#4f8cf0", grain: .025, noise: [.75, 1.5], smooth: .02, at: [0, 0],
  stops: [[0,"#010103"],[.14,"#03060f"],[.30,"#0a1838"],[.46,"#15357c"],[.62,"#2a66d8"],[.76,"#64a2ff"],[.89,"#c2dcff"],[1,"#ffffff"]],
  data: r => [r(-32, -12), r(.30, .46), r(0, 6.28), r(0, 6.28), r(-1.2, -.7), r(-.5, .5), r(.7, 1.2), r(-.5, .5)], glsl: `
vec3 body[3];
float open(vec2 q) { return q.y + R[0].y * N(0, q + vec2(0., .1 * sin(go(.31)))) + .10 * N(1, q); }
float flow(vec2 q) {                   // each line keeps one value of this; round bodies push the lines apart
  float v = open(q);
  for (int i = 0; i < 3; i++) { vec2 d = q - body[i].xy; float a = body[i].z * body[i].z, r = dot(d, d); v = mix(v, open(body[i].xy), a / max(r, a)); }
  return v;
}
float rnd1(float n) { return fract(sin(n * 91.17) * 4375.5453); }
vec3 scene(vec2 p) {
  vec2 q = ax(p, R[0].x); float small = clamp(asp * .8, .55, 1.);
  body[0] = vec3(ax(M * vec2(asp, 1.) / zoom + at + .05 * vec2(sin(go(.31)), cos(go(.62))), R[0].x), .30 * small);
  for (int i = 0; i < 2; i++) { vec4 b = R[1]; vec2 c = i == 0 ? b.xy : b.zw; float f = float(i) * 2.4 + R[0].z; body[i + 1] = vec3(c * vec2(small, 1.) + .13 * vec2(sin(go(.31) + f), cos(go(.31) + f * 2.)), (i == 0 ? .13 : .17) * small);
    vec2 d = body[i + 1].xy - body[0].xy; float l = length(d) + 1e-4, room = body[0].z + body[i + 1].z + .10 * small; body[i + 1].xy += d / l * log(1. + exp((room - l) * 14.)) / 14.; }      // the big one pushes the small ones out of its way
  float h = .002, many = 44., v = flow(q), tight = length(vec2(flow(q + vec2(h, 0.)), flow(q + vec2(0., h))) - v) / h, n = v * many, id = floor(n);
  float away = abs(fract(n) - .5) / (many * max(tight, .02)), w = max(px * .8, .0013), line = 1. - ss(w * .5, w * 1.7, away), crowd = ss(px * 2., px * 5., 1. / (many * tight));
  line = mix(min(3. * w * many * tight, 1.), line, crowd);
  float own = rnd1(id), run1 = sin(q.x * (1.1 + own) - go(.94) + own * 40.), pulse = pow(max(run1, 0.), 14.), press = ss(.9, 2.6, tight);
  float lit = .20 + .16 * own + .52 * press + .42 * pulse; vec3 c = pal(.04 + .05 * press) + pal(lit) * line * (.30 + .9 * press + 1.1 * pulse);
  float inside = 1.; for (int i = 0; i < 3; i++) { float r = length(q - body[i].xy) / body[i].z; inside *= ss(.985, 1.015, r); c += pal(.55) * .10 * exp(-abs(r - 1.) * 9.) * step(1., r); }
  return 1. - exp(-c * mix(0., 1.7, inside) - pal(.03) * (1. - inside));
}` },
{ id: "mach", name: "Mach", solid: true, text: "Twin flames over black blades", accent: "#4f7dff", grain: .022, noise: [2.2, 4.5], stops: BURN, smooth: .02, at: [0, 0], glsl: MACH + `
vec3 scene(vec2 p) { return 1. - exp(-mach(ax((vec2(p.x, -p.y) - vec2(asp * .34, .30)) / min(1., asp * .95), -48. + 3. * M.x)) * 1.6); }` },
{ id: "core", name: "Core", solid: true, text: "Looking into the engine while it burns", accent: "#3a8dff", grain: .022, noise: [2.2, 4.5], stops: BURN, smooth: .02, at: [0, 0], glsl: CORE + `
vec3 scene(vec2 p) { return 1. - exp(-core((vec2(p.x, -p.y) - vec2(min(asp * .34, .62) - .28 * max(1. - asp, 0.), .10)) / min(1., asp * .85) / 1.8) * 1.6); }` },
{ id: "bloom", name: "Bloom", text: "Pink petals, opening and never fully open", accent: "#ff6fa3", grain: .016, noise: [1.1, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#5a0b45"],[.15,"#9c1763"],[.31,"#df2c79"],[.47,"#ff568f"],[.63,"#ff82a6"],[.78,"#ffaabf"],[.90,"#ffcdd3"],[1,"#ffece4"]], glsl: `
vec3 scene(vec2 p) {                   // rings of three petals, each ring lying on the next wider one. They grow and turn, and new ones come out of the middle
  const float GROW = .36, THREE = TAU / 3., LEAN = .42;
  const vec3 SUN = vec3(-.50, -.62, .60);
  p += .6 * texture(F, vec2(p.x / asp, -p.y) * zoom * .5 + .5).xy * liquid;      // the water bends the picture less here, because the petals themselves give way
  vec2 c = vec2(min(asp * .30, .52), .12), q = p - c; float grow = run(.17, 1.), fr = grow - floor(grow);
  q += .040 * vec2(N(0, p * .8), N(0, p.yx * .8 + 3.));
  float far = length(q), first = floor((log(min(far, length(q - vec2(.08, -.06))) + .02) + 3.8) / GROW - fr - 1.), see = 1., shade = 1.; vec3 col = vec3(0.);
  for (int i = 0; i < 8; i++) {        // from the top down, until nothing shows through
    float n = max(first, 0.) + float(i) + fr, R = -3.8 + GROW * n, size = exp(R), age = ss(0., 1.5, n), wide = ss(3., 11., n);
    vec2 o = q - (vec2(.08, -.06) + .05 * vec2(M.x, -M.y)) * exp(-size * 1.6);      // the middle stands closer to you than the edge
    float r = length(o) + 1e-4, lr = log(r), th = atan(o.y, o.x) - n * .80 + LEAN * lr, near = floor(th / THREE + .5); vec2 er = o / r, et = vec2(-er.y, er.x);
    for (int k = -1; k < 2; k++) {     // every petal lies over the one after it
      float id = floor(mod(near + float(k) + .5, 3.)), turn0 = (near + float(k)) * THREE, u = id * 2.1 + n * .9, own = mix(.45, 1., wide);
      float away = max(abs(th - turn0) - .38, 0.); away *= away; if (R + .29 - .10 * away - .16 * away * away - lr < -.9) continue;      // too far off to lie or throw a shadow here
      float beat = (id < .5 ? go(.55) : id < 1.5 ? go(.80) : go(1.05)) + n * 1.9 + id * 2.4, open = sin(beat), curl = sin(beat - 1.3);      // every petal keeps its own time
      float mid = R - .22, aim = turn0 + n * .80 - LEAN * mid; vec2 dir = vec2(cos(aim), sin(aim)), at0 = c + (q - o) + exp(mid) * dir, far0 = hand.xy - at0;
      float near0 = exp(-dot(far0, far0) / pow(.10 + .50 * size, 2.)), up = near0 * hand.z, down = near0 * hand.w;      // the one under the pointer opens towards it, and gives way when pressed
      vec2 blow = texture(F, vec2(at0.x / asp, -at0.y) * zoom * .5 + .5).xy * liquid / max(size, .30);      // a stroke pushes it along
      float lift = clamp(own * .055 * open + .13 * up - .20 * down + 1.5 * dot(blow, dir), -.24, .19);
      float a = th - turn0 - own * .075 * sin(beat + .9) - clamp(2. * (blow.y * dir.x - blow.x * dir.y) + .16 * up * (far0.y * dir.x - far0.x * dir.y) / size, -.22, .22), b = a + .06;
      float w1 = 3. * a + u + go(.6), w2 = 5.6 * a - u * 1.7 + 1.1 * sin(2. * a + u) - go(.6), ruf = .030 + .030 * wide, b2 = b * b;
      float t = R + lift + ruf * sin(w1) + ruf * .42 * sin(w2) + .05 * exp(-b2 * 9.) - .10 * b2 - .16 * b2 * b2 - lr;
      float sl = ruf * 3. * cos(w1) + ruf * 2.35 * cos(w2) - .9 * b * exp(-b2 * 9.) - .20 * b - .64 * b * b2;
      float d = t * r / length(vec2(1. - LEAN * sl, sl)), w = max(px * 1.3, .0012), on = ss(-w, w, d);
      if (on > 0.) {
        float D = max(d, 0.) / size, lip = exp(-D * (10. + 3. * sin(2.3 * a + u * 1.3) - 2.6 * curl - 2. * up));
        float folds = cos(a * 6. + u + 1.2 * N(1, vec2(a * 1.4 + id, n * .5))) * .30 + .10 * cos(a * 17. + 3. * u) * ss(.02, .3, D);
        float sr = .75 * ss(.02, .55, D) + .25 - 1.75 * lip + .35 * sin(D * 9. + u) * exp(-D * 3.) - .28 * open - .30 * up + .55 * down, st = .50 * a + .26 * curl + folds * (.35 + .65 * exp(-D * 2.)) - .9 * sl * lip;
        vec3 nor = normalize(vec3(-(sr * er + st * et) * .80, 1.)), sun = normalize(SUN);
        float lamb = dot(nor, sun), soft = pow(clamp(lamb * .5 + .5, 0., 1.), 1.7), shine = pow(max(dot(nor, normalize(sun + vec3(0., 0., 1.))), 0.), 26.);
        float vein = .5 + .5 * sin(a * 46. + 5. * sin(a * 9. + u) + 2. * D);
        float lit = .08 + .72 * soft + .15 * exp(-D * 3.2) + .025 * (vein - .5) * ss(.03, .25, D) + .03 * wide + .16 * hand.z * exp(-dot(p - hand.xy, p - hand.xy) * 5.) + .05 * up - .10 * down;
        vec3 tone = pal(lit * mix(.42, 1., shade) + .13 * exp(-D * 26.) * (1. - .6 * soft));      // light comes through the thin edge
        float warm = clamp(.95 - 1.05 * wide + .30 * sin(u * 1.4), 0., 1.);      // apricot in the heart, a little lilac further out
        tone = mix(tone * vec3(1.02, .90, 1.02), tone * vec3(1.08, 1., .74) + vec3(.16, .035, 0.) * (1. - soft) * shade, warm);
        tone += vec3(1., .80, .80) * (.20 * shine + .30 * gs(d / size - .012, .012 + px / size) * soft * soft) * shade;
        col += see * on * tone * mix(.7, 1., age);
        see *= 1. - on;
      }
      shade *= 1. - .75 * exp(-max(-d, 0.) / size * 5.) * (1. - on) * ss(2.9, 1.7, abs(a)) * ss(-.9, -.45, t);
    }
    if (see < .004) break;
  }
  col *= .92 + .22 * exp(-dot(q - vec2(-.3, -.3), q - vec2(-.3, -.3)) * .5);
  return col / pow(1. + pow(col, vec3(12.)), vec3(1. / 12.)) * 1.05;
}` },
{ id: "chiffon", name: "Chiffon", text: "Sheer pink hems, falling one over another", accent: "#ff8fb4", grain: .022, noise: [1.1, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#1c0311"],[.14,"#4f0a2d"],[.30,"#a01e54"],[.46,"#e4497f"],[.62,"#fc7ea6"],[.78,"#ffa9c4"],[.90,"#ffcfdd"],[1,"#fff0f3"]], glsl: `
const float GAP = .27;
float hem(float n, float x) {          // where the edge of sheet n hangs. n grows as the sheet falls, and its ruffles change with it
  float k = 1.05 * x + n * .72 + go(.31), m = sin(k);
  return GAP * n + .25 * m + .115 * sin(2.3 * x - n * 1.25 + 1.7 * m - go(.31)) + .040 * sin(5.2 * x + n * 1.9 + 2.4 * m + go(.6)) * (.5 + .5 * sin(.8 * x - n * .9));
}
vec3 scene(vec2 p) {
  vec2 q = ax(p, 24.); q.x += .10 * N(0, q * .7); float fall = run(.085, 1.), fr = fall - floor(fall), top = ceil((q.y + .42) / GAP - fr), see = 1., shade = 1., v = 0., hot = 0.;
  for (int i = 0; i < 9; i++) {        // from the front sheet back
    float n = top - float(i) + fr, h = hem(n, q.x), sl = (hem(n, q.x + .01) - h) / .01, d = (q.y - h) / sqrt(1. + sl * sl), w = max(px * 1.3, .0012), on = ss(-w, w, d);
    if (on > 0.) {
      float D = max(d, 0.), face = .5 - .5 * sl / sqrt(1. + sl * sl), along = q.x * 1.1 + n * 1.7;
      float fold = D + .045 * sin(along * 1.6 + go(.31)) * ss(0., .15, D), light = .35 + .65 * pow(.5 + .5 * sin(along - go(.6) + 1.2 * sl), 2.);
      float sheen = gs(fold - .115, .040) + .75 * gs(fold - .30, .060) + .5 * gs(fold - .50, .08), crease = gs(fold - .052, .024) + .8 * gs(fold - .205, .050) + .7 * gs(fold - .40, .06);
      float lit = .36 + .22 * face + .09 * sin(n * 2.3) + .60 * sheen * light * (.4 + .6 * face) - .17 * crease + .24 * exp(-D * 30.) - .10 * ss(.1, .5, D);
      v += see * on * shade * lit; hot += see * on * shade * gs(d - .005, .0045 + px) * (.15 + .85 * face * face);
      see *= 1. - on;
    }
    shade *= 1. - .60 * exp(-max(-d, 0.) * 9.5) * (1. - on);
    if (see < .004) break;
  }
  float room = .50 + .62 * exp(-dot(p - vec2(.35, -.25), p - vec2(.35, -.25)) * .42);
  vec3 col = pal(1.04 * (1. - exp(-v * room * 1.95))) + vec3(1., .55, .68) * hot * room * .55;
  return col / pow(1. + pow(col, vec3(4.)), vec3(.25)) * 1.04;
}` },
{ id: "plume", name: "Plume", text: "Fine pink strands, swept up in one breath", accent: "#ff6f9f", grain: .02, noise: [1.1, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#1a0312"],[.14,"#4a0a2c"],[.30,"#981c50"],[.46,"#dc3d78"],[.62,"#fb719f"],[.78,"#ffa3bf"],[.90,"#ffd0dc"],[1,"#fff3f4"]], glsl: `
float rnd(float n) { return fract(sin(n * 91.17 + 3.1) * 4375.5453); }
vec3 scene(vec2 p) {                   // strands lie along circles round a point high above, and end in loose tips on the right
  vec2 q = p - vec2(min(asp * .18, .32) - 1.0 * max(1. - asp, 0.), -1.25); float r0 = length(q), th = atan(q.x, q.y), see = 1., shade = 1., v = 0.;      // th: 0 straight down, growing to the right
  float bg = .50 + .30 * exp(-dot(p - vec2(-.3, -.6), p - vec2(-.3, -.6)) * .8) - .10 * p.y;
  for (int i = 0; i < 7; i++) {        // from the front sweep back
    float k = 6. - float(i), R = .62 + .235 * k + .07 * sin(k * 2.4), r = r0 + .075 * sin(th * 2.3 + k * 1.3 + go(.31)) + .10 * th * sin(k * 1.9) + .03 * sin(th * 5. - k + go(.6)), d = r - R;
    if (d < -.5) continue;
    float cell = d * 46. + .8 * N(1, vec2(d * 3., th * .5 + k)), id = floor(cell), f = cell - id - .5, hold = 1. - 4. * f * f, a = rnd(id + k * 31.), b = rnd(id * 1.7 + k * 17. + 5.);
    float end = .62 + .16 * sin(k * 2.1 + 1.) + .42 * a * a + .05 * sin(go(.6) + a * 6. + k) - 1.1 * f * f - .25 * d, w = max(px * 1.4, .002);
    float on = ss(-w, w, d) * ss(-.03, .03, end - th);
    if (on > 0.) {
      float run1 = .5 + .5 * sin(th * 2.6 + k * 1.7 + d * 3. - go(.62)), round1 = 1. - 2.6 * f * f, band = pow(run1, 3.);
      float lit = .30 + .20 * a * hold + .12 * round1 + .34 * band * (.60 + .40 * b * hold) + .20 * exp(-d * 24.) + .14 * ss(.5, 0., end - th) - .10 * ss(.0, .8, d);
      v += see * on * shade * lit; see *= 1. - on;
    }
    shade *= 1. - .52 * exp(-max(-d, 0.) * 9.) * (1. - on) * ss(.40, -.35, th - .62 - .16 * sin(k * 2.1 + 1.));
    if (see < .004) break;
  }
  v += see * bg * mix(1., shade, .55);
  vec3 col = pal(clamp(v * 1.08, 0., 1.));
  return col;
}` },
{ id: "vigil", name: "Vigil", text: "The last light, breathing behind the dark", accent: "#8fa3bd", grain: .045, noise: [1.1, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#020204"],[.16,"#0a0c11"],[.34,"#1b2029"],[.52,"#3e4856"],[.70,"#7b8794"],[.86,"#bfc5c8"],[1,"#f1efe9"]], glsl: VIGIL + `
vec3 scene(vec2 p) { return pal(1. - exp(-vigil(ax(p - vec2(min(asp * .16, .26), 0.), -13.)) * 1.75)); }` },
{ id: "umber", name: "Umber", text: "Oil paint that never dries", accent: "#c98f3c", grain: .03, noise: [1.0, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#040403"],[.25,"#0d2a20"],[.5,"#5b1210"],[.75,"#b8782a"],[1,"#ead9b4"]], glsl: UMBER + `
vec3 scene(vec2 p) {
  vec2 q = ax(p - vec2(min(asp * .10, .18), .05), -27.), g; float wet, streak; vec3 col = umber(q, g, wet, streak);
  float s = dot(ax(g, 27.), normalize(vec2(-.7 + .4 * M.x, -.7 - .4 * M.y))), lum = dot(col, vec3(.3, .6, .1));
  col *= 1. + .40 * clamp(s, -1.5, 1.8); col += vec3(1., .90, .72) * pow(max(s, 0.), 3.) * wet * (.0035 + .06 * lum);      // wet paint catches the lamp
  return 1. - exp(-col * (.26 + .92 * exp(-dot(q, q) * .50)) * 1.9);
}` },
{ id: "tempest", name: "Tempest", text: "A storm cut into black, one line at a time", accent: "#cfc2a4", grain: .03, noise: [1.0, 2.3], smooth: .02, at: [0, 0],
  stops: [[0,"#040404"],[.4,"#2a2822"],[.75,"#a39a84"],[1,"#efe6d0"]], glsl: TEMPEST + `
vec3 scene(vec2 p) {
  vec2 t = tempest(p - vec2(min(asp * .40, .72), .34), vec2(-.707 + .4 * M.x, -.707 - .34 * M.y)); vec3 bone = mix(vec3(.50, .44, .33), vec3(.88, .80, .64), ss(.1, .8, t.x));
  return vec3(.0014, .0014, .0015) + bone * t.y * (.22 + .85 * ss(.0, .6, t.x)) + vec3(.012, .011, .009) * t.x;
}` },
{ id: "cinder", name: "Cinder", text: "Black paper, burning down to the next sheet", accent: "#ff6a2b", grain: .035, noise: [1.0, 2.4], smooth: .02, at: [0, 0],
  stops: [[0,"#040303"],[.3,"#1b1512"],[.55,"#7a1f08"],[.8,"#ff6a1e"],[1,"#ffd9a0"]], glsl: CINDER + `
vec3 scene(vec2 p) {
  vec3 paper, fire = cinder(p, normalize(vec2(-.6 + .4 * M.x, -.8 - .3 * M.y)), .12 + 1.05 * exp(-dot(p - vec2(-.35, -.35), p - vec2(-.35, -.35)) * .6), paper); return 1. - exp(-(paper + fire) * 1.6);
}` },
{ id: "host", name: "Host", text: "Something alive, and it can feel you", accent: "#b6e03a", grain: .010, noise: [1.1, 2.3], smooth: .02, at: [0, 0],
  stops: [[0,"#020504"],[.22,"#06251f"],[.45,"#1c6b45"],[.68,"#93c42c"],[.86,"#e6f08a"],[1,"#fffbe2"]], glsl: HOST + `
vec3 scene(vec2 p) {
  const float w = .0180, tall = 1.36; vec2 size = vec2(w, w * tall), g = dry / size, i = floor(g), q = (g - i - .5) * vec2(1., tall), c = under((i + .5) * size); float h = hash(i), one = px / w;
  vec2 b = vec2(min(asp * .22, .42), .06) + .03 * vec2(sin(go(.31)), cos(go(.45))) + .07 * hand.z * (hand.xy - vec2(.3, 0.)) / (1. + length(hand.xy));
  float v = host(c, b), r = length((p - b) * vec2(.8, 1.)); vec3 back = mix(vec3(.0003, .0008, .0008), vec3(.0010, .0050, .0038), exp(-r * r * 2.4));      // nothing behind it but dark, so its edge is clean
  if (v < .07) return back;
  float k = hash(i + beatOf(h, .5 + 1.5 * v) * 7.31); vec2 s = ink(rune(k, max(v, .35), q), .050 + .030 * v, one) * inside(q);
  vec3 hot = mix(pal(.36 + .70 * v), vec3(1., .07, .10) * (.45 + .8 * v), clamp(blood, 0., 1.) * .85);
  return mix(back, hot * (.45 + 1.0 * v), s.x);
}` },
{ id: "undertow", name: "Undertow", text: "Every word going down the same drain", accent: "#ff9a3d", grain: .02, noise: [1.1, 2.2], smooth: .02, at: [0, 0],
  stops: [[0,"#050201"],[.2,"#2a0d06"],[.42,"#8a2a0c"],[.66,"#f07a1e"],[.85,"#ffd08a"],[1,"#fff8ea"]], glsl: PULL + `
vec3 scene(vec2 p) {
  vec2 b = vec2(min(asp * .18, .34), .04) + .10 * M; float v, h, one; vec2 q, c; drain(dry - b, 84., q, h, one); c = under(b + spot1) - b; v = pull(c);
  float k = hash(vec2(h * 97., beatOf(h, .25 + 1.2 * v))); vec2 s = letter(q, max(v, .06), k, 0., .036 + .05 * v * v, one); float r = length(dry - b);
  return vec3(.0012, .0005, .0003) + pal(.16 + .84 * v) * (.25 + .95 * v) * (s.x + .25 * s.y * v) + pal(.5) * .05 * v * v + pal(.95) * .8 * gs(r - HOLE, .006 + px) * (.25 + .75 * ss(-.6, 1., dot(dry - b, vec2(-.8, -.6)) / r));
}` },
{ id: "cipher", name: "Cipher", text: "The closer you look, the more there is to read", accent: "#7c8cff", grain: .02, noise: [1.0, 2.0], smooth: .02, at: [0, 0],
  stops: [[0,"#03030a"],[.22,"#120f3a"],[.45,"#3a2fb8"],[.66,"#5f8cff"],[.85,"#a8e6ff"],[1,"#fbffff"]], glsl: LETTERS + `
float deep(vec2 p) {                   // slow folds of light
  vec2 q = p * 1.15 + 5.; for (int i = 1; i < 6; i++) { float k = float(i); q += .66 / k * sin(k * 1.5 * q.yx + vec2(go(.2) + k, 1.7 * k - go(.14))); }
  float a = .5 + .5 * sin(1.6 * q.x + 1.2 * q.y), b = .5 + .5 * sin(2.6 * q.y - .8 * q.x + go(.31)); return clamp(pow(a, 1.7) * (.45 + .62 * b) * 1.05 + .30 * gs(length(p - hand.xy), .35) * hand.z, 0., 1.);
}
vec3 scene(vec2 p) {
  float w = .136, v = 0., h; vec2 i, size;
  for (int k = 0; k < 4; k++) {        // a place splits in four where there is more light
    size = vec2(w, w * LINE); i = floor(dry / size); h = hash(i + float(k) * 31.7); v = deep(under((i + .5) * size)); if (k == 3 || v < .16 + .15 * float(k) + .10 * (h - .5)) break; w *= .5;
  }
  vec2 q = (dry / size - i - .5) * vec2(1., LINE); float one = px / w, big = w / .136, k = hash(i + beatOf(h, .10 + .5 * v) * 5.17);
  vec2 s = ink(stroke(anyLetter(k), q), mix(.040, .016, big) + .055 * v * v, one) * inside(q); float fresh1 = pow(max(sin(go(.5) + h * TAU), 0.), 24.);
  return pal(.02) + pal(.10 + .88 * v + .25 * fresh1) * mix(1., .8, big) * (.30 + .85 * v) * (s.x + .22 * s.y * v) + pal(.55) * .035 * v * v;
}` },
{ id: "vellum", name: "Vellum", text: "Ink that gathers in the folds of the page", accent: "#c8452b", pale: true, grain: .02, noise: [.9, 1.9], smooth: .02, at: [0, 0],
  stops: [[0,"#101a33"],[.3,"#23407a"],[.6,"#c8452b"],[.85,"#e9d9bd"],[1,"#f4ecdd"]], glsl: LETTERS + PAGES + `
vec3 scene(vec2 p) {
  const float w = .0205; vec2 size = vec2(w, w * LINE), i = floor(dry / size), q = (dry / size - i - .5) * vec2(1., LINE), c = under((i + .5) * size); float h = hash(i), one = px / w; vec2 t = pages(ax(c, 21.));
  float v = clamp(t.x + .25 * hand.z * gs(length(c - hand.xy), .28), 0., 1.), k = hash(i + beatOf(h, .05 + .4 * v) * 3.77), s = ink(stroke(anyLetter(k), q), mix(.008, .125, pow(v, 1.15)), one).x * ss(.5, .44, abs(q.x));
  vec3 page = vec3(.90, .835, .715) * (1. - .22 * v * v) * (.90 + .10 * ss(1.6, -.8, p.y + p.x * .4)), tint1 = mix(vec3(.012, .030, .105), vec3(.56, .060, .020), ss(.35, .75, t.y + .25 * N(1, c * .9)));
  return mix(page, tint1, s * (.25 + .75 * ss(.0, .30, v)));
}` },
{ id: "loom", name: "Loom", text: "Cloth woven out of running text", accent: "#ff5a6e", grain: .02, noise: [.9, 1.8], smooth: .02, at: [0, 0],
  stops: [[0,"#05020a"],[.22,"#2a0a2e"],[.45,"#8c1240"],[.66,"#f0455c"],[.85,"#ffb48a"],[1,"#fff3e2"]], glsl: LETTERS + LOOM + `
float draft(vec2 p) {                  // what the cards say: where the bright thread comes to the top
  vec2 q = ax(p, -28.); float a = 3.4 * q.y + 1.0 * N(0, q * .8) + .9 * sin(1.2 * q.x - go(.31)); return clamp(.52 + .62 * sin(a) + .16 * sin(2. * a + 1.7 * q.x + go(.31)) + .45 * hand.z * gs(length(p - hand.xy), .24), 0., 1.);
}
vec3 scene(vec2 p) {
  vec2 cross1; Thread t = loom(dry, .043, cross1); float v = draft(under(cross1)); weave(t, v);
  vec3 yarn = t.weft > .5 ? pal(.44 + .26 * v) : vec3(.010, .016, .060), word = t.weft > .5 ? pal(.74 + .26 * v) : mix(vec3(.05, .10, .30), vec3(.16, .28, .62), t.h);
  return 1.25 * (yarn * .34 * t.round1 + word * t.ink * (.35 + .75 * t.round1)) * t.lamp * t.body;
}` },
{ id: "murmur", name: "Murmur", text: "A thousand letters, turning as one", accent: "#ff9d7a", grain: .025, noise: [1.0, 2.0], smooth: .02, at: [0, 0],
  stops: [[0,"#07040f"],[.25,"#2b1038"],[.5,"#a8385c"],[.75,"#ff9066"],[1,"#fff0dc"]], glsl: LETTERS + CROWD + FLOCK + `
vec3 scene(vec2 p) {
  float low1 = ss(-.9, 1.15, p.y + .08 * N(0, p * .6)); vec3 c = mix(vec3(.0022, .0016, .0075), vec3(.022, .005, .020), low1 * low1) + vec3(.050, .010, .008) * pow(low1, 7.);
  for (int k = 0; k < 2; k++) { float near = float(k); vec2 s; vec4 b = bird(dry, mix(.0165, .029, near), near, 4. * (1. - near), s); float d = b.x; c = mix(c, pal(.30 + .62 * d + .10 * b.y) * (.22 + .95 * d) * mix(.55, 1., near), s.x); c += pal(.55) * s.y * d * d * .07; }
  return c;
}` },
];
