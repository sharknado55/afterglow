// New wallpapers. A recipe picks one shape, one bend and one finish, five colours, some amounts and a seed.
// f(p) is the shape seen through the bend, 0 (first colour) to 1 (last colour). R[0] holds the amounts, R[51].x the circles of Field, R[51].y how big letters are, the other R are random, 0 to 1.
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

const RELIEF = `
float relief(float v) {                 // finishes that light a surface get a brightness as a low relief, dark where nothing shines
#if defined(SATIN) || defined(CHROME) || defined(VELVET)
  shade *= .05 + .95 * ss(.03, .42, v);
#endif
#ifdef CHROME
  return .30 * v;
#elif defined(SATIN)
  return .55 * v;
#elif defined(VELVET)
  return .75 * v;
#else
  return v;
#endif
}
`, LIGHT = RELIEF + `
float lit(vec3 c) { return relief(pow(dot(c, vec3(.25, .33, .42)), .64)); }                // a coloured picture as one brightness, for the palette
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
{ id: "eclipse", name: "Eclipse", glsl: `
float form(vec2 p) {                    // a dark disc with the light behind one edge; Angle turns the light, and the pointer pulls it
  float R0 = min(.70, asp * .80) * mix(1.12, .50, FINE); p -= spot(R[3], vec2(.30, .16)) * min(asp, 1.); float r = length(p) + 1e-4, d = (r - R0) / R0, o = max(d, 0.);
  vec2 u = p / r, sun = vec2(.22 * sin(go(.31) + R[3].z * TAU), -1.) + ax(M * vec2(asp, 1.), R[0].z) * 1.7; sun /= max(length(sun), .05);
  float c = max(.5 + .5 * dot(u, sun), 0.), wide = pow(c, 2.2), near = pow(c, 16.), out1 = ss(-.004, .004, d), far = length(p - sun * R0) / R0, beat = 1. + .07 * sin(go(.62) + R[3].w * TAU);
  float ray = max(1. + .60 * N(0, u * 1.9 + .25 * o) + .35 * N(1, u * mix(1.8, 4., R[4].x)) * ss(0., .4, o), .12);
#ifdef CHROME
  shade *= .06 + .94 * out1; return mix(.2, .30 * exp(-o * 2.2 + .20 * N(0, u * 1.1)) * (.55 + .45 * wide), ss(-.5, 0., d));      // a low swell around it
#endif
#ifdef LINES
  return mix(.02 + .10 * wide * exp(min(d, 0.) * 5.), .05 + (.14 + .78 * wide) * exp(-o * 1.5 + .35 * N(0, u * 1.2 + .25 * o) * ss(0., .5, o)), ss(-.02, .02, d));      // lines of equal light, closest together where it is brightest
#endif
  float w = .0024 + px * .8 + .008 * near * beat, edge = exp(-pow(d / w, 2.)), v = (.62 * wide * exp(-o * 2.6) * ray + .30 * near * exp(-o * 4.) * ray + .45 * beat * exp(-far * 6.) + .035) * out1;
  v += (1. - out1) * (.16 * wide * exp(d * 12.) + .30 * near * exp(d * 22.)) + edge * (.10 + .60 * wide + .5 * near);
  rim += (.9 * edge * near + 1.3 * exp(-far * far * 500.) + .35 * exp(-far * 22.)) * beat;
#ifdef SATIN
  v = .75 - .75 * exp(-1.2 * v); shade *= .08 + .92 * ss(0., .30, v);
#endif
#ifdef VELVET
  v = 1. - exp(-1.2 * v);
#endif
  return v;
}` },
{ id: "field", name: "Field", glsl: `
#define ONCE flat in                     // worked out by place() once for the whole picture, see vertexOf
#define MOST 8
#define SHOWN int(ceil(clamp(R[51].x, 0., 8.)))
ONCE vec4 body[MOST];                    // where, how big and which line runs into its middle. The ones that don't show are last, with no size
vec2 bend(vec2 p);
vec3 Ns(int k, vec2 p) {                // N and which way it rises
  vec3 s = vec3(0.); for (int i = 0; i < 7; i++) { vec3 w = W[k * 7 + i]; float a = dot(w.xy, p) + w.z + go((float(i) - 3.) * .11); s += vec3(sin(a), w.xy * cos(a)); }
  return s * .3402;
}
vec3 open(vec2 q) { return vec3(q.y, 0., 1.) + mix(.18, .55, R[3].x) * vec3(1., .7, .7) * Ns(0, q * .7 + vec2(0., .1 * sin(go(.31)))) + .10 * vec3(1., .6, .6) * Ns(1, q * .6); }
#ifdef EARLY
vec2 seen(vec2 p) {                     // where a point of the screen lies in the bent picture
#ifndef REEDED
  p = bend(p);
#endif
  return ax(p, R[0].z);
}
void place() {                          // one round body sits under the pointer and the others drift about
  float small = clamp(asp * .8, .55, 1.), many = R[51].x; bool late = R[5].w <= .45 && R[6].w > .45;      // then the fourth comes before the third
  for (int i = 0; i < MOST; i++) body[i] = vec4(0.);
  body[0] = vec4(seen(M * vec2(asp, 1.) / zoom + at + .05 * vec2(sin(go(.31)), cos(go(.62)))), mix(.20, .38, R[3].y) * small * clamp(many, 0., 1.), 0.);
  for (int i = 1; i < SHOWN; i++) {
    vec4 r = R[3 + (late && i == 2 ? 3 : late && i == 3 ? 2 : i)]; float f = r.x * TAU; body[i] = vec4(seen(spot(r, vec2(asp * .85, .8)) + .13 * vec2(sin(go(.31) + f), cos(go(.31) + f * 2.))), mix(.08, .26, r.z * r.z) * small * clamp(many - float(i), 0., 1.), 0.);
    for (int n = i < 4 ? 1 : 5; n > 0; n--) for (int j = i - 1; j >= 0; j--) { vec2 d = body[i].xy - body[j].xy; float l = length(d) + 1e-4, room = body[j].z + body[i].z + .10 * small; body[i].xy += d / l * log(1. + exp((room - l) * 14.)) / 14. * min(body[j].z * body[i].z * 1e4, 1.); }      // they keep out of each other's way
  }
  for (int i = 0; i < SHOWN; i++) body[i].w = open(body[i].xy).x;
}
#endif
vec3 flow(vec2 q) {                      // a line keeps one value of this, and every body pushes the lines apart. Then which way it rises
  vec3 v = open(q);
  for (int i = 0; i < SHOWN; i++) { vec2 d = q - body[i].xy; float a = body[i].z * body[i].z, r = dot(d, d), k = a / max(r, a), h = body[i].w - v.x; v.yz = v.yz * (1. - k) - (r > a ? h * 2. * k / r : 0.) * d; v.x += h * k; }
  return v;
}
float form(vec2 p) {
  vec3 g = flow(p); float v = g.x;
#ifdef LINES
  return osc(v * mix(.9, 3., FINE));      // this finish draws the lines itself
#endif
  float inside = 1., ring = 0.; for (int i = 0; i < SHOWN; i++) { float r = length(p - body[i].xy) / max(body[i].z, 1e-4); inside *= ss(.985, 1.015, r); ring += exp(-abs(r - 1.) * 9.) * step(1., r) * step(.01, body[i].z); }
  float many = mix(16., 74., FINE);
#if !defined(GLOW) && !defined(PRISM)
#define CORDS                            // thick cords, for finishes that light a surface
  many = mix(5., 20., FINE); shade *= .08 + .92 * inside;
#endif
  float tight = length(g.yz), n = v * many, id = floor(n), own = fract(sin(id * 91.17) * 4375.5453), press = ss(.9, 2.6, tight), pulse = pow(max(sin(p.x * (1.1 + own) - go(.94) + own * 40.), 0.), 14.);
#ifdef CHROME
  return .45 * inside + inside * .55 / many * cos(TAU * n) * ss(.03, .08, 1. / (many * tight));      // low, or the shine breaks up
#endif
#ifdef CORDS
  return inside * mix(.42, (.5 - .5 * cos(TAU * n)) * (.55 + .30 * own + .15 * press), ss(.02, .05, 1. / (many * tight)));
#endif
  float away = abs(fract(n) - .5) / (many * max(tight, .02)), w = max(px * .8, .0014), line = 1. - ss(w * .5, w * 1.7, away);
  line = mix(min(3. * w * many * tight, 1.), line, ss(px * 2., px * 5., 1. / (many * tight)));
  rim += inside * line * pulse * .55; return inside * (.04 + .10 * press + .14 * ring + line * (.22 + .22 * own + .62 * press + .5 * pulse));
}` },
{ id: "mach", name: "Mach", glsl: "#define MADE\n" + LIGHT + MACH + `
float form(vec2 p) {                    // the brightness of the preset, in your colours. Detail sets how close the blades lie, the seed how swept they are and how many flames there are
  float s = min(1., asp * .95) * mix(.85, 1.15, R[4].x); vec3 c = 1. - exp(-mach(vec2(p.x, -p.y) / s + vec2(.25 * (R[4].y - .5), .10 + .25 * R[4].z)) * 1.6);
  return lit(c);
}` },
{ id: "core", name: "Core", glsl: "#define MADE\n" + LIGHT + CORE + `
float form(vec2 p) {                    // Detail sets how many rings it has, the seed how far it is turned
  float s = min(1., asp * .85) * mix(1.45, 2.05, R[4].x); vec3 c = 1. - exp(-core((vec2(p.x, -p.y) - vec2(min(asp * .30, .55), .05) * (.35 + .8 * R[4].y)) / s) * 1.6);
  return lit(c);
}` },
{ id: "vigil", name: "Vigil", glsl: "#define MADE\n" + RELIEF + VIGIL + `
float form(vec2 p) {                    // Detail sets how many walls there are, the seed how far they stand open and how they wind
  return relief(1. - exp(-vigil(p - spot(R[4], vec2(.35, .12))) * 2.1));
}` },
{ id: "umber", name: "Umber", glsl: "#define MADE\n#define WET\n" + UMBER + `
float form(vec2 p) {                    // Detail sets how fine the brushes are, the seed how the sweep bends and how broad its light is
  vec2 q = p - spot(R[4], vec2(.30, .16)), g; float wet, streak, v = umber(q, g, wet, streak), s = dot(ax(g, -R[0].z), normalize(vec2(-.7 + .4 * M.x, -.7 - .4 * M.y)));
#ifdef SOFT
  shade *= .25 + .75 * ss(.02, .30, v); return .08 + .42 * v;
#endif
  shade *= streak * (1. + .40 * clamp(s, -1.5, 1.8)) * (.34 + .84 * exp(-dot(q, q) * .50)); rim += pow(max(s, 0.), 3.) * wet * (.002 + .05 * v * v); return v;
}` },
{ id: "tempest", name: "Tempest", glsl: "#define MADE\n" + TEMPEST + `
float form(vec2 p) {                    // Detail sets how close the lines are cut, the seed where the middle is, how tight it is wound and which way
  vec2 at0 = spot(R[4], vec2(min(asp * .5, .85), .40)), o = p - ax(at0, R[0].z), from = ax(vec2(at0.x < 0. ? .707 : -.707, at0.y < -.1 ? .707 : -.707) + vec2(.4, -.34) * M, R[0].z);      // lit from the side where there is most of it
#if defined(SATIN) || defined(CHROME) || defined(VELVET)
  shade *= .10 + .90 * min(lamp(o, from), 1.); return 1. - exp(-1.1 * cloud(o));      // these light the clouds themselves
#endif
  vec2 t = tempest(o, from);
#if defined(LINES) || defined(DOTS)
  return pow(t.x, .7);                  // and these draw it their own way
#endif
  return clamp(.07 * t.x + t.y * (.34 + .62 * ss(.0, .6, t.x)), 0., 1.);
}` },
{ id: "cinder", name: "Cinder", glsl: "#define MADE\n" + RELIEF + CINDER + `
float form(vec2 p) {                    // Detail sets how close the edges follow each other, the seed how ragged they are and how much is still alight
  const vec3 EYE = vec3(.50, .32, .18); vec3 paper, c = 1. - exp(-1.6 * cinder(p - spot(R[4], vec2(.8, .5)), ax(normalize(vec2(-.6 + .4 * M.x, -.8 - .3 * M.y)), R[0].z), .30 + .95 * exp(-dot(p, p) * .45), paper));
  return relief(min(.22 * sqrt(max(dot(paper, EYE), 0.) * 45.) + .95 * pow(dot(c, EYE) + 1e-5, .62), 1.));      // the sheets keep to the dark colours and the fire has the rest
}` },
{ id: "parasite", name: "Parasite", glsl: "#define MADE\n" + HOST + `
#define SICK                             // tells the finishes with letters that there is something to catch
float form(vec2 p) {                    // Detail sets how often it is wound up, the seed where it lies and what its feelers are like
  float v = host(p, ax(spot(R[4], vec2(min(asp * .30, .55), .22)) + .07 * hand.z * hand.xy, R[0].z));
#if defined(ASCII) || defined(ALIEN)
  return v;
#endif
  return max(v, .10 * sick);
}` },
{ id: "undertow", name: "Undertow", glsl: "#define MADE\n" + PULL + `
#define MIDDLE spot(R[4], vec2(min(asp * .35, .6), .30))
float form(vec2 p) {                    // Detail sets how tight it is wound, the seed where the hole is, how big, and how many arms go in
  return pull(p - ax(MIDDLE, R[0].z));
}` },
{ id: "pages", name: "Pages", glsl: "#define MADE\n" + PAGES + `
float form(vec2 p) { return min(pages(p + 4. * R[4].xy).x, 1.); }` },
{ id: "murmur", name: "Murmur", glsl: "#define MADE\n" + CROWD.replace("float crowd(", "float turning(") + `
#define HEADED                           // it knows which way its letters fly
float heading;
float form(vec2 p) {                    // Detail sets how tight the flock turns, the seed how it folds. The pointer scares it
  float v = turning(p * 1.05, heading); heading += radians(R[0].z); return min(v, 1.);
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
vec2 rise(vec2 p, float v, float e) {  // how much f grows over a small step right and down. The loop's length isn't written as a number, so a graphics card builds f once and not once per step
  float s = shade, r = rim; vec2 g = vec2(0.); int n = px > 0. ? 2 : 1;
  for (int i = 0; i < n; i++) { float d = f(p + (i == 0 ? vec2(e, 0.) : vec2(0., e))) - v; if (i == 0) g.x = d; else g.y = d; }
  shade = s; rim = r; return g;
}
`, LIT = `
vec3 face(vec2 p, float v, float k) { const float e = .008; vec2 g = rise(p, v, e) / e; return normalize(vec3(-g * k / (1. + .16 * length(g)), 1.)); }
const vec3 SUN = vec3(-.4767, -.6674, .5721);
float shine(vec3 n, float k) { return pow(clamp(dot(n, normalize(SUN + vec3(0., 0., 1.))), 0., 1.), k); }
`;
const TYPED = LETTERS + `
#define PLACE mix(.0095, .042, R[51].y)   // how wide the place of a letter is
vec3 paper(float v) { return pal(.02 + .10 * v); }
vec3 typed(vec2 s, float v) { return mix(paper(v), pal(.20 + .80 * v), s.x * (.35 + .65 * v)) + pal(.15 + .85 * v) * s.y * v * .16; }      // a letter on its background, in the colours of a recipe
`, GRID = TYPED + `
vec3 scene(vec2 p) {
#ifdef SICK
  const float tall = 1.36;               // a creature needs its letters close together, and nothing but dark around it
#else
  const float tall = LINE;
#endif
  vec2 size = vec2(PLACE, PLACE * tall), g = dry / size, i = floor(g), q = (g - i - .5) * vec2(1., tall), c = under((i + .5) * size); float h = hash(i), v = f(c), l = sweep(c) * shade, one = px / PLACE;
#ifdef SICK
  if (v < .07) return paper(0.);
  v = clamp(v * l + rim * .8, 0., 1.); float s = hash(i + beatOf(h, .5 + 1.5 * v) * 7.31);
  return mix(paper(0.), pal(.36 + .64 * v) * (.45 + .9 * v), ink(RUNES > .5 ? rune(s, max(v, .35), q) : stroke(signFor(max(v, .25), s), q), .050 + .030 * v, one).x * inside(q));
#endif
  v = clamp(pow(v, .9) * l + rim * .8, 0., 1.); float k = hash(i + beatOf(h, .10 + .8 * v) * 7.31);
  return typed(letter(q, v, k, RUNES, .038 + .035 * v, one), v);
}`;
const FINISHES = [
{ id: "glow", name: "Glow", glsl: `
vec3 scene(vec2 p) {
  float v = f(p);
#ifdef WET
  return 1. - exp(-pal(v) * sweep(p) * shade * 1.5) + rim * pal(.95);      // light falls on paint without changing which colour it is
#endif
  return pal(pow(v, 1.15) * sweep(p) * shade) + rim * pal(.95);
}` },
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
  for (int i = 0; i < 5; i++) { float k = float(i) / 4.; vec3 w = vec3(gs(k - .05, .32), gs(k - .5, .28), gs(k - .95, .32)); float v = f(p + d * (k - .5) * 2.); sum += w;
#ifdef WET
    o += pal(v) * sweep(p) * shade * 1.2 * w;
#else
    o += pal(pow(v, 1.1) * sweep(p) * shade) * w;
#endif
  }
  return o / sum + rim * pal(.95);
}` },
{ id: "lines", name: "Lines", glsl: `
vec3 scene(vec2 p) {
  const float e = .006; float v = f(p); vec2 g = rise(p, v, e); float n = 9. + floor(R[2].w * 11.), x = v * n + run(.12, 1.), l = sweep(p);
  float d = (.5 - abs(fract(x) - .5)) / (n * length(g) / e + .5), t = .0024 + px * .7;
  return (pal(v * l * .42) * .55 + pal(.35 + .65 * v) * (gs(d, t) + .22 * gs(d, t * 4.5)) * (.18 + .82 * l)) * shade + rim * pal(.95);
}` },
{ id: "dots", name: "Dots", glsl: `
vec3 scene(vec2 p) {
  float s = mix(.026, .062, R[2].w); vec2 q = ax(p, 45.) / s, i = floor(q) + .5; vec2 c = ax(i * s, -45.);
  float v = f(c) * sweep(c) * shade, r = length(q - i), a = max(px / s * 1.2, .05), k = .08 + .46 * sqrt(v);
  return pal(v * .40) * .45 + pal(.22 + .78 * v) * ss(k + a, k - a, r) + rim * pal(.9);
}` },
{ id: "ascii", name: "ASCII", letters: 25, glsl: "#define RUNES 0.\n" + GRID },
{ id: "alien", name: "Alien", letters: 28, glsl: "#define RUNES 1.\n" + GRID },
{ id: "mosaic", name: "Mosaic", letters: 22, glsl: TYPED + `
vec3 scene(vec2 p) {                    // big letters where there is little to see, split in four and in four again where there is more
  float w = PLACE * 8., v = 0., h, big; vec2 i, size;
  for (int k = 0; k < 4; k++) {
    size = vec2(w, w * LINE); i = floor(dry / size); h = hash(i + float(k) * 31.7); vec2 c = under((i + .5) * size); v = f(c); v = clamp(v * sweep(c) * shade + rim * .8, 0., 1.); if (k == 3 || v < .14 + .14 * float(k) + .10 * (h - .5)) break; w *= .5;
  }
  vec2 q = (dry / size - i - .5) * vec2(1., LINE); big = w / (PLACE * 8.);
  return typed(ink(stroke(anyLetter(hash(i + beatOf(h, .10 + .5 * v) * 5.17)), q), mix(.040, .016, big) + .055 * v * v, px / w) * inside(q), v);
}` },
{ id: "type", name: "Type", letters: 30, glsl: TYPED + `
vec3 scene(vec2 p) {                    // a page full of text, in heavier type where the picture is stronger
  vec2 size = vec2(PLACE, PLACE * LINE), g = dry / size, i = floor(g), q = (g - i - .5) * vec2(1., LINE), c = under((i + .5) * size); float h = hash(i), v = f(c); v = clamp(v * sweep(c) * shade + rim * .8, 0., 1.);
  float s = ink(stroke(anyLetter(hash(i + beatOf(h, .05 + .4 * v) * 3.77)), q), mix(.008, .125, pow(v, 1.15)), px / PLACE).x * ss(.5, .44, abs(q.x));
  return mix(paper(v), pal(.28 + .72 * v), s * (.25 + .75 * ss(0., .30, v)));
}` },
{ id: "vortex", name: "Vortex", letters: 35, glsl: TYPED + DRAIN + `
#ifndef MIDDLE
#define MIDDLE spot(R[8], vec2(min(asp * .35, .6), .30))
#endif
vec3 scene(vec2 p) {                    // lines of text going round and down a hole
  vec2 b = MIDDLE + .10 * M, d = dry - b, q; float h, one, r = length(d); drain(d, floor(mix(150., 42., R[51].y)), q, h, one); vec2 c = under(b + spot1);
  float v = f(c); v = clamp(v * sweep(c) * shade + rim * .8, 0., 1.) * ss(HOLE * .99, HOLE * 1.06, length(spot1)); float k = hash(vec2(h * 97., beatOf(h, .25 + v)));
  return typed(letter(q, max(v, .05), k, 0., .036 + .05 * v * v, one), v) + pal(1.) * .7 * gs(r - HOLE, .006 + px) * (.25 + .75 * ss(-.6, 1., dot(d, vec2(-.8, -.6)) / r));
}` },
{ id: "woven", name: "Woven", letters: 24, glsl: TYPED + LOOM + `
vec3 scene(vec2 p) {                    // cloth: the picture decides which of two threads lies on top, as the cards of an old loom did
  vec2 middle; Thread t = loom(dry, mix(.024, .104, R[51].y), middle); vec2 c = under(middle); float v = f(c); v = clamp(v * sweep(c) * shade + rim * .8, 0., 1.); weave(t, v);
  vec3 yarn = t.weft > .5 ? pal(.42 + .30 * v) : pal(.10), word = t.weft > .5 ? pal(.74 + .26 * v) : pal(.36 + .10 * t.h);
  return (yarn * .38 * t.round1 + word * t.ink * (.35 + .75 * t.round1)) * (.25 + t.lamp) * t.body;
}` },
{ id: "flock", name: "Flock", letters: 24, glsl: TYPED + `
float crowd(vec2 c, out float way) { float v = f(c); v = clamp(v * sweep(c) * shade + rim * .8, 0., 1.);
#ifdef HEADED
  way = heading;
#else
  way = .9 * N(1, c * .9) - .25;
#endif
  return v; }
` + FLOCK + `
vec3 scene(vec2 p) {                    // loose letters in two flocks, one further off, closest together where the picture is strongest
  vec3 c = pal(.015 + .07 * ss(-.9, 1.2, p.y));
  for (int k = 0; k < 2; k++) { float near = float(k); vec2 s; vec4 b = bird(dry, mix(.0085, .040, R[51].y) * mix(1., 1.75, near), near, 0., s); float d = b.x; c = mix(c, pal(.28 + .64 * d + .08 * b.y), s.x * (.25 + .75 * d) * mix(.6, 1., near)); c += pal(.55) * s.y * d * d * .06; }
  return c;
}` },
];                                     // new finishes go last too. letters: how big they start out

