// Where the letters stand on a slab of a given size, and the pulls that make them.
import { letter, type Band, type Stroke } from './word.ts';
export type Box = { x: number; y: number; w: number; h: number };
const WIDE: Record<string, number> = { L: 0.86, O: 1.08, I: 0.5, W: 1.42, T: 0.98, E: 0.9, S: 0.98, N: 1.08, ' ': 0.34 }; // against the other letters
// Everything in cells. room: what the interface needs along the lower edge. rows: the word, in as many lines as it takes
export function boxes(rows: string[], w: number, h: number, room: number, px: number): Box[] {
  const m = Math.max(17 * px, Math.min(w, h) * 0.034),
    gap = m * (rows.length > 1 ? 0.55 : 0.5),
    H = (h - room - m * 1.5 - gap * (rows.length - 1)) / rows.length,
    at: Box[] = [];
  rows.forEach((r, i) => {
    const share = [...r].map((c) => WIDE[c] ?? 1),
      sum = share.reduce((a, b) => a + b, 0),
      unit = (w - 2 * m - gap * (r.length - 1)) / sum;
    let x = m;
    for (const part of share) {
      at.push({ x, y: m + i * (H + gap), w: unit * part, h: H });
      x += unit * part + gap;
    }
  });
  return at;
}
// bands: what each letter is loaded with
export function strokes(rows: string[], at: Box[], bands: Band[][], px: number): Stroke[] {
  const out: Stroke[] = [],
    word = rows.join(''),
    // letters of one line get the same blade, whatever their width. Very narrow ones get a slim one, or their insides would close
    blade = (b: Box, c: string) => {
      const w = b.w / (WIDE[c] ?? 1);
      return Math.min(w * (w < 90 * px ? 0.16 : 0.2), b.h * 0.165);
    };
  let n = -1;
  [...word].forEach((c, i) => {
    if (c === ' ') return;
    n++;
    const b = at[i],
      s = blade(b, c);
    letter(c, b.x, b.y, b.w, b.h, s).forEach((q, k) => {
      out.push({
        path: q.path,
        end: q.end,
        half: s * (q.half ?? 1),
        gap: 13.5 * (q.gap ?? 1) * px,
        fat: q.fat,
        bands: bands[n % bands.length],
        seed: 11 + n * 7 + k * 3,
      });
    });
  });
  return out;
}
