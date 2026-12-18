// A tiny path interface shared by the 2D canvas (texture masks) and Three.js shapes (3D geometry),
// so each part's outline is written once and used for both.

export interface PathSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  arc(cx: number, cy: number, r: number, a0: number, a1: number, ccw?: boolean): void;
  closePath(): void;
}

export const TAU = Math.PI * 2;

export function roundRect(s: PathSink, x: number, y: number, w: number, h: number, r: number) {
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  s.closePath();
}

export function circle(s: PathSink, cx: number, cy: number, r: number) {
  s.moveTo(cx + r, cy);
  s.arc(cx, cy, r, 0, TAU);
  s.closePath();
}
