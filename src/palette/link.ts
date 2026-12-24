// A palette in a few letters, for the end of an address: #3y1b.8w1g.1k is three yellow and one blue, eight white and one geranium lake, and black.
import type { Parts } from '../colour/recipe.ts';

const LETTERS = 'wyrvgbek'; // white, yellow, red lead, vermilion, geranium lake, blue, viridian (emerald), black
export const MOST = 7;
export const toLink = (palette: Parts[]): string => '#' + palette.map((p) => p.map((n, i) => (n ? n + LETTERS[i] : '')).join('')).join('.');

// null when it is not a palette. Never trusts what it gets: an address can come from anywhere
export function fromLink(hash: string): Parts[] | null {
  const all = hash.replace(/^#/, '').split('.');
  if (!all[0] || all.length > MOST) return null;
  const out: Parts[] = [];
  for (const one of all) {
    if (!/^(\d{1,3}[wyrvgbek]){1,8}$/.test(one)) return null;
    const p: Parts = Array.from(LETTERS, () => 0);
    for (const [, n, c] of one.matchAll(/(\d{1,3})([wyrvgbek])/g)) p[LETTERS.indexOf(c)] += +n;
    if (!p.some((n) => n > 0)) return null;
    out.push(p);
  }
  return out;
}
