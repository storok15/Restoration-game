import type { Game, Ptr, Stage } from '../game';
import * as icons from '../icons';
import { buy, claimDaily, DAILY_REWARDS, dailyStatus, owns, save, SHOP, ShopItem } from '../save';
import { button, inRect, Rect, star, text, W } from '../ui';
import { dist, Vec } from '../util';
import { Level, LEVEL_SLOTS, LEVELS, levelStars, nextLevel, totalStars, unlocked } from '../levels';
import { frameTruck } from './apart';
import { GalleryStage } from './gallery';
import { TrophyStage } from './trophies';

type Modal = 'daily' | 'shop' | 'levels' | null;

const START_BTN: Rect = { x: 200, y: 1062, w: 320, h: 112 };
const DAILY_BTN: Vec = { x: 104, y: 1118 };
const SHOP_BTN: Vec = { x: 616, y: 1118 };
const ICON_R = 64;
const COIN_PILL: Rect = { x: 500, y: 32, w: 196, h: 58 };
const LEVELS_PILL: Rect = { x: 94, y: 32, w: 206, h: 58 };
const TROPHY_PILL: Rect = { x: 308, y: 32, w: 184, h: 58 };

const GALLERY_PILL: Rect = { x: 236, y: 308, w: 248, h: 58 };

const DAILY_PANEL: Rect = { x: 60, y: 240, w: 600, h: 720 };
const CLAIM_BTN: Rect = { x: 200, y: 820, w: 320, h: 96 };
const SHOP_PANEL: Rect = { x: 36, y: 150, w: 648, h: 980 };
const SHOP_ROW0 = 282, SHOP_ROW_H = 118;
const LEVELS_PANEL: Rect = { x: 36, y: 150, w: 648, h: 980 };
const levelCard = (i: number): Rect => ({ x: 56 + (i % 2) * 314, y: 300 + Math.floor(i / 2) * 160, w: 294, h: 144 });
const priceBtn = (i: number): Rect => ({ x: 492, y: SHOP_ROW0 + i * SHOP_ROW_H + 26, w: 164, h: 66 });

/** One coin flying from where it was earned to the coin counter. */
interface FlyCoin { from: Vec; t: number; value: number }

/** The start screen: logo, Start, daily login reward, shop, coin balance (the options cog is drawn by Game). */
export class TitleStage implements Stage {
  step = -1;
  fullHud = true;
  private t = 0;
  private modal: Modal = null;
  private modalT = 0;
  private shown = save.coins;
  private flying: FlyCoin[] = [];

  constructor(private g: Game) {
    frameTruck(g, 0.5, 0.2);
    // Truck sits in the middle of the screen between the logo and the buttons.
  }

  instruction() { return ''; }

  update(dt: number) {
    this.t += dt;
    this.modalT = Math.min(1, this.modalT + dt * 6);
    this.g.world.goal.yaw = 0.5 + Math.sin(this.t * 0.4) * 0.45;
    for (const c of this.flying) {
      const before = c.t;
      c.t += dt * 1.6;
      if (before < 1 && c.t >= 1) { this.shown += c.value; this.g.sfx.coin(); }
    }
    this.flying = this.flying.filter((c) => c.t < 1);
    if (!this.flying.length) this.shown = save.coins;
  }

  private open(m: Modal) { this.modal = m; this.modalT = 0; this.g.sfx.pick(); }

  down(p: Ptr) {
    if (this.modal === 'daily') return this.downDaily(p), true;
    if (this.modal === 'shop') return this.downShop(p), true;
    if (this.modal === 'levels') return this.downLevels(p), true;
    if (inRect(p, START_BTN)) { this.start(); return true; }
    if (inRect(p, LEVELS_PILL)) { this.open('levels'); return true; }
    if (inRect(p, TROPHY_PILL)) { this.g.sfx.pick(); this.g.stage = new TrophyStage(this.g); return true; }
    if (inRect(p, GALLERY_PILL)) { this.g.sfx.pick(); this.g.stage = new GalleryStage(this.g); return true; }
    if (dist(p, DAILY_BTN) < ICON_R + 10) { this.open('daily'); return true; }
    if (dist(p, SHOP_BTN) < ICON_R + 10) { this.open('shop'); return true; }
    return false;
  }

