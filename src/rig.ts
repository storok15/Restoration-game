import { PartId, PARTS } from './parts';
import { PartSurface } from './surface';
import { bolt } from './ui';
import { damp, makeCanvas, Vec } from './util';

export type PartState = 'mounted' | 'tray' | 'dragging';

export interface RigPart {
  id: PartId;
  surf: PartSurface;
  x: number; y: number; scale: number;
  tx: number; ty: number; tscale: number;
  state: PartState;
  wiggle: number;
  grab: Vec;
}

export interface Bolt {
  part: PartId;
  lx: number; ly: number;
  inserted: boolean;
  progress: number;
  angle: number;
}

export const TRAY = { x: 24, y: 905, w: 672, h: 170 };
const TRAY_SCALE = 0.42;
const TRAY_CENTERS: Partial<Record<PartId, Vec>> = {
  body: { x: 210, y: 990 },
  wheelR: { x: 450, y: 990 },
  wheelF: { x: 590, y: 990 },
};
export const GROUND_Y = 790;
export const MOVABLE: PartId[] = ['body', 'wheelR', 'wheelF'];
const DRAW_ORDER: PartId[] = ['chassis', 'body', 'wheelR', 'wheelF'];

const hitCtx = makeCanvas(1, 1).ctx;

/** The truck in its "workbench" view: parts that can be mounted, dragged to the tray, and bolted. */
export class Rig {
  parts: Record<PartId, RigPart>;
  bolts: Bolt[] = [];
  rustyBolts = true;

  constructor(surfaces: Record<PartId, PartSurface>) {
    const mk = (id: PartId): RigPart => {
      const a = PARTS[id].assembled;
      return { id, surf: surfaces[id], x: a.x, y: a.y, scale: 1, tx: a.x, ty: a.y, tscale: 1, state: 'mounted', wiggle: 0, grab: { x: 0, y: 0 } };
    };
    this.parts = { body: mk('body'), chassis: mk('chassis'), wheelR: mk('wheelR'), wheelF: mk('wheelF') };
    for (const id of MOVABLE) {
      for (const b of PARTS[id].bolts) this.bolts.push({ part: id, lx: b.x, ly: b.y, inserted: true, progress: 0, angle: 0 });
    }
  }

  trayTarget(id: PartId) {
    const c = TRAY_CENTERS[id]!;
    const d = PARTS[id];
    return { x: c.x - (d.w * TRAY_SCALE) / 2, y: c.y - (d.h * TRAY_SCALE) / 2, s: TRAY_SCALE };
  }

  sendToTray(id: PartId, instant = false) {
    const p = this.parts[id];
    const t = this.trayTarget(id);
    p.state = 'tray';
    p.tx = t.x; p.ty = t.y; p.tscale = t.s;
    if (instant) { p.x = t.x; p.y = t.y; p.scale = t.s; }
  }

  mount(id: PartId) {
    const p = this.parts[id];
    const a = PARTS[id].assembled;
    p.state = 'mounted';
    p.tx = a.x; p.ty = a.y; p.tscale = 1;
  }

  boltPos(b: Bolt): Vec {
    const p = this.parts[b.part];
    return { x: p.x + b.lx * p.scale, y: p.y + b.ly * p.scale };
  }

  boltsOf(id: PartId) { return this.bolts.filter((b) => b.part === id); }

  /** Topmost movable part under the point. */
  partAt(pt: Vec, filter: (p: RigPart) => boolean): RigPart | null {
    for (const id of [...DRAW_ORDER].reverse()) {
      if (id === 'chassis') continue;
      const p = this.parts[id];
      if (!filter(p)) continue;
      const lx = (pt.x - p.x) / p.scale, ly = (pt.y - p.y) / p.scale;
      PARTS[id].outline(hitCtx);
      if (hitCtx.isPointInPath(lx, ly)) return p;
    }
    return null;
  }

  startDrag(p: RigPart, pt: Vec) {
    p.state = 'dragging';
    p.grab = { x: (pt.x - p.x) / p.scale, y: (pt.y - p.y) / p.scale };
  }

  drag(p: RigPart, pt: Vec, targetScale: number) {
    p.tscale = targetScale;
    p.tx = pt.x - p.grab.x * p.scale;
    p.ty = pt.y - p.grab.y * p.scale;
  }

  update(dt: number) {
    for (const id of DRAW_ORDER) {
      const p = this.parts[id];
      const k = damp(p.state === 'dragging' ? 30 : 12, dt);
      p.scale += (p.tscale - p.scale) * damp(12, dt);
      if (p.state === 'dragging') {
        // Keep the grabbed point under the finger while the scale animates.
        p.x = p.tx; p.y = p.ty;
      } else {
        p.x += (p.tx - p.x) * k;
        p.y += (p.ty - p.y) * k;
      }
      p.wiggle = Math.max(0, p.wiggle - dt);
    }
  }

  drawPart(ctx: CanvasRenderingContext2D, p: RigPart) {
    p.surf.compose();
    const d = PARTS[p.id];
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.wiggle > 0) {
      const cx = (d.w * p.scale) / 2, cy = (d.h * p.scale) / 2;
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(p.wiggle * 40) * 0.03 * (p.wiggle / 0.4));
      ctx.translate(-cx, -cy);
    }
    if (p.state === 'dragging') {
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 14;
    }
    ctx.drawImage(p.surf.composed.c, 0, 0, d.w * p.scale, d.h * p.scale);
    ctx.restore();
  }

  /** Dashed silhouettes where missing parts go. */
  drawGhosts(ctx: CanvasRenderingContext2D, t: number) {
    for (const id of MOVABLE) {
      const p = this.parts[id];
      if (p.state === 'mounted') continue;
      const a = PARTS[id].assembled;
      ctx.save();
      ctx.translate(a.x, a.y);
      PARTS[id].outline(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -t * 30;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  draw(ctx: CanvasRenderingContext2D, opts: { ghosts?: boolean; t?: number; showLooseBolts?: boolean } = {}) {
    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(360, GROUND_Y, 290, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    const order = DRAW_ORDER.filter((id) => this.parts[id].state === 'mounted');
    for (const id of order) {
      this.drawPart(ctx, this.parts[id]);
      if (id === 'chassis' && opts.ghosts) this.drawGhosts(ctx, opts.t ?? 0);
    }
    // Bolts on mounted parts.
    for (const b of this.bolts) {
      const p = this.parts[b.part];
      if (p.state !== 'mounted' || Math.abs(p.x - p.tx) + Math.abs(p.y - p.ty) > 4) continue;
      const pos = this.boltPos(b);
      if (b.inserted) bolt(ctx, pos.x, pos.y, b.angle, this.rustyBolts);
      else if (opts.showLooseBolts) {
        bolt(ctx, pos.x, pos.y - 26 * (1 - b.progress), b.angle, false, 0.45 + b.progress * 0.55);
      }
      if (b.progress > 0 && b.progress < 1) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 24, -Math.PI / 2, -Math.PI / 2 + b.progress * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  /** Parts sitting in the tray and the one being dragged (drawn above everything). */
  drawLoose(ctx: CanvasRenderingContext2D) {
    for (const id of MOVABLE) if (this.parts[id].state === 'tray') this.drawPart(ctx, this.parts[id]);
    for (const id of MOVABLE) if (this.parts[id].state === 'dragging') this.drawPart(ctx, this.parts[id]);
  }

  /** Picture of the assembled truck, for the before/after comparison. */
  snapshot(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(920, 720);
    ctx.scale(2, 2);
    ctx.translate(-130, -440);
    this.draw(ctx);
    return c;
  }
}
