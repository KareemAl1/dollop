// The pictures somebody should look at first, made with a real mouse and a real finger. node tools/gate.mjs <folder> [address]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2],
  url = process.argv[3] || 'http://127.0.0.1:4402/',
  only = process.argv[4] || '',
  b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
mkdirSync(out, { recursive: true });
const open = async (o) => {
    const c = await b.newContext(o),
      p = await c.newPage();
    p.on('pageerror', (e) => console.log('ERR', e.stack));
    p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text()));
    await p.goto(url);
    await p.waitForFunction('window.dollop && !dollop.laying', null, { timeout: 40000 });
    return p;
  },
  see = async (p, q, more = 0) => {
    await p.evaluate(
      ([q, more]) =>
        scrollTo({
          top: document.querySelector(q).getBoundingClientRect().top + scrollY - document.querySelector('.bar').offsetHeight + more,
          behavior: 'instant',
        }),
      [q, more],
    );
    await p.waitForTimeout(q === '.panes' ? 7500 : 4200);
  },
  pic = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
try {
  if (!only || only === 'wide') {
    const p = await open({ viewport: { width: 1920, height: 911 } });
    await p.waitForTimeout(5200);
    await pic(p, '1-first-screen-1920');
    await p.mouse.move(560, 260);
    await p.mouse.down();
    await p.mouse.move(1370, 330, { steps: 46 });
    await pic(p, '2-mid-pull-1920');
    await p.mouse.move(1500, 340, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(700);
    // a palette off the slab, one tap each
    for (const [x, y] of [
      [250, 400],
      [505, 128],
      [1690, 500],
      [1010, 560],
      [840, 300],
    ]) {
      await p.mouse.click(x, y);
      await p.waitForTimeout(350);
    }
    await p.waitForTimeout(600);
    await pic(p, '3-taken-1920');
    await see(p, '#work');
    await pic(p, '4-shop-1920');
    await see(p, '.checks');
    await pic(p, '4b-checks-1920');
    await see(p, '.light');
    await pic(p, '5a-paint-and-light-1920');
    await see(p, '.panes');
    await pic(p, '5b-panes-1920');
    await see(p, '.steps');
    await pic(p, '5-steps-1920');
    await see(p, '.take');
    await pic(p, '6-take-it-1920');
    await see(p, '.end');
    await pic(p, '7-ending-1920');
    await p.context().close();
  }
  if (!only || only === 'slabs') {
    const p = await open({ viewport: { width: 1920, height: 911 } });
    await p.waitForTimeout(4000);
    await pic(p, 'slab-1');
    for (const n of [2, 3]) {
      await p.getByRole('button', { name: 'Clean slab' }).click();
      if (n === 2) {
        await p.waitForTimeout(720);
        await pic(p, 'slab-scraper');
      }
      await p.waitForTimeout(1500);
      await p.waitForFunction('!dollop.laying', null, { timeout: 40000 });
      await p.waitForTimeout(6000);
      await pic(p, 'slab-' + n);
    }
    await p.context().close();
  }
  if (!only || only === 'phone') {
    const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }),
      s = await p.context().newCDPSession(p),
      touch = (type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 0 })) });
    await p.waitForTimeout(5200);
    await pic(p, '8-phone-first-390');
    // a tube, held
    const t = await p.locator('.tube').nth(4).boundingBox();
    await touch('touchStart', [t.x + t.width / 2, t.y + 16]);
    await p.waitForTimeout(500);
    await pic(p, '8b-phone-tube-held-390');
    await touch('touchEnd');
    await p.waitForTimeout(500);
    await p.getByRole('button', { name: 'Undo' }).tap();
    await p.waitForTimeout(300);
    await touch('touchStart', [60, 230]);
    for (let i = 1; i <= 34; i++) {
      await touch('touchMove', [60 + i * 8, 230 + i * 3]);
      await p.waitForTimeout(14);
    }
    await touch('touchEnd');
    await p.waitForTimeout(600);
    for (const [x, y] of [
      [150, 90],
      [330, 60],
      [100, 350],
      [60, 470],
      [330, 430],
    ]) {
      await p.touchscreen.tap(x, y);
      await p.waitForTimeout(400);
    }
    await pic(p, '9a-phone-taken-390');
    await see(p, '#work');
    await pic(p, '9-phone-palette-390');
    for (const q of ['.shop', '.checks', '.light', '.panes', '.steps', '.take', '.end']) {
      await see(p, q);
      await pic(p, `p-${q.slice(1)}-390`);
    }
    await p.context().close();
  }
} finally {
  await b.close();
}
