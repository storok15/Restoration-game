import * as THREE from 'three';

interface Tween { t: number; dur: number; step: (k: number) => void; done?: () => void }

export const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

/** Minimal tween runner: each tween calls step(k) with k going 0..1 over dur seconds. */
export class Tweens {
  private list: Tween[] = [];

  add(dur: number, step: (k: number) => void, done?: () => void) {
    this.list.push({ t: 0, dur, step, done });
  }

  /** Move an object to a point (in its parent's space) along an arc. */
  arc(obj: THREE.Object3D, to: THREE.Vector3, dur: number, height: number, done?: () => void) {
    const from = obj.position.clone();
    this.add(dur, (k) => {
      obj.position.lerpVectors(from, to, ease(k));
      obj.position.y += Math.sin(Math.PI * k) * height;
    }, done);
  }

  get busy() { return this.list.length > 0; }

  update(dt: number) {
    const cur = this.list;
    this.list = [];
    const keep: Tween[] = [];
    for (const tw of cur) {
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.step(k);
      if (k < 1) keep.push(tw);
      else tw.done?.();
    }
    this.list = keep.concat(this.list);
  }
}
