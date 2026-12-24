// The palette at work: a small made-up shop that wears whatever colours were taken.
import { useId, useRef, useState, type CSSProperties } from 'react';
import { curve } from '../colour/recipe.ts';
import { ratio } from '../palette/contrast.ts';
import { dress, type Dress } from '../palette/dress.ts';
import { NAMES } from '../palette/names.ts';
import { chosen, giveBack, names, palette } from '../store.ts';
import { Checks } from './Checks.tsx';
import { Near } from './Near.tsx';
import { Plate } from './Plate.tsx';
import { Recipe } from './Recipe.tsx';
import { useStore } from './use.ts';

// by weight, because the paints that were measured were mixed on a balance
const SIZES = [
  { g: 250, words: '250 g' },
  { g: 1000, words: '1 kg' },
  { g: 5000, words: '5 kg' },
];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1),
  amount = (g: number) => (g >= 1000 ? `${+(g / 1000).toFixed(2)} kg` : g >= 10 ? `${Math.round(g)} g` : `${+g.toFixed(1)} g`);

export function Shop() {
  const s = useStore(),
    all = palette(s),
    at = chosen(s),
    words = names(all),
    d = dress(
      all.map((p) => p.parts),
      at,
    ),
    mix = useRef<HTMLDivElement>(null),
    // how much of the plate lies under the recipe. On a phone the recipe comes after it
    covered = () => {
      const [plate, desk] = [...mix.current!.children].map((c) => c.getBoundingClientRect());
      return Math.max(0, plate.bottom - desk.top);
    };
  const style = {
    '--paper': d.paper.colour.hex,
    '--words': d.ink.colour.hex,
    '--button': d.button.colour.hex,
    '--label': d.label.colour.hex,
    // the page does not put words where nobody can read them, it only shows what they would look like
    '--big': (ratio(d.button.colour.srgb, d.paper.colour.srgb) >= 3 ? d.button : d.ink).colour.hex,
  } as CSSProperties;
  return (
    <section className="work" id="work" style={style} aria-labelledby="work-title">
      <div className="mix" ref={mix}>
        <Near className="plate" still={<div className="flat" style={{ background: all[at].colour.hex }} />}>
          {(fail) => <Plate swatch={all[at]} room={covered} onFail={fail} />}
        </Near>
        <div className="desk">
          <Recipe swatch={all[at]} />
        </div>
      </div>
      <div className="shop">
        <h2 id="work-title">Your palette at work</h2>
        <p className="note">
          A made-up shop in{' '}
          {s.before ? (
            <>
              the colours that came with the link. <button onClick={giveBack}>Get mine back</button>.
            </>
          ) : s.picks.length ? (
            'your colours.'
          ) : (
            'five colours of ours, until you take your own.'
          )}{' '}
          Pick another one in the row above and it moves to the button.
        </p>
        <Order key={all[at].id} name={words[at]} dress={d} />
        <Chart lines={all.map((p, i) => ({ name: words[i], hex: p.colour.hex, y: curve(p.parts) }))} at={at} />
      </div>
      <Checks dress={d} name={words[at]} />
    </section>
  );
}

function Order({ name, dress: d }: { name: string; dress: Dress }) {
  const [size, setSize] = useState(1),
    [sent, setSent] = useState<string | null>(null),
    [lid, setLid] = useState(''),
    id = useId(),
    { parts } = d.button,
    sum = parts.reduce((a, b) => a + b, 0);
  return (
    <form
      className="order"
      onSubmit={(v) => {
        v.preventDefault();
        setSent(lid.trim());
      }}
    >
      <p className="big">{cap(name.replace(/-\d+$/, ''))}, by the tub</p>
      <ul className="goes" aria-label="What goes in">
        {parts.map((n, i) => n > 0 && <li key={i}>{`${amount((SIZES[size].g * n) / sum)} ${NAMES[i]}`}</li>)}
      </ul>
      <fieldset>
        <legend>How much</legend>
        <div className="sizes">
          {SIZES.map((z, i) => (
            <label key={z.g} className={i === size ? 'at' : ''}>
              <input type="radio" name={id} checked={i === size} onChange={() => setSize(i)} />
              {z.words}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field" htmlFor={`${id}-lid`}>
        Name on the lid
        <input id={`${id}-lid`} value={lid} maxLength={40} autoComplete="off" onChange={(v) => setLid(v.target.value)} />
      </label>
      <button className="buy">Order {SIZES[size].words}</button>
      <p className="answer" role="status">
        {sent !== null &&
          `Nothing was sent${sent && `, and nobody writes "${sent}" on a lid`}. There is no shop. The colour and its recipe are real.`}
      </p>
    </form>
  );
}

// How much of each kind of light the paints send back: the measured thing behind every colour on this page
type Line = { name: string; hex: string; y: number[] };
function Chart({ lines, at }: { lines: Line[]; at: number }) {
  const W = 600,
    H = 230,
    x = (i: number) => (i / 30) * W,
    y = (v: number) => H - v * H,
    path = (l: Line) => l.y.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(''),
    now = lines[at];
  return (
    <figure className="chart">
      <figcaption>
        How much light each paint sends back <span>The line at the top is all of it</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${lines.map((l) => `${l.name} sends back most around ${400 + 10 * l.y.indexOf(Math.max(...l.y))} nanometres`).join('; ')}.`}
      >
        <path d={`${path(now)}L${W} ${H}L0 ${H}Z`} fill={now.hex} />
        <path d={`M0 0H${W}`} fill="none" className="line all" />
        {lines.map((l, i) => i !== at && <path key={i} d={path(l)} fill="none" stroke={l.hex} className="line" />)}
        <path d={path(now)} fill="none" className="line top" />
      </svg>
      <div className="axis" aria-hidden="true">
        <span>400 nm, violet</span>
        <span>500</span>
        <span>600</span>
        <span>700, red</span>
      </div>
    </figure>
  );
}
