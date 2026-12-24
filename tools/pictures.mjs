// node tools/pictures.mjs    makes the pictures the page is served with, out of its own paint: the still slab, the share picture and the icon (dev server on 4401)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
const b = await chromium.launch({
    channel: 'chrome',
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb'],
  }),
  tmp = process.env.TEMP;
const open = async (w, h, d, path) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://127.0.0.1:4401/' + path);
  await p.waitForFunction('window.dollop');
  await p.addStyleTag({
    content: '.bar{display:none!important}.first{height:100vh!important;min-height:0!important}.tray>*{visibility:hidden}',
  });
  await p.waitForTimeout(700);
  return p;
};
const webp = (from, to, q) =>
  execFileSync('python', ['-c', `from PIL import Image; Image.open(r'${from}').convert('RGB').save(r'${to}', quality=${q}, method=6)`]);
try {
  for (const [name, w, h, d] of [
    ['slab', 1920, 855, 1],
    ['slab-tall', 390, 792, 2],
  ]) {
    const p = await open(w, h, d, '?still&srgb');
    await p.evaluate(
      'window.dollop.tubes = [], window.dollop.turnOver({ ...window.dollop.scene, auto: undefined }, true), window.dollop.leave()',
    );
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${tmp}/${name}.png` });
    webp(`${tmp}/${name}.png`, `public/${name}.webp`, 82);
    await p.close();
  }
  // the word with one pull through it, and the knife still in the paint
  const s = await open(1200, 630, 1, '?still&nodab&srgb');
  await s.addStyleTag({ content: '.tray{height:0!important;padding:0!important}' });
  await s.evaluate('(()=>{const e=window.dollop;e.room=22;e.tubes=[];e.turnOver({ ...e.scene, auto: undefined }, true);})()');
  await s.waitForTimeout(300);
  await s.mouse.move(235, 250);
  await s.mouse.down();
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    await s.mouse.move(235 + 640 * t, 250 + 90 * Math.sin(t * 4.4) + 60 * t);
    await s.waitForTimeout(9);
  }
  await s.waitForTimeout(260);
  await s.screenshot({ path: `${tmp}/share.png` });
  execFileSync('python', [
    '-c',
    `from PIL import Image; Image.open(r'${tmp}/share.png').convert('RGB').save('public/share.jpg', quality=90, subsampling=0)`,
  ]);
  await s.close();
  // a D, loaded with everything the word goes through
  const i = await open(110, 110, 3, '?still&nodab&srgb');
  await i.evaluate(`(async()=>{
    const { wordScene } = await import('/src/scenes.ts'), e = window.dollop, m = (...p) => p,
      bands = [[m(0,0,0,0,0,1,0,0),3],[m(0,2,0,0,0,1,0,0),3],[m(0,1,0,0,0,0,0,0),3]];
    e.tubes = []; e.room = -8;
    e.turnOver(wordScene({ line:'', word:['D'], tall:['D'], stone:'pale', letters:[bands] }), true);
  })()`);
  await i.waitForTimeout(500);
  await i.screenshot({ path: `${tmp}/icon.png` });
  execFileSync('python', [
    '-c',
    `from PIL import Image; Image.open(r'${tmp}/icon.png').convert('RGB').crop((24,24,306,306)).resize((192,192), Image.LANCZOS).save('public/icon.png', optimize=True)`,
  ]);
} finally {
  await b.close();
}
