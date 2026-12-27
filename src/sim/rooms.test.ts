import { describe, expect, it } from 'vitest';
import { HIDDEN, insideFloor, NORMAL, PHYSICS, ROOMS, type Area } from '../data/world';
import { clearAt } from './collision';
import { Mansion, type Snapshot } from './simulation';

const NEW_ROOMS = ['study', 'aquarium', 'greenhouse', 'music', 'kitchen'] as const;
type NewRoom = typeof NEW_ROOMS[number];
const inside = (area: Area): [number, number] => [ROOMS[area].x, ROOMS[area].side === 'south' ? 1.9 : -5.1];
const place = (sim: Mansion, area: Area) => area === 'hallway' ? sim.place('hallway', 4, -1.4) : sim.place(area, ...inside(area));
function command(sim: Mansion, text: string, seconds = 9): Snapshot {
  expect(sim.snapshot().timeline, `precondition: idle before ${text}`).toBeNull();
  sim.submit(text);
  sim.step(seconds);
  const state = sim.snapshot();
  expect(state.timeline, `${text} must finish`).toBeNull();
  return state;
}
function walkAxis(sim: Mansion, axis: 'x' | 'z', target: number) {
  const direction = Math.sign(target - sim.snapshot().player[axis]);
  if (!direction) return;
  sim.move(axis === 'x' ? direction : 0, axis === 'z' ? direction : 0);
  for (let i = 0; i < 1500 && direction * (sim.snapshot().player[axis] - target) < -.015; i++) sim.step(PHYSICS.tick);
  sim.move(0, 0);
  expect(Math.abs(sim.snapshot().player[axis] - target), `walk to ${axis}=${target}: ${JSON.stringify(sim.snapshot().player)}`).toBeLessThan(.065);
}
/** Walk out of the current room, along the hallway, and into another room through its door. */
function walkTo(sim: Mansion, area: Area) {
  const from = sim.snapshot().area;
  if (from !== 'hallway') {
    walkAxis(sim, 'x', ROOMS[from].x);
    walkAxis(sim, 'z', -1.4);
  }
  expect(sim.snapshot().area).toBe('hallway');
  if (area === 'hallway') return;
  walkAxis(sim, 'x', ROOMS[area].x);
  walkAxis(sim, 'z', inside(area)[1]);
  expect(sim.snapshot().area).toBe(area);
}

describe('mansion layout', () => {
  it('reaches every room through its doorway from the hallway, safely', () => {
    const sim = new Mansion(); place(sim, 'hallway');
    for (const area of [...NEW_ROOMS, 'sitting', 'dog', 'storage'] as Area[]) {
      walkTo(sim, area);
      const p = sim.snapshot().player;
      expect(insideFloor(p.x, p.z, PHYSICS.radius)).toBe(true);
      expect(clearAt(p.x, p.z, 0, sim.objects())).toBe(true);
    }
  });
  it('keeps hidden totals out of the normal denominators', () => {
    const sim = new Mansion();
    const counters = sim.snapshot().counters;
    for (const area of NEW_ROOMS) {
      expect(counters[area].total).toBe(NORMAL[area].length);
      for (const verb of HIDDEN[area]) expect(NORMAL[area]).not.toContain(verb);
    }
    expect(counters.music.total).toBe(5);
    expect(counters.kitchen.total).toBe(6);
  });
  it('opens the door of a south room as the player approaches', () => {
    const sim = new Mansion(); sim.place('hallway', 8, -1.2);
    sim.step(1);
    expect(sim.snapshot().doors.aquarium).toBeGreaterThan(.9);
    expect(sim.snapshot().doors.dog).toBeLessThan(.1);
  });
});

