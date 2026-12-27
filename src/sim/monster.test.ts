import { describe, expect, it } from 'vitest';
import { HIDING } from '../data/hiding';
import { CELLAR_POINTS, FIRST_REST, MONSTER, SAFE_AREA, WAKE_AFTER } from '../data/monster';
import { AREAS, areaAt, OBJECTS, PHYSICS, type Area } from '../data/world';
import { CONNECTIONS, doorPoint } from '../data/architecture';
import { clearAt, distance } from './collision';
import type { Difficulty } from './contract';
import { Monster } from './monster';
import { Mansion, type SimEvent } from './simulation';

const dt = PHYSICS.tick;
const cupboard = HIDING.find(h => h.id === 'dog-cupboard')!;

/** Exercise the state machine with the same fixed clock as Mansion, without rendering or sampling snapshots. */
function encounter(difficulty: Difficulty = 'gentle') {
  const monster = new Monster();
  monster.setDifficulty(difficulty);
  const events: SimEvent[] = [];
  const frame = {
    player: { x: -9.5, z: 3.9, hidden: null as string | null, running: false },
    open: () => true,
    keyHeld: false, typing: false, chapterEnded: false, time: 0,
    objects: () => [...OBJECTS], events,
    remark: (text: string) => events.push({ type: 'remark', text }),
    respawn: (): void => { Object.assign(frame.player, { x: -9.5, z: 3.9, hidden: null }); },
  };
  const step = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      frame.time += dt;
      monster.tick(frame);
    }
  };
  const until = (condition: () => boolean, limit: number) => {
    for (let i = 0; i < limit / dt && !condition(); i++) step(dt);
    expect(condition(), `expected state within ${limit}s, got ${JSON.stringify(monster.view)}`).toBe(true);
  };
  const heard = (cue: string) => events.some(e => e.type === 'monster' && e.cue === cue);
  return { monster, frame, step, until, heard };
}

describe('hiding places', () => {
  it('covers every area with clear access to hiding furniture', () => {
    for (const area of AREAS) expect(HIDING.some(h => h.area === area && !h.needs), area).toBe(true);
    for (const h of HIDING) {
      const object = OBJECTS.find(o => o.id === h.object);
      expect(object?.area, h.id).toBe(h.area);
      expect(object?.capabilities, h.id).toContain('hideable');
      for (const p of [h.entry, h.hidden, h.exit]) expect(areaAt(p.x, p.z), h.id).toBe(h.area);
      for (const p of [h.entry, h.exit]) expect(clearAt(p.x, p.z, 0, OBJECTS), h.id).toBe(true);
    }
  });

  it.each(HIDING.filter(h => !h.needs))('can get in and out of $id', h => {
    const sim = new Mansion();
    sim.place(h.area, h.entry.x, h.entry.z);
    sim.select(h.object);
    sim.submit('hide');
    sim.step(1.2);
    const s = sim.snapshot();
    expect(s.player.hidden).toBe(h.id);
    expect(s.inspect?.mode).toBe('hide');
    expect(distance(s.player, h.hidden)).toBeCloseTo(0);
    expect(sim.drainEvents()).toContainEqual({ type: 'sound', cue: 'hide-in', target: h.object });
    sim.submit('exit');
    expect(sim.snapshot().player).toMatchObject({ hidden: null, ...h.exit });
  });

  it('uses a bounded hiding view, refuses commands there and exits on command or Esc', () => {
    const sim = new Mansion();
    sim.place('dog', cupboard.entry.x, cupboard.entry.z);
    sim.submit('hide in cupboard');
    sim.step(2);
    const hidden = sim.snapshot();
    expect(hidden.player).toMatchObject({ hidden: cupboard.id, ...cupboard.hidden });
    expect(hidden.inspect).toMatchObject({ mode: 'hide', hide: cupboard.id, style: cupboard.style, eye: cupboard.eye });
    sim.move(0, 1);
    sim.submit('touch dog');
    sim.step(1);
    expect(sim.snapshot().lastRemark).toBe('いまは かくれているよ。');
    expect(sim.snapshot().player).toMatchObject(cupboard.hidden);
    expect(sim.snapshot().discoveries).toEqual(hidden.discoveries);
    sim.submit('listen');
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'effect', effect: 'listen', text: 'none' }));
    sim.step(2);
    sim.submit('come out');
    expect(sim.snapshot().player).toMatchObject({ hidden: null, ...cupboard.exit });
    sim.submit('hide');
    sim.step(2);
    expect(sim.snapshot().player.hidden).toBe(cupboard.id);
    sim.endInspect();
    expect(sim.snapshot().inspect).toBeNull();
    expect(sim.snapshot().player).toMatchObject({ hidden: null, ...cupboard.exit });
  });
});

