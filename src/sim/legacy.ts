import { areaAt, type Area } from '../data/world';
import { routeBetween } from './navigation';
import { distance, type Point } from './collision';
import { passableFor } from './deeds';
import type { Mansion } from './simulation';

/**
 * Test support for the 2026-12-27 architectural redesign. `legacy` maps a point in an old 7 x 7 room's frame to the
 * new mansion (each room's furniture moved with it); `walkTo` walks the player there with real movement input along
 * the same doorway routes the companions use. Not used by the game itself.
 */
export const LEGACY_OFFSET: Readonly<Partial<Record<Area, [number, number]>>> = {
  study: [-1.5, 1], sitting: [-9.5, 9], dog: [-17.5, -6], storage: [-25.5, -13],
  greenhouse: [17, -25], kitchen: [-2, -21], aquarium: [2.5, -17], music: [-5.5, -10],
};
export function legacy(area: Area, x: number, z: number): [number, number] {
  const [dx, dz] = LEGACY_OFFSET[area] ?? [0, 0];
  return [+(x + dx).toFixed(3), +(z + dz).toFixed(3)];
}
/** A clear standing spot in each room (the old tests' starting spots, moved with their rooms). */
export const SPOTS: Readonly<Record<Area, [number, number]>> = {
  foyer: [0, 5.4], hall: [2.5, -1.5], gallery: [11.2, 4.5], service: [1, -12.4],
  sitting: [-9.5, 3.9], dog: [-9.5, -11.1], storage: [-11.1, -17.25], study: [-9.5, -4.1],
  greenhouse: [9, -23.1], kitchen: [-2, -19.1], aquarium: [10.5, -15.1], music: [10.5, -8.1],
};

/** Walk with the arrow-key vector toward each waypoint of the route, one fixed tick at a time. */
export function walkTo(sim: Mansion, to: Point | Area, observe?: (previous: ReturnType<Mansion['snapshot']>, current: ReturnType<Mansion['snapshot']>) => void, limit = 60): void {
  const goal = typeof to === 'string' ? { x: SPOTS[to][0], z: SPOTS[to][1] } : to;
  const state = sim.snapshot();
  const route = routeBetween(state.player, goal, passableFor(state.rooms), sim.objects());
  for (let t = 0; t < limit * 60 && route.length; t++) {
    const p = sim.snapshot().player, next = route[0], d = distance(p, next);
    if (d < .06) { route.shift(); continue; }
    sim.move((next.x - p.x) / d, (next.z - p.z) / d);
    const previous = observe ? sim.snapshot() : null;
    sim.step(1 / 60);
    if (observe && previous) observe(previous, sim.snapshot());
  }
  sim.move(0, 0);
  const end = sim.snapshot().player;
  if (distance(end, goal) > .15) throw new Error(`walkTo did not arrive: at ${end.x.toFixed(2)},${end.z.toFixed(2)} (${areaAt(end.x, end.z)}), goal ${goal.x},${goal.z}`);
}
