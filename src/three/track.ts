// A toy train loop in sections, and the oil can for the test run.
import * as THREE from 'three';

const rail = new THREE.MeshStandardMaterial({ color: '#cfd5dc', metalness: 0.95, roughness: 0.25 });
const tie = new THREE.MeshStandardMaterial({ color: '#5b3a21', roughness: 0.85 });
const brass = new THREE.MeshStandardMaterial({ color: '#c89b3c', metalness: 1, roughness: 0.25 });
const red = new THREE.MeshStandardMaterial({ color: '#b3261e', metalness: 0.5, roughness: 0.35 });

/** Height of the rail tops. */
export const RAIL_TOP = 0.1;

/**
 * Section i of n of a loop with radius r (its middle at angle 0 is toward +z), origin at the loop's center.
 * Pass a material to draw it as an outline.
 */
export function trackSection(i: number, n: number, r: number, gauge: number, ghost?: THREE.Material) {
  const g = new THREE.Group();
  const arc = (Math.PI * 2) / n, mid = i * arc, ties = 4;
  for (const d of [-gauge / 2, gauge / 2]) {
    // Torus arcs lie in XY from +X; turn them flat and centre them on the section's angle.
    const geo = new THREE.TorusGeometry(r + d, 0.022, 6, 14, arc * 0.985).rotateX(-Math.PI / 2).rotateY(mid - Math.PI / 2 - (arc * 0.985) / 2);
    const m = new THREE.Mesh(geo, ghost ?? rail);
    m.position.y = RAIL_TOP - 0.022;
    m.castShadow = !ghost;
    g.add(m);
  }
  for (let k = 0; k < ties; k++) {
    const a = mid + ((k + 0.5) / ties - 0.5) * arc;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.055, gauge + 0.3), ghost ?? tie);
    m.position.set(Math.sin(a) * r, 0.0275, Math.cos(a) * r);
    m.rotation.y = a;
    m.castShadow = m.receiveShadow = !ghost;
    g.add(m);
  }
  return g;
}

/** Oil can with a long spout: tip at the origin, can along +z. */
export function oilCan() {
  const g = new THREE.Group();
  const along = (r0: number, r1: number, z0: number, z1: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, z1 - z0, 24).rotateX(Math.PI / 2), mat);
    m.position.z = (z0 + z1) / 2;
    m.castShadow = true;
    g.add(m);
  };
  along(0.012, 0.035, 0, 0.55, brass);
  along(0.05, 0.05, 0.55, 0.6, brass);
  along(0.06, 0.22, 0.6, 0.78, red);
  along(0.22, 0.22, 0.78, 1.05, red);
  along(0.23, 0.23, 1.05, 1.08, brass);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 24, Math.PI), brass);
  handle.position.set(0, 0.2, 0.92);
  handle.rotation.y = Math.PI / 2;
  g.add(handle);
  return g;
}
