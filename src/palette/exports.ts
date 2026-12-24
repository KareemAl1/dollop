// The palette as files somebody can work with. Every colour comes in eleven steps, mixed with white and black like paint.
import type { Parts } from '../colour/recipe.ts';
import { say } from './names.ts';
import { ladder, STEPS } from './steps.ts';

export type Named = { name: string; parts: Parts; steps: { step: number; hex: string; srgb: number[] }[]; at: number };
export function named(names: string[], palette: Parts[]): Named[] {
  return palette.map((parts, i) => {
    const l = ladder(parts);
    return {
      name: names[i],
      parts,
      at: STEPS[l.at],
      steps: STEPS.map((step, k) => ({ step, hex: l.paint[k].hex, srgb: l.paint[k].srgb })),
    };
  });
}
const note = (c: Named) => `${say(c.parts)}. The mix itself is step ${c.at}`;
const lines = (c: Named, start: string) => c.steps.map((s) => `  ${start}${c.name}-${s.step}: ${s.hex};`).join('\n');

export const css = (all: Named[]) => `:root {\n${all.map((c) => `  /* ${note(c)} */\n${lines(c, '--')}`).join('\n\n')}\n}\n`;
// Tailwind 4 reads its colours from the page's own style sheet: bg-moss-500, text-moss-900
export const tailwind = (all: Named[]) =>
  `@import "tailwindcss";\n\n@theme {\n${all.map((c) => `  /* ${note(c)} */\n${lines(c, '--color-')}`).join('\n\n')}\n}\n`;
// The palette file GIMP, Krita and Inkscape open: a row for each colour, red, green and blue from 0 to 255 and then the name
export const gpl = (all: Named[]) =>
  `GIMP Palette\nName: Dollop\nColumns: ${STEPS.length}\n#\n${all
    .map(
      (c) =>
        `# ${note(c)}\n${c.steps
          .map((s) => `${[1, 3, 5].map((i) => String(parseInt(s.hex.slice(i, i + 2), 16)).padStart(3)).join(' ')}\t${c.name} ${s.step}`)
          .join('\n')}`,
    )
    .join('\n')}\n`;
// Design Tokens Community Group, 2025.10
export function tokens(all: Named[]): string {
  const round = (v: number) => +v.toFixed(4);
  return (
    JSON.stringify(
      Object.fromEntries(
        all.map((c) => [
          c.name,
          {
            $type: 'color',
            $description: note(c),
            ...Object.fromEntries(
              c.steps.map((s) => [String(s.step), { $value: { colorSpace: 'srgb', components: s.srgb.map(round), alpha: 1, hex: s.hex } }]),
            ),
          },
        ]),
      ),
      null,
      2,
    ) + '\n'
  );
}
