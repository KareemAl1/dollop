// What the paint sounds like. All of it is made here, from noise and a few falling tones: no recordings.
// Paint is quiet and sticky: a low drag, thousands of little threads letting go, a soft smack when the blade comes off. Steel on stone is a thin hiss.
import type { Ear, Noise } from '../engine.ts';

export const LOUD = 0.68;
const dice = (seed: number) => {
  let q = seed;
  return () => ((q = (q * 48271) % 2147483647) - 1) / 2147483646;
};
// The two long noises take a few hundredths of a second to make. The page asks for them while nothing goes on, so that the first touch does not wait
const RATE = 48000;
type Made = { noise: Float32Array<ArrayBuffer>; threads: Float32Array<ArrayBuffer> };
let ready: Made | null = null;
export function prepare(): Made {
  if (ready) return ready;
  const r = dice(77),
    noise = new Float32Array(Math.round(2.7 * RATE)),
    d = new Float32Array(Math.round(3.1 * RATE));
  for (let i = 0; i < noise.length; i++) noise[i] = r() * 2 - 1;
  for (let t = 0; t < 3.05; t += 0.0016 + 0.022 * r() ** 2.2) {
    const at = Math.floor(t * RATE),
      f = 380 + 1500 * r() ** 1.8,
      long = 0.004 + 0.011 * r(),
      loud = 0.12 + 0.88 * r() ** 3,
      up = 1 + 0.9 * r();
    let ph = 0;
    for (let i = 0; i < long * 5 * RATE; i++) {
      const s = i / RATE / long;
      ph += (2 * Math.PI * f * (1 + (up - 1) * Math.min(1, s * 0.6))) / RATE;
      d[(at + i) % d.length] += loud * Math.sin(ph) * Math.exp(-s) * Math.min(1, i / 20);
    }
  }
  let top = 0;
  for (const v of d) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < d.length; i++) d[i] /= top;
  return (ready = { noise, threads: d });
}
export class Sound {
  on = true;
  readonly ctx: BaseAudioContext;
  readonly out: GainNode;
  private wet!: {
    drag: GainNode;
    low: GainNode;
    pull: GainNode;
    pulls: AudioBufferSourceNode;
    tone: BiquadFilterNode;
    pan: StereoPannerNode;
  };
  private dry!: { hiss: GainNode; ring: BiquadFilterNode };
  private tube!: { flow: GainNode; tone: BiquadFilterNode };
  private noise: AudioBuffer;
  private r = dice(7);
  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = LOUD;
    const safe = ctx.createDynamicsCompressor();
    safe.threshold.value = -20;
    safe.knee.value = 6;
    safe.ratio.value = 12;
    safe.attack.value = 0.002;
    safe.release.value = 0.12;
    this.out.connect(safe).connect(ctx.destination);
    const made = prepare();
    this.noise = this.buffer(made.noise);
    this.build(made);
  }
  private buffer(d: Float32Array<ArrayBuffer>) {
    const b = this.ctx.createBuffer(1, d.length, RATE);
    b.copyToChannel(d, 0);
    return b;
  }
  private loop(b: AudioBuffer, rate = 1) {
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(0, this.r() * b.duration);
    return s;
  }
  private gain(v = 0) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }
  private filter(type: BiquadFilterType, f: number, q = 0.7, gain = 0) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.gain.value = gain;
    return b;
  }
  private build(made: Made) {
    const c = this.ctx,
      pan = c.createStereoPanner();
    pan.connect(this.out);
    // the drag: a soft band of noise that opens with the speed
    const drag = this.gain(),
      tone = this.filter('bandpass', 620, 0.9);
    this.loop(this.noise).connect(tone).connect(this.filter('lowpass', 1900)).connect(drag).connect(pan);
    // its body, under 200 Hz
    const low = this.gain();
    this.loop(this.noise, 0.31)
      .connect(this.filter('lowpass', 190, 0.9))
      .connect(this.filter('highpass', 85, 0.8))
      .connect(low)
      .connect(pan);
    // threads of paint letting go: small falling drops, unevenly strewn
    const pull = this.gain(),
      pulls = this.loop(this.buffer(made.threads));
    pulls.connect(pull).connect(pan);
    this.wet = { drag, low, pull, pulls, tone, pan };
    // steel over stone
    const hiss = this.gain(),
      ring = this.filter('peaking', 3900, 7, 13);
    this.loop(this.noise, 1.13)
      .connect(this.filter('highpass', 2300))
      .connect(ring)
      .connect(this.filter('peaking', 6400, 9, 9))
      .connect(this.filter('lowpass', 9000))
      .connect(hiss)
      .connect(pan);
    this.dry = { hiss, ring };
    // paint out of a tube
    const flow = this.gain(),
      tt = this.filter('bandpass', 420, 2.2);
    this.loop(this.noise, 0.8).connect(tt).connect(this.filter('lowpass', 1100)).connect(flow).connect(pan);
    this.tube = { flow, tone: tt };
  }
  // once for every picture
  hear(e: Ear) {
    const t = this.ctx.currentTime,
      to = (p: AudioParam, v: number, tau: number) => p.setTargetAtTime(v, t, tau),
      v = Math.min(1.6, e.speed),
      go = v > 0.01 ? Math.min(1, v * 2.2) ** 0.7 : 0,
      wob = 0.75 + 0.5 * Math.sin(t * 23 + 3 * Math.sin(t * 7.3)) * Math.sin(t * 11.7);
    to(this.wet.drag.gain, go * e.wet * (0.06 + 0.08 * e.load) * wob, 0.018);
    to(this.wet.low.gain, go * e.wet * (0.05 + 0.2 * e.load) * (0.7 + 0.3 * wob), 0.03);
    to(this.wet.pull.gain, go * e.wet * (0.24 + 0.12 * (1 - e.load)) * (1.3 - 0.4 * wob) + e.pour * 0.16, 0.02);
    to(this.wet.pulls.playbackRate, e.pour ? 0.42 : 0.62 + 0.55 * v - 0.12 * e.load, 0.05);
    to(this.wet.tone.frequency, 380 + 620 * v + 240 * (1 - e.gap), 0.04);
    to(this.dry.hiss.gain, go * e.steel * 0.045, 0.012);
    to(this.dry.ring.frequency, 3300 + 1500 * v, 0.05);
    to(this.tube.flow.gain, e.pour * (0.12 + 0.06 * Math.sin(t * 41) * Math.sin(t * 13)), 0.03);
    to(this.tube.tone.frequency, 330 + 190 * e.pour, 0.06);
    if (e.pour || e.wet) to(this.wet.pan.pan, (e.x - 0.5) * 0.7, 0.04);
  }
  // one short tone that falls or climbs, with a breath of noise in it
  private blip(x: number, f0: number, f1: number, long: number, loud: number, air: number, airF: number, late = 0) {
    const c = this.ctx,
      t = c.currentTime + late,
      pan = c.createStereoPanner(),
      o = c.createOscillator(),
      g = this.gain(),
      n = c.createBufferSource(),
      ng = this.gain(),
      nf = this.filter('bandpass', airF, 1.1);
    pan.pan.value = (x - 0.5) * 0.7;
    pan.connect(this.out);
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + long);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud, t + long * 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(pan);
    n.buffer = this.noise;
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(air, t + long * 0.3);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + long * 1.2);
    nf.frequency.setValueAtTime(airF, t);
    nf.frequency.exponentialRampToValueAtTime(airF * 1.9, t + long);
    n.connect(nf).connect(ng).connect(pan);
    o.start(t);
    o.stop(t + long + 0.02);
    n.start(t, this.r() * 2);
    n.stop(t + long * 1.25);
  }
  say(what: Noise, much: number, x: number) {
    const m = 0.4 + 0.6 * much,
      r = 0.94 + 0.12 * this.r();
    if (what === 'down') this.blip(x, 150 * r, 74, 0.07, 0.1 * m, 0.03, 500);
    else if (what === 'give') this.blip(x, 105 * r, 175, 0.07, 0.09 * m, 0.05 * m, 700);
    else if (what === 'lift') {
      // the suck, and then the smack
      this.blip(x, 130 * r, 330 * r, 0.1, 0.09 * m, 0.1 * m, 620);
      this.blip(x, 720 * r, 190, 0.045, 0.13 * m, 0.06 * m, 1500, 0.1);
    } else if (what === 'tap') {
      this.blip(x, 520 * r, 860 * r, 0.05, 0.075, 0.02, 1900);
      this.blip(x, 1500 * r, 1240, 0.09, 0.018, 0, 3000, 0.012);
    } else if (what === 'snap') this.blip(x, 420 * r, 180, 0.06, 0.1, 0.06, 900);
    else if (what === 'thud') {
      // a slab of stone comes to rest: its weight, and then its edge
      this.blip(x, 96, 52, 0.16, 0.2, 0.1, 240);
      this.blip(x, 610 * r, 520, 0.05, 0.03, 0.05, 1500, 0.004);
    }
  }
}
