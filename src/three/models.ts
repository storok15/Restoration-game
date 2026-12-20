// Procedural 3D models: truck parts (extruded from their 2D profiles), tires, screws, tools and props.
import * as THREE from 'three';
import { benchCabinet, benchVise, paintShelf } from './garage';
import { pegboardTools } from './pegboard';
import { toolChest } from './toolchest';

// ---------- Screws ----------

export const screwMats = {
  rusty: new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.8, metalness: 0.4 }),
  shiny: new THREE.MeshStandardMaterial({ color: '#e6e9ee', roughness: 0.2, metalness: 1 }),
  slot: new THREE.MeshStandardMaterial({ color: '#111', roughness: 1 }),
};

// ---------- Tools (tip at origin, tool body extending along +z) ----------

const chrome = new THREE.MeshStandardMaterial({ color: '#d8dde3', metalness: 1, roughness: 0.15 });
const darkMetal = new THREE.MeshStandardMaterial({ color: '#3b4048', metalness: 0.8, roughness: 0.4 });
const rubber = new THREE.MeshStandardMaterial({ color: '#16181c', roughness: 0.9 });

function along(geo: THREE.BufferGeometry, mat: THREE.Material, z: number) {
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = Math.PI / 2;
  m.position.z = z;
  m.castShadow = true;
  return m;
}

export function screwdriver(): THREE.Group {
  const g = new THREE.Group();
  const handleMat = new THREE.MeshPhysicalMaterial({ color: '#e11d48', roughness: 0.3, clearcoat: 0.8 });
  // Phillips tip.
  for (const rot of [0, Math.PI / 2]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.06), chrome);
    fin.position.z = 0.03;
    fin.rotation.z = rot;
    g.add(fin);
  }
  g.add(along(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 12), chrome, 0.33));
  g.add(along(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 16), darkMetal, 0.66));
  g.add(along(new THREE.CylinderGeometry(0.085, 0.075, 0.5, 8), handleMat, 0.94));
  g.add(along(new THREE.CylinderGeometry(0.07, 0.085, 0.06, 8), handleMat, 1.22));
  // Grip ridges.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.4), rubber);
    r.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.95);
    g.add(r);
  }
  return g;
}

/** Airbrush: chrome pen-shaped body, gravity cup, trigger, hose. Returns the cup paint material too. */
export function airbrush(): { group: THREE.Group; paint: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: '#d62828', roughness: 0.3 });
  g.add(along(new THREE.ConeGeometry(0.03, 0.12, 16).rotateX(Math.PI), chrome, 0.06));
  g.add(along(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 16), chrome, 0.15));
  g.add(along(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 20), chrome, 0.43));
  g.add(along(new THREE.CylinderGeometry(0.05, 0.035, 0.18, 20), chrome, 0.77));
  // Gravity-feed cup on top.
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.14, 20, 1, true), chrome);
  cup.material = chrome.clone();
  (cup.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  cup.position.set(0, 0.13, 0.32);
  g.add(cup);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(0.092, 20), paint);
  fill.rotation.x = -Math.PI / 2;
  fill.position.set(0, 0.18, 0.32);
  g.add(fill);
  const lid = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 24), chrome);
  lid.rotation.x = Math.PI / 2;
  lid.position.set(0, 0.2, 0.32);
  g.add(lid);
  // Trigger.
  const trig = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.07, 12), chrome);
  trig.position.set(0, 0.08, 0.5);
  g.add(trig);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), chrome);
  cap.position.set(0, 0.12, 0.5);
  g.add(cap);
  // Hose curling away.
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, -0.04, 0.6), new THREE.Vector3(0, -0.4, 0.8),
    new THREE.Vector3(0.3, -0.6, 1.4), new THREE.Vector3(0.6, -1.2, 2.2));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.025, 8), rubber));
  return { group: g, paint };
}

export function sandblaster(): THREE.Group {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });
  g.add(along(new THREE.CylinderGeometry(0.03, 0.05, 0.12, 16), darkMetal, 0.06));
  g.add(along(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 16), yellow, 0.32));
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.1), rubber);
  grip.position.set(0, -0.17, 0.48);
  grip.rotation.x = -0.3;
  g.add(grip);
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, 0, 0.52), new THREE.Vector3(0, 0, 1.0),
    new THREE.Vector3(0.2, -0.6, 1.4), new THREE.Vector3(0.5, -1.4, 2.2));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.05, 10), rubber));
  return g;
}

