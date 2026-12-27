import { describe, expect, it } from 'vitest';
import { FAVORITE_SOUP, inhabitant } from '../data/inhabitants';
import { RESPAWN, WAKE_AFTER } from '../data/monster';
import { PHYSICS } from '../data/world';
import { Mansion, type Snapshot } from './simulation';

const gardener = (s: Snapshot) => s.inhabitants.find(v => v.id === 'gardener')!;
const chef = (s: Snapshot) => s.inhabitants.find(v => v.id === 'chef')!;

function until(sim: Mansion, condition: (s: Snapshot) => boolean, limit = 10) {
  let s = sim.snapshot();
  for (let i = 0; i < limit * 60 && !condition(s); i++) {
    sim.step(PHYSICS.tick);
    s = sim.snapshot();
  }
  expect(condition(s), JSON.stringify(s)).toBe(true);
  return s;
}

function command(sim: Mansion, text: string) {
  expect(sim.snapshot().timeline, text).toBeNull();
  sim.submit(text);
  return until(sim, s => !s.timeline);
}

function walk(sim: Mansion, axis: 'x' | 'z', value: number) {
  const dir = Math.sign(value - sim.snapshot().player[axis]);
  if (!dir) return;
  sim.move(axis === 'x' ? dir : 0, axis === 'z' ? dir : 0);
  until(sim, s => dir * (value - s.player[axis]) <= .02, 15);
  sim.move(0, 0);
}

function bloom(sim: Mansion) {
  for (let i = 0; i < 3; i++) command(sim, 'grow pot');
  for (let i = 0; i < 3; i++) command(sim, 'water pot');
  expect(sim.snapshot().rooms.greenhouse.pots).toEqual([3, 3, 3]);
}

function bringDog(sim: Mansion) {
  sim.place('dog', 8, -5.1);
  expect(command(sim, 'follow dog').dog.following).toBe(true);
  sim.place('greenhouse', -8, 3);
  return until(sim, s => gardener(s).stage >= 1);
}

function restoreGardener(sim: Mansion) {
  expect(gardener(bringDog(sim)).stage).toBe(1);
  bloom(sim);
  expect(gardener(sim.snapshot())).toMatchObject({ stage: 2, clip: 'turn' });
  expect(command(sim, 'pick yellow flower').rooms.carriedFlower).toBe('yellow');
  expect(gardener(command(sim, 'give scarecrow')).form).toBe('transforming');
  return until(sim, s => gardener(s).form === 'restored');
}

function harvest(sim: Mansion, ...vegetables: string[]) {
  sim.place('greenhouse', -8, 2);
  for (const vegetable of vegetables) command(sim, 'pick ' + vegetable);
  expect(command(sim, 'carry basket').rooms.carried).toBe('basket');
  sim.place('hallway', 0, -1.4);
  walk(sim, 'z', 2);
  expect(sim.snapshot().rooms.carried).toBeNull();
}

function serve(sim: Mansion) {
  expect(command(sim, 'serve plate').rooms.carried).toBe('meal');
  return command(sim, 'serve ghost');
}

