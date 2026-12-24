// The slab cut into squares, so that a pull can be taken back, and the work kept, without a copy of the whole slab for each. A square holds, for the skin
// and the bed, only the paints that are really there, as whole numbers of 65535ths of the largest amount in it.
import { type Field, P } from './field.ts';

export const T = 64;
export type Tile = Uint16Array<ArrayBuffer>;
export const columns = (f: { w: number }) => Math.ceil(f.w / T);
export const count = (f: { w: number; h: number }) => columns(f) * Math.ceil(f.h / T);
const HEAD = 4,
  scale = new Float32Array(1),
  halves = new Uint16Array(scale.buffer),
  has = new Uint8Array(P * 2);

// null: a square with nothing on it
export function grab(f: Field, t: number): Tile | null {
  const { w, h, top, bed, ht, hb } = f,
    n = columns(f),
    x0 = (t % n) * T,
    y0 = Math.floor(t / n) * T,
    x1 = Math.min(w, x0 + T),
    y1 = Math.min(h, y0 + T),
    size = (x1 - x0) * (y1 - y0);
  let most = 0;
  has.fill(0);
  for (let y = y0; y < y1; y++)
    for (let i = y * w + x0, e = y * w + x1; i < e; i++) {
      if (ht[i] > 0)
        for (let p = 0, q = i * P; p < P; p++) {
          const v = top[q + p];
          if (v > 0) {
            has[p] = 1;
            if (v > most) most = v;
          }
        }
      if (hb[i] > 0)
        for (let p = 0, q = i * P; p < P; p++) {
          const v = bed[q + p];
          if (v > 0) {
            has[P + p] = 1;
            if (v > most) most = v;
          }
        }
    }
  if (most === 0) return null;
  let planes = 0,
    mask = 0;
  for (let k = 0; k < P * 2; k++)
    if (has[k]) {
      planes++;
      mask |= 1 << k;
    }
  const out = new Uint16Array(HEAD + planes * size),
    f_ = 65535 / most;
  scale[0] = most / 65535;
  out[0] = mask;
  out[1] = halves[0];
  out[2] = halves[1];
  let o = HEAD;
  for (let k = 0; k < P * 2; k++) {
    if (!has[k]) continue;
    const from = k < P ? top : bed,
      p = k % P;
    for (let y = y0; y < y1; y++) for (let q = (y * w + x0) * P + p, e = (y * w + x1) * P; q < e; q += P) out[o++] = from[q] * f_ + 0.5;
  }
  return out;
}
export function put(f: Field, t: number, d: Tile | null) {
  const { w, h, top, bed, ht, hb } = f,
    n = columns(f),
    x0 = (t % n) * T,
    y0 = Math.floor(t / n) * T,
    x1 = Math.min(w, x0 + T),
    y1 = Math.min(h, y0 + T);
  for (let y = y0; y < y1; y++) {
    const i = y * w;
    top.fill(0, (i + x0) * P, (i + x1) * P);
    bed.fill(0, (i + x0) * P, (i + x1) * P);
    ht.fill(0, i + x0, i + x1);
    hb.fill(0, i + x0, i + x1);
    for (let x = x0; x < x1; x++) f.mark(i + x, x, y);
  }
  if (!d) return;
  unpack(d, (k, size, get) => {
    void size;
    const to = k < P ? top : bed,
      high = k < P ? ht : hb,
      p = k % P;
    let o = 0;
    for (let y = y0; y < y1; y++)
      for (let i = y * w + x0, e = y * w + x1; i < e; i++) {
        const v = get(o++);
        to[i * P + p] = v;
        high[i] += v;
      }
  });
}
function unpack(d: Tile, each: (k: number, size: number, get: (i: number) => number) => void) {
  const mask = d[0];
  let planes = 0;
  for (let k = 0; k < P * 2; k++) if (mask & (1 << k)) planes++;
  const size = (d.length - HEAD) / planes;
  halves[0] = d[1];
  halves[1] = d[2];
  const s = scale[0];
  let o = HEAD;
  for (let k = 0; k < P * 2; k++) {
    if (!(mask & (1 << k))) continue;
    const from = o;
    each(k, size, (i) => d[from + i] * s);
    o += size;
  }
}

