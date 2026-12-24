// node tools/shot.mjs <out.png> <w,h,ratio> <url path> [crop x,y,w,h in page pixels] ["js to run first"]    NOCARD=1 draws on the processor
import { chromium } from 'playwright-core';
const [, , out, size, path = '', crop, js] = process.argv,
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
  p.on('console', (m) => m.type() !== 'debug' && console.log(m.type(), m.text()));
  p.on('pageerror', async (e) => {
    console.log('ERR', e.stack.split('\n').slice(0, 5).join('\n'));
    await b.close();
    process.exit(1);
  });
  await p.goto((process.env.BASE || 'http://127.0.0.1:4401/') + path);
  await p.waitForFunction('window.dollop', null, { timeout: 25000 });
  await p.waitForTimeout(400);
  if (js) console.log(JSON.stringify(await p.evaluate(js)));
  await p.waitForTimeout(150);
  const c = crop && crop !== '-' ? crop.split(',').map(Number) : null;
  await p.screenshot({ path: out, ...(c && { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } }) });
  console.log(JSON.stringify(await p.evaluate('window.took || null')));
} finally {
  await b.close();
}
