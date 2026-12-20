import * as THREE from 'three';
import { Sfx } from './audio';
import { DisassembleStage, RebuildStage } from './stages/apart';
import { RevealStage } from './stages/bookends';
import { BoothStage } from './stages/booth';
import { ScrubStage } from './stages/scrub';
import { TireStage } from './stages/tires';
import { TitleStage } from './stages/title';
import { save } from './save';
import { World } from './three/world';
import { Truck } from './truck';
import type { Level } from './levels';
import { button, inRect, Rect, text, W } from './ui';

/** A pointer position in HUD logical units (x, y) and client pixels (cx, cy). */
export interface Ptr { x: number; y: number; cx: number; cy: number }

/** What the hint button shows: a line of advice and, optionally, the spot to point at. */
export interface Hint { text: string; at?: THREE.Vector3 }

export interface Stage {
  /** Index into STEPS for the progress dots, or -1 to hide them. */
  step: number;
  instruction(): string;
  update(dt: number): void;
  /** Returns true if the press was used; otherwise dragging orbits the camera. */
  down(p: Ptr): boolean;
  move(p: Ptr): void;
  up(p: Ptr): void;
  hud?(ctx: CanvasRenderingContext2D): void;
  /** Label for the Next button when the stage can be left, else null. */
  next?(): string | null;
  finish?(): void;
  /** Advice for the hint button (it may also turn the view toward the target). */
  hint?(): Hint | null;
  /** Called when Next is tapped; return true if the stage handled it and should stay. */
  onNext?(): boolean;
  /** The stage draws the whole HUD itself (no header, bottom band or Next button). */
  fullHud?: boolean;
}

export const STEPS = ['Take apart', 'Tires', 'Strip', 'Sandblast', 'Paint', 'Rebuild'];
export type Job = 'strip' | 'blast' | 'paint';

export const HUD_TOP = 232;
export const HUD_BOTTOM = 1000;
export const NEXT_BTN: Rect = { x: 190, y: 1118, w: 340, h: 96 };
export const HINT_BTN = { x: 668, y: 46, r: 30 };

export class Game {

  readonly sfx = new Sfx();
  stage!: Stage;
  stageIndex = 0;
  scores: Record<Job, number> = { strip: 0, blast: 0, paint: 0 };
  before: HTMLCanvasElement | null = null;
  /** The truck on screen is one the player already restored (shown on the start screen). */
  truckRestored = false;
  /** Swap in a fresh rusty truck and start the level; set by main. */
  onRestart: ((level: Level) => void) | null = null;
  time = 0;
  private toastText = '';
  private toastT = 0;
  private hintAt: THREE.Vector3 | null = null;
  private hintT = 0;
  private orbiting: Ptr | null = null;

  constructor(
    readonly world: World,
    readonly truck: Truck,
    readonly level: Level,
    readonly toLogical: (cx: number, cy: number) => { x: number; y: number },
  ) {
    this.sfx.setMuted(save.muted);
    this.goto(0);
  }

  goto(i: number) {
    this.stageIndex = i;
    this.hintT = 0;
    this.toastT = 0;
    this.sfx.hiss(null);
    const makers: (() => Stage)[] = [
      () => new TitleStage(this),
      () => new DisassembleStage(this),
      () => new TireStage(this, 'off'),
      () => new ScrubStage(this, 'strip'),
      () => new BoothStage(this, 'blast'),
      () => new BoothStage(this, 'paint'),
      () => new TireStage(this, 'on'),
      () => new RebuildStage(this),
      () => new RevealStage(this),
    ];
    if (i < makers.length) this.stage = makers[i]();
  }

  toast(s: string, secs = 1.8) { this.toastText = s; this.toastT = secs; }

  private showHint() {
    this.sfx.pick();
    const h = this.stage.hint?.();
    if (!h) { this.toast('Looking good! Keep going.'); return; }
    this.toast(h.text, 4);
    this.hintAt = h.at ?? null;
    this.hintT = h.at ? 4 : 0;
  }

  /** Logical HUD position of a world point. */
  screenOf(v: THREE.Vector3) {
    const c = this.world.toClient(v);
    return this.toLogical(c.x, c.y);
  }

  down(p: Ptr) {
    this.sfx.unlock();
    if (!this.stage.fullHud && this.stage.hint && Math.hypot(p.x - HINT_BTN.x, p.y - HINT_BTN.y) < HINT_BTN.r + 12) {
      this.showHint();
      return;
    }
    const label = this.stage.fullHud ? null : this.stage.next?.();
    if (label && inRect(p, NEXT_BTN)) {
      if (this.stage.onNext?.()) return;
      this.stage.finish?.();
      this.goto(this.stageIndex + 1);
      return;
    }
    if (!this.stage.down(p)) this.orbiting = p;
  }

  move(p: Ptr) {
    if (this.orbiting) {
      this.world.orbit(p.x - this.orbiting.x, p.y - this.orbiting.y);
      this.orbiting = p;
    } else this.stage.move(p);
  }

  up(p: Ptr) {
    if (this.orbiting) { this.orbiting = null; return; }
    this.stage.up(p);
  }

  update(dt: number) {
    this.time += dt;
    this.toastT = Math.max(0, this.toastT - dt);
    this.hintT = Math.max(0, this.hintT - dt);
    this.stage.update(dt);
    this.world.update(dt);
    this.truck.refresh(dt);
  }

