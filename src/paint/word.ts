// The word, laid down with the same knife the visitor gets. Every letter is two or three pulls of a loaded blade.
import { Field, P } from './field.ts';
import { Knife, type Feed } from './knife.ts';
import { noise } from './noise.ts';

export type Mix = number[]; // parts of each paint, in the order of TUBES
export type Pt = [number, number];
// end: with a lip where the full blade was lifted, or dry, where the blade ran out of paint
export type Stroke = {
  path: Pt[];
  half: number;
  gap: number;
  bands: Band[];
  seed: number;
  turn?: number;
  end?: 'lip' | 'dry';
  fat?: number;
};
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
  return (lane, far, into, at, v) => {
    const r = Math.min(rows - 1, Math.max(0, Math.floor(far / STEP))),
      o = (r * lanes + lane) * P;
    for (let p = 0; p < P; p++) into[at + p] += amt[o + p] * v;
  };
}

// A letter in a box, as pulls of the knife. s: half the length of the blade. Corners are round, so that the inner end of the blade never runs backwards
type Part = { path: Pt[]; end?: 'lip' | 'dry'; half?: number; gap?: number; fat?: number };
const arc = (cx: number, cy: number, r: number, from: number, to: number): Pt[] => {
  const n = Math.max(4, Math.ceil(Math.abs(to - from) / 0.1));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  });
};
export function letter(c: string, x: number, y: number, w: number, h: number, s: number): Part[] {
  const l = x + s,
    r = x + w - s,
    t = y + s,
    b = y + h - s,
    R = Math.min((r - l) / 2, (b - t) / 2),
    U = -Math.PI / 2;
  // up the right side or down it: a half ring that starts and ends on the left
  const bowl = (from: number, to: number, x0: number, x1: number): Pt[] => {
    const q = Math.min(r - l - s * 0.2, (to - from) / 2);
    return [[x0, from], [r - q, from], ...arc(r - q, from + q, q, U, 0), ...arc(r - q, to - q, q, 0, -U), [x1, to]];
  };
  const down = (px: number, half = 1, end?: 'dry'): Part => ({
      path: [
        [px, y],
        [px + s * 0.04, y + h],
      ],
      end,
      half,
    }),
    m = x + w / 2;
  switch (c) {
    case 'A': {
      const k = 0.86 * s;
      return [
        {
          path: [
            [m - k * 0.1, y],
            [x + k, y + h],
          ],
          half: 0.86,
          end: 'dry',
        },
        {
          path: [
            [m + k * 0.1, y],
            [x + w - k, y + h],
          ],
          half: 0.86,
          gap: 1.2,
          fat: 11,
        },
        {
          path: [
            [x + w * 0.2, y + h * 0.7],
            [x + w * 0.86, y + h * 0.69],
          ],
          half: 0.55,
          gap: 1.35,
          fat: 12,
        },
      ];
    }
    case 'B': {
      const k = h * 0.5 < 5.4 * s ? 0.72 : 0.9,
        q = s * k,
        mid = y + h * 0.485;
      return [
        {
          path: [
            [l, y],
            [l - s * 0.03, y + h],
          ],
        },
        { path: bowl(y + q, mid - q * 0.75, l - s * 0.7, l - s * 0.2), gap: 1.2, fat: 11, half: k },
        { path: bowl(mid + q * 0.35, y + h - q, l - s * 0.75, l - s * 0.4), gap: 1.35, fat: 11, half: k },
      ];
    }
    case 'E': {
      const k = 0.74,
        q = s * k;
      return [
        {
          path: [
            [l, y],
            [l + s * 0.03, y + h],
          ],
        },
        {
          path: [
            [l - s * 0.7, y + q],
            [x + w - s * 0.2, y + q * 1.04],
          ],
          half: k,
          gap: 1.25,
          fat: 20,
        },
        {
          path: [
            [l - s * 0.6, y + h * 0.5],
            [x + w - s * 0.7, y + h * 0.505],
          ],
          half: k,
          gap: 1.25,
          fat: 20,
        },
        {
          path: [
            [l - s * 0.75, y + h - q],
            [x + w - s * 0.1, y + h - q * 0.96],
          ],
          half: k,
          gap: 1.25,
          fat: 20,
        },
      ];
    }
    case 'H':
      return [
        down(l, 1, 'dry'),
        down(r, 1),
        {
          path: [
            [l - s * 0.6, y + h * 0.5],
            [r + s * 0.55, y + h * 0.495],
          ],
          half: 0.86,
          gap: 1.35,
          fat: 12,
        },
      ];
    case 'I':
      return [down(m)];
    case 'N': {
      const k = 0.84;
      return [
        down(x + s * k, k),
        {
          path: [
            [x + s * k * 0.9, y + s * 0.1],
            [x + w - s * k * 0.9, y + h - s * 0.1],
          ],
          half: k,
          gap: 1.2,
          fat: 11,
        },
        {
          path: [
            [x + w - s * k, y + h],
            [x + w - s * k * 0.96, y],
          ],
          half: k,
          gap: 1.35,
          fat: 14,
        },
      ];
    }
    case 'S': {
      // one pull that turns over
      const rx = (r - l) / 2,
        ry = (b - t) / 4,
        n = 40,
        path: Pt[] = [];
      for (let i = 0; i <= n; i++) {
        const v = -0.32 - ((1.5 * Math.PI - 0.32) * i) / n;
        path.push([m + rx * Math.cos(v), t + ry + ry * Math.sin(v)]);
      }
      for (let i = 1; i <= n; i++) {
        const v = -Math.PI / 2 + ((1.5 * Math.PI - 0.32) * i) / n;
        path.push([m + rx * Math.cos(v), b - ry + ry * Math.sin(v)]);
      }
      return [{ path }];
    }
    case 'T':
      return [
        {
          path: [
            [m, y + s * 0.5],
            [m + s * 0.03, y + h],
          ],
          end: 'dry',
        },
        {
          path: [
            [x, y + s],
            [x + w, y + s * 0.97],
          ],
          gap: 1.25,
          fat: 22,
        },
      ];
    case 'U':
      return [
        { path: [[l, y], [l, b - R], ...arc(l + R, b - R, R, Math.PI, Math.PI / 2), ...arc(r - R, b - R, R, Math.PI / 2, 0), [r, y]] },
      ];
    case 'V':
      return [
        {
          path: [
            [l, y],
            [m - s * 0.12, y + h],
          ],
        },
        {
          path: [
            [r, y],
            [m + s * 0.12, y + h],
          ],
          gap: 1.25,
          fat: 18,
        },
      ];
    case 'W': {
      const k = 0.7,
        q = s * k,
        a = x + q,
        e = x + w - q,
        f1 = a + (e - a) * 0.27,
        f2 = a + (e - a) * 0.73;
      return [
        {
          path: [
            [a, y],
            [f1, y + h],
          ],
          half: k,
        },
        {
          path: [
            [m, y + h * 0.1],
            [f1 + q * 0.2, y + h],
          ],
          half: k,
          gap: 1.2,
          fat: 14,
        },
        {
          path: [
            [m, y + h * 0.1],
            [f2, y + h],
          ],
          half: k,
          gap: 1.35,
        },
        {
          path: [
            [e, y],
            [f2 + q * 0.2, y + h],
          ],
          half: k,
          gap: 1.5,
          fat: 16,
        },
      ];
    }
    case 'D':
      return [
        { path: bowl(t, b, l - s * 0.35, l - s * 0.1) },
        {
          path: [
            [l + s * 0.02, y],
            [l - s * 0.02, y + h],
          ],
          end: 'dry',
        },
        {
          path: [
            [l - s * 0.05, y - s * 0.02],
            [l + s * 0.07, y + h * 0.46],
          ],
          half: 0.94,
          gap: 1.5,
          fat: 25,
        },
      ];
    case 'O': {
      const c = l + R;
      return [
        { path: [...arc(c, t + R, R, -Math.PI / 2 + 0.75, -Math.PI), ...arc(c, b - R, R, Math.PI, Math.PI / 2 - 0.55)] },
        { path: [...arc(c, t + R, R, -Math.PI / 2 - 0.62, 0), ...arc(c, b - R, R, 0, Math.PI / 2 + 0.35)], gap: 1.2, fat: 11 },
      ];
    }
    case 'L':
      return [
        {
          path: [
            [l, y],
            [l + s * 0.03, b + s * 0.75],
          ],
        },
        {
          path: [
            [l - s * 0.75, b - s * 0.03],
            [x + w - s * 0.25, b + s * 0.02],
          ],
          gap: 1.25,
          fat: 25,
        },
      ];
    case 'P':
      return [
        {
          path: [
            [l, y],
            [l - s * 0.03, y + h],
          ],
          end: 'dry',
        },
        {
          path: bowl(t, y + Math.max(h * 0.6, 4.5 * s) - s, l - s * 0.75, l - s * 0.35),
          gap: 1.25,
          fat: 11,
          half: h * 0.6 < 5.2 * s ? 0.8 : 1,
        },
      ];
  }
  return [];
}

