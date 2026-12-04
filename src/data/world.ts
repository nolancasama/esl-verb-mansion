export type Area = 'hallway' | 'sitting' | 'dog' | 'storage';
export interface WorldObject {
  id: string; kind: string; area: Area; x: number; z: number;
  width: number; depth: number; height: number; capabilities: readonly string[];
}
export const PHYSICS = {
  tick: 1 / 60, speed: 2.5, radius: .22, gravity: 9.8,
  jumpHeight: .95, dogSpeed: 3.6, followDistance: 1.2,
  boxSize: .9, boxStep: .6, platformHeight: 1.8,
  climbReach: 1.1, climbDistance: .6, handHeight: 1.6, handReach: .8,
  approachLimit: 4,
} as const;
export const ROOMS: Record<Area, { name: string; x: number; z: number; width: number; depth: number; color: number }> = {
  hallway: { name: 'ろうか', x: 8, z: -1.5, width: 23, depth: 3, color: 0xeee2be },
  sitting: { name: 'おしゃべりのへや', x: 0, z: -6.5, width: 7, depth: 7, color: 0xdce9d1 },
  dog: { name: 'いぬのへや', x: 8, z: -6.5, width: 7, depth: 7, color: 0xe8d7be },
  storage: { name: 'ものおき', x: 16, z: -6.5, width: 7, depth: 7, color: 0xd7e2ec },
};
const object = (id: string, kind: string, area: Area, x: number, z: number, width: number, depth: number, height: number, capabilities: string[]): WorldObject => ({ id, kind, area, x, z, width, depth, height, capabilities });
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
  object('box', 'box', 'storage', 14.4, -5.4, .9, .9, .9, ['movable', 'climbable', 'liftable']),
  object('platform', 'platform', 'storage', 17.2, -7.8, 1.8, 1.8, 1.8, ['climbable']),
  object('key', 'key', 'storage', 17, -7.35, .15, .3, 1.95, ['collectible']),
  object('locked-door', 'door', 'hallway', 18.5, -2.85, .8, .2, 1.5, ['openable']),
];
export const NORMAL: Record<Area, readonly string[]> = {
  hallway: [], sitting: ['talk', 'join', 'sit', 'listen'],
  dog: ['touch', 'love', 'like', 'feed', 'play', 'talk'], storage: ['push', 'pull', 'climb', 'jump'],
};
export const HIDDEN: Record<Area, readonly string[]> = {
  hallway: ['open'], sitting: ['play'], dog: ['come'], storage: ['get'],
};
export function areaAt(x: number, z: number): Area {
  if (z >= -3) return 'hallway';
  if (x < 3.5) return 'sitting';
  if (x < 11.5) return 'dog';
  return 'storage';
}
/** Door openings are the only overlap between each room and the hallway. */
export function insideFloor(x: number, z: number, radius = 0): boolean {
  if (x < -3.5 + radius || x > 19.5 - radius || z > -radius) return false;
  if (z >= -3 + radius) return true;
  for (const center of [0, 8, 16]) {
    if (Math.abs(x - center) <= 3.5 - radius && z >= -10 + radius && z <= -3 - radius) return true;
    if (Math.abs(x - center) <= .85 - radius && z >= -3 - radius && z <= -3 + radius) return true;
  }
  return false;
}
