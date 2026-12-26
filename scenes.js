// The wallpapers. Each is one GLSL function: scene(p) gives linear light at p, where p.y runs -1 (top) to 1 (bottom).
// N(k,p) is smooth noise, pal(t) reads the wallpaper's colours, R[] holds its random numbers.
// Things move with go(speed) inside a sine, run(speed, period) for anything else that repeats, and sway(speed) where nothing does.
// On the page all three are just time times speed. In a looping video each one ends where it began (see video.js).
const BURN = [[0,"#010104"],[.10,"#070414"],[.20,"#1f0a48"],[.33,"#2413a8"],[.48,"#1b3cff"],[.63,"#2389ff"],[.77,"#6cc8ff"],[.89,"#c8f0ff"],[1,"#fbfeff"]];

const COMMON = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv; out vec4 o;
uniform float T, asp, zoom, hue, twist, liquid, flip, px;
uniform vec2 M, org, at;
uniform vec4 tile;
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
  vec2 f = vec2(p.x / asp * .5 + .5, .5 - p.y * .5);
  p -= texture(F, f).xy * liquid;
  for (int i = 0; i < 4; i++) {        // rings running out from a tap
    if (rip[i].w < .004) continue;
    vec2 q = p - rip[i].xy; float r = length(q) + 1e-4, w = r - rip[i].z;
    p -= q / r * rip[i].w * exp(-w * w * 40.) * sin(w * 20.) * .11 * liquid;
  }
  if (abs(twist) > .001) {             // a wallpaper arriving or leaving winds up around the tap
    vec2 q = p - org; float r = length(q), a = twist * 1.5 * exp(-r * r * .7), c = cos(a), s = sin(a);
    p = org + mat2(c, s, -s, c) * q * (1. + .35 * twist);
  }
  p = p / zoom + M * .03 + at;
  vec3 c = clamp(scene(p), 0., 1.);
  return turn(c, hue);
}
uniform sampler2D P; uniform float aa;
void main() {                          // aa: how many looks a pixel on an edge gets, or 0. P is then the picture as it was drawn with one look each
  int n = 1; vec2 dot1 = vec2(0.);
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
{ id: "devil", name: "Devil", text: "Red silk spun until it burns, hemmed in gold", accent: "#ff2e3f", grain: .022, noise: [1.3, 2.4], smooth: .02, at: [0, 0],
  stops: [[0,"#050002"],[.12,"#1c0106"],[.28,"#5c0011"],[.46,"#b8041f"],[.62,"#f5122f"],[.76,"#ff4038"],[.89,"#ff9c74"],[1,"#fff0dc"]],
  data: r => Array.from({ length: 6 }, (_, i) => [.40 + i * i * .035 + i * .27 + r(-.03, .03), r(0, 6), r(0, 6), r(0, 6)]).flat(), glsl: `
float dust(vec2 q, float K) {          // sparks thrown off the cloth
  vec2 u = q * (1.5 + 1.3 * K) + vec2(run(.10 + .05 * K, 8.), -run(.26 + .10 * K, 8.)), i = floor(u), f = u - i, j = mod(i, 8.);
  vec2 h = fract(sin(vec2(dot(j, vec2(12.9, 78.2)), dot(j, vec2(39.3, 11.1))) + K * 7.) * 4375.5); float b = fract(h.x * 7. + h.y);
  vec2 g = f - .2 - .6 * h; g.x += .3 * g.y; float s = max(.010 + .014 * h.y, px * 1.6);
  return (gs(length(g * vec2(1.3, .55)), s) * 1.6 + .10 * gs(length(g), s * 5.)) * ss(.62, 1., b) * (.55 + .45 * sin(h.y * 40. + go(1.9)));
}
vec3 scene(vec2 p) {
  vec2 q = ax(p - vec2(.42 * min(1., asp), -.30), -24.); q.y /= .70; float r = length(q) + 1e-3, th = atan(q.y, q.x);
  float beat = .5 + .5 * sin(go(.62)), warp = N(0, q * .55); vec2 e = q / r, t = vec2(-e.y, e.x), light = normalize(vec2(-.55, -.8));
  vec3 c = vec3(0.), gold = vec3(1., .50, .12);
  float left = 1.;                     // how much of what lies below still shows
  for (int i = 0; i < 6; i++) {        // skirts, from the top one down to the widest, until one hides the rest
    vec4 k = R[i]; float K = float(i); if (r > k.x * 1.2 + 1.3) continue;
    float a = th + 1.5 * log(r + .25) + .50 * warp + k.y;
    float x1 = 5. * a + go(.62) + k.z, x2 = 9. * a - go(.31) + k.w + 1.1 * sin(x1), x3 = 17. * a + go(.94) + 1.3 * sin(x2), x4 = 31. * a + go(.62) + 1.6 * sin(x3) + 2. * warp;
    float fine = ss(.3, 1.3, r), h = .46 * sin(x1) + .32 * sin(x2) + .17 * sin(x3) + .06 * fine * sin(x4);
    float d = k.x * (1. + .12 * h + .035 * sin(x3)) + .05 * N(1, q + K) - r, w = max(px * 1.4, .002);
    if (d <= -w) { left *= 1. - .88 * exp(d * 5.); continue; }
    float g = 2.3 * cos(x1) + 2.88 * cos(x2) * (1. + .6 * cos(x1)) + 2.9 * cos(x3) * (1. + .6 * cos(x2)) + 1.9 * fine * cos(x4);
    float D = max(d, 0.), grow = ss(-.1, 1., r / k.x), s = g * grow * .17 / (.30 + r * .42);
    vec3 n = normalize(vec3(-(t * s + e * (1.5 * s + .7 * exp(-D * 6.))), 1.));
    float lit = max(dot(n, normalize(vec3(light, .50))), 0.), sat = pow(lit, 4.), hot = pow(lit, 30.), back = pow(max(dot(n, normalize(vec3(-light, .35))), 0.), 5.);
    float fire = exp(-r * 1.7) * (.6 + .7 * beat), low = ss(-.75, .55, h);
    float v = .02 + .17 * low + .60 * sat * mix(.40, 1., low) + .16 * back + .16 * fire;
    vec3 m = pal(v) + hot * low * vec3(1., .42, .30) * .95 + mix(vec3(1., .02, .012), vec3(1., .20, .03), exp(-r * 2.4)) * fire * (.05 + 1.1 * back + .35 * sat);
    float glint = .025 + 1.1 * sat + 6. * hot + 1.1 * fire * fire + 2.2 * pow(.5 + .5 * sin(3. * th - go(1.25) + K * 2.), 12.);
    m = m * (1. - .5 * gs(D - .016, .010)) + gold * gs(D - .006, max(.0034, px * 1.1)) * glint + vec3(1., .13, .02) * .10 * exp(-D * 20.) * glint;
    float on = ss(-w, w, d); c += left * on * m; left *= (1. - on) * (1. - .88 * exp(min(d, 0.) * 5.) * step(d, w)); if (d >= w) break;
  }
  c += left * pal(.05 + .08 * exp(-r * .5));
  c += vec3(1., .13, .02) * exp(-r * 4.6) * (.55 + .6 * beat) + vec3(1., .55, .20) * exp(-r * r * 38.) * (.9 + .8 * beat) + vec3(1., .85, .6) * exp(-r * r * 190.) * 1.5;
  for (int i = 0; i < 3; i++) c += vec3(1., .30, .05) * 3.4 * dust(p + .1 * warp, float(i));
  c *= 1. - .28 * ss(.9, 2.1, length(p - vec2(.2, -.1)));
  return 1. - exp(-c * 1.35);
}` },
];
