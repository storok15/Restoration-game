// Level 1: the rusty toy monster truck (blender/build_truck.py).
import glb from '../assets/truck.glb?inline';
import { flat, PieceSpec, ScrewSpec, TruckSpec, turnY } from '../truck';

const ID = turnY(0);
const wheel = (id: string, group: string, name: string): PieceSpec => ({
  id, name, group, kind: 'metal', scrub: 'rim_' + group.slice(-2), tex: 256, wheel: true, bench: { x: 4.0, z: -1.5, q: flat([0, 0, 1]) },
});

const screws: ScrewSpec[] = [];
// Body to frame: two screws per rail, up from underneath through the mount pads into the body floor.
for (const z of [0.62, -0.62]) for (const x of [-0.3, 0.3]) {
  screws.push({ part: 'chassis', local: [x, 1.36, z], axis: [0, -1, 0], mate: { part: 'body', at: [x, 1.6, z] } });
}
// Two screws through the face of each bumper into the end of the frame rail.
for (const [part, x] of [['bumperF', 1], ['bumperR', -1]] as const) {
  for (const z of [-0.6, 0.6]) screws.push({ part, local: [x * 2.33, 1.56, z], axis: [x, 0, 0], mate: { part: 'chassis', at: [x * 2.104, 1.56, z] } });
}

export const MONSTER: TruckSpec = {
  glb,
  oldPaint: '#b0483a',
  pieces: [
    { id: 'body', name: 'body', group: 'Body', kind: 'metal', scrub: 'body_shell', tex: 1024, oldPaint: true, bench: { x: -4.2, z: -0.4, q: turnY(Math.PI / 2) } },
    { id: 'chassis', name: 'frame', group: 'Chassis', kind: 'metal', scrub: 'chassis_frame', tex: 768, frame: true, bench: { x: 0, z: 0, q: ID } },
    { id: 'bumperF', name: 'front bumper', group: 'Bumper_F', kind: 'metal', scrub: 'bumperF_frame', tex: 384, boothYaw: -Math.PI / 2, bench: { x: -0.6, z: 2.75, q: turnY(Math.PI / 2) } },
    { id: 'bumperR', name: 'rear bumper', group: 'Bumper_R', kind: 'metal', scrub: 'bumperR_frame', tex: 384, boothYaw: Math.PI / 2, bench: { x: -0.6, z: 3.5, q: turnY(Math.PI / 2) } },
    wheel('wFN', 'Wheel_FN', 'front right rim'),
    wheel('wFF', 'Wheel_FF', 'front left rim'),
    wheel('wRN', 'Wheel_RN', 'rear right rim'),
    wheel('wRF', 'Wheel_RF', 'rear left rim'),
    { id: 'gWS', name: 'windshield', group: 'Windshield', kind: 'glass', on: 'body', bench: { x: -3.3, z: 3.3, q: flat([0.887, 0.46, 0]) } },
    { id: 'gRW', name: 'rear window', group: 'Rear_Window', kind: 'glass', on: 'body', bench: { x: -2.5, z: 3.3, q: flat([-0.868, 0.496, 0]) } },
    { id: 'gN', name: 'right window', group: 'Window_N', kind: 'glass', on: 'body', bench: { x: -4.6, z: 2.6, q: flat([0, 0, 1]) } },
    { id: 'gF', name: 'left window', group: 'Window_F', kind: 'glass', on: 'body', bench: { x: -4.6, z: 3.4, q: flat([0, 0, -1]) } },
  ],
  screws,
  hub: { face: 0.285, axleEnd: 1.18 },
  wheelK: 1,
  stands: { at: [[-0.6, -0.62], [-0.6, 0.62], [0.6, -0.62], [0.6, 0.62]], height: 1.4 },
  strip: { layout: [{ id: 'body', x: 0, y: 2.4 }], frame: [5.3, 2.8, 2.4] },
  popText: 'Tap the windshield and windows to pop them out',
};
