// What the word is made of. Mixes are parts of: zinc white, chrome yellow, red lead, vermilion, geranium lake, cobalt blue, viridian, bone black.
import type { Band, Mix } from './word.ts';
const m = (o: { w?: number; y?: number; r?: number; v?: number; g?: number; b?: number; e?: number; k?: number }): Mix => [
  o.w ?? 0,
  o.y ?? 0,
  o.r ?? 0,
  o.v ?? 0,
  o.g ?? 0,
  o.b ?? 0,
  o.e ?? 0,
  o.k ?? 0,
];
const cobalt = m({ b: 1 }),
  blue = m({ b: 6, w: 1 }),
  sky = m({ b: 1, w: 3 }),
  ice = m({ b: 1, w: 14 }),
  white = m({ w: 1 }),
  yellow = m({ y: 1 }),
  butter = m({ y: 1, w: 3 }),
  leaf = m({ y: 5, b: 2 }),
  moss = m({ y: 2, b: 2 }),
  lime = m({ y: 12, b: 1, w: 2 }),
  mint = m({ y: 2, b: 1, w: 5 }),
  orange = m({ r: 1 }),
  coral = m({ g: 2, w: 3 }),
  rose = m({ g: 1, w: 8 }),
  red = m({ v: 1 }),
  black = m({ k: 1 }),
  deep = m({ g: 6, b: 1 }),
  lilac = m({ g: 1, b: 2, w: 10 });
export type Look = { name: string; stone: 'pale' | 'dark' | 'blue'; letters: Band[][] };
export const LOOKS: Look[] = [
  {
    // blue from one side, yellow from the other, and green where they meet
    name: 'Blue and yellow',
    stone: 'pale',
    letters: [
      [[blue, 5], [cobalt, 3], [sky, 2], [white, 1.4], [ice, 1]],
      [[blue, 4], [sky, 3], [cobalt, 2], [white, 2], [mint, 0.7], [yellow, 0.4]],
      [[blue, 3], [moss, 2], [leaf, 3], [sky, 1], [yellow, 1.4], [white, 0.8]],
      [[yellow, 3], [leaf, 3], [lime, 2.4], [blue, 1.2], [mint, 1], [white, 0.6]],
      [[yellow, 5], [lime, 2.2], [butter, 1.6], [white, 1.2], [leaf, 0.7]],
      [[yellow, 6], [butter, 2], [white, 1.4], [orange, 0.7], [lime, 0.5]],
    ],
  },
  {
    name: 'Coral on dark slate',
    stone: 'dark',
    letters: Array.from({ length: 6 }, () => [[coral, 5], [rose, 3], [white, 3], [orange, 2], [red, 1.4], [deep, 1], [lilac, 1]] as Band[]),
  },
  {
    name: 'White, black, one yellow',
    stone: 'blue',
    letters: Array.from({ length: 6 }, (_, i) => [[white, 7], [black, i === 4 ? 0.5 : 2.2], [ice, 2], [yellow, i === 4 ? 9 : 0.5], [butter, 1]] as Band[]),
  },
];
