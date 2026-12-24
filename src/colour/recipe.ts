// From an amount of each paint to a colour with a name you can type, and to parts you can count out.
import { K, S, TO_XYZ } from './table.ts';
import { skin } from './km.ts';
import { deltaE, encode, lab, mul, XYZ_TO_P3, XYZ_TO_SRGB, type Lab, type RGB } from './cie.ts';

export type Parts = number[]; // whole parts of each paint, in the order of TUBES
export type Colour = { hex: string; srgb: RGB; inside: boolean; p3: string; lab: Lab; xyz: RGB };

// How much of the light a thick layer sends back at each of 31 wavelengths, from 400 to 700 nm, without the shine
export function curve(mix: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let w = 0; w < 31; w++) {
    let k = 0,
      s = 1e-12;
    for (let p = 0; p < K.length; p++)
      if (mix[p]) {
        k += mix[p] * K[p][w];
        s += mix[p] * S[p][w];
      }
    const q = k / s;
    out.push(skin(1 / (1 + q + Math.sqrt(q * q + 2 * q))));
  }
  return out;
}
// and what the eye makes of that light
export function thick(mix: ArrayLike<number>): RGB {
  const out: RGB = [0, 0, 0];
  curve(mix).forEach((r, w) => {
    for (let c = 0; c < 3; c++) out[c] += TO_XYZ[c][w] * r;
  });
  return out;
}
const two = (v: number) => Math.round(255 * Math.max(0, Math.min(1, v))).toString(16).padStart(2, '0');
export function colour(mix: ArrayLike<number>): Colour {
  const xyz = thick(mix),
    lin = mul(XYZ_TO_SRGB, xyz),
    inside = lin.every((v) => v > -0.0005 && v < 1.0005),
    srgb = lin.map((v) => encode(Math.max(0, Math.min(1, v)))) as RGB,
    p3 = mul(XYZ_TO_P3, xyz).map((v) => encode(Math.max(0, Math.min(1, v))));
  return {
    hex: '#' + srgb.map(two).join(''),
    srgb,
    inside,
    p3: `color(display-p3 ${p3.map((v) => +v.toFixed(3)).join(' ')})`,
    lab: lab(xyz),
    xyz,
  };
}
// how many parts a recipe may have. Cobalt blue in white needs the long ones: one part in sixty is still sky blue
const SIZES = [...Array.from({ length: 24 }, (_, i) => i + 1), 28, 34, 42, 52, 64, 80, 100, 130, 170, 220, 300, 400];
// A recipe somebody can follow: the smallest whole parts that come close enough to the real mix. good: how far off they may be, in CIEDE2000, where 1 is
// about what a careful eye sees with the two side by side. The colour that is shown and copied is the colour of the recipe, so the two always agree
export function parts(mix: ArrayLike<number>, good = 2): Parts {
  const sum = Array.from(mix).reduce((a, b) => a + b, 0) || 1,
    share = Array.from(mix, (v) => v / sum),
    want = lab(thick(share));
  let best: Parts = share.map((v) => (v === Math.max(...share) ? 1 : 0)),
    off = Infinity;
  for (const n of SIZES) {
    // round to n parts, the largest remainders first
    const raw = share.map((v) => v * n),
      p = raw.map(Math.floor),
      order = raw.map((v, i) => [v - p[i], i]).sort((a, b) => b[0] - a[0]);
    for (let k = 0, left = n - p.reduce((a, b) => a + b, 0); k < left; k++) p[order[k][1]]++;
    const d = deltaE(want, lab(thick(p)));
    if (d < off - 1e-9) {
      off = d;
      best = p;
      if (d < good) break;
    }
  }
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a),
    g = best.reduce(gcd, 0) || 1;
  return best.map((v) => v / g);
}
