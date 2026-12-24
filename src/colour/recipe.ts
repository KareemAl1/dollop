// From an amount of each paint to a colour with a name you can type, and to parts you can count out.
import { K, S, TO_XYZ } from './table.ts';
import { skin } from './km.ts';
import { deltaE, encode, lab, mul, XYZ_TO_P3, XYZ_TO_SRGB, type Lab, type RGB } from './cie.ts';

export type Parts = number[]; // whole parts of each paint, in the order of TUBES
export type Colour = { hex: string; srgb: RGB; inside: boolean; p3: string; lab: Lab; xyz: RGB };

// How much of the light a thick layer sends back at each of 31 wavelengths, from 400 to 700 nm, without the shine
export function curve(mix: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let w = 0; w < 31; w++) {
    let k = 0,
      s = 1e-12;
    for (let p = 0; p < K.length; p++)
      if (mix[p]) {
        k += mix[p] * K[p][w];
        s += mix[p] * S[p][w];
      }
    const q = k / s;
    out.push(skin(1 / (1 + q + Math.sqrt(q * q + 2 * q))));
  }
  return out;
}
// and what the eye makes of that light
export function thick(mix: ArrayLike<number>): RGB {
  const out: RGB = [0, 0, 0];
  curve(mix).forEach((r, w) => {
    for (let c = 0; c < 3; c++) out[c] += TO_XYZ[c][w] * r;
  });
  return out;
}
const two = (v: number) =>
  Math.round(255 * Math.max(0, Math.min(1, v)))
    .toString(16)
    .padStart(2, '0');
export function colour(mix: ArrayLike<number>): Colour {
  const xyz = thick(mix),
    lin = mul(XYZ_TO_SRGB, xyz),
    inside = lin.every((v) => v > -0.0005 && v < 1.0005),
    srgb = lin.map((v) => encode(Math.max(0, Math.min(1, v)))) as RGB,
    p3 = mul(XYZ_TO_P3, xyz).map((v) => encode(Math.max(0, Math.min(1, v))));
  return {
    hex: '#' + srgb.map(two).join(''),
    srgb,
    inside,
    p3: `color(display-p3 ${p3.map((v) => +v.toFixed(3)).join(' ')})`,
    lab: lab(xyz),
    xyz,
  };
}
const total = (p: ArrayLike<number>) => Array.from(p).reduce((a, b) => a + b, 0);
const ROUND = [8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400],
  EASY = [1, 2, 3, 4, 5, 6, 120, ...ROUND];
// the amount nearest to this one that somebody would weigh out, near in how many times more or less it is
const easy = (v: number) => EASY.reduce((a, b) => (Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a));
// how far it is worth counting everything out with so many paints: two paints up to 24 parts, eight up to 5
const MANY = [0, 1, 24, 14, 9, 7, 6, 5, 5],
  FEW = [0, 0, 6, 6, 5, 4, 3, 2, 2];