  private start(level: Level = nextLevel()) {
    this.g.sfx.clunk();
    // A restored truck stays on show; a new rusty one comes out for the level.
    if ((this.g.truckRestored || this.g.level !== level) && this.g.onRestart) { this.g.onRestart(level); return; }
    this.g.goto(1);
    this.g.toast(level.intro);
  }

  private downLevels(p: Ptr) {
    if (this.closeHit(p, LEVELS_PANEL)) { this.modal = null; return; }
    for (let i = 0; i < LEVEL_SLOTS; i++) {
      if (!inRect(p, levelCard(i))) continue;
      const lv = LEVELS[i];
      if (lv && unlocked(lv.n)) { this.modal = null; this.start(lv); }
      else if (lv) { this.g.sfx.clunk(); this.g.toast(`Finish level ${lv.n - 1} to unlock this one`); }
      else { this.g.sfx.clunk(); this.g.toast('New levels coming soon!'); }
    }
  }

  private closeHit(p: Vec, panel: Rect) {
    return dist(p, { x: panel.x + panel.w - 36, y: panel.y + 36 }) < 36 || !inRect(p, panel);
  }

  private downDaily(p: Ptr) {
    if (this.closeHit(p, DAILY_PANEL)) { this.modal = null; return; }
    const st = dailyStatus();
    if (st.available && inRect(p, CLAIM_BTN)) {
      const amount = claimDaily();
      this.shown = save.coins - amount;
      const n = 10;
      for (let i = 0; i < n; i++) {
        this.flying.push({ from: { x: CLAIM_BTN.x + CLAIM_BTN.w / 2 + (i - n / 2) * 14, y: CLAIM_BTN.y + 30 }, t: -i * 0.07, value: 0 });
      }
      // The last coin carries the whole amount so the counter lands exactly.
      this.flying[n - 1].value = amount;
      this.g.sfx.tada();
      this.g.toast(`+${amount} coins! See you tomorrow.`);
    }
  }

  private downShop(p: Ptr) {
    if (this.closeHit(p, SHOP_PANEL)) { this.modal = null; return; }
    SHOP.forEach((item, i) => {
      if (!inRect(p, priceBtn(i)) || owns(item.id)) return;
      const need = (item.stars ?? 0) - totalStars();
      if (need > 0) {
        this.g.sfx.clunk();
        this.g.toast(`Earn ${need} more star${need > 1 ? 's' : ''} to unlock this`);
        return;
      }
      if (save.coins < item.price) {
        this.g.sfx.clunk();
        this.g.toast(`You need ${item.price - save.coins} more coins`);
        return;
      }
      buy(item);
      this.shown = save.coins;
      this.g.sfx.coin();
      this.g.sfx.tada();
      this.g.toast(`${item.name} unlocked!`);
    });
  }

  move() {}
  up() {}

