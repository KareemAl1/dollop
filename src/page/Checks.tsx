// Can everybody read it? Each pair of colours as it is used in the shop, how far apart the two are, in plain words, and the nearest shade that passes.
import type { CSSProperties } from 'react';
import type { RGB } from '../colour/cie.ts';
import type { Dress } from '../palette/dress.ts';
import { edge, ratio, shown, touches, verdict, type Verdict } from '../palette/contrast.ts';
import { BLACK, WHITE } from '../palette/names.ts';
import { remix } from '../store.ts';

const COUNT = ['', 'A touch', 'Two touches', 'Three touches', 'Four touches', 'Five touches', 'Six touches'];
type Row = { title: string; sample: string; style: CSSProperties; r: number; is: Verdict; fix?: [against: RGB, goal: number] };
export function Checks({ dress: d, name }: { dress: Dress; name: string }) {
  const paper = d.paper.colour,
    ink = d.ink.colour,
    button = d.button.colour,
    label = d.label.colour,
    r = (a: RGB, b: RGB) => ratio(a, b),
    rows: Row[] = [
      {
        title: 'Words on the paper',
        sample: 'Aa',
        style: { color: ink.hex, background: paper.hex },
        r: r(ink.srgb, paper.srgb),
        is: verdict(r(ink.srgb, paper.srgb)),
      },
      {
        title: 'Words on the button',
        sample: 'Aa',
        style: { color: label.hex, background: button.hex },
        r: r(label.srgb, button.srgb),
        is: verdict(r(label.srgb, button.srgb)),
        fix: [label.srgb, 4.5],
      },
      {
        title: `Words in ${name}`,
        sample: 'Aa',
        style: { color: button.hex, background: paper.hex },
        r: r(button.srgb, paper.srgb),
        is: verdict(r(button.srgb, paper.srgb)),
        fix: [paper.srgb, 4.5],
      },
      {
        title: 'The button on the paper',
        sample: '',
        style: { background: paper.hex, color: button.hex },
        r: r(button.srgb, paper.srgb),
        is: edge(r(button.srgb, paper.srgb)),
        fix: [paper.srgb, 3],
      },
    ];
  return (
    <div className="checks">
      <h3>Can everybody read it?</h3>
      <ul>
        {rows.map((q) => {
          // whichever of the two paints gets there first
          const ways =
              q.fix && !q.is.good
                ? ([WHITE, BLACK] as const).map((p) => ({ p, way: touches(d.button.parts, p, ...q.fix!) })).filter((w) => w.way)
                : [],
            best = ways.sort((a, b) => a.way!.n - b.way!.n)[0];
          return (
            <li key={q.title}>
              <b className="sample" style={q.style} aria-hidden="true">
                {q.sample ? <span>{q.sample}</span> : <i style={{ background: button.hex }} />}
              </b>
              <p>
                {q.title}: <strong>{q.is.words}</strong>, {shown(q.r)} to 1.
              </p>
              {best?.way && (
                <button onClick={() => remix(best.way!.parts, best.p === WHITE ? 'more white' : 'more black')}>
                  {COUNT[best.way.n] ?? `${best.way.n} touches`} more {best.p === WHITE ? 'white' : 'black'} and it passes
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="note">
        Measured as the web standard asks for it (WCAG 2.2): 4.5 to 1 for words, 3 to 1 for big type and for the edge of a button.
      </p>
    </div>
  );
}