const lettered = m => FINISHES.find(f => f.id === m.finish)?.letters;      // finishes made of letters have a size for them
const KNOBS = [
  { id: "bendy", name: "Bend", min: 0, max: 100, show: v => v + "%" },
  { id: "fine", name: "Detail", min: 0, max: 100, show: v => v + "%" },
  { id: "angle", name: "Angle", min: -180, max: 180, show: v => v + "°" },
  { id: "deep", name: "Shadow", min: 0, max: 100, show: v => v + "%" },
  { id: "circles", name: "Circles", min: 0, max: 8, only: m => m.shape === "field", show: v => v },
  { id: "letters", name: "Letters", min: 0, max: 100, only: m => !!lettered(m), show: v => v + "%" },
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
  const way = q() < .5 ? 1 : -1; let kind; do kind = Math.floor(q() * 12); while (palette.last?.includes(kind)); palette.last = [kind, ...palette.last || []].slice(0, 4);      // not a scheme that was just there
  const at = (d, L, C) => {               // dark yellow turns to mud, so shadows roll on to red or teal and yellow itself stays light
    let g = ((h + way * d) % 360 + 360) % 360; const y = g > 62 && g < 135;
    if (y && L < .5) g = g < 98 ? 36 : 172; else if (y && L < .74) L = Math.min(.80, L + .16); return lch(L, C, g); };
  if (kind < 2) return [at(20, r(.07, .13), .04), at(12, r(.28, .38), .17), at(0, r(.52, .62), .24), at(-14, r(.74, .82), .15), at(-24, .96, .035)];             // one colour, burning white
  if (kind < 4) { const d = r(55, 120); return [at(-10, r(.08, .15), .05), at(0, r(.34, .44), .18), at(d * .45, r(.56, .64), .22), at(d, r(.72, .80), .17), at(d + 15, .95, .05)]; } // neighbours, like a sunset
  if (kind < 5) { const d = r(140, 200); return [at(0, r(.08, .14), .05), at(0, r(.40, .50), .20), at(d * .5, r(.24, .34), .10), at(d, r(.66, .74), .20), at(d + 10, .95, .05)]; }     // two opposites with dark between
  if (kind < 6) return [at(0, .13, .05), at(70, .45, .20), at(150, .66, .20), at(225, .80, .16), at(290, .93, .08)];                                             // all round the wheel
  if (kind < 7) return [at(0, r(.04, .08), .015), at(0, r(.20, .28), .03), at(6, r(.42, .52), .05), at(12, r(.66, .76), .05), at(30, .95, .02)];                      // overcast: hardly any colour
  if (kind < 8) { const d = r(150, 210); return [at(0, r(.04, .08), .02), at(0, r(.22, .30), .06), at(d, r(.46, .56), .19), at(d + 20 * way, r(.72, .80), .13), at(d + 30, .95, .04)]; }     // embers in a cold room
  if (kind < 9) { const w = r(45, 85); return [lch(r(.04, .08), .01, w), at(0, r(.30, .38), .08), lch(r(.40, .48), .15, r(18, 32)), lch(r(.70, .78), .13, w), lch(.92, .04, 88)]; }          // an old painting: one deep colour, oxblood, ochre and bone
  if (kind < 10) { const w = r(38, 95); return [lch(r(.05, .09), .02, w), lch(r(.28, .34), .06, w - 8), lch(r(.52, .58), .11, w), lch(r(.78, .84), .11, w + 6), lch(.97, .04, w + 10)]; }      // metal, copper to gold
  if (kind < 11) { const d = r(90, 170); return [at(0, .06, .04), at(0, r(.26, .32), .17), at(d, r(.62, .68), .26), at(d * 1.8, r(.80, .86), .17), at(d * 1.8, .98, .02)]; }                 // neon signs at night
  return [at(0, r(.86, .92), .05), at(15, r(.76, .82), .11), at(35, r(.64, .70), .17), at(60, r(.78, .84), .12), at(80, .97, .025)];                              // pale
}

