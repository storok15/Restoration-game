import * as THREE from 'three';
import type { Game, Hint, Ptr, Stage } from '../game';
import { SOLDER } from '../game';
import { solderBench, solderingIron, solderStrand } from '../three/soldering';
import { Joint, Wire, Wiring } from '../three/wiring';
import { flat } from '../truck';
import { text, W } from '../ui';
import { dist, Vec } from '../util';

/** Where the board lies for soldering: front of the bench, face up. */
const SPOT = new THREE.Vector3(0, 0, 2.4);
/** Seconds from cold to burnt. */
const HEAT_SECS = 2.1;
/** The solder flows from here on; from HOT the joint is overcooked but holds; at 1 it burns. */
const GOOD = 0.5;
const HOT = 0.84;
/** Finger reach round a pad, in HUD units. */
const REACH = 54;

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Distance from p to the segment a-b. */
function segDist(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
}

/**
 * Replace the snapped LED wires, one at a time: tap the old wire to pull it, drag a new one from pad
 * to pad, then hold the iron on each end and let go while the solder is just right.
 */
export class SolderStage implements Stage {
  step: number;
  private wiring: Wiring;
  private board: THREE.Object3D;
  private props: THREE.Group;
  private iron = solderingIron();
  private strand = solderStrand();
  /** The wire being worked on (its next move is the one marked). */
  private cur: Wire;
  private drag: { wire: Wire; end: 0 | 1; at: Vec } | null = null;
  private hold: { wire: Wire; joint: Joint } | null = null;
  /** Burnt attempts per joint, and how well each joint came out. */
  private burns = new Map<Joint, number>();
  private quality = new Map<Joint, number>();
  private t = 0;
  private smokeT = 0;
  private done = false;

  constructor(private g: Game) {
    const t = g.truck;
    this.step = g.stepIndex(SOLDER);
    this.wiring = t.wiring!;
    this.cur = this.wiring.wires[0];
    const id = this.wiring.spec.piece;
    this.board = t.pieces[id].group;
    for (const pc of Object.values(t.pieces)) pc.group.visible = false;
    t.turntable.visible = false;
    t.setTrimClean(true);
    t.toBench(id);
    this.board.visible = true;
    const pose = t.restPose(id, SPOT.x, SPOT.z, flat([0, 0, 1]));
    pose.pos.y += 0.02;
    t.moveTo(id, pose, 0);
    this.props = solderBench(this.wiring.wires.map((w) => w.spec.color));
    this.props.position.copy(SPOT);
    this.strand.visible = false;
    // Kept with the truck, so they go when the truck does.
    t.bench.add(this.props, this.iron.group, this.strand);
    this.parkIron();
    g.world.frame(0.95, 1.0, SPOT, { yaw: 0, pitch: 1.12 });
    g.world.snap();
    const n = this.wiring.wires.length;
    g.toast(this.wiring.deadBulb ? `The bulb is burnt out and ${n} wires snapped!` : `${n} wires snapped, so the lights are dead!`, 2.6);
  }

  /** More than one light on the board (the robot's), not a single headlight. */
  private get many() { return new Set(this.wiring.wires.map((w) => w.spec.led)).size > 1; }

  private bulbWorld() { return this.wiring.deadBulb!.mesh.getWorldPosition(new THREE.Vector3()); }

  /** The old bulb flies off and a new one pops in. */
  private swapBulb() {
    const { mesh, mat } = this.wiring.deadBulb!;
    const old = new THREE.Mesh(mesh.geometry, mat.clone());
    this.g.truck.bench.add(old);
    mesh.getWorldPosition(old.position);
    mesh.getWorldQuaternion(old.quaternion);
    this.g.world.tweens.arc(old, old.position.clone().add(new THREE.Vector3(-1.6, 0.3, 0.9)), 0.6, 0.5, () => {
      old.removeFromParent();
      old.material.dispose();
    });
    this.wiring.fixBulb();
    this.g.world.tweens.add(0.35, (k) => mesh.scale.setScalar(0.3 + 0.7 * k + Math.sin(k * Math.PI) * 0.25));
    this.g.sfx.clink();
    this.g.sfx.pick();
    this.g.toast('New bulb in! Now the wires.');
  }

  /** World and HUD position of a joint. */
  private world(j: Joint) { return this.board.localToWorld(j.at.clone()); }
  private screen(j: Joint) { return this.g.screenOf(this.world(j)); }

