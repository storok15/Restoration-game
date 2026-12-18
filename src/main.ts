import { Game } from './game';
import { H, W } from './ui';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const game = new Game();

let scale = 1, ox = 0, oy = 0, dpr = 1;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = window.innerWidth, ch = window.innerHeight;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  scale = Math.min(cw / W, ch / H);
  ox = (cw - W * scale) / 2;
  oy = (ch - H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

const toLogical = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
};

let activePointer: number | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (activePointer !== null) return;
  activePointer = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  game.down(toLogical(e));
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== activePointer) return;
  game.move(toLogical(e));
});
const end = (e: PointerEvent) => {
  if (e.pointerId !== activePointer) return;
  activePointer = null;
  game.up(toLogical(e));
};
canvas.addEventListener('pointerup', end);
canvas.addEventListener('pointercancel', end);

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  game.draw(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for automated play-testing.
(window as unknown as { __game: Game }).__game = game;
