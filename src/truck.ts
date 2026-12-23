// The 3D toy truck, loaded from the Blender model (blender/build_truck.py). Scrubbable parts get a
// live Surface3D texture; trim, glass, lights and tires keep their own materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Surface3D } from './surface3d';
import { dish, screwdriver, screwMats } from './three/models';
import { Wiring, WiringSpec } from './three/wiring';
import { World } from './three/world';
import { damp } from './util';

/** Saved surface layers of a restored truck, by part id. */
/** Per scrubbable mesh: paint color, layer amounts, and (if any paint is metallic) the metal-flake amount, as PNGs. */
export type RestoredTruck = Record<string, string[]>;

export type V3 = [number, number, number];

/** One thing that comes off the truck (or the frame, which stays put). */
export interface PieceSpec {
  id: string;
  /** Name used in hints ("Tap the tailgate..."). */
  name: string;
  /** Empty in the GLB that holds the piece. */
  group: string;
  /** metal: stripped, blasted and painted; glass and trim just get cleaned. */
  kind: 'metal' | 'glass' | 'trim';
  /** Metal pieces: the scrubbable mesh and its texture size. */
  scrub?: string;
  tex?: number;
  oldPaint?: boolean;
  wheel?: boolean;
  /** Wheels of their own size (the tractor's): scale, hub face and axle end, instead of the truck's. */
  wheelK?: number;
  hubFace?: number;
  axleEnd?: number;
  /** The frame stays on the truck. */
  frame?: boolean;
  /** Mounted on this piece (or these): it must come off first and go back after it. */
  on?: string | string[];
  /** Where it lies on the bench: spot (x, z) and how it is turned. */
  bench: { x: number; z: number; q: THREE.Quaternion };
  /** Turn in the booth so its best face starts toward the player. */
  boothYaw?: number;
}

export interface ScrewSpec {
  part: string;
  /** Head position and outward axis in the part's own space. */
  local: V3;
  axis: V3;
  /** Matching hole in what it screws into (that piece's space). */
  mate?: { part: string; at: V3 };
}

/** Everything that differs between the levels' trucks. */
export interface TruckSpec {
  glb: string;
  oldPaint: string;
  pieces: PieceSpec[];
  screws: ScrewSpec[];
  /** Trucks with wheels. Wheel hub screws: hub face (local z) and axle end (|z| on the frame). */
  hub?: { face: number; axleEnd: number };
  wheelK?: number;
  /** Paint stripping: these parts, one at a time (turned by rot to start), held at about this height. */
  strip: { layout: { id: string; rot?: number }[]; height: number };
  /** Instruction while mounted pieces are still on. */
  popText: string;
  /** Camera fit for toys that are not truck-shaped: width in view on its own, and with parts on the bench. */
  view?: { w: number; h: number; y: number; benchW: number };
  /** What the player calls it in messages (default "truck"). */
  noun?: string;
  /** Light bar with lamps lamp_0.. on the given piece; these start broken. */
  lamps?: { piece: string; broken: number[] };
  /** A steam engine: after the rebuild it gets oiled and driven round a loop of track. */
  engine?: {
    /** Driving wheels that turn and the rods their crank pins carry. */
    wheels: string[];
    rods: string[];
    /** Wheel radius and how far the pin is from the wheel's center. */
    radius: number;
    pin: number;
    /** Top of the smokestack. */
    stack: V3;
    /** Where it needs oil, and the way each spot faces. */
    oil: { name: string; at: V3; axis: V3 }[];
  };
  /** Circuit board whose snapped LED wires get replaced. */
  wiring?: WiringSpec;
}

export const up = new THREE.Vector3(0, 1, 0);
export const flat = (n: V3) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...n).normalize(), up);
export const turnY = (a: number) => new THREE.Quaternion().setFromAxisAngle(up, a);

/** Anything that can be taken off and put back. */
export interface Piece {
  id: string;
  spec: PieceSpec;
  /** Positioned object holding the part (and its trim or tire). */
  group: THREE.Object3D;
  home: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  /** Offset from the group origin to the part's visual center. */
  center: THREE.Vector3;
  removed: boolean;
}

/** A metal part with a live rust/paint surface. */
export interface Node extends Piece {
  surf: Surface3D;
  mat: THREE.MeshPhysicalMaterial;
  /** The scrubbable mesh. */
  mesh: THREE.Mesh;
}

