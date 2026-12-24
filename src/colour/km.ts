// Kubelka and Munk (1931): what a layer of paint sends back, from how much it soaks up (K) and how much it scatters (S). One wavelength at a time.
// Saunderson (1942) adds the skin of the paint: part of the light bounces off the surface before it ever meets the paint, and part of what comes back
// from inside is turned round at the same surface. The constants are the ones Geldof and others (2018) use for the same paints.
export const K1 = 0.04; // light turned away at the surface, coming in
export const K2 = 0.49; // light turned back at the surface, going out

// thickness x over a ground that sends back g, both seen from inside the paint
export function layer(K: number, S: number, x: number, g: number): number {
  if (S < 1e-7) return g * Math.exp(-2 * K * x);
  const a = 1 + K / S,
    b = Math.sqrt(a * a - 1),
    t = b * S * x;
  if (t < 1e-5) return (g + S * x * (1 - g * a)) / (1 + S * x * (a - g)); // hardly any paint
  if (t > 18) return 1 / (a + b); // so thick that the ground does not matter
  const c = b / Math.tanh(t);
  return (1 - g * (a - c)) / (a - g + c);
}
// inside to outside. gloss: 1 counts the light that bounced off the surface, 0 leaves it out
export const skin = (r: number, gloss = 0) => gloss * K1 + ((1 - K1) * (1 - K2) * r) / (1 - K2 * r);
// outside to inside, gloss counted
export const peel = (r: number) => (r - K1) / ((1 - K1) * (1 - K2) + K2 * (r - K1));
