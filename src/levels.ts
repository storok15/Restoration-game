// The level list for the level board. Only level 1 exists so far; the rest show as locked.
import { save } from './save';

export interface Level { n: number; name: string }

export const LEVELS: Level[] = [{ n: 1, name: 'Rusty Monster Truck' }];
/** Slots shown on the board, including locked ones still to come. */
export const LEVEL_SLOTS = 10;

/** Best stars earned on a level (0 = not finished yet). */
export function levelStars(n: number): number {
  return n === 1 ? save.level1Stars : 0;
}

export function totalStars(): number {
  return LEVELS.reduce((a, l) => a + levelStars(l.n), 0);
}
