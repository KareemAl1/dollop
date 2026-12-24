// Pictures a second without a graphics card, as in a Chrome with "Use graphics acceleration" switched off. A real window, a real mouse, under a minute.
// node tools/nocard.mjs [w,h,ratio] [url]    CARD=1 with the card, for comparison
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
const [w, h, d] = (process.argv[2] || '1920,911,1').split(',').map(Number),
  busy = () => {
    try {
      return execSync('powershell -NoProfile -Command "(Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average"')
        .toString()
        .trim();
    } catch {
      return '?';
    }
  };
console.log(`${w}x${h} at ${d || 1}. The PC was`, busy(), '% busy before');
const b = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    ...(process.env.CARD
      ? []
      : ['--use-gl=angle', '--use-angle=d3d11-warp-webgl', '--disable-gpu-compositing', '--disable-gpu-rasterization']),
    '--mute-audio',
    '--window-position=-6000,0',
    `--window-size=${w + 40},${h + 160}`,
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
  ],
});
try {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d || 1 });
  p.on('pageerror', (e) => console.log('ERR', e.stack));
  await p.goto(process.argv[3] || 'http://127.0.0.1:4401/');
  await p.waitForFunction('window.dollop && window.dollop.time > 0.5', null, { timeout: 40000 });
  await p.waitForFunction('!window.dollop.laying', null, { timeout: 40000 });
  await p.waitForTimeout(1200);
  await p.evaluate(() => {
    window.__t = [];
    window.ms ??= [];
    const e = window.dollop,
      go = e.tick.bind(e);
    e.tick = (dt) => {
      const a = performance.now(),
        r = go(dt);
      window.ms.push(performance.now() - a);
      return r;
    };
    let l = performance.now();
    const f = (t) => {
      window.__t.push(t - l);
      l = t;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const part = async (name, go) => {
      await p.evaluate(() => ((window.__t.length = 0), (window.ms.length = 0)));
      await go();
      const { t, ms } = await p.evaluate(() => ({ t: window.__t.slice(), ms: window.ms.slice() }));
      t.sort((a, c) => a - c);
      ms.sort((a, c) => a - c);
      const sum = t.reduce((a, c) => a + c, 0),
        worst = t.slice(-Math.max(1, Math.ceil(t.length / 20)));
      console.log(
        `${name.padEnd(34)} ${((1000 * t.length) / sum).toFixed(0).padStart(3)} a second, slowest twentieth ${(1000 / (worst.reduce((a, c) => a + c, 0) / worst.length)).toFixed(0)}, our part of a picture ${(ms[ms.length >> 1] ?? 0).toFixed(1)} ms, nine in ten under ${(ms[Math.floor(ms.length * 0.9)] ?? 0).toFixed(1)}, the most ${(ms.at(-1) ?? 0).toFixed(0)}; longest waits ${t
          .slice(-6)
          .map((v) => v.toFixed(0))
          .join(' ')}`,
      );
    },
    line = async (a, c, ms) => {
      const n = Math.round(ms / 14),
        t0 = Date.now();
      for (let k = 1; k <= n; k++) {
        await p.mouse.move(a[0] * w + ((c[0] - a[0]) * w * k) / n, a[1] * h + ((c[1] - a[1]) * h * k) / n);
        const late = t0 + (k * ms) / n - Date.now();
        if (late > 1) await new Promise((r) => setTimeout(r, late));
      }
    },
    drag = async (pts, ms) => {
      await p.mouse.move(pts[0][0] * w, pts[0][1] * h);
      await p.mouse.down();
      for (let i = 1; i < pts.length; i++) await line(pts[i - 1], pts[i], ms);
      await p.mouse.up();
    };
  await part('the knife by itself', () => p.waitForTimeout(3500));
  await part('hovering', () => line([0.2, 0.3], [0.7, 0.6], 1800));
  await part('a slow pull', () =>
    drag(
      [
        [0.25, 0.3],
        [0.55, 0.36],
      ],
      3200,
    ),
  );
  await part('a quick pull right across', () =>
    drag(
      [
        [0.05, 0.55],
        [0.95, 0.6],
      ],
      1300,
    ),
  );
  await part('round and round', () =>
    drag(
      [
        [0.7, 0.3],
        [0.78, 0.4],
        [0.7, 0.5],
        [0.62, 0.4],
        [0.7, 0.3],
        [0.78, 0.4],
        [0.7, 0.5],
        [0.62, 0.4],
        [0.7, 0.3],
      ],
      420,
    ),
  );
  // further down: the page scrolling by, the two panes that are drawn at once, and a touch of white on the plate
  const see = async (q) => {
    await p.evaluate(
      (q) => scrollTo({ top: document.querySelector(q).getBoundingClientRect().top + scrollY - 56, behavior: 'instant' }),
      q,
    );
    await p.waitForTimeout(1600);
  };
  await part('scrolling down the page', async () => {
    await p.mouse.move(w * 0.9, h * 0.5);
    for (let i = 0; i < 90; i++) {
      await p.mouse.wheel(0, 60);
      await p.waitForTimeout(16);
    }
  });
  await see('#work');
  await part('a touch more white', async () => {
    await p.getByRole('button', { name: 'A touch more white' }).click();
    await p.waitForTimeout(2600);
  });
  await see('.panes');
  await p.waitForTimeout(4500);
  await part('a pull in the two panes', () =>
    drag(
      [
        [0.2, 0.25],
        [0.8, 0.28],
      ],
      1800,
    ),
  );
  console.log('and', busy(), '% busy at the end');
} finally {
  await b.close();
}
