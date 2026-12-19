// Garage set dressing: a bench vise, paint bottles and the drawer cabinet. Pegboard tools are in pegboard.ts.
import * as THREE from 'three';

const steel = new THREE.MeshStandardMaterial({ color: '#b8bec6', metalness: 0.9, roughness: 0.3 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#4a4f57', metalness: 0.8, roughness: 0.45 });
const castBlue = new THREE.MeshStandardMaterial({ color: '#1e4fa0', metalness: 0.3, roughness: 0.55 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Classic bench vise; the base sits on y = 0, jaws along x. */
export function benchVise(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 24), castBlue, [0, 0.06, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), castBlue, [0, 0.35, 0]));
  // Fixed jaw and sliding jaw with steel jaw plates.
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.38, 0.62), castBlue, [0.12, 0.75, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.22, 0.6), darkSteel, [0, 0.82, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.38, 0.62), castBlue, [-0.42, 0.75, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.22, 0.6), darkSteel, [-0.29, 0.82, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.75, 0.18, 0.32), castBlue, [-0.25, 0.48, 0]));
  // Lead screw and T handle.
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 12), steel, [-0.75, 0.6, 0], [0, 0, Math.PI / 2]));
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 10), steel, [-1.02, 0.6, 0], [Math.PI / 2, 0, 0]));
  for (const z of [-0.47, 0.47]) g.add(mesh(new THREE.SphereGeometry(0.06, 12, 8), steel, [-1.02, 0.6, z]));
  // Anvil pad at the back.
  g.add(mesh(new THREE.BoxGeometry(0.35, 0.08, 0.4), darkSteel, [0.38, 0.6, 0]));
  return g;
}

/** Airbrush paint dropper bottle; sits on y = 0. */
function paintBottle(color: string) {
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: '#f1f5f9', roughness: 0.25, transmission: 0, clearcoat: 0.6 });
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 16), body, [0, 0.18, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.2, 16), paint, [0, 0.16, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.08, 16), body, [0, 0.4, 0]));
  g.add(mesh(new THREE.ConeGeometry(0.05, 0.18, 12), paint, [0, 0.53, 0]));
  return g;
}

/** Spray can; sits on y = 0. */
function sprayCan(color: string) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 });
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.75, 18), paint, [0, 0.375, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.1, 18), steel, [0, 0.8, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.22, 18), paint, [0, 0.95, 0]));
  return g;
}

/** Row of paint bottles and spray cans for the back edge of the bench. */
export function paintShelf(): THREE.Group {
  const g = new THREE.Group();
  const colors = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#1d4ed8', '#7b2cbf', '#16161a', '#f1f1f1', '#84cc16', '#ec4899'];
  colors.forEach((c, i) => {
    const b = paintBottle(c);
    b.position.set(-2.9 + i * 0.32 + (i % 2) * 0.02, 0, (i % 2) * 0.28);
    g.add(b);
  });
  [['#b91c1c', 0.8], ['#e5e7eb', 1.25], ['#111827', 1.7]].forEach(([c, x]) => {
    const can = sprayCan(c as string);
    can.position.set(x as number, 0, 0.1);
    g.add(can);
  });
  return g;
}

/** Drawer cabinet under the bench; its front face is the plane z = 0, its top at y = 0. */
export function benchCabinet(width: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: '#8e2b22', metalness: 0.4, roughness: 0.5 });
  const drawer = new THREE.MeshStandardMaterial({ color: '#a83429', metalness: 0.4, roughness: 0.45 });
  g.add(mesh(new THREE.BoxGeometry(width, height, 0.4), body, [0, -height / 2, -0.2]));
  const cols = 6, rows = 3, gap = 0.18;
  const dw = (width - gap * (cols + 1)) / cols, dh = (height - 0.6 - gap * (rows + 1)) / rows;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = -width / 2 + gap + dw / 2 + c * (dw + gap);
    const y = -0.3 - gap - dh / 2 - r * (dh + gap);
    g.add(mesh(new THREE.BoxGeometry(dw, dh, 0.08), drawer, [x, y, 0.04]));
    g.add(mesh(new THREE.BoxGeometry(dw * 0.45, 0.12, 0.12), steel, [x, y + dh * 0.25, 0.14]));
  }
  return g;
}
