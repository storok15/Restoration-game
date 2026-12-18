// The 3D toy truck: part meshes with live scrub textures, wheels (rim + tire), screws and the
// screwdriver, plus the screw dish on the bench.
import * as THREE from 'three';
import { PART_IDS, PartDef, PartId, PARTS, WHEEL_IDS, WheelId } from './parts';
import { RES, PartSurface } from './surface';
import { dish, jackStand, partGeometry, screw, screwdriver, setScrewShiny, tire, U } from './three/models';
import { World } from './three/world';

export interface Node {
  id: PartId;
  def: PartDef;
  surf: PartSurface;
  tex: THREE.CanvasTexture;
  mat: THREE.MeshPhysicalMaterial;
  mesh: THREE.Mesh;
  /** Positioned object (for wheels this also holds the tire). */
  group: THREE.Group;
  home: THREE.Vector3;
  /** Offset from group origin to the part's visual center. */
  center: THREE.Vector3;
  removed: boolean;
}

export interface Wheel { id: WheelId; tire: THREE.Group; tireMat: THREE.MeshStandardMaterial; tireOn: boolean }

export type ScrewState = 'in' | 'dish' | 'flying' | 'ready';

export interface Screw {
  mesh: THREE.Group;
  part: PartId;
  local: THREE.Vector3;
  axis: THREE.Vector3;
  state: ScrewState;
  progress: number;
  spin: number;
  dishSpot: THREE.Vector3;
}

export const DISH_POS = new THREE.Vector3(2.55, 0, 2.5);
const BACK_OUT = 0.24;

export class Truck {
  nodes = {} as Record<PartId, Node>;
  wheels = {} as Record<WheelId, Wheel>;
  screws: Screw[] = [];
  readonly root = new THREE.Group();
  readonly driver = screwdriver();
  readonly stands = new THREE.Group();

  constructor(readonly world: World, seed: number) {
    world.scene.add(this.root);
    PART_IDS.forEach((id, i) => this.makeNode(id, seed + i * 7919));
    for (const id of WHEEL_IDS) {
      const t = tire();
      this.nodes[id].group.add(t.group);
      this.wheels[id] = { id, tire: t.group, tireMat: t.mat, tireOn: true };
    }

    const d = dish();
    d.position.copy(DISH_POS);
    world.scene.add(d);
    for (const x of [-0.6, 0.6]) for (const z of [-0.7, 0.7]) {
      const s = jackStand();
      s.position.set(x, 0, z);
      this.stands.add(s);
    }
    world.scene.add(this.stands);

    this.driver.visible = false;
    this.driver.scale.setScalar(1.5);
    world.scene.add(this.driver);

    // Body: two screws on each side, low on the doors.
    for (const z of [1, -1]) for (const x of [188, 232]) {
      this.addScrew('body', new THREE.Vector3(x / U, -150 / U, z * 1.03), new THREE.Vector3(0, 0, z));
    }
    // One center screw holding each wheel on its outer face.
    for (const id of WHEEL_IDS) {
      const z = id.endsWith('N') ? 1 : -1;
      this.addScrew(id, new THREE.Vector3(0, 0, z * 0.21), new THREE.Vector3(0, 0, z));
    }
  }

  private makeNode(id: PartId, seed: number) {
    const def = PARTS[id];
    const surf = new PartSurface(def, seed);
    surf.compose();
    const tex = new THREE.CanvasTexture(surf.composed.c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.7, metalness: 0.25, clearcoat: 0, clearcoatRoughness: 0.15 });
    const mesh = new THREE.Mesh(partGeometry(def), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.part = id;
    const group = new THREE.Group();
    group.add(mesh);
    const isWheel = id.startsWith('w');
    let home: THREE.Vector3;
    let center: THREE.Vector3;
    if (isWheel) {
      // Center the rim on the group origin so the group sits at the axle.
      mesh.position.set(-0.5, 0.5, 0);
      center = new THREE.Vector3();
      home = new THREE.Vector3(id[1] === 'F' ? 1.2 : -1.2, 1.0, id[2] === 'N' ? 1.25 : -1.25);
    } else if (id === 'body') {
      center = new THREE.Vector3(2.1, -0.88, 0);
      home = new THREE.Vector3(-2.1, 3.32, 0);
    } else {
      center = new THREE.Vector3(2.3, -0.48, 0);
      home = new THREE.Vector3(-2.3, 1.81, 0);
    }
    group.position.copy(home);
    this.root.add(group);
    this.nodes[id] = { id, def, surf, tex, mat, mesh, group, home, center, removed: false };
  }

  private addScrew(part: PartId, local: THREE.Vector3, axis: THREE.Vector3) {
    const mesh = screw();
    const s: Screw = { mesh, part, local, axis, state: 'in', progress: 0, spin: 0, dishSpot: new THREE.Vector3() };
    const i = this.screws.length;
    const a = i * 2.4, r = 0.08 + (i % 4) * 0.08;
    s.dishSpot.set(DISH_POS.x + Math.cos(a) * r, 0.08 + i * 0.004, DISH_POS.z + Math.sin(a) * r);
    this.nodes[part].group.add(mesh);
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
    this.driver.position.copy(this.screwWorld(s)).addScaledVector(axis, 0.05);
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
    // Work out the target pose in world space, then fly there and re-parent.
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

  setScrewsShiny(on: boolean) { for (const s of this.screws) setScrewShiny(s.mesh, on); }

  setTiresClean(on: boolean) {
    for (const w of Object.values(this.wheels)) {
      w.tireMat.color.set(on ? '#17171a' : '#4a3f33');
      w.tireMat.roughness = on ? 0.55 : 0.95;
    }
  }

  /** Re-upload any part textures that changed. */
  refresh() {
    for (const n of Object.values(this.nodes)) if (n.surf.compose()) n.tex.needsUpdate = true;
  }

  /** Move a node so its visual center lands on `c` (world, root is at origin). */
  placeCenter(id: PartId, c: THREE.Vector3, dur = 0.8, height = 0.6) {
    const n = this.nodes[id];
    const to = c.clone().sub(n.center);
    if (dur <= 0) n.group.position.copy(to);
    else this.world.tweens.arc(n.group, to, dur, height);
  }

  goHome(id: PartId, dur = 0.8) {
    const n = this.nodes[id];
    if (dur <= 0) n.group.position.copy(n.home);
    else this.world.tweens.arc(n.group, n.home.clone(), dur, 0.8);
  }

  meshes(ids: PartId[]) { return ids.map((id) => this.nodes[id].mesh); }

  /** Map a raycast hit on a part mesh to part-local texture units. */
  static hitLocal(n: Node, uv: THREE.Vector2) {
    return { x: uv.x * n.def.w, y: (1 - uv.y) * n.def.h };
  }
}

export { RES };
