import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import { Engine } from './engine.ts';
import { LOOKS } from './paint/looks.ts';
import { LOUD, prepare, Sound } from './sound/ear.ts';
import { say, TITLES } from './names.ts';
import { choose, drop, get, pick, setEdge, setSound, subscribe } from './store.ts';

const q = new URLSearchParams(location.search);
let engine: Engine | null = null,
  sound: Sound | null = null;

// the browser lets a page make a sound only after a click, a tap or a key
function wake() {
  if (!sound && get().sound) sound = new Sound(new AudioContext({ latencyHint: 'interactive' }));
  const c = sound?.ctx as AudioContext | undefined;
  if (c?.state === 'suspended') void c.resume();
}
const middle = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

function Slab() {
  const ref = useRef<HTMLCanvasElement>(null),
    fingers = useRef(new Map<number, { x: number; y: number }>()),
    angle = useRef<number | null>(null);
  useEffect(() => {
    const c = ref.current!,
      e = (engine = new Engine(c)),
      keys = new Set<string>();
    e.look = LOOKS[+(q.get('look') || 0)] ?? LOOKS[0];
    document.documentElement.dataset.stone = e.look.stone;
    e.heard = (what, much, x) => sound && get().sound && sound.say(what, much, x);
    e.picked = (p) => pick(p.mix);
    const size = () => {
      const tray = document.querySelector('.tray')!.getBoundingClientRect();
      e.room = innerHeight - tray.top;
      e.tubes = [...document.querySelectorAll('.tube i')].map((el, paint) => ({ ...middle(el), paint }));
      e.fit(innerWidth, innerHeight, Math.min(3, +(q.get('ratio') || devicePixelRatio)));
    };
    size();
    if (q.has('still')) e.layAll();
    if (!q.has('nodab')) e.begin();
    setTimeout(prepare, 60);
    let last = performance.now(),
      run = 0,
      late = 0;
    const frame = (t: number) => {
      const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
      last = t;
      if (keys.size) {
        const fast = 620 * dt,
          dx = +keys.has('ArrowRight') - +keys.has('ArrowLeft'),
          dy = +keys.has('ArrowDown') - +keys.has('ArrowUp'),
          h = e.hand;
        if (dx || dy) e.move(Math.max(0, Math.min(innerWidth, h.x * e.cell + dx * fast)), Math.max(0, Math.min(innerHeight, h.y * e.cell + dy * fast)));
        if (keys.has('q')) e.turn(-2.4 * dt);
        if (keys.has('r')) e.turn(2.4 * dt);
      }
      e.tick(dt);
      if (sound && get().sound) sound.hear(e.ear);
      run = requestAnimationFrame(frame);
    };
    if (!q.has('stop')) run = requestAnimationFrame(frame);
    const again = () => {
      clearTimeout(late);
      late = setTimeout(() => (innerWidth !== e.cssW || innerHeight !== e.cssH) && size(), 250) as unknown as number;
    };
    const down = (v: globalThis.KeyboardEvent) => {
        if (v.ctrlKey || v.metaKey || v.altKey) return;
        if (v.key === 'Shift') e.edge = true;
        if (document.activeElement !== c) return;
        const k = v.key.length === 1 ? v.key.toLowerCase() : v.key;
        if (k.startsWith('Arrow') || k === ' ') v.preventDefault();
        if (v.repeat) return;
        wake();
        keys.add(k);
        if (k === ' ') e.press(e.hand.x * e.cell, e.hand.y * e.cell);
        if (k === 'Enter') e.pick(e.hand.x, e.hand.y);
        if (k === 'e') setEdge((e.edge = !get().edge));
      },
      up = (v: globalThis.KeyboardEvent) => {
        if (v.key === 'Shift') e.edge = get().edge;
        const k = v.key.length === 1 ? v.key.toLowerCase() : v.key;
        keys.delete(k);
        if (k === ' ' && document.activeElement === c) e.release();
      },
      wheel = (v: WheelEvent) => {
        v.preventDefault();
        e.turn(Math.max(-0.5, Math.min(0.5, v.deltaY * 0.0028)));
      };
    addEventListener('resize', again);
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('pointerdown', wake, true);
    c.addEventListener('wheel', wheel, { passive: false });
    (window as any).dollop = e;
    return () => {
      cancelAnimationFrame(run);
      clearTimeout(late);
      removeEventListener('resize', again);
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('pointerdown', wake, true);
      c.removeEventListener('wheel', wheel);
      e.stage.gone();
    };
  }, []);

  const twist = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.atan2(b.y - a.y, b.x - a.x);
  };
  return (
    <canvas
      ref={ref}
      className="slab"
      tabIndex={0}
      role="application"
      aria-label="The slab. Arrow keys move the knife, hold space to press it down, enter takes the colour under it, E sets it on edge, Q and R turn it."
      onContextMenu={(v) => v.preventDefault()}
      onPointerDown={(v) => {
        const f = fingers.current;
        f.set(v.pointerId, { x: v.clientX, y: v.clientY });
        v.currentTarget.setPointerCapture(v.pointerId);
        if (f.size === 2) angle.current = twist();
        if (f.size > 1) return;
        if (v.button === 2) engine!.edge = true;
        engine!.press(v.clientX, v.clientY);
      }}
      onPointerMove={(v) => {
        const f = fingers.current;
        if (f.has(v.pointerId)) f.set(v.pointerId, { x: v.clientX, y: v.clientY });
        if (f.size === 2 && angle.current !== null) {
          const a = twist();
          engine!.turn(Math.atan2(Math.sin(a - angle.current), Math.cos(a - angle.current)));
          angle.current = a;
        }
        if (f.size && v.pointerId !== f.keys().next().value) return;
        const all = v.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const k of all.length ? all : [v]) engine!.move(k.clientX, k.clientY);
      }}
      onPointerUp={(v) => lift(v)}
      onPointerCancel={(v) => lift(v)}
      onPointerLeave={(v) => v.pointerType === 'mouse' && engine!.leave()}
    />
  );
  function lift(v: PointerEvent) {
    const f = fingers.current,
      first = v.pointerId === f.keys().next().value;
    f.delete(v.pointerId);
    angle.current = null;
    if (!first) return;
    engine!.release();
    engine!.edge = get().edge;
    if (v.pointerType === 'touch') engine!.leave();
  }
}

