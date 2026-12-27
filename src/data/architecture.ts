/**
 * The mansion's architecture: rooms (rectangles on a floor), the doorways between them, camera zones and the planned
 * upper floor and basement. Everything that walks, collides, routes, renders or frames a camera derives from this file.
 *
 * Coordinates: metres, +x east, +z south (toward the front of the house and the fixed cameras, which all look roughly
 * north), y up. The front door is on the south facade. Rooms share wall lines exactly; a connection is an opening in
 * the shared wall line of its two rooms. Anything between rooms that is not a room is solid wall.
 *
 *                        REAR (north)
 *   STORAGE ─(bolt)─ KITCHEN ─ GREENHOUSE (glass, projects north)
 *      │               │            │(overgrown until the gardener is back)
 *   DOG ROOM ── SERVICE PASSAGE ── AQUARIUM          cellar door: service passage north wall
 *      │          ║        ║        │
 *    STUDY ─── GRAND STAIR HALL ─── MUSIC SALON      staircase + balcony at the hall's north end
 *      │          │                 │
 *   SITTING ──────┘   FOYER ──── GALLERY             sitting = safe room (hall and study doors)
 *                       ║ front door (sealed)
 */
export type Area =
  | 'foyer' | 'hall' | 'gallery' | 'service'
  | 'sitting' | 'study' | 'dog' | 'storage' | 'kitchen' | 'greenhouse' | 'aquarium' | 'music';

export type Floor = 'flagstone' | 'marble' | 'parquet' | 'carpet' | 'boards' | 'tile' | 'brick';
export type Walls = 'panelled' | 'wallpaper-green' | 'wallpaper-red' | 'plaster' | 'stone' | 'tile' | 'glass';
export interface RoomDef {
  id: Area;
  /** Japanese name for the room tag (may contain <ruby>). */
  name: string;
  /** 0 ground, 1 upstairs, -1 basement. */
  floor: number;
  /** Floor elevation (m). */
  y: number;
  /** Bounds: x1 west, x2 east, z1 north (rear), z2 south (front). */
  x1: number; x2: number; z1: number; z2: number;
  ceiling: number;
  floorMaterial: Floor;
  walls: Walls;
  /** Prestige: 2 grand (foyer, hall, music, gallery), 1 family rooms, 0 service. Drives detailing. */
  rank: 0 | 1 | 2;
  /** Windows on exterior walls: wall side and centre along that wall. */
  windows?: readonly { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number }[];
}
const room = (id: Area, name: string, x1: number, x2: number, z1: number, z2: number, ceiling: number, floorMaterial: Floor, walls: Walls, rank: 0 | 1 | 2,
  windows?: RoomDef['windows']): RoomDef => ({ id, name, floor: 0, y: 0, x1, x2, z1, z2, ceiling, floorMaterial, walls, rank, windows });

