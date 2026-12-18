import type { Game, Job, Stage } from '../game';
import { PartId, PARTS } from '../parts';
import { button, inRect, progressBar, Rect, text, W } from '../ui';
import { dist, Vec } from '../util';

interface Placement { id: PartId; x: number; y: number; s: number }

const ALL_PARTS: Placement[] = [
  { id: 'body', x: 76, y: 262, s: 1.35 },
  { id: 'chassis', x: 61, y: 560, s: 1.3 },
  { id: 'wheelR', x: 105, y: 728, s: 1.05 },
  { id: 'wheelF', x: 405, y: 728, s: 1.05 },
];

const CONFIG: Record<Job, { layout: Placement[]; radius: number; strength: number; label: string; hint: string; bar: string }> = {
  strip: {
    layout: [{ id: 'body', x: 24, y: 420, s: 1.6 }],
    radius: 30, strength: 0.35, label: 'Old paint removed', hint: 'Rub the body to scrape off the old paint', bar: '#f87171',
  },
  blast: {
    layout: ALL_PARTS, radius: 26, strength: 0.3, label: 'Rust blasted away', hint: 'Sandblast every part down to bare metal', bar: '#fbbf24',
  },
  paint: {
    layout: ALL_PARTS, radius: 34, strength: 0.3, label: 'Painted', hint: 'Pick a color and spray every part', bar: '#60a5fa',
  },
};

export const COLORS = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#1d4ed8', '#7b2cbf', '#16161a', '#f1f1f1'];
const swatchPos = (i: number): Vec => ({ x: 80 + i * 80, y: 1010 });
const NEXT_BTN: Rect = { x: 190, y: 1110, w: 340, h: 96 };
const PASS = 0.85;

/** A "rub the screen" stage: strip paint, sandblast, or spray paint. */
export class ScrubStage implements Stage {
  step: number;
  private cfg: (typeof CONFIG)[Job];
  private pointer: Vec | null = null;
  private last: Vec | null = null;
  private progress = 0;
  private recalcT = 0;
  private dirty = true;
  private color = COLORS[0];
  private t = 0;
  private praised = false;

  constructor(private g: Game, private job: Job) {
    this.cfg = CONFIG[job];
    this.step = { strip: 1, blast: 2, paint: 3 }[job];
    this.measure();
  }

  instruction() {
    return this.progress >= 0.995 ? 'Perfect! Tap Next.' : this.cfg.hint;
  }

  private measure() {
    let done = 0, total = 0;
    for (const p of this.cfg.layout) {
      const s = this.g.surfaces[p.id];
      done += s.doneSamples(this.job);
      total += s.sampleCount;
    }
    this.progress = total ? done / total : 1;
    this.dirty = false;
    if (this.progress >= 0.995 && !this.praised) {
      this.praised = true;
      this.g.toast('Flawless!');
    }
  }

  down(p: Vec) {
    if (this.progress >= PASS && inRect(p, NEXT_BTN)) {
      this.g.scores[this.job] = this.progress;
      this.g.next();
      return;
    }
    if (this.job === 'paint') {
      for (let i = 0; i < COLORS.length; i++) {
        if (dist(p, swatchPos(i)) < 34) { this.color = COLORS[i]; this.g.sfx.pick(); return; }
      }
    }
    this.pointer = p;
    this.last = p;
    this.g.sfx.hiss(this.job === 'strip' ? 'scrape' : this.job === 'blast' ? 'blast' : 'spray');
    this.stamp(p);
  }

  move(p: Vec) {
    if (!this.pointer || !this.last) return;
    const d = dist(this.last, p);
    const step = this.cfg.radius * 0.3;
    const n = Math.max(1, Math.ceil(d / step));
    for (let i = 1; i <= n; i++) {
      this.stamp({ x: this.last.x + ((p.x - this.last.x) * i) / n, y: this.last.y + ((p.y - this.last.y) * i) / n });
    }
    this.pointer = p;
    this.last = p;
  }

  up() {
    this.pointer = null;
    this.last = null;
    this.g.sfx.hiss(null);
    this.measure();
  }

  private stamp(p: Vec) {
    const { radius, strength } = this.cfg;
    let onPart = false;
    for (const pl of this.cfg.layout) {
      const d = PARTS[pl.id];
      const lx = (p.x - pl.x) / pl.s, ly = (p.y - pl.y) / pl.s, r = radius / pl.s;
      if (lx < -r || ly < -r || lx > d.w + r || ly > d.h + r) continue;
      const s = this.g.surfaces[pl.id];
      if (this.job === 'strip') s.erase(['old'], lx, ly, r, strength);
      else if (this.job === 'blast') s.erase(['old', 'rust'], lx, ly, r, strength);
      else s.spray(lx, ly, r, strength, this.color);
      if (s.hit(lx, ly)) onPart = true;
      this.dirty = true;
    }
    this.particles(p, onPart);
  }

