// The chosen colour as real paint. Whatever happens to its recipe happens here with the knife.
import { useEffect, useRef, useState } from 'react';
import type { Parts } from '../colour/recipe.ts';
import type { Engine } from '../engine.ts';
import { folding, plateScene } from '../scenes.ts';
import type { Swatch } from '../store.ts';
import { Painting } from './Painting.tsx';
import { useSteady } from './use.ts';

const share = (p: Parts) => {
  const s = p.reduce((a, b) => a + b, 0);
  return p.map((v) => v / s);
};
// the one paint that was added, when nothing else about the mix has changed
export function added(from: Parts, to: Parts): number | null {
  const a = share(from),
    b = share(to),
    up = b.map((v, i) => v - a[i]),
    most = up.indexOf(Math.max(...up)),
    rest = (p: number[]) => share(p.map((v, i) => (i === most ? 0 : v)));
  if (up[most] < 0.001) return null;
  if (a[most] === 1 || b[most] === 1) return null;
  const x = rest(a),
    y = rest(b);
  return x.every((v, i) => Math.abs(v - y[i]) < 0.02) ? most : null;
}
// the same colour without any paint
export const Flat = ({ hex }: { hex: string }) => <div className="flat" style={{ background: hex }} />;
export function Plate({ swatch: wanted, room, onFail }: { swatch: Swatch; room: () => number; onFail: () => void }) {
  const [engine, setEngine] = useState<Engine | null>(null),
    swatch = useSteady(wanted),
    last = useRef(swatch);
  useEffect(() => {
    if (!engine || last.current === swatch) return;
    const from = last.current;
    last.current = swatch;
    if (from.id !== swatch.id) return engine.turnOver(plateScene(swatch.parts), engine.calm);
    const paint = added(from.parts, swatch.parts);
    if (paint === null || engine.calm || engine.laying) return engine.stirAll(swatch.parts, engine.calm);
    engine.fold(paint, folding(engine), swatch.parts);
  }, [engine, swatch]);
  return (
    <Painting
      label="The chosen colour on a plate. Arrow keys move the knife, hold space to press it down."
      scene={() => plateScene(last.current.parts)}
      most={4.2e5}
      room={room}
      dry={[<Flat key="flat" hex={swatch.colour.hex} />]}
      onReady={setEngine}
      onGone={() => setEngine(null)}
      onFail={onFail}
    />
  );
}
