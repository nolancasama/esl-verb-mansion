import { insideFloor, PHYSICS, type WorldObject } from '../data/world';
export interface Point { x: number; z: number }
export function distance(a: Point, b: Point): number { return Math.hypot(a.x - b.x, a.z - b.z); }
export function overlaps(x: number, z: number, radius: number, o: WorldObject): boolean {
  const dx = Math.max(Math.abs(x - o.x) - o.width / 2, 0);
  const dz = Math.max(Math.abs(z - o.z) - o.depth / 2, 0);
  return dx * dx + dz * dz < radius * radius - 1e-8;
}
export function surfaceAt(x: number, z: number, objects: readonly WorldObject[], ceiling = Infinity): number {
  let h = 0;
  for (const o of objects) if (o.capabilities.includes('climbable') && o.height <= ceiling + .01 && Math.abs(x - o.x) <= o.width / 2 && Math.abs(z - o.z) <= o.depth / 2) h = Math.max(h, o.height);
  return h;
}
export function clearAt(x: number, z: number, y: number, objects: readonly WorldObject[], ignore?: string, radius: number = PHYSICS.radius): boolean {
  return insideFloor(x, z, radius) && !objects.some(o => o.id !== ignore && o.solid !== false && !['dog', 'key', 'ball', 'rug', 'door'].includes(o.kind) && o.height > y + .08 && overlaps(x, z, radius, o));
}
/** A small A* grid supplies approach paths around furniture, entirely within the current area. */
export function approachPath(start: Point, goal: Point, y: number, objects: readonly WorldObject[], area: string, areaOf: (x: number, z: number) => string, ignore?: string): Point[] | null {
  const cell = .2;
  const key = (p: Point) => `${Math.round(p.x / cell)},${Math.round(p.z / cell)}`;
  const origin = { x: Math.round(start.x / cell) * cell, z: Math.round(start.z / cell) * cell };
  const open = [{ ...origin, cost: 0, score: distance(origin, goal), parent: '' }];
  const visited = new Map<string, (typeof open)[number]>();
  let last: (typeof open)[number] | undefined;
  while (open.length && visited.size < 5000) {
    open.sort((a, b) => a.score - b.score);
    const node = open.shift()!;
    const id = key(node);
    if (visited.has(id)) continue;
    visited.set(id, node);
    if (distance(node, goal) < .24) { last = node; break; }
    for (const [dx, dz] of [[cell, 0], [-cell, 0], [0, cell], [0, -cell]]) {
      const p = { x: node.x + dx, z: node.z + dz };
      if (visited.has(key(p)) || areaOf(p.x, p.z) !== area || !clearAt(p.x, p.z, y, objects, ignore)) continue;
      open.push({ ...p, cost: node.cost + cell, score: node.cost + cell + distance(p, goal), parent: id });
    }
  }
  if (!last || !clearAt(goal.x, goal.z, y, objects, ignore)) return null;
  const result = [goal];
  while (last.parent) { result.unshift({ x: last.x, z: last.z }); last = visited.get(last.parent)!; }
  return result;
}

/** Is the straight line from one point to another walkable (sampled every 10 cm)? */
export function clearLine(from: Point, to: Point, objects: readonly WorldObject[], ignore?: string, radius: number = PHYSICS.radius): boolean {
  const steps = Math.max(1, Math.ceil(distance(from, to) / .1));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!clearAt(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, 0, objects, ignore, radius)) return false;
  }
  return true;
}
/** Skip grid corners wherever the way is straight and clear (string pulling). */
export function smoothPath(start: Point, path: Point[], objects: readonly WorldObject[], ignore?: string): Point[] {
  const result: Point[] = [];
  let from = start, rest = [...path];
  while (rest.length) {
    let next = rest.length - 1;
    while (next > 0 && !clearLine(from, rest[next], objects, ignore)) next--;
    from = rest[next];
    result.push(from);
    rest = rest.slice(next + 1);
  }
  return result;
}