  private particles(p: Vec, onPart: boolean) {
    const fx = this.g.fx;
    const rnd = (a: number) => (Math.random() - 0.5) * a;
    if (this.job === 'strip') {
      if (onPart && Math.random() < 0.6) {
        fx.spawn({ x: p.x + rnd(30), y: p.y + rnd(30), vx: rnd(160), vy: -60 - Math.random() * 120, gravity: 900, size: 6 + Math.random() * 7, color: PARTS.body.oldPaint!, max: 0.9, square: true });
      }
    } else if (this.job === 'blast') {
      const nx = p.x + 70, ny = p.y + 150;
      for (let i = 0; i < 3; i++) {
        const tx = p.x + rnd(40), ty = p.y + rnd(40);
        const len = Math.hypot(tx - nx, ty - ny);
        fx.spawn({ x: nx, y: ny, vx: ((tx - nx) / len) * 900, vy: ((ty - ny) / len) * 900, size: 1.6, color: '#efdcae', max: len / 900 });
      }
      if (onPart && Math.random() < 0.5) {
        fx.spawn({ x: p.x + rnd(20), y: p.y + rnd(20), vx: rnd(200), vy: -Math.random() * 120, size: 6 + Math.random() * 6, color: 'rgba(150,80,40,0.45)', max: 0.5 });
      }
    } else {
      for (let i = 0; i < 2; i++) {
        fx.spawn({ x: p.x + rnd(70), y: p.y + rnd(70), vx: rnd(40), vy: rnd(40), size: 1.5 + Math.random() * 2, color: this.color, max: 0.35 });
      }
    }
  }

  update(dt: number) {
    this.t += dt;
    this.recalcT -= dt;
    if (this.dirty && this.recalcT <= 0) {
      this.measure();
      this.recalcT = 0.15;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const g = this.g;
    g.drawGarage(ctx);
    g.drawWorkmat(ctx);
    for (const pl of this.cfg.layout) {
      const s = g.surfaces[pl.id];
      s.compose();
      ctx.drawImage(s.composed.c, pl.x, pl.y, s.def.w * pl.s, s.def.h * pl.s);
    }


    if (this.job === 'paint') {
      for (let i = 0; i < COLORS.length; i++) {
        const c = swatchPos(i);
        ctx.fillStyle = COLORS[i];
        ctx.beginPath(); ctx.arc(c.x, c.y, 28, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = COLORS[i] === this.color ? '#fff' : 'rgba(0,0,0,0.5)';
        ctx.lineWidth = COLORS[i] === this.color ? 6 : 3;
        ctx.stroke();
      }
    }

    if (this.pointer) this.drawTool(ctx, this.pointer);

    if (this.progress >= PASS) {
      button(ctx, NEXT_BTN, this.progress >= 0.995 ? 'Next ▶' : 'Good enough ▶', '#f59e0b', this.t);
    } else {
      text(ctx, `Reach ${PASS * 100}% to continue`, W / 2, 1158, 24, 'rgba(255,255,255,0.5)', 'center', '600');
    }
  }

  drawHud(ctx: CanvasRenderingContext2D) {
    text(ctx, `${this.cfg.label}: ${Math.floor(this.progress * 100)}%`, 40, 212, 20, '#cbd5e1', 'left', '600');
    progressBar(ctx, { x: 360, y: 202, w: 320, h: 20 }, this.progress, this.cfg.bar);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(360 + 320 * PASS, 198, 3, 28);
  }

  private drawTool(ctx: CanvasRenderingContext2D, p: Vec) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, this.cfg.radius, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    if (this.job === 'strip') {
      // Paint scraper.
      ctx.translate(p.x + 6, p.y + 6);
      ctx.rotate(-0.6);
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.roundRect(-22, 0, 44, 34, 3); ctx.fill();
      ctx.fillStyle = '#9a6b3d';
      ctx.beginPath(); ctx.roundRect(-10, 32, 20, 70, 8); ctx.fill();
    } else if (this.job === 'blast') {
      // Hose and nozzle.
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x + 80, p.y + 170); ctx.quadraticCurveTo(p.x + 120, p.y + 260, p.x + 260, p.y + 330); ctx.stroke();
      ctx.translate(p.x + 70, p.y + 150);
      ctx.rotate(Math.atan2(-150, -70) + Math.PI / 2);
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.roundRect(-14, 0, 28, 50, 6); ctx.fill();
      ctx.fillStyle = '#4b5563';
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(5, -16); ctx.lineTo(-5, -16); ctx.fill();
    } else {
      // Spray can.
      ctx.translate(p.x + 60, p.y + 50);
      ctx.rotate(0.45);
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath(); ctx.roundRect(-20, 0, 40, 90, 8); ctx.fill();
      ctx.fillStyle = this.color;
      ctx.fillRect(-20, 30, 40, 34);
      ctx.beginPath(); ctx.roundRect(-14, -16, 28, 18, 5); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillRect(-4, -24, 8, 9);
    }
    ctx.restore();
  }
}
