import { areaAt, doorPoints } from '../data/world';
import { distance, type Point } from './collision';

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

/** Through the doorways: just inside and outside each door on the way. */
export function routeBetween(from: Point, to: Point): Point[] {
  const a = areaAt(from.x, from.z), b = areaAt(to.x, to.z);
  if (a === b) return [{ x: to.x, z: to.z }];
  const points: Point[] = [];
  if (a !== 'hallway') { const door = doorPoints(a); points.push(door.inside, door.outside); }
  if (b !== 'hallway') { const door = doorPoints(b); points.push(door.outside, door.inside); }
  points.push({ x: to.x, z: to.z });
  return points;
}
