// The 3D toy truck, loaded from the Blender model (blender/build_truck.py). Scrubbable parts get a
// live Surface3D texture; trim, glass, lights and tires keep their own materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import truckGlb from './assets/truck.glb?inline';
import { Surface3D } from './surface3d';
import { dish, jackStand, screwdriver, screwMats } from './three/models';
import { World } from './three/world';

/** Saved surface layers of a restored truck, by part id. */
export type RestoredTruck = Record<string, [string, string]>;

export type WheelId = 'wFN' | 'wFF' | 'wRN' | 'wRF';
export type BumperId = 'bumperF' | 'bumperR';
export type GlassId = 'gWS' | 'gRW' | 'gN' | 'gF';
/** Parts with metal surfaces that get stripped, blasted and painted. */
export type PartId = 'body' | 'chassis' | BumperId | WheelId;
/** Everything that comes off the truck, including the glass. */
export type PieceId = PartId | GlassId;
export const WHEEL_IDS: WheelId[] = ['wFN', 'wFF', 'wRN', 'wRF'];
export const BUMPER_IDS: BumperId[] = ['bumperF', 'bumperR'];
export const GLASS_IDS: GlassId[] = ['gWS', 'gRW', 'gN', 'gF'];
export const PART_IDS: PartId[] = ['body', 'chassis', ...BUMPER_IDS, ...WHEEL_IDS];
export const PIECE_IDS: PieceId[] = [...PART_IDS, ...GLASS_IDS];
export const PART_NAMES: Record<PieceId, string> = {
  body: 'body', chassis: 'frame', bumperF: 'front bumper', bumperR: 'rear bumper',
  wFN: 'front right rim', wFF: 'front left rim', wRN: 'rear right rim', wRF: 'rear left rim',
  gWS: 'windshield', gRW: 'rear window', gN: 'right window', gF: 'left window',
};
export const OLD_PAINT = '#b0483a';

/** Anything that can be taken off and put back. */
export interface Piece {
  id: PieceId;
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
  id: PartId;
  surf: Surface3D;
  mat: THREE.MeshPhysicalMaterial;
  /** The scrubbable mesh. */
  mesh: THREE.Mesh;
}

export interface Wheel { id: WheelId; tire: THREE.Object3D; tireOn: boolean }

export type ScrewState = 'in' | 'dish' | 'flying' | 'ready';

export interface Screw {
  mesh: THREE.Object3D;
  part: PartId;
  local: THREE.Vector3;
  axis: THREE.Vector3;
  state: ScrewState;
  progress: number;
  spin: number;
  dishSpot: THREE.Vector3;
}

export const DISH_POS = new THREE.Vector3(2.65, 0, 2.55);

/** Where each removed piece lies on the bench: spot (x, z) and how it is turned to lie flat. */
const up = new THREE.Vector3(0, 1, 0);
const flat = (n: [number, number, number]) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...n).normalize(), up);
const turnY = (a: number) => new THREE.Quaternion().setFromAxisAngle(up, a);
const BENCH: Record<PieceId, { x: number; z: number; q: THREE.Quaternion }> = {
  body: { x: -4.2, z: -0.4, q: turnY(Math.PI / 2) },
  chassis: { x: 0, z: 0, q: new THREE.Quaternion() },
  bumperF: { x: -0.6, z: 2.75, q: turnY(Math.PI / 2) },
  bumperR: { x: -0.6, z: 3.5, q: turnY(Math.PI / 2) },
  // Wheels lie on their sides in a stack.
  wFN: { x: 4.0, z: -1.5, q: flat([0, 0, 1]) },
  wFF: { x: 4.0, z: -1.5, q: flat([0, 0, 1]) },
  wRN: { x: 4.0, z: -1.5, q: flat([0, 0, 1]) },
  wRF: { x: 4.0, z: -1.5, q: flat([0, 0, 1]) },
  // Glass lies face up.
  gWS: { x: -3.3, z: 3.3, q: flat([0.887, 0.46, 0]) },
  gRW: { x: -2.5, z: 3.3, q: flat([-0.868, 0.496, 0]) },
  gN: { x: -4.6, z: 2.6, q: flat([0, 0, 1]) },
  gF: { x: -4.6, z: 3.4, q: flat([0, 0, -1]) },
};
const BACK_OUT = 0.24;

