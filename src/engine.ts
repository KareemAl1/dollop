// The slab, the knife and the clock. Knows nothing about the page around it: the page tells it where the hand is, and listens.
import { Field, P, SKIN } from './paint/field.ts';
import { Knife } from './paint/knife.ts';
import { settle } from './paint/settle.ts';
import { noise } from './paint/noise.ts';
import { boxes, strokes, type Box } from './paint/lay.ts';
import { drawn, Pull, type Stroke } from './paint/word.ts';
import { LOOKS } from './paint/looks.ts';
import { byte, setStone, setWide, spot } from './paint/optics.ts';
import { Tube } from './paint/pour.ts';
import { Stage, type Hand } from './draw/stage.ts';

const STONES = {
  pale: { kind: 0, r: [0.6, 0.63, 0.655, 0.665, 0.665, 0.655, 0.645] },
  dark: { kind: 1, r: [0.034, 0.035, 0.034, 0.033, 0.032, 0.031, 0.031] },
  blue: { kind: 0, r: [0.4, 0.46, 0.45, 0.38, 0.31, 0.27, 0.27] },
};
export type Pick = { mix: number[]; x: number; y: number };
// what the ear needs to know about the last picture
export type Ear = { speed: number; wet: number; steel: number; load: number; gap: number; pour: number; down: boolean; x: number };
type Pt = { x: number; y: number };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  half_ = (a: number) => Math.atan2(Math.sin(2 * a), Math.cos(2 * a)) / 2, // the same line, whichever way round
  smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export class Engine {
  readonly canvas: HTMLCanvasElement;
  readonly stage: Stage;
  field!: Field;
  look = LOOKS[0];
  cell = 1; // page pixels for a cell
  cssW = 0;
  cssH = 0;
  room = 118;
  at: Box[] = [];
  rows: string[] = [];
  tubes: { x: number; y: number; paint: number }[] = []; // where a dab of every paint lies ready, in page pixels
  knife!: Knife;
  hand: Hand;
  edge = false; // on edge: the blade stands up and scrapes down to the stone
  calm = false;
  ear: Ear = { speed: 0, wet: 0, steel: 0, load: 0, gap: 0, pour: 0, down: false, x: 0 };
  heard: ((what: 'down' | 'give' | 'lift' | 'tap' | 'snap' | 'done', much: number, x: number) => void) | null = null;
  picked: ((p: Pick) => void) | null = null;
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
  private idle: Idle | null = null;
  private colours = new Uint8Array(0);
  private bands = new Uint8Array(0);
  private even = new Float32Array(0);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const wide = matchMedia('(color-gamut: p3)').matches && !new URLSearchParams(location.search).has('srgb');
    setWide(wide);
    this.stage = new Stage(canvas, wide);
    this.hand = { x: 0, y: 0, a: -0.6, lift: 60, tilt: 0.3, side: 1, flip: 1, half: 40, lanes: 2, colours: new Uint8Array(16), shown: 0, bend: 0 };
  }
  get px() {
    return 1 / this.cell;
  }
  fit(cssW: number, cssH: number, ratio: number) {
    this.cssW = cssW;
    this.cssH = cssH;
    // fine enough for the screen, but no more than about three million cells
    this.cell = Math.max(0.5, Math.sqrt((cssW * cssH) / 3.15e6), 1 / Math.max(1, ratio * 1.34));
    const w = Math.round(cssW / this.cell),
      h = Math.round(cssH / this.cell),
      s = STONES[this.look.stone],
      px = 1 / this.cell;
    setStone(s.r);
    this.stage.kind = s.kind;
    this.field = new Field(w, h, 3.4 * this.cell);
    this.stage.fit(this.field, cssW, cssH, ratio);
    this.rows = h - this.room * px > w * 0.95 ? this.look.tall : this.look.word;
    this.at = boxes(this.rows, w, h, this.room * px, px);
    this.queue = strokes(this.rows, this.at, this.look.letters, px);
    this.pull = null;
    this.idle = null;
    this.here = false;
    this.dabs();
    this.want = Math.max(30, Math.min(64, Math.min(cssW, cssH) * 0.09));
    this.take(this.want);
    this.hand.x = w * 0.8;
    this.hand.y = h * 0.8;
  }
  private dabs() {
    const r = Math.min(8.5, this.cssW / 74) * this.px;
    for (const { x, y, paint } of this.tubes)
      this.dab(
        paint,
        x * this.px,
        y * this.px,
        r * (1 + 0.1 * noise(paint * 3.3, 4)),
        r ** 3 * (30 + 12 * noise(paint * 2.1, 9)),
        paint * 1.9,
      );
  }
  // one dollop at once
  dab(paint: number, x: number, y: number, r: number, much: number, turn = 0) {
    const t = new Tube(this.field, x, y, r, Array.from({ length: P }, (_, i) => +(i === paint)), turn),
      s = 4 * r + 1.4 * Math.cbrt(much),
      sag = () => settle(this.field, (x - s) | 0, (y - s) | 0, (x + s) | 0, (y + s) | 0, 2.1, 0.2);
    for (let i = 0; i < 24; i++) {
      t.press(x, y, much / 24);
      if (i % 6 === 5) sag();
    }
    for (let i = 1; i <= 7; i++) t.tip(i / 7);
    for (let i = 0; i < 5; i++) sag();
  }
  // everything off, and the word on again
  again() {
    this.field.clear();
    this.stage.kind = STONES[this.look.stone].kind;
    this.queue = strokes(this.rows, this.at, this.look.letters, this.px);
    this.pull = null;
    this.tube = null;
    this.idle = null;
    this.here = false;
    this.down = this.touching = false;
    this.lifting = 0;
    this.dabs();
    this.begin();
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
    this.stage.refresh();
    this.stage.show(this.hand);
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
  leave() {
    if (!this.down) this.here = false;
  }
  // turns the blade in the hand, by an angle
  turn(by: number) {
    this.twist = half_(this.twist + by);
    if (!this.down) this.spin += by * 3;
  }
  squeeze(paint: number | ArrayLike<number>, x: number, y: number) {
    this.takeOver();
    const mix = typeof paint === 'number' ? Array.from({ length: P }, (_, i) => +(i === paint)) : paint,
      p = this.cellAt(x, y);
    this.tube = new Tube(this.field, p.x, p.y, Math.min(10.5, this.cssW / 50) * this.px, mix, this.time * 7);
    this.aim = p;
    this.tips = 0;
    this.tubeRate = 0;
  }
  stopSqueeze() {
    if (this.tube && !this.tips) this.tips = 8;
  }
  pick(cx: number, cy: number) {
    const f = this.field,
      mix = new Array<number>(P).fill(0),
      X = Math.max(1, Math.min(f.w - 2, Math.round(cx))),
      Y = Math.max(1, Math.min(f.h - 2, Math.round(cy)));
    let n = 0;
    for (let y = Y - 1; y <= Y + 1; y++)
      for (let x = X - 1; x <= X + 1; x++) {
        const i = y * f.w + x,
          thin = f.ht[i] < 0.5; // what shows is the skin; a very thin one lets the bed through
        for (let p = 0; p < P; p++) mix[p] += f.top[i * P + p] + (thin ? f.bed[i * P + p] : 0);
        n += f.ht[i] + f.hb[i];
      }
    if (n < 0.6) return; // bare stone
    const sum = mix.reduce((a, b) => a + b, 0);
    this.heard?.('tap', 0.5, (cx * this.cell) / this.cssW);
    this.picked?.({ mix: mix.map((v) => v / sum), x: cx * this.cell, y: cy * this.cell });
  }
  // something small goes on by itself until somebody comes
  begin() {
    if (this.calm) return;
    this.idle = new Idle(this);
  }
  private takeOver() {
    if (this.here) return;
    this.here = true;
    if (this.idle) {
      this.idle = null;
      if (this.touching) this.endLift();
      this.down = this.touching = false;
      this.lifting = 0;
      this.way = [];
      this.edge = false;
      this.take(this.want);
    }
  }

  // ---- one picture ----
  tick(dt: number): boolean {
    dt = Math.max(0, Math.min(0.05, dt)); // the first picture of a page can carry a time from before the page was ready
    this.time += dt;
    const { hand, field } = this;
    let busy = false,
      early = false;
    this.ear.pour = this.ear.speed = this.ear.wet = this.ear.steel = 0;
    if (this.laying) {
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
      if (!this.laying) this.heard?.('done', 1, 0.5);
    } else this.idle?.tick(dt);
    if (this.sag > 0) {
      // what the last stroke left behind still settles, perhaps far from where the knife is by now: it gets a picture of its own
      const b = this.sagBox;
      this.sag--;
      // a peak hangs over at first and then less and less, until it is stiff enough to stand
      settle(field, b[0] | 0, b[1] | 0, b[2] | 0, b[3] | 0, 1.25 + 1.6 * (1 - this.sag / this.sags), 0.24);
      if (!this.sag) this.sagBox = [1e9, 1e9, -1, -1];
      if (this.touching || this.tube) early = this.stage.refresh(null, true);
      busy = true;
    }
    if (this.tube) busy = this.pourOn(dt) || busy;
    if (this.down) this.since += dt;
    if (this.down || this.touching) this.stroke(dt);
    if (this.lifting) this.lift(dt);
    this.hover(dt);
    busy = this.springs(dt) || busy;
    this.ear.down = this.touching;
    const stamp = this.touching && this.knife.carried > 40 ? this.pile() : null;
    const drew = this.stage.refresh(stamp) || early;
    const h = this.writing() ?? (hand.shown > 0.01 ? hand : null),
      sig = h ? h.x * 3.1 + h.y * 7.7 + h.a * 911 + h.lift * 1.7 + h.flip * 31 + h.shown * 17 + h.tilt * 13 + h.half * 5 + h.bend * 23 : 0;
    const moved = drew || Math.abs(sig - this.sig) > 0.004;
    if (moved && !busy) this.pace += (dt - this.pace) * 0.04;
    if (this.pace > 0.0195) this.stage.toTiles();
    if (moved) this.stage.show(h);
    this.sig = sig;
    return busy || drew || this.touching || hand.shown > 0;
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
    let left = go;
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
      k.move(hand.x, hand.y, this.bladeA);
      left -= s;
      if (s === d) this.way.shift();
    }
    const v = ((go - left) * this.cell) / dt; // page pixels in a second
    this.speed += (v - this.speed) * Math.min(1, dt / 0.05);
    k.lean = this.depth(this.speed / 1500);
    k.press = this.edge ? 0 : 0.3 + 0.3 * Math.min(1, this.speed / 1500);
    const r = k.half + 30;
    settle(this.field, (hand.x - r) | 0, (hand.y - r) | 0, (hand.x + r) | 0, (hand.y + r) | 0, 2.6, 0.2, { x: hand.x, y: hand.y, dx: this.going.x, dy: this.going.y });
    this.earOf(v, dt);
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
    const goal = k.carried * (this.edge ? 0.35 : 0.74),
      part = this.kept > 0 ? Math.min(1, (before - this.lifting) / before) : 1;
    if (goal > 20) {
      const far = Math.min(1, (before - this.lifting) * 1.4);
      k.leave(part * 0.62 * far + 0.12, this.going.x, this.going.y, 0.8 + (1 - this.lifting) * 0.9);
    }
    if (this.lifting <= 0) this.endLift();
    void hand;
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
      this.snap += ((want - hand.bend) * (this.touching || this.down ? 900 : 2600) - this.snap * (this.touching || this.down ? 38 : 13)) * d;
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
  private steelColours(k: Knife, c: Uint8Array) {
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
        const s = spot(k.amt, q * P, v, k.amt, 0, 0, this.field.unit);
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
  private pile() {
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
        const s = spot(k.amt, q * P, v < SKIN ? v : v, k.amt, 0, 0, f.unit);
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
    return !this.down && !this.touching && !this.lifting;
  }
  static readonly paints = P;
}
const norm = (p: Pt): Pt => {
  const l = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / l, y: p.y / l };
};