const DYES = [                          // colours that go together, picked by hand. Dark to light, like the wells
  ["Ash", "#040405", "#15181e", "#3d4652", "#8b95a0", "#f1efe9"], ["Oil", "#050504", "#1d4a38", "#8c1a14", "#d08c33", "#ead9b4"], ["Bone", "#040404", "#2f2c25", "#7f7764", "#c2b89e", "#f3ead4"], ["Cinder", "#040303", "#3b3331", "#a83208", "#ff8434", "#ffe0ac"],
  ["Midnight", "#010208", "#0c1a4a", "#2747c8", "#7ea2ff", "#f4f7ff"], ["Abyss", "#01030a", "#04213f", "#0a6a9c", "#45c4d8", "#e6fbff"], ["Storm", "#06080b", "#22303a", "#4f6b78", "#a9b9b8", "#f5efe2"], ["Tide", "#03080b", "#0d3a45", "#b4481c", "#f0a24a", "#fff0cf"],
  ["Rose", "#08010a", "#4d0a38", "#d81f6c", "#ff8ab8", "#ffe6ee"], ["Blood", "#050001", "#3a0209", "#a10a1c", "#ee3b34", "#ffc9b0"], ["Signal", "#040404", "#1f1f22", "#d11a22", "#e9dccb", "#ffffff"], ["Opera", "#060208", "#4a0d2c", "#1d5f66", "#e0a07a", "#fff1dc"],
  ["Gold", "#050301", "#33200a", "#8f5d16", "#dfa63e", "#fff0c4"], ["Copper", "#060303", "#3a1a12", "#9a4a2a", "#e39a6c", "#ffe9d6"], ["Moss", "#030503", "#16261a", "#47683a", "#a3b56a", "#f3f0d2"], ["Jade", "#010605", "#06322c", "#0d8a70", "#62dcb0", "#ecfff5"],
  ["Aurora", "#020410", "#0d3b52", "#12b08a", "#8d7bff", "#f3e9ff"], ["Violet", "#050210", "#28106a", "#6f35e8", "#b79bff", "#f7f2ff"], ["Dusk", "#070414", "#3a1650", "#b3336f", "#ff8f5a", "#ffe7b8"], ["Neon", "#05020c", "#2b0a6e", "#ff2fa0", "#2fe0ff", "#f4ffff"],
  ["Acid", "#030402", "#1d2b05", "#6f9a0a", "#cdf23a", "#fbffe0"], ["Mono", "#000000", "#1c1c1c", "#5a5a5a", "#b5b5b5", "#ffffff"], ["Frost", "#dfeaf2", "#b7cfe2", "#7fa3c7", "#c9b8e6", "#ffffff"], ["Sand", "#f3e6d2", "#e6c8a0", "#c98b62", "#edc9a8", "#fffaf0"], ["Vellum", "#f4ecdd", "#d3c6ae", "#6f7fa3", "#1d2f63", "#c8371f"], ["Tweed", "#05040f", "#1f3f86", "#a81a3c", "#f0606c", "#ffe9d0"], ["Bile", "#020504", "#0a3026", "#2f7a3f", "#a9cf33", "#fffbe2"], ["Blossom", "#ffe6ec", "#ffc2d1", "#f07f9f", "#ffb3a0", "#fffaf7"],
].map(([name, ...colours]) => ({ name, colours }));

