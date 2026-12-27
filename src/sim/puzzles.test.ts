import { describe, expect, it } from 'vitest';
import { areaAt, insideFloor, OBJECTS, PHYSICS, type Area } from '../data/world';
import { AQUARIUM_DIGITS, BOOK_COLORS, CLOCK_HOUR, DOCUMENTS, GLOSSARY, LOCKS, READABLE, RED_BOOKS, SITTING_CHAIRS, tokens, VIEWS } from '../data/puzzles';
import { parseCommand } from '../language/parser';
import { clearAt } from './collision';
import { Mansion, type Snapshot } from './simulation';

const starts: Record<Area, [number, number]> = {
  hallway: [0, -1.4], sitting: [0, -5.1], dog: [8, -5.1], storage: [14.4, -4.25],
  study: [-8, -5.1], greenhouse: [-8, 1.9], kitchen: [0, 1.9], aquarium: [8, 1.9], music: [16, 1.9],
};
const place = (sim: Mansion, area: Area, x?: number, z?: number) => sim.place(area, x ?? starts[area][0], z ?? starts[area][1]);
function command(sim: Mansion, text: string): Snapshot {
  expect(sim.snapshot().timeline, `precondition: idle before ${text}`).toBeNull();
  sim.submit(text);
  sim.step(9);
  const state = sim.snapshot();
  expect(state.timeline, `${text} must finish`).toBeNull();
  return state;
}
/** The storage key, by the documented solution: box beside the shelf, climb box, climb shelf, get key. */
function solveKey(sim: Mansion) {
  const push = (axis: 'x' | 'z', direction: 1 | -1) => {
    const box = sim.snapshot().box, offset = (PHYSICS.boxSize / 2 + .28) * -direction;
    sim.place('storage', box.x + (axis === 'x' ? offset : 0), box.z + (axis === 'z' ? offset : 0));
    command(sim, 'push box');
  };
  for (let i = 0; i < 4; i++) push('x', 1);
  for (let i = 0; i < 2; i++) push('z', -1);
  const box = sim.snapshot().box;
  sim.place('storage', box.x, box.z + .73);
  command(sim, 'climb box'); command(sim, 'climb shelf'); command(sim, 'get key');
  expect(sim.snapshot().key.held).toBe(true);
}
function dial(sim: Mansion, lock: string, code: string, quiet = false): boolean { return sim.tryCode(lock, code, quiet); }

describe('puzzle data agrees with the world', () => {
  it('derives every combination from things the player can count or see', () => {
    expect(RED_BOOKS).toBe(4);
    expect(BOOK_COLORS).toHaveLength(36);
    expect(SITTING_CHAIRS).toBe(3);
    expect(LOCKS.safe.code).toBe(`${CLOCK_HOUR}${RED_BOOKS}${SITTING_CHAIRS}`);
    expect(LOCKS.chest.code).toBe(AQUARIUM_DIGITS.join(''));
    expect(LOCKS.chest.code).not.toBe(LOCKS.safe.code);
    for (const lock of Object.values(LOCKS)) expect(lock.code).toMatch(/^\d{3}$/);
  });
  it('keeps the clue about chairs unambiguous: only the sitting room is meant, and it has its own chairs', () => {
    expect(OBJECTS.filter(o => o.kind === 'chair' && o.area === 'sitting').map(o => o.id)).toEqual(['chair-a', 'chair-b', 'chair-c']);
  });
  it('glosses every word of every document, one word at a time', () => {
    for (const doc of Object.values(DOCUMENTS)) for (const line of doc.lines) for (const t of tokens(line)) {
      if (t.word) expect(GLOSSARY[t.word], `${doc.id}: "${t.word}"`).toBeTruthy();
    }
  });
  it('places every readable thing and every named view in reachable, open floor', () => {
    for (const [id, doc] of Object.entries(READABLE)) {
      expect(OBJECTS.some(o => o.id === id), id).toBe(true);
      expect(DOCUMENTS[doc], doc).toBeTruthy();
    }
    const solidNow = OBJECTS.filter(o => !['chest-note', 'safe-letter', 'closet-note'].includes(o.id));
    for (const [id, view] of Object.entries(VIEWS)) {
      const object = OBJECTS.find(o => o.id === id)!;
      expect(object, id).toBeTruthy();
      expect(areaAt(view.stand.x, view.stand.z), `${id} stand is in its room`).toBe(object.area);
      expect(insideFloor(view.stand.x, view.stand.z, PHYSICS.radius), `${id} stand on floor`).toBe(true);
      expect(clearAt(view.stand.x, view.stand.z, 0, solidNow), `${id} stand is clear`).toBe(true);
    }
  });
  it('understands the nouns the documents and the puzzles use', () => {
    for (const [text, verb, noun] of [['read the note', 'read', 'note'], ['look at the clock', 'look', 'clock'], ['open the chest', 'open', 'chest'],
      ['unlock the safe', 'open', 'safe'], ['count the red books', 'count', 'book'], ['check the numbers', 'check', 'number'],
      ['get the big key', 'get', 'key'], ['open the front door', 'open', 'door'], ['look at the shelf', 'look', 'platform']] as const) {
      expect(parseCommand(text), text).toMatchObject({ kind: 'command', verb, noun });
    }
  });
});

