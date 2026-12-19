// Tools hanging on the black pegboard, grouped with label plates like a real shop wall.
// Everything is built flat against the board: the board is the plane z = 0 and tools face +z.
import * as THREE from 'three';

const V = THREE.Vector3;
const chrome = new THREE.MeshStandardMaterial({ color: '#dfe3e8', metalness: 1, roughness: 0.2 });
const satin = new THREE.MeshStandardMaterial({ color: '#a3aab2', metalness: 0.9, roughness: 0.38 });
const black = new THREE.MeshStandardMaterial({ color: '#121316', roughness: 0.5 });
const rubber = new THREE.MeshStandardMaterial({ color: '#1d1e21', roughness: 0.85 });
const hickory = new THREE.MeshStandardMaterial({ color: '#d3a467', roughness: 0.5 });
const castGrey = new THREE.MeshStandardMaterial({ color: '#7c838c', metalness: 0.55, roughness: 0.45 });
const plastics = new Map<string, THREE.MeshStandardMaterial>();
function plastic(color: string) {
  let m = plastics.get(color);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.32 }); plastics.set(color, m); }
  return m;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Extruded flat shape, centred on z = 0. */
function extrude(shape: THREE.Shape, depth: number, bevel = 0.012) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 18,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Metal J-hook sticking out of the board at (x, y). */
function hook(x: number, y: number, len = 0.32) {
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(new V(0, 0, 0), new V(0, 0, len)));
  path.add(new THREE.QuadraticBezierCurve3(new V(0, 0, len), new V(0, 0, len + 0.06), new V(0, 0.08, len + 0.06)));
  const m = mesh(new THREE.TubeGeometry(path, 14, 0.017, 6), chrome, [x, y, 0]);
  return m;
}

function label(text: string, x: number, y: number, w = 1.0) {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 320; c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2b2e33';
  ctx.fillRect(0, 0, 320, 56);
  ctx.fillStyle = '#e9ecef';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 30);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  g.add(mesh(new THREE.BoxGeometry(w + 0.06, 0.24, 0.02), satin, [0, 0, 0.01]));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.175), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  face.position.z = 0.022;
  g.add(face);
  g.position.set(x, y, 0);
  return g;
}

// ---------- Screwdrivers ----------

/** Pinch the handle into n flutes between heights y0 and y1. */
function flute(geo: THREE.BufferGeometry, n: number, amt: number, y0: number, y1: number) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y <= y0 || y >= y1) continue;
    const edge = Math.min(1, (y - y0) / 0.04, (y1 - y) / 0.04);
    const k = 1 - amt * edge * (0.5 - 0.5 * Math.cos(n * Math.atan2(z, x)));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  geo.computeVertexNormals();
}

/** Screwdriver hanging tip down; the collar sits at y = 0. */
function screwdriver(color: string, shaft: number, phillips: boolean) {
  const g = new THREE.Group();
  const prof = [[0, 0.02], [0.034, 0.02], [0.05, 0.05], [0.058, 0.1], [0.061, 0.26], [0.058, 0.34], [0.046, 0.385], [0.02, 0.4], [0, 0.402]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const handle = new THREE.LatheGeometry(prof, 36);
  flute(handle, 6, 0.14, 0.08, 0.36);
  g.add(mesh(handle, plastic(color)));
  // Black soft-grip band and ferrule.
  g.add(mesh(new THREE.CylinderGeometry(0.055, 0.036, 0.09, 24), rubber, [0, 0.055, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.04, 16), chrome, [0, 0, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.017, 0.017, shaft, 10), chrome, [0, -shaft / 2, 0]));
  if (phillips) g.add(mesh(new THREE.ConeGeometry(0.02, 0.07, 4), chrome, [0, -shaft - 0.035, 0], [Math.PI, Math.PI / 4, 0]));
  else g.add(mesh(new THREE.BoxGeometry(0.045, 0.06, 0.01), chrome, [0, -shaft - 0.03, 0]));
  return g;
}

/** Holder strip with screwdrivers dropped through it; strip centre at the origin. */
function screwdriverRack(colors: string[], spacing = 0.27) {
  const g = new THREE.Group();
  const w = colors.length * spacing + 0.1;
  g.add(mesh(new THREE.BoxGeometry(w, 0.035, 0.26), satin, [0, 0, 0.15]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.035, 0.16, 0.26), satin, [s * (w / 2 - 0.02), -0.065, 0.15]));
  colors.forEach((c, i) => {
    const sd = screwdriver(c, 0.38 + ((i * 37) % 5) * 0.06, i % 2 === 0);
    sd.position.set(-w / 2 + 0.05 + spacing / 2 + i * spacing, 0.02, 0.17);
    g.add(sd);
  });
  return g;
}

