// What a visit sounds like, for someone who cannot hear it: a real mouse does what a visitor does, the sound is caught on its way out and written to
// shots/sound.wav, with its loudness and a picture of its tones. node tools/listen.mjs [url]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
const url = process.argv[2] || 'http://127.0.0.1:4401/?still',
  file = 'shots/sound';
mkdirSync('shots', { recursive: true });
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=document-user-activation-required'],
});
let rate,
  pcm,
  marks = [];
try {
  const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.addInitScript(() => {
    const k = AudioNode.prototype.connect;
    window.__pcm = [];
    AudioNode.prototype.connect = function (d, ...a) {
      if (d instanceof AudioDestinationNode && !this.__tap) {
        const s = d.context.createScriptProcessor(4096, 1, 1);
        s.__tap = true;
        s.onaudioprocess = (e) => window.__pcm.push(new Float32Array(e.inputBuffer.getChannelData(0)));
        k.call(this, s);
        k.call(s, d);
        window.__rate = d.context.sampleRate;
      }
      return k.call(this, d, ...a);
    };
  });
  await p.goto(url);
  await p.waitForFunction('window.dollop');
  await p.waitForTimeout(1500);
  const mark = async (n) => marks.push([await p.evaluate(() => (window.__pcm.length * 4096) / (window.__rate || 1)), n]),
    wait = (t) => p.waitForTimeout(t),
    m = p.mouse,
    pull = async (x0, y0, x1, y1, ms, button = 'left') => {
      const n = Math.round(ms / 15);
      await m.move(x0, y0);
      await wait(80);
      await m.down({ button });
      for (let k = 1; k <= n; k++) (await m.move(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n), await wait(11));
      await m.up({ button });
      await wait(700);
    };
  await m.click(1500, 760, { button: 'left' });
  await mark('nothing yet');
  await wait(1200);
  await mark('slow pull, thick');
  await pull(500, 300, 900, 330, 1800);
  await mark('quick pull across');
  await pull(300, 450, 1500, 500, 700);
  await mark('five short ones');
  for (let k = 0; k < 5; k++) await pull(420 + k * 30, 200, 520 + k * 30, 560, 380);
  await mark('on edge over stone');
  await pull(760, 120, 780, 520, 900, 'right');
  await pull(700, 520, 790, 150, 900, 'right');
  await mark('three taps');
  for (const x of [300, 640, 1250]) (await m.click(x, 380), await wait(500));
  await mark('a tube, held');
  const t = await p.locator('.tube').nth(1).boundingBox();
  await m.move(t.x + 30, t.y + 30);
  await m.down();
  await wait(300);
  await m.move(740, 420, { steps: 20 });
  await wait(1300);
  await m.up();
  await wait(700);
  await mark('end');
  [rate, pcm] = await p.evaluate(() => {
    const f = new Int16Array(window.__pcm.length * 4096);
    window.__pcm.forEach((q, i) => q.forEach((v, j) => (f[i * 4096 + j] = Math.max(-1, Math.min(1, v)) * 32767)));
    const u = new Uint8Array(f.buffer);
    let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return [window.__rate, btoa(s)];
  });
} finally {
  await b.close();
}
const d = Buffer.from(pcm, 'base64'),
  h = Buffer.alloc(44);
h.write('RIFF', 0);
h.writeUInt32LE(36 + d.length, 4);
h.write('WAVEfmt ', 8);
[
  [16, 4],
  [1, 2],
  [1, 2],
  [rate, 4],
  [rate * 2, 4],
  [2, 2],
  [16, 2],
].reduce((o, [v, n]) => (n === 4 ? h.writeUInt32LE(v, o) : h.writeUInt16LE(v, o), o + n), 16);
h.write('data', 36);
h.writeUInt32LE(d.length, 40);
writeFileSync(file + '.wav', Buffer.concat([h, d]));
const x = new Int16Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.length)),
  db = (v) => (20 * Math.log10(v || 1e-5)).toFixed(0);
marks.forEach(([t, n], i) => {
  const a = Math.floor(t * rate),
    z = Math.min(x.length, Math.floor((marks[i + 1]?.[0] ?? t) * rate));
  if (z <= a) return;
  let top = 0,
    q = 0;
  for (let k = a; k < z; k++) ((top = Math.max(top, Math.abs(x[k] / 32768))), (q += (x[k] / 32768) ** 2));
  console.log(`${t.toFixed(1).padStart(6)} s  ${n.padEnd(20)} peak ${db(top)} dB, average ${db(Math.sqrt(q / (z - a)))} dB`);
});
const l = spawnSync('ffmpeg', ['-hide_banner', '-i', file + '.wav', '-af', 'ebur128=peak=true', '-f', 'null', '-'], {
  encoding: 'utf8',
}).stderr;
console.log(l.slice(l.lastIndexOf('Summary')).replace(/\s+/g, ' '));
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-i',
  file + '.wav',
  '-lavfi',
  'showspectrumpic=s=1500x520:scale=log:fscale=log:legend=1:drange=90',
  file + '.png',
]);
