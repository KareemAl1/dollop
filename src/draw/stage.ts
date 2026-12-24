// Draws the slab. The whole picture is kept, and only the part that changed is made again; the knife is drawn over a copy of it.
// Two ways to the screen. With a graphics card the canvas is shown as it is. Without one, Chrome would put the whole canvas on the
// screen again for every picture, which alone takes all the time there is, so the part that changed is copied into plain tiles.
import type { Field } from '../paint/field.ts';
import { PAINTS, spot } from '../paint/optics.ts';
import * as SRC from './shaders.ts';
const NONE = new Float32Array(PAINTS);

export type Hand = {
  x: number; // the middle of the edge, in cells
  y: number;
  a: number; // direction of the edge
  lift: number; // height above the slab, in page pixels
  tilt: number;
  side: number; // which end the handle is on
  flip: number; // which side of the edge the steel is on
  half: number; // half the blade, in cells
  lanes: number;
  colours: Uint8Array; // two rows of the paint on the blade
  shown: number;
  bend: number; // how far the middle of the steel gives way, in page pixels
  scraper?: boolean; // the wide one that cleans the slab
};
export type Stamp = {
  box: [number, number, number, number];
  on: (h: Float32Array, c: Uint8Array, x0: number, y0: number, w: number) => void;
};
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> };
export type Lamp = { azimuth: number; height: number; w: number; h: number; bars: number; bright: number };
export const LAMP: Lamp = { azimuth: -2.52, height: 0.68, w: 0.34, h: 0.46, bars: 0.03, bright: 12.5 };

const lampWay = () =>
  [Math.cos(LAMP.azimuth) * Math.cos(LAMP.height), Math.sin(LAMP.azimuth) * Math.cos(LAMP.height), Math.sin(LAMP.height)] as const;
type Rect = [number, number, number, number]; // from, to, in dots
const FEW = 2.5e5; // cells, and
const DOTS = 1.2e6; // dots at a time, where there is time
type Tile = { c: HTMLCanvasElement; k: CanvasRenderingContext2D; x: number; y: number };
const both = (a: Rect, b: Rect): Rect => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])],
  size = (a: Rect) => Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
// puts together what lies close, and leaves apart what does not: paint that still settles here and a knife that is already over there
function gather(all: Rect[]): Rect[] {
  const out = all.slice();
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++) {
      const u = both(out[i], out[j]);
      if (size(u) > 1.15 * (size(out[i]) + size(out[j]))) continue;
      out[i] = u;
      out.splice(j, 1);
      j = i;
    }
  return out;
}

export class Stage {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  private light: Program;
  private paint: Program;
  private stone: Program;
  private knife: Program;
  private shade: Program;
  private wideOne: Program | null = null;
  private wideShade: Program | null = null;
  private T: Record<'H' | 'C' | 'G' | 'Q' | 'W' | 'B' | 'X', WebGLTexture>;
  private fG: WebGLFramebuffer;
  private fQ: WebGLFramebuffer;
  private fW: WebGLFramebuffer;
  private fX: WebGLFramebuffer;
  private field!: Field;
  private hbuf = new Float32Array(0);
  private cbuf = new Uint8Array(0);
  dots = [0, 0];
  ratio = 1;
  gloss = 1;
  tiled = false;
  private wide = false;
  private floor: HTMLElement | null = null;
  private tiles: Tile[] = [];
  private patch = [0, 0]; // the most that is copied at once
  private bytes = new Uint8ClampedArray(0);
  private fresh: Rect[] = []; // what changed on the slab since the last picture
  private held: Rect | null = null; // where the knife was in the last picture
  patient = false; // the first picture takes long without a card. A slab further down lets it be made in the background and fetches it when it is done
  private bringing = false;
  private rounds = 0;
  // the first picture is on its way: whatever is drawn now would have to be waited for as well
  get underWay() {
    return this.patient && this.tiled && (this.bringing || !!this.wait);
  }
  // and here it is, or there is nothing to wait for
  get there() {
    if (this.patient && this.tiled && !this.bringing) this.bringing = this.cut >= this.dots[1] && !this.left && this.done();
    return !this.patient || !this.tiled || this.bringing;
  }
  private wait: { sync: WebGLSync; since: number } | null = null;
  kind = 0;
  drawn = 0; // dots shaded for the last picture, for the checks
  private last: [number, number, number, number] | null = null; // what was stamped on top last time and has to be put back

