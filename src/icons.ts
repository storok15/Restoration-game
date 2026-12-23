// Hand-drawn canvas icons for the menus (no image files).

export function coin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.fillStyle = '#b45309';
  ctx.beginPath(); ctx.arc(x, y + r * 0.12, r, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, '#fde68a');
  g.addColorStop(1, '#f59e0b');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = r * 0.14;
  ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, Math.PI * 2); ctx.stroke();
  // Wrench-like bolt mark in the middle.
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    ctx.lineTo(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36);
  }
  ctx.fill();
  ctx.restore();
}

export function gift(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  // Bow.
  ctx.fillStyle = '#facc15';
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(d * 16, -38, 18, 11, d * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Box and lid.
  ctx.fillStyle = '#dc2626';
  ctx.beginPath(); ctx.roundRect(-34, -18, 68, 52, 6); ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath(); ctx.roundRect(-40, -32, 80, 18, 5); ctx.fill();
  // Ribbon.
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-7, -32, 14, 66);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(-34, -14, 68, 6);
  ctx.restore();
}

export function shop(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  // Building.
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath(); ctx.roundRect(-36, -12, 72, 48, 4); ctx.fill();
  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath(); ctx.roundRect(-26, 0, 22, 36, 3); ctx.fill();
  ctx.fillStyle = '#7dd3fc';
  ctx.beginPath(); ctx.roundRect(4, 0, 24, 20, 3); ctx.fill();
  // Striped scalloped awning.
  const n = 5, w = 84 / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? '#f8fafc' : '#16a34a';
    ctx.beginPath();
    ctx.moveTo(-42 + i * w, -38);
    ctx.lineTo(-42 + (i + 1) * w, -38);
    ctx.lineTo(-42 + (i + 1) * w, -18);
    ctx.arc(-42 + (i + 0.5) * w, -18, w / 2, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function speaker(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, muted: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(-30, -12); ctx.lineTo(-12, -12); ctx.lineTo(8, -30); ctx.lineTo(8, 30); ctx.lineTo(-12, 12); ctx.lineTo(-30, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  if (muted) {
    ctx.strokeStyle = '#f87171';
    ctx.beginPath(); ctx.moveTo(18, -14); ctx.lineTo(42, 14); ctx.moveTo(42, -14); ctx.lineTo(18, 14); ctx.stroke();
  } else {
    for (const r of [16, 30]) { ctx.beginPath(); ctx.arc(10, 0, r, -0.8, 0.8); ctx.stroke(); }
  }
  ctx.restore();
}

export function wrench(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color = '#cbd5e1', bg = '#1e293b') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 4);
  ctx.scale(s / 100, s / 100);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-8, -10, 16, 60, 8); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -24, 22, 0, Math.PI * 2); ctx.fill();
  // Jaw opening, painted in the background color.
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(-9, -52, 18, 30, 3); ctx.fill();
  ctx.restore();
}

