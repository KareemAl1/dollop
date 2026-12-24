import { fit, swatches, predict, labOf } from './revigo.ts';
import { deltaE } from '../src/colour/cie.ts';
const skip = /^(01|03|16|17|07B|14F)/;
const all = swatches.filter((s) => !skip.test(s.name));
const P = fit(all);
const by: Record<string, number[]> = {};
for (const s of all) { const e = deltaE(labOf(s.over), labOf(predict(P, s))); (by[s.name.slice(0, 2)] ??= []).push(e); }
let t: number[] = [];
for (const k in by) { console.log(k, by[k].map((v) => v.toFixed(1)).join(' ')); t.push(...by[k]); }
t.sort((a, b) => a - b); console.log('fit all: mean', (t.reduce((a, b) => a + b) / t.length).toFixed(2), 'median', t[t.length >> 1].toFixed(2), 'max', t.at(-1)!.toFixed(2));
// held out
const out = (s: any) => /^08[D-G]/.test(s.name) || (Math.abs((s.mix.ZincWhite ?? 0) - 0.5) < 0.12 && !s.mix.BoneBlack);
const H = fit(all.filter((s) => !out(s))); const e2: number[] = [];
for (const s of all.filter(out)) { const e = deltaE(labOf(s.over), labOf(predict(H, s))); e2.push(e); console.log(s.name, s.dark ? 'black' : 'white', Object.entries(s.mix).map(([k, v]) => k + ' ' + (v * 100).toFixed(0)).join(' + '), e.toFixed(1), labOf(s.over).map((v) => v.toFixed(0)).join(','), labOf(predict(H, s)).map((v) => v.toFixed(0)).join(',')); }
e2.sort((a, b) => a - b); console.log('held out: mean', (e2.reduce((a, b) => a + b) / e2.length).toFixed(2), 'median', e2[e2.length >> 1].toFixed(2), 'max', e2.at(-1)!.toFixed(2));
