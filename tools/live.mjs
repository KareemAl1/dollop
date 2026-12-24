// The page as a visitor gets it, without a graphics card, with a real mouse, keys and fingers. Under a minute.
// node tools/live.mjs <out folder> [address]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2],
  url = process.argv[3] || 'http://127.0.0.1:4402/',
  bad = [],
  check = (what, ok, more = '') => (console.log(ok ? 'ok  ' : 'BAD ', what, more), ok || (process.exitCode = 1));
mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=d3d11-warp-webgl', '--disable-gpu-compositing', '--disable-gpu-rasterization', '--mute-audio'],
});
const hear = (p) => {
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && bad.push(m.text()));
  p.on('pageerror', (e) => bad.push(e.stack));
};
try {
  let p = await b.newPage({ viewport: { width: 1920, height: 911 } });
  hear(p);
  const t0 = Date.now();
  await p.goto(url);
  await p.waitForFunction('window.dollop');
  console.log('     the engine is there after', Date.now() - t0, 'ms');
  await p.waitForTimeout(700);
  await p.screenshot({ path: out + '/1-laying.png' });
  await p.waitForFunction('!dollop.laying', null, { timeout: 20000 });
  console.log('     the word is on after', Date.now() - t0, 'ms');
  await p.waitForTimeout(5200);
  await p.screenshot({ path: out + '/2-idle.png' });
  // a pull with the mouse
  await p.mouse.move(300, 300);
  await p.mouse.down();
  await p.mouse.move(1500, 420, { steps: 60 });
  const mid = await p.evaluate('({shown: dollop.hand.shown, lift: dollop.hand.lift, load: dollop.knife.carried})');
  check('the knife shows and carries paint in a pull', mid.shown > 0.9 && mid.load > 100, JSON.stringify(mid));
  await p.screenshot({ path: out + '/3-pull.png' });
  await p.mouse.up();
  await p.waitForTimeout(500);
  // a tap takes a colour
  await p.mouse.click(900, 360);
  await p.waitForTimeout(300);
  const said = await p.locator('.tray').innerText();
  check('a tap on the paint takes a colour', /#[0-9a-f]{6}/i.test(said), said.replace(/\s+/g, ' ').slice(0, 200));
  // on bare stone it takes nothing
  const row = () => p.locator('.bar li').count(),
    n = await row();
  await p.mouse.click(1890, 700);
  check('a tap on bare stone takes nothing', (await row()) === n, n + ' in the row');
  // paint from a tube
  const tube = await p.locator('.tube').nth(2).boundingBox(),
    much = () => p.evaluate('dollop.field.bed.reduce((a, v) => a + v, 0) + dollop.field.top.reduce((a, v) => a + v, 0)'),
    was = await much();
  await p.mouse.move(tube.x + tube.width / 2, tube.y + 20);
  await p.mouse.down();
  await p.mouse.move(1120, 480, { steps: 12 });
  await p.waitForTimeout(900);
  await p.mouse.up();
  await p.waitForTimeout(500);
  check('a tube gives paint', (await much()) > was * 1.0005);
  await p.screenshot({ path: out + '/4-tube.png' });
  // keys
  await p.locator('.first .slab').focus();
  await p.keyboard.down('Space');
  await p.waitForTimeout(150);
  await p.keyboard.down('ArrowLeft');
  await p.waitForTimeout(700);
  const key = await p.evaluate('dollop.knife.carried');
  await p.keyboard.up('ArrowLeft');
  await p.keyboard.up('Space');
  check('the keys pull the knife', key > 20, key.toFixed(0));
  await p.waitForTimeout(300);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  await p.screenshot({ path: out + '/5-keys.png' });
  await p.getByRole('button', { name: /clean/i }).click();
  await p.waitForTimeout(700);
  await p.screenshot({ path: out + '/5-scraper.png' });
  await p.waitForFunction('dollop.laying', null, { timeout: 8000 }).catch(() => null);
  check('the scraper brings the next slab, with a word of its own', await p.evaluate('dollop.laying && dollop.scene.stone !== "pale"'));
  await p.close();
  // fingers
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  p = await c.newPage();
  hear(p);
  await p.goto(url);
  await p.waitForFunction('window.dollop && !dollop.laying && dollop.time > 1', null, { timeout: 30000 });
  await p.waitForTimeout(600);
  const s = await c.newCDPSession(p),
    touch = (type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  await touch('touchStart', [70, 200]);
  for (let i = 1; i <= 30; i++) {
    await touch('touchMove', [70 + i * 8, 200 + i * 9]);
    await p.waitForTimeout(14);
  }
  await p.screenshot({ path: out + '/6-finger.png' });
  await touch('touchEnd');
  await p.waitForTimeout(500);
  await touch('touchStart', [200, 350]);
  await touch('touchEnd');
  await p.waitForTimeout(300);
  check('a finger takes a colour', /#[0-9a-f]{6}/i.test(await p.locator('.tray').innerText()));
  const before = await much();
  await touch('touchStart', [200, 600]);
  for (let i = 1; i <= 14; i++) {
    await touch('touchMove', [200 + (i % 2), 600 - i * 24]);
    await p.waitForTimeout(16);
  }
  await touch('touchEnd');
  await p.waitForTimeout(500);
  check('a finger that goes up scrolls', (await p.evaluate('scrollY')) > 200, String(await p.evaluate('scrollY')));
  check('and leaves the paint alone', Math.abs((await much()) - before) < 1 && !(await p.evaluate('dollop.cutting')));
  check('nothing sticks out sideways', await p.evaluate('document.documentElement.scrollWidth <= innerWidth'));
  await p.screenshot({ path: out + '/7-finger-colour.png' });
  check('nothing complains', !bad.length, bad.join('\n').slice(0, 1500));
} finally {
  await b.close();
}