export interface Wheel { id: string; tire: THREE.Object3D; tireOn: boolean }

export interface Lamp { mesh: THREE.Mesh; broken: boolean }

export type ScrewState = 'in' | 'dish' | 'flying' | 'ready';

export interface Screw {
  mesh: THREE.Object3D;
  part: string;
  local: THREE.Vector3;
  axis: THREE.Vector3;
  state: ScrewState;
  progress: number;
  spin: number;
  dishSpot: THREE.Vector3;
  /** The piece it screws into: that piece can't come off while the screw is in. */
  mate?: string;
}

export const DISH_POS = new THREE.Vector3(2.65, 0, 2.55);
const BACK_OUT = 0.24;

/** How far the truck can be tipped: toward the camera to see underneath (+), or to see the roof (-). */
export const TILT_MAX = 1.85;
const TILT_MIN = -0.45;
/** Tilt that shows the underside well. */
export const TILT_UNDER = 1.6;
/** Top of the turntable: the turned truck is lifted so nothing goes below it. */
const TURNTABLE_TOP = 0.03;

const turntableMat = new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.45, metalness: 0.7 });
const turntableRingMat = new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.3, metalness: 0.9 });
const brokenLampMat = new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 0.85, metalness: 0.1 });
const holeMat = new THREE.MeshStandardMaterial({ color: '#050505', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const holeRimMat = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.7, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
const holeGeo = new THREE.CircleGeometry(0.036, 20);
const holeRimGeo = new THREE.RingGeometry(0.036, 0.052, 20);

/** Threaded hole left in the part; the screw head hides it while the screw is in. */
function screwHole(local: THREE.Vector3, axis: THREE.Vector3) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(holeGeo, holeMat), new THREE.Mesh(holeRimGeo, holeRimMat));
  g.position.copy(local).addScaledVector(axis, 0.004);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  g.name = 'screw_hole';
  return g;
}

