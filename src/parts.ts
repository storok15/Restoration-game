// Geometry and line-art for each part of the toy monster truck (side view).
// Coordinates are local to the part, in "part units" (1 unit = 1 logical px at scale 1).

export type PartId = 'body' | 'chassis' | 'wheelR' | 'wheelF';

export interface PartDef {
  id: PartId;
  name: string;
  w: number;
  h: number;
  /** Color of the faded factory paint, or null if the part is bare rusty metal. */
  oldPaint: string | null;
  /** Top-left position in the assembled truck (world coords). */
  assembled: { x: number; y: number };
  /** Bolt positions (local) that hold the part on. */
  bolts: { x: number; y: number }[];
  /** Builds the full silhouette path (used for hit tests and ghosts). */
  outline(ctx: CanvasRenderingContext2D): void;
  /** Fills the scrubbable/paintable metal area in white. */
  mask(ctx: CanvasRenderingContext2D): void;
  /** Draws fixed details on top (glass, tires, seams). */
  overlay(ctx: CanvasRenderingContext2D, opts: { cleanTires: boolean }): void;
}

const TAU = Math.PI * 2;

function bodyPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(12, 172);
  ctx.lineTo(10, 96);
  ctx.quadraticCurveTo(10, 88, 18, 88);
  ctx.lineTo(152, 88);
  ctx.lineTo(172, 26);
  ctx.quadraticCurveTo(175, 18, 184, 18);
  ctx.lineTo(262, 16);
  ctx.quadraticCurveTo(270, 16, 274, 24);
  ctx.lineTo(302, 82);
  ctx.lineTo(396, 92);
  ctx.quadraticCurveTo(414, 95, 416, 112);
  ctx.lineTo(418, 164);
  ctx.quadraticCurveTo(418, 172, 410, 172);
  ctx.lineTo(400, 172);
  ctx.arc(330, 172, 70, 0, Math.PI, true);
  ctx.lineTo(160, 172);
  ctx.arc(90, 172, 70, 0, Math.PI, true);
  ctx.closePath();
}

function windowPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(186, 30);
  ctx.lineTo(258, 28);
  ctx.lineTo(284, 80);
  ctx.lineTo(186, 80);
  ctx.closePath();
}

const body: PartDef = {
  id: 'body',
  name: 'Body',
  w: 420,
  h: 176,
  oldPaint: '#b0483a',
  assembled: { x: 150, y: 458 },
  bolts: [{ x: 188, y: 150 }, { x: 232, y: 150 }],
  outline: bodyPath,
  mask(ctx) {
    ctx.fillStyle = '#fff';
    bodyPath(ctx);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    windowPath(ctx);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  },
  overlay(ctx) {
    // Glass.
    const g = ctx.createLinearGradient(186, 28, 284, 80);
    g.addColorStop(0, '#1b2a3a');
    g.addColorStop(1, '#3f5f7f');
    ctx.fillStyle = g;
    windowPath(ctx);
    ctx.fill();
    ctx.save();
    windowPath(ctx);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(220, 28); ctx.lineTo(240, 28); ctx.lineTo(214, 80); ctx.lineTo(194, 80);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    windowPath(ctx);
    ctx.stroke();
    // Seams.
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(158, 90); ctx.lineTo(158, 150);
    ctx.moveTo(296, 88); ctx.lineTo(296, 168);
    ctx.moveTo(176, 90); ctx.lineTo(176, 168);
    ctx.stroke();
    // Door handle.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(190, 98, 18, 5);
    // Lights.
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.roundRect(404, 102, 12, 16, 3); ctx.fill();
    ctx.fillStyle = '#c2272d';
    ctx.beginPath(); ctx.roundRect(10, 98, 8, 22, 2); ctx.fill();
    // Fender flares.
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(330, 172, 72, Math.PI * 1.02, -0.02); ctx.stroke();
    ctx.beginPath(); ctx.arc(90, 172, 72, Math.PI * 1.02, -0.02); ctx.stroke();
    // Outline.
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    bodyPath(ctx);
    ctx.stroke();
  },
};

