// The page ends in paint: two words in the visitor's own colours, still wet.
import { useEffect, useRef, useState } from 'react';
import { colour } from '../colour/recipe.ts';
import type { Engine, Pick } from '../engine.ts';
import { endScene } from '../scenes.ts';
import { palette, pick, type Swatch } from '../store.ts';
import { Near } from './Near.tsx';
import { Painting } from './Painting.tsx';
import { useStore } from './use.ts';

const dark = (p: Swatch) => p.colour.lab[0] < 22;
// a colour that is nearly black gets white until it can be seen on the stone, as it does in the paint
function lit(p: Swatch): string {
  let c = p.colour;
  const all = p.parts.reduce((a, b) => a + b, 0);
  for (let w = 1; c.lab[0] < 40 && w < 40; w *= 1.6) c = colour(p.parts.map((v, i) => v + (i ? 0 : w * all)));
  return c.hex;
}
const scene = (all: Swatch[]) => endScene(all.map((p) => ({ mix: p.parts, dark: dark(p) })));
export function End() {
  const all = palette(useStore());
  return (
    <footer className="end">
      <Near className="floor" still={<Dry all={all} />}>
        {(fail) => <Wet all={all} onFail={fail} />}
      </Near>
      <p>
        Your colours, still wet. Paint and palette stay in this browser, nothing is sent anywhere. <a href="#top">Back up to the slab</a>
      </p>
    </footer>
  );
}
// the same two words in type, where there is no paint, and in two lines where the paint has two
function Dry({ all }: { all: Swatch[] }) {
  return (
    <p className="dry" aria-hidden="true">
      {['Wet', 'paint'].map((word, k) => (
        <span key={word}>
          {[...word].map((c, i) => (
            <span key={i} style={{ color: lit(all[Math.round(((k * 3 + i) / 7) * (all.length - 1))]) }}>
              {c}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}
function Wet({ all, onFail }: { all: Swatch[]; onFail: () => void }) {
  const [engine, setEngine] = useState<Engine | null>(null),
    key = all.map((p) => p.parts.join()).join(' '),
    last = useRef(key);
  // it is laid again in new colours, but never over somebody's work
  useEffect(() => {
    if (!engine || last.current === key || engine.touched) return;
    last.current = key;
    engine.turnOver(scene(all), engine.calm);
    engine.layAside();
  }, [engine, key, all]);
  return (
    <Painting
      label="The end of the page, painted in your colours. Arrow keys move the knife, hold space to press it down, enter takes a colour."
      scene={() => scene(all)}
      most={2.4e6}
      dry={[<Dry key="dry" all={all} />]}
      room={() => document.querySelector<HTMLElement>('.end > p')!.offsetHeight + 24}
      onReady={setEngine}
      onGone={() => setEngine(null)}
      onFail={onFail}
      onPick={(p: Pick) => pick(p.mix, p.seen)}
    />
  );
}
