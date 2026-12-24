import { Field } from '../src/paint/field.ts';
import { Knife } from '../src/paint/knife.ts';
import { slice } from '../src/paint/pour.ts';
const f = new Field(400, 300, 2.5);
for (let y = 0; y < 300; y++) for (let x = 60; x < 300; x++) { const i = y * 400 + x, v = 18 + 0.3 * Math.sin(y / 5); f.top[i * 8 + 1] = 1; f.ht[i] = 1; f.bed[i * 8 + 5] = v; f.hb[i] = v; }
const k = new Knife(f, 60, 5); k.hold = 900; k.gap = k.lean = 4;
k.put(80, 150, Math.PI / 2 + 0.1);
for (let x = 82; x < 200; x += 9.3) k.move(x, 150 + (x - 80) * 0.1, Math.PI / 2 + 0.1);
for (let y = 146; y < 156; y++) console.log(Array.from({ length: 24 }, (_, q) => f.height(90 + q, y).toFixed(1)).join(' '));
console.log(Array.from(k.load).slice(50, 70).map((v) => v.toFixed(0)).join(' '));
void slice;
