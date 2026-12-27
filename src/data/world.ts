export type Area = 'hallway' | 'sitting' | 'dog' | 'storage' | 'study' | 'kitchen' | 'aquarium' | 'greenhouse' | 'music';
export interface WorldObject {
  id: string; kind: string; area: Area; x: number; z: number;
  width: number; depth: number; height: number; capabilities: readonly string[];
  /** Other noun ids that name this object ("fish" names the aquarium). */
  names?: readonly string[];
  /** Small things on furniture, and people or animals on the move, never block walking. */
  solid?: boolean;
  /** Direction a seat faces (radians, 0 = toward the camera). */
  facing?: number;
  /** A colour adjective that names this one among others of its kind ("pick the yellow flower"). */
  color?: string;
}
export const PHYSICS = {
  tick: 1 / 60, speed: 2.5, radius: .22, gravity: 9.8,
  jumpHeight: .95, dogSpeed: 3.6, followDistance: 1.2, guestSpeed: 2.2, guestDistance: 1.8,
  boxSize: .9, boxStep: .6, platformHeight: 1.8,
  climbReach: 1.1, climbDistance: .6, handHeight: 1.6, handReach: .8,
  approachLimit: 4,
} as const;

/** The hallway runs along X. Rooms sit north (z < -3) or south (z > 0) of it, each joined by one doorway at its centre x. */
export const HALL = { minX: -11.5, maxX: 23.5, minZ: -3, maxZ: 0 } as const;
/** The main staircase (phase 2 leads upstairs): a gated opening in the hallway's north wall, east of the storage room. */
export const STAIRS = { x: 21.5, width: 2.4 } as const;
/** The cellar door in the hallway's north wall, between the dog room and the storage room. The monster sleeps below. */
export const CELLAR = { x: 12, width: 1.1 } as const;
/** The way out: a double door in the hallway's north wall, between the study and the sitting room. */
export const FRONT_DOOR = { x: -4, width: 1.4 } as const;
const ROOM_SIZE = 7;
const DOOR_HALF = .85;
/** floor: 0 ground, 1 upstairs, -1 basement. Phase 1 builds the ground floor only. */
export interface RoomDef { name: string; x: number; z: number; width: number; depth: number; color: number; side?: 'north' | 'south'; floor: number }
const room = (name: string, x: number, side: 'north' | 'south', color: number): RoomDef =>
  ({ name, x, z: side === 'north' ? HALL.minZ - ROOM_SIZE / 2 : HALL.maxZ + ROOM_SIZE / 2, width: ROOM_SIZE, depth: ROOM_SIZE, color, side, floor: 0 });
export const ROOMS: Record<Area, RoomDef> = {
  hallway: { name: 'ろうか', x: (HALL.minX + HALL.maxX) / 2, z: (HALL.minZ + HALL.maxZ) / 2, width: HALL.maxX - HALL.minX, depth: HALL.maxZ - HALL.minZ, color: 0xeee2be, floor: 0 },
  study: room('<ruby>勉強<rt>べんきょう</rt></ruby>の<ruby>部屋<rt>へや</rt></ruby>', -8, 'north', 0xe6dccb),
  sitting: room('おしゃべりのへや', 0, 'north', 0xdce9d1),
  dog: room('いぬのへや', 8, 'north', 0xe8d7be),
  storage: room('ものおき', 16, 'north', 0xd7e2ec),
  greenhouse: room('<ruby>温室<rt>おんしつ</rt></ruby>', -8, 'south', 0xc9b48f),
  kitchen: room('キッチン', 0, 'south', 0xf1e6d3),
  aquarium: room('<ruby>水<rt>すい</rt></ruby>そうの<ruby>部屋<rt>へや</rt></ruby>', 8, 'south', 0xd3e4ee),
  music: room('<ruby>音楽<rt>おんがく</rt></ruby>の<ruby>部屋<rt>へや</rt></ruby>', 16, 'south', 0xeadcf0),
};
export const AREAS = Object.keys(ROOMS) as Area[];
export const SIDE_ROOMS = AREAS.filter(area => area !== 'hallway');
/** z of the wall line a room's door sits in. */
export const doorZ = (area: Area): number => ROOMS[area].side === 'south' ? HALL.maxZ : HALL.minZ;
/** Just inside the room and just outside in the hallway, in front of its door. */
export function doorPoints(area: Area): { inside: { x: number; z: number }; outside: { x: number; z: number } } {
  const inward = ROOMS[area].side === 'south' ? 1 : -1, z = doorZ(area), x = ROOMS[area].x;
  return { inside: { x, z: z + inward * .7 }, outside: { x, z: z - inward * .7 } };
}

