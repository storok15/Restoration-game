import * as THREE from 'three';
import type { Game, Hint, Ptr, Stage } from '../game';
import { DECALS, decalMask, drawDecal } from '../decals';
import { extraColors, owns } from '../save';
import { blastCabinet, blastGun, boothAirbrush, hanger } from '../three/chamber';
import { Node, paintedFinish } from '../truck';
import { sparkle, lock } from '../icons';
import { inRect, progressBar, Rect, text, W } from '../ui';
import { clamp, damp, dist } from '../util';
import { frameTruck } from './apart';
import { COLORS, findSpot, swatchPos } from './scrub';

type BoothJob = 'blast' | 'paint';

/** Booths are built away from the garage bench. */
const CH = new THREE.Vector3(0, 40, -60);
const PASS = 0.85;
const FLIP_BTN = { x: 92, y: 1166 };
const DECAL_BTN = { x: W - 92, y: 1166 };
/** Metallic finish toggle (bought in the shop). */
const METAL_PILL: Rect = { x: 24, y: 244, w: 196, h: 58 };
/** Decal picker: a column of tiles down the right edge of the booth view. */
const TILE = 74;
const tilePos = (i: number) => ({ x: W - 58, y: 292 + i * (TILE + 12) });
const DECAL_SIZES = [0.65, 1, 1.45];
const SIZE_NAMES = ['S', 'M', 'L'];
const WINDOW = { x: 14, y: 238, w: 692, h: 750 };

const JOBS = {
  blast: { step: 'Sandblast', radius: 0.26, strength: 0.3, bar: '#fbbf24', bg: '#b4a382', verb: 'Sandblast', goal: 'down to bare metal', enter: 'Into the blast cabinet!' },
  paint: { step: 'Paint', radius: 0.3, strength: 0.3, bar: '#60a5fa', bg: '#d7dbe0', verb: 'Airbrush', goal: 'all over', enter: 'Into the paint booth!' },
} as const;

/**
 * One part at a time, hanging from a swivel hook inside a booth: the sandblast cabinet or the
 * paint booth. Drag on the part to work on it; drag beside it to spin it and look over or under it.
 */
export class BoothStage implements Stage {
  step: number;
  private cfg: (typeof JOBS)[BoothJob];
  private idx = 0;
  private cur!: Node;
  private yaw = 0;
  private goalYaw = 0;
  private viewPitch = 0.16;
  private lift = 0;
  private R = 1;
  private s = 1;
  private progress = 0;
  private dirty = false;
  private recalcT = 0;
  private praised = false;
  private working = false;
  private last: Ptr | null = null;
  private rotating: Ptr | null = null;
  private turnedOnce = false;
  private hit = new THREE.Vector3();
  private hitN = new THREE.Vector3();
  private hasHit = false;
  private readonly room: THREE.Group;
  private readonly tool: THREE.Group;
  private readonly cupPaint: THREE.MeshStandardMaterial | null = null;
  private readonly table = hanger();
  private readonly savedBg: THREE.Color | THREE.Texture | null;
  private readonly savedFog: THREE.Fog | THREE.FogExp2 | null;
  private readonly fog: THREE.Fog;
  private box = new THREE.Box3();
  /** Metal parts, in the order they go through the booth. */
  private get order() { return this.g.truck.spec.pieces.filter((p) => p.kind === 'metal').map((p) => p.id); }
  private frames = 0;
  private finished = false;
  private colors = [...COLORS, ...extraColors()];
  private color = COLORS[0];
  private swatchR = 28;
  private decalMode = false;
  private decal = 0;
  private decalSize = 1;
  private decalsPlaced = 0;
  private metallic = false;

