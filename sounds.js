"use strict";
// A few soft water drops, made while the page runs. There are no audio files.
function water(ctx) {                // works on a live context and on an offline one
  const out = ctx.createGain(), soft = ctx.createBiquadFilter(), room = ctx.createConvolver(), wet = ctx.createGain(), rate = ctx.sampleRate, echo = ctx.createBuffer(2, rate * 1.6, rate);
  for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; low += ((Math.random() * 2 - 1) - low) * (.4 - .3 * t); d[i] = low * (1 - t) ** 3; } }
  soft.type = "lowpass"; soft.frequency.value = 2400; out.gain.value = .9; wet.gain.value = .5; room.buffer = echo; soft.connect(out); soft.connect(room); room.connect(wet).connect(out); out.connect(ctx.destination);
  // one drop: a short note that slides up, like the bubble that closes under it
  return (f, { at = 0, vol = .2, pan = 0 } = {}) => {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); f *= .94 + Math.random() * .12;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + .12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.setTargetAtTime(0, t + .012, .045);
    p.pan.value = Math.max(-.6, Math.min(.6, pan)); o.connect(g).connect(p).connect(soft); o.start(t); o.stop(t + .5);
  };
}

const sfx = { on: true, ctx: null, drop: null, woke: 0,
  wake() {                           // browsers allow sound only after a click, a tap or a key
    if (!this.on) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    if (!this.ctx) try { this.ctx = new C({ latencyHint: "interactive" }); this.drop = water(this.ctx); } catch { this.on = false; return; }
    if (this.ctx.state !== "running") { this.woke = performance.now(); this.ctx.resume().catch(() => {}); }
  },
  play(name, pan = 0) {
    if (!this.on || !this.drop || document.hidden || this.ctx.state !== "running" && performance.now() - this.woke > 400) return; const d = this.drop;
    if (name === "splash") { d(330, { vol: .30, pan }); d(520, { at: .10, vol: .10, pan }); }          // the wallpaper is touched
    else if (name === "tap") d(620, { vol: .13, pan });                                                // a button
    else if (name === "morph") { d(250, { vol: .26, pan }); d(390, { at: .13, vol: .15, pan: -pan }); d(560, { at: .29, vol: .08, pan }); }      // another wallpaper, or a saved one
  },
  set(on) { this.on = on; if (on) { this.wake(); this.play("tap"); } else this.ctx?.suspend(); },
};
for (const n of ["pointerdown", "pointerup", "keydown"]) addEventListener(n, () => sfx.wake(), { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (sfx.ctx && sfx.on) document.hidden ? sfx.ctx.suspend() : sfx.ctx.resume().catch(() => {}); });
