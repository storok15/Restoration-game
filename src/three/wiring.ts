// A circuit board's LEDs and the wires that feed them. The wires start out snapped; the solder stage
// (src/stages/solder.ts) pulls them, lays new ones and solders both ends, and then the LED lights up.
import * as THREE from 'three';
import type { V3 } from '../truck';
import { damp, rng } from '../util';

export interface WireSpec {
  /** Mesh name of the light it feeds. Wires can share one: it comes on once they are all in. */
  led: string;
  /** Color name used in messages ("The red light works!"). */
  name: string;
  color: string;
  /** Ends in the board piece's own space: the power terminal and the LED's pad. */
  from: V3;
  to: V3;
}

export interface WiringSpec {
  /** The piece that is the circuit board. */
  piece: string;
  wires: WireSpec[];
  /** This light's bulb is burnt out and has to be swapped before the wires. */
  bulb?: string;
  /** Size of the glow round a light, and its color if not the wire's. */
  glow?: number;
  lightColor?: string;
  /** Lights elsewhere that come on once the whole board works and the toy is back together. */
  eyes?: { piece: string; meshes: string[]; color: string };
}

/** broken: the old snapped wire is still there; empty: pulled out; loose: new wire laid but not soldered. */
export type WireState = 'broken' | 'empty' | 'loose' | 'done';

export interface Joint {
  /** Where the wire end meets the board (board space). */
  at: THREE.Vector3;
  /** How melted the solder is: 0 cold, 1 burnt. */
  heat: number;
  done: boolean;
  blob: THREE.Mesh;
}

export interface Wire {
  spec: WireSpec;
  state: WireState;
  /** Terminal end, then LED end. */
  joints: [Joint, Joint];
  light: Light;
  /** The wire on the board now (old pieces, a new wire, or one being dragged). */
  body: THREE.Group;
  /** How high it arches, so crossing wires pass over each other. */
  arch: number;
}

/** Glow round a bulb; never in the way of a tap on what is behind it. */
class Halo extends THREE.Sprite {
  raycast() {}
}

/** A bulb with a glow round it. */
interface Light { mesh: THREE.Mesh; color: THREE.Color; mat: THREE.MeshStandardMaterial; halo: THREE.Sprite; size: number; level: number; on: boolean }

const WIRE_R = 0.014;
const copper = new THREE.MeshStandardMaterial({ color: '#d98a4e', metalness: 0.9, roughness: 0.3 });
const solder = new THREE.MeshStandardMaterial({ color: '#dfe4ea', metalness: 1, roughness: 0.18 });
const oldSolder = new THREE.MeshStandardMaterial({ color: '#6b6862', metalness: 0.5, roughness: 0.8 });
const blobGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
const OUT = new THREE.Vector3(0, 0, 1);

let glowTex: THREE.Texture | null = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.4)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (glowTex = new THREE.CanvasTexture(c));
}

function tube(pts: THREE.Vector3[], r: number, mat: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 6, r, 8), mat);
  m.castShadow = true;
  return m;
}

export class Wiring {
  readonly wires: Wire[];
  /** The burnt-out bulb still to swap, if any. */
  deadBulb: Light | null = null;
  private eyes: Light[] = [];
  private mats = new Map<Wire, THREE.MeshStandardMaterial>();
  /** off: no power; board: each LED lights when its wire is done; show: everything on, twinkling. */
  private power: 'off' | 'board' | 'chase' | 'show' = 'board';
  private t = 0;

  constructor(readonly spec: WiringSpec, private board: THREE.Object3D, eyeRoot: THREE.Object3D | null, seed: number) {
    const rnd = rng(seed);
    const lights = new Map<string, Light>();
    for (const ws of spec.wires) {
      if (!lights.has(ws.led)) lights.set(ws.led, this.light(board.getObjectByName(ws.led) as THREE.Mesh, spec.lightColor ?? ws.color, spec.glow ?? 0.5));
    }
    if (spec.bulb) {
      this.deadBulb = lights.get(spec.bulb)!;
      this.deadBulb.mat.color.set('#2a2420');
      this.deadBulb.mat.roughness = 0.75;
    }
    this.wires = spec.wires.map((ws, i) => {
      const w: Wire = {
        spec: ws, state: 'broken', arch: 0.05 + (i % 2) * 0.045,
        joints: [this.joint(ws.from), this.joint(ws.to)],
        light: lights.get(ws.led)!,
        body: new THREE.Group(),
      };
      this.mats.set(w, new THREE.MeshStandardMaterial({ color: ws.color, roughness: 0.4 }));
      board.add(w.body);
      this.drawBroken(w, rnd);
      return w;
    });
    if (spec.eyes && eyeRoot) {
      this.eyes = spec.eyes.meshes.map((m) => this.light(eyeRoot.getObjectByName(m) as THREE.Mesh, spec.eyes!.color, 0.75));
    }
  }

