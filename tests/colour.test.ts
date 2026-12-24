import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deltaE, lab, type Lab } from '../src/colour/cie.ts';
import { colour, parts, thick } from '../src/colour/recipe.ts';
import { K, S, TUBES } from '../src/colour/table.ts';
import { layer, peel, skin } from '../src/colour/km.ts';
import { fit, labOf, predict, swatches } from '../tools/revigo.ts';
import { spot, PAINTS } from '../src/paint/optics.ts';

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length,
  one = (o: Record<string, number>) => TUBES.map((t) => o[t] ?? 0),
  hue = (l: Lab) => ((Math.atan2(l[2], l[1]) * 180) / Math.PI + 360) % 360,
  LAB = (o: Record<string, number>) => lab(thick(one(o)));

test('CIEDE2000 gives the published answers for the pairs of Sharma, Wu and Dalal (2005)', () => {
  const pairs: [Lab, Lab, number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1],
    [[50, -1.1848, -84.8006], [50, 0, -82.7485], 1],
    [[50, -0.9009, -85.5211], [50, 0, -82.7485], 1],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
    [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
    [[50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
    [[50, -0.001, 2.49], [50, 0.0011, -2.49], 4.7461],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [61, -5, 29], 22.8977],
    [[50, 2.5, 0], [56, -27, -3], 31.903],
    [[50, 2.5, 0], [58, 24, 15], 19.4535],
    [[50, 2.5, 0], [50, 3.1736, 0.5854], 1],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
    [[61.2901, 3.7196, -5.3901], [61.4292, 2.248, -4.962], 1.8731],
    [[35.0831, -44.1164, 3.7933], [35.0232, -40.0716, 1.5901], 1.8645],
    [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
    [[36.4612, 47.858, 18.3852], [36.2715, 50.5065, 21.2231], 1.4146],
    [[90.8027, -2.0831, 1.441], [91.1528, -1.6435, 0.0447], 1.4441],
    [[90.9257, -0.5406, -0.9208], [88.6381, -0.8985, -0.7239], 1.5381],
    [[6.7747, -0.2908, -2.4247], [5.8714, -0.0985, -2.2286], 0.6377],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];
  for (const [a, b, d] of pairs) {
    assert.ok(Math.abs(deltaE(a, b) - d) < 6e-5, `${a} ${b}: ${deltaE(a, b)} and not ${d}`);
    assert.ok(Math.abs(deltaE(b, a) - d) < 6e-5);
  }
});

const all = swatches.filter((s) => !/^(01|03|16|17|07B|14F)/.test(s.name));
test('the fitted paints give back the swatches that were measured', (t) => {
  const P = fit(all),
    e = all.map((s) => deltaE(labOf(s.over), labOf(predict(P, s)))).sort((a, b) => a - b);
  t.diagnostic(
    `${e.length} swatches: mean ${mean(e).toFixed(2)}, median ${e[e.length >> 1].toFixed(2)}, worst ${e.at(-1)!.toFixed(2)} CIEDE2000`,
  );
  assert.ok(mean(e) < 2.1 && e.at(-1)! < 9);
  // and the table that the page uses is the one that comes out of that
  TUBES.forEach((n, i) => {
    for (let w = 0; w < 31; w++) {
      assert.ok(Math.abs(P[n].K[w] / K[i][w] - 1) < 1e-3, n);
      assert.ok(Math.abs(P[n].S[w] / S[i][w] - 1) < 1e-3, n);
    }
  });
});
test('mixes the fit has never seen come out right', (t) => {
  const out = (s: (typeof all)[number]) => /^08[D-G]/.test(s.name) || (Math.abs((s.mix.ZincWhite ?? 0) - 0.5) < 0.12 && !s.mix.BoneBlack),
    P = fit(all.filter((s) => !out(s))),
    kept = all.filter(out),
    e = kept.map((s) => deltaE(labOf(s.over), labOf(predict(P, s)))),
    s = [...e].sort((a, b) => a - b);
  t.diagnostic(
    `${e.length} swatches held back: mean ${mean(e).toFixed(2)}, median ${s[s.length >> 1].toFixed(2)}, worst ${s.at(-1)!.toFixed(2)} CIEDE2000`,
  );
  kept.forEach((k, i) =>
    t.diagnostic(
      `${Object.entries(k.mix)
        .map(([n, v]) => n + ' ' + (v * 100).toFixed(0))
        .join(' + ')} over ${k.dark ? 'black' : 'white'}: ${e[i].toFixed(1)}`,
    ),
  );
  assert.ok(mean(e) < 2.8 && s[s.length >> 1] < 2.1);
});
test('ten wavelengths draw what 31 say', (t) => {
  let seed = 99;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    e: number[] = [],
    D = (r: number, g: number, b: number): Lab =>
      lab([
        0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
        0.2126729 * r + 0.7151522 * g + 0.072175 * b,
        0.0193339 * r + 0.119192 * g + 0.9503041 * b,
      ]);
  for (let i = 0; i < 1500; i++) {
    const a = new Float32Array(PAINTS);
    for (let p = 0; p < PAINTS; p++) a[p] = rnd() < 0.4 ? rnd() ** 3 : 0;
    a[Math.floor(rnd() * PAINTS)] += rnd();
    const n = a.reduce((x, y) => x + y),
      c = spot(
        a.map((v) => (v / n) * 60),
        0,
        60,
        a,
        0,
        0,
        1,
      );
    e.push(deltaE(D(c[0], c[1], c[2]), lab(thick(a))));
  }
  e.sort((x, y) => x - y);
  t.diagnostic(
    `1500 thick mixes: mean ${mean(e).toFixed(2)}, 95 in 100 under ${e[1425].toFixed(2)}, worst ${e.at(-1)!.toFixed(2)} CIEDE2000`,
  );
  assert.ok(mean(e) < 0.4 && e[1425] < 1);
});
test('blue and yellow make green, not grey', (t) => {
  for (const [y, b] of [
    [1, 1],
    [2, 1],
    [5, 1],
    [1, 2],
  ]) {
    const l = LAB({ ChromeYellowOtero: y, CobaltBlue: b }),
      C = Math.hypot(l[1], l[2]);
    t.diagnostic(`${y} yellow, ${b} blue: L ${l[0].toFixed(0)}, hue ${hue(l).toFixed(0)}, chroma ${C.toFixed(0)}`);
    assert.ok(hue(l) > 105 && hue(l) < 200, 'a green');
    assert.ok(C > 14, 'and a clear one');
  }
});
test('white lifts a colour, and the dark blue gets clearer before it gets pale', () => {
  for (const n of TUBES.slice(1)) {
    let last = -1;
    for (const w of [0, 1, 3, 9, 30]) {
      const l = LAB({ [n]: 1, ZincWhite: w })[0];
      assert.ok(l > last, n);
      last = l;
    }
  }
  const C = (w: number) => {
    const l = LAB({ CobaltBlue: 1, ZincWhite: w });
    return Math.hypot(l[1], l[2]);
  };
  assert.ok(C(1) > C(0) - 8 && C(1) > C(20));
});
test('a layer of paint behaves: thick hides the ground, thin does not, and the skin can be taken off again', () => {
  assert.ok(Math.abs(layer(1, 3, 50, 0.02) - layer(1, 3, 50, 0.9)) < 1e-9);
  assert.ok(Math.abs(layer(1, 3, 1e-7, 0.4) - 0.4) < 1e-5);
  for (const r of [0.02, 0.3, 0.9]) assert.ok(Math.abs(peel(skin(r, 1)) - r) < 1e-12);
});
test('a recipe is short, and gives the colour it is shown with', (t) => {
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    N = 400,
    off: number[] = [],
    long: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = TUBES.map(() => (rnd() < 0.35 ? rnd() ** 2 : 0));
    a[Math.floor(rnd() * TUBES.length)] += 0.5;
    const p = parts(a);
    assert.ok(p.every(Number.isInteger));
    long.push(p.reduce((x, y) => x + y));
    off.push(deltaE(lab(thick(a)), colour(p).lab));
    assert.match(colour(p).hex, /^#[0-9a-f]{6}$/);
  }
  const by = (a: number[], share: number) => a.toSorted((x, y) => x - y)[Math.floor(share * N)];
  assert.ok(by(long, 0.5) <= 8 && by(long, 0.9) <= 30, `half have up to ${by(long, 0.5)} parts, nine in ten up to ${by(long, 0.9)}`);
  assert.ok(by(off, 0.98) <= 1.8 * 1.15 && Math.max(...off) < 6);
  t.diagnostic(
    `half have up to ${by(long, 0.5)} parts, nine in ten up to ${by(long, 0.9)}, the longest ${Math.max(...long)}. From the mix: mean ${mean(off).toFixed(2)}, worst ${Math.max(...off).toFixed(2)} CIEDE2000`,
  );
});
test('a recipe says no more than can be seen', () => {
  const is = (mix: Record<string, number>, recipe: Record<string, number>) => assert.deepEqual(parts(one(mix)), one(recipe));
  is({ ChromeYellowOtero: 30, CobaltBlue: 10 }, { ChromeYellowOtero: 3, CobaltBlue: 1 });
  // what a tap on the yellow letters picks up: as much white as yellow, and a trace of red lead. It looks like chrome yellow
  is({ ZincWhite: 40, ChromeYellowOtero: 39, Minium: 1 }, { ChromeYellowOtero: 1 });
  is({ ZincWhite: 1, ChromeYellowOtero: 6 }, { ChromeYellowOtero: 1 });
  is({ CobaltBlue: 1, BoneBlack: 0.001 }, { CobaltBlue: 1 });
  is({ ZincWhite: 2, ChromeYellowOtero: 1, CobaltBlue: 2 }, { ZincWhite: 2, ChromeYellowOtero: 1, CobaltBlue: 2 });
  // but one part of blue in sixty of white is still sky blue, and has to be said
  const sky = parts(one({ ZincWhite: 60, CobaltBlue: 1 }));
  assert.ok(sky[5] === 1 && sky[0] >= 40 && sky[0] <= 80 && !sky[1], sky.join(' '));
});
