// Films the page picture by picture. Its clock goes a sixtieth of a second at a time while a real mouse does the work, so nothing is faked and nothing stutters.
// node tools/record.mjs slab|wild|cut   (with the page being served, BASE=http://127.0.0.1:4402/)
// slab, wild: into shots/film. cut: puts them together, into portfolio/loop.mp4, portfolio/still.webp and docs/dollop.webp
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
const what = process.argv[2],
  base = process.env.BASE || 'http://127.0.0.1:4402/',
  quick = Number(process.env.EVERY || 0), // to look at a take: only every so many pictures, as files
  F = 60,
  W = 1600,
  H = 1000,
  MARKS = 'shots/film/marks.json';
mkdirSync('shots/film', { recursive: true });

// Everything in the page that asks for the time gets it from here once the filming has begun
const clock = () => {
  const own = {
      frame: requestAnimationFrame.bind(window),
      drop: cancelAnimationFrame.bind(window),
      once: setTimeout.bind(window),
      often: setInterval.bind(window),
      not: clearTimeout.bind(window),
      time: performance.now.bind(performance),
    },
    jobs = new Map(),
    seen = new WeakSet();
  let on = false,
    now = 0,
    id = 1e7;
  const add = (j) => (jobs.set(++id, j), id),
    drop = (old) => (n) => (jobs.delete(n) ? undefined : old(n));
  performance.now = () => (on ? now : own.time());
  window.requestAnimationFrame = (f) => (on ? add({ f, frame: true }) : own.frame(f));
  window.cancelAnimationFrame = drop(own.drop);
  window.setTimeout = (f, ms = 0, ...a) => (on ? add({ f: () => f(...a), at: now + ms }) : own.once(f, ms, ...a));
  window.setInterval = (f, ms = 0, ...a) => (on ? add({ f: () => f(...a), at: now + ms, again: ms }) : own.often(f, ms, ...a));
  window.clearTimeout = window.clearInterval = drop(own.not);
  window.film = {
    begin() {
      now = own.time();
      on = true;
    },
    step(ms) {
      now += ms;
      for (const [n, j] of [...jobs]) {
        if (!jobs.has(n) || (!j.frame && j.at > now)) continue;
        if (j.again) j.at += j.again;
        else jobs.delete(n);
        j.f(now);
      }
      for (const a of document.getAnimations()) {
        if (!seen.has(a)) {
          seen.add(a);
          a.pause();
          a.currentTime ??= 0;
          continue;
        }
        const end = a.effect.getComputedTiming().endTime;
        if (a.currentTime + ms >= end) a.finish();
        else a.currentTime += ms;
      }
    },
  };
};

