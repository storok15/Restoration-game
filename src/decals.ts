// Decal stencils for the paint booth. Each is drawn once into a canvas; its alpha is the stencil
// the airbrush sprays through, so a decal takes whatever color is in the cup.

export interface Decal {
  id: string;
  name: string;
  /** Width over height. */
  aspect: number;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void;
}

export interface DecalMask { a: Uint8ClampedArray; w: number; h: number; aspect: number }

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export const DECALS: Decal[] = [
  {
    id: 'flames', name: 'flames', aspect: 2,
    draw(ctx, w, h) {
      // Hot-rod flames: a solid front with tongues licking back.
      ctx.beginPath();
      ctx.moveTo(0, h * 0.06);
      const licks = [[0.62, 0.16], [0.95, 0.36], [0.72, 0.55], [0.88, 0.76], [0.5, 0.94]];
      let y = h * 0.06;
      for (const [len, tipY] of licks) {
        const ty = tipY * h, L = len * w;
        ctx.bezierCurveTo(L * 0.45, y - h * 0.04, L * 0.8, ty - h * 0.14, L, ty - h * 0.06);
        const back = ty + h * 0.1;
        ctx.bezierCurveTo(L * 0.7, ty + h * 0.02, L * 0.45, back, L * 0.28, back);
        y = back;
      }
      ctx.lineTo(0, h * 0.96);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    id: 'stripes', name: 'racing stripes', aspect: 3,
    draw(ctx, w, h) {
      ctx.fillRect(0, h * 0.14, w, h * 0.28);
      ctx.fillRect(0, h * 0.58, w, h * 0.28);
    },
  },
  {
    id: 'star', name: 'star', aspect: 1,
    draw(ctx, w, h) { starPath(ctx, w / 2, h * 0.53, h * 0.48); ctx.fill(); },
  },
  {
    id: 'bolt', name: 'lightning bolt', aspect: 1,
    draw(ctx, w, h) {
      const p = [[0.62, 0.02], [0.22, 0.56], [0.47, 0.56], [0.34, 0.98], [0.8, 0.4], [0.54, 0.4], [0.72, 0.02]];
      ctx.beginPath();
      for (const [x, y] of p) ctx.lineTo(x * w, y * h);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    id: 'number', name: 'racing number', aspect: 1,
    draw(ctx, w, h) {
      ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.font = `900 ${h * 0.68}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('7', w / 2, h * 0.54);
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'checker', name: 'checkers', aspect: 2.5,
    draw(ctx, w, h) {
      const rows = 3, cols = 10, cw = w / cols, ch = h / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if ((r + c) % 2 === 0) ctx.fillRect(c * cw, r * ch, cw, ch);
    },
  },
];

const MASK_H = 192;
const masks = new Map<string, DecalMask>();

/** The decal's stencil as an alpha array. */
export function decalMask(d: Decal): DecalMask {
  let m = masks.get(d.id);
  if (m) return m;
  const h = MASK_H, w = Math.round(MASK_H * d.aspect);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  d.draw(ctx, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const a = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) a[i] = px[i * 4 + 3];
  m = { a, w, h, aspect: d.aspect };
  masks.set(d.id, m);
  return m;
}

const tiles = new Map<string, HTMLCanvasElement>();

/** Draw a decal into a box (for the picker tiles). */
export function drawDecal(ctx: CanvasRenderingContext2D, d: Decal, cx: number, cy: number, box: number, color: string) {
  const w = d.aspect >= 1 ? box : box * d.aspect, h = w / d.aspect;
  const key = `${d.id}|${color}|${box}`;
  let c = tiles.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.ceil(w * 2); c.height = Math.ceil(h * 2);
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    d.draw(g, c.width, c.height);
    tiles.set(key, c);
  }
  ctx.drawImage(c, cx - w / 2, cy - h / 2, w, h);
}
