// Booths for working on one part at a time: the sandblast cabinet and the paint booth,
// a turntable for the part, and the tools at booth scale.
import * as THREE from 'three';
import { airbrush, sandblaster } from './models';

/** Sandblaster gun at booth scale. Nozzle tip at the origin, gun body along +z. */
export function blastGun(): THREE.Group {
  const g = new THREE.Group();
  const gun = sandblaster();
  gun.scale.setScalar(2.5);
  g.add(gun);
  return g;
}

/** Airbrush at booth scale, with its paint cup material. */
export function boothAirbrush(): { group: THREE.Group; paint: THREE.MeshStandardMaterial } {
  const a = airbrush();
  const g = new THREE.Group();
  a.group.scale.setScalar(2.4);
  g.add(a.group);
  return { group: g, paint: a.paint };
}

/** Turntable the part sits on: plate on top at the origin, stem going down. Spin it with rotation.y. */
export function turntable(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#4b5058', metalness: 0.7, roughness: 0.45 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.08, 40), steel);
  plate.position.y = -0.04;
  g.add(plate);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 40), new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.04;
  g.add(rim);
  // Index marks so the spin is visible.
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.01, 0.04), new THREE.MeshStandardMaterial({ color: '#d1d5db' }));
    const a = (i / 8) * Math.PI * 2;
    m.position.set(Math.cos(a) * 0.86, 0.002, Math.sin(a) * 0.86);
    m.rotation.y = -a;
    g.add(m);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 20, 16), steel);
  stem.position.y = -10.08;
  g.add(stem);
  g.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function steelTexture(base = '#5c6167', specks: string[] = []) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = base;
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
  for (let i = 0; i < specks.length * 40; i++) {
    x.fillStyle = specks[i % specks.length];
    x.globalAlpha = 0.25;
    x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.5, 0, Math.PI * 2); x.fill();
  }
  x.globalAlpha = 1;
  if (specks.length) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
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

function grateTexture(fill = '#b9a47c') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = fill;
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

/** Inside of a sandblast cabinet (or a paint booth), centered on the part position. */
export function blastCabinet(kind: 'blast' | 'paint' = 'blast'): THREE.Group {
  const g = new THREE.Group();
  const paint = kind === 'paint';
  const tex = paint ? steelTexture('#d9dde2', ['#d62828', '#1d4ed8', '#16a34a', '#f59e0b', '#7b2cbf']) : steelTexture();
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), new THREE.MeshStandardMaterial({ map: grateTexture(paint ? '#8b9097' : '#b9a47c'), roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -8, 8);
  g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), new THREE.MeshStandardMaterial({ color: paint ? '#eef0f2' : '#5d6168', roughness: 0.7 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, 10, 8);
  g.add(ceil);
  for (const x of paint ? [-6, 0, 6] : [0]) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(paint ? 4 : 10, paint ? 8 : 2.4), new THREE.MeshBasicMaterial({ color: '#fff6dc' }));
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, 9.9, 0);
    g.add(lamp);
  }
  // A heap of spent grit in the corner.
  if (!paint) {
  const heap = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c2ab7f', roughness: 1 }));
  heap.scale.y = 0.35;
  heap.position.set(-7, -8, -6);
  g.add(heap);
  }
  const light = new THREE.PointLight(paint ? '#ffffff' : '#fff1d6', paint ? 110 : 70, 0, 2);
  light.position.set(0, 8, 3);
  g.add(light);
  return g;
}
