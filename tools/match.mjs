// Is the colour that is taken the colour that is seen? Reads the screen in flat places of the word and compares it with the hex of the recipe there.
import { chromium } from 'playwright-core';
import { decode, deltaE, lab, mul, SRGB_TO_XYZ } from '../src/colour/cie.ts';
const L = (c) =>
    lab(
      mul(
        SRGB_TO_XYZ,
        c.map((v) => decode(v / 255)),
      ),
    ),
  b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 911 } });
  await p.goto((process.env.BASE || 'http://127.0.0.1:4401/') + '?still&stop&nodab');
  await p.waitForFunction('window.dollop');
  await p.waitForTimeout(400);
  await p.evaluate('dollop.tick(1 / 60)');
  const shot = (await p.screenshot()).toString('base64'),
    got = await p.evaluate(async (shot) => {
      const im = new Image();
      im.src = 'data:image/png;base64,' + shot;
      await im.decode();
      const c = new OffscreenCanvas(im.width, im.height).getContext('2d');
      c.drawImage(im, 0, 0);
      const e = window.dollop,
        f = e.field,
        out = [];
      for (let y = 40; y < 780; y += 23)
        for (let x = 30; x < 1890; x += 29) {
          const h = (a, b) => f.height((x + a) / e.cell, (y + b) / e.cell);
          let rough = 0;
          for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) rough = Math.max(rough, Math.abs(h(a, b) - h(0, 0)));
          if (h(0, 0) < 4 || rough > 0.75) continue;
          e.pick(x / e.cell, y / e.cell);
          await new Promise((r) => setTimeout(r, 25));
          const d = c.getImageData(x - 1, y - 1, 3, 3).data,
            s = [0, 1, 2].map((k) => Array.from({ length: 9 }, (_, i) => d[i * 4 + k]).reduce((a, v) => a + v, 0) / 9);
          out.push({ x, y, s, hex: document.querySelector('.tray').innerText.match(/#[0-9a-f]{6}/i)?.[0] });
          if (out.length > 150) return out;
        }
      return out;
    }, shot),
    e = got
      .map((g) => ({ ...g, e: deltaE(L(g.s), L([1, 3, 5].map((i) => parseInt(g.hex.slice(i, i + 2), 16)))) }))
      .sort((a, b) => a.e - b.e);
  console.log(
    e.length,
    'flat places: middle',
    e[e.length >> 1].e.toFixed(1),
    'nine in ten under',
    e[Math.floor(e.length * 0.9)].e.toFixed(1),
    'CIEDE2000',
  );
  for (const g of e.slice(-4)) console.log(g.x, g.y, g.s.map(Math.round).join(' '), g.hex, g.e.toFixed(1));
} finally {
  await b.close();
}
