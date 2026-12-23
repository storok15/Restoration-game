import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { damp } from '../util';
import { bench } from './models';
import { Particles } from './particles';
import { Tweens } from './tween';

interface View { target: THREE.Vector3; dist: number; yaw: number; pitch: number }

/** Renderer, scene, lights, garage set and an orbiting camera. */
export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  readonly tweens = new Tweens();
  readonly fine = new Particles(3000, 0.05);
  readonly coarse = new Particles(800, 0.13);
  private ray = new THREE.Raycaster();
  view: View = { target: new THREE.Vector3(0, 1.7, 0), dist: 16, yaw: 0.4, pitch: 0.22 };
  goal: View = { target: new THREE.Vector3(0, 1.7, 0), dist: 16, yaw: 0.4, pitch: 0.22 };
  /** Fraction of the screen height covered by HUD at top and bottom. */
  hudTop = 0.19;
  hudBottom = 0.15;
  /** Camera tilt limits; stages that let you look underneath lower pitchMin. */
  pitchMin = 0.02;
  pitchMax = 0.9;
  private benchTop: THREE.Object3D;
  private pegTools: THREE.Object3D;
  private chests: THREE.Object3D[];
  private fitW = 7;
  private fitH = 5;

  constructor(readonly canvas: HTMLCanvasElement) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    this.renderer = r;

    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.scene.background = new THREE.Color('#1e252e');

    this.scene.add(new THREE.HemisphereLight('#dfe8ff', '#3a2a1a', 0.7));
    const sun = new THREE.DirectionalLight('#fff4e0', 2.4);
    sun.position.set(4, 10, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -7; sc.right = 7; sc.top = 8; sc.bottom = -4; sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight('#9fc0ff', 0.6);
    fill.position.set(-6, 4, 5);
    this.scene.add(fill);

    const b = bench();
    this.benchTop = b.getObjectByName('benchTop')!;
    this.pegTools = b.getObjectByName('pegTools')!;
    this.chests = [b.getObjectByName('chestL')!, b.getObjectByName('chestR')!];
    this.scene.add(b);
    this.scene.add(this.fine.points, this.coarse.points);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frame(this.fitW, this.fitH, this.goal.target, {}, true);
  }

  /** Point the camera so a w×h world-space area around target fits between the HUD bars. */
  frame(w: number, h: number, target: THREE.Vector3, opts: { yaw?: number; pitch?: number } = {}, keepAngles = false) {
    this.fitW = w; this.fitH = h;
    const cam = this.camera;
    const usable = 1 - this.hudTop - this.hudBottom;
    const vt = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const dv = h / 2 / (vt * usable);
    const dh = w / 2 / (vt * cam.aspect);
    this.goal.dist = Math.max(dv, dh) + 1.2;
    // Shift the look-at point so the content sits in the middle of the usable band.
    const shift = (this.hudBottom - this.hudTop) / 2;
    this.goal.target = target.clone().add(new THREE.Vector3(0, -shift * 2 * vt * this.goal.dist, 0));
    if (!keepAngles) {
      // The view can spin round any number of times; go to the nearest matching angle.
      if (opts.yaw !== undefined) this.goal.yaw = opts.yaw + Math.PI * 2 * Math.round((this.view.yaw - opts.yaw) / (Math.PI * 2));
      if (opts.pitch !== undefined) this.goal.pitch = opts.pitch;
    }
  }

  orbit(dx: number, dy: number) {
    this.goal.yaw -= dx * 0.008;
    this.goal.pitch = THREE.MathUtils.clamp(this.goal.pitch + dy * 0.004, this.pitchMin, this.pitchMax);
  }

  update(dt: number) {
    this.tweens.update(dt);
    const k = damp(7, dt);
    const v = this.view, g = this.goal;
    v.target.lerp(g.target, k);
    v.dist += (g.dist - v.dist) * k;
    v.yaw += (g.yaw - v.yaw) * k;
    v.pitch += (g.pitch - v.pitch) * k;
    const c = Math.cos(v.pitch);
    this.camera.position.set(
      v.target.x + Math.sin(v.yaw) * c * v.dist,
      v.target.y + Math.sin(v.pitch) * v.dist,
      v.target.z + Math.cos(v.yaw) * c * v.dist,
    );
    this.camera.lookAt(v.target);
    // Looking up from under the bench: hide the bench top so it doesn't block the view.
    this.benchTop.visible = this.camera.position.y > 0.05;
    // Seen from behind the pegboard the tools would float in the air.
    this.pegTools.visible = this.camera.position.z > -3.9;
    // Looking from either end of the bench, the tool chest there would block the view.
    this.chests[0].visible = this.camera.position.x > -6.6;
    this.chests[1].visible = this.camera.position.x < 6.6;
    this.fine.update(dt);
    this.coarse.update(dt);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  private ndc(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }

  pick(cx: number, cy: number, objects: THREE.Object3D[]): THREE.Intersection | null {
    this.ray.setFromCamera(this.ndc(cx, cy), this.camera);
    const hits = this.ray.intersectObjects(objects.filter((o) => o.visible), true);
    return hits.find((h) => isVisible(h.object)) ?? null;
  }

  /** Where the pointer's ray crosses a plane. */
  pointOn(cx: number, cy: number, plane: THREE.Plane): THREE.Vector3 | null {
    this.ray.setFromCamera(this.ndc(cx, cy), this.camera);
    return this.ray.ray.intersectPlane(plane, new THREE.Vector3());
  }

  /** All visible hits, nearest first. */
  pickAll(cx: number, cy: number, objects: THREE.Object3D[]): THREE.Intersection[] {
    this.ray.setFromCamera(this.ndc(cx, cy), this.camera);
    return this.ray.intersectObjects(objects.filter((o) => o.visible), true).filter((h) => isVisible(h.object));
  }

  /** Turn the view toward a world point's side (nearest way round). */
  faceToward(p: THREE.Vector3) {
    const yaw = Math.atan2(p.x - this.goal.target.x, p.z - this.goal.target.z);
    this.goal.yaw = yaw + Math.PI * 2 * Math.round((this.goal.yaw - yaw) / (Math.PI * 2));
  }

  /** Whether a world point can be seen: nothing in `blockers` sits in front of it. */
  canSee(p: THREE.Vector3, blockers: THREE.Object3D[], tol = 0.08) {
    const cam = this.camera.position;
    const dir = p.clone().sub(cam);
    const d = dir.length();
    this.ray.set(cam, dir.normalize());
    const hit = this.ray.intersectObjects(blockers.filter((o) => o.visible), true).find((h) => isVisible(h.object));
    return !hit || hit.distance > d - tol;
  }

  /** Jump the camera straight to its goal (no glide). */
  snap() {
    this.view = { target: this.goal.target.clone(), dist: this.goal.dist, yaw: this.goal.yaw, pitch: this.goal.pitch };
  }

  /** World point to client (CSS px) coordinates. */
  toClient(v: THREE.Vector3) {
    const r = this.canvas.getBoundingClientRect();
    const p = v.clone().project(this.camera);
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, behind: p.z > 1 };
  }
}

function isVisible(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}
