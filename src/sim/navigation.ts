import { CONNECTIONS, doorPoint, openingCentre, ROOMS, type Area, type ConnectionDef } from '../data/architecture';
import { areaAt, type WorldObject } from '../data/world';
import { approachPath, distance, smoothPath, type Point } from './collision';

/** Walk along points at a speed; returns true when the last point is reached. */
export function walk(entity: { x: number; z: number; facing: number }, points: Point[], speed: number, dt: number, keep = 0): boolean {
  let budget = speed * dt;
  let remaining = points.reduce((sum, p, i) => sum + distance(i ? points[i - 1] : entity, p), 0);
  while (points.length && budget > 1e-5 && remaining > keep) {
    const goal = points[0], d = distance(entity, goal), n = Math.min(d, budget, remaining - keep);
    if (d < .001) { points.shift(); continue; }
    const dx = (goal.x - entity.x) / d, dz = (goal.z - entity.z) / d;
    entity.x += dx * n; entity.z += dz * n; entity.facing = Math.atan2(dx, dz);
    budget -= n; remaining -= n;
    if (d <= n + .001) points.shift();
  }
  return !points.length || remaining <= keep + .001;
}

/** Which doorways may be used: unlocked ones, and for the monster never those into the safe room. */
export type Passable = (k: ConnectionDef) => boolean;
export const anyDoor: Passable = () => true;

/**
 * The doorways from one room to another (graph search over rooms, cost = walking distance between doorways), or null
 * when no route exists. The same graph serves the player's companions, the allies and the monster.
 */
export function doorwayRoute(from: Point, to: Point, passable: Passable = anyDoor): ConnectionDef[] | null {
  const a = areaAt(from.x, from.z), b = areaAt(to.x, to.z);
  if (a === b) return [];
  const best = new Map<Area, { cost: number; at: Point; via: ConnectionDef[] }>([[a, { cost: 0, at: from, via: [] }]]);
  const queue: Area[] = [a];
  while (queue.length) {
    queue.sort((p, q) => best.get(p)!.cost - best.get(q)!.cost);
    const room = queue.shift()!, here = best.get(room)!;
    if (room === b) return here.via;
    for (const k of CONNECTIONS) {
      if ((k.a !== room && k.b !== room) || !passable(k)) continue;
      const next = k.a === room ? k.b : k.a, door = openingCentre(k);
      const cost = here.cost + distance(here.at, door) + (next === b ? distance(door, to) : 0);
      const known = best.get(next);
      if (known && known.cost <= cost) continue;
      best.set(next, { cost, at: door, via: [...here.via, k] });
      if (!queue.includes(next)) queue.push(next);
    }
  }
  return null;
}

/**
 * A walkable route: just inside each doorway on both sides, then the destination. With `objects`, every leg inside a
 * room is routed around furniture (a straight line when clear). Without a route, it heads straight for `to`.
 */
export function routeBetween(from: Point, to: Point, passable: Passable = anyDoor, objects?: readonly WorldObject[], ignore?: string): Point[] {
  const doors = doorwayRoute(from, to, passable) ?? [];
  const stops: Point[] = [];
  let area = areaAt(from.x, from.z);
  for (const k of doors) {
    const next = k.a === area ? k.b : k.a;
    stops.push(doorPoint(k, area), doorPoint(k, next));
    area = next;
  }
  stops.push({ x: to.x, z: to.z });
  if (!objects) return stops;
  const result: Point[] = [];
  let start = from;
  for (const [i, stop] of stops.entries()) {
    const crossing = i % 2 === 1 && i < stops.length - 1;
    const sameRoom = areaAt(start.x, start.z) === areaAt(stop.x, stop.z);
    const leg = !crossing && sameRoom ? approachPath(start, stop, 0, objects, areaAt(stop.x, stop.z), areaAt, ignore) : null;
    result.push(...(leg ? smoothPath(start, leg, objects, ignore) : [stop]));
    start = stop;
  }
  return result;
}

/** Rooms that share an open doorway with `area` (used for "next door" warnings and hearing). */
export function neighbours(area: Area, passable: Passable = anyDoor): Area[] {
  return CONNECTIONS.filter(k => (k.a === area || k.b === area) && passable(k)).map(k => k.a === area ? k.b : k.a);
}
/** Centre of a room. */
export const centreOf = (area: Area): Point => ({ x: (ROOMS[area].x1 + ROOMS[area].x2) / 2, z: (ROOMS[area].z1 + ROOMS[area].z2) / 2 });