  /** Rest the iron in its stand. */
  private parkIron() {
    const i = this.iron;
    i.group.position.copy(SPOT).add(new THREE.Vector3(0.14, 0.12, -0.62));
    i.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0.36, 0).normalize());
    i.tip.emissiveIntensity = 0.15;
  }

  instruction() {
    if (this.done) return this.many ? 'Every light works! Tap Next.' : 'The headlight works! Tap Next.';
    if (this.wiring.deadBulb) return 'Tap the burnt-out bulb to put in a new one';
    const n = this.cur.spec.name;
    if (this.cur.state === 'broken') return `Tap the broken ${n} wire to pull it out`;
    if (this.cur.state === 'empty') return `Drag a new ${n} wire from one pad to the other`;
    if (this.hold) return this.hold.joint.heat < GOOD ? 'Keep holding while the solder melts' : 'Let go now!';
    return `Hold the iron on the ${n} wire's end, let go in the green`;
  }

  /** Undone joint nearest the press on a wire in the given state. */
  private jointAt(p: Ptr, state: 'empty' | 'loose') {
    let best: { wire: Wire; joint: Joint; end: 0 | 1 } | null = null, bestD = REACH;
    for (const wire of this.wiring.wires) {
      if (wire.state !== state) continue;
      wire.joints.forEach((joint, i) => {
        if (joint.done) return;
        const d = dist(p, this.screen(joint));
        if (d < bestD) { bestD = d; best = { wire, joint, end: i as 0 | 1 }; }
      });
    }
    return best as { wire: Wire; joint: Joint; end: 0 | 1 } | null;
  }

  private brokenAt(p: Ptr): Wire | null {
    let best: Wire | null = null, bestD = 46;
    for (const w of this.wiring.wires) {
      if (w.state !== 'broken') continue;
      const d = segDist(p, this.screen(w.joints[0]), this.screen(w.joints[1]));
      // Where two wires cross, the marked one wins.
      if (d < bestD - (best === this.cur ? 20 : 0) || (w === this.cur && d < 46 && d < bestD + 20)) { bestD = d; best = w; }
    }
    return best;
  }

  down(p: Ptr) {
    if (this.done) return true;
    if (this.wiring.deadBulb) {
      if (dist(p, this.g.screenOf(this.bulbWorld())) < 90) this.swapBulb();
      else this.g.toast('Swap the burnt-out bulb first');
      return true;
    }
    const loose = this.jointAt(p, 'loose');
    if (loose) {
      this.cur = loose.wire;
      this.hold = loose;
      this.g.sfx.hiss('sizzle');
      return true;
    }
    const pad = this.jointAt(p, 'empty');
    if (pad) {
      this.cur = pad.wire;
      this.drag = { wire: pad.wire, end: pad.end, at: p };
      this.g.sfx.pick();
      return true;
    }
    const w = this.brokenAt(p);
    if (w) this.pull(w);
    return true;
  }

  /** The old wire flies off the board and is gone. */
  private pull(w: Wire) {
    this.cur = w;
    const old = this.wiring.pull(w);
    this.g.truck.bench.attach(old);
    const to = old.position.clone().add(new THREE.Vector3(1.6, 0.3, 0.9));
    this.g.world.tweens.arc(old, to, 0.6, 0.5, () => {
      old.removeFromParent();
      old.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    });
    this.g.sfx.snip();
    for (const j of w.joints) this.puff(this.world(j), 5, '#8a8378', 0.5);
  }

  private puff(at: THREE.Vector3, n: number, color: string, up: number) {
    for (let i = 0; i < n; i++) {
      this.g.world.fine.spawn({
        pos: at.clone(), color, life: 0.5 + Math.random() * 0.5, alpha: 0.5,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, up * (0.4 + Math.random() * 0.6), (Math.random() - 0.5) * 0.4),
      });
    }
  }

  move(p: Ptr) {
    if (this.drag) {
      const { wire, end } = this.drag;
      this.drag.at = p;
      const other = wire.joints[1 - end];
      // Snap to the right pad when close.
      let to = other.at;
      if (dist(p, this.screen(other)) > REACH) {
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.world(other).y);
        const hit = this.g.world.pointOn(p.cx, p.cy, plane);
        if (!hit) return;
        to = this.board.worldToLocal(hit);
      }
      this.wiring.stretch(wire, end, to);
    } else if (this.hold && dist(p, this.screen(this.hold.joint)) > REACH * 1.8) this.release();
  }

  up(p: Ptr) {
    if (this.drag) {
      const { wire, end } = this.drag;
      this.drag = null;
      if (dist(p, this.screen(wire.joints[1 - end])) <= REACH) {
        this.wiring.lay(wire);
        this.g.sfx.clink();
        return;
      }
      this.wiring.drop(wire);
      const wrong = this.wiring.wires.some((w) => w !== wire && w.joints.some((j) => dist(p, this.screen(j)) <= REACH));
      if (wrong) this.g.sfx.clunk();
      this.g.toast(wrong ? `Wrong pad! Follow the ${wire.spec.name} dots` : `Drag it all the way to the other ${wire.spec.name} pad`);
      return;
    }
    if (this.hold) this.release();
  }

  /** Lift the iron: the joint is good if the solder has flowed. */
  private release() {
    const { wire, joint } = this.hold!;
    this.stopIron();
    if (joint.heat < GOOD) { this.g.toast('Not melted yet. Hold a little longer'); return; }
    const hot = joint.heat >= HOT;
    this.quality.set(joint, Math.max(0.4, (hot ? 0.9 : 1) - 0.2 * (this.burns.get(joint) ?? 0)));
    const complete = this.wiring.seal(wire, joint);
    this.g.sfx.clink();
    if (!complete) { this.g.toast(hot ? 'A bit hot, but it holds' : 'Perfect joint!'); return; }
    this.g.sfx.zap();
    this.sparkle(wire);
    const left = this.wiring.left;
    if (left.length) {
      this.g.toast(`${cap(wire.spec.name)} ${wire.light.on ? 'light works' : 'wire is in'}! ${left.length} to go`);
      this.cur = left[0];
      return;
    }
    this.done = true;
    this.wiring.setPower('chase');
    this.g.sfx.tada();
    this.g.toast(this.many ? 'All the lights work!' : 'Let there be light!', 2.6);
  }

  private sparkle(w: Wire) {
    const at = this.board.localToWorld(w.joints[1].at.clone().add(new THREE.Vector3(0, 0.15, 0.1)));
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      this.g.world.fine.spawn({
        pos: at.clone(), color: i % 3 ? w.spec.color : '#ffffff', life: 0.4 + Math.random() * 0.4,
        vel: new THREE.Vector3(Math.cos(a), 0.5 + Math.random(), Math.sin(a)).multiplyScalar(0.7),
      });
    }
  }

  private stopIron() {
    this.hold = null;
    this.strand.visible = false;
    this.parkIron();
    this.g.sfx.hiss(null);
  }

  private burn() {
    const { joint } = this.hold!;
    this.burns.set(joint, (this.burns.get(joint) ?? 0) + 1);
    this.puff(this.world(joint), 26, '#4b4b4b', 0.9);
    this.stopIron();
    this.wiring.melt(joint, 0);
    this.g.sfx.clunk();
    this.g.toast('Too hot! It burned off. Let go sooner', 2.4);
  }

  update(dt: number) {
    this.t += dt;
    // Solder that was not melted all the way cools down again.
    for (const w of this.wiring.wires) for (const j of w.joints) {
      if (!j.done && j.heat > 0 && this.hold?.joint !== j) this.wiring.melt(j, Math.max(0, j.heat - dt * 0.3));
    }
    if (!this.hold) return;
    const { joint } = this.hold;
    this.wiring.melt(joint, Math.min(1, joint.heat + dt / HEAT_SECS));
    const at = this.world(joint).add(new THREE.Vector3(0, 0.02, 0));
    const wob = Math.sin(this.t * 22) * 0.004;
    const { group, tip } = this.iron;
    group.position.copy(at).add(new THREE.Vector3(wob, 0, 0));
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.75, 0.5, 0.45).normalize());
    tip.emissiveIntensity = 0.3 + joint.heat * 1.6;
    this.strand.visible = joint.heat < GOOD;
    this.strand.position.copy(at);
    this.strand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-0.8, 0.5, 0.2).normalize());
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.05;
      this.puff(at, joint.heat > HOT ? 3 : 1, joint.heat > HOT ? '#6b7280' : '#cbd5e1', 0.7);
    }
    if (joint.heat >= 1) this.burn();
  }

  private ring(ctx: CanvasRenderingContext2D, c: Vec, r: number, color: string, width = 5) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = width + 4;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
  }

  hud(ctx: CanvasRenderingContext2D) {
    const total = this.wiring.wires.length;
    text(ctx, `${this.many ? 'Lights working' : 'Wires fixed'}: ${total - this.wiring.left.length} of ${total}`, W / 2, 212, 20, '#cbd5e1', 'center', '600');
    if (this.done) return;
    if (this.wiring.deadBulb) { this.ring(ctx, this.g.screenOf(this.bulbWorld()), 72 + Math.sin(this.t * 5) * 4, '#ef4444'); return; }
    const w = this.cur, [a, b] = w.joints.map((j) => this.screen(j));
    const pulse = Math.sin(this.t * 5) * 4;
    ctx.save();
    if (w.state === 'broken') {
      this.ring(ctx, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, 40 + pulse, '#ef4444');
    } else if (w.state === 'empty') {
      const [from, to] = this.drag?.end === 1 ? [b, a] : [a, b];
      // Marching dots show where the new wire goes.
      for (let k = 0; k < 8; k++) {
        const f = (k + (this.t * 1.6) % 1) / 8;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath(); ctx.arc(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = w.spec.color;
        ctx.beginPath(); ctx.arc(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      if (!this.drag) this.ring(ctx, from, 28 + pulse, w.spec.color);
      this.ring(ctx, to, 28 + (this.drag ? pulse * 1.5 : 0), w.spec.color);
    } else if (!this.hold) {
      w.joints.forEach((j, i) => { if (!j.done) this.ring(ctx, i ? b : a, 28 + pulse, '#fbbf24'); });
    }
    if (this.hold) this.heatRing(ctx, this.screen(this.hold.joint), this.hold.joint.heat);
    if (w.state === 'loose') this.heatBar(ctx, this.hold?.joint.heat ?? 0);
    ctx.restore();
  }

  private zone(h: number) { return h >= HOT ? '#ef4444' : h >= GOOD ? '#22c55e' : '#fbbf24'; }

  /** Big ring round the finger, filling up as the joint heats. */
  private heatRing(ctx: CanvasRenderingContext2D, c: Vec, heat: number) {
    const r = 78, at = (h: number) => -Math.PI / 2 + h * Math.PI * 2;
    ctx.lineCap = 'butt';
    const arc = (h0: number, h1: number, color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, at(h0), at(h1)); ctx.stroke();
    };
    arc(0, 1, 'rgba(0,0,0,0.6)', 24);
    arc(GOOD, HOT, 'rgba(34,197,94,0.45)', 16);
    arc(HOT, 1, 'rgba(239,68,68,0.45)', 16);
    arc(0, heat, this.zone(heat), 16);
  }

  /** The same gauge as a bar at the bottom, clear of the finger. */
  private heatBar(ctx: CanvasRenderingContext2D, heat: number) {
    const x = 90, y = 1050, w = W - 180, h = 40;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath(); ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 16); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.clip();
    ctx.fillStyle = '#475569'; ctx.fillRect(x, y, w * GOOD, h);
    ctx.fillStyle = '#15803d'; ctx.fillRect(x + w * GOOD, y, w * (HOT - GOOD), h);
    ctx.fillStyle = '#991b1b'; ctx.fillRect(x + w * HOT, y, w * (1 - HOT), h);
    ctx.restore();
    text(ctx, 'Melting', x + w * GOOD / 2, y + h / 2 + 1, 20, 'rgba(255,255,255,0.8)', 'center', '700');
    text(ctx, 'Let go!', x + w * (GOOD + HOT) / 2, y + h / 2 + 1, 20, '#fff', 'center', '800');
    text(ctx, 'Burnt', x + w * (HOT + 1) / 2, y + h / 2 + 1, 20, 'rgba(255,255,255,0.85)', 'center', '700');
    const mx = x + w * heat;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(mx - 6, y - 12, 12, h + 24, 6); ctx.fill(); ctx.stroke();
  }

  hint(): Hint | null {
    if (this.done) return { text: 'All fixed! Tap Next.' };
    if (this.wiring.deadBulb) return { text: 'Tap the burnt-out bulb to put in a new one', at: this.bulbWorld() };
    const w = this.cur, n = w.spec.name;
    if (w.state === 'broken') {
      return { text: `Tap this snapped ${n} wire to pull it out`, at: this.world(w.joints[0]).lerp(this.world(w.joints[1]), 0.5) };
    }
    if (w.state === 'empty') return { text: `Press here and drag to the other ${n} pad`, at: this.world(w.joints[0]) };
    return { text: 'Press and hold here, let go in the green', at: this.world(w.joints.find((j) => !j.done)!) };
  }

  /** The view stays put, so a missed press doesn't swing it away. */
  spin() {}

  next() { return this.done ? 'Next ▶' : null; }

  finish() {
    const t = this.g.truck, id = this.wiring.spec.piece;
    this.g.sfx.hiss(null);
    for (const o of [this.props, this.iron.group, this.strand]) {
      o.removeFromParent();
      o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
    }
    if (this.done) {
      const q = [...this.quality.values()];
      this.g.scores.solder = q.reduce((a, b) => a + b, 0) / q.length;
    }
    t.moveTo(id, t.benchPose(id), 0);
  }
}