describe('new room discoveries', () => {
  const normal = NEW_ROOMS.flatMap(area => NORMAL[area].map(verb => [area, verb] as [NewRoom, string]));
  it.each(normal)('%s: discovers %s through typed English', (area, verb) => {
    const sim = new Mansion(); place(sim, area);
    if (verb === 'listen') command(sim, 'turn on the radio');
    const state = command(sim, verb);
    expect(state.discoveries[area], state.lastRemark).toContain(verb);
    expect(state.counters[area].found).toBe(area === 'music' && verb === 'listen' ? 2 : 1);
    const repeat = command(sim, verb);
    expect(repeat.counters[area].found).toBe(state.counters[area].found);
    expect(repeat.lastResponseKind).toBe('repeat');
  });
  it('accepts sentences with objects', () => {
    const sim = new Mansion(); place(sim, 'greenhouse');
    expect(command(sim, 'water the tomatoes').discoveries.greenhouse).toEqual(['water']);
    expect(command(sim, 'pick a carrot').rooms.greenhouse.carrot).toBe(2);
    place(sim, 'aquarium');
    expect(command(sim, 'feed the fish').discoveries.aquarium).toEqual(['feed']);
    place(sim, 'music');
    expect(command(sim, 'turn the radio on').rooms.music.radio).toBe(true);
    expect(command(sim, 'turn off the radio').rooms.music.radio).toBe(false);
    expect(command(sim, 'play the drum').discoveries.music).toContain('play');
  });
  it('counts a verb separately in each room where it means something', () => {
    const sim = new Mansion(); place(sim, 'greenhouse');
    command(sim, 'cut');
    place(sim, 'kitchen');
    const state = command(sim, 'cut');
    expect(state.discoveries.greenhouse).toEqual(['cut']);
    expect(state.discoveries.kitchen).toEqual(['cut']);
    place(sim, 'aquarium');
    expect(command(sim, 'feed').discoveries.dog).toEqual([]);
  });
  it('needs music before listening counts', () => {
    const sim = new Mansion(); place(sim, 'music');
    const state = command(sim, 'listen');
    expect(state.discoveries.music).toEqual([]);
    expect(state.lastResponseKind).toBe('refused');
  });
  it('changes the rooms visibly and keeps the change', () => {
    const sim = new Mansion(); place(sim, 'aquarium');
    expect(sim.snapshot().rooms.aquarium.dirt).toBe(1);
    command(sim, 'clean the tank');
    place(sim, 'study'); command(sim, 'write'); command(sim, 'draw');
    place(sim, 'greenhouse'); command(sim, 'grow'); command(sim, 'water pots');
    place(sim, 'kitchen'); command(sim, 'cut'); command(sim, 'mix');
    const state = command(sim, 'cook');
    expect(state.rooms.aquarium.dirt).toBe(0);
    expect(state.rooms.study).toMatchObject({ lines: 1, picture: 'desk' });
    expect(state.rooms.greenhouse.pots).toEqual([3, 0, 0]);
    expect(state.rooms.kitchen).toMatchObject({ plate: 'cooked', bowl: 'empty' });
    expect(command(sim, 'eat').rooms.kitchen.plate).toBe('dirty');
    expect(command(sim, 'wash').rooms.kitchen.plate).toBe('clean');
  });
  it('lets walking interrupt watching, after it has counted', () => {
    const sim = new Mansion(); place(sim, 'aquarium');
    sim.submit('watch'); sim.step(4);
    expect(sim.snapshot().timeline?.verb).toBe('watch');
    expect(sim.snapshot().discoveries.aquarium).toEqual(['watch']);
    sim.move(-1, 0); sim.step(.5); sim.move(0, 0);
    const p = sim.snapshot().player;
    expect(sim.snapshot().timeline).toBeNull();
    expect(clearAt(p.x, p.z, 0, sim.objects())).toBe(true);
  });
  it.each(['carrot', 'corn'] as const)('runs out of %s, then it ripens again while the tomato is still sick', kind => {
    const sim = new Mansion(); place(sim, 'greenhouse');
    expect(command(sim, 'pick tomato', 4).lastRemark).toContain('しおれて');
    for (let i = 0; i < 3; i++) command(sim, 'pick ' + kind, 6);
    const empty = command(sim, 'pick ' + kind, 4);
    expect(empty.rooms.greenhouse[kind]).toBe(0);
    expect(empty.lastResponseKind).toBe('refused');
    sim.step(31);
    expect(sim.snapshot().rooms.greenhouse[kind]).toBeGreaterThan(0);
    expect(sim.snapshot().rooms.greenhouse.tomato).toBe(0);
    expect(sim.snapshot().rooms.greenhouse.basketItems).toEqual({ tomato: 0, carrot: 0, corn: 0, [kind]: 3 });
  });
  it('regrows a picked flower and returns a dropped flower to its own pot', () => {
    const sim = new Mansion(); place(sim, 'greenhouse');
    command(sim, 'grow'); command(sim, 'water pots');
    const picked = command(sim, 'pick the red flower');
    expect(picked.rooms).toMatchObject({ carried: 'flower', carriedFlower: 'red', greenhouse: { pots: [0, 0, 0] } });
    expect(picked.discoveries.greenhouse).toContain('pick');
    expect(sim.objects().some(o => o.id === 'flower-0')).toBe(false);
    expect(command(sim, 'drop').rooms.greenhouse.pots).toEqual([3, 0, 0]);
    expect(sim.objects().some(o => o.id === 'flower-0')).toBe(true);
    command(sim, 'pick flower');
    command(sim, 'grow');
    expect(command(sim, 'water pots').rooms.greenhouse.pots).toEqual([3, 0, 0]);
  });
});

