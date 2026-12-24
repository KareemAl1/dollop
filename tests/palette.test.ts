import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deltaE, type RGB } from '../src/colour/cie.ts';
import { colour, type Parts } from '../src/colour/recipe.ts';
import { edge, ratio, shown, touch, touches, verdict } from '../src/palette/contrast.ts';
import { dress } from '../src/palette/dress.ts';
import { css, gpl, named, tailwind, tokens } from '../src/palette/exports.ts';
import { fromLink, MOST, toLink } from '../src/palette/link.ts';
import { BLACK, say, unique, WHITE, word } from '../src/palette/names.ts';
import { halfway, ladder, partner, STEPS } from '../src/palette/steps.ts';

const blue: Parts = [1, 0, 0, 0, 0, 5, 0, 0],
  green: Parts = [0, 3, 0, 0, 0, 1, 0, 0],
  yellow: Parts = [0, 8, 1, 0, 0, 0, 0, 0],
  sky: Parts = [60, 0, 0, 0, 0, 1, 0, 0],
  black: Parts = [0, 0, 0, 0, 0, 0, 0, 1],
  white: Parts = [1, 0, 0, 0, 0, 0, 0, 0],
  several = [blue, green, yellow, sky, black, white],
  rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;

test('a palette goes into the address and comes back the same', () => {
  assert.equal(toLink([yellow, [40, 0, 0, 1, 0, 0, 0, 0]]), '#8y1r.40w1v');
  for (const n of [1, 3, 6]) assert.deepEqual(fromLink(toLink(several.slice(0, n))), several.slice(0, n));
  assert.deepEqual(fromLink('#3y2y1b'), [[0, 5, 0, 0, 0, 1, 0, 0]], 'the same paint twice is one paint');
});
test('an address that is not a palette is nothing, whatever it says', () => {
  const long = Array.from({ length: MOST + 1 }, () => '1y').join('.');
  for (const bad of [
    '',
    '#',
    '#work',
    '#3x',
    '#y3',
    '#3y..1b',
    '#3y.',
    '#0y',
    '#-1y',
    '#1.5y',
    '#9999y',
    '#3Y',
    '#<b>',
    '#3y&1b',
    `#${long}`,
  ])
    assert.equal(fromLink(bad), null, bad);
});

test('contrast is what the guidelines say it is', () => {
  // the largest there is, none at all, and the grey that is known for only just passing on white
  assert.equal(ratio([0, 0, 0], [1, 1, 1]), 21);
  assert.equal(ratio(rgb('#336699'), rgb('#336699')), 1);
  assert.ok(Math.abs(ratio(rgb('#767676'), [1, 1, 1]) - 4.54) < 0.005);
  assert.equal(ratio(rgb('#767676'), [1, 1, 1]), ratio([1, 1, 1], rgb('#767676')));
  assert.equal(shown(4.499), '4.4', 'a number that does not pass is not rounded up to one that does');
  assert.deepEqual(
    [2.99, 3, 4.49, 4.5, 7].map((r) => verdict(r).good),
    [false, false, false, true, true],
  );
  assert.deepEqual([edge(2.99).good, edge(3).good], [false, true]);
});
test('a touch is a little of one paint, and the same little in a big recipe as in a small one', () => {
  const sum = (p: Parts) => p.reduce((a, b) => a + b);
  for (const p of several)
    for (const paint of [WHITE, BLACK]) {
      const q = touch(p, paint),
        finer = sum(p) < 6 ? Math.ceil(6 / sum(p)) : 1, // a small recipe gets finer parts first
        more = q.map((v, i) => v - p[i] * finer);
      assert.deepEqual(
        more.map((v) => v > 0),
        p.map((_, i) => i === paint),
        'only that paint gets more, and the others stay as they are to each other',
      );
      const part = more[paint] / sum(q);
      assert.ok(part > 0.08 && part < 0.17, `${say(p)}: ${part}`);
    }
});
test('the nearest shade that passes passes, and one touch less does not', () => {
  const paper = colour(white).srgb,
    fix = touches(yellow, BLACK, paper, 4.5)!;
  assert.ok(ratio(colour(fix.parts).srgb, paper) >= 4.5);
  let one = yellow;
  for (let n = 1; n < fix.n; n++) {
    one = touch(one, BLACK);
    assert.ok(ratio(colour(one).srgb, paper) < 4.5);
  }
  assert.equal(touches(yellow, WHITE, paper, 4.5), null, 'more white will never make yellow readable on white');
});

