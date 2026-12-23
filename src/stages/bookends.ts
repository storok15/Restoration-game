import * as THREE from 'three';
import type { Game, Stage } from '../game';
import { gallery } from '../gallery';
import { coin } from '../icons';
import { persist, save, saveRestoredTruck } from '../save';
import { CARD_H, CARD_W, shareCard, sharePicture } from '../share';
import { button, H, inRect, Rect, star, text, W } from '../ui';
import { frameTruck } from './apart';
import { galleryProblem } from './gallery';

const SHARE_PILL: Rect = { x: 486, y: 262, w: 206, h: 74 };
const CARD_POST: Rect = { x: 90, y: 1062, w: 540, h: 88 };
const CARD_SHARE: Rect = { x: 90, y: 1166, w: 260, h: 88 };
const CARD_CLOSE: Rect = { x: 370, y: 1166, w: 260, h: 88 };
const RULES = [
  'Anyone who plays can see your before and',
  'after pictures, next to a made-up name.',
  '',
  'Don’t paint rude words or pictures, and don’t',
  'paint your real name, address or phone number.',
  '',
  'Posts that break the rules are taken down.',
  'You can delete yours at any time.',
];

export class RevealStage implements Stage {
  step: number;
  private t = 0;
  readonly quality: number;
  readonly stars: number;
  readonly coins: number;
  private coinSound = false;
  private saved = false;
  /** The before-and-after picture, while its preview is open. */
  private card: HTMLCanvasElement | null = null;
  private sharing = false;
  /** The clean "after" photo, for the gallery. */
  private after: HTMLCanvasElement | null = null;
  /** The posting rules are on screen (before the first post). */
  private rules = false;
  private posted: 'no' | 'sending' | 'yes' = 'no';
  get fullHud() { return !!this.card; }

  constructor(private g: Game) {
    const s = g.scores;
    this.step = g.steps.length;
    const parts = [s.strip, s.blast, s.paint, ...(s.solder === undefined ? [] : [s.solder])];
    this.quality = parts.reduce((a, b) => a + b, 0) / parts.length;
    this.stars = this.quality >= 0.97 ? 3 : this.quality >= 0.9 ? 2 : 1;
    this.coins = 50 + this.stars * 50;
    save.coins += this.coins;
    const n = g.level.n;
    save.stars[n] = Math.max(save.stars[n] ?? 0, this.stars);
    save.lastLevel = n;
    persist();
    g.truckRestored = true;
    const t = g.truck;
    for (const id of Object.keys(t.pieces)) { t.pieces[id].group.visible = true; t.toTruck(id); t.goHome(id, 0); }
    for (const id of t.wheelIds) t.wheels[id].tire.visible = true;
    t.turntable.visible = true;
    t.wiring?.setPower('show');
    t.rollWheels(0);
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
    this.g.truck.turnGoal.yaw += dt * 0.4;
    if (Math.random() < dt * 8) {
      this.g.world.fine.spawn({
        pos: new THREE.Vector3((Math.random() - 0.5) * 4.5, 0.5 + Math.random() * 3, (Math.random() - 0.5) * 2.6),
        vel: new THREE.Vector3(0, 0.2, 0), color: '#ffffff', life: 0.6,
      });
    }
  }

