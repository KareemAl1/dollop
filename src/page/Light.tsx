// The proof: one pull of the knife, once with the colours of paint and once with the colours of numbers, and the eleven steps of a colour both ways.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Engine } from '../engine.ts';
import { asLight } from '../paint/light.ts';
import { halfway, ladder, partner, STEPS } from '../palette/steps.ts';
import { pairScene } from '../scenes.ts';
import { chosen, names, palette, pick, swatch as make, type Swatch } from '../store.ts';
import { on } from './Bar.tsx';
import { Near } from './Near.tsx';
import { Painting } from './Painting.tsx';
import { useSteady, useStore } from './use.ts';

const ALONE = [make([0, 1, 0, 0, 0, 0, 0, 0]), make([1, 0, 0, 0, 0, 5, 0, 0])]; // yellow and blue
export function Light() {
  const s = useStore(),
    mine = palette(s),
    // one colour alone has nothing to meet, so it gets one of the tubes: yellow, or blue if there is yellow in it
    all = mine.length > 1 ? mine : [...mine, ALONE[mine[0].parts[1] ? 1 : 0]],
    words = names(all),
    at = chosen(s),
    [wish, setWish] = useState<number | null>(null),
    found = useMemo(() => partner(all, at), [all, at]),
    asked = all.findIndex((p) => p.id === wish),
    other = asked >= 0 && asked !== at ? asked : found,
    a = all[at],
    b = all[other];
  return (
    <section className="light" aria-labelledby="light-title">
      <header>
        <h2 id="light-title">One pull, as paint and as light</h2>
        <p>
          Put the knife into either of the two, both move. Above, {words[at]} and {words[other]} mix the way paint does. Below, the same
          amounts are mixed the way a program does it, by averaging the numbers. The two chips are what equal parts come to.
        </p>
        {all.length > 2 && (
          <fieldset className="with">
            <legend>Mix {words[at]} with</legend>
            {all.map(
              (p, i) =>
                i !== at && (
                  <label key={p.id} className={i === other ? 'at' : ''}>
                    <input type="radio" name="with" checked={i === other} onChange={() => setWish(p.id)} />
                    <i style={{ background: p.colour.hex }} />
                    {words[i]}
                  </label>
                ),
            )}
          </fieldset>
        )}
      </header>
      <Near className="panes" still={<Flat a={a} b={b} />}>
        {(fail) => <Pair a={a} b={b} onFail={fail} />}
      </Near>
      <Steps swatch={a} name={words[at]} />
      <Method />
    </section>
  );
}
// what equal parts of the two come to
const Mark = ({ how, hex }: { how: string; hex: string }) => (
  <p>
    <i style={{ background: hex }} />
    <b>{how}</b> {hex}
  </p>
);
// both answers side by side, where there is no paint to pull
function Flat({ a, b }: { a: Swatch; b: Swatch }) {
  const { paint, light } = halfway(a.parts, b.parts);
  return [paint.hex, light.hex].map((hex, i) => (
    <div className="pane" key={i}>
      <Three all={[a.colour.hex, hex, b.colour.hex]} />
      <Mark how={i ? 'As light' : 'As paint'} hex={hex} />
    </div>
  ));
}
const Three = ({ all }: { all: string[] }) => (
  <div className="flat three">
    {all.map((c, k) => (
      <div key={k} style={{ background: c }} />
    ))}
  </div>
);
function Pair({ a, b, onFail }: { a: Swatch; b: Swatch; onFail: () => void }) {
  const [engine, setEngine] = useState<Engine | null>(null),
    key = `${a.parts} ${b.parts}`,
    now = useSteady(key),
    last = useRef(key),
    { paint, light } = halfway(a.parts, b.parts);
  useEffect(() => {
    if (!engine || last.current === now) return;
    last.current = now;
    engine.turnOver(pairScene(a.parts, b.parts), engine.calm, asLight(a.parts, b.parts));
  }, [engine, now, a, b]);
  return (
    <Painting
      label="Two colours in a strip. Arrow keys move the knife, hold space to press it down."
      scene={() => pairScene(a.parts, b.parts)}
      mirror={() => asLight(a.parts, b.parts)}
      most={4e5}
      onReady={setEngine}
      onGone={() => setEngine(null)}
      onFail={onFail}
      captions={[<Mark key="p" how="As paint" hex={paint.hex} />, <Mark key="l" how="As light" hex={light.hex} />]}
      dry={[paint.hex, light.hex].map((hex) => (
        <Three key={hex} all={[a.colour.hex, hex, b.colour.hex]} />
      ))}
    />
  );
}

function Steps({ swatch, name }: { swatch: Swatch; name: string }) {
  const l = useMemo(() => ladder(swatch.parts), [swatch]);
  return (
    <div className="steps">
      <h3>Eleven steps of {name}</h3>
      <p>
        As paint, zinc white is mixed in for the tints and bone black for the shades. As light, the numbers are moved towards white and
        black. The two of a pair are equally light, so all you see is what became of the colour. The palest paints turn creamy, because the
        zinc white that was measured is. Tap a painted one to take it.
      </p>
      <div className="rows">
        <h4>As paint</h4>
        <ol>
          {l.paint.map((c, i) => (
            <li key={STEPS[i]}>
              <button
                style={{ background: c.hex, color: on(c.srgb) }}
                onClick={() => pick(l.mixes[i])}
                aria-label={`Take step ${STEPS[i]}, ${c.hex}`}
              >
                <b>{STEPS[i]}</b>
                <span>{c.hex}</span>
              </button>
            </li>
          ))}
        </ol>
        <h4>As light</h4>
        <ol>
          {l.light.map((c, i) => (
            <li key={STEPS[i]} style={{ background: c.hex, color: on(c.srgb) }}>
              <b>{STEPS[i]}</b>
              <span>{c.hex}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const Method = () => (
  <div className="method">
    <div>
      <h3>Where the colours come from</h3>
      <p>
        Eight oil paints were measured by M. Geldof and four colleagues and published in 2018, from violet to red, in thin films over black
        and over white. Those films say how much light each paint swallows and how much it scatters. How the two make a colour, in a layer
        of any thickness, was written down by Paul Kubelka and Franz Munk in 1931. Every spot of paint on this page is worked out that way.
      </p>
      <p className="links">
        <a href="https://doi.org/10.1186/s40494-018-0181-6">The measurements, 2018</a>
        <a href="https://www.graphics.cornell.edu/~westin/pubs/kubelka.pdf">Kubelka and Munk, 1931, in English</a>
      </p>
    </div>
    <div>
      <h3>How far off they are</h3>
      <p>
        28 measured mixes were kept out of the sum to test it. It misses them by 2.64 on average and by 10.6 at worst. The unit is
        CIEDE2000, and 1 is about what a careful eye can tell with the two side by side.
      </p>
      <p>
        Nobody in that data measured blue with yellow. The green is worked out from what each of the two does alone and in white. How stiff
        the paint is and how thick it lies was set by eye.
      </p>
    </div>
  </div>
);
