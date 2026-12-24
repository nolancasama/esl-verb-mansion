/** Shared action definitions. Rooms contribute capabilities and discovery data, never action handlers. */
export interface ActionDefinition { capability?: string; duration: number; clip?: string; approach?: boolean }
export const ACTIONS: Readonly<Record<string, ActionDefinition>> = {
  talk: { capability: 'talkable', duration: 1.8, approach: true },
  join: { capability: 'group', duration: 2, approach: true },
  listen: { capability: 'listenable', duration: 1.8, approach: true },
  sit: { capability: 'sittable', duration: 1.6, approach: true },
  touch: { capability: 'pettable', duration: 1.8, approach: true },
  love: { capability: 'lovable', duration: 2, approach: true },
  like: { capability: 'likeable', duration: 1.8, approach: true },
  feed: { capability: 'feedable', duration: 2.7, approach: true },
  play: { capability: 'playmate', duration: 2.8, approach: true },
  come: { capability: 'follower', duration: 1.3 },
  stay: { capability: 'follower', duration: 1.1 },
  push: { capability: 'movable', duration: 1.8, approach: true },
  pull: { capability: 'movable', duration: 1.8, approach: true },
  climb: { capability: 'climbable', duration: 1.8, approach: true },
  get: { capability: 'collectible', duration: 1.6 },
  open: { capability: 'openable', duration: 1.7, approach: true },
  jump: { duration: 1.2 },
  lift: { capability: 'liftable', duration: 1.7, clip: 'lift', approach: true },
  kick: { duration: 1.3, approach: true }, hit: { duration: 1.3, clip: 'kick', approach: true },
  dance: { duration: 2 }, sing: { duration: 2 }, fly: { duration: 1.8 },
  run: { duration: 1.6 }, walk: { duration: 1.6 }, jog: { duration: 1.6 },
  look: { duration: 1.3 }, think: { duration: 1.8 }, wait: { duration: 1.3 },
  stand: { duration: 1 }, turn: { duration: 1.2 }, swim: { duration: 2 },
  hide: { duration: 1.7 }, crawl: { duration: 1.8 }, read: { duration: 1.8 }, study: { duration: 1.8 },
};

/** Verbs that mean the same deed here, so both words earn the same response. */
export const ALIASES: Readonly<Record<string, string>> = { speak: 'talk', see: 'look', count: 'look', check: 'look' };
/**
 * Body language for a known verb that has nothing suitable to act on. The remark supplies the joke.
 * `fun` marks harmless deeds that really happen; everything else counts as an impossible request.
 */
export const MIMES: Readonly<Record<string, { clip: string; fun?: boolean }>> = {
  talk: { clip: 'talk', fun: true }, touch: { clip: 'reach', fun: true }, like: { clip: 'like', fun: true }, love: { clip: 'like', fun: true },
  listen: { clip: 'listen', fun: true }, sit: { clip: 'sit-floor', fun: true }, enjoy: { clip: 'dance', fun: true }, practice: { clip: 'dance', fun: true },
  stop: { clip: 'stay', fun: true },
  go: { clip: 'walk', fun: true }, want: { clip: 'think', fun: true }, have: { clip: 'look', fun: true }, come: { clip: 'come' }, stay: { clip: 'stay' },
  eat: { clip: 'eat' }, drink: { clip: 'eat' }, write: { clip: 'write' }, draw: { clip: 'write' },
  wash: { clip: 'scrub' }, clean: { clip: 'scrub' }, cook: { clip: 'scrub' }, make: { clip: 'scrub' }, bake: { clip: 'scrub' }, water: { clip: 'reach' },
  throw: { clip: 'play' }, catch: { clip: 'reach' }, swing: { clip: 'fly' }, dig: { clip: 'dig' },
  ski: { clip: 'wobble' }, skateboard: { clip: 'wobble' }, slide: { clip: 'wobble' }, ride: { clip: 'wobble' },
  get: { clip: 'reach' }, grab: { clip: 'reach' }, hold: { clip: 'reach' }, open: { clip: 'reach' }, close: { clip: 'reach' },
  lift: { clip: 'lift' }, carry: { clip: 'lift' }, push: { clip: 'strain' }, pull: { clip: 'strain' },
  kick: { clip: 'kick' }, hit: { clip: 'kick' },
  show: { clip: 'show' }, serve: { clip: 'serve' }, invite: { clip: 'come' }, mix: { clip: 'stir' }, grow: { clip: 'think' },
  pick: { clip: 'reach' }, watch: { clip: 'look', fun: true }, 'turn on': { clip: 'press' }, 'turn off': { clip: 'press' },
};