const GROUP_NAMES: Record<PieceId, string> = {
  body: 'Body', chassis: 'Chassis', bumperF: 'Bumper_F', bumperR: 'Bumper_R',
  wFN: 'Wheel_FN', wFF: 'Wheel_FF', wRN: 'Wheel_RN', wRF: 'Wheel_RF',
  gWS: 'Windshield', gRW: 'Rear_Window', gN: 'Window_N', gF: 'Window_F',
};
const SCRUB_NAMES: Record<PartId, string> = {
  body: 'body_shell', chassis: 'chassis_frame', bumperF: 'bumperF_frame', bumperR: 'bumperR_frame',
  wFN: 'rim_FN', wFF: 'rim_FF', wRN: 'rim_RN', wRF: 'rim_RF',
};
const TEX_SIZE: Record<PartId, number> = {
  body: 1024, chassis: 768, bumperF: 384, bumperR: 384, wFN: 256, wFF: 256, wRN: 256, wRF: 256,
};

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

export class Truck {
  nodes = {} as Record<PartId, Node>;
  pieces = {} as Record<PieceId, Piece>;
  wheels = {} as Record<WheelId, Wheel>;
  screws: Screw[] = [];
  readonly root = new THREE.Group();
  readonly driver = screwdriver();
  readonly stands = new THREE.Group();
  private trim: { mat: THREE.MeshStandardMaterial; color: THREE.Color; rough: number }[] = [];
  private screwTemplate!: THREE.Object3D;
  private dish!: THREE.Object3D;

  static async load(world: World, seed: number): Promise<Truck> {
    const gltf = await new GLTFLoader().parseAsync(decodeDataUrl(truckGlb), '');
    return new Truck(world, gltf.scene, seed);
  }

