// How long the first touch waits: from the mouse button to the end of the next picture, and what the sound costs. Without a card.
import { chromium } from 'playwright-core';
const b = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--use-gl=angle',
    '--use-angle=d3d11-warp-webgl',
    '--disable-gpu-compositing',
    '--disable-gpu-rasterization',
    '--mute-audio',
    '--window-position=-6000,0',
    '--window-size=2600,1460',
    '--disable-features=CalculateNativeWinOcclusion',
  ],
});
try {
  const p = await b.newPage({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1.5 });
  await p.goto(process.argv[2] || 'http://127.0.0.1:4401/');
  await p.waitForFunction('window.dollop && !dollop.laying && dollop.time > 1', null, { timeout: 40000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    window.got = [];
    addEventListener(
      'pointerdown',
      () => {
        const t = performance.now();
        requestAnimationFrame(() => setTimeout(() => got.push(Math.round(performance.now() - t))));
      },
      true,
    );
  });
  for (let i = 0; i < 4; i++) {
    await p.mouse.move(300 + i * 300, 500);
    await p.waitForTimeout(200);
    await p.mouse.down();
    await p.mouse.move(400 + i * 300, 520, { steps: 6 });
    await p.waitForTimeout(150);
    await p.mouse.up();
    await p.waitForTimeout(300);
  }
  console.log('from the button to the end of the next picture, ms:', (await p.evaluate('got')).join(', '));
} finally {
  await b.close();
}