export const ROOMS: Readonly<Record<Area, RoomDef>> = {
  foyer: room('foyer', 'げんかん', -3.5, 3.5, 2, 8, 5.5, 'marble', 'panelled', 2, [{ side: 'south', at: -2.4, width: 0.9 }, { side: 'south', at: 2.4, width: 0.9 }]),
  hall: room('hall', '<ruby>大<rt>おお</rt></ruby>ひろま', -5.5, 5.5, -11, 2, 8, 'marble', 'panelled', 2),
  gallery: room('gallery', 'ギャラリー', 3.5, 13, 2, 7, 4.2, 'parquet', 'wallpaper-red', 2, [{ side: 'south', at: 6.5, width: 1.1 }, { side: 'south', at: 10, width: 1.1 }]),
  service: room('service', 'うらの ろうか', -5.5, 5.5, -14, -11, 3, 'flagstone', 'plaster', 0),
  sitting: room('sitting', 'おしゃべりのへや', -13, -5.5, -1, 7, 4.2, 'carpet', 'wallpaper-green', 1, [{ side: 'south', at: -9.3, width: 1.4 }, { side: 'west', at: 1, width: 1.1 }]),
  study: room('study', '<ruby>勉強<rt>べんきょう</rt></ruby>の<ruby>部屋<rt>へや</rt></ruby>', -13, -5.5, -9, -1, 4.2, 'parquet', 'panelled', 1, [{ side: 'west', at: -7.2, width: 1.1 }]),
  dog: room('dog', '犬のへや', -13, -5.5, -16, -9, 3.2, 'tile', 'plaster', 0, [{ side: 'west', at: -12.5, width: 1 }]),
  storage: room('storage', 'ものおき', -13, -5.5, -23, -16, 3.4, 'boards', 'stone', 0, [{ side: 'north', at: -11, width: 0.8 }]),
  kitchen: room('kitchen', 'キッチン', -5.5, 5.5, -23, -14, 3.6, 'tile', 'tile', 0, [{ side: 'north', at: -.4, width: 1 }, { side: 'north', at: 3.2, width: 1.1 }]),
  greenhouse: room('greenhouse', '<ruby>温室<rt>おんしつ</rt></ruby>', 5.5, 13.5, -25, -17, 4.5, 'brick', 'glass', 1),
  aquarium: room('aquarium', '<ruby>水<rt>すい</rt></ruby>そうの<ruby>部屋<rt>へや</rt></ruby>', 5.5, 14, -17, -10, 4, 'tile', 'wallpaper-green', 1, [{ side: 'east', at: -15.5, width: 1 }]),
  music: room('music', '<ruby>音楽<rt>おんがく</rt></ruby>の<ruby>部屋<rt>へや</rt></ruby>', 5.5, 14, -10, 2, 5, 'parquet', 'wallpaper-red', 2, [{ side: 'east', at: -6.5, width: 1.3 }, { side: 'east', at: -2, width: 1.3 }]),
};
export const AREAS = Object.keys(ROOMS) as Area[];

/**
 * A connection: an opening of `width` centred at `at` along the wall line its two rooms share. `axis` is the wall's
 * direction ('x': an east-west wall at z = line; 'z': a north-south wall at x = line). Walkable points `a`/`b` lie 0.7 m
 * inside each room in front of the opening.
 */
export type DoorStyle = 'door' | 'double-door' | 'arch' | 'grand-arch' | 'glass-door' | 'service-door';
export interface ConnectionDef {
  id: string;
  a: Area; b: Area;
  axis: 'x' | 'z';
  line: number;
  at: number;
  width: number;
  /** Opening height (m). */
  height: number;
  style: DoorStyle;
  /** Locked shortcuts: closed until their condition holds (the simulation decides; the view draws it shut). */
  lock?: 'bolt' | 'overgrown';
  /** Which side the bolt can be drawn from. */
  boltSide?: Area;
  /** The monster never passes (the sitting room is protected). */
  monster?: false;
}
const c = (id: string, a: Area, b: Area, axis: 'x' | 'z', line: number, at: number, width: number, style: DoorStyle, extra: Partial<ConnectionDef> = {}): ConnectionDef =>
  ({ id, a, b, axis, line, at, width, height: style === 'grand-arch' ? 3.8 : style === 'arch' ? 2.6 : 2.1, style, ...extra });
