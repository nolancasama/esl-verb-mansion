import { describe, expect, it } from 'vitest';
import { VERBS } from '../language/vocab';
import { HIDDEN, insideFloor, NORMAL, OBJECTS, PHYSICS, ROOMS, type Area } from '../data/world';
import { clearAt, distance } from './collision';
import { GENERIC_LINES, TEXT } from '../data/remarks';
import { Mansion, type Snapshot } from './simulation';

const tick = PHYSICS.tick;
const areas: Area[] = ['hallway', 'sitting', 'dog', 'storage'];
const starts: Record<Area, [number, number]> = {
  hallway: [18.5, -1.4], sitting: [0, -5.1], dog: [8, -5.1], storage: [14.4, -4.25],
  study: [-8, -5.1], greenhouse: [-8, 1.9], kitchen: [0, 1.9], aquarium: [8, 1.9], music: [16, 1.9],
};
const place = (sim: Mansion, area: Area) => sim.place(area, ...starts[area]);
function command(sim: Mansion, text: string): Snapshot {
  expect(sim.snapshot().timeline, `precondition: idle before ${text}`).toBeNull();
  sim.submit(text);
  sim.step(8);
  const state = sim.snapshot();
  expect(state.timeline, `${text} must finish within eight seconds`).toBeNull();
  expect(state.player.action, `${text} leaves no running action`).toBeNull();
  return state;
}
type Observe = (previous: Snapshot, current: Snapshot) => void;
function advance(sim: Mansion, seconds: number, observe?: Observe) {
  for (let i = 0; i < Math.ceil(seconds / tick); i++) {
    const previous = sim.snapshot();
    sim.step(tick);
    observe?.(previous, sim.snapshot());
  }
}
function walkAxis(sim: Mansion, axis: 'x' | 'z', target: number, observe?: Observe) {
  const from = sim.snapshot().player[axis];
  const direction = Math.sign(target - from);
  if (!direction) return;
  sim.move(axis === 'x' ? direction : 0, axis === 'z' ? direction : 0);
  for (let i = 0; i < 1200 && direction * (sim.snapshot().player[axis] - target) < -.015; i++) advance(sim, tick, observe);
  sim.move(0, 0);
  expect(Math.abs(sim.snapshot().player[axis] - target), `player can walk to ${axis}=${target}; state=${JSON.stringify(sim.snapshot())}`).toBeLessThan(.065);
}
function enter(sim: Mansion, area: Exclude<Area, 'hallway'>, observe?: Observe) {
  walkAxis(sim, 'x', ROOMS[area].x, observe);
  walkAxis(sim, 'z', ROOMS[area].side === 'south' ? 1.9 : -5.1, observe);
  expect(sim.snapshot().area).toBe(area);
}
function leave(sim: Mansion, center: number, observe?: Observe) {
  walkAxis(sim, 'z', sim.snapshot().player.z > 0 ? 1.1 : -4.1, observe);
  walkAxis(sim, 'x', center, observe);
  walkAxis(sim, 'z', -1.4, observe);
  expect(sim.snapshot().area).toBe('hallway');
}
function boxAction(sim: Mansion, axis: 'x' | 'z', direction: 1 | -1, verb: 'push' | 'pull' = 'push') {
  const box = sim.snapshot().box;
  const offset = (PHYSICS.boxSize / 2 + .28) * direction * (verb === 'pull' ? 1 : -1);
  sim.place('storage', box.x + (axis === 'x' ? offset : 0), box.z + (axis === 'z' ? offset : 0));
  return command(sim, `${verb} box`);
}
function closeBox(sim: Mansion) {
  for (let i = 0; i < 4; i++) boxAction(sim, 'x', 1);
  for (let i = 0; i < 2; i++) boxAction(sim, 'z', -1);
  const box = sim.snapshot().box;
  expect(box.x).toBeCloseTo(16.8, 5);
  expect(box.z).toBeLessThan(-6.4);
  sim.place('storage', box.x, box.z + .73);
  const top = command(sim, 'climb box');
  expect(top.player.y).toBeCloseTo(PHYSICS.boxSize, 5);
  return top;
}
function assertSafe(sim: Mansion, label: string) {
  const state = sim.snapshot();
  expect([state.player.x, state.player.y, state.player.z].every(Number.isFinite), label).toBe(true);
  expect(insideFloor(state.player.x, state.player.z, PHYSICS.radius), label).toBe(true);
  expect(state.player.y, label).toBeGreaterThanOrEqual(0);
  // A seated pose intentionally occupies its chair; standing must restore ordinary collision clearance.
  if (state.player.clip === 'sit') command(sim, 'stand');
  if (state.player.hidden) {
    expect(state.inspect?.mode).toBe('hide');
    sim.endInspect();
  }
  const standing = sim.snapshot().player;
  expect(clearAt(standing.x, standing.z, standing.y, sim.objects()), label).toBe(true);
}

