import type { Game, Stage } from '../game';
import { PARTS } from '../parts';
import { Bolt, MOVABLE, RigPart } from '../rig';
import { button, inRect, Rect } from '../ui';
import { dist, Vec } from '../util';

const NEXT_BTN: Rect = { x: 190, y: 1110, w: 340, h: 96 };

/** Shared press-and-hold bolt handling and part dragging for taking apart / rebuilding. */
abstract class BenchStage implements Stage {
  abstract step: number;
  protected holding: Bolt | null = null;
  protected dragging: RigPart | null = null;
  protected done = false;
  private ratchetT = 0;
  protected t = 0;

  constructor(protected g: Game) {}

  abstract instruction(): string;
  /** Can this bolt be turned right now? */
  protected abstract boltActive(b: Bolt): boolean;
  protected abstract onBoltDone(b: Bolt): void;
  protected abstract onPartDown(p: Vec): void;
  protected abstract onDrop(part: RigPart): void;
  protected abstract isComplete(): boolean;
  protected abstract onComplete(): void;
  protected abstract nextLabel: string;
  protected showLooseBolts = false;
  protected holdTime = 0.6;

  protected boltAt(p: Vec): Bolt | null {
    for (const b of this.g.rig.bolts) {
      if (this.boltActive(b) && dist(p, this.g.rig.boltPos(b)) < 36) return b;
    }
    return null;
  }

  down(p: Vec) {
    if (this.done) {
      if (inRect(p, NEXT_BTN)) this.g.next();
      return;
    }
    const b = this.boltAt(p);
    if (b) { this.holding = b; return; }
    this.onPartDown(p);
  }

  move(p: Vec) {
    if (this.dragging) this.g.rig.drag(this.dragging, p, 1);
    if (this.holding && dist(p, this.g.rig.boltPos(this.holding)) > 60) this.holding = null;
  }

  up() {
    this.holding = null;
    if (this.dragging) {
      const part = this.dragging;
      this.dragging = null;
      this.onDrop(part);
      this.checkDone();
    }
  }

  protected checkDone() {
    if (!this.done && this.isComplete()) {
      this.done = true;
      this.onComplete();
    }
  }

  update(dt: number) {
    this.t += dt;
    this.g.rig.update(dt);
    const b = this.holding;
    if (b) {
      b.progress += dt / this.holdTime;
      b.angle += dt * 12 * (this.showLooseBolts ? 1 : -1);
      this.ratchetT -= dt;
      if (this.ratchetT <= 0) { this.g.sfx.ratchet(); this.ratchetT = 0.09; }
      if (b.progress >= 1) {
        b.progress = 0;
        this.holding = null;
        this.g.sfx.clink();
        this.onBoltDone(b);
        this.checkDone();
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const g = this.g;
    g.drawGarage(ctx);
    g.drawBench(ctx, true);
    g.rig.draw(ctx, { ghosts: this.showLooseBolts, t: this.t, showLooseBolts: this.showLooseBolts });
    g.rig.drawLoose(ctx);
    if (this.done) button(ctx, NEXT_BTN, this.nextLabel, '#f59e0b', this.t);
  }
}

export class DisassembleStage extends BenchStage {
  step = 0;
  protected nextLabel = 'Next ▶';

  constructor(g: Game) {
    super(g);
    g.rig.rustyBolts = true;
  }

  instruction() {
    if (this.done) return 'All apart! Time to clean it up.';
    return this.g.rig.bolts.some((b) => b.inserted)
      ? 'Press and hold a bolt to unscrew it'
      : 'Drag each part into the tray';
  }

  protected boltActive(b: Bolt) {
    return b.inserted && this.g.rig.parts[b.part].state === 'mounted';
  }

  protected onBoltDone(b: Bolt) {
    b.inserted = false;
    const pos = this.g.rig.boltPos(b);
    for (let i = 0; i < 14; i++) {
      this.g.fx.spawn({
        x: pos.x, y: pos.y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 260,
        gravity: 700, size: 2 + Math.random() * 3, color: '#8f4a1e', max: 0.7,
      });
    }
    // The bolt itself flies off screen.
    this.g.fx.spawn({ x: pos.x, y: pos.y, vx: 220, vy: -520, gravity: 1400, size: 9, color: '#a06a40', max: 1.0, square: true });
  }

  protected onPartDown(p: Vec) {
    const part = this.g.rig.partAt(p, (rp) => rp.state === 'mounted');
    if (!part) return;
    if (this.g.rig.boltsOf(part.id).some((b) => b.inserted)) {
      part.wiggle = 0.4;
      this.g.toast('Unscrew the bolts first!');
      return;
    }
    this.g.sfx.pick();
    this.g.rig.startDrag(part, p);
    this.dragging = part;
  }

  protected onDrop(part: RigPart) {
    const a = PARTS[part.id].assembled;
    if (dist(part, a) > 80) {
      this.g.rig.sendToTray(part.id);
      this.g.sfx.clunk();
    } else {
      this.g.rig.mount(part.id);
    }
  }

  protected isComplete() {
    return MOVABLE.every((id) => this.g.rig.parts[id].state === 'tray');
  }

  protected onComplete() {
    this.g.toast('Truck taken apart!');
  }
}

export class ReassembleStage extends BenchStage {
  step = 4;
  protected nextLabel = 'See it! ▶';

  constructor(g: Game) {
    super(g);
    this.showLooseBolts = true;
    this.holdTime = 0.45;
    const rig = g.rig;
    rig.rustyBolts = false;
    for (const id of MOVABLE) rig.sendToTray(id, true);
    for (const b of rig.bolts) { b.inserted = false; b.progress = 0; }
    for (const w of [g.surfaces.wheelF, g.surfaces.wheelR]) { w.cleanTires = true; w.markDirty(); }
    g.toast('Tires scrubbed clean!');
  }

  instruction() {
    if (this.done) return 'Good as new!';
    const rig = this.g.rig;
    if (MOVABLE.some((id) => rig.parts[id].state !== 'mounted')) return 'Drag the parts back onto the truck';
    return 'Press and hold to tighten the new bolts';
  }

  protected boltActive(b: Bolt) {
    const p = this.g.rig.parts[b.part];
    return !b.inserted && p.state === 'mounted' && dist(p, { x: p.tx, y: p.ty }) < 4;
  }

  protected onBoltDone(b: Bolt) {
    b.inserted = true;
    const pos = this.g.rig.boltPos(b);
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      this.g.fx.spawn({ x: pos.x, y: pos.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, size: 2.5, color: '#fde68a', max: 0.35 });
    }
  }

  protected onPartDown(p: Vec) {
    const part = this.g.rig.partAt(p, (rp) => rp.state === 'tray');
    if (!part) return;
    this.g.sfx.pick();
    this.g.rig.startDrag(part, p);
    this.dragging = part;
  }

  protected onDrop(part: RigPart) {
    const a = PARTS[part.id].assembled;
    if (dist(part, a) < 110) {
      this.g.rig.mount(part.id);
      this.g.sfx.clunk();
    } else {
      this.g.rig.sendToTray(part.id);
    }
  }

  protected isComplete() {
    const rig = this.g.rig;
    return MOVABLE.every((id) => rig.parts[id].state === 'mounted') && rig.bolts.every((b) => b.inserted);
  }

  protected onComplete() {
    this.g.sfx.tada();
  }
}
