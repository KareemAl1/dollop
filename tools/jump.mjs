// Somebody scrolls down fast right after loading, or comes back with the Back button: is a section there, whole, or half made? Every stop is a visit of its own.
// Pictures after 0.4 and 1.5 s, and the words must already stand where they stand in the end. node tools/jump.mjs <folder> [wide|phone|slow] [address]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [, , out, kind = 'wide', url = 'http://127.0.0.1:4402/'] = process.argv,
  small = kind !== 'wide',
  STOPS = ['#work', '.checks', '.light', '.panes', '.steps', '.take', '.end'];
mkdirSync(out, { recursive: true });
let bad = 0;
const ok = (yes, what, more = '') => {
    console.log(yes ? 'ok  ' : 'BAD ', what, more);
    if (!yes) bad++;
  },
  b = await chromium.launch({
    channel: 'chrome',
    args: small
      ? ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio']
      : ['--use-gl=angle', '--use-angle=d3d11-warp-webgl', '--disable-gpu-compositing', '--disable-gpu-rasterization', '--mute-audio'],
  }),
  visit = async () => {
    const c = await b.newContext(
        small
          ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
          : { viewport: { width: 1920, height: 911 } },
      ),
      p = await c.newPage();
    p.on('pageerror', (e) => ok(false, 'page error', e.message));
    if (kind === 'slow') await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 6 });
    return p;
  },
  // where every word stands, and how tall every section is
  places = (p) =>
    p.evaluate(() => {
      const out = {};
      for (const e of document.querySelectorAll('main section,main footer')) {
        const r = e.getBoundingClientRect();
        out['section ' + (e.className || e.id)] = [Math.round(r.top + scrollY), Math.round(r.height)];
      }
      let n = 0;
      for (const e of document.querySelectorAll('main :is(h2,h3,h4,p,button,label,li,a,code,pre)')) {
        const r = e.getBoundingClientRect();
        // the row of colours stays on the screen wherever that is, and the first screen has a life of its own
        if (!r.width || e.closest('.bar,.first,[aria-hidden]')) continue;
        out[`${n++} ${e.textContent.trim().slice(0, 24)}`] = [Math.round(r.left), Math.round(r.top + scrollY)];
      }
      out.all = [document.documentElement.scrollWidth, document.documentElement.scrollHeight];
      return out;
    }),
  moved = (a, z) =>
    Object.keys(z)
      .filter((k) => !a[k] || Math.abs(a[k][0] - z[k][0]) > 1 || Math.abs(a[k][1] - z[k][1]) > 1)
      .map((k) => `${k}: ${a[k]} to ${z[k]}`);
try {
  for (const stop of STOPS) {
    const p = await visit(),
      t0 = Date.now();
    await p.goto(url, { waitUntil: 'commit' });
    await p.waitForLoadState('domcontentloaded');
    await p.evaluate(() => document.fonts.ready.then(() => 0));
    const first = await places(p);
    await p.waitForTimeout(Math.max(0, 1200 - (Date.now() - t0)));
    const t = Date.now();
    await p.evaluate((q) => {
      const y = document.querySelector(q).getBoundingClientRect().top + scrollY - 56;
      scrollTo({ top: y, behavior: 'instant' });
    }, stop);
    const name = `${out}/${kind}-${stop.slice(1)}`;
    await p.waitForTimeout(Math.max(0, 400 - (Date.now() - t)));
    await p.screenshot({ path: `${name}-a.png` });
    const a = Date.now() - t,
      then = await places(p);
    await p.waitForTimeout(Math.max(0, 1500 - (Date.now() - t)));
    await p.screenshot({ path: `${name}-b.png` });
    const at = Date.now() - t;
    await p.waitForTimeout(4000);
    const last = await places(p),
      gone = moved(then, last),
      early = moved(first, last);
    ok(
      !gone.length,
      `${stop}: after 0.4 s every word is where it stays (pictures done after ${a} and ${at} ms)`,
      gone.slice(0, 5).join(' | '),
    );
    // a palette in the address has words of its own
    if (!url.includes('#')) ok(!early.length, `${stop}: and so it was in the page as it came`, early.slice(0, 5).join(' | '));
    await p.context().close();
  }
  // away and back again, at the bottom of the page
  const p = await visit();
  await p.goto(url);
  await p.waitForTimeout(1200);
  await p.evaluate("scrollTo({ top: 1e6, behavior: 'instant' })");
  await p.waitForTimeout(3000);
  const y = await p.evaluate('scrollY');
  await p.goto(new URL('share.jpg', url).href);
  await p.goBack({ waitUntil: 'commit' });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${kind}-back.png` });
  ok(Math.abs((await p.evaluate('scrollY')) - y) < 3, 'Back comes to the same place', `${y} and ${await p.evaluate('scrollY')}`);
} finally {
  await b.close();
}
console.log(bad ? `${bad} BAD` : 'all good');