describe('headless fixed-step world and discovery pipeline', () => {
  it('uses the same fixed 60 Hz movement for chunked and individual steps', () => {
    const a = new Mansion(), b = new Mansion();
    expect(a.snapshot().player).toMatchObject({ x: -4, z: -1.8, facing: 0 });
    a.move(1, 0); b.move(1, 0);
    a.step(1);
    for (let i = 0; i < 60; i++) b.step(tick);
    expect(a.snapshot()).toEqual(b.snapshot());
    expect(a.snapshot().player.x).toBeCloseTo(-4 + PHYSICS.speed, 6);
    expect(a.drainEvents()).toContainEqual({ type: 'effect', effect: 'seal', target: 'front-door' });
    expect(Object.values(NORMAL).flat()).toHaveLength(37);
  });

  it.each(NORMAL.sitting)('discovers sitting-room %s through submitted text', verb => {
    const sim = new Mansion(); place(sim, 'sitting');
    const state = command(sim, verb === 'sit' ? 'sit chair' : `${verb} person`);
    expect(state.discoveries.sitting).toEqual([verb]);
    expect(state.counters.sitting).toEqual({ found: 1, total: 4 });
    expect(state.lastResponseKind).toBe('normal');
    expect(sim.drainEvents()).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'discovery', area: 'sitting', verb })]));
    assertSafe(sim, verb);
  });

  it.each(NORMAL.dog)('discovers dog-room %s through submitted text', verb => {
    const sim = new Mansion(); place(sim, 'dog');
    const state = command(sim, `${verb} dog`);
    expect(state.discoveries.dog).toEqual([verb]);
    expect(state.counters.dog).toEqual({ found: 1, total: 6 });
    expect(state.lastResponseKind).toBe('normal');
    assertSafe(sim, verb);
  });

  it.each(NORMAL.storage)('discovers storage-room %s through submitted text', verb => {
    const sim = new Mansion(); place(sim, 'storage');
    const state = command(sim, `${verb}${verb === 'jump' ? '' : ' box'}`);
    expect(state.discoveries.storage).toEqual([verb]);
    expect(state.counters.storage).toEqual({ found: 1, total: 4 });
    expect(state.lastResponseKind).toBe('normal');
    assertSafe(sim, verb);
  });

  it('counts a verb once in each room, animates repeats and emits no second discovery', () => {
    const sim = new Mansion(); place(sim, 'sitting');
    command(sim, 'talk person'); sim.drainEvents();
    const repeat = command(sim, 'talk person');
    expect(repeat.counters.sitting.found).toBe(1);
    expect(repeat.lastResponseKind).toBe('repeat');
    expect(sim.drainEvents().filter(event => event.type === 'discovery')).toEqual([]);
    place(sim, 'dog'); command(sim, 'talk dog');
    expect(sim.snapshot().discoveries.sitting).toEqual(['talk']);
    expect(sim.snapshot().discoveries.dog).toEqual(['talk']);
    expect(sim.snapshot().counters.dog.found).toBe(1);
  });

  it('does not discover sitting-room play until the dog is present', () => {
    const sim = new Mansion(); place(sim, 'sitting');
    const state = command(sim, 'play');
    expect(state.hidden.sitting).toEqual([]);
    expect(state.counters.sitting.found).toBe(0);
    expect(state.lastResponseKind).toBe('refused');
  });

  it('repeats a seated action and immediately stands to walk without trapping the player', () => {
    const sim = new Mansion(); place(sim, 'sitting');
    command(sim, 'sit chair');
    const repeated = command(sim, 'sit chair');
    expect(repeated.lastResponseKind).toBe('repeat');
    expect(repeated.counters.sitting.found).toBe(1);
    expect(repeated.player.clip).toBe('sit');
    sim.move(0, 1); sim.step(.6); sim.move(0, 0);
    expect(sim.snapshot().player.clip).not.toBe('sit');
    assertSafe(sim, 'walking after a repeated sit');
  });

  it('exposes the thrown ball trajectory used by the fetching dog and renderer', () => {
    const sim = new Mansion(); place(sim, 'dog');
    sim.submit('play dog');
    for (let i = 0; i < 300 && sim.snapshot().timeline?.phase === 'approach'; i++) sim.step(tick);
    sim.step(1.3);
    const ball = sim.snapshot().props.ball;
    expect(ball.y).toBeGreaterThan(.15);
    expect([ball.x, ball.y, ball.z].every(Number.isFinite)).toBe(true);
    expect(sim.snapshot().dog.clip).toMatch(/fetch|wag/);
    sim.step(6);
    expect(sim.snapshot().discoveries.dog).toContain('play');
    expect(sim.snapshot().timeline).toBeNull();
  });

  it('exposes detached JSON snapshots and action phase/progress without granting discoveries', () => {
    const sim = new Mansion(); place(sim, 'storage');
    sim.submit('push box');
    for (let i = 0; i < 180 && sim.snapshot().timeline?.phase === 'approach'; i++) sim.step(tick);
    sim.step(.7);
    const state = sim.snapshot();
    expect(state.timeline).toMatchObject({ verb: 'push', phase: 'contact', target: 'box' });
    expect(state.timeline!.progress).toBeGreaterThan(.3);
    expect(state.timeline!.progress).toBeLessThan(.8);
    state.box.x = 999; state.discoveries.storage.push('get');
    expect(sim.snapshot().box.x).not.toBe(999);
    expect(sim.snapshot().discoveries.storage).not.toContain('get');
  });
});

