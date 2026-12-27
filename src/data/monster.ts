import { CELLAR, type Area } from './world';
import type { Difficulty } from '../sim/contract';

/**
 * The one roaming monster. Tuning and navigation are data; the behaviour (states, senses, pathing) lives in
 * src/sim/monster.ts. Distances in metres, times in seconds, speeds in m/s. Player walk is 2.5, run 3.8.
 */
export interface MonsterTuning {
  walk: number; chase: number;
  /** Sight: distance, half-angle of the view cone (radians), and how long the player must stay seen to be noticed. */
  sight: number; halfAngle: number; notice: number;
  /** "!" pause before chasing: the reaction window. */
  alertPause: number;
  /** Out of sight this long during a chase: it loses the player and searches. */
  lose: number;
  search: number;
  /** Rest below the house between patrols [min, max], and how many rooms a patrol visits. */
  rest: readonly [number, number];
  roomsPerPatrol: number;
  /** Seconds it lingers in a room (looking around) on patrol. */
  linger: number;
  /** While the command box is focused or a document/lock is open in danger (threat >= 3), its speed is multiplied
   * by `typingSlow`, for at most `typingBudget` seconds per encounter (the budget refills when it leaves the area). */
  typingSlow: number; typingBudget: number;
  /** If it saw the player get into a hiding place: true = it finds them there; false = it checks, then gives up. */
  findsSeenHider: boolean;
  catchRadius: number;
  /** After a catch, it does not chase again for this long. */
  graceAfterCatch: number;
  /** Chance that a patrol's first room is the player's current room (still walked to, never placed). */
  seekPlayer: number;
}
export const MONSTER: Readonly<Record<Exclude<Difficulty, 'off'>, MonsterTuning>> = {
  gentle: { walk: 1.2, chase: 1.9, sight: 5.5, halfAngle: .9, notice: 1.0, alertPause: 1.0, lose: 2.5, search: 6,
    rest: [55, 85], roomsPerPatrol: 2, linger: 5, typingSlow: .3, typingBudget: 8, findsSeenHider: false,
    catchRadius: .7, graceAfterCatch: 40, seekPlayer: .3 },
  normal: { walk: 1.45, chase: 2.35, sight: 7, halfAngle: 1.05, notice: .6, alertPause: .8, lose: 3.5, search: 8,
    rest: [30, 45], roomsPerPatrol: 3, linger: 6, typingSlow: .4, typingBudget: 5, findsSeenHider: true,
    catchRadius: .75, graceAfterCatch: 25, seekPlayer: .45 },
};
export const DEFAULT_DIFFICULTY: Difficulty = 'gentle';

/** It wakes the first time the storage-room key is taken, or after this many seconds of play, whichever is first. */
export const WAKE_AFTER = 240;
/** First rest after waking (it is heard waking up, then takes a while to come up). */
export const FIRST_REST = 20;

/** The sitting room is protected (the old book says so). The monster never enters; a chase ends at its door. */
export const SAFE_AREA: Area = 'sitting';
/** Where the player wakes up after being caught. */
export const RESPAWN = { area: 'sitting' as Area, x: 0, z: -5.1, facing: Math.PI };

/** Below the house, and the hallway point in front of the cellar door. Resting = at `below`, not drawn. */
export const CELLAR_POINTS = { below: { x: CELLAR.x, z: -3.7 }, door: { x: CELLAR.x, z: -3.0 }, hall: { x: CELLAR.x, z: -1.9 } } as const;

/** Points inside each room it walks to and looks around from (clear of furniture). The hallway uses HALL_LANE. */
export const PATROL_POINTS: Readonly<Partial<Record<Area, readonly { x: number; z: number }[]>>> = {
  study: [{ x: -8, z: -6.1 }, { x: -6.6, z: -8.2 }],
  dog: [{ x: 7, z: -5.8 }, { x: 9.3, z: -8.4 }],
  storage: [{ x: 14.6, z: -7.6 }, { x: 16, z: -5.2 }],
  greenhouse: [{ x: -8, z: 2.6 }, { x: -8.4, z: 5.4 }],
  kitchen: [{ x: 0, z: 2.1 }, { x: .6, z: 5.6 }],
  aquarium: [{ x: 7, z: 2.1 }, { x: 7.4, z: 5.2 }],
  music: [{ x: 15.5, z: 2.6 }, { x: 15.2, z: 5.4 }],
};
/** The hallway walking line. Doors are reached via doorPoints(area) from world.ts. */
export const HALL_LANE = { z: -1.5, points: [-10, -4, 4, 12, 20] } as const;

/**
 * Noises it can hear: radius in metres along walkable routes (through doorways). A noise inside the safe area
 * is never heard. Continuous noises (running, the radio) repeat every second while they last.
 */
export const NOISE: Readonly<Record<string, number>> = {
  run: 7, jump: 5, push: 9, pull: 9, drop: 6, drum: 13, piano: 11, guitar: 11, 'turn on': 12, radio: 12,
  kick: 8, hit: 8, sing: 8, dance: 5, open: 6,
};
