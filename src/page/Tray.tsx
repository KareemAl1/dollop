// Everything that lies on the edge of the slab: the paints, what was taken last, and the switches.
import { useRef, useState, type KeyboardEvent } from 'react';
import type { Engine } from '../engine.ts';
import { say as recipe, TITLES } from '../palette/names.ts';
import { LOOKS } from '../paint/looks.ts';
import { redo, set, undo } from '../store.ts';
import { toggleSound, wake } from './ear.ts';
import { copy, useFlash, useStore } from './use.ts';

type Props = { engine: Engine | null; onClean: () => void; busy: boolean };
export function Tray({ engine, onClean, busy }: Props) {
  const [held, setHeld] = useState<number | null>(null);
  return (
    <div className="tray">
      <ul className="tubes" aria-label="Paints">
        {TITLES.map((_, i) => (
          <Tube key={i} paint={i} engine={engine} onHeld={setHeld} />
        ))}
      </ul>
      <Told held={held} />
      <Switches onClean={onClean} busy={busy} />
    </div>
  );
}

// one paint. Press it and more comes out, for as long as it is held; drag away and it comes out wherever the hand goes
function Tube({ paint, engine, onHeld }: { paint: number; engine: Engine | null; onHeld: (p: number | null) => void }) {
  const from = useRef<{ x: number; y: number; out: boolean } | null>(null);
  const start = (el: Element) => {
    if (!engine) return;
    wake();
    const r = el.querySelector('i')!.getBoundingClientRect(),
      home = engine.canvas.getBoundingClientRect();
    from.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, out: false };
    engine.squeeze(paint, from.current.x - home.left, from.current.y - home.top);
    onHeld(paint);
  };
  const stop = () => {
    if (!from.current) return;
    engine?.stopSqueeze();
    from.current = null;
    onHeld(null);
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
          if (!f || !engine) return;
          if (!f.out && Math.hypot(v.clientX - f.x, v.clientY - f.y) > 46) f.out = true;
          if (!f.out) return;
          const home = engine.canvas.getBoundingClientRect();
          engine.move(v.clientX - home.left, v.clientY - home.top);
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

// "3 parts chrome yellow", where a phone leaves out the word "parts" to keep a long recipe to three lines
const units = (s: string) => s.split(/(parts? )/).map((t, i) => (i % 2 ? <span key={i}>{t}</span> : t));

// what this slab is about, then the colour that was taken last. On a phone the tubes have no names, so the one that is held says its own here
function Told({ held }: { held: number | null }) {
  const s = useStore(),
    now = s.picks.find((p) => p.id === s.at),
    [done, flash] = useFlash(1400);
  const look = LOOKS[s.look];
  let what = <p className="hint">{s.back && !now ? 'Your slab, as you left it.' : look.line}</p>;
  if (now)
    what = (
      <>
        <i style={{ background: now.colour.hex }} />
        <div className="words" aria-live="polite">
          <button
            className="hex"
            onClick={() => void copy(now.colour.hex).then((ok) => ok && flash())}
            aria-label={`Copy ${now.colour.hex}`}
          >
            {done ? 'Copied' : now.colour.hex}
          </button>
          <p>{units(recipe(now.parts))}</p>
        </div>
      </>
    );
  return (
    <div className="told">
      {held !== null && <p className="held">{TITLES[held]}</p>}
      <div className={held === null ? 'what' : 'what behind'}>{what}</div>
    </div>
  );
}

function Switches({ onClean, busy }: { onClean: () => void; busy: boolean }) {
  const s = useStore(),
    [told, setTold] = useState('');
  return (
    <div className="switches">
      <button className="do" disabled={!s.undo} onClick={() => setTold(`Undone: ${undo()}`)}>
        Undo
      </button>
      <button className="do" disabled={!s.redo} onClick={() => setTold(`Done again: ${redo()}`)}>
        Redo
      </button>
      <button className="do" onClick={() => set({ edge: !s.edge })} aria-pressed={s.edge}>
        {s.edge ? 'Knife on edge' : 'Knife flat'}
      </button>
      <button className="do" onClick={onClean} disabled={busy}>
        Clean slab
      </button>
      <button onClick={toggleSound} aria-pressed={s.sound}>
        {s.sound ? 'Sound on' : 'Sound off'}
      </button>
      <button onClick={() => set({ motion: !s.motion })} aria-pressed={s.motion}>
        {s.motion ? 'Motion on' : 'Motion off'}
      </button>
      <p className="unseen" role="status">
        {told}
      </p>
    </div>
  );
}
