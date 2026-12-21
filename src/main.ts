import { Game, HUD_BOTTOM, HUD_TOP, Ptr } from './game';
import { World } from './three/world';
import { Level, levelByNumber, nextLevel } from './levels';
import { loadRestoredTruck, save } from './save';
import { RestoredTruck, Truck } from './truck';
import { H, text, W } from './ui';

const gl = document.getElementById('gl') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLCanvasElement;
const ctx = hud.getContext('2d')!;
const world = new World(gl);

let scale = 1, ox = 0, oy = 0, dpr = 1;
const toLogical = (cx: number, cy: number) => ({ x: (cx - ox) / scale, y: (cy - oy) / scale });
let game: Game | null = null;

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
  game?.down(ptr(e));
});
hud.addEventListener('pointermove', (e) => { if (e.pointerId === active) game?.move(ptr(e)); });
const end = (e: PointerEvent) => {
  if (e.pointerId !== active) return;
  active = null;
  game?.up(ptr(e));
};
hud.addEventListener('pointerup', end);
hud.addEventListener('pointercancel', end);

let last = performance.now();
let frames = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game) game.update(dt);
  else world.update(dt);
  world.render();
  // Snapshot the rusty truck once the camera has settled, for the before/after photo.
  if (game?.shot) { const f = game.shot; game.shot = null; f(gl); }
  if (game && !game.before && !game.truckRestored && game.stageIndex <= 1 && ++frames >= 40) game.captureBefore(gl);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, hud.width, hud.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  if (game) game.hud(ctx);
  else text(ctx, 'Opening the barn…', W / 2, H / 2, 32, '#fbbf24');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/**
 * Build a truck and a game around it. With `play` the level starts straight away with a rusty
 * truck; otherwise this is the start screen, which shows the last truck the player restored.
 */
async function newGame(play: Level | null) {
  const old = game;
  game = null;
  frames = 0;
  old?.truck.dispose();
  const seed = Math.floor(Math.random() * 1e9);
  let level = play ?? nextLevel();
  let truck: Truck | null = null;
  let restored = false;
  const last = play ? undefined : levelByNumber(save.lastLevel);
  const saved = last && loadRestoredTruck<RestoredTruck>(last.n);
  if (last && saved) {
    const t = await Truck.load(world, last.spec, seed);
    try { await t.importRestored(saved); truck = t; level = last; restored = true; } catch { t.dispose(); /* corrupt save: show a rusty truck */ }
  }
  truck ??= await Truck.load(world, level.spec, seed);
  const g = new Game(world, truck, level, toLogical);
  g.truckRestored = restored;
  g.onRestart = (l) => { void newGame(l); };
  g.onExit = () => { void newGame(null); };
  if (play) {
    g.goto(1);
    g.toast(play.intro);
  }
  game = g;
  // Exposed for automated play-testing.
  (window as unknown as { __game: Game; __play: (n: number) => void }).__game = g;
  (window as unknown as { __play: (n: number) => void }).__play = (n) => { void newGame(levelByNumber(n)!); };
}

// Let the loading text paint before the heavy texture setup.
setTimeout(() => { void newGame(null); }, 50);
