// Level 4: the rusty toy robot (blender/build_robot.py). No wheels, so no tire steps. Its chest door
// covers a circuit board whose LED wires have snapped; after painting, the player solders in new ones.
import glb from '../assets/robot.glb?inline';
import { flat, ScrewSpec, TruckSpec, turnY } from '../truck';

const ID = turnY(0);
/** Height of the middle of the torso, chest door and circuit board. */
const MID = 1.915;

const screws: ScrewSpec[] = [];
for (const x of [0.72, -0.72]) for (const z of [0.25, -0.25]) {
  // Torso: up from underneath, through the hip plate.
  screws.push({ part: 'legs', local: [x, 1.12, z], axis: [0, -1, 0], mate: { part: 'torso', at: [x, 1.24, z] } });
}
for (const x of [0.64, -0.64]) for (const dy of [0.49, -0.49]) {
  // Chest door: one in each corner.
  screws.push({ part: 'door', local: [x, MID + dy, 0.55], axis: [0, 0, 1], mate: { part: 'torso', at: [x, MID + dy, 0.504] } });
}
for (const x of [0.66, -0.66]) {
  // Head: down through the neck flange.
  screws.push({ part: 'head', local: [x, 2.63, 0], axis: [0, 1, 0], mate: { part: 'torso', at: [x, 2.594, 0] } });
}
for (const [part, s] of [['armL', 1], ['armR', -1]] as const) for (const z of [0.28, -0.28]) {
  // Arms: through the shoulder plate into the side of the torso.
  screws.push({ part, local: [s * 0.89, 2.2, z], axis: [s, 0, 0], mate: { part: 'torso', at: [s * 0.854, 2.2, z] } });
}

/** Where the wires start (terminals) and end (LED pads) on the board, left to right. */
const X = [-0.375, -0.125, 0.125, 0.375];
const term = (i: number): [number, number, number] => [X[i], MID - 0.23, 0.343];
const pad = (i: number): [number, number, number] => [X[i], MID + 0.045, 0.343];

export const ROBOT: TruckSpec = {
  glb,
  oldPaint: '#3f7f93',
  pieces: [
    { id: 'legs', name: 'legs', group: 'Legs', kind: 'metal', scrub: 'legs_frame', tex: 768, frame: true, bench: { x: 0, z: 0, q: ID } },
    { id: 'torso', name: 'body', group: 'Torso', kind: 'metal', scrub: 'torso_shell', tex: 1024, oldPaint: true, bench: { x: -2.4, z: -0.9, q: turnY(0.3) } },
    { id: 'head', name: 'head', group: 'Head', kind: 'metal', scrub: 'head_shell', tex: 768, oldPaint: true, on: 'torso', bench: { x: -2.5, z: 0.7, q: turnY(0.35) } },
    { id: 'armL', name: 'left arm', group: 'Arm_L', kind: 'metal', scrub: 'armL_frame', tex: 512, on: 'torso', boothYaw: -Math.PI / 4, bench: { x: 2.2, z: -1.3, q: flat([1, 0, 0]) } },
    { id: 'armR', name: 'right arm', group: 'Arm_R', kind: 'metal', scrub: 'armR_frame', tex: 512, on: 'torso', boothYaw: Math.PI / 4, bench: { x: 2.3, z: 0.4, q: flat([-1, 0, 0]) } },
    { id: 'door', name: 'chest door', group: 'Door', kind: 'metal', scrub: 'door_frame', tex: 512, oldPaint: true, on: 'board', bench: { x: -2.0, z: 2.5, q: flat([0, 0, 1]) } },
    { id: 'board', name: 'circuit board', group: 'Board', kind: 'trim', on: 'torso', bench: { x: -0.4, z: 2.4, q: flat([0, 0, 1]) } },
    { id: 'mouth', name: 'mouth grille', group: 'Mouth', kind: 'trim', on: 'head', bench: { x: 0.9, z: 2.2, q: flat([0, 0, 1]) } },
    { id: 'antenna', name: 'antenna', group: 'Antenna', kind: 'trim', on: 'head', bench: { x: 0.9, z: 2.8, q: flat([1, 0, 0]) } },
    { id: 'key', name: 'wind-up key', group: 'Key', kind: 'trim', on: 'torso', bench: { x: 1.55, z: 2.7, q: flat([0, 1, 0]) } },
  ],
  screws,
  strip: { layout: [{ id: 'torso' }, { id: 'head' }, { id: 'door' }], height: 2.4 },
  view: { w: 4.4, h: 4.1, y: 1.75, benchW: 7.4 },
  popText: 'Tap a loose part to take it off',
  noun: 'robot',
  wiring: {
    piece: 'board',
    // Neighbouring wires cross over, so each new one has to be matched to its light.
    wires: [
      { led: 'led_0', name: 'red', color: '#ef2b2b', from: term(1), to: pad(0) },
      { led: 'led_1', name: 'yellow', color: '#ffc21a', from: term(0), to: pad(1) },
      { led: 'led_2', name: 'green', color: '#22c55e', from: term(3), to: pad(2) },
      { led: 'led_3', name: 'blue', color: '#2f7bff', from: term(2), to: pad(3) },
    ],
    eyes: { piece: 'head', meshes: ['eye_0', 'eye_1'], color: '#5fe3ff' },
  },
};
