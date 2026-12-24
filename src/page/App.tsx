import { useEffect, useState } from 'react';
import type { Engine } from '../engine.ts';
import { LOOKS } from '../paint/looks.ts';
import { Bar } from './Bar.tsx';
import { Slab } from './Slab.tsx';
import { useStore } from './use.ts';

export function App() {
  const s = useStore(),
    [engine, setEngine] = useState<Engine | null>(null);
  useEffect(() => {
    document.documentElement.dataset.stone = LOOKS[s.look].stone;
  }, [s.look]);
  useEffect(() => {
    document.documentElement.dataset.motion = s.motion ? 'on' : 'off';
  }, [s.motion]);
  return (
    <main>
      <h1>Dollop</h1>
      <Slab onEngine={setEngine} />
      <Bar />
      <section id="work">{engine ? '' : ''}</section>
    </main>
  );
}