export const CONNECTIONS: readonly ConnectionDef[] = [
  c('foyer-hall', 'foyer', 'hall', 'x', 2, 0, 3.2, 'grand-arch'),
  c('foyer-gallery', 'foyer', 'gallery', 'z', 3.5, 4.8, 1.4, 'arch'),
  c('hall-sitting', 'hall', 'sitting', 'z', -5.5, 0.4, 1.2, 'door', { monster: false }),
  c('hall-study', 'hall', 'study', 'z', -5.5, -5, 1.3, 'double-door'),
  c('hall-music', 'hall', 'music', 'z', 5.5, -4, 1.8, 'arch'),
  c('hall-service-w', 'hall', 'service', 'x', -11, -3.8, 1.1, 'service-door'),
  c('hall-service-e', 'hall', 'service', 'x', -11, 3.8, 1.1, 'service-door'),
  c('sitting-study', 'sitting', 'study', 'x', -1, -10.8, 1.2, 'door', { monster: false }),
  c('study-dog', 'study', 'dog', 'x', -9, -6.2, 1.0, 'door'),
  c('dog-service', 'dog', 'service', 'z', -5.5, -12.5, 1.1, 'service-door'),
  c('dog-storage', 'dog', 'storage', 'x', -16, -9.5, 1.2, 'service-door'),
  c('storage-kitchen', 'storage', 'kitchen', 'z', -5.5, -22, 1.1, 'service-door', { lock: 'bolt', boltSide: 'storage' }),
  c('service-kitchen', 'service', 'kitchen', 'x', -14, 2.5, 1.2, 'service-door'),
  c('kitchen-greenhouse', 'kitchen', 'greenhouse', 'z', 5.5, -18, 1.2, 'glass-door'),
  c('greenhouse-aquarium', 'greenhouse', 'aquarium', 'x', -17, 10.5, 1.2, 'glass-door', { lock: 'overgrown' }),
  c('service-aquarium', 'service', 'aquarium', 'z', 5.5, -12.5, 1.1, 'service-door'),
  c('aquarium-music', 'aquarium', 'music', 'x', -10, 10, 1.2, 'door'),
  c('music-gallery', 'music', 'gallery', 'x', 2, 10, 1.4, 'arch'),
];
export const connectionsOf = (area: Area): ConnectionDef[] => CONNECTIONS.filter(k => k.a === area || k.b === area);
export const otherSide = (k: ConnectionDef, area: Area): Area => k.a === area ? k.b : k.a;
/** Centre of the opening on the wall line. */
export const openingCentre = (k: ConnectionDef): { x: number; z: number } => k.axis === 'x' ? { x: k.at, z: k.line } : { x: k.line, z: k.at };
/** A walkable point `depth` metres inside `area`, straight in front of the opening. */
export function doorPoint(k: ConnectionDef, area: Area, depth = 0.7): { x: number; z: number } {
  const r = ROOMS[area], centre = openingCentre(k);
  if (k.axis === 'x') return { x: centre.x, z: centre.z + ((r.z1 + r.z2) / 2 > k.line ? depth : -depth) };
  return { x: centre.x + ((r.x1 + r.x2) / 2 > k.line ? depth : -depth), z: centre.z };
}

/** The room containing a point (rooms tile without overlap; points on a shared line go to the first match), or null in a wall. */
export function roomAt(x: number, z: number): Area | null {
  for (const id of AREAS) { const r = ROOMS[id]; if (x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) return id; }
  return null;
}
/** Is a circle of `radius` at (x, z) on walkable floor: inside one room, or passing through an opening? */
export function walkable(x: number, z: number, radius = 0, open: (k: ConnectionDef) => boolean = () => true): boolean {
  for (const id of AREAS) {
    const r = ROOMS[id];
    if (x >= r.x1 + radius && x <= r.x2 - radius && z >= r.z1 + radius && z <= r.z2 - radius) return true;
  }
  for (const k of CONNECTIONS) {
    if (!open(k)) continue;
    const half = k.width / 2 - radius;
    if (half <= 0) continue;
    const along = k.axis === 'x' ? x : z, across = k.axis === 'x' ? z : x;
    if (Math.abs(along - k.at) <= half && Math.abs(across - k.line) <= radius + 0.12) return true;
  }
  return false;
}

/** The grand staircase in the hall (gated in phase 1): footprint, top landing height, and the balcony around the hall. */
export const STAIRCASE = { x: 0, width: 3.2, bottom: -3.6, top: -9.1, rise: 4, gateZ: -3.4 } as const;
export const BALCONY = { y: 4, depth: 1.5, north: -11, sides: { west: -5.5, east: 5.5 }, south: -0.5 } as const;
/** The front door: in the foyer's south (front) wall. */
export const FRONT_DOOR = { x: 0, z: 8, width: 1.8 } as const;
/** The cellar door: in the service passage's north wall, stairs descending under the kitchen. The monster sleeps below. */
export const CELLAR = { x: -3.5, z: -14, width: 1.1 } as const;

/**
 * Fixed cameras. Every camera looks roughly north (yaw within about 25 degrees), so the arrow keys keep their screen
 * meaning in every room. A room may have several zones (rect in world x/z); the first zone containing the player wins.
 * `eye` and `target` are world points; the view eases between zones in the same room and cuts softly between rooms.
 * The wall nearest the camera (the room's south wall) is drawn as a low cutaway; all other walls are full height.
 */
