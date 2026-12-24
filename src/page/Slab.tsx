// The first screen: the slab with its word, the paints along the lower edge, and the switches.
import { useEffect, useRef, useState } from 'react';
import type { Dab, Engine, Pick } from '../engine.ts';
import { fetchKept, forget as forgetSlab, keep } from '../keep.ts';
import { LOOKS } from '../paint/looks.ts';
import { wordScene } from '../scenes.ts';
import { did, forget, get, pick, set, type Swatch } from '../store.ts';
import { Chip } from './Chip.tsx';
import { FLAG } from './flags.ts';
import { say, warm } from './ear.ts';
import { Painting } from './Painting.tsx';
import { Tray } from './Tray.tsx';

const LABEL =
  'The slab. Arrow keys move the knife, hold space to press it down, enter takes the colour under it, E sets it on edge, Q and R turn it. The same can be done with numbers under Your palette at work.';
// where nothing can move: a picture of the slab, and why
const Still = () => (
  <picture>
    <source media="(max-width: 700px)" srcSet="./slab-tall.webp" />
    <img className="photo" src="./slab.webp" alt="The word Dollop in thick oil paint on pale stone, from blue over green to yellow" />
  </picture>
);
const Sorry = ({ why }: { why: string }) => (
  <p className="sorry">{why}, so this is only a picture of the slab, and the knife cannot be pulled. The colours, their recipes and the files are all further down.</p>
);
export type Taken = { swatch: Swatch; x: number; y: number; n: number };

type Props = { onEngine: (e: Engine | null) => void; flat: boolean; onFlat: () => void };
export function Slab({ onEngine, flat, onFlat }: Props) {
  const box = useRef<HTMLElement>(null),
    floor = useRef<HTMLDivElement>(null),
    [engine, setEngine] = useState<Engine | null>(null),
    [taken, setTaken] = useState<Taken | null>(null),
    [busy, setBusy] = useState(false);

  // where the paints lie is decided by the page, and the slab puts a dab there
  const tubes = (): Dab[] => {
    const home = box.current!.getBoundingClientRect(),
      under = home.width <= 700 || home.height <= 480; // the tail goes under the paint where there is no room beside it
    return [...box.current!.querySelectorAll('.tube i')].map((el, paint) => {
      const r = el.getBoundingClientRect(),
        x = r.left - home.left + r.width / 2,
        y = r.top - home.top + r.height / 2;
      return {
        x,
        y,
        paint,
        tail: under
          ? [
              [x - 11, y + 12],
              [x - 7, y + 21],
              [x + 4, y + 25],
              [x + 20, y + 24],
            ]
          : [
              [x + 8, y + 14],
              [x + 24, y + 9],
              [x + 40, y + 3],
              [x + 57, y + 1],
            ],
      };
    });
  };
  const ready = (e: Engine) => {
    e.did = did;
    e.resized = () => forget((n) => n === 'pull' || n === 'squeeze' || n === 'a clean slab');
    setEngine(e);
    onEngine(e);
    warm();
    window.dollop = e;
    if (get().kept)
      void fetchKept().then((k) => {
        if (k) e.bring(k);
        else set({ kept: false });
      });
  };
  // what was done is written down as soon as the hand rests, and at once when the page goes away
  useEffect(() => {
    if (!engine) return;
    const write = (most: number) => {
      const t = engine.unkept(most);
      if (!t) return;
      if (!get().kept) set({ kept: true });
      const { w, h } = engine.field;
      keep({ w, h, floor: engine.floor }, t).catch(() => set({ kept: false }));
    };
    const slow = setInterval(() => engine.still && write(24), 60),
      gone = () => document.visibilityState === 'hidden' && write(1e9);
    document.addEventListener('visibilitychange', gone);
    return () => {
      clearInterval(slow);
      document.removeEventListener('visibilitychange', gone);
    };
  }, [engine]);

  const onPick = (p: Pick) => setTaken((t) => ({ swatch: pick(p.mix), x: p.x, y: p.y, n: (t?.n ?? 0) + 1 }));

  // the scraper takes everything off, and the next slab is pushed in from the right
  const clean = () => {
    if (!engine || busy) return;
    const from = get().look,
      to = (from + 1) % LOOKS.length,
      old = engine.touched ? engine.save() : null,
      calm = engine.calm;
    let bytes = 0;
    if (old) for (const t of old.tiles.values()) bytes += t.byteLength;
    const other = (look: number, atOnce: boolean) => {
      set({ look, kept: false });
      void forgetSlab();
      engine.turnOver(wordScene(LOOKS[look]), atOnce);
    };
    if (old)
      did({
        name: 'a clean slab',
        bytes,
        undo: () => {
          other(from, true);
          engine.bring(old);
        },
        redo: () => other(to, true),
      });
    if (calm) return other(to, true);
    setBusy(true);
    engine.wipe(() => {
      const el = floor.current!,
        photo = engine.stage.photo();
      photo.className = 'photo';
      el.before(photo);
      engine.hold = true;
      other(to, false);
      const run = el.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], {
        duration: 620,
        easing: 'cubic-bezier(.3,0,.45,1)',
      });
      el.classList.add('coming');
      box.current!.classList.add('changing');
      void run.finished
        .catch(() => null)
        .then(() => {
          photo.remove();
          el.classList.remove('coming');
          box.current?.classList.remove('changing');
          engine.hold = false;
          say('thud', 1, 0.4);
          setBusy(false);
        });
    });
  };

  return (
    <section className="first" ref={box} aria-label="The slab">
      <div className="floor" ref={floor}>
        <Painting
          label={LABEL}
          scene={() => wordScene(LOOKS[FLAG.look || get().look] ?? LOOKS[0])}
          room={() => {
            const home = box.current!.getBoundingClientRect();
            return home.bottom - box.current!.querySelector('.tray')!.getBoundingClientRect().top;
          }}
          tubes={tubes}
          onReady={ready}
          onGone={() => {
            setEngine(null);
            onEngine(null);
          }}
          onPick={onPick}
          onFail={onFlat}
        />
        {flat && <Still />}
        <noscript>
          <Still />
        </noscript>
      </div>
      {flat ? <Sorry why="This browser has no WebGL" /> : <Tray engine={engine} onClean={clean} busy={busy} />}
      <noscript>
        <Sorry why="Scripts are off" />
      </noscript>
      {taken && <Chip key={taken.n} taken={taken} />}
    </section>
  );
}
