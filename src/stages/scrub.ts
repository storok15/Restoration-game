import * as THREE from 'three';
import type { Game, Hint, Job, Ptr, Stage } from '../game';
import { airbrush, sandblaster, scraper } from '../three/models';
import { extraColors, owns } from '../save';
import { Node, OLD_PAINT, PartId, WHEEL_IDS } from '../truck';
import { progressBar, text, W } from '../ui';
import { dist, Vec } from '../util';

interface Place { id: PartId; x: number; y: number; rot?: number }

const Z = 1;
const ALL: Place[] = [
  { id: 'body', x: 0, y: 4.3 },
  { id: 'chassis', x: 0, y: 2.72 },
  { id: 'bumperF', x: -1.15, y: 1.82, rot: -Math.PI / 2 },
  { id: 'bumperR', x: 1.15, y: 1.82, rot: Math.PI / 2 },
  ...WHEEL_IDS.map((id, i) => ({ id, x: -1.8 + i * 1.2, y: 1.0 })),
];

const CONFIG: Record<Job, { layout: Place[]; frame: [number, number, number]; radius: number; strength: number; label: string; hint: string; bar: string }> = {
  strip: {
    layout: [{ id: 'body', x: 0, y: 2.4 }], frame: [5.3, 2.8, 2.4],
    radius: 0.3, strength: 0.35, label: 'Old paint removed', hint: 'Rub the body to scrape off the old paint', bar: '#f87171',
  },
  blast: {
    layout: ALL, frame: [4.9, 4.9, 2.65],
    radius: 0.26, strength: 0.3, label: 'Rust blasted away', hint: 'Sandblast every part down to bare metal', bar: '#fbbf24',
  },
  paint: {
    layout: ALL, frame: [4.9, 4.9, 2.65],
    radius: 0.3, strength: 0.3, label: 'Painted', hint: 'Pick a color and airbrush every part', bar: '#60a5fa',
  },
};

/**
 * A spot on one of the nodes that still needs work, preferring one the camera can see.
 * Returns the world point, its world normal and whether it is in view.
 */
export function findSpot(g: Game, nodes: Node[], job: Job): { at: THREE.Vector3; normal: THREE.Vector3; visible: boolean } | null {
  const cam = g.world.camera.position;
  const lp = new THREE.Vector3(), ln = new THREE.Vector3();
  let fallback: { at: THREE.Vector3; normal: THREE.Vector3; visible: boolean } | null = null;
  for (const n of nodes) {
    const list = n.surf.undone(job, 300);
    for (let k = 0; k < list.length; k += Math.max(1, Math.floor(list.length / 40))) {
      n.surf.texel(list[k], lp, ln);
      const at = n.mesh.localToWorld(lp.clone());
      const normal = ln.clone().transformDirection(n.mesh.matrixWorld);
      fallback ??= { at, normal, visible: false };
      if (normal.dot(cam.clone().sub(at)) <= 0) continue;
      if (g.world.canSee(at, nodes.map((x) => x.mesh), 0.12)) return { at, normal, visible: true };
    }
  }
  return fallback;
}

export const COLORS = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#1d4ed8', '#7b2cbf', '#16161a', '#f1f1f1'];
/** Swatch centers: 8 fit on one row; bought colors make it a second row. */
export function swatchPos(i: number, n: number): Vec {
  const perRow = n > 8 ? Math.ceil(n / 2) : n;
  const row = Math.floor(i / perRow), col = i % perRow;
  const gap = Math.min(80, 600 / Math.max(1, perRow - 1));
  const x0 = W / 2 - (gap * (perRow - 1)) / 2;
  return { x: x0 + col * gap, y: n > 8 ? 1024 + row * 58 : 1048 };
}
const PASS = 0.85;

/** A "rub the part" stage: scrape paint, sandblast or airbrush, on live 3D textures. */
export class ScrubStage implements Stage {
  step: number;
  private cfg: (typeof CONFIG)[Job];
  private scrubbing = false;
  private last: Ptr | null = null;
  private progress = 0;
  private recalcT = 0;
  private dirty = true;
  private colors = [...COLORS, ...extraColors()];
  private color = COLORS[0];
  private swatchR = 28;
  private praised = false;
  private tool: THREE.Group;
  private cupPaint: THREE.MeshStandardMaterial | null = null;
  private tipOffset: number;
  private hitPoint = new THREE.Vector3();
  private hitNormal = new THREE.Vector3();

