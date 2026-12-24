// Works out src/colour/table.ts from the measurements in data/. node tools/fit.ts
// 1. K and S of every paint at 31 wavelengths. 2. A short spectrum for the picture: the ten wavelengths, and the weights that turn them into X, Y, Z,
// that come closest to all 31 for thousands of random mixes and thicknesses. The short one draws, the long one says what colour a mix is.
import { writeFileSync } from 'node:fs';
import { fit, swatches, xyz, WAVES, XYZ_WEIGHTS } from './revigo.ts';
import { layer, skin } from '../src/colour/km.ts';
import { deltaE, lab, type Lab } from '../src/colour/cie.ts';

export const TUBES = ['ZincWhite', 'ChromeYellowOtero', 'Minium', 'Vermillion', 'Eosin', 'CobaltBlue', 'ViridianGreen', 'BoneBlack'];
const SHORT = 10,
  all = swatches.filter((s) => !/^(01|03|16|17|07B|14F)/.test(s.name)),
  P = fit(all);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
type Case = { r: number[]; xyz: Lab; lab: Lab };
const make = (n: number): Case[] =>
  Array.from({ length: n }, () => {
    const c = TUBES.map(() => (rnd() < 0.4 ? rnd() ** 3 : 0));
    c[Math.floor(rnd() * TUBES.length)] += rnd();
    if (rnd() < 0.5) c[0] += rnd() * 2;
    const sum = c.reduce((a, b) => a + b),
      x = rnd() < 0.5 ? 60 : rnd() ** 2 * 6,
      r = WAVES.map((_, w) => {
        let K = 0,
          S = 0;
        TUBES.forEach((t, i) => ((K += (c[i] / sum) * P[t].K[w]), (S += (c[i] / sum) * P[t].S[w])));
        return skin(layer(K, S, x, 0.72));
      }),
      v = xyz(r);
    return { r, xyz: v, lab: lab(v) };
  });
const train = make(3000),
  test = make(2000);
function weights(ws: number[], set = train) {
  const n = ws.length;
  return [0, 1, 2].map((ch) => {
    const A = Array.from({ length: n }, () => new Float64Array(n + 1));
    for (const c of set) {
      const h = 1 / (0.02 + c.xyz[1]); // dark mixes count as much as light ones
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) A[i][j] += h * h * c.r[ws[i]] * c.r[ws[j]];
        A[i][n] += h * h * c.r[ws[i]] * c.xyz[ch];
      }
    }
    for (let i = 0; i < n; i++) A[i][i] *= 1 + 1e-9;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (j !== i) {
          const f = A[j][i] / A[i][i];
          for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k];
        }
    return A.map((r, i) => r[n] / r[i]);
  });
}
const errors = (ws: number[], W: number[][], set: Case[]) =>
  set
    .map((c) =>
      deltaE(
        c.lab,
        lab(
          W.map((w) =>
            Math.max(
              0,
              w.reduce((a, v, i) => a + v * c.r[ws[i]], 0),
            ),
          ),
        ),
      ),
    )
    .sort((a, b) => a - b);
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length,
  score = (ws: number[]) => {
    const e = errors(ws, weights(ws, train.slice(0, 500)), train.slice(0, 500));
    return mean(e) + 0.15 * e.at(-1)!;
  };
let ws = Array.from({ length: SHORT }, (_, i) => Math.round(2 + (i * 26) / (SHORT - 1))),
  best = score(ws);
for (let round = 0, moved = true; moved && round < 6; round++) {
  moved = false;
  for (let i = 0; i < SHORT; i++)
    for (const d of [-2, -1, 1, 2]) {
      const t = [...ws];
      t[i] += d;
      if (t[i] < 0 || t[i] > 30 || new Set(t).size < SHORT) continue;
      const s = score(t);
      if (s < best) ((best = s), (ws = t), (moved = true));
    }
}
ws.sort((a, b) => a - b);
const W = weights(ws),
  e = errors(ws, W, test);
console.log(
  'short spectrum',
  ws.map((w) => WAVES[w]).join(' '),
  'mean',
  mean(e).toFixed(3),
  '95 %',
  e[Math.floor(e.length * 0.95)].toFixed(2),
  'most',
  e.at(-1)!.toFixed(2),
);
const n = (a: ArrayLike<number>) => '[' + Array.from(a, (v) => +v.toPrecision(5)).join(', ') + ']';
writeFileSync(
  new URL('../src/colour/table.ts', import.meta.url),
  `// Made by tools/fit.ts from data/, do not edit. K and S are for a layer 0.1 mm thick.
export const TUBES = ${JSON.stringify(TUBES)};
export const K: number[][] = [\n${TUBES.map((t) => `  ${n(P[t].K)},`).join('\n')}\n];
export const S: number[][] = [\n${TUBES.map((t) => `  ${n(P[t].S)},`).join('\n')}\n];
// reflectance at 400, 410 ... 700 nm to X, Y, Z
export const TO_XYZ: number[][] = [\n${XYZ_WEIGHTS.map((w) => `  ${n(w)},`).join('\n')}\n];
// the short spectrum: which of the 31, and their weights
export const SHORT = ${n(ws)};
export const SHORT_TO_XYZ: number[][] = [\n${W.map((w) => `  ${n(w)},`).join('\n')}\n];
`,
);