// ---------- names ----------
const WORDS = [["Ember","Cinder","Poppy","Garnet","Flare","Coral","Rust","Blush","Scarlet"],["Amber","Saffron","Dune","Honey","Solar","Copper","Marigold","Glint","Sienna"],["Moss","Fern","Lime","Meadow","Verde","Sprout","Clover","Olive","Canopy"],["Jade","Lagoon","Mint","Reef","Kelp","Fjord","Spruce","Tidal","Glacier"],["Abyss","Cobalt","Azure","Drift","Sonar","Marina","Glaze","Zephyr","Deep"],["Dusk","Iris","Nebula","Violet","Indigo","Orbit","Twilight","Quasar","Lilac"],["Orchid","Peony","Magenta","Neon","Fuchsia","Velour","Bloom","Rosé","Plum"]];
const SAY = { flow: "drifting", swirl: "wound up", wave: "on a swell", mirror: "in a kaleidoscope", orbs: "through glass orbs", tunnel: "down a tunnel", reeds: "behind reeded glass" };
const FEEL = { glow: "Glowing", satin: "Satin", chrome: "Chrome", velvet: "Velvet", prism: "Split", lines: "Fine-lined", dots: "Dotted", ascii: "Typed", alien: "Untranslated", mosaic: "Encoded", type: "Printed", vortex: "Swallowed", woven: "Woven", flock: "Scattered" };

