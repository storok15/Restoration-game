// Level 2: the rusty toy pickup truck (blender/build_pickup.py). Besides what the monster truck
// has, the tailgate, grille, headlights, tail lights and roof light bar come off too, and the
// light bar's broken lamps get replaced before it goes back on.
import glb from '../assets/pickup.glb?inline';
import { flat, PieceSpec, ScrewSpec, TruckSpec, turnY } from '../truck';

const ID = turnY(0);
const wheel = (id: string, group: string, name: string): PieceSpec => ({
  id, name, group, kind: 'metal', scrub: 'rim_' + group.slice(-2), tex: 256, wheel: true, bench: { x: 4.0, z: -1.6, q: flat([0, 0, 1]) },
});

const screws: ScrewSpec[] = [];
// Body to frame: two screws per rail (cab and bed), up from underneath through the mount pads into the body floor.
for (const z of [0.55, -0.55]) for (const x of [-0.6, 0.4]) {
  screws.push({ part: 'chassis', local: [x, 0.84, z], axis: [0, -1, 0], mate: { part: 'body', at: [x, 1.08, z] } });
}
// Bumpers: through the face into the frame rail ends.
for (const [part, x, y] of [['bumperF', 1, 1.0], ['bumperR', -1, 0.97]] as const) {
  for (const z of [-0.55, 0.55]) screws.push({ part, local: [x * 2.71, y, z], axis: [x, 0, 0], mate: { part: 'chassis', at: [x * 2.454, y, z] } });
}
for (const z of [-0.7, 0.7]) {
  // Tailgate: through the bottom corners into the bed sill.
  screws.push({ part: 'tailgate', local: [-2.58, 1.17, z], axis: [-1, 0, 0], mate: { part: 'body', at: [-2.5, 1.17, z] } });
}
for (const z of [-0.55, 0.55]) {
  // Light bar: one screw down through each foot into the roof.
  screws.push({ part: 'lightbar', local: [0.03, 2.79, z], axis: [0, 1, 0], mate: { part: 'body', at: [0.03, 2.76, z] } });
}
for (const z of [-0.44, 0.44]) {
  // Grille: through the side rims into the front of the body.
  screws.push({ part: 'grille', local: [2.55, 1.6, z], axis: [1, 0, 0], mate: { part: 'body', at: [2.5, 1.6, z] } });
}

const faceUp = flat([1, 0, 0]);
const backUp = flat([-1, 0, 0]);

export const PICKUP: TruckSpec = {
  glb,
  oldPaint: '#5d7f9e',
  pieces: [
    { id: 'body', name: 'body', group: 'Body', kind: 'metal', scrub: 'body_shell', tex: 1024, oldPaint: true, bench: { x: -4.4, z: -0.5, q: turnY(Math.PI / 2) } },
    { id: 'chassis', name: 'frame', group: 'Chassis', kind: 'metal', scrub: 'chassis_frame', tex: 768, frame: true, bench: { x: 0, z: 0, q: ID } },
    { id: 'tailgate', name: 'tailgate', group: 'Tailgate', kind: 'metal', scrub: 'tailgate_shell', tex: 512, oldPaint: true, on: 'body', boothYaw: Math.PI / 2, bench: { x: 1.45, z: 3.95, q: backUp } },
    { id: 'lightbar', name: 'light bar', group: 'LightBar', kind: 'metal', scrub: 'lightbar_frame', tex: 384, on: 'body', boothYaw: -Math.PI / 2, bench: { x: 3.1, z: 4.15, q: turnY(Math.PI / 2).multiply(faceUp) } },
    { id: 'bumperF', name: 'front bumper', group: 'Bumper_F', kind: 'metal', scrub: 'bumperF_frame', tex: 384, boothYaw: -Math.PI / 2, bench: { x: -0.6, z: 2.7, q: turnY(Math.PI / 2) } },
    { id: 'bumperR', name: 'rear bumper', group: 'Bumper_R', kind: 'metal', scrub: 'bumperR_frame', tex: 384, boothYaw: Math.PI / 2, bench: { x: -0.6, z: 3.4, q: turnY(Math.PI / 2) } },
    wheel('wFN', 'Wheel_FN', 'front right rim'),
    wheel('wFF', 'Wheel_FF', 'front left rim'),
    wheel('wRN', 'Wheel_RN', 'rear right rim'),
    wheel('wRF', 'Wheel_RF', 'rear left rim'),
    { id: 'gWS', name: 'windshield', group: 'Windshield', kind: 'glass', on: 'body', bench: { x: -3.3, z: 3.3, q: flat([0.817, 0.577, 0]) } },
    { id: 'gRW', name: 'rear window', group: 'Rear_Window', kind: 'glass', on: 'body', bench: { x: -2.4, z: 3.3, q: backUp } },
    { id: 'gN', name: 'right window', group: 'Window_N', kind: 'glass', on: 'body', bench: { x: -4.7, z: 2.7, q: flat([0, 0, 1]) } },
    { id: 'gF', name: 'left window', group: 'Window_F', kind: 'glass', on: 'body', bench: { x: -4.7, z: 3.6, q: flat([0, 0, -1]) } },
    { id: 'grille', name: 'grille', group: 'Grille', kind: 'trim', on: 'body', bench: { x: 0.55, z: 4.3, q: faceUp } },
    { id: 'hlN', name: 'right headlight', group: 'Headlight_N', kind: 'trim', on: 'body', bench: { x: -1.9, z: 4.35, q: faceUp } },
    { id: 'hlF', name: 'left headlight', group: 'Headlight_F', kind: 'trim', on: 'body', bench: { x: -1.4, z: 4.35, q: faceUp } },
    { id: 'tlN', name: 'right tail light', group: 'TailLight_N', kind: 'trim', on: 'body', bench: { x: -0.9, z: 4.35, q: backUp } },
    { id: 'tlF', name: 'left tail light', group: 'TailLight_F', kind: 'trim', on: 'body', bench: { x: -0.5, z: 4.35, q: backUp } },
  ],
  screws,
  hub: { face: 0.285 * 0.72, axleEnd: 0.8 },
  wheelK: 0.72,
  stands: { at: [[-0.9, -0.55], [-0.9, 0.55], [0.9, -0.55], [0.9, 0.55]], height: 0.88 },
  strip: { layout: [{ id: 'body', x: 0, y: 2.75 }, { id: 'tailgate', x: 0, y: 0.75, rot: Math.PI / 2 }], frame: [5.8, 3.6, 1.95] },
  popText: 'Pop out the glass and lights, and unscrew the trim',
  lamps: { piece: 'lightbar', broken: [1, 2, 4] },
};
