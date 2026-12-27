import { AREAS, CELLAR, FRONT_DOOR, ROOMS, roomAt, STAIRCASE, walkable, type Area } from './architecture';
export { AREAS, CELLAR, CONNECTIONS, FRONT_DOOR, ROOMS, STAIRCASE, type Area } from './architecture';
export interface WorldObject {
  id: string; kind: string; area: Area; x: number; z: number;
  width: number; depth: number; height: number; capabilities: readonly string[];
  /** Other noun ids that name this object ("fish" names the aquarium). */
  names?: readonly string[];
  /** Small things on furniture, and people or animals on the move, never block walking. */
  solid?: boolean;
  /** Direction a seat (or a cupboard's front) faces (radians, 0 = toward the camera, south). */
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

/** Rooms with verb collections (the circulation spaces have none). */
export const SIDE_ROOMS: readonly Area[] = AREAS.filter(area => !['foyer', 'hall', 'gallery', 'service'].includes(area));

const object = (id: string, kind: string, area: Area, x: number, z: number, width: number, depth: number, height: number, capabilities: string[], extra: Partial<WorldObject> = {}): WorldObject => ({ id, kind, area, x, z, width, depth, height, capabilities, ...extra });
export const OBJECTS: readonly WorldObject[] = [
  object('npc-a', 'person', 'sitting', -10.3, 2, .42, .42, 1.5, ['talkable', 'group', 'listenable']),
  object('npc-b', 'person', 'sitting', -8.7, 1.6, .42, .42, 1.5, ['talkable', 'group', 'listenable']),
  object('chair-a', 'chair', 'sitting', -11.5, 2.9, .65, .65, .48, ['sittable']),
  object('chair-b', 'chair', 'sitting', -7.5, 2.9, .65, .65, .48, ['sittable']),
  object('chair-c', 'chair', 'sitting', -7.6, .4, .65, .65, .48, ['sittable']),
  object('table', 'table', 'sitting', -9.5, .2, 1.2, .7, .7, []),
  object('plant', 'plant', 'sitting', -12.2, 0, .5, .5, .8, []),
  object('dog', 'dog', 'dog', -9.5, -12.2, .5, .8, .6, ['pettable', 'lovable', 'likeable', 'talkable', 'playmate', 'follower']),
  object('bowl', 'bowl', 'dog', -7.8, -13.5, .5, .5, .18, ['feedable']),
  object('food', 'food', 'dog', -7, -13.5, .5, .5, .65, ['food']),
  object('ball', 'ball', 'dog', -11.5, -13.5, .3, .3, .3, ['plaything']),
  object('rug', 'rug', 'dog', -9.7, -14.6, 2, 1, .02, []),
  object('safe', 'safe', 'dog', -12, -15.55, .7, .6, .8, [], { names: ['box', 'lock', 'number'] }),
  object('box', 'box', 'storage', -11.1, -18.4, .9, .9, .9, ['movable', 'climbable', 'liftable']),
  object('platform', 'platform', 'storage', -8.3, -20.8, 1.8, 1.8, 1.8, ['climbable']),
  object('key', 'key', 'storage', -8.5, -20.35, .15, .3, 1.95, ['collectible']),
  object('locked-door', 'door', 'gallery', 12.88, 4.5, .2, .8, 1.5, ['openable', 'hideable'], { facing: -Math.PI / 2, names: ['closet'] }),
  // Investigation puzzles: a stopped clock, the front door with a sign, and notes and locks around the house.
  object('clock', 'clock', 'hall', -5.25, -2.5, .4, .6, 2, [], { facing: Math.PI / 2 }),
  object('front-door', 'frontdoor', 'foyer', 0, 7.94, FRONT_DOOR.width, .12, 2.1, [], { names: ['door'] }),
  object('door-sign', 'note', 'foyer', FRONT_DOOR.x + .32, 7.86, .3, .02, 1.5, [], { solid: false }),
  object('closet-note', 'note', 'gallery', 12.9, 4.5, .2, .04, .98, [], { solid: false }),
  // Study: a desk with a chair, a notebook, colored pencils, a workbook, and a bookshelf.
  object('desk', 'desk', 'study', -10.4, -8.45, 1.9, .7, .76, ['hideable']),
  object('chair-study', 'chair', 'study', -10.4, -7.75, .55, .55, .48, ['sittable'], { facing: Math.PI }),
  object('notebook', 'notebook', 'study', -10.55, -8.3, .34, .26, .79, [], { solid: false, names: ['note'] }),
  object('study-note', 'note', 'study', -11, -8.9, .3, .04, 1.42, [], { solid: false }),
  object('pencil', 'pencil', 'study', -9.7, -8.5, .16, .16, .95, [], { solid: false, names: ['picture'] }),
  object('textbook', 'textbook', 'study', -11.1, -8.45, .36, .28, .84, [], { solid: false }),
  object('drawing', 'picture', 'study', -10.12, -8.28, .3, .22, .79, [], { solid: false }),
  object('bookshelf', 'bookshelf', 'study', -7.8, -8.72, 1.8, .5, 1.7, [], { names: ['book'] }),
  object('study-rug', 'rug', 'study', -9.7, -5.6, 2.4, 1.6, .02, []),
  object('armchair', 'chair', 'study', -12.2, -5.4, .7, .7, .48, ['sittable'], { facing: Math.PI / 2 }),
  // Aquarium: a tank against the east wall, a viewing bench, and a cabinet with fish food, a net and a sponge.
  object('aquarium', 'aquarium', 'aquarium', 13.45, -13.8, .9, 2.6, 1.45, [], { names: ['fish', 'water', 'fishfood', 'net', 'sponge', 'number', 'cup'] }), // "glass" is the cup noun
  object('bench', 'bench', 'aquarium', 11.1, -13.8, .5, 1.3, .42, ['sittable'], { facing: Math.PI / 2 }),
  object('cabinet', 'cabinet', 'aquarium', 13.45, -11.9, .7, .7, .7, [], { names: ['cupboard'] }),
  object('fishfood', 'fishfood', 'aquarium', 13.35, -12, .14, .14, .86, [], { solid: false }),
  object('net', 'net', 'aquarium', 13.65, -11.75, .3, .2, .78, [], { solid: false }),
  object('sponge', 'sponge', 'aquarium', 13.25, -11.7, .18, .12, .76, [], { solid: false }),
  // Greenhouse: a tomato plant, a carrot bed, a potting table with three empty pots, a watering can and a basket.
  object('tomato', 'tomato', 'greenhouse', 6.4, -23.1, .9, .9, 1.3, [], { names: ['plant', 'vegetable'] }),
  object('carrot', 'carrot', 'greenhouse', 6.4, -20.5, 1, 1.3, .35, [], { names: ['plant', 'vegetable'] }),
  object('pots', 'pot', 'greenhouse', 12.6, -22, .8, 2.2, .95, [], { names: ['seed', 'plant', 'table'] }),
  object('can', 'can', 'greenhouse', 7.9, -18.9, .35, .25, .35, []),
  object('scissors', 'scissors', 'greenhouse', 12.6, -20.55, .2, .15, .8, [], { solid: false }),
  object('basket', 'basket', 'greenhouse', 7.8, -21.8, .5, .4, .35, [], { names: ['vegetable'] }),
  // Music room: a radio, a piano with a stool, a guitar on a stand, a drum, and open floor for dancing.
  object('radio', 'radio', 'music', 7.6, -9, .7, .45, .95, [], { names: ['music'] }),
  object('piano', 'piano', 'music', 13.25, -8.3, .7, 1.8, 1.05, []),
  object('stool', 'stool', 'music', 12.45, -8.3, .4, .4, .45, ['sittable'], { facing: Math.PI / 2 }),
  object('guitar', 'guitar', 'music', 7.5, -5.7, .4, .4, 1.0, []),
  object('drum', 'drum', 'music', 13.2, -5.2, .8, .8, .7, []),
  object('chest', 'chest', 'music', 13.5, -6.5, .5, .8, .5, [], { names: ['box', 'lock', 'number'] }),
  object('chest-note', 'note', 'music', 13.5, -6.5, .28, .22, .5, [], { solid: false }),
  // Kitchen: a counter along the west wall, a dining table with a plate, a cup and two chairs.
  object('fridge', 'fridge', 'kitchen', -5.05, -20.5, .8, .8, 1.8, []),
  object('sink', 'sink', 'kitchen', -5.05, -19.45, .85, 1.2, .9, [], { names: ['water'] }),
  object('board', 'board', 'kitchen', -5.05, -18.2, .85, 1.2, .92, [], { names: ['vegetable', 'tomato', 'carrot'] }),
  object('mixing-bowl', 'mixing-bowl', 'kitchen', -5.05, -17, .85, 1.1, 1.0, [], { names: ['bowl'] }),
  object('stove', 'stove', 'kitchen', -5.05, -15.75, .85, 1.3, .9, []),
  object('kitchen-table', 'table', 'kitchen', -.7, -17.4, 1.6, 1, .75, []),
  object('plate', 'plate', 'kitchen', -.25, -17.4, .3, .3, .8, [], { solid: false, names: ['meal', 'food', 'soup'] }),
  object('cup', 'cup', 'kitchen', -.1, -17.75, .14, .14, .88, [], { solid: false, names: ['water'] }),
  object('bread', 'bread', 'kitchen', -1.15, -17.4, .4, .3, .85, [], { solid: false }),
  object('chair-kitchen', 'chair', 'kitchen', .45, -17.4, .55, .55, .48, ['sittable'], { facing: -Math.PI / 2 }),
  object('chair-kitchen-2', 'chair', 'kitchen', -1.85, -17.4, .55, .55, .48, ['sittable'], { facing: Math.PI / 2 }),
  // Survival horror, phase 1 (see SPEC.md "Cursed inhabitants"). Hiding places carry 'hideable'; src/data/hiding.ts says how.
  object('coat-closet', 'closet', 'foyer', -3.2, 5.2, .6, 1, 2, ['hideable'], { facing: Math.PI / 2, names: ['wardrobe', 'cupboard'] }),
  object('cellar-door', 'cellar', 'service', CELLAR.x, -13.94, CELLAR.width, .12, 2, [], { names: ['door', 'basement'] }),
  object('stair-gate', 'gate', 'hall', 0, -3.4, 3.4, .15, 2, [], { names: ['door', 'stairs', 'lock'] }),
  object('vines', 'vine', 'hall', 0, -3.25, 3.4, .3, 1.9, [], { solid: false, names: ['plant', 'leaf'] }),
  object('curtain', 'curtain', 'sitting', -6.75, -.8, 1.3, .2, 1.8, ['hideable'], { names: ['window'] }),
  object('cupboard', 'cupboard', 'dog', -6.9, -15.62, 1, .62, 1.7, ['hideable'], { names: ['closet'] }),
  object('dog-shelf', 'shelf', 'dog', -7.95, -15.75, .9, .4, .75, []),
  object('diary', 'diary', 'dog', -7.95, -15.72, .3, .22, .78, [], { solid: false, names: ['book', 'note'] }),
  object('storage-chest', 'chest', 'storage', -12.25, -22.6, 1.1, .62, .62, ['hideable'], { names: ['box'] }),
  object('bush', 'bush', 'greenhouse', 12, -24.25, 1.4, .9, 1.4, ['hideable'], { names: ['plant', 'leaf'] }),
  object('corn', 'corn', 'greenhouse', 6.3, -24.3, .8, .7, 1.7, [], { names: ['plant', 'vegetable'] }),
  object('scarecrow', 'scarecrow', 'greenhouse', 9.6, -19.7, .6, .45, 1.75, ['talkable'], { names: ['person', 'man'] }),
  // Flowers bloom in the three pots on the potting table (pot index 0, 1, 2 from the far end); see POT_COLORS.
  object('flower-0', 'flower', 'greenhouse', 12.6, -22.7, .3, .3, 1.25, [], { solid: false, color: 'red' }),
  object('flower-1', 'flower', 'greenhouse', 12.6, -22, .3, .3, 1.25, [], { solid: false, color: 'blue' }),
  object('flower-2', 'flower', 'greenhouse', 12.6, -21.3, .3, .3, 1.25, [], { solid: false, color: 'yellow' }),
  object('pantry', 'pantry', 'kitchen', 1.1, -22.4, .7, 1.1, 1.95, ['hideable'], { names: ['cupboard', 'closet'] }),
  object('ghost', 'ghost', 'kitchen', -3.2, -19.4, .5, .5, 1.6, ['talkable'], { solid: false, names: ['person', 'woman'] }),
  object('locker', 'locker', 'aquarium', 5.85, -16.5, .6, .7, 1.9, ['hideable'], { names: ['cabinet', 'cupboard'] }),
  object('music-closet', 'closet', 'music', 12.1, -9.65, 1.1, .5, 1.95, ['hideable'], { names: ['wardrobe', 'cupboard'] }),
  object('safe-letter', 'letter', 'dog', -12, -15.5, .26, .18, .42, [], { solid: false, names: ['note'] }),
  // The architecture's solid furnishings (redesign 2026-12-27): columns, the staircase, fireplaces, sofas and shelves.
  object('stairs', 'stairs', 'hall', STAIRCASE.x, (STAIRCASE.bottom + STAIRCASE.top) / 2, STAIRCASE.width + .2, STAIRCASE.bottom - STAIRCASE.top, STAIRCASE.rise, []),
  ...[-4.1, 4.1].flatMap(x => [-.8, -7.6].map(z => object(`hall-column-${x < 0 ? 'w' : 'e'}${z < -2 ? 'n' : 's'}`, 'column', 'hall', x, z, .45, .45, 4, []))),
  object('hall-cabinet', 'cabinet', 'hall', -5.05, -9.2, .7, 1.2, 2.2, ['hideable'], { facing: Math.PI / 2, names: ['cupboard', 'closet'] }),
  object('hall-rug', 'rug', 'hall', 0, -.9, 3.4, 3.6, .02, []),
  object('foyer-column-w', 'column', 'foyer', -2.05, 2.5, .45, .45, 5.5, []),
  object('foyer-column-e', 'column', 'foyer', 2.05, 2.5, .45, .45, 5.5, []),
  object('foyer-rug', 'rug', 'foyer', 0, 5, 2.4, 3, .02, []),
  object('fireplace', 'fireplace', 'sitting', -12.75, 4.5, .5, 1.8, 1.3, []),
  object('sofa', 'sofa', 'sitting', -9.6, 5.4, 2.1, .85, .8, ['sittable'], { facing: Math.PI }),
  object('sitting-rug', 'rug', 'sitting', -9.6, 3.6, 3.4, 2.2, .02, []),
  object('study-shelf', 'shelf', 'study', -12.78, -2.7, .44, 1.9, 2.5, [], { names: ['book'] }),
  object('globe', 'globe', 'study', -6.4, -2.1, .55, .55, 1.15, []),
  object('dog-bed', 'dogbed', 'dog', -12.25, -10.6, 1, .8, .2, [], { solid: false }),
  object('crate', 'crate', 'storage', -10.5, -22.55, .8, .8, .8, []),
  object('storage-rack', 'rack', 'storage', -12.8, -20.2, .4, 1.6, 2, []),
  object('oven', 'oven', 'kitchen', 5.0, -21.6, .9, 1.6, 1.05, []),
  object('dresser', 'shelf', 'kitchen', -2.4, -22.75, 1.8, .45, 2, [], { names: ['plate'] }),
  object('specimen-case', 'shelf', 'aquarium', 5.78, -14.5, .5, 1.2, 1.9, []),
  object('music-sofa', 'sofa', 'music', 13.4, -1.2, .85, 2.2, .8, ['sittable'], { facing: -Math.PI / 2 }),
  object('music-rug', 'rug', 'music', 9.6, -3, 4.2, 3, .02, []),
  object('statue', 'statue', 'gallery', 5.05, 2.75, .6, .6, 1.9, []),
  object('gallery-bench', 'bench', 'gallery', 8.8, 5.4, 1.4, .5, .42, ['sittable'], { facing: Math.PI }),
  object('gallery-alcove', 'alcove', 'gallery', 7.4, 2.32, 1.1, .6, 2.1, ['hideable'], { names: ['curtain', 'wall'] }),
  object('service-cupboard', 'cupboard', 'service', -.6, -13.66, 1, .6, 1.8, ['hideable'], { names: ['closet'] }),
  // Locked shortcuts: present (and blocking) until opened. The bolt is drawn from the storage side; the thicket goes
  // when the gardener is restored.
  object('bolt-door', 'bolted', 'storage', -5.62, -22, .12, 1.1, 2.1, [], { names: ['door'] }),
  object('bolt-door-back', 'bolted', 'kitchen', -5.38, -22, .12, 1.1, 2.1, [], { names: ['door'] }),
  object('thicket', 'thicket', 'greenhouse', 10.5, -17.12, 1.2, .14, 2.1, [], { names: ['door', 'plant', 'vine'] }),
  object('thicket-back', 'thicket', 'aquarium', 10.5, -16.88, 1.2, .14, 2.1, [], { names: ['door', 'plant', 'vine'] }),
];

export const NORMAL: Record<Area, readonly string[]> = {
  foyer: [], hall: [], gallery: [], service: [],
  sitting: ['talk', 'join', 'sit', 'listen'],
  dog: ['touch', 'love', 'like', 'feed', 'play', 'talk'], storage: ['push', 'pull', 'climb', 'jump'],
  study: ['write', 'draw', 'study', 'read'],
  aquarium: ['look', 'watch', 'feed', 'clean'],
  greenhouse: ['water', 'grow', 'cut', 'pick'],
  music: ['turn on', 'listen', 'sing', 'dance', 'play'],
  kitchen: ['cook', 'eat', 'drink', 'wash', 'cut', 'mix'],
};
/** The old hallway's hidden "open" now lives with the things it opens: the sock closet (gallery) and the stair gate (hall). */
export const HIDDEN: Record<Area, readonly string[]> = {
  foyer: [], hall: ['open'], gallery: ['open'], service: [],
  sitting: ['play'], dog: ['come'], storage: ['get'],
  study: ['show'], aquarium: ['catch'], greenhouse: ['carry'], music: ['invite'], kitchen: ['serve'],
};
/** The room a point is in. Points inside a wall or an opening belong to the nearest room. */
export function areaAt(x: number, z: number): Area {
  const inside = roomAt(x, z);
  if (inside) return inside;
  let best: Area = 'hall', gap = Infinity;
  for (const id of AREAS) {
    const r = ROOMS[id], dx = Math.max(r.x1 - x, 0, x - r.x2), dz = Math.max(r.z1 - z, 0, z - r.z2), d = Math.hypot(dx, dz);
    if (d < gap) { gap = d; best = id; }
  }
  return best;
}
/** Walkable floor: inside a room or through an opening. Locked openings are closed by solid objects in them. */
export function insideFloor(x: number, z: number, radius = 0): boolean { return walkable(x, z, radius); }
/** English shown on noun labels, where the kind id is not the plain word. */
const LABELS: Record<string, string> = { 'mixing-bowl': 'bowl', fishfood: 'fish food', can: 'watering can', board: 'cutting board', pencil: 'colored pencils', frontdoor: 'front door', cellar: 'cellar door', gate: 'gate', vine: 'vines', bolted: 'door', thicket: 'vines', dogbed: 'dog bed', rack: 'rack' };
export const nounLabel = (kind: string): string => LABELS[kind] ?? kind;
/** Japanese for kinds that are not nouns of their own. */
export const LABELS_JA: Readonly<Record<string, string>> = { frontdoor: 'げんかんのドア', cellar: 'ちかしつの ドア', bolted: 'ドア', thicket: 'つる', dogbed: '犬の ベッド', rack: 'ものおき だな' };
