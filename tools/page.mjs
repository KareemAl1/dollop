// node tools/page.mjs    walks through everything a visitor can do that is not paint, and says what does not hold. BASE=http://127.0.0.1:4401/ while working
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const base = process.env.BASE || 'http://127.0.0.1:4402/',
  b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const ok = (is, what, more = '') => {
  if (!is) bad++;
  console.log(is ? 'ok  ' : 'BAD ', what, more);
};
const open = async (path = '', size = [1440, 900], kept) => {
  const c = await b.newContext({
      viewport: { width: size[0], height: size[1] },
      permissions: ['clipboard-read', 'clipboard-write'],
      acceptDownloads: true,
      storageState: kept,
    }),
    p = await c.newPage();
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && ok(false, 'console', m.text()));
  p.on('pageerror', (e) => ok(false, 'page error', e.message));
  await p.goto(base + path);
  await p.waitForFunction("window.dollop || document.querySelector('.sorry')");
  await p.waitForTimeout(500);
  return p;
};
const bar = (p) => p.locator('.bar li').evaluateAll((all) => all.map((l) => l.textContent));
try {
  let p = await open('?still&nodab');
  // a colour is taken, and comes into the row
  await p.mouse.click(300, 60);
  await p.waitForTimeout(300);
  ok((await bar(p)).length === 1, 'a tap takes a colour', await bar(p));
  ok(await p.locator('.chip').isVisible(), 'the chip is at the knife');
  await p.mouse.click(1240, 60);
  await p.waitForTimeout(2300);
  ok((await bar(p)).length === 2, 'and a second one', await bar(p));
  ok(!(await p.locator('.chip').count()), 'the chip is gone again');
  // the recipe
  await p.locator('.bar li').first().locator('button').first().click();
  const was = await p.locator('.recipe output').allTextContents(),
    hex = async () => (await p.locator('.bar li.at span').textContent()).trim(),
    h0 = await hex();
  await p.locator('.more button').first().click();
  await p.waitForTimeout(100);
  ok((await hex()) !== h0, 'a touch more white changes the colour', `${h0} ${await hex()}`);
  ok(
    (await p.locator('.recipe [role=status]').textContent()).includes(await hex()),
    'and it is said aloud',
    await p.locator('.recipe [role=status]').textContent(),
  );
  await p.evaluate("document.querySelector('.switches button').click()");
  ok((await p.locator('.recipe output').allTextContents()).join() === was.join(), 'undo gives the old recipe back');
  await p.locator('.recipe li').nth(2).locator('button').nth(1).click();
  ok((await p.locator('.recipe output').nth(2).textContent()) === String(+was[2] + 1), 'a step adds one part');
  // the shop
  await p.locator('.sizes label').nth(2).click();
  ok(/5 kg/.test(await p.locator('.buy').textContent()), 'the size goes onto the button');
  await p.locator('.field input').fill('Kitchen wall');
  await p.locator('.buy').click();
  ok(/Nothing was sent.*Kitchen wall/.test(await p.locator('.answer').textContent()), 'the order says that nothing was sent');
  // files
  for (const [i, sign] of [
    [0, /--[a-z0-9-]+-500: #[0-9a-f]{6};/],
    [1, /@theme \{[^]*--color-[a-z0-9-]+-950: #/],
    [2, /"\$type": "color"/],
    [3, /^GIMP Palette\n/],
  ]) {
    await p.locator('.kinds label').nth(i).click();
    await p.locator('.deed button').first().click();
    await p.waitForTimeout(150);
    // Windows hands copied lines back with \r\n
    const t = (await p.evaluate('navigator.clipboard.readText()')).replaceAll('\r\n', '\n');
    ok(sign.test(t), 'copied', (await p.locator('.deed button').first().textContent()) + ', ' + t.length + ' letters');
    ok(/Copied/.test(await p.locator('.deed span').first().textContent()), 'and it says so');
    if (i === 2) JSON.parse(t);
    const [f] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /^Save it as/ }).click()]);
    ok(readFileSync(await f.path(), 'utf8') === t, 'the saved file is the copied one', f.suggestedFilename());
  }
  await p.getByRole('button', { name: 'Copy a link' }).click();
  await p.waitForTimeout(150);
  const link = await p.evaluate('navigator.clipboard.readText()'),
    [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save the slab' }).click()]);
  ok(d.suggestedFilename() === 'dollop-slab.png', 'the picture is saved', await p.locator('.deed span').last().textContent());
  // the link, in a browser with nothing of its own, and in one with a palette
  const mine = await bar(p),
    q = await open(link.slice(base.length));
  ok((await bar(q)).join() === mine.join(), 'the link brings the palette', link);
  ok(!(await q.locator('.lent').count()), 'and there is nothing to give back');
  await q.context().close();
  const r = await open('?still&nodab');
  await r.mouse.click(300, 60);
  await r.waitForTimeout(300);
  const own = await bar(r);
  await r.goto('about:blank');
  await r.goto(link);
  await r.waitForFunction('window.dollop');
  await r.waitForTimeout(300);
  ok((await bar(r)).join() === mine.join(), 'a link over a palette shows the one in the link');
  await r.locator('.lent button').click();
  ok((await bar(r)).join() === own.join(), 'and gives mine back');
  await r.reload();
  await r.waitForFunction('window.dollop');
  await r.waitForTimeout(300);
  console.log('     after a reload:', (await bar(r)).join(' | '));
  await r.context().close();
  await p.context().close();
  // keyboard
  p = await open('?still&nodab');
  const stops = [];
  for (let i = 0; i < 90; i++) {
    await p.keyboard.press('Tab');
    const at = await p.evaluate(() => {
      const e = document.activeElement,
        r = e.getBoundingClientRect(),
        s = getComputedStyle(e),
        l = e.closest('label') ? getComputedStyle(e.closest('label')) : s;
      return e === document.body
        ? null
        : {
            name: (e.getAttribute('aria-label') || e.textContent || e.closest('label')?.textContent || e.tagName).trim().slice(0, 40),
            seen: r.bottom > 0 && r.top < innerHeight,
            ring: s.outlineStyle !== 'none' || l.outlineStyle !== 'none',
          };
    });
    if (!at) break;
    stops.push(at);
  }
  ok(stops.length > 30, 'the tab key reaches', stops.length + ' places');
  ok(
    stops.every((s) => s.seen),
    'all of them are on the screen when they are reached',
    stops
      .filter((s) => !s.seen)
      .map((s) => s.name)
      .join(', '),
  );
  ok(
    stops.every((s) => s.ring),
    'and all of them show it',
    stops
      .filter((s) => !s.ring)
      .map((s) => s.name)
      .join(', '),
  );
  console.log('    ', stops.map((s) => s.name).join(' > '));
  await p.evaluate('scrollTo(0,0)');
  await p.locator('.first .slab').first().focus();
  const sum = () =>
      p.evaluate(() => {
        let a = 0;
        const h = window.dollop.field.ht;
        for (let i = 0; i < h.length; i += 7) a = (a * 31 + h[i] * 100) % 1e9;
        return a;
      }),
    s0 = await sum();
  await p.keyboard.down(' ');
  await p.keyboard.down('ArrowRight');
  await p.waitForTimeout(700);
  await p.keyboard.up('ArrowRight');
  await p.keyboard.up(' ');
  await p.waitForTimeout(500);
  ok((await sum()) !== s0, 'space and an arrow pull the knife');
  await p.keyboard.down('ArrowLeft');
  await p.waitForTimeout(300);
  await p.keyboard.up('ArrowLeft');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  ok((await bar(p)).length === 1, 'enter takes a colour');
  await p.locator('.bar li button').first().focus();
  await p.keyboard.press('Delete');
  ok((await bar(p)).length === 0 || (await p.locator('.bar.empty').count()) === 1, 'delete takes it out of the row');
  await p.context().close();
  // motion off
  p = await open('');
  await p.evaluate("[...document.querySelectorAll('.switches button')].at(-1).click()");
  await p.waitForTimeout(700);
  const c0 = await sum2(p);
  await p.waitForTimeout(1500);
  ok((await sum2(p)) === c0, 'motion off: nothing goes on by itself');
  await p.reload();
  await p.waitForFunction('window.dollop');
  ok(
    await p.evaluate("document.documentElement.dataset.motion === 'off' && window.dollop.calm && !window.dollop.laying"),
    'it is remembered, and the word is there at once',
  );
  await p.waitForTimeout(600);
  const c1 = await sum2(p);
  await p.waitForTimeout(1200);
  ok((await sum2(p)) === c1, 'and stays as it is');
  await p.context().close();
  // sizes
  for (const [w, h] of [
    [320, 640],
    [360, 740],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1920, 911],
    [2560, 1300],
    [3840, 2160],
  ]) {
    p = await open('?still&nodab', [w, h]);
    for (let y = 0; y < 30; y++) {
      const end = await p.evaluate(
        (h) => (scrollBy({ top: h * 0.8, behavior: 'instant' }), scrollY + innerHeight >= document.documentElement.scrollHeight - 2),
        h,
      );
      await p.waitForTimeout(60);
      if (end) break;
    }
    await p.waitForTimeout(500);
    const found = await p.evaluate(() => {
      const out = [],
        w = document.documentElement.scrollWidth;
      if (w > innerWidth) out.push(`page ${w} wide`);
      for (const e of document.querySelectorAll('main *')) {
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
          s = getComputedStyle(e),
          r = e.getBoundingClientRect();
        if (!own || !r.width || s.visibility === 'hidden' || e.closest('.unseen,h1,pre,noscript,option')) continue;
        if (parseFloat(s.fontSize) < 15) out.push(`small ${s.fontSize} ${e.textContent.trim().slice(0, 24)}`);
        if (r.right > innerWidth + 1 || r.left < -1) out.push(`outside ${e.textContent.trim().slice(0, 24)}`);
        if (e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline' && s.overflow !== 'visible')
          out.push(`cut ${e.textContent.trim().slice(0, 24)}`);
        if (s.overflow === 'hidden' || e.closest('.wall li,.bar li')) {
          const box = e.closest('.wall li,.bar li');
          if (box) {
            const q = box.getBoundingClientRect();
            if (r.right > q.right + 1) out.push(`cut ${e.textContent.trim().slice(0, 24)}`);
          }
        }
      }
      // two texts on top of each other
      const t = [
        ...document.querySelectorAll('main p,main h2,main h3,main button,main label,main a,main li>span,main figcaption,.axis span'),
      ].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.unseen,.dry,.lost');
      });
      for (let i = 0; i < t.length; i++)
        for (let j = i + 1; j < t.length; j++) {
          if (t[i].contains(t[j]) || t[j].contains(t[i])) continue;
          const a = t[i].getBoundingClientRect(),
            b = t[j].getBoundingClientRect(),
            x = Math.min(a.right, b.right) - Math.max(a.left, b.left),
            y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > 3 && y > 5 && !t[i].closest('.bar') && !t[j].closest('.bar'))
            out.push(`over each other: ${t[i].textContent.trim().slice(0, 20)} / ${t[j].textContent.trim().slice(0, 20)}`);
        }
      return [...new Set(out)];
    });
    ok(!found.length, `${w} by ${h}`, found.slice(0, 8).join('; '));
    await p.context().close();
    // the row at its fullest: no name, no number and no button may be cut, whichever colour is chosen
    p = await open('?still&nodab#1y.12y1w.1y3b.1b.1b5w.3g9w.1r', [w, h]);
    const cut = await p.evaluate(async () => {
      const out = [];
      for (let i = 0; i < 7; i++) {
        document.querySelectorAll('.bar li')[i].querySelector('button').click();
        await new Promise((r) => setTimeout(r, 420));
        for (const e of document.querySelectorAll('.bar b,.bar span,.bar .off')) {
          const r = e.getBoundingClientRect(),
            q = (e.closest('.off') ? e.closest('.bar') : e.closest('button')).getBoundingClientRect();
          if (r.width && (r.right > q.right + 0.5 || r.left < q.left - 0.5 || r.top < q.top - 0.5 || r.bottom > q.bottom + 0.5))
            out.push(`${i}: ${e.textContent}`);
        }
      }
      return out;
    });
    ok(!cut.length, `seven colours in the row at ${w}`, cut.join('; '));
    if (process.env.PICS) await p.screenshot({ path: `${process.env.PICS}/bar-${w}.png`, clip: { x: 0, y: 0, width: w, height: h } });
    await p.context().close();
  }
} finally {
  await b.close();
}
console.log(bad ? `${bad} BAD` : 'all good');
function sum2(p) {
  return p.evaluate(() => {
    let a = 0;
    const h = window.dollop.field.ht;
    for (let i = 0; i < h.length; i += 7) a = (a * 31 + h[i] * 100) % 1e9;
    return a;
  });
}