  constructor(private g: Game, private job: Job) {
    this.cfg = CONFIG[job];
    if (this.colors.length > 8) this.swatchR = 24;
    this.step = { strip: 2, blast: 3, paint: 4 }[job];
    const t = g.truck;
    for (const n of Object.values(t.pieces)) n.group.visible = false;
    t.stands.visible = false;
    this.cfg.layout.forEach((pl, i) => {
      const n = t.nodes[pl.id];
      n.group.visible = true;
      n.group.rotation.set(0, pl.rot ?? 0, 0);
      if (job === 'strip') n.group.position.set(-6, 6, Z);
      t.placeCenter(pl.id, new THREE.Vector3(pl.x, pl.y, Z), 0.7 + i * 0.06, 0.3);
    });
    const [fw, fh, fy] = this.cfg.frame;
    g.world.frame(fw, fh, new THREE.Vector3(0, fy, Z), { yaw: 0, pitch: 0.1 });
    g.world.pitchMin = -1.1;

    if (job === 'strip') { this.tool = scraper(); this.tipOffset = 0; }
    else if (job === 'blast') { this.tool = sandblaster(); this.tipOffset = 0.6; }
    else {
      const a = airbrush();
      this.tool = a.group;
      this.cupPaint = a.paint;
      this.tipOffset = 0.42;
    }
    this.tool.visible = false;
    g.world.scene.add(this.tool);
    this.measure();
  }

  instruction() {
    return this.progress >= 0.995 ? 'Perfect! Tap Next.' : this.cfg.hint;
  }

  private nodes(): Node[] { return this.cfg.layout.map((p) => this.g.truck.nodes[p.id]); }

  private measure() {
    let done = 0, total = 0;
    for (const n of this.nodes()) {
      done += n.surf.doneSamples(this.job);
      total += n.surf.sampleCount;
    }
    this.progress = total ? done / total : 1;
    this.dirty = false;
    if (this.progress >= 0.995 && !this.praised) {
      this.praised = true;
      this.g.toast('Flawless!');
      this.g.sfx.tada();
    }
  }

  down(p: Ptr) {
    if (this.job === 'paint') {
      for (let i = 0; i < this.colors.length; i++) {
        if (dist(p, swatchPos(i, this.colors.length)) < this.swatchR + 6) {
          this.color = this.colors[i];
          this.cupPaint?.color.set(this.color);
          this.g.sfx.pick();
          return true;
        }
      }
    }
    if (!this.stampAt(p)) return false;
    this.scrubbing = true;
    this.last = p;
    this.tool.visible = true;
    this.g.sfx.hiss(this.job === 'strip' ? 'scrape' : this.job === 'blast' ? 'blast' : 'spray');
    return true;
  }

