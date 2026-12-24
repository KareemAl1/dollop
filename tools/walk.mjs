// node tools/walk.mjs <folder/prefix> <w,h,ratio> <url path> "js to run first" <css selectors, comma separated>   one picture of the window at each of these places, as somebody sees them who scrolls down
import { chromium } from 'playwright-core';
const [, , out, size, path = '', js = '', where = '#work,.checks,.light,.panes,.steps,.method,.take,.end'] = process.argv,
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
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d || 1, hasTouch: w < 900 });
  p.on('console', (m) => m.type() !== 'debug' && !/vite/.test(m.text()) && console.log(m.type(), m.text()));
  p.on('pageerror', (e) => console.log('ERR', e.stack.split('\n').slice(0, 5).join('\n')));
  // what the browser remembers from the last visit, as JSON
  if (process.env.KEPT) await p.addInitScript((v) => localStorage.setItem('dollop', v), process.env.KEPT);
  await p.goto((process.env.BASE || 'http://127.0.0.1:4401/') + path);
  await p.waitForFunction("window.dollop || document.querySelector('.sorry')", null, { timeout: 25000 });
  await p.waitForTimeout(900);
  if (js) console.log(JSON.stringify(await p.evaluate(js)));
  const wide = await p.evaluate('[document.documentElement.scrollWidth, innerWidth]');
  if (wide[0] > wide[1]) console.log('TOO WIDE', wide);
  for (const q of where.split(',')) {
    await p.evaluate((q) => {
      const e = document.querySelector(q),
        bar = document.querySelector('.bar').offsetHeight;
      scrollTo({ top: e.getBoundingClientRect().top + scrollY - bar, behavior: 'instant' });
    }, q);
    await p.waitForTimeout(+(process.env.WAIT || 2600));
    await p.screenshot({ path: `${out}${q.replace(/\W/g, '')}.png` });
  }
} finally {
  await b.close();
}
