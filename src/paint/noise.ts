// Smooth, repeatable unevenness. Nothing here is random twice.
const T = 1024,
  table = new Float32Array(T * 2);
let s = 20331;
for (let i = 0; i < T; i++) {
  s = (s * 16807) % 2147483647;
  table[i] = table[i + T] = (s / 2147483647) * 2 - 1;
}
const at = (x: number, y: number) => table[(((x * 157 + y * 311) % T) + T) % T];
export function noise(x: number, y: number): number {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g),
    a = at(i, j),
    b = at(i + 1, j),
    c = at(i, j + 1),
    d = at(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function dice(seed: number) {
  let q = (seed * 7919 + 13) % 2147483647 || 1;
  return () => ((q = (q * 48271) % 2147483647) - 1) / 2147483646;
}
