// From a spectrum to numbers a screen understands, and the distance between two colours the way the eye sees it. CIE 1931 observer, D65.
export type RGB = [number, number, number];
export type Lab = [number, number, number];
export const D65: RGB = [0.950456, 1, 1.089058];

export const XYZ_TO_SRGB = [3.2404542, -1.5371385, -0.4985314, -0.969266, 1.8760108, 0.041556, 0.0556434, -0.2040259, 1.0572252];
export const XYZ_TO_P3 = [2.4934969, -0.9313836, -0.4027108, -0.829489, 1.7626641, 0.0236247, 0.0358458, -0.0761724, 0.9568845];
export const SRGB_TO_XYZ = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.072175, 0.0193339, 0.119192, 0.9503041];

export const mul = (m: number[], v: ArrayLike<number>): RGB => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
export const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
export const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

export function lab(xyz: ArrayLike<number>): Lab {
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116),
    x = f(xyz[0] / D65[0]),
    y = f(xyz[1] / D65[1]),
    z = f(xyz[2] / D65[2]);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// CIEDE2000, after Sharma, Wu and Dalal (2005), whose test pairs are in the tests
export function deltaE(a: Lab, b: Lab): number {
  const rad = Math.PI / 180,
    c7 = (v: number) => Math.sqrt(v ** 7 / (v ** 7 + 25 ** 7)),
    cab = (Math.hypot(a[1], a[2]) + Math.hypot(b[1], b[2])) / 2,
    g = 0.5 * (1 - c7(cab)),
    a1 = a[1] * (1 + g),
    a2 = b[1] * (1 + g),
    c1 = Math.hypot(a1, a[2]),
    c2 = Math.hypot(a2, b[2]),
    hue = (y: number, x: number) => (x === 0 && y === 0 ? 0 : (Math.atan2(y, x) / rad + 360) % 360),
    h1 = hue(a[2], a1),
    h2 = hue(b[2], a2),
    dL = b[0] - a[0],
    dC = c2 - c1;
  let dh = 0,
    hm = h1 + h2;
  if (c1 * c2 !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
    if (Math.abs(h1 - h2) <= 180) hm = (h1 + h2) / 2;
    else hm = h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  }
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * rad),
    L = (a[0] + b[0]) / 2,
    C = (c1 + c2) / 2,
    T =
      1 -
      0.17 * Math.cos((hm - 30) * rad) +
      0.24 * Math.cos(2 * hm * rad) +
      0.32 * Math.cos((3 * hm + 6) * rad) -
      0.2 * Math.cos((4 * hm - 63) * rad),
    sL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2),
    sC = 1 + 0.045 * C,
    sH = 1 + 0.015 * C * T,
    rT = -Math.sin(2 * 30 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad) * 2 * c7(C);
  return Math.sqrt((dL / sL) ** 2 + (dC / sC) ** 2 + (dH / sH) ** 2 + rT * (dC / sC) * (dH / sH));
}
