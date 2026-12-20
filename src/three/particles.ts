import * as THREE from 'three';

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export interface Spawn {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.ColorRepresentation;
  life: number;
  gravity?: number;
  alpha?: number;
}

/** GPU point particles with per-particle color, fade-out and gravity. */
export class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private grav: Float32Array;
  private alpha: Float32Array;
  private next = 0;
  private tmp = new THREE.Color();

  constructor(private cap: number, size: number) {
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 4);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap).fill(1);
    this.grav = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size, vertexColors: true, transparent: true, depthWrite: false, map: dotTexture(), sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  spawn(s: Spawn) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    this.pos.set([s.pos.x, s.pos.y, s.pos.z], i * 3);
    this.vel.set([s.vel.x, s.vel.y, s.vel.z], i * 3);
    this.tmp.set(s.color);
    this.col.set([this.tmp.r, this.tmp.g, this.tmp.b, 0], i * 4);
    this.life[i] = s.life;
    this.max[i] = s.life;
    this.grav[i] = s.gravity ?? 0;
    this.alpha[i] = s.alpha ?? 1;
  }

  update(dt: number) {
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.02 && this.grav[i] > 0) { this.pos[i * 3 + 1] = 0.02; this.vel.fill(0, i * 3, i * 3 + 3); }
      this.col[i * 4 + 3] = Math.max(0, Math.min(1, (this.life[i] / this.max[i]) * 2)) * this.alpha[i];
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }

  clear() { this.life.fill(0); }
}