describe('dog follows continuous paths and stays out of the way', () => {
  it('walks through every door in both directions without a speed jump or trapping the player', () => {
    const sim = new Mansion(); place(sim, 'dog'); command(sim, 'come dog');
    const visited = new Set<Area>(['dog']);
    const observe: Observe = (previous, current) => {
      expect(distance(previous.dog, current.dog), 'dog movement is bounded on every 60 Hz step').toBeLessThanOrEqual(PHYSICS.dogSpeed * tick + 1e-7);
      visited.add(current.dog.area);
    };
    leave(sim, 8, observe);
    expect(sim.snapshot().dog.area).toBe('hallway');
    for (const area of ['sitting', 'storage', 'dog'] as const) {
      enter(sim, area, observe);
      advance(sim, 2, observe);
      expect(sim.snapshot().dog.area).toBe(area);
      leave(sim, { sitting: 0, storage: 16, dog: 8 }[area], observe);
      expect(sim.snapshot().dog.area).toBe('hallway');
    }
    expect([...visited].sort()).toEqual([...areas].sort());
    expect(sim.snapshot().dog.following).toBe(true);
    assertSafe(sim, 'all doorway routes stay clear');
  });

  it('stay waits in place, come resumes, and a dog left behind stays in its room', () => {
    const sim = new Mansion(); place(sim, 'dog');
    command(sim, 'come dog'); command(sim, 'stay dog');
    const waiting = sim.snapshot().dog;
    leave(sim, 8); sim.step(12);
    expect(sim.snapshot().dog).toMatchObject({ x: waiting.x, z: waiting.z, area: 'dog', following: false, mode: 'stay' });
    enter(sim, 'dog'); command(sim, 'come dog'); leave(sim, 8);
    expect(sim.snapshot().dog.following).toBe(true);
    expect(sim.snapshot().dog.area).toBe('hallway');
    const idleDog = new Mansion(); place(idleDog, 'dog'); leave(idleDog, 8); idleDog.step(30);
    expect(idleDog.snapshot().dog.area).toBe('dog');
    expect(idleDog.snapshot().dog.following).toBe(false);
  });

  it('lets the player walk directly into and past a waiting dog in a doorway', () => {
    const sim = new Mansion(); place(sim, 'dog'); command(sim, 'come dog');
    walkAxis(sim, 'z', -1.6);
    expect(sim.snapshot().dog.area).toBe('hallway');
    command(sim, 'stay dog');
    const dog = sim.snapshot().dog;
    sim.place('hallway', dog.x, dog.z + .6);
    walkAxis(sim, 'z', -4.5);
    expect(sim.snapshot().area).toBe('dog');
    assertSafe(sim, 'passing a dog in the doorway');
  });
});