// ---------- Pliers ----------

type PliersKind = 'needle' | 'slip' | 'lineman';

/** Pliers hanging jaws up; the pivot is at the origin. */
function pliers(kind: PliersKind, grip: string, gripLen = 0.72) {
  const g = new THREE.Group();
  const jawLen = kind === 'needle' ? 0.46 : 0.26;
  const jawW = kind === 'needle' ? 0.055 : 0.095;
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.06);
    sh.lineTo(s * jawW, -0.01);
    if (kind === 'lineman') {
      sh.lineTo(s * jawW, jawLen - 0.02);
      sh.lineTo(s * (jawW - 0.02), jawLen);
    } else {
      sh.quadraticCurveTo(s * jawW * 1.05, jawLen * 0.45, s * (kind === 'needle' ? 0.014 : 0.035), jawLen);
    }
    sh.lineTo(0, jawLen);
    sh.lineTo(0, -0.06);
    g.add(mesh(extrude(sh, 0.04, 0.01), satin, [0, 0, s * 0.022 + 0.15]));
    // Steel arm into the grip.
    const arm = new THREE.Shape();
    arm.moveTo(s * 0.012, -0.02); arm.lineTo(s * 0.05, -0.04); arm.lineTo(s * 0.08, -0.2); arm.lineTo(s * 0.045, -0.2); arm.closePath();
    g.add(mesh(extrude(arm, 0.04, 0.008), satin, [0, 0, s * 0.022 + 0.15]));
    // Dipped grip along a slight curve, with a darker end.
    const curve = new THREE.QuadraticBezierCurve3(new V(s * 0.065, -0.16, 0), new V(s * 0.1, -0.16 - gripLen * 0.55, 0), new V(s * 0.17, -0.16 - gripLen, 0));
    const tube = mesh(new THREE.TubeGeometry(curve, 20, 0.043, 12), plastic(grip), [0, 0, 0.15]);
    tube.scale.z = 0.75;
    g.add(tube);
    const end = curve.getPoint(1);
    const cap = mesh(new THREE.SphereGeometry(0.047, 14, 10), rubber, [end.x, end.y, 0.15]);
    cap.scale.set(1, 1.6, 0.75);
    g.add(cap);
    const start = curve.getPoint(0);
    g.add(mesh(new THREE.SphereGeometry(0.043, 12, 8), plastic(grip), [start.x, start.y, 0.15]));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 18), chrome, [0, 0, 0.15], [Math.PI / 2, 0, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.104, 10), satin, [0, 0, 0.15], [Math.PI / 2, 0, 0]));
  return g;
}

// ---------- Hammers ----------

/** Hammer hanging head up on two hooks; the head centre is at the origin. */
function hammer(len: number, curvedClaw: boolean, rubberGrip: boolean) {
  const g = new THREE.Group();
  const z = 0.17;
  g.add(mesh(new THREE.BoxGeometry(0.17, 0.2, 0.15), chrome, [0, 0, z]));
  // Round neck and striking face.
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 20), chrome, [0.16, 0, z], [0, 0, Math.PI / 2]));
  g.add(mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.08, 24), chrome, [0.27, 0, z], [0, 0, Math.PI / 2]));
  g.add(mesh(new THREE.CylinderGeometry(0.084, 0.092, 0.02, 24), chrome, [0.32, 0, z], [0, 0, Math.PI / 2]));
  // Split claw.
  const claw = new THREE.Shape();
  claw.moveTo(-0.07, 0.09);
  if (curvedClaw) {
    claw.quadraticCurveTo(-0.32, 0.1, -0.46, -0.1);
    claw.lineTo(-0.41, -0.12);
    claw.quadraticCurveTo(-0.28, 0.0, -0.07, -0.05);
  } else {
    claw.lineTo(-0.48, 0.02);
    claw.lineTo(-0.48, -0.02);
    claw.lineTo(-0.07, -0.07);
  }
  claw.closePath();
  for (const dz of [-0.04, 0.04]) g.add(mesh(extrude(claw, 0.045, 0.01), chrome, [0, 0, z + dz]));
  // Oval tapered handle.
  const prof = [[0, -len], [0.05, -len], [0.066, -len + 0.06], [0.064, -len + 0.3], [0.05, -0.45], [0.046, -0.2], [0.055, -0.08], [0, -0.08]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const handle = mesh(new THREE.LatheGeometry(prof, 24), hickory, [0, 0, z]);
  handle.scale.z = 0.72;
  g.add(handle);
  if (rubberGrip) {
    const grip = [[0, -len - 0.01], [0.058, -len - 0.01], [0.074, -len + 0.06], [0.072, -len + 0.4], [0.058, -len + 0.44], [0, -len + 0.44]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const gm = mesh(new THREE.LatheGeometry(grip, 24), rubber, [0, 0, z]);
    gm.scale.z = 0.75;
    g.add(gm);
  }
  return g;
}

// ---------- Wrenches ----------

/** Combination wrench hanging from its box end at the origin. */
function comboWrench(len: number) {
  const g = new THREE.Group();
  const s = len;
  const ring = new THREE.Shape();
  ring.absarc(0, 0, 0.085 * s, 0, Math.PI * 2, false);
  const hex = new THREE.Path();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    if (i === 0) hex.moveTo(Math.cos(a) * 0.05 * s, Math.sin(a) * 0.05 * s);
    else hex.lineTo(Math.cos(a) * 0.05 * s, Math.sin(a) * 0.05 * s);
  }
  ring.holes.push(hex);
  g.add(mesh(extrude(ring, 0.035, 0.008), chrome, [0, 0, 0.16]));
  const shaft = new THREE.Shape();
  shaft.moveTo(-0.03 * s, -0.07 * s); shaft.lineTo(0.03 * s, -0.07 * s);
  shaft.lineTo(0.042 * s, -len + 0.1 * s); shaft.lineTo(-0.042 * s, -len + 0.1 * s); shaft.closePath();
  g.add(mesh(extrude(shaft, 0.022, 0.008), chrome, [0, 0, 0.16]));
  // Open end, jaws angled 15 degrees.
  const open = new THREE.Shape();
  const c = -len + 0.02 * s, gap = 0.55, mid = -Math.PI / 2 + 0.26;
  open.absarc(0, c, 0.1 * s, mid + gap, mid - gap + Math.PI * 2, false);
  open.absarc(0, c, 0.052 * s, mid - gap + Math.PI * 2, mid + gap, true);
  open.closePath();
  g.add(mesh(extrude(open, 0.03, 0.008), chrome, [0, 0, 0.16]));
  return g;
}