export interface CameraZone {
  area: Area;
  rect?: { x1: number; x2: number; z1: number; z2: number };
  eye: [number, number, number];
  target: [number, number, number];
  fov: number;
}
export const CAMERAS: readonly CameraZone[] = [
  { area: 'foyer', eye: [1.6, 7.6, 15.5], target: [0, 1.2, 3.6], fov: 42 },
  // The hall: from the foyer end, low enough to look up the staircase to the balcony.
  { area: 'hall', rect: { x1: -5.5, x2: 5.5, z1: -11, z2: -4.5 }, eye: [2.2, 7.2, 4.5], target: [0, 2.2, -6.5], fov: 50 },
  { area: 'hall', eye: [2.4, 6.8, 9.5], target: [0, 1.8, -3.5], fov: 46 },
  { area: 'gallery', eye: [9.8, 7.2, 14.5], target: [8.4, 1, 4.2], fov: 44 },
  { area: 'service', eye: [1.2, 7.4, -4.6], target: [0, 0.6, -12.6], fov: 44 },
  { area: 'sitting', eye: [-7.6, 9.2, 13.6], target: [-9.2, 0.8, 2.6], fov: 44 },
  { area: 'study', eye: [-7.6, 9.2, 5.6], target: [-9.2, 0.8, -5.2], fov: 44 },
  { area: 'dog', eye: [-7.8, 8.8, -1.6], target: [-9.2, 0.6, -12.6], fov: 44 },
  { area: 'storage', eye: [-7.8, 9.2, -8.4], target: [-9.2, 0.9, -19.6], fov: 44 },
  { area: 'kitchen', eye: [1.6, 9.2, -6.2], target: [0, 0.8, -18.6], fov: 46 },
  { area: 'greenhouse', eye: [11.4, 9.4, -8.4], target: [9.5, 0.8, -21.2], fov: 44 },
  { area: 'aquarium', eye: [11.8, 8.8, -1.8], target: [9.8, 0.8, -13.6], fov: 44 },
  { area: 'music', rect: { x1: 5.5, x2: 14, z1: -10, z2: -4 }, eye: [11.6, 8.4, 1.6], target: [9.8, 0.9, -7.2], fov: 44 },
  { area: 'music', eye: [11.6, 8.6, 7.8], target: [9.8, 0.9, -2.6], fov: 46 },
];

/** Planned, not built: the upper floor around the balcony, and the basement under the main block (SPEC.md phases 2-3). */
export interface PlannedRoom { id: string; floor: 1 | -1; x1: number; x2: number; z1: number; z2: number; under?: Area; above?: Area }
export const PLANNED: readonly PlannedRoom[] = [
  { id: 'landing', floor: 1, x1: -5.5, x2: 5.5, z1: -11, z2: -9.5 },
  { id: 'master-bedroom', floor: 1, x1: -13, x2: -5.5, z1: -1, z2: 7, above: 'sitting' },
  { id: 'childs-bedroom', floor: 1, x1: -13, x2: -5.5, z1: -9, z2: -1, above: 'study' },
  { id: 'private-archive', floor: 1, x1: -13, x2: -5.5, z1: -16, z2: -9, above: 'dog' },
  { id: 'bathroom', floor: 1, x1: -5.5, x2: 5.5, z1: -14, z2: -11, above: 'service' },
  { id: 'guest-bedroom', floor: 1, x1: 5.5, x2: 14, z1: -10, z2: 2, above: 'music' },
  { id: 'art-studio', floor: 1, x1: 3.5, x2: 13, z1: 2, z2: 7, above: 'gallery' },
  { id: 'boiler-room', floor: -1, x1: -5.5, x2: 5.5, z1: -23, z2: -14, under: 'kitchen' },
  { id: 'pump-room', floor: -1, x1: 5.5, x2: 14, z1: -17, z2: -10, under: 'aquarium' },
  { id: 'workshop', floor: -1, x1: -13, x2: -5.5, z1: -23, z2: -9, under: 'dog' },
  { id: 'laboratory', floor: -1, x1: 5.5, x2: 14, z1: -10, z2: 2, under: 'music' },
  { id: 'central-chamber', floor: -1, x1: -5.5, x2: 5.5, z1: -11, z2: 2, under: 'hall' },
];
