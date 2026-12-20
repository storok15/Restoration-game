import * as THREE from 'three';
import type { Game, Stage } from '../game';
import { coin } from '../icons';
import { persist, save, saveRestoredTruck } from '../save';
import { star, text, W } from '../ui';
import { frameTruck } from './apart';

export class RevealStage implements Stage {
  step = 6;
  private t = 0;
  readonly quality: number;
  readonly stars: number;
  readonly coins: number;
  private coinSound = false;
  private saved = false;

  constructor(private g: Game) {
    const s = g.scores;
    this.quality = (s.strip + s.blast + s.paint) / 3;
    this.stars = this.quality >= 0.97 ? 3 : this.quality >= 0.9 ? 2 : 1;
    this.coins = 50 + this.stars * 50;
    save.coins += this.coins;
    const n = g.level.n;
    save.stars[n] = Math.max(save.stars[n] ?? 0, this.stars);
    save.lastLevel = n;
    persist();
    g.truckRestored = true;
    const t = g.truck;
    for (const id of Object.keys(t.pieces)) { t.pieces[id].group.visible = true; t.goHome(id, 0); }
    for (const id of t.wheelIds) t.wheels[id].tire.visible = true;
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
    // Keep the paint job so the start screen can show this truck (after the first frames, to avoid a hitch).
    if (this.t > 0.5) this.finish();
    if (!this.coinSound && this.t > 1.6) { this.coinSound = true; this.g.sfx.coin(); }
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
      star(ctx, W / 2 - 100 + i * 100, 984, 36 * (on ? Math.max(pop, 0.01) : 1), on && pop > 0);
    }
    text(ctx, `Restoration quality: ${Math.round(this.quality * 100)}%`, W / 2, 1040, 25, '#e2e8f0', 'center', '600');
    if (this.t > 1.6) {
      const pop = Math.min(1, (this.t - 1.6) * 5);
      ctx.save();
      ctx.globalAlpha = pop;
      coin(ctx, W / 2 - 74, 1082, 17);
      text(ctx, `+${this.coins} coins`, W / 2 - 48, 1083, 26, '#fde68a', 'left', '800');
      ctx.restore();
    }
  }

  /** Save the paint job (also called when leaving early from the options menu). */
  finish() {
    if (this.saved) return;
    this.saved = true;
    saveRestoredTruck(this.g.level.n, this.g.truck.exportRestored());
  }

  hint() { return { text: 'Tap Back to start to restore it again' }; }
  next() { return 'Back to start'; }
  /** Back to the start screen, which now shows this restored truck. */
  onNext() {
    const t = this.g.truck;
    t.root.rotation.y = 0;
    t.stands.rotation.y = 0;
    this.g.goto(0);
    return true;
  }
}
