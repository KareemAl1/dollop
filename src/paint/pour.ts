// Paint out of a tube: a round string that lies down in rings, one on the other, for as long as the tube is pressed
import { Field, P, SKIN } from './field.ts';

// a slice of the string, r cells thick, laid down at (x, y): v of paint, made of `mix` (parts that add up to one)
export function slice(f: Field, x: number, y: number, r: number, v: number, mix: ArrayLike<number>): number {
  const { w, h, ht, hb, top, bed } = f,
    x0 = Math.max(0, Math.ceil(x - r)),
    x1 = Math.min(w - 1, Math.floor(x + r)),
    y0 = Math.max(0, Math.ceil(y - r)),
    y1 = Math.min(h - 1, Math.floor(y + r)),
    each = v / (2.0944 * r * r); // half a ball of this radius holds 2.0944 r r r
  let got = 0;
  for (let cy = y0; cy <= y1; cy++)
    for (let cx = x0; cx <= x1; cx++) {
      const q = ((cx - x) ** 2 + (cy - y) ** 2) / (r * r);
      if (q >= 1) continue;
      const d = each * Math.sqrt(1 - q),
        i = cy * w + cx,
        skin = Math.min(d, SKIN);
      f.sink(i, 1);
      for (let p = 0; p < P; p++) {
        top[i * P + p] += mix[p] * skin;
        bed[i * P + p] += mix[p] * (d - skin);
      }
      ht[i] += skin;
      hb[i] += d - skin;
      got += d;
      f.mark(i, cx, cy);
    }
  return got;
}
export class Tube {
  readonly mix: ArrayLike<number>;
  readonly r: number;
  x: number;
  y: number;
  out = 0; // how much has come out
  private turn = 0;
  private wind = 0;
  private laid = 0; // on this spot
  private f: Field;
  constructor(f: Field, x: number, y: number, r: number, mix: ArrayLike<number>) {
    this.f = f;
    this.x = x;
    this.y = y;
    this.r = r;
    this.mix = mix;
  }
  // the nozzle goes to (x, y) while v more comes out
  press(x: number, y: number, v: number) {
    const { r } = this,
      far = Math.hypot(x - this.x, y - this.y),
      one = 2.0944 * r * r * r * 0.17, // so much is one slice
      n = Math.max(1, Math.ceil(v / one), Math.ceil(far / (r * 0.4)));
    this.laid = Math.max(0, this.laid + v - far * r * r * 2.2);
    // the string winds outwards and comes back in, ring on ring, as far as the heap it lies on is wide
    const heap = Math.max(0, 0.95 * Math.cbrt(this.laid) - 0.95 * r);
    for (let k = 1; k <= n; k++) {
      this.wind += v / n / (r * r * r * 34);
      const wide = heap * (0.62 + 0.38 * Math.cos(this.wind * 6.2832));
      this.turn += v / n / (r * r * 1.9) / Math.max(r * 0.9, wide);
      const nx = this.x + ((x - this.x) * k) / n + Math.cos(this.turn) * wide,
        ny = this.y + ((y - this.y) * k) / n + Math.sin(this.turn) * wide;
      this.out += slice(this.f, nx, ny, r, v / n, this.mix);
    }
    this.x = x;
    this.y = y;
  }
  // let go: the string thins out and breaks, and leaves a tip
  tip(t: number) {
    const r = this.r * (0.9 - 0.68 * t);
    this.out += slice(this.f, this.x + this.r * 0.35 * t, this.y - this.r * 0.55 * t, r, 2.0944 * r * r * r * (0.5 + 0.5 * t), this.mix);
  }
}