describe('movable box and real height puzzle', () => {
  it('pushes and pulls by 0.6 m, allows partial wall moves, and strains without counting a blocked move', () => {
    const sim = new Mansion();
    const initial = sim.snapshot().box.x;
    boxAction(sim, 'x', -1);
    expect(sim.snapshot().box.x).toBeCloseTo(initial - PHYSICS.boxStep, 6);
    boxAction(sim, 'x', -1);
    const beforePartial = sim.snapshot().box.x;
    boxAction(sim, 'x', -1);
    const afterPartial = sim.snapshot().box.x;
    expect(beforePartial - afterPartial).toBeGreaterThan(0);
    expect(beforePartial - afterPartial).toBeLessThan(PHYSICS.boxStep);
    const count = sim.snapshot().counters.storage.found;
    const box = sim.snapshot().box;
    sim.place('storage', box.x + .73, box.z);
    sim.submit('push box'); sim.step(.5);
    expect(sim.snapshot().player.clip).toBe('strain');
    sim.step(7.5);
    expect(sim.snapshot().box).toEqual(box);
    expect(sim.snapshot().lastResponseKind).toBe('refused');
    expect(sim.snapshot().counters.storage.found).toBe(count);
    const rescued = boxAction(sim, 'x', 1, 'pull');
    expect(rescued.box.x - box.x).toBeCloseTo(PHYSICS.boxStep, 6);
    assertSafe(sim, 'box wall rescue');
  });

  it('can rescue a box from a corner by pulling from its accessible faces', () => {
    const sim = new Mansion();
    for (let i = 0; i < 4; i++) boxAction(sim, 'x', -1);
    // The storage chest occupies the northwest corner. Use the two clear walls to the southwest.
    for (let i = 0; i < 4; i++) boxAction(sim, 'z', 1);
    const corner = sim.snapshot().box;
    expect(corner.x).toBeLessThan(13.01); expect(corner.z).toBeGreaterThan(-3.5);
    boxAction(sim, 'x', 1, 'pull');
    boxAction(sim, 'z', -1, 'pull');
    expect(sim.snapshot().box.x).toBeGreaterThan(corner.x + .5);
    expect(sim.snapshot().box.z).toBeLessThan(corner.z - .5);
    assertSafe(sim, 'two-face corner rescue');
  });

  it('keeps the box out of the doorway clear zone and preserves its position across rooms', () => {
    const sim = new Mansion();
    for (let i = 0; i < 3; i++) boxAction(sim, 'x', 1);
    for (let i = 0; i < 3; i++) boxAction(sim, 'z', 1);
    const box = sim.snapshot().box;
    expect(Math.abs(box.x - 16)).toBeLessThan(1.35);
    expect(box.z).toBeLessThanOrEqual(-4.65 + 1e-7);
    sim.place('storage', 16, -3.8); walkAxis(sim, 'z', -1.4);
    place(sim, 'sitting'); sim.step(2); place(sim, 'storage');
    expect(sim.snapshot().box).toEqual(box);
  });

  it('climbs onto the box, walks on it, and falls naturally after leaving its edge', () => {
    const sim = new Mansion(); place(sim, 'storage'); command(sim, 'climb box');
    expect(sim.snapshot().player).toMatchObject({ y: PHYSICS.boxSize, grounded: true });
    walkAxis(sim, 'x', 15.6); sim.step(1);
    expect(sim.snapshot().player).toMatchObject({ y: 0, grounded: true });
    assertSafe(sim, 'walking off the box');
  });

  it('a running physical jump can land on the box', () => {
    const sim = new Mansion(); sim.place('storage', 14.4, -4.25);
    sim.move(0, -1); sim.step(.08); sim.move(0, 0); sim.submit('jump');
    let landedOnBox = false;
    for (let i = 0; i < 180; i++) {
      sim.step(tick);
      const player = sim.snapshot().player;
      if (player.grounded && Math.abs(player.y - PHYSICS.boxSize) < .01) landedOnBox = true;
    }
    expect(landedOnBox).toBe(true);
  });

  it('refuses floor climbing/reaching and cannot jump onto the high platform', () => {
    const sim = new Mansion(); sim.place('storage', 17.2, -6.2);
    expect(command(sim, 'climb platform').lastResponseKind).toBe('refused');
    expect(sim.snapshot().discoveries.storage).not.toContain('climb');
    sim.submit('get key'); sim.step(.5);
    expect(sim.snapshot().player.clip).toBe('get-failed'); sim.step(7.5);
    expect(sim.snapshot().key.held).toBe(false);
    sim.move(0, -1); sim.step(.1); sim.move(0, 0); sim.submit('jump');
    let peak = 0;
    for (let i = 0; i < 480; i++) { sim.step(tick); peak = Math.max(peak, sim.snapshot().player.y); }
    expect(peak).toBeGreaterThan(.8);
    expect(peak).toBeLessThanOrEqual(PHYSICS.jumpHeight + .01);
    expect(sim.snapshot().player).toMatchObject({ y: 0, grounded: true });
    expect(sim.snapshot().key.held).toBe(false);
    assertSafe(sim, 'failed floor-to-platform jump');
  });

  it('a misplaced box does not bring the real key into hand reach', () => {
    const sim = new Mansion(); place(sim, 'storage'); command(sim, 'climb box');
    expect(command(sim, 'get key').lastResponseKind).toBe('refused');
    expect(sim.snapshot().key.held).toBe(false);
    expect(sim.snapshot().hidden.storage).toEqual([]);
  });

  it('collects the key by climbing box then platform and opens the locked door only with it', () => {
    const sim = new Mansion(); place(sim, 'hallway');
    expect(command(sim, 'open door').lastResponseKind).toBe('refused');
    expect(sim.snapshot().lockedDoorOpen).toBe(false);
    closeBox(sim);
    command(sim, 'climb platform');
    expect(sim.snapshot().player.y).toBeCloseTo(PHYSICS.platformHeight, 5);
    const before = sim.snapshot().counters.storage;
    command(sim, 'get key');
    expect(sim.snapshot().key.held).toBe(true);
    expect(sim.snapshot().hidden.storage).toEqual(['get']);
    expect(sim.snapshot().counters.storage).toEqual(before);
    place(sim, 'hallway'); command(sim, 'open door');
    expect(sim.snapshot().lockedDoorOpen).toBe(true);
    expect(sim.snapshot().hidden.hallway).toEqual(['open']);
    expect(sim.snapshot().counters.hallway).toEqual({ found: 0, total: 0 });
  });

  it('also collects the key from the top edge of a close box without climbing the platform', () => {
    const sim = new Mansion(); closeBox(sim);
    const box = sim.snapshot().box;
    const platform = OBJECTS.find(object => object.id === 'platform')!;
    const safeEdge = Math.max(box.z - PHYSICS.boxSize / 2 + .04, platform.z + platform.depth / 2 + PHYSICS.radius + .04);
    walkAxis(sim, 'z', safeEdge);
    const key = OBJECTS.find(object => object.id === 'key')!;
    const player = sim.snapshot().player;
    expect(player.y).toBeCloseTo(PHYSICS.boxSize, 5);
    expect(distance(player, key), 'precondition: real horizontal key reach').toBeLessThanOrEqual(PHYSICS.handReach);
    expect(key.height - player.y, 'precondition: real vertical key reach').toBeLessThanOrEqual(PHYSICS.handHeight);
    command(sim, 'get key');
    expect(sim.snapshot().key.held).toBe(true);
    expect(sim.snapshot().hidden.storage).toEqual(['get']);
  });
});

