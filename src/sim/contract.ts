import type { Area } from '../data/world';
import type { HideStyle } from '../data/hiding';
import type { InhabitantId } from '../data/inhabitants';

/**
 * Frozen contract between the survival-horror simulation and the view/UI/audio (SPEC.md "Cursed inhabitants").
 * The simulation adds these to its detached Snapshot; the view only reads them. No DOM or three.js types here.
 */

/** Teacher/student setting. 'off': the monster never wakes (pure puzzle game). Default 'gentle'. */
export type Difficulty = 'off' | 'gentle' | 'normal';

export type MonsterState =
  | 'asleep'      // not woken yet (or difficulty off)
  | 'resting'     // below the house, behind the cellar door: not drawn
  | 'emerging'    // coming up through the cellar door
  | 'patrol'      // walking a route of rooms, pausing to look around
  | 'investigate' // walking to a noise it heard, then looking around there
  | 'alert'       // has just noticed the player: stops, "!" (the reaction window)
  | 'chase'       // following the player
  | 'search'      // lost the player: searching the last known place (and sniffing hiding places there)
  | 'leaving'     // giving up: walking back to the cellar door
  | 'catching';   // reached the player: the short caught sequence plays

export interface MonsterView {
  state: MonsterState;
  /** 'cellar' while below the house (resting, or the first/last moment of emerging and leaving). */
  area: Area | 'cellar';
  x: number; z: number; facing: number;
  /** 'idle' | 'walk' | 'look' | 'sniff' | 'alert' | 'chase' | 'grab' | 'listen' (radio) */
  clip: string;
  /**
   * How close the danger is, for warnings that work without sound:
   * 0 asleep/resting, 1 awake somewhere else, 2 next door (adjacent room/hallway, or within 9 m in the hallway),
   * 3 in the player's area, 4 chasing (alert/chase/catching).
   */
  threat: 0 | 1 | 2 | 3 | 4;
  /** The point it is heading to because it heard or last saw something, else null. The view may mark it. */
  interest: { x: number; z: number } | null;
  /** It saw the player get into this hiding place (id), and is coming to check it. */
  suspects: string | null;
  difficulty: Difficulty;
}

/** A cursed inhabitant and, once restored, the ally they become. */
export interface InhabitantView {
  id: InhabitantId;
  /** 'transforming' lasts TRANSFORM_SECONDS; `transform` runs 0..1 meanwhile (the swap happens at 0.6). */
  form: 'cursed' | 'transforming' | 'restored';
  /** Memory recovery: 0 fully cursed, 1 recognises something, 2 partial memory, 3 restored. Never shown as a number. */
  stage: 0 | 1 | 2 | 3;
  transform: number;
  area: Area;
  x: number; z: number; facing: number;
  /**
   * Cursed scarecrow: 'still' | 'lift' (head up, notices) | 'turn' (looks at the flowers) | 'tremble'.
   * Cursed ghost: 'float' | 'sniff' (drifts to the cooking) | 'taste' | 'sad'.
   * Restored: the usual human clips ('idle' | 'walk' | 'talk' | 'snip' | 'give' | 'cook' | 'wave' | 'hug').
   */
  clip: string;
  following: boolean;
}

/** Extra player fields (merged into Snapshot.player). */
export interface PlayerHorror {
  /** Hiding place id while hidden (the camera is then at that place's eye; the body is not drawn). */
  hidden: string | null;
  /** Running (after typing "run"): faster, noisy. */
  running: boolean;
}

/** Extra Snapshot fields. */
export interface HorrorSnapshot {
  monster: MonsterView;
  inhabitants: InhabitantView[];
  /** 0..1 progress of the caught sequence (screen dims, then the player wakes in the sitting room), else null. */
  caught: number | null;
}

/** Inspect gains a 'hide' mode: the eye, a look direction and limits come from the hiding place data. */
export interface HideInspect {
  mode: 'hide';
  target: string;
  hide: string;
  style: HideStyle;
  eye: { x: number; y: number; z: number };
  focus: { x: number; y: number; z: number };
  fov: number;
  /** Look-around limits in radians either side of the focus direction. */
  yawRange: number;
  pitchRange: number;
}

/**
 * New SimEvent shapes (type field), in addition to the existing ones:
 * - { type: 'monster', cue: 'wake' | 'emerge' | 'alert' | 'lost' | 'leave-area' | 'sniff' | 'rest' | 'growl' }
 * - { type: 'caught' }                       the caught sequence starts
 * - { type: 'stage', target: InhabitantId, text: '1' | '2' }   a memory stage was reached
 * - { type: 'transform', target: InhabitantId }               the transformation starts
 * - { type: 'effect', effect: 'listen', text: 'left' | 'right' | 'up' | 'down' | 'here' | 'below' | 'none' }
 *     after a bare "listen": the screen direction of the monster (from the fixed camera; 'below' = cellar)
 * - { type: 'effect', effect: 'seal', target: 'front-door' }  the opening slam
 * - { type: 'effect', effect: 'chapter-end' }                 the stair gate opens: chapter 1 is complete
 * - { type: 'sound', cue: 'slam' | 'run' | 'hide-in' | 'hide-out' | 'vines' | 'stair-gate' | 'ghost' | 'scarecrow' }
 */
export type HorrorEventType = 'monster' | 'caught' | 'stage' | 'transform';
