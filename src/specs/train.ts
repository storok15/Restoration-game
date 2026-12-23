// Level 5: the rusty toy steam engine (blender/build_train.py). Its wheels are all metal, so there are no
// tire steps. The headlight behind the round front door has a dead bulb and two snapped wires. Once it is
// rebuilt, the player oils it, lays a loop of track and drives it.
import glb from '../assets/train.glb?inline';
import { flat, PieceSpec, ScrewSpec, TruckSpec, turnY } from '../truck';

const ID = turnY(0);
const faceUp = flat([0, 0, 1]);
/** Boiler center line, driving wheel spots and crank pin (see the Blender script). */
const BZ = 2.04, WR = 0.62, REAR = -0.95, FRONT = 0.35, PIN = 0.3;

const wheel = (id: string, group: string, name: string, x: number, z: number): PieceSpec => ({
  id, name, group, kind: 'metal', scrub: `wheel${group.slice(-2)}_frame`, tex: 384, bench: { x, z, q: faceUp },
});

const screws: ScrewSpec[] = [];
for (const z of [0.76, -0.76]) {
  // Cab and boiler: down through their foot plates into the running boards.
  screws.push({ part: 'cab', local: [-1.41, 1.39, z], axis: [0, 1, 0], mate: { part: 'chassis', at: [-1.41, 1.344, z] } });
  screws.push({ part: 'boiler', local: [0.3, 1.39, Math.sign(z) * 0.73], axis: [0, 1, 0], mate: { part: 'chassis', at: [0.3, 1.344, Math.sign(z) * 0.73] } });
}
for (const x of [1.23, 1.77]) screws.push({ part: 'stack', local: [x, 2.85, 0], axis: [0, 1, 0], mate: { part: 'boiler', at: [x, 2.814, 0] } });
for (const a of [1, 3, 5, 7]) {
  // Round front door: four round the rim.
  const y = BZ + Math.sin((a * Math.PI) / 4) * 0.585, z = Math.cos((a * Math.PI) / 4) * 0.585;
  screws.push({ part: 'door', local: [1.95, y, z], axis: [1, 0, 0], mate: { part: 'boiler', at: [1.904, y, z] } });
}
for (const z of [0.5, -0.5]) screws.push({ part: 'pilot', local: [1.81, 1.0, z], axis: [1, 0, 0], mate: { part: 'chassis', at: [1.764, 1.0, z] } });
for (const x of [1.22, 1.62]) screws.push({ part: 'lead', local: [x, 0.43, 0], axis: [0, -1, 0], mate: { part: 'chassis', at: [x, 0.546, 0] } });
for (const [side, s] of [['N', 1], ['F', -1]] as const) {
  for (const [end, x] of [['R', REAR], ['F', FRONT]] as const) {
    // Each driving wheel onto its axle, and the side rod onto the wheel's crank pin.
    screws.push({ part: `w${end}${side}`, local: [0, 0, 0.1], axis: [0, 0, 1], mate: { part: 'chassis', at: [x, WR, s * 0.684] } });
    screws.push({ part: `rod${side}`, local: [x, WR - PIN, s * 0.93], axis: [0, 0, s], mate: { part: `w${end}${side}`, at: [0, -PIN, 0.094] } });
  }
}

export const TRAIN: TruckSpec = {
  glb,
  oldPaint: '#2f6b45',
  pieces: [
    { id: 'chassis', name: 'frame', group: 'Chassis', kind: 'metal', scrub: 'chassis_frame', tex: 768, frame: true, bench: { x: 0, z: 0, q: ID } },
    { id: 'boiler', name: 'boiler', group: 'Boiler', kind: 'metal', scrub: 'boiler_shell', tex: 1024, oldPaint: true, bench: { x: -4.0, z: -0.9, q: turnY(Math.PI / 2) } },
    { id: 'cab', name: 'cab', group: 'Cab', kind: 'metal', scrub: 'cab_frame', tex: 768, oldPaint: true, bench: { x: -3.7, z: 2.2, q: turnY(0.5) } },
    { id: 'door', name: 'front door', group: 'Door', kind: 'metal', scrub: 'door_frame', tex: 384, oldPaint: true, on: 'board', boothYaw: -Math.PI / 2, bench: { x: -1.9, z: 2.6, q: flat([1, 0, 0]) } },
    { id: 'stack', name: 'smokestack', group: 'Stack', kind: 'metal', scrub: 'stack_frame', tex: 256, on: 'boiler', bench: { x: 1.4, z: 2.2, q: ID } },
    { id: 'pilot', name: 'cowcatcher', group: 'Pilot', kind: 'metal', scrub: 'pilot_frame', tex: 384, boothYaw: -Math.PI / 2, bench: { x: 0.9, z: 3.5, q: turnY(-Math.PI / 2) } },
    { id: 'lead', name: 'small front wheels', group: 'Lead', kind: 'metal', scrub: 'lead_frame', tex: 384, bench: { x: 4.2, z: 0.7, q: turnY(0.4) } },
    wheel('wRN', 'Wheel_RN', 'rear right wheel', 3.4, -2.3),
    wheel('wFN', 'Wheel_FN', 'front right wheel', 3.4, -0.9),
    wheel('wRF', 'Wheel_RF', 'rear left wheel', 4.8, -2.3),
    wheel('wFF', 'Wheel_FF', 'front left wheel', 4.8, -0.9),
    { id: 'rodN', name: 'right side rod', group: 'Rod_N', kind: 'trim', on: ['wRN', 'wFN'], bench: { x: -0.6, z: 3.7, q: faceUp } },
    { id: 'rodF', name: 'left side rod', group: 'Rod_F', kind: 'trim', on: ['wRF', 'wFF'], bench: { x: -0.6, z: 4.05, q: flat([0, 0, -1]) } },
    { id: 'bell', name: 'bell', group: 'Bell', kind: 'trim', on: 'boiler', bench: { x: 0.6, z: 2.4, q: ID } },
    { id: 'board', name: 'headlight', group: 'Board', kind: 'trim', on: 'boiler', bench: { x: -0.5, z: 2.7, q: faceUp } },
  ],
  screws,
  strip: { layout: [{ id: 'boiler' }, { id: 'cab' }, { id: 'door', rot: -Math.PI / 2 }], height: 2.4 },
  popText: 'Tap a loose part to take it off',
  noun: 'train',
  wiring: {
    piece: 'board',
    bulb: 'led_0',
    glow: 1.1,
    wires: [
      { led: 'led_0', name: 'red', color: '#ef2b2b', from: [0.2, -0.37, 0.008], to: [-0.14, -0.17, 0.008] },
      { led: 'led_0', name: 'blue', color: '#2f7bff', from: [-0.2, -0.37, 0.008], to: [0.14, -0.17, 0.008] },
    ],
    lightColor: '#ffe2a0',
  },
  engine: {
    wheels: ['wRN', 'wFN', 'wRF', 'wFF'], rods: ['rodN', 'rodF'], radius: WR, pin: PIN, stack: [1.5, 3.45, 0],
    oil: [1, -1].flatMap((s) => [
      { name: 'wheel hub', at: [REAR, WR, s * 0.94], axis: [0, 0, s] },
      { name: 'wheel hub', at: [FRONT, WR, s * 0.94], axis: [0, 0, s] },
      { name: 'piston', at: [1.09, 0.95, s * 0.9], axis: [0, 0, s] },
    ]) as NonNullable<TruckSpec['engine']>['oil'],
  },
};
