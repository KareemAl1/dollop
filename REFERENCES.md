# References

Every fact on the page and in the code that is not our own measurement, and where it comes from.

## Colour

- **The paints.** M. Geldof, A. N. Proaño Gaibor, F. Ligterink, E. Hendriks and E. Kirchner, "Reconstructing Van Gogh's palette to determine the optical characteristics of his paints", _Heritage Science_ 6:17 (2018), doi 10.1186/s40494-018-0181-6. Open access, CC BY 4.0. They ground sixteen oil paints after recipes of the time, matched to _Field with Irises near Arles_ (1888), drew films of 0.1 mm over a black and a white card and measured them from 400 to 700 nm with a Konica Minolta CM-2600d, specular light included. Bone black was added by them to work out K and S, it was not part of the painting's palette.
- **The measurements themselves.** `data/revigo-*.txt`, from https://github.com/fligt/revigo-spectra at commit f09ed729f0826f0161b70ecb125fe597b31ea297, CC0 1.0. We use eight of the paints: zinc white, chrome yellow, red lead (minium), vermilion, geranium lake (eosin), cobalt blue, viridian and bone black.
- **Where the theory comes from.** P. Kubelka and F. Munk, "Ein Beitrag zur Optik der Farbanstriche", _Zeitschrift für technische Physik_ 12, 593 to 601 (1931). The page links the English translation by S. H. Westin, https://www.graphics.cornell.edu/~westin/pubs/kubelka.pdf.
- **How paint mixes.** Two-constant Kubelka-Munk theory. K is how much a paint swallows, S how much it scatters, at each wavelength; a mix has the average of both (Duncan's rule), and the shares in that average are shares by weight, because that is how the paper mixed and counted them. So one part in a recipe here is a part by weight of ready paint out of the tube, oil included. The equations and the two numbers for light turned back at the surface (k1 = 0.04, k2 = 0.49) are the ones in the paper above. The surface correction is from J. L. Saunderson, "Calculation of the Color of Pigmented Plastics", _J. Opt. Soc. Am._ 32, 727 (1942), doi 10.1364/JOSA.32.000727.
- **How we got K and S.** `tools/fit.ts` finds, for each of 31 wavelengths, the K and S of every paint that explain all the measured films at once: pure paints and mixes, over black and over white, with the film thickness as measured. Least squares (Levenberg-Marquardt), nothing by hand.
- **From spectrum to screen.** CIE 1931 2 degree observer and D65, tables from the colour-science package (BSD-3-Clause).
- **How far apart two colours are.** CIEDE2000. G. Sharma, W. Wu and E. N. Dalal, "The CIEDE2000 color-difference formula: Implementation notes, supplementary test data, and mathematical observations", _Color Research and Application_ 30, 21 to 30 (2005), doi 10.1002/col.20070. Our formula gives their published numbers for the 27 pairs in `tests/colour.test.ts`.

### How good it is (`npm test`)

| What                                                                       | CIEDE2000                                                                             |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 130 measured swatches the numbers were fitted to                           | mean 1.96, middle 1.62, worst 8.43                                                    |
| 28 measured mixes kept out of the fit                                      | mean 2.64, middle 1.95, worst 10.57 (half geranium lake, half zinc white, over black) |
| the ten wavelengths that draw the picture against all 31, 1500 thick mixes | mean 0.21, worst 1.35                                                                 |
| the short recipe against the mix it was read from, 400 mixes               | mean 1.15, worst 5.09. Half have up to 5 parts, nine in ten up to 14                  |

**What is not measured:** the set holds no mix of blue and yellow. The green is what the theory gives for cobalt blue and chrome yellow, whose own films and whose mixes with white are measured. The page must not say it was measured.

## The palette

- **Contrast.** The ratio and the limits (4.5 to 1 for words, 3 to 1 for big type and for the edge of a control) are those of the Web Content Accessibility Guidelines 2.2, criteria 1.4.3 and 1.4.11, https://www.w3.org/TR/WCAG22/. The words for it, "reads easily" or "too close to read", are ours.
- **Mixed like light** means what most programs do and what `color-mix(in srgb, ...)` does: the average of the two colours' numbers. Its steps are moved towards #fff and #000 until they are as light as the painted ones, so that only the colour differs.
- **Tailwind.** Version 4 takes colours as `--color-*` variables in an `@theme` block, https://tailwindcss.com/docs/theme.
- **Design tokens.** The format of the Design Tokens Community Group, version 2025.10: https://www.designtokens.org/tr/2025.10/format/ and https://www.designtokens.org/tr/2025.10/color/.
- **The shop** is made up. The amounts in its recipe are the parts of the mix as the paint model uses them, by weight, so 2 zinc white, 1 chrome yellow and 2 cobalt blue make a kilo out of 400, 200 and 400 grams. Its chart is the share of light each colour of the palette sends back from 400 to 700 nm, worked out from the same measurements.

### What we did not use, and why

- Mixbox and its tables: not free for commercial use.
- Paint spectra from the makers of modern colours: no licence that allows it, or not to be downloaded.
- `painting_tools` data: CC BY-NC-SA, not for commercial use.

## What wet paint looks like

Photographs looked at, on Pexels, to learn from. Nothing was copied or traced, none of them ships. By number: 6108799 and 6108839 (Polina), 10532817 (Ron Lach), 15512758 and 15957753 (Ulrick Trappschuh), 6732552 (Thirdman), 31251952 (Huy Nguyễn), 39461695 (Caleb Oquendo).

What they taught us: where the blade passed, paint is truly flat, with fine combed lines and a wide soft shine; ridges are thin and have one bright and one dark side; broad bands lie beside hairlines; torn ends come with specks; thick edges throw soft shadows; there are few pits and pimples, and they come in groups; each pull is a sheet of its own over the last one.

## Not to scale

- One cell of paint is taken as 0.17 to 0.35 mm, depending on the screen, so the knife is a small one and the paint lies some millimetres thick.
- The slab moves paint by volume and mixes it by the rule above, which counts by weight. That is only the same thing if all eight paints are equally heavy, which they are not. We have no figure for how heavy a spoon of each of them is, so the slab leaves it out.
- How stiff the paint is, how it sticks and how it lets go are set by eye and hand, not from measured flow curves.
