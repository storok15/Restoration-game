// A restorable surface on any UV-mapped mesh. Each texel knows its 3D position and normal on the
// part, so brushes work in 3D (a sphere around the hit point) and never show UV seams. Layers:
// bare metal < rust < old paint < new paint. Rust and old paint patterns come from 3D noise.
import * as THREE from 'three';
import { fbm, hash3 } from './noise';

export type Layer = 'old' | 'rust';
export type Job = 'strip' | 'blast' | 'paint';

const CELL = 0.12;
/** How much further than the brush radius a stroke reaches into nooks. */
const NOOK_REACH = 1.6;

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class Surface3D {
  readonly size: number;
  /** 0 = unused, 1 = padding around UV islands, 2 = surface, 3 = surface that counts for progress. */
  private kind: Uint8Array;
  private pos: Float32Array;
  private nrm: Float32Array;
  private base: Uint8Array;
  private rustRGB: Uint8Array;
  private oldRGB: Uint8Array | null;
  private rust: Uint8Array;
  private old: Uint8Array | null;
  private paintA: Uint8Array;
  private paintRGB: Uint8Array;
  private img: Uint8Array;
  private orm: Uint8Array;
  readonly map: THREE.DataTexture;
  readonly ormMap: THREE.DataTexture;
  private cellStart!: Int32Array;
  private cellItems!: Int32Array;
  private gmin = new THREE.Vector3();
  private gdim: [number, number, number] = [1, 1, 1];
  private counted: Int32Array;
  sampleCount: number;
  private dirtyList: Int32Array;
  private dirtyFlag: Uint8Array;
  private dirtyN = 0;
  private uploadT = 0;
  /** Triangles in mesh space, kept for the reachability pass. */
  private tris: Float32Array;
  /** Hard-to-reach texels that don't count for progress (see limitToReachable). */
  private nook: Uint8Array;

  constructor(geo: THREE.BufferGeometry, size: number, opts: { oldPaint: string | null; seed: number }) {
    this.size = size;
    const N = size * size;
    this.kind = new Uint8Array(N);
    this.pos = new Float32Array(N * 3);
    this.nrm = new Float32Array(N * 3);
    this.tris = new Float32Array(0);
    this.nook = new Uint8Array(N);
    this.rasterize(geo);
    this.dilate(3);

    // Progress counts surface texels that don't face the ground.
    const counted: number[] = [];
    for (let i = 0; i < N; i++) if (this.kind[i] === 2) { this.kind[i] = 3; counted.push(i); }
    this.counted = Int32Array.from(counted);
    this.sampleCount = counted.length;
    this.buildGrid();

    // Procedural layers.
    this.base = new Uint8Array(N * 3);
    this.rustRGB = new Uint8Array(N * 3);
    this.rust = new Uint8Array(N);
    this.paintA = new Uint8Array(N);
    this.paintRGB = new Uint8Array(N * 3);
    this.old = opts.oldPaint ? new Uint8Array(N) : null;
    this.oldRGB = opts.oldPaint ? new Uint8Array(N * 3) : null;
    const oc = opts.oldPaint ? hexRgb(opts.oldPaint) : [0, 0, 0];
    const s = opts.seed % 1000;
    for (let i = 0; i < N; i++) {
      if (!this.kind[i]) continue;
      const x = this.pos[i * 3] + s, y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
      const ny = this.nrm[i * 3 + 1];
      // Bare steel: soft variation and brushed streaks.
      const m = 108 + fbm(x * 3, y * 3, z * 3, 3) * 26 + Math.sin((x + z) * 220) * 4 + ny * 10;
      this.base[i * 3] = m; this.base[i * 3 + 1] = m + 3; this.base[i * 3 + 2] = m + 8;
      // Rust: blotchy oranges and browns with dark pits.
      const r1 = fbm(x * 4, y * 4, z * 4, 4), r2 = fbm(x * 14 + 7, y * 14, z * 14, 2);
      const pit = hash3(Math.floor(x * 90), Math.floor(y * 90), Math.floor(z * 90)) > 0.93 ? 0.55 : 1;
      const t = Math.min(1, Math.max(0, r1 * 1.1 + r2 * 0.4));
      this.rustRGB[i * 3] = (88 + t * 110) * pit;
      this.rustRGB[i * 3 + 1] = (40 + t * 62) * pit;
      this.rustRGB[i * 3 + 2] = (16 + t * 28) * pit;
      this.rust[i] = 255;
      if (this.old && this.oldRGB) {
        // Faded paint: bleached on top, grimy low down, chipped in patches.
        const fade = 0.75 + fbm(x * 2, y * 2, z * 2, 3) * 0.3 + Math.max(0, ny) * 0.18;
        const grime = Math.min(1, Math.max(0, (2.1 - y) * 0.6)) * 0.3;
        for (let c = 0; c < 3; c++) {
          const v = oc[c] * fade + (255 - oc[c]) * Math.max(0, ny) * 0.12;
          this.oldRGB[i * 3 + c] = Math.max(0, Math.min(255, v * (1 - grime) + 40 * grime));
        }
        const chip = fbm(x * 5 + 3, y * 5, z * 5 + 9, 3) + fbm(x * 18, y * 18, z * 18, 2) * 0.35;
        this.old[i] = chip > 0.74 ? 0 : chip > 0.7 ? 110 : 255;
      }
    }

    this.img = new Uint8Array(N * 4);
    this.orm = new Uint8Array(N * 4);
    this.dirtyList = new Int32Array(N);
    this.dirtyFlag = new Uint8Array(N);
    for (let i = 0; i < N; i++) this.composeTexel(i);
    this.map = new THREE.DataTexture(this.img, size, size, THREE.RGBAFormat);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.ormMap = new THREE.DataTexture(this.orm, size, size, THREE.RGBAFormat);
    for (const t of [this.map, this.ormMap]) {
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
  }

  // ---------- setup ----------

  private rasterize(geo: THREE.BufferGeometry) {
    const P = geo.attributes.position, Nn = geo.attributes.normal, UV = geo.attributes.uv;
    const idx = geo.index;
    const tri = idx ? idx.count / 3 : P.count / 3;
    const S = this.size;
    const a = [0, 0, 0];
    this.tris = new Float32Array(tri * 9);
    for (let t = 0; t < tri; t++) {
      for (let k = 0; k < 3; k++) a[k] = idx ? idx.getX(t * 3 + k) : t * 3 + k;
      for (let k = 0; k < 3; k++) {
        this.tris[t * 9 + k * 3] = P.getX(a[k]); this.tris[t * 9 + k * 3 + 1] = P.getY(a[k]); this.tris[t * 9 + k * 3 + 2] = P.getZ(a[k]);
      }
      const x0 = UV.getX(a[0]) * S, y0 = UV.getY(a[0]) * S;
      const x1 = UV.getX(a[1]) * S, y1 = UV.getY(a[1]) * S;
      const x2 = UV.getX(a[2]) * S, y2 = UV.getY(a[2]) * S;
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-9) continue;
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(S - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(S - 1, Math.ceil(Math.max(y0, y1, y2)));
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          const cx = px + 0.5, cy = py + 0.5;
          const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area;
          const w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue;
          const i = py * S + px;
          this.kind[i] = 2;
          for (let c = 0; c < 3; c++) {
            const get = (A: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, v: number) => (c === 0 ? A.getX(v) : c === 1 ? A.getY(v) : A.getZ(v));
            this.pos[i * 3 + c] = get(P, a[0]) * w0 + get(P, a[1]) * w1 + get(P, a[2]) * w2;
            this.nrm[i * 3 + c] = get(Nn, a[0]) * w0 + get(Nn, a[1]) * w1 + get(Nn, a[2]) * w2;
          }
        }
      }
    }
  }

  /** Grow UV islands by copying neighbours, so texture filtering never samples empty texels. */
  private dilate(passes: number) {
    const S = this.size;
    for (let p = 0; p < passes; p++) {
      const add: number[] = [];
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = y * S + x;
        if (this.kind[i]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
          const j = ny * S + nx;
          if (this.kind[j]) { add.push(i, j); break; }
        }
      }
      for (let k = 0; k < add.length; k += 2) {
        const i = add[k], j = add[k + 1];
        this.kind[i] = 1;
        this.pos.copyWithin(i * 3, j * 3, j * 3 + 3);
        this.nrm.copyWithin(i * 3, j * 3, j * 3 + 3);
      }
    }
  }

  private buildGrid() {
    const N = this.kind.length;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < N; i++) {
      if (!this.kind[i]) continue;
      for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], this.pos[i * 3 + c]); max[c] = Math.max(max[c], this.pos[i * 3 + c]); }
    }
    this.gmin.set(min[0], min[1], min[2]);
    this.gdim = [0, 1, 2].map((c) => Math.max(1, Math.ceil((max[c] - min[c]) / CELL) + 1)) as [number, number, number];
    const cells = this.gdim[0] * this.gdim[1] * this.gdim[2];
    const count = new Int32Array(cells + 1);
    const cellOf = new Int32Array(N).fill(-1);
    for (let i = 0; i < N; i++) {
      if (!this.kind[i]) continue;
      const c = this.cellIndex(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      cellOf[i] = c;
      count[c + 1]++;
    }
    for (let c = 0; c < cells; c++) count[c + 1] += count[c];
    this.cellStart = count;
    this.cellItems = new Int32Array(count[cells]);
    const fill = count.slice(0, cells);
    for (let i = 0; i < N; i++) if (cellOf[i] >= 0) this.cellItems[fill[cellOf[i]]++] = i;
  }

  private cellIndex(x: number, y: number, z: number) {
    const [dx, dy, dz] = this.gdim;
    const ix = Math.min(dx - 1, Math.max(0, Math.floor((x - this.gmin.x) / CELL)));
    const iy = Math.min(dy - 1, Math.max(0, Math.floor((y - this.gmin.y) / CELL)));
    const iz = Math.min(dz - 1, Math.max(0, Math.floor((z - this.gmin.z) / CELL)));
    return ix + iy * dx + iz * dx * dy;
  }

  // ---------- reachability ----------

  /**
   * Stop counting nooks: texels that the camera only sees edge-on or from a rare angle (inside
   * lips and flanges, deep in channels, behind spokes). A texel counts if at least `minViews` of
   * the `views` see it fairly face-on. Nooks still get cleaned and painted: brush strokes spill into
   * them (see forEachNear) and `finishNooks` completes them once the counted surface is done.
   * `views` are mesh-space directions from the part toward the camera. Runs in slices: it yields
   * after each view, so the caller can spread it over frames.
   */
  *limitToReachable(views: THREE.Vector3[], minViews = 3, res = 128): Generator<void, void> {
    const T = this.tris, nv = T.length / 3;
    const zbuf = new Float32Array(res * res);
    const pu = new Float32Array(nv), pv = new Float32Array(nv), pd = new Float32Array(nv);
    const u = new THREE.Vector3(), v = new THREE.Vector3(), d = new THREE.Vector3();
    const good = new Uint8Array(this.kind.length);
    const left = Array.from(this.counted);
    for (const dir of views) {
      if (!left.length) break;
      d.copy(dir).normalize();
      u.set(0, 1, 0);
      if (Math.abs(d.y) > 0.9) u.set(1, 0, 0);
      u.cross(d).normalize();
      v.crossVectors(d, u);
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      for (let k = 0; k < nv; k++) {
        const x = T[k * 3], y = T[k * 3 + 1], z = T[k * 3 + 2];
        pu[k] = x * u.x + y * u.y + z * u.z;
        pv[k] = x * v.x + y * v.y + z * v.z;
        pd[k] = x * d.x + y * d.y + z * d.z;
        if (pu[k] < minU) minU = pu[k];
        if (pu[k] > maxU) maxU = pu[k];
        if (pv[k] < minV) minV = pv[k];
        if (pv[k] > maxV) maxV = pv[k];
      }
      const span = Math.max(maxU - minU, maxV - minV) * 1.002 + 1e-6;
      const scale = res / span, px = span / res;
      // Orthographic depth buffer; depth grows toward the camera, so keep the max.
      zbuf.fill(-Infinity);
      for (let t = 0; t < nv; t += 3) {
        if (t % 30000 === 29997) yield;
        const x0 = (pu[t] - minU) * scale, y0 = (pv[t] - minV) * scale;
        const x1 = (pu[t + 1] - minU) * scale, y1 = (pv[t + 1] - minV) * scale;
        const x2 = (pu[t + 2] - minU) * scale, y2 = (pv[t + 2] - minV) * scale;
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(area) < 1e-9) continue;
        const bx0 = Math.max(0, Math.floor(Math.min(x0, x1, x2))), bx1 = Math.min(res - 1, Math.floor(Math.max(x0, x1, x2)));
        const by0 = Math.max(0, Math.floor(Math.min(y0, y1, y2))), by1 = Math.min(res - 1, Math.floor(Math.max(y0, y1, y2)));
        for (let py = by0; py <= by1; py++) {
          for (let qx = bx0; qx <= bx1; qx++) {
            const cx = qx + 0.5, cy = py + 0.5;
            const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area;
            const w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area;
            const w2 = 1 - w0 - w1;
            if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
            const z = pd[t] * w0 + pd[t + 1] * w1 + pd[t + 2] * w2;
            const i = py * res + qx;
            if (z > zbuf[i]) zbuf[i] = z;
          }
        }
      }
      let keep = 0;
      for (let k = 0; k < left.length; k++) {
        if ((k & 0x7fff) === 0x7fff) yield;
        const i = left[k];
        const nx = this.nrm[i * 3], ny = this.nrm[i * 3 + 1], nz = this.nrm[i * 3 + 2];
        const c = (nx * d.x + ny * d.y + nz * d.z) / (Math.hypot(nx, ny, nz) || 1);
        if (c > 0.35) {
          const x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
          const sx = Math.floor((x * u.x + y * u.y + z * u.z - minU) * scale);
          const sy = Math.floor((x * v.x + y * v.y + z * v.z - minV) * scale);
          const sz = x * d.x + y * d.y + z * d.z;
          // Nearest surface over the 3x3 pixels around it, so sub-pixel gaps don't let it peek through.
          let near = -Infinity;
          for (let yy = Math.max(0, sy - 1); yy <= Math.min(res - 1, sy + 1); yy++) {
            for (let xx = Math.max(0, sx - 1); xx <= Math.min(res - 1, sx + 1); xx++) near = Math.max(near, zbuf[yy * res + xx]);
          }
          const tan = Math.sqrt(1 - c * c) / c;
          if (sz >= near - px * (1.5 + 1.5 * tan) && ++good[i] >= minViews) continue;
        }
        left[keep++] = i;
      }
      left.length = keep;
      yield;
    }

    for (const i of left) { this.kind[i] = 2; this.nook[i] = 1; }
    this.counted = this.counted.filter((i) => this.kind[i] === 3);
    this.sampleCount = this.counted.length;
    this.tris = new Float32Array(0);
  }

  /** Clean (or paint) every nook, once the counted surface around it is done. */
  finishNooks(job: Job, hex?: string) {
    const [cr, cg, cb] = hex ? hexRgb(hex) : [0, 0, 0];
    for (let i = 0; i < this.nook.length; i++) {
      if (!this.nook[i]) continue;
      if (job === 'paint') {
        if (this.paintA[i] === 0) { this.paintRGB[i * 3] = cr; this.paintRGB[i * 3 + 1] = cg; this.paintRGB[i * 3 + 2] = cb; }
        this.paintA[i] = 255;
      } else {
        if (this.old) this.old[i] = 0;
        if (job === 'blast') this.rust[i] = 0;
      }
      this.touch(i);
    }
  }

  // ---------- brushes ----------

  /**
   * Visit texels within radius of c (part-local) whose normal faces roughly along n. Nooks are
   * reached from a little further and round tighter corners, as grit and spray get into them.
   */
  private forEachNear(c: THREE.Vector3, n: THREE.Vector3, r: number, fn: (i: number, f: number) => void) {
    const [dx, dy] = this.gdim;
    const rn = r * NOOK_REACH;
    const span = Math.ceil(rn / CELL);
    const ci = this.cellIndex(c.x, c.y, c.z);
    const cx = ci % dx, cy = Math.floor(ci / dx) % dy, cz = Math.floor(ci / (dx * dy));
    const r2 = r * r, rn2 = rn * rn;
    for (let z = cz - span; z <= cz + span; z++) {
      if (z < 0 || z >= this.gdim[2]) continue;
      for (let y = cy - span; y <= cy + span; y++) {
        if (y < 0 || y >= dy) continue;
        for (let x = cx - span; x <= cx + span; x++) {
          if (x < 0 || x >= dx) continue;
          const cell = x + y * dx + z * dx * dy;
          for (let k = this.cellStart[cell]; k < this.cellStart[cell + 1]; k++) {
            const i = this.cellItems[k];
            const px = this.pos[i * 3] - c.x, py = this.pos[i * 3 + 1] - c.y, pz = this.pos[i * 3 + 2] - c.z;
            const d2 = px * px + py * py + pz * pz;
            const nook = this.nook[i] === 1;
            if (d2 > (nook ? rn2 : r2)) continue;
            // The far side of a thin sheet faces the opposite way, so even nooks stop at -0.7.
            if (this.nrm[i * 3] * n.x + this.nrm[i * 3 + 1] * n.y + this.nrm[i * 3 + 2] * n.z < (nook ? -0.7 : -0.2)) continue;
            const d = Math.sqrt(d2) / (nook ? rn : r);
            fn(i, d < 0.55 ? 1 : 1 - (d - 0.55) / 0.45);
          }
        }
      }
    }
  }

  private touch(i: number) {
    if (!this.dirtyFlag[i]) { this.dirtyFlag[i] = 1; this.dirtyList[this.dirtyN++] = i; }
  }

  erase(layers: Layer[], c: THREE.Vector3, n: THREE.Vector3, r: number, strength: number) {
    const amt = strength * 255;
    this.forEachNear(c, n, r, (i, f) => {
      for (const l of layers) {
        const a = l === 'old' ? this.old : this.rust;
        if (a) a[i] = Math.max(0, a[i] - amt * f);
      }
      this.touch(i);
    });
  }

  spray(c: THREE.Vector3, n: THREE.Vector3, r: number, strength: number, hex: string) {
    const [cr, cg, cb] = hexRgb(hex);
    this.forEachNear(c, n, r, (i, f) => {
      const a0 = this.paintA[i] / 255;
      const k = strength * f;
      const a1 = a0 + (1 - a0) * k;
      // A fresh coat takes the new color; spraying over existing paint blends toward it.
      const ww = a0 === 0 ? 1 : k;
      this.paintRGB[i * 3] += (cr - this.paintRGB[i * 3]) * ww;
      this.paintRGB[i * 3 + 1] += (cg - this.paintRGB[i * 3 + 1]) * ww;
      this.paintRGB[i * 3 + 2] += (cb - this.paintRGB[i * 3 + 2]) * ww;
      this.paintA[i] = Math.min(255, a1 * 255 + 0.5);
      this.touch(i);
    });
  }

  // ---------- save / load ----------

  /** The player's work as two lossless PNGs: paint colour, then paint / rust / old-paint amounts. */
  exportLayers(): [string, string] {
    const n = this.size, N = n * n;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(n, n);
    const d = img.data;
    const out: string[] = [];
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < N; i++) {
        if (pass === 0) {
          d[i * 4] = this.paintRGB[i * 3]; d[i * 4 + 1] = this.paintRGB[i * 3 + 1]; d[i * 4 + 2] = this.paintRGB[i * 3 + 2];
        } else {
          d[i * 4] = this.paintA[i]; d[i * 4 + 1] = this.rust[i]; d[i * 4 + 2] = this.old ? this.old[i] : 0;
        }
        d[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      out.push(c.toDataURL('image/png'));
    }
    return [out[0], out[1]];
  }

  /** Restore layers saved by exportLayers. */
  async importLayers(urls: [string, string]) {
    const n = this.size;
    const read = async (url: string) => {
      const im = new Image();
      im.src = url;
      await im.decode();
      if (im.width !== n || im.height !== n) throw new Error('saved surface has the wrong size');
      const c = document.createElement('canvas');
      c.width = c.height = n;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(im, 0, 0);
      return ctx.getImageData(0, 0, n, n).data;
    };
    const [p, m] = await Promise.all([read(urls[0]), read(urls[1])]);
    for (let i = 0; i < n * n; i++) {
      if (!this.kind[i]) continue;
      this.paintRGB[i * 3] = p[i * 4]; this.paintRGB[i * 3 + 1] = p[i * 4 + 1]; this.paintRGB[i * 3 + 2] = p[i * 4 + 2];
      this.paintA[i] = m[i * 4];
      this.rust[i] = m[i * 4 + 1];
      if (this.old) this.old[i] = m[i * 4 + 2];
      this.touch(i);
    }
    this.uploadT = 0;
    this.update(0);
  }

  dispose() {
    this.map.dispose();
    this.ormMap.dispose();
  }

  // ---------- output ----------

  private composeTexel(i: number) {
    let r = this.base[i * 3], g = this.base[i * 3 + 1], b = this.base[i * 3 + 2];
    let rough = 0.55, metal = 0.85;
    const mix = (a: number, cr: number, cg: number, cb: number, ro: number, me: number) => {
      r += (cr - r) * a; g += (cg - g) * a; b += (cb - b) * a;
      rough += (ro - rough) * a; metal += (me - metal) * a;
    };
    mix(this.rust[i] / 255, this.rustRGB[i * 3], this.rustRGB[i * 3 + 1], this.rustRGB[i * 3 + 2], 0.95, 0.25);
    if (this.old && this.oldRGB) mix(this.old[i] / 255, this.oldRGB[i * 3], this.oldRGB[i * 3 + 1], this.oldRGB[i * 3 + 2], 0.7, 0.0);
    mix(this.paintA[i] / 255, this.paintRGB[i * 3], this.paintRGB[i * 3 + 1], this.paintRGB[i * 3 + 2], 0.38, 0.05);
    this.img[i * 4] = r; this.img[i * 4 + 1] = g; this.img[i * 4 + 2] = b; this.img[i * 4 + 3] = 255;
    this.orm[i * 4] = 255; this.orm[i * 4 + 1] = rough * 255; this.orm[i * 4 + 2] = metal * 255; this.orm[i * 4 + 3] = 255;
  }

  /** Recompose changed texels; uploads to the GPU at most every `minGap` seconds. */
  update(dt: number, minGap = 0.05) {
    this.uploadT -= dt;
    if (!this.dirtyN || this.uploadT > 0) return;
    for (let k = 0; k < this.dirtyN; k++) {
      const i = this.dirtyList[k];
      this.dirtyFlag[i] = 0;
      this.composeTexel(i);
    }
    this.dirtyN = 0;
    this.map.needsUpdate = true;
    this.ormMap.needsUpdate = true;
    this.uploadT = minGap;
  }

  /** Up to `max` counted texels that still need work, starting at a random spot. */
  undone(job: Job, max = 400): number[] {
    const out: number[] = [];
    const n = this.counted.length;
    const start = Math.floor(Math.random() * n);
    for (let k = 0; k < n && out.length < max; k++) {
      const i = this.counted[(start + k * 7919) % n];
      const done = job === 'paint' ? this.paintA[i] > 215
        : !(this.old && this.old[i] > 40) && !(job === 'blast' && this.rust[i] > 40);
      if (!done) out.push(i);
    }
    return out;
  }

  /** Mesh-local position and normal of a texel. */
  texel(i: number, pos: THREE.Vector3, nrm: THREE.Vector3) {
    pos.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
    nrm.set(this.nrm[i * 3], this.nrm[i * 3 + 1], this.nrm[i * 3 + 2]);
  }

  doneSamples(job: Job): number {
    let done = 0;
    for (let k = 0; k < this.counted.length; k++) {
      const i = this.counted[k];
      if (job === 'paint') { if (this.paintA[i] > 215) done++; continue; }
      if (this.old && this.old[i] > 40) continue;
      if (job === 'blast' && this.rust[i] > 40) continue;
      done++;
    }
    return done;
  }
}
