import * as THREE from 'three';
import type { Game, Hint, Ptr, Stage } from '../game';
import { owns } from '../save';
import { BUMPER_IDS, GLASS_IDS, GlassId, PART_NAMES, PieceId, Screw, WHEEL_IDS, WheelId } from '../truck';
import { dist } from '../util';

const MOVABLE: PieceId[] = [...GLASS_IDS, ...BUMPER_IDS, 'body', ...WHEEL_IDS];
const isGlass = (id: PieceId): id is GlassId => (GLASS_IDS as PieceId[]).includes(id);
export const TRUCK_VIEW = { target: new THREE.Vector3(0.3, 1.6, 0.5), w: 6.4, h: 3.9 };

export function frameTruck(g: Game, yaw = 0.45, pitch = 0.25) {
  g.world.frame(TRUCK_VIEW.w, TRUCK_VIEW.h, TRUCK_VIEW.target, { yaw, pitch });
}

/** Wider view that takes in the parts laid out on the bench. */
const BENCH_VIEW = { target: new THREE.Vector3(-0.2, 1.3, 0.7), w: 10, h: 5.2 };
function frameBench(g: Game) {
  g.world.frame(BENCH_VIEW.w, BENCH_VIEW.h, BENCH_VIEW.target);
}

const isWheel = (id: PieceId): id is WheelId => (WHEEL_IDS as PieceId[]).includes(id);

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

/** True if the screw's head faces the camera. */
function facing(g: Game, s: Screw) {
  return g.truck.screwAxisWorld(s).dot(g.world.camera.position.clone().sub(holeWorld(g, s))) > 0;
}

/** Which of the given pieces is under the pointer. Glass wins over the body it sits in. */
function pickPiece(g: Game, p: Ptr, ids: PieceId[], groupOf: (id: PieceId) => THREE.Object3D): PieceId | null {
  const hits = g.world.pickAll(p.cx, p.cy, ids.map(groupOf));
  const idOf = (o: THREE.Object3D | null) => {
    for (; o; o = o.parent) { const id = ids.find((m) => groupOf(m) === o); if (id) return id; }
    return null;
  };
  if (!hits.length) return null;
  const first = idOf(hits[0].object);
  const glass = hits.find((h) => { const id = idOf(h.object); return id && isGlass(id); });
  if (glass && glass.distance - hits[0].distance < 0.15) return idOf(glass.object);
  return first;
}

/** World position of a piece's middle when it is at home. */
function homeCenter(g: Game, id: PieceId) {
  const n = g.truck.pieces[id];
  return n.home.clone().add(n.center.clone().applyQuaternion(n.homeQuat));
}

/** Point at a screw, spinning the truck round first if it is on the far side. */
function screwHint(g: Game, list: Screw[], text: string): Hint | null {
  if (!list.length) return null;
  const s = list.find((x) => facing(g, x)) ?? list[0];
  const at = holeWorld(g, s);
  if (!facing(g, s)) g.world.faceToward(at.clone().addScaledVector(g.truck.screwAxisWorld(s), 3));
  return { text, at };
}

/** Point at a piece, spinning the truck round first if the spot is hidden. */
function pieceHint(g: Game, id: PieceId, text: string): Hint {
  const at = homeCenter(g, id);
  if (!g.world.canSee(at, [g.truck.root], 0.25)) g.world.faceToward(at);
  return { text, at };
}

