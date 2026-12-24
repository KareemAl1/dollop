// The slab, the knife and the clock. Knows nothing about the page around it: the page tells it where the hand is, and listens.
import { Field, P } from './paint/field.ts';
import { Knife } from './paint/knife.ts';
import { settle } from './paint/settle.ts';
import { noise } from './paint/noise.ts';
import type { Box } from './paint/lay.ts';
import { drawn, Pull, type Band, type Stroke } from './paint/word.ts';
import { byte, setStone, setWide, spot, type Spot } from './paint/optics.ts';
import { deltaE, lab, mul, SRGB_TO_XYZ, type Lab } from './colour/cie.ts';
import { Tube } from './paint/pour.ts';
import { Sweep } from './paint/sweep.ts';
import { columns, grab, keepAll, put, putAll, refit, T, type Kept, type Tile } from './paint/tiles.ts';
import { Stage, type Hand, type Stamp } from './draw/stage.ts';
import type { Auto } from './auto.ts';
import type { Deed } from './history.ts';
import type { Scene } from './scenes.ts';

const STONES = {
  pale: { kind: 0, r: [0.6, 0.63, 0.655, 0.665, 0.665, 0.655, 0.645] },
  dark: { kind: 1, r: [0.034, 0.035, 0.034, 0.033, 0.032, 0.031, 0.031] },
  blue: { kind: 0, r: [0.4, 0.46, 0.45, 0.38, 0.31, 0.27, 0.27] },
};
// a paint on the slab's edge, in page pixels, and the way its tail is pulled
export type Dab = { x: number; y: number; paint: number; tail?: [number, number][] };
export type Pick = { mix: number[]; seen: Lab; x: number; y: number };
// what the ear needs to know about the last picture
export type Noise = 'down' | 'give' | 'lift' | 'tap' | 'snap' | 'thud';
export type Ear = { speed: number; wet: number; steel: number; load: number; gap: number; pour: number; down: boolean; x: number };
type Pt = { x: number; y: number };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  half_ = (a: number) => Math.atan2(Math.sin(2 * a), Math.cos(2 * a)) / 2, // the same line, whichever way round
  only = (paint: number) => Array.from({ length: P }, (_, i) => +(i === paint));
// the squares one deed has changed, as they were before
type Step = { tiles: Map<number, Tile | null>; bytes: number };
// a slab that was put away, and how much of it lay above the tubes
export type Saved = Kept & { floor: number };

export class Engine {
  readonly canvas: HTMLCanvasElement;
  readonly stage: Stage;
  private readonly wide: boolean; // the screen can show Display P3
  field!: Field;
  scene: Scene;
  cell = 1; // page pixels for a cell
  cssW = 0;
  cssH = 0;
  room = 118;
  at: Box[] = [];
  rows: string[] = [];
  tubes: Dab[] = []; // where a dab of every paint lies ready
  knife!: Knife;
  hand: Hand;
  edge = false; // on edge: the blade stands up and scrapes down to the stone
  calm = false;
  most = 3.15e6; // cells at the most
  hold = false; // the slab is being pushed in: nothing is laid down yet
  resized: (() => void) | null = null; // the slab has another size now, and what was done on the old one cannot be undone any more
  touched = false; // somebody has worked here, so what lies here is worth keeping
  ear: Ear = { speed: 0, wet: 0, steel: 0, load: 0, gap: 0, pour: 0, down: false, x: 0 };
  heard: ((what: Noise, much: number, x: number) => void) | null = null;
  picked: ((p: Pick) => void) | null = null;
  shown: (() => void) | null = null; // the first picture is there
  did: ((d: Deed) => void) | null = null; // something that can be undone has begun
  time = 0;

  private queue: Stroke[] = [];
  private pull: Pull | null = null;
  // the hand
  private aim: Pt = { x: 0, y: 0 }; // where the pointer is, in cells
  private way: Pt[] = []; // where it has been and the blade has not
  private down = false;
  private moved = 0;
  private since = 0; // how long it has been down
  private stuck = 0; // how much further the pointer has to go before the paint gives
  private touching = false;
  private going: Pt = { x: 1, y: 0 };
  private twist = 0; // the hand has turned the blade against the way it goes
  private speed = 0;
  private lifting = 0; // 1 just let go, 0 done
  private kept = 0;
  private sag = 0; // pictures left in which the paint still settles
  private sags = 1;
  private sagBox: [number, number, number, number] = [1e9, 1e9, -1, -1];
  private bladeA = -0.6;
  private spin = 0;
  private here = false; // somebody has the knife
  private want = 60; // half the blade, in page pixels
  private tube: Tube | null = null;
  private tubeRate = 0;
  private tips = 0;
  private idle: Auto | null = null;
  private step: Step | null = null;
  private master: (Saved & { fresh: boolean }) | null = null; // the slab as it was before its size changed
  private unsaved = new Set<number>();
  private quiet = 0; // how long nothing has changed
  private sweep: Sweep | null = null;
  private swept: (() => void) | null = null;
  private ready: (() => void)[] = []; // small things that wait for a picture of their own
  private colours = new Uint8Array(0);
  private bands = new Uint8Array(0);
  private even = new Float32Array(0);

