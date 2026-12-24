// What a slab starts with: which stone, what is laid down on it, and what the knife does while nobody holds it.
import type { Engine } from './engine.ts';
import { Auto, elbow } from './auto.ts';
import { boxes, strokes } from './paint/lay.ts';
import type { Look, Stone } from './paint/looks.ts';
import type { Band, Mix, Stroke } from './paint/word.ts';
import { noise } from './paint/noise.ts';

export type Scene = {
  stone: Stone;
  lay: (e: Engine) => Stroke[];
  auto?: (e: Engine) => Auto | null;
};
// a word in letters as large as the slab allows, in one line or in the short lines meant for a tall slab
export const wordScene = (look: Look): Scene => ({
  stone: look.stone,
  lay: (e) => {
    const { w, h } = e.field,
      room = e.room * e.px;
    e.rows = h - room > w * 0.95 ? look.tall : look.word;
    e.at = boxes(e.rows, w, h, room, e.px);
    return strokes(e.rows, e.at, look.letters, e.px);
  },
  auto: (e) => (look.elbow ? elbow(e, look.elbow[0], [look.elbow[1], look.elbow[2]]) : null),
});

// One colour, spread out on a plate in a few broad pulls
export const plateScene = (mix: Mix): Scene => ({
  stone: 'pale',
  lay: (e) => {
    const { w, h } = e.field,
      free = h - e.room * e.px,
      m = Math.min(48 * e.px, free * 0.09),
      W = Math.min(w - 2 * m, free * 1.35),
      n = 4,
      half = (free - 2 * m) / (n * 1.66 + 0.34),
      x0 = (w - W) / 2,
      out: Stroke[] = [];
    for (let i = 0; i < n; i++) {
      // each one starts a little further in than the one above it, so no lip is laid across another
      const y = m + half + i * half * 1.66,
        from = x0 + e.px * (6 + 13 * i + 5 * noise(i * 2.3, 4)),
        to = x0 + W - e.px * (4 + 30 * Math.abs(noise(i * 3.1, 7)));
      out.push({
        path: [
          [from, y],
          [to, y - 3],
        ],
        half,
        gap: 15 * e.px,
        fat: 16,
        bands: [[mix, 1]],
        seed: 5 + i * 11,
      });
    }
    e.middle = { x: w / 2, y: m + (free - 2 * m) / 2 };
    return out;
  },
});
// the knife folds what has fallen into the middle into the rest, from one side and from the other
export function folding(e: Engine): Auto {
  const { x, y } = e.middle,
    r = Math.min(e.field.w * 0.3, y * 0.78),
    ways = [0.2, Math.PI - 0.5, Math.PI / 2 + 0.3, -0.35, -Math.PI / 2 - 0.2, Math.PI + 0.2];
  e.small(Math.max(16, y * e.cell * 0.24));
  return new Auto(e, (n) => {
    if (n >= ways.length) return null;
    const a = ways[n],
      off = r * 0.22 * noise(n * 4.1, 2),
      c = Math.cos(a),
      s = Math.sin(a);
    return {
      long: 0.5,
      path: (t) => ({
        x: x + c * r * (1.7 * t - 0.75) - s * (off + r * 0.16 * Math.sin(t * 3)),
        y: y + s * r * 0.8 * (1.7 * t - 0.75) + c * off,
      }),
    };
  });
}
// Two colours that meet in the middle, and a knife that pulls them through each other, this way and that
export const pairScene = (a: Mix, b: Mix): Scene => ({
  stone: 'pale',
  lay: (e) => {
    const { w, h } = e.field,
      half = h * 0.4,
      m = 14 * e.px,
      y = h / 2,
      one = { half, gap: 13 * e.px, fat: 12 };
    return [
      {
        ...one,
        path: [
          [m, y],
          [w * 0.52, y + 2],
        ],
        bands: [[a, 1]],
        seed: 3,
      },
      {
        ...one,
        path: [
          [w - m, y],
          [w * 0.46, y - 2],
        ],
        bands: [[b, 1]],
        seed: 17,
      },
    ];
  },
  auto: (e) => {
    const { w, h } = e.field,
      way: [number, number, number][] = [
        [0.36, 0.7, 0.36],
        [0.66, 0.3, 0.64],
        [0.4, 0.74, 0.58],
        [0.72, 0.4, 0.4],
      ];
    e.small(Math.min(h * 0.2, w * 0.11) * e.cell);
    return new Auto(e, (n) => {
      if (n >= way.length) return null;
      const [from, to, y] = way[n];
      return { long: 1.15, path: (t) => ({ x: w * (from + (to - from) * t), y: h * (y + 0.05 * Math.sin(t * 5 + n)) }) };
    });
  },
});
// The end of the page, in somebody's own colours. On dark stone, so a colour that is nearly black gets some white to be seen by
export function endScene(palette: { mix: Mix; dark: boolean }[]): Scene {
  const n = 8,
    one = (m: Mix) => m.map((v) => v / m.reduce((a, b) => a + b, 0)),
    add = (m: Mix, white: number) => one(m).map((v, i) => v + (i === 0 ? white : 0)),
    letters = Array.from({ length: n }, (_, i): Band[] => {
      const at = (i / (n - 1)) * (palette.length - 1),
        near = palette[Math.round(at)],
        next = palette[Math.min(palette.length - 1, Math.max(0, Math.round(at) + (at > Math.round(at) ? 1 : -1)))];
      return [
        [near.dark ? add(near.mix, 1.2) : one(near.mix), 5],
        [near.dark ? add(next.mix, 1) : one(next.mix), 1.6],
        [add(near.mix, 2.5), 2],
        [add(near.mix, 14), 1.1],
      ];
    });
  return wordScene({ line: '', word: ['WET PAINT'], tall: ['WET', 'PAINT'], stone: 'dark', letters });
}
