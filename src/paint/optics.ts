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
const out = new Float64Array(4);
// amounts: how much of each paint. x: thickness for one unit of amount, in tenths of a millimetre. Returns linear red, green, blue and how much of the
// stone's own pattern still shows
export function spot(top: Float32Array, ti: number, ht: number, bed: Float32Array, bi: number, hb: number, x: number): Float64Array {
  let r = 0,
    g = 0,
    b = 0,
    through = 1;
  for (let m = 0; m < M; m++) {
    let R = STONE[m];
    for (let l = 0; l < 2; l++) {
      const h = l ? ht : hb;
      if (h < 1e-4) continue;
      const a0 = l ? top : bed,
        o = l ? ti : bi;
      let k = 0,
        s = 0;
      for (let p = 0, q = m; p < 8; p++, q += M) {
        const v = a0[o + p];
        if (v > 0) ((k += v * kk[q]), (s += v * ss[q]));
      }
      const a = 1 + k / s,
        bb = Math.sqrt(a * a - 1),
        t = bb * s * x; // the thickness is already in the amounts
      if (t > 5) {
        R = 1 / (a + bb);
        if (m === 5) through = 0;
      } else if (t < 1e-4) {
        const sx = s * x;
        R = (R + sx * (1 - R * a)) / (1 + sx * (a - R));
        if (m === 5) through /= 1 + sx * a;
      } else {
        const e = Math.exp(-2 * t),
          c = (bb * (1 + e)) / (1 - e);
        R = (1 - R * (a - c)) / (a - R + c);
        if (m === 5) through *= (2 * bb * Math.exp(-t)) / (a * (1 - e) + bb * (1 + e));
      }
    }
    const v = ((1 - K1) * (1 - K2) * R) / (1 - K2 * R);
    r += toRGB[m] * v;
    g += toRGB[M + m] * v;
    b += toRGB[2 * M + m] * v;
  }
  out[0] = r;
  out[1] = g;
  out[2] = b;
  out[3] = through * through;
  return out;
}
export const byte = (v: number) => ENC[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
