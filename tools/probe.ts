import { Field } from '../src/paint/field.ts';
import { Pull } from '../src/paint/word.ts';
import { LOOKS } from '../src/paint/looks.ts';
const f = new Field(400, 1000, 2.5);
const p = new Pull(f, { path: [[200, 60], [200, 940]], half: 80, gap: 21, bands: LOOKS[0].letters[3], seed: 11 + 21 + 3 });
const k = p.knife;
let worst = 0;
while (!p.on(3)) {
  let lo = 1e9, sum = 0;
  for (let j = 0; j < k.lanes; j++) { lo = Math.min(lo, k.load[j]); sum += k.load[j]; }
  if (Math.round(k.y) % 60 === 0) console.log(k.y.toFixed(1), 'min', lo.toFixed(1), 'mean', (sum / k.lanes).toFixed(1));
}
for (let y = 100; y < 900; y++) {
  let n = 0;
  for (let x = 135; x < 265; x++) { const d = Math.abs(f.height(x, y) - 0.5 * (f.height(x - 1, y) + f.height(x + 1, y))); if (d > 1.5) n++; }
  if (n > 3) console.log('row', y, n, [150, 151, 152, 153, 154, 155, 156].map((x) => f.height(x, y).toFixed(1)).join(' '));
}
