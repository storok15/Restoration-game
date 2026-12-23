// The steam engine's test run, after the rebuild: oil the moving parts, lay a loop of track and drive it.
import * as THREE from 'three';
import type { Game, Hint, Ptr, Stage } from '../game';
import { TEST_RUN } from '../game';
import { oilCan, RAIL_TOP, trackSection } from '../three/track';
import { TILT_UNDER } from '../truck';
import { inRect, Rect, text, W } from '../ui';
import { dist } from '../util';
import { frameTruck } from './apart';

const OIL_SECS = 0.7;

/** Press and hold each dry spot until the oil soaks in; then the wheels turn freely. */
export class OilStage implements Stage {
  step: number;
  private spots: { name: string; at: THREE.Vector3; axis: THREE.Vector3; oil: number }[];
  private can = oilCan();
  private holding: OilStage['spots'][number] | null = null;
  private t = 0;
  private dripT = 0;
  private roll = 0;
  private speed = 0;

  constructor(private g: Game) {
    const t = g.truck;
    this.step = g.stepIndex(TEST_RUN);
    this.spots = t.spec.engine!.oil.map((o) => ({ name: o.name, at: new THREE.Vector3(...o.at), axis: new THREE.Vector3(...o.axis), oil: 0 }));
    this.can.visible = false;
    // Kept with the toy, so it goes when the toy does.
    t.bench.add(this.can);
    frameTruck(g);
    g.toast('The wheels squeak! Time for some oil.', 2.6);
  }

  private get left() { return this.spots.filter((s) => s.oil < 1); }
  private world(s: OilStage['spots'][number]) { return this.g.truck.root.localToWorld(s.at.clone()); }
  private axis(s: OilStage['spots'][number]) { return s.axis.clone().applyQuaternion(this.g.truck.root.quaternion); }
  private facing(s: OilStage['spots'][number]) {
    return this.axis(s).dot(this.g.world.camera.position.clone().sub(this.world(s))) > 0;
  }

  instruction() {
    const left = this.left;
    if (!left.length) return 'Running smooth! Now it needs a track.';
    return left.some((s) => this.facing(s)) ? 'Press and hold a yellow ring to oil it' : 'Spin the train to oil the other side';
  }

  down(p: Ptr) {
    let bestD = 56;
    for (const s of this.left) {
      if (!this.facing(s)) continue;
      const d = dist(p, this.g.screenOf(this.world(s)));
      if (d < bestD) { bestD = d; this.holding = s; }
    }
    return !!this.holding;
  }

  move(p: Ptr) {
    if (this.holding && dist(p, this.g.screenOf(this.world(this.holding))) > 100) this.up();
  }

  up() { this.holding = null; this.can.visible = false; }

  spin(dx: number, dy: number) { this.g.truck.spin(dx, dy); }

  update(dt: number) {
    this.t += dt;
    const s = this.holding;
    if (s) {
      s.oil = Math.min(1, s.oil + dt / OIL_SECS);
      const at = this.world(s), out = this.axis(s);
      const dir = out.clone().multiplyScalar(0.8).add(new THREE.Vector3(0.25, 0.75, 0)).normalize();
      this.can.visible = true;
      this.can.position.copy(at).addScaledVector(dir, 0.08);
      this.can.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      this.dripT -= dt;
      if (this.dripT <= 0) {
        this.dripT = 0.07;
        this.g.world.fine.spawn({ pos: this.can.position.clone(), vel: out.clone().multiplyScalar(0.1), color: '#e8a317', life: 0.7, gravity: 3 });
      }
      if (s.oil >= 1) {
        this.up();
        this.g.sfx.clink();
        if (!this.left.length) { this.g.sfx.tada(); this.g.toast('All oiled! Look at those wheels go.'); }
      }
    }
    if (!this.left.length) {
      // Wheels spin up in place to show off.
      this.speed = Math.min(4, this.speed + dt * 2);
      this.roll += this.speed * dt;
      this.g.truck.rollWheels(this.roll);
    }
  }