describe('first-person investigation', () => {
  it('read walks to the study note, shows its document and records it once in the journal', () => {
    const sim = new Mansion(); place(sim, 'study');
    const state = command(sim, 'read the note');
    expect(state.inspect).toMatchObject({ mode: 'read', target: 'study-note', doc: 'study-note' });
    expect(state.discoveries.study).toContain('read');
    expect(state.rooms.puzzle.read).toEqual(['study-note']);
    expect(Math.hypot(state.player.x - VIEWS['study-note'].stand.x, state.player.z - VIEWS['study-note'].stand.z)).toBeLessThan(.1);
    expect(state.inspect!.eye.y).toBeCloseTo(1.4, 5);
    sim.endInspect();
    expect(command(sim, 'read note').rooms.puzzle.read).toEqual(['study-note']);
  });
  it('looking at a note does not read it: the words stay unread and out of the journal', () => {
    const sim = new Mansion(); place(sim, 'study');
    const state = command(sim, 'look at the note');
    expect(state.inspect).toMatchObject({ mode: 'look', target: 'study-note' });
    expect(state.inspect!.doc).toBeUndefined();
    expect(state.rooms.puzzle.read).toEqual([]);
    expect(state.lastRemark).toContain('いてある');
  });
  it('reading the bookshelf opens the old book and still counts as the study read', () => {
    const sim = new Mansion(); place(sim, 'study');
    const state = command(sim, 'read a book');
    expect(state.inspect).toMatchObject({ mode: 'read', doc: 'old-book' });
    expect(state.discoveries.study).toEqual(['read']);
  });
  it('pauses walking while investigating, and Escape (endInspect) gives the body back', () => {
    const sim = new Mansion(); place(sim, 'study');
    const at = command(sim, 'look at the bookshelf').player;
    sim.move(1, 0); sim.step(1);
    expect(sim.snapshot().player.x).toBeCloseTo(at.x, 5);
    expect(sim.snapshot().inspect).not.toBeNull();
    sim.endInspect();
    expect(sim.snapshot().inspect).toBeNull();
    sim.move(1, 0); sim.step(.5); sim.move(0, 0);
    expect(sim.snapshot().player.x).toBeGreaterThan(at.x + .5);
  });
  it('a new command leaves the first-person view before acting', () => {
    const sim = new Mansion(); place(sim, 'study');
    command(sim, 'look at the bookshelf');
    sim.submit('dance');
    expect(sim.snapshot().inspect).toBeNull();
  });
  it('a bare look is about something close; with nothing close it is a look around', () => {
    const sim = new Mansion(); place(sim, 'hallway', 9, -1.4);
    expect(command(sim, 'look').inspect).toBeNull();
    place(sim, 'hallway', 4, -1.6);
    expect(command(sim, 'look').inspect).toMatchObject({ target: 'clock' });
  });
  it('can look at a person or the dog from where the player stands', () => {
    const sim = new Mansion(); place(sim, 'sitting', 0, -5.6);
    expect(command(sim, 'look at the person').inspect?.mode).toBe('look');
  });
  it('the aquarium numbers are only noted once the glass is clean', () => {
    const sim = new Mansion(); place(sim, 'aquarium');
    let state = command(sim, 'look at the aquarium');
    expect(state.inspect?.target).toBe('aquarium');
    expect(state.discoveries.aquarium).toEqual(['look']);
    expect(state.rooms.puzzle.clues).toEqual([]);
    expect(state.lastRemark).toContain('よごれて');
    command(sim, 'clean the glass');
    state = command(sim, 'look at the fish');
    expect(state.rooms.puzzle.clues).toEqual(['aquarium-numbers']);
  });
});

