// Paint out of a tube: a round string that lies down in rings, one on the other, for as long as the tube is pressed
import { Field, P, SKIN } from './field.ts';

// a slice of the string, r cells thick, lying at (x, y) on top of height z. Fills what is under it, and gives back how much paint that took
export function slice(f: Field, x: number, y: number, r: number, z: number, mix: ArrayLike<number>, tall = 0.95): number {
  const { w, h, ht, hb, top, bed } = f,
    x0 = Math.max(0, Math.ceil(x - r)),
    x1 = Math.min(w - 1, Math.floor(x + r)),
    y0 = Math.max(0, Math.ceil(y - r)),
    y1 = Math.min(h - 1, Math.floor(y + r));
  let got = 0;
  for (let cy = y0; cy <= y1; cy++)
    for (let cx = x0; cx <= x1; cx++) {
      const q = ((cx - x) ** 2 + (cy - y) ** 2) / (r * r);
      if (q >= 1) continue;
      const i = cy * w + cx,
        rim = Math.sqrt(1 - q),
        d = z * Math.min(1, rim * 2.2) + r * tall * rim - ht[i] - hb[i];
      if (d < 0.02) continue;
      const skin = Math.min(d, SKIN);
      f.sink(i, Math.min(1, d));
      for (let p = 0; p < P; p++) {
        top[i * P + p] += mix[p] * skin;
        bed[i * P + p] += mix[p] * (d - skin);
      }
      ht[i] += skin;
      hb[i] += d - skin;
      f.cap(i);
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
  private turn: number;
  private wide = 0; // how far from the middle the string is coming down
  private most = 1.5; // and how far it goes before it turns back, in strings
  private way = 1;
  private z = 0; // what it is lying on
  private owe = 0;
  private f: Field;
  constructor(f: Field, x: number, y: number, r: number, mix: ArrayLike<number>, turn = 0) {
    this.f = f;
    this.turn = turn;
    this.x = x;
    this.y = y;
    this.r = r;
    this.mix = mix;
    this.z = f.height(x, y);
  }
  private lay(x: number, y: number, r: number, s: number, ax: number, ay: number) {
    // how high the slab stands where the string is going next, not where it has just been
    const { f } = this,
      X = x + ax * r * 1.1,
      Y = y + ay * r * 1.1,
      up = (f.height(X, Y) * 2 + f.height(X - ay * r * 0.45, Y + ax * r * 0.45) + f.height(X + ay * r * 0.45, Y - ax * r * 0.45)) / 4;
    this.z += (up * 0.86 - this.z) * Math.min(1, s / (1.3 * r));
    return slice(f, x, y, r, this.z, this.mix);
  }
  // The nozzle goes to (x, y) while v more comes out. In one place the string winds round and round, out and back in, layer on layer, each one a
  // little wider than the last. Dragged along it lies down as a string, and dragged fast it is drawn out thin
  press(x: number, y: number, v: number) {
    const far = Math.hypot(x - this.x, y - this.y),
      r = this.r * Math.max(0.42, Math.min(1, Math.sqrt(v / (1.5 * this.r * this.r * Math.max(far, 0.01))))),
      s = r * 0.16,
      steps = Math.ceil(far / s),
      x0 = this.x,
      y0 = this.y;
    let left = v - this.owe;
    this.wide *= Math.exp(-far / (2.5 * r));
    if (far > r * 0.3) this.most = Math.max(1.5, this.most * Math.exp(-far / (6 * r)));
    for (let k = 1; k <= 400; k++) {
      if (k > steps && left <= 0) break;
      const t = steps ? Math.min(1, k / steps) : 1,
        on = far > 0.5 * r && k <= steps ? 0.25 : 1, // under way it hardly winds
        by = (s * on) / Math.max(this.wide, r * 0.55);
      this.turn += by;
      if (on === 1) this.wide += this.way * 1.55 * r * (by / 6.2832);
      if (this.wide > this.most * r) this.way = -1;
      else if (this.wide < 0.2 * r && this.way < 0) {
        this.way = 1;
        this.most += 0.8;
      }
      const c = Math.cos(this.turn),
        n = Math.sin(this.turn),
        go = on < 1 ? [(x - x0) / far, (y - y0) / far] : [-n, c],
        got = this.lay(x0 + (x - x0) * t + c * this.wide, y0 + (y - y0) * t + n * this.wide, r, s, go[0], go[1]);
      left -= got;
      this.out += got;
    }
    this.owe = -left;
    this.x = x;
    this.y = y;
  }
  // let go: the string runs in to the middle, thins out and breaks, and leaves a tip. t runs from 0 to 1
  private gone = 0;
  tip(t: number) {
    for (const from = this.gone; this.gone < t - 1e-6; ) {
      const u = (this.gone = Math.min(t, this.gone + Math.max(0.02, (t - from) / 6))),
        r = this.r * (1 - 0.8 * u ** 1.3),
        w = this.wide * Math.max(0, 1 - 1.5 * u);
      this.turn += (this.r * 0.2) / Math.max(w, this.r * 0.8);
      const x = this.x + Math.cos(this.turn) * w + this.r * 0.55 * u * u,
        y = this.y + Math.sin(this.turn) * w - this.r * 0.75 * u * u,
        up = this.f.height(x, y);
      this.z += (Math.min(up, this.z + r) - this.z) * 0.12;
      this.out += slice(this.f, x, y, r, u < 0.6 ? this.z : up - r * 0.55, this.mix, u < 0.6 ? 0.95 : 1.05);
    }
  }
}
