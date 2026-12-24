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
  SPOTS = 600,
  DRY = 36, // with less than this on it a lane begins to skip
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
  private room: Float32Array; // how much of what is in the way a lane takes: the corners of the blade are round, so the brink of a cut is a slope
  private has: Float32Array; // what a lane and its neighbours carry on average
  private up: Float32Array; // the same, following slowly: the steel rides on it, and steel does not shiver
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
  dip = 0; // how much thinner the film gets when the blade runs dry, 0 to 1
  private nCells = 0;
  private sumH = 0;
  stiff = false; // a blade in a hand: one straight piece that finds its own height, and gets there over about its own length
  press = 0.4; // of the paint that stands higher than the film: how much holds the blade up. 0 cuts down to the film, 1 slides over the top
  private climb = 0; // how fast it goes up or down, in cells for each cell of the way
  skin = 1.15; // how thick the paint is that comes out on top: thin over fresh paint of its own, thick enough to hide what somebody else left there
  ragged = 0; // how unevenly it takes hold at the start, in cells
  round = 1; // how far it needs to come up to its full height there
  private late: Float32Array; // where each lane takes hold
  private open = 0; // by then all of them have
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
    const n = (this.lanes = Math.round(half * 2) + 1);
    this.half = (n - 1) / 2;
    this.late = new Float32Array(n + 1);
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
    this.has = new Float32Array(n);
    this.up = new Float32Array(n);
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
    this.climb = 0;
    this.fresh = true;
    this.turns++;
    let most = 0;
    for (let j = 0; j <= this.lanes; j++) {
      const s = this.seed + this.turns * 5.3,
        v = this.ragged * Math.max(0, 0.42 + 0.5 * noise(j / 31, s) + 0.34 * noise(j / 11, s + 3) + 0.16 * noise(j / 4.6, s + 5));
      this.late[j] = v;
      if (v > most) most = v;
    }
    this.open = this.ragged ? most + this.round * 3 : 0;
  }
  private turns = 0;
  // the blade comes down on what lies there. It rests on the paint and sinks in while it goes, so a pull has no wall where it begins
  rest(x: number, y: number, a: number) {
    this.put(x, y, a);
    const f = this.field,
      ca = Math.cos(a),
      sa = Math.sin(a),
      hs: number[] = [];
    for (let u = -this.half; u <= this.half; u += 3) {
      const h = x + ca * u < 0 || y + sa * u < 0 || x + ca * u > f.w - 1 || y + sa * u > f.h - 1 ? 0 : f.height(x + ca * u, y + sa * u);
      if (h > 0.6) hs.push(h);
    }
    hs.sort((p, q) => p - q);
    this.gap = hs.length ? hs[Math.floor(hs.length * 0.7)] + 0.2 : this.film();
    this.climb = 0;
  }
  // how thick the film is that it lays with what it has: a full blade floats a little, a blade that runs dry is pressed down to a skin
  private film() {
    const l = this.carried / this.lanes,
      f = Math.min(1, l / (this.lean * 55 + 1)),
      s = f * f * (3 - 2 * f);
    return this.lean * (1 - this.dip * (1 - s)) + Math.min(3.2, l * 0.0026) * Math.min(1, this.lean);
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
      if (!this.stiff) this.gap = this.lean;
    }
    this.far += way;
    if (way > 0.01) this.going = [dx / way, dy / way];
    if (this.stiff) {
      const film = this.film(),
        mean = this.nCells ? this.sumH / this.nCells : this.gap,
        goal = film + Math.max(0, mean - film) * this.press,
        k = (this.press ? 3.3 : 5) / Math.min(90, half),
        d = Math.min(way, 2);
      // it swings to its height like a weight on a soft spring, without overshooting: no kinks, so no hard edges in the light
      this.climb += ((goal - this.gap) * k * k - 2 * k * this.climb) * d;
      this.gap = Math.max(0.03, this.gap + this.climb * d);
    } else this.gap += (this.lean - this.gap) * Math.min(1, way * 0.08);
    this.nCells = this.sumH = 0;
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
      raise = (this.stiff ? 0.5 : 1.2) * Math.min(1, 0.06 + gap / 2.5); // the more it carries the higher it goes, unless it is held hard against the stone
    for (let j = 0; j < lanes; j++) {
      const e = gap + shiver + (r0[j] + (r1[j] - r0[j]) * f) * amp + raise * Math.min(1, this.up[j] / this.hold);
      e1[j] = e < 0.04 ? 0.04 : e;
    }
    e1[lanes] = e1[lanes - 1];
    const R = Math.min(9, lanes >> 2),
      slow = Math.min(1, way * 0.08);
    for (let j = -R, sum = 0; j < lanes; j++) {
      if (j + R < lanes) sum += load[j + R];
      if (j - R - 1 >= 0) sum -= load[j - R - 1];
      if (j < 0) continue;
      const l = sum / (Math.min(lanes - 1, j + R) - Math.max(0, j - R) + 1) / this.hold,
        q = Math.min(1, (Math.min(j, lanes - 1 - j) + 0.3) / 9);
      this.has[j] = l * this.hold;
      this.up[j] += (this.has[j] - this.up[j]) * (this.fresh ? 1 : slow);
      this.room[j] = (this.stiff ? 1 : l < 1 ? Math.max(0.04, 1 - l ** 12) : 0.04) * (this.stiff ? q * q * (3 - 2 * q) : 1);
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
        this.cell(cy * w + cx, cx, cy, u, t, f, dither, far - way * (1 - t));
      }
    }
    this.crumbs(x, y, ca, sa, mx, my, way);
    this.sideways();
    this.x = x;
    this.y = y;
    this.a = a;
    if (this.feed) this.fill(gap * 6 + 9); // the ridges take a lot
    if (this.wire && way > 0.01) this.beside(ax, ay, nx, ny, ca, sa, mx, my);
    if (this.feed) this.fill(gap * 6 + 9);
  }
  // the blade is charged, up to feedTo in every lane
  fill(most = 1e9) {
    const { load, feedTo, far, stop } = this;
    for (let j = 0; j < this.lanes; j++) {
      if (stop && far > stop[j]) continue;
      const e = Math.min(j, this.lanes - 1 - j) / 9; // the ends need more: the ridges come out of them
      for (let more = Math.min(feedTo * (1 + 1.5 * Math.exp(-e * e)) - load[j], most); more > 0.5; ) {
        const s = this.slot(j),
          d = Math.min(more, feedTo / 7);
        more -= d;
        this.feed!(j, far, this.amt, s * P, d);
        this.vol[s] += d;
        load[j] += d;
      }
    }
  }
  private cell(i: number, cx: number, cy: number, u: number, t: number, f: number, dither: number, here: number) {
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
    if (had > 0.02) this.nWet++;
    else if (load[j] < 2) this.nSteel++;
    const drag = this.shear * Math.min(1, 0.3 + gap) * (this.stiff ? Math.min(1, 0.15 + here / 26) : 1);
    // how high it will stand afterwards. A full blade cannot take any more: it rides up over what is there, and only the surface goes along
    let goal = had > gap ? had - (had - gap) * (this.room[k] + (this.room[Math.min(k + 1, this.lanes - 1)] - this.room[k]) * g) : gap;
    if (here < this.open) {
      // no two lanes take hold in the same place, and what they lay there comes up in a round nose with a little lip on it
      const q = (here - this.late[k] - (this.late[k + 1] - this.late[k]) * g) / this.round;
      if (q <= 0) return;
      if (had < goal) {
        const n = q < 1 ? Math.sqrt(1 - (1 - q) * (1 - q)) : 1,
          b = (q - 1.15) / 0.7;
        goal = had + (goal - had) * n + (goal - had) * Math.exp(-b * b) * 0.24 * (0.7 + noise(k / 17, this.seed + 83));
      }
    }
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
    const want = goal - now;
    if (want > 0.01 && (load[j] > 0.02 || this.has[k] > 1)) {
      // over a hollow a blade gives no more than its share of what there is on this part of it
      let give = had < gap ? Math.min(want, this.has[k] * 0.16) : want;
      // a blade that runs dry skips, and what it still gives comes in threads along the way
      if (had < gap && this.has[k] < DRY) {
        const n = 0.4 + 0.42 * noise(j / 2.6 + this.seed, this.far / 60) + 0.5 * noise(j / 9.5 + this.seed, this.far / 90) + 0.1 * noise(j * 0.9, this.far / 9),
          q = (this.has[k] / DRY - n * 0.95) * 2.4;
        give *= q <= 0 ? 0 : q > 1 ? 1 : q;
      }
      if (give > 0.004) {
        const under = give - this.skin;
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
        // a lane that has none left gets it from the ones beside it
        for (let q = 0; q < 6 && d < top - 0.02; q++) {
          const l = q & 1 ? k - (q >> 1) : k + 1 + (q >> 1);
          if (l >= 0 && l < this.lanes) d += this.drop(l, top - d, true, field.top, i * P);
        }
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
        j = Math.max(8, Math.min(lanes - 9, Math.floor((0.5 + 0.5 * noise(this.far / 200, this.seed + 71) + 0.35 * (a - 0.5)) * lanes))),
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
  private flow = [1, 1]; // how much of the ridge there is paint for. It changes slowly, so a ridge gets lower and never has holes
  private beside(ax: number, ay: number, nx: number, ny: number, ca: number, sa: number, mx: number, my: number) {
    const { field, lanes, load, half, seed, far, gap } = this,
      { w, h, ht, hb } = field;
    for (let e = 0; e < 2; e++) {
      const end = e ? lanes - 1 : 0,
        side = e ? 1 : -1;
      let has = 0;
      for (let k = 0; k < 9; k++) has += load[end - side * k] / 9;
      has = this.near[e] += (has - this.near[e]) * (has < this.near[e] ? 0.22 : 0.08);
      const least = 3 + gap * 0.8;
      if (has <= least) continue;
      const fade = Math.min(1, (has - least) / (least * 1.5)); // it thins out to a point when there is no more paint for it
      if (this.open && far < this.late[end] + 3.5) continue;
      const wave = 0.8 + 0.5 * noise(far / 37, seed + e * 50) + 0.2 * noise(far / 14, seed + e * 70),
        full = Math.min(1, has / 110),
        grown = this.open ? Math.min(1, Math.max(0, far - this.late[end] - 3) / (this.open + 8)) : 1,
        rise = grown * fade * this.wire * Math.max(0.1, wave) * (0.6 + Math.min(6, gap * 0.3)) * (0.35 + 0.65 * full) * (1 + Math.min(1.4, Math.max(0, has - 200) / 260)),
        foot = this.e1[end], // the ridge grows out of the flat, so it starts at the height the flat has there
        top = foot + rise,
        wide = (2.6 + top * 0.36 + Math.min(9, Math.max(0, has - 200) / 110) + 1.3 * noise(far / 23, seed + e * 90)) * (0.4 + 0.6 * grown) * (0.45 + 0.55 * fade),
        crest = wide * 0.38,
        x = this.x + ca * side * half,
        y = this.y + sa * side * half,
        reach = wide + 1,
        ex = x + ca * side * reach,
        ey = y + sa * side * reach,
        ix0 = Math.max(0, Math.floor(Math.min(x, ex) - 2.5)),
        ix1 = Math.min(w - 1, Math.ceil(Math.max(x, ex) + 2.5)),
        iy0 = Math.max(0, Math.floor(Math.min(y, ey) - 2.5)),
        iy1 = Math.min(h - 1, Math.ceil(Math.max(y, ey) + 2.5));
      // the cells that the line of the edge has just passed, beyond its end. First how much they need, then all of them get the same part of it
      let need = 0,
        n = 0;
      for (let cy = iy0; cy <= iy1; cy++)
        for (let cx = ix0; cx <= ix1; cx++) {
          const s = ((cx - x) * ca + (cy - y) * sa) * side,
            m = (cx - x) * mx + (cy - y) * my;
          if (s < -2.4 || s > wide || m > 0 || (cx - ax) * nx + (cy - ay) * ny <= 0 || n >= SPOTS) continue;
          const q = s < crest ? Math.max(0, (s + 2.4) / (crest + 2.4)) : (s - crest) / (wide - crest),
            up = s < crest ? q * q * (3 - 2 * q) : Math.sqrt(Math.max(0, 1 - q * q)),
            z = s < 0 ? -s : 0, // on the flat itself it stands on the height the edge has there
            f0 = z ? this.e1[end - side * (z | 0)] + (this.e1[end - side * ((z | 0) + 1)] - this.e1[end - side * (z | 0)]) * (z - (z | 0)) : foot,
            t = s < crest ? f0 + rise * up : top * up,
            i = cy * w + cx,
            stood = ht[i] + hb[i],
            // beside a cut in thick paint it is pushed up on the brink, on top of what stands there
            brink = stood > gap * 0.8 && s > -1 ? this.lip * rise * up : 0,
            v = Math.max(t - stood, brink);
          if (!this.stiff && stood > t + 0.5 && s < crest + 3) {
            // what stands in the way of the end of the blade is pushed along as well
            const j = end - side * Math.max(0, Math.min(6, wide - s)) | 0,
              z = this.slot(j),
              got = field.take(i, (stood - t) * Math.min(1, (crest + 3 - s) / 3), this.amt, z * P);
            this.vol[z] += got;
            load[j] += got;
            field.mark(i, cx, cy);
          }
          if (v < 0.03) continue;
          this.spotI[n] = i;
          this.spotV[n] = v;
          this.spotJ[n++] = end - side * Math.max(0, Math.min(6, wide - s));
          need += v;
        }
      if (!n) continue;
      let have = 0;
      for (let k = 0; k < 16; k++) have += Math.max(0, load[end - side * k] - gap * 1.6 - (this.stiff ? DRY : 0));
      const can = Math.min(1, (have * 0.7) / need);
      this.flow[e] += (can - this.flow[e]) * (can < this.flow[e] ? 0.25 : 0.05);
      for (let c = 0; c < n; c++) {
        const i = this.spotI[c],
          v = this.spotV[c] * this.flow[e];
        if (v < 0.02) continue;
        field.sink(i, 1);
        if (v > 1.1) hb[i] += this.scoop(this.spotJ[c] | 0, side, v - 1.1, false, field.bed, i * P);
        ht[i] += this.scoop(this.spotJ[c] | 0, side, Math.min(v, 1.1), true, field.top, i * P);
        field.cap(i);
        field.mark(i, i % w, (i / w) | 0);
      }
    }
  }
  private spotI = new Int32Array(SPOTS);
  private spotV = new Float32Array(SPOTS);
  private spotJ = new Float32Array(SPOTS);
  // v from lane j, and what that one lacks from the lanes further in
  private scoop(j: number, side: number, v: number, old: boolean, to: Float32Array, o: number): number {
    let got = 0;
    for (let k = 0; k < 16 && got < v - 1e-4; k++) {
      const l = j - side * k;
      if (l < 0 || l >= this.lanes) break;
      got += this.drop(l, Math.min(v - got, this.load[l] * 0.6), old, to, o);
    }
    return got;
  }

  // Letting go. What was on the blade stays behind: it hangs on to the edge, is drawn out where the edge leaves and stands there as a crest with peaks.
  leave(part: number, dirx: number, diry: number, peak = 1) {
    const { load, seed, lanes } = this,
      much = this.smooth(load, 6),
      wide = new Float32Array(lanes),
      ca = Math.cos(this.a),
      sa = Math.sin(this.a);
    const mean = this.carried / lanes;
    for (let j = 0; j < lanes; j++) {
      much[j] = Math.min(much[j], 1.3 * mean);
      const n = 0.62 * noise(j / 34, seed + 5) + 0.42 * noise(j / 15, seed + 7) + 0.16 * noise(j / 6.5, seed + 8);
      wide[j] = 1.5 * Math.sqrt(much[j] * part) * (1 - 0.42 * peak * n) + 2;
      much[j] = much[j] * part < 7 ? 0 : much[j] * part; // too little to come off the steel
      // it has to reach down to whatever lies there
      const free = Math.max(0, this.gap - this.field.height(this.x + ca * (j - this.half) + dirx * 7, this.y + sa * (j - this.half) + diry * 7));
      wide[j] = Math.min(wide[j], 2 + much[j] / (1.15 * free + 0.3 * this.gap + 1));
    }
    this.heap(much, wide, 9, dirx, diry, 0.6, peak);
  }
  // where a blade is pushed into thick paint, a little of it is shoved back the other way and stands there as a lip, never twice the same
  dent(dirx: number, diry: number) {
    const { field, lanes, half } = this,
      { w, h } = field,
      ca = Math.cos(this.a),
      sa = Math.sin(this.a),
      s = this.seed + this.turns * 3.7,
      much = new Float32Array(lanes),
      wide = new Float32Array(lanes),
      r = half + 16;
    this.clearPots();
    let any = 0;
    for (let cy = Math.max(1, Math.floor(this.y - r)); cy <= Math.min(h - 2, this.y + r); cy++)
      for (let cx = Math.max(1, Math.floor(this.x - r)); cx <= Math.min(w - 2, this.x + r); cx++) {
        const u = (cx - this.x) * ca + (cy - this.y) * sa + half,
          k = Math.max(0, Math.min(lanes - 1, u | 0)),
          m = (cx - this.x) * dirx + (cy - this.y) * diry - this.late[k] - (this.late[k + 1] - this.late[k]) * (u - k);
        if (u < 0 || u > lanes - 1 || m <= -1 || m > 11) continue;
        const i = cy * w + cx,
          up = field.ht[i] + field.hb[i],
          q = (m + 1) / 12,
          e = Math.min(1, Math.min(u + 1, lanes - u) / 12),
          v = Math.min(up * 0.3, 2.6 * Math.sin(Math.PI * q) * e * Math.max(0, 0.75 + 0.9 * noise(u / 23, s) + 0.5 * noise(u / 8, s + 9)));
        if (v < 0.02) continue;
        const j = (u + 0.5) | 0;
        this.potV[j] += field.take(i, v, this.pot, j * P);
        any += v;
        field.mark(i, cx, cy);
      }
    if (any < 5) return;
    much.set(this.smooth(this.potV, 4));
    for (let j = 0; j < lanes; j++) wide[j] = 6 + 3 * noise(j / 19, s + 20) + 1.5 * noise(j / 7, s + 22) - this.late[j];
    this.lay(much, wide, 1, -dirx, -diry, 0.45, 0.6, 0);
  }
  private pot = new Float32Array(0); // paint on its way from the blade to the slab, one pot for each lane, stirred
  private potV = new Float32Array(0);
  private clearPots() {
    if (this.potV.length !== this.lanes) {
      this.potV = new Float32Array(this.lanes);
      this.pot = new Float32Array(this.lanes * P);
    } else {
      this.potV.fill(0);
      this.pot.fill(0);
    }
  }
  private smooth(v: Float32Array, R: number, times = 2): Float32Array {
    const n = this.lanes;
    let a = Float32Array.from(v),
      b = new Float32Array(n);
    for (let t = 0; t < times; t++) {
      for (let j = -R, sum = 0; j < n; j++) {
        if (j + R < n) sum += a[j + R];
        if (j - R - 1 >= 0) sum -= a[j - R - 1];
        if (j >= 0) b[j] = Math.max(0, sum / (Math.min(n - 1, j + R) - Math.max(0, j - R) + 1));
      }
      [a, b] = [b, a];
    }
    return a;
  }
  // much of every lane comes off the blade and is laid in a heap
  private heap(much: Float32Array, wide: Float32Array, back: number, dx: number, dy: number, crest: number, peak: number) {
    this.clearPots();
    for (let j = 0; j < this.lanes; j++) this.potV[j] = this.drop(j, much[j], true, this.pot, j * P);
    this.lay(much, wide, back, dx, dy, crest, peak, this.gap);
  }
  // Lays what is in the pots, `much` for every lane, in a heap that begins `back` cells before the edge and ends `wide` cells beyond it, where the edge
  // goes off in direction (dx, dy). crest: where its top is. flat: up to what height the hollow behind the edge is filled first
  private lay(much: Float32Array, wide: Float32Array, back: number, dx: number, dy: number, crest: number, peak: number, flat: number) {
    const { field, lanes, half, pot, potV } = this,
      { w, h, ht, hb } = field,
      ca = Math.cos(this.a),
      sa = Math.sin(this.a),
      flip = -sa * dx + ca * dy < 0 ? -1 : 1,
      nx = -sa * flip,
      ny = ca * flip,
      sum = new Float32Array(lanes),
      fill = new Float32Array(lanes),
      off = new Float32Array(lanes), // the fold does not run along a ruler
      sway = flat ? Math.min(9, 2 + flat * 0.3) : 0;
    for (let j = 0; j < lanes; j++) off[j] = sway * (0.8 * noise(j / 29, this.seed + this.turns * 2.9) + 0.45 * noise(j / 11, this.seed + 12) - 0.25);
    let most = 0;
    for (let j = 0; j < lanes; j++) {
      wide[j] = Math.min(half * 0.5, Math.max(2.5, wide[j]));
      if (wide[j] > most) most = wide[j];
    }
    const bx = Math.abs(ca) * half + Math.abs(nx) * (most + 4) + back + 2,
      by = Math.abs(sa) * half + Math.abs(ny) * (most + 4) + back + 2,
      x0 = Math.max(0, Math.floor(this.x - bx)),
      x1 = Math.min(w - 1, Math.ceil(this.x + bx)),
      y0 = Math.max(0, Math.floor(this.y - by)),
      y1 = Math.min(h - 1, Math.ceil(this.y + by)),
      each = (cb: (i: number, u: number, s: number, base: number, cx: number, cy: number) => void) => {
        for (let cy = y0; cy <= y1; cy++)
          for (let cx = x0; cx <= x1; cx++) {
            const u = (cx - this.x) * ca + (cy - this.y) * sa + half,
              r = (cx - this.x) * nx + (cy - this.y) * ny;
            if (u < -0.5 || u >= lanes - 0.5 || r < -back - 14 || r > most + 14) continue;
            const k = Math.max(0, Math.min(lanes - 2, u | 0)),
              m = r - off[k] - (off[k + 1] - off[k]) * Math.max(0, u - k);
            if (m <= -back) continue;
            const
              wd = wide[k] + (wide[k + 1] - wide[k]) * Math.max(0, u - k),
              t = (m + back) / (wd + back);
            if (t >= 1) continue;
            const end = Math.min(1, Math.min(u + 1.5, lanes + 0.5 - u) / (wd * 0.5 + 2)), // round at both ends
              q = t / crest,
              s = (t < crest ? Math.pow(q * q * (3 - 2 * q), 1 + 0.35 * peak) : Math.sqrt(1 - ((t - crest) / (1 - crest)) ** 2)) * Math.sqrt(Math.max(0, end * (2 - end))),
              i = cy * w + cx,
              z = Math.max(0, r) / wd;
            cb(i, Math.max(0, Math.min(lanes - 1, u)), s, flat && r > -1 ? Math.max(0, flat * Math.sqrt(Math.max(0, 1 - z * z)) - ht[i] - hb[i]) : 0, cx, cy);
          }
      };
    each((_, u, s, base) => {
      const j = (u + 0.5) | 0;
      sum[j] += s;
      fill[j] += base;
    });
    // how many cells a lane covers changes from lane to lane with the angle of the blade: evened out, or the heap would have teeth
    const S = this.smooth(sum, 5),
      F = this.smooth(fill, 5),
      V = this.smooth(much, 3, 1),
      seed = this.seed + this.turns * 1.7;
    each((i, u, s, base, cx, cy) => {
      const j = (u + 0.5) | 0,
        v = V[j],
        tall = 1 + peak * (0.3 * noise(j / 21, seed + 44) + 0.2 * noise(j / 9, seed + 46)),
        d = (base * Math.min(1, v / (F[j] || 1)) + (v > F[j] ? ((v - F[j]) * s * tall) / (S[j] || 1) : 0)) * 0.97;
      if (d < 0.004) return;
      field.sink(i, 1);
      let left = d;
      const k = u | 0,
        g = u - k,
        skin = Math.min(d, 1.2);
      // both lanes a cell lies between give their part, and when they have run out the next ones do
      for (const [l, x] of [
        [k, (1 - g) * d],
        [Math.min(lanes - 1, k + 1), g * d],
      ]) left -= this.tap(l, x, skin / d, i);
      for (let q = 1; q < 14 && left > 0.01; q++) for (const l of [k - q, k + 1 + q]) if (l >= 0 && l < lanes) left -= this.tap(l, left, skin / d, i);
      field.cap(i);
      field.mark(i, cx, cy);
    });
    // what is left over stays on the steel
    for (let j = 0; j < lanes; j++) {
      if (potV[j] < 1e-6) continue;
      const q = this.slot(j);
      for (let p = 0; p < P; p++) this.amt[q * P + p] += pot[j * P + p];
      this.vol[q] += potV[j];
      this.load[j] += potV[j];
    }
  }
  // x out of pot l onto cell i: a part of it is skin, the rest lies under it
  private tap(l: number, x: number, skin: number, i: number): number {
    const { pot, potV, field } = this,
      v = potV[l],
      d = x < v ? x : v;
    if (d <= 1e-6) return 0;
    const f = d / v;
    for (let p = 0; p < P; p++) {
      const a = pot[l * P + p] * f;
      if (a === 0) continue;
      pot[l * P + p] -= a;
      field.top[i * P + p] += a * skin;
      field.bed[i * P + p] += a * (1 - skin);
    }
    potV[l] = v - d;
    field.ht[i] += d * skin;
    field.hb[i] += d * (1 - skin);
    return d;
  }
}