// A whole slab, put away
export type Kept = { w: number; h: number; tiles: Map<number, Tile> };
export function keepAll(f: Field): Kept {
  const tiles = new Map<number, Tile>();
  for (let t = 0; t < count(f); t++) {
    const d = grab(f, t);
    if (d) tiles.set(t, d);
  }
  return { w: f.w, h: f.h, tiles };
}
export function putAll(f: Field, k: Kept) {
  for (const [t, d] of k.tiles) put(f, t, d);
}
// The same paint on a slab of another size: the part of the old slab above `floor` goes, as large as it fits and in the middle, into the part of the new one above `to`.
export function refit(f: Field, k: Kept, floor: number, to: number) {
  const s = Math.min(f.w / k.w, to / floor),
    ox = (f.w - k.w * s) / 2,
    oy = (to - floor * s) / 2,
    thin = Math.sqrt(s), // a smaller picture keeps more of its thickness than its size, or the stone would show through
    n = columns(k),
    many = Math.min(4, Math.max(1, Math.ceil(1 / s))),
    open = new Map<number, Float32Array | null>(),
    cell = (x: number, y: number): [Float32Array, number] | null => {
      const t = Math.floor(y / T) * n + Math.floor(x / T);
      let d = open.get(t);
      if (d === undefined) {
        const from = k.tiles.get(t);
        d = null;
        if (from) {
          const wide = Math.min(k.w - Math.floor(x / T) * T, T),
            all = (d = new Float32Array(T * T * P * 2));
          unpack(from, (plane, size, get) => {
            for (let i = 0; i < size; i++) all[((((i / wide) | 0) * T + (i % wide)) * P * 2 + plane) | 0] = get(i);
          });
        }
        open.set(t, d);
      }
      return d && [d, ((y % T) * T + (x % T)) * P * 2];
    },
    sum = new Float32Array(P * 2),
    y0 = Math.max(0, Math.ceil(oy)),
    y1 = Math.min(f.h, Math.floor(oy + floor * s)),
    x0 = Math.max(0, Math.ceil(ox)),
    x1 = Math.min(f.w, Math.floor(ox + k.w * s));
  let row = -1;
  for (let y = y0; y < y1; y++) {
    const now = Math.floor((y - oy) / s / T);
    if (now !== row) {
      for (const t of open.keys()) if (Math.floor(t / n) < now) open.delete(t);
      row = now;
    }
    for (let x = x0; x < x1; x++) {
      sum.fill(0);
      let some = 0;
      for (let a = 0; a < many; a++)
        for (let b = 0; b < many; b++) {
          // between four cells of the old slab
          const sx = (x + (a + 0.5) / many - ox) / s - 0.5,
            sy = (y + (b + 0.5) / many - oy) / s - 0.5,
            ix = Math.floor(sx),
            iy = Math.floor(sy),
            fx = sx - ix,
            fy = sy - iy;
          for (let q = 0; q < 4; q++) {
            const cx = Math.min(k.w - 1, Math.max(0, ix + (q & 1))),
              cy = Math.min(floor - 1, Math.max(0, iy + (q >> 1))),
              c = cell(cx, cy);
            if (!c) continue;
            const part = ((q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy) * thin) / (many * many);
            for (let i = 0; i < P * 2; i++) {
              const v = c[0][c[1] + i] * part;
              sum[i] += v;
              some += v;
            }
          }
        }
      if (some < 1e-4) continue;
      const i = y * f.w + x;
      let up = 0,
        low = 0;
      for (let p = 0; p < P; p++) {
        up += f.top[i * P + p] = sum[p];
        low += f.bed[i * P + p] = sum[P + p];
      }
      f.ht[i] = up;
      f.hb[i] = low;
      f.mark(i, x, y);
    }
  }
}
