// The palette, to take home: four kinds of file, to copy or to save, a link, and the slab as a picture. Every button says what came of it.
import { useMemo, useState, type ReactNode } from 'react';
import type { Engine } from '../engine.ts';
import { css, gpl, named, tailwind, tokens, type Named } from '../palette/exports.ts';
import { toLink } from '../palette/link.ts';
import { names, palette } from '../store.ts';
import { on } from './Bar.tsx';
import { copy, save, useFlash, useStore } from './use.ts';

type Kind = {
  id: string;
  title: string;
  button: string;
  file: string;
  make: (all: Named[]) => string;
  name: (c: string, step: number) => string;
};
const KINDS: Kind[] = [
  { id: 'css', title: 'CSS variables', button: 'Copy the CSS variables', file: 'dollop.css', make: css, name: (c, n) => `--${c}-${n}` },
  {
    id: 'tailwind',
    title: 'Tailwind 4',
    button: 'Copy the Tailwind theme',
    file: 'dollop.css',
    make: tailwind,
    name: (c, n) => `bg-${c}-${n}`,
  },
  {
    id: 'tokens',
    title: 'Design tokens',
    button: 'Copy the tokens as JSON',
    file: 'dollop.tokens.json',
    make: tokens,
    name: (c, n) => `${c}.${n}`,
  },
  {
    id: 'gpl',
    title: 'Krita, GIMP',
    button: 'Copy the palette file',
    file: 'dollop.gpl',
    make: gpl,
    name: (c, n) => `${c} ${n}`,
  },
];
const HERE = typeof location === 'undefined' ? '' : location.origin + location.pathname;
export function Take({ engine, flat }: { engine: Engine | null; flat: boolean }) {
  const s = useStore(),
    all = palette(s),
    [at, setAt] = useState(0),
    kind = KINDS[at],
    list = useMemo(
      () =>
        named(
          names(all),
          all.map((p) => p.parts),
        ),
      [all],
    ),
    text = kind.make(list),
    link = HERE + toLink(all.map((p) => p.parts));
  return (
    <section className="take" id="take" aria-labelledby="take-title">
      <header>
        <h2 id="take-title">Take it with you</h2>
        <fieldset className="kinds">
          <legend className="unseen">What kind of file</legend>
          {KINDS.map((k, i) => (
            <label key={k.id} className={i === at ? 'at' : ''}>
              <input type="radio" name="kind" checked={i === at} onChange={() => setAt(i)} />
              {k.title}
            </label>
          ))}
        </fieldset>
      </header>
      <div className="wall">
        {list.map((c) => (
          <ol key={c.name} aria-label={c.name}>
            {c.steps.map((v) => (
              <li key={v.step} style={{ background: v.hex, color: on(v.srgb) }}>
                <span>{kind.name(c.name, v.step)}</span>
                <span>{v.hex}</span>
              </li>
            ))}
          </ol>
        ))}
      </div>
      <div className="deeds">
        <Copy text={text} done={`Copied. ${list.length * 11} colours, ready to paste.`}>
          {kind.button}
        </Copy>
        <SaveFile key={kind.id} text={text} file={kind.file} />
        <Copy text={link} done="Copied. Whoever opens it sees your palette.">
          Copy a link to this palette
        </Copy>
        {!flat && <Picture engine={engine} />}
      </div>
      <details>
        <summary>See the file</summary>
        <pre tabIndex={0}>{text}</pre>
      </details>
    </section>
  );
}
function Copy({ text, done, children }: { text: string; done: string; children: ReactNode }) {
  const [good, yes] = useFlash(3200),
    [bad, no] = useFlash(6000);
  return (
    <p className="deed">
      <button className="do" onClick={() => void copy(text).then((ok) => (ok ? yes() : no()))}>
        {children}
      </button>
      <span role="status">{good ? done : bad ? 'Your browser did not let the page copy. The text is under "See the file".' : ''}</span>
    </p>
  );
}
function SaveFile({ text, file }: { text: string; file: string }) {
  const [good, yes] = useFlash(3200);
  return (
    <p className="deed">
      <button
        className="do"
        onClick={() => {
          save(new Blob([text], { type: file.endsWith('.json') ? 'application/json' : 'text/plain' }), file);
          yes();
        }}
      >
        Save it as {file}
      </button>
      <span role="status">{good ? `Saved as ${file}.` : ''}</span>
    </p>
  );
}
function Picture({ engine }: { engine: Engine | null }) {
  const [told, setTold] = useState('');
  const take = () => {
    if (!engine) return setTold('The slab is not there yet. Try again in a moment.');
    const c = engine.stage.photo();
    c.toBlob((b) => {
      if (!b) return setTold('Your browser could not make the picture.');
      save(b, 'dollop-slab.png');
      setTold(`Saved as dollop-slab.png, ${c.width} by ${c.height} dots.`);
    });
  };
  return (
    <p className="deed">
      <button className="do" onClick={take}>
        Save the slab as a picture
      </button>
      <span role="status">{told}</span>
    </p>
  );
}
