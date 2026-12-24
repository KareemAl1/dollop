// The colour of one spot of paint, fast: ten wavelengths instead of 31 (tools/fit.ts measures what that costs, 0.2 CIEDE2000 on average).
// A spot is a skin of paint over a bed of paint over the slab. Light goes through all three.
import { K, S, SHORT, SHORT_TO_XYZ, TUBES } from '../colour/table.ts';
import { K1, K2 } from '../colour/km.ts';
import { mul, encode, XYZ_TO_P3, XYZ_TO_SRGB } from '../colour/cie.ts';

export const PAINTS = TUBES.length;
const M = SHORT.length,
  kk = new Float64Array(PAINTS * M),
  ss = new Float64Array(PAINTS * M);
for (let p = 0; p < PAINTS; p++) for (let m = 0; m < M; m++) ((kk[p * M + m] = K[p][SHORT[m]]), (ss[p * M + m] = S[p][SHORT[m]]));

const toRGB = new Float64Array(3 * M),
  ENC = new Uint8Array(4097);
for (let i = 0; i <= 4096; i++) ENC[i] = Math.round(255 * encode(i / 4096));
export let wide = false; // is the picture made for a screen that can show Display P3?
export function setWide(on: boolean) {
  wide = on;
  const X = on ? XYZ_TO_P3 : XYZ_TO_SRGB;
  for (let m = 0; m < M; m++) mul(X, [SHORT_TO_XYZ[0][m], SHORT_TO_XYZ[1][m], SHORT_TO_XYZ[2][m]]).forEach((v, c) => (toRGB[c * M + m] = v));
}
setWide(false);

// what the bare stone sends back, seen from inside a layer of paint lying on it
export const STONE = new Float64Array(M).fill(0.7);
export function setStone(reflectance: number[]) {
  for (let m = 0; m < M; m++) {
    const w = (SHORT[m] / 30) * (reflectance.length - 1),
      i = Math.min(reflectance.length - 2, Math.floor(w)),
      r = reflectance[i] + (reflectance[i + 1] - reflectance[i]) * (w - i);
    STONE[m] = r / ((1 - K1) * (1 - K2) + K2 * r);
  }
}
// the colour of a spot from what lies there: skin, bed, and how thick a unit of amount is
export type Spot = (top: Float32Array, ti: number, ht: number, bed: Float32Array, bi: number, hb: number, x: number) => Float64Array;
const out = new Float64Array(4),
  aT = new Float64Array(M), // of the skin at each wavelength: a, b and how thick it is to the eye
  bT = new Float64Array(M),
  tT = new Float64Array(M),
  has = new Int32Array(PAINTS);
const DONE = 4.2; // a layer this thick to the eye hides what is under it: less than one part in four thousand comes back
// K and S of one layer. Returns true when nothing shows through it
function through(from: Float32Array, o: number, x: number, a: Float64Array, b: Float64Array, t: Float64Array): boolean {
  let n = 0,
    shut = true;
  for (let p = 0; p < PAINTS; p++) if (from[o + p] > 0) has[n++] = p;
  for (let m = 0; m < M; m++) {
    let k = 0,
      s = 1e-9;
    for (let i = 0; i < n; i++) {
      const p = has[i],
        v = from[o + p],
        q = p * M + m;
      k += v * kk[q];
      s += v * ss[q];
    }
    const A = 1 + k / s,
      B = Math.sqrt(A * A - 1),
      T = B * s * x; // the thickness is already in the amounts
    a[m] = A;
    b[m] = B;
    t[m] = T;
    if (T < DONE) shut = false;
  }
  return shut;
}
const aB = new Float64Array(M),
  bB = new Float64Array(M),
  tB = new Float64Array(M);
let clear = 1; // how much of the slab's own pattern still shows, one way
const over = (R: number, a: number, b: number, t: number, sx: number, mid: boolean) => {
  if (t >= DONE) {
    if (mid) clear = 0;
    return 1 / (a + b);
  }
  if (t < 1e-4) {
    if (mid) clear /= 1 + sx * a;
    return (R + sx * (1 - R * a)) / (1 + sx * (a - R));
  }
  const e = Math.exp(-2 * t),
    c = (b * (1 + e)) / (1 - e);
  if (mid) clear *= (2 * b * Math.exp(-t)) / (a * (1 - e) + b * (1 + e));
  return (1 - R * (a - c)) / (a - R + c);
};
// amounts: how much of each paint. x: thickness for one unit of amount, in tenths of a millimetre. Returns linear red, green, blue and how much of the
// stone's own pattern still shows
export const spot: Spot = (top, ti, ht, bed, bi, hb, x) => {
  let r = 0,
    g = 0,
    b = 0;
  const skin = ht > 1e-4,
    shut = skin && through(top, ti, x, aT, bT, tT),
    under = !shut && hb > 1e-4;
  if (under) through(bed, bi, x, aB, bB, tB);
  clear = 1;
  for (let m = 0; m < M; m++) {
    let R = STONE[m];
    if (under) R = over(R, aB[m], bB[m], tB[m], tB[m] / bB[m], m === 5);
    if (skin) R = over(R, aT[m], bT[m], tT[m], tT[m] / bT[m], m === 5);
    const v = ((1 - K1) * (1 - K2) * R) / (1 - K2 * R);
    r += toRGB[m] * v;
    g += toRGB[M + m] * v;
    b += toRGB[2 * M + m] * v;
  }
  out[0] = r;
  out[1] = g;
  out[2] = b;
  out[3] = clear * clear;
  return out;
};
export const byte = (v: number) => ENC[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
