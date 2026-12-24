// Which colour of a palette does what on a page. The chosen one goes on the button. The paper and the ink are taken from the palette when it has something
// light or dark enough, and otherwise mixed out of it, with zinc white and bone black.
import { colour, type Colour, type Parts } from '../colour/recipe.ts';
import { BLACK, WHITE } from './names.ts';
import { ratio } from './contrast.ts';

export type Role = { parts: Parts; colour: Colour; from: number; mixed: boolean }; // from: which colour of the palette it came from
export type Dress = { paper: Role; ink: Role; button: Role; label: Role; extra: Role[] };

const chroma = (c: Colour) => Math.hypot(c.lab[1], c.lab[2]);
// adds one paint until it is light, or dark, enough
function towards(p: Parts, paint: number, done: (c: Colour) => boolean): Parts {
  const sum = p.reduce((a, b) => a + b, 0),
    most = 400 * (sum - p[paint]); // nobody measures out one part in a thousand
  let more = 0;
  for (let n = 0; n < 60; n++) {
    const q = p.map((v, i) => v + (i === paint ? more : 0));
    if (done(colour(q)) || more >= most) return q;
    more = Math.min(most, Math.max(more + 1, Math.round(more * 1.25 + sum * 0.1)));
  }
  return p.map((_, i) => +(i === paint));
}
export function dress(palette: Parts[], chosen: number): Dress {
  const all: Role[] = palette.map((parts, from) => ({ parts, colour: colour(parts), from, mixed: false })),
    button = all[chosen],
    others = all.filter((r) => r !== button),
    byLight = [...others].sort((a, b) => b.colour.lab[0] - a.colour.lab[0]),
    own = byLight.find((r) => r.colour.lab[0] >= 88),
    base = own ?? byLight.find((r) => chroma(r.colour) > 12) ?? button,
    pale = own ? own.parts : towards(base.parts, WHITE, (c) => c.lab[0] >= 90 && chroma(c) < 14),
    paper: Role = own ?? { parts: pale, colour: colour(pale), from: base.from, mixed: true },
    dark = byLight.at(-1),
    fits = dark && ratio(dark.colour.srgb, paper.colour.srgb) >= 9 ? dark : null,
    root = dark ?? button,
    deep = fits ? fits.parts : towards(root.parts, BLACK, (c) => ratio(c.srgb, paper.colour.srgb) >= 12.5),
    ink: Role = fits ?? { parts: deep, colour: colour(deep), from: root.from, mixed: true };
  return {
    paper,
    ink,
    button,
    // dark words on anything but a dark button
    label: button.colour.lab[0] >= 46 ? ink : paper,
    extra: others.filter((r) => r !== paper && r !== ink),
  };
}
