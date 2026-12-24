# Dollop

Fat blobs of real paint on a slab. Drag a palette knife through them, watch them fold, streak and turn into a new colour, and take the colours you like with you.

Blue and yellow make green here, because the colours are not mixed as light but as paint: from the measured spectra of eight oil paints, with Kubelka-Munk theory.

## Run it

```
npm install
npm start        # builds, then http://127.0.0.1:4402
npm run dev      # http://127.0.0.1:4401 while working
npm test         # colour and paint
```

Node 22.18 or newer. Vite, React and TypeScript for the page around the slab; the paint itself is plain TypeScript and WebGL2 and knows nothing about the page.

## How it works

- **Paint** (`src/paint`) is a height field with two layers, the skin and the bed under it. Each cell holds how much of each of the eight paints lies there. Colour is only ever worked out from those amounts.
- **The knife** (`src/paint/knife.ts`) is a straight edge a little above the stone. What stands higher comes onto the blade, what the blade carries goes down behind it. The blade keeps its paint in a roll that turns as it is pushed, so paint is folded, not blurred. Nothing gets lost: `npm test` weighs every paint before and after.
- **Colour** (`src/colour`) comes from published measurements (see `REFERENCES.md`), at ten wavelengths for the picture and thirty-one for the colour you take.
- **The picture** (`src/draw`) is made again only where something changed. Without a graphics card, only that part is copied to the screen.

## Checks

`tools/nocard.mjs` counts pictures a second in a Chrome without graphics acceleration, `tools/live.mjs` uses the page with a mouse, keys and fingers, `tools/match.mjs` compares the colour you take with the colour on the screen, `tools/listen.mjs` measures the sound.