describe('combination locks', () => {
  it('open chest turns to the dial; a wrong pull rattles, quiet turning says nothing, the right code opens it for good', () => {
    const sim = new Mansion(); place(sim, 'music');
    expect(command(sim, 'open the chest').inspect).toMatchObject({ mode: 'lock', lock: 'chest' });
    sim.drainEvents();
    expect(dial(sim, 'chest', '123', true)).toBe(false);
    expect(sim.drainEvents()).toEqual([]);
    expect(dial(sim, 'chest', '123')).toBe(false);
    expect(sim.snapshot().lastResponseKind).toBe('refused');
    expect(dial(sim, 'safe', LOCKS.safe.code)).toBe(false);
    expect(dial(sim, 'chest', LOCKS.chest.code, true)).toBe(true);
    const state = sim.snapshot();
    expect(state.rooms.puzzle.opened).toEqual(['chest']);
    expect(state.inspect).toMatchObject({ mode: 'look', target: 'chest' });
    sim.endInspect();
    expect(command(sim, 'open chest').lastRemark).toContain('あいている');
    expect(command(sim, 'read the note').inspect).toMatchObject({ mode: 'read', doc: 'clock-note' });
  });
  it('a lock cannot be opened unless the player is turning its dials', () => {
    const sim = new Mansion(); place(sim, 'music');
    expect(dial(sim, 'chest', LOCKS.chest.code)).toBe(false);
    expect(sim.snapshot().rooms.puzzle.opened).toEqual([]);
  });
  it('the note in the chest is not there before the chest is open', () => {
    const sim = new Mansion(); place(sim, 'music');
    expect(command(sim, 'read the note').inspect).toBeNull();
  });
});

describe('the clue chain, start to finish', () => {
  it('note, key, closet, aquarium, chest, clues, safe, soup letter', () => {
    const sim = new Mansion();
    sim.setDifficulty('off');
    place(sim, 'hallway', -4, -1.4);
    let state = command(sim, 'open the front door');
    expect(state.lastResponseKind).toBe('refused');
    expect(state.rooms.puzzle.escaped).toBe(false);
    expect(state.hidden.hallway).toEqual([]);
    expect(command(sim, 'read the sign').inspect?.doc).toBe('door-sign');
    place(sim, 'study'); command(sim, 'read the note');
    solveKey(sim);
    place(sim, 'hallway', 18.5, -1.4);
    expect(command(sim, 'read note').inspect).toBeNull();
    command(sim, 'open door');
    expect(sim.snapshot().lockedDoorOpen).toBe(true);
    expect(command(sim, 'read the note').inspect?.doc).toBe('fish-note');
    place(sim, 'aquarium'); command(sim, 'clean'); command(sim, 'look at the numbers');
    place(sim, 'music'); command(sim, 'open chest');
    expect(dial(sim, 'chest', AQUARIUM_DIGITS.join(''))).toBe(true);
    command(sim, 'read the note');
    place(sim, 'dog');
    expect(command(sim, 'read letter').inspect).toBeNull();
    command(sim, 'open the safe');
    expect(dial(sim, 'safe', LOCKS.safe.code)).toBe(true);
    sim.endInspect();
    state = command(sim, 'read the letter');
    expect(state.inspect).toMatchObject({ mode: 'read', target: 'safe-letter', doc: 'soup-letter' });
    expect(state.rooms.puzzle.bigKey).toBe(false);
    expect(state.key.held).toBe(true);
    place(sim, 'hallway', -4, -1.4);
    sim.drainEvents();
    state = command(sim, 'open door');
    expect(state.rooms.puzzle.escaped).toBe(false);
    expect(sim.drainEvents().some(e => e.type === 'effect' && e.effect === 'chapter-end')).toBe(false);
    expect(state.hidden.hallway).toEqual(['open']);
    expect(state.rooms.puzzle.read).toEqual(['door-sign', 'study-note', 'fish-note', 'clock-note', 'soup-letter']);
    expect(state.rooms.puzzle.clues).toEqual(['aquarium-numbers']);
  });
  it('clues can be used out of order: the safe opens without reading anything', () => {
    const sim = new Mansion(); place(sim, 'dog'); command(sim, 'open safe');
    expect(dial(sim, 'safe', LOCKS.safe.code)).toBe(true);
    sim.endInspect();
    expect(command(sim, 'get key').rooms.puzzle.bigKey).toBe(false);
    expect(command(sim, 'read letter').inspect?.doc).toBe('soup-letter');
    expect(command(sim, 'read letter').rooms.puzzle.read).toEqual(['soup-letter']);
    expect(sim.snapshot().rooms.puzzle.opened).toEqual(['safe']);
  });
  it('reads the dog-room diary independently of the safe', () => {
    const sim = new Mansion(); place(sim, 'dog');
    const state = command(sim, 'read diary');
    expect(state.inspect?.doc).toBe('diary');
    expect(state.rooms.puzzle.opened).toEqual([]);
    expect(state.rooms.puzzle.read).toEqual(['diary']);
  });
  it('"open door" by the closet still means the closet, not the far front door', () => {
    const sim = new Mansion(); place(sim, 'hallway', 18.5, -1.4);
    const state = command(sim, 'open door');
    expect(state.player.x).toBeGreaterThan(17);
    expect(state.lastRemark).toContain('カギ');
  });
});
