import type { Game, Ptr, Stage } from '../game';
import { LEVEL_SLOTS, totalStars } from '../levels';
import { trophyWall, TrophyWall } from '../three/trophywall';
import { button, Rect, star, text, W, inRect } from '../ui';

const BACK_BTN: Rect = { x: 210, y: 1130, w: 300, h: 92 };

/** The trophy wall: every level's restored truck on its own shelf, stars on the front. */
export class TrophyStage implements Stage {
  step = -1;
  fullHud = true;
  private wall: TrophyWall;
  private loading = true;
  /** Shelf zoomed in on, if any. */
  private focus: number | null = null;
  private t = 0;

  constructor(private g: Game) {
    this.wall = trophyWall(g.world);
    this.wall.group.visible = true;
    this.frameWall(true);
    void this.wall.sync().finally(() => { this.loading = false; });
  }

  private frameWall(snap = false) {
    const v = this.wall.view;
    this.g.world.frame(v.w, v.h, v.target, { yaw: 0, pitch: 0.04 });
    if (snap) this.g.world.snap();
  }

  instruction() { return ''; }

  down(p: Ptr) {
    if (inRect(p, BACK_BTN)) { this.back(); return true; }
    const n = this.wall.pick(p.cx, p.cy);
    if (n === null) return false;
    if (this.focus === n) return false;
    if (!this.wall.hasTruck(n)) { this.g.sfx.clunk(); this.g.toast(this.loading ? 'Polishing trophies…' : 'Restore this one to fill the shelf'); return true; }
    if (this.focus) this.wall.resetTurn(this.focus);
    this.focus = n;
    this.g.sfx.pick();
    const v = this.wall.slotView(n);
    this.g.world.frame(v.w, v.h, v.target, { yaw: 0, pitch: 0.12 });
    return true;
  }

  /** Dragging spins the trophy you are looking at. */
  spin(dx: number) {
    if (this.focus) this.wall.spin(this.focus, dx * 0.01);
  }

  move() {}
  up() {}

  private back() {
    this.g.sfx.pick();
    if (this.focus) { this.wall.resetTurn(this.focus); this.focus = null; this.frameWall(); return; }
    this.wall.group.visible = false;
    this.g.goto(0);
  }

  update(dt: number) {
    this.t += dt;
    this.wall.update(dt);
  }

  hud(ctx: CanvasRenderingContext2D) {
    const g = ctx.createLinearGradient(0, 0, 0, 220);
    g.addColorStop(0, 'rgba(10,14,20,0.92)');
    g.addColorStop(1, 'rgba(10,14,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-2000, -2000, W + 4000, 2220);
    text(ctx, 'TROPHY WALL', W / 2, 52, 40, '#fbbf24', 'center', '900');
    star(ctx, W / 2 - 96, 104, 14, true);
    text(ctx, `${totalStars()} of ${LEVEL_SLOTS * 3} stars`, W / 2 - 74, 105, 24, 'rgba(255,255,255,0.8)', 'left', '700');
    if (this.loading) text(ctx, 'Polishing trophies…', W / 2, 150, 22, 'rgba(255,255,255,0.6)', 'center', '600');
    else if (this.focus) text(ctx, 'Drag to spin it', W / 2, 150, 22, 'rgba(255,255,255,0.6)', 'center', '600');
    else text(ctx, 'Tap a trophy to take a closer look', W / 2, 150, 22, 'rgba(255,255,255,0.6)', 'center', '600');
    const b = ctx.createLinearGradient(0, 1060, 0, 1130);
    b.addColorStop(0, 'rgba(10,14,20,0)');
    b.addColorStop(1, 'rgba(10,14,20,0.85)');
    ctx.fillStyle = b;
    ctx.fillRect(-2000, 1060, W + 4000, 70);
    ctx.fillStyle = 'rgba(10,14,20,0.85)';
    ctx.fillRect(-2000, 1130, W + 4000, 4000);
    button(ctx, BACK_BTN, this.focus ? '◀ Wall' : '◀ Back', '#f59e0b');
  }
}