  down(p: { x: number; y: number }) {
    if (this.rules) {
      if (inRect(p, CARD_SHARE)) { this.rules = false; this.g.sfx.pick(); }
      else if (inRect(p, CARD_CLOSE)) { this.rules = false; save.galleryRules = true; persist(); void this.post(); }
      return true;
    }
    if (this.card) {
      if (inRect(p, CARD_SHARE) && !this.sharing) {
        this.sharing = true;
        this.g.sfx.pick();
        const name = `restoration-${this.g.level.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
        void sharePicture(this.card, name).then((r) => {
          this.sharing = false;
          if (r === 'saved') this.g.toast('Picture saved to your downloads');
          else if (r === 'failed') this.g.toast('Could not share the picture');
        });
      } else if (inRect(p, CARD_POST) && this.posted === 'no') {
        this.g.sfx.pick();
        if (save.galleryRules) void this.post(); else this.rules = true;
      } else if (inRect(p, CARD_CLOSE)) {
        this.card = null;
        this.g.sfx.pick();
      }
      return true;
    }
    if (inRect(p, SHARE_PILL)) {
      this.g.sfx.pick();
      // Take the "after" photo from the next rendered frame, then show the picture.
      this.g.shot = (gl) => {
        const after = this.g.photo(gl, 960, 720);
        this.after = after;
        this.card = shareCard({ before: this.g.before, after, name: this.g.level.name.replace(/^Rusty /, 'Restored '), stars: this.stars, quality: this.quality });
      };
      return true;
    }
    return false;
  }
  move() {}
  up() {}

  /** Put the before and after photos in the player gallery. */
  private async post() {
    if (!this.after || this.posted !== 'no') return;
    this.posted = 'sending';
    try {
      const live = await (await gallery()).submit({ level: this.g.level.n, stars: this.stars, before: this.g.before, after: this.after });
      this.posted = 'yes';
      this.g.sfx.tada();
      this.g.toast(live ? 'Posted to the gallery!' : 'Sent! It shows up once it’s checked', 3);
    } catch (e) {
      console.warn('gallery', e);
      this.posted = 'no';
      this.g.sfx.clunk();
      this.g.toast(galleryProblem(e), 3);
    }
  }

  hud(ctx: CanvasRenderingContext2D) {
    if (this.card) { this.cardHud(ctx, this.card); return; }
    this.sharePill(ctx);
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

  private sharePill(ctx: CanvasRenderingContext2D) {
    const r = SHARE_PILL;
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Share glyph: a box with an arrow out of the top.
    const x = r.x + 46, y = r.y + r.h / 2 + 4;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - 9, y - 8); ctx.lineTo(x - 16, y - 8); ctx.lineTo(x - 16, y + 16); ctx.lineTo(x + 16, y + 16); ctx.lineTo(x + 16, y - 8); ctx.lineTo(x + 9, y - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, y - 24); ctx.moveTo(x - 9, y - 15); ctx.lineTo(x, y - 24); ctx.lineTo(x + 9, y - 15); ctx.stroke();
    text(ctx, 'Share', r.x + 128, r.y + r.h / 2 + 1, 28, '#fde68a', 'center', '800');
  }

  /** Preview of the before-and-after picture, with Share and Close. */
  private cardHud(ctx: CanvasRenderingContext2D, card: HTMLCanvasElement) {
    ctx.fillStyle = 'rgba(6,9,13,0.92)';
    ctx.fillRect(-2000, -2000, W + 4000, H + 4000);
    if (this.rules) { this.rulesHud(ctx); return; }
    const h = 890, w = h * CARD_W / CARD_H;
    const x = (W - w) / 2, y = 146;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.drawImage(card, x, y, w, h);
    ctx.restore();
    text(ctx, 'Show off your restoration!', W / 2, 108, 30, '#fde68a', 'center', '800');
    button(ctx, CARD_POST, { no: 'Post to gallery', sending: 'Posting…', yes: 'Posted ✓' }[this.posted], this.posted === 'no' ? '#22c55e' : '#94a3b8');
    button(ctx, CARD_SHARE, this.sharing ? '…' : 'Share', '#f59e0b');
    button(ctx, CARD_CLOSE, 'Close', '#94a3b8');
  }

  private rulesHud(ctx: CanvasRenderingContext2D) {
    text(ctx, 'Before you post', W / 2, 300, 46, '#fde68a', 'center', '900');
    RULES.forEach((l, i) => text(ctx, l, W / 2, 420 + i * 46, 28, '#e2e8f0', 'center', '600'));
    button(ctx, CARD_SHARE, 'Not now', '#94a3b8');
    button(ctx, CARD_CLOSE, 'I agree', '#22c55e');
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
    this.finish();
    const t = this.g.truck;
    t.setTurn(0, 0, true);
    this.g.goto(0);
    return true;
  }
}
