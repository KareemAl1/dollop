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
  lake = m({ g: 1 }),
  wine = m({ g: 7, w: 1 }),
  petal = m({ g: 1, w: 26 });
export type Stone = 'pale' | 'dark' | 'blue';
// a slab with its word. Each of them says one true thing about mixing paint, and says it in paint
// elbow: the letter in whose elbow the knife works by itself, and the two paints it folds there
export type Look = {
  line: string; // what is true about this one
  word: string[];
  tall: string[];
  stone: Stone;
  letters: Band[][];
  elbow?: [number, number, number];
};
const olive = m({ y: 4, k: 1 }),
  moss2 = m({ y: 1, k: 1 }),
  khaki = m({ y: 12, k: 1, w: 3 }),
  ash = m({ k: 1, w: 5 });
export const LOOKS: Look[] = [
  {
    // blue from one side, yellow from the other, and green where they meet
    line: 'Blue and yellow make green here. Drag the knife through the word, then tap a colour to keep it.',
    word: ['DOLLOP'],
    tall: ['DO', 'LL', 'OP'],
    stone: 'pale',
    elbow: [2, 1, 5],
    letters: [
      [
        [blue, 5],
        [cobalt, 3],
        [sky, 2],
        [white, 1.4],
        [ice, 1],
      ],
      [
        [blue, 4],
        [sky, 3],
        [cobalt, 2],
        [white, 2],
        [mint, 0.7],
        [yellow, 0.4],
      ],
      [
        [blue, 3],
        [moss, 2],
        [leaf, 3],
        [sky, 1],
        [yellow, 1.4],
        [white, 0.8],
      ],
      [
        [yellow, 3],
        [leaf, 3],
        [lime, 2.4],
        [blue, 1.2],
        [mint, 1],
        [white, 0.6],
      ],
      [
        [yellow, 5],
        [lime, 2.2],
        [butter, 1.6],
        [white, 1.2],
        [leaf, 0.7],
      ],
      [
        [yellow, 6],
        [butter, 2],
        [white, 1.4],
        [orange, 0.7],
        [lime, 0.5],
      ],
    ],
  },
  {
    // geranium lake is nearly black by itself. White from the right, and it turns pink on the way
    line: 'The dark paint on the left is a red. White brings it out: pull one through the other.',
    word: ['BLUSH'],
    tall: ['BLU', 'SH'],
    stone: 'dark',
    elbow: [1, 0, 4],
    letters: [
      [
        [lake, 6],
        [deep, 2],
        [wine, 2.4],
        [red, 1.6],
        [coral, 0.8],
      ],
      [
        [lake, 2.6],
        [wine, 2],
        [red, 2.4],
        [coral, 3],
        [rose, 0.8],
      ],
      [
        [coral, 5],
        [red, 1.6],
        [rose, 2.4],
        [orange, 1.6],
        [lake, 0.6],
      ],
      [
        [coral, 3.4],
        [rose, 4],
        [petal, 2],
        [orange, 1.2],
        [white, 1],
      ],
      [
        [rose, 4],
        [petal, 4],
        [white, 3],
        [coral, 1.8],
        [red, 0.5],
      ],
    ],
  },
  {
    // black from one side, yellow from the other. No green was squeezed out for this one either
    line: 'Black and yellow make olive. No green was squeezed onto this slab.',
    word: ['OLIVE'],
    tall: ['OL', 'IVE'],
    stone: 'blue',
    elbow: [1, 1, 7],
    letters: [
      [
        [black, 6],
        [ash, 1.2],
        [moss2, 1.6],
        [white, 1.1],
      ],
      [
        [moss2, 4],
        [black, 2.4],
        [olive, 2.4],
        [white, 0.7],
      ],
      [
        [olive, 5],
        [moss2, 2],
        [khaki, 1.6],
        [yellow, 0.8],
      ],
      [
        [khaki, 3],
        [olive, 3],
        [yellow, 3],
        [white, 0.7],
      ],
      [
        [yellow, 6],
        [butter, 2],
        [white, 1.8],
        [khaki, 1],
      ],
    ],
  },
];
