import { Vec } from './util';

export const W = 720;
export const H = 1280;

export interface Rect { x: number; y: number; w: number; h: number }

export const inRect = (p: Vec, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

export function text(
  ctx: CanvasRenderingContext2D, s: string, x: number, y: number,
  size: number, color = '#fff', align: CanvasTextAlign = 'center', weight = '700',
) {
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

export function button(ctx: CanvasRenderingContext2D, r: Rect, label: string, color = '#f59e0b', pulse = 0) {
  const grow = Math.sin(pulse * 5) * 3;
  const x = r.x - grow, y = r.y - grow, w = r.w + grow * 2, h = r.h + grow * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.roundRect(x, y + 6, w, h, 22); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.roundRect(x + 6, y + 5, w - 12, h * 0.4, 16); ctx.fill();
  text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 2, 36, '#1f1300');
}

export function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, filled: boolean) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? '#fcd34d' : 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#b45309' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 4;
  ctx.stroke();
}

export function progressBar(ctx: CanvasRenderingContext2D, r: Rect, v: number, color: string) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  if (v > 0) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, Math.max(r.h, r.w * Math.min(1, v)), r.h, r.h / 2); ctx.fill();
  }
}

/** Hex-head bolt. */
export function bolt(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, rusty: boolean, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(-13, -13, 13, 13);
  g.addColorStop(0, rusty ? '#b07a4f' : '#f2f4f7');
  g.addColorStop(1, rusty ? '#5a3418' : '#8b919a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
