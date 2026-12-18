// Procedural textures for the layers of a part: bare metal, rust and old paint.
// All functions draw in pixel space of the layer canvas.

export function paintMetal(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#e3e6ea');
  g.addColorStop(0.45, '#a9aeb5');
  g.addColorStop(0.55, '#9ca1a8');
  g.addColorStop(1, '#cfd3d8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Brushed metal streaks.
  for (let y = 0; y < h; y += 1) {
    ctx.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.03 + r() * 0.06})` : `rgba(0,0,0,${0.02 + r() * 0.05})`;
    ctx.fillRect(0, y, w, 1);
  }
}

const RUST = ['#5a2c12', '#7a3d1a', '#8f4a1e', '#a0521c', '#b8662a', '#c27a3a', '#6b3414', '#4a2410'];

export function paintRust(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number) {
  ctx.fillStyle = '#7d4220';
  ctx.fillRect(0, 0, w, h);
  const blobs = Math.floor((w * h) / 900);
  for (let i = 0; i < blobs; i++) {
    const x = r() * w, y = r() * h, rad = 6 + r() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const col = RUST[Math.floor(r() * RUST.length)];
    g.addColorStop(0, col);
    g.addColorStop(1, col + '00');
    ctx.globalAlpha = 0.35 + r() * 0.5;
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.globalAlpha = 1;
  const specks = Math.floor((w * h) / 60);
  for (let i = 0; i < specks; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(40,18,6,0.5)' : 'rgba(210,140,80,0.45)';
    const s = 1 + Math.floor(r() * 3);
    ctx.fillRect(r() * w, r() * h, s, s);
  }
  // Pits.
  for (let i = 0; i < blobs / 3; i++) {
    ctx.fillStyle = 'rgba(30,12,4,0.55)';
    ctx.beginPath();
    ctx.arc(r() * w, r() * h, 1 + r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function paintOldPaint(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  // Sun-bleached top, grimy bottom.
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,235,215,0.35)');
  g.addColorStop(0.5, 'rgba(255,235,215,0.05)');
  g.addColorStop(1, 'rgba(50,30,15,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Dirt streaks running down.
  for (let i = 0; i < w / 10; i++) {
    const x = r() * w, y = r() * h * 0.6, len = 20 + r() * h * 0.5;
    ctx.fillStyle = `rgba(60,38,20,${0.08 + r() * 0.15})`;
    ctx.fillRect(x, y, 2 + r() * 5, len);
  }
  for (let i = 0; i < (w * h) / 80; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.1)';
    ctx.fillRect(r() * w, r() * h, 2, 2);
  }
  // Chips: clusters of holes that show the rust beneath.
  ctx.globalCompositeOperation = 'destination-out';
  const clusters = Math.floor((w * h) / 2600);
  for (let i = 0; i < clusters; i++) {
    const cx = r() * w, cy = r() * h, n = 4 + Math.floor(r() * 9), spread = 6 + r() * 26;
    for (let j = 0; j < n; j++) {
      ctx.beginPath();
      ctx.ellipse(cx + (r() - 0.5) * spread * 2, cy + (r() - 0.5) * spread * 2, 4 + r() * 18, 3 + r() * 11, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
