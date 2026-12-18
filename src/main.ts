import { Game, HUD_BOTTOM, HUD_TOP, Ptr } from './game';
import { World } from './three/world';
import { H, W } from './ui';

const gl = document.getElementById('gl') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLCanvasElement;
const ctx = hud.getContext('2d')!;
const world = new World(gl);

let scale = 1, ox = 0, oy = 0, dpr = 1;
const toLogical = (cx: number, cy: number) => ({ x: (cx - ox) / scale, y: (cy - oy) / scale });
const game = new Game(world, toLogical);

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = window.innerWidth, ch = window.innerHeight;
  hud.width = Math.round(cw * dpr);
  hud.height = Math.round(ch * dpr);
  scale = Math.min(cw / W, ch / H);
  ox = (cw - W * scale) / 2;
  oy = (ch - H * scale) / 2;
  world.hudTop = (oy + HUD_TOP * scale) / ch;
  world.hudBottom = (ch - (oy + HUD_BOTTOM * scale)) / ch;
  world.resize(cw, ch);
}
window.addEventListener('resize', resize);
resize();

const ptr = (e: PointerEvent): Ptr => ({ ...toLogical(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY });
let active: number | null = null;
hud.addEventListener('pointerdown', (e) => {
  if (active !== null) return;
  active = e.pointerId;
  hud.setPointerCapture(e.pointerId);
  game.down(ptr(e));
});
hud.addEventListener('pointermove', (e) => { if (e.pointerId === active) game.move(ptr(e)); });
const end = (e: PointerEvent) => {
  if (e.pointerId !== active) return;
  active = null;
  game.up(ptr(e));
};
hud.addEventListener('pointerup', end);
hud.addEventListener('pointercancel', end);

let last = performance.now();
let frames = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  world.render();
  // Snapshot the rusty truck once the camera has settled, for the before/after photo.
  if (!game.before && game.stageIndex === 0 && ++frames >= 40) game.captureBefore(gl);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, hud.width, hud.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  game.hud(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for automated play-testing.
(window as unknown as { __game: Game }).__game = game;
