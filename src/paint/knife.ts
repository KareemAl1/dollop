// The blade. Seen from the slab it is a straight edge held a little above the stone. What stands higher than the edge is taken onto the blade, what the
// blade carries is laid down behind it up to the height of the edge. That is all a knife does; ridges, streaks, bare stripes and peaks come out of it.
//
// The paint on the blade is kept lane by lane, one lane for every cell of the edge, and in every lane as a roll of up to eight parcels. The roll turns
// while it is pushed: what was just picked up goes under, what has been carried for longest comes out on top. So paint is folded, layer between layers,
// and only gets even by working it. Nothing is ever averaged with its neighbours for the sake of a smooth picture.
import { Field, P } from './field.ts';
import { noise } from './noise.ts';

const BINS = 8,
  COMB = 0.2, // how deep, in cells
  EVERY = 6; // the unevenness of the edge is worked out once in so many cells, and drawn straight in between
export type Feed = (lane: number, far: number, into: Float32Array, o: number, v: number) => void; // v of paint for this lane, for a knife that is being loaded

export class Knife {
  readonly field: Field;
  readonly lanes: number;
  readonly half: number;
  readonly amt: Float32Array;
  readonly vol: Float32Array;
  readonly load: Float32Array; // how much each lane carries
  readonly first: Uint8Array; // the oldest parcel
  readonly last: Uint8Array; // the newest one
  private e0: Float32Array; // the edge one step ago
  private e1: Float32Array; // and now
  private r0: Float32Array;
  private r1: Float32Array;
  private t0: Float32Array; // how much of what comes out on top is old
  private t1: Float32Array;
  private size: Float32Array; // how big the parcels of a lane are: no two lanes change over in the same place
  private room: Float32Array; // how much of what is in the way a lane can still take, evened out over the blade: it rides up as one piece
  private at0 = 0;
  private seed: number;
  private fresh = true;
  x = 0;
  y = 0;
  a = 0; // direction of the edge
  far = 0; // how far it has gone since it was put down, in cells
  gap = 6; // how high the edge is above the stone
  lean = 6; // how high the hand wants it to be. It gets there over the next cells, never in a jump
  hold = 900; // how much a lane can carry before it spills
  dip = 0; // how far it sinks where no paint holds it up. A hand presses down, so over bare stone the film gets thin
  private under = 1; // how much there was under it lately, 0 to 1
  private nUnder = 0;
  private nCells = 0;
  private sumH = 0;
  stiff = false; // a full blade rides up as one straight piece, and planes off whatever stands above it
  private ride = 0;
  shear = 0.7; // how much of the surface is dragged along where nothing is cut off
  old = 0.62; // how much of the new surface is what the blade has carried for longest. The rest is what it has only just picked up
  rough = 1; // how uneven the edge is
  lip = 0; // how much of that goes on top of thick paint
  wire = 1; // how high the ridge beside the blade stands
  feed: Feed | null = null;
  feedTo = 0;
  stop: Float32Array | null = null; // where each lane gets its last paint
  steel = 0; // for the ear: how much of the edge ran over bare stone in the last move, 0 to 1
  wet = 0; // and how much over paint
  going: [number, number] = [0, 1]; // the way it moved last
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
    this.e0 = new Float32Array(n + 1);
    this.e1 = new Float32Array(n + 1);
    this.r0 = new Float32Array(n + 1);
    this.r1 = new Float32Array(n + 1);
    this.t0 = new Float32Array(n + 1);
    this.t1 = new Float32Array(n + 1);
    this.size = new Float32Array(n);
    this.room = new Float32Array(n);
    this.seed = seed * 37.7;
    this.dice = (seed * 7919 + 13) % 2147483647 || 1;
    this.due = (seed * 613) % 1500;
    for (let j = 0; j < n; j++) this.size[j] = 0.75 + 1.1 * Math.abs(noise(j * 1.7, this.seed));
  }
  get carried() {
    let v = 0;
    for (let j = 0; j < this.lanes; j++) v += this.load[j];
    return v;
  }
  total(t: Float64Array = new Float64Array(P)) {
    for (let i = 0; i < this.amt.length; i += P) for (let p = 0; p < P; p++) t[p] += this.amt[i + p];
    return t;
  }
  put(x: number, y: number, a: number) {
    this.x = x;
    this.y = y;
    this.a = a;
    this.far = 0;
    this.ride = 0;
    this.under = 1;
    this.fresh = true;
  }
  // where the next v of lane j goes: into the newest parcel, or into a new one when that is full
  private slot(j: number): number {
    let b = this.last[j];
    if (this.vol[j * BINS + b] > Math.max(3, (this.load[j] / BINS) * 1.3) * this.size[j]) {
      const n = (b + 1) % BINS;
      if (n === this.first[j]) {
        // the roll is full: the two oldest parcels are pressed into one
        const m = (n + 1) % BINS,
          a = (j * BINS + n) * P,
          c = (j * BINS + m) * P,
          { amt, vol } = this;
        for (let p = 0; p < P; p++) {
          amt[c + p] += amt[a + p];
          amt[a + p] = 0;
        }
        vol[j * BINS + m] += vol[j * BINS + n];
        vol[j * BINS + n] = 0;
        this.first[j] = m;
      }
      this.last[j] = b = n;
    }
    return j * BINS + b;
  }
  // d of lane j, from the old end of the roll or from the new one, goes into `to` at o. Gives back how much it was
  drop(j: number, d: number, old: boolean, to: Float32Array, o: number): number {
    const { amt, vol, load } = this;
    let left = d < load[j] ? d : load[j],
      got = 0;
    while (left > 1e-7) {
      const b = old ? this.first[j] : this.last[j],
        q = j * BINS + b,
        v = vol[q],
        i = q * P;
      if (left < v) {
        const f = left / v;
        for (let p = 0; p < 8; p++) {
          const a = amt[i + p];
          if (a === 0) continue;
          const x = a * f;
          amt[i + p] = a - x;
          to[o + p] += x;
        }
        vol[q] = v - left;
        got += left;
        break;
      }
      for (let p = 0; p < 8; p++) {
        to[o + p] += amt[i + p];
        amt[i + p] = 0;
      }
      got += v;
      left -= v;
      vol[q] = 0;
      if (this.first[j] === this.last[j]) break;
      if (old) this.first[j] = (b + 1) % BINS;
      else this.last[j] = (b + BINS - 1) % BINS;
    }
    const l = load[j] - got;
    load[j] = l < 1e-6 ? 0 : l;
    return got;
  }
  // the oldest paint of a lane, for the skin. One parcel does not end where the next begins: they run into each other over the way
  private turned(j: number, d: number, to: Float32Array, o: number): number {
    const b = this.first[j];
    if (b === this.last[j]) return this.drop(j, d, true, to, o);
    const q = j * BINS,
      n = (b + 1) % BINS,
      v = this.vol[q + b],
      vn = this.vol[q + n],
      m = 1 - Math.min(1, (2 * v) / (v + vn + 1e-6));
    if (m < 0.03 || m > 0.88 || n === this.last[j]) return this.drop(j, d, true, to, o);
    const x = Math.min(d * m, vn * 0.5),
      i = (q + n) * P,
      f = x / vn;
    for (let p = 0; p < 8; p++) {
      const a = this.amt[i + p] * f;
      if (a === 0) continue;
      this.amt[i + p] -= a;
      to[o + p] += a;
    }
    this.vol[q + n] = vn - x;
    this.load[j] -= x;
    return x + this.drop(j, d - x, true, to, o);
  }
  private near = [0, 0]; // what the last lanes at each end carry, evened out a little over the way
  private hop = new Float32Array(P);
  private over(from: number, to: number, v: number) {
    const got0 = this.hop;
    got0.fill(0);
    const got = this.drop(from, v, false, got0, 0);
    if (got <= 0) return;
    const s = this.slot(to),
      o = s * P;
    for (let p = 0; p < P; p++) this.amt[o + p] += got0[p];
    this.vol[s] += got;
    this.load[to] += got;
  }
  private uneven(r: Float32Array, t: Float32Array, far: number) {
    const sd = this.seed,
      n = this.lanes,
      hand = 2.2 * noise(far / 170, sd + 21);
    for (let j = 0; j <= n; j++) {
      // the hand leans to one side, the steel bends, and here and there a crumb scores a line
      const wide = 0.95 * noise(j / 37, sd + far / 300) + 0.34 * noise(j / 12.3, sd + far / 210),
        // steel is never quite smooth: it combs the paint in fine lines, here more, there less
        comb = Math.max(0.12, 0.45 + 0.9 * noise(j / 19 + 40, sd + far / 230)),
        fine = 0.045 * noise(j / 2.4, sd + far / 260) + COMB * comb * (noise(j / 1.35, sd + far / 520) + 0.7 * noise(j / 3.1, sd + far / 380)),
        g = noise(j / 1.55 + sd * 3, far / 190 + 7),
        k = g > 0.8 ? (g - 0.8) * 3 : g < -0.8 ? (g + 0.8) * 4 : 0;
      const v = (j - this.half) / this.half;
      r[j] = hand * v + 1.1 * v * v + wide + fine + k;
      t[j] = this.old + 0.6 * noise(j / 9 + sd, far / 90) + 0.3 * noise(j / 2.3, far / 120 + sd);
    }
  }
  // the edge goes to a new place, in steps of one cell, so that every cell it passes is worked exactly once
  move(x: number, y: number, a: number) {
    let da = a - this.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const n = Math.max(1, Math.ceil(Math.hypot(x - this.x, y - this.y) + Math.abs(da) * this.half * 0.6)),
      x0 = this.x,
      y0 = this.y,
      a0 = this.a;
    this.nSteel = this.nWet = 0;
    for (let k = 1; k <= n; k++) this.step(x0 + ((x - x0) * k) / n, y0 + ((y - y0) * k) / n, a0 + (da * k) / n);
    this.steel = this.nSteel / (n * this.lanes);
    this.wet = this.nWet / (n * this.lanes);
  }
  private step(x: number, y: number, a: number) {
    const { field, half, lanes, load } = this,
      { w, h } = field,
      ax = this.x,
      ay = this.y,
      a0 = this.a,
      dx = x - ax,
      dy = y - ay,
      way = Math.hypot(dx, dy),
      ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(a0),
      sb = Math.sin(a0);
    // forwards is the side of the edge it moves to
    let nx = -sb,
      ny = cb,
      mx = -sa,
      my = ca;
    if (dx * mx + dy * my < 0) {
      nx = -nx;
      ny = -ny;
      mx = -mx;
      my = -my;
    }
    if (this.fresh) {
      this.uneven(this.r0, this.t0, 0);
      this.uneven(this.r1, this.t1, EVERY);
      this.at0 = 0;
      this.gap = this.lean;
    }
    this.far += way;
    if (way > 0.01) this.going = [dx / way, dy / way];
    if (this.dip && this.nCells) this.under += (this.nUnder / this.nCells - this.under) * Math.min(1, way * 0.045);
    if (this.stiff && this.nCells) {
      const full = Math.min(1, this.carried / (this.hold * lanes)),
        mean = this.sumH / this.nCells;
      this.ride += (Math.max(0, mean + 1 - this.lean) * full * full * (3 - 2 * full) - this.ride) * Math.min(1, way * 0.06);
    }
    this.nUnder = this.nCells = this.sumH = 0;
    this.gap += (this.lean * (1 - this.dip * (1 - this.under)) + this.ride - this.gap) * Math.min(1, way * 0.08);
    while (this.far > this.at0 + EVERY) {
      this.at0 += EVERY;
      [this.r0, this.r1] = [this.r1, this.r0];
      [this.t0, this.t1] = [this.t1, this.t0];
      this.uneven(this.r1, this.t1, this.at0 + EVERY);
    }
    [this.e0, this.e1] = [this.e1, this.e0];
    const { e0, e1, r0, r1 } = this,
      far = this.far,
      f = (far - this.at0) / EVERY,
      gap = this.gap,
      amp = this.rough * Math.min(1.25, 0.1 + gap * 0.09),
      shiver = Math.min(0.05, gap * 0.01) * noise(far / 7.5, this.seed + 9) + Math.min(0.5, gap * 0.05) * noise(far / 41, this.seed + 13),
      raise = 1.2 * Math.min(1, 0.06 + gap / 2.5); // the more it carries the higher it goes, unless it is held hard against the stone
    for (let j = 0; j < lanes; j++) {
      const e = gap + shiver + (r0[j] + (r1[j] - r0[j]) * f) * amp + raise * Math.min(1, load[j] / this.hold);
      e1[j] = e < 0.04 ? 0.04 : e;
    }
    e1[lanes] = e1[lanes - 1];
    const R = Math.min(9, lanes >> 2);
    for (let j = -R, sum = 0; j < lanes; j++) {
      if (j + R < lanes) sum += load[j + R];
      if (j - R - 1 >= 0) sum -= load[j - R - 1];
      if (j < 0) continue;
      const l = sum / (Math.min(lanes - 1, j + R) - Math.max(0, j - R) + 1) / this.hold;
      // the corners of the blade are round, so the brink of a cut is a slope and not a step
      this.room[j] = (this.stiff ? (l < 1.5 ? 1 : 0.5) : l < 1 ? Math.max(0.04, 1 - l ** 4) : 0.04) * Math.min(1, 0.06 + Math.min(j, lanes - 1 - j) / 4.5);
    }
    if (this.fresh) {
      e0.set(e1);
      this.fresh = false;
    }
    if (this.feed) this.fill(gap * 6 + 9);
    // the cells between the old edge and the new one
    const flat = Math.abs(ca) > Math.abs(sa),
      c0 = flat ? x - Math.abs(ca) * half : y - Math.abs(sa) * half,
      c1 = flat ? x + Math.abs(ca) * half : y + Math.abs(sa) * half,
      lim = flat ? w : h,
      lim2 = flat ? h : w,
      up = (flat ? ny : nx) > 0,
      ka = flat ? nx / ny : ny / nx,
      kb = flat ? mx / my : my / mx,
      pa = flat ? ax : ay,
      qa = flat ? ay : ax,
      pb = flat ? x : y,
      qb = flat ? y : x;
    for (let c = Math.max(0, Math.ceil(c0 - 1)), ce = Math.min(lim - 1, Math.floor(c1 + 1)); c <= ce; c++) {
      // where along the other axis the two edges cut this row
      const A = qa - (c - pa) * ka,
        B = qb - (c - pb) * kb;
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
      const dither = (c * 0.61803) % 1; // between two lanes every column makes up its own mind, or all of them would jump at once
      for (let d = d0; d <= d1; d++) {
        const cx = flat ? c : d,
          cy = flat ? d : c,
          t = B === A ? 1 : (d - A) / (B - A),
          u0 = (cx - ax) * cb + (cy - ay) * sb,
          u1 = (cx - x) * ca + (cy - y) * sa,
          u = u0 + (u1 - u0) * t + half;
        if (u < 0 || u > lanes - 1) continue;
        this.cell(cy * w + cx, cx, cy, u, t, f, dither);
      }
    }
    this.crumbs(x, y, ca, sa, mx, my, way);
    this.sideways();
    this.x = x;
    this.y = y;
    this.a = a;
    if (this.feed) this.fill(gap * 6 + 9); // the ridges take a lot
    if (this.wire && way > 0.01) this.beside(ax, ay, nx, ny, ca, sa, mx, my);
  }
  // the blade is charged, up to feedTo in every lane
  fill(most = 1e9) {
    const { load, feedTo, far, stop } = this;
    for (let j = 0; j < this.lanes; j++) {
      if (stop && far > stop[j]) continue;
      for (let more = Math.min(feedTo - load[j], most); more > 0.5; ) {
        const s = this.slot(j),
          d = Math.min(more, feedTo / 7);
        more -= d;
        this.feed!(j, far, this.amt, s * P, d);
        this.vol[s] += d;
        load[j] += d;
      }
    }
  }
  private cell(i: number, cx: number, cy: number, u: number, t: number, f: number, dither: number) {
    const { field, load, e0, e1, amt, vol } = this,
      { ht, hb } = field,
      k = u | 0,
      j = (u + dither) | 0,
      g = u - k,
      a = e0[k] + (e0[k + 1] - e0[k]) * g,
      b = e1[k] + (e1[k + 1] - e1[k]) * g,
      gap = a + (b - a) * t,
      had = ht[i] + hb[i];
    let now = had,
      changed = false;
    this.nCells++;
    this.sumH += had;
    this.nUnder += had < this.lean ? had / this.lean : 1;
    if (had > 0.02) this.nWet++;
    else if (load[j] < 2) this.nSteel++;
    const drag = this.shear * Math.min(1, 0.3 + gap);
    // how high it will stand afterwards. A full blade cannot take any more: it rides up over what is there, and only the surface goes along
    const goal = had > gap ? had - (had - gap) * (this.room[k] + (this.room[Math.min(k + 1, this.lanes - 1)] - this.room[k]) * g) : gap;
    if (had > gap - drag && had > 0.02) {
      const d = Math.min(had, had - goal + drag);
      if (d > 0.002) {
        const s = this.slot(j),
          got = field.take(i, d, amt, s * P);
        vol[s] += got;
        load[j] += got;
        now -= got;
        changed = true;
      }
    }
    const want = goal - now,
      carry = load[j];
    if (want > 0.01 && carry > 0.05) {
      let give = Math.min(want, carry * 0.42);
      // a blade that runs dry skips, and what it still gives comes in threads along the way
      if (carry < 12) {
        const n = 0.5 + 0.4 * noise(j / 2.3 + this.seed, this.far / 38) + 0.34 * noise(j / 7 + this.seed, this.far / 60) + 0.1 * noise(j * 0.9, this.far / 9),
          q = (carry / 12 - n * 0.95) * 5;
        give *= q <= 0 ? 0 : q > 1 ? 1 : q;
      }
      if (give > 0.004) {
        const under = give - 1.15;
        let d = 0;
        if (under > 0.05) {
          // the part that stays under: the paint that came onto the blade last
          field.sink(i, 1);
          d = this.drop(j, under, false, field.bed, i * P);
          hb[i] += d;
        }
        const top = give - (under > 0.05 ? under : 0);
        let late = this.t0[j] + (this.t1[j] - this.t0[j]) * f;
        late = late < 0.06 ? 0.06 : late > 0.94 ? 0.94 : late;
        if (top > 0.45 && ht[i] > 0) field.sink(i, 1);
        // the skin comes from both lanes it lies between, so no edge has steps in it
        d = 0;
        if (g < 0.96) d += this.turned(k, top * (1 - g) * late, field.top, i * P) + this.drop(k, top * (1 - g) * (1 - late), false, field.top, i * P);
        if (g > 0.04 && k < this.lanes - 1) d += this.turned(k + 1, top * g * late, field.top, i * P) + this.drop(k + 1, top * g * (1 - late), false, field.top, i * P);
        ht[i] += d;
        field.cap(i);
        changed = true;
      }
    }
    if (changed) field.mark(i, cx, cy);
  }
  // paint is never quite clean: now and then a crumb stands up in the flat, or an air bubble leaves a pit
  crumb = 1;
  private crumbs(x: number, y: number, ca: number, sa: number, mx: number, my: number, way: number) {
    const { field, lanes, load } = this,
      { w, h, ht, hb } = field;
    const wild = noise(this.far / 45, this.seed + 61);
    this.due += way * lanes * this.crumb * (0.12 + (wild > 0.35 ? 5 * (wild - 0.35) : 0));
    for (; this.due > 1500; this.due -= 1500) {
      this.dice = (this.dice * 48271) % 2147483647;
      const a = this.dice / 2147483647,
        b = (this.dice % 1013) / 1013,
        c = (this.dice % 397) / 397,
        j = Math.max(6, Math.min(lanes - 7, Math.floor((0.5 + 0.5 * noise(this.far / 200, this.seed + 71) + 0.35 * (a - 0.5)) * lanes))),
        u = j - this.half,
        rad = 1.1 + 1.5 * b * b * b,
        long = 1 + 2.2 * c,
        px = x + ca * u - mx * (rad * long + 3),
        py = y + sa * u - my * (rad * long + 3),
        tall = a * 7 - Math.floor(a * 7) < 0.4 ? -1.3 : 0.5 + 0.9 * b,
        r = Math.ceil(rad * long);
      if (load[j] < 20 || px < r + 2 || py < r + 2 || px > w - r - 3 || py > h - r - 3) continue;
      for (let cy = Math.floor(py - r); cy <= py + r + 1; cy++)
        for (let cx = Math.floor(px - r); cx <= px + r + 1; cx++) {
          const e = Math.hypot((cx - px) * ca + (cy - py) * sa, ((cx - px) * mx + (cy - py) * my) / long) / rad;
          if (e >= 1) continue;
          const i = cy * w + cx,
            v = tall * (1 - e * e);
          if (ht[i] + hb[i] < 3) continue;
          if (v < 0) {
            const s = this.slot(j),
              got = field.take(i, -v, this.amt, s * P);
            this.vol[s] += got;
            load[j] += got;
          } else {
            field.sink(i, 1);
            ht[i] += this.drop(j, v, true, field.top, i * P);
            field.cap(i);
          }
          field.mark(i, cx, cy);
        }
    }
  }
  private due = 0;
  private dice = 1;
  // a lane that carries far more than the next one leans over, and near the ends everything drifts outwards
  private sideways() {
    const { load, lanes } = this;
    for (let j = 0; j < lanes - 1; j++) {
      const d = load[j] - load[j + 1],
        slack = 26 + 0.06 * (load[j] + load[j + 1]);
      if (d > slack) this.over(j, j + 1, (d - slack) * 0.12);
      else if (d < -slack) this.over(j + 1, j, (-d - slack) * 0.12);
    }
    if (!this.wire) return;
    const reach = Math.min(16, lanes >> 3);
    for (let k = 1; k < reach; k++)
      for (let e = 0; e < 2; e++) {
        const j = e ? lanes - 1 - k : k,
          v = load[j];
        if (v > 45) this.over(j, e ? j + 1 : j - 1, v * (v > 400 ? 0.09 : 0.045) * (1 - k / reach));
      }
  }
  // What the ends cannot hold stands up beside the blade as a ridge: steep outside, falling off towards the flat
  private beside(ax: number, ay: number, nx: number, ny: number, ca: number, sa: number, mx: number, my: number) {
    const { field, lanes, load, half, seed, far, gap } = this,
      { w, h, ht, hb } = field;
    for (let e = 0; e < 2; e++) {
      const end = e ? lanes - 1 : 0,
        side = e ? 1 : -1;
      let has = 0;
      for (let k = 0; k < 9; k++) has += load[end - side * k] / 9;
      has = this.near[e] += (has - this.near[e]) * 0.12;
      if (has <= 3 + gap * 0.8) continue;
      const wave = 0.8 + 0.5 * noise(far / 37, seed + e * 50) + 0.25 * noise(far / 11, seed + e * 70),
        full = Math.min(1, has / 110),
        rise = this.wire * Math.max(0.1, wave) * (0.6 + Math.min(6, gap * 0.3)) * (0.35 + 0.65 * full) * (1 + Math.min(1.4, Math.max(0, has - 200) / 260)),
        foot = this.e1[end], // the ridge grows out of the flat, so it starts at the height the flat has there
        top = foot + rise,
        wide = 2.6 + top * 0.36 + Math.min(9, Math.max(0, has - 200) / 110) + 1.3 * noise(far / 23, seed + e * 90),
        crest = wide * 0.38,
        x = this.x + ca * side * half,
        y = this.y + sa * side * half,
        reach = wide + 1,
        ex = x + ca * side * reach,
        ey = y + sa * side * reach,
        ix0 = Math.max(0, Math.floor(Math.min(x, ex) - 2.5)),
        ix1 = Math.min(w - 1, Math.ceil(Math.max(x, ex) + 2.5)),
        iy0 = Math.max(0, Math.floor(Math.min(y, ey) - 2.5)),
        iy1 = Math.min(h - 1, Math.ceil(Math.max(y, ey) + 2.5)),
        x0 = ax, // the middle of the edge one step ago
        y0 = ay;
      // the cells that the line of the edge has just passed, beyond its end
      for (let cy = iy0; cy <= iy1; cy++)
        for (let cx = ix0; cx <= ix1; cx++) {
          const s = ((cx - x) * ca + (cy - y) * sa) * side,
            m = (cx - x) * mx + (cy - y) * my;
          if (s < -2.4 || s > wide || m > 0 || (cx - x0) * nx + (cy - y0) * ny <= 0) continue;
          const q = s < crest ? Math.max(0, (s + 2.4) / (crest + 2.4)) : (s - crest) / (wide - crest),
            t = s < crest ? foot + rise * q * q * (3 - 2 * q) : top * Math.sqrt(Math.max(0, 1 - q * q)),
            i = cy * w + cx,
            stood = ht[i] + hb[i],
            // beside a cut in thick paint it is pushed up on the brink, on top of what stands there
            brink = stood > gap * 0.8 && s > -1 ? this.lip * rise * (s < crest ? q * q * (3 - 2 * q) : Math.sqrt(Math.max(0, 1 - q * q))) : 0,
            v = Math.max(t - stood, brink);
          if (v < 0.03) continue;
          // the lanes next to the end give it, each its own part
          let left = v - 1.1,
            j = end - side * Math.max(0, Math.min(5, Math.floor(wide - s)));
          field.sink(i, 1);
          for (let k = 0; k < 6 && left > 0.02; k++) {
            const d = this.drop(j, Math.min(left, Math.max(0, load[j] - gap * 3.5) * 0.5), false, field.bed, i * P);
            hb[i] += d;
            left -= d;
            j = end - side * ((Math.abs(end - j) + 1) % 9);
          }
          ht[i] += this.drop(j, Math.min(v, 1.1), true, field.top, i * P);
          field.cap(i);
          field.mark(i, cx, cy);
        }
    }
  }
  // Paint pressed out behind the edge when a full blade is set down: v for every lane, as a roll `wide` cells across
  bead(v: number, wide: number, bx: number, by: number) {
    this.heap(-1, () => v, (j) => wide * (1 + 0.28 * noise(j / 17, this.seed + 31) + 0.12 * noise(j / 4, this.seed + 33)), bx, by, 0.5, 1);
  }
  // Letting go. What was on the blade stays behind: it hangs on to the edge, is drawn out where the edge leaves and stands there as a crest with peaks.
  leave(part: number, dirx: number, diry: number, peak = 1) {
    const { load, seed, lanes } = this,
      pull = (j: number) => {
        const n = noise(j / 19, seed + 5) + 0.5 * noise(j / 8.3, seed + 7) + 0.12 * noise(j / 3.7, seed + 8);
        let v = 0;
        for (let k = -4; k <= 4; k++) v += load[Math.max(0, Math.min(lanes - 1, j + k))] / 9;
        return 1.45 * Math.sqrt(v * part) * (1 - 0.34 * peak * n) + 2;
      };
    this.heap(1, (j) => load[j] * part, pull, dirx, diry, 0.62, peak);
  }
  // lays `much` of every lane in a heap `wide` across that begins at the edge and goes off in direction (dx, dy). crest: where its top is
  private heap(sign: number, much: (j: number) => number, wide: (j: number) => number, dx: number, dy: number, crest: number, peak: number) {
    const { field, lanes, half } = this,
      { w, h, ht, hb } = field,
      ca = Math.cos(this.a),
      sa = Math.sin(this.a),
      nx = -sa * dx + ca * dy < 0 ? sa : -sa,
      ny = -sa * dx + ca * dy < 0 ? -ca : ca,
      W = new Float32Array(lanes),
      sum = new Float32Array(lanes),
      vol = new Float32Array(lanes);
    let most = 0;
    for (let j = 0; j < lanes; j++) {
      W[j] = Math.min(half * 0.45, Math.max(2.5, wide(j)));
      most = Math.max(most, W[j]);
    }
    // the heap is one body: a lane that is empty gets some from the ones beside it
    for (let j = 0; j < lanes; j++) {
      let v = 0,
        n = 0;
      for (let k = Math.max(0, j - 5); k <= Math.min(lanes - 1, j + 5); k++) {
        v += much(k);
        n++;
      }
      vol[j] = v / n < 7 ? 0 : v / n; // too little to come off the steel
    }
    const bx = Math.abs(ca) * half + Math.abs(nx) * (most + 4) + 2,
      by = Math.abs(sa) * half + Math.abs(ny) * (most + 4) + 2,
      x0 = Math.max(0, Math.floor(this.x - bx)),
      x1 = Math.min(w - 1, Math.ceil(this.x + bx)),
      y0 = Math.max(0, Math.floor(this.y - by)),
      y1 = Math.min(h - 1, Math.ceil(this.y + by)),
      shape = (cx: number, cy: number, cb: (j: number, s: number, m: number) => void) => {
        const u = (cx - this.x) * ca + (cy - this.y) * sa + half,
          m = (cx - this.x) * nx + (cy - this.y) * ny;
        if (u < -0.5 || u >= lanes - 0.5) return;
        const j = (u + 0.5) | 0,
          k = Math.min(lanes - 2, u | 0),
          wd = W[k] + (W[k + 1] - W[k]) * (u - k),
          t = (m + 2.5) / (wd + 2.5);
        if (t <= 0 || t >= 1) return;
        const end = Math.min(1, Math.min(u + 1, lanes - u) / (wd * 0.4)), // round at both ends
          s = (t < crest ? Math.pow(t / crest, 1 + 0.7 * peak) : Math.sqrt(1 - ((t - crest) / (1 - crest)) ** 2)) * Math.sqrt(end);
        cb(j, s, Math.max(0, m) / wd);
      };
    const fill = new Float32Array(lanes),
      base = (i: number, m: number) => Math.max(0, this.gap * (m < 0 ? 1 : Math.sqrt(Math.max(0, 1 - m * m))) - ht[i] - hb[i]);
    for (let cy = y0; cy <= y1; cy++)
      for (let cx = x0; cx <= x1; cx++)
        shape(cx, cy, (j, s, m) => {
          sum[j] += s;
          fill[j] += base(cy * w + cx, m);
        });
    for (let cy = y0; cy <= y1; cy++)
      for (let cx = x0; cx <= x1; cx++)
        shape(cx, cy, (j, s, m) => {
          const i = cy * w + cx,
            v = vol[j],
            f = Math.min(1, v / (fill[j] || 1)),
            d = base(i, m) * f + (v > fill[j] ? ((v - fill[j]) * s) / (sum[j] || 1) : 0);
          if (d < 0.003) return;
          field.sink(i, 1);
          let left = d > 1.2 ? d - 1.1 : 0;
          for (let k = 0; k < 9 && left > 0.01; k++) {
            const l = j + (k & 1 ? (k + 1) >> 1 : -(k >> 1));
            if (l < 0 || l >= lanes) continue;
            const got = this.drop(l, left, true, field.bed, i * P);
            hb[i] += got;
            left -= got;
          }
          left = Math.min(d, 1.1);
          for (let k = 0; k < 9 && left > 0.01; k++) {
            const l = j + (k & 1 ? (k + 1) >> 1 : -(k >> 1));
            if (l < 0 || l >= lanes) continue;
            const got = this.drop(l, left, true, field.top, i * P);
            ht[i] += got;
            left -= got;
          }
          field.mark(i, cx, cy);
        });
    void sign;
  }
}