  constructor(canvas: HTMLCanvasElement, scene: Scene) {
    this.canvas = canvas;
    this.scene = scene;
    this.wide = matchMedia('(color-gamut: p3)').matches && !new URLSearchParams(location.search).has('srgb');
    setWide(this.wide);
    this.stage = new Stage(canvas, this.wide);
    this.hand = {
      x: 0,
      y: 0,
      a: -0.6,
      lift: 60,
      tilt: 0.3,
      side: 1,
      flip: 1,
      half: 40,
      lanes: 2,
      colours: new Uint8Array(16),
      shown: 0,
      bend: 0,
    };
  }
  // nobody is looking yet, so the page does not have to wait for the first picture
  later() {
    this.stage.patient = true;
    if (this.twin) this.twin.stage.patient = true;
  }
  get early() {
    return this.stage.patient || !!this.twin?.stage.patient;
  }
  // the next bit of that first picture
  prepare() {
    this.use();
    this.draw();
    this.show(null);
    this.begun = true;
  }
  private begun = false;
  private hurried = 0;
  // Somebody went straight to a slab that is not there yet. They look at something flat until all of it can be shown at once, so everything else waits
  private hurry() {
    const t = performance.now(),
      till = t + 45;
    // on a slow computer the rest of the word is laid before their eyes
    const tired = t - (this.hurried ||= t) > 4000;
    if (!this.begun) {
      this.use();
      while (!tired && this.layOn(26) && performance.now() < till);
      this.stage.carve();
      this.twin?.stage.carve();
      if ((this.laying && !tired) || !this.field.recolour(till)) return;
    }
    do this.prepare();
    while (this.early && !this.stage.underWay && performance.now() < t + 12);
  }
  get px() {
    return 1 / this.cell;
  }
  private static now: Scene | null = null;
  // several slabs share one set of tables: whoever is about to work puts his own stone in first
  private use() {
    if (Engine.now === this.scene) return;
    Engine.now = this.scene;
    setStone(STONES[this.scene.stone].r);
  }
  fit(cssW: number, cssH: number, ratio: number) {
    // what somebody has made is put away before the slab changes its size, and laid out again on the new one
    if (this.touched && this.field && !this.master?.fresh) this.master = { ...this.save(), fresh: true };
    this.cssW = cssW;
    this.cssH = cssH;
    // fine enough for the screen, but no more than about three million cells
    this.cell = Math.max(0.5, Math.sqrt((cssW * cssH) / this.most), 1 / Math.max(1, ratio * 1.34));
    const w = Math.round(cssW / this.cell),
      h = Math.round(cssH / this.cell);
    this.use();
    this.stage.kind = STONES[this.scene.stone].kind;
    this.field = null!; // let go of the old one first: it is large
    this.field = new Field(w, h, 3.4 * this.cell);
    if (this.twin) this.field.double(this.twin.spot);
    this.stage.fit(this.field, cssW, cssH, ratio);
    if (this.twin) {
      this.twin.stage.kind = this.stage.kind;
      this.twin.stage.fit(this.field, cssW, cssH, ratio);
    }
    this.drop();
    this.queue = this.lay();
    this.want = Math.max(30, Math.min(64, Math.min(cssW, cssH) * 0.09));
    this.take(this.want);
    this.hand.x = w * 0.8;
    this.hand.y = h * 0.8;
    this.resized?.();
    if (this.master) this.back(this.master);
    else this.dabs();
  }
  // a second picture of the same slab, in which amounts become colours in another way
  private twin: { stage: Stage; spot: Spot } | null = null;
  mirror(canvas: HTMLCanvasElement, how: Spot) {
    this.twin = { stage: new Stage(canvas, this.wide), spot: how };
  }
  // brings the picture up to date, and the second one with it
  private draw(over?: ((spot: Spot) => Stamp) | null, part = false): boolean {
    if (this.blind) return false;
    const { field: f, stage, twin } = this;
    if (!stage.carve() || (twin && !twin.stage.carve()) || stage.underWay || twin?.stage.underWay) return false;
    f.recolour();
    const a = stage.refresh(over?.(spot), part);
    if (twin && f.twin) twin.stage.refresh(over?.(twin.spot), part, f.twin.rgba);
    f.clean();
    return a;
  }
  private show(h: Hand | null) {
    // two panes come together: asking one for its picture while the other is still being made would wait for both
    if (this.blind || !this.stage.there || (this.twin && !this.twin.stage.there)) return;
    this.stage.show(h);
    if (this.twin) {
      let other = h;
      if (h && !this.sweep) {
        other = { ...h, colours: new Uint8Array(h.colours.length) };
        this.steelColours(this.pull && !this.here ? this.pull.knife : this.knife, other.colours, this.twin.spot);
      }
      this.twin.stage.show(other);
    }
    if (this.early || !this.shown) return;
    this.shown();
    this.shown = null;
  }
  // everything that is still going on stops where it is
  private drop() {
    clearInterval(this.aside);
    this.pull = null;
    this.tube = null;
    this.idle = null;
    this.step = null;
    this.sweep = null;
    this.ready = [];
    this.here = this.down = this.touching = false;
    this.lifting = this.sag = 0;
    this.way = [];
  }
  // ---- keeping ----
  // how much of the slab is above the paints
  get floor() {
    return Math.round(this.field.h - this.room * this.px);
  }
  save(): Saved {
    return { ...keepAll(this.field), floor: this.floor };
  }
  // a slab from another day, or from before the window changed
  bring(k: Saved) {
    this.master = { ...k, fresh: true };
    this.touched = true;
    this.field.clear();
    this.drop();
    this.back(this.master);
  }
  private back(k: Saved) {
    this.use();
    this.queue = [];
    const f = this.field;
    if (k.w === f.w && k.h === f.h) putAll(f, k);
    else {
      refit(f, k, k.floor, this.floor);
      this.dabs();
    }
    this.unsavedAll();
  }
  private unsavedAll() {
    for (let t = 0; t < columns(this.field) * Math.ceil(this.field.h / T); t++) this.unsaved.add(t);
  }
  // the squares that have changed since they were last asked for, a few at a time and only when nothing moves
  unkept(most: number): Map<number, Tile | null> | null {
    if (!this.touched || !this.unsaved.size) return null;
    const out = new Map<number, Tile | null>();
    for (const t of this.unsaved) {
      if (out.size >= most) break;
      out.set(t, grab(this.field, t));
      this.unsaved.delete(t);
    }
    return out;
  }
  get still() {
    return this.quiet > 0.7 && !this.laying && !this.sweep && !this.down;
  }
  // ---- undoing ----
  private deed(name: string) {
    if (!this.touched) this.unsavedAll();
    this.touched = true;
    if (this.master) this.master.fresh = false;
    this.step = null;
    if (this.laying) return; // the word is not finished yet, and nobody wants half a word back
    const s: Step = (this.step = { tiles: new Map(), bytes: 0 });
    let other: Step['tiles'] | null = null;
    const swap = () => {
      this.halt();
      if (this.step === s) this.step = null;
      const from = other ?? s.tiles,
        to: Step['tiles'] = new Map();
      for (const [t, d] of from) {
        to.set(t, grab(this.field, t));
        put(this.field, t, d);
        this.unsaved.add(t);
      }
      s.tiles = other = to;
      this.quiet = 0;
      if (this.master) this.master.fresh = false;
    };
    this.did?.({
      name,
      get bytes() {
        return s.bytes;
      },
      undo: swap,
      redo: swap,
    });
  }
  // remembers a part of the slab before it changes
  private guard(x: number, y: number, r: number) {
    this.quiet = 0;
    if (!this.touched) return;
    const { field: f, step: s, unsaved } = this,
      n = columns(f),
      x0 = Math.max(0, Math.floor((x - r) / T)),
      x1 = Math.min(n - 1, Math.floor((x + r) / T)),
      y0 = Math.max(0, Math.floor((y - r) / T)),
      y1 = Math.min(Math.ceil(f.h / T) - 1, Math.floor((y + r) / T));
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const t = ty * n + tx;
        unsaved.add(t);
        if (!s || s.tiles.has(t)) continue;
        const d = grab(f, t);
        s.tiles.set(t, d);
        if (d) s.bytes += d.byteLength;
      }
  }
  // the knife comes off, and what was still settling stands
  private halt() {
    if (this.touching || this.lifting) this.endLift();
    this.tube = null;
    this.down = this.touching = false;
    this.way = [];
    this.sag = 0;
    this.sagBox = [1e9, 1e9, -1, -1];
  }
  // ---- laying things out ----
  // on a slab that is hardly there nothing fits
  private lay(): Stroke[] {
    return this.scene.lay(this).filter((s) => s.half >= 3);
  }
  // the paints along the lower edge. Beside each of them somebody has pulled a little of it out with some white in it
  private dabs() {
    for (const t of this.tubes) this.dabOf(t);
  }
  private dabOf({ x, y, paint, tail }: Dab) {
    const px = this.px,
      r = Math.min(8.5, this.cssW / 74) * px,
      mix = only(paint);
    if (tail) {
      const light = mix.map((v, i) => v + (i === 0 ? 2.6 : 0)),
        bands: Band[] = [
          [light, 5],
          [mix.map((v, i) => v * 3 + (i === 0 ? 2 : 0)), 1.6],
          [mix, 0.7],
          [mix.map((v, i) => v + (i === 0 ? 7 : 0)), 1.2],
        ],
        p = new Pull(this.field, {
          path: tail.map(([a, b]) => [a * px, b * px]),
          half: Math.max(4.5, r * 0.78),
          gap: 3.2 * px,
          bands,
          seed: 5 + paint * 9,
          end: 'dry',
        });
      while (!p.on(1e9));
    }
    this.dab(paint, x * px, y * px, r * (1 + 0.1 * noise(paint * 3.3, 4)), r ** 3 * (30 + 12 * noise(paint * 2.1, 9)), paint * 1.9);
  }
  // one dollop at once
  dab(paint: number | ArrayLike<number>, x: number, y: number, r: number, much: number, turn = 0) {
    const t = new Tube(this.field, x, y, r, typeof paint === 'number' ? only(paint) : paint, turn),
      s = 4 * r + 1.4 * Math.cbrt(much),
      sag = () => settle(this.field, (x - s) | 0, (y - s) | 0, (x + s) | 0, (y + s) | 0, 2.1, 0.2);
    for (let i = 0; i < 24; i++) {
      t.press(x, y, much / 24);
      if (i % 6 === 5) sag();
    }
    for (let i = 1; i <= 7; i++) t.tip(i / 7);
    for (let i = 0; i < 5; i++) sag();
  }
  // The wide scraper goes over the whole slab once, and everything goes over the far edge with it. then: when it is gone
  wipe(then: () => void) {
    this.halt();
    this.drop();
    this.queue = [];
    this.sweep = new Sweep(this.field);
    this.swept = then;
    this.hand.shown = 0;
  }
  // another slab, with its own word
  turnOver(scene: Scene, atOnce = false, how?: Spot) {
    this.scene = scene;
    this.use();
    this.drop();
    if (this.twin && how) {
      this.twin.spot = how;
      this.field.double(how);
    }
    this.field.clear();
    for (const s of [this.stage, this.twin?.stage]) {
      const { kind } = STONES[scene.stone];
      if (!s || s.kind === kind) continue;
      s.kind = kind;
      s.quarry();
    }
    this.queue = this.lay();
    this.touched = false;
    this.master = null;
    this.unsaved.clear();
    if (atOnce) {
      this.dabs();
      while (this.layOn(1e9));
    } else for (const t of this.tubes) this.ready.push(() => this.dabOf(t));
    this.begin();
  }
  // ---- a plate on which one colour is mixed ----
  // some of a paint falls into the middle of it, the knife folds it in, and in the end all of it is the new mix
  fold(paint: number, pulls: Auto, mix: number[]) {
    const at = this.middle;
    this.halt();
    this.due = mix;
    this.tube = new Tube(this.field, at.x, at.y, Math.max(9.5 * this.px, at.y * 0.062), only(paint), this.time * 5);
    this.aim = at;
    this.pour = 0.62;
    this.tips = this.tubeRate = 0;
    this.here = false;
    this.idle = pulls;
  }
  middle: Pt = { x: 0, y: 0 };
  private pour = 0; // how much longer the tube is pressed by itself
  private due: number[] | null = null; // what it will be when the knife has done its work, or the visitor has
  private evening: { mix: number[]; left: number } | null = null;
  // stirred to the end: every spot of paint on the plate becomes this mix, and keeps its shape
  stirAll(mix: number[], atOnce = false) {
    const sum = mix.reduce((a, b) => a + b, 0);
    this.due = null;
    this.evening = { mix: mix.map((v) => v / sum), left: atOnce ? 1 : 7 };
    if (atOnce) this.stir();
  }
  private stir() {
    const e = this.evening!,
      { top, bed, ht, hb, w, h } = this.field,
      part = 1 / e.left--;
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        if (ht[i] + hb[i] <= 0) continue;
        for (let p = 0, q = i * P; p < P; p++, q++) {
          top[q] += (ht[i] * e.mix[p] - top[q]) * part;
          bed[q] += (hb[i] * e.mix[p] - bed[q]) * part;
        }
        this.field.mark(i, x, y);
      }
    if (!e.left) this.evening = null;
  }
  // a clean blade of this size
  private take(half: number) {
    this.knife = new Knife(this.field, half * this.px, 5);
    drawn(this.knife);
    this.hand.half = this.knife.half;
    this.hand.lanes = this.knife.lanes;
    this.colours = new Uint8Array(this.knife.lanes * 8);
    this.bands = new Uint8Array(this.knife.lanes * 8 * 4);
    this.even = new Float32Array(this.knife.lanes);
  }
  // lays down the whole word at once
  layAll() {
    const t = performance.now();
    while (this.layOn(1e9));
    const a = performance.now();
    settle(this.field, 0, 0, this.field.w, this.field.h);
    settle(this.field, 0, 0, this.field.w, this.field.h);
    const b = performance.now();
    this.use();
    this.draw();
    this.show(this.hand);
    return { lay: a - t, settle: b - a, draw: performance.now() - b, cells: this.field.w * this.field.h };
  }
  layOn(cells: number): boolean {
    if (!this.pull) {
      const s = this.queue.shift();
      if (!s) return false;
      this.pull = new Pull(this.field, s);
    }
    if (this.pull.on(cells)) this.pull = null;
    return true;
  }
  private aside = 0;
  // the same a little at a time, so that nothing else has to wait: for a slab further down that nobody is looking at
  layAside() {
    clearInterval(this.aside);
    this.aside = window.setInterval(() => {
      const t = performance.now();
      this.use();
      while (this.layOn(26)) if (performance.now() - t > 5) return;
      clearInterval(this.aside);
    }, 24);
  }
  get laying() {
    return !!this.pull || this.queue.length > 0;
  }

  // ---- what the page tells ----
  private cellAt(x: number, y: number): Pt {
    return { x: Math.max(-40, Math.min(this.field.w + 40, x * this.px)), y: Math.max(-40, Math.min(this.field.h + 40, y * this.px)) };
  }
  move(x: number, y: number) {
    const p = this.cellAt(x, y);
    this.takeOver();
    if (this.tube) {
      this.aim = p;
      return;
    }
    if (this.down) {
      const l = this.way.length ? this.way[this.way.length - 1] : this.aim;
      this.moved += Math.hypot(p.x - l.x, p.y - l.y);
      this.way.push(p);
    }
    this.aim = p;
  }
  press(x: number, y: number) {
    this.takeOver();
    const p = this.cellAt(x, y);
    if (this.lifting) this.endLift();
    // a finger comes down where the knife is not yet
    this.hand.x = p.x;
    this.hand.y = p.y;
    this.aim = p;
    this.way = [];
    this.down = true;
    this.moved = 0;
    this.since = 0;
    this.speed = 0;
    this.touching = false;
    this.strain = 0;
    // thick paint holds on to the blade until it is pushed hard enough
    this.stuck = Math.min(9, 1.5 + this.field.height(p.x, p.y) * 0.35);
    this.heard?.('down', Math.min(1, this.field.height(p.x, p.y) / 18), x / this.cssW);
  }
  release() {
    if (!this.down) return;
    this.down = false;
    if (!this.touching) {
      this.way = [];
      if (this.since < 0.45) this.pick(this.hand.x, this.hand.y);
      return;
    }
    this.lifting = 1;
    this.kept = 1;
  }
  // the browser took the finger away, to scroll: nothing is picked up
  letGo() {
    if (this.touching) return this.release();
    this.down = false;
    this.way = [];
  }
  leave() {
    if (!this.down) this.here = false;
  }
  get pressed() {
    return this.down;
  }
  get cutting() {
    return this.touching;
  }
  get busy() {
    return this.down || !!this.idle || !!this.lifting;
  }
  // somebody is at work here, so this is the slab to listen to
  get used() {
    return this.here || !!this.idle || this.laying || !!this.sweep;
  }
  end() {
    this.drop();
    for (const s of [this.stage, this.twin?.stage]) {
      s?.gone();
      s?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
  // turns the blade in the hand, by an angle
  turn(by: number) {
    this.twist = half_(this.twist + by);
    if (!this.down) this.spin += by * 3;
  }
  squeeze(paint: number | ArrayLike<number>, x: number, y: number) {
    this.takeOver();
    const mix = typeof paint === 'number' ? only(paint) : paint,
      p = this.cellAt(x, y);
    if (this.lifting) this.endLift();
    this.deed('squeeze');
    this.tube = new Tube(this.field, p.x, p.y, Math.min(10.5, this.cssW / 50) * this.px, mix, this.time * 7);
    this.aim = p;
    this.tips = 0;
    this.tubeRate = 0;
  }
  stopSqueeze() {
    if (this.tube && !this.tips) this.tips = 8;
  }
  // The paint under the point of the knife. What the eye sees there is the skin, some of the bed under a thin skin, and a little of the streaks on either side.
  // So a few mixes are tried, of more or less of all that, and the one is taken that has the colour that is seen when it lies there thick
  pick(cx: number, cy: number) {
    this.use();
    const f = this.field,
      X = Math.max(2, Math.min(f.w - 3, Math.round(cx))),
      Y = Math.max(2, Math.min(f.h - 3, Math.round(cy))),
      look = (c: ArrayLike<number>) => lab(mul(SRGB_TO_XYZ, c)),
      seen = [0, 0, 0],
      SOFT = [0.04, 0.24, 0.44, 0.24, 0.04]; // the picture runs each cell a little into the next
    if (f.height(X, Y) < 0.1) return; // bare stone
    for (let y = -2; y <= 2; y++)
      for (let x = -2; x <= 2; x++) {
        const i = (Y + y) * f.w + X + x,
          c = spot(f.top, i * P, f.ht[i], f.bed, i * P, f.hb[i], f.unit);
        for (let k = 0; k < 3; k++) seen[k] += c[k] * SOFT[x + 2] * SOFT[y + 2];
      }
    const want = look(seen);
    let mix: number[] = [],
      off = Infinity;
    for (const r of [0, 1, 2]) {
      const skin = new Float32Array(P),
        bed = new Float32Array(P);
      let ns = 0,
        nb = 0;
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) {
          const i = (Y + y) * f.w + X + x;
          for (let p = 0; p < P; p++) {
            skin[p] += f.top[i * P + p];
            bed[p] += f.bed[i * P + p];
          }
          ns += f.ht[i];
          nb += f.hb[i];
        }
      for (let t = 0; t <= 10; t++) {
        const part = ns ? (nb ? t / 10 : 0) : 1,
          m = Float32Array.from(skin, (v, p) => (ns ? (v / ns) * (1 - part) : 0) + (nb ? (bed[p] / nb) * part : 0)),
          d = deltaE(want, look(spot(m, 0, 1, m, 0, 0, 500)));
        if (d < off - 0.05) {
          off = d;
          mix = Array.from(m);
        }
        if (!nb || !ns) break;
      }
    }
    this.heard?.('tap', 0.5, (cx * this.cell) / this.cssW);
    this.picked?.({ mix, seen: want, x: cx * this.cell, y: cy * this.cell });
  }
  // something small goes on by itself until somebody comes. With motion off nothing plays: what the knife would have done in its first seconds is there at once
  begin() {
    if (this.touched) return;
    this.idle = this.scene.auto?.(this) ?? null;
    if (!this.calm || !this.idle) return;
    const auto = this.idle,
      heard = this.heard;
    this.heard = null;
    this.blind = true;
    for (let n = 0; n < 900 && (n < 330 || !auto.free); n++) this.tick(1 / 60);
    this.rest(); // between two pulls, so none is left half done
    for (let n = 0; n < 40; n++) this.tick(1 / 60);
    this.blind = false;
    this.heard = heard;
    this.draw();
    this.show(null);
  }
  private blind = false; // no pictures while it goes ahead
  // stops what goes on by itself, and leaves the knife to the visitor
  rest() {
    if (!this.idle) return;
    this.idle = null;
    if (this.touching) this.endLift();
    this.down = this.touching = false;
    this.lifting = 0;
    this.way = [];
    this.edge = false;
    this.take(this.want);
  }
  private takeOver() {
    if (this.here) return;
    this.here = true;
    this.rest();
  }

  // ---- one picture ----
  tick(dt: number): boolean {
    dt = Math.max(0, Math.min(0.05, dt)); // the first picture of a page can carry a time from before the page was ready
    if (this.early) {
      this.hurry();
      return true;
    }
    this.time += dt;
    this.quiet += dt;
    this.use();
    const { hand, field } = this;
    let busy = false,
      early = false;
    this.ear.pour = this.ear.speed = this.ear.wet = this.ear.steel = 0;
    if (!this.hold) this.ready.shift()?.();
    if (this.sweep) busy = this.sweepOn(dt);
    else if (this.laying && !this.hold) {
      // the word, a pull at a time
      const t = performance.now(),
        n = (dt / 0.0167) * 78 * this.px;
      let left = n;
      while (left > 0 && this.layOn(Math.min(left, 26)) && performance.now() - t < 12) left -= 26;
      busy = true;
      const k = this.pull?.knife;
      if (k && !this.here) {
        this.ear.speed = 1.2;
        this.ear.wet = 1;
        this.ear.gap = 1;
        this.ear.x = k.x / field.w;
      }
    } else this.idle?.tick(dt);
    if (this.sag > 0) {
      // what the last stroke left behind still settles, perhaps far from where the knife is by now: it gets a picture of its own
      const b = this.sagBox;
      this.sag--;
      // a peak hangs over at first and then less and less, until it is stiff enough to stand
      this.guard((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.max(b[2] - b[0], b[3] - b[1]) / 2 + 2);
      settle(
        field,
        b[0] | 0,
        b[1] | 0,
        b[2] | 0,
        b[3] | 0,
        1.25 + 1.6 * (1 - this.sag / this.sags),
        0.24,
        this.touching ? this.behind() : null,
      );
      if (!this.sag) this.sagBox = [1e9, 1e9, -1, -1];
      if (this.touching || this.tube) early = this.draw(null, true);
      busy = true;
    }
    if (this.due && this.resting && !this.idle?.shows && this.quiet > 0.35) this.stirAll(this.due);
    if (this.evening && !this.laying) {
      this.stir();
      busy = true;
    }
    if (this.pour > 0 && this.tube && (this.pour -= dt) <= 0) this.tips = 8;
    if (this.tube) busy = this.pourOn(dt) || busy;
    if (this.down) this.since += dt;
    if (this.down || this.touching) this.stroke(dt);
    if (this.lifting) this.lift(dt);
    this.hover(dt);
    busy = this.springs(dt) || busy;
    this.ear.down = this.touching;
    const sweep = this.sweep,
      over = sweep ? (how: Spot) => this.wave(sweep, how) : this.touching && this.knife.carried > 40 ? (how: Spot) => this.pile(how) : null,
      drew = this.draw(over) || early;
    const h = this.sweep ? this.scraper() : (this.writing() ?? (hand.shown > 0.01 ? hand : null)),
      sig = h ? h.x * 3.1 + h.y * 7.7 + h.a * 911 + h.lift * 1.7 + h.flip * 31 + h.shown * 17 + h.tilt * 13 + h.half * 5 + h.bend * 23 : 0;
    const moved = drew || Math.abs(sig - this.sig) > 0.004;
    if (moved && !busy) this.pace += (dt - this.pace) * 0.04;
    if (this.pace > 0.0195) {
      this.stage.toTiles();
      this.twin?.stage.toTiles();
    }
    if (moved || this.early) this.show(h);
    this.sig = sig;
    return busy || drew || this.touching || hand.shown > 0;
  }
  // the scraper: it takes hold, goes over at one speed with its weight behind it, and runs out over the far edge
  private sweepT = 0;
  private sweepOn(dt: number): boolean {
    const s = this.sweep!,
      { field: f } = this;
    this.sweepT = s.x < 0 && this.sweepT > 2 ? 0 : this.sweepT + dt;
    if (this.sweepT < 0.18) {
      s.x = -1;
      return true;
    }
    const v = (f.w / 0.95) * Math.min(1, (this.sweepT - 0.18) / 0.22);
    s.to(s.x + v * dt);
    this.quiet = 0;
    const e = this.ear;
    e.speed = 1.5;
    e.wet = 1;
    e.steel = 0.6;
    e.load = 1;
    e.gap = 0.1;
    e.x = Math.min(1, s.x / f.w);
    if (s.x > f.w + f.h * 0.05 + 190 * this.px) {
      this.sweep = null;
      this.sweepT = 9;
      const then = this.swept;
      this.swept = null;
      then?.();
    }
    return true;
  }
  private scraper(): Hand | null {
    const s = this.sweep!,
      from = Math.max(0, 1 - this.sweepT / 0.18);
    return {
      ...this.hand,
      scraper: true,
      x: s.x - from * from * 120 * this.px,
      y: this.field.h / 2,
      a: s.angle,
      half: this.field.h / 2 + 30 * this.px,
      lift: 26 * from,
      tilt: 0.5,
      flip: -1,
      side: 1,
      shown: 1,
      bend: 0,
    };
  }
  // the wave of paint in front of the scraper
  private wave(s: Sweep, how: Spot): Stamp {
    const { field: f } = this,
      n = s.h,
      B = Sweep.bins;
    if (this.even.length < n) this.even = new Float32Array(n);
    if (this.once.length < n) this.once = new Float32Array(n);
    let from = s.load,
      to = this.once;
    for (let pass = 0; pass < 2; pass++) {
      const R = 9;
      for (let y = -R, sum = 0; y < n; y++) {
        if (y + R < n) sum += from[y + R];
        if (y - R - 1 >= 0) sum -= from[y - R - 1];
        if (y >= 0) to[y] = Math.max(0, sum / (Math.min(n - 1, y + R) - Math.max(0, y - R) + 1));
      }
      from = to;
      to = this.even;
    }
    const even = this.even;
    if (this.bands.length < n * B * 4) this.bands = new Uint8Array(n * B * 4);
    const bands = this.bands;
    let most = 0;
    for (let y = 0; y < n; y++) {
      if (even[y] > most) most = even[y];
      for (let o = y * B; o < y * B + B; o++) {
        if (s.vol[o] < 0.2) continue;
        const c = how(s.amt, o * P, s.vol[o], s.amt, 0, 0, f.unit);
        for (let q = 0; q < 3; q++) bands[o * 4 + q] = byte(c[q]);
      }
    }
    const tip = f.h * 0.024,
      box: [number, number, number, number] = [
        Math.max(0, Math.floor(s.x - tip - 2)),
        0,
        Math.min(f.w - 1, Math.ceil(s.x + tip + 1.9 * Math.sqrt(most) + 3)),
        f.h - 1,
      ];
    return {
      box,
      on: (H: Float32Array, C: Uint8Array, x0: number, y0: number, w: number) => {
        for (let y = 0; y < n; y++) {
          const v = even[y];
          if (v < 5) continue;
          const e = s.edge(y),
            wide = 1.35 * Math.sqrt(v) * (1 + 0.26 * noise(y / 34, s.x / 90) + 0.09 * noise(y / 9, s.x / 40)),
            high = 0.62 * Math.sqrt(v);
          for (let x = Math.max(box[0], Math.ceil(e)); x <= box[2]; x++) {
            const t = (x - e) / wide;
            if (t >= 1) break;
            const i = (y - y0) * w + x - x0;
            H[i] += high * Math.sqrt(1 - (2 * t - 1) ** 2) * (1 + 0.06 * noise(y / 9, t * 7 + s.x / 30));
            let q = t * 0.7 - s.x / (wide * 2.2) + 0.55 * noise(y / 27, 3.3 + s.x / 300);
            q = (q - Math.floor(q)) * s.load[y];
            let b = s.first[y];
            for (let k = 0; k < B; k++) {
              q -= s.vol[y * B + b];
              if (q <= 0 || b === s.last[y]) break;
              b = (b + 1) % B;
            }
            const o = y * B + b;
            if (s.vol[o] < 0.2) continue;
            for (let q = 0; q < 3; q++) C[i * 4 + q] = bands[o * 4 + q];
            C[i * 4 + 3] = 0;
          }
        }
      },
    };
  }
  // the knife that lays down the word
  private writer: Hand | null = null;
  private writing(): Hand | null {
    const k = this.pull?.knife;
    if (!k || this.here) return this.laying && !this.here ? this.writer : (this.writer = null);
    const n = k.lanes,
      o = (this.writer ??= { ...this.hand, colours: new Uint8Array(0), shown: 1, bend: 3, lift: 0, tilt: 0.32, side: 1, flip: 1 });
    if (o.colours.length !== n * 8) o.colours = new Uint8Array(n * 8);
    o.x = k.x;
    o.y = k.y;
    o.half = k.half;
    o.lanes = n;
    const g = k.going;
    o.a = k.a + (Math.cos(k.a) * 0.62 + Math.sin(k.a) * 0.78 < 0 ? Math.PI : 0);
    o.flip = -Math.sin(o.a) * g[0] + Math.cos(o.a) * g[1] >= 0 ? 1 : -1;
    this.steelColours(k, o.colours);
    return o;
  }
  private sig = -1;
  private pace = 0.016;
  private pourOn(dt: number) {
    const t = this.tube!;
    this.guard(t.x, t.y, Math.hypot(this.aim.x - t.x, this.aim.y - t.y) + 10 * t.r);
    if (this.tips > 0) {
      this.tips--;
      t.tip(1 - this.tips / 7);
      if (!this.tips) {
        this.sagAt(t.x, t.y, 9 * t.r, 16);
        this.tube = null;
        this.heard?.('snap', 0.6, t.x / this.field.w);
      }
      return true;
    }
    this.tubeRate += (1 - this.tubeRate) * Math.min(1, dt * 9); // the paint needs a moment to come
    const v = 125 * t.r ** 3 * dt * this.tubeRate;
    t.press(this.aim.x, this.aim.y, v);
    settle(this.field, (t.x - 9 * t.r) | 0, (t.y - 9 * t.r) | 0, (t.x + 9 * t.r) | 0, (t.y + 9 * t.r) | 0, 2.1, 0.16);
    this.ear.pour = this.tubeRate;
    this.ear.x = t.x / this.field.w;
    return true;
  }
  private sagAt(x: number, y: number, r: number, n: number) {
    const b = this.sagBox;
    b[0] = Math.min(b[0], x - r);
    b[1] = Math.min(b[1], y - r);
    b[2] = Math.max(b[2], x + r);
    b[3] = Math.max(b[3], y + r);
    this.sag = this.sags = Math.max(this.sag, n);
  }
  private stroke(dt: number) {
    const { hand, knife: k, px } = this;
    let rest = 0,
      l: Pt = hand;
    for (const p of this.way) {
      rest += Math.hypot(p.x - l.x, p.y - l.y);
      l = p;
    }
    if (!this.touching) {
      // still deciding between a tap and a pull; in thick paint the blade hangs on a little longer
      this.strain = rest / Math.max(3 * px, this.stuck * px);
      if (this.strain < 1) return;
      const d = { x: l.x - hand.x, y: l.y - hand.y },
        n = Math.hypot(d.x, d.y) || 1;
      this.going = { x: d.x / n, y: d.y / n };
      const a = this.aimA();
      this.bladeA += half_(a - this.bladeA);
      k.lean = this.depth(0.4);
      k.press = this.edge ? 0 : 0.4;
      if (!this.idle) this.deed('pull');
      this.guard(hand.x, hand.y, k.half + 44);
      k.rest(hand.x, hand.y, this.bladeA);
      if (!this.edge) k.dent(this.going.x, this.going.y);
      this.touching = true;
      this.heard?.('give', Math.min(1, this.stuck / 6), (hand.x * this.cell) / this.cssW);
    }
    if (!this.way.length) {
      this.speed *= Math.exp(-dt / 0.06);
      this.earOf(0, dt);
      return;
    }
    // weight: a full blade comes after the pointer, an empty one is there at once. It catches up along the way the pointer went
    const heavy = Math.min(1, k.carried / (k.lanes * 600)),
      behind = this.down ? Math.exp(-dt / (0.004 + 0.026 * heavy)) : 0,
      most = (this.down ? 230 : 600) * Math.max(1, dt / 0.0167),
      go = Math.min(most, rest * (1 - behind) + 0.01);
    let left = go,
      far = 99;
    const lag = 34 * px;
    while (left > 1e-3 && this.way.length) {
      const p = this.way[0],
        dx = p.x - hand.x,
        dy = p.y - hand.y,
        d = Math.hypot(dx, dy);
      if (d < 0.02) {
        this.way.shift();
        continue;
      }
      const s = Math.min(left, d, 7),
        f = 1 - Math.exp(-s / (9 * px)),
        gx = this.going.x + (dx / d - this.going.x) * f,
        gy = this.going.y + (dy / d - this.going.y) * f,
        gn = Math.hypot(gx, gy);
      if (gn > 0.05) this.going = { x: gx / gn, y: gy / gn };
      hand.x += (dx / d) * s;
      hand.y += (dy / d) * s;
      this.bladeA += half_(this.aimA() - this.bladeA) * (1 - Math.exp(-s / lag));
      if ((far += s) > 20) {
        this.guard(hand.x, hand.y, k.half + 44);
        far = 0;
      }
      k.move(hand.x, hand.y, this.bladeA);
      left -= s;
      if (s === d) this.way.shift();
    }
    const v = ((go - left) * this.cell) / dt; // page pixels in a second
    this.speed += (v - this.speed) * Math.min(1, dt / 0.05);
    k.lean = this.depth(this.speed / 1500);
    k.press = this.edge ? 0 : 0.3 + 0.3 * Math.min(1, this.speed / 1500);
    const r = k.half + 30;
    settle(this.field, (hand.x - r) | 0, (hand.y - r) | 0, (hand.x + r) | 0, (hand.y + r) | 0, 2.6, 0.2, this.behind());
    this.earOf(v, dt);
  }
  // Paint settles behind the edge only. In front of it stands the cliff that is being cut, and if that slid it would fall in stripes onto what is just laid
  private behind() {
    const { x, y } = this.hand,
      { a } = this.knife,
      side = -Math.sin(a) * this.going.x + Math.cos(a) * this.going.y < 0 ? -1 : 1;
    return { x, y, dx: -Math.sin(a) * side, dy: Math.cos(a) * side };
  }
  private earOf(v: number, dt: number) {
    const k = this.knife,
      e = this.ear;
    void dt;
    e.speed = v / 1000;
    e.wet = v ? k.wet : 0;
    e.steel = v ? k.steel : 0;
    e.load = Math.min(1, k.carried / (k.lanes * 600));
    e.gap = Math.min(1, k.gap / 10);
    e.x = this.hand.x / this.field.w;
  }
  // how high the hand holds the edge. Slow digs in, fast rides over the top
  private depth(fast: number) {
    if (this.edge) return 0.1;
    const s = Math.min(1, Math.max(0, fast));
    return (1.9 + 2.7 * s) * this.px;
  }
  private aimA() {
    return Math.atan2(this.going.y, this.going.x) + Math.PI / 2 + this.twist;
  }
  private lift(dt: number) {
    const { hand, knife: k } = this;
    if (this.way.length) return; // it has not arrived yet
    const before = this.lifting;
    this.lifting = Math.max(0, before - dt / 0.12);
    // most of what is on the blade stays behind, and what stays is drawn up as it goes
    this.guard(hand.x, hand.y, k.half + 60);
    const goal = k.carried * (this.edge ? 0.35 : 0.74),
      part = this.kept > 0 ? Math.min(1, (before - this.lifting) / before) : 1;
    if (goal > 20) {
      const far = Math.min(1, (before - this.lifting) * 1.4);
      k.leave(part * 0.62 * far + 0.12, this.going.x, this.going.y, 0.8 + (1 - this.lifting) * 0.9);
    }
    if (this.lifting <= 0) this.endLift();
  }
  private endLift() {
    this.lifting = 0;
    if (this.touching) {
      const r = this.knife.half + 34;
      this.sagAt(this.hand.x, this.hand.y, r, 30);
      this.heard?.('lift', Math.min(1, 0.25 + this.knife.carried / (this.knife.lanes * 120)), (this.hand.x * this.cell) / this.cssW);
    }
    this.touching = false;
    this.speed = 0;
  }
  // everything about the knife that is not paint: where it hangs, how it turns, what sits on the steel
  private snap = 0;
  private slump = 0; // the roll in front of a blade that stops sinks into itself, and wobbles before it lies still
  private slumps = 0;
  private springs(dt: number) {
    const { hand, knife: k } = this,
      load = Math.min(1, k.carried / (k.lanes * 700)),
      // before the paint gives the steel takes the push, afterwards the weight of what it moves
      want = this.touching ? 1.2 + 4.6 * load + Math.min(2.6, this.speed / 700) : this.down ? 1 + 5.5 * Math.min(1, this.strain) : 0,
      still = this.touching && this.speed < 40 ? 1 : 0;
    for (let n = 0; n < 2; n++) {
      const d = dt / 2;
      this.snap +=
        ((want - hand.bend) * (this.touching || this.down ? 900 : 2600) -
          this.snap * (this.touching || this.down ? 38 : this.calm ? 70 : 13)) *
        d;
      hand.bend += this.snap * d;
      this.slumps += ((still - this.slump) * 420 - this.slumps * 15) * d;
      this.slump += this.slumps * d;
    }
    if (!this.touching && !this.down && Math.abs(hand.bend) < 0.03 && Math.abs(this.snap) < 2) hand.bend = this.snap = 0;
    return Math.abs(this.slumps) > 0.05 && this.touching;
  }
  private strain = 0; // how far the hand is ahead of a blade that still hangs on, 0 to 1
  private hover(dt: number) {
    const { hand, knife: k } = this,
      on = this.here || this.idle?.shows,
      ease = (tau: number) => 1 - Math.exp(-dt / tau);
    if (!this.touching && !this.down && this.here && !this.lifting) {
      const dx = this.aim.x - hand.x,
        dy = this.aim.y - hand.y,
        d = Math.hypot(dx, dy);
      hand.x = this.aim.x;
      hand.y = this.aim.y;
      if (d > 1.5) {
        const f = Math.min(1, d / (60 * this.px));
        this.going = norm({ x: this.going.x + (dx / d - this.going.x) * f, y: this.going.y + (dy / d - this.going.y) * f });
      }
      // of the two ways round, the one with the handle in the right hand
      let a = this.aimA();
      if (Math.cos(a) * 0.62 + Math.sin(a) * 0.78 < 0) a += Math.PI;
      const pull = wrap(a - this.bladeA);
      this.spin += (pull * 130 - this.spin * 21) * dt;
      this.bladeA += this.spin * dt;
    }
    hand.a = this.bladeA;
    const goal = this.touching ? 0 : this.down ? 3 : this.tube ? 44 : 15;
    hand.lift += (goal - hand.lift) * ease(goal < hand.lift ? 0.022 : 0.07);
    hand.shown += ((on && !this.tube ? 1 : 0) - hand.shown) * ease(0.05);
    if (hand.shown < 0.01 && !on) hand.shown = 0;
    // the steel leans back over what it has just done, and tips over when the way turns round
    const n = -Math.sin(hand.a) * this.going.x + Math.cos(hand.a) * this.going.y,
      flip = n >= 0 ? 1 : -1;
    hand.flip += (flip - hand.flip) * ease(0.035);
    if (Math.abs(hand.flip) < 0.12) hand.flip = 0.12 * flip;
    hand.tilt += ((this.edge ? 0.75 : 0.32) - hand.tilt) * ease(0.06);
    this.steelColours(k, this.colours);
    hand.colours = this.colours;
  }
  // what sits on the steel: the newest parcel and the oldest one
  private steelColours(k: Knife, c: Uint8Array, how: Spot = spot) {
    const n8 = k.lanes,
      even = this.evened(k);
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < n8; j++) {
        const q = j * 8 + (row ? k.first[j] : k.last[j]),
          o = (row * n8 + j) * 4,
          v = k.vol[q];
        // how far up the steel it reaches is evened out over a few lanes: paint has no teeth
        c[o + 3] = even[j] < 1 ? 0 : Math.min(255, 40 + 255 * Math.min(1, even[j] / 160));
        if (v < 0.4 && j) {
          for (let i = 0; i < 3; i++) c[o + i] = c[o - 4 + i];
          continue;
        }
        const s = how(k.amt, q * P, v, k.amt, 0, 0, this.field.unit);
        c[o] = byte(s[0]);
        c[o + 1] = byte(s[1]);
        c[o + 2] = byte(s[2]);
      }
  }
  // what each lane carries, averaged with its neighbours, twice over
  private evened(k: Knife) {
    const n = k.lanes;
    if (this.even.length < n) this.even = new Float32Array(n);
    if (this.once.length < n) this.once = new Float32Array(n);
    let from = k.load,
      to = this.once;
    for (let pass = 0; pass < 2; pass++) {
      const R = 5;
      for (let j = -R, sum = 0; j < n; j++) {
        if (j + R < n) sum += from[j + R];
        if (j - R - 1 >= 0) sum -= from[j - R - 1];
        if (j >= 0) to[j] = Math.max(0, sum / (Math.min(n - 1, j + R) - Math.max(0, j - R) + 1));
      }
      from = to;
      to = this.even;
    }
    return this.even;
  }
  private once = new Float32Array(0);
  // the roll of paint in front of the blade. It is on the blade and not on the slab, so it is only drawn there
  private pile(how: Spot): Stamp {
    const { knife: k, field: f, bands } = this,
      even = this.evened(k),
      n = k.lanes,
      ca = Math.cos(k.a),
      sa = Math.sin(k.a),
      broad = 1.3 * (1 + 0.24 * this.slump),
      high = 0.98 * (1 - 0.3 * this.slump),
      bend = Math.max(0, this.hand.bend) * this.px;
    let nx = -sa,
      ny = ca,
      most = 0;
    if (nx * this.going.x + ny * this.going.y < 0) {
      nx = -nx;
      ny = -ny;
    }
    for (let j = 0; j < n; j++) {
      if (even[j] > most) most = even[j];
      for (let b = 0; b < 8; b++) {
        const q = j * 8 + b,
          v = k.vol[q];
        if (v < 0.2) continue;
        const s = how(k.amt, q * P, v, k.amt, 0, 0, f.unit);
        bands[q * 4] = byte(s[0]);
        bands[q * 4 + 1] = byte(s[1]);
        bands[q * 4 + 2] = byte(s[2]);
      }
    }
    const W = broad * Math.sqrt(most) * 1.2 + 3,
      ex = Math.abs(ca) * k.half,
      ey = Math.abs(sa) * k.half,
      X0 = Math.floor(k.x - ex + Math.min(-nx * bend, nx * W) - 1),
      X1 = Math.ceil(k.x + ex + Math.max(-nx * bend, nx * W) + 1),
      Y0 = Math.floor(k.y - ey + Math.min(-ny * bend, ny * W) - 1),
      Y1 = Math.ceil(k.y + ey + Math.max(-ny * bend, ny * W) + 1),
      box: [number, number, number, number] = [Math.max(0, X0), Math.max(0, Y0), Math.min(f.w - 1, X1), Math.min(f.h - 1, Y1)];
    return {
      box,
      on: (H: Float32Array, C: Uint8Array, x0: number, y0: number, w: number) => {
        for (let y = box[1]; y <= box[3]; y++)
          for (let x = box[0]; x <= box[2]; x++) {
            const u = (x - k.x) * ca + (y - k.y) * sa + k.half,
              e = u / k.half - 1,
              m = (x - k.x) * nx + (y - k.y) * ny + bend * (1 - e * e);
            if (m <= 0 || u < 0 || u > n - 1) continue;
            const j = (u + 0.5) | 0,
              u0 = u | 0,
              v = even[u0] + (even[Math.min(n - 1, u0 + 1)] - even[u0]) * (u - u0);
            if (v < 6) continue;
            const wide = broad * Math.sqrt(v) * (1 + 0.2 * noise(u / 13, k.far / 40)),
              t = m / wide;
            if (t >= 1) continue;
            const up = high * Math.sqrt(v) * Math.sqrt(1 - (2 * t - 1) ** 2) * Math.min(1, Math.min(u + 1, n - u) / 7),
              i = (y - y0) * w + x - x0;
            H[i] += up;
            // the roll turns as it goes: every parcel comes round
            let s = t * 0.62 - k.far / (wide * 2.6) + 0.35 * noise(u / 9, 3.3);
            s = (s - Math.floor(s)) * k.load[j];
            let b = k.first[j];
            for (let q = 0; q < 8; q++) {
              s -= k.vol[j * 8 + b];
              if (s <= 0) break;
              if (b === k.last[j]) break;
              b = (b + 1) % 8;
            }
            const o = (j * 8 + b) * 4;
            if (k.vol[j * 8 + b] < 0.2) continue;
            C[i * 4] = bands[o];
            C[i * 4 + 1] = bands[o + 1];
            C[i * 4 + 2] = bands[o + 2];
            C[i * 4 + 3] = 0;
          }
      },
    };
  }
  // for the hand that works by itself
  play(a: Auto) {
    if (!this.here) this.idle = a;
  }
  small(half: number) {
    this.take(half);
  }
  putDown(x: number, y: number) {
    this.hand.x = x;
    this.hand.y = y;
    this.down = true;
    this.moved = this.since = this.speed = 0;
    this.touching = false;
    this.stuck = 1;
    this.way = [];
  }
  pullTo(x: number, y: number) {
    this.way.push({ x, y });
  }
  float(x: number, y: number, dx: number, dy: number, dt: number) {
    const h = this.hand,
      f = 1 - Math.exp(-dt / 0.09);
    h.x += (x - h.x) * f;
    h.y += (y - h.y) * f;
    this.going = norm({ x: this.going.x + (dx - this.going.x) * f, y: this.going.y + (dy - this.going.y) * f });
    this.bladeA += half_(this.aimA() - this.bladeA) * f;
  }
  get resting() {
    return !this.down && !this.touching && !this.lifting && !this.tube;
  }
  static readonly paints = P;
}
const norm = (p: Pt): Pt => {
  const l = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / l, y: p.y / l };
};