test('steps go from light to dark, the colour itself is one of them, and paint and light are equally light', () => {
  for (const p of several.slice(0, 4)) {
    const l = ladder(p);
    assert.equal(l.paint.length, STEPS.length);
    assert.equal(l.paint[l.at].hex, colour(p).hex);
    for (let i = 0; i < STEPS.length; i++) {
      if (i) assert.ok(l.paint[i].lab[0] < l.paint[i - 1].lab[0], `${say(p)} ${STEPS[i]}`);
      if (Math.abs(l.paint[i].lab[0] - l.light[i].lab[0]) > 0.6)
        // paint cannot be lighter than zinc white or darker than bone black
        assert.ok(i === 0 || i === STEPS.length - 1, `${say(p)} ${STEPS[i]}`);
    }
  }
});
test('a tint of blue mixed like paint is not the one that is worked out like light', () => {
  const l = ladder(blue),
    apart = l.paint.map((c, i) => deltaE(c.lab, l.light[i].lab));
  assert.ok(Math.max(...apart) > 8, `at most ${Math.max(...apart).toFixed(1)} apart`);
});
test('halfway between blue and yellow lies green as paint and something greyer as light', () => {
  const { paint, light } = halfway(blue, yellow),
    strength = ([, a, b]: readonly number[]) => Math.hypot(a, b);
  assert.equal(word(paint.lab), 'moss');
  assert.ok(strength(paint.lab) > strength(light.lab) + 5, `${paint.hex} ${light.hex}`);
  // so yellow is the one to show it with, and not another blue
  const all = [blue, [2, 0, 0, 0, 0, 5, 0, 0], yellow].map((parts) => ({ parts }));
  assert.equal(partner(all, 0), 2);
});

test('recipes are said with the most first', () => {
  assert.equal(say(green), '3 parts chrome yellow, 1 part cobalt blue');
  assert.equal(say(black), 'Bone black, nothing else');
});
test('colours have plain names, and no two in a palette the same', () => {
  assert.deepEqual(
    several.map((p) => word(colour(p).lab)),
    ['blue', 'green', 'yellow', 'sky', 'black', 'chalk'],
  );
  assert.deepEqual(unique(['moss', 'sky', 'moss', 'moss']), ['moss', 'sky', 'moss-2', 'moss-3']);
  // every colour there can be has one
  for (let L = 0; L <= 100; L += 5)
    for (let h = 0; h < 360; h += 7)
      for (const C of [0, 10, 30, 70]) {
        const a = (h * Math.PI) / 180;
        assert.match(word([L, C * Math.cos(a), C * Math.sin(a)]), /^[a-z]+$/);
      }
});

test('the files say what they should', () => {
  const all = named(['blue', 'green'], [blue, green]),
    c = css(all),
    t = tailwind(all),
    j: unknown = JSON.parse(tokens(all));
  assert.equal(c.match(/^ {2}--(blue|green)-\d+: #[0-9a-f]{6};$/gm)?.length, 22);
  assert.ok(c.startsWith(':root {') && c.trimEnd().endsWith('}'));
  assert.ok(c.includes('5 parts cobalt blue, 1 part zinc white'));
  assert.ok(t.startsWith('@import "tailwindcss";\n\n@theme {'));
  assert.equal(t.match(/^ {2}--color-(blue|green)-\d+: #[0-9a-f]{6};$/gm)?.length, 22);
  // the format of the Design Tokens Community Group: a colour space, three numbers from 0 to 1, and the hex for tools that want one
  const step = (j as Record<string, Record<string, { $value: { colorSpace: string; components: number[]; hex: string } }>>).blue['500']
    .$value;
  assert.equal(step.colorSpace, 'srgb');
  assert.ok(step.components.length === 3 && step.components.every((v) => v >= 0 && v <= 1));
  assert.deepEqual(
    step.components.map((v) => Math.round(v * 255)),
    rgb(step.hex).map((v) => Math.round(v * 255)),
  );
});

test('the palette file for painting programs holds the same colours', () => {
  const all = named(['blue', 'green'], [blue, green]),
    rows = gpl(all).split('\n');
  assert.deepEqual(rows.slice(0, 4), ['GIMP Palette', 'Name: Dollop', 'Columns: 11', '#']);
  const colours = rows.slice(4).filter((r) => r && !r.startsWith('#')),
    hex = colours.map((r) => {
      const m = r.match(/^ *(\d+) +(\d+) +(\d+)\t(blue|green) \d+$/);
      assert.ok(m, r);
      return '#' + [1, 2, 3].map((i) => (+m[i]).toString(16).padStart(2, '0')).join('');
    });
  assert.deepEqual(
    hex,
    all.flatMap((c) => c.steps.map((s) => s.hex)),
  );
});

test('the shop can always be read, whatever colours somebody takes', () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    some = (): Parts => {
      const p = Array.from({ length: 8 }, () => (rnd() < 0.3 ? Math.ceil(rnd() * 9) : 0));
      if (!p.some(Boolean)) p[Math.floor(rnd() * 8)] = 1;
      return p;
    };
  for (let n = 0; n < 60; n++) {
    const all = Array.from({ length: 1 + Math.floor(rnd() * MOST) }, some),
      d = dress(all, Math.floor(rnd() * all.length));
    const r = ratio(d.ink.colour.srgb, d.paper.colour.srgb);
    assert.ok(r >= 7, `${toLink(all)}: words on paper ${r.toFixed(1)}`);
  }
});