  hud(ctx: CanvasRenderingContext2D) {
    text(ctx, `Oiled: ${this.spots.length - this.left.length} of ${this.spots.length}`, W / 2, 212, 20, '#cbd5e1', 'center', '600');
    ctx.save();
    for (const s of this.left) {
      if (!this.facing(s)) continue;
      const c = this.g.screenOf(this.world(s)), r = 24 + Math.sin(this.t * 5) * 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
      if (s.oil > 0) {
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(c.x, c.y, 46, -Math.PI / 2, -Math.PI / 2 + s.oil * Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  hint(): Hint | null {
    const left = this.left;
    if (!left.length) return { text: 'All oiled! Tap Next.' };
    const s = left.find((x) => this.facing(x)) ?? left[0];
    if (!this.facing(s)) this.g.truck.showSide(s.axis);
    else if (this.g.truck.turnGoal.tilt > TILT_UNDER / 2) this.g.truck.turnGoal.tilt = 0;
    return { text: `Press and hold here to oil the ${s.name}`, at: this.world(s) };
  }

  next() { return this.left.length ? null : 'Next ▶'; }

  finish() {
    this.can.removeFromParent();
    this.g.truck.rollWheels(0);
  }
}

/** The loop on the bench, and how small the train rides on it. */
const LOOP = { c: new THREE.Vector3(-0.45, 0, 0.5), r: 2.45, n: 8 };
const SCALE = 0.5;
const GAUGE = 0.78;
/** Radians a second at full steam. */
const TOP_SPEED = 1.5;
const GO_BTN: Rect = { x: 60, y: 1010, w: 600, h: 92 };

/** Tap or sweep over the outlines to lay the track, then hold to give the engine steam. */
export class TrackStage implements Stage {
  step: number;
  private kit = new THREE.Group();
  private pieces: THREE.Group[] = [];
  private ghosts: (THREE.Group | null)[] = [];
  private ghostMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.3, depthWrite: false });
  /** Carries the train round the loop; the train itself stays unturned inside it. */
  private carrier = new THREE.Group();
  private laid = 0;
  private laying = false;
  private onTrack = false;
  private steam = false;
  private speed = 0;
  private angle = 0;
  private t = 0;
  private puffAt = 0;
  private won = false;

  constructor(private g: Game) {
    const t = g.truck;
    this.step = g.stepIndex(TEST_RUN);
    t.turntable.visible = false;
    t.root.visible = false;
    this.kit.position.copy(LOOP.c);
    // Kept with the toy, so it all goes when the toy does.
    t.bench.add(this.kit, this.carrier);
    for (let i = 0; i < LOOP.n; i++) {
      const p = trackSection(i, LOOP.n, LOOP.r, GAUGE);
      // Stacked up in the middle of the loop, waiting.
      const a = (i / LOOP.n) * Math.PI * 2;
      p.position.set(-Math.sin(a) * LOOP.r, i * 0.09, -Math.cos(a) * LOOP.r);
      const gh = trackSection(i, LOOP.n, LOOP.r, GAUGE, this.ghostMat);
      this.kit.add(p, gh);
      this.pieces.push(p);
      this.ghosts.push(gh);
    }
    g.world.frame(6.4, 4.6, new THREE.Vector3(LOOP.c.x, 0.5, LOOP.c.z), { yaw: 0, pitch: 0.68 });
    g.toast('Lay the track for a test run!', 2.4);
  }

  instruction() {
    if (this.laid < LOOP.n) return 'Tap the glowing outlines to lay the track';
    if (!this.onTrack) return 'Here comes the train!';
    if (this.won) return 'All aboard! Keep driving or tap Next.';
    return this.steam ? 'Full steam ahead!' : 'Hold the steam button to drive one lap';
  }

  /** Lay the section under the pointer, if any. */
  private layAt(p: Ptr) {
    const open = this.ghosts.filter((x): x is THREE.Group => !!x);
    const hit = this.g.world.pick(p.cx, p.cy, open);
    // The gaps between rails and ties count too.
    let i = hit ? this.ghosts.findIndex((x) => x && x === hit.object.parent) : -1;
    if (i < 0) {
      const at = this.g.world.pointOn(p.cx, p.cy, new THREE.Plane(new THREE.Vector3(0, 1, 0), 0))?.sub(LOOP.c);
      if (!at || Math.abs(Math.hypot(at.x, at.z) - LOOP.r) > GAUGE) return false;
      i = (Math.round((Math.atan2(at.x, at.z) / (Math.PI * 2)) * LOOP.n) + LOOP.n) % LOOP.n;
    }
    const gh = this.ghosts[i];
    if (!gh) return true;
    gh.removeFromParent();
    this.ghosts[i] = null;
    this.laid++;
    const last = this.laid === LOOP.n;
    this.g.sfx.pick();
    this.g.world.tweens.arc(this.pieces[i], new THREE.Vector3(), 0.45, 0.6, () => {
      this.g.sfx.clunk();
      if (last) this.place();
    });
    return true;
  }

  /** Set the train down on the finished loop. */
  private place() {
    const root = this.g.truck.root;
    this.carrier.add(root);
    this.carrier.scale.setScalar(SCALE);
    root.visible = true;
    this.pose();
    const to = this.carrier.position.clone();
    this.carrier.position.y += 3;
    this.g.world.tweens.arc(this.carrier, to, 0.9, 0, () => {
      this.onTrack = true;
      this.g.sfx.clunk();
      this.g.sfx.whistle();
      this.g.toast('Hold the button for steam!');
    });
  }

  private pose() {
    const a = this.angle;
    this.carrier.position.set(LOOP.c.x + Math.sin(a) * LOOP.r, RAIL_TOP, LOOP.c.z + Math.cos(a) * LOOP.r);
    this.carrier.rotation.y = a;
  }

  down(p: Ptr) {
    if (this.laid < LOOP.n) return (this.laying = this.layAt(p));
    if (!this.onTrack) return true;
    if (inRect(p, GO_BTN)) { this.steam = true; return true; }
    if (this.g.world.pick(p.cx, p.cy, [this.g.truck.root])) { this.g.sfx.whistle(); return true; }
    return false;
  }

  move(p: Ptr) { if (this.laying && this.laid < LOOP.n) this.layAt(p); }
  up() { this.laying = false; this.steam = false; }

  update(dt: number) {
    this.t += dt;
    this.ghostMat.opacity = 0.28 + Math.sin(this.t * 4) * 0.12;
    if (!this.onTrack) return;
    const e = this.g.truck.spec.engine!;
    this.speed += ((this.steam ? TOP_SPEED : 0) - this.speed) * Math.min(1, dt * (this.steam ? 0.9 : 1.4));
    if (this.speed < 0.01) this.speed = 0;
    this.angle += this.speed * dt;
    this.pose();
    const roll = (this.angle * LOOP.r) / (e.radius * SCALE);
    this.g.truck.rollWheels(roll);
    // Two puffs for every turn of the wheels.
    if (roll > this.puffAt) {
      this.puffAt = roll + Math.PI;
      this.g.sfx.chuff();
      this.puff(e.stack);
    }
    if (!this.won && this.angle >= Math.PI * 2) {
      this.won = true;
      this.g.sfx.whistle();
      this.g.sfx.tada();
      this.g.toast('A full lap! It runs like new.', 2.4);
    }
  }

  private puff(stack: [number, number, number]) {
    const at = this.g.truck.root.localToWorld(new THREE.Vector3(...stack));
    for (let i = 0; i < 7; i++) {
      this.g.world.coarse.spawn({
        pos: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0, (Math.random() - 0.5) * 0.08)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3),
        color: '#e5e7eb', life: 0.9 + Math.random() * 0.5, alpha: 0.45,
      });
    }
  }