export function paintDrop(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, colors: string[]) {
  const n = colors.length;
  colors.forEach((c, i) => {
    const a = n === 1 ? 0 : (i / n) * Math.PI * 2;
    const cx = x + (n === 1 ? 0 : Math.cos(a) * s * 0.22), cy = y + (n === 1 ? 0 : Math.sin(a) * s * 0.22);
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(cx, cy, n === 1 ? s * 0.4 : s * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

/** Little truck, side view, centred on (x, y): a monster truck, a pickup or a tractor (or a train, or a robot from the front). */
export function truck(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, kind: 'monster' | 'pickup' | 'tractor' | 'robot' | 'train' = 'monster') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  if (kind === 'train') {
    ctx.fillStyle = color;
    // Cab, boiler, stack, dome and cowcatcher.
    ctx.fillRect(-42, -30, 28, 40);
    ctx.fillRect(-46, -36, 36, 7);
    ctx.beginPath(); ctx.roundRect(-16, -18, 56, 26, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(22, -18); ctx.lineTo(19, -38); ctx.lineTo(37, -38); ctx.lineTo(34, -18); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -18, 7, Math.PI, 0); ctx.fill();
    ctx.fillRect(-44, 8, 84, 7);
    ctx.beginPath(); ctx.moveTo(38, 10); ctx.lineTo(52, 30); ctx.lineTo(38, 30); ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(-36, -23, 15, 14);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(42, -6, 6, 0, Math.PI * 2); ctx.fill();
    for (const [wx, wr] of [[-28, 13], [1, 13], [27, 8]]) {
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(wx, 31 - wr, wr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ca3af';
      ctx.beginPath(); ctx.arc(wx, 31 - wr, wr * 0.42, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }
  if (kind === 'robot') {
    ctx.fillStyle = color;
    // Head, body, arms, legs and feet.
    ctx.beginPath(); ctx.roundRect(-17, -38, 34, 24, 5); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-27, -11, 54, 38, 6); ctx.fill();
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.roundRect(s * 35 - 5, -8, 10, 28, 5); ctx.fill();
      ctx.fillRect(s * 12 - 5, 27, 10, 10);
      ctx.beginPath(); ctx.roundRect(s * 13 - 11, 36, 22, 9, 3); ctx.fill();
    }
    ctx.fillRect(-1.5, -48, 3, 11);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(0, -49, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.roundRect(-20, -3, 40, 20, 3); ctx.fill();
    ctx.fillStyle = '#a5f3fc';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 8, -27, 5, 0, Math.PI * 2); ctx.fill(); }
    ['#ef4444', '#fbbf24', '#22c55e', '#3b82f6'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(-13.5 + i * 9, 7, 3.6, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    return;
  }
  if (kind === 'tractor') {
    // Hood and exhaust in front, seat and big fender at the back.
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(-6, -18, 50, 18, 5); ctx.fill();
    ctx.fillRect(28, -32, 5, 16);
    ctx.beginPath(); ctx.arc(-24, 4, 30, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.fillRect(-14, -36, 4, 16);
    ctx.beginPath(); ctx.arc(-12, -38, 8, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = '#111827'; ctx.stroke();
    for (const [wx, wy, wr] of [[-24, 10, 24], [32, 18, 12]]) {
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(wx, wy, wr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ca3af';
      ctx.beginPath(); ctx.arc(wx, wy, wr * 0.42, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }
  const big = kind === 'monster';
  const wr = big ? 19 : 13, wy = big ? 16 : 12;
  ctx.fillStyle = color;
  if (big) {
    ctx.beginPath(); ctx.roundRect(-46, -14, 92, 22, 5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, -14); ctx.lineTo(-8, -34); ctx.lineTo(18, -34); ctx.lineTo(28, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath(); ctx.moveTo(-4, -16); ctx.lineTo(0, -30); ctx.lineTo(15, -30); ctx.lineTo(22, -16); ctx.closePath(); ctx.fill();
  } else {
    // Long low body: bed at the back, cab, then the hood.
    ctx.beginPath(); ctx.roundRect(-50, -12, 100, 20, 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, -12); ctx.lineTo(-8, -32); ctx.lineTo(10, -32); ctx.lineTo(20, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath(); ctx.moveTo(-3, -15); ctx.lineTo(-3, -28); ctx.lineTo(8, -28); ctx.lineTo(15, -15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-4, -36, 14, 4);
  }
  for (const wx of [-28, 28]) {
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.arc(wx, wy, wr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath(); ctx.arc(wx, wy, wr * 0.42, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Padlock centred on (x, y). */
export function lock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(0, -10, 20, Math.PI, 0); ctx.lineTo(20, 4); ctx.moveTo(-20, 4); ctx.lineTo(-20, -10); ctx.stroke();
  ctx.fillStyle = '#64748b';
  ctx.beginPath(); ctx.roundRect(-30, 0, 60, 44, 8); ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.arc(0, 18, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-3, 18, 6, 14);
  ctx.restore();
}

/** Settings cog. */
export function gear(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color = '#e2e8f0') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  ctx.fillStyle = color;
  ctx.beginPath();
  const teeth = 8;
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2, a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 ? 36 : 48;
    ctx.arc(0, 0, r, a0, a1);
  }
  ctx.closePath();
  ctx.moveTo(18, 0);
  ctx.arc(0, 0, 18, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.restore();
}

/** Gold trophy cup. */
export function trophy(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  const g = ctx.createLinearGradient(-30, -40, 30, 30);
  g.addColorStop(0, '#fde68a');
  g.addColorStop(1, '#d97706');
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 8;
  // Handles.
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * 30, -18, 14, k < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, k < 0 ? Math.PI * 1.5 : Math.PI * 0.5, k > 0); ctx.stroke(); }
  ctx.fillStyle = g;
  // Cup.
  ctx.beginPath(); ctx.moveTo(-32, -38); ctx.lineTo(32, -38); ctx.quadraticCurveTo(30, 6, 0, 10); ctx.quadraticCurveTo(-30, 6, -32, -38); ctx.fill();
  // Stem and base.
  ctx.fillRect(-6, 8, 12, 16);
  ctx.beginPath(); ctx.roundRect(-24, 22, 48, 12, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(-14, -22, 5, 11, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Metal-flake sparkle: a shiny silver-blue blob with four-point glints. */
export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  const g = ctx.createRadialGradient(-14, -16, 4, 0, 0, 46);
  g.addColorStop(0, '#f8fafc');
  g.addColorStop(0.45, '#94a3b8');
  g.addColorStop(1, '#334155');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 4, 38, 0, Math.PI * 2); ctx.fill();
  const glint = (gx: number, gy: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(gx, gy - r); ctx.quadraticCurveTo(gx, gy, gx + r, gy); ctx.quadraticCurveTo(gx, gy, gx, gy + r);
    ctx.quadraticCurveTo(gx, gy, gx - r, gy); ctx.quadraticCurveTo(gx, gy, gx, gy - r);
    ctx.fill();
  };
  ctx.fillStyle = '#fff';
  glint(-12, -10, 18);
  glint(22, 18, 11);
  ctx.fillStyle = '#fde68a';
  glint(26, -26, 13);
  ctx.restore();
}

export function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, full: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  ctx.beginPath();
  ctx.moveTo(0, 42);
  ctx.bezierCurveTo(-78, -8, -44, -62, 0, -24);
  ctx.bezierCurveTo(44, -62, 78, -8, 0, 42);
  ctx.closePath();
  if (full) { ctx.fillStyle = '#f43f5e'; ctx.fill(); }
  ctx.strokeStyle = full ? '#fecdd3' : '#fb7185';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}