// The knife by itself: it folds a dab of blue and a dab of yellow into each other in the elbow of the first L, for about a minute.
class Idle {
  shows = false;
  private e: Engine;
  private t = 0;
  private n = 0; // which stroke
  private part = 0; // 0 on the way, 1 pulling
  private c: Pt;
  private r: number;
  constructor(e: Engine) {
    this.e = e;
    const b = e.at[2],
      s = Math.min(b.w * 0.2, b.h * 0.165),
      x0 = b.x + 2 * s + 8 * e.px,
      x1 = b.x + b.w,
      y1 = b.y + b.h - 2 * s;
    this.r = Math.min((x1 - x0) * 0.46, b.h * 0.2);
    this.c = { x: (x0 + x1) / 2 + 2 * e.px, y: y1 - this.r * 2.1 };
    e.small(Math.max(13, this.r * e.cell * 0.52));
    const r = this.r;
    e.dab(1, this.c.x + r * 0.3, this.c.y - r * 0.55, r * 0.15, r ** 3 * 0.24);
    e.dab(5, this.c.x - r * 0.32, this.c.y + r * 0.42, r * 0.13, r ** 3 * 0.1, 2);
  }
  // the way of one stroke, as somebody would do it: spread it out, then bring it back in from one side after the other, never twice the same
  private path(t: number): Pt {
    const { c, r, n } = this,
      wob = noise(n * 3.7, 1.5),
      k = n % 5;
    if (k === 0) return { x: c.x + r * (0.25 * wob + 0.22 * Math.sin(t * 4 + n)), y: c.y + r * (-1.35 + 2.6 * t) };
    if (k === 4) {
      const a = n + t * 6.6;
      return { x: c.x + r * 0.36 * Math.cos(a), y: c.y + r * 0.5 * Math.sin(a) };
    }
    const a = [0, Math.PI / 2 + 0.5 * wob, -Math.PI / 2 + 0.5 * wob, wob > 0 ? 0.3 : Math.PI - 0.3][k],
      far = r * (k === 3 ? 1.0 : 1.55) * (1 - 1.12 * t);
    return { x: c.x + Math.cos(a) * far, y: c.y + Math.sin(a) * far };
  }
  tick(dt: number) {
    const e = this.e;
    this.shows = true;
    this.t += dt;
    if (this.part === 0) {
      const p = this.path(0),
        q = this.path(0.06);
      if (!e.resting) return;
      if (this.n >= 40) {
        // enough. It lies down beside its work
        e.float(this.c.x + this.r * 0.4, this.c.y + this.r * 1.75, 1, 0.2, dt);
        return;
      }
      const d = norm({ x: q.x - p.x, y: q.y - p.y });
      e.float(p.x, p.y, d.x, d.y, dt);
      if (this.t > (this.n ? 0.42 : 0.7)) {
        this.t = 0;
        this.part = 1;
        e.edge = this.n % 5 > 0 && this.n % 5 < 4;
        e.putDown(p.x, p.y);
      }
    } else {
      const long = this.n % 5 === 4 ? 1.9 : this.n % 5 === 0 ? 1.0 : 0.7,
        t = this.t / long,
        p = this.path(Math.min(1, smooth(t)));
      e.pullTo(p.x, p.y);
      if (t >= 1) {
        e.release();
        e.edge = false;
        this.part = 0;
        this.t = 0;
        this.n++;
      }
    }
  }
}