  constructor(private g: Game, private job: BoothJob) {
    this.cfg = JOBS[job];
    this.step = g.stepIndex(this.cfg.step);
    if (this.colors.length > 8) this.swatchR = 24;
    const w = g.world, t = g.truck;
    this.room = blastCabinet(job);
    if (job === 'blast') this.tool = blastGun();
    else {
      const a = boothAirbrush();
      this.tool = a.group;
      this.cupPaint = a.paint;
      this.cupPaint.color.set(this.color);
    }
    this.savedBg = w.scene.background as THREE.Color;
    this.savedFog = w.scene.fog;
    this.fog = new THREE.Fog(this.cfg.bg, 10, 60);
    w.scene.background = new THREE.Color(this.cfg.bg);
    w.scene.fog = this.fog;
    this.room.position.copy(CH);
    w.scene.add(this.room, this.tool, this.table);
    for (const pc of Object.values(t.pieces)) pc.group.visible = false;
    t.turntable.visible = false;
    this.enter(0);
    this.yaw = this.goalYaw;
    this.lift = 0;
    this.pose(1);
    w.snap();
    g.toast(this.cfg.enter);
  }

  private enter(i: number) {
    this.idx = i;
    const n = this.g.truck.nodes[this.order[i]];
    this.cur = n;
    n.group.visible = true;
    n.mesh.geometry.computeBoundingSphere();
    this.R = n.mesh.geometry.boundingSphere!.radius;
    this.s = clamp(this.R / 2.6, 0.42, 0.85);
    this.tool.scale.setScalar(this.s);
    this.table.scale.setScalar(clamp(this.R * 0.5, 0.5, 1.2));
    this.goalYaw = this.yaw = this.g.truck.pieces[n.id].spec.boothYaw ?? 0;
    this.lift = this.R * 3;
    this.praised = false;
    this.g.world.frame(this.R * 2.3, this.R * 2.3, CH, { yaw: 0, pitch: this.viewPitch });
    this.fog.near = this.g.world.goal.dist + this.R;
    this.fog.far = this.fog.near + 45;
    this.measure();
  }

  private nextPart() {
    const old = this.cur;
    this.finishPart(old);
    const down = old.group.position.clone().add(new THREE.Vector3(0, this.R * 7, 0));
    this.g.world.tweens.arc(old.group, down, 0.45, 0, () => { if (!this.finished) old.group.visible = false; });
    this.g.sfx.clunk();
    this.enter(this.idx + 1);
  }

  private finishPart(n: Node) {
    if (this.job === 'blast') { n.mat.metalness = 0.55; n.mat.roughness = 0.4; }
    else paintedFinish(n.mat);
  }

  /** The part sits on the turntable at the booth center. */
  private pose(k: number) {
    this.yaw += (this.goalYaw - this.yaw) * k;
    this.lift += (0 - this.lift) * k * 0.8;
    const n = this.cur;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    n.group.quaternion.copy(q);
    n.group.position.copy(CH).add(new THREE.Vector3(0, this.lift, 0)).sub(n.center.clone().applyQuaternion(q));
    n.group.updateMatrixWorld(true);
    this.box.setFromObject(n.mesh);
    this.table.position.set(CH.x, this.box.max.y, CH.z);
    this.table.rotation.y = this.yaw;
    this.g.world.goal.pitch = this.viewPitch;
  }

