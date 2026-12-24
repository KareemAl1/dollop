// The blade. Seen from the slab it is a straight edge held a little above the stone. What stands higher than the edge is taken onto the blade, what the
// blade carries is laid down behind it up to the height of the edge. That is all a knife does; ridges, streaks, bare stripes and peaks come out of it.
//
// The paint on the blade is kept lane by lane, one lane for every cell of the edge, and in every lane as a roll of up to eight parcels. The roll turns
// while it is pushed: what was just picked up goes down again at once in one place and comes round late in another. So paint is folded, layer between
// layers, and only gets even by working it. Nothing is ever averaged with its neighbours for the sake of a smooth picture.
import { Field, P } from './field.ts';
import { noise } from './noise.ts';

const BINS = 8,
  RIDGE = [0.14, 0.26, 0.28, 0.2, 0.12];
export type Feed = (lane: number, far: number, into: Float32Array) => void; // one part of paint for this lane, for a knife that is being loaded

export class Knife {
  readonly field: Field;
  readonly lanes: number;
  readonly half: number;
  readonly amt: Float32Array;
  readonly vol: Float32Array;
  readonly load: Float32Array; // how much each lane carries
  readonly first: Uint8Array; // the oldest parcel
  readonly last: Uint8Array; // the newest one
  private edge: Float32Array;
  private tmp = new Float32Array(P);
  private unitAmt = new Float32Array(P);
  private seed: number;
  x = 0;
  y = 0;
  a = 0; // direction of the edge
  far = 0; // how far it has gone since it was put down, in cells
  gap = 6; // how high the edge is above the stone
  lean = 6; // how high the hand wants it to be. It gets there over the next cells, never in a jump
  hold = 900; // how much a lane can carry before it spills
  shear = 0.7; // how much of the surface is dragged along where nothing is cut off
  rough = 1; // how uneven the edge is
  wire = 1; // how much goes into the ridge beside the blade
  feed: Feed | null = null;
  feedTo = 0;
  steel = 0; // for the ear: how much of the edge ran over bare stone in the last move, 0 to 1
  wet = 0; // and how much over paint
  private nSteel = 0;
  private nWet = 0;

