// The wide scraper that cleans the slab: one straight edge from top to bottom that goes once from left to right and pushes everything along in front of it.
import { type Field, P } from './field.ts';
import { noise } from './noise.ts';

const BINS = 14,
  MOST = 5200; // what a lane carries before the oldest paint falls over the back
export class Sweep {
  readonly h: number;
  x = -1; // where the middle of the edge is, in cells
  readonly amt: Float32Array;
  readonly vol: Float32Array;
  readonly load: Float32Array;
  readonly first: Uint8Array;
  readonly last: Uint8Array;
  private f: Field;
  private at: Float32Array; // how far each lane has got
  private slope: number;
  constructor(f: Field, slope = 0.045) {
    this.f = f;
    const n = (this.h = f.h);
    this.slope = slope;
    this.amt = new Float32Array(n * BINS * P);
    this.vol = new Float32Array(n * BINS);
    this.load = new Float32Array(n);
    this.first = new Uint8Array(n);
    this.last = new Uint8Array(n);
    this.at = new Float32Array(n);
  }
  static readonly bins = BINS;
  edge(y: number) {
    return this.x - (y - this.h / 2) * this.slope;
  }
  get angle() {
    return Math.PI / 2 + Math.atan(this.slope);
  }
  to(x: number) {
    const { f, amt, vol, load, first, last, at } = this;
    this.x = x;
    for (let y = 0; y < this.h; y++) {
      const goal = Math.min(f.w, Math.ceil(this.edge(y))),
        // a scraper is never quite even: fine threads stay behind where it has a notch
        notch = Math.max(0, noise(y / 1.7, 5) - 0.5) * 0.5 + Math.max(0, noise(y / 23, 9) - 0.3) * 0.12;
      for (let cx = at[y]; cx < goal; cx++) {
        const i = y * f.w + cx,
          high = f.ht[i] + f.hb[i];
        if (high > 0) {
          let b = last[y];
          if (vol[y * BINS + b] > MOST / BINS / 1.6) {
            const n = (b + 1) % BINS;
            if (n === first[y]) this.lose(y);
            last[y] = b = n;
          }
          const q = y * BINS + b,
            got = f.take(i, high, amt, q * P);
          vol[q] += got;
          load[y] += got;
          f.mark(i, cx, y);
        }
        const leave = notch * (0.6 + 0.6 * noise(cx / 60, y / 3));
        if (leave > 0.02 && load[y] > 30) {
          const q = y * BINS + first[y],
            v = vol[q];
          if (v > 1) {
            const part = Math.min(0.5, leave / v);
            for (let p = 0; p < P; p++) {
              const a = amt[q * P + p] * part;
              if (a === 0) continue;
              amt[q * P + p] -= a;
              f.top[i * P + p] += a;
            }
            f.ht[i] += v * part;
            vol[q] -= v * part;
            load[y] -= v * part;
            f.mark(i, cx, y);
          } else if (first[y] !== last[y]) first[y] = (first[y] + 1) % BINS;
        }
      }
      if (goal > at[y]) at[y] = goal;
    }
  }
  private lose(y: number) {
    const q = y * BINS + this.first[y];
    this.load[y] -= this.vol[q];
    this.vol[q] = 0;
    this.amt.fill(0, q * P, q * P + P);
    this.first[y] = (this.first[y] + 1) % BINS;
  }
  get over() {
    return this.edge(this.h) > this.f.w && this.edge(0) > this.f.w;
  }
}