  hud(ctx: CanvasRenderingContext2D) {
    // Top and bottom shading so the logo and buttons read over the 3D garage.
    let g = ctx.createLinearGradient(0, 0, 0, 320);
    g.addColorStop(0, 'rgba(10,14,20,0.9)');
    g.addColorStop(1, 'rgba(10,14,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-2000, -2000, W + 4000, 2320);
    g = ctx.createLinearGradient(0, 940, 0, 1060);
    g.addColorStop(0, 'rgba(10,14,20,0)');
    g.addColorStop(1, 'rgba(10,14,20,0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(-2000, 940, W + 4000, 120);
    ctx.fillStyle = 'rgba(10,14,20,0.88)';
    ctx.fillRect(-2000, 1060, W + 4000, 4000);

    this.logo(ctx);
    this.topBar(ctx);
    this.levelsPill(ctx);
    this.galleryPill(ctx);

    const next = nextLevel();
    text(ctx, `LEVEL ${next.n} · ${next.name.toUpperCase()}`, W / 2, 1022, 22, '#fbbf24', 'center', '700');
    button(ctx, START_BTN, '▶  START', '#22c55e', this.modal ? 0 : this.t);

    const st = dailyStatus();
    const bob = st.available && !this.modal ? Math.sin(this.t * 6) * 0.06 : 0;
    this.iconTile(ctx, DAILY_BTN, '#7c2d12', 'Daily', () => icons.gift(ctx, DAILY_BTN.x, DAILY_BTN.y + 4, 92 * (1 + bob)));
    if (st.available) this.badge(ctx, DAILY_BTN.x + 46, DAILY_BTN.y - 48);
    this.iconTile(ctx, SHOP_BTN, '#14532d', 'Shop', () => icons.shop(ctx, SHOP_BTN.x, SHOP_BTN.y + 4, 92));

    if (this.modal === 'daily') this.dailyModal(ctx);
    if (this.modal === 'shop') this.shopModal(ctx);
    if (this.modal === 'levels') this.levelsModal(ctx);
    this.coinsInFlight(ctx);
  }

  private logo(ctx: CanvasRenderingContext2D) {
    const y = 150;
    ctx.save();
    ctx.font = '900 84px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#1c0f05';
    ctx.strokeText('RESTORATION', W / 2, y + 6);
    ctx.strokeText('RESTORATION', W / 2, y);
    const grad = ctx.createLinearGradient(0, y - 40, 0, y + 40);
    grad.addColorStop(0, '#fde68a');
    grad.addColorStop(0.5, '#f59e0b');
    grad.addColorStop(1, '#b45309');
    ctx.fillStyle = grad;
    ctx.fillText('RESTORATION', W / 2, y);
    ctx.restore();
    // "Garage" plate under the logo.
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.roundRect(W / 2 - 130, y + 50, 260, 50, 10); ctx.fill();
    text(ctx, 'G A R A G E', W / 2, y + 76, 30, '#fff7ed', 'center', '800');
    text(ctx, 'Bring old toys back to brand new', W / 2, y + 132, 22, 'rgba(255,255,255,0.75)', 'center', '500');
  }

  private topBar(ctx: CanvasRenderingContext2D) {
    const r = COIN_PILL;
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    icons.coin(ctx, r.x + 30, r.y + r.h / 2, 21);
    text(ctx, Math.round(this.shown).toLocaleString(), r.x + r.w - 22, r.y + r.h / 2 + 1, 28, '#fde68a', 'right', '800');
  }

  private levelsPill(ctx: CanvasRenderingContext2D) {
    const r = LEVELS_PILL;
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    star(ctx, r.x + 28, r.y + r.h / 2, 15, true);
    text(ctx, 'Levels', r.x + 48, r.y + r.h / 2 + 1, 23, '#f8fafc', 'left', '800');
    text(ctx, `${totalStars()}/${LEVEL_SLOTS * 3}`, r.x + r.w - 16, r.y + r.h / 2 + 1, 22, '#fde68a', 'right', '800');
    const tr = TROPHY_PILL;
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.beginPath(); ctx.roundRect(tr.x, tr.y, tr.w, tr.h, tr.h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    icons.trophy(ctx, tr.x + 30, tr.y + tr.h / 2 + 2, 42);
    text(ctx, 'Trophies', tr.x + 56, tr.y + tr.h / 2 + 1, 24, '#f8fafc', 'left', '800');
  }

  private galleryPill(ctx: CanvasRenderingContext2D) {
    const r = GALLERY_PILL;
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    icons.heart(ctx, r.x + 36, r.y + r.h / 2 + 2, 36, true);
    text(ctx, 'Player gallery', r.x + 64, r.y + r.h / 2 + 1, 24, '#f8fafc', 'left', '800');
  }

  private levelsModal(ctx: CanvasRenderingContext2D) {
    const r = LEVELS_PANEL;
    this.panel(ctx, r, 'Levels');
    const total = totalStars();
    star(ctx, W / 2 - 112, r.y + 102, 15, true);
    text(ctx, `${total} of ${LEVEL_SLOTS * 3} stars earned`, W / 2 - 88, r.y + 103, 24, 'rgba(255,255,255,0.8)', 'left', '600');
    for (let i = 0; i < LEVEL_SLOTS; i++) {
      const c = levelCard(i);
      const lv = LEVELS[i];
      const open = !!lv && unlocked(lv.n);
      const stars = lv ? levelStars(lv.n) : 0;
      ctx.fillStyle = open ? (stars ? '#14532d' : '#78350f') : '#0f172a';
      ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 18); ctx.fill();
      if (open && !stars) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3 + Math.sin(this.t * 5) * 1.5;
        ctx.stroke();
      }
      // Number badge.
      ctx.fillStyle = open ? '#f59e0b' : '#334155';
      ctx.beginPath(); ctx.arc(c.x + 34, c.y + 34, 22, 0, Math.PI * 2); ctx.fill();
      text(ctx, `${i + 1}`, c.x + 34, c.y + 35, 24, open ? '#1f1300' : '#94a3b8', 'center', '900');
      if (lv && !open) {
        icons.lock(ctx, c.x + c.w - 62, c.y + 44, 50);
        text(ctx, lv.name, c.x + 18, c.y + 86, 21, '#94a3b8', 'left', '800');
        text(ctx, `Finish level ${lv.n - 1} to unlock`, c.x + 18, c.y + 118, 18, '#64748b', 'left', '700');
      } else if (lv) {
        icons.truck(ctx, c.x + c.w - 62, c.y + 46, 70, stars ? '#2563eb' : '#9a5b2c', lv.icon);
        text(ctx, lv.name, c.x + 18, c.y + 86, 21, '#f8fafc', 'left', '800');
        for (let k = 0; k < 3; k++) star(ctx, c.x + 32 + k * 36, c.y + 118, 13, k < stars);
        text(ctx, stars ? 'Restored' : 'Play!', c.x + c.w - 18, c.y + 119, 20, stars ? '#86efac' : '#fde68a', 'right', '800');
      } else {
        icons.lock(ctx, c.x + c.w / 2 + 30, c.y + 58, 60);
        text(ctx, 'Coming soon', c.x + c.w / 2 + 30, c.y + 116, 20, '#64748b', 'center', '700');
      }
    }
    ctx.restore();
  }

  private iconTile(ctx: CanvasRenderingContext2D, c: Vec, color: string, label: string, draw: () => void) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(c.x, c.y + 6, ICON_R, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(c.x - 20, c.y - 24, 6, c.x, c.y, ICON_R);
    g.addColorStop(0, '#fef3c7');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c.x, c.y, ICON_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.stroke();
    draw();
    text(ctx, label, c.x, c.y + ICON_R + 28, 24, '#f8fafc', 'center', '700');
  }

  private badge(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const s = 1 + Math.sin(this.t * 6) * 0.1;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(x, y, 19 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '!', x, y + 1, 26, '#fff', 'center', '900');
  }

  private panel(ctx: CanvasRenderingContext2D, r: Rect, title: string) {
    const a = this.modalT;
    ctx.fillStyle = `rgba(2,6,12,${0.7 * a})`;
    ctx.fillRect(-2000, -2000, W + 4000, 6000);
    const s = 0.9 + 0.1 * a;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.scale(s, s);
    ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 28); ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.stroke();
    text(ctx, title, r.x + r.w / 2, r.y + 52, 40, '#fde68a', 'center', '900');
    // Close button.
    const cx = r.x + r.w - 36, cy = r.y + 36;
    ctx.fillStyle = '#334155';
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill();
    text(ctx, '✕', cx, cy + 1, 26, '#e2e8f0');
  }

