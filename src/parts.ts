// The restorable parts of the toy monster truck. Each part is a 2D side profile (in "part units",
// 100 units = 1 world unit) that is extruded into 3D. The same profile drives the texture mask
// used for scrubbing and painting.
import { circle, PathSink, roundRect, TAU } from './shapes';

export type WheelId = 'wFN' | 'wFF' | 'wRN' | 'wRF';
export type PartId = 'body' | 'chassis' | WheelId;

export interface Piece {
  build(s: PathSink): void;
  /** Extrusion depth in world units, centered on z. */
  depth: number;
  z: number;
}

export interface PartDef {
  id: PartId;
  name: string;
  w: number;
  h: number;
  oldPaint: string | null;
  pieces: Piece[];
  /** Fills the scrubbable area in white. */
  mask(ctx: CanvasRenderingContext2D): void;
  /** Fixed details drawn on top of the layers (glass, seams, lights). */
  overlay(ctx: CanvasRenderingContext2D): void;
}

function fillPieces(ctx: CanvasRenderingContext2D, pieces: Piece[]) {
  ctx.fillStyle = '#fff';
  for (const p of pieces) {
    ctx.beginPath();
    p.build(ctx);
    ctx.fill();
  }
}

function bodyPath(s: PathSink) {
  s.moveTo(12, 172);
  s.lineTo(10, 96);
  s.quadraticCurveTo(10, 88, 18, 88);
  s.lineTo(152, 88);
  s.lineTo(172, 26);
  s.quadraticCurveTo(175, 18, 184, 18);
  s.lineTo(262, 16);
  s.quadraticCurveTo(270, 16, 274, 24);
  s.lineTo(302, 82);
  s.lineTo(396, 92);
  s.quadraticCurveTo(414, 95, 416, 112);
  s.lineTo(418, 164);
  s.quadraticCurveTo(418, 172, 410, 172);
  s.lineTo(400, 172);
  s.arc(330, 172, 70, 0, Math.PI, true);
  s.lineTo(160, 172);
  s.arc(90, 172, 70, 0, Math.PI, true);
  s.closePath();
}

function windowPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(186, 30);
  ctx.lineTo(258, 28);
  ctx.lineTo(284, 80);
  ctx.lineTo(186, 80);
  ctx.closePath();
}

const bodyPieces: Piece[] = [{ build: bodyPath, depth: 2.0, z: 0 }];

const body: PartDef = {
  id: 'body',
  name: 'Body',
  w: 420,
  h: 176,
  oldPaint: '#b0483a',
  pieces: bodyPieces,
  mask(ctx) {
    fillPieces(ctx, bodyPieces);
    ctx.globalCompositeOperation = 'destination-out';
    windowPath(ctx);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  },
  overlay(ctx) {
    const g = ctx.createLinearGradient(186, 28, 284, 80);
    g.addColorStop(0, '#1b2a3a');
    g.addColorStop(1, '#4a6d8f');
    ctx.fillStyle = g;
    windowPath(ctx);
    ctx.fill();
    ctx.save();
    windowPath(ctx);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(220, 28); ctx.lineTo(240, 28); ctx.lineTo(214, 80); ctx.lineTo(194, 80);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    windowPath(ctx);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(158, 90); ctx.lineTo(158, 150);
    ctx.moveTo(296, 88); ctx.lineTo(296, 168);
    ctx.moveTo(176, 90); ctx.lineTo(176, 168);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(190, 98, 18, 5);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.roundRect(392, 102, 14, 16, 3); ctx.fill();
    ctx.fillStyle = '#c2272d';
    ctx.beginPath(); ctx.roundRect(20, 98, 10, 22, 2); ctx.fill();
    // Fender flares (also darken the inside of the arches in 3D).
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(330, 172, 72, Math.PI * 1.02, -0.02); ctx.stroke();
    ctx.beginPath(); ctx.arc(90, 172, 72, Math.PI * 1.02, -0.02); ctx.stroke();
  },
};

// Chassis: frame rails, bumpers, shocks and axle housings.
export const AXLES = [110, 350];
const chassisPieces: Piece[] = [
  { build: (s) => roundRect(s, 20, 12, 420, 24, 6), depth: 0.2, z: 0.7 },
  { build: (s) => roundRect(s, 20, 12, 420, 24, 6), depth: 0.2, z: -0.7 },
  { build: (s) => { roundRect(s, 0, 4, 44, 40, 8); roundRect(s, 416, 4, 44, 40, 8); }, depth: 2.2, z: 0 },
  ...[0.78, -0.78].map((z) => ({
    build: (s: PathSink) => { for (const a of AXLES) { roundRect(s, a - 44, 30, 16, 50, 4); roundRect(s, a + 28, 30, 16, 50, 4); } },
    depth: 0.14, z,
  })),
  { build: (s) => { for (const a of AXLES) roundRect(s, a - 48, 70, 96, 22, 9); }, depth: 2.5, z: 0 },
];

const chassis: PartDef = {
  id: 'chassis',
  name: 'Chassis',
  w: 460,
  h: 96,
  oldPaint: null,
  pieces: chassisPieces,
  mask(ctx) { fillPieces(ctx, chassisPieces); },
  overlay(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    for (let x = 60; x < 420; x += 40) {
      ctx.beginPath(); ctx.arc(x, 24, 3.5, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2;
    for (const a of AXLES) for (const sx of [a - 36, a + 36]) {
      ctx.beginPath();
      for (let y = 36; y < 76; y += 7) { ctx.moveTo(sx - 8, y); ctx.lineTo(sx + 8, y + 4); }
      ctx.stroke();
    }
  },
};

// Wheel rim (the metal part; the tire is a separate rubber mesh).
function rim(id: WheelId, name: string): PartDef {
  const pieces: Piece[] = [{ build: (s) => circle(s, 50, 50, 47), depth: 0.36, z: 0 }];
  return {
    id, name, w: 100, h: 100, oldPaint: null, pieces,
    mask(ctx) { fillPieces(ctx, pieces); },
    overlay(ctx) {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath(); ctx.arc(50 + Math.cos(a) * 30, 50 + Math.sin(a) * 30, 5, 0, TAU); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(50, 50, 15, 0, TAU); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(50, 50, 42, 0, TAU); ctx.stroke();
    },
  };
}

export const WHEEL_IDS: WheelId[] = ['wFN', 'wFF', 'wRN', 'wRF'];

export const PARTS: Record<PartId, PartDef> = {
  body,
  chassis,
  wFN: rim('wFN', 'Front wheel'),
  wFF: rim('wFF', 'Front wheel'),
  wRN: rim('wRN', 'Rear wheel'),
  wRF: rim('wRF', 'Rear wheel'),
};

export const PART_IDS: PartId[] = ['body', 'chassis', ...WHEEL_IDS];
