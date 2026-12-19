// Rolling tool chest (lower cabinet on casters plus a top chest) that stands beside the workbench.
import * as THREE from 'three';

const chrome = new THREE.MeshStandardMaterial({ color: '#e3e6ea', metalness: 1, roughness: 0.18 });
const trim = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.55 });
const rubber = new THREE.MeshStandardMaterial({ color: '#202124', roughness: 0.9 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Full-width pull bar on standoffs, centred at (x, y) on the face z. */
function pull(g: THREE.Group, w: number, y: number, z: number) {
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, w, 12), chrome, [0, y, z + 0.1], [0, 0, Math.PI / 2]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.1), chrome, [s * (w / 2 - 0.04), y, z + 0.05]));
}

/**
 * A column of drawers filling a w x h face whose bottom edge is at y0 and front is at z.
 * `rows` gives each row's relative height and how many drawers sit side by side in it.
 */
function drawers(g: THREE.Group, paint: THREE.Material, w: number, y0: number, h: number, z: number, rows: [number, number][]) {
  const gap = 0.06;
  const total = rows.reduce((a, [r]) => a + r, 0);
  let y = y0 + h - gap;
  for (const [r, cols] of rows) {
    const dh = (h - gap * (rows.length + 1)) * (r / total);
    const dw = (w - gap * (cols + 1)) / cols;
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + gap + dw / 2 + c * (dw + gap);
      const d = new THREE.Group();
      d.position.x = x;
      d.add(mesh(new THREE.BoxGeometry(dw, dh, 0.06), paint, [0, y - dh / 2, z + 0.03]));
      pull(d, dw * 0.88, y - Math.min(0.14, dh * 0.25), z + 0.06);
      g.add(d);
    }
    y -= dh + gap;
  }
}

function sideHandle(g: THREE.Group, x: number, y: number, z: number, h: number, s: number) {
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, h, 12), chrome, [x + s * 0.18, y, z]));
  for (const dy of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 10), chrome, [x + s * 0.09, y + (dy * h) / 2 - dy * 0.04, z], [0, 0, Math.PI / 2]));
}

function caster(x: number, z: number) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.06, 0.3), chrome, [x, 0.57, z]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.03, 0.34, 0.2), chrome, [x + s * 0.1, 0.38, z]));
  g.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 20), rubber, [x, 0.22, z], [0, 0, Math.PI / 2]));
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 12), chrome, [x, 0.22, z], [0, 0, Math.PI / 2]));
  return g;
}

/**
 * Tool chest whose origin is on the floor, centred in x, with its back against the wall at z = 0
 * and its front facing +z. `lowH` is the height from the floor to the top of the lower cabinet.
 */
export function toolChest(color: string, lowH: number, handleSide: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.3 });
  const w = 3.0, d = 3.6;

  // Lower rolling cabinet.
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) for (const z of [0.35, d - 0.35]) g.add(caster(x, z));
  const bodyH = lowH - 0.6 - 0.1;
  g.add(mesh(new THREE.BoxGeometry(w, bodyH, d), paint, [0, 0.6 + bodyH / 2, d / 2]));
  // Black corner bumpers and rubber work mat.
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, bodyH, 0.1), trim, [s * (w / 2 + 0.02), 0.6 + bodyH / 2, d + 0.02]));
  g.add(mesh(new THREE.BoxGeometry(w + 0.08, 0.1, d + 0.08), rubber, [0, lowH - 0.05, d / 2]));
  drawers(g, paint, w - 0.1, 0.75, bodyH - 0.25, d, [[1, 2], [1, 2], [1.2, 1], [1.2, 1], [1.5, 1], [2, 1], [2.6, 1]]);
  sideHandle(g, handleSide * (w / 2), lowH - 1.2, d * 0.5, 1.2, handleSide);

  // Top chest.
  const tw = w - 0.1, td = 2.6, th = 2.9, ty = lowH;
  g.add(mesh(new THREE.BoxGeometry(tw, th, td), paint, [0, ty + th / 2, td / 2]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, th, 0.1), trim, [s * (tw / 2 + 0.02), ty + th / 2, td + 0.02]));
  drawers(g, paint, tw - 0.1, ty + 0.1, th - 0.7, td, [[1, 3], [1, 2], [1, 2], [1.3, 1], [1.3, 1], [1.6, 1]]);
  // Lid with a black lip, chrome hinge line and a small badge.
  g.add(mesh(new THREE.BoxGeometry(tw + 0.08, 0.5, td + 0.06), paint, [0, ty + th - 0.25, td / 2]));
  g.add(mesh(new THREE.BoxGeometry(tw + 0.1, 0.08, td + 0.1), trim, [0, ty + th - 0.52, td / 2]));
  g.add(mesh(new THREE.BoxGeometry(tw + 0.06, 0.05, 0.08), chrome, [0, ty + th + 0.02, 0.05]));
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.14, 0.03), chrome, [0, ty + th - 0.24, td + 0.045]));
  g.add(mesh(new THREE.BoxGeometry(0.62, 0.08, 0.02), trim, [0, ty + th - 0.24, td + 0.06]));
  for (const s of [-1, 1]) sideHandle(g, s * (tw / 2), ty + th - 1.1, td / 2, 0.8, s as 1 | -1);
  return g;
}
