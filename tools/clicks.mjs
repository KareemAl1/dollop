// node tools/clicks.mjs <out prefix> <w,h,ratio> <path> <ms before> <"js that starts it"> <ms,ms,...>    pictures at given moments after something was done
import { chromium } from 'playwright-core';
const [, , out, size, path, wait, js, times] = process.argv,
  [w, h, d] = size.split(',').map(Number),
  b = await chromium.launch({
    channel: 'chrome',
    args: [
      ...(process.env.NOCARD
        ? ['--use-gl=angle', '--use-angle=d3d11-warp-webgl', '--disable-gpu-compositing', '--disable-gpu-rasterization']
        : ['--use-angle=d3d11', '--ignore-gpu-blocklist']),
      '--mute-audio',
    ],
  });
try {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d || 1 });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text()));
  p.on('pageerror', (e) => console.log('ERR', e.stack.split('\n').slice(0, 5).join('\n')));
  await p.goto((process.env.BASE || 'http://127.0.0.1:4401/') + path);
  await p.waitForFunction('window.dollop', null, { timeout: 25000 });
  await p.waitForTimeout(+wait);
  const r = await p.evaluate(js),
    t0 = Date.now();
  if (r !== undefined && r !== null) console.log(JSON.stringify(r));
  for (const t of times.split(',').map(Number)) {
    await p.waitForTimeout(Math.max(0, t - (Date.now() - t0)));
    const at = Date.now() - t0;
    await p.screenshot({ path: `${out}${String(t).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 88 });
    console.log(t, 'at', at);
  }
} finally {
  await b.close();
}
