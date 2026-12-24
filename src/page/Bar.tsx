// The row of colours that were taken. It lies under the slab at first, and stays at the top of the page after that. The chosen one is the one that is worn,
// mixed and stepped further down.
import { useEffect, useState } from 'react';
import { chosen, choose, drop, giveBack, names, palette } from '../store.ts';
import { light } from '../palette/contrast.ts';
import { say } from '../palette/names.ts';
import { useStore } from './use.ts';

// black or white words, whichever reads better
export const on = (c: number[]) => (light([c[0], c[1], c[2]]) > 0.18 ? '#000' : '#fff');
export function Bar({ flat }: { flat: boolean }) {
  const s = useStore(),
    [home, setHome] = useState(true);
  // while the slab is on the screen and nothing was taken yet, the row says what it is for. Further down it shows the colours that are worn until then
  useEffect(() => {
    const eye = new IntersectionObserver(([v]) => setHome(v.isIntersecting), { rootMargin: '-90px 0px 0px' });
    eye.observe(document.querySelector('.first')!);
    return () => eye.disconnect();
  }, []);
  if (!s.picks.length && home && !flat)
    return (
      <nav className="bar empty" aria-label="Your colours">
        <p>
          Your colours line up here. <span>Tap one on the slab.</span>
        </p>
        <a href="#work">See them at work</a>
      </nav>
    );
  const all = palette(s),
    words = names(all),
    at = chosen(s);
  return (
    <nav className="bar" aria-label="Your colours">
      <ul>
        {all.map((p, i) => (
          <li key={p.id} className={i === at ? 'at' : ''} style={{ background: p.colour.hex, color: on(p.colour.srgb) }} data-swatch={p.id}>
            <button
              onClick={() => choose(p.id)}
              aria-pressed={i === at}
              aria-label={`${words[i]}, ${p.colour.hex}: ${say(p.parts)}`}
              onKeyDown={(v) => v.key === 'Delete' && drop(p.id)}
            >
              <b>{words[i]}</b>
              <span>{p.colour.hex}</span>
            </button>
            {i === at && s.picks.length > 0 && (
              <button className="off" onClick={() => drop(p.id)} aria-label={`Remove ${words[i]}`}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {s.before && (
        <p className="lent">
          These came with the link. <button onClick={giveBack}>Get mine back</button>
        </p>
      )}
    </nav>
  );
}
