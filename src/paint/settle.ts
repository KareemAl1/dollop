// Stiff paint keeps its shape until a slope is too steep to stand. Then the upper paint slides down to the next cell, and only as much as it takes.
import { Field, P } from './field.ts';
const tmp = new Float32Array(P),
  THIN = 0.8;
export function settle(f: Field, x0: number, y0: number, x1: number, y1: number, steep = 3.2, rate = 0.22, keep: { x: number; y: number; dx: number; dy: number } | null = null): number {
  const { w, h, ht, hb } = f;
  x0 = Math.max(1, x0);
  y0 = Math.max(1, y0);
  x1 = Math.min(w - 2, x1);
  y1 = Math.min(h - 2, y1);
  let moved = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (keep && (x - keep.x) * keep.dx + (y - keep.y) * keep.dy > -3) continue; // not in front of the blade
      const i = y * w + x,
        a = ht[i] + hb[i];
      for (let k = 0; k < 2; k++) {
        const j = k ? i + w : i + 1,
          d = a - ht[j] - hb[j];
        if (d < steep && d > -steep) continue;
        const v = (Math.abs(d) - steep) * rate,
          from = d > 0 ? i : j,
          to = d > 0 ? j : i;
        // what slides is the skin first. But a skin that has slid thin stays on, and what is under it goes on under the skin of the next cell
        const skin = hb[from] > 0 ? Math.max(0, Math.min(v, ht[from] - THIN)) : v;
        let got = 0;
        if (skin > 0) {
          tmp.fill(0);
          got = f.take(from, skin, tmp, 0);
          f.lay(to, tmp, 0, 1, got);
        }
        if (v - skin > 1e-6) got += f.under(from, to, v - skin);
        f.mark(i, x, y);
        f.mark(j, k ? x : x + 1, k ? y + 1 : y);
        moved += got;
      }
    }
  return moved;
}
