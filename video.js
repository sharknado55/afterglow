// Looping videos. The wallpaper is drawn frame by frame on a canvas of its own, the browser packs the frames as H.264,
// and pack() puts them into an MP4 file. In a loop every movement gets a whole number of turns, so the end meets the start.
const film = (() => {
const COPY = HEAD + GRAIN + `
uniform sampler2D S; uniform float grain, seed;
void main() { o = vec4(clamp(grainy(texture(S, uv).rgb, floor(gl_FragCoord.xy), grain, seed), 0., 1.), 1.); }`;

// ---------- the MP4 file ----------
const u16 = n => [n >> 8 & 255, n & 255], u32 = n => [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255], zero = n => new Array(n).fill(0);
function box(name, ...parts) {
  const all = parts.map(p => p instanceof Uint8Array ? p : Uint8Array.from(p)), size = all.reduce((n, p) => n + p.length, 8), out = new Uint8Array(size);
  out.set(u32(size)); out.set([...name].map(c => c.charCodeAt(0)), 4); let at = 8; for (const p of all) { out.set(p, at); at += p.length; } return out;
}
const list = numbers => { const out = new Uint8Array(numbers.length * 4), v = new DataView(out.buffer); numbers.forEach((n, i) => v.setUint32(i * 4, n)); return out; };
const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6 }, TRANSFER = { bt709: 1, smpte170m: 6, "iec61966-2-1": 13 }, MATRIX = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 };
function pack(frames, { w, h, fps, setup, colour }) {      // frames: { data, key, at }, in the order they are stored
  const unit = 512, scale = fps * unit, count = frames.length, long = count * unit;
  const late = frames.map((f, i) => (Math.round(f.at * fps / 1e6) - i) * unit), shift = -Math.min(0, ...late), moved = late.some(n => n);
  const matrix = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32), c = colour || {};
  const entry = box("avc1", zero(6), u16(1), zero(16), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), zero(32), u16(24), [255, 255], box("avcC", setup),
    box("colr", [110, 99, 108, 120], u16(PRIMARIES[c.primaries] ?? 1), u16(TRANSFER[c.transfer] ?? 13), u16(MATRIX[c.matrix] ?? 1), [c.fullRange ? 128 : 0]), box("pasp", u32(1), u32(1)));
  const head = from => box("moov",
    box("mvhd", zero(12), u32(scale), u32(long), u32(0x10000), u16(256), zero(10), matrix, zero(24), u32(2)),
    box("trak",
      box("tkhd", u32(3), zero(8), u32(1), zero(4), u32(long), zero(16), matrix, u32(w * 65536), u32(h * 65536)),
      box("edts", box("elst", zero(4), u32(1), u32(long), u32(shift), u32(0x10000))),
      box("mdia",
        box("mdhd", zero(12), u32(scale), u32(long), u16(0x55c4), zero(2)),
        box("hdlr", zero(8), [118, 105, 100, 101], zero(12), [86, 105, 100, 101, 111, 0]),
        box("minf", box("vmhd", u32(1), zero(8)), box("dinf", box("dref", zero(4), u32(1), box("url ", u32(1)))),
          box("stbl", box("stsd", zero(4), u32(1), entry), box("stts", zero(4), u32(1), u32(count), u32(unit)),
            ...moved ? [box("ctts", zero(4), u32(count), list(late.flatMap(n => [1, n + shift])))] : [],
            box("stss", zero(4), u32(frames.filter(f => f.key).length), list(frames.flatMap((f, i) => f.key ? [i + 1] : []))),
            box("stsc", zero(4), u32(1), u32(1), u32(count), u32(1)), box("stsz", zero(8), u32(count), list(frames.map(f => f.data.length))), box("stco", zero(4), u32(1), u32(from)))))));
  const type = box("ftyp", [105, 115, 111, 109], u32(512), [..."isomiso2avc1mp41"].map(c => c.charCodeAt(0)));
  const start = type.length + head(0).length + 8, size = frames.reduce((n, f) => n + f.data.length, 8);
  return new Blob([type, head(start), Uint8Array.from([...u32(size), 109, 100, 97, 116]), ...frames.map(f => f.data)], { type: "video/mp4" });
}

// ---------- the encoder ----------
async function setting(w, h, fps, bitrate) {              // the lowest H.264 level that holds this size, or whatever this browser offers instead
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  const area = Math.ceil(w / 16) * Math.ceil(h / 16), rate = area * fps, first = rate <= 245760 && area <= 8192 ? "28" : rate <= 522240 && area <= 8704 ? "2a" : rate <= 983040 ? "33" : "34";
  for (const hardwareAcceleration of ["prefer-hardware", "no-preference"]) for (const codec of ["6400" + first, "640034", "4d00" + first, "4200" + first]) {
    const c = { codec: "avc1." + codec, width: w, height: h, framerate: fps, bitrate, bitrateMode: "variable", latencyMode: "quality", hardwareAcceleration, avc: { format: "avc" } };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch {}
  }
  return null;
}
const pause = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });      // unlike a timer, this keeps its pace in a tab nobody is looking at
const room = (e, most) => new Promise(r => { const look = () => { if (e.state !== "configured" || e.encodeQueueSize <= most) { clearInterval(t); e.removeEventListener("dequeue", look); r(); } }, t = setInterval(look, 200); e.addEventListener("dequeue", look); look(); });

