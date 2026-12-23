// The trophy wall: one shelf per level, the player's restored truck on it and its stars on the front.
import * as THREE from 'three';
import { LEVEL_SLOTS, LEVELS, levelStars, unlocked } from '../levels';
import { loadRestoredTruck, restoredTruckKey } from '../save';
import { RestoredTruck, Truck } from '../truck';
import { canvasTex } from './models';
import { World } from './world';

/** Far from the garage, so the two never show in the same view. */
export const WALL_ORIGIN = new THREE.Vector3(60, 0, 0);
const COLS = 3;
const COL_GAP = 2.5;
const ROW_GAP = 1.95;
const SHELF_W = 2.25;
const TOP_SHELF_Y = 7.4;
/** Longest side of a truck on its shelf, and the most height that fits under the next one. */
const TRUCK_LEN = 1.85;
const TRUCK_H = 1.45;

interface Slot {
  n: number;
  group: THREE.Group;
  plaque: THREE.Mesh;
  /** Holds the truck; turning it turns the truck. */
  mount: THREE.Group;
  truck: Truck | null;
  /** Which saved paint job the truck shows. */
  key: string | null;
  plaqueKey: string;
}

const woodMat = (() => {
  const tex = canvasTex(512, 128, (c) => {
    c.fillStyle = '#8a5a2b';
    c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(50,25,8,${0.1 + Math.random() * 0.15})`;
      c.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * 128;
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + 6, 340, y - 6, 512, y); c.stroke();
    }
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
})();
const brassMat = new THREE.MeshStandardMaterial({ color: '#b8893a', roughness: 0.35, metalness: 0.85 });

function plaqueTexture(stars: number, line: string, dim: boolean) {
  const tex = canvasTex(512, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, dim ? '#3a3631' : '#4a2f18');
    g.addColorStop(1, dim ? '#26231f' : '#2c1a0b');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 128);
    c.strokeStyle = dim ? '#5c564d' : '#d4a64a';
    c.lineWidth = 8;
    c.strokeRect(4, 4, 504, 120);
    for (let k = 0; k < 3; k++) {
      const cx = 256 + (k - 1) * 70, cy = 50, r = 28;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
        c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      c.closePath();
      c.fillStyle = k < stars ? '#facc15' : 'rgba(255,255,255,0.08)';
      c.fill();
      c.strokeStyle = k < stars ? '#fef08a' : 'rgba(255,255,255,0.3)';
      c.lineWidth = 4;
      c.stroke();
    }
    c.font = '800 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = dim ? '#9c958a' : '#fde9b8';
    c.fillText(line, 256, 102);
  });
  tex.anisotropy = 4;
  return tex;
}

/** What the plaque says for slot n. */
function plaqueText(n: number) {
  const lv = LEVELS[n - 1];
  if (!lv) return { stars: 0, line: `${n} · Coming soon`, dim: true };
  const stars = levelStars(n);
  if (stars) return { stars, line: `${n} · ${lv.name}`, dim: false };
  return { stars: 0, line: unlocked(n) ? `${n} · Not restored yet` : `${n} · Locked`, dim: true };
}

export class TrophyWall {
  readonly group = new THREE.Group();
  private slots: Slot[] = [];
  private light: THREE.PointLight;

  constructor(private world: World) {
    this.group.position.copy(WALL_ORIGIN);
    this.group.visible = false;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({
      map: canvasTex(512, 512, (c) => {
        c.fillStyle = '#2b3a33';
        c.fillRect(0, 0, 512, 512);
        for (let x = 0; x < 512; x += 64) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x, 0, 3, 512); }
      }, [3, 3]),
      roughness: 0.9,
    }));
    back.position.set(0, 4.5, -0.45);
    back.receiveShadow = true;
    this.group.add(back);
    this.light = new THREE.PointLight('#ffe9c4', 60, 30, 1.6);
    this.light.position.set(0, 7, 6);
    this.group.add(this.light);
    for (let i = 0; i < LEVEL_SLOTS; i++) this.slots.push(this.makeSlot(i + 1));
    world.scene.add(this.group);
  }

  /** Middle of the wall and the size to frame, in world space. */
  get view() {
    const rows = Math.ceil(LEVEL_SLOTS / COLS);
    const top = TOP_SHELF_Y + 1.5, bottom = TOP_SHELF_Y - (rows - 1) * ROW_GAP - 0.3;
    return { target: WALL_ORIGIN.clone().add(new THREE.Vector3(0, (top + bottom) / 2, 0)), w: COLS * COL_GAP + 0.3, h: top - bottom };
  }

  /** Where slot n is and the size to frame it. */
  slotView(n: number) {
    const s = this.slots[n - 1];
    return { target: s.group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.55, 0)), w: SHELF_W + 0.4, h: 1.7 };
  }

  private makeSlot(n: number): Slot {
    const i = n - 1;
    const group = new THREE.Group();
    // The last row is centred when it isn't full.
    const row = Math.floor(i / COLS), inRow = Math.min(COLS, LEVEL_SLOTS - row * COLS);
    group.position.set((i % COLS - (inRow - 1) / 2) * COL_GAP, TOP_SHELF_Y - row * ROW_GAP, 0);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(SHELF_W, 0.16, 0.8), woodMat);
    plank.position.y = -0.08;
    plank.castShadow = plank.receiveShadow = true;
    group.add(plank);
    for (const x of [-0.75, 0.75]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.5), brassMat);
      br.position.set(x, -0.36, -0.15);
      group.add(br);
    }
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.325), new THREE.MeshBasicMaterial());
    plaque.position.set(0, -0.08, 0.405);
    group.add(plaque);
    const mount = new THREE.Group();
    mount.rotation.y = -0.5;
    group.add(mount);
    this.group.add(group);
    return { n, group, plaque, mount, truck: null, key: null, plaqueKey: '' };
  }

  /** Bring plaques and trucks up to date with the save; trucks load one at a time. */
  async sync(onProgress?: () => void) {
    for (const s of this.slots) {
      const p = plaqueText(s.n);
      const pk = `${p.stars}|${p.line}`;
      if (pk !== s.plaqueKey) {
        const m = s.plaque.material as THREE.MeshBasicMaterial;
        m.map?.dispose();
        m.map = plaqueTexture(p.stars, p.line, p.dim);
        m.needsUpdate = true;
        s.plaqueKey = pk;
      }
    }
    for (const s of this.slots) {
      const lv = LEVELS[s.n - 1];
      const key = lv && levelStars(s.n) ? restoredTruckKey(s.n) : null;
      if (key === s.key) continue;
      s.truck?.dispose();
      s.truck = null;
      s.key = key;
      if (!lv || !key) continue;
      const saved = loadRestoredTruck<RestoredTruck>(s.n);
      if (!saved) continue;
      const t = await Truck.load(this.world, lv.spec, s.n * 7919);
      try { await t.importRestored(saved); } catch { t.dispose(); continue; }
      t.mountForDisplay(s.mount);
      const box = new THREE.Box3().setFromObject(t.root);
      const size = box.getSize(new THREE.Vector3());
      s.mount.scale.setScalar(Math.min(TRUCK_LEN / Math.max(size.x, size.z), TRUCK_H / size.y));
      s.truck = t;
      onProgress?.();
    }
  }

  /** The slot whose shelf or truck is under the pointer. */
  pick(cx: number, cy: number): number | null {
    const hit = this.world.pick(cx, cy, this.slots.map((s) => s.group));
    if (!hit) return null;
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
      const s = this.slots.find((x) => x.group === o);
      if (s) return s.n;
    }
    return null;
  }

  hasTruck(n: number) { return !!this.slots[n - 1]?.truck; }

  /** Spin a trophy by a drag. */
  spin(n: number, by: number) {
    const t = this.slots[n - 1]?.truck;
    if (t) t.turnGoal.yaw += by;
  }

  /** Turn a trophy back to how it stands on the shelf, the short way round. */
  resetTurn(n: number) {
    const t = this.slots[n - 1]?.truck;
    if (t) t.turnGoal.yaw = Math.PI * 2 * Math.round(t.turnGoal.yaw / (Math.PI * 2));
  }

  update(dt: number) {
    for (const s of this.slots) s.truck?.refresh(dt);
  }
}

/** One wall per world, built the first time the player visits it. */
const walls = new WeakMap<World, TrophyWall>();
export function trophyWall(world: World) {
  let w = walls.get(world);
  if (!w) { w = new TrophyWall(world); walls.set(world, w); }
  return w;
}
