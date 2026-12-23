import * as THREE from 'three';
import type { Game, Hint, Job, Ptr, Stage } from '../game';
import { airbrush, sandblaster, scraper } from '../three/models';
import { extraColors, owns } from '../save';
import { Node, turnY } from '../truck';
import { progressBar, text, W } from '../ui';
import { damp, dist, Vec } from '../util';

const Z = 1;

const CONFIG: Record<Job, { radius: number; strength: number; label: string; hint: string; bar: string }> = {
  strip: {
    radius: 0.3, strength: 0.35, label: 'Old paint removed', hint: 'Rub the body to scrape off the old paint', bar: '#f87171',
  },
  blast: {
    radius: 0.26, strength: 0.3, label: 'Rust blasted away', hint: 'Sandblast every part down to bare metal', bar: '#fbbf24',
  },
  paint: {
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

/** Tilt limit when turning a part over: a bit past straight up or down. */
const TILT = 1.65;
const X_AXIS = new THREE.Vector3(1, 0, 0);

/**
 * A "rub the part" stage: scrape paint, sandblast or airbrush, on live 3D textures.
 * The parts come one at a time and the player turns the part, not the camera.
 */
export class ScrubStage implements Stage {
  step: number;
  /** Which part of the layout is being worked on. */
  private idx = 0;
  /** Holds the current part at its middle; turning it turns the part. */
  private holder = new THREE.Group();
  private turnGoal = { yaw: 0, tilt: 0 };
  private turnNow = { yaw: 0, tilt: 0 };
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
    this.step = g.stepIndex({ strip: 'Strip', blast: 'Sandblast', paint: 'Paint' }[job]);
    const t = g.truck;
    for (const n of Object.values(t.pieces)) n.group.visible = false;
    t.turntable.visible = false;
    // Kept with the truck, so it goes when the truck does.
    t.bench.add(this.holder);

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
    this.enter(0);
  }

  private get cur(): Node { return this.g.truck.nodes[this.layout[this.idx].id]; }

  /** Bring part i in and hold it up in front of the camera. */
  private enter(i: number) {
    this.idx = i;
    this.praised = false;
    const n = this.cur;
    const size = new THREE.Box3().setFromBufferAttribute(n.mesh.geometry.attributes.position as THREE.BufferAttribute)
      .getBoundingSphere(new THREE.Sphere()).radius;
    // High enough that turning it over never dips it into the bench.
    this.holder.position.set(0, Math.max(this.g.truck.spec.strip.height, size + 0.1), Z);
    this.turnGoal = { yaw: 0, tilt: 0 };
    this.turnNow = { yaw: 0, tilt: 0 };
    this.applyTurn();
    n.group.visible = true;
    n.group.quaternion.copy(turnY(this.layout[i].rot ?? 0));
    this.holder.add(n.group);
    const to = n.center.clone().applyQuaternion(n.group.quaternion).negate();
    n.group.position.copy(to).add(new THREE.Vector3(-6, 6, 0));
    this.g.world.tweens.arc(n.group, to, 0.7, 0.3);
    this.g.world.frame(size * 2.1, size * 1.3, this.holder.position, { yaw: 0, pitch: 0.1 });
    this.measure();
  }

  /** Done with this part: it goes to the bench and the next one comes in. */
  private nextPart() {
    const old = this.cur;
    this.g.truck.bench.attach(old.group);
    const down = old.group.position.clone().add(new THREE.Vector3(6, -1, 0));
    this.g.world.tweens.arc(old.group, down, 0.45, 0.4, () => { old.group.visible = false; });
    this.g.sfx.clunk();
    this.enter(this.idx + 1);
  }

  /** Turn the part by a drag: sideways spins it, up and down rolls it over. */
  spin(dx: number, dy: number) {
    this.turnGoal.yaw += dx * 0.008;
    this.turnGoal.tilt = THREE.MathUtils.clamp(this.turnGoal.tilt - dy * 0.006, -TILT, TILT);
  }

  private applyTurn() {
    const { yaw, tilt } = this.turnNow;
    this.holder.quaternion.setFromAxisAngle(X_AXIS, -tilt).multiply(turnY(yaw));
  }

  /** Turn the part so a side (world direction) faces the camera. */
  private showSide(worldNormal: THREE.Vector3) {
    const n = worldNormal.clone().applyQuaternion(this.holder.quaternion.clone().invert());
    const yaw = -Math.atan2(n.x, n.z);
    this.turnGoal.yaw = yaw + Math.PI * 2 * Math.round((this.turnGoal.yaw - yaw) / (Math.PI * 2));
    this.turnGoal.tilt = THREE.MathUtils.clamp(Math.atan2(-n.y, Math.hypot(n.x, n.z)), -TILT, TILT);
  }

  private get lastPart() { return this.idx >= this.layout.length - 1; }

  instruction() {
    if (this.progress >= 0.995) return this.lastPart ? 'Perfect! Tap Next.' : 'Spotless! Tap Next part.';
    if (this.job !== 'strip') return this.cfg.hint;
    return `Rub the ${this.cur.spec.name} to scrape off the old paint`;
  }

  private get layout() { return this.g.truck.spec.strip.layout; }

  private nodes(): Node[] { return this.layout.map((p) => this.g.truck.nodes[p.id]); }

  /** Share of all the strip parts' surface that is done. */
  private overall() {
    let done = 0, total = 0;
    for (const n of this.nodes()) {
      done += n.surf.doneSamples(this.job);
      total += n.surf.sampleCount;
    }
    return total ? done / total : 1;
  }

  private measure() {
    const n = this.cur;
    this.progress = n.surf.sampleCount ? n.surf.doneSamples(this.job) / n.surf.sampleCount : 1;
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
    const nodes = [this.cur];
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
          color: this.g.truck.spec.oldPaint, life: 1.4, gravity: 9,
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
    const k = damp(9, dt);
    this.turnNow.yaw += (this.turnGoal.yaw - this.turnNow.yaw) * k;
    this.turnNow.tilt += (this.turnGoal.tilt - this.turnNow.tilt) * k;
    this.applyTurn();
    this.recalcT -= dt;
    if (this.dirty && this.recalcT <= 0) {
      this.measure();
      this.recalcT = 0.15;
    }
    if (this.scrubbing) this.poseTool();
  }

  hint(): Hint | null {
    if (this.progress >= PASS) return { text: `Good enough! Tap ${this.lastPart ? 'Next' : 'Next part'}, or keep going for 100%` };
    const spot = findSpot(this.g, [this.cur], this.job);
    if (!spot) return null;
    if (!spot.visible) this.showSide(spot.normal);
    const verb = { strip: 'Scrape', blast: 'Blast', paint: 'Paint' }[this.job];
    return { text: `${verb} here: drag over the marked spot`, at: spot.at };
  }

  next() {
    if (this.progress < PASS) return null;
    if (!this.lastPart) return 'Next part ▶';
    return this.progress >= 0.995 ? 'Next ▶' : 'Good enough ▶';
  }

  /** Next part; returns false after the last one so the game moves on. */
  onNext() {
    if (this.lastPart) return false;
    this.nextPart();
    return true;
  }

  finish() {
    this.g.scores[this.job] = this.overall();
    for (const n of this.nodes()) this.g.truck.bench.attach(n.group);
    this.holder.removeFromParent();
    this.tool.removeFromParent();
    this.g.sfx.hiss(null);
    for (const n of this.nodes()) {
      if (this.job === 'blast') { n.mat.metalness = 0.55; n.mat.roughness = 0.4; }
      if (this.job === 'paint') { n.mat.metalness = 0.15; n.mat.roughness = 0.35; n.mat.clearcoat = 1; }
    }
  }

  hud(ctx: CanvasRenderingContext2D) {
    const label = this.layout.length > 1 ? `Part ${this.idx + 1} of ${this.layout.length}` : this.cfg.label;
    text(ctx, `${label}: ${Math.floor(this.progress * 100)}%`, 40, 212, 20, '#cbd5e1', 'left', '600');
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
    if (this.progress < PASS) text(ctx, `Reach ${PASS * 100}% · drag empty space to turn it over`, W / 2, 1166, 22, 'rgba(255,255,255,0.55)', 'center', '600');
  }
}
