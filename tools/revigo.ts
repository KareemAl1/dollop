// The measurements: oil paints made again after the ones Van Gogh used in 1888, spread 0.1 mm thick on black and white card and measured from 400 to
// 700 nm (Geldof, Proaño Gaibor, Ligterink, Hendriks and Kirchner, 2018; data CC0, github.com/fligt/revigo-spectra).
import { readFileSync } from 'node:fs';
import { layer, peel, skin } from '../src/colour/km.ts';
import { lab, type Lab } from '../src/colour/cie.ts';

export const WAVES = Array.from({ length: 31 }, (_, i) => 400 + 10 * i);
const file = (n: string) =>
  readFileSync(new URL(`../data/${n}`, import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/);
const cie = file('cie-1931-2deg-d65.txt')
    .slice(1)
    .map((l) => l.split('\t').map(Number)),
  white = cie.reduce((a, r) => a + r[2] * r[4], 0);
// how much one part of reflectance at each wavelength adds to X, Y and Z
export const XYZ_WEIGHTS = [1, 2, 3].map((c) => cie.map((r) => (r[c] * r[4]) / white));
export const xyz = (r: ArrayLike<number>) => XYZ_WEIGHTS.map((w) => w.reduce((a, v, i) => a + v * r[i], 0)) as Lab;

export type Swatch = { name: string; mix: Record<string, number>; over: number[]; ground: number[]; dark: boolean };
const spectra = new Map(
    file('revigo-aggregated-palette-spectral-data.txt')
      .slice(1)
      .map((l) => {
        const c = l.split('\t');
        return [c[0], c.slice(1).map((v) => +v / 100)] as const;
      }),
  ),
  ALIAS: Record<string, string> = { ZincWhiteLinseed: 'ZincWhite', ChromeYellowPoppyseed: 'ChromeYellow' };
export const swatches: Swatch[] = file('revigo-mixture-specifications.txt').flatMap((l) => {
  const [name, spec] = l.split('\t'),
    [names, parts] = spec.split('|').map((s) => s.split('-')),
    mix: Record<string, number> = {};
  let sum = 0;
  parts.forEach((v) => (sum += +v));
  parts.forEach((v, i) => +v && (mix[ALIAS[names[i]] ?? names[i]] = +v / sum));
  // The authors found that the swatch weighed as 51 % ultramarine behaves like 39 %
  if (name === '11C') ((mix.UltramarineBlue = 0.39), (mix.ZincWhite = 0.61));
  return ['b', 'w'].flatMap((g) => {
    const over = spectra.get(`${name}_o${g}`),
      ground = spectra.get(`${name}_${g}`);
    return over && ground ? [{ name, mix, over, ground, dark: g === 'b' }] : [];
  });
});

export type Paint = { K: number[]; S: number[] };
export const predict = (paints: Record<string, Paint>, s: Swatch, thick = 1) =>
  WAVES.map((_, w) => {
    let K = 0,
      S = 0;
    for (const n in s.mix) ((K += s.mix[n] * paints[n].K[w]), (S += s.mix[n] * paints[n].S[w]));
    return skin(layer(K, S, thick, peel(s.ground[w])), 1);
  });
export const labOf = (r: ArrayLike<number>) => lab(xyz(r));

// K and S for every paint in the list at once, one wavelength after the other: the numbers for which the formula comes closest to all measurements
// (Levenberg and Marquardt, on logarithms, so nothing can go below zero)
export function fit(list: Swatch[], known: Record<string, Paint> = {}): Record<string, Paint> {
  const names = [...new Set(list.flatMap((s) => Object.keys(s.mix)))].filter((n) => !known[n]),
    n = names.length * 2,
    out: Record<string, Paint> = { ...known };
  for (const p of names) out[p] = { K: [], S: [] };
  let start = new Float64Array(n).map((_, i) => (i % 2 ? Math.log(0.5) : Math.log(0.3)));
  for (let w = 0; w < WAVES.length; w++) {
    const p = Float64Array.from(start),
      model = (q: Float64Array, s: Swatch) => {
        let K = 0,
          S = 0;
        for (const m in s.mix) {
          const i = names.indexOf(m);
          K += s.mix[m] * (i < 0 ? known[m].K[w] : Math.exp(q[2 * i]));
          S += s.mix[m] * (i < 0 ? known[m].S[w] : Math.exp(q[2 * i + 1]));
        }
        return Math.sqrt(skin(layer(K, S, 1, peel(s.ground[w])), 1)); // the root, because the eye minds a small error in a dark colour more
      },
      cost = (q: Float64Array) => {
        let c = 0;
        for (const s of list) c += (model(q, s) - Math.sqrt(s.over[w])) ** 2;
        for (let i = 0; i < n; i++) c += 2e-6 * (q[i] - start[i]) ** 2; // neighbours in the spectrum are alike, where the data cannot tell
        return c;
      };
    let damp = 1e-3,
      c = cost(p);
    for (let it = 0; it < 80; it++) {
      const A = Array.from({ length: n }, () => new Float64Array(n + 1));
      for (const s of list) {
        const m0 = model(p, s),
          r = Math.sqrt(s.over[w]) - m0,
          J = new Float64Array(n);
        for (const m in s.mix) {
          const i = names.indexOf(m);
          if (i < 0) continue;
          for (const k of [2 * i, 2 * i + 1]) {
            const keep = p[k];
            p[k] = keep + 1e-4;
            J[k] = (model(p, s) - m0) / 1e-4;
            p[k] = keep;
          }
        }
        for (let i = 0; i < n; i++)
          if (J[i]) {
            for (let j = 0; j < n; j++) A[i][j] += J[i] * J[j];
            A[i][n] += J[i] * r;
          }
      }
      for (let i = 0; i < n; i++) {
        A[i][i] += 2e-6;
        A[i][n] -= 2e-6 * (p[i] - start[i]);
      }
      let better = false;
      for (let t = 0; t < 8 && !better; t++) {
        const step = solve(
            A.map((r, i) => {
              const q = Float64Array.from(r);
              q[i] += damp * (r[i] + 1e-6);
              return q;
            }),
          ),
          q = p.map((v, i) => Math.max(-14, Math.min(7, v + Math.max(-2, Math.min(2, step[i]))))),
          c2 = cost(q);
        if (c2 < c) {
          better = c - c2 > 1e-10;
          p.set(q);
          c = c2;
          damp = Math.max(1e-9, damp / 5);
          if (!better) t = 99;
        } else damp *= 6;
      }
      if (!better) break;
    }
    names.forEach((m, i) => (out[m].K.push(Math.exp(p[2 * i])), out[m].S.push(Math.exp(p[2 * i + 1]))));
    start = p;
  }
  return out;
}
function solve(A: Float64Array[]): Float64Array {
  const n = A.length;
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
    [A[i], A[m]] = [A[m], A[i]];
    if (Math.abs(A[i][i]) < 1e-18) A[i][i] = 1e-18;
    for (let j = i + 1; j < n; j++) {
      const f = A[j][i] / A[i][i];
      if (f) for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let v = A[i][n];
    for (let j = i + 1; j < n; j++) v -= A[i][j] * x[j];
    x[i] = v / A[i][i];
  }
  return x;
}
