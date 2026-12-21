import * as THREE from 'three';
import type { Game, Hint, Ptr, Stage } from '../game';
import { tireLever } from '../three/models';

const GRID: [number, number][] = [[-1.15, 3.45], [1.15, 3.45], [-1.15, 1.15], [1.15, 1.15]];
const Z = 1;

/** Pry the tires off the rims with a tire lever (or push them back on when rebuilding). */
export class TireStage implements Stage {
  step: number;
  private holding: string | null = null;
  private progress: Record<string, number> = {};
  private lever = tireLever();
  private tickT = 0;

  constructor(private g: Game, private mode: 'off' | 'on') {
    this.step = g.stepIndex(mode === 'off' ? 'Tires' : 'Rebuild');
    const t = g.truck;
    g.world.frame(4.8, 4.7, new THREE.Vector3(0, 2.3, Z), { yaw: 0, pitch: 0.12 });
    for (const pc of Object.values(t.pieces)) pc.group.visible = false;
    t.turntable.visible = false;
    t.wheelIds.forEach((id, i) => {
      this.progress[id] = 0;
      const n = t.nodes[id];
      n.group.visible = true;
      n.group.rotation.set(0, 0, 0);
      const [x, y] = GRID[i];
      if (mode === 'off') n.group.position.set(x, y + 6, Z);
      t.placeCenter(id, new THREE.Vector3(x, y, Z), 0.7 + i * 0.12, 0);
      const w = t.wheels[id];
      w.tire.position.set(0, 0, 0);
      w.tire.rotation.set(0, 0, 0);
      w.tire.visible = mode === 'off';
      w.tireOn = mode === 'off';
    });
    if (mode === 'on') {
      t.setTrimClean(true);
      g.toast('Tires washed and shiny!');
    }
    this.lever.visible = false;
    this.lever.scale.setScalar(1.5);
    g.world.scene.add(this.lever);
  }

  private remaining() {
    return this.g.truck.wheelIds.filter((id) => this.g.truck.wheels[id].tireOn !== (this.mode === 'on'));
  }

  instruction() {
    if (this.next()) return this.mode === 'off' ? 'Tires off! Now strip the paint.' : 'Tires on! Put the truck together.';
    return this.mode === 'off' ? 'Press and hold a tire to pry it off the rim' : 'Press and hold a wheel to push its tire back on';
  }

  down(p: Ptr) {
    const t = this.g.truck;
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
    const k1 = t.spec.wheelK;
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
        this.g.world.tweens.arc(w.tire, new THREE.Vector3(c.x > 0 ? 6 : -6, -4, 2), 0.7, 1.2, () => { w.tire.visible = false; });
      } else {
        w.tireOn = true;
        w.tire.position.set(0, 0, 0);
        w.tire.rotation.set(0, 0, 0);
      }
      if (this.next()) this.g.sfx.tada();
    }
  }

  hint(): Hint | null {
    const id = this.remaining()[0];
    if (!id) return { text: 'Tap Next to carry on' };
    const n = this.g.truck.nodes[id];
    const at = n.group.localToWorld(n.center.clone());
    return { text: this.mode === 'off' ? 'Press and hold this tire until it pops off' : 'Press and hold this wheel until the tire is on', at };
  }

  next() { return this.remaining().length === 0 ? 'Next ▶' : null; }

  finish() { this.lever.removeFromParent(); }
}