describe('cross-room hidden discoveries', () => {
  it('shows a finished picture to someone in the sitting room', () => {
    const sim = new Mansion(); place(sim, 'study');
    expect(command(sim, 'show').hidden.study).toEqual([]);
    command(sim, 'draw a picture');
    const holding = command(sim, 'show');
    expect(holding.rooms.carried).toBe('picture');
    expect(holding.hidden.study).toEqual([]);
    walkTo(sim, 'sitting');
    const shown = command(sim, 'show the picture');
    expect(shown.hidden.study).toEqual(['show']);
    expect(shown.rooms).toMatchObject({ carried: null, study: { pinned: 1, picture: 'none' } });
    expect(shown.counters.study.found).toBe(1);
  });
  it('carries the harvest to the kitchen, where it can be cooked', () => {
    const sim = new Mansion(); place(sim, 'greenhouse');
    command(sim, 'pick corn'); command(sim, 'pick carrot');
    const lifted = command(sim, 'carry the basket');
    expect(lifted.rooms.carried).toBe('basket');
    expect(lifted.hidden.greenhouse).toEqual([]);
    walkTo(sim, 'kitchen');
    const state = sim.snapshot();
    expect(state.hidden.greenhouse).toEqual(['carry']);
    expect(state.rooms.kitchen.garden).toBe(2);
    expect(state.rooms.greenhouse.basketItems).toEqual({ tomato: 0, carrot: 0, corn: 0 });
    expect(state.rooms.carried).toBeNull();
    const cooked = command(sim, 'cook');
    expect(cooked.rooms.kitchen).toMatchObject({ mealGarden: true, dish: ['carrot', 'corn'], ingredients: [] });
    expect(cooked.lastRemark).toContain('にんじんと コーンの スープ');
  });
  it('does not award carry for another way of picking the basket up', () => {
    const sim = new Mansion(); place(sim, 'greenhouse');
    command(sim, 'pick carrot'); command(sim, 'get basket');
    walkTo(sim, 'kitchen');
    expect(sim.snapshot().hidden.greenhouse).toEqual([]);
    expect(sim.snapshot().rooms.kitchen.garden).toBe(1);
  });
  it('serves a cooked meal to a person', () => {
    const sim = new Mansion(); place(sim, 'kitchen');
    expect(command(sim, 'serve').lastResponseKind).toBe('refused');
    command(sim, 'cook');
    expect(command(sim, 'serve').rooms.carried).toBe('meal');
    walkTo(sim, 'sitting');
    const served = command(sim, 'serve dinner');
    expect(served.hidden.kitchen).toEqual(['serve']);
    expect(served.rooms.kitchen.plate).toBe('dirty');
    expect(served.rooms.carried).toBeNull();
  });
  it('invites a guest, who follows through doors, joins in, and walks home', () => {
    const sim = new Mansion(); place(sim, 'sitting');
    const invited = command(sim, 'invite her');
    expect(invited.rooms.invited).not.toBeNull();
    expect(invited.hidden.music).toEqual([]);
    expect(command(sim, 'join').lastResponseKind).toBe('refused');
    walkTo(sim, 'music');
    sim.step(6);
    const visit = sim.snapshot();
    const guest = visit.npcs.find(n => n.id === visit.rooms.invited)!;
    expect(guest.area).toBe('music');
    expect(visit.hidden.music).toEqual(['invite']);
    command(sim, 'turn on radio');
    expect(sim.snapshot().npcs.find(n => n.id === guest.id)!.clip).toBe('dance');
    walkTo(sim, 'hallway');
    sim.step(20);
    const home = sim.snapshot();
    expect(home.rooms.invited).toBeNull();
    expect(home.npcs.every(n => n.area === 'sitting')).toBe(true);
    place(sim, 'sitting');
    expect(command(sim, 'join').discoveries.sitting).toContain('join');
  });
  it('lets the dog watch the fish', () => {
    const sim = new Mansion(); sim.place('dog', 8, -5.1);
    command(sim, 'come dog');
    walkTo(sim, 'aquarium');
    sim.step(4);
    expect(sim.snapshot().dog).toMatchObject({ area: 'aquarium', clip: 'watch' });
  });
});