async function open(more = '') {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] }),
    p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('ERR', e.stack));
  await p.addInitScript(clock);
  await p.goto(base + '?nodab' + more);
  await p.waitForFunction('window.dollop && !dollop.laying', null, { timeout: 40000 });
  await p.evaluate('film.begin()');
  let film = null,
    n = 0,
    at = [W * 0.6, H * 0.9],
    name = '';
  let marks = {};
  const step = () => p.evaluate((ms) => film.step(ms), 1000 / F),
    // so many pictures go by, seen by nobody
    skip = async (k) => {
      for (; k > 0; k--) await step();
      await p.waitForTimeout(30);
    },
    shoot = async () => {
      await step();
      if (!film && !(quick && n % quick === 0)) return void n++;
      const s = await p.screenshot(quick ? { path: `shots/film/${name}-${String(n).padStart(4, '0')}.png` } : {});
      n++;
      if (!quick && !film.stdin.write(s)) await new Promise((r) => film.stdin.once('drain', r));
    },
    wait = async (s) => {
      for (let k = Math.round(s * F); k > 0; k--) await shoot();
    },
    // the hand starts slowly and comes to rest slowly, as hands do. way: places it goes through
    go = async (s, ...way) => {
      const all = [at, ...way],
        k = Math.max(1, Math.round(s * F)),
        long = [0];
      const on = (u) => {
        const i = Math.min(all.length - 2, Math.floor(u)),
          t = u - i,
          [a, b, c, d] = [all[Math.max(0, i - 1)], all[i], all[i + 1], all[Math.min(all.length - 1, i + 2)]];
        return [0, 1].map(
          (q) =>
            0.5 *
            (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3),
        );
      };
      const N = 400;
      let last = on(0);
      for (let i = 1; i <= N; i++) {
        const v = on((i / N) * (all.length - 1));
        long.push(long[i - 1] + Math.hypot(v[0] - last[0], v[1] - last[1]));
        last = v;
      }
      for (let i = 1; i <= k; i++) {
        const u = i / k,
          far = u * u * u * (10 - 15 * u + 6 * u * u) * long[N];
        let j = long.findIndex((v) => v >= far);
        if (j < 0) j = N;
        const f = j ? (far - long[j - 1]) / Math.max(1e-6, long[j] - long[j - 1]) : 0;
        await p.mouse.move(...on(((Math.max(0, j - 1) + f) / N) * (all.length - 1)));
        await shoot();
      }
      at = all[all.length - 1];
    };
  const cut = async () => {
    if (!name) return;
    if (film) {
      film.stdin.end();
      await new Promise((r) => film.on('close', r));
      const all = existsSync(MARKS) ? JSON.parse(readFileSync(MARKS)) : {};
      writeFileSync(MARKS, JSON.stringify({ ...all, [name]: { ...marks, end: n / F } }));
    }
    console.log(name, n, 'pictures,', (n / F).toFixed(2), 's', JSON.stringify(marks));
  };
  return {
    p,
    skip,
    wait,
    go,
    shoot,
    mark: (m) => (marks[m] = n / F),
    async tap(x, y, s = 0.2) {
      await go(s, [x, y]);
      await p.mouse.down();
      await shoot();
      await p.mouse.up();
      await wait(0.08);
    },
    async roll(called) {
      await cut();
      name = called;
      n = 0;
      marks = {};
      if (!quick)
        film = spawn(
          'ffmpeg',
          `-y -loglevel error -f image2pipe -framerate ${F} -c:v png -i - -c:v libx264 -preset veryfast -crf 6 -pix_fmt yuv444p shots/film/${name}.mkv`.split(
            ' ',
          ),
          { stdio: ['pipe', 'inherit', 'inherit'] },
        );
    },
    async stop() {
      await cut();
      await b.close();
    },
  };
}
const laid = (f) => f.p.evaluate('!dollop.sweep && !dollop.hold && !dollop.laying');

