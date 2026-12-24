// One gesture, picture by picture, with the clock standing still in between.
// node tools/film.mjs <out folder> <w,h,ratio> <path> <gesture> [every n-th picture] [crop x,y,w,h]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
const [, , out, size, path, name, every = '4', crop] = process.argv,
  [w, h, d] = size.split(',').map(Number);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d || 1 });
  p.on('pageerror', async (e) => {
    console.log('ERR', e.stack.split('\n').slice(0, 5).join('\n'));
    await b.close();
    process.exit(1);
  });
  await p.goto('http://127.0.0.1:4401/' + path);
  await p.waitForFunction('window.dollop', null, { timeout: 25000 });
  await p.waitForTimeout(300);
  const c = crop ? crop.split(',').map(Number) : null,
    G = JSON.parse(readFileSync(new URL('./gestures.json', import.meta.url)))[name];
  // a gesture is a list of [seconds, what, x, y]; between two points the hand goes evenly
  let t = 0,
    n = 0,
    at = [G[0][2], G[0][3]];
  for (const [sec, what, x, y, z] of G) {
    const steps = Math.max(1, Math.round(sec * 60)),
      from = at;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps,
        X = from[0] + ((x ?? from[0]) - from[0]) * u,
        Y = from[1] + ((y ?? from[1]) - from[1]) * u;
      await p.evaluate(
        ([what, X, Y, first, z, blade]) => {
          const e = window.dollop;
          Object.assign(e.knife, blade);
          if (first && what === 'edge') e.edge = !!z;
          if (first && what === 'down') e.press(X, Y);
          else if (first && what === 'up') e.release();
          else if (first && what === 'squeeze') e.squeeze(z, X, Y);
          else if (first && what === 'stop') e.stopSqueeze();
          else if (what === 'to' || what === 'arc') e.move(X, Y);
          e.tick(1 / 60);
        },
        [what, X, Y, k === 1, z, JSON.parse(process.env.BLADE || '{}')], // another blade, to try things
      );
      if (n % +every === 0)
        await p.screenshot({
          path: `${out}/${String(n).padStart(4, '0')}.png`,
          ...(c && { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } }),
        });
      n++;
      t += 1 / 60;
    }
    if (x !== undefined) at = [x, y];
  }
  await p.screenshot({ path: `${out}/last.png`, ...(c && { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } }) });
  console.log(n, 'pictures,', t.toFixed(2), 's');
} finally {
  await b.close();
}
