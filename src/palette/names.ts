// Words for paints, recipes and colours.
import type { Parts } from '../colour/recipe.ts';
import type { Lab } from '../colour/cie.ts';

// the paints as they are called on the slab, in the order of TUBES
export const NAMES = ['zinc white', 'chrome yellow', 'red lead', 'vermilion', 'geranium lake', 'cobalt blue', 'viridian', 'bone black'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const TITLES = NAMES.map(cap);
export const WHITE = 0,
  BLACK = 7;

const inOrder = (p: Parts) => p.map((n, i) => ({ n, i })).filter((v) => v.n > 0).sort((a, b) => b.n - a.n || a.i - b.i);
// "3 parts chrome yellow, 1 part cobalt blue", the most first
export function say(p: Parts): string {
  const has = inOrder(p);
  if (has.length === 1) return `${TITLES[has[0].i]}, nothing else`;
  return has.map((v) => `${v.n} ${v.n === 1 ? 'part' : 'parts'} ${NAMES[v.i]}`).join(', ');
}

// A plain word for a colour, by how light it is, how strong, and which way round the colour circle it lies
type Rule = [to: number, names: { strong: string; light: string; dark: string; dull: string }];
const ROUND: Rule[] = [
  [22, { strong: 'rose', light: 'blush', dark: 'wine', dull: 'mauve' }],
  [48, { strong: 'red', light: 'coral', dark: 'brick', dull: 'clay' }],
  [70, { strong: 'orange', light: 'peach', dark: 'rust', dull: 'sand' }],
  [98, { strong: 'yellow', light: 'butter', dark: 'ochre', dull: 'straw' }],
  [112, { strong: 'lime', light: 'primrose', dark: 'olive', dull: 'khaki' }],
  [165, { strong: 'green', light: 'mint', dark: 'moss', dull: 'sage' }],
  [215, { strong: 'teal', light: 'aqua', dark: 'pine', dull: 'lichen' }],
  [262, { strong: 'azure', light: 'sky', dark: 'petrol', dull: 'slate' }],
  [300, { strong: 'blue', light: 'ice', dark: 'navy', dull: 'steel' }],
  [335, { strong: 'violet', light: 'lilac', dark: 'plum', dull: 'heather' }],
  [360, { strong: 'pink', light: 'petal', dark: 'berry', dull: 'dusk' }],
];
export function word([L, a, b]: Lab): string {
  const C = Math.hypot(a, b),
    h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (L < 22 && C < 22 && h > 205 && h < 310) return 'ink';
  if (L < 13 && C < 12) return 'black';
  if (L > 93 && C < 13) return 'chalk';
  if (C < 6) return L > 72 ? 'pearl' : L > 38 ? 'grey' : 'soot';
  const n = ROUND.find(([to]) => h < to)![1];
  if (C < 20) return L < 30 ? n.dark : n.dull;
  if (L > 70 && C < 50) return n.light;
  return L < 40 && C < 48 ? n.dark : n.strong;
}
// no two colours of a palette share a name: moss, moss-2, moss-3
export function unique(words: string[]): string[] {
  const seen = new Map<string, number>();
  return words.map((w) => {
    const n = (seen.get(w) ?? 0) + 1;
    seen.set(w, n);
    return n === 1 ? w : `${w}-${n}`;
  });
}