// a blade in somebody's hand that is pulled through paint, and gets none from anywhere else
export function drawn(k: Knife) {
  k.hold = 1500;
  k.crumb = 0.5;
  k.shear = 2.8;
  k.skin = 2.8;
  k.dip = 0.9;
  k.old = 0.88; // what it runs into comes out much later, drawn out into streaks. With less of the old paint every letter it crosses shows through as a band
  k.lip = 0.9;
  k.stiff = true;
  k.ragged = 13;
  k.round = 2;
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
    k.gap = k.lean = s.gap;
    k.rough = 1.15;
    k.feedTo = 40 + s.gap * 6;
    k.hold = 700;
    // even steps along the path
    const q = s.path;
    for (let i = 1; i < q.length; i++) this.len += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    this.feed = loaded(s.bands, k.lanes, this.len, s.seed);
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
    k.ragged = s.gap * 0.9;
    k.round = s.gap * 0.62;
    k.put(p[0], p[1], p[2]);
    // some lanes of the blade run out of paint before others do
    const dry = s.end === 'dry';
    this.stop = Float32Array.from(
      { length: k.lanes },
      (_, j) =>
        this.len -
        (dry
          ? s.half * (0.9 + 0.7 * noise(j / 21, s.seed + 41) + 0.22 * noise(j / 6.1, s.seed + 43) + 0.12 * noise(j / 1.9, s.seed + 47))
          : 8),
    );
  }
  private stop!: Float32Array;
  private feed: Feed;
  private pose(i: number): [number, number, number] {
    const p = this.pts,
      a = p[Math.max(0, i - 4)],
      b = p[Math.min(p.length - 1, i + 4)],
      s = this.s.seed,
      t = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 + (this.s.turn ?? 0) + 0.12 * noise(i / 30, s);
    return [p[i][0] + this.s.half * 0.05 * noise(i / 34, s + 4), p[i][1] + this.s.half * 0.05 * noise(i / 34, s + 8), t];
  }
  // n cells further. True when the pull is over
  on(n: number): boolean {
    const k = this.knife,
      p = this.pts,
      s = this.s,
      dry = s.end === 'dry',
      go = (i: number): [number, number] => {
        const a = p[Math.max(0, i - 2)],
          b = p[Math.min(p.length - 1, i + 2)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      };
    if (this.at === 0) {
      k.feed = this.feed;
      k.fill();
    }
    const end = Math.min(p.length - 1, this.at + Math.ceil(n / 3));
    for (; this.at < end;) {
      const q = this.pose(++this.at),
        far = this.at * 3,
        left = (p.length - 1) * 3 - far;
      // the hand leans in and lets up, and the last bit is laid thicker
      k.lean = s.gap * (1 + 0.1 * noise(this.at / 52, s.seed + 11) + (dry ? 0 : 0.3 * Math.max(0, 1 - left / 90) ** 2));
      // a blade that runs dry is pressed harder, so the end is thin and lets the stone through
      if (dry && left < s.half * 2.4) k.lean *= Math.max(0.045, (left / (s.half * 2.4)) ** 1.6);
      if (left < s.half * 3) k.stop = this.stop;
      if (!dry && left < 60) k.feedTo = 40 + s.gap * (6 + ((s.fat ?? 11) - 6) * (1 - left / 60));
      k.move(q[0], q[1], q[2]);
    }
    if (this.at < p.length - 1) return false;
    const d = go(p.length - 1);
    k.leave(1, d[0], d[1], s.end === 'dry' ? 0.3 : 1.25);
    this.done = true;
    return true;
  }
}
