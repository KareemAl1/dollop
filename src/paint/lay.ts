// Where the letters stand on a slab of a given size, and the pulls that make them.
import { letter, type Stroke } from './word.ts';
import type { Look } from './looks.ts';
export type Box = { x: number; y: number; w: number; h: number };
// everything in cells. room: what the interface needs along the lower edge
export function boxes(w: number, h: number, room: number, px: number): { rows: string[]; at: Box[] } {
  const tall = h > w * 1.05,
    rows = tall ? ['DO', 'LL', 'OP'] : ['DOLLOP'],
    m = Math.max(17 * px, Math.min(w, h) * 0.034),
    gap = m * (tall ? 0.55 : 0.5),
    H = (h - room - m * 1.5 - gap * (rows.length - 1)) / rows.length,
    at: Box[] = [];
  rows.forEach((r, i) => {
    const total = w - 2 * m,
      share = [...r].map((c) => (c === 'L' ? 0.86 : c === 'O' ? 1.08 : 1)),
      sum = share.reduce((a, b) => a + b, 0),
      unit = (total - gap * (r.length - 1)) / sum;
    let x = m;
    [...r].forEach((_, j) => {
      at.push({ x, y: m + i * (H + gap), w: unit * share[j], h: H });
      x += unit * share[j] + gap;
    });
  });
  return { rows, at };
}
export function strokes(at: Box[], look: Look, px: number): Stroke[] {
  const out: Stroke[] = [];
  [...'DOLLOP'].forEach((c, i) => {
    const b = at[i],
      s = Math.min(b.w * 0.2, b.h * 0.165);
    letter(c, b.x, b.y, b.w, b.h, s).forEach((q, k) => {
      out.push({ path: q.path, end: q.end, half: s * (q.half ?? 1), gap: 13.5 * (q.gap ?? 1) * px, fat: q.fat, bands: look.letters[i], seed: 11 + i * 7 + k * 3 });
    });
  });
  return out;
}