describe('hidden discoveries and every recognised word', () => {
  it('all four hidden discoveries leave normal counters unchanged and do not reveal totals', () => {
    const sim = new Mansion(); place(sim, 'dog');
    let counters = sim.snapshot().counters;
    command(sim, 'come dog');
    expect(sim.snapshot().hidden.dog).toEqual(HIDDEN.dog);
    expect(sim.snapshot().counters).toEqual(counters);
    leave(sim, 8); enter(sim, 'sitting'); sim.step(2);
    expect(sim.snapshot().dog.area).toBe('sitting');
    counters = sim.snapshot().counters; command(sim, 'play dog');
    expect(sim.snapshot().hidden.sitting).toEqual(HIDDEN.sitting);
    expect(sim.snapshot().counters).toEqual(counters);
    closeBox(sim); command(sim, 'climb platform');
    counters = sim.snapshot().counters; command(sim, 'get key');
    expect(sim.snapshot().hidden.storage).toEqual(HIDDEN.storage);
    expect(sim.snapshot().counters).toEqual(counters);
    place(sim, 'hallway'); counters = sim.snapshot().counters; command(sim, 'open door');
    expect(sim.snapshot().hidden.hallway).toEqual(HIDDEN.hallway);
    expect(sim.snapshot().counters).toEqual(counters);
    expect(Object.values(sim.snapshot().hidden).flat()).toHaveLength(4);
    expect(sim.drainEvents().filter(event => event.type === 'hidden')).toHaveLength(4);
  });

  for (const area of areas) {
    it.each(VERBS.map(verb => verb.id))(`${area}: %s responds and settles safely within eight seconds`, verb => {
      const sim = new Mansion(); place(sim, area);
      // Start the hiding approach within walking distance of the unlocked coat closet.
      if (area === 'hallway' && verb === 'hide') sim.place('hallway', -4, -1.8);
      const state = command(sim, verb);
      if (verb === 'hide') expect(state.player.hidden).not.toBeNull();
      expect(['normal', 'hidden', 'fun', 'refused', 'unknown', 'clarify', 'repeat']).toContain(state.lastResponseKind);
      expect(sim.drainEvents().length, 'each recognised verb produces a visible/audible response').toBeGreaterThan(0);
      assertSafe(sim, `${area}: ${verb}`);
    });
  }

  it('selected objects receive contextual refusals, and unknown/Japanese text receive clear responses', () => {
    const sim = new Mansion(); place(sim, 'storage'); sim.select('box');
    expect(command(sim, 'eat').lastResponseKind).toBe('refused');
    expect(command(sim, 'talk').lastResponseKind).toBe('fun');
    place(sim, 'dog'); sim.select('dog');
    expect(command(sim, 'kick').lastResponseKind).toBe('refused');
    expect(command(sim, 'hit').lastResponseKind).toBe('refused');
    expect(command(sim, 'nonsenseword').lastResponseKind).toBe('unknown');
    expect(command(sim, 'こんにちは').lastResponseKind).toBe('unknown');
  });
});

