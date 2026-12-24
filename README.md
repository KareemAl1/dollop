# Dollop

Fat blobs of real paint on a slab. Drag a palette knife through them, watch them fold, streak and turn into a new colour, and take the colours you like with you as a palette for your website.

Blue and yellow make green here, because the colours are not mixed as light but as paint: from the measured spectra of eight oil paints, with the theory of Kubelka and Munk.

It will live at https://dollop.vercel.app.

## What you can do

- Pull the knife flat, on its edge, slowly, quickly. Turn it with the wheel or two fingers, or with Q and R. Press a tube for a dollop, hold it for more, drag away for a string. Tap a colour to keep it. All of it works from the keyboard too.
- Clean the slab with a wide scraper and get the next one. There are three, each with a word of its own.
- See the palette at work on a small made-up paint shop, with the contrast named in plain words and "a touch more white" where it is not enough.
- Pull one knife through two colours twice, once mixed as paint and once as light, and compare eleven steps of a colour both ways.
- Take it with you: CSS variables, a Tailwind 4 theme, design tokens as JSON, a link that holds the palette, or a picture of the slab.
- Undo and redo. The paint stays when the window changes size and when you come back. It is kept in your browser and nowhere else.

There is a calm version (the motion switch), and a still one where there is no WebGL: a picture of the slab, and everything else but the knife. Without scripts all the words are still there.

## Run it

```
npm install
npm start        # builds, then http://127.0.0.1:4402
npm run dev      # http://127.0.0.1:4401 while working
npm test         # colour, paint, palette, undo
```

Node 22.18 or newer. Vite, React and strict TypeScript for the page around the slab. The paint itself is plain TypeScript and WebGL2 and knows nothing about the page.

## How it works

- **Paint** (`src/paint`) is a height field with two layers, the skin and the bed under it. Each cell holds how much of each of the eight paints lies there. Colour is only ever worked out from those amounts.
- **The knife** (`src/paint/knife.ts`) is a straight edge a little above the stone. What stands higher comes onto the blade, what the blade carries goes down behind it. The blade keeps its paint in a roll that turns as it is pushed, so paint is folded, not blurred. Nothing gets lost: `npm test` weighs every paint before and after.
- **Colour** (`src/colour`) comes from published measurements (see `REFERENCES.md`), at ten wavelengths for the picture and thirty-one for the colour you take. Against 28 measured mixes that were kept out of the sum it is off by 2.64 CIEDE2000 on average and by 10.6 at worst.
- **The picture** (`src/draw`) is made again only where something changed. Without a graphics card, only that part is copied to the screen.
- **The palette** (`src/palette`) is pure functions: names, contrast, steps, the link and the files.
- **The page** (`src/page`) is React. `src/store.ts` holds the palette, `src/history.ts` what can be undone, `src/keep.ts` the paint between visits. The build writes the whole page into `index.html`, so every word is there before any script runs.

## Checks

`npm test` covers the colour, the paint, the palette and undo. The rest run in an installed Chrome against a running server (`BASE=http://127.0.0.1:4402/` for the build):

| Tool                 | What it asks                                                                      |
| -------------------- | --------------------------------------------------------------------------------- |
| `tools/live.mjs`     | does the slab answer mouse, keys and fingers, and can a finger still scroll       |
| `tools/page.mjs`     | does everything else hold, from 320 to 3840 wide: keys, copies, link, calm, still |
| `tools/work.mjs`     | does somebody's paint survive undo, another window size, a reload, a clean slab   |
| `tools/nocard.mjs`   | how many pictures a second without a graphics card                                |
| `tools/match.mjs`    | is the colour you take the colour you see                                         |
| `tools/listen.mjs`   | how loud is it                                                                    |
| `tools/pictures.mjs` | makes the share picture, the icon and the still slab out of the page's own paint  |
