// A chart of what the paints do to each other. node tools/chart.ts out.json && python tools/chart.py out.json out.png
import { writeFileSync } from 'node:fs';
import { fit, swatches, xyz, WAVES, type Paint } from './revigo.ts';
import { layer, skin } from '../src/colour/km.ts';
import { mul, encode, XYZ_TO_SRGB } from '../src/colour/cie.ts';
const all = swatches.filter((s) => !/^(01|03|16|17|07B|14F)/.test(s.name)),
  P = fit(all),
  names = Object.keys(P);
export const rgb = (mix: Record<string, number>, x = 30, g = 0.7) =>
  mul(
    XYZ_TO_SRGB,
    xyz(
      WAVES.map((_, w) => {
        let K = 0,
          S = 0;
        for (const n in mix) ((K += mix[n] * (P[n] as Paint).K[w]), (S += mix[n] * P[n].S[w]));
        return skin(layer(K, S, x, g));
      }),
    ),
  ).map((v) => Math.round(255 * encode(Math.max(0, Math.min(1, v)))));
const rows: { name: string; cells: number[][] }[] = [];
for (const n of names)
  rows.push({
    name: n,
    cells: [1, 0.7, 0.5, 0.3, 0.15, 0.08, 0.04, 0.02]
      .map((c) => rgb({ [n]: c, ZincWhite: (n === 'ZincWhite' ? c : 0) + 1 - c }))
      .concat([3, 1, 0.4, 0.15].map((x) => rgb({ [n]: 1 }, x))),
  });
for (const y of ['ChromeYellow', 'ChromeYellowOtero'])
  for (const b of ['UltramarineBlue', 'CobaltBlue', 'PrussianBlue', 'ViridianGreen', 'Vermillion', 'Cochineal'])
    rows.push({
      name: y + '+' + b,
      cells: [0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1].map((c) => rgb({ [b]: c, [y]: 1 - c })),
    });
writeFileSync(process.argv[2], JSON.stringify(rows));
