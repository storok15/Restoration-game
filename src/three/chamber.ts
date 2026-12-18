// First-person blast cabinet: the cabinet interior, a gloved left hand that holds the part and
// a gloved right hand holding the sandblaster gun.
import * as THREE from 'three';
import { sandblaster } from './models';

const gloveMat = new THREE.MeshStandardMaterial({ color: '#202227', roughness: 0.6, metalness: 0.05 });
const cuffMat = new THREE.MeshStandardMaterial({ color: '#2b2e34', roughness: 0.75 });

/** A capsule from a to b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, mat = gloveMat) {
  const d = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, d.length()), 6, 12), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true;
  return m;
}

function blob(r: number, scale: [number, number, number], pos: [number, number, number], mat = gloveMat) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
  m.scale.set(...scale);
  m.position.set(...pos);
  m.castShadow = true;
  return m;
}

/** Long rubber gauntlet starting at the wrist and running along +z. */
function gauntlet(len = 2.4) {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.56, len, 24, 1, true), gloveMat);
  tube.rotation.x = Math.PI / 2;
  tube.position.z = len / 2;
  g.add(tube);
  for (const z of [0.35, 0.5, 0.65]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 28), cuffMat);
    rib.position.z = z;
    g.add(rib);
  }
  return g;
}

/**
 * Left hand, palm up, holding a part from underneath.
 * Wrist at the origin, fingers toward -z, thumb toward -x, forearm toward +z (and down).
 */
export function leftGlove(): THREE.Group {
  const g = new THREE.Group();
  g.add(blob(1, [0.48, 0.17, 0.52], [0, 0, -0.5]));
  g.add(blob(1, [0.4, 0.2, 0.3], [0, -0.02, -0.08]));
  const knuckles: [number, number][] = [[-0.27, 0.5], [-0.09, 0.56], [0.09, 0.52], [0.27, 0.42]];
  for (const [x, len] of knuckles) {
    const a = new THREE.Vector3(x, 0.03, -0.9);
    const dir1 = new THREE.Vector3(x * 0.15, Math.sin(0.22), -Math.cos(0.22)).normalize();
    const b = a.clone().addScaledVector(dir1, len * 0.55);
    const dir2 = new THREE.Vector3(x * 0.15, Math.sin(0.75), -Math.cos(0.75)).normalize();
    const c = b.clone().addScaledVector(dir2, len * 0.45);
    const r = x > 0.2 ? 0.075 : 0.088;
    g.add(limb(a, b, r), limb(b, c, r * 0.95));
  }
  const t0 = new THREE.Vector3(-0.36, 0.02, -0.3), t1 = new THREE.Vector3(-0.62, 0.12, -0.6), t2 = new THREE.Vector3(-0.72, 0.26, -0.84);
  g.add(limb(t0, t1, 0.1), limb(t1, t2, 0.092));
  const arm = gauntlet(7);
  arm.rotation.x = 0.75;
  g.add(arm);
  return g;
}

/** Right hand gripping a sandblaster gun. Nozzle tip at the origin, gun body along +z. */
export function blastGun(): THREE.Group {
  const g = new THREE.Group();
  const gun = sandblaster();
  gun.scale.setScalar(2.5);
  g.add(gun);
  // Fist around the grip (grip center ~ (0, -0.43, 1.2)).
  g.add(blob(0.3, [1.2, 1.3, 1.15], [0, -0.38, 1.26]));
  for (let i = 0; i < 4; i++) {
    const y = -0.2 - i * 0.15;
    g.add(limb(new THREE.Vector3(-0.17, y, 1.02 + i * 0.04), new THREE.Vector3(0.17, y, 1.02 + i * 0.04), 0.085));
  }
  g.add(limb(new THREE.Vector3(-0.24, -0.1, 1.38), new THREE.Vector3(-0.08, -0.02, 1.08), 0.09));
  const arm = gauntlet(7);
  arm.position.set(0, -0.55, 1.5);
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.25, -0.38, 1).normalize());
  g.add(arm);
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}

function steelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#5c6167';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(80,60,30,0.08)';
    x.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 1);
  }
  // Panel seams and rivets.
  x.fillStyle = '#4b4f55';
  x.fillRect(0, 0, 256, 4);
  x.fillRect(0, 0, 4, 256);
  x.fillStyle = '#9ca3aa';
  for (let i = 16; i < 256; i += 32) { x.fillRect(i, 8, 4, 4); x.fillRect(8, i, 4, 4); }
  // Sand dust settling toward the bottom.
  const g = x.createLinearGradient(0, 120, 0, 256);
  g.addColorStop(0, 'rgba(190,165,120,0)');
  g.addColorStop(1, 'rgba(190,165,120,0.35)');
  x.fillStyle = g;
  x.fillRect(0, 120, 256, 136);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function grateTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#b9a47c';
  x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#3f4349';
  x.lineWidth = 10;
  for (let i = 0; i <= 128; i += 32) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(16, 16);
  return t;
}

/** Inside of a sandblast cabinet, centered on the part position. */
export function blastCabinet(): THREE.Group {
  const g = new THREE.Group();
  const tex = steelTexture();
  const wall = (w: number, h: number, pos: [number, number, number], rotY: number) => {
    const t = tex.clone();
    t.repeat.set(w / 5, h / 5);
    t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, metalness: 0.3, roughness: 0.75 }));
    m.position.set(...pos);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    g.add(m);
  };
  wall(30, 18, [0, 1, -12], 0);
  wall(40, 18, [-13, 1, 8], Math.PI / 2);
  wall(40, 18, [13, 1, 8], -Math.PI / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), new THREE.MeshStandardMaterial({ map: grateTexture(), roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -8, 8);
  g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), new THREE.MeshStandardMaterial({ color: '#5d6168', roughness: 0.7 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, 10, 8);
  g.add(ceil);
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), new THREE.MeshBasicMaterial({ color: '#fff6dc' }));
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 9.9, 0);
  g.add(lamp);
  // A heap of spent grit in the corner.
  const heap = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c2ab7f', roughness: 1 }));
  heap.scale.y = 0.35;
  heap.position.set(-7, -8, -6);
  g.add(heap);
  const light = new THREE.PointLight('#fff1d6', 70, 0, 2);
  light.position.set(0, 8, 3);
  g.add(light);
  return g;
}
