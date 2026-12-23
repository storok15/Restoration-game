// Soldering bench props: the iron (tip at the origin, handle along +z), its stand, a work mat and wire spools.
import * as THREE from 'three';

const steel = new THREE.MeshStandardMaterial({ color: '#c3c9d1', metalness: 0.95, roughness: 0.25 });
const dark = new THREE.MeshStandardMaterial({ color: '#23262b', metalness: 0.2, roughness: 0.6 });
const grip = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 });
const tin = new THREE.MeshStandardMaterial({ color: '#d7dce2', metalness: 1, roughness: 0.3 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A rod along z from z0 to z1. */
const rod = (r0: number, r1: number, z0: number, z1: number, mat: THREE.Material) =>
  mesh(new THREE.CylinderGeometry(r1, r0, z1 - z0, 20).rotateX(Math.PI / 2), mat, 0, 0, (z0 + z1) / 2);

export function solderingIron() {
  const group = new THREE.Group();
  const tip = new THREE.MeshStandardMaterial({ color: '#b87333', metalness: 0.9, roughness: 0.3, emissive: '#ff4a10', emissiveIntensity: 0 });
  group.add(
    rod(0.004, 0.016, 0, 0.07, tip),
    rod(0.018, 0.018, 0.07, 0.3, steel),
    rod(0.034, 0.034, 0.3, 0.33, steel),
    rod(0.03, 0.036, 0.33, 0.42, dark),
    rod(0.036, 0.032, 0.42, 0.66, grip),
    rod(0.032, 0.022, 0.66, 0.74, dark),
  );
  const cord = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 0, 0.74), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.3, -0.2, 1.3), new THREE.Vector3(0.7, -0.5, 1.8));
  group.add(new THREE.Mesh(new THREE.TubeGeometry(cord, 24, 0.012, 8), dark));
  return { group, tip };
}

/** Strand of solder fed in from the other side (tip at the origin, along +z). */
export function solderStrand() {
  const g = new THREE.Group();
  const c = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(0, 0, 0.3), new THREE.Vector3(-0.1, 0.05, 0.6), new THREE.Vector3(-0.4, 0.1, 1));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.008, 8), tin));
  return g;
}

/** Blue silicone mat with a grid, the iron's coil stand with its sponge, and a spool of each wire color. */
export function solderBench(colors: string[]) {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#25506e';
  x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(255,255,255,0.13)';
  for (let i = 0; i <= 16; i++) {
    x.lineWidth = i % 4 ? 1 : 2.5;
    x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, 512); x.moveTo(0, i * 32); x.lineTo(512, i * 32); x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  g.add(mesh(new THREE.BoxGeometry(2.4, 0.02, 2.4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }), 0, 0.01, 0));
  // Coil stand and a damp sponge, behind the board.
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 120; i++) {
    const a = i / 120 * Math.PI * 2 * 8;
    pts.push(new THREE.Vector3(Math.cos(a) * 0.055, Math.sin(a) * 0.055, i / 120 * 0.34));
  }
  const coil = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.007, 6), steel, 0.12, 0.12, -0.62);
  coil.rotation.set(-0.35, Math.PI / 2, 0, 'YXZ');
  g.add(coil, mesh(new THREE.BoxGeometry(0.5, 0.04, 0.2), dark, 0.3, 0.04, -0.62));
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.05, 0.14), new THREE.MeshStandardMaterial({ color: '#e3c044', roughness: 1 }), -0.25, 0.045, -0.62));
  // Spools in front of the board.
  colors.forEach((col, i) => {
    const s = new THREE.Group();
    s.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 20), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }), 0, 0.07, 0));
    s.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 28), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }), 0, 0.07, 0));
    for (const y of [0.025, 0.115]) s.add(mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.012, 28), dark, 0, y, 0));
    // Lying on their rims, so the wire color shows from above.
    s.rotation.z = Math.PI / 2;
    s.position.set((i - (colors.length - 1) / 2) * 0.25 + 0.07, 0.115, 0.68);
    g.add(s);
  });
  return g;
}
