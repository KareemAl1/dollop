// The slab. Every cell holds how much of each paint lies on it, in two layers: the skin you see and the bed under it. Heights and amounts are both
// measured in cells, so a cell of height 10 holds ten cells' worth of paint. Colour is only worked out from the amounts, it is never stored or moved.
import { PAINTS, byte, spot, type Spot } from './optics.ts';

export const P = PAINTS;
export const SKIN = 3.4; // the thickest skin, in cells
export class Field {
  readonly w: number;
  readonly h: number;
  readonly top: Float32Array; // amounts in the skin, P numbers for each cell
  readonly bed: Float32Array;
  readonly ht: Float32Array; // how thick the skin is
  readonly hb: Float32Array;
  readonly rgba: Uint8Array; // the colour of each cell, and in the fourth number how much stone shows through
  readonly unit: number; // how many tenths of a millimetre a cell is
  twin: { spot: Spot; rgba: Uint8Array } | null = null; // the same paint in other colours, for a second picture beside the first
  private stale: Int32Array;
  private isStale: Uint8Array;
  private nStale = 0;
  // the part of the slab that has changed since the last picture
  x0 = 1e9;
  y0 = 1e9;
  x1 = -1;
  y1 = -1;
  constructor(w: number, h: number, unit: number) {
    this.w = w;
    this.h = h;
    this.unit = unit;
    const n = w * h;
    this.top = new Float32Array(n * P);
    this.bed = new Float32Array(n * P);
    this.ht = new Float32Array(n);
    this.hb = new Float32Array(n);
    this.rgba = new Uint8Array(n * 4);
    this.stale = new Int32Array(1 << 16);
    this.isStale = new Uint8Array(n);
    this.bare();
  }
  private bare() {
    const c = spot(this.top, 0, 0, this.bed, 0, 0, 1),
      px = new Uint8Array([byte(c[0]), byte(c[1]), byte(c[2]), 255]);
    new Uint32Array(this.rgba.buffer).fill(new Uint32Array(px.buffer)[0]);
  }
  double(how: Spot) {
    this.twin = { spot: how, rgba: this.rgba.slice() };
  }
  clear() {
    for (const a of [this.top, this.bed, this.ht, this.hb]) a.fill(0);
    this.bare();
    this.twin?.rgba.set(this.rgba);
    this.touchAll();
  }
  touchAll() {
    this.x0 = this.y0 = 0;
    this.x1 = this.w - 1;
    this.y1 = this.h - 1;
  }
  mark(i: number, x: number, y: number) {
    if (!this.isStale[i]) {
      this.isStale[i] = 1;
      if (this.nStale === this.stale.length) {
        const more = new Int32Array(this.stale.length * 2);
        more.set(this.stale);
        this.stale = more;
      }
      this.stale[this.nStale++] = i;
    }
    if (x < this.x0) this.x0 = x;
    if (x > this.x1) this.x1 = x;
    if (y < this.y0) this.y0 = y;
    if (y > this.y1) this.y1 = y;
  }
  // new colours for the cells that changed
  recolour() {
    const { top, bed, ht, hb, rgba, stale, isStale, unit, twin } = this;
    for (let k = 0; k < this.nStale; k++) {
      const i = stale[k],
        c = spot(top, i * P, ht[i], bed, i * P, hb[i], unit),
        o = i * 4;
      isStale[i] = 0;
      rgba[o] = byte(c[0]);
      rgba[o + 1] = byte(c[1]);
      rgba[o + 2] = byte(c[2]);
      rgba[o + 3] = 255 * c[3];
      if (!twin) continue;
      const d = twin.spot(top, i * P, ht[i], bed, i * P, hb[i], unit);
      twin.rgba[o] = byte(d[0]);
      twin.rgba[o + 1] = byte(d[1]);
      twin.rgba[o + 2] = byte(d[2]);
      twin.rgba[o + 3] = 255 * d[3];
    }
    this.nStale = 0;
  }
  clean() {
    this.x0 = this.y0 = 1e9;
    this.x1 = this.y1 = -1;
  }
  height(x: number, y: number) {
    const i = Math.max(0, Math.min(this.h - 1, Math.round(y))) * this.w + Math.max(0, Math.min(this.w - 1, Math.round(x)));
    return this.ht[i] + this.hb[i];
  }
  // takes the upper d off a cell and adds it to `into`
  take(i: number, d: number, into: Float32Array, o: number): number {
    const { top, bed, ht, hb } = this,
      q = i * P,
      t = ht[i];
    let got = 0;
    if (t > 0) {
      if (d >= t) {
        for (let p = 0; p < 8; p++) {
          into[o + p] += top[q + p];
          top[q + p] = 0;
        }
        got = t;
        ht[i] = 0;
      } else {
        const f = d / t;
        for (let p = 0; p < 8; p++) {
          const a = top[q + p];
          if (a === 0) continue;
          const v = a * f;
          top[q + p] = a - v;
          into[o + p] += v;
        }
        ht[i] = t - d;
        return d;
      }
    }
    const rest = d - got,
      b = hb[i];
    if (rest > 1e-6 && b > 0) {
      const f = rest >= b ? 1 : rest / b;
      for (let p = 0; p < 8; p++) {
        const a = bed[q + p];
        if (a === 0) continue;
        const v = a * f;
        bed[q + p] = a - v;
        into[o + p] += v;
      }
      got += f === 1 ? b : rest;
      hb[i] = f === 1 ? 0 : b - rest;
    }
    return got;
  }
  // lays paint on a cell: a new skin covers the old one, which sinks into the bed
  lay(i: number, from: Float32Array, o: number, f: number, d: number) {
    const { top, ht } = this,
      q = i * P;
    if (d > 0.45 && ht[i] > 0) this.sink(i, 1);
    for (let p = 0; p < P; p++) top[q + p] += from[o + p] * f;
    ht[i] += d;
    this.cap(i);
  }
  // moves d of the bed of one cell to another, without coming to light
  under(i: number, j: number, d: number): number {
    const { bed, hb } = this,
      b = hb[i],
      f = d >= b ? 1 : d / b;
    if (b <= 0) return 0;
    for (let p = 0; p < P; p++) {
      const a = bed[i * P + p];
      if (a === 0) continue;
      const v = a * f;
      bed[i * P + p] = a - v;
      bed[j * P + p] += v;
    }
    hb[i] = f === 1 ? 0 : b - d;
    hb[j] += b - hb[i];
    return f === 1 ? b : d;
  }
  // the skin gets no thicker than SKIN, the rest belongs to the bed
  cap(i: number) {
    if (this.ht[i] > SKIN) this.sink(i, 1 - SKIN / this.ht[i]);
  }
  sink(i: number, f: number) {
    const { top, bed, ht, hb } = this,
      q = i * P,
      t = ht[i];
    if (t === 0) return;
    for (let p = 0; p < 8; p++) {
      const a = top[q + p];
      if (a === 0) continue;
      const v = a * f;
      top[q + p] = f === 1 ? 0 : a - v;
      bed[q + p] += v;
    }
    hb[i] += t * f;
    ht[i] = f === 1 ? 0 : t - t * f;
  }
  // how much of each paint there is on the whole slab
  total(): Float64Array {
    const t = new Float64Array(P);
    for (let i = 0; i < this.top.length; i += P) for (let p = 0; p < P; p++) t[p] += this.top[i + p] + this.bed[i + p];
    return t;
  }
}