  private poseTool(k: number) {
    const cam = this.g.world.camera;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    let P: THREE.Vector3, D: THREE.Vector3, d: number;
    if (this.working && this.hasHit) {
      P = this.hit;
      const toCam = cam.position.clone().sub(P).normalize();
      D = toCam.multiplyScalar(0.85).addScaledVector(right, 0.55).addScaledVector(up, -0.15).addScaledVector(this.hitN, 0.35).normalize();
      d = (this.job === 'blast' ? 1.5 : 1.1) * this.s;
    } else {
      // Resting low on the right, aimed at the part.
      P = CH.clone().add(new THREE.Vector3(0, this.lift, 0));
      const toCam = cam.position.clone().sub(P).normalize();
      const off = right.clone().multiplyScalar(0.62 * this.R).addScaledVector(up, -0.3 * this.R).addScaledVector(toCam, 0.7 * this.R);
      d = off.length();
      D = off.normalize();
    }
    const tip = P.clone().addScaledVector(D, d);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), D);
    this.tool.position.lerp(tip, k);
    this.tool.quaternion.slerp(q, k);
  }

  instruction() {
    if (this.decalMode) return `Tap the part to add ${DECALS[this.decal].name}`;
    if (this.progress >= 0.995) return this.idx < this.order.length - 1 ? 'Spotless! Tap Next part.' : 'All parts done!';
    if (this.job === 'paint' && this.progress === 0 && this.idx === 0) return 'Pick a color, then airbrush the body';
    return `${this.cfg.verb} the ${this.cur.spec.name} ${this.cfg.goal}`;
  }

  private measure() {
    const s = this.cur.surf;
    this.progress = s.sampleCount ? s.doneSamples(this.job) / s.sampleCount : 1;
    this.dirty = false;
    if (this.progress >= 0.995 && !this.praised) {
      this.praised = true;
      this.g.sfx.tada();
      this.g.toast('Flawless!');
    }
  }

  down(p: Ptr) {
    if (dist(p, FLIP_BTN) < 52) {
      this.goalYaw += Math.PI;
      this.turnedOnce = true;
      this.g.sfx.pick();
      return true;
    }
    if (this.job === 'paint') {
      if (inRect(p, METAL_PILL)) {
        if (!owns('metallic-finish')) {
          this.g.sfx.clunk();
          this.g.toast('Metallic Finish is in the shop (earn 5 stars first)');
        } else {
          this.metallic = !this.metallic;
          if (this.cupPaint) {
            this.cupPaint.metalness = this.metallic ? 0.9 : 0;
            this.cupPaint.roughness = this.metallic ? 0.25 : 0.5;
          }
          this.g.sfx.pick();
          this.g.toast(this.metallic ? 'Metallic paint: sparkly metal flake!' : 'Regular gloss paint');
        }
        return true;
      }
      if (dist(p, DECAL_BTN) < 52) {
        this.decalMode = !this.decalMode;
        this.g.sfx.pick();
        if (this.decalMode && !this.decalsPlaced) this.g.toast('Pick a decal and a color, then tap the part');
        return true;
      }
      if (this.decalMode) {
        for (let i = 0; i < DECALS.length; i++) {
          const c = tilePos(i);
          if (Math.abs(p.x - c.x) < TILE / 2 + 4 && Math.abs(p.y - c.y) < TILE / 2 + 4) {
            // Tapping the chosen decal again changes its size.
            if (this.decal === i) this.decalSize = (this.decalSize + 1) % DECAL_SIZES.length;
            this.decal = i;
            this.g.sfx.pick();
            return true;
          }
        }
      }
      for (let i = 0; i < this.colors.length; i++) {
        if (dist(p, swatchPos(i, this.colors.length)) < this.swatchR + 6) {
          this.color = this.colors[i];
          this.cupPaint?.color.set(this.color);
          this.g.sfx.pick();
          return true;
        }
      }
    }
    if (this.decalMode) {
      if (this.stickDecal(p)) {
        this.working = true;
        this.g.sfx.hiss('spray');
        return true;
      }
      this.rotating = p;
      return true;
    }
    if (this.stampAt(p)) {
      this.working = true;
      this.last = p;
      this.g.sfx.hiss(this.job === 'blast' ? 'blast' : 'spray');
      return true;
    }
    // Dragging beside the part spins it on its hook (sideways) and tilts the view over or under it.
    this.rotating = p;
    return true;
  }

  move(p: Ptr) {
    if (this.working && this.decalMode) return;
    if (this.working && this.last) {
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
    } else if (this.rotating) {
      this.goalYaw += (p.x - this.rotating.x) * 0.012;
      this.viewPitch = clamp(this.viewPitch + (p.y - this.rotating.y) * 0.004, -1.1, 1.1);
      if (Math.abs(this.goalYaw - (this.g.truck.pieces[this.cur.id].spec.boothYaw ?? 0)) > 1) this.turnedOnce = true;
      this.rotating = p;
    }
  }

  up() {
    if (this.working) { this.g.sfx.hiss(null); this.measure(); }
    this.working = false;
    this.hasHit = false;
    this.last = null;
    this.rotating = null;
  }

  private stampAt(p: Ptr): boolean {
    const n = this.cur;
    const hit = this.g.world.pick(p.cx, p.cy, [n.mesh]);
    if (!hit || !hit.face) { this.hasHit = false; return false; }
    const lp = n.mesh.worldToLocal(hit.point.clone());
    let { radius: r, strength } = this.cfg;
    if (this.job === 'blast') {
      if (owns('turbo-blaster')) strength *= 1.4;
      n.surf.erase(['old', 'rust'], lp, hit.face.normal, r, strength);
    } else {
      if (owns('wide-nozzle')) r *= 1.3;
      n.surf.spray(lp, hit.face.normal, r, strength, this.color, this.metallic);
    }
    this.dirty = true;
    this.hasHit = true;
    this.hit.copy(hit.point);
    this.hitN.copy(hit.face.normal).transformDirection(n.mesh.matrixWorld);
    if (this.hitN.dot(this.g.world.camera.position.clone().sub(hit.point)) < 0) this.hitN.negate();
    this.spray(true);
    return true;
  }

  /** Spray the chosen decal through its stencil where the player tapped, upright on screen. */
  private stickDecal(p: Ptr): boolean {
    const n = this.cur, mesh = n.mesh;
    const hit = this.g.world.pick(p.cx, p.cy, [mesh]);
    if (!hit || !hit.face) { this.hasHit = false; return false; }
    const cam = this.g.world.camera;
    const lp = mesh.worldToLocal(hit.point.clone());
    const nrm = hit.face.normal.clone();
    const camLocal = mesh.worldToLocal(cam.position.clone());
    if (nrm.dot(camLocal.sub(lp)) < 0) nrm.negate();
    const inv = mesh.matrixWorld.clone().invert();
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).transformDirection(inv);
    right.addScaledVector(nrm, -right.dot(nrm)).normalize();
    const up = nrm.clone().cross(right).normalize();
    const d = DECALS[this.decal];
    const h = clamp(this.R * 0.3, 0.2, 0.75) * DECAL_SIZES[this.decalSize] / mesh.matrixWorld.getMaxScaleOnAxis();
    const w = h * d.aspect;
    if (!n.surf.stamp(lp, nrm, right, up, w, h, decalMask(d), this.color, this.metallic)) return false;
    this.decalsPlaced++;
    this.dirty = true;
    this.hasHit = true;
    this.hit.copy(hit.point);
    this.hitN.copy(nrm).transformDirection(mesh.matrixWorld);
    for (let i = 0; i < 6; i++) this.spray(true);
    return true;
  }

  private spray(onPart: boolean) {
    const w = this.g.world;
    const rnd = (a: number) => (Math.random() - 0.5) * a;
    const tip = this.tool.position;
    const blast = this.job === 'blast';
    const speed = blast ? 9 : 4;
    for (let i = 0; i < (blast ? 3 : 2); i++) {
      const target = this.hit.clone().add(new THREE.Vector3(rnd(0.3), rnd(0.3), rnd(0.3)));
      const v = target.sub(tip);
      const len = v.length();
      w.fine.spawn({ pos: tip.clone(), vel: v.normalize().multiplyScalar(speed), life: len / speed, color: blast ? '#efdcae' : this.color, alpha: blast ? 0.9 : 0.7 });
    }
    if (blast && onPart && Math.random() < 0.6) {
      w.coarse.spawn({
        pos: this.hit.clone(),
        vel: this.hitN.clone().multiplyScalar(1.2).add(new THREE.Vector3(rnd(2), Math.random(), rnd(1))),
        color: '#8f4a1e', life: 0.7, alpha: 0.6, gravity: 4,
      });
    }
  }

  update(dt: number) {
    this.recalcT -= dt;
    if (this.dirty && this.recalcT <= 0) { this.measure(); this.recalcT = 0.15; }
    this.pose(damp(10, dt));
    this.poseTool(this.frames++ < 2 ? 1 : damp(this.working ? 18 : 6, dt));
    if (this.working && this.hasHit && Math.random() < 0.5) this.spray(false);
    if (this.job === 'blast' && Math.random() < dt * 30) {
      // Grit hanging in the cabinet air.
      const r = this.R * 1.8;
      this.g.world.fine.spawn({
        pos: CH.clone().add(new THREE.Vector3((Math.random() - 0.5) * r * 2, (Math.random() - 0.5) * r * 1.5, (Math.random() - 0.3) * r)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.15 - Math.random() * 0.2, 0),
        color: '#e8dcc0', life: 2.2, alpha: 0.35,
      });
    }
  }

  hud(ctx: CanvasRenderingContext2D) {
    if (this.job === 'blast') this.windowFrame(ctx);
    text(ctx, `Part ${this.idx + 1} of ${this.order.length}: ${Math.floor(this.progress * 100)}%`, 40, 212, 20, '#cbd5e1', 'left', '600');
    progressBar(ctx, { x: 360, y: 202, w: 320, h: 20 }, this.progress, this.cfg.bar);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(360 + 320 * PASS, 198, 3, 28);
    if (this.job === 'blast') {
      // Parts tracker under the window.
      const gap = 40, x0 = W / 2 - (gap * (this.order.length - 1)) / 2;
      for (let i = 0; i < this.order.length; i++) {
        ctx.fillStyle = i < this.idx ? '#22c55e' : i === this.idx ? '#fbbf24' : 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(x0 + i * gap, 1034, i === this.idx ? 10 : 7, 0, Math.PI * 2); ctx.fill();
      }
    } else {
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
    // Flip button.
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.beginPath(); ctx.arc(FLIP_BTN.x, FLIP_BTN.y, 48, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '↻', FLIP_BTN.x, FLIP_BTN.y - 8, 40, '#fde68a', 'center', '800');
    text(ctx, 'Flip', FLIP_BTN.x, FLIP_BTN.y + 26, 18, '#fde68a', 'center', '700');
    if (this.job === 'paint') { this.decalHud(ctx); this.metalHud(ctx); }
    if (this.progress < PASS) {
      const verb = this.job === 'blast' ? 'blast' : 'paint';
      const hint = this.decalMode ? 'Tap the part to stick it on'
        : this.turnedOnce ? `Drag on the part to ${verb} it` : this.job === 'paint' ? 'Drag beside the part to spin it' : 'Drag beside the part to spin it or look underneath';
      text(ctx, hint, this.job === 'paint' ? W / 2 : W / 2 + 50, 1166, 21, 'rgba(255,255,255,0.6)', 'center', '600');
    }
  }

  private metalHud(ctx: CanvasRenderingContext2D) {
    const r = METAL_PILL, owned = owns('metallic-finish'), on = this.metallic;
    ctx.fillStyle = on ? '#e2e8f0' : 'rgba(15,23,42,0.85)';
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
    ctx.strokeStyle = on ? '#fff' : owned ? '#94a3b8' : 'rgba(148,163,184,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (owned) sparkle(ctx, r.x + 32, r.y + r.h / 2, 40);
    else lock(ctx, r.x + 32, r.y + r.h / 2 - 2, 30);
    text(ctx, on ? 'Metallic ON' : 'Metallic', r.x + 58, r.y + r.h / 2 + 1, 22, on ? '#0f172a' : owned ? '#e2e8f0' : 'rgba(226,232,240,0.55)', 'left', '800');
  }

  /** Decals button, and the picker column while decal mode is on. */
  private decalHud(ctx: CanvasRenderingContext2D) {
    const on = this.decalMode;
    ctx.fillStyle = on ? '#fbbf24' : 'rgba(15,23,42,0.85)';
    ctx.beginPath(); ctx.arc(DECAL_BTN.x, DECAL_BTN.y, 48, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (on) {
      text(ctx, '✎', DECAL_BTN.x, DECAL_BTN.y - 8, 36, '#1f1300', 'center', '800');
      text(ctx, 'Spray', DECAL_BTN.x, DECAL_BTN.y + 26, 18, '#1f1300', 'center', '800');
    } else {
      drawDecal(ctx, DECALS[0], DECAL_BTN.x, DECAL_BTN.y - 10, 46, '#f97316');
      text(ctx, 'Decals', DECAL_BTN.x, DECAL_BTN.y + 26, 18, '#fde68a', 'center', '700');
    }
    if (!on) return;
    for (let i = 0; i < DECALS.length; i++) {
      const c = tilePos(i), sel = i === this.decal;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.beginPath(); ctx.roundRect(c.x - TILE / 2, c.y - TILE / 2, TILE, TILE, 14); ctx.fill();
      ctx.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = sel ? 5 : 2;
      ctx.stroke();
      drawDecal(ctx, DECALS[i], c.x, c.y, TILE - 18, this.color === '#16161a' ? '#f1f1f1' : this.color);
      if (sel) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(c.x - TILE / 2 + 4, c.y - TILE / 2 + 4, 15, 0, Math.PI * 2); ctx.fill();
        text(ctx, SIZE_NAMES[this.decalSize], c.x - TILE / 2 + 4, c.y - TILE / 2 + 5, 17, '#1f1300', 'center', '800');
      }
    }
  }

  /** Steel frame and gasket of the cabinet's viewing window, with a little grit on the glass. */
  private windowFrame(ctx: CanvasRenderingContext2D) {
    const r = WINDOW;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-2000, 226, W + 4000, 3000);
    ctx.roundRect(r.x, r.y, r.w, r.h, 34);
    ctx.fillStyle = '#2f343b';
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 34);
    ctx.strokeStyle = '#0b0c0e';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.clip();
    for (const [cx, cy, rad] of [[r.x, r.y + r.h, 260], [r.x + r.w, r.y + r.h, 220], [r.x + r.w, r.y, 140]] as const) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, 'rgba(205,185,140,0.35)');
      g.addColorStop(1, 'rgba(205,185,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    ctx.restore();
    ctx.fillStyle = '#6b7280';
    for (const x of [30, W - 30]) for (const y of [254, 972]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
  }

  hint(): Hint | null {
    if (this.progress >= PASS) return { text: 'Good enough! Tap Next part, or keep going for 100%' };
    const spot = findSpot(this.g, [this.cur], this.job);
    if (!spot) return null;
    const verb = this.job === 'blast' ? 'Blast' : 'Paint';
    if (!spot.visible) {
      if (spot.normal.y > 0.5) { this.viewPitch = 0.75; return { text: `Looking down on it: ${verb.toLowerCase()} the top`, at: spot.at }; }
      if (spot.normal.y < -0.5) { this.viewPitch = -0.8; return { text: `Looking underneath: ${verb.toLowerCase()} the bottom`, at: spot.at }; }
      this.goalYaw += Math.PI;
      return { text: `Turned it round: the other side still needs work` };
    }
    return { text: `${verb} here: drag over the marked spot`, at: spot.at };
  }

  next() {
    if (this.progress < PASS) return null;
    return this.idx < this.order.length - 1 ? 'Next part ▶' : 'Done ▶';
  }

  /** Next part in the booth; returns false after the last one so the game moves on. */
  onNext() {
    if (this.idx >= this.order.length - 1) return false;
    this.nextPart();
    return true;
  }

  finish() {
    this.finished = true;
    const w = this.g.world, t = this.g.truck;
    let done = 0, total = 0;
    for (const id of this.order) {
      const n = t.nodes[id];
      done += n.surf.doneSamples(this.job);
      total += n.surf.sampleCount;
      this.finishPart(n);
      n.group.visible = false;
      n.group.position.copy(n.home);
      n.group.quaternion.copy(n.homeQuat);
    }
    this.g.scores[this.job] = total ? done / total : 1;
    this.g.sfx.hiss(null);
    this.room.removeFromParent();
    this.tool.removeFromParent();
    this.table.removeFromParent();
    w.scene.background = this.savedBg;
    w.scene.fog = this.savedFog;
    frameTruck(this.g);
    w.snap();
  }
}
