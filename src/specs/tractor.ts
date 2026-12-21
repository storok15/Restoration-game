// Level 3: the rusty toy tractor (blender/build_tractor.py). Big rear wheels and small front ones.
// The steering wheel, grille and headlights pop off; the exhaust stack comes off the hood before the
// hood can come off the engine; the rear fenders, seat and front weights unscrew from the deck and nose.
import glb from '../assets/tractor.glb?inline';
import { flat, PieceSpec, ScrewSpec, TruckSpec, turnY } from '../truck';

const ID = turnY(0);
const REAR_K = 1.1, FRONT_K = 0.55;
const wheel = (id: string, group: string, name: string, rear: boolean): PieceSpec => ({
  id, name, group, kind: 'metal', scrub: 'rim_' + group.slice(-2), tex: rear ? 384 : 256, wheel: true,
  wheelK: rear ? REAR_K : FRONT_K, hubFace: 0.285 * (rear ? REAR_K : FRONT_K), axleEnd: rear ? 1.12 : 0.68,
  bench: rear ? { x: 4.0, z: -1.5, q: flat([0, 0, 1]) } : { x: 2.1, z: -1.9, q: flat([0, 0, 1]) },
});

const screws: ScrewSpec[] = [];
for (const z of [0.4, -0.4]) for (const x of [0.35, 0.95]) {
  // Hood: through the lower edge of each side into the engine block.
  screws.push({ part: 'hood', local: [x, 1.42, z], axis: [0, 0, Math.sign(z)], mate: { part: 'chassis', at: [x, 1.42, z * 0.75] } });
}
for (const x of [1.14, 1.36]) {
  // Exhaust stack: down through its flange into the hood top.
  screws.push({ part: 'exhaust', local: [x, 1.94, 0], axis: [0, 1, 0], mate: { part: 'hood', at: [x, 1.91, 0] } });
}
for (const [part, z] of [['fenderN', 0.64], ['fenderF', -0.64]] as const) {
  // Rear fenders: down through the lip into the deck.
  for (const x of [-1.5, -0.7]) screws.push({ part, local: [x, 1.6, z], axis: [0, 1, 0], mate: { part: 'chassis', at: [x, 1.575, z] } });
}
for (const z of [0.19, -0.19]) {
  // Seat: down through the spring's foot into the deck.
  screws.push({ part: 'seat', local: [-0.72, 1.605, z], axis: [0, 1, 0], mate: { part: 'chassis', at: [-0.72, 1.575, z] } });
}
for (const z of [0.2, -0.2]) {
  // Front weights: through the top of the bracket into the nose.
  screws.push({ part: 'bumperF', local: [2.18, 1.06, z], axis: [1, 0, 0], mate: { part: 'chassis', at: [2.1, 1.06, z] } });
}

const faceUp = flat([1, 0, 0]);

export const TRACTOR: TruckSpec = {
  glb,
  oldPaint: '#4f7a3a',
  pieces: [
    { id: 'hood', name: 'hood', group: 'Hood', kind: 'metal', scrub: 'hood_shell', tex: 768, oldPaint: true, bench: { x: -4.2, z: -0.6, q: turnY(Math.PI / 2) } },
    { id: 'chassis', name: 'engine and frame', group: 'Chassis', kind: 'metal', scrub: 'chassis_frame', tex: 768, frame: true, bench: { x: 0, z: 0, q: ID } },
    { id: 'fenderN', name: 'right fender', group: 'Fender_N', kind: 'metal', scrub: 'fenderN_frame', tex: 512, oldPaint: true, boothYaw: 0, bench: { x: -3.4, z: 3.0, q: ID } },
    { id: 'fenderF', name: 'left fender', group: 'Fender_F', kind: 'metal', scrub: 'fenderF_frame', tex: 512, oldPaint: true, boothYaw: Math.PI, bench: { x: -1.6, z: 3.2, q: ID } },
    { id: 'seat', name: 'seat', group: 'Seat', kind: 'metal', scrub: 'seat_frame', tex: 384, boothYaw: -Math.PI / 4, bench: { x: 0.2, z: 3.9, q: ID } },
    { id: 'exhaust', name: 'exhaust stack', group: 'Exhaust', kind: 'metal', scrub: 'exhaust_frame', tex: 256, on: 'hood', boothYaw: 0, bench: { x: 3.4, z: 4.1, q: turnY(Math.PI / 2).multiply(faceUp) } },
    { id: 'bumperF', name: 'front weights', group: 'Bumper_F', kind: 'metal', scrub: 'bumperF_frame', tex: 384, boothYaw: -Math.PI / 2, bench: { x: -0.7, z: 2.7, q: turnY(Math.PI / 2) } },
    wheel('wFN', 'Wheel_FN', 'front right wheel', false),
    wheel('wFF', 'Wheel_FF', 'front left wheel', false),
    wheel('wRN', 'Wheel_RN', 'rear right wheel', true),
    wheel('wRF', 'Wheel_RF', 'rear left wheel', true),
    { id: 'steer', name: 'steering wheel', group: 'Steering', kind: 'trim', on: 'hood', bench: { x: 1.6, z: 3.6, q: ID } },
    { id: 'grille', name: 'grille', group: 'Grille', kind: 'trim', on: 'hood', bench: { x: -3.2, z: 4.3, q: faceUp } },
    { id: 'hlN', name: 'right headlight', group: 'Headlight_N', kind: 'trim', on: 'hood', bench: { x: -2.3, z: 4.4, q: faceUp } },
    { id: 'hlF', name: 'left headlight', group: 'Headlight_F', kind: 'trim', on: 'hood', bench: { x: -1.8, z: 4.4, q: faceUp } },
  ],
  screws,
  hub: { face: 0.285, axleEnd: 1.12 },
  wheelK: REAR_K,
  strip: { layout: [{ id: 'hood' }, { id: 'fenderN' }, { id: 'fenderF', rot: Math.PI }], height: 2.4 },
  popText: 'Pop off the steering wheel, grille and headlights',
  noun: 'tractor',
};
