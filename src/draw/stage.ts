// Draws the slab. The whole picture is kept, and only the part that changed is made again; the knife is drawn over a copy of it.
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
};
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> };
export type Lamp = { azimuth: number; height: number; w: number; h: number; bars: number; bright: number };
export const LAMP: Lamp = { azimuth: -2.52, height: 0.68, w: 0.34, h: 0.46, bars: 0.03, bright: 17 };

export class Stage {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  private light: Program;
  private paint: Program;
  private stone: Program;
  private knife: Program;
  private shade: Program;
  private T: Record<'H' | 'C' | 'G' | 'Q' | 'W' | 'B', WebGLTexture>;
  private fG: WebGLFramebuffer;
  private fQ: WebGLFramebuffer;
  private fW: WebGLFramebuffer;
  private field!: Field;
  private hbuf = new Float32Array(0);
  private cbuf = new Uint8Array(0);
  private lx: [number, number, number] = [0, 0, 1];
  dots = [0, 0];
  ratio = 1;
  gloss = 1;
  kind = 0;
  drawn = 0; // dots shaded for the last picture, for the checks
  private last: [number, number, number, number] | null = null; // what was stamped on top last time and has to be put back

  constructor(canvas: HTMLCanvasElement, wide: boolean) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL2');
    this.gl = gl;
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
    this.T = Object.fromEntries((['H', 'C', 'G', 'Q', 'W', 'B'] as const).map((k) => [k, gl.createTexture()!])) as typeof this.T;
    this.fG = gl.createFramebuffer()!;
    this.fQ = gl.createFramebuffer()!;
    this.fW = gl.createFramebuffer()!;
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
    this.canvas.width = w;
    this.canvas.height = h;
    const fine = gl.getExtension('OES_texture_float_linear');
    this.tex(this.T.H, fine ? gl.R32F : gl.R16F, field.w, field.h, gl.RED, gl.FLOAT, true);
    this.tex(this.T.C, gl.SRGB8_ALPHA8, field.w, field.h, gl.RGBA, gl.UNSIGNED_BYTE, true);
    this.tex(this.T.G, gl.RG8, field.w, field.h, gl.RG, gl.UNSIGNED_BYTE, true);
    this.tex(this.T.Q, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, false);
    this.tex(this.T.W, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, true);
    for (const [f, t] of [
      [this.fG, this.T.G],
      [this.fQ, this.T.Q],
      [this.fW, this.T.W],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    }
    this.last = null;
    this.quarry();
    field.touchAll();
  }
  quarry() {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fQ);
    gl.viewport(0, 0, this.dots[0], this.dots[1]);
    gl.useProgram(this.stone.p);
    gl.uniform2f(this.stone.u.size, this.dots[0], this.dots[1]);
    gl.uniform1f(this.stone.u.ratio, this.ratio);
    gl.uniform1f(this.stone.u.kind, this.kind);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  private lampOn(p: Program) {
    const gl = this.gl,
      { azimuth: a, height: e, w, h, bars, bright } = LAMP,
      L = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)] as const;
    this.lx = [L[0], L[1], L[2]];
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
  // makes the changed part of the picture again. stamp: adds things to it that do not lie on the slab, and says where
  refresh(stamp?: { box: [number, number, number, number]; on: (h: Float32Array, c: Uint8Array, x0: number, y0: number, w: number, hh: number) => void } | null) {
    const f = this.field,
      gl = this.gl;
    let { x0, y0, x1, y1 } = f;
    for (const b of [this.last, stamp?.box])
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
    this.last = stamp?.box ?? null;
    this.drawn = 0;
    f.recolour();
    f.clean();
    if (x1 < x0 || y1 < y0) return false;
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
      cbuf.set(f.rgba.subarray(i * 4, (i + w) * 4), o * 4);
    }
    stamp?.on(hbuf, cbuf, x0, y0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.T.H);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RED, gl.FLOAT, hbuf);
    gl.bindTexture(gl.TEXTURE_2D, this.T.C);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, cbuf);
    // light reaches further than the change: shadows fall away from the lamp
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    const sx = -Math.cos(LAMP.azimuth) * 44,
      sy = -Math.sin(LAMP.azimuth) * 44,
      a0 = Math.max(0, x0 - 12 + Math.min(0, sx)) | 0,
      b0 = Math.max(0, y0 - 12 + Math.min(0, sy)) | 0,
      a1 = Math.min(f.w, x1 + 13 + Math.max(0, sx)) | 0,
      b1 = Math.min(f.h, y1 + 13 + Math.max(0, sy)) | 0;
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
    return true;
  }
  show(hand: Hand | null) {
    const gl = this.gl,
      [W, H] = this.dots,
      f = this.field;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0.8, 0.8, 0.8, 1);
    gl.clear(gl.COLOR_BUFFER_BIT); // Chrome does not count a copy as drawing
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fW);
    gl.blitFramebuffer(0, 0, W, H, 0, H, W, 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    if (!hand || hand.shown <= 0) return;
    const r = this.ratio,
      px = W / r / f.w, // page pixels for a cell
      half = hand.half * px,
      wide = Math.max(17, half * 0.6) * hand.flip,
      ww = Math.abs(wide);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const s of [1, 0]) {
      const p = s ? this.shade : this.knife,
        off = s ? hand.lift * 1.15 + 5 : 0;
      gl.useProgram(p.p);
      gl.uniform2f(p.u.size, W / r, H / r);
      const L = this.lx,
        flat = Math.hypot(L[0], L[1]) || 1,
        // a lifted knife comes towards the eye, a little to the lower right
        mx = hand.x * px - (L[0] / flat) * off + (s ? 0 : -hand.lift * 0.16),
        my = hand.y * px - (L[1] / flat) * off + (s ? 0 : -hand.lift * 0.3),
        ax = Math.cos(hand.a),
        ay = Math.sin(hand.a);
      // the steel lies on the side of the edge that was already worked
      gl.uniform2f(p.u.mid, mx, my);
      gl.uniform2f(p.u.along, ax * Math.sign(wide), ay * Math.sign(wide));
      gl.uniform3f(p.u.blade, half, ww, hand.side * Math.sign(wide));
      const e = 26 + hand.lift,
        long = half * 4.4;
      const left = hand.side * Math.sign(wide) > 0 ? -half - e : -long - e;
      gl.uniform4f(p.u.box, left, -ww * 1.2 - e, left + long + half + 2 * e, e);
      if (s) {
        gl.uniform1f(p.u.soft, 2.5 + hand.lift * 0.55);
        gl.uniform1f(p.u.dark, 0.42 * hand.shown);
      } else {
        this.lampOn(p);
        gl.uniform2f(p.u.size, W / r, H / r);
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