  /** Grab the rusty truck from the rendered frame for the before/after photo. */
  captureBefore(gl: HTMLCanvasElement) {
    const pts: THREE.Vector3[] = [];
    for (const x of [-2.4, 2.4]) for (const y of [0, 3.4]) for (const z of [-1.6, 1.6]) pts.push(new THREE.Vector3(x, y, z));
    const r = gl.getBoundingClientRect();
    const sx = gl.width / r.width, sy = gl.height / r.height;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      const c = this.world.toClient(p);
      x0 = Math.min(x0, (c.x - r.left) * sx); x1 = Math.max(x1, (c.x - r.left) * sx);
      y0 = Math.min(y0, (c.y - r.top) * sy); y1 = Math.max(y1, (c.y - r.top) * sy);
    }
    const pad = (x1 - x0) * 0.06;
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    // Keep a 4:3 photo.
    const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pw = Math.max(w, h * 4 / 3), ph = pw * 3 / 4;
    const c = document.createElement('canvas');
    c.width = 480; c.height = 360;
    c.getContext('2d')!.drawImage(gl, cx - pw / 2, cy - ph / 2, pw, ph, 0, 0, 480, 360);
    this.before = c;
  }

  hud(ctx: CanvasRenderingContext2D) {
    if (this.stage.fullHud) {
      this.stage.hud?.(ctx);
      this.drawToast(ctx);
      return;
    }
    ctx.fillStyle = 'rgba(10,14,20,0.82)';
    ctx.fillRect(-2000, -2000, W + 4000, 2000 + HUD_TOP);
    text(ctx, `LEVEL ${this.level.n} · ${this.level.name.toUpperCase()}`, W / 2, 46, 26, '#fbbf24');
    const step = this.stage.step;
    if (step >= 0) {
      const gap = 112, x0 = W / 2 - gap * 2.5;
      for (let i = 0; i < STEPS.length; i++) {
        const x = x0 + i * gap;
        if (i < STEPS.length - 1) {
          ctx.fillStyle = i < step ? '#22c55e' : 'rgba(255,255,255,0.2)';
          ctx.fillRect(x, 96, gap, 4);
        }
        ctx.fillStyle = i < step ? '#22c55e' : i === step ? '#fbbf24' : '#334155';
        ctx.beginPath(); ctx.arc(x, 98, i === step ? 16 : 12, 0, Math.PI * 2); ctx.fill();
        if (i < step) text(ctx, '✓', x, 99, 16, '#06210f');
        text(ctx, STEPS[i], x, 132, 18, i === step ? '#fff' : 'rgba(255,255,255,0.55)', 'center', i === step ? '700' : '500');
      }
    }
    text(ctx, this.stage.instruction(), W / 2, 172, 25, '#e2e8f0', 'center', '600');

    // Bottom band.
    const g = ctx.createLinearGradient(0, HUD_BOTTOM - 40, 0, HUD_BOTTOM + 60);
    g.addColorStop(0, 'rgba(10,14,20,0)');
    g.addColorStop(1, 'rgba(10,14,20,0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(-2000, HUD_BOTTOM - 40, W + 4000, 100);
    ctx.fillStyle = 'rgba(10,14,20,0.82)';
    ctx.fillRect(-2000, HUD_BOTTOM + 60, W + 4000, 4000);

    this.stage.hud?.(ctx);
    const label = this.stage.next?.();
    if (label) button(ctx, NEXT_BTN, label, '#f59e0b', this.time);
    if (this.stage.hint) this.drawHintButton(ctx);
    if (this.hintT > 0 && this.hintAt) this.drawHintMarker(ctx, this.hintAt);
    this.drawToast(ctx);
  }

  private drawHintButton(ctx: CanvasRenderingContext2D) {
    const { x, y, r } = HINT_BTN;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Light bulb.
    ctx.fillStyle = '#1f1300';
    ctx.beginPath(); ctx.arc(x, y - 5, 11, Math.PI * 0.8, Math.PI * 2.2); ctx.lineTo(x + 5, y + 9); ctx.lineTo(x - 5, y + 9); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 5, y + 11, 10, 3);
    ctx.fillRect(x - 4, y + 16, 8, 3);
  }

  private drawHintMarker(ctx: CanvasRenderingContext2D, at: THREE.Vector3) {
    const s = this.screenOf(at);
    const k = this.time * 6;
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.hintT * 2);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(s.x, s.y, 34 + Math.sin(k) * 6, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, 41 + Math.sin(k) * 6, 0, Math.PI * 2); ctx.stroke();
    // Bouncing arrow above the spot.
    const ay = s.y - 60 - Math.abs(Math.sin(k * 0.8)) * 18;
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#1f1300';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x, ay + 26); ctx.lineTo(s.x - 22, ay); ctx.lineTo(s.x - 9, ay); ctx.lineTo(s.x - 9, ay - 26);
    ctx.lineTo(s.x + 9, ay - 26); ctx.lineTo(s.x + 9, ay); ctx.lineTo(s.x + 22, ay); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  private drawToast(ctx: CanvasRenderingContext2D) {
    if (this.toastT > 0) {
      ctx.globalAlpha = Math.min(1, this.toastT * 3);
      ctx.font = '700 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const tw = Math.min(700, Math.max(500, ctx.measureText(this.toastText).width + 60));
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, 256, tw, 70, 35); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.rect(W / 2 - tw / 2 + 10, 256, tw - 20, 70); ctx.clip();
      text(ctx, this.toastText, W / 2, 292, 26);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}