describe('context, remarks and staging', () => {
  it('a bare verb is about the closest thing, and only when it is close', () => {
    const sim = new Mansion(); place(sim, 'storage');
    expect(command(sim, 'eat').lastRemark).toContain('木の箱は食べられない');
    expect(command(sim, 'talk').lastRemark).toContain('あるわけないよね');
    sim.place('storage', 18.9, -3.5);
    expect(command(sim, 'eat').lastRemark).not.toContain('箱');
  });
  it('refuses to hurt the dog or a person with different words, without selection', () => {
    const sim = new Mansion(); place(sim, 'dog');
    expect(command(sim, 'kick')).toMatchObject({ lastRemark: TEXT.gentleDog, lastResponseKind: 'refused' });
    sim.place('sitting', -.2, -6);
    expect(command(sim, 'hit')).toMatchObject({ lastRemark: TEXT.gentlePerson, lastResponseKind: 'refused' });
  });
  it('a capable target still wins over a closer unsuitable object', () => {
    const sim = new Mansion(); sim.place('dog', 9.7, -6.9);
    expect(command(sim, 'touch').discoveries.dog).toEqual(['touch']);
  });
  it('no known verb falls back to the generic lines in an empty spot', () => {
    for (const { id } of VERBS) {
      const sim = new Mansion(); sim.place('hallway', 4, -1.4);
      expect(GENERIC_LINES, id).not.toContain(command(sim, id).lastRemark);
    }
  });
  it('walking interrupts a gesture', () => {
    const sim = new Mansion(); sim.place('hallway', 4, -1.4);
    sim.submit('ski'); sim.step(.2); expect(sim.snapshot().timeline).not.toBeNull();
    sim.move(1, 0); sim.step(.5); expect(sim.snapshot().timeline).toBeNull();
    expect(sim.snapshot().player.x).toBeGreaterThan(4.8);
  });
  it.each(['touch', 'love', 'like', 'talk'])('%s stands beside the dog, face to face', verb => {
    const sim = new Mansion(); place(sim, 'dog'); sim.submit(`${verb} dog`);
    for (let i = 0; i < 400 && sim.snapshot().timeline?.phase !== 'contact'; i++) sim.step(tick);
    const { player, dog, timeline } = sim.snapshot();
    expect(timeline?.phase).toBe('contact');
    expect(Math.abs(player.x - dog.x)).toBeGreaterThan(.5);
    expect(Math.abs(player.z - dog.z)).toBeLessThan(.15);
    expect(Math.cos(player.facing - dog.facing)).toBeLessThan(-.9);
  });
  it('sits centred on the seat, facing forward', () => {
    const sim = new Mansion(); place(sim, 'sitting');
    const { player } = command(sim, 'sit');
    expect(player).toMatchObject({ clip: 'sit', facing: 0 });
    const chair = OBJECTS.find(o => o.kind === 'chair' && distance(o, player) < .2);
    expect(chair).toBeDefined();
    expect(player.x).toBeCloseTo(chair!.x, 3);
  });
});
