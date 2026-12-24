// How well two colours can be told apart, as the Web Content Accessibility Guidelines 2.2 measure it, and what that means in words.
import { decode, type RGB } from '../colour/cie.ts';
import { colour, type Parts } from '../colour/recipe.ts';

export const light = (c: RGB) => 0.2126 * decode(c[0]) + 0.7152 * decode(c[1]) + 0.0722 * decode(c[2]);
export function ratio(a: RGB, b: RGB): number {
  const x = light(a),
    y = light(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
// cut off, not rounded: 4.49 is not 4.5
export const shown = (r: number) => (Math.floor(r * 10) / 10).toFixed(1);
export type Verdict = { good: boolean; words: string };
// for words
export function verdict(r: number): Verdict {
  if (r >= 7) return { good: true, words: 'reads easily' };
  if (r >= 4.5) return { good: true, words: 'reads fine' };
  if (r >= 3) return { good: false, words: 'only for big type' };
  return { good: false, words: 'too close to read' };
}
// for the edge of a button or a line in a chart
export const edge = (r: number): Verdict => (r >= 3 ? { good: true, words: 'easy to find' } : { good: false, words: 'hard to find' });

// The nearest shade that passes: how much of one more paint it takes until the two are far enough apart. Counted in touches of a quarter of a part for every
// four parts of paint that are there, so a touch weighs the same in a big recipe and in a small one. null: this paint will never do it
export function touch(p: Parts, paint: number): Parts {
  const sum = p.reduce((a, b) => a + b, 0),
    by = Math.max(1, Math.round(sum / 8)),
    // a recipe too small for so little gets finer parts first
    k = sum < 6 ? Math.ceil(6 / sum) : 1,
    out = p.map((v) => v * k);
  out[paint] += by;
  return out;
}
export function touches(p: Parts, paint: number, against: RGB, goal: number, most = 14): { parts: Parts; n: number } | null {
  let now = p;
  for (let n = 1; n <= most; n++) {
    now = touch(now, paint);
    if (ratio(colour(now).srgb, against) >= goal) return { parts: now, n };
  }
  return null;
}
