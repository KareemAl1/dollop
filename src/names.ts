import type { Parts } from './colour/recipe.ts';
// the paints as they are called on the slab, in the order of TUBES
export const NAMES = ['zinc white', 'chrome yellow', 'red lead', 'vermilion', 'geranium lake', 'cobalt blue', 'viridian', 'bone black'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const TITLES = NAMES.map(cap);
// "3 parts chrome yellow, 1 part cobalt blue", the most first
export function say(p: Parts): string {
  const has = p.map((n, i) => ({ n, i })).filter((v) => v.n > 0).sort((a, b) => b.n - a.n || a.i - b.i);
  if (has.length === 1) return `${TITLES[has[0].i]}, nothing else`;
  return has.map((v) => `${v.n} ${v.n === 1 ? 'part' : 'parts'} ${NAMES[v.i]}`).join(', ');
}
