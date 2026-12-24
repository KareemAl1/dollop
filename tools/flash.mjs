// Does anything flash? node tools/flash.mjs film ...   (films come from tools/record.mjs)
// A flash is a pair of opposite changes in relative luminance of a tenth or more, the darker side below 0.8 (WCAG 2.2, criterion 2.3.1). It is counted in every
// block of a quarter of a 341 by 256 window, the size that rule names on a screen of 1024 by 768, and the most in any one second is said. Three is the limit.
import { spawn } from 'node:child_process';
const W = 1024,
  H = 640,
  BW = 171,
  BH = 128,
  FPS = 60,
  NX = Math.floor(W / BW),
  NY = Math.floor(H / BH),
  curve = Float32Array.from({ length: 256 }, (_, c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
for (const film of process.argv.slice(2)) {
  const light = Array.from({ length: NX * NY }, () => []),
    size = W * H * 3,
    f = spawn('ffmpeg', [
      '-loglevel',
      'error',
      '-i',
      film,
      '-vf',
      `scale=${W}:${H}`,
      '-r',
      `${FPS}`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-',
    ]);
  let rest = Buffer.alloc(0),
    n = 0;
  for await (const part of f.stdout) {
    rest = Buffer.concat([rest, part]);
    for (; rest.length >= size; rest = rest.subarray(size), n++) {
      const sum = new Float64Array(NX * NY);
      for (let y = 0; y < NY * BH; y += 2)
        for (let x = 0; x < NX * BW; x += 2) {
          const i = 3 * (y * W + x);
          sum[((y / BH) | 0) * NX + ((x / BW) | 0)] += 0.2126 * curve[rest[i]] + 0.7152 * curve[rest[i + 1]] + 0.0722 * curve[rest[i + 2]];
        }
      sum.forEach((v, b) => light[b].push(v / ((BW * BH) / 4)));
    }
  }
  let worst = 0,
    where = '',
    jump = 0;
  light.forEach((q, b) => {
    // walk along and note every place where it turns round after a change of a tenth
    const turns = [];
    let way = 0,
      low = q[0],
      high = q[0];
    for (let t = 1; t < n; t++) {
      if (way !== -1) high = Math.max(high, q[t]);
      if (way !== 1) low = Math.min(low, q[t]);
      if (way !== -1 && high - q[t] >= 0.1 && q[t] < 0.8) {
        turns.push(t);
        way = -1;
        low = q[t];
      } else if (way !== 1 && q[t] - low >= 0.1 && low < 0.8) {
        turns.push(t);
        way = 1;
        high = q[t];
      }
    }
    for (const t of turns) {
      const k = turns.filter((s) => s >= t && s < t + FPS).length >> 1;
      if (k > worst) [worst, where] = [k, `, at ${(t / FPS).toFixed(1)} s, ${b % NX} across and ${(b / NX) | 0} down`];
    }
  });
  for (let t = 1; t < n; t++) jump = Math.max(jump, Math.abs(light.reduce((a, q) => a + q[t] - q[t - 1], 0) / light.length));
  console.log(
    `${film}, ${(n / FPS).toFixed(1)} s: at most ${worst} flashes in any second${where}. From one picture to the next the whole screen changes by ${jump.toFixed(3)} at most`,
  );
}