function wiggle(g: Game, obj: THREE.Object3D) {
  const base = obj.quaternion.clone();
  const z = new THREE.Vector3(0, 0, 1);
  g.world.tweens.add(0.45, (k) => {
    obj.quaternion.copy(base).multiply(new THREE.Quaternion().setFromAxisAngle(z, Math.sin(k * Math.PI * 6) * 0.04 * (1 - k)));
  });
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
  private wide = false;
  private stack: WheelId[] = [];

  constructor(g: Game) {
    super(g);
    frameTruck(g);
    g.truck.setScrewsShiny(false);
  }

  private screwsLeft(visibleOnly: boolean) {
    const t = this.g.truck;
    return t.screws.some((s) => s.state === 'in' && !t.pieces[s.part].removed && (!visibleOnly || facing(this.g, s)));
  }

  instruction() {
    const t = this.g.truck;
    if (this.next()) return 'All apart! Time to clean it up.';
    if (this.screwsLeft(true)) return 'Press and hold a screw to unscrew it';
    if (GLASS_IDS.some((id) => !t.pieces[id].removed)) return 'Tap the windshield and windows to pop them out';
    if (this.screwsLeft(false)) return this.turned ? 'Spin the truck to find the other screws' : 'Drag empty space to spin the truck around';
    return 'Tap a part to lift it off';
  }

  down(p: Ptr) {
    const t = this.g.truck;
    const s = pickScrew(this.g, p, (s) => s.state === 'in' && !t.nodes[s.part].removed);
    if (s) { this.holding = s; return true; }
    const id = pickPiece(this.g, p, MOVABLE.filter((id) => !t.pieces[id].removed), (id) => t.pieces[id].group);
    if (!id) return false;
    const node = t.pieces[id];
    if (t.screws.some((s) => s.part === id && s.state === 'in')) {
      wiggle(this.g, node.group);
      this.g.toast('Unscrew it first!');
      return true;
    }
    if (id === 'body' && GLASS_IDS.some((g) => !t.pieces[g].removed)) {
      wiggle(this.g, node.group);
      this.g.toast('Pop the glass out first!');
      return true;
    }
    node.removed = true;
    this.g.sfx.pick();
    if (isGlass(id)) this.g.sfx.clink();
    // Lay it on the bench; wheels go on a stack.
    const slot = isWheel(id) ? this.stack.push(id) - 1 : 0;
    t.moveTo(id, t.benchPose(id, slot), 0.85, 1.8, () => this.g.sfx.clunk());
    if (!this.wide) { this.wide = true; frameBench(this.g); }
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

  hint(): Hint | null {
    const t = this.g.truck;
    const screws = t.screws.filter((s) => s.state === 'in' && !t.pieces[s.part].removed);
    const sh = screwHint(this.g, screws, 'Press and hold this screw until it comes out');
    if (sh) return sh;
    const glass = GLASS_IDS.filter((id) => !t.pieces[id].removed);
    if (glass.length) {
      const id = glass.find((g) => this.g.world.canSee(homeCenter(this.g, g), [t.root], 0.25)) ?? glass[0];
      return pieceHint(this.g, id, `Tap the ${PART_NAMES[id]} to pop it out`);
    }
    const id = MOVABLE.find((m) => !t.pieces[m].removed);
    if (!id) return { text: 'All apart! Tap Next.' };
    return pieceHint(this.g, id, `Tap the ${PART_NAMES[id]} to lift it off`);
  }

  next() { return MOVABLE.every((id) => this.g.truck.pieces[id].removed) ? 'Next ▶' : null; }
}

export class RebuildStage extends ScrewStage implements Stage {
  step = 5;
  private ghosts = new Map<PieceId, THREE.Object3D>();
  private markers = new Map<Screw, THREE.Mesh>();
  private ghostMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.25, depthWrite: false });
  private t = 0;
  private done = false;
  private stack: WheelId[] = [...WHEEL_IDS];

  constructor(g: Game) {
    super(g);
    const t = g.truck;
    frameTruck(g);
    frameBench(g);
    t.setScrewsShiny(true);
    t.setTrimClean(true);
    t.nodes.chassis.group.visible = true;
    t.stands.visible = true;
    t.goHome('chassis', 0.9);
    for (const id of MOVABLE) {
      const n = t.pieces[id];
      n.removed = true;
      n.group.visible = true;
      // Waiting on the bench where it was left.
      t.moveTo(id, t.benchPose(id, isWheel(id) ? this.stack.indexOf(id) : 0), 0);
      const ghost = new THREE.Group();
      ghost.position.copy(n.home);
      ghost.quaternion.copy(n.homeQuat);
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
    if (t.screws.some((s) => s.state !== 'in' && !t.pieces[s.part].removed && facing(this.g, s))) return 'Press and hold a green ring to screw it in';
    return 'Spin the truck to finish the other side';
  }

  down(p: Ptr) {
    const t = this.g.truck;
    // Tap the glowing outline on the truck, or the part itself on the bench.
    const ids = [...this.ghosts.keys()];
    const id = pickPiece(this.g, p, ids, (id) => this.ghosts.get(id)!)
      ?? pickPiece(this.g, p, ids, (id) => t.pieces[id].group);
    if (id) {
      if (isGlass(id) && t.pieces.body.removed) {
        wiggle(this.g, t.pieces[id].group);
        this.g.toast('Put the body on first!');
        return true;
      }
      const gh = this.ghosts.get(id)!;
      gh.removeFromParent();
      this.ghosts.delete(id);
      const n = t.pieces[id];
      this.g.sfx.pick();
      t.moveTo(id, { pos: n.home.clone(), quat: n.homeQuat.clone() }, 0.75, 1.8, () => { n.removed = false; this.g.sfx.clunk(); });
      if (isWheel(id)) {
        // Wheels above it on the stack drop down.
        this.stack = this.stack.filter((w) => w !== id);
        this.stack.forEach((w, i) => t.moveTo(w, t.benchPose(w, i), 0.3, 0));
      }
      return true;
    }
    const s = pickScrew(this.g, p, (s) => (s.state === 'dish' || s.state === 'ready') && !t.nodes[s.part].removed);
    if (s) {
      this.holding = s;
      if (s.state === 'dish') t.fetchFromDish(s, () => {});
      return true;
    }
    return false;
  }

  update(dt: number) {
    this.t += dt;
    this.ghostMat.opacity = 0.2 + Math.sin(this.t * 4) * 0.1;
    const t = this.g.truck;
    // Glass goes back in once the body is on.
    for (const [id, gh] of this.ghosts) if (isGlass(id)) gh.visible = !t.pieces.body.removed;
    for (const [s, m] of this.markers) {
      m.visible = s.state !== 'in' && !t.nodes[s.part].removed;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(this.t * 6) * 0.4;
    }
    if (this.holding?.state === 'ready' && this.turn(dt, 1, 0.8)) {
      this.holding.state = 'in';
      this.release();
      this.g.sfx.clink();
    }
    // Checked every frame so it works whatever goes back last (a screw, a part or the glass).
    if (!this.done && !this.ghosts.size && t.screws.every((x) => x.state === 'in') && MOVABLE.every((id) => !t.pieces[id].removed)) {
      this.done = true;
      this.g.sfx.tada();
      this.g.toast('Truck rebuilt!');
    }
  }

  hint(): Hint | null {
    if (this.done) return { text: 'All done! Tap See it.' };
    const t = this.g.truck;
    const ghosts = [...this.ghosts.keys()].filter((id) => this.ghosts.get(id)!.visible);
    const id = ghosts.find((g) => !isGlass(g)) ?? ghosts[0];
    if (id) return pieceHint(this.g, id, `Tap the glowing ${PART_NAMES[id]} outline to put it back`);
    const screws = t.screws.filter((s) => s.state !== 'in' && !t.pieces[s.part].removed);
    return screwHint(this.g, screws, 'Press and hold the green ring to drive the screw in')
      ?? { text: 'Wait for the last part to land, then finish the screws' };
  }

  next() { return this.done ? 'See it! ▶' : null; }
}
