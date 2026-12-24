// The slab, the knife and the clock. Knows nothing about the page around it.
import { Field, P } from './paint/field.ts';
import { Knife } from './paint/knife.ts';
import { settle } from './paint/settle.ts';
import { boxes, strokes, type Box } from './paint/lay.ts';
import { Pull, type Stroke } from './paint/word.ts';
import { LOOKS } from './paint/looks.ts';
import { setStone, setWide } from './paint/optics.ts';
import { Stage, type Hand } from './draw/stage.ts';

const STONES = {
  pale: { kind: 0, r: [0.6, 0.63, 0.655, 0.665, 0.665, 0.655, 0.645] },
  dark: { kind: 1, r: [0.034, 0.035, 0.034, 0.033, 0.032, 0.031, 0.031] },
  blue: { kind: 0, r: [0.4, 0.46, 0.45, 0.38, 0.31, 0.27, 0.27] },
};
export class Engine {
  readonly canvas: HTMLCanvasElement;
  readonly stage: Stage;
  field!: Field;
  look = LOOKS[0];
  cell = 1; // page pixels for a cell
  cssW = 0;
  cssH = 0;
  room = 118;
  at: Box[] = [];
  private queue: Stroke[] = [];
  private pull: Pull | null = null;
  hand: Hand | null = null;
  knife: Knife | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const wide = matchMedia('(color-gamut: p3)').matches && !new URLSearchParams(location.search).has('srgb');
    setWide(wide);
    this.stage = new Stage(canvas, wide);
  }
  fit(cssW: number, cssH: number, ratio: number) {
    this.cssW = cssW;
    this.cssH = cssH;
    // fine enough for the screen, but no more than about three million cells
    this.cell = Math.max(0.5, Math.sqrt((cssW * cssH) / 3.15e6), 1 / Math.max(1, ratio * 1.34));
    const w = Math.round(cssW / this.cell),
      h = Math.round(cssH / this.cell),
      s = STONES[this.look.stone];
    setStone(s.r);
    this.stage.kind = s.kind;
    this.field = new Field(w, h, 3.4 * this.cell);
    this.stage.fit(this.field, cssW, cssH, ratio);
    const px = 1 / this.cell;
    this.at = boxes(w, h, this.room * px, px).at;
    this.queue = strokes(this.at, this.look, px);
  }
  // lays down the whole word at once
  layAll() {
    const t = performance.now();
    while (this.layOn(1e9));
    const a = performance.now();
    settle(this.field, 0, 0, this.field.w, this.field.h);
    settle(this.field, 0, 0, this.field.w, this.field.h);
    const b = performance.now();
    this.stage.refresh();
    this.stage.show(this.hand);
    return { lay: a - t, settle: b - a, draw: performance.now() - b, cells: this.field.w * this.field.h };
  }
  layOn(cells: number): boolean {
    if (!this.pull) {
      const s = this.queue.shift();
      if (!s) return false;
      this.pull = new Pull(this.field, s);
    }
    if (this.pull.on(cells)) this.pull = null;
    return true;
  }
  static readonly paints = P;
}