describe('cursed inhabitants', () => {
  it('a bare "come" by the restored gardener calls him, not the dog that already follows', () => {
    const sim = new Mansion();
    restoreGardener(sim);
    expect(sim.snapshot().dog.following).toBe(true);
    expect(gardener(command(sim, 'come')).following).toBe(true);
  });
  it('needs the dog and yellow flower, keeps failed offerings, and heals tomatoes only on restoration', () => {
    const sim = new Mansion();
    sim.place('greenhouse', -8, 2);
    bloom(sim);
    expect(gardener(sim.snapshot()).stage).toBe(0);
    expect(command(sim, 'pick green flower').rooms.carried).toBeNull();
    command(sim, 'pick yellow flower');
    const alone = command(sim, 'show scarecrow');
    expect(gardener(alone).stage).toBe(0);
    expect(alone.rooms.carriedFlower).toBe('yellow');
    command(sim, 'drop');
    const greeted = bringDog(sim);
    expect(gardener(greeted).stage).toBe(2);
    sim.select('flower-1');
    expect(command(sim, 'pick flower').rooms.carriedFlower).toBe('blue');
    expect(command(sim, 'show scarecrow').rooms.carriedFlower).toBe('blue');
    command(sim, 'drop');
    command(sim, 'pick yellow flower');
    const transforming = command(sim, 'give scarecrow');
    expect(gardener(transforming).form).toBe('transforming');
    expect(transforming.rooms.greenhouse).toMatchObject({ tomatoSick: true, tomato: 0 });
    expect(transforming.rooms.carried).toBeNull();
    const restored = until(sim, s => gardener(s).stage === 3);
    expect(restored.rooms.greenhouse).toMatchObject({ tomatoSick: false, tomato: 3 });
    expect(sim.objects().find(o => o.id === 'gardener')?.kind).toBe('person');
    expect(sim.objects().some(o => o.id === 'scarecrow')).toBe(false);
    expect(sim.drainEvents().filter(e => e.type === 'stage').map(e => e.text)).toEqual(['1', '2']);
    expect(command(sim, 'grow pot').rooms.greenhouse.pots[2]).toBe(2);
  });

  it('rejects a plain dish, carrots alone and extra corn, then accepts exactly the favorite soup', () => {
    const sim = new Mansion();
    sim.setDifficulty('off');
    sim.place('kitchen', 0, 2);
    expect(chef(command(sim, 'cook')).stage).toBe(1);
    expect(chef(serve(sim)).stage).toBe(2);
    harvest(sim, 'carrot', 'tomato');
    expect(command(sim, 'cook').rooms.kitchen.dish).toEqual(['carrot']);
    expect(serve(sim).rooms.puzzle.bigKey).toBe(false);
    restoreGardener(sim);
    harvest(sim, 'corn', 'tomato', 'carrot');
    expect(command(sim, 'cook').rooms.kitchen.dish).toEqual(['carrot', 'corn', 'tomato']);
    expect(serve(sim).rooms.kitchen.plate).toBe('dirty');
    expect(chef(sim.snapshot()).stage).toBe(2);
    harvest(sim, 'carrot', 'carrot', 'tomato');
    const cooked = command(sim, 'cook');
    expect(cooked.rooms.kitchen.dish).toEqual(FAVORITE_SOUP);
    expect(cooked.rooms.kitchen.ingredients).toEqual([]);
    expect(cooked.lastRemark).toContain('トマトと にんじんの スープ');
    command(sim, 'serve plate');
    expect(chef(command(sim, 'give ghost')).form).toBe('transforming');
    const restored = until(sim, s => chef(s).stage === 3);
    expect(restored.rooms.puzzle.bigKey).toBe(true);
    expect(restored.hidden.kitchen).toEqual(['serve']);
    expect(restored.rooms.puzzle.read).toEqual([]);
    sim.place('hallway', 21.5, -1.4);
    expect(command(sim, 'open stairs').rooms.puzzle.stairsOpen).toBe(false);
  });

  it('rotates ally speech, stops on wait and reunites the gardener with Hana once', () => {
    const sim = new Mansion();
    restoreGardener(sim);
    sim.drainEvents();
    command(sim, 'talk person');
    command(sim, 'talk person');
    expect(sim.drainEvents().filter(e => e.type === 'say' && e.target === 'gardener').map(e => e.text))
      .toEqual(inhabitant('gardener').talk.slice(0, 2));
    command(sim, 'follow person');
    expect(gardener(command(sim, 'wait person')).following).toBe(false);
    command(sim, 'follow person');
    sim.place('sitting', 0, -5.1);
    until(sim, s => gardener(s).area === 'sitting');
    until(sim, s => s.npcs.some(n => n.id === 'npc-a' && n.clip === 'hug'));
    expect(sim.drainEvents().filter(e => e.effect === 'heart' && e.target === 'npc-a')).toHaveLength(1);
    sim.step(3);
    expect(sim.drainEvents().some(e => e.effect === 'heart' && e.target === 'npc-a')).toBe(false);
  });

  it('requires the gardener to clear the vines, and still needs the stairs key', () => {
    const sim = new Mansion();
    sim.place('hallway', 21.5, -1.4);
    expect(command(sim, 'clear vines').rooms.puzzle.vinesCleared).toBe(false);
    expect(command(sim, 'open gate').lastRemark).toContain('つる');
    restoreGardener(sim);
    command(sim, 'come man');
    sim.place('hallway', 21.5, -1.4);
    until(sim, s => gardener(s).area === 'hallway' && gardener(s).x > 19, 20);
    command(sim, 'cut vines');
    until(sim, s => s.rooms.puzzle.vinesCleared);
    expect(command(sim, 'open gate').lastRemark).toContain('カギ');
    expect(sim.snapshot().hidden.hallway).toEqual([]);
  });

  it('returns a carried flower on capture, preserves progress and sends a following ally home', () => {
    const sim = new Mansion();
    restoreGardener(sim);
    command(sim, 'come man');
    command(sim, 'pick red flower');
    const before = sim.snapshot();
    expect(before.rooms.carriedFlower).toBe('red');
    expect(gardener(before).following).toBe(true);
    sim.submit('run');
    sim.debugMonster({ area: 'greenhouse', x: before.player.x, z: before.player.z - 1 });
    const caught = until(sim, s => s.caught !== null);
    expect(caught.player.clip).toBe('scared');
    sim.submit('drop');
    sim.move(1, 0);
    sim.step(1);
    expect(sim.snapshot().caught).toBeCloseTo(.4);
    expect(sim.snapshot().rooms.carriedFlower).toBe('red');
    const after = until(sim, s => s.caught === null);
    expect(after.area).toBe(RESPAWN.area);
    expect(after.player).toMatchObject({ x: RESPAWN.x, z: RESPAWN.z, running: false });
    expect(after.rooms.greenhouse.pots[0]).toBe(3);
    expect(after.rooms.carried).toBeNull();
    expect(after.dog.following).toBe(false);
    expect(gardener(after)).toMatchObject({ stage: 3, following: false });
    expect(after.discoveries).toEqual(before.discoveries);
    expect(after.hidden).toEqual(before.hidden);
    expect(after.monster.state).toBe('leaving');
  });

  it('walks through chapter 1 on gentle with an awake monster and no clue prerequisites', () => {
    const sim = new Mansion();
    walk(sim, 'x', 0);
    walk(sim, 'z', -5.1);
    sim.step(WAKE_AFTER);
    expect(sim.snapshot().monster).toMatchObject({ difficulty: 'gentle', state: 'resting' });
    // Wait out the first patrol in the protected sitting room.
    until(sim, s => s.monster.state === 'patrol', 25);
    until(sim, s => s.monster.state === 'resting', 90);
    walk(sim, 'z', -1.4);
    walk(sim, 'x', 8);
    walk(sim, 'z', -5.1);
    command(sim, 'come dog');
    walk(sim, 'z', -1.4);
    walk(sim, 'x', -8);
    walk(sim, 'z', 3);
    until(sim, s => gardener(s).stage === 1);
    bloom(sim);
    command(sim, 'pick yellow flower');
    command(sim, 'show scarecrow');
    until(sim, s => gardener(s).stage === 3);
    command(sim, 'pick tomato');
    command(sim, 'pick carrot');
    command(sim, 'carry basket');
    walk(sim, 'x', -8);
    walk(sim, 'z', -1.4);
    walk(sim, 'x', 0);
    walk(sim, 'z', 2);
    expect(command(sim, 'cook').rooms.kitchen.dish).toEqual(FAVORITE_SOUP);
    serve(sim);
    until(sim, s => s.rooms.puzzle.bigKey);
    // Go around the chair between the stove and the doorway.
    walk(sim, 'x', -1.1);
    walk(sim, 'z', 1.6);
    walk(sim, 'x', 0);
    walk(sim, 'z', -1.4);
    walk(sim, 'x', -8);
    walk(sim, 'z', 2);
    command(sim, 'follow man');
    walk(sim, 'z', -1.4);
    walk(sim, 'x', 21.5);
    until(sim, s => gardener(s).x >= 19);
    command(sim, 'clear vines');
    until(sim, s => s.rooms.puzzle.vinesCleared);
    const end = command(sim, 'open gate');
    expect(end.rooms.puzzle).toMatchObject({ stairsOpen: true, escaped: false, read: [] });
    expect(end.hidden.hallway).toEqual(['open']);
    expect(end.monster.state).toBe('resting');
    const events = sim.drainEvents();
    expect(events.some(e => e.cue === 'emerge')).toBe(true);
    expect(events.filter(e => e.effect === 'chapter-end')).toHaveLength(1);
    sim.move(0, -1);
    sim.step(1);
    expect(sim.snapshot().lastRemark).toContain('くらくて');
    expect(sim.snapshot().area).toBe('hallway');
  });
});
