import * as THREE from 'three';
import type { Game, Ptr, Stage } from '../game';
import { owns } from '../save';
import { PartId, Screw, WHEEL_IDS } from '../truck';
import { dist } from '../util';

const MOVABLE: PartId[] = ['body', ...WHEEL_IDS];
export const TRUCK_VIEW = { target: new THREE.Vector3(0.3, 1.6, 0.5), w: 6.4, h: 3.9 };

export function frameTruck(g: Game, yaw = 0.45, pitch = 0.25) {
  g.world.frame(TRUCK_VIEW.w, TRUCK_VIEW.h, TRUCK_VIEW.target, { yaw, pitch });
}

function holeWorld(g: Game, s: Screw) {
  return g.truck.nodes[s.part].group.localToWorld(s.local.clone());
}

/** Nearest screw (by screen distance) that faces the camera and passes the filter. */
function pickScrew(g: Game, p: Ptr, ok: (s: Screw) => boolean): Screw | null {
  const cam = g.world.camera.position;
  let best: Screw | null = null, bestD = 46;
  for (const s of g.truck.screws) {
    if (!ok(s)) continue;
    const pos = holeWorld(g, s);
    if (g.truck.screwAxisWorld(s).dot(cam.clone().sub(pos)) <= 0) continue;
    const d = dist(p, g.screenOf(pos));
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

function wiggle(g: Game, obj: THREE.Object3D) {
  g.world.tweens.add(0.45, (k) => { obj.rotation.z = Math.sin(k * Math.PI * 6) * 0.04 * (1 - k); });
}

/** Shared press-and-hold screwdriver handling. */
abstract class ScrewStage {
  protected holding: Screw | null = null;
  private ratchetT = 0;
  constructor(protected g: Game) {}

  move(p: Ptr) {
    if (this.holding && dist(p, this.g.screenOf(holeWorld(this.g, this.holding))) > 90) this.release();
  }

  up() { this.release(); }

  protected release() {
    this.holding = null;
    this.g.truck.driveAt(null);
  }

  /** Turns the held screw; dir -1 backs it out, +1 drives it in. Returns true when finished. */
  protected turn(dt: number, dir: 1 | -1, secs: number): boolean {
    const s = this.holding!;
    const t = this.g.truck;
    if (owns('power-driver')) secs *= 0.5;
    s.progress = THREE.MathUtils.clamp(s.progress - (dir * dt) / secs, 0, 1);
    s.spin += dir * dt * 10;
    t.poseScrew(s);
    t.driveAt(s);
    this.ratchetT -= dt;
    if (this.ratchetT <= 0) { this.g.sfx.ratchet(); this.ratchetT = 0.09; }
    return dir < 0 ? s.progress >= 1 : s.progress <= 0;
  }
}

export class DisassembleStage extends ScrewStage implements Stage {
  step = 0;
  private turned = false;

  constructor(g: Game) {
    super(g);
    frameTruck(g);
    g.truck.setScrewsShiny(false);
  }

  private screwsLeft(side?: 1 | -1) {
    const t = this.g.truck;
    return t.screws.some((s) => s.state === 'in' && (side === undefined || Math.sign(t.screwAxisWorld(s).z) === side));
  }

  instruction() {
    if (this.next()) return 'All apart! Time to clean it up.';
    if (this.screwsLeft(1)) return 'Press and hold a screw to unscrew it';
    if (this.screwsLeft()) return this.turned ? 'Unscrew the screws on this side too' : 'Drag empty space to spin the truck around';
    return 'Tap a part to lift it off';
  }

  down(p: Ptr) {
    const t = this.g.truck;
    const s = pickScrew(this.g, p, (s) => s.state === 'in' && !t.nodes[s.part].removed);
    if (s) { this.holding = s; return true; }
    const hit = this.g.world.pick(p.cx, p.cy, MOVABLE.filter((id) => !t.nodes[id].removed).map((id) => t.nodes[id].group));
    if (!hit) return false;
    let id: PartId | undefined;
    for (let o: THREE.Object3D | null = hit.object; o && !id; o = o.parent) id = MOVABLE.find((m) => t.nodes[m].group === o);
    if (!id) return false;
    const node = t.nodes[id];
    if (t.screws.some((s) => s.part === id && s.state === 'in')) {
      wiggle(this.g, node.group);
      this.g.toast('Unscrew it first!');
      return true;
    }
    node.removed = true;
    this.g.sfx.pick();
    const up = node.group.position.clone().add(new THREE.Vector3(0, 2.2, -0.5));
    const side = id === 'body' ? -8 : 8;
    this.g.world.tweens.arc(node.group, up, 0.45, 0, () => {
      const away = up.clone().add(new THREE.Vector3(side, 2, -3));
      this.g.world.tweens.arc(node.group, away, 0.5, 0.5, () => { node.group.visible = false; });
    });
    if (this.next()) { this.g.sfx.tada(); this.g.toast('Truck taken apart!'); }
    return true;
  }

  update(dt: number) {
    if (Math.abs(this.g.world.goal.yaw - 0.45) > 0.8) this.turned = true;
    if (this.holding && this.turn(dt, -1, 0.9)) {
      const s = this.holding;
      this.release();
      this.g.truck.dropInDish(s);
      this.g.sfx.clink();
      setTimeout(() => this.g.sfx.clink(), 650);
    }
  }

  next() { return MOVABLE.every((id) => this.g.truck.nodes[id].removed) ? 'Next ▶' : null; }
}

export class RebuildStage extends ScrewStage implements Stage {
  step = 5;
  private ghosts = new Map<PartId, THREE.Object3D>();
  private markers = new Map<Screw, THREE.Mesh>();
  private ghostMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.25, depthWrite: false });
  private t = 0;
  private done = false;

  constructor(g: Game) {
    super(g);
    const t = g.truck;
    frameTruck(g);
    t.setScrewsShiny(true);
    t.setTrimClean(true);
    t.nodes.chassis.group.visible = true;
    t.stands.visible = true;
    t.goHome('chassis', 0.9);
    for (const id of MOVABLE) {
      const n = t.nodes[id];
      n.removed = true;
      n.group.visible = false;
      n.group.position.copy(n.home);
      n.group.quaternion.copy(n.homeQuat);
      const ghost = new THREE.Group();
      ghost.position.copy(n.home);
      for (const child of n.group.children) {
        if (t.screws.some((s) => s.mesh === child)) continue;
        const c = child.clone(true);
        c.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = this.ghostMat; o.castShadow = false; } });
        ghost.add(c);
      }
      t.root.add(ghost);
      this.ghosts.set(id, ghost);
    }
    const ringGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 24);
    for (const s of t.screws) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true }));
      m.position.copy(s.local).addScaledVector(s.axis, 0.02);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), s.axis);
      m.visible = false;
      t.nodes[s.part].group.add(m);
      this.markers.set(s, m);
    }
    g.toast('Screws cleaned and ready!');
  }

  instruction() {
    if (this.done) return 'Good as new!';
    if (this.ghosts.size) return 'Tap a glowing outline to put the part back';
    const t = this.g.truck;
    if (t.screws.some((s) => s.state !== 'in' && t.screwAxisWorld(s).z > 0)) return 'Press and hold a green ring to screw it in';
    return 'Spin the truck to finish the other side';
  }

  down(p: Ptr) {
    const t = this.g.truck;
    const s = pickScrew(this.g, p, (s) => (s.state === 'dish' || s.state === 'ready') && !t.nodes[s.part].removed);
    if (s) {
      this.holding = s;
      if (s.state === 'dish') t.fetchFromDish(s, () => {});
      return true;
    }
    const hit = this.g.world.pick(p.cx, p.cy, [...this.ghosts.values()]);
    if (!hit) return false;
    for (const [id, gh] of this.ghosts) {
      let o: THREE.Object3D | null = hit.object;
      while (o && o !== gh) o = o.parent;
      if (!o) continue;
      gh.removeFromParent();
      this.ghosts.delete(id);
      const n = t.nodes[id];
      n.group.visible = true;
      n.group.position.copy(n.home).add(new THREE.Vector3(0, 3, 0));
      this.g.sfx.pick();
      this.g.world.tweens.arc(n.group, n.home.clone(), 0.6, 0, () => { n.removed = false; this.g.sfx.clunk(); });
      return true;
    }
    return false;
  }

  update(dt: number) {
    this.t += dt;
    this.ghostMat.opacity = 0.2 + Math.sin(this.t * 4) * 0.1;
    const t = this.g.truck;
    for (const [s, m] of this.markers) {
      m.visible = s.state !== 'in' && !t.nodes[s.part].removed;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(this.t * 6) * 0.4;
    }
    if (this.holding?.state === 'ready' && this.turn(dt, 1, 0.8)) {
      this.holding.state = 'in';
      this.release();
      this.g.sfx.clink();
      if (!this.ghosts.size && t.screws.every((x) => x.state === 'in')) {
        this.done = true;
        this.g.sfx.tada();
      }
    }
  }

  next() { return this.done ? 'See it! ▶' : null; }
}
