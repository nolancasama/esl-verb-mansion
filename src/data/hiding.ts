import type { Area } from './world';

/**
 * Hiding places: one data entry per place, so adding a room means adding a line here and furniture in world.ts.
 * Every playable area has at least one (see hiding.test.ts). Angles use the facing convention: 0 = +z (toward the
 * fixed camera), PI/2 = +x (east). The view draws the obstruction for `style` over the live first-person view.
 */
export type HideStyle =
  | 'slats'   // wardrobe/closet: looking out between door slats
  | 'gap'     // cupboard/locker/pantry: a narrow vertical gap of a door left ajar
  | 'low'     // under a desk or bed: a low view near the floor, the underside above
  | 'lid'     // a chest: a horizontal slit under a lifted lid
  | 'curtain' // behind a curtain: fabric folds on both sides
  | 'leaves'; // dense plants: leaves all round, a hole to peek through

export interface HidingDef {
  id: string;
  area: Area;
  /** The WorldObject that is the hiding place. */
  object: string;
  style: HideStyle;
  /** Where the protagonist walks to before getting in (clear floor). */
  entry: { x: number; z: number };
  /** Where the body is while hidden (inside the furniture; collision does not apply while hidden). */
  hidden: { x: number; z: number };
  /** First-person eye position while hidden. */
  eye: { x: number; y: number; z: number };
  /** Look direction (facing convention) and how far one can look either side of it. */
  yaw: number; yawRange: number;
  pitch: number; pitchRange: number;
  fov: number;
  /** Where the protagonist steps out to. */
  exit: { x: number; z: number };
  /** Entrance animation clip. */
  clip: 'hide-in' | 'crawl-under' | 'climb-in';
  /** Only usable in this situation (the hallway closet after it has been unlocked). */
  needs?: 'closet-open';
}

const toward = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z);

export const HIDING: readonly HidingDef[] = [
  { id: 'coat-closet', area: 'hallway', object: 'coat-closet', style: 'slats', clip: 'hide-in',
    entry: { x: -10.6, z: -1.95 }, hidden: { x: -10.6, z: -2.75 }, eye: { x: -10.45, y: 1.45, z: -2.42 },
    yaw: Math.PI / 2 - .2, yawRange: .55, pitch: -.12, pitchRange: .25, fov: 62, exit: { x: -10.6, z: -1.95 } },
  { id: 'sock-closet', area: 'hallway', object: 'locked-door', style: 'gap', clip: 'hide-in', needs: 'closet-open',
    entry: { x: 18.5, z: -2.0 }, hidden: { x: 18.5, z: -2.8 }, eye: { x: 18.35, y: 1.25, z: -2.62 },
    yaw: -Math.PI / 2 + .25, yawRange: .5, pitch: -.1, pitchRange: .25, fov: 62, exit: { x: 18.5, z: -2.0 } },
  { id: 'study-desk', area: 'study', object: 'desk', style: 'low', clip: 'crawl-under',
    entry: { x: -9.6, z: -8.5 }, hidden: { x: -9.55, z: -9.5 }, eye: { x: -9.55, y: .42, z: -9.2 },
    yaw: toward({ x: -9.55, z: -9.2 }, { x: -7.6, z: -5 }), yawRange: .5, pitch: .02, pitchRange: .12, fov: 66, exit: { x: -9.6, z: -8.5 } },
  { id: 'sitting-curtain', area: 'sitting', object: 'curtain', style: 'curtain', clip: 'hide-in',
    entry: { x: 2.75, z: -9.05 }, hidden: { x: 2.75, z: -9.72 }, eye: { x: 2.65, y: 1.4, z: -9.62 },
    yaw: toward({ x: 2.65, z: -9.62 }, { x: 0, z: -6.5 }), yawRange: .45, pitch: -.15, pitchRange: .25, fov: 60, exit: { x: 2.75, z: -9.05 } },
  { id: 'dog-cupboard', area: 'dog', object: 'cupboard', style: 'gap', clip: 'hide-in',
    entry: { x: 10.6, z: -8.85 }, hidden: { x: 10.6, z: -9.62 }, eye: { x: 10.45, y: 1.25, z: -9.22 },
    yaw: toward({ x: 10.45, z: -9.22 }, { x: 8, z: -5.8 }), yawRange: .45, pitch: -.14, pitchRange: .25, fov: 60, exit: { x: 10.6, z: -8.85 } },
  { id: 'storage-chest', area: 'storage', object: 'storage-chest', style: 'lid', clip: 'climb-in',
    entry: { x: 13.25, z: -8.85 }, hidden: { x: 13.25, z: -9.6 }, eye: { x: 13.3, y: .64, z: -9.38 },
    yaw: toward({ x: 13.3, z: -9.38 }, { x: 16, z: -5.5 }), yawRange: .55, pitch: .02, pitchRange: .1, fov: 64, exit: { x: 13.25, z: -8.85 } },
  { id: 'greenhouse-bush', area: 'greenhouse', object: 'bush', style: 'leaves', clip: 'crawl-under',
    entry: { x: -6.4, z: 1.55 }, hidden: { x: -6, z: .65 }, eye: { x: -6.1, y: 1.0, z: .95 },
    yaw: toward({ x: -6.1, z: .95 }, { x: -8.2, z: 4 }), yawRange: .5, pitch: -.08, pitchRange: .2, fov: 62, exit: { x: -6.4, z: 1.55 } },
  { id: 'kitchen-pantry', area: 'kitchen', object: 'pantry', style: 'gap', clip: 'hide-in',
    entry: { x: 2.4, z: 1.0 }, hidden: { x: 3.1, z: .75 }, eye: { x: 2.64, y: 1.35, z: .95 },
    yaw: toward({ x: 2.64, z: .95 }, { x: -.5, z: 3.8 }), yawRange: .45, pitch: -.14, pitchRange: .25, fov: 60, exit: { x: 2.4, z: 1.0 } },
  { id: 'aquarium-locker', area: 'aquarium', object: 'locker', style: 'gap', clip: 'hide-in',
    entry: { x: 5.6, z: 1.0 }, hidden: { x: 4.95, z: .75 }, eye: { x: 5.33, y: 1.4, z: .95 },
    yaw: toward({ x: 5.33, z: .95 }, { x: 8.6, z: 3.8 }), yawRange: .45, pitch: -.14, pitchRange: .25, fov: 60, exit: { x: 5.6, z: 1.0 } },
  { id: 'music-closet', area: 'music', object: 'music-closet', style: 'slats', clip: 'hide-in',
    entry: { x: 17.6, z: 1.15 }, hidden: { x: 17.6, z: .4 }, eye: { x: 17.55, y: 1.4, z: .68 },
    yaw: toward({ x: 17.55, z: .68 }, { x: 15.5, z: 4 }), yawRange: .5, pitch: -.14, pitchRange: .25, fov: 62, exit: { x: 17.6, z: 1.15 } },
];
export const hidingFor = (objectId: string): HidingDef | undefined => HIDING.find(h => h.object === objectId);