export function scraper(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#9a6b3d', roughness: 0.7 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.3), chrome);
  blade.position.z = 0.15;
  g.add(blade);
  g.add(along(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 12), wood, 0.55));
  return g;
}

/** Flat tire spoon (tire lever). Tip at origin, handle along +y. */
export function tireLever(): THREE.Group {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.03), chrome);
  bar.position.y = 0.45;
  g.add(bar);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.35, 0.06), new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 }));
  grip.position.y = 0.75;
  g.add(grip);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12, Math.PI), chrome);
  hook.rotation.y = Math.PI / 2;
  g.add(hook);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

// ---------- Props ----------

export function dish(): THREE.Mesh {
  const pts = [
    [0, 0.01], [0.38, 0.01], [0.48, 0.05], [0.56, 0.12], [0.6, 0.15], [0.585, 0.16], [0.54, 0.13], [0.46, 0.07], [0.36, 0.04], [0, 0.04],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 40),
    new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function jackStand(): THREE.Group {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.5, metalness: 0.3 });
  const base = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 4), red);
  base.position.y = 0.45;
  base.rotation.y = Math.PI / 4;
  g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 12), darkMetal);
  post.position.y = 0.75;
  g.add(post);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.3), darkMetal);
  saddle.position.y = 1.45;
  g.add(saddle);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

export function bench(): THREE.Group {
  const g = new THREE.Group();
  const wood = canvasTex(1024, 512, (c) => {
    c.fillStyle = '#9a6a3a';
    c.fillRect(0, 0, 1024, 512);
    for (let p = 0; p < 6; p++) {
      const y = p * 86;
      c.fillStyle = `hsl(28, 45%, ${32 + ((p * 37) % 9)}%)`;
      c.fillRect(0, y, 1024, 84);
      for (let i = 0; i < 40; i++) {
        c.strokeStyle = `rgba(60,30,10,${0.08 + Math.random() * 0.12})`;
        c.lineWidth = 1 + Math.random() * 2;
        c.beginPath();
        const yy = y + Math.random() * 84;
        c.moveTo(0, yy);
        c.bezierCurveTo(300, yy + Math.random() * 10 - 5, 700, yy + Math.random() * 10 - 5, 1024, yy);
        c.stroke();
      }
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(0, y + 84, 1024, 2);
    }
  });
  const top = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.4, 9), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.75 }));
  top.position.set(0, -0.2, 0.5);
  top.receiveShadow = true;
  // Everything that sits on the bench hides together when the camera dips below it.
  const onTop = new THREE.Group();
  onTop.name = 'benchTop';
  onTop.add(top);
  const vise = benchVise();
  vise.position.set(5.3, 0, 3.0);
  vise.rotation.y = -0.35;
  onTop.add(vise);
  const shelf = paintShelf();
  shelf.position.set(0.4, 0, -3.55);
  onTop.add(shelf);
  const cab = benchCabinet(12, 7);
  cab.position.set(0, -0.4, 4.8);
  onTop.add(cab);
  // Rolling tool chests at both ends of the bench, and the shop floor they stand on.
  for (const s of [-1, 1] as const) {
    const chest = toolChest('#b3261e', 7.5, s);
    chest.position.set(s * 7.9, -7.4, -3.98);
    chest.name = s > 0 ? 'chestR' : 'chestL';
    onTop.add(chest);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.MeshStandardMaterial({ color: '#77736d', roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -7.4, 8);
  floor.receiveShadow = true;
  onTop.add(floor);
  g.add(onTop);
  const peg = canvasTex(128, 128, (c) => {
    // Black pegboard: matte board with dark holes and a faint lit rim.
    c.fillStyle = '#2a2c30';
    c.fillRect(0, 0, 128, 128);
    for (let y = 16; y < 128; y += 32) for (let x = 16; x < 128; x += 32) {
      c.fillStyle = '#4a4d53';
      c.beginPath(); c.arc(x, y + 1, 4.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#050506';
      c.beginPath(); c.arc(x, y, 3.4, 0, Math.PI * 2); c.fill();
    }
  }, [48, 36]);
  // Tall enough to stay behind the part when the camera looks up from below the bench.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: peg, roughness: 0.9 }));
  wall.position.set(0, -1, -4);
  wall.receiveShadow = true;
  g.add(wall);
  const tools = pegboardTools();
  tools.position.z = -3.97;
  tools.name = 'pegTools';
  g.add(tools);
  return g;
}
