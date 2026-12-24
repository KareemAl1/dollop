// The page ends in paint: two words in the visitor's own colours, still wet.
import { useEffect, useRef, useState } from 'react';
import type { Engine, Pick } from '../engine.ts';
import { endScene } from '../scenes.ts';
import { palette, pick, type Swatch } from '../store.ts';
import { Near } from './Near.tsx';
import { Painting } from './Painting.tsx';
import { useStore } from './use.ts';

const scene = (all: Swatch[]) => endScene(all.map((p) => ({ mix: p.parts, dark: p.colour.lab[0] < 22 })));
export function End() {
  const all = palette(useStore());
  return (
    <footer className="end">
      <Near className="floor">
        <Wet all={all} />
      </Near>
      <p>
        Your colours, still wet. Paint and palette stay in this browser, nothing is sent anywhere. <a href="#top">Back up to the slab</a>
      </p>
    </footer>
  );
}
function Wet({ all }: { all: Swatch[] }) {
  const [engine, setEngine] = useState<Engine | null>(null),
    key = all.map((p) => p.parts.join()).join(' '),
    last = useRef(key);
  // it is laid again in new colours, but only while nobody can see it, and never over somebody's work
  useEffect(() => {
    if (!engine || last.current === key || engine.touched) return;
    last.current = key;
    engine.turnOver(scene(all), true);
  }, [engine, key, all]);
  return (
    <Painting
      label="The end of the page, painted in your colours. Arrow keys move the knife, hold space to press it down, enter takes a colour."
      scene={() => scene(all)}
      most={1.3e6}
      room={() => (innerWidth <= 700 ? 118 : 64)}
      onReady={setEngine}
      onGone={() => setEngine(null)}
      onPick={(p: Pick) => pick(p.mix)}
    />
  );
}
