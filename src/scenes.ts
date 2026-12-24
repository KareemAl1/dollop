// What a slab starts with: which stone, what is laid down on it, and what the knife does while nobody holds it.
import type { Engine } from './engine.ts';
import { elbow, type Auto } from './auto.ts';
import { boxes, strokes } from './paint/lay.ts';
import type { Look, Stone } from './paint/looks.ts';
import type { Spot } from './paint/optics.ts';
import type { Stroke } from './paint/word.ts';

export type Scene = {
  stone: Stone;
  lay: (e: Engine) => Stroke[];
  auto?: (e: Engine) => Auto | null;
  spot?: Spot; // how amounts become a colour, if not the way paint does it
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