  private joint(at: V3): Joint {
    const blob = new THREE.Mesh(blobGeo, oldSolder);
    blob.position.set(...at);
    blob.scale.set(0.034, 0.034, 0.018);
    this.board.add(blob);
    return { at: new THREE.Vector3(...at), heat: 0, done: false, blob };
  }

  private light(mesh: THREE.Mesh, color: string, size: number): Light {
    const c = new THREE.Color(color);
    const mat = new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.4), emissive: c, emissiveIntensity: 0, roughness: 0.15 });
    mesh.material = mat;
    // Centre the bulb on its own origin so it can pop in place.
    mesh.geometry.computeBoundingBox();
    const mid = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
    mesh.geometry.translate(-mid.x, -mid.y, -mid.z);
    mesh.position.add(mid);
    mesh.geometry.computeBoundingBox();
    const halo = new Halo(new THREE.SpriteMaterial({ map: glow(), color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    mesh.geometry.boundingBox!.getCenter(halo.position);
    halo.position.z = mesh.geometry.boundingBox!.max.z + 0.01;
    halo.scale.setScalar(size);
    halo.visible = false;
    mesh.add(halo);
    return { mesh, color: c, mat, halo, size, level: 0, on: false };
  }

  private clear(w: Wire) {
    for (const m of [...w.body.children]) {
      m.removeFromParent();
      if (m instanceof THREE.Mesh) m.geometry.dispose();
    }
  }

  /** Path of a wire between two points on the board, arching off it. */
  private path(a: THREE.Vector3, b: THREE.Vector3, arch: number) {
    const p = (k: number, z: number) => a.clone().lerp(b, k).addScaledVector(OUT, z);
    return [p(0, 0.005), p(0.06, arch * 0.6), p(0.3, arch), p(0.7, arch), p(0.94, arch * 0.6), p(1, 0.005)];
  }

  /** Two stubs with frayed copper ends that no longer meet. */
  private drawBroken(w: Wire, rnd: () => number) {
    const [a, b] = w.joints;
    const mat = this.mats.get(w)!.clone();
    mat.color.lerp(new THREE.Color('#3a2c20'), 0.45);
    mat.roughness = 0.9;
    for (const [from, to] of [[a.at, b.at], [b.at, a.at]]) {
      const side = (rnd() - 0.5) * 0.08;
      const p = (k: number, z: number, s = 0) => from.clone().lerp(to, k).add(new THREE.Vector3(s, 0, z));
      const pts = [p(0, 0.005), p(0.08, w.arch * 0.6), p(0.22, w.arch, side * 0.5), p(0.34, w.arch + 0.03, side)];
      w.body.add(tube(pts, WIRE_R, mat));
      const end = pts[3], dir = pts[3].clone().sub(pts[2]).normalize();
      for (let i = 0; i < 5; i++) {
        const tip = end.clone().addScaledVector(dir, 0.035 + rnd() * 0.02)
          .add(new THREE.Vector3((rnd() - 0.5) * 0.045, (rnd() - 0.5) * 0.02, (rnd() - 0.3) * 0.045));
        w.body.add(tube([end.clone().addScaledVector(dir, -0.01), end.clone().lerp(tip, 0.6).addScaledVector(dir, 0.006), tip], 0.0032, copper));
      }
    }
  }

  /** Put a good bulb in place of the burnt-out one. */
  fixBulb() {
    const l = this.deadBulb;
    if (!l) return;
    l.mat.color.copy(l.color).multiplyScalar(this.spec.lightColor ? 0.75 : 0.4);
    l.mat.roughness = 0.15;
    this.deadBulb = null;
  }

  /** Lights on the board, each once. */
  private get lights() { return [...new Set(this.wires.map((w) => w.light))]; }

  /** Take the old wire (and its crumbly solder) off the board; the caller animates the pieces away. */
  pull(w: Wire): THREE.Group {
    const old = w.body;
    w.body = new THREE.Group();
    this.board.add(w.body);
    w.state = 'empty';
    for (const j of w.joints) j.blob.visible = false;
    return old;
  }

  /** Show the new wire stretched from one end to a point (board space) while it is being dragged. */
  stretch(w: Wire, end: 0 | 1, to: THREE.Vector3) {
    this.clear(w);
    const a = w.joints[end].at;
    if (a.distanceTo(to) < 0.02) return;
    w.body.add(tube(this.path(a, to, w.arch + 0.03), WIRE_R, this.mats.get(w)!));
    const strip = to.clone().sub(a).setLength(0.03);
    w.body.add(tube([to.clone().addScaledVector(OUT, 0.005), to.clone().add(strip).addScaledVector(OUT, 0.002)], WIRE_R * 0.6, copper));
  }

  /** Drop a wire that was let go in the wrong place. */
  drop(w: Wire) { this.clear(w); }

  /** Lay the new wire between its two pads, ready to solder. */
  lay(w: Wire) {
    this.clear(w);
    const [a, b] = w.joints;
    w.body.add(tube(this.path(a.at, b.at, w.arch), WIRE_R, this.mats.get(w)!));
    for (const j of w.joints) {
      // Bare copper end lying on the pad.
      const s = j === a ? 1 : -1;
      const dir = b.at.clone().sub(a.at).normalize().multiplyScalar(0.03 * s);
      w.body.add(tube([j.at.clone().sub(dir).addScaledVector(OUT, 0.006), j.at.clone().add(dir).addScaledVector(OUT, 0.012)], WIRE_R * 0.65, copper));
    }
    w.state = 'loose';
  }

  /** Melt solder onto a joint: the blob grows and spreads with the heat. */
  melt(j: Joint, heat: number) {
    j.heat = heat;
    j.blob.visible = heat > 0.12;
    j.blob.material = solder;
    const k = Math.min(1, heat / 0.6);
    j.blob.scale.set(0.012 + 0.032 * k, 0.012 + 0.032 * k, 0.03 + 0.004 * k);
  }

  /** A joint is finished; returns true if that completes the wire. */
  seal(w: Wire, j: Joint) {
    j.done = true;
    this.melt(j, Math.max(j.heat, 0.6));
    if (w.joints.every((x) => x.done)) { 
      w.state = 'done';
      w.light.on = this.wires.every((x) => x.light !== w.light || x.state === 'done');
      return true;
    }
    return false;
  }

  get left() { return this.wires.filter((w) => w.state !== 'done'); }

  /** Skip straight to working wires (a toy that was already restored). */
  repairAll() {
    this.fixBulb();
    for (const w of this.left) {
      if (w.state === 'broken') {
        const old = this.pull(w);
        old.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        old.removeFromParent();
      }
      this.lay(w);
      for (const j of w.joints) this.seal(w, j);
    }
    this.setPower('show');
  }

  setPower(p: 'off' | 'board' | 'chase' | 'show') { this.power = p; this.t = 0; }

  dispose() {
    for (const m of this.mats.values()) m.dispose();
    for (const l of [...this.lights, ...this.eyes]) { l.mat.dispose(); l.halo.material.dispose(); }
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t, lights = this.lights, n = lights.length;
    lights.forEach((l, i) => {
      let want = 0;
      if (l.on) {
        if (this.power === 'board') want = 1;
        // A lone headlight flashes, then shines steadily.
        else if (n === 1) want = this.power === 'off' ? 0 : this.power === 'chase' && t < 1.2 && Math.floor(t * 8) % 2 ? 0.1 : 1;
        else if (this.power === 'chase') want = Math.floor(t * 8) % n === i ? 1.3 : 0.08;
        // Lights take turns dimming, like an old robot thinking.
        else if (this.power === 'show') want = Math.sin(t * 2.6 - i * 1.5) > -0.35 ? 1 : 0.15;
      }
      this.shine(l, want, dt);
    });
    // The eyes blink every few seconds.
    const eyes = this.power === 'show' ? (t % 3.7 > 3.55 ? 0.1 : 1) : 0;
    for (const e of this.eyes) this.shine(e, eyes, dt);
  }

  private shine(l: Light, want: number, dt: number) {
    l.level += (want - l.level) * damp(18, dt);
    l.mat.emissiveIntensity = l.level * 0.85;
    l.halo.visible = l.level > 0.02;
    l.halo.material.opacity = Math.min(1, l.level * 0.8);
  }
}