const object = (id: string, kind: string, area: Area, x: number, z: number, width: number, depth: number, height: number, capabilities: string[], extra: Partial<WorldObject> = {}): WorldObject => ({ id, kind, area, x, z, width, depth, height, capabilities, ...extra });
export const OBJECTS: readonly WorldObject[] = [
  object('npc-a', 'person', 'sitting', -.8, -7, .42, .42, 1.5, ['talkable', 'group', 'listenable']),
  object('npc-b', 'person', 'sitting', .8, -7.4, .42, .42, 1.5, ['talkable', 'group', 'listenable']),
  object('chair-a', 'chair', 'sitting', -2, -6.1, .65, .65, .48, ['sittable']),
  object('chair-b', 'chair', 'sitting', 2, -6.1, .65, .65, .48, ['sittable']),
  object('chair-c', 'chair', 'sitting', 1.9, -8.6, .65, .65, .48, ['sittable']),
  object('table', 'table', 'sitting', 0, -8.8, 1.2, .7, .7, []),
  object('plant', 'plant', 'sitting', -2.7, -9, .5, .5, .8, []),
  object('dog', 'dog', 'dog', 8, -6.2, .5, .8, .6, ['pettable', 'lovable', 'likeable', 'talkable', 'playmate', 'follower']),
  object('bowl', 'bowl', 'dog', 9.7, -7.5, .5, .5, .18, ['feedable']),
  object('food', 'food', 'dog', 10.5, -7.5, .5, .5, .65, ['food']),
  object('ball', 'ball', 'dog', 6, -7.5, .3, .3, .3, ['plaything']),
  object('rug', 'rug', 'dog', 7.8, -8.6, 2, 1, .02, []),
  object('safe', 'safe', 'dog', 5.5, -9.55, .7, .6, .8, [], { names: ['box', 'lock', 'number'] }),
  object('box', 'box', 'storage', 14.4, -5.4, .9, .9, .9, ['movable', 'climbable', 'liftable']),
  object('platform', 'platform', 'storage', 17.2, -7.8, 1.8, 1.8, 1.8, ['climbable']),
  object('key', 'key', 'storage', 17, -7.35, .15, .3, 1.95, ['collectible']),
  object('locked-door', 'door', 'hallway', 18.5, -2.85, .8, .2, 1.5, ['openable', 'hideable'], { names: ['closet'] }),
  // Investigation puzzles: a stopped clock, the front door with a sign, and notes and locks around the house.
  object('clock', 'clock', 'hallway', 4, -2.78, .6, .4, 2, []),
  object('front-door', 'frontdoor', 'hallway', FRONT_DOOR.x, -2.94, FRONT_DOOR.width, .12, 2.1, [], { names: ['door'] }),
  object('door-sign', 'note', 'hallway', FRONT_DOOR.x + .32, -2.86, .3, .02, 1.5, [], { solid: false }),
  object('closet-note', 'note', 'hallway', 18.72, -2.88, .2, .04, .98, [], { solid: false }),
  // Study: a desk with a chair, a notebook, colored pencils, a workbook, and a bookshelf.
  object('desk', 'desk', 'study', -8.9, -9.45, 1.9, .7, .76, ['hideable']),
  object('chair-study', 'chair', 'study', -8.9, -8.75, .55, .55, .48, ['sittable'], { facing: Math.PI }),
  object('notebook', 'notebook', 'study', -9.05, -9.3, .34, .26, .79, [], { solid: false, names: ['note'] }),
  object('study-note', 'note', 'study', -9.5, -9.9, .3, .04, 1.42, [], { solid: false }),
  object('pencil', 'pencil', 'study', -8.2, -9.5, .16, .16, .95, [], { solid: false, names: ['picture'] }),
  object('textbook', 'textbook', 'study', -9.6, -9.45, .36, .28, .84, [], { solid: false }),
  object('drawing', 'picture', 'study', -8.62, -9.28, .3, .22, .79, [], { solid: false }),
  object('bookshelf', 'bookshelf', 'study', -6.3, -9.72, 1.8, .5, 1.7, [], { names: ['book'] }),
  object('study-rug', 'rug', 'study', -8.2, -6.6, 2.4, 1.6, .02, []),
  object('armchair', 'chair', 'study', -10.7, -6.4, .7, .7, .48, ['sittable'], { facing: Math.PI / 2 }),
  // Aquarium: a tank against the east wall, a viewing bench, and a cabinet with fish food, a net and a sponge.
  object('aquarium', 'aquarium', 'aquarium', 10.95, 3.2, .9, 2.6, 1.45, [], { names: ['fish', 'water', 'fishfood', 'net', 'sponge', 'number', 'cup'] }), // "glass" is the cup noun
  object('bench', 'bench', 'aquarium', 8.6, 3.2, .5, 1.3, .42, ['sittable'], { facing: Math.PI / 2 }),
  object('cabinet', 'cabinet', 'aquarium', 10.95, 5.1, .7, .7, .7, [], { names: ['cupboard'] }),
  object('fishfood', 'fishfood', 'aquarium', 10.85, 5.0, .14, .14, .86, [], { solid: false }),
  object('net', 'net', 'aquarium', 11.15, 5.25, .3, .2, .78, [], { solid: false }),
  object('sponge', 'sponge', 'aquarium', 10.75, 5.3, .18, .12, .76, [], { solid: false }),
  // Greenhouse: a tomato plant, a carrot bed, a potting table with three empty pots, a watering can and a basket.
  object('tomato', 'tomato', 'greenhouse', -10.6, 1.9, .9, .9, 1.3, [], { names: ['plant', 'vegetable'] }),
  object('carrot', 'carrot', 'greenhouse', -10.6, 4.5, 1, 1.3, .35, [], { names: ['plant', 'vegetable'] }),
  object('pots', 'pot', 'greenhouse', -5.4, 3, .8, 2.2, .95, [], { names: ['seed', 'plant', 'table'] }),
  object('can', 'can', 'greenhouse', -9.1, 6.1, .35, .25, .35, []),
  object('scissors', 'scissors', 'greenhouse', -5.4, 4.45, .2, .15, .8, [], { solid: false }),
  object('basket', 'basket', 'greenhouse', -9.2, 3.2, .5, .4, .35, [], { names: ['vegetable'] }),
  // Music room: a radio, a piano with a stool, a guitar on a stand, a drum, and open floor for dancing.
  object('radio', 'radio', 'music', 13.1, 1.0, .7, .45, .95, [], { names: ['music'] }),
  object('piano', 'piano', 'music', 18.75, 1.7, .7, 1.8, 1.05, []),
  object('stool', 'stool', 'music', 17.95, 1.7, .4, .4, .45, ['sittable'], { facing: Math.PI / 2 }),
  object('guitar', 'guitar', 'music', 13.0, 4.3, .4, .4, 1.0, []),
  object('drum', 'drum', 'music', 18.7, 4.8, .8, .8, .7, []),
  object('chest', 'chest', 'music', 19, 3.5, .5, .8, .5, [], { names: ['box', 'lock', 'number'] }),
  object('chest-note', 'note', 'music', 19, 3.5, .28, .22, .5, [], { solid: false }),
  // Kitchen: a counter along the west wall, a dining table with a plate, a cup and two chairs.
  object('fridge', 'fridge', 'kitchen', -3.05, .5, .8, .8, 1.8, []),
  object('sink', 'sink', 'kitchen', -3.05, 1.55, .85, 1.2, .9, [], { names: ['water'] }),
  object('board', 'board', 'kitchen', -3.05, 2.8, .85, 1.2, .92, [], { names: ['vegetable', 'tomato', 'carrot'] }),
  object('mixing-bowl', 'mixing-bowl', 'kitchen', -3.05, 4.0, .85, 1.1, 1.0, [], { names: ['bowl'] }),
  object('stove', 'stove', 'kitchen', -3.05, 5.25, .85, 1.3, .9, []),
  object('kitchen-table', 'table', 'kitchen', 1.3, 3.6, 1.6, 1, .75, []),
  object('plate', 'plate', 'kitchen', 1.75, 3.6, .3, .3, .8, [], { solid: false, names: ['meal', 'food', 'soup'] }),
  object('cup', 'cup', 'kitchen', 1.9, 3.25, .14, .14, .88, [], { solid: false, names: ['water'] }),
  object('bread', 'bread', 'kitchen', .85, 3.6, .4, .3, .85, [], { solid: false }),
  object('chair-kitchen', 'chair', 'kitchen', 2.45, 3.6, .55, .55, .48, ['sittable'], { facing: -Math.PI / 2 }),
  object('chair-kitchen-2', 'chair', 'kitchen', .15, 3.6, .55, .55, .48, ['sittable'], { facing: Math.PI / 2 }),
  // Survival horror, phase 1 (see SPEC.md "Cursed inhabitants"). Hiding places carry 'hideable'; src/data/hiding.ts says how.
  object('coat-closet', 'closet', 'hallway', -10.6, -2.72, .95, .5, 2, ['hideable'], { names: ['wardrobe', 'cupboard'] }),
  object('cellar-door', 'cellar', 'hallway', CELLAR.x, -2.94, CELLAR.width, .12, 2, [], { names: ['door', 'basement'] }),
  object('stair-gate', 'gate', 'hallway', STAIRS.x, -2.94, STAIRS.width, .15, 2, [], { names: ['door', 'stairs', 'lock'] }),
  object('vines', 'vine', 'hallway', STAIRS.x, -2.78, STAIRS.width, .3, 1.9, [], { solid: false, names: ['plant', 'leaf'] }),
  object('curtain', 'curtain', 'sitting', 2.75, -9.8, 1.3, .2, 1.8, ['hideable'], { names: ['window'] }),
  object('cupboard', 'cupboard', 'dog', 10.6, -9.62, 1, .62, 1.7, ['hideable'], { names: ['closet'] }),
  object('dog-shelf', 'shelf', 'dog', 8.9, -9.75, .9, .4, .75, []),
  object('diary', 'diary', 'dog', 8.9, -9.72, .3, .22, .78, [], { solid: false, names: ['book', 'note'] }),
  object('storage-chest', 'chest', 'storage', 13.25, -9.6, 1.1, .62, .62, ['hideable'], { names: ['box'] }),
  object('bush', 'bush', 'greenhouse', -6, .75, 1.4, .9, 1.4, ['hideable'], { names: ['plant', 'leaf'] }),
  object('corn', 'corn', 'greenhouse', -10.7, .7, .8, .7, 1.7, [], { names: ['plant', 'vegetable'] }),
  object('scarecrow', 'scarecrow', 'greenhouse', -7.4, 5.3, .6, .45, 1.75, ['talkable'], { names: ['person', 'man'] }),
  // Flowers bloom in the three pots on the potting table (pot index 0, 1, 2 from the far end); see POT_COLORS.
  object('flower-0', 'flower', 'greenhouse', -5.4, 2.3, .3, .3, 1.25, [], { solid: false, color: 'red' }),
  object('flower-1', 'flower', 'greenhouse', -5.4, 3, .3, .3, 1.25, [], { solid: false, color: 'blue' }),
  object('flower-2', 'flower', 'greenhouse', -5.4, 3.7, .3, .3, 1.25, [], { solid: false, color: 'yellow' }),
  object('pantry', 'pantry', 'kitchen', 3.1, .75, .7, 1.1, 1.95, ['hideable'], { names: ['cupboard', 'closet'] }),
  object('ghost', 'ghost', 'kitchen', -1.2, 1.6, .5, .5, 1.6, ['talkable'], { solid: false, names: ['person', 'woman'] }),
  object('locker', 'locker', 'aquarium', 4.95, .75, .6, .7, 1.9, ['hideable'], { names: ['cabinet', 'cupboard'] }),
  object('music-closet', 'closet', 'music', 17.6, .35, 1.1, .5, 1.95, ['hideable'], { names: ['wardrobe', 'cupboard'] }),
  object('safe-letter', 'letter', 'dog', 5.5, -9.5, .26, .18, .42, [], { solid: false, names: ['note'] }),
];
export const NORMAL: Record<Area, readonly string[]> = {
  hallway: [], sitting: ['talk', 'join', 'sit', 'listen'],
  dog: ['touch', 'love', 'like', 'feed', 'play', 'talk'], storage: ['push', 'pull', 'climb', 'jump'],
  study: ['write', 'draw', 'study', 'read'],
  aquarium: ['look', 'watch', 'feed', 'clean'],
  greenhouse: ['water', 'grow', 'cut', 'pick'],
  music: ['turn on', 'listen', 'sing', 'dance', 'play'],
  kitchen: ['cook', 'eat', 'drink', 'wash', 'cut', 'mix'],
};
export const HIDDEN: Record<Area, readonly string[]> = {
  hallway: ['open'], sitting: ['play'], dog: ['come'], storage: ['get'],
  study: ['show'], aquarium: ['catch'], greenhouse: ['carry'], music: ['invite'], kitchen: ['serve'],
};
/** Rooms are found by side and nearest centre x; the band between the two wall lines is the hallway. */
export function areaAt(x: number, z: number): Area {
  if (z >= HALL.minZ && z <= HALL.maxZ) return 'hallway';
  const side = z < HALL.minZ ? 'north' : 'south';
  let best: Area = 'hallway', gap = Infinity;
  for (const area of SIDE_ROOMS) if (ROOMS[area].side === side && Math.abs(x - ROOMS[area].x) < gap) { gap = Math.abs(x - ROOMS[area].x); best = area; }
  return best;
}
/** Door openings are the only overlap between each room and the hallway. */
export function insideFloor(x: number, z: number, radius = 0): boolean {
  if (x >= HALL.minX + radius && x <= HALL.maxX - radius && z >= HALL.minZ + radius && z <= HALL.maxZ - radius) return true;
  for (const area of SIDE_ROOMS) {
    const r = ROOMS[area], wall = doorZ(area);
    const minZ = r.z - r.depth / 2, maxZ = r.z + r.depth / 2;
    if (Math.abs(x - r.x) <= r.width / 2 - radius && z >= minZ + radius && z <= maxZ - radius) return true;
    if (Math.abs(x - r.x) <= DOOR_HALF - radius && z >= wall - radius - .01 && z <= wall + radius + .01) return true;
  }
  return false;
}
/** English shown on noun labels, where the kind id is not the plain word. */
const LABELS: Record<string, string> = { 'mixing-bowl': 'bowl', fishfood: 'fish food', can: 'watering can', board: 'cutting board', pencil: 'colored pencils', frontdoor: 'front door', cellar: 'cellar door', gate: 'gate', vine: 'vines' };
export const nounLabel = (kind: string): string => LABELS[kind] ?? kind;
/** Japanese for kinds that are not nouns of their own. */
export const LABELS_JA: Readonly<Record<string, string>> = { frontdoor: 'げんかんのドア', cellar: 'ちかしつの ドア' };
