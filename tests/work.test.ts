// Nobody's work may be lost: undo, redo, keeping the slab, and putting it on a slab of another size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { History, type Deed } from '../src/history.ts';
import { Field, P } from '../src/paint/field.ts';
import { Tube } from '../src/paint/pour.ts';
import { columns, count, grab, keepAll, put, putAll, refit } from '../src/paint/tiles.ts';

const pure = (i: number) => Array.from({ length: P }, (_, k) => +(k === i)),
  worst = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    let w = 0;
    for (let i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - b[i]));
    return w;
  };
function slab(w = 330, h = 210) {
  const f = new Field(w, h, 2.5);
  for (const [paint, x, y] of [
    [1, 0.3, 0.4],
    [5, 0.62, 0.55],
    [0, 0.45, 0.5],
  ]) {
    const t = new Tube(f, w * x, h * y, 11, pure(paint));
    for (let i = 0; i < 20; i++) t.press(w * x, h * y, 1400);
    for (let i = 1; i <= 8; i++) t.tip(i / 8);
  }
  return f;
}

test('what was done is undone in the other order, and done again', () => {
  const log: string[] = [],
    deed = (name: string): Deed => ({ name, bytes: 1, undo: () => log.push(`-${name}`), redo: () => log.push(`+${name}`) }),
    h = new History(100);
  h.add(deed('a'));
  h.add(deed('b'));
  assert.deepEqual([h.nextUndo, h.nextRedo], ['b', null]);
  h.undo();
  h.undo();
  assert.equal(h.undo(), null);
  h.redo();
  assert.deepEqual(log, ['-b', '-a', '+a']);
  assert.deepEqual([h.nextUndo, h.nextRedo], ['a', 'b']);
  h.add(deed('c'));
  assert.equal(h.nextRedo, null, 'something new ends what could have been done again');
});
test('when there is no room the oldest goes first, and the last one never', () => {
  const h = new History(10),
    deed = (name: string, bytes: number): Deed => ({ name, bytes, undo() {}, redo() {} });
  for (const n of 'abcd') h.add(deed(n, 4));
  const left = [];
  for (let d = h.undo(); d; d = h.undo()) left.push(d.name);
  assert.deepEqual(left, ['d', 'c']);
  h.add(deed('huge', 1000));
  assert.equal(h.nextUndo, 'huge');
  h.add(deed('small', 1));
  h.forget((d) => d.name === 'small');
  assert.equal(h.undo()?.name ?? null, null, 'the huge one made room for the small one');
});

test('a square of paint is put back as it was', (t) => {
  const f = slab(),
    top = f.top.slice(),
    bed = f.bed.slice(),
    ht = f.ht.slice(),
    all = Array.from({ length: count(f) }, (_, n) => grab(f, n));
  assert.ok(all.some((d) => d === null) && all.some((d) => d !== null), 'bare stone takes no room');
  f.clear();
  all.forEach((d, n) => put(f, n, d));
  const off = Math.max(worst(top, f.top), worst(bed, f.bed), worst(ht, f.ht));
  assert.ok(off < 0.002, `off by ${off} cells`);
  t.diagnostic(
    `worst cell off by ${off.toFixed(5)}, ${Math.round(all.reduce((a, d) => a + (d?.byteLength ?? 0), 0) / 1024)} kB kept of ${Math.round((2 * f.top.byteLength) / 1024)}`,
  );
});
test('a kept slab comes back, also in a window of another size', () => {
  const f = slab(),
    kept = keepAll(f),
    same = new Field(f.w, f.h, 2.5);
  putAll(same, kept);
  assert.ok(worst(f.top, same.top) < 0.002);

  const before = f.total(),
    all = before.reduce((a, b) => a + b);
  for (const [w, h] of [
    [660, 420],
    [220, 140],
    [200, 400],
  ]) {
    const other = new Field(w, h, 2.5);
    refit(other, kept, f.h, h);
    const now = other.total(),
      sum = now.reduce((a, b) => a + b);
    assert.ok(sum > 0);
    // every paint is there, in the same proportion as before
    for (let p = 0; p < P; p++) assert.ok(Math.abs(now[p] / sum - before[p] / all) < 0.01, `paint ${p} at ${w} by ${h}`);
    // and where the yellow was the most, it still is
    const s = Math.min(w / f.w, h / f.h),
      x = Math.round((w - f.w * s) / 2 + 0.3 * f.w * s),
      y = Math.round((h - f.h * s) / 2 + 0.4 * f.h * s);
    assert.ok(other.top[(y * w + x) * P + 1] + other.bed[(y * w + x) * P + 1] > 1);
  }
  assert.equal(columns(f), 6);
});