  private dailyModal(ctx: CanvasRenderingContext2D) {
    const r = DAILY_PANEL;
    this.panel(ctx, r, 'Daily Reward');
    const st = dailyStatus();
    // Days already claimed in the current streak.
    const claimed = st.available ? st.day : st.day + 1;
    text(ctx, 'Log in every day for bigger rewards!', W / 2, r.y + 106, 22, 'rgba(255,255,255,0.7)', 'center', '500');
    for (let i = 0; i < 7; i++) {
      const row = i < 4 ? 0 : 1;
      const col = row ? i - 4 : i;
      const n = row ? 3 : 4;
      const cw = 122, ch = 156, gap = 16;
      const x = W / 2 - (n * cw + (n - 1) * gap) / 2 + col * (cw + gap);
      const y = r.y + 150 + row * (ch + 22);
      const done = i < claimed;
      const today = st.available && i === st.day;
      ctx.fillStyle = done ? '#14532d' : today ? '#78350f' : '#0f172a';
      ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 16); ctx.fill();
      if (today) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 4 + Math.sin(this.t * 6) * 2;
        ctx.stroke();
      }
      text(ctx, i === 6 ? 'Day 7 ★' : `Day ${i + 1}`, x + cw / 2, y + 24, 20, done ? '#86efac' : '#cbd5e1', 'center', '700');
      ctx.globalAlpha *= done ? 0.45 : 1;
      icons.coin(ctx, x + cw / 2, y + 78, i === 6 ? 30 : 24);
      ctx.globalAlpha = this.modalT;
      text(ctx, `${DAILY_REWARDS[i]}`, x + cw / 2, y + 130, 24, '#fde68a', 'center', '800');
      if (done) text(ctx, '✓', x + cw / 2, y + 78, 48, '#22c55e', 'center', '900');
    }
    if (st.available) {
      button(ctx, CLAIM_BTN, `Claim ${DAILY_REWARDS[st.day]}`, '#f59e0b', this.t);
    } else {
      const next = (st.day + 1) % 7;
      text(ctx, 'Claimed today!', W / 2, CLAIM_BTN.y + 26, 30, '#86efac', 'center', '800');
      text(ctx, `Come back tomorrow for ${DAILY_REWARDS[next]} coins`, W / 2, CLAIM_BTN.y + 70, 22, 'rgba(255,255,255,0.7)', 'center', '500');
    }
    ctx.restore();
  }

  private shopModal(ctx: CanvasRenderingContext2D) {
    const r = SHOP_PANEL;
    this.panel(ctx, r, 'Shop');
    text(ctx, 'Spend coins on paint and better tools', W / 2, r.y + 100, 22, 'rgba(255,255,255,0.7)', 'center', '500');
    SHOP.forEach((item, i) => this.shopRow(ctx, item, i));
    ctx.restore();
  }

  private shopRow(ctx: CanvasRenderingContext2D, item: ShopItem, i: number) {
    const y = SHOP_ROW0 + i * SHOP_ROW_H;
    const x = SHOP_PANEL.x + 20;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.roundRect(x, y + 8, SHOP_PANEL.w - 40, SHOP_ROW_H - 16, 18); ctx.fill();
    // Icon.
    const ix = x + 58, iy = y + SHOP_ROW_H / 2;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(ix, iy, 42, 0, Math.PI * 2); ctx.fill();
    if (item.colors) icons.paintDrop(ctx, ix, iy, 70, item.colors);
    else if (item.kind === 'finish') icons.sparkle(ctx, ix, iy, 70);
    else icons.wrench(ctx, ix, iy + 4, 90, '#cbd5e1');
    // Name and description.
    text(ctx, item.name, x + 118, y + 40, 25, '#f8fafc', 'left', '800');
    this.wrapped(ctx, item.desc, x + 118, y + 72, 316, 19);
    // Price / owned.
    const b = priceBtn(i);
    const owned = owns(item.id);
    const afford = save.coins >= item.price;
    const locked = !owned && totalStars() < (item.stars ?? 0);
    ctx.fillStyle = owned ? '#166534' : locked ? '#334155' : afford ? '#f59e0b' : '#475569';
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 18); ctx.fill();
    if (owned) text(ctx, 'Owned ✓', b.x + b.w / 2, b.y + b.h / 2 + 1, 24, '#dcfce7', 'center', '800');
    else if (locked) {
      icons.lock(ctx, b.x + 30, b.y + b.h / 2, 30);
      text(ctx, `${totalStars()}/${item.stars} ★`, b.x + b.w - 18, b.y + b.h / 2 + 1, 26, '#fde68a', 'right', '800');
    } else {
      icons.coin(ctx, b.x + 36, b.y + b.h / 2, 17);
      text(ctx, `${item.price}`, b.x + b.w - 22, b.y + b.h / 2 + 1, 28, afford ? '#1f1300' : '#cbd5e1', 'right', '800');
    }
  }

  private wrapped(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number) {
    ctx.font = `500 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    const lines: string[] = [];
    let line = '';
    for (const w of s.split(' ')) {
      const tryLine = line ? `${line} ${w}` : w;
      if (ctx.measureText(tryLine).width > maxW && line) { lines.push(line); line = w; } else line = tryLine;
    }
    lines.push(line);
    lines.slice(0, 2).forEach((l, i) => text(ctx, l, x, y + i * (size + 5), size, 'rgba(203,213,225,0.85)', 'left', '500'));
  }

  private coinsInFlight(ctx: CanvasRenderingContext2D) {
    const to = { x: COIN_PILL.x + 30, y: COIN_PILL.y + COIN_PILL.h / 2 };
    for (const c of this.flying) {
      if (c.t < 0) continue;
      const k = c.t * c.t * (3 - 2 * c.t);
      const x = c.from.x + (to.x - c.from.x) * k;
      const y = c.from.y + (to.y - c.from.y) * k - Math.sin(c.t * Math.PI) * 160;
      icons.coin(ctx, x, y, 22 - 6 * c.t);
    }
  }
}
