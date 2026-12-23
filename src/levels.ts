// The levels: each one is a truck to restore. Stars and unlocking come from the save.
import { save } from './save';
import { MONSTER } from './specs/monster';
import { PICKUP } from './specs/pickup';
import { ROBOT } from './specs/robot';
import { TRACTOR } from './specs/tractor';
import { TRAIN } from './specs/train';
import type { TruckSpec } from './truck';

export interface Level {
  n: number;
  name: string;
  spec: TruckSpec;
  /** Toast when the rusty truck comes out. */
  intro: string;
  icon: 'monster' | 'pickup' | 'tractor' | 'robot' | 'train';
}

export const LEVELS: Level[] = [
  { n: 1, name: 'Rusty Monster Truck', spec: MONSTER, intro: 'Found in a barn: a rusty toy truck!', icon: 'monster' },
  { n: 2, name: 'Rusty Pickup Truck', spec: PICKUP, intro: 'Found at a yard sale: a rusty toy pickup!', icon: 'pickup' },
  { n: 3, name: 'Rusty Toy Tractor', spec: TRACTOR, intro: 'Found behind the farm shed: a rusty toy tractor!', icon: 'tractor' },
  { n: 4, name: 'Rusty Toy Robot', spec: ROBOT, intro: 'Found in the attic: a rusty toy robot!', icon: 'robot' },
  { n: 5, name: 'Rusty Toy Train', spec: TRAIN, intro: 'Found under the stairs: a rusty toy train!', icon: 'train' },
];
/** Slots shown on the board, including locked ones still to come. */
export const LEVEL_SLOTS = 10;

/** Best stars earned on a level (0 = not finished yet). */
export function levelStars(n: number): number {
  return save.stars[n] ?? 0;
}

export function totalStars(): number {
  return LEVELS.reduce((a, l) => a + levelStars(l.n), 0);
}

/** A level is open once the one before it has been finished. */
export function unlocked(n: number): boolean {
  return n === 1 || levelStars(n - 1) > 0;
}

/** The level Start plays: the first open one not yet finished, else the last one. */
export function nextLevel(): Level {
  return LEVELS.find((l) => unlocked(l.n) && !levelStars(l.n)) ?? LEVELS[LEVELS.length - 1];
}

export const levelByNumber = (n: number) => LEVELS.find((l) => l.n === n);
