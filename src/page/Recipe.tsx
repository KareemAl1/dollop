// The recipe of the chosen colour, to be changed by numbers. Everything the knife can do to a colour can be done here from the keyboard.
import { useState } from 'react';
import { BLACK, NAMES, say, TITLES, WHITE } from '../palette/names.ts';
import { touch } from '../palette/contrast.ts';
import { colour, type Parts } from '../colour/recipe.ts';
import { remix, take, type Swatch } from '../store.ts';

const PURE = NAMES.map((_, i) => colour(NAMES.map((__, k) => +(k === i))).hex),
  small = (p: Parts): Parts => {
    const g = p.reduce((a, b) => {
      while (b) [a, b] = [b, a % b];
      return a;
    }, 0);
    return p.map((v) => v / (g || 1));
  };
export function Recipe({ swatch }: { swatch: Swatch }) {
  const { parts } = swatch,
    [told, setTold] = useState(''),
    to = (p: Parts, name: string) => {
      remix(p, name);
      setTold(`Now ${say(p)}: ${colour(p).hex}`);
    },
    some = parts.filter((n) => n > 0).length;
  return (
    <div className="recipe">
      <div className="more">
        <button onClick={() => to(small(touch(parts, WHITE)), 'a touch of white')}>A touch more white</button>
        <button onClick={() => to(small(touch(parts, BLACK)), 'a touch of black')}>A touch more black</button>
      </div>
      <ul aria-label="Parts of each paint, by weight">
        {NAMES.map((name, i) => (
          <li key={name} className={parts[i] ? '' : 'none'}>
            <i style={{ background: PURE[i] }} />
            <span>{TITLES[i]}</span>
            <button
              disabled={!parts[i] || (some === 1 && parts[i] === 1)}
              onClick={() =>
                to(
                  parts.map((v, k) => (k === i ? v - 1 : v)),
                  `one part less ${name}`,
                )
              }
              aria-label={`One part less ${name}`}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 10h12" />
              </svg>
            </button>
            <output>{parts[i]}</output>
            <button
              onClick={() =>
                to(
                  parts.map((v, k) => (k === i ? v + 1 : v)),
                  `one part more ${name}`,
                )
              }
              aria-label={`One part more ${name}`}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 10h12M10 4v12" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      <button className="link" onClick={() => setTold(`A new colour: ${say(take([1, 0, 0, 0, 0, 0, 0, 0]).parts)}`)}>
        Start another colour from white
      </button>
      <p className="unseen" role="status">
        {told}
      </p>
    </div>
  );
}
