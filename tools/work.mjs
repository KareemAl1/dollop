// node tools/work.mjs    does somebody's work survive? Undo, redo, another window size and back, closing the page, a cleaned slab
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] }),
  BASE = process.env.BASE || 'http://127.0.0.1:4401/';
let bad = 0;
const check = (name, ok, more = '') => {
  if (!ok) bad++;
  console.log(ok ? 'ok ' : 'BAD', name, more);
};
// the slab as numbers: how much paint in each of 16 by 9 fields, of each paint
const LOOK = `(() => { const f = dollop.field, out = new Array(16*9*8).fill(0); for (let y=0;y<f.h;y++) for (let x=0;x<f.w;x++) { const i=y*f.w+x; if (f.ht[i]+f.hb[i]===0) continue; const o=(Math.floor(y/f.h*9)*16+Math.floor(x/f.w*16))*8; for (let p=0;p<8;p++) out[o+p]+=f.top[i*8+p]+f.bed[i*8+p]; } return out; })()`,
  far = (a, c) => {
    let d = 0,
      s = 0;
    a.forEach((v, i) => {
      d += Math.abs(v - c[i]);
      s += Math.max(v, c[i]);
    });
    return d / s;
  };
try {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 860 } }),
    p = await ctx.newPage(),
    errors = [];
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)));
  const start = async (q = '') => {
      await p.goto(BASE + q);
      await p.waitForFunction('window.dollop && !dollop.laying', null, { timeout: 25000 });
      await p.waitForTimeout(500);
    },
    pull = async (x, y, X, Y) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(X, Y, { steps: 24 });
      await p.mouse.up();
      await p.waitForTimeout(900);
    },
    say = (t) => p.getByRole('button', { name: t, exact: true });
  await start('?still&nodab');
  const zero = await p.evaluate(LOOK);
  await pull(500, 300, 1000, 380);
  const one = await p.evaluate(LOOK);
  await pull(900, 150, 850, 560);
  const two = await p.evaluate(LOOK);
  check(
    'two pulls change something',
    far(zero, one) > 0.005 && far(one, two) > 0.005,
    `${far(zero, one).toFixed(4)} ${far(one, two).toFixed(4)}`,
  );
  check('the line stays the one of this slab', /blue and yellow/i.test(await p.locator('.hint').innerText()));
  await say('Undo').click();
  check('undo one', far(one, await p.evaluate(LOOK)) < 2e-4, far(one, await p.evaluate(LOOK)).toExponential(1));
  await say('Undo').click();
  check('undo both', far(zero, await p.evaluate(LOOK)) < 2e-4, far(zero, await p.evaluate(LOOK)).toExponential(1));
  await say('Redo').click();
  await say('Redo').click();
  check('redo both', far(two, await p.evaluate(LOOK)) < 2e-4, far(two, await p.evaluate(LOOK)).toExponential(1));
  await p.setViewportSize({ width: 1180, height: 760 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'shots/g2/work-small.png' });
  const small = await p.evaluate(LOOK);
  check('smaller window keeps the paint', far(two, small) < 0.9, far(two, small).toFixed(3));
  await p.setViewportSize({ width: 1500, height: 860 });
  await p.waitForTimeout(1500);
  check('and back, exactly', far(two, await p.evaluate(LOOK)) < 2e-4, far(two, await p.evaluate(LOOK)).toExponential(1));
  await pull(300, 200, 420, 600);
  const three = await p.evaluate(LOOK);
  await p.mouse.click(1000, 380);
  await p.waitForTimeout(3500);
  const left = await p.evaluate('dollop.unsaved?.size');
  console.log('squares still to be written:', left);
  await start();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'shots/g2/work-again.png' });
  const again = await p.evaluate(LOOK);
  check('there again after closing the page', far(three, again) < 2e-4, far(three, again).toExponential(1));
  await say('Clean slab').click();
  await p.waitForTimeout(8000);
  await p.screenshot({ path: 'shots/g2/work-clean.png' });
  check('another word on a clean slab', far(three, await p.evaluate(LOOK)) > 0.5);
  await say('Undo').click();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'shots/g2/work-back.png' });
  check('a cleaned slab comes back', far(three, await p.evaluate(LOOK)) < 2e-4, far(three, await p.evaluate(LOOK)).toExponential(1));
  check('no errors', !errors.length, errors.join('\n'));
} finally {
  await b.close();
}
process.exit(bad ? 1 : 0);
