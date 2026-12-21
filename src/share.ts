// The before-and-after picture players can share when a truck is restored.

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const CARD_W = 1080;
export const CARD_H = 1350;

function polaroid(ctx: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, w: number, h: number, rot: number, label: string) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-w / 2 - 18, -h / 2 - 18, w + 36, h + 96);
  ctx.shadowColor = 'transparent';
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.font = `800 40px ${FONT}`;
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, h / 2 + 40);
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, on: boolean) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = on ? '#fcd34d' : 'rgba(255,255,255,0.15)';
  ctx.fill();
  ctx.strokeStyle = on ? '#b45309' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 6;
  ctx.stroke();
}

/** A 1080×1350 card: the rusty photo, the restored photo, stars and the game's name. */
export function shareCard(o: { before: HTMLCanvasElement | null; after: HTMLCanvasElement; name: string; stars: number; quality: number }) {
  const c = document.createElement('canvas');
  c.width = CARD_W; c.height = CARD_H;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, '#26303c');
  bg.addColorStop(1, '#0f141a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  // Faint pegboard holes.
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 30; y < CARD_H; y += 44) for (let x = 30; x < CARD_W; x += 44) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 96px ${FONT}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#1c0f05';
  ctx.strokeText('RESTORATION', CARD_W / 2, 104);
  const g = ctx.createLinearGradient(0, 60, 0, 150);
  g.addColorStop(0, '#fde68a'); g.addColorStop(0.5, '#f59e0b'); g.addColorStop(1, '#b45309');
  ctx.fillStyle = g;
  ctx.fillText('RESTORATION', CARD_W / 2, 104);
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath(); ctx.roundRect(CARD_W / 2 - 150, 162, 300, 56, 10); ctx.fill();
  ctx.font = `800 34px ${FONT}`;
  ctx.fillStyle = '#fff7ed';
  ctx.fillText('G A R A G E', CARD_W / 2, 191);

  if (o.before) polaroid(ctx, o.before, 76, 272, 440, 330, -0.06, 'BEFORE');
  polaroid(ctx, o.after, 410, 590, 600, 450, 0.035, 'AFTER');
  // Arrow from before to after.
  ctx.save();
  ctx.strokeStyle = '#fbbf24';
  ctx.fillStyle = '#fbbf24';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(590, 330); ctx.quadraticCurveTo(760, 330, 770, 500); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(740, 495); ctx.lineTo(800, 495); ctx.lineTo(772, 545); ctx.closePath(); ctx.fill();
  ctx.restore();

  for (let i = 0; i < 3; i++) star(ctx, 118 + i * 92, 812, 38, i < o.stars);
  ctx.font = `700 34px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`${Math.round(o.quality * 100)}% restored`, 210, 886);
  ctx.textAlign = 'center';
  ctx.font = `800 46px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText(o.name, CARD_W / 2, 1222);
  ctx.font = `600 30px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('Bring old toys back to brand new', CARD_W / 2, 1280);
  return c;
}

/**
 * Hand the picture to the phone's share sheet, or download it where sharing files isn't
 * supported. Returns what happened.
 */
export async function sharePicture(card: HTMLCanvasElement, fileName: string): Promise<'shared' | 'saved' | 'cancelled' | 'failed'> {
  const blob = await new Promise<Blob | null>((res) => card.toBlob(res, 'image/png'));
  if (!blob) return 'failed';
  const file = new File([blob], fileName, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Restoration Garage', text: 'Look what I restored in Restoration Garage!' });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
      // Not allowed here (an embedded page, say): fall back to a download.
    }
  }
  // Inside a Claude preview page, files are saved through the page's downloads capability.
  const host = (window as unknown as { claude?: { use(n: string): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null> } }).claude;
  if (host?.use) {
    const dl = await host.use('downloads').catch(() => null);
    if (dl) {
      try { await dl.save({ filename: fileName, data: blob }); return 'saved'; } catch (e) {
        return (e as { code?: string }).code === 'declined' ? 'cancelled' : 'failed';
      }
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'saved';
  } catch {
    return 'failed';
  }
}
