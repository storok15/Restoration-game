import * as THREE from 'three';
import { sfx } from './audio';
import * as icons from './icons';
import { DisassembleStage, RebuildStage } from './stages/apart';
import { RevealStage } from './stages/bookends';
import { BoothStage } from './stages/booth';
import { ScrubStage } from './stages/scrub';
import { TireStage } from './stages/tires';
import { LampStage } from './stages/lamps';
import { SolderStage } from './stages/solder';
import { OilStage, TrackStage } from './stages/engine';
import { TitleStage } from './stages/title';
import { persist, save } from './save';
import { World } from './three/world';
import { Truck } from './truck';
import type { Level } from './levels';
import { button, inRect, Rect, text, W } from './ui';
import { dist } from './util';

/** A pointer position in HUD logical units (x, y) and client pixels (cx, cy). */
export interface Ptr { x: number; y: number; cx: number; cy: number }

/** What the hint button shows: a line of advice and, optionally, the spot to point at. */
export interface Hint { text: string; at?: THREE.Vector3 }

export interface Stage {
  /** Index into Game.steps for the progress dots, or -1 to hide them. */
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
  /** Dragging empty space turns the truck (instead of moving the camera round it). */
  spin?(dx: number, dy: number): void;
  /** The stage draws the whole HUD itself (no header, bottom band or Next button). */
  fullHud?: boolean;
}

export const STEPS = ['Take apart', 'Tires', 'Strip', 'Sandblast', 'Paint', 'Rebuild'];
/** Extra step, after painting, for trucks with a light bar to fix. */
export const FIX_LIGHTS = 'Fix lights';
/** Extra step, after painting, for toys with a circuit board to rewire. */
export const SOLDER = 'Solder';
/** Last step for a steam engine: oil it, lay the track and drive it. */
export const TEST_RUN = 'Test run';
export type Job = 'strip' | 'blast' | 'paint';

export const HUD_TOP = 232;
export const HUD_BOTTOM = 1000;
export const NEXT_BTN: Rect = { x: 190, y: 1118, w: 340, h: 96 };
export const HINT_BTN = { x: 668, y: 46, r: 30 };
export const OPT_BTN = { x: 52, y: 46, r: 30 };
const MENU: Rect = { x: 20, y: 90, w: 430, h: 0 };
const ROW_H = 86;
type Menu = null | 'open' | 'confirm';

export class Game {

  readonly sfx = sfx;
  stage!: Stage;
  stageIndex = 0;
  /** How well each step went (0 to 1); solder only counts on toys with wiring. */
  scores: Record<Job, number> & { solder?: number } = { strip: 0, blast: 0, paint: 0 };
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
  /** The options dropdown (sound, music, exit); the stage is paused while it is open. */
  private menu: Menu = null;
  /** Go back to the start screen; set by main. */
  onExit: (() => void) | null = null;

  constructor(
    readonly world: World,
    readonly truck: Truck,
    readonly level: Level,
    readonly toLogical: (cx: number, cy: number) => { x: number; y: number },
  ) {
    this.sfx.setMuted(save.muted);
    this.sfx.setMusicMuted(save.musicMuted);
    this.goto(0);
  }

  /** The progress steps for this truck. */
  get steps(): string[] {
    const { lamps, wiring, engine } = this.truck.spec;
    return [
      ...STEPS.slice(0, 5).filter((s) => s !== 'Tires' || this.truck.wheelIds.length),
      ...(lamps ? [FIX_LIGHTS] : []),
      ...(wiring ? [SOLDER] : []),
      ...STEPS.slice(5),
      ...(engine ? [TEST_RUN] : []),
    ];
  }

  stepIndex(name: string) { return this.steps.indexOf(name); }