  constructor(field: Field, half: number, seed = 1) {
    this.field = field;
    this.half = half;
    const n = (this.lanes = Math.round(half * 2) + 1);
    this.vol = new Float32Array(n * BINS);
    this.amt = new Float32Array(n * BINS * P);
    this.load = new Float32Array(n);
    this.first = new Uint8Array(n);
    this.last = new Uint8Array(n);
    this.edge = new Float32Array(n);
    this.seed = seed * 37.7;
  }
  get carried() {
    let v = 0;
    for (let j = 0; j < this.lanes; j++) v += this.load[j];
    return v;
  }
  total(t = new Float64Array(P)) {
    for (let i = 0; i < this.amt.length; i += P) for (let p = 0; p < P; p++) t[p] += this.amt[i + p];
    return t;
  }
  put(x: number, y: number, a: number) {
    this.x = x;
    this.y = y;
    this.a = a;
    this.far = 0;
  }
  // a parcel of v, made of `from` times f, rolls onto lane j
  private pick(j: number, from: Float32Array, f: number, v: number) {
    if (v <= 0) return;
    let b = this.last[j];
    if (this.vol[j * BINS + b] > Math.max(3, (this.load[j] / BINS) * 1.4)) {
      const n = (b + 1) % BINS;
      if (n === this.first[j]) {
        // the roll is full: the two oldest parcels are pressed into one
        const m = (n + 1) % BINS,
          a = (j * BINS + n) * P,
          c = (j * BINS + m) * P;
        for (let p = 0; p < P; p++) {
          this.amt[c + p] += this.amt[a + p];
          this.amt[a + p] = 0;
        }
        this.vol[j * BINS + m] += this.vol[j * BINS + n];
        this.vol[j * BINS + n] = 0;
        this.first[j] = m;
      }
      this.last[j] = b = n;
    }
    const o = (j * BINS + b) * P;
    for (let p = 0; p < P; p++) this.amt[o + p] += from[p] * f;
    this.vol[j * BINS + b] += v;
    this.load[j] += v;
  }
  // d of lane j, from the old end of the roll or from the new one, goes into tmp. Gives back how much it was
  private drop(j: number, d: number, old: boolean, tmp: Float32Array): number {
    let left = Math.min(d, this.load[j]);
    const want = left;
    while (left > 1e-7) {
      const b = old ? this.first[j] : this.last[j],
        q = j * BINS + b,
        v = this.vol[q];
      const f = left >= v ? 1 : left / v,
        o = q * P;
      for (let p = 0; p < P; p++) {
        const a = this.amt[o + p] * f;
        this.amt[o + p] -= a;
        tmp[p] += a;
      }
      if (f < 1) {
        this.vol[q] = v - left;
        left = 0;
      } else {
        left -= v;
        this.vol[q] = 0;
        if (this.first[j] === this.last[j]) break;
        if (old) this.first[j] = (b + 1) % BINS;
        else this.last[j] = (b + BINS - 1) % BINS;
      }
    }
    const got = want - Math.max(0, left);
    this.load[j] = Math.max(0, this.load[j] - got);
    if (this.load[j] < 1e-6) this.load[j] = 0;
    return got;
  }
  // the edge goes to a new place, in steps of one cell, so that every cell it passes is worked exactly once
  move(x: number, y: number, a: number) {
    let da = a - this.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const n = Math.max(1, Math.ceil(Math.hypot(x - this.x, y - this.y) + Math.abs(da) * this.half)),
      x0 = this.x,
      y0 = this.y,
      a0 = this.a;
    this.nSteel = this.nWet = 0;
    for (let k = 1; k <= n; k++) this.step(x0 + ((x - x0) * k) / n, y0 + ((y - y0) * k) / n, a0 + (da * k) / n);
    this.steel = this.nSteel / (n * this.lanes);
    this.wet = this.nWet / (n * this.lanes);
  }
  private step(x: number, y: number, a: number) {
    const { field, half, lanes, load, edge, tmp } = this,
      { w, h, ht, hb } = field,
      ax = this.x,
      ay = this.y,
      dx = x - ax,
      dy = y - ay,
      way = Math.hypot(dx, dy),
      ca = Math.cos(a),
      sa = Math.sin(a);
    // forwards is the side of the edge it moves to
    let nx = -Math.sin(this.a),
      ny = Math.cos(this.a),
      mx = -sa,
      my = ca;
    if (dx * mx + dy * my < 0) {
      nx = -nx;
      ny = -ny;
      mx = -mx;
      my = -my;
    }
    this.far += way;
    this.gap += (this.lean - this.gap) * Math.min(1, way * 0.06);
    const far = this.far,
      sd = this.seed,
      shiver = 0.05 * this.gap * noise(far / 48, sd + 9);
    for (let j = 0; j < lanes; j++) {
      // hairlines from the edge itself, wider waves from the hand, and paint in the way lifts the steel
      const r = 0.02 * noise(j * 0.93, sd) + 0.09 * noise(j / 3.1, sd + far / 260) + 0.75 * noise(j / 13, sd + far / 190) + 1.5 * noise(j / 39, sd + far / 240);
      edge[j] = Math.max(0.04, this.gap + shiver + r * this.rough * Math.min(1.6, 0.12 + this.gap * 0.17) + 1.2 * Math.min(1, load[j] / this.hold));
      if (this.feed && load[j] < this.feedTo) {
        this.unitAmt.fill(0);
        this.feed(j, far, this.unitAmt);
        const v = Math.min(this.feedTo - load[j], this.gap * 1.6 + 2);
        this.pick(j, this.unitAmt, v, v);
      }
    }
    // the cells between the old edge and the new one
    const flat = Math.abs(ca) > Math.abs(sa);
    const c0 = flat ? x - Math.abs(ca) * half : y - Math.abs(sa) * half,
      c1 = flat ? x + Math.abs(ca) * half : y + Math.abs(sa) * half,
      lim = flat ? w : h,
      lim2 = flat ? h : w;
    for (let c = Math.max(0, Math.ceil(c0 - 1)); c <= Math.min(lim - 1, Math.floor(c1 + 1)); c++) {
      // where along the other axis the two edges cut this row
      const A = flat ? ay - ((c - ax) * nx) / ny : ax - ((c - ay) * ny) / nx,
        B = flat ? y - ((c - x) * mx) / my : x - ((c - y) * my) / mx,
        up = (flat ? ny : nx) > 0;
      let d0, d1;
      if (up) {
        d0 = Math.floor(A) + 1;
        d1 = Math.floor(B);
      } else {
        d0 = Math.ceil(B);
        d1 = Math.ceil(A) - 1;
      }
      if (d0 < 0) d0 = 0;
      if (d1 > lim2 - 1) d1 = lim2 - 1;
      for (let d = d0; d <= d1; d++) {
        const cx = flat ? c : d,
          cy = flat ? d : c,
          u = (cx - x) * ca + (cy - y) * sa + half;
        if (u < 0 || u > lanes - 1) continue;
        this.cell(cy * w + cx, cx, cy, u);
      }
    }
    void ht;
    void hb;
    void tmp;
    this.sideways();
    this.x = x;
    this.y = y;
    this.a = a;
    this.beside(x, y, ca, sa, way);
  }
  private cell(i: number, cx: number, cy: number, u: number) {
    const { field, load, edge, tmp } = this,
      { ht, hb } = field,
      j = Math.min(this.lanes - 2, Math.floor(u)),
      f = u - j,
      gap = edge[j] + (edge[j + 1] - edge[j]) * f,
      had = ht[i] + hb[i],
      carry = load[j] * (1 - f) + load[j + 1] * f;
    let now = had;
    if (had > 0.02) this.nWet++;
    else if (carry < 2) this.nSteel++;
    let changed = false;
    if (had > gap - 0.35 && had > 0.02) {
      // cut off what stands too high, and drag a little of the surface along
      const room = Math.max(0.12, 1 - Math.pow(carry / this.hold, 3)),
        over = Math.max(0, had - gap) * room,
        d = Math.min(had, over + this.shear * Math.min(1, 0.3 + gap));
      if (d > 0.002) {
        tmp.fill(0);
        const got = field.take(i, d, tmp, 0);
        this.pick(j, tmp, 1 - f, got * (1 - f));
        this.pick(j + 1, tmp, f, got * f);
        now -= got;
        changed = true;
      }
    }
    const want = gap - now;
    if (want > 0.01 && carry > 0.05) {
      let give = Math.min(want, carry * 0.42);
      // a blade that runs dry skips
      if (carry < 9) {
        const n = 0.5 + 0.5 * noise(cx * 0.19 + cy * 0.05, cy * 0.19) * 0.75 + 0.25 * noise(cx * 0.61, cy * 0.61),
          k = (carry / 9 - n * 0.9) * 5;
        give *= k <= 0 ? 0 : k > 1 ? 1 : k;
      }
      if (give > 0.004) {
        // which turn of the roll comes down here
        const turn = 0.5 + 0.75 * noise(j / 9 + this.seed, this.far / 46) + 0.4 * noise(j / 2.3, this.far / 90 + this.seed),
          late = turn < 0.08 ? 0.08 : turn > 0.92 ? 0.92 : turn;
        // the part that stays under
        tmp.fill(0);
        let d = 0;
        const under = Math.max(0, give - 1.1);
        if (under > 0.05) {
          d = this.drop(j, under * (1 - f) * 0.5, true, tmp) + this.drop(j + 1, under * f * 0.5, true, tmp);
          d += this.drop(j, under * (1 - f) * 0.5, false, tmp) + this.drop(j + 1, under * f * 0.5, false, tmp);
          if (d > 0) field.layUnder(i, tmp, 0, 1, d);
          tmp.fill(0);
        }
        const over = give - under;
        d = this.drop(j, over * (1 - f) * late, true, tmp) + this.drop(j + 1, over * f * late, true, tmp);
        d += this.drop(j, over * (1 - f) * (1 - late), false, tmp) + this.drop(j + 1, over * f * (1 - late), false, tmp);
        if (d > 0) field.lay(i, tmp, 0, 1, d);
        changed = true;
      }
    }
    if (changed) field.mark(i, cx, cy);
  }
  // a lane that carries far more than the next one leans over, and near the ends everything drifts outwards
  private sideways() {
    const { load, lanes, tmp } = this;
    for (let j = 0; j < lanes - 1; j++) {
      const d = load[j] - load[j + 1],
        slack = 26 + 0.06 * (load[j] + load[j + 1]);
      if (d > slack || d < -slack) {
        const from = d > 0 ? j : j + 1,
          to = d > 0 ? j + 1 : j,
          v = (Math.abs(d) - slack) * 0.12;
        tmp.fill(0);
        const got = this.drop(from, v, false, tmp);
        this.pick(to, tmp, 1, got);
      }
    }
    if (!this.wire) return;
    const reach = Math.min(14, lanes >> 3);
    for (let e = 0; e < 2; e++)
      for (let k = 1; k < reach; k++) {
        const j = e ? lanes - 1 - k : k,
          to = e ? j + 1 : j - 1,
          v = load[j];
        if (v < 6) continue;
        tmp.fill(0);
        const got = this.drop(j, v * 0.035 * (1 - k / reach), false, tmp);
        this.pick(to, tmp, 1, got);
      }
  }
  // what the ends cannot hold stands up beside the blade as a ridge
  private beside(x: number, y: number, ca: number, sa: number, way: number) {
    if (!this.wire || way < 0.01) return;
    for (let e = 0; e < 2; e++) {
      const j = e ? this.lanes - 1 : 0,
        v = this.load[j],
        keep = 5 + this.gap * 2.2;
      if (v <= keep) continue;
      const wave = 1 + 0.55 * noise(this.far / 23, this.seed + e * 50) + 0.35 * noise(this.far / 6.1, this.seed + e * 70),
        s = Math.min((v - keep) * 0.4, (2.2 + this.gap * 0.85) * this.wire * Math.max(0.1, wave)) * Math.min(1, way * 1.2);
      this.tmp.fill(0);
      const got = this.drop(j, s, this.far % 40 < 20, this.tmp),
        side = e ? 1 : -1,
        off = this.half + 1 + 0.8 * noise(this.far / 17, this.seed + 3 * e);
      for (let r = 0; r < 5; r++) {
        const q = RIDGE[r],
          px = x + ca * side * (off + r * 1.05 - 1.4),
          py = y + sa * side * (off + r * 1.05 - 1.4);
        this.splat(px, py, this.tmp, q, got * q);
      }
    }
  }
  // v of paint on the four cells round a point. What falls off the slab stays on the blade
  splat(px: number, py: number, from: Float32Array, f: number, v: number) {
    const { w, h } = this.field,
      ix = Math.floor(px),
      iy = Math.floor(py),
      fx = px - ix,
      fy = py - iy;
    for (let k = 0; k < 4; k++) {
      const cx = Math.max(0, Math.min(w - 1, ix + (k & 1))),
        cy = Math.max(0, Math.min(h - 1, iy + (k >> 1))),
        q = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy);
      if (q <= 0) continue;
      const i = cy * w + cx;
      this.field.lay(i, from, 0, f * q, v * q);
      this.field.mark(i, cx, cy);
    }
  }
  // Letting go. The paint that was on the blade stays behind: it hangs on to the edge, is drawn out where the edge leaves and stands there in peaks.
  // part: how much of what is left goes down now. back: how far the edge has already been pulled away
  leave(part: number, back: number, dirx: number, diry: number) {
    const { lanes, load, half, tmp, seed } = this,
      ca = Math.cos(this.a),
      sa = Math.sin(this.a);
    for (let j = 0; j < lanes; j++) {
      const v = load[j] * part;
      if (v < 0.01) continue;
      const u = j - half,
        crest = 34 * Math.round((u + 9 * noise(u / 30, seed)) / 34) + 10 * noise(Math.round(u / 34), seed + 5),
        u2 = u + (crest - u) * 0.5,
        near = Math.exp(-((u2 - crest) ** 2) / 90),
        wide = 1.15 * Math.sqrt(load[j]) + 1.5,
        n = Math.max(1, Math.ceil(v / 1.6));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n,
          e = wide * (1 - Math.sqrt(1 - t)) * (0.75 + 0.5 * near) - back + 1.2 * noise(u / 5, seed + k);
        tmp.fill(0);
        const got = this.drop(j, v / n, k % 3 !== 0, tmp);
        this.splat(this.x + ca * u2 + dirx * e, this.y + sa * u2 + diry * e, tmp, 1, got);
      }
    }
  }
}
