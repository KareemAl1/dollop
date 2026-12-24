// The same slab, seen the way a program mixes: every spot gets the average of two colours' numbers, as color-mix(in srgb) would work it out. Used only
// beside real paint, to show the difference.
import { decode, mul, SRGB_TO_XYZ, XYZ_TO_P3 } from '../colour/cie.ts';
import { colour } from '../colour/recipe.ts';
import { PAINTS, STONE, wide, type Spot } from './optics.ts';

const dot = (a: ArrayLike<number>, b: ArrayLike<number>, o = 0) => {
  let s = 0;
  for (let p = 0; p < PAINTS; p++) s += a[p] * b[o + p];
  return s;
};
// a and b: what the two paints are made of. How much of each lies in a spot is read back from its amounts
export function asLight(a: number[], b: number[]): Spot {
  const one = (m: number[]) => m.map((v) => v / m.reduce((x, y) => x + y, 0)),
    A = one(a),
    B = one(b),
    ca = colour(A).srgb,
    cb = colour(B).srgb,
    aa = dot(A, A),
    bb = dot(B, B),
    ab = dot(A, B),
    det = aa * bb - ab * ab || 1,
    out = new Float64Array(4);
  return (top, ti, ht, bed, bi, hb) => {
    const deep = ht > 0.8 ? 0 : 1,
      ta = dot(A, top, ti) + deep * dot(A, bed, bi),
      tb = dot(B, top, ti) + deep * dot(B, bed, bi),
      na = Math.max(0, (ta * bb - tb * ab) / det),
      nb = Math.max(0, (tb * aa - ta * ab) / det),
      f = na + nb > 1e-6 ? nb / (na + nb) : 0,
      show = Math.exp(-1.4 * (ht + hb)),
      lin = [0, 1, 2].map((c) => decode(ca[c] + (cb[c] - ca[c]) * f)),
      seen = wide ? mul(XYZ_TO_P3, mul(SRGB_TO_XYZ, lin)) : lin;
    for (let c = 0; c < 3; c++) out[c] = seen[c] * (1 - show) + STONE[4] * show * 0.6;
    out[3] = show;
    return out;
  };
}