  goto(i: number) {
    this.stageIndex = i;
    this.hintT = 0;
    this.toastT = 0;
    this.sfx.hiss(null);
    // Every stage starts with the truck square on the turntable.
    this.truck.setTurn(0, 0, true);
    const wheels = this.truck.wheelIds.length > 0;
    const makers: (() => Stage)[] = [
      () => new TitleStage(this),
      () => new DisassembleStage(this),
      ...(wheels ? [() => new TireStage(this, 'off')] : []),
      () => new ScrubStage(this, 'strip'),
      () => new BoothStage(this, 'blast'),
      () => new BoothStage(this, 'paint'),
      ...(this.truck.spec.lamps ? [() => new LampStage(this)] : []),
      ...(this.truck.wiring ? [() => new SolderStage(this)] : []),
      ...(wheels ? [() => new TireStage(this, 'on')] : []),
      () => new RebuildStage(this),
      ...(this.truck.spec.engine ? [() => new OilStage(this), () => new TrackStage(this)] : []),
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

  /** Rows of the options dropdown; Exit only shows inside a level. */
  private menuRows(): ('sound' | 'music' | 'exit')[] {
    return this.stageIndex > 0 ? ['sound', 'music', 'exit'] : ['sound', 'music'];
  }

  private menuRect(): Rect {
    const rows = this.menu === 'confirm' ? 3 : this.menuRows().length;
    return { ...MENU, h: rows * ROW_H + 16 };
  }

  private confirmBtns() {
    const r = this.menuRect();
    const y = r.y + 8 + ROW_H * 2 + 6, w = (r.w - 48) / 2;
    return { stay: { x: r.x + 16, y, w, h: ROW_H - 18 }, leave: { x: r.x + 32 + w, y, w, h: ROW_H - 18 } };
  }

  private downMenu(p: Ptr) {
    const r = this.menuRect();
    if (dist(p, OPT_BTN) < OPT_BTN.r + 12 || !inRect(p, r)) { this.menu = null; this.sfx.pick(); return; }
    if (this.menu === 'confirm') {
      const b = this.confirmBtns();
      if (inRect(p, b.stay)) { this.menu = 'open'; this.sfx.pick(); }
      else if (inRect(p, b.leave)) { this.menu = null; this.sfx.clunk(); this.exit(); }
      return;
    }
    const row = this.menuRows()[Math.floor((p.y - r.y - 8) / ROW_H)];
    if (row === 'sound') {
      save.muted = !save.muted;
      this.sfx.setMuted(save.muted);
      this.sfx.pick();
    } else if (row === 'music') {
      save.musicMuted = !save.musicMuted;
      this.sfx.setMusicMuted(save.musicMuted);
      this.sfx.pick();
    } else if (row === 'exit') {
      this.sfx.pick();
      // The level is already won on the reveal screen, so there is nothing to lose.
      if (this.stage instanceof RevealStage) { this.menu = null; this.stage.finish(); this.stage.onNext(); }
      else this.menu = 'confirm';
    }
    persist();
  }

  private exit() {
    this.sfx.hiss(null);
    // Let the stage tidy up (booth room, tools, parts it is holding) before the truck goes.
    this.stage.finish?.();
    if (this.onExit) this.onExit(); else this.goto(0);
  }

  down(p: Ptr) {
    this.sfx.unlock();
    if (this.menu) { this.downMenu(p); return; }
    if (dist(p, OPT_BTN) < OPT_BTN.r + 12) {
      this.menu = 'open';
      this.orbiting = null;
      this.sfx.hiss(null);
      this.sfx.pick();
      return;
    }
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
    if (this.menu) return;
    if (this.orbiting) {
      const dx = p.x - this.orbiting.x, dy = p.y - this.orbiting.y;
      if (this.stage.spin) this.stage.spin(dx, dy); else this.world.orbit(dx, dy);
      this.orbiting = p;
    } else this.stage.move(p);
  }

  up(p: Ptr) {
    if (this.menu) return;
    if (this.orbiting) { this.orbiting = null; return; }
    this.stage.up(p);
  }

  update(dt: number) {
    this.time += dt;
    this.toastT = Math.max(0, this.toastT - dt);
    this.hintT = Math.max(0, this.hintT - dt);
    if (!this.menu) this.stage.update(dt);
    this.world.update(dt);
    this.truck.refresh(dt);
  }

  /** Grab the rusty truck from the rendered frame for the before/after photo. */
  captureBefore(gl: HTMLCanvasElement) {
    this.before = this.photo(gl, 480, 360);
  }

  /** Called with the WebGL canvas right after the next frame is drawn (for photos). */
  shot: ((gl: HTMLCanvasElement) => void) | null = null;

  /** A 4:3 photo of the truck, cropped from the rendered frame. */
  photo(gl: HTMLCanvasElement, outW: number, outH: number) {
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
    c.width = outW; c.height = outH;
    const ctx = c.getContext('2d')!;
    if (pw > gl.width) {
      // A tall toy: the photo is wider than the screen, so fill the sides with a soft, darker copy.
      const soft = document.createElement('canvas');
      soft.width = 24; soft.height = 18;
      soft.getContext('2d')!.drawImage(gl, 0, cy - ph / 2, gl.width, ph, 0, 0, 24, 18);
      ctx.drawImage(soft, 0, 0, outW, outH);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(gl, cx - pw / 2, cy - ph / 2, pw, ph, 0, 0, outW, outH);
    return c;
  }

  hud(ctx: CanvasRenderingContext2D) {
    if (this.stage.fullHud) {
      this.stage.hud?.(ctx);
      this.drawOptions(ctx);
      this.drawToast(ctx);
      return;
    }
    ctx.fillStyle = 'rgba(10,14,20,0.82)';
    ctx.fillRect(-2000, -2000, W + 4000, 2000 + HUD_TOP);
    text(ctx, `LEVEL ${this.level.n} · ${this.level.name.toUpperCase()}`, W / 2, 46, 26, '#fbbf24');
    const step = this.stage.step;
    if (step >= 0) {
      const steps = this.steps;
      const gap = Math.min(112, 588 / (steps.length - 1)), x0 = W / 2 - (gap * (steps.length - 1)) / 2;
      for (let i = 0; i < steps.length; i++) {
        const x = x0 + i * gap;
        if (i < steps.length - 1) {
          ctx.fillStyle = i < step ? '#22c55e' : 'rgba(255,255,255,0.2)';
          ctx.fillRect(x, 96, gap, 4);
        }
        ctx.fillStyle = i < step ? '#22c55e' : i === step ? '#fbbf24' : '#334155';
        ctx.beginPath(); ctx.arc(x, 98, i === step ? 16 : 12, 0, Math.PI * 2); ctx.fill();
        if (i < step) text(ctx, '✓', x, 99, 16, '#06210f');
        text(ctx, steps[i], x, 132, 18, i === step ? '#fff' : 'rgba(255,255,255,0.55)', 'center', i === step ? '700' : '500');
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
    this.drawOptions(ctx);
    this.drawToast(ctx);
  }

  private drawOptions(ctx: CanvasRenderingContext2D) {
    const { x, y, r } = OPT_BTN;
    ctx.fillStyle = this.menu ? '#f59e0b' : 'rgba(15,23,42,0.8)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = this.menu ? '#fde68a' : 'rgba(251,191,36,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
    icons.gear(ctx, x, y, 38, this.menu ? '#1f1300' : '#e2e8f0');
    if (!this.menu) return;

    // Dim the game behind the dropdown.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-2000, OPT_BTN.y + OPT_BTN.r + 8, W + 4000, 6000);
    const m = this.menuRect();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.roundRect(m.x, m.y + 6, m.w, m.h, 22); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Little pointer up to the cog.
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(x - 12, m.y + 2); ctx.lineTo(x, m.y - 12); ctx.lineTo(x + 12, m.y + 2); ctx.fill();

    const rowY = (i: number) => m.y + 8 + i * ROW_H + ROW_H / 2;
    if (this.menu === 'confirm') {
      text(ctx, 'Leave this level?', m.x + 26, rowY(0), 30, '#f8fafc', 'left', '800');
      text(ctx, `Your progress on this ${this.truck.spec.noun ?? 'truck'}`, m.x + 26, rowY(1) - 16, 22, 'rgba(255,255,255,0.7)', 'left', '600');
      text(ctx, 'will not be saved.', m.x + 26, rowY(1) + 16, 22, 'rgba(255,255,255,0.7)', 'left', '600');
      const b = this.confirmBtns();
      for (const [rect, label, color] of [[b.stay, 'Stay', '#334155'], [b.leave, 'Leave', '#dc2626']] as const) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 16); ctx.fill();
        text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 28, '#fff', 'center', '800');
      }
      return;
    }
    this.menuRows().forEach((row, i) => {
      const cy = rowY(i);
      if (i > 0) { ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(m.x + 18, cy - ROW_H / 2, m.w - 36, 2); }
      if (row === 'exit') {
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        // Door with an arrow leaving it.
        ctx.strokeRect(m.x + 30, cy - 18, 22, 36);
        ctx.beginPath(); ctx.moveTo(m.x + 46, cy); ctx.lineTo(m.x + 74, cy); ctx.moveTo(m.x + 64, cy - 10); ctx.lineTo(m.x + 74, cy); ctx.lineTo(m.x + 64, cy + 10); ctx.stroke();
        text(ctx, 'Exit to main menu', m.x + 96, cy + 1, 28, '#fca5a5', 'left', '800');
        return;
      }
      const on = row === 'sound' ? !save.muted : !save.musicMuted;
      if (row === 'sound') icons.speaker(ctx, m.x + 52, cy, 44, !on);
      else this.drawNote(ctx, m.x + 52, cy, on);
      text(ctx, row === 'sound' ? 'Sound effects' : 'Music', m.x + 96, cy + 1, 28, '#f8fafc', 'left', '800');
      // On/off switch.
      const sx = m.x + m.w - 110, sw = 84, sh = 44;
      ctx.fillStyle = on ? '#22c55e' : '#475569';
      ctx.beginPath(); ctx.roundRect(sx, cy - sh / 2, sw, sh, sh / 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(on ? sx + sw - sh / 2 : sx + sh / 2, cy, sh / 2 - 5, 0, Math.PI * 2); ctx.fill();
    });
  }

  private drawNote(ctx: CanvasRenderingContext2D, x: number, y: number, on: boolean) {
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(x - 8, y + 12, 9, 7, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(x, y - 18); ctx.lineTo(x + 14, y - 10); ctx.stroke();
    if (!on) {
      ctx.strokeStyle = '#f87171';
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 20, y - 20); ctx.lineTo(x + 20, y + 22); ctx.stroke();
    }
    ctx.restore();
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
    if (this.toastT > 0 && !this.menu) {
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