// one paint. Press it and more comes out, for as long as it is held; drag away and it comes out wherever the hand goes
function Tube({ paint }: { paint: number }) {
  const from = useRef<{ x: number; y: number; out: boolean } | null>(null),
    start = (el: Element) => {
      wake();
      const m = middle(el.querySelector('i')!);
      from.current = { ...m, out: false };
      engine!.squeeze(paint, m.x, m.y);
    },
    stop = () => {
      if (from.current) engine!.stopSqueeze();
      from.current = null;
    };
  return (
    <li>
      <button
        className="tube"
        aria-label={`Squeeze out ${TITLES[paint].toLowerCase()}. Hold for more.`}
        onPointerDown={(v) => {
          if (v.button) return;
          v.currentTarget.setPointerCapture(v.pointerId);
          start(v.currentTarget);
        }}
        onPointerMove={(v) => {
          const f = from.current;
          if (!f) return;
          if (!f.out && Math.hypot(v.clientX - f.x, v.clientY - f.y) > 46) f.out = true;
          if (f.out) engine!.move(v.clientX, v.clientY);
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onKeyDown={(v: KeyboardEvent<HTMLButtonElement>) => {
          if ((v.key === ' ' || v.key === 'Enter') && !v.repeat) start(v.currentTarget);
          if (v.key === ' ') v.preventDefault();
        }}
        onKeyUp={stop}
        onBlur={stop}
      >
        <i />
        <span>{TITLES[paint]}</span>
      </button>
    </li>
  );
}

function Taken() {
  const s = useSyncExternalStore(subscribe, get),
    now = s.picks.find((p) => p.id === s.at),
    [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(0), 1400);
    return () => clearTimeout(t);
  }, [copied]);
  if (!now)
    return (
      <p className="taken hint">
        Blue and yellow make green here. Drag the knife through the word, then tap a colour to keep it.
      </p>
    );
  return (
    <div className="taken">
      <div className="chip" style={{ background: now.colour.hex }} />
      <div className="words" aria-live="polite">
        <button
          className="hex"
          onClick={() => {
            void navigator.clipboard?.writeText(now.colour.hex).then(() => setCopied(now.id));
          }}
          aria-label={`Copy ${now.colour.hex}`}
        >
          {copied === now.id ? 'Copied' : now.colour.hex}
        </button>
        <p>{say(now.parts)}</p>
      </div>
      {s.picks.length > 1 && (
        <ul className="kept">
          {s.picks
            .filter((p) => p.id !== now.id)
            .map((p) => (
              <li key={p.id}>
                <button
                  style={{ background: p.colour.hex }}
                  aria-label={`${p.colour.hex}: ${say(p.parts)}`}
                  onClick={() => choose(p.id)}
                  onKeyDown={(v) => v.key === 'Delete' && drop(p.id)}
                />
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

function Switches() {
  const s = useSyncExternalStore(subscribe, get);
  return (
    <div className="switches">
      <button
        onClick={() => {
          setEdge(!s.edge);
          engine!.edge = !s.edge;
        }}
        aria-pressed={s.edge}
      >
        {s.edge ? 'Knife on edge' : 'Knife flat'}
      </button>
      <button
        onClick={() => {
          setSound(!s.sound);
          wake();
          if (sound) sound.out.gain.setTargetAtTime(s.sound ? 0 : LOUD, sound.ctx.currentTime, 0.03);
        }}
        aria-pressed={s.sound}
      >
        {s.sound ? 'Sound on' : 'Sound off'}
      </button>
      <button onClick={() => engine!.again()}>Clean slab</button>
    </div>
  );
}

export function App() {
  return (
    <main>
      <h1>Dollop</h1>
      <Slab />
      <section className="tray" aria-label="Paints and colours">
        <ul className="tubes">
          {TITLES.map((_, i) => (
            <Tube key={i} paint={i} />
          ))}
        </ul>
        <Taken />
        <Switches />
      </section>
    </main>
  );
}
