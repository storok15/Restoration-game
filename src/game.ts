import { Sfx } from './audio';
import { Fx } from './fx';
import { PART_IDS, PartId, PARTS } from './parts';
import { Rig, TRAY } from './rig';
import { DisassembleStage, ReassembleStage } from './stages/assembly';
import { IntroStage, RevealStage } from './stages/bookends';
import { ScrubStage } from './stages/scrub';
import { PartSurface } from './surface';
import { H, text, W } from './ui';
import { Vec } from './util';

export interface Stage {
  /** Index into STEPS for the progress dots, or -1 to hide them. */
  step: number;
  instruction(): string;
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  down(p: Vec): void;
  move(p: Vec): void;
  up(p: Vec): void;
  /** Optional extra HUD drawn on top of the header. */
  drawHud?(ctx: CanvasRenderingContext2D): void;
}

export const STEPS = ['Take apart', 'Strip', 'Sandblast', 'Paint', 'Rebuild'];

export type Job = 'strip' | 'blast' | 'paint';

export class Game {
  surfaces!: Record<PartId, PartSurface>;
  rig!: Rig;
  before!: HTMLCanvasElement;
  stage!: Stage;
  stageIndex = 0;
  scores: Record<Job, number> = { strip: 0, blast: 0, paint: 0 };
  fx = new Fx();
  sfx = new Sfx();
  time = 0;
  private toastText = '';
  private toastT = 0;

  constructor() {
    this.reset();
  }

  reset() {
    const seed = Math.floor(Math.random() * 1e9);
    const s = {} as Record<PartId, PartSurface>;
    PART_IDS.forEach((id, i) => { s[id] = new PartSurface(PARTS[id], seed + i * 7919); });
    this.surfaces = s;
    this.rig = new Rig(s);
    this.before = this.rig.snapshot();
    this.scores = { strip: 0, blast: 0, paint: 0 };
    this.fx.clear();
    this.goto(0);
  }

  goto(i: number) {
    this.stageIndex = i;
    this.sfx.hiss(null);
    this.fx.clear();
    const makers: (() => Stage)[] = [
      () => new IntroStage(this),
      () => new DisassembleStage(this),
      () => new ScrubStage(this, 'strip'),
      () => new ScrubStage(this, 'blast'),
      () => new ScrubStage(this, 'paint'),
      () => new ReassembleStage(this),
      () => new RevealStage(this),
    ];
    this.stage = makers[i]();
  }

  next() { this.goto(this.stageIndex + 1); }

  toast(s: string) { this.toastText = s; this.toastT = 1.8; }

  update(dt: number) {
    this.time += dt;
    this.toastT = Math.max(0, this.toastT - dt);
    this.stage.update(dt);
    this.fx.update(dt);
  }

  down(p: Vec) { this.sfx.unlock(); this.stage.down(p); }
  move(p: Vec) { this.stage.move(p); }
  up(p: Vec) { this.stage.up(p); }

  draw(ctx: CanvasRenderingContext2D) {
    this.stage.draw(ctx);
    this.fx.draw(ctx);
    this.drawHeader(ctx);
    this.stage.drawHud?.(ctx);
    if (this.toastT > 0) {
      const a = Math.min(1, this.toastT * 3);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.beginPath(); ctx.roundRect(110, 256, 500, 70, 35); ctx.fill();
      text(ctx, this.toastText, W / 2, 292, 28);
      ctx.globalAlpha = 1;
    }
  }

  private drawHeader(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(10,14,20,0.75)';
    ctx.fillRect(-2000, -2000, W + 4000, 2232);
    text(ctx, 'LEVEL 1 · RUSTY MONSTER TRUCK', W / 2, 46, 26, '#fbbf24');
    const step = this.stage.step;
    if (step >= 0) {
      const gap = 130, x0 = W / 2 - gap * 2;
      for (let i = 0; i < STEPS.length; i++) {
        const x = x0 + i * gap;
        if (i < STEPS.length - 1) {
          ctx.fillStyle = i < step ? '#22c55e' : 'rgba(255,255,255,0.2)';
          ctx.fillRect(x, 96, gap, 4);
        }
        ctx.fillStyle = i < step ? '#22c55e' : i === step ? '#fbbf24' : '#334155';
        ctx.beginPath(); ctx.arc(x, 98, i === step ? 16 : 12, 0, Math.PI * 2); ctx.fill();
        if (i < step) text(ctx, '✓', x, 99, 16, '#06210f');
        text(ctx, STEPS[i], x, 132, 19, i === step ? '#fff' : 'rgba(255,255,255,0.55)', 'center', i === step ? '700' : '500');
      }
    }
    text(ctx, this.stage.instruction(), W / 2, 172, 26, '#e2e8f0', 'center', '600');
  }

  // ---- Shared scenery ----

  drawGarage(ctx: CanvasRenderingContext2D) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#323d4b');
    g.addColorStop(1, '#1c232c');
    ctx.fillStyle = g;
    ctx.fillRect(-2000, -2000, W + 4000, H + 4000);
    // Pegboard.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 250; y < 760; y += 34) for (let x = 20; x < W; x += 34) ctx.fillRect(x, y, 4, 4);
  }

  drawBench(ctx: CanvasRenderingContext2D, withTray: boolean) {
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(-2000, 790, W + 4000, 26);
    ctx.fillStyle = '#6b4220';
    ctx.fillRect(-2000, 816, W + 4000, 70);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (let x = 0; x < W; x += 120) ctx.fillRect(x, 816, 3, 70);
    if (withTray) {
      ctx.fillStyle = '#374151';
      ctx.beginPath(); ctx.roundRect(TRAY.x, TRAY.y, TRAY.w, TRAY.h, 18); ctx.fill();
      ctx.fillStyle = '#1f2937';
      ctx.beginPath(); ctx.roundRect(TRAY.x + 10, TRAY.y + 10, TRAY.w - 20, TRAY.h - 20, 12); ctx.fill();
      text(ctx, 'PARTS TRAY', TRAY.x + 24, TRAY.y + 30, 16, 'rgba(255,255,255,0.35)', 'left');
    }
  }

  drawWorkmat(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = '#26332d';
    ctx.beginPath(); ctx.roundRect(16, 244, W - 32, 832, 24); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    for (let x = 56; x < W - 16; x += 40) { ctx.beginPath(); ctx.moveTo(x, 240); ctx.lineTo(x, 1072); ctx.stroke(); }
    for (let y = 276; y < 1076; y += 40) { ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(W - 20, y); ctx.stroke(); }
  }
}
