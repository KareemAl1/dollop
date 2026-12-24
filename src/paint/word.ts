// The word, laid down with the same knife the visitor gets. Every letter is two or three pulls of a loaded blade.
import { Field, P } from './field.ts';
import { Knife, type Feed } from './knife.ts';
import { noise } from './noise.ts';

export type Mix = number[]; // parts of each paint, in the order of TUBES
export type Pt = [number, number];
export type Stroke = { path: Pt[]; half: number; gap: number; bands: Band[]; seed: number; turn?: number };
export type Band = [Mix, number]; // a mix, and how often it turns up

const norm = (m: Mix) => {
  const s = m.reduce((a, b) => a + b, 0);
  return m.map((v) => v / s);
};
// a loaded blade: a few mixes side by side, in broad bands and in hairlines, that wander while the blade is pulled. Where two of them touch they are
// already worked into each other a little, so blue beside yellow has a green seam
export function loaded(bands: Band[], lanes: number, length: number, seed: number): Feed {
  const mixes = bands.map((b) => norm(b[0])),
    n = bands.length,
    STEP = 5,
    rows = Math.ceil(length / STEP) + 24,
    amt = new Float32Array(rows * lanes * P),
    want = bands.map((b) => Math.log(b[1]) * 0.42),
    w = new Float64Array(n);
  for (let r = 0; r < rows; r++)
    for (let j = 0; j < lanes; j++) {
      const far = r * STEP,
        u = j + 5 * noise(j / 30, seed + far / 140) + 9 * noise(seed, far / 260),
        crisp = 7 + 5 * noise(j / 25 + 90, seed + far / 200);
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const s = seed + i * 17.3,
          v =
            0.95 * noise(u / 38 + s, s + far / 420) +
            0.75 * noise(u / 13 + s * 2, s + far / 300) +
            0.5 * noise(u / 4.6 + s * 3, s + far / 240) +
            0.34 * noise(u / 1.7 + s * 4, s + far / 200);
        sum += w[i] = Math.exp(crisp * (v + want[i]));
      }
      const o = (r * lanes + j) * P;
      for (let i = 0; i < n; i++) for (let p = 0; p < P; p++) amt[o + p] += (mixes[i][p] * w[i]) / sum;
    }
  return (lane, far, into) => {
    const r = Math.min(rows - 1, Math.max(0, Math.floor(far / STEP))),
      o = (r * lanes + lane) * P;
    for (let p = 0; p < P; p++) into[p] += amt[o + p];
  };
}

const line = (a: Pt, b: Pt): Pt[] => Array.from({ length: 13 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12]);
const round = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Pt[] => {
  const n = Math.max(6, Math.ceil(Math.abs(to - from) / 0.12));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });
};
// a letter in a box, as pulls of the knife. s: half the length of the blade
export function letter(c: string, x: number, y: number, w: number, h: number, s: number): Pt[][] {
  const l = x + s,
    r = x + w - s,
    t = y + s,
    b = y + h - s,
    P2 = Math.PI / 2;
  switch (c) {
    case 'D':
      return [
        [...line([l - s * 0.55, t - s * 0.02], [l + (r - l) * 0.35, t]), ...round(l + (r - l) * 0.35, (t + b) / 2, (r - l) * 0.65, (b - t) / 2, -P2, P2), ...line([l + (r - l) * 0.35, b], [l - s * 0.4, b + s * 0.02])],
        line([l, y], [l, y + h]),
      ];
    case 'O':
      return [round((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, -P2 - 0.75, 1.5 * Math.PI - 0.2)];
    case 'L':
      return [line([l - s * 0.6, b], [x + w, b]), line([l, y], [l, y + h - s * 0.55])];
    case 'P': {
      const m = y + h * 0.6 - s;
      return [
        [...line([l - s * 0.5, t], [l + (r - l) * 0.3, t]), ...round(l + (r - l) * 0.3, (t + m) / 2, (r - l) * 0.7, (m - t) / 2, -P2, P2), ...line([l + (r - l) * 0.3, m], [l - s * 0.2, m])],
        line([l, y], [l, y + h]),
      ];
    }
  }
  return [];
}

// pulls the knife along a path, a bit at a time, so that the word can also be laid down in sight
export class Pull {
  readonly knife: Knife;
  private pts: Pt[] = [];
  private len = 0;
  private at = 0;
  private s: Stroke;
  done = false;
  constructor(field: Field, s: Stroke) {
    this.s = s;
    this.knife = new Knife(field, s.half, s.seed);
    const k = this.knife;
    k.feedTo = 34 + s.gap * 9;
    k.gap = k.lean = s.gap;
    k.hold = 700;
    k.rough = 1.5;
    // even steps along the path
    const q = s.path;
    for (let i = 1; i < q.length; i++) this.len += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    k.feed = loaded(s.bands, k.lanes, this.len, s.seed);
    let d = 0,
      next = 0;
    for (let i = 1; i < q.length; i++) {
      const l = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
      while (next <= d + l) {
        const f = (next - d) / (l || 1);
        this.pts.push([q[i - 1][0] + (q[i][0] - q[i - 1][0]) * f, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * f]);
        next += 3;
      }
      d += l;
    }
    const p = this.pose(0);
    k.put(p[0], p[1], p[2]);
  }
  private pose(i: number): [number, number, number] {
    const p = this.pts,
      a = p[Math.max(0, i - 4)],
      b = p[Math.min(p.length - 1, i + 4)],
      s = this.s.seed,
      f = i / p.length,
      t = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 + (this.s.turn ?? 0) + 0.12 * noise(i / 30, s);
    return [p[i][0] + 2.5 * noise(i / 26, s + 4), p[i][1] + 2.5 * noise(i / 26, s + 8) + 0 * f, t];
  }
  // n cells further. True when the pull is over
  on(n: number): boolean {
    const k = this.knife,
      p = this.pts,
      end = Math.min(p.length - 1, this.at + Math.ceil(n / 3));
    for (; this.at < end; ) {
      const q = this.pose(++this.at),
        left = (p.length - 1 - this.at) * 3;
      // the hand leans in and lets up
      k.lean = this.s.gap * (1 + 0.16 * noise(this.at / 52, this.s.seed + 11));
      if (left < 60) k.feed = null; // the last stretch is pulled with what is on the blade
      k.move(q[0], q[1], q[2]);
    }
    if (this.at < p.length - 1) return false;
    const a = p[p.length - 4],
      b = p[p.length - 1],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    k.leave(1, 0, (b[0] - a[0]) / l, (b[1] - a[1]) / l);
    this.done = true;
    return true;
  }
}