function decodeDataUrl(url: string): ArrayBuffer {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** A freshly painted part: the texture's own metal and roughness, under a glossy clear coat. */
export function paintedFinish(mat: THREE.MeshPhysicalMaterial) {
  mat.metalness = 1;
  mat.roughness = 0.6;
  mat.clearcoat = 1;
}

export class Truck {
  nodes: Record<string, Node> = {};
  pieces: Record<string, Piece> = {};
  wheels: Record<string, Wheel> = {};
  screws: Screw[] = [];
  lamps: Lamp[] = [];
  /** The circuit board's LEDs and wires, on toys that have one. */
  readonly wiring: Wiring | null = null;
  /** Every piece that comes off (all but the frame). */
  readonly movable: string[];
  readonly wheelIds: string[];
  readonly frameId: string;
  /** The assembled truck. It turns on the turntable about `pivot` (see spin). */
  readonly root = new THREE.Group();
  /** Parts lying on the bench (they stay put when the truck turns). */
  readonly bench = new THREE.Group();
  /** Where the player wants the truck turned: yaw spins it, tilt tips it toward the camera. */
  readonly turnGoal = { yaw: 0, tilt: 0 };
  private turnNow = { yaw: 0, tilt: 0 };
  private pivot = new THREE.Vector3();
  /** Corners of every mesh's bounding box (truck frame), by piece, to keep the turned truck above the bench. */
  private hull: { id: string; p: THREE.Vector3 }[] = [];
  readonly driver = screwdriver();
  /** Turntable on the bench that the truck sits on; it only spins. */
  readonly turntable = new THREE.Group();
  private trim: { mat: THREE.MeshStandardMaterial; color: THREE.Color; rough: number }[] = [];
  private screwTemplate!: THREE.Object3D;
  private dish!: THREE.Object3D;
  private lampMat: THREE.Material | null = null;

  static async load(world: World, spec: TruckSpec, seed: number): Promise<Truck> {
    const gltf = await new GLTFLoader().parseAsync(decodeDataUrl(spec.glb), '');
    return new Truck(world, spec, gltf.scene, seed);
  }

  private constructor(readonly world: World, readonly spec: TruckSpec, scene: THREE.Object3D, seed: number) {
    world.scene.add(this.root, this.bench);
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    spec.pieces.forEach((ps, i) => {
      if (ps.kind === 'metal') { this.makeNode(ps, scene, seed + i * 7919); return; }
      const group = scene.getObjectByName(ps.group)!;
      this.root.add(group);
      const center = group.worldToLocal(new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3()));
      this.pieces[ps.id] = { id: ps.id, spec: ps, group, center, removed: false, home: group.position.clone(), homeQuat: group.quaternion.clone() };
    });
    this.movable = spec.pieces.filter((p) => !p.frame).map((p) => p.id);
    this.wheelIds = spec.pieces.filter((p) => p.wheel).map((p) => p.id);
    this.frameId = spec.pieces.find((p) => p.frame)!.id;
    for (const id of this.wheelIds) {
      const tire = this.pieces[id].group.getObjectByName('tire_' + this.pieces[id].spec.group.slice(-2))!;
      this.wheels[id] = { id, tire, tireOn: true };
    }
    // Trim materials start grimy and get cleaned during the rebuild.
    const seen = new Set<THREE.Material>();
    for (const n of Object.values(this.pieces)) {
      n.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || o === (n as Node).mesh) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
          seen.add(m);
          this.trim.push({ mat: m, color: m.color.clone(), rough: m.roughness });
        }
      });
    }
    this.setTrimClean(false);
    // Light bar lamps: some start cracked and dark, to be replaced before it goes back on.
    if (spec.lamps) {
      const g = this.pieces[spec.lamps.piece].group;
      for (let i = 0; ; i++) {
        const mesh = g.getObjectByName('lamp_' + i) as THREE.Mesh | undefined;
        if (!mesh) break;
        this.lampMat ??= mesh.material as THREE.Material;
        // Centre the lamp on its own origin so it can pop in place when replaced.
        mesh.geometry.computeBoundingBox();
        const c = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
        mesh.geometry.translate(-c.x, -c.y, -c.z);
        mesh.position.add(c);
        const broken = spec.lamps.broken.includes(i);
        if (broken) mesh.material = brokenLampMat;
        this.lamps.push({ mesh, broken });
      }
    }

    if (spec.wiring) {
      const eyes = spec.wiring.eyes;
      this.wiring = new Wiring(spec.wiring, this.pieces[spec.wiring.piece].group, eyes ? this.pieces[eyes.piece].group : null, seed);
    }

    this.screwTemplate = scene.getObjectByName('Screw')!;
    this.screwTemplate.removeFromParent();

    const d = dish();
    d.position.copy(DISH_POS);
    world.scene.add(d);
    this.dish = d;
    // The truck sits on its wheels (or feet) on a turntable, so it is clear the truck spins on the bench.
    this.pivot = new THREE.Box3().setFromObject(this.root).getCenter(new THREE.Vector3());
    const foot = new THREE.Box3().setFromObject(this.pieces[this.frameId].group).getSize(new THREE.Vector3());
    const reach = (this.wheelIds.length ? Math.max(...this.wheelIds.map((id) => {
      const n = this.pieces[id];
      const c = n.home.clone().add(n.center.clone().applyQuaternion(n.homeQuat));
      return Math.hypot(c.x - this.pivot.x, c.z - this.pivot.z);
    })) : Math.hypot(foot.x, foot.z) / 2) + 0.3;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(reach, reach + 0.04, 0.03, 64), turntableMat);
    plate.position.set(this.pivot.x, 0.005, this.pivot.z);
    plate.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(reach * 0.7, 0.025, 6, 48), turntableRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(this.pivot.x, 0.022, this.pivot.z);
    this.turntable.add(plate, ring);
    world.scene.add(this.turntable);

    this.driver.visible = false;
    this.driver.scale.setScalar(1.5);
    world.scene.add(this.driver);

    const v = (a: V3) => new THREE.Vector3(...a);
    for (const sc of spec.screws) this.addScrew(sc.part, v(sc.local), v(sc.axis), sc.mate && { part: sc.mate.part, at: v(sc.mate.at) });
    // One screw in each hub (wheels are modeled with their outer face toward local +z), into the axle end.
    for (const id of this.wheelIds) {
      const g = this.pieces[id].group;
      const ps = this.pieces[id].spec;
      const local = new THREE.Vector3(0, 0, ps.hubFace ?? spec.hub!.face);
      const hub = local.clone().applyQuaternion(g.quaternion).add(g.position);
      this.addScrew(id, local, new THREE.Vector3(0, 0, 1), { part: this.frameId, at: new THREE.Vector3(hub.x, hub.y, Math.sign(hub.z) * ((ps.axleEnd ?? spec.hub!.axleEnd) + 0.004)) });
    }
    this.buildHull();
  }

  private makeNode(ps: PieceSpec, scene: THREE.Object3D, seed: number) {
    const group = scene.getObjectByName(ps.group)!;
    const mesh = scene.getObjectByName(ps.scrub!) as THREE.Mesh;
    const surf = new Surface3D(mesh.geometry, ps.tex!, { oldPaint: ps.oldPaint ? this.spec.oldPaint : null, seed });
    const mat = new THREE.MeshPhysicalMaterial({
      map: surf.map, roughnessMap: surf.ormMap, metalnessMap: surf.ormMap,
      roughness: 1, metalness: 1, clearcoat: 0, clearcoatRoughness: 0.12,
    });
    mesh.material = mat;
    this.root.add(group);
    const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute);
    const center = box.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrix);
    this.nodes[ps.id] = {
      id: ps.id, spec: ps, surf, mat, mesh, group, center, removed: false,
      home: group.position.clone(), homeQuat: group.quaternion.clone(),
    };
    this.pieces[ps.id] = this.nodes[ps.id];
  }

  /** Broken lamps still to replace. */
  brokenLamps() { return this.lamps.filter((l) => l.broken); }

  /** Make the broken lamps glow red (0 = off), so they stand out. */
  glowBroken(a: number) { brokenLampMat.emissive.setRGB(0.9 * a, 0.08 * a, 0.02 * a); }

  /** Swap a broken lamp for a new one. */
  fixLamp(l: Lamp) {
    l.broken = false;
    l.mesh.material = this.lampMat!;
    const s = l.mesh.scale;
    this.world.tweens.add(0.35, (k) => s.setScalar(0.4 + 0.6 * k + Math.sin(k * Math.PI) * 0.3));
  }

  /** `mate` is where the matching hole goes in what the screw goes into (that piece's space). */
  private addScrew(part: string, local: THREE.Vector3, axis: THREE.Vector3, mate?: { part: string; at: THREE.Vector3 }) {
    const mesh = this.screwTemplate.clone();
    mesh.position.set(0, 0, 0);
    mesh.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.userData.recess = (o.material as THREE.Material).name === 'screw_recess';
      o.material = o.userData.recess ? screwMats.slot : screwMats.rusty;
      o.castShadow = true;
    });
    const s: Screw = { mesh, part, local, axis, state: 'in', progress: 0, spin: 0, dishSpot: new THREE.Vector3(), mate: mate?.part };
    const i = this.screws.length;
    const a = i * 2.4, r = 0.08 + (i % 4) * 0.08;
    s.dishSpot.set(DISH_POS.x + Math.cos(a) * r, 0.08 + i * 0.004, DISH_POS.z + Math.sin(a) * r);
    const p = this.pieces[part];
    p.group.add(mesh);
    p.group.add(screwHole(local, axis));
    if (mate) {
      // Axis into the mate's space, through both pieces' home rotations.
      const m = this.pieces[mate.part];
      const ax = axis.clone().applyQuaternion(p.homeQuat).applyQuaternion(m.homeQuat.clone().invert());
      m.group.add(screwHole(mate.at, ax));
    }
    this.poseScrew(s);
    this.screws.push(s);
  }

  /** Turn the truck by a drag: sideways spins it, up tips it toward you to see underneath. */
  spin(dx: number, dy: number) {
    this.turnGoal.yaw += dx * 0.008;
    this.turnGoal.tilt = THREE.MathUtils.clamp(this.turnGoal.tilt - dy * 0.006, TILT_MIN, TILT_MAX);
  }

  /** Set the turn; `snap` jumps straight there instead of easing. */
  setTurn(yaw: number, tilt: number, snap = false) {
    this.turnGoal.yaw = yaw;
    this.turnGoal.tilt = tilt;
    if (snap) { this.turnNow = { yaw, tilt }; this.applyTurn(); }
  }

  /** Turn so a side of the truck (a direction in the truck's own frame) faces the camera. */
  showSide(n: THREE.Vector3) {
    if (n.y < -0.6) { this.turnGoal.tilt = TILT_UNDER; return; }
    this.turnGoal.tilt = 0;
    if (Math.hypot(n.x, n.z) < 0.3) return;
    const want = this.world.goal.yaw - Math.atan2(n.x, n.z);
    this.turnGoal.yaw = want + Math.PI * 2 * Math.round((this.turnGoal.yaw - want) / (Math.PI * 2));
  }

  /** Direction in the truck's own frame from its middle toward a point in that frame. */
  sideOf(p: THREE.Vector3) { return p.clone().sub(this.pivot); }

  /** A screw's outward axis in the truck's own frame. */
  screwAxisTruck(s: Screw) {
    const p = this.pieces[s.part];
    return s.axis.clone().applyQuaternion(p.removed ? p.homeQuat : p.group.quaternion);
  }

  private buildHull() {
    this.root.updateMatrixWorld(true);
    for (const [id, n] of Object.entries(this.pieces)) {
      n.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox!;
        for (let i = 0; i < 8; i++) {
          const c = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
          this.hull.push({ id, p: c.applyMatrix4(o.matrixWorld) });
        }
      });
    }
  }

  private applyTurn() {
    const { yaw, tilt } = this.turnNow;
    // Tip about the camera's horizontal axis, so it always rolls toward or away from the player.
    const cy = this.world.view.yaw;
    const right = new THREE.Vector3(Math.cos(cy), 0, -Math.sin(cy));
    const qYaw = new THREE.Quaternion().setFromAxisAngle(up, yaw);
    const q = new THREE.Quaternion().setFromAxisAngle(right, -tilt).multiply(qYaw);
    this.root.quaternion.copy(q);
    this.root.position.copy(this.pivot).sub(this.pivot.clone().applyQuaternion(q));
    // Lift it just enough that no part on the truck dips below the turntable.
    let low = Infinity;
    const v = new THREE.Vector3();
    for (const h of this.hull) {
      if (this.pieces[h.id].removed) continue;
      low = Math.min(low, v.copy(h.p).applyQuaternion(q).y);
    }
    if (low < Infinity) this.root.position.y += Math.max(0, TURNTABLE_TOP - (low + this.root.position.y));
    // The turntable only spins.
    const flatPivot = new THREE.Vector3(this.pivot.x, 0, this.pivot.z);
    this.turntable.quaternion.copy(qYaw);
    this.turntable.position.copy(flatPivot).sub(flatPivot.clone().applyQuaternion(qYaw));
  }

  /** Lay a piece in the bench group, keeping where it is in the world. */
  toBench(id: string) { this.bench.attach(this.pieces[id].group); }

  /** Put a piece back in the truck, keeping where it is in the world. */
  toTruck(id: string) { this.root.attach(this.pieces[id].group); }

  /** Places a screw in/out of its hole according to its progress (0 = fully in). */
  poseScrew(s: Screw) {
    s.mesh.position.copy(s.local).addScaledVector(s.axis, s.progress * BACK_OUT);
    s.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), s.axis);
    s.mesh.rotateZ(s.spin);
  }

  screwWorld(s: Screw) { return s.mesh.getWorldPosition(new THREE.Vector3()); }

  screwAxisWorld(s: Screw) {
    const q = this.pieces[s.part].group.getWorldQuaternion(new THREE.Quaternion());
    return s.axis.clone().applyQuaternion(q);
  }

  /** Puts the screwdriver tip on the screw head, coaxial with it. */
  driveAt(s: Screw | null) {
    if (!s) { this.driver.visible = false; return; }
    const axis = this.screwAxisWorld(s);
    this.driver.visible = true;
    this.driver.position.copy(this.screwWorld(s)).addScaledVector(axis, 0.06);
    this.driver.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    this.driver.rotateZ(s.spin);
  }

  /** Detach a screw and toss it into the dish. */
  dropInDish(s: Screw) {
    s.state = 'flying';
    this.world.scene.attach(s.mesh);
    const startQ = s.mesh.quaternion.clone();
    const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.random() * 6));
    this.world.tweens.arc(s.mesh, s.dishSpot, 0.75, 1.2, () => { s.state = 'dish'; });
    this.world.tweens.add(0.75, (k) => s.mesh.quaternion.slerpQuaternions(startQ, flatQ, k));
  }

  /** Fly a screw from the dish to just outside its hole, ready to be driven in. */
  fetchFromDish(s: Screw, done: () => void) {
    s.state = 'flying';
    const node = this.pieces[s.part];
    s.progress = 1;
    s.spin = 0;
    const tmp = new THREE.Object3D();
    node.group.add(tmp);
    tmp.position.copy(s.local).addScaledVector(s.axis, BACK_OUT);
    tmp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), s.axis);
    const to = tmp.getWorldPosition(new THREE.Vector3());
    const toQ = tmp.getWorldQuaternion(new THREE.Quaternion());
    node.group.remove(tmp);
    const fromQ = s.mesh.quaternion.clone();
    this.world.tweens.arc(s.mesh, to, 0.55, 1.0, () => {
      node.group.attach(s.mesh);
      this.poseScrew(s);
      s.state = 'ready';
      done();
    });
    this.world.tweens.add(0.55, (k) => s.mesh.quaternion.slerpQuaternions(fromQ, toQ, k));
  }

  setScrewsShiny(on: boolean) {
    for (const s of this.screws) {
      s.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh && !o.userData.recess) o.material = on ? screwMats.shiny : screwMats.rusty;
      });
    }
  }

  /** The restored truck's surfaces, for showing it again on the start screen. */
  exportRestored(): RestoredTruck {
    const out: RestoredTruck = {};
    for (const [id, n] of Object.entries(this.nodes)) out[id] = n.surf.exportLayers();
    return out;
  }

  /** Show a truck the player restored earlier: their paint job, clean trim and shiny screws. */
  async importRestored(d: RestoredTruck) {
    await Promise.all(Object.entries(this.nodes).map(([id, n]) => (d[id] ? n.surf.importLayers(d[id]) : undefined)));
    for (const n of Object.values(this.nodes)) paintedFinish(n.mat);
    this.setTrimClean(true);
    this.setScrewsShiny(true);
    // A restored truck has all its lamps working.
    for (const l of this.lamps) { l.broken = false; l.mesh.material = this.lampMat!; }
    this.wiring?.repairAll();
  }

  /** Show the truck on its own under `parent` (a trophy shelf): no dish, turntable or tools. */
  mountForDisplay(parent: THREE.Object3D) {
    for (const o of [this.bench, this.dish, this.turntable, this.driver]) o.removeFromParent();
    parent.add(this.root);
  }

  /** Take this truck out of the scene (before building a fresh rusty one). */
  dispose() {
    const objs: THREE.Object3D[] = [this.root, this.bench, this.dish, this.turntable, this.driver, ...this.screws.map((s) => s.mesh)];
    for (const o of objs) {
      o.removeFromParent();
      o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
    }
    for (const n of Object.values(this.nodes)) { n.surf.dispose(); n.mat.dispose(); }
    this.wiring?.dispose();
  }

  /** Grimy vs clean trim, glass and tires. */
  setTrimClean(on: boolean) {
    const grime = new THREE.Color('#5b4632');
    for (const t of this.trim) {
      t.mat.color.copy(t.color);
      t.mat.roughness = t.rough;
      if (!on) {
        t.mat.color.multiplyScalar(0.6).lerp(grime, 0.3);
        t.mat.roughness = Math.min(1, t.rough + 0.35);
      }
    }
  }

  /** Push changed texture texels to the GPU. */
  refresh(dt: number) {
    for (const n of Object.values(this.nodes)) n.surf.update(dt);
    this.wiring?.update(dt);
    const k = damp(9, dt), now = this.turnNow, goal = this.turnGoal;
    now.yaw += (goal.yaw - now.yaw) * k;
    now.tilt += (goal.tilt - now.tilt) * k;
    this.applyTurn();
  }

  /** Move a node so its visual center lands on `c` (world; the truck must be unturned). */
  placeCenter(id: string, c: THREE.Vector3, dur = 0.8, height = 0.6) {
    const n = this.pieces[id];
    const to = c.clone().sub(n.center.clone().applyQuaternion(n.group.quaternion));
    if (dur <= 0) n.group.position.copy(to);
    else this.world.tweens.arc(n.group, to, dur, height);
  }

  /** Pose that lays a piece on the bench; wheels stack, `slot` counts from the bottom. */
  private grabs = new Map<string, THREE.Vector3>();

  /**
   * A point on the piece itself near its middle (group space), for hints to point at and taps to
   * hit: the middle of a piece's box can be in thin air (a seat on a spring, a steering wheel).
   */
  grabPoint(id: string): THREE.Vector3 {
    let p = this.grabs.get(id);
    if (p) return p.clone();
    const pc = this.pieces[id], g = pc.group;
    g.updateMatrixWorld(true);
    const inv = g.matrixWorld.clone().invert();
    const v = new THREE.Vector3(), m = new THREE.Matrix4();
    let best = Infinity;
    p = pc.center.clone();
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.name === 'screw_hole' || this.screws.some((s) => s.mesh === o || s.mesh.children.includes(o))) return;
      m.multiplyMatrices(inv, o.matrixWorld);
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        const d = v.distanceToSquared(pc.center);
        if (d < best) { best = d; p!.copy(v); }
      }
    });
    this.grabs.set(id, p);
    return p.clone();
  }

  /** Scale of a wheel (its own, or the truck's). */
  wheelK(id: string) {
    return this.pieces[id].spec.wheelK ?? this.spec.wheelK ?? 1;
  }

  /**
   * Pose of a wheel in its pile on the bench: on top of the wheels before it in `stack` that share
   * its bench spot (wheels of different sizes can have different piles).
   */
  stackPose(stack: string[], id: string) {
    const b = this.pieces[id].spec.bench;
    const pose = this.restPose(id, b.x, b.z, b.q);
    for (const w of stack.slice(0, Math.max(0, stack.indexOf(id)))) {
      const o = this.pieces[w].spec.bench;
      if (o.x === b.x && o.z === b.z) pose.pos.y += this.restPose(w, o.x, o.z, o.q).h;
    }
    return pose;
  }

  benchPose(id: string, slot = 0): { pos: THREE.Vector3; quat: THREE.Quaternion } {
    const b = this.pieces[id].spec.bench;
    return this.restPose(id, b.x, b.z, b.q, slot);
  }

  /** Pose that rests a piece on the bench at (x, z), turned by q; `slot` stacks it on copies of itself. */
  restPose(id: string, x: number, z: number, q: THREE.Quaternion, slot = 0): { pos: THREE.Vector3; quat: THREE.Quaternion; h: number } {
    const g = this.pieces[id].group;
    const keepP = g.position.clone(), keepQ = g.quaternion.clone();
    g.position.set(0, 0, 0);
    g.quaternion.copy(q);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3();
    g.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name !== 'screw_hole' && !this.screws.some((s) => s.mesh === o || s.mesh.children.includes(o))) {
        box.expandByObject(o);
      }
    });
    g.position.copy(keepP);
    g.quaternion.copy(keepQ);
    g.updateMatrixWorld(true);
    const c = box.getCenter(new THREE.Vector3());
    const h = box.max.y - box.min.y;
    return { pos: new THREE.Vector3(x - c.x, -box.min.y + slot * h, z - c.z), quat: q.clone(), h };
  }

  /** Fly a piece to a pose (position arc plus turn). */
  moveTo(id: string, pose: { pos: THREE.Vector3; quat: THREE.Quaternion }, dur = 0.7, height = 1.2, done?: () => void) {
    const g = this.pieces[id].group;
    const from = g.quaternion.clone();
    if (dur <= 0) { g.position.copy(pose.pos); g.quaternion.copy(pose.quat); done?.(); return; }
    this.world.tweens.arc(g, pose.pos.clone(), dur, height, done);
    this.world.tweens.add(dur, (k) => g.quaternion.slerpQuaternions(from, pose.quat, k));
  }

  /** Roll a steam engine's wheels forward to an angle; the side rods ride on the crank pins. */
  rollWheels(angle: number) {
    const e = this.spec.engine;
    if (!e) return;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -angle);
    for (const id of e.wheels) this.pieces[id].group.quaternion.copy(q).multiply(this.pieces[id].homeQuat);
    const off = new THREE.Vector3(0, -e.pin, 0).applyQuaternion(q);
    for (const id of e.rods) this.pieces[id].group.position.copy(this.pieces[id].home).add(off).setY(this.pieces[id].home.y + off.y + e.pin);
  }

  goHome(id: string, dur = 0.8) {
    const n = this.pieces[id];
    n.group.quaternion.copy(n.homeQuat);
    if (dur <= 0) n.group.position.copy(n.home);
    else this.world.tweens.arc(n.group, n.home.clone(), dur, 0.8);
  }
}
