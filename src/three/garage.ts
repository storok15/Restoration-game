// Garage set dressing: hand tools hanging on the pegboard, a bench vise and paint bottles.
import * as THREE from 'three';

const steel = new THREE.MeshStandardMaterial({ color: '#b8bec6', metalness: 0.9, roughness: 0.3 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#4a4f57', metalness: 0.8, roughness: 0.45 });
const castBlue = new THREE.MeshStandardMaterial({ color: '#1e4fa0', metalness: 0.3, roughness: 0.55 });
const wood = new THREE.MeshStandardMaterial({ color: '#a8743f', roughness: 0.7 });
const black = new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.6 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Peg sticking out of the board, at the origin. */
function peg() {
  return mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8), darkSteel, [0, 0, 0.11], [Math.PI / 2, 0, 0]);
}

// Tools are built flat against the wall (in the x-y plane), facing +z.

function hammer() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.3, 12), wood, [0, -0.6, 0.12]));
  g.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.35, 12), black, [0, -1.1, 0.12]));
  const head = mesh(new THREE.BoxGeometry(0.62, 0.16, 0.16), steel, [0, 0.06, 0.12]);
  g.add(head);
  // Claw.
  for (const dz of [-0.04, 0.04]) g.add(mesh(new THREE.ConeGeometry(0.05, 0.3, 8), steel, [-0.42, 0.1, 0.12 + dz], [0, 0, 1.2]));
  g.add(peg());
  return g;
}

function wrench(len: number) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.11 * len, len, 0.03), steel, [0, -len / 2, 0.12]));
  // Ring end at the top, open end at the bottom.
  g.add(mesh(new THREE.TorusGeometry(0.1 * len, 0.035 * len, 8, 20), steel, [0, 0.02, 0.12]));
  const open = mesh(new THREE.TorusGeometry(0.11 * len, 0.04 * len, 8, 16, Math.PI * 1.3), steel, [0, -len - 0.06 * len, 0.12], [0, 0, -Math.PI * 0.15 + Math.PI]);
  g.add(open);
  g.add(peg());
  return g;
}

function pliers() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#d42b2b', roughness: 0.45 });
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.5, 0.04), steel, [s * 0.03, 0.1, 0.12], [0, 0, s * 0.08]));
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.75, 10), red, [s * 0.13, -0.5, 0.12], [0, 0, s * 0.22]));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), darkSteel, [0, -0.12, 0.13], [Math.PI / 2, 0, 0]));
  g.add(peg());
  return g;
}

function screwdriver(color: string, len: number) {
  const g = new THREE.Group();
  const handle = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.42, 10), handle, [0, 0, 0.12]));
  g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 8), steel, [0, -0.21 - len / 2, 0.12]));
  return g;
}

/** A rack of screwdrivers hanging through a strip of holes. */
function screwdriverRack() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.25, 0.08, 0.26), darkSteel, [0, 0.22, 0.13]));
  [['#e11d48', 0.7], ['#f59e0b', 0.55], ['#2563eb', 0.8], ['#16a34a', 0.6], ['#111827', 0.45]].forEach(([c, l], i) => {
    const sd = screwdriver(c as string, l as number);
    sd.position.set(-0.48 + i * 0.24, 0.42, 0);
    g.add(sd);
  });
  return g;
}

function handSaw() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(1.6, 0.05); shape.lineTo(1.6, -0.28); shape.lineTo(0, -0.55); shape.closePath();
  const blade = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: false }), steel, [-0.1, 0, 0.1]);
  g.add(blade);
  const grip = mesh(new THREE.BoxGeometry(0.42, 0.55, 0.08), wood, [-0.3, -0.25, 0.12]);
  g.add(grip);
  g.add(mesh(new THREE.TorusGeometry(0.12, 0.04, 8, 16), wood, [-0.3, -0.22, 0.17]));
  g.add(peg());
  return g;
}

function tapeMeasure() {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.4, 0.18), yellow, [0, -0.2, 0.14]));
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.19, 16), black, [0, -0.2, 0.14], [Math.PI / 2, 0, 0]));
  g.add(peg());
  return g;
}

/** Tools hanging on the pegboard. The board is the plane z = 0 of the returned group. */
export function pegboardTools(): THREE.Group {
  const g = new THREE.Group();
  const add = (o: THREE.Object3D, x: number, y: number, rz = 0) => { o.position.set(x, y, 0); o.rotation.z = rz; g.add(o); };
  add(hammer(), -4.6, 5.3);
  add(wrench(0.9), -3.5, 5.4);
  add(wrench(0.75), -3.1, 5.35);
  add(wrench(0.6), -2.75, 5.3);
  add(pliers(), -1.9, 5.4);
  add(screwdriverRack(), -0.4, 5.1);
  add(handSaw(), 1.3, 5.6);
  add(tapeMeasure(), 3.6, 5.5);
  add(wrench(1.0), 4.4, 5.5, 0.15);
  add(hammer(), 5.4, 5.3, -0.1);
  return g;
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
