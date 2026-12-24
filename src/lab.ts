// The engine without the page: lab.html?look=0&live   Without `live` the clock stands still and a check turns it by hand.
import { Engine } from './engine.ts';
import { LOOKS } from './paint/looks.ts';
const q = new URLSearchParams(location.search),
  c = document.querySelector('canvas')!,
  e = new Engine(c);
e.look = LOOKS[+(q.get('look') || 0)];
e.fit(innerWidth, innerHeight, +(q.get('ratio') || devicePixelRatio));
const w = window as any;
w.dollop = e;
w.took = q.has('lay') ? null : e.layAll();
if (!q.has('nodab')) e.begin();
c.addEventListener('pointerdown', (v) => {
  c.setPointerCapture(v.pointerId);
  if (v.button === 2) e.edge = true;
  e.press(v.clientX, v.clientY);
});
c.addEventListener('contextmenu', (v) => v.preventDefault());
c.addEventListener('pointermove', (v) => {
  for (const k of v.getCoalescedEvents?.() ?? [v]) e.move(k.clientX, k.clientY);
});
c.addEventListener('pointerup', () => (e.release(), (e.edge = false)));
if (q.has('live')) {
  let l = performance.now();
  const f = (t: number) => {
    const a = performance.now();
    e.tick((t - l) / 1000);
    (w.ms ??= []).push(performance.now() - a);
    l = t;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
