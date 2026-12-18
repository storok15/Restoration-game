import { PartDef } from './parts';
import { paintMetal, paintOldPaint, paintRust } from './textures';
import { Canvas2D, hexToRgba, makeCanvas, rng } from './util';

/** Texture resolution multiplier relative to part units. */
export const RES = 2;
/** Coverage is measured on a downsampled grid (1 sample per COV part units). */
const COV = 3;

export type Layer = 'old' | 'rust' | 'paint';

/**
 * A part's restorable surface: a stack of layers (bare metal, rust, old paint, new paint),
 * clipped to the part's mask, that brushes can erase or paint.
 */
export class PartSurface {
  readonly def: PartDef;
  readonly pw: number;
  readonly ph: number;
  private mask: Canvas2D;
  private maskData: Uint8ClampedArray;
  private base: Canvas2D;
  private rust: Canvas2D;
  private old: Canvas2D | null;
  private paint: Canvas2D;
  private tmp: Canvas2D;
  readonly composed: Canvas2D;
  private small: Canvas2D;
  private smallMask: Uint8Array;
  readonly sampleCount: number;
  private dirty = true;

  constructor(def: PartDef, seed: number) {
    this.def = def;
    this.pw = def.w * RES;
    this.ph = def.h * RES;
    const r = rng(seed);
    const mk = () => makeCanvas(this.pw, this.ph);

    this.mask = mk();
    this.mask.ctx.scale(RES, RES);
    def.mask(this.mask.ctx);
    this.maskData = this.mask.ctx.getImageData(0, 0, this.pw, this.ph).data;

    this.base = mk();
    paintMetal(this.base.ctx, this.pw, this.ph, r);
    this.rust = mk();
    paintRust(this.rust.ctx, this.pw, this.ph, r);
    this.old = null;
    if (def.oldPaint) {
      this.old = mk();
      paintOldPaint(this.old.ctx, this.pw, this.ph, r, def.oldPaint);
    }
    this.paint = mk();
    this.tmp = mk();
    this.composed = mk();

    this.small = makeCanvas(def.w / COV, def.h / COV, true);
    this.small.ctx.drawImage(this.mask.c, 0, 0, this.small.c.width, this.small.c.height);
    const sd = this.small.ctx.getImageData(0, 0, this.small.c.width, this.small.c.height).data;
    this.smallMask = new Uint8Array(sd.length / 4);
    let n = 0;
    for (let i = 0; i < this.smallMask.length; i++) {
      if (sd[i * 4 + 3] > 200) { this.smallMask[i] = 1; n++; }
    }
    this.sampleCount = n;
  }

  /** True if the local point is on scrubbable metal. */
  hit(lx: number, ly: number): boolean {
    const x = Math.floor(lx * RES), y = Math.floor(ly * RES);
    if (x < 0 || y < 0 || x >= this.pw || y >= this.ph) return false;
    return this.maskData[(y * this.pw + x) * 4 + 3] > 128;
  }

  /** Erase layers with a soft round brush. Coordinates in part units. */
  erase(layers: Layer[], lx: number, ly: number, radius: number, strength: number) {
    const x = lx * RES, y = ly * RES, r = radius * RES;
    for (const l of layers) {
      const cv = this.layer(l);
      if (!cv) continue;
      const ctx = cv.ctx;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    this.dirty = true;
  }

  /** Spray new paint with a soft round brush. */
  spray(lx: number, ly: number, radius: number, strength: number, color: string) {
    const x = lx * RES, y = ly * RES, r = radius * RES;
    const ctx = this.paint.ctx;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hexToRgba(color, strength));
    g.addColorStop(0.5, hexToRgba(color, strength * 0.8));
    g.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    this.dirty = true;
  }

  markDirty() { this.dirty = true; }

  private layer(l: Layer): Canvas2D | null {
    return l === 'old' ? this.old : l === 'rust' ? this.rust : this.paint;
  }

  /** Rebuilds the composed image if anything changed. Returns true if it did. */
  compose(): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    const c = this.composed.ctx;
    c.clearRect(0, 0, this.pw, this.ph);
    c.drawImage(this.base.c, 0, 0);
    c.drawImage(this.rust.c, 0, 0);
    if (this.old) c.drawImage(this.old.c, 0, 0);
    // New paint with a glossy highlight.
    const t = this.tmp.ctx;
    t.clearRect(0, 0, this.pw, this.ph);
    t.drawImage(this.paint.c, 0, 0);
    t.globalCompositeOperation = 'source-atop';
    const g = t.createLinearGradient(0, 0, 0, this.ph);
    g.addColorStop(0, 'rgba(255,255,255,0.38)');
    g.addColorStop(0.3, 'rgba(255,255,255,0)');
    g.addColorStop(0.75, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    t.fillStyle = g;
    t.fillRect(0, 0, this.pw, this.ph);
    t.globalCompositeOperation = 'source-over';
    c.drawImage(this.tmp.c, 0, 0);
    // Layers are not clipped to the mask: the 3D side faces sample the outline's edge pixels,
    // so letting colors bleed past the outline keeps those faces matching the surface.
    c.save();
    c.scale(RES, RES);
    this.def.overlay(c);
    c.restore();
    return true;
  }

  private alphas(l: Layer): Uint8ClampedArray | null {
    const cv = this.layer(l);
    if (!cv) return null;
    const s = this.small;
    s.ctx.clearRect(0, 0, s.c.width, s.c.height);
    s.ctx.drawImage(cv.c, 0, 0, s.c.width, s.c.height);
    return s.ctx.getImageData(0, 0, s.c.width, s.c.height).data;
  }

  /**
   * Number of mask samples that are "done" for the given job:
   * strip = no old paint, blast = no old paint and no rust, paint = fully painted.
   */
  doneSamples(job: 'strip' | 'blast' | 'paint'): number {
    const LOW = 40, HIGH = 215;
    let done = 0;
    if (job === 'paint') {
      const p = this.alphas('paint')!;
      for (let i = 0; i < this.smallMask.length; i++) if (this.smallMask[i] && p[i * 4 + 3] > HIGH) done++;
      return done;
    }
    const o = this.alphas('old');
    const r = job === 'blast' ? this.alphas('rust') : null;
    for (let i = 0; i < this.smallMask.length; i++) {
      if (!this.smallMask[i]) continue;
      if (o && o[i * 4 + 3] > LOW) continue;
      if (r && r[i * 4 + 3] > LOW) continue;
      done++;
    }
    return done;
  }
}