// Chassis: frame rail, bumpers, shocks and axle housings.
const AXLES = [110, 350];
function chassisShapes(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.roundRect(20, 12, 420, 24, 6);
  ctx.roundRect(0, 4, 44, 40, 8);
  ctx.roundRect(416, 4, 44, 40, 8);
  for (const a of AXLES) {
    ctx.roundRect(a - 44, 30, 16, 50, 4);
    ctx.roundRect(a + 28, 30, 16, 50, 4);
    ctx.roundRect(a - 48, 70, 96, 22, 9);
  }
}

const chassis: PartDef = {
  id: 'chassis',
  name: 'Chassis',
  w: 460,
  h: 96,
  oldPaint: null,
  assembled: { x: 130, y: 610 },
  bolts: [],
  outline: chassisShapes,
  mask(ctx) {
    ctx.fillStyle = '#fff';
    chassisShapes(ctx);
    ctx.fill();
  },
  overlay(ctx) {
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2.5;
    chassisShapes(ctx);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    for (let x = 60; x < 420; x += 40) {
      ctx.beginPath(); ctx.arc(x, 24, 3.5, 0, TAU); ctx.fill();
    }
    // Shock springs.
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2;
    for (const a of AXLES) for (const sx of [a - 36, a + 36]) {
      ctx.beginPath();
      for (let y = 36; y < 76; y += 7) { ctx.moveTo(sx - 8, y); ctx.lineTo(sx + 8, y + 4); }
      ctx.stroke();
    }
  },
};

function wheel(id: 'wheelR' | 'wheelF', name: string, x: number): PartDef {
  const C = 100;
  return {
    id, name, w: 200, h: 200,
    oldPaint: null,
    assembled: { x, y: 590 },
    bolts: [{ x: C, y: C }],
    outline(ctx) { ctx.beginPath(); ctx.arc(C, C, 99, 0, TAU); },
    mask(ctx) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(C, C, 47, 0, TAU); ctx.fill();
    },
    overlay(ctx, { cleanTires }) {
      const tire = cleanTires ? '#1b1b1e' : '#3b342d';
      ctx.fillStyle = tire;
      ctx.beginPath();
      ctx.arc(C, C, 90, 0, TAU);
      ctx.arc(C, C, 48, 0, TAU, true);
      ctx.fill();
      // Tread lugs.
      for (let i = 0; i < 22; i++) {
        ctx.save();
        ctx.translate(C, C);
        ctx.rotate((i / 22) * TAU);
        ctx.beginPath(); ctx.roundRect(-9, -99, 18, 16, 3); ctx.fill();
        ctx.restore();
      }
      // Sidewall.
      ctx.strokeStyle = cleanTires ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(C, C, 70, 0, TAU); ctx.stroke();
      if (cleanTires) {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(C, C, 80, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
      } else {
        // Caked mud.
        ctx.fillStyle = 'rgba(92,70,45,0.75)';
        for (let i = 0; i < 9; i++) {
          const a = i * 2.39, rr = 60 + (i % 3) * 10;
          ctx.beginPath(); ctx.ellipse(C + Math.cos(a) * rr, C + Math.sin(a) * rr, 9, 5, a, 0, TAU); ctx.fill();
        }
      }
      // Hub details.
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath(); ctx.arc(C + Math.cos(a) * 30, C + Math.sin(a) * 30, 5, 0, TAU); ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(C, C, 47, 0, TAU); ctx.stroke();
    },
  };
}

export const PARTS: Record<PartId, PartDef> = {
  body,
  chassis,
  wheelR: wheel('wheelR', 'Rear wheel', 140),
  wheelF: wheel('wheelF', 'Front wheel', 380),
};

export const PART_IDS: PartId[] = ['chassis', 'body', 'wheelR', 'wheelF'];
