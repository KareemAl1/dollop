# Dollop

Fat blobs of oil paint on a stone slab, and a palette knife. Drag the knife through them and the paint folds, streaks and turns into a new colour. Tap a colour you like and it goes into a row, and the row is a working palette for a website: named, checked for contrast, with its steps, ready to copy.

Blue and yellow make green here. Equal parts of cobalt blue and chrome yellow come out as `#346630`, a deep green. Average the same two the way a program does it and you get `#72783d`, a tired olive. That is the whole idea.

![A scraper clears a slab, the word DOLLOP is laid in thick paint, a knife is pulled through it from blue to yellow and back, five colours are taken, and a small shop further down wears them](docs/dollop.webp)

**Lives at [dollop-paint.vercel.app](https://dollop-paint.vercel.app).**

## What is real in it

- **The colours come from measured paint.** Eight oil paints, ground after old recipes and measured by the people who worked out what Van Gogh had on his palette in 1888. The measurements are free for everybody (CC0) and lie in [`data/`](data). There is no table of nice-looking mixes anywhere: every colour on the slab is worked out from how much of each paint lies in that spot.
- **The paint is a body, not a picture.** Every cell of the slab knows how high the paint stands and what it is made of. The knife is a straight edge a little above the stone. What stands higher comes onto the blade, and what the blade carries goes down behind it. Nothing gets lost: the tests weigh all eight paints before and after 24 pulls.
- **The recipe is the shortest one you could not tell apart.** A tap on plain yellow says "Chrome yellow, nothing else". The parts are parts by weight, as in the measurements, so the shop counts in grams.
- **The sound is made in the browser** out of how fast the knife goes, how much it carries and whether steel touches stone. There are no recordings, no photographs of paint, no models and no graphics library.

What had to be simplified or guessed is said [further down](#what-is-not-to-scale).

![The word OLIVE in black and yellow paint on blue stone, the shop dressed in five taken colours, eleven steps of a green mixed as paint and as light, and WET PAINT in the visitor's own colours on dark stone](docs/parts.webp)

## Run it

You need [Node](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm run dev
```

Then open <http://127.0.0.1:4401>. For the finished build, `npm start` builds it and serves it on <http://127.0.0.1:4402>. `dist/` is a plain static folder with relative links, so it runs from any address.

## Use it

- **Pull.** Press and drag, slowly or quickly, straight or in a curve. Turn the blade with the wheel, with two fingers or with Q and R. "Knife flat" turns to "Knife on edge", and then it scrapes down to the stone.
- **Squeeze.** Press one of the eight paints along the lower edge for a dollop, hold it for more, drag away for a string.
- **Take.** Tap the paint and its colour goes into the row, up to seven of them. The one that is chosen is worn by everything below.
- **See it at work.** A small made-up paint shop wears the palette. Under it stands which pairs can be read, in plain words, and the nearest shade that would do. "A touch more white" folds white into the paint and the shop changes with it.
- **Compare.** One pull through two colours, once as paint and once as light. Under it eleven steps of the chosen colour, both ways.
- **Take it with you.** CSS variables, a Tailwind 4 theme, design tokens as JSON or a palette for Krita, GIMP and Inkscape, to copy or to save as a file. A link that holds the whole palette, or a picture of the slab.
- **Clean slab.** A wide scraper takes everything off, and the next of three slabs comes in with a word of its own. Undo brings the old one back.
- **Keyboard.** The arrow keys move the knife, space presses it down, Enter takes the colour under it, E sets it on edge. Everything else is a button or a field.
- **Motion and sound.** Two switches, both on at first, both remembered. Browsers keep the page silent until the first click, tap or key. In the calm version the word is there at once and nothing moves by itself.

The paint and the palette are kept in your browser, for when you come back. Nothing is sent anywhere, and the page asks no other server for anything.

## How it works

**Colour.** [`src/colour`](src/colour) has the theory of Paul Kubelka and Franz Munk from 1931: how much light a layer of paint swallows and how much it scatters, wavelength by wavelength. `npm run fit` finds those two numbers for each of the eight paints at 31 wavelengths out of 130 measured films. A mix is the average of them, by weight, and only at the very end it becomes a colour for the screen.

**The slab.** [`src/paint/field.ts`](src/paint/field.ts) is up to three million cells with two layers each, the skin and the bed under it. Colour is never stored or moved, only amounts of paint are.

**The knife.** [`src/paint/knife.ts`](src/paint/knife.ts) cuts the blade into lanes. Each lane keeps its paint in a roll that turns as it is pushed, so paint is folded and not blurred: that is where the streaks come from. What the blade ran into comes out later, which is why a letter it crosses does not show through.

**The letters** are pulls with the same knife ([`word.ts`](src/paint/word.ts)). No font was squeezed into paint.

**The picture.** [`src/draw`](src/draw) turns heights into light with one lamp, a shadow and a shine, in WebGL2. Only what changed is drawn again. Without a graphics card that part is copied into plain tiles, because a large WebGL picture is what makes such a computer slow, not the paint.

**The page** around it is React and strict TypeScript, written into `index.html` when it is built. So all the words are there before any script runs, and also where scripts are off. Where there is no WebGL the slab is a picture, and everything but the knife still works. The paint knows nothing about the page.

### What is not to scale

Nobody measured a mix of blue and yellow, the green is what the theory makes of the two. The slab moves paint by volume but mixes it by weight, as if all eight were equally heavy. How stiff the paint is and how it lets go of the blade was set by eye. The white that was measured is a creamy, rather weak zinc white, so pale tints are warmer here than they would be with a modern white, and mixes stay darker. Everything that was looked up is in [REFERENCES.md](REFERENCES.md), with the licences in [SOURCES.csv](SOURCES.csv).

## Measured

All of it on one Windows PC with a fast processor (Core i7-14700K), Chrome 159, the finished build. The speed is **without a graphics card**: Chrome draws everything on the processor, as it does where "Use graphics acceleration" is switched off. A real window and a real mouse, `tools/nocard.mjs`.

| Pictures a second         | 1920 by 911 | 2560 by 1300, 1.5 dots a pixel | 390 by 844 |
| ------------------------- | ----------- | ------------------------------ | ---------- |
| the knife plays by itself | 237         | 147                            | 240        |
| hovering                  | 238         | 222                            | 240        |
| a slow pull               | 177         | 127                            | 239        |
| a quick pull right across | 141         | 116                            | 237        |
| round and round           | 131         | 97                             | 218        |
| scrolling down the page   | 168         | 82                             | 222        |
| a touch more white        | 152         | 70                             | 212        |
| a pull in the two strips  | 190         | 85                             | 224        |

- **Longest single wait** in all of that: 50 ms at 1920 and 75 ms at 2560, both while scrolling past a painting for the first time.
- **First touch** to the end of the next picture: 22 ms or less, after that 6 to 8.
- **Colour against measured mixes** that were kept out of the sum: off by 2.64 CIEDE2000 on average, by 10.57 at worst, over 28 of them. About 1 is what a careful eye can tell apart side by side. The 130 films that went into the sum: 1.96 on average.
- **The colour you take against the colour you see**, read off the screen in 151 flat places: half are within 1.9, nine in ten within 3.9, the worst is off by 9.3.
- **Recipes** of 400 random mixes: off by 1.15 on average, half of them in five parts or fewer, nine in ten in 14 or fewer.
- **Paint lost** in 24 pulls: 0.0000% of the worst of the eight.
- **Flashes**: three in a second at most, while a script scrubs black through yellow and presses five buttons a second.
- **Sound**: -29.5 LUFS over a rehearsed visit, true peak -8.5 dBFS.
- **Over the line** until the word lies there: about 240 kB, font included. The word itself takes two to three seconds to be laid, in sight.

## What nobody has checked

Safari and Firefox. A real phone or tablet, only Chrome pretending to be one, with a finger made by a script. A screen reader with somebody who needs it. An ear: the sound was made and judged with meters. A PC other than this one, least of all a slower one. And no painter has been asked.

## Where things are

|                                         |                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------- |
| `src/colour/`                           | paint to colour: the theory, the eight paints, the recipe                   |
| `src/paint/`                            | the slab, the knife, the scraper, the tubes, and the words they write       |
| `src/draw/`                             | everything that is drawn                                                    |
| `src/engine.ts`                         | the hand, the clock and the slab together                                   |
| `src/palette/`                          | names, contrast, steps, the link and the files: plain functions             |
| `src/page/`                             | the page around the slab                                                    |
| `src/sound/`                            | what the knife sounds like                                                  |
| `src/store.ts`, `history.ts`, `keep.ts` | the palette, what can be undone, and the paint between two visits           |
| `tools/`                                | the checks, the meters, and the scripts that take the pictures and the film |

## Checks

`npm test` covers the colour, the paint, the palette and undo. The others drive an installed Chrome against a served page. They use the finished build on port 4402 unless told otherwise.

| Command                                            | What it asks                                                                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                                         | 31 tests                                                                                                                                    |
| `node tools/live.mjs <folder>`                     | does the slab answer mouse, keys and fingers, and can a finger still scroll past it                                                         |
| `node tools/page.mjs`                              | does everything else hold, from 320 to 3840 wide: keys, copies, link, calm version, still version, seven colours in the row                 |
| `node tools/work.mjs`                              | does somebody's paint survive undo, another window size, a closed page and a clean slab                                                     |
| `node tools/visit.mjs`                             | a whole first visit: every request, every complaint, every export, the link in another browser, the page without WebGL and without scripts  |
| `node tools/jump.mjs <folder> [wide, phone, slow]` | somebody jumps down right after loading: is every section whole, and does every word stay where it is                                       |
| `node tools/match.mjs`                             | is the colour that is taken the colour that is seen                                                                                         |
| `node tools/nocard.mjs 1920,911,1`                 | pictures a second without a graphics card                                                                                                   |
| `node tools/first.mjs`                             | how long the first touch waits                                                                                                              |
| `node tools/listen.mjs`                            | how loud it is                                                                                                                              |
| `node tools/record.mjs slab`, then `cut`           | the film above. `wild` is a visitor who scrubs and hammers, for `node tools/flash.mjs <film>`, which counts flashes the way WCAG 2.3.1 does |
