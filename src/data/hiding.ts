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
  { id: 'coat-closet', area: 'foyer', object: 'coat-closet', style: 'slats', clip: 'hide-in',
    entry: { x: -2.3, z: 5.2 }, hidden: { x: -3.25, z: 5.2 }, eye: { x: -2.84, y: 1.45, z: 5.2 },
    yaw: toward({ x: -2.84, z: 5.2 }, { x: 1.5, z: 3 }), yawRange: .55, pitch: -.12, pitchRange: .25, fov: 62, exit: { x: -2.3, z: 5.2 } },
  { id: 'hall-cabinet', area: 'hall', object: 'hall-cabinet', style: 'gap', clip: 'hide-in',
    entry: { x: -4.2, z: -9.2 }, hidden: { x: -5.05, z: -9.2 }, eye: { x: -4.62, y: 1.45, z: -9.2 },
    yaw: toward({ x: -4.62, z: -9.2 }, { x: 1, z: -4 }), yawRange: .5, pitch: -.05, pitchRange: .3, fov: 62, exit: { x: -4.2, z: -9.2 } },
  { id: 'gallery-alcove', area: 'gallery', object: 'gallery-alcove', style: 'curtain', clip: 'hide-in',
    entry: { x: 7.4, z: 3.3 }, hidden: { x: 7.4, z: 2.3 }, eye: { x: 7.4, y: 1.45, z: 2.72 },
    yaw: toward({ x: 7.4, z: 2.72 }, { x: 9.8, z: 5.6 }), yawRange: .55, pitch: -.12, pitchRange: .25, fov: 60, exit: { x: 7.4, z: 3.3 } },
  { id: 'sock-closet', area: 'gallery', object: 'locked-door', style: 'gap', clip: 'hide-in', needs: 'closet-open',
    entry: { x: 12, z: 4.5 }, hidden: { x: 12.95, z: 4.5 }, eye: { x: 12.7, y: 1.25, z: 4.5 },
    yaw: toward({ x: 12.7, z: 4.5 }, { x: 6, z: 3.6 }), yawRange: .5, pitch: -.1, pitchRange: .25, fov: 62, exit: { x: 12, z: 4.5 } },
  { id: 'service-cupboard', area: 'service', object: 'service-cupboard', style: 'gap', clip: 'hide-in',
    entry: { x: -.6, z: -12.6 }, hidden: { x: -.6, z: -13.66 }, eye: { x: -.6, y: 1.3, z: -13.28 },
    yaw: toward({ x: -.6, z: -13.28 }, { x: 4.5, z: -12.2 }), yawRange: .6, pitch: -.1, pitchRange: .25, fov: 62, exit: { x: -.6, z: -12.6 } },
  { id: 'study-desk', area: 'study', object: 'desk', style: 'low', clip: 'crawl-under',
    entry: { x: -11.1, z: -7.5 }, hidden: { x: -11.05, z: -8.5 }, eye: { x: -11.05, y: .42, z: -8.2 },
    yaw: toward({ x: -11.05, z: -8.2 }, { x: -9.1, z: -4 }), yawRange: .5, pitch: .02, pitchRange: .12, fov: 66, exit: { x: -11.1, z: -7.5 } },
  { id: 'sitting-curtain', area: 'sitting', object: 'curtain', style: 'curtain', clip: 'hide-in',
    entry: { x: -6.75, z: -.05 }, hidden: { x: -6.75, z: -.72 }, eye: { x: -6.85, y: 1.4, z: -.62 },
    yaw: toward({ x: -6.85, z: -.62 }, { x: -9.5, z: 2.5 }), yawRange: .45, pitch: -.15, pitchRange: .25, fov: 60, exit: { x: -6.75, z: -.05 } },
  { id: 'dog-cupboard', area: 'dog', object: 'cupboard', style: 'gap', clip: 'hide-in',
    entry: { x: -6.9, z: -14.85 }, hidden: { x: -6.9, z: -15.62 }, eye: { x: -7.05, y: 1.25, z: -15.22 },
    yaw: toward({ x: -7.05, z: -15.22 }, { x: -9.5, z: -11.8 }), yawRange: .45, pitch: -.14, pitchRange: .25, fov: 60, exit: { x: -6.9, z: -14.85 } },
  { id: 'storage-chest', area: 'storage', object: 'storage-chest', style: 'lid', clip: 'climb-in',
    entry: { x: -12.25, z: -21.85 }, hidden: { x: -12.25, z: -22.6 }, eye: { x: -12.2, y: .64, z: -22.38 },
    yaw: toward({ x: -12.2, z: -22.38 }, { x: -9.5, z: -18.5 }), yawRange: .55, pitch: .02, pitchRange: .1, fov: 64, exit: { x: -12.25, z: -21.85 } },
  { id: 'greenhouse-bush', area: 'greenhouse', object: 'bush', style: 'leaves', clip: 'crawl-under',
    entry: { x: 11.6, z: -23.45 }, hidden: { x: 12, z: -24.35 }, eye: { x: 11.9, y: 1.0, z: -24.05 },
    yaw: toward({ x: 11.9, z: -24.05 }, { x: 9.6, z: -20.5 }), yawRange: .5, pitch: -.08, pitchRange: .2, fov: 62, exit: { x: 11.6, z: -23.45 } },
  { id: 'kitchen-pantry', area: 'kitchen', object: 'pantry', style: 'gap', clip: 'hide-in',
    entry: { x: .3, z: -22.1 }, hidden: { x: 1.1, z: -22.4 }, eye: { x: .64, y: 1.35, z: -22.2 },
    yaw: toward({ x: .64, z: -22.2 }, { x: -1, z: -18.5 }), yawRange: .45, pitch: -.14, pitchRange: .25, fov: 60, exit: { x: .3, z: -22.1 } },
  { id: 'aquarium-locker', area: 'aquarium', object: 'locker', style: 'gap', clip: 'hide-in',
    entry: { x: 6.6, z: -16.3 }, hidden: { x: 5.85, z: -16.5 }, eye: { x: 6.28, y: 1.4, z: -16.3 },
    yaw: toward({ x: 6.28, z: -16.3 }, { x: 10, z: -13 }), yawRange: .45, pitch: -.14, pitchRange: .25, fov: 60, exit: { x: 6.6, z: -16.3 } },
  { id: 'music-closet', area: 'music', object: 'music-closet', style: 'slats', clip: 'hide-in',
    entry: { x: 12.1, z: -8.85 }, hidden: { x: 12.1, z: -9.6 }, eye: { x: 12.05, y: 1.4, z: -9.3 },
    yaw: toward({ x: 12.05, z: -9.3 }, { x: 10, z: -6 }), yawRange: .5, pitch: -.14, pitchRange: .25, fov: 62, exit: { x: 12.1, z: -8.85 } },
];
export const hidingFor = (objectId: string): HidingDef | undefined => HIDING.find(h => h.object === objectId);