describe('the roaming monster', () => {
  it('wakes at the key or the time limit, with a first rest, and stays asleep on off', () => {
    const timed = encounter();
    timed.step(WAKE_AFTER - dt);
    expect(timed.monster.view.state).toBe('asleep');
    timed.step(dt);
    expect(timed.monster.view.state).toBe('resting');
    expect(timed.heard('wake')).toBe(true);
    const keyed = encounter();
    keyed.frame.keyHeld = true;
    keyed.step(dt);
    keyed.step(FIRST_REST - dt);
    expect(keyed.monster.view).toMatchObject({ state: 'resting', area: 'cellar', ...CELLAR_POINTS.below });
    keyed.step(dt);
    expect(keyed.monster.view.state).toBe('emerging');
    keyed.monster.setDifficulty('off');
    keyed.step(WAKE_AFTER);
    expect(keyed.monster.view).toMatchObject({ state: 'asleep', area: 'cellar', threat: 0 });
  });

  it.each(['gentle', 'normal'] as const)('walks a full %s patrol through the cellar door and avoids the safe room', difficulty => {
    const { monster, step, until, heard } = encounter(difficulty);
    monster.debug('wake');
    until(() => monster.view.area !== 'cellar', 2);
    expect(monster.view.area).toBe('service');
    expect(distance(monster.view, CELLAR_POINTS.door)).toBeLessThanOrEqual(MONSTER[difficulty].walk * dt + 1e-8);
    expect(heard('emerge')).toBe(true);
    const rooms = new Set<Area>(), visited = new Set<Area>();
    until(() => {
      const m = monster.view;
      if (m.area !== 'cellar') visited.add(m.area);
      if (m.area !== 'cellar' && m.state === 'patrol' && m.clip === 'look') rooms.add(m.area);
      return m.state === 'resting';
    }, 160);
    expect(visited.has(SAFE_AREA)).toBe(false);
    expect(rooms.size).toBe(MONSTER[difficulty].roomsPerPatrol);
    expect(heard('rest')).toBe(true);
    step(MONSTER[difficulty].rest[0] - dt);
    expect(monster.view.state).toBe('resting');
  });

  it('requires continuous sight, a close enough target, a clear cone and a visible player', () => {
    const { monster, frame, step, heard } = encounter();
    // The service passage: a straight 11 m run to test sight along.
    monster.debug({ area: 'service', x: -4, z: -12.5, facing: Math.PI / 2 });
    Object.assign(frame.player, { x: 2, z: -12.5 });
    step(1);
    expect(heard('alert')).toBe(false);
    Object.assign(frame.player, { x: -5.1 });
    step(1);
    expect(heard('alert')).toBe(false);
    Object.assign(frame.player, { x: -1, hidden: 'service-cupboard' });
    step(1);
    expect(heard('alert')).toBe(false);
    // Reset the test facing after three seconds of looking around.
    monster.debug({ area: 'service', x: -4, z: -12.5, facing: Math.PI / 2 });
    frame.player.x = -1;
    frame.player.hidden = null;
    step(MONSTER.gentle.notice - dt);
    expect(heard('alert')).toBe(false);
    step(dt);
    expect(monster.view).toMatchObject({ state: 'alert', threat: 4 });
    step(MONSTER.gentle.alertPause);
    expect(monster.view.state).toBe('chase');
  });

  it('hears through doors, but not through walls or from the safe room', () => {
    const { monster, step } = encounter();
    monster.debug({ area: 'service', x: 1, z: -12.5 });
    // Close in a straight line through the kitchen wall, but the walk round through its doorway is over five metres.
    monster.noise('jump', { x: -1, z: -16 });
    monster.noise('drum', { x: -9.5, z: 3.9 });
    step(dt);
    expect(monster.view.state).toBe('patrol');
    const source = { x: 2.5, z: -16 };
    monster.noise('run', source);
    step(dt);
    expect(monster.view).toMatchObject({ state: 'investigate', interest: source });
    step(6);
    expect(monster.view).toMatchObject({ area: 'kitchen', clip: 'look' });
  });

  it('gives up at the sitting-room door when the player gets to safety', () => {
    const { monster, frame, step, until, heard } = encounter();
    monster.debug({ area: 'hall', x: -2, z: .4, facing: -Math.PI / 2 });
    Object.assign(frame.player, { x: -4.6, z: .4 });
    until(() => monster.view.state === 'chase', 3);
    Object.assign(frame.player, { x: -7, z: .4 });
    until(() => heard('growl'), 4);
    const door = CONNECTIONS.find(k => k.id === 'hall-sitting')!;
    expect(monster.view).toMatchObject({ state: 'leaving', area: 'hall', ...doorPoint(door, 'hall') });
    step(1);
    expect(monster.caught).toBeNull();
  });

  it('loses the player, searches the last known area and sniffs without finding an unseen hider', () => {
    const { monster, frame, step, until, heard } = encounter('normal');
    monster.debug({ area: 'dog', x: -9.5, z: -12.5 });
    Object.assign(frame.player, { x: -9.5, z: -10.2 });
    until(() => monster.view.state === 'chase', 2);
    monster.hide(cupboard);
    expect(monster.view.suspects).toBeNull();
    Object.assign(frame.player, cupboard.hidden, { hidden: cupboard.id });
    until(() => heard('lost'), 4);
    expect(monster.view).toMatchObject({ state: 'search', suspects: null, interest: { x: -9.5, z: -10.2 } });
    until(() => heard('sniff'), 6);
    expect(monster.view.clip).toBe('sniff');
    until(() => heard('leave-area'), 12);
    expect(frame.player.hidden).toBe(cupboard.id);
    expect(frame.events.some(e => e.type === 'caught')).toBe(false);
    step(1);
    expect(monster.view.state).toBe('leaving');
  });

  it.each(['gentle', 'normal'] as const)('checks seen hiders on %s', difficulty => {
    const { monster, frame, until, heard } = encounter(difficulty);
    monster.debug({ area: 'dog', x: -9.5, z: -12.5, facing: 2.3 });
    monster.hide(cupboard);
    Object.assign(frame.player, cupboard.hidden, { hidden: cupboard.id });
    expect(monster.view.suspects).toBe(cupboard.id);
    until(() => heard('sniff') || monster.caught !== null, 4);
    expect(monster.caught !== null).toBe(difficulty === 'normal');
    expect(heard('sniff')).toBe(difficulty === 'gentle');
  });

  it('drops suspicion if a hider gets out before the monster reaches the hiding place', () => {
    const { monster, frame, step } = encounter('normal');
    monster.debug({ area: 'dog', x: -9.5, z: -12.5, facing: 2.3 });
    monster.hide(cupboard);
    Object.assign(frame.player, cupboard.hidden, { hidden: cupboard.id });
    step(.3);
    expect(monster.view.suspects).toBe(cupboard.id);
    Object.assign(frame.player, cupboard.exit, { hidden: null });
    step(dt);
    expect(monster.view.suspects).toBeNull();
    expect(monster.caught).toBeNull();
  });

  it('still notices a visible player on its way back to the cellar', () => {
    const { monster, frame, until } = encounter('gentle');
    monster.debug({ area: 'service', x: 4.8, z: -12.4, facing: Math.PI / 2 });
    Object.assign(frame.player, { x: -4.6, z: -12 });
    until(() => monster.view.state === 'leaving', 8);
    until(() => monster.view.state === 'alert', 8);
  });

  it('keeps the reaction window and reports a timed catch before returning to the cellar', () => {
    const { monster, frame, step, until } = encounter('normal');
    monster.debug({ area: 'service', x: -1, z: -12.5, facing: Math.PI / 2 });
    Object.assign(frame.player, { x: .5, z: -12.5 });
    until(() => monster.view.state === 'alert', 1);
    step(MONSTER.normal.alertPause - dt);
    expect(monster.view.state).toBe('alert');
    until(() => monster.caught !== null, 1);
    expect(monster.caught).toBe(0);
    step(1.25);
    expect(monster.caught).toBeCloseTo(.5);
    step(1.25);
    expect(monster.caught).toBeNull();
    expect(monster.view.state).toBe('leaving');
    expect(areaAt(frame.player.x, frame.player.z)).toBe(SAFE_AREA);
    until(() => monster.view.state === 'resting', 5);
  });

  it('slows movement only for the typing budget, then resumes the usual speed', () => {
    const { monster, frame, step, until } = encounter('normal');
    monster.debug({ area: 'service', x: -4, z: -12.5, facing: Math.PI / 2 });
    Object.assign(frame.player, { x: 2.5, z: -12.5 });
    until(() => monster.view.state === 'chase', 2);
    frame.typing = true;
    const tuning = MONSTER.normal;
    step(tuning.typingBudget);
    expect(monster.view.x).toBeCloseTo(-4 + tuning.chase * tuning.typingSlow * tuning.typingBudget);
    const x = monster.view.x;
    step(.2);
    expect(monster.view.x - x).toBeCloseTo(tuning.chase * .2);
  });

  it('runs noisily for six seconds and extends on repeat', () => {
    const sim = new Mansion();
    sim.debugMonster({ area: 'foyer', x: 2.6, z: 3.2, facing: Math.PI });
    sim.submit('run');
    sim.move(1, 0);
    sim.step(.5);
    expect(sim.snapshot().player).toMatchObject({ running: true, clip: 'run' });
    expect(sim.snapshot().player.x).toBeCloseTo(3.8 * .5);
    sim.move(0, 0);
    expect(sim.snapshot().monster.state).toBe('investigate');
    sim.debugMonster('rest');
    sim.step(4);
    sim.submit('run');
    sim.step(2);
    expect(sim.snapshot().player.running).toBe(true);
    sim.step(4.1);
    expect(sim.snapshot().player.running).toBe(false);
  });
});
