import * as THREE from 'three';
import type { Game, Hint, Ptr, Stage } from '../game';
import { tireLever } from '../three/models';
import { flat } from '../truck';

const GRID: [number, number][] = [[-1.15, 3.45], [1.15, 3.45], [-1.15, 1.15], [1.15, 1.15]];
const Z = 1;

// Taking the tires off: wheels come one at a time from the pile left by the take-apart,
// and end up in two new piles on the bench, tires and rims.
/** Where a wheel stands up to have its tire pried off. */
const WORK = new THREE.Vector3(0.9, 0, 1.2);
const TIRE_PILE = { x: -1.4, z: 1.3 };
const RIM_PILE = { x: 3.7, z: 1.0 };
const LIE_FLAT = flat([0, 0, 1]);

/** Pry the tires off the rims with a tire lever (or push them back on when rebuilding). */
export class TireStage implements Stage {
  step: number;
  private holding: string | null = null;
  private progress: Record<string, number> = {};
  private lever = tireLever();
  private tickT = 0;
  /** Tires off: wheels still on the pile (bottom first), the one on the stand, and the two new piles. */
  private pile: string[] = [];
  private active: string | null = null;
  private tires: string[] = [];
  private rims: string[] = [];
  private busy = false;
  /** Heights of the tire and rim piles so far (wheels can differ in size). */
  private tireTop = 0;
  private rimTop = 0;

  constructor(private g: Game, private mode: 'off' | 'on') {
    this.step = g.stepIndex(mode === 'off' ? 'Tires' : 'Rebuild');
    const t = g.truck;
    this.lever.visible = false;
    this.lever.scale.setScalar(1.5);
    g.world.scene.add(this.lever);
    for (const pc of Object.values(t.pieces)) pc.group.visible = false;
    t.turntable.visible = false;
    if (mode === 'off') { this.setupPile(); return; }
    g.world.frame(4.8, 4.7, new THREE.Vector3(0, 2.3, Z), { yaw: 0, pitch: 0.12 });
    t.wheelIds.forEach((id, i) => {
      this.progress[id] = 0;
      const n = t.nodes[id];
      n.group.visible = true;
      n.group.rotation.set(0, 0, 0);
      const [x, y] = GRID[i];
      t.placeCenter(id, new THREE.Vector3(x, y, Z), 0.7 + i * 0.12, 0);
      const w = t.wheels[id];
      w.tire.position.set(0, 0, 0);
      w.tire.rotation.set(0, 0, 0);
      w.tire.visible = false;
      w.tireOn = false;
    });
    t.setTrimClean(true);
    g.toast('Tires washed and shiny!');
  }

  /** The wheels lie stacked on the bench where the take-apart left them. */
  private setupPile() {
    const t = this.g.truck;
    this.pile = [...t.wheelIds];
    this.pile.forEach((id) => {
      this.progress[id] = 0;
      t.toBench(id);
      const n = t.nodes[id];
      n.group.visible = true;
      t.wheels[id].tire.visible = true;
      t.moveTo(id, t.stackPose(this.pile, id), 0);
    });
    this.g.world.frame(7.6, 3.2, new THREE.Vector3(1, 0.7, 0.2), { yaw: 0, pitch: 0.72 });
  }

  /** Pose that lays a tire flat on top of the tire pile. */
  private tirePose(tire: THREE.Object3D) {
    const keepP = tire.position.clone(), keepQ = tire.quaternion.clone();
    tire.position.set(0, 0, 0);
    tire.quaternion.copy(LIE_FLAT);
    tire.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(tire);
    tire.position.copy(keepP);
    tire.quaternion.copy(keepQ);
    tire.updateMatrixWorld(true);
    const c = box.getCenter(new THREE.Vector3()), h = box.max.y - box.min.y;
    const pos = new THREE.Vector3(TIRE_PILE.x - c.x, this.tireTop - box.min.y, TIRE_PILE.z - c.z);
    this.tireTop += h;
    return { pos, quat: LIE_FLAT.clone() };
  }

  /** Take the top wheel off the pile and stand it up in front of you. */
  private fetchTop() {
    const t = this.g.truck;
    const id = this.pile.pop()!;
    this.active = id;
    this.busy = true;
    this.g.sfx.pick();
    const n = t.nodes[id];
    const q = new THREE.Quaternion();
    const to = WORK.clone().setY(0.03 + this.wheelRadius(id)).sub(n.center.clone().applyQuaternion(q));
    t.moveTo(id, { pos: to, quat: q }, 0.7, 1.0, () => { this.busy = false; this.g.sfx.clunk(); });
  }

  /** Half the wheel's height standing up (tire on). */
  private wheelRadius(id: string) {
    const g = this.g.truck.nodes[id].group;
    const keepQ = g.quaternion.clone();
    g.quaternion.identity();
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    g.quaternion.copy(keepQ);
    g.updateMatrixWorld(true);
    return (box.max.y - box.min.y) / 2;
  }

