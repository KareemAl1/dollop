// A slab in the page: one canvas, one engine, one clock, and the hand that reaches into it. The clock only runs while the slab can be seen.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Engine, type Pick, type Dab } from '../engine.ts';
import type { Spot } from '../paint/optics.ts';
import type { Scene } from '../scenes.ts';
import { get, set, subscribe } from '../store.ts';
import { hear, say, wake } from './ear.ts';
import { dots, FLAG } from './flags.ts';

type Props = {
  label: string;
  scene: () => Scene;
  most?: number; // cells at the most, for a slab further down
  room?: () => number; // how much of the lower edge the page needs for itself
  tubes?: () => Dab[];
  mirror?: () => Spot; // a second picture of the same paint, with its colours worked out in another way
  captions?: [ReactNode, ReactNode]; // what is written over the first and the second picture
  dry?: ReactNode[]; // what lies there until the paint does, for the first and the second picture
  onReady?: (e: Engine) => void;
  onGone?: () => void;
  onPick?: (p: Pick) => void;
  onFail?: () => void; // no WebGL here
};
const RESTED = 190; // ms after which a finger that has not moved means the paint and not the page
const plain = (k: string) => (k.length === 1 ? k.toLowerCase() : k);

// A graphics card can drop a page's pictures at any time. Then the slab is set up again, and after the third time it stays still
export function Painting(props: Props) {
  const [n, setN] = useState(0);
  return <Canvas key={n} {...props} onLost={() => (n < 3 ? setN(n + 1) : props.onFail?.())} />;
}
function Canvas(props: Props & { onLost: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null),
    other = useRef<HTMLCanvasElement>(null),
    engine = useRef<Engine | null>(null),
    now = useRef(props),
    [wet, setWet] = useState(false),
    fingers = useRef(new Map<number, { x: number; y: number }>()),
    began = useRef({ x: 0, y: 0, t: 0 }), // where and when the first of them came down
    angle = useRef<number | null>(null);
  now.current = props;

  useEffect(() => {
    const c = ref.current!;
    let e: Engine;
    try {
      if (FLAG.flat) throw new Error('flat');
      e = new Engine(c, now.current.scene());
      if (now.current.mirror && other.current) e.mirror(other.current, now.current.mirror());
    } catch {
      now.current.onFail?.();
      return;
    }
    engine.current = e;
    if (now.current.most) {
      e.most = now.current.most;
      e.later();
    }
    e.heard = say;
    e.shown = () => setWet(true);
    e.picked = (p) => now.current.onPick?.(p);
    const keys = new Set<string>();
    const size = () => {
      e.room = now.current.room?.() ?? 0;
      e.tubes = now.current.tubes?.() ?? [];
      e.fit(c.clientWidth, c.clientHeight, dots());
    };
    const listen = () => {
      const s = get();
      if (!s.motion && !e.calm) {
        e.rest();
        while (e.layOn(1e9));
      }
      e.calm = !s.motion;
      if (!e.busy) e.edge = s.edge;
    };
    listen();
    size();
    if (FLAG.still || e.calm) e.layAll();
    now.current.onReady?.(e);
    if (!FLAG.alone) e.begin();
    const lost = (v: Event) => {
      v.preventDefault();
      now.current.onLost();
    };
    c.addEventListener('webglcontextlost', lost);

    let last = performance.now(),
      run = 0,
      late = 0;
    const r = c.getBoundingClientRect();
    let seen = r.bottom > 0 && r.top < innerHeight;
    const frame = (t: number) => {
      if (!seen) {
        e.prepare();
        return go();
      }
      const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
      last = t;
      if (keys.size) walk(dt);
      e.tick(dt);
      if (e.used) hear(e.ear);
      run = requestAnimationFrame(frame);
    };
    const walk = (dt: number) => {
      const fast = 620 * dt,
        dx = +keys.has('ArrowRight') - +keys.has('ArrowLeft'),
        dy = +keys.has('ArrowDown') - +keys.has('ArrowUp'),
        h = e.hand;
      if (dx || dy)
        e.move(Math.max(0, Math.min(e.cssW, h.x * e.cell + dx * fast)), Math.max(0, Math.min(e.cssH, h.y * e.cell + dy * fast)));
      if (keys.has('q')) e.turn(-2.4 * dt);
      if (keys.has('r')) e.turn(2.4 * dt);
    };
    const go = () => {
      cancelAnimationFrame(run);
      if (FLAG.stop || (!seen && !e.early)) return;
      last = performance.now();
      run = requestAnimationFrame(frame);
    };
    const eye = new IntersectionObserver(([v]) => {
      if (seen === v.isIntersecting) return;
      seen = v.isIntersecting;
      if (!seen) {
        e.letGo();
        hear({ ...e.ear, speed: 0, pour: 0, wet: 0, steel: 0 });
      }
      go();
    });
    eye.observe(c);
    go();
    const resized = new ResizeObserver(() => {
      clearTimeout(late);
      late = window.setTimeout(() => {
        if (c.clientWidth !== e.cssW || c.clientHeight !== e.cssH) size();
      }, 250);
    });
    resized.observe(c.parentElement!);

    const down = (v: KeyboardEvent) => {
        if (v.ctrlKey || v.metaKey || v.altKey) return;
        if (v.key === 'Shift') e.edge = true;
        if (document.activeElement !== c) return;
        const k = plain(v.key);
        if (k.startsWith('Arrow') || k === ' ') v.preventDefault();
        if (v.repeat) return;
        wake();
        keys.add(k);
        if (k === ' ') e.press(e.hand.x * e.cell, e.hand.y * e.cell);
        if (k === 'Enter') e.pick(e.hand.x, e.hand.y);
        if (k === 'e') set({ edge: !get().edge });
      },
      up = (v: KeyboardEvent) => {
        if (v.key === 'Shift') e.edge = get().edge;
        const k = plain(v.key);
        keys.delete(k);
        if (k === ' ' && document.activeElement === c) e.release();
      },
      off = () => {
        keys.clear();
        e.letGo();
        e.leave();
      },
      // the wheel scrolls the page, and turns the blade while it is pressed down
      wheel = (v: WheelEvent) => {
        if (!e.pressed) return;
        v.preventDefault();
        e.turn(Math.max(-0.5, Math.min(0.5, v.deltaY * 0.0028)));
      };
    // A finger that moves up or down scrolls the page. Once the blade is in the paint, or after a finger has rested for a moment, it goes where it likes
    const drag = (v: TouchEvent) => {
      if (v.cancelable && (e.cutting || v.touches.length > 1 || performance.now() - began.current.t > RESTED)) v.preventDefault();
    };
    const quit = subscribe(listen);
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    c.addEventListener('blur', off);
    const both = other.current ? [c, other.current] : [c];
    for (const el of both) {
      el.addEventListener('wheel', wheel, { passive: false });
      el.addEventListener('touchmove', drag, { passive: false });
    }
    return () => {
      cancelAnimationFrame(run);
      clearTimeout(late);
      eye.disconnect();
      resized.disconnect();
      quit();
      c.removeEventListener('webglcontextlost', lost);
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      c.removeEventListener('blur', off);
      for (const el of both) {
        el.removeEventListener('wheel', wheel);
        el.removeEventListener('touchmove', drag);
      }
      e.end();
      engine.current = null;
      now.current.onGone?.();
    };
  }, []);

  const at = (v: { clientX: number; clientY: number }, on: Element): [number, number] => {
    const r = on.getBoundingClientRect();
    return [v.clientX - r.left, v.clientY - r.top];
  };
  const twist = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.atan2(b.y - a.y, b.x - a.x);
  };
  const lift = (v: PointerEvent, lost = false) => {
    const f = fingers.current,
      e = engine.current,
      first = v.pointerId === f.keys().next().value;
    f.delete(v.pointerId);
    angle.current = null;
    if (!first || !e) return;
    if (lost) e.letGo();
    else e.release();
    e.edge = get().edge;
    if (v.pointerType === 'touch') e.leave();
  };
  const hand = {
    onContextMenu: (v: MouseEvent) => v.preventDefault(),
    onPointerDown: (v: PointerEvent) => {
      const e = engine.current,
        f = fingers.current;
      if (!e) return;
      wake();
      f.set(v.pointerId, { x: v.clientX, y: v.clientY });
      v.currentTarget.setPointerCapture(v.pointerId);
      if (f.size === 2) angle.current = twist();
      if (f.size > 1) return;
      began.current = { x: v.clientX, y: v.clientY, t: performance.now() };
      if (v.button === 2) e.edge = true;
      e.press(...at(v, v.currentTarget));
    },
    onPointerMove: (v: PointerEvent) => {
      const e = engine.current,
        f = fingers.current;
      if (!e) return;
      if (f.has(v.pointerId)) f.set(v.pointerId, { x: v.clientX, y: v.clientY });
      if (f.size === 2 && angle.current !== null) {
        const a = twist();
        e.turn(Math.atan2(Math.sin(a - angle.current), Math.cos(a - angle.current)));
        angle.current = a;
      }
      if (f.size && v.pointerId !== f.keys().next().value) return;
      // a finger that sets off up or down is about to scroll, and leaves no mark on its way
      const { x, y, t } = began.current;
      if (
        v.pointerType === 'touch' &&
        f.size === 1 &&
        !e.cutting &&
        performance.now() - t < RESTED &&
        Math.abs(v.clientY - y) > Math.abs(v.clientX - x)
      )
        return;
      const all = v.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const k of all.length ? all : [v]) e.move(...at(k, v.currentTarget));
    },
    onPointerUp: (v: PointerEvent) => lift(v),
    onPointerCancel: (v: PointerEvent) => lift(v, true),
    onPointerLeave: (v: PointerEvent) => v.pointerType === 'mouse' && engine.current?.leave(),
  };
  const slab = wet ? 'slab' : 'slab soon',
    first = (
      <>
        {!wet && props.dry?.[0]}
        <canvas ref={ref} className={slab} tabIndex={0} role="application" aria-label={props.label} {...hand} />
      </>
    );
  if (!props.mirror) return first;
  return (
    <>
      <div className="pane">
        {first}
        {props.captions?.[0]}
      </div>
      <div className="pane">
        {!wet && props.dry?.[1]}
        <canvas ref={other} className={slab} aria-hidden="true" {...hand} />
        {props.captions?.[1]}
      </div>
    </>
  );
}