// n whole parts, as near to these shares as they come: the largest remainders are rounded up
function round(share: number[], n: number): Parts {
  const sum = total(share),
    raw = share.map((v) => (v / sum) * n),
    p = raw.map(Math.floor),
    order = raw.map((v, i) => [v - p[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0, left = n - total(p); k < left; k++) p[order[k][1]]++;
  return p;
}
// A recipe somebody can follow: the fewest whole parts that give a colour next to nobody could tell from the real one. good: how far off they may be, in
// CIEDE2000, where 1 is about what a careful eye sees with the two side by side. What does not show is left out: chrome yellow with as much zinc white in it
// looks like chrome yellow, so that is what the recipe says. The colour that is shown and copied is the colour of the recipe, so the two always agree.
// seen: the colour to come close to, where it is not quite the colour of the mix, because the paint lies thin there
export function parts(mix: ArrayLike<number>, good = 1.8, seen?: Lab): Parts {
  const share = Array.from(mix, (v) => v / (total(mix) || 1)),
    see = (p: ArrayLike<number>) => lab(thick(p)),
    real = see(share),
    want = seen ?? real,
    off = (p: ArrayLike<number>) => deltaE(want, see(p)),
    fine = Math.max(good, off(share) + good * 0.3),
    none: Parts = share.map(() => 0);
  let best = none,
    least = Infinity;
  const is = (p: Parts) => {
    const d = off(p);
    if (d < least - 1e-6) ((least = d), (best = p.slice()));
    return d;
  };
  // the paints that show, the strongest share first. What is left out here moves the colour by less than anybody sees, all of it together
  const all = share.map((_, i) => i).filter((i) => share[i] > 0),
    some = share.slice();
  for (const i of all.toSorted((a, b) => share[a] - share[b])) {
    const was = some[i];
    some[i] = 0;
    if (!some.some((v) => v > 0) || deltaE(real, see(some)) > good * 0.35) some[i] = was;
  }
  const has = all.filter((i) => some[i] > 0).sort((a, b) => some[b] - some[a]);
  // every way to count out a few parts of these paints
  const p = none.slice(),
    count = (left: number, k: number) => {
      if (k === has.length - 1) {
        p[has[k]] = left;
        is(p);
        return;
      }
      for (let v = left; v >= 0; v--) {
        p[has[k]] = v;
        count(left - v, k + 1);
      }
    };
  const tried: Parts[] = [],
    // more parts have to be worth it: one white to six yellow looks just like yellow
    plain = (p: Parts) =>
      tried.find((t) => {
        const d = deltaE(see(t), see(p));
        return d < good * 0.2 || (d < good * 0.5 && off(t) < fine * 1.15);
      }) ?? p;
  for (let n = 1; n <= MANY[has.length]; n++) {
    count(n, 0);
    if (least < fine) return plain(best);
    if (best !== tried.at(-1)) tried.push(best);
  }
  const short = best,
    near = least;
  // a little of something strong in a lot of something else. One part of cobalt blue in sixty of zinc white is still sky blue
  const [most, ...rest] = has,
    q = none.slice();
  let long: Parts | null = null;
  const dilute = (left: number, k: number) => {
    if (k < rest.length - 1) {
      for (let v = left; v >= 0; v--) {
        q[rest[k]] = v;
        dilute(left - v, k + 1);
      }
      return;
    }
    q[rest[k]] = left;
    const at = (w: number) => ((q[most] = w), is(q));
    let lo = 1,
      hi = 400;
    while (hi - lo > 2) {
      const a = lo + Math.floor((hi - lo) / 3),
        b = hi - Math.floor((hi - lo) / 3);
      if (at(a) < at(b)) hi = b;
      else lo = a;
    }
    const mid = (lo + hi) >> 1;
    if (at(mid) >= fine) return;
    // the smallest round number that is good enough too
    const w = ROUND.find((r) => at(r) < fine * 0.8) ?? ROUND.find((r) => at(r) < fine) ?? mid;
    if (!long || w < long[most]) long = q.map((v, i) => (i === most ? w : v));
  };
  for (let m = 1; m <= FEW[has.length] && !long; m++) dilute(m, 0);
  // many paints at once: the real mix, in more and more parts
  const end = long ? total(long) * 0.6 : 200;
  for (let n = 8; n < end; n++) {
    const r = round(some, n);
    if (is(r) < fine) {
      long = r;
      break;
    }
  }
  long ??= best;
  // 60, 1 and 40 is easier to follow than 72, 1 and 47
  const rough = (p: number[], k = 1) => p.map((v) => (v ? easy(v * k) : 0));
  if (long.some((v) => v && !EASY.includes(v))) {
    const r = rough(long);
    if (off(r) < Math.max(fine, off(long)) * 1.15) long = r;
    for (let k = total(short) / total(some); k < (total(long) * 1.2) / total(some); k *= 1.03) {
      const r = rough(some, k);
      if (off(r) >= fine) continue;
      long = r;
      break;
    }
  }
  // nobody counts out more than sixty parts unless what they add really shows
  return near < fine * 1.8 && total(long) > 60 ? short : plain(long);
}