  move(p: Ptr) {
    if (!this.scrubbing || !this.last) return;
    const d = Math.hypot(p.cx - this.last.cx, p.cy - this.last.cy);
    const n = Math.max(1, Math.ceil(d / 6));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      this.stampAt({
        x: this.last.x + (p.x - this.last.x) * k, y: this.last.y + (p.y - this.last.y) * k,
        cx: this.last.cx + (p.cx - this.last.cx) * k, cy: this.last.cy + (p.cy - this.last.cy) * k,
      });
    }
    this.last = p;
  }

  up() {
    this.scrubbing = false;
    this.last = null;
    this.tool.visible = false;
    this.g.sfx.hiss(null);
    this.measure();
  }

  private stampAt(p: Ptr): boolean {
    const nodes = this.nodes();
    const hit = this.g.world.pick(p.cx, p.cy, nodes.map((n) => n.mesh));
    if (!hit || !hit.face) return false;
    const node = nodes.find((n) => n.mesh === hit.object)!;
    const lp = node.mesh.worldToLocal(hit.point.clone());
    const ln = hit.face.normal;
    let { radius: r, strength } = this.cfg;
    if (this.job === 'paint' && owns('wide-nozzle')) r *= 1.3;
    if (this.job === 'blast' && owns('turbo-blaster')) strength *= 1.4;
    if (this.job === 'strip' && owns('power-scraper')) strength *= 1.4;
    if (this.job === 'strip') node.surf.erase(['old'], lp, ln, r, strength);
    else if (this.job === 'blast') node.surf.erase(['old', 'rust'], lp, ln, r, strength);
    else node.surf.spray(lp, ln, r, strength, this.color);
    this.dirty = true;
    this.hitPoint.copy(hit.point);
    this.hitNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    const toCam = this.g.world.camera.position.clone().sub(hit.point);
    if (this.hitNormal.dot(toCam) < 0) this.hitNormal.negate();
    this.particles(true);
    return true;
  }

  /** Aim the tool at the last hit point from a comfortable angle. */
  private poseTool() {
    const cam = this.g.world.camera;
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const n = this.hitNormal;
    const dir = this.job === 'strip'
      ? n.clone().multiplyScalar(0.55).addScaledVector(up, 0.8).addScaledVector(right, 0.25).normalize()
      : n.clone().addScaledVector(up, 0.45).addScaledVector(right, 0.55).normalize();
    this.tool.position.copy(this.hitPoint).addScaledVector(dir, this.tipOffset);
    this.tool.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    if (this.job === 'strip') this.tool.rotateZ(Math.sin(this.g.time * 30) * 0.05);
    return dir;
  }

  private particles(onPart: boolean) {
    const w = this.g.world;
    const dir = this.poseTool();
    const P = this.hitPoint, n = this.hitNormal;
    const rnd = (a: number) => (Math.random() - 0.5) * a;
    if (this.job === 'strip') {
      if (onPart && Math.random() < 0.7) {
        w.coarse.spawn({
          pos: P.clone().add(new THREE.Vector3(rnd(0.2), rnd(0.2), 0)),
          vel: n.clone().multiplyScalar(1 + Math.random()).add(new THREE.Vector3(rnd(1.5), 0.5 + Math.random(), rnd(0.5))),
          color: OLD_PAINT, life: 1.4, gravity: 9,
        });
      }
    } else {
      const tip = this.tool.position;
      const speed = this.job === 'blast' ? 9 : 4;
      const count = this.job === 'blast' ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const target = P.clone().add(new THREE.Vector3(rnd(0.3), rnd(0.3), rnd(0.3)));
        const v = target.sub(tip);
        const len = v.length();
        w.fine.spawn({
          pos: tip.clone(), vel: v.normalize().multiplyScalar(speed), life: len / speed,
          color: this.job === 'blast' ? '#efdcae' : this.color, alpha: this.job === 'blast' ? 0.9 : 0.7,
        });
      }
      if (this.job === 'blast' && onPart && Math.random() < 0.6) {
        w.coarse.spawn({
          pos: P.clone(), vel: n.clone().multiplyScalar(1.2).add(new THREE.Vector3(rnd(2), Math.random(), rnd(1))).addScaledVector(dir, 0.2),
          color: '#8f4a1e', life: 0.7, alpha: 0.6,
        });
      }
    }
  }

  update(dt: number) {
    this.recalcT -= dt;
    if (this.dirty && this.recalcT <= 0) {
      this.measure();
      this.recalcT = 0.15;
    }
    if (this.scrubbing) this.poseTool();
  }

  hint(): Hint | null {
    if (this.progress >= PASS) return { text: 'Good enough! Tap Next, or keep going for 100%' };
    const spot = findSpot(this.g, this.nodes(), this.job);
    if (!spot) return null;
    if (!spot.visible) {
      this.g.world.faceToward(spot.at.clone().addScaledVector(spot.normal, 3));
      if (spot.normal.y > 0.5) this.g.world.goal.pitch = 0.7;
      if (spot.normal.y < -0.5) this.g.world.goal.pitch = -0.8;
    }
    const verb = { strip: 'Scrape', blast: 'Blast', paint: 'Paint' }[this.job];
    return { text: `${verb} here: drag over the marked spot`, at: spot.at };
  }

  next() {
    if (this.progress < PASS) return null;
    return this.progress >= 0.995 ? 'Next ▶' : 'Good enough ▶';
  }

  finish() {
    this.g.world.pitchMin = 0.02;
    this.g.world.goal.pitch = Math.max(this.g.world.goal.pitch, 0.1);
    this.g.scores[this.job] = this.progress;
    this.tool.removeFromParent();
    this.g.sfx.hiss(null);
    for (const n of this.nodes()) {
      if (this.job === 'blast') { n.mat.metalness = 0.55; n.mat.roughness = 0.4; }
      if (this.job === 'paint') { n.mat.metalness = 0.15; n.mat.roughness = 0.35; n.mat.clearcoat = 1; }
    }
  }

  hud(ctx: CanvasRenderingContext2D) {
    text(ctx, `${this.cfg.label}: ${Math.floor(this.progress * 100)}%`, 40, 212, 20, '#cbd5e1', 'left', '600');
    progressBar(ctx, { x: 360, y: 202, w: 320, h: 20 }, this.progress, this.cfg.bar);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(360 + 320 * PASS, 198, 3, 28);
    if (this.job === 'paint') {
      for (let i = 0; i < this.colors.length; i++) {
        const c = swatchPos(i, this.colors.length);
        ctx.fillStyle = this.colors[i];
        ctx.beginPath(); ctx.arc(c.x, c.y, this.swatchR, 0, Math.PI * 2); ctx.fill();
        const sel = this.colors[i] === this.color;
        ctx.strokeStyle = sel ? '#fff' : 'rgba(0,0,0,0.5)';
        ctx.lineWidth = sel ? 6 : 3;
        ctx.stroke();
      }
    }
    if (this.progress < PASS) text(ctx, `Reach ${PASS * 100}% · drag empty space to turn it or look underneath`, W / 2, 1166, 22, 'rgba(255,255,255,0.55)', 'center', '600');
  }
}