  hud(ctx: CanvasRenderingContext2D) {
    if (this.laid < LOOP.n) { text(ctx, `Track laid: ${this.laid} of ${LOOP.n}`, W / 2, 212, 20, '#cbd5e1', 'center', '600'); return; }
    if (!this.onTrack) return;
    text(ctx, `Lap: ${Math.min(100, Math.floor((this.angle / (Math.PI * 2)) * 100))}%`, W / 2, 212, 20, '#cbd5e1', 'center', '600');
    // Steam button with a gauge behind it that follows the speed.
    const r = GO_BTN;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 24); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 24); ctx.clip();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(r.x, r.y, (r.w * this.speed) / TOP_SPEED, r.h);
    ctx.restore();
    ctx.strokeStyle = this.steam ? '#fde68a' : 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 24); ctx.stroke();
    text(ctx, this.steam ? 'Chugga chugga!' : 'Hold for steam', W / 2, r.y + r.h / 2 + 1, 34, '#fff', 'center', '800');
  }

  hint(): Hint | null {
    const i = this.ghosts.findIndex((x) => x);
    if (i >= 0) {
      const a = (i / LOOP.n) * Math.PI * 2;
      return { text: 'Tap here to lay a piece of track', at: LOOP.c.clone().add(new THREE.Vector3(Math.sin(a) * LOOP.r, 0.05, Math.cos(a) * LOOP.r)) };
    }
    return { text: this.won ? 'Tap Next to finish' : 'Hold the red steam button. Tap the train to blow its whistle!' };
  }

  next() { return this.won ? 'Next ▶' : null; }

  finish() {
    const t = this.g.truck;
    this.g.world.scene.add(t.root);
    t.root.visible = true;
    t.rollWheels(0);
    this.kit.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.kit.removeFromParent();
    this.carrier.removeFromParent();
    this.ghostMat.dispose();
  }
}
