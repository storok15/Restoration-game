import * as THREE from 'three';
import type { Game, Hint, Ptr, Stage } from '../game';
import { FIX_LIGHTS } from '../game';
import { Lamp, turnY } from '../truck';
import { dist } from '../util';

/** Where the light bar sits for repair: front of the bench, lamps toward the camera. */
const SPOT = { x: 0, z: 2.2 };
const FACE = turnY(-Math.PI / 2);

/** Its own step after painting: replace the light bar's cracked lamps before the rebuild. */
export class LampStage implements Stage {
  step: number;
  private id: string;
  private t = 0;
  private done = false;

  constructor(private g: Game) {
    const t = g.truck;
    this.step = g.stepIndex(FIX_LIGHTS);
    this.id = t.spec.lamps!.piece;
    for (const pc of Object.values(t.pieces)) pc.group.visible = false;
    t.turntable.visible = false;
    t.toBench(this.id);
    t.pieces[this.id].group.visible = true;
    t.moveTo(this.id, t.restPose(this.id, SPOT.x, SPOT.z, FACE), 0);
    g.world.frame(1.2, 0.5, new THREE.Vector3(SPOT.x, 0.12, SPOT.z), { yaw: 0, pitch: 0.3 });
    g.world.snap();
    const n = t.brokenLamps().length;
    g.toast(`${n} lamps are cracked. Time to fix the light bar!`, 2.6);
  }

  instruction() {
    if (this.done) return 'Light bar fixed! Bright as new.';
    const n = this.g.truck.brokenLamps().length;
    return n === 1 ? 'Tap the last broken lamp to put in a new one' : `Tap the ${n} broken lamps to put in new ones`;
  }

  /** The broken lamp nearest the press, by screen distance. */
  private lampAt(p: Ptr): Lamp | null {
    let best: Lamp | null = null, bestD = 60;
    for (const l of this.g.truck.brokenLamps()) {
      const d = dist(p, this.g.screenOf(l.mesh.getWorldPosition(new THREE.Vector3())));
      if (d < bestD) { bestD = d; best = l; }
    }
    return best;
  }

  down(p: Ptr) {
    const lamp = this.lampAt(p);
    if (!lamp) return false;
    const t = this.g.truck;
    t.fixLamp(lamp);
    this.g.sfx.clink();
    this.g.sfx.pick();
    const left = t.brokenLamps().length;
    this.g.toast(left ? `New lamp in! ${left} to go.` : 'Light bar fixed!');
    if (!left) { this.done = true; this.g.sfx.tada(); }
    return true;
  }

  move() {}
  up() {}

  update(dt: number) {
    this.t += dt;
    // A faint red flicker, like a dead bulb.
    this.g.truck.glowBroken(0.12 + Math.sin(this.t * 5) * 0.08);
  }

  /** Pulsing red circle round each broken lamp. */
  hud(ctx: CanvasRenderingContext2D) {
    const r = 34 + Math.sin(this.t * 5) * 4;
    ctx.save();
    for (const l of this.g.truck.brokenLamps()) {
      const s = this.g.screenOf(l.mesh.getWorldPosition(new THREE.Vector3()));
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  hint(): Hint | null {
    const lamp = this.g.truck.brokenLamps()[0];
    if (!lamp) return { text: 'All fixed! Tap Next.' };
    return { text: 'Tap this broken lamp to put in a new one', at: lamp.mesh.getWorldPosition(new THREE.Vector3()) };
  }

  next() { return this.done ? 'Next ▶' : null; }

  finish() {
    const t = this.g.truck;
    t.glowBroken(0);
    t.moveTo(this.id, t.benchPose(this.id), 0);
  }
}
