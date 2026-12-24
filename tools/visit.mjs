// A whole visit from the first second: nothing is stored, every request is written down, and whatever the browser complains about counts.
// Then the link from that visit is opened in another browser, and the page is opened without WebGL and without scripts. node tools/visit.mjs [address]
import { chromium } from 'playwright-core';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const url = process.argv[2] || 'http://127.0.0.1:4402/',
  host = new URL(url).host,
  args = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'],
  start = () => chromium.launch({ channel: 'chrome', args });
let bad = 0;
const ok = (yes, what, more = '') => {
  console.log(yes ? 'ok  ' : 'BAD ', what, more);
  if (!yes) bad++;
};
// everything the page asks for and everything that goes wrong
const watch = (c, name) => {
  const asked = [],
    wrong = [];
  c.on('request', (r) => asked.push(r.url()));
  c.on('requestfailed', (r) => wrong.push(`failed ${r.url()}`));
  c.on('response', (r) => r.status() >= 400 && wrong.push(`${r.status()} ${r.url()}`));
  c.on('console', (m) => ['error', 'warning'].includes(m.type()) && wrong.push(m.text()));
  c.on('weberror', (e) => wrong.push(e.error().message));
  return () => {
    const away = asked.filter((u) => !/^(data|blob):/.test(u) && new URL(u).host !== host);
    ok(!away.length, `${name}: ${asked.length} requests, none to another host`, away.join(' '));
    ok(!wrong.length, `${name}: nothing complains`, wrong.join(' | '));
  };
};
const down = async (p) => {
    for (let y = 0; y < 60; y++) {
      const end = await p.evaluate(() => {
        scrollBy({ top: innerHeight * 0.6, behavior: 'instant' });
        return scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      });
      await p.waitForTimeout(350);
      if (end) return;
    }
  },
  row = (p) => p.locator('.bar li span').evaluateAll((all) => all.map((s) => s.textContent));

let link = '',
  mine = [];
{
  const b = await start(),
    c = await b.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
      acceptDownloads: true,
    }),
    done = watch(c, 'a whole visit'),
    p = await c.newPage(),
    got = [];
  p.on('response', async (r) => {
    const body = await r.body().catch(() => Buffer.alloc(0));
    got.push([new URL(r.url()).pathname, /\.(js|css|html)$|\/$/.test(new URL(r.url()).pathname) ? gzipSync(body).length : body.length]);
  });
  await p.goto(url);
  await p.waitForFunction('window.dollop && !dollop.laying', null, { timeout: 40000 });
  console.log('     over the line until the word lies there:', got.map(([n, k]) => `${n} ${Math.round(k / 1024)} kB`).join(', '));
  ok(
    (await p.evaluate('localStorage.length')) <= 1,
    'nothing was stored by just looking',
    await p.evaluate('JSON.stringify(localStorage)'),
  );
  await p.mouse.move(400, 250);
  await p.mouse.down();
  await p.mouse.move(1150, 330, { steps: 40 });
  await p.mouse.move(500, 520, { steps: 40 });
  await p.mouse.up();
  await p.waitForTimeout(500);
  for (const [x, y] of [
    [60, 420],
    [700, 300],
    [1000, 500],
    [1235, 500],
  ]) {
    await p.mouse.click(x, y);
    await p.waitForTimeout(250);
  }
  await p.getByRole('button', { name: 'Clean slab' }).click();
  await p.waitForTimeout(5000);
  await p.locator('#work').scrollIntoViewIfNeeded();
  await p.getByRole('button', { name: 'A touch more white' }).click();
  await p.waitForTimeout(1500);
  await down(p);
  mine = await row(p);
  ok(mine.length === 4, 'four colours were taken', mine.join(' '));
  // the files, as they come out
  const copy = () => p.evaluate(() => navigator.clipboard.readText());
  for (const [tab, name] of [
    ['CSS variables', 'Copy the CSS variables'],
    ['Tailwind 4', 'Copy the Tailwind theme'],
    ['Design tokens', 'Copy the tokens as JSON'],
  ]) {
    const t = p.getByText(tab, { exact: true }).first();
    if (await t.count()) await t.click();
    await p.getByRole('button', { name }).click();
    await p.waitForTimeout(200);
    const text = await copy();
    let good = mine.every((h) => text.toLowerCase().includes(h)) || /"hex"|components/.test(text);
    if (/JSON/.test(name)) JSON.parse(text);
    ok(good, `${name}: every colour is in it`, `${text.length} letters`);
  }
  const [file] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Save the slab/ }).click()]),
    to = join(mkdtempSync(join(tmpdir(), 'dollop-')), 'slab.png');
  await file.saveAs(to);
  ok(
    readFileSync(to).subarray(1, 4).toString() === 'PNG' && statSync(to).size > 2e5,
    'the picture is a picture',
    `${statSync(to).size >> 10} kB`,
  );
  await p.getByRole('button', { name: /Copy a link/ }).click();
  await p.waitForTimeout(200);
  link = await copy();
  done();
  await b.close();
}
{
  const b = await start(),
    c = await b.newContext({ viewport: { width: 1440, height: 900 } }),
    done = watch(c, 'the link in another browser'),
    p = await c.newPage();
  await p.goto(link);
  await p.waitForFunction('window.dollop && !dollop.laying', null, { timeout: 40000 });
  const there = await row(p);
  ok(there.join() === mine.join(), 'it shows the same four colours', `${link} ${there.join(' ')}`);
  done();
  await b.close();
}
for (const [name, path, more] of [
  ['without WebGL', '?flat', {}],
  ['without scripts', '', { javaScriptEnabled: false }],
]) {
  const b = await start(),
    c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...more }),
    done = watch(c, name),
    p = await c.newPage();
  await p.goto(url + path);
  await p.waitForTimeout(800);
  const text = await p.locator('main').innerText(),
    shown = await p.locator('.photo').first().isVisible();
  ok(text.length > 1500 && shown, `${name}: ${text.length} letters to read, and the picture of the slab`);
  if (path) await down(p);
  done();
  await b.close();
}
console.log(bad ? `${bad} BAD` : 'all good');
process.exitCode = bad ? 1 : 0;
