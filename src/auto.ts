// The knife when nobody holds it. It moves the way a hand does, through the same doors: put down, pull, lift.
import type { Engine } from './engine.ts';
import { noise } from './paint/noise.ts';

type Pt = { x: number; y: number };
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export type Pull = { path: (t: number) => Pt; long: number; edge?: boolean };

export class Auto {
  shows = false;
  private e: Engine;
  private next: (n: number) => Pull | null; // the stroke that comes after n others, or nothing any more
  private after: (() => void) | null;
  private now: Pull | null;
  private t = 0;
  private n = 0;
  private pulling = false;
  // between two strokes, or done
  get free() {
    return !this.now || (!this.pulling && this.e.resting);
  }
  constructor(e: Engine, next: (n: number) => Pull | null, after: (() => void) | null = null) {
    this.e = e;
    this.next = next;
    this.after = after;
    this.now = next(0);
  }
  tick(dt: number) {
    const { e, now } = this;
    if (!now) {
      if (!e.resting) return;
      this.shows = false;
      this.after?.();
      this.after = null;
      return;
    }
    this.shows = true;
    this.t += dt;
    if (!this.pulling) {
      if (!e.resting) return;
      const p = now.path(0),
        q = now.path(0.06),
        l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      e.float(p.x, p.y, (q.x - p.x) / l, (q.y - p.y) / l, dt);
      if (this.t < (this.n ? 0.42 : 0.7)) return;
      this.t = 0;
      this.pulling = true;
      e.edge = !!now.edge;
      e.putDown(p.x, p.y);
      return;
    }
    const t = this.t / now.long,
      p = now.path(Math.min(1, smooth(t)));
    e.pullTo(p.x, p.y);
    if (t < 1) return;
    e.letGo();
    e.edge = false;
    this.pulling = false;
    this.t = 0;
    this.now = this.next(++this.n);
  }
}

// It folds two dabs into each other in the elbow of an L, as somebody would do it: spread them out, then bring them back in from one side after the
// other, never twice the same, for about a minute
export function elbow(e: Engine, letter: number, dabs: [number, number]): Auto {
  const b = e.at[letter],
    s = Math.min(b.w * 0.2, b.h * 0.165) * (e.rows.length > 1 ? 1 : 1),
    x0 = b.x + 2 * s + 8 * e.px,
    x1 = b.x + b.w,
    y1 = b.y + b.h - 2 * s,
    r = Math.min((x1 - x0) * 0.46, b.h * 0.2),
    c = { x: (x0 + x1) / 2 + 2 * e.px, y: y1 - r * 2.1 };
  e.small(Math.max(13, r * e.cell * 0.52));
  e.dab(dabs[0], c.x + r * 0.3, c.y - r * 0.55, r * 0.15, r ** 3 * 0.24);
  e.dab(dabs[1], c.x - r * 0.32, c.y + r * 0.42, r * 0.13, r ** 3 * 0.1, 2);
  return new Auto(e, (n) => {
    if (n >= 40) return null;
    const wob = noise(n * 3.7, 1.5),
      k = n % 5;
    if (k === 0) return { long: 1, path: (t) => ({ x: c.x + r * (0.25 * wob + 0.22 * Math.sin(t * 4 + n)), y: c.y + r * (-1.35 + 2.6 * t) }) };
    if (k === 4) return { long: 1.9, path: (t) => ({ x: c.x + r * 0.36 * Math.cos(n + t * 6.6), y: c.y + r * 0.5 * Math.sin(n + t * 6.6) }) };
    const a = [0, Math.PI / 2 + 0.5 * wob, -Math.PI / 2 + 0.5 * wob, wob > 0 ? 0.3 : Math.PI - 0.3][k];
    return {
      long: 0.7,
      edge: true,
      path: (t) => {
        const far = r * (k === 3 ? 1 : 1.55) * (1 - 1.12 * t);
        return { x: c.x + Math.cos(a) * far, y: c.y + Math.sin(a) * far };
      },
    };
  });
}