// OLIVE is scraped off, DOLLOP is laid, one long pull there and back, five colours are taken, the page goes down to the shop that wears them, and it ends in them
if (what === 'slab') {
  const f = await open(),
    { p, skip, wait, go, tap, mark } = f,
    clean = p.getByRole('button', { name: 'Clean slab' });
  for (let k = 0; k < 2; k++) {
    await clean.click();
    await skip(150);
    while (!(await laid(f))) await skip(20);
    await skip(60);
  }
  await p.mouse.move(W * 0.6, H - 20);
  await skip(60);
  await f.roll('slab');
  await wait(0.35);
  await clean.evaluate((e) => e.click());
  await wait(1);
  while (!(await laid(f))) await f.shoot();
  await wait(0.2);
  mark('word');
  await wait(0.35);
  await go(0.4, [430, 230]);
  await p.mouse.down();
  await wait(0.05);
  mark('pull');
  await go(1.6, [900, 262], [1290, 330], [1330, 440], [1180, 520], [560, 590]);
  await p.mouse.up();
  await wait(0.2);
  mark('taps');
  for (const [x, y] of [
    [1500, 200],
    [1345, 420],
    [860, 562],
    [60, 500],
    [600, 240],
  ])
    await tap(x, y);
  await wait(0.3);
  mark('down');
  const far = await p.evaluate("document.querySelector('#work').getBoundingClientRect().top - document.querySelector('.bar').offsetHeight");
  for (let k = 1; k <= 48; k++) {
    const u = k / 48;
    await p.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), far * (u * u * u * (10 - 15 * u + 6 * u * u)));
    await f.shoot();
  }
  mark('shop');
  await wait(0.3);
  await p.getByRole('button', { name: 'A touch more white' }).click();
  await wait(2.6);
  await p.evaluate("document.querySelector('.end').scrollIntoView({ block: 'end', behavior: 'instant' })");
  await p.mouse.move(W / 2, H - 2);
  await skip(240);
  await p.waitForTimeout(1500);
  await skip(240);
  await f.roll('end');
  await wait(0.15);
  await go(0.35, [160, 330]);
  await p.mouse.down();
  await go(1.2, [560, 420], [1000, 330], [1440, 430]);
  await p.mouse.up();
  await wait(0.3);
  await f.stop();
}
// The worst somebody can do, for tools/flash.mjs: scrubbing black and yellow as fast as a hand goes, taking black, white and yellow in turn, and pressing five buttons a second
if (what === 'wild') {
  const f = await open('&look=2'),
    { p, skip, wait, go, tap } = f;
  await skip(60);
  await f.roll('wild');
  await go(0.1, [150, 300]);
  await p.mouse.down();
  for (let k = 0; k < 12; k++) await go(0.13, [k % 2 ? 150 : 1300, 300 + k * 14]);
  await p.mouse.up();
  await wait(0.2);
  for (const [x, y] of [
    [60, 300],
    [1300, 60],
    [650, 850],
  ])
    await tap(x, y, 0.1);
  await wait(0.3);
  await p.evaluate("document.querySelector('#work').scrollIntoView({ behavior: 'instant' })");
  await wait(0.3);
  const n = await p.locator('.bar li').count();
  for (let k = 0; k < 10; k++) {
    await p
      .locator('.bar li')
      .nth(k % n)
      .locator('button')
      .first()
      .evaluate((e) => e.click());
    await wait(0.2);
  }
  for (let k = 0; k < 10; k++) {
    await p.getByRole('button', { name: k % 2 ? 'A touch more white' : 'A touch more black', exact: true }).evaluate((e) => e.click());
    await wait(0.2);
  }
  await p.evaluate("scrollTo({ top: 0, behavior: 'instant' })");
  await wait(0.2);
  await p.getByRole('button', { name: 'Clean slab' }).evaluate((e) => e.click());
  await wait(3);
  await f.stop();
}
if (what === 'cut') {
  const run = (a) => {
      const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { encoding: 'utf8' });
      if (r.status) throw new Error(r.stderr);
    },
    { slab, end } = JSON.parse(readFileSync(MARKS)),
    takes = ['slab', 'end', 'slab'].flatMap((n) => ['-i', `shots/film/${n}.mkv`]),
    // It begins with the finished word. OLIVE comes last, so the film ends on the very picture it begins with
    cuts = [
      [slab.word, slab.end - 0.45],
      [0.15, end.end - 0.1],
      [0.12, slab.word],
    ],
    put = (fps, w, colours = '') =>
      cuts.map(([a, z], k) => `[${k}:v]trim=${a.toFixed(4)}:${z.toFixed(4)},setpts=PTS-STARTPTS[c${k}]`).join(';') +
      `;${cuts.map((_, k) => `[c${k}]`).join('')}concat=n=${cuts.length},fps=${fps},scale=${w}:-2:flags=lanczos${colours},format=yuv420p[v]`,
    // the takes are kept in the older way of writing colours down, films on the web are read in the newer one
    out = (f) => console.log(f, Math.round(statSync(f).size / 1024) + ' KB');
  console.log(cuts.reduce((s, [a, z]) => s + z - a, 0).toFixed(2), 's');
  mkdirSync('portfolio', { recursive: true });
  mkdirSync('docs', { recursive: true });
  const x264 =
    `-c:v libx264 -preset veryslow -tune film -b:v ${process.env.RATE || '2000k'} -color_primaries bt709 -color_trc bt709 -colorspace bt709 -passlogfile shots/film/x -an`.split(
      ' ',
    );
  for (const pass of ['1', '2'])
    run([
      ...takes,
      ...['-filter_complex', put(60, W, ':in_color_matrix=bt601:out_color_matrix=bt709'), '-map', '[v]', ...x264, '-pass', pass],
      ...(pass === '1' ? ['-f', 'null', '-'] : ['-movflags', '+faststart', 'portfolio/loop.mp4']),
    ]);
  out('portfolio/loop.mp4');
  // the knife on its way through the word
  const still = slab.pull + Number(process.env.STILL || 0.75);
  console.log(`the still is ${(still - slab.word).toFixed(2)} s into the film`);
  run([
    ...['-ss', still.toFixed(4), '-i', 'shots/film/slab.mkv', '-frames:v', '1'],
    ...['-c:v', 'libwebp', '-quality', '88', 'portfolio/still.webp'],
  ]);
  out('portfolio/still.webp');
  run([
    ...[...takes, '-filter_complex', put(12, 760), '-map', '[v]', '-c:v', 'libwebp_anim'],
    ...['-quality', '36', '-compression_level', '6', '-loop', '0', '-an', 'docs/dollop.webp'],
  ]);
  out('docs/dollop.webp');
}
