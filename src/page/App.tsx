import { useEffect, useState } from 'react';
import type { Engine } from '../engine.ts';
import { LOOKS } from '../paint/looks.ts';
import { Bar } from './Bar.tsx';
import { End } from './End.tsx';
import { Light } from './Light.tsx';
import { Shop } from './Shop.tsx';
import { Slab } from './Slab.tsx';
import { Take } from './Take.tsx';
import { useStore } from './use.ts';

export function App() {
  const s = useStore(),
    [engine, setEngine] = useState<Engine | null>(null),
    [flat, setFlat] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.stone = LOOKS[s.look].stone;
  }, [s.look]);
  useEffect(() => {
    document.documentElement.dataset.motion = s.motion ? 'on' : 'off';
  }, [s.motion]);
  return (
    <main id="top">
      <h1>Dollop</h1>
      <Slab onEngine={setEngine} flat={flat} onFlat={() => setFlat(true)} />
      <Bar flat={flat} />
      <Shop />
      <Light />
      <Take engine={engine} />
      <End />
    </main>
  );
}
