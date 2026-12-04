import type { WorldObject } from '../data/world';
import { PHYSICS } from '../data/world';
import { distance, type Point } from './collision';
import type { ActionDefinition } from './actions';
export type TargetResult = { kind: 'target'; target?: WorldObject } | { kind: 'clarify'; targets: WorldObject[] };
/** Explicit noun/selection wins; implicit targets must supply the requested capability. */
export function targetFor(def: ActionDefinition, objects: WorldObject[], player: Point, noun?: string, selected?: string | null): TargetResult {
  const explicit = noun ? objects.filter(o => o.kind === noun) : selected ? objects.filter(o => o.id === selected) : [];
  let candidates = noun || selected ? explicit : def.capability ? objects.filter(o => o.capabilities.includes(def.capability!)) : [];
  candidates = candidates.sort((a, b) => distance(player, a) - distance(player, b));
  if (!noun && !selected && def.capability === 'climbable') {
    const feet = 'y' in player ? Number(player.y) : 0;
    candidates = candidates.filter(o => o.height > feet + .05 && o.height <= feet + PHYSICS.climbReach);
  }
  if (candidates.length > 1 && candidates[0].kind !== candidates[1].kind && Math.abs(distance(player, candidates[0]) - distance(player, candidates[1])) < .15) return { kind: 'clarify', targets: candidates.slice(0, 2) };
  return { kind: 'target', target: candidates[0] };
}
