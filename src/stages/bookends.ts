import * as THREE from 'three';
import type { Game, Stage } from '../game';
import { PART_IDS, WHEEL_IDS } from '../truck';
import { star, text, W } from '../ui';
import { frameTruck } from './apart';

export class IntroStage implements Stage {
  step = -1;
  private t = 0;
  constructor(private g: Game) { frameTruck(g, 0.5, 0.2); }
  instruction() { return 'Found in a barn: a rusty toy monster truck'; }
  update(dt: number) {
    this.t += dt;
    this.g.world.goal.yaw = 0.5 + Math.sin(this.t * 0.5) * 0.35;
  }
  down() { return true; }
  move() {}
  up() {}
  hud(ctx: CanvasRenderingContext2D) {
    text(ctx, 'Take it apart, pry off the tires, strip it,', W / 2, 1030, 25, '#e2e8f0', 'center', '500');
    text(ctx, 'blast it, paint it and build it back like new.', W / 2, 1068, 25, '#e2e8f0', 'center', '500');
  }
  next() { return 'Start ▶'; }
}

export class RevealStage implements Stage {
  step = 6;
  private t = 0;
  readonly quality: number;
  readonly stars: number;

  constructor(private g: Game) {
    const s = g.scores;
    this.quality = (s.strip + s.blast + s.paint) / 3;
    this.stars = this.quality >= 0.97 ? 3 : this.quality >= 0.9 ? 2 : 1;
    const t = g.truck;
    for (const id of PART_IDS) { t.nodes[id].group.visible = true; t.goHome(id, 0); }
    for (const id of WHEEL_IDS) t.wheels[id].tire.visible = true;
    t.stands.visible = true;
    frameTruck(g, 0.5, 0.22);
    const colors = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#c084fc'];
    for (let i = 0; i < 300; i++) {
      g.world.coarse.spawn({
        pos: new THREE.Vector3(0, 4, 1),
        vel: new THREE.Vector3((Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 6),
        color: colors[i % 5], life: 3, gravity: 6,
      });
    }
  }

  instruction() { return 'Restored! Good as new.'; }

  update(dt: number) {
    this.t += dt;
    this.g.truck.root.rotation.y += dt * 0.4;
    this.g.truck.stands.rotation.y = this.g.truck.root.rotation.y;
    if (Math.random() < dt * 8) {
      this.g.world.fine.spawn({
        pos: new THREE.Vector3((Math.random() - 0.5) * 4.5, 0.5 + Math.random() * 3, (Math.random() - 0.5) * 2.6),
        vel: new THREE.Vector3(0, 0.2, 0), color: '#ffffff', life: 0.6,
      });
    }
  }

  down() { return false; }
  move() {}
  up() {}

  hud(ctx: CanvasRenderingContext2D) {
    const before = this.g.before;
    if (before) {
      const bw = 220, bh = 165;
      ctx.save();
      ctx.translate(28, 256);
      ctx.rotate(-0.04);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-8, -8, bw + 16, bh + 44);
      ctx.drawImage(before, 0, 0, bw, bh);
      text(ctx, 'BEFORE', bw / 2, bh + 18, 20, '#334155');
      ctx.restore();
    }
    for (let i = 0; i < 3; i++) {
      const pop = Math.min(1, Math.max(0, (this.t - 0.4 - i * 0.35) * 4));
      const on = i < this.stars;
      star(ctx, W / 2 - 100 + i * 100, 1012, 38 * (on ? Math.max(pop, 0.01) : 1), on && pop > 0);
    }
    text(ctx, `Restoration quality: ${Math.round(this.quality * 100)}%`, W / 2, 1076, 26, '#e2e8f0', 'center', '600');
  }

  next() { return 'Restore again ↺'; }
  finish() { location.reload(); }
}