// v: glsl, lut, nums, values (numbers for the shader), M, at, grain, aa, w, h, fps, seconds, bitrate, sharp (how much bigger each frame is drawn)
async function make(v, tell, job) {
  const { w, h, fps } = v, total = Math.round(v.seconds * fps), config = await setting(w, h, fps, v.bitrate);
  if (!config) throw Object.assign(new Error("no encoder"), { code: "no_encoder" });
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const gl = c.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" }), frames = []; let setup = null, colour = null, broken = null, awake = null, encoder = null;
  if (!gl || gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) throw Object.assign(new Error("canvas"), { code: "too_big" });
  try {
    awake = await navigator.wakeLock?.request("screen").catch(() => null);
    const fast = gl.getExtension("KHR_parallel_shader_compile"); gl.bindVertexArray(gl.createVertexArray());
    const begin = f => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vertexOf(f)], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); } gl.linkProgram(p); return p; };
    const scene = begin(COMMON.replace("300 es\n", "300 es\n#define LOOP\n") + v.glsl + MAIN), copy = begin(COPY);
    while (fast && !gl.getProgramParameter(scene, fast.COMPLETION_STATUS_KHR)) { if (job.stop) throw { code: "stopped" }; await new Promise(r => setTimeout(r, 16)); }
    for (const p of [scene, copy]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join("\n") || "shader");
    const image = (unit, tw, th, data) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      for (const k of ["MIN_FILTER", "MAG_FILTER"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl.LINEAR); for (const k of ["WRAP_S", "WRAP_T"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl.CLAMP_TO_EDGE); return t; };
    const bw = Math.round(w * v.sharp), bh = Math.round(h * v.sharp), big = gl.createFramebuffer(); image(0, 1, 1, new Uint8Array(4)); image(1, 1024, 1, v.lut); image(3, 1, 1, new Uint8Array(4)); const sheet = image(2, bw, bh, null), neat = v.aa ? image(4, bw, bh, null) : null, second = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, big); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet, 0);
    if (neat) { gl.bindFramebuffer(gl.FRAMEBUFFER, second); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, neat, 0); }
    const u = (p, n) => gl.getUniformLocation(p, n), at = u(scene, "S"), once = u(scene, "P"), aa = u(scene, "aa"), seed = u(copy, "seed");
    gl.useProgram(scene); gl.uniform1i(u(scene, "F"), 0); gl.uniform1i(u(scene, "L"), 1); for (const k in v.values) gl.uniform1f(u(scene, k), v.values[k]);
    gl.uniform2f(u(scene, "M"), ...v.M); gl.uniform2f(u(scene, "at"), ...v.at); gl.uniform4f(u(scene, "tile"), 0, 0, 1, 1); gl.uniform3fv(u(scene, "W"), v.nums.W); gl.uniform4fv(u(scene, "R"), v.nums.R);
    gl.useProgram(copy); gl.uniform1i(u(copy, "S"), neat ? 4 : 2); gl.uniform1f(u(copy, "grain"), v.grain);
    encoder = new VideoEncoder({ error: e => { broken = e; }, output: (chunk, meta) => {
      if (meta?.decoderConfig) { const d = meta.decoderConfig; if (d.description && !setup) setup = new Uint8Array(ArrayBuffer.isView(d.description) ? d.description.buffer.slice(d.description.byteOffset, d.description.byteOffset + d.description.byteLength) : d.description.slice(0)); colour ||= d.colorSpace; }
      const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); frames.push({ data, key: chunk.type === "key", at: chunk.timestamp });
    } });
    encoder.configure(config);
    const bands = Math.max(1, Math.ceil(bw * bh / 2.2e6));      // a big frame in strips, so a slow graphics card never works on one for too long
    for (let i = 0; i < total; i++) {
      if (job.stop) throw { code: "stopped" }; if (broken) throw broken; if (gl.isContextLost()) throw new Error("context lost");
      gl.useProgram(scene); gl.uniform1f(at, i / total); gl.viewport(0, 0, bw, bh); gl.enable(gl.SCISSOR_TEST);
      for (const again of neat ? [0, 1] : [0]) { gl.bindFramebuffer(gl.FRAMEBUFFER, again ? second : big); gl.uniform1i(once, again ? 2 : 3); gl.uniform1f(aa, again * 5); for (let b = 0; b < bands; b++) { const y = Math.floor(bh * b / bands); gl.scissor(0, y, bw, Math.floor(bh * (b + 1) / bands) - y); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); } }
      gl.disable(gl.SCISSOR_TEST); gl.useProgram(copy); gl.uniform1f(seed, i * .137 % 1); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      // one key frame only: each of them freshens the grain, which would show as a faint pulse
      const f = new VideoFrame(c, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); encoder.encode(f, { keyFrame: i === 0 }); f.close();
      tell((i + 1) / total); await pause(); await room(encoder, 2);
    }
    await encoder.flush(); if (broken) throw broken; if (!setup || frames.length !== total) throw new Error(`encoder gave ${frames.length} of ${total} frames`);
    return pack(frames, { w, h, fps, setup, colour });
  } finally { if (encoder && encoder.state !== "closed") encoder.close(); awake?.release().catch(() => {}); gl.getExtension("WEBGL_lose_context")?.loseContext(); c.width = c.height = 1; }
}
return { make, setting };
})();