  /** Tire is off: it goes on the tire pile and the rim on the rim pile. */
  private separate(id: string) {
    const t = this.g.truck;
    const w = t.wheels[id];
    t.bench.attach(w.tire);
    const tp = this.tirePose(w.tire);
    this.tires.push(id);
    const fromQ = w.tire.quaternion.clone();
    this.g.world.tweens.arc(w.tire, tp.pos, 0.7, 1.0, () => this.g.sfx.clunk());
    this.g.world.tweens.add(0.7, (k) => w.tire.quaternion.slerpQuaternions(fromQ, tp.quat, k));
    const rp = t.restPose(id, RIM_PILE.x, RIM_PILE.z, LIE_FLAT);
    rp.pos.y += this.rimTop;
    this.rimTop += rp.h;
    this.rims.push(id);
    this.busy = true;
    setTimeout(() => {
      t.moveTo(id, rp, 0.7, 1.0, () => { this.busy = false; this.g.sfx.clunk(); if (this.next()) this.g.sfx.tada(); });
    }, 250);
    this.active = null;
  }

  private remaining() {
    return this.g.truck.wheelIds.filter((id) => this.g.truck.wheels[id].tireOn !== (this.mode === 'on'));
  }

  instruction() {
    if (this.mode === 'off' && !this.next()) {
      if (this.active) return 'Press and hold the tire to pry it off the rim';
      return this.busy ? 'Tire off! Rim on one pile, tire on the other' : 'Tap the wheel pile to grab the next wheel';
    }
    if (this.next()) return this.mode === 'off' ? 'Tires off! Now strip the paint.' : `Tires on! Put the ${this.g.truck.spec.noun ?? 'truck'} together.`;
    return this.mode === 'off' ? 'Press and hold a tire to pry it off the rim' : 'Press and hold a wheel to push its tire back on';
  }

  down(p: Ptr) {
    const t = this.g.truck;
    if (this.mode === 'off') {
      if (this.busy) return false;
      const ids = this.active ? [this.active] : this.pile;
      const hit = this.g.world.pick(p.cx, p.cy, ids.map((id) => t.nodes[id].group));
      if (!hit) return false;
      if (this.active) this.holding = this.active; else this.fetchTop();
      return true;
    }
    const ids = this.remaining();
    const hit = this.g.world.pick(p.cx, p.cy, ids.map((id) => t.nodes[id].group));
    if (!hit) return false;
    for (const id of ids) {
      let o: THREE.Object3D | null = hit.object;
      while (o && o !== t.nodes[id].group) o = o.parent;
      if (o) { this.holding = id; return true; }
    }
    return false;
  }

  move() {}

  up() {
    this.holding = null;
    this.lever.visible = false;
  }

  update(dt: number) {
    const id = this.holding;
    if (!id) return;
    const t = this.g.truck;
    const w = t.wheels[id];
    const k = (this.progress[id] = Math.min(1, this.progress[id] + dt / 1.1));
    // Lever hooked under the bead at the top of the tire, swinging forward.
    const c = t.nodes[id].group.position;
    this.lever.visible = true;
    const k1 = t.wheelK(id);
    this.lever.position.set(c.x, c.y + 0.58 * k1, c.z + 0.36 * k1);
    this.lever.rotation.set(this.mode === 'off' ? 0.2 + k * 1.3 : 1.5 - k * 1.3, 0, 0);
    w.tire.visible = true;
    const out = this.mode === 'off' ? k : 1 - k;
    w.tire.position.set(0, out * 0.08 * k1, out * 0.45 * k1);
    w.tire.rotation.x = -out * 0.35;
    this.tickT -= dt;
    if (this.tickT <= 0) { this.g.sfx.ratchet(); this.tickT = 0.14; }
    if (k >= 1) {
      this.holding = null;
      this.lever.visible = false;
      this.g.sfx.clunk();
      if (this.mode === 'off') {
        w.tireOn = false;
        this.separate(id);
        return;
      } else {
        w.tireOn = true;
        w.tire.position.set(0, 0, 0);
        w.tire.rotation.set(0, 0, 0);
      }
      if (this.next()) this.g.sfx.tada();
    }
  }

  hint(): Hint | null {
    if (this.mode === 'off' && !this.next()) {
      const t = this.g.truck;
      if (this.busy) return { text: 'Wait a moment for the parts to land' };
      const id = this.active ?? this.pile[this.pile.length - 1];
      const n = t.nodes[id];
      const at = n.group.localToWorld(n.center.clone());
      return { text: this.active ? 'Press and hold this tire until it pops off' : 'Tap the top wheel to bring it over', at };
    }
    const id = this.remaining()[0];
    if (!id) return { text: 'Tap Next to carry on' };
    const n = this.g.truck.nodes[id];
    const at = n.group.localToWorld(n.center.clone());
    return { text: this.mode === 'off' ? 'Press and hold this tire until it pops off' : 'Press and hold this wheel until the tire is on', at };
  }

  next() { return this.remaining().length === 0 && !this.busy ? 'Next ▶' : null; }

  finish() {
    this.lever.removeFromParent();
    if (this.mode !== 'off') return;
    // Tires go back inside their wheels (hidden) until they are pushed back on.
    const t = this.g.truck;
    for (const id of t.wheelIds) {
      const w = t.wheels[id];
      t.nodes[id].group.add(w.tire);
      w.tire.position.set(0, 0, 0);
      w.tire.rotation.set(0, 0, 0);
      w.tire.visible = false;
    }
  }
}