  constructor(canvas: HTMLCanvasElement, wide: boolean) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('no WebGL2');
    this.gl = gl;
    this.wide = wide;
    if (wide && 'drawingBufferColorSpace' in gl) gl.drawingBufferColorSpace = 'display-p3';
    gl.getExtension('OES_texture_float_linear');
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.light = this.make(SRC.FULL, SRC.LIGHT);
    this.paint = this.make(SRC.FULL, SRC.PAINT);
    this.stone = this.make(SRC.FULL, SRC.STONE);
    this.knife = this.make(SRC.KNIFE_V, SRC.KNIFE);
    this.shade = this.make(SRC.KNIFE_V, SRC.KNIFE_SHADOW);
    this.T = Object.fromEntries((['H', 'C', 'G', 'Q', 'W', 'B', 'X'] as const).map((k) => [k, gl.createTexture()!])) as typeof this.T;
    this.fG = gl.createFramebuffer()!;
    this.fQ = gl.createFramebuffer()!;
    this.fW = gl.createFramebuffer()!;
    this.fX = gl.createFramebuffer()!;
    const who = gl.getExtension('WEBGL_debug_renderer_info');
    this.tiled = /basic render|warp|swiftshader|llvmpipe|software/i.test(
      String(gl.getParameter(who ? who.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
    );
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }
  private make(v: string, f: string): Program {
    const gl = this.gl,
      p = gl.createProgram()!;
    for (const [t, s] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ] as const) {
      const sh = gl.createShader(t)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u: Program['u'] = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i)!.name;
      u[n] = gl.getUniformLocation(p, n)!;
    }
    return { p, u };
  }
  private tex(t: WebGLTexture, inner: number, w: number, h: number, format: number, type: number, linear: boolean) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, linear ? gl.LINEAR : gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }
  // cssW and cssH: the page's pixels. ratio: dots for each of them
  fit(field: Field, cssW: number, cssH: number, ratio: number) {
    const gl = this.gl,
      w = Math.round(cssW * ratio),
      h = Math.round(cssH * ratio);
    this.field = field;
    this.ratio = ratio;
    this.dots = [w, h];
    this.fresh = [[0, 0, w, h]];
    this.held = null;
    this.patch = [Math.min(w, 1600), Math.min(h, 1200)];
    this.lay();
    const fine = gl.getExtension('OES_texture_float_linear');
    this.tex(this.T.H, fine ? gl.R32F : gl.R16F, field.w, field.h, gl.RED, gl.FLOAT, true);
    this.tex(this.T.C, gl.SRGB8_ALPHA8, field.w, field.h, gl.RGBA, gl.UNSIGNED_BYTE, true);
    this.tex(this.T.G, gl.RG8, field.w, field.h, gl.RG, gl.UNSIGNED_BYTE, true);
    this.tex(this.T.Q, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, false);
    this.tex(this.T.W, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, true);
    this.tex(this.T.X, gl.RGBA8, this.patch[0], this.patch[1], gl.RGBA, gl.UNSIGNED_BYTE, false);
    for (const [f, t] of [
      [this.fX, this.T.X],
      [this.fG, this.T.G],
      [this.fQ, this.T.Q],
      [this.fW, this.T.W],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    }
    this.last = this.left = null;
    this.bringing = false;
    this.rounds = 0;
    this.quarry();
    field.touchAll();
  }
  private cut = 0; // how many rows of the stone are there
  private left: Rect | null = null; // cells whose picture is still to be made
  // the stone takes longest of all without a card. For a slab further down it is made strip by strip, one for each picture
  quarry() {
    this.cut = 0;
    if (!this.patient || !this.tiled) this.carve(1e9);
  }
  // true when all of the stone is there
  carve(dots = 4e5): boolean {
    const [w, h] = this.dots;
    if (this.cut >= h) return true;
    const gl = this.gl,
      rows = Math.ceil(dots / w);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, this.cut, w, Math.min(rows, h));
    gl.disable(gl.BLEND);
    this.cut += rows;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fQ);
    gl.viewport(0, 0, this.dots[0], this.dots[1]);
    gl.useProgram(this.stone.p);
    gl.uniform2f(this.stone.u.size, this.dots[0], this.dots[1]);
    gl.uniform1f(this.stone.u.ratio, this.ratio);
    gl.uniform1f(this.stone.u.kind, this.kind);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.cut >= h;
  }
  private lampOn(p: Program) {
    const gl = this.gl,
      { azimuth: a, height: e, w, h, bars, bright } = LAMP,
      L = lampWay();
    gl.uniform3f(p.u.lamp, L[0], L[1], L[2]);
    if (p.u.wx) {
      gl.uniform3f(p.u.wx, -Math.sin(a), Math.cos(a), 0);
      gl.uniform3f(p.u.wy, -Math.cos(a) * Math.sin(e), -Math.sin(a) * Math.sin(e), Math.cos(e));
      gl.uniform4f(p.u.pane, w, h, bars, bright);
    }
  }
  private bind(p: Program, name: string, unit: number, t: WebGLTexture) {
    const gl = this.gl;
    if (!p.u[name]) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(p.u[name], unit);
  }
  // makes the changed part of the picture again. part: only paint has changed so far, and there is more to come in this picture. stamp: adds things to it that do not lie on the slab, and says where
  refresh(stamp?: Stamp | null, part = false, rgba = this.field.rgba) {
    const f = this.field,
      gl = this.gl;
    let { x0, y0, x1, y1 } = f;
    for (const b of part ? [] : [this.last, stamp?.box])
      if (b) {
        x0 = Math.min(x0, b[0]);
        y0 = Math.min(y0, b[1]);
        x1 = Math.max(x1, b[2]);
        y1 = Math.max(y1, b[3]);
      }
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(f.w - 1, x1);
    y1 = Math.min(f.h - 1, y1);
    if (!part) this.last = stamp?.box ?? null;
    this.drawn = 0;
    if (this.left)
      ((x0 = Math.min(x0, this.left[0])),
        (y0 = Math.min(y0, this.left[1])),
        (x1 = Math.max(x1, this.left[2])),
        (y1 = Math.max(y1, this.left[3])));
    this.left = null;
    if (x1 < x0 || y1 < y0) return false;
    // the first picture of a slab further down is made strip by strip too
    const rows = Math.ceil(FEW / (x1 - x0 + 1));
    if (this.patient && this.tiled && y1 - y0 >= rows) {
      this.left = [x0, y0 + rows, x1, y1];
      y1 = y0 + rows - 1;
    }
    const w = x1 - x0 + 1,
      h = y1 - y0 + 1;
    if (this.hbuf.length < w * h) {
      this.hbuf = new Float32Array(Math.ceil(w * h * 1.3));
      this.cbuf = new Uint8Array(this.hbuf.length * 4);
    }
    const { hbuf, cbuf } = this;
    for (let y = 0; y < h; y++) {
      const i = (y0 + y) * f.w + x0,
        o = y * w;
      for (let x = 0; x < w; x++) hbuf[o + x] = f.ht[i + x] + f.hb[i + x];
      cbuf.set(rgba.subarray(i * 4, (i + w) * 4), o * 4);
    }
    stamp?.on(hbuf, cbuf, x0, y0, w);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.T.H);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RED, gl.FLOAT, hbuf);
    gl.bindTexture(gl.TEXTURE_2D, this.T.C);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, cbuf);
    // light reaches further than the change: shadows fall away from the lamp
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    const sx = 46,
      sy = 36, // as far as the shader looks towards the window, up on the left
      a0 = Math.max(0, x0 - 12) | 0,
      b0 = Math.max(0, y0 - 12) | 0,
      a1 = Math.min(f.w, x1 + 13 + sx) | 0,
      b1 = Math.min(f.h, y1 + 13 + sy) | 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fG);
    gl.viewport(0, 0, f.w, f.h);
    gl.scissor(a0, b0, a1 - a0, b1 - b0);
    gl.useProgram(this.light.p);
    gl.uniform2f(this.light.u.grid, f.w, f.h);
    this.lampOn(this.light);
    this.bind(this.light, 'H', 0, this.T.H);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const [W, H] = this.dots,
      qx = W / f.w,
      qy = H / f.h,
      u0 = Math.max(0, Math.floor((a0 - 2) * qx)),
      v0 = Math.max(0, Math.floor((b0 - 2) * qy)),
      u1 = Math.min(W, Math.ceil((a1 + 2) * qx)),
      v1 = Math.min(H, Math.ceil((b1 + 2) * qy));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fW);
    gl.viewport(0, 0, W, H);
    gl.scissor(u0, v0, u1 - u0, v1 - v0);
    this.drawn = (u1 - u0) * (v1 - v0);
    const p = this.paint;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.grid, f.w, f.h);
    gl.uniform2f(p.u.size, W, H);
    gl.uniform1f(p.u.gloss, this.gloss);
    const c = spot(NONE, 0, 0, NONE, 0, 0, 1);
    gl.uniform3f(p.u.bare, c[0], c[1], c[2]);
    this.lampOn(p);
    this.bind(p, 'H', 0, this.T.H);
    this.bind(p, 'C', 1, this.T.C);
    this.bind(p, 'G', 2, this.T.G);
    this.bind(p, 'Q', 3, this.T.Q);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (this.tiled) this.fresh.push([u0, v0, u1, v1]);
    return true;
  }
  // the tiles, or the canvas in its full size
  private lay() {
    const [w, h] = this.dots,
      r = this.ratio;
    this.gone();
    this.canvas.width = this.tiled ? 1 : w;
    this.canvas.height = this.tiled ? 1 : h;
    this.canvas.style.opacity = this.tiled ? '0' : ''; // nothing to see in it now, and Chrome would wait for it all the same
    if (!this.tiled) return;
    const all = (this.floor = document.createElement('div'));
    all.className = 'tiles';
    all.ariaHidden = 'true';
    const tw = Math.round(640 * r),
      th = Math.round(480 * r);
    for (let y = 0; y < h; y += th)
      for (let x = 0; x < w; x += tw) {
        const c = document.createElement('canvas');
        c.width = Math.min(tw, w - x);
        c.height = Math.min(th, h - y);
        c.style.cssText = `left:${x / r}px;top:${y / r}px;width:${c.width / r}px;height:${c.height / r}px`;
        const k = c.getContext('2d', { alpha: false, willReadFrequently: true, colorSpace: this.wide ? 'display-p3' : 'srgb' })!;
        all.append(c);
        this.tiles.push({ c, k, x, y });
      }
    this.canvas.after(all);
  }
  // the slab as it is now, as a picture of its own
  photo(): HTMLCanvasElement {
    const [w, h] = this.dots,
      c = document.createElement('canvas'),
      gl = this.gl,
      colorSpace = this.wide ? 'display-p3' : 'srgb',
      row = 256,
      bytes = new Uint8ClampedArray(w * row * 4);
    c.width = w;
    c.height = h;
    const k = c.getContext('2d', { alpha: false, colorSpace })!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fW);
    for (let y = 0; y < h; y += row) {
      const n = Math.min(row, h - y),
        part = bytes.subarray(0, w * n * 4);
      gl.readPixels(0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, part);
      k.putImageData(new ImageData(part, w, n, { colorSpace }), 0, y);
    }
    return c;
  }
  gone() {
    this.floor?.remove();
    this.floor = null;
    this.tiles = [];
  }
  // a computer that is slow in the straight way gets the tiles as well
  toTiles() {
    if (this.tiled) return;
    this.tiled = true;
    this.fresh = [[0, 0, this.dots[0], this.dots[1]]];
    this.lay();
  }
  private done(): boolean {
    const gl = this.gl;
    if (!this.wait) {
      this.wait = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, since: performance.now() };
      gl.flush();
      return false;
    }
    const { sync, since } = this.wait;
    if (gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - since < 1500) return false;
    gl.deleteSync(sync);
    this.wait = null;
    return true;
  }
  show(hand: Hand | null) {
    this.gl.disable(this.gl.SCISSOR_TEST); // it would cut what is copied as well
    if (this.patient && this.tiled) {
      // brought over in pieces
      const [q, ...rest] = gather(this.fresh);
      this.fresh = rest;
      if (q) {
        const [a, b, c, d] = [Math.max(0, q[0]), Math.max(0, q[1]), Math.min(this.dots[0], q[2]), Math.min(this.dots[1], q[3])],
          e = Math.min(d, b + Math.ceil(DOTS / Math.max(1, c - a)));
        if (c > a && d > b) this.copy(a, b, c, e, null);
        if (e < d) this.fresh.unshift([a, e, c, d]);
      }
      if (this.fresh.length) return;
      // what was laid in the meantime comes the same way, if it is a lot
      const { x0, y0, x1, y1 } = this.field;
      if (this.rounds++ < 3 && (x1 - x0) * (y1 - y0) > FEW / 4) {
        this.bringing = false;
        return;
      }
    }
    this.patient = this.bringing = false;
    const gl = this.gl,
      [W, H] = this.dots,
      seen = hand && hand.shown > 0 ? hand : null;
    if (!this.tiled) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0.8, 0.8, 0.8, 1);
      gl.clear(gl.COLOR_BUFFER_BIT); // Chrome does not count a copy as drawing
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fW);
      gl.blitFramebuffer(0, 0, W, H, 0, H, W, 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      if (seen) this.steel(seen, -1);
      return;
    }
    const now = seen && this.reach(seen),
      all = gather([...this.fresh, ...(this.held ? [this.held] : []), ...(now ? [now] : [])]);
    this.fresh = [];
    this.held = now;
    for (const q of all) this.copy(Math.max(0, q[0]), Math.max(0, q[1]), Math.min(W, q[2]), Math.min(H, q[3]), seen);
  }
  // one part of the picture, with the knife over it, goes into the tiles
  private copy(x0: number, y0: number, x1: number, y1: number, seen: Hand | null) {
    const gl = this.gl,
      [W, H] = this.dots,
      [pw, ph] = this.patch;
    if (this.bytes.length !== pw * ph * 4) this.bytes = new Uint8ClampedArray(pw * ph * 4);
    for (let y = y0; y < y1; y += ph)
      for (let x = x0; x < x1; x += pw) {
        const w = Math.min(pw, x1 - x),
          h = Math.min(ph, y1 - y);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fW);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fX);
        gl.blitFramebuffer(x, y, x + w, y + h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fX);
        gl.viewport(-x, -y, W, H);
        if (seen) this.steel(seen, 1);
        const part = this.bytes.subarray(0, w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, part);
        const im = new ImageData(part, w, h, { colorSpace: this.wide ? 'display-p3' : 'srgb' });
        for (const t of this.tiles)
          if (x < t.x + t.c.width && x + w > t.x && y < t.y + t.c.height && y + h > t.y) t.k.putImageData(im, x - t.x, y - t.y);
      }
  }
  // where the knife and its shadow are in the picture
  private reach(hand: Hand): Rect {
    const c = this.pose(hand, 0),
      s = this.pose(hand, 1),
      out: Rect = [1e9, 1e9, -1e9, -1e9],
      r = this.ratio;
    for (const { box, mid, along } of [c, s])
      for (const x of [box[0], box[2]])
        for (const y of [box[1], box[3]]) {
          const X = (mid[0] + along[0] * x - along[1] * y) * r,
            Y = (mid[1] + along[1] * x + along[0] * y) * r;
          out[0] = Math.min(out[0], Math.floor(X));
          out[1] = Math.min(out[1], Math.floor(Y));
          out[2] = Math.max(out[2], Math.ceil(X));
          out[3] = Math.max(out[3], Math.ceil(Y));
        }
    return out;
  }
  private pose(hand: Hand, shadow: number) {
    const px = this.dots[0] / this.ratio / this.field.w, // page pixels for a cell
      half = hand.half * px,
      wide = (hand.scraper ? Math.min(84, half * 0.15) : Math.max(17, half * 0.6)) * hand.flip,
      ww = Math.abs(wide),
      way = Math.sign(wide),
      off = shadow ? hand.lift * 1.15 + 5 : 0,
      L = lampWay(),
      flat = Math.hypot(L[0], L[1]) || 1,
      e = 26 + hand.lift + Math.abs(hand.bend),
      long = half * 4.4,
      left = hand.side * way > 0 ? -half - e : -long - e;
    return {
      // a lifted knife comes towards the eye, a little to the lower right
      mid: [
        hand.x * px - (L[0] / flat) * off + (shadow ? 0 : -hand.lift * 0.16),
        hand.y * px - (L[1] / flat) * off + (shadow ? 0 : -hand.lift * 0.3),
      ],
      // the steel lies on the side of the edge that was already worked
      along: [Math.cos(hand.a) * way, Math.sin(hand.a) * way],
      blade: [half, ww, hand.side * way],
      box: hand.scraper ? [-half - e, -ww * 4.2 - e, half + e, e] : [left, -ww * 1.2 - e, left + long + half + 2 * e, e],
    };
  }
  // the knife and its shadow, over what is there. up: which way the rows of the picture run
  private steel(hand: Hand, up: number) {
    const gl = this.gl,
      [W, H] = this.dots,
      r = this.ratio;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (hand.scraper) {
      this.wideOne ??= this.make(SRC.KNIFE_V, SRC.SCRAPER);
      this.wideShade ??= this.make(SRC.KNIFE_V, SRC.SCRAPER_SHADOW);
    }
    for (const s of [1, 0]) {
      const p = hand.scraper ? (s ? this.wideShade! : this.wideOne!) : s ? this.shade : this.knife,
        { mid, along, blade, box } = this.pose(hand, s);
      gl.useProgram(p.p);
      gl.uniform2f(p.u.size, W / r, H / r);
      gl.uniform1f(p.u.up, up);
      gl.uniform2f(p.u.mid, mid[0], mid[1]);
      gl.uniform2f(p.u.along, along[0], along[1]);
      gl.uniform3f(p.u.blade, blade[0], blade[1], blade[2]);
      gl.uniform4f(p.u.box, box[0], box[1], box[2], box[3]);
      gl.uniform1f(p.u.bend, hand.bend);
      if (s) {
        gl.uniform1f(p.u.soft, 2.5 + hand.lift * 0.55);
        gl.uniform1f(p.u.dark, 0.42 * hand.shown);
      } else {
        this.lampOn(p);
        gl.uniform1f(p.u.tilt, hand.tilt);
        gl.uniform1f(p.u.ratio, r);
        gl.uniform1f(p.u.lanes, hand.lanes);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, this.T.B);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, hand.lanes, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, hand.colours);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        gl.uniform1i(p.u.B, 4);
        this.bind(p, 'W', 5, this.T.W);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
  }
}
