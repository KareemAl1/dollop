import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Field, P } from '../src/paint/field.ts';
import { Knife } from '../src/paint/knife.ts';
import { drawn } from '../src/paint/word.ts';
import { Tube } from '../src/paint/pour.ts';
import { settle } from '../src/paint/settle.ts';

const pure = (i: number) => Array.from({ length: P }, (_, k) => +(k === i)),
  sum = (a: ArrayLike<number>) => Array.from(a).reduce((x, y) => x + y, 0);
function slab() {
  const f = new Field(420, 300, 2.5),
    put = (paint: number, x: number, y: number, much: number) => {
      const t = new Tube(f, x, y, 13, pure(paint));
      for (let i = 0; i < 20; i++) t.press(x, y, much / 20);
      for (let i = 1; i <= 8; i++) t.tip(i / 8);
      return t.out;
    };
  return { f, put };
}
const all = (f: Field, k: Knife) => {
  const t = f.total();
  k.total(t);
  return t;
};

test('what comes out of the tube lies on the slab, all of it', () => {
  const { f, put } = slab(),
    out = put(1, 140, 150, 60000),
    t = f.total();
  assert.ok(Math.abs(t[1] / out - 1) < 1e-4, `${t[1]} of ${out}`);
  assert.ok(sum(t) - t[1] < 1e-6);
});
test('the knife loses nothing and makes nothing: not in a drag, on edge, lifting off, or when paint slides', (t) => {
  const { f, put } = slab();
  put(1, 130, 120, 50000);
  put(5, 230, 190, 40000);
  put(0, 280, 110, 30000);
  const k = new Knife(f, 48, 3),
    before = f.total();
  drawn(k);
  let worst = 0;
  const same = () => {
    const now = all(f, k);
    for (let p = 0; p < P; p++) if (before[p]) worst = Math.max(worst, Math.abs(now[p] / before[p] - 1));
  };
  for (let n = 0; n < 24; n++) {
    const a = n * 2.4,
      x = 205 + 95 * Math.cos(a),
      y = 150 + 60 * Math.sin(a),
      dx = -Math.cos(a + 0.3),
      dy = -Math.sin(a + 0.3);
    k.lean = n % 3 === 0 ? 0.1 : 3 + (n % 5);
    k.put(x, y, Math.atan2(dy, dx) + Math.PI / 2);
    for (let s = 1; s <= 40; s++) {
      k.move(x + dx * s * 4, y + dy * s * 4, Math.atan2(dy, dx) + Math.PI / 2 + 0.3 * Math.sin(s / 9));
      if (s % 10 === 0) settle(f, 0, 0, f.w, f.h, 2.3, 0.2);
    }
    same();
    for (let i = 0; i < 8; i++) k.leave(0.3, dx, dy, 1);
    same();
  }
  t.diagnostic(`24 strokes, the worst paint is off by ${(worst * 100).toFixed(4)} per cent`);
  assert.ok(worst < 5e-4);
  // no cell ever holds less than nothing, and the heights are the sums of the paints
  let odd = 0;
  for (let i = 0; i < f.ht.length; i++) {
    let a = 0,
      b = 0;
    for (let p = 0; p < P; p++) {
      if (f.top[i * P + p] < -1e-5 || f.bed[i * P + p] < -1e-5) odd++;
      a += f.top[i * P + p];
      b += f.bed[i * P + p];
    }
    if (Math.abs(a - f.ht[i]) > 0.01 || Math.abs(b - f.hb[i]) > 0.05) odd++;
  }
  assert.equal(odd, 0);
});
test('a blade picks paint up in one place and lays it down in another', () => {
  const { f, put } = slab();
  put(5, 90, 150, 60000);
  const k = new Knife(f, 40, 3);
  drawn(k);
  k.put(60, 150, Math.PI / 2);
  k.lean = 5;
  for (let x = 60; x <= 330; x += 4) k.move(x, 150, Math.PI / 2);
  let there = 0;
  for (let x = 200; x < 330; x++) there += f.height(x, 150);
  assert.ok(there > 60, `${there}`);
});
test('on edge it scrapes the stone clean', () => {
  const { f, put } = slab();
  put(1, 130, 150, 30000);
  const k = new Knife(f, 60, 3);
  drawn(k);
  for (let n = 0; n < 3; n++) {
    k.put(60, 150, Math.PI / 2);
    k.lean = k.gap = 0.1;
    for (let x = 60; x <= 330; x += 4) k.move(x, 150, Math.PI / 2);
  }
  let left = 0;
  for (let x = 100; x < 160; x++) left = Math.max(left, f.height(x, 150));
  assert.ok(left < 0.5, `${left}`);
});
test('working two paints together brings them closer', () => {
  const { f, put } = slab();
  put(1, 170, 150, 40000);
  put(5, 240, 150, 40000);
  const k = new Knife(f, 44, 3);
  drawn(k);
  // how far the skin is from one even mix, over everything that is covered
  const apart = () => {
    let s = 0,
      n = 0;
    for (let i = 0; i < f.ht.length; i++)
      if (f.ht[i] > 0.3) {
        const y = f.top[i * P + 1] / f.ht[i];
        s += Math.min(y, 1 - y) * 2;
        n++;
      }
    return 1 - s / n;
  };
  const first = apart();
  for (let n = 0; n < 30; n++) {
    const a = n * 1.9,
      dx = Math.cos(a),
      dy = Math.sin(a);
    k.put(205 - dx * 70, 150 - dy * 70, a + Math.PI / 2);
    k.lean = 3;
    for (let s = 1; s <= 35; s++) k.move(205 + dx * (s * 4 - 70), 150 + dy * (s * 4 - 70), a + Math.PI / 2);
    for (let i = 0; i < 8; i++) k.leave(0.3, dx, dy, 1);
  }
  const last = apart();
  assert.ok(first > 0.95 && last < first * 0.6, `${first} to ${last}`);
});
test('stiff paint stands: a heap only moves where it is too steep', () => {
  const { f, put } = slab();
  put(0, 200, 150, 50000);
  for (let i = 0; i < 60; i++) settle(f, 0, 0, f.w, f.h, 2.3, 0.2);
  const h = f.height(200, 150);
  for (let i = 0; i < 200; i++) settle(f, 0, 0, f.w, f.h, 2.3, 0.2);
  assert.ok(h > 20 && f.height(200, 150) > h * 0.97, `${h}`);
});
