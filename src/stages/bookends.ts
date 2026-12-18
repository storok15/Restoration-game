import type { Game, Stage } from '../game';
import { button, inRect, Rect, star, text, W } from '../ui';
import { Vec } from '../util';

const START_BTN: Rect = { x: 190, y: 1100, w: 340, h: 96 };

export class IntroStage implements Stage {
  step = -1;
  private t = 0;
  constructor(private g: Game) {}
  instruction() { return 'Found in a barn: a toy monster truck'; }
  update(dt: number) { this.t += dt; this.g.rig.update(dt); }
  down(p: Vec) { if (inRect(p, START_BTN)) this.g.next(); }
  move() {}
  up() {}
  draw(ctx: CanvasRenderingContext2D) {
    const g = this.g;
    g.drawGarage(ctx);
    g.drawBench(ctx, false);
    g.rig.draw(ctx);
    text(ctx, 'Rusty. Chipped. Forgotten.', W / 2, 330, 40, '#fde68a');
    text(ctx, 'Take it apart, strip it, blast it,', W / 2, 950, 28, '#e2e8f0', 'center', '500');
    text(ctx, 'paint it and build it back like new.', W / 2, 992, 28, '#e2e8f0', 'center', '500');
    button(ctx, START_BTN, 'Start ▶', '#f59e0b', this.t);
  }
}

const AGAIN_BTN: Rect = { x: 170, y: 1110, w: 380, h: 96 };

export class RevealStage implements Stage {
  step = 5;
  private t = 0;
  private sparkleT = 0;
  readonly quality: number;
  readonly stars: number;

  constructor(private g: Game) {
    const s = g.scores;
    this.quality = (s.strip + s.blast + s.paint) / 3;
    this.stars = this.quality >= 0.97 ? 3 : this.quality >= 0.9 ? 2 : 1;
    for (let i = 0; i < 120; i++) {
      g.fx.spawn({
        x: W / 2, y: 600, vx: (Math.random() - 0.5) * 900, vy: -300 - Math.random() * 700, gravity: 900,
        size: 8 + Math.random() * 6, square: true, max: 2.2,
        color: ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#c084fc'][i % 5],
      });
    }
  }

  instruction() { return 'Restored! Good as new.'; }

  update(dt: number) {
    this.t += dt;
    this.g.rig.update(dt);
    this.sparkleT -= dt;
    if (this.sparkleT <= 0) {
      this.sparkleT = 0.12;
      this.g.fx.spawn({ x: 170 + Math.random() * 380, y: 470 + Math.random() * 280, size: 3, color: '#fff', max: 0.5 });
    }
  }

  down(p: Vec) { if (inRect(p, AGAIN_BTN)) this.g.reset(); }
  move() {}
  up() {}

  draw(ctx: CanvasRenderingContext2D) {
    const g = this.g;
    g.drawGarage(ctx);
    g.drawBench(ctx, false);
    g.rig.draw(ctx);

    // Before picture.
    const bw = 230, bh = 180;
    ctx.save();
    ctx.translate(30, 244);
    ctx.rotate(-0.04);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-8, -8, bw + 16, bh + 44);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, bw, bh);
    ctx.drawImage(g.before, 0, 0, bw, bh);
    text(ctx, 'BEFORE', bw / 2, bh + 18, 20, '#334155');
    ctx.restore();

    for (let i = 0; i < 3; i++) {
      const pop = Math.min(1, Math.max(0, (this.t - 0.4 - i * 0.35) * 4));
      star(ctx, W / 2 - 110 + i * 110, 950, 44 * (i < this.stars ? pop || 0.01 : 1), i < this.stars && pop > 0);
    }
    text(ctx, `Restoration quality: ${Math.round(this.quality * 100)}%`, W / 2, 1035, 28, '#e2e8f0', 'center', '600');
    button(ctx, AGAIN_BTN, 'Restore again ↺', '#f59e0b', this.t);
  }
}