// ---------- recipes ----------
let lately = [];
const PLAIN = {                          // picked by hand, these start out like the preset of that name, not as a surprise. Its colours come along when that preset is the one on show
  silk: [{ bend: "flow", finish: "glow", bendy: 20, fine: 30, angle: 30, deep: 10 }, ["#080002", "#5a0310", "#d30f2a", "#ff7a66", "#ffb84d"]],
  eclipse: [{ bend: "flow", finish: "glow", bendy: 0, fine: 60, angle: 0, deep: 0 }, ["#010208", "#0b2055", "#2a66d8", "#8ab8ff", "#fbfdff"]],
  field: [{ bend: "flow", finish: "glow", bendy: 10, fine: 48, angle: -22, deep: 0 }, ["#010208", "#0c2360", "#2a66d8", "#8ab8ff", "#fbfdff"]],
  mach: [{ bend: "flow", finish: "glow", bendy: 0, fine: 66, angle: 48, deep: 0 }, ["#010103", "#141a6a", "#2b50f0", "#86b4ff", "#f8fbff"]],
  core: [{ bend: "flow", finish: "glow", bendy: 0, fine: 55, angle: 0, deep: 0 }, ["#01030a", "#0b2c74", "#1f74e6", "#74c4ff", "#f6fcff"]],
  vigil: [{ bend: "flow", finish: "glow", bendy: 0, fine: 48, angle: -13, deep: 0 }, ["#020204", "#12161d", "#38414e", "#84909c", "#f1efe9"]],
  umber: [{ bend: "flow", finish: "glow", bendy: 0, fine: 56, angle: -27, deep: 0 }, ["#050504", "#1d4a38", "#8c1a14", "#d08c33", "#ead9b4"]],
  tempest: [{ bend: "flow", finish: "glow", bendy: 0, fine: 46, angle: 0, deep: 0 }, ["#040404", "#2f2c25", "#7f7764", "#c2b89e", "#f3ead4"]],
  cinder: [{ bend: "flow", finish: "glow", bendy: 0, fine: 58, angle: 0, deep: 0 }, ["#040303", "#3b3331", "#a83208", "#ff8434", "#ffe0ac"]],
  parasite: [{ bend: "flow", finish: "alien", bendy: 0, fine: 48, angle: 0, deep: 0, letters: 26 }, ["#020504", "#0a3026", "#2f7a3f", "#a9cf33", "#fffbe2"]],
  undertow: [{ bend: "flow", finish: "vortex", bendy: 0, fine: 35, angle: 0, deep: 0, letters: 61 }, ["#050201", "#4a1608", "#b8480f", "#ffa040", "#fff8ea"]],
  pages: [{ bend: "flow", finish: "type", bendy: 0, fine: 31, angle: 21, deep: 0, letters: 34 }, ["#f4ecdd", "#d3c6ae", "#6f7fa3", "#1d2f63", "#c8371f"]],
  murmur: [{ bend: "flow", finish: "flock", bendy: 0, fine: 35, angle: 0, deep: 0, letters: 25 }, ["#0b0716", "#3a1444", "#a8385c", "#ff9066", "#fff0dc"]],
}, STYLED = {                            // the same for a finish, when it is what somebody starts with. The last one is the preset its colours come from
  alien: [{ shape: "parasite", ...PLAIN.parasite[0] }, PLAIN.parasite[1], "host"],
  ascii: [{ shape: "parasite", ...PLAIN.parasite[0] }, PLAIN.parasite[1], "host"],
  vortex: [{ shape: "undertow", ...PLAIN.undertow[0] }, PLAIN.undertow[1], "undertow"],
  type: [{ shape: "pages", ...PLAIN.pages[0] }, PLAIN.pages[1], "vellum"],
  mosaic: [{ shape: "smoke", bend: "flow", bendy: 15, fine: 40, angle: 0, deep: 0, letters: 22 }, ["#03030a", "#1c1660", "#3f4fe0", "#8cc4ff", "#fbffff"], "cipher"],
  woven: [{ shape: "folds", bend: "flow", bendy: 20, fine: 40, angle: 55, deep: 0, letters: 24 }, ["#05040f", "#1f3f86", "#a81a3c", "#f0606c", "#ffe9d0"], "loom"],
  flock: [{ shape: "murmur", ...PLAIN.murmur[0] }, PLAIN.murmur[1], "murmur"],
}, NAMES = { parasite: "host", pages: "vellum" };      // presets that are called something else than their shape
const basic = ({ shape, finish }, on) => PLAIN[shape] ? { ...PLAIN[shape][0], ...on === (NAMES[shape] || shape) && { colours: PLAIN[shape][1] } } : STYLED[finish]?.[2] === on ? { ...STYLED[finish][0], colours: STYLED[finish][1] } : {};
function roll() {
  const q = Math.random, pick = l => l[Math.floor(q() * l.length)], r = (a, b) => Math.round(a + (b - a) * q());
  let shape; do shape = pick(SHAPES).id; while (lately.includes(shape)); lately = [shape, ...lately].slice(0, 5);
  const finish = q() < .16 ? pick(["ascii", "ascii", "alien", "mosaic", "mosaic", "type", "vortex", "woven", "woven", "flock"]) : q() < .8 ? pick(["glow", "satin", "satin", "chrome", "velvet", "prism"]) : pick(["lines", "dots"]), colours = q() < .3 ? [...pick(DYES).colours] : palette(q, roll.hue); roll.hue = hueOf(colours[2]);
  if (shape === "threads") return { ...{ shape, bend: pick(["flow", "swirl", "wave", "mirror", "orbs"]), finish: pick(["glow", "glow", "prism"]) }, ...rest(colours) };
  if (shape === "silk") return { ...{ shape, bend: pick(["flow", "flow", "swirl", "wave", "mirror", "orbs", "tunnel", "reeds"]), finish: pick(["glow", "glow", "satin", "chrome", "velvet", "prism"]) }, ...rest(colours) };
  if (shape === "field") return { ...{ shape, bend: pick(["flow", "flow", "swirl", "wave", "mirror", "orbs"]), finish: pick(["glow", "glow", "glow", "satin", "satin", "velvet", "prism", "lines", "dots"]) }, ...rest(colours) };
  if (shape === "mach") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "wave", "wave", "tunnel"]), finish: pick(["glow", "glow", "glow", "satin", "chrome", "velvet", "prism", "lines"]), ...rest(dark(colours)), bendy: r(0, 45), fine: r(20, 90), deep: r(0, 25) };
  if (shape === "core") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "wave", "mirror", "orbs"]), finish: pick(["glow", "glow", "glow", "glow", "satin", "prism", "velvet", "dots"]), ...rest(dark(colours)), bendy: r(0, 40), fine: r(20, 90), deep: r(0, 25) };
  if (shape === "vigil") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "wave", "wave", "orbs", "reeds"]), finish: pick(["glow", "glow", "glow", "satin", "velvet", "prism"]), ...rest(dark(colours)), bendy: r(0, 50), fine: r(15, 95), deep: r(0, 30) };
  if (shape === "umber") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "swirl", "wave", "orbs"]), finish: pick(["glow", "glow", "glow", "glow", "prism"]), ...rest(dark(colours)), bendy: r(0, 60), fine: r(15, 90), deep: r(0, 30) };
  if (shape === "tempest") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "wave", "orbs"]), finish: pick(["glow", "glow", "glow", "glow", "prism", "satin", "velvet", "dots"]), ...rest(dark(colours)), bendy: r(0, 45), fine: r(15, 90), deep: r(0, 25) };
  if (shape === "cinder") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "wave", "orbs"]), finish: pick(["glow", "glow", "glow", "glow", "prism", "satin", "velvet"]), ...rest(dark(colours)), bendy: r(0, 55), fine: r(15, 90), deep: r(0, 25) };
  if (shape === "murmur") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "wave"]), finish: pick(["flock", "flock", "flock", "ascii", "mosaic", "glow", "prism", "woven"]), ...rest(dark(colours)), bendy: r(0, 45), fine: r(10, 90), deep: r(0, 20) };
  if (shape === "parasite") return { shape, bend: pick(["flow", "flow", "flow", "swirl", "wave", "orbs"]), finish: pick(["alien", "alien", "ascii", "ascii", "mosaic", "vortex", "type", "glow"]), ...rest(dark(colours)), bendy: r(0, 45), fine: r(15, 90), deep: r(0, 20) };
  if (shape === "undertow") return { shape, bend: pick(["flow", "flow", "flow", "wave"]), finish: pick(["vortex", "vortex", "vortex", "ascii", "alien", "mosaic", "glow", "prism"]), ...rest(dark(colours)), bendy: r(0, 30), fine: r(10, 85), deep: r(0, 20) };
  if (shape === "eclipse") {               // needs a dark sky, and its light inside the picture
    let c = colours; while (lab(c[0])[0] > .4) c = palette(q, roll.hue); roll.hue = hueOf(c[2]);
    return { shape, bend: pick(["flow", "flow", "swirl", "wave", "mirror", "orbs"]), finish: pick(["glow", "glow", "prism", "velvet", "lines", "lines", "dots"]), ...rest(dark(colours)), bendy: r(5, 40), fine: r(25, 80), deep: r(0, 30) };
  }
  return { shape, bend: pick(BENDS).id, finish, ...rest(colours) };
  function dark(c) { while (lab(c[0])[0] > .4) c = palette(q, roll.hue); roll.hue = hueOf(c[2]); return c; }
  function rest(colours) { return { colours, seed: 1 + Math.floor(q() * 1.6e6), word: Math.floor(q() * 9), bendy: r(15, 80), fine: q() < .7 ? r(5, 45) : r(45, 85), angle: r(-180, 180), deep: r(30, 80) }; }
}
const PARTS = { shape: SHAPES, bend: BENDS, finish: FINISHES };
const b36 = (n, w) => Math.round(n).toString(36).padStart(w, "0");
const codeOf = m => "m" + Object.keys(PARTS).map(k => b36(PARTS[k].findIndex(p => p.id === m[k]), 1)).join("") + b36(m.word, 1) + b36(m.seed, 5) + b36(m.bendy, 2) + b36(m.fine, 2) + b36(m.angle + 180, 2) + b36(m.deep, 2) + m.colours.map(c => c.slice(1)).join("") + (m.shape === "field" && m.circles !== born(m) ? m.circles : "") + (lettered(m) ? "l" + b36(m.letters, 2) : "");
function readCode(s) {
  if (!/^m[0-9a-z]{17}[0-9a-f]{30}[0-8]?(l[0-9a-z]{2})?$/.test(s || "")) return null;
  const n = (a, w) => parseInt(s.substr(a, w), 36), m = {}; let i = 1;
  for (const k in PARTS) { const p = PARTS[k][n(i++, 1)]; if (!p) return null; m[k] = p.id; }
  m.word = n(4, 1) % 9; m.seed = n(5, 5); m.bendy = Math.min(100, n(10, 2)); m.fine = Math.min(100, n(12, 2)); m.angle = Math.min(180, n(14, 2) - 180); m.deep = Math.min(100, n(16, 2));
  m.colours = [0, 1, 2, 3, 4].map(k => "#" + s.substr(18 + k * 6, 6)); const end = s.slice(48).split("l"); if (end[0]) m.circles = +end[0]; if (end[1]) m.letters = Math.min(100, parseInt(end[1], 36)); return m;
}
function born(m) { const q = chance(m.seed * 7919 + 77 * 131 + 5), r = Array.from({ length: 112 }, q); return 2 + (r[107] > .45) + (r[111] > .45); }      // how many circles this seed has by itself, so links without a number keep theirs
const amounts = (R, m) => { R.set([m.bendy / 100, m.fine / 100, m.angle, m.deep / 100]); R[204] = m.circles ?? 0; R[205] = (m.letters ?? 25) / 100; };
function dress(m) {                      // from a recipe to something the page can draw
  if (m.shape === "field") m.circles ??= born(m);
  if (lettered(m)) m.letters ??= lettered(m);
  const [a, b, c] = Object.keys(PARTS).map(k => PARTS[k].find(p => p.id === m[k])), s = { made: m, key: `${a.id}.${b.id}.${c.id}`, glsl: (b.id === "mirror" ? "#define MIRRORED\n" : "") + (b.id === "reeds" ? "#define REEDED\n" : "") + (c.id === "chrome" || c.id === "lines" ? "#define RAISED\n" : "") + `#define ${c.id.toUpperCase()}\n` + MAKER + a.glsl + "\n" + b.glsl + SEEN + c.glsl, noise: [1.1, 1.7, 2.6, .8], smooth: .02, at: [0, 0], grain: .022, data: r => Array.from({ length: 208 }, () => r(0, 1)) };
  tint(s); s.text = `${FEEL[c.id]} ${a.name.toLowerCase()} ${SAY[b.id]}`; return s;
}
function tint(s) {
  const m = s.made, best = m.colours.map(c => [vivid(c), c]).sort((x, y) => y[0] - x[0])[0][1], [L, x, y] = lab(best);
  s.stops = ramp(m.colours); s.accent = unlab([Math.min(.82, Math.max(.62, L)), x, y]); s.id = codeOf(m);
  s.pale = lab(m.colours[0])[0] > .7; const h = hueOf(best); s.name = WORDS[h < 12 ? 6 : h < 45 ? 0 : h < 115 ? 1 : h < 165 ? 2 : h < 220 ? 3 : h < 268 ? 4 : h < 315 ? 5 : 6][m.word];
}