// ---------- Cable coil, clamps, tape measure ----------

/** Coil of black extension cord hanging from a hook at the origin. */
function cableCoil(r: number, tail: boolean) {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const t = mesh(new THREE.TorusGeometry(r * (1 + 0.035 * Math.sin(i * 1.7)), 0.026, 8, 56), black,
      [Math.sin(i * 2.3) * 0.025, -r * 1.12 + Math.cos(i * 1.3) * 0.02, 0.07 + i * 0.03], [0, 0, i * 0.7]);
    t.scale.y = 1.12;
    g.add(t);
  }
  // Hook-and-loop straps.
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.34), rubber, [0, -0.02, 0.19]));
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.34), rubber, [0, -r * 2.22, 0.19]));
  if (tail) {
    const c = new THREE.CubicBezierCurve3(new V(r * 0.3, -r * 2.2, 0.2), new V(r * 0.6, -r * 2.6, 0.22), new V(r * 0.2, -r * 2.9, 0.24), new V(r * 0.5, -r * 3.2, 0.25));
    g.add(mesh(new THREE.TubeGeometry(c, 20, 0.026, 8), black));
    const end = c.getPoint(1);
    g.add(mesh(new THREE.BoxGeometry(0.11, 0.16, 0.09), black, [end.x, end.y - 0.06, end.z]));
    for (const dx of [-0.025, 0.025]) g.add(mesh(new THREE.BoxGeometry(0.012, 0.06, 0.035), chrome, [end.x + dx, end.y - 0.16, end.z]));
  }
  return g;
}

/** C-clamp hanging from its top arm; the inside of the top arm is at the origin. */
function cClamp(h: number) {
  const g = new THREE.Group();
  const w = h * 0.62, t = 0.08, r = 0.05;
  const sh = new THREE.Shape();
  sh.moveTo(w, 0);
  sh.lineTo(r, 0);
  sh.quadraticCurveTo(0, 0, 0, -r);
  sh.lineTo(0, -h + r);
  sh.quadraticCurveTo(0, -h, r, -h);
  sh.lineTo(w, -h);
  sh.lineTo(w, -h + t);
  sh.lineTo(t + 0.03, -h + t);
  sh.quadraticCurveTo(t, -h + t, t, -h + t + 0.03);
  sh.lineTo(t, -t - 0.03);
  sh.quadraticCurveTo(t, -t, t + 0.03, -t);
  sh.lineTo(w, -t);
  sh.closePath();
  const frame = mesh(extrude(sh, 0.07, 0.015), castGrey, [-w * 0.55, t, 0.16]);
  g.add(frame);
  const sx = -w * 0.55 + w - 0.06;
  // Screw up through the bottom arm, swivel pad inside, T-handle below.
  g.add(mesh(new THREE.CylinderGeometry(0.024, 0.024, h * 0.95, 10), chrome, [sx, t - h * 0.62, 0.16]));
  g.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16), chrome, [sx, t - h * 0.62 + h * 0.475, 0.16]));
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), chrome, [sx, t - h * 1.08, 0.16], [0, 0, Math.PI / 2]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.028, 10, 8), chrome, [sx + s * 0.15, t - h * 1.08, 0.16]));
  return g;
}