  private constructor(readonly world: World, scene: THREE.Object3D, seed: number) {
    world.scene.add(this.root);
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    PART_IDS.forEach((id, i) => this.makeNode(id, scene, seed + i * 7919));
    for (const id of GLASS_IDS) {
      const group = scene.getObjectByName(GROUP_NAMES[id])!;
      this.root.add(group);
      const center = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
      this.pieces[id] = { id, group, center, removed: false, home: group.position.clone(), homeQuat: group.quaternion.clone() };
    }
    for (const id of WHEEL_IDS) {
      const tire = this.nodes[id].group.getObjectByName('tire_' + id.slice(1))!;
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

    this.screwTemplate = scene.getObjectByName('Screw')!;
    this.screwTemplate.removeFromParent();

    const d = dish();
    d.position.copy(DISH_POS);
    world.scene.add(d);
    this.dish = d;
    for (const x of [-0.6, 0.6]) for (const z of [-0.62, 0.62]) {
      const s = jackStand();
      s.position.set(x, 0, z);
      s.scale.y = 1.4 / 1.48;
      this.stands.add(s);
    }
    world.scene.add(this.stands);

    this.driver.visible = false;
    this.driver.scale.setScalar(1.5);
    world.scene.add(this.driver);

    // Two screws low on each door hold the body to the frame.
    // Each screw also leaves a matching hole in what it screws into (all on the chassis).
    for (const z of [1, -1]) for (const x of [-0.22, 0.22]) {
      this.addScrew('body', new THREE.Vector3(x, 1.85, z * 1.0), new THREE.Vector3(0, 0, z), new THREE.Vector3(x, 1.85, z * 0.904));
    }
    // One screw in each hub (wheels are modeled with their outer face toward local +z).
    for (const id of WHEEL_IDS) {
      const g = this.nodes[id].group;
      const hub = new THREE.Vector3(0, 0, 0.285).applyQuaternion(g.quaternion).add(g.position);
      // Axle ends are 1.18 out from the middle (wheels sit at 1.25).
      this.addScrew(id, new THREE.Vector3(0, 0, 0.285), new THREE.Vector3(0, 0, 1), new THREE.Vector3(hub.x, hub.y, Math.sign(hub.z) * 1.184));
    }
    // Two screws through the face of each bumper into the frame arms.
    for (const [id, x] of [['bumperF', 1], ['bumperR', -1]] as const) {
      // Through the bumper into the end of the frame rail.
      for (const z of [-0.6, 0.6]) this.addScrew(id, new THREE.Vector3(x * 2.33, 1.56, z), new THREE.Vector3(x, 0, 0), new THREE.Vector3(x * 2.104, 1.56, z));
    }
  }

  private makeNode(id: PartId, scene: THREE.Object3D, seed: number) {
    const group = scene.getObjectByName(GROUP_NAMES[id])!;
    const mesh = scene.getObjectByName(SCRUB_NAMES[id]) as THREE.Mesh;
    const surf = new Surface3D(mesh.geometry, TEX_SIZE[id], { oldPaint: id === 'body' ? OLD_PAINT : null, seed });
    const mat = new THREE.MeshPhysicalMaterial({
      map: surf.map, roughnessMap: surf.ormMap, metalnessMap: surf.ormMap,
      roughness: 1, metalness: 1, clearcoat: 0, clearcoatRoughness: 0.12,
    });
    mesh.material = mat;
    this.root.add(group);
    const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute);
    const center = box.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrix);
    this.nodes[id] = {
      id, surf, mat, mesh, group, center, removed: false,
      home: group.position.clone(), homeQuat: group.quaternion.clone(),
    };
    this.pieces[id] = this.nodes[id];
  }

  /** `mate` is where the matching hole goes on the chassis (chassis coordinates, same axis). */
  private addScrew(part: PartId, local: THREE.Vector3, axis: THREE.Vector3, mate?: THREE.Vector3) {
    const mesh = this.screwTemplate.clone();
    mesh.position.set(0, 0, 0);
    mesh.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.userData.recess = (o.material as THREE.Material).name === 'screw_recess';
      o.material = o.userData.recess ? screwMats.slot : screwMats.rusty;
      o.castShadow = true;
    });
    const s: Screw = { mesh, part, local, axis, state: 'in', progress: 0, spin: 0, dishSpot: new THREE.Vector3() };
    const i = this.screws.length;
    const a = i * 2.4, r = 0.08 + (i % 4) * 0.08;
    s.dishSpot.set(DISH_POS.x + Math.cos(a) * r, 0.08 + i * 0.004, DISH_POS.z + Math.sin(a) * r);
    this.nodes[part].group.add(mesh);
    this.nodes[part].group.add(screwHole(local, axis));
    if (mate) {
      // Axis in chassis space: the part's home rotation applied to its local axis.
      const n = this.nodes[part];
      this.nodes.chassis.group.add(screwHole(mate, axis.clone().applyQuaternion(n.homeQuat)));
    }
    this.poseScrew(s);
    this.screws.push(s);
  }

  /** Places a screw in/out of its hole according to its progress (0 = fully in). */
  poseScrew(s: Screw) {
    s.mesh.position.copy(s.local).addScaledVector(s.axis, s.progress * BACK_OUT);
    s.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), s.axis);
    s.mesh.rotateZ(s.spin);
  }

  screwWorld(s: Screw) { return s.mesh.getWorldPosition(new THREE.Vector3()); }

  screwAxisWorld(s: Screw) {
    const q = this.nodes[s.part].group.getWorldQuaternion(new THREE.Quaternion());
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
    const node = this.nodes[s.part];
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
    this.setTrimClean(true);
    this.setScrewsShiny(true);
  }

  /** Take this truck out of the scene (before building a fresh rusty one). */
  dispose() {
    const objs: THREE.Object3D[] = [this.root, this.dish, this.stands, this.driver, ...this.screws.map((s) => s.mesh)];
    for (const o of objs) {
      o.removeFromParent();
      o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
    }
    for (const n of Object.values(this.nodes)) { n.surf.dispose(); n.mat.dispose(); }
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
  }

  /** Move a node so its visual center lands on `c` (world, root is at origin). */
  placeCenter(id: PieceId, c: THREE.Vector3, dur = 0.8, height = 0.6) {
    const n = this.pieces[id];
    const to = c.clone().sub(n.center.clone().applyQuaternion(n.group.quaternion));
    if (dur <= 0) n.group.position.copy(to);
    else this.world.tweens.arc(n.group, to, dur, height);
  }

  /** Pose that lays a piece on the bench; wheels stack, `slot` counts from the bottom. */
  benchPose(id: PieceId, slot = 0): { pos: THREE.Vector3; quat: THREE.Quaternion } {
    const b = BENCH[id];
    const g = this.pieces[id].group;
    const keepP = g.position.clone(), keepQ = g.quaternion.clone();
    g.position.set(0, 0, 0);
    g.quaternion.copy(b.q);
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
    return { pos: new THREE.Vector3(b.x - c.x, -box.min.y + slot * h, b.z - c.z), quat: b.q.clone() };
  }

  /** Fly a piece to a pose (position arc plus turn). */
  moveTo(id: PieceId, pose: { pos: THREE.Vector3; quat: THREE.Quaternion }, dur = 0.7, height = 1.2, done?: () => void) {
    const g = this.pieces[id].group;
    const from = g.quaternion.clone();
    if (dur <= 0) { g.position.copy(pose.pos); g.quaternion.copy(pose.quat); done?.(); return; }
    this.world.tweens.arc(g, pose.pos.clone(), dur, height, done);
    this.world.tweens.add(dur, (k) => g.quaternion.slerpQuaternions(from, pose.quat, k));
  }

  goHome(id: PieceId, dur = 0.8) {
    const n = this.pieces[id];
    n.group.quaternion.copy(n.homeQuat);
    if (dur <= 0) n.group.position.copy(n.home);
    else this.world.tweens.arc(n.group, n.home.clone(), dur, 0.8);
  }
}
