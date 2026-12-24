// From tint to shade. The steps of one colour, mixed like paint with zinc white and bone black, and the same steps worked out like light. Both have the same
// lightness step by step, so what is left to see is what happens to the colour.
import { decode, deltaE, lab, mul, SRGB_TO_XYZ, type Lab, type RGB } from '../colour/cie.ts';
import { colour, type Colour, type Parts } from '../colour/recipe.ts';
import { BLACK, WHITE } from './names.ts';

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Step = (typeof STEPS)[number];
const LIGHT = [96, 92.5, 86, 77, 67, 57, 47.5, 38.5, 29.5, 20.5, 13];

export type Ladder = { at: number; paint: Colour[]; mixes: number[][]; light: { hex: string; srgb: RGB; lab: Lab }[] };
// which step a colour is by itself, and how light the others have to be around it
export function goals(L: number): { at: number; L: number[] } {
  let at = 0;
  LIGHT.forEach((v, i) => {
    if (Math.abs(v - L) < Math.abs(LIGHT[at] - L)) at = i;
  });
  const top = Math.max(LIGHT[0], Math.min(98, L)),
    low = Math.min(LIGHT[10], L);
  return {
    at,
    // the usual steps, bent so that they go through the colour itself
    L: LIGHT.map((v, i) => {
      if (i === at) return L;
      if (i < at) return L + ((v - LIGHT[at]) / (LIGHT[0] - LIGHT[at])) * (top - L);
      return L - ((LIGHT[at] - v) / (LIGHT[at] - LIGHT[10])) * (L - low);
    }),
  };
}
// the smallest t from 0 to 1 at which f(t) has come as far as goal. f only ever goes one way
function find(f: (t: number) => number, goal: number): number {
  let a = 0,
    b = 1;
  const up = f(1) > f(0);
  for (let i = 0; i < 26; i++) {
    const m = (a + b) / 2;
    if (f(m) < goal === up) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
const hex = (c: RGB) =>
  '#' +
  c
    .map((v) =>
      Math.round(255 * Math.max(0, Math.min(1, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const labOf = (c: RGB) => lab(mul(SRGB_TO_XYZ, c.map(decode)));
export const between = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB;

export function ladder(p: Parts): Ladder {
  const own = share(p),
    base = colour(own),
    { at, L } = goals(base.lab[0]),
    // t of the paint is white or black: 0 none, 1 nothing else
    mixed = (i: number, t: number) => own.map((v, k) => v * (1 - t) + (k === (i < at ? WHITE : BLACK) ? t : 0)),
    paint: Colour[] = [],
    mixes: number[][] = [],
    light: Ladder['light'] = [];
  for (let i = 0; i < STEPS.length; i++) {
    if (i === at) {
      paint.push(base);
      mixes.push(own);
      light.push({ hex: base.hex, srgb: base.srgb, lab: base.lab });
      continue;
    }
    const m = mixed(
        i,
        find((t) => colour(mixed(i, t)).lab[0], L[i]),
      ),
      end: RGB = i < at ? [1, 1, 1] : [0, 0, 0],
      c = between(
        base.srgb,
        end,
        find((t) => labOf(between(base.srgb, end, t))[0], L[i]),
      );
    paint.push(colour(m));
    mixes.push(m);
    light.push({ hex: hex(c), srgb: c, lab: labOf(c) });
  }
  return { at, paint, mixes, light };
}
const share = (p: Parts) => {
  const sum = p.reduce((a, b) => a + b, 0);
  return p.map((v) => v / sum);
};
// halfway between two colours: equal parts of paint, and the average of their numbers
export function halfway(a: Parts, b: Parts): { paint: Colour; light: { hex: string; lab: Lab } } {
  const other = share(b),
    c = between(colour(a).srgb, colour(b).srgb, 0.5);
  return { paint: colour(share(a).map((v, i) => v + other[i])), light: { hex: hex(c), lab: labOf(c) } };
}
// The colour with which this one shows best that paint is not light. A difference between two mixes that are nearly black counts for less, nobody sees it.
export function partner(all: { parts: Parts }[], at: number): number {
  let best = at,
    most = -1;
  all.forEach((p, i) => {
    if (i === at) return;
    const { paint, light } = halfway(all[at].parts, p.parts),
      seen = deltaE(paint.lab, light.lab) * Math.sqrt(paint.lab[0]);
    if (seen > most) {
      most = seen;
      best = i;
    }
  });
  return best;
}