/** Yellow tape measure hanging by its belt clip; the clip top is at the origin. */
function tapeMeasure() {
  const g = new THREE.Group();
  const s = 0.44, r = 0.09;
  const sh = new THREE.Shape();
  sh.moveTo(-s / 2 + r, 0);
  sh.lineTo(s / 2 - r, 0); sh.quadraticCurveTo(s / 2, 0, s / 2, -r);
  sh.lineTo(s / 2, -s);
  sh.lineTo(-s / 2 + r, -s); sh.quadraticCurveTo(-s / 2, -s, -s / 2, -s + r);
  sh.lineTo(-s / 2, -r); sh.quadraticCurveTo(-s / 2, 0, -s / 2 + r, 0);
  const body = mesh(extrude(sh, 0.16, 0.025), plastic('#f4c20d'), [0, -0.08, 0.17]);
  g.add(body);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#16171a';
  ctx.beginPath(); ctx.arc(64, 64, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4c20d';
  ctx.beginPath(); ctx.arc(64, 64, 36, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16171a';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText("25'", 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.15, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, transparent: true }));
  face.position.set(-0.01, -0.08 - s / 2, 0.17 + 0.08 + 0.026);
  g.add(face);
  // Blade tip with its hook at the bottom right.
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.03, 0.12), plastic('#e8d36a'), [s / 2 + 0.03, -0.08 - s + 0.03, 0.17]));
  g.add(mesh(new THREE.BoxGeometry(0.02, 0.06, 0.12), satin, [s / 2 + 0.08, -0.08 - s + 0.03, 0.17]));
  // Belt clip.
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.2, 0.02), satin, [0, -0.1, 0.075]));
  return g;
}

/** The pegboard's tools, hooks and labels. Board is the plane z = 0. */
export function pegboardTools(): THREE.Group {
  const g = new THREE.Group();
  const put = (o: THREE.Object3D, x: number, y: number) => { o.position.set(x, y, 0); g.add(o); return o; };

  // Screwdrivers: two racks.
  const red = '#d0202a', blue = '#1f5fd1';
  put(screwdriverRack([red, red, blue, blue, red, blue, red, blue]), -3.95, 4.15);
  put(screwdriverRack([red, blue, red, red, blue, blue, red, blue]), -3.95, 3.0);
  g.add(label('SCREWDRIVERS', -3.95, 2.0, 1.1));

  // Pliers.
  const pl: [PliersKind, string][] = [['needle', red], ['slip', blue], ['lineman', red], ['needle', blue], ['slip', red]];
  pl.forEach(([k, c], i) => {
    const x = -2.35 + i * 0.52;
    put(pliers(k, c), x, 4.0);
    g.add(hook(x, 3.94));
  });
  g.add(label('PLIERS', -1.3, 2.8, 0.7));

  // Hammers resting on hook pairs.
  [[0.85, 1.3, true, false], [1.85, 1.2, false, true]].forEach(([x, len, curved, grip]) => {
    put(hammer(len as number, curved as boolean, grip as boolean), x as number, 4.3);
    g.add(hook((x as number) - 0.14, 4.17), hook((x as number) + 0.14, 4.17));
  });
  g.add(label('HAMMERS', 1.35, 2.75, 0.8));

  // Wrenches, smallest to largest.
  for (let i = 0; i < 6; i++) {
    const x = 2.45 + i * 0.26;
    put(comboWrench(0.62 + i * 0.08), x, 4.35);
    g.add(hook(x, 4.3, 0.28));
  }
  g.add(label('WRENCHES', 3.1, 3.2, 0.85));

  // Cords, clamps and a tape measure on the right.
  put(cableCoil(0.42, false), 4.75, 4.75);
  g.add(hook(4.75, 4.7, 0.36));
  put(cableCoil(0.34, true), 5.65, 4.75);
  g.add(hook(5.65, 4.7, 0.36));
  [2.45, 3.05].forEach((x) => { put(cClamp(0.5), x, 5.55); g.add(hook(x - 0.08, 5.52)); });
  put(tapeMeasure(), 3.75, 5.6);
  g.add(hook(3.75, 5.57, 0.22));
  return g;
}
