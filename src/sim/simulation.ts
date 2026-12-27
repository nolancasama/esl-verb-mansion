import { parseCommand } from '../language/parser';
import { NOUNS } from '../language/vocab';
import { AREAS, areaAt, HIDDEN, LABELS_JA, NORMAL, nounLabel, OBJECTS, PHYSICS, ROOMS, STAIRCASE, type Area, type WorldObject } from '../data/world';
import { CONNECTIONS, connectionsOf, openingCentre } from '../data/architecture';
import { BOOK_COLORS, LOCKS, lookLine, READABLE, VIEWS, type ViewDef } from '../data/puzzles';
import { Remarks, TEXT } from '../data/remarks';
import { ACTIONS, ALIASES, MIMES, type ActionDefinition } from './actions';
import { approachPath, clearAt, distance, surfaceAt, type Point } from './collision';
import { targetFor } from './targets';
import { HIDING, type HidingDef } from '../data/hiding';
import { RESPAWN } from '../data/monster';
import type { Difficulty, HideInspect, HorrorEventType, HorrorSnapshot, PlayerHorror } from './contract';
import { Monster, type MonsterDebug } from './monster';
import { Inhabitants } from './inhabitants';
import { routeBetween, walk } from './navigation';
import { DEEDS, passableFor, deliverBasket, initialRooms, present, putBack, regrowVegetables, type Deed, type DeedWorld, type RoomState } from './deeds';
export type { RoomState } from './deeds';

export type ResponseKind = 'normal' | 'hidden' | 'fun' | 'refused' | 'unknown' | 'clarify' | 'repeat';
export interface SimEvent { type: HorrorEventType | 'discovery' | 'hidden' | 'remark' | 'say' | 'sound' | 'effect' | 'inspect' | 'journal'; text?: string; verb?: string; area?: Area; cue?: string; effect?: string; target?: string }
/** First-person investigation: the camera at the player's eyes, resting on one thing. Movement is paused. */
export type Inspect = Investigation | (HideInspect & { doc?: never; lock?: never });
interface Investigation {
  mode: 'look' | 'read' | 'lock'; target: string;
  eye: { x: number; y: number; z: number }; focus: { x: number; y: number; z: number }; fov: number;
  /** The document being read. */
  doc?: string;
  /** The combination lock being turned. */
  lock?: string;
}
export interface Player extends PlayerHorror { x: number; y: number; z: number; facing: number; action: string | null; clip: string; grounded: boolean }
export interface Dog { area: Area; x: number; z: number; facing: number; mode: string; following: boolean; clip: string }
export interface NPC { id: string; x: number; z: number; facing: number; clip: string; area: Area }
export interface Timeline { verb: string; phase: 'approach' | 'prepare' | 'contact' | 'recover'; progress: number; target: string | null }
export interface Snapshot extends HorrorSnapshot {
  area: Area; player: Player; dog: Dog; box: Point; key: { held: boolean }; lockedDoorOpen: boolean; npcs: NPC[];
  counters: Record<Area, { found: number; total: number }>; hidden: Record<Area, string[]>;
  discoveries: Record<Area, string[]>; lastRemark: string; lastResponseKind: ResponseKind; selected: string | null;
  /** Closest object within arm's walk: the one a bare verb is about. */
  nearby: string | null;
  timeline: Timeline | null; time: number; doors: Record<string, number>;
  props: { ball: { x: number; y: number; z: number } };
  rooms: RoomState;
  inspect: Inspect | null;
}
interface RunningAction {
  verb: string; target?: WorldObject; area: Area; duration: number; elapsed: number; path: Point[];
  pathTime: number; phase: Timeline['phase']; success: boolean; applied: boolean; mime?: boolean;
  start: { x: number; y: number; z: number }; end?: { x: number; y: number; z: number };
  boxStart?: Point; boxEnd?: Point; clip: string;
  travelPath?: Point[];
  npcStarts?: Point[];
  ballGoal?: Point;
  ballSource?: { x: number; y: number; z: number };
  ballCaught?: boolean;
  dogReturn?: Point;
  deed?: Deed;
  /** Room whose collection a success counts for (null: never). */
  credit?: Area | null;
  discovered?: boolean;
  deedPath?: Point[];
}
const emptyRooms = (): Record<Area, string[]> => Object.fromEntries(AREAS.map(area => [area, []])) as unknown as Record<Area, string[]>;
const HOME_FACING: Record<string, number> = { 'npc-a': Math.PI / 2, 'npc-b': -Math.PI / 2 };
/** Where an invited guest stands in the music room. */
const GUEST_SPOT = { x: 9.7, z: -6.1 };
const PERFORMING = /piano|guitar|drum|sing|dance/;
const smooth = (n: number) => n * n * (3 - 2 * n);

/** Headless world. All durations, gravity, reactions and discoveries run at exactly 60 Hz. */
export class Mansion {
  private player: Player = { x: 0, y: 0, z: 6.3, facing: Math.PI, hidden: null, running: false, action: null, clip: 'idle', grounded: true };
  private dog: Dog = { area: 'dog', x: -9.5, z: -12.2, facing: 0, mode: 'idle', following: false, clip: 'idle' };
  private box = { x: -11.1, z: -18.4 };
  private keyHeld = false;
  private doorOpen = false;
  private npcs: NPC[] = [{ id: 'npc-a', x: -10.3, z: 2, facing: Math.PI / 2, clip: 'talk', area: 'sitting' }, { id: 'npc-b', x: -8.7, z: 1.6, facing: -Math.PI / 2, clip: 'talk', area: 'sitting' }];
  private rooms: RoomState = initialRooms();
  private readonly monster = new Monster();
  private readonly inhabitants = new Inhabitants(this.rooms, this.dog, event => this.events.push(event), () => this.stepBack());
  private typing = false;
  private runUntil = 0;
  private nextFootstep = 0;
  private nextRadio = 0;
  private sealed = false;
  /** The invited guest: following the player's trail, visiting the music room, or walking home. */
  private guest = { mode: 'home' as 'home' | 'follow' | 'visit' | 'return', trail: [] as Point[], path: [] as Point[], left: false };
  private readonly world: DeedWorld;
  private discoveries = emptyRooms();
  private hidden = emptyRooms();
  private events: SimEvent[] = [];
  private remarks = new Remarks();
  private lastRemark = '';
  private lastResponseKind: ResponseKind = 'fun';
  private selected: string | null = null;
  private running: RunningAction | null = null;
  private movement = { x: 0, z: 0 };
  private lastMovement = { x: 0, z: -1 };
  private movementAge = Infinity;
  private velocityY = 0;
  private jumpVector = { x: 0, z: 0 };
  private trail: Point[] = [];
  private dogActionPath: Point[] = [];
  private ball = { x: 6, y: .16, z: -7.5 };
  private time = 0;
  private accumulator = 0;
  private seated = false;
  private inspecting: Inspect | null = null;
  private doors: Record<string, number> = Object.fromEntries(CONNECTIONS.map(k => [k.id, 0]));

  constructor() {
    this.inhabitants.objects = () => this.objects();
    const self = this;
    this.world = {
      get rooms() { return self.rooms; },
      get time() { return self.time; },
      say: (text, target) => { self.events.push({ type: 'say', text, target }); },
      effect: (effect, target) => { self.events.push({ type: 'effect', effect, target }); },
      cooked: () => self.inhabitants.cooked(),
      offerFlower: () => self.inhabitants.offerFlower(),
      serveGhost: () => self.inhabitants.serveGhost(),
      canClearVines: () => self.inhabitants.canClearVines(),
      clearVines: () => self.inhabitants.clearVines(),
      chapterEnd: () => self.monster.rest(),
      guest: (id, clip) => {
        const npc = self.npcs.find(n => n.id === id);
        if (npc) { npc.clip = clip; npc.facing = Math.atan2(self.player.x - npc.x, self.player.z - npc.z); }
      },
    };
  }
  objects(): WorldObject[] {
    return OBJECTS.filter(o => !(o.id === 'key' && this.keyHeld) && !(o.id === 'closet-note' && !this.doorOpen) && present(o, this.rooms)).map(o => {
      if (o.id === 'box') return { ...o, ...this.box };
      if (o.id === 'dog') return { ...o, x: this.dog.x, z: this.dog.z, area: this.dog.area };
      const npc = this.npcs.find(n => n.id === o.id);
      // A guest who is out and about steps aside like the dog, so a doorway is never blocked.
      return npc ? { ...o, x: npc.x, z: npc.z, area: npc.area, solid: npc.id !== this.rooms.invited } : this.inhabitants.worldObject(o);
    });
  }
  /** People at home in the sitting room (an invited guest is elsewhere). */
  private homeNpcs(): NPC[] { return this.npcs.filter(n => n.id !== this.rooms.invited); }
  snapshot(): Snapshot {
    const counters = {} as Snapshot['counters'];
    for (const area of Object.keys(NORMAL) as Area[]) counters[area] = { found: this.discoveries[area].length, total: NORMAL[area].length };
    return JSON.parse(JSON.stringify({ area: this.area, player: this.player, dog: this.dog, box: this.box, key: { held: this.keyHeld }, lockedDoorOpen: this.doorOpen, npcs: this.npcs,
      counters, hidden: this.hidden, discoveries: this.discoveries, lastRemark: this.lastRemark, lastResponseKind: this.lastResponseKind, selected: this.selected, nearby: this.nearest(1.6)?.id ?? null,
      timeline: this.running ? { verb: this.running.verb, target: this.running.target?.id ?? null, phase: this.running.phase, progress: this.running.elapsed / this.running.duration } : null,
      monster: this.monster.view, caught: this.monster.caught, inhabitants: this.inhabitants.views,
      time: this.time, doors: this.doors, props: { ball: this.ball }, rooms: this.rooms, inspect: this.inspecting }));
  }
  private get area(): Area { return areaAt(this.player.x, this.player.z); }
  drainEvents(): SimEvent[] { const events = this.events; this.events = []; return events; }
  setTyping(focused: boolean): void { this.typing = focused; }
  setDifficulty(d: Difficulty): void { this.monster.setDifficulty(d); }
  debugMonster(state: MonsterDebug): void { this.monster.debug(state); }
  select(id: string | null): void { if (this.monster.caught !== null) return; this.selected = this.objects().some(o => o.id === id && o.area === this.area) ? id : null; }
  /** Test placement relocates only the player; it never changes objects or grants progress. */
  place(area: Area, x: number, z: number): void {
    if (!ROOMS[area] || areaAt(x, z) !== area || !clearAt(x, z, 0, this.objects())) throw new Error('Unsafe test placement');
    this.running = null; this.inspecting = null; this.seated = false; this.velocityY = 0; this.player = { ...this.player, hidden: null, x, z, y: 0, grounded: true, action: null, clip: 'idle' }; this.move(0, 0); this.selected = null;
    // A test teleport is not a trail segment. Route a following dog through doors normally.
    if (this.dog.following) this.trail = this.route(this.dog, this.player);
    this.inhabitants.relocate(this.player);
  }
  move(x: number, z: number): void {
    if (this.monster.caught !== null) return;
    // While investigating, the body stays put; the arrow keys look around instead (in the view).
    if (this.inspecting) { this.movement = { x: 0, z: 0 }; return; }
    const length = Math.hypot(x, z);
    this.movement = length > 1 ? { x: x / length, z: z / length } : { x, z };
    if (length) {
      this.lastMovement = { ...this.movement }; this.movementAge = 0;
      if (this.running?.phase === 'approach' || this.running?.mime || this.running?.deed?.persistent) this.cancelAction();
      if (this.seated) { this.standUp(); this.player.clip = 'idle'; }
    }
  }
  submit(text: string): void {
    if (this.monster.caught !== null) return;
    const parsed = parseCommand(text);
    if (parsed.kind === 'empty') return;
    if (this.player.hidden) {
      if (parsed.kind === 'command' && parsed.verb === 'come out') this.endInspect();
      else if (parsed.kind === 'command' && parsed.verb === 'listen') this.listen();
      else if (parsed.kind === 'command' && ['look', 'wait', 'watch'].includes(parsed.verb)) this.remark('……しずかに まっていよう。', 'fun');
      else this.remark('いまは かくれているよ。', 'refused');
      return;
    }
    if (this.running) { this.remark(TEXT.busy, 'refused'); return; }
    // A new command always returns to the normal view first.
    this.endInspect();
    if (parsed.kind !== 'command') {
      this.remark(parsed.kind === 'japanese' ? TEXT.japanese : parsed.kind === 'ambiguous-spelling' ? TEXT.spelling : parsed.kind === 'unknown' ? TEXT.unknown : parsed.kind === 'unknown-noun' ? 'どれのことかな？ 名前をたしかめてね。' : 'ひとつだけ、入力してね。', parsed.kind === 'japanese' || parsed.kind === 'unknown' || parsed.kind === 'ambiguous-spelling' ? 'unknown' : 'clarify'); return;
    }
    const { noun } = parsed;
    let verb = ALIASES[parsed.verb] ?? parsed.verb;
    if (['grab', 'hold', 'have'].includes(verb) && !this.keyHeld && this.area === 'storage' && (noun === 'key' || !noun && this.selected === 'key')) verb = 'get';
    if (verb === 'run') {
      this.standUp();
      this.player.running = true;
      this.player.clip = 'run';
      this.runUntil = this.time + 6;
      this.events.push({ type: 'sound', cue: 'run' });
      this.remark(this.remarks.choose(verb, this.nearest(2)?.kind, this.area), 'fun');
      return;
    }
    if (verb === 'hide') { this.hide(noun); return; }
    const objects = this.objects().filter(o => o.area === this.area);
    const color = noun === 'book' && BOOK_COLORS.some(c => c === parsed.color) ? undefined : parsed.color;
    if (color && !objects.some(o => o.color === color && (!noun || o.kind === noun || o.names?.includes(noun)))) {
      this.remark('その いろの ものは ここに ないね。', 'refused');
      return;
    }
    const deed = this.chooseDeed(verb, noun, color);
    if (deed === 'clarify') return;
    if (deed) { if (parsed.corrected) this.events.push({ type: 'say', text: parsed.corrected }); this.startDeed(deed.deed, deed.target); return; }
    if ((verb === 'join' || verb === 'listen') && this.area === 'sitting' && this.rooms.invited) { this.mime(verb, 'shrug'); this.remark('いまは、ひとりしか いないね。', 'refused'); return; }
    if (verb === 'wait' && (!noun || noun === 'person') && objects.some(o =>
      o.kind === 'person' && o.capabilities.includes('follower') && (!this.selected || o.id === this.selected))) verb = 'stay';
    const definition = ACTIONS[verb] ?? { duration: 1 };
    const feedingDog = verb === 'feed' && (!noun || ['dog', 'food', 'bowl'].includes(noun)) && (!this.selected || ['dog', 'food', 'bowl'].includes(objects.find(o => o.id === this.selected)?.kind ?? ''));
    const candidates = objects.filter(o => {
      if (color && o.color !== color) return false;
      if (verb === 'join' || verb === 'listen') return o.capabilities.includes(definition.capability!);
      // The dog already follows: a bare "come" is for the person standing here.
      if (verb === 'come' && !noun && !this.selected && o.kind === 'dog' && this.dog.following && objects.some(p => p.kind === 'person' && p.capabilities.includes('follower'))) return false;
      return !['come', 'stay'].includes(verb) || !noun || o.capabilities.includes('follower');
    });
    const result = targetFor(definition, candidates, this.player, feedingDog ? 'bowl' : noun, feedingDog ? null : this.selected);
    if (result.kind === 'clarify') { this.clarify(result.targets); return; }
    const target = result.target;
    if (verb === 'listen' && !noun && !target?.capabilities.includes('listenable')) { this.listen(); return; }
    if (verb === 'stay' && !noun && !target) verb = 'wait';
    if (parsed.corrected) this.events.push({ type: 'say', text: parsed.corrected });
    // A bare verb is about whatever is close by, even when that thing cannot do it: that is where the jokes are.
    const context = target ?? (noun ? undefined : this.nearest(2));
    const contextKind = context?.kind ?? noun;
    const rough = verb === 'kick' || verb === 'hit';
    if (rough && (contextKind === 'dog' || contextKind === 'person')) {
      this.mime(verb, 'shake', context); this.remark(contextKind === 'dog' ? TEXT.gentleDog : TEXT.gentlePerson, 'refused'); return;
    }
    if (verb === 'stand') this.standUp();
    const impossible = !ACTIONS[verb] || (rough ? context?.kind !== 'box' : !!definition.capability && !target?.capabilities.includes(definition.capability));
    if (impossible) {
      const mime = MIMES[verb];
      this.mime(verb, mime?.clip ?? 'shrug', context);
      this.remark(this.remarks.choose(verb, contextKind, this.area), mime?.fun ? 'fun' : 'refused');
      return;
    }
    if (verb === 'feed' && (this.dog.area !== this.area || !objects.some(o => o.kind === 'food'))) { this.remark('おなかのすいた子と、えさはどこかな。', 'refused'); return; }
    if (verb === 'play' && this.area !== 'sitting' && !objects.some(o => o.kind === 'ball')) { this.remark('あそぶものがないね。', 'refused'); return; }
    if ((verb === 'push' || verb === 'pull') && this.player.y > .1) { this.remark('まず、ゆかにおりよう。', 'refused'); return; }
    if (target && definition.approach && distance(this.player, target) - Math.max(target.width, target.depth) / 2 > PHYSICS.approachLimit) { this.remark(TEXT.distant, 'refused'); return; }
    if (this.seated && verb !== 'sit') this.standUp();
    this.begin(verb, definition, rough ? context : target, true, verb === 'talk' && target?.kind === 'dog' ? 'talk-dog' : definition.clip ?? verb);
    if (this.running && ['look', 'swim', 'fly', 'dance', 'sing', 'think', 'read', 'study', 'lift', 'kick', 'hit'].includes(verb)) this.remark(this.remarks.choose(verb, contextKind, this.area), 'fun');
  }
  private listen(): void {
    const { text, direction } = this.monster.listen(this.player);
    if (!this.player.hidden) {
      this.standUp();
      this.mime('listen', 'listen');
    }
    this.remark(text, 'fun');
    this.events.push({ type: 'effect', effect: 'listen', text: direction });
  }

  private hide(noun?: string): void {
    const objects = this.objects();
    const places = HIDING.filter(h => h.area === this.area && (!h.needs || this.doorOpen));
    const matches = places.filter(h => {
      const o = objects.find(o => o.id === h.object)!;
      return !noun || o.kind === noun || o.names?.includes(noun);
    });
    const chosen = (!noun && matches.find(h => h.object === this.selected)) ||
      matches.sort((a, b) => distance(this.player, a.entry) - distance(this.player, b.entry))[0];
    if (!chosen) { this.remark('ここには かくれられないね。', 'refused'); return; }
    const target = objects.find(o => o.id === chosen.object)!;
    this.startDeed({ verb: 'hide', area: this.area, kinds: [target.kind], stand: chosen.entry,
      clip: chosen.clip, duration: 1.2, credit: null, cue: 'hide-in', applyAt: 1,
      apply: () => this.enterHiding(chosen) }, target);
  }

  private enterHiding(h: HidingDef): void {
    this.monster.hide(h);
    const { eye, yaw, pitch, style, fov, yawRange, pitchRange } = h;
    const focus = { x: eye.x + 3 * Math.cos(pitch) * Math.sin(yaw), y: eye.y + 3 * Math.sin(pitch),
      z: eye.z + 3 * Math.cos(pitch) * Math.cos(yaw) };
    this.inspecting = { mode: 'hide', target: h.object, hide: h.id, style, eye: { ...eye }, focus, fov, yawRange, pitchRange };
    Object.assign(this.player, h.hidden, { hidden: h.id, facing: yaw });
    this.movement = { x: 0, z: 0 };
    this.events.push({ type: 'inspect', target: h.object, text: 'hide' });
    this.remark('……しずかに していよう。', 'fun');
  }

  private clarify(targets: WorldObject[]): void {
    this.remark(`どれに？ ${targets.map(o => `${NOUNS.find(n => n.id === o.kind)?.ja ?? LABELS_JA[o.kind] ?? o.kind} / ${nounLabel(o.kind)}`).join('、')}`, 'clarify');
  }
  /** The deed variant for this verb here, and what it acts on. A named or selected thing wins; otherwise the nearest. */
  private chooseDeed(verb: string, noun?: string, color?: string): { deed: Deed; target?: WorldObject } | 'clarify' | null {
    const variants = DEEDS.filter(d => d.verb === verb && (d.area === this.area || d.area === 'any') && (!d.when || d.when(this.world)));
    if (!variants.length) return null;
    const objects = this.objects().filter(o => o.area === this.area);
    const named = (o: WorldObject, word: string) => o.kind === word || !!o.names?.includes(word);
    const gather = (useSelection: boolean) => {
      const pairs: { deed: Deed; target?: WorldObject; gap: number }[] = [];
      for (const deed of variants) {
        if (!deed.kinds.length) { if ((!noun || deed.about?.includes(noun)) && !pairs.some(p => p.deed === deed)) pairs.push({ deed, gap: 0 }); continue; }
        const own = noun && !deed.about?.includes(noun) ? noun : undefined;
        const anything = deed.kinds[0] === '*';
        for (const o of objects) {
          if (color && o.color !== color) continue;
          if (!(anything ? o.kind !== 'rug' : deed.kinds.includes(o.kind)) || (own ? !named(o, own) : useSelection && this.selected && o.id !== this.selected)) continue;
          const gap = Math.max(0, distance(this.player, o) - Math.max(o.width, o.depth) / 2);
          const implicit = !own && !(useSelection && this.selected);
          const range = deed.range;
          if ((range !== undefined && gap > range) || (implicit && deed.near !== undefined && gap > deed.near)) continue;
          pairs.push({ deed, target: o, gap });
        }
      }
      return pairs.sort((a, b) => a.gap - b.gap);
    };
    let pairs = gather(true);
    if (!pairs.length && !noun && this.selected) pairs = gather(false);
    if (verb === 'pick' && !noun && !color && !this.selected) {
      const usable = pairs.filter(p => !p.deed.needs?.(this.world, p.target));
      if (usable.length) pairs = usable;
    }
    if (verb === 'open' && (noun === 'door' || !noun && !this.selected) && pairs.length) {
      const closet = objects.find(o => o.id === 'locked-door');
      if (closet && distance(this.player, closet) < distance(this.player, pairs[0].target!)) return null;
    }
    // A thing that is what the word says beats a thing that is only also called that ("note": a note, not the notebook).
    const exact = pairs.filter(p => p.target?.kind === noun);
    if (exact.length) pairs = exact;
    if (!pairs.length) return null;
    const [first, second] = pairs;
    if (second && second.deed !== first.deed && second.target && first.target && second.target.kind !== first.target.kind && second.gap - first.gap < .15) {
      this.clarify([first.target, second.target]); return 'clarify';
    }
    return first;
  }
  private startDeed(deed: Deed, target?: WorldObject): void {
    const reason = deed.needs?.(this.world, target);
    if (reason) { this.mime(deed.verb, 'shrug', target); this.remark(reason, 'refused'); return; }
    const goal = this.deedSpot(deed, target);
    // Deeds walk anywhere within the room; only a person elsewhere in a long room is "too far".
    if (goal && distance(this.player, goal) > Math.max(ROOMS[this.area].x2 - ROOMS[this.area].x1, ROOMS[this.area].z2 - ROOMS[this.area].z1)) { this.remark(TEXT.distant, 'refused'); return; }
    if (this.seated) this.standUp();
    if (!this.player.grounded || this.player.y > .1) { this.remark('まず、ゆかにおりよう。', 'refused'); return; }
    const clip = (target && deed.clips?.[target.kind]) ?? deed.clip;
    const a: RunningAction = { verb: deed.verb, deed, target, area: this.area, credit: deed.credit === undefined ? this.area : deed.credit, duration: deed.duration, elapsed: 0, path: [], pathTime: 0, phase: 'prepare', success: true, applied: false, start: { ...this.player }, clip };
    this.running = a; this.player.action = deed.verb; this.lastResponseKind = 'fun';
    if (goal && distance(this.player, goal) > .1) {
      const path = approachPath(this.player, goal, 0, this.objects(), this.area, areaAt);
      if (!path) { this.cancelAction(); this.remark(TEXT.path, 'refused'); return; }
      a.path = path; a.phase = 'approach'; this.player.clip = 'walk';
    } else this.ready(a);
  }
  /** Where to stand for a deed: a fixed spot, a side of the object, or beside a person. */
  private deedSpot(deed: Deed, target?: WorldObject): Point | undefined {
    if (deed.inspect && target) return this.viewFor(target).stand;
    if (deed.stand) return deed.stand;
    if (!target || !deed.side) return undefined;
    const side = typeof deed.side === 'string' ? deed.side : deed.side[target.kind] ?? 'here';
    const gap = .35;
    switch (side) {
      case 'east': return { x: target.x + target.width / 2 + gap, z: target.z };
      case 'west': return { x: target.x - target.width / 2 - gap, z: target.z };
      case 'north': return { x: target.x, z: target.z - target.depth / 2 - gap };
      case 'south': return { x: target.x, z: target.z + target.depth / 2 + gap };
      case 'beside': return this.besidePoint(target, .6) ?? this.edgePoint(target, .6);
      default: return undefined;
    }
  }
  private nearest(range: number): WorldObject | undefined {
    const gap = (o: WorldObject) => Math.max(0, distance(this.player, o) - Math.max(o.width, o.depth) / 2);
    return this.objects().filter(o => o.area === this.area && o.kind !== 'rug' && gap(o) <= range).sort((a, b) => gap(a) - gap(b))[0];
  }
  /** A short gesture with no effect on the world. Walking interrupts it. */
  private mime(verb: string, clip: string, about?: WorldObject): void {
    if (this.seated || !this.player.grounded) return;
    if (about) this.face(about);
    this.running = { verb, target: about, area: this.area, duration: clip === 'sit-floor' ? 1.8 : 1.3, elapsed: 0, path: [], pathTime: 0, phase: 'prepare', success: false, applied: false, mime: true, start: { ...this.player }, clip };
    this.player.action = verb; this.player.clip = clip;
  }
  private begin(verb: string, def: ActionDefinition, target: WorldObject | undefined, success: boolean, clip: string): void {
    const a: RunningAction = { verb, target, area: this.area, duration: def.duration, elapsed: 0, path: [], pathTime: 0, phase: 'prepare', success, applied: false, start: { x: this.player.x, y: this.player.y, z: this.player.z }, clip };
    this.running = a; this.player.action = verb; this.player.clip = clip;
    this.lastResponseKind = 'fun';
    if (target) this.face(target);
    if (verb === 'get') {
      a.success = !!target && target.height - this.player.y <= PHYSICS.handHeight && distance(this.player, target) <= PHYSICS.handReach;
      if (!a.success) { a.clip = this.player.clip = 'get-failed'; this.remark(target && target.height - this.player.y <= PHYSICS.handHeight ? TEXT.aside : TEXT.high, 'refused'); }
    }
    if (verb === 'open' && !this.keyHeld) { a.success = false; this.remark(TEXT.locked, 'refused'); }
    if (verb === 'climb') {
      if (!target || target.height - this.player.y > PHYSICS.climbReach || target.height <= this.player.y + .05) { a.success = false; a.clip = this.player.clip = 'get-failed'; this.remark(TEXT.high, 'refused'); return; }
      const edge = this.edgePoint(target, .27);
      if (this.player.y > .1 && distance(this.player, edge) > PHYSICS.climbDistance) { a.success = false; this.remark(TEXT.distant, 'refused'); return; }
      a.end = { x: target.x + (edge.x - target.x) * .2, z: target.z + (edge.z - target.z) * .2, y: target.height };
    }
    if (verb === 'jump') {
      if (!this.player.grounded) { a.success = false; return; }
      let direction = this.movementAge < .35 ? this.lastMovement : { x: 0, z: 0 };
      const box = this.objects().find(o => o.id === 'box')!;
      if (this.area === 'storage' && distance(this.player, box) < 1.5 && !Math.hypot(direction.x, direction.z)) {
        const d = distance(this.player, box); direction = { x: (box.x - this.player.x) / d, z: (box.z - this.player.z) / d };
      }
      this.jumpVector = { x: direction.x * 1.9, z: direction.z * 1.9 }; this.velocityY = Math.sqrt(2 * PHYSICS.gravity * PHYSICS.jumpHeight); this.player.grounded = false;
    }
    if (verb === 'come' && target?.kind === 'dog') { this.dog.following = true; this.dog.mode = 'follow'; this.trail = this.route(this.dog, this.player); }
    if (verb === 'stay' && target?.kind === 'dog') { this.dog.following = false; this.dog.mode = 'stay'; this.trail = []; }
    if (def.approach && target && a.success) {
      const approachObject = verb === 'feed' ? this.objects().find(o => o.kind === 'food' && o.area === this.area)! : target;
      const living = target.kind === 'dog' || target.kind === 'person';
      const gap = living && verb !== 'feed' ? (verb === 'love' || verb === 'touch' ? .4 : .6) : .28;
      let goal = this.edgePoint(approachObject, gap);
      // Chairs and the sock closet are used from the front, the way they face.
      if (verb === 'open') { const f = target.facing ?? 0, out = (Math.abs(Math.sin(f)) > .5 ? target.width : target.depth) / 2 + .28; goal = { x: target.x + Math.sin(f) * out, z: target.z + Math.cos(f) * out }; }
      if (verb === 'sit') { const f = target.facing ?? 0, out = (Math.abs(Math.sin(f)) > .5 ? target.width : target.depth) / 2 + .28; goal = { x: target.x + Math.sin(f) * out, z: target.z + Math.cos(f) * out }; }
      if (living && verb !== 'feed') goal = this.besidePoint(target, gap) ?? goal;
      if (!clearAt(goal.x, goal.z, this.player.y, this.objects())) {
        const choices = [
          { x: approachObject.x, z: approachObject.z + approachObject.depth / 2 + gap },
          { x: approachObject.x, z: approachObject.z - approachObject.depth / 2 - gap },
          { x: approachObject.x + approachObject.width / 2 + gap, z: approachObject.z },
          { x: approachObject.x - approachObject.width / 2 - gap, z: approachObject.z },
        ].filter(p => clearAt(p.x, p.z, this.player.y, this.objects())).sort((u, v) => distance(u, this.player) - distance(v, this.player));
        if (choices[0]) goal = choices[0];
      }
      if (verb === 'join') {
        const group = this.npcs;
        goal = { x: (group[0].x + group[1].x) / 2, z: (group[0].z + group[1].z) / 2 + 1.1 };
      }
      if (verb === 'listen') goal = { x: (this.npcs[0].x + this.npcs[1].x) / 2, z: (this.npcs[0].z + this.npcs[1].z) / 2 + 1.75 };
      if (verb === 'push' || verb === 'pull') {
        const faces = this.boxFaces(target).filter(p => clearAt(p.x, p.z, 0, this.objects())).sort((u, v) => distance(u, this.player) - distance(v, this.player));
        if (!faces.length) { this.cancelAction(); this.remark(TEXT.path, 'refused'); return; }
        goal = faces[0];
      }
      // Climbing from a top must never approach across an unsupported gap.
      const needsPath = distance(this.player, goal) > .1 && !(verb === 'climb' && this.player.y > .1) && !(verb === 'sit' && this.seated);
      if (needsPath) {
        const path = approachPath(this.player, goal, this.player.y, this.objects(), this.area, areaAt);
        if (!path) { this.cancelAction(); this.remark(TEXT.path, 'refused'); return; }
        a.path = path; a.phase = 'approach'; this.player.clip = 'walk';
      } else this.ready(a);
    } else this.ready(a);
  }
  private ready(a: RunningAction): void {
    a.start = { x: this.player.x, y: this.player.y, z: this.player.z }; a.phase = 'prepare'; this.player.clip = a.clip;
    if (a.target) this.face(a.target);
    if (a.deed) {
      const seat = a.deed.seat ? this.objects().find(o => o.id === a.deed!.seat) : undefined;
      if (seat) { a.end = { x: seat.x, z: seat.z, y: 0 }; this.player.facing = seat.facing ?? 0; }
      if (a.deed.facing !== undefined) this.player.facing = a.deed.facing;
      const line = a.deed.line?.(this.world, a.target);
      if (line) this.remark(line, 'fun');
      return;
    }
    if (a.verb === 'listen') this.face({ x: (this.npcs[0].x + this.npcs[1].x) / 2, z: (this.npcs[0].z + this.npcs[1].z) / 2 });
    if (a.verb === 'sit') this.player.facing = a.target?.facing ?? 0;
    if (a.target?.kind === 'dog' && a.verb !== 'feed') this.dog.facing = Math.atan2(this.player.x - this.dog.x, this.player.z - this.dog.z);
    if ((a.verb === 'push' || a.verb === 'pull') && a.target) this.prepareBox(a);
    if (a.verb === 'sit' && a.target) { const f = a.target.facing ?? 0; a.end = { x: a.target.x + Math.sin(f) * .13, z: a.target.z + Math.cos(f) * .13, y: 0 }; }
    if (a.verb === 'feed' && a.target) {
      const bowl = a.target;
      const goal = { x: bowl.x, z: bowl.z + bowl.depth / 2 + .28 };
      a.travelPath = approachPath(this.player, goal, 0, this.objects(), this.area, areaAt) ?? undefined;
      if (!a.travelPath) { a.success = false; this.remark(TEXT.path, 'refused'); }
    }
    if (a.verb === 'join') a.npcStarts = this.npcs.map(n => ({ x: n.x, z: n.z }));
    if (a.verb === 'play') {
      const source = this.area === 'sitting' ? this.homeNpcs()[0] : this.player;
      const facing = Math.atan2(this.dog.x - source.x, this.dog.z - source.z);
      if (this.area === 'sitting') this.homeNpcs()[0].facing = facing;
      const dx = Math.sin(facing), dz = Math.cos(facing);
      a.ballSource = { x: source.x + dx * .35, y: 1, z: source.z + dz * .35 };
      const candidates = [{ x: source.x + dx * 2.05, z: source.z + dz * 2.05 }, { x: source.x + 1.7, z: source.z }, { x: source.x - 1.7, z: source.z }];
      a.ballGoal = candidates.find(p => areaAt(p.x, p.z) === this.area && clearAt(p.x, p.z, 0, this.objects(), 'dog', .16));
    }
  }
  private boxFaces(box: WorldObject): Point[] {
    const offset = box.width / 2 + .28;
    return [{ x: box.x + offset, z: box.z }, { x: box.x - offset, z: box.z }, { x: box.x, z: box.z + offset }, { x: box.x, z: box.z - offset }];
  }
  /** Stand left or right of someone, so the fixed camera sees both partners. Avoids squeezing between two people. */
  private besidePoint(target: WorldObject, gap: number): Point | undefined {
    const others = this.objects().filter(o => o.kind === 'person' && o.id !== target.id && o.area === this.area);
    const cost = (p: Point) => distance(p, this.player) + (others.some(o => distance(o, p) < 1.2) ? 5 : 0);
    return [1, -1].map(side => ({ x: target.x + side * (target.width / 2 + gap), z: target.z }))
      .filter(p => areaAt(p.x, p.z) === this.area && clearAt(p.x, p.z, this.player.y, this.objects()))
      .sort((a, b) => cost(a) - cost(b))
      .find(p => distance(p, this.player) < .1 || approachPath(this.player, p, this.player.y, this.objects(), this.area, areaAt));
  }
  private edgePoint(target: WorldObject, gap: number): Point {
    const dx = this.player.x - target.x, dz = this.player.z - target.z;
    if (Math.abs(dx / target.width) > Math.abs(dz / target.depth)) return { x: target.x + Math.sign(dx || 1) * (target.width / 2 + gap), z: target.z };
    return { x: target.x, z: target.z + Math.sign(dz || 1) * (target.depth / 2 + gap) };
  }
  private prepareBox(a: RunningAction): void {
    const dx = this.box.x - this.player.x, dz = this.box.z - this.player.z;
    const dir = Math.abs(dx) > Math.abs(dz) ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dz) };
    if (a.verb === 'pull') { dir.x *= -1; dir.z *= -1; }
    const others = this.objects().filter(o => !['box', 'key', 'dog'].includes(o.id));
    let travel = 0;
    for (let i = 1; i <= 60; i++) {
      const n = i * PHYSICS.boxStep / 60;
      const bx = this.box.x + dir.x * n, bz = this.box.z + dir.z * n;
      const px = this.player.x + dir.x * n, pz = this.player.z + dir.z * n;
      const room = ROOMS.storage;
      const bounds = bx >= room.x1 + .45 && bx <= room.x2 - .45 && bz >= room.z1 + .45 && bz <= room.z2 - .45;
      // The box never enters the clear zone in front of any storage-room doorway, so a door can never be blocked.
      const doorway = connectionsOf('storage').some(k => {
        const along = k.axis === 'x' ? bx : bz, across = k.axis === 'x' ? bz : bx;
        return Math.abs(along - k.at) < k.width / 2 + .75 && Math.abs(across - k.line) < 1.65;
      });
      const boxBlocked = others.some(o => o.area === 'storage' && Math.abs(bx - o.x) < (.9 + o.width) / 2 - 1e-7 && Math.abs(bz - o.z) < (.9 + o.depth) / 2 - 1e-7);
      if (!bounds || doorway || boxBlocked || !clearAt(px, pz, 0, others)) break;
      travel = n;
    }
    a.boxStart = { ...this.box }; a.boxEnd = { x: this.box.x + dir.x * travel, z: this.box.z + dir.z * travel };
    a.end = { x: this.player.x + dir.x * travel, z: this.player.z + dir.z * travel, y: 0 };
    if (travel < .005) { a.success = false; a.clip = this.player.clip = 'strain'; this.remark(TEXT.blocked, 'refused'); }
  }
  /** Test support: the walking route the player would take to a point (doorways, around furniture). Changes nothing. */
  planRoute(x: number, z: number): Point[] { return routeBetween(this.player, { x, z }, passableFor(this.rooms), this.objects()); }
  /** A walking route for companions through open doorways and around furniture. */
  private route(from: Point, to: Point): Point[] { return routeBetween(from, to, passableFor(this.rooms), this.objects(), 'dog'); }
  private face(target: Point): void { this.player.facing = Math.atan2(target.x - this.player.x, target.z - this.player.z); }
  private standUp(): void {
    if (!this.seated) return;
    this.seated = false;
    const chair = this.objects().find(o => o.capabilities.includes('sittable') && distance(this.player, o) < .5);
    if (chair) {
      const f = chair.facing ?? 0, out = Math.max(chair.width, chair.depth) / 2 + .4;
      for (const p of [{ x: chair.x + Math.sin(f) * out, z: chair.z + Math.cos(f) * out }, { x: chair.x, z: chair.z + out }, { x: chair.x + out, z: chair.z }, { x: chair.x - out, z: chair.z }, { x: chair.x, z: chair.z - out }]) {
        if (clearAt(p.x, p.z, 0, this.objects())) { this.player.x = p.x; this.player.z = p.z; break; }
      }
    }
  }
  private remark(text: string, kind: ResponseKind): void { this.lastRemark = text; this.lastResponseKind = kind; this.events.push({ type: 'remark', text }); }
  private cancelAction(): void {
    // Walking away from a seated deed (watching from the bench) gets up first.
    const a = this.running;
    if (a?.deed?.seat && a.phase !== 'approach') { this.player.x = a.start.x; this.player.z = a.start.z; }
    this.running = null; this.player.action = null; this.player.clip = 'idle';
  }
  step(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    this.accumulator += seconds;
    while (this.accumulator + 1e-9 >= PHYSICS.tick) { this.tick(); this.accumulator -= PHYSICS.tick; }
  }
  private stepBack(): void {
    for (let i = 0; i < 16; i++) this.translate(-.05 * Math.sin(this.player.facing), -.05 * Math.cos(this.player.facing));
    this.player.facing += Math.PI;
  }

  private respawn(): void {
    this.closeInspect();
    putBack(this.rooms);
    this.runUntil = this.nextFootstep = 0;
    this.player.running = false;
    this.dog.following = false;
    this.dog.mode = 'stay';
    this.dog.clip = 'sit';
    this.trail = [];
    this.dogActionPath = [];
    this.inhabitants.caught();
    this.place(RESPAWN.area, RESPAWN.x, RESPAWN.z);
    this.player.facing = RESPAWN.facing;
    this.movementAge = Infinity;
    this.jumpVector = { x: 0, z: 0 };
    if (this.rooms.invited) {
      const npc = this.npcs.find(n => n.id === this.rooms.invited)!;
      this.guest.mode = 'return';
      this.guest.path = this.route(npc, OBJECTS.find(o => o.id === npc.id)!);
    }
  }

  private advanceMonster(moved: boolean): void {
    if (moved && this.player.running && !this.player.hidden && this.time >= this.nextFootstep) {
      this.monster.noise('run', this.player);
      this.nextFootstep = this.time + 1;
    }
    if (this.rooms.music.radio && this.time >= this.nextRadio) {
      this.monster.noise('radio', OBJECTS.find(o => o.id === 'radio')!);
      this.nextRadio = this.time + 1;
    }
    const before = this.monster.view.threat;
    this.monster.tick({ player: this.player, time: this.time, keyHeld: this.keyHeld, chapterEnded: this.rooms.puzzle.stairsOpen, open: passableFor(this.rooms),
      typing: this.typing || (!!this.inspecting && this.inspecting.mode !== 'hide'), objects: () => this.objects(), events: this.events,
      remark: text => this.remark(text, 'fun'), respawn: () => this.respawn() });
    if (this.monster.caught !== null) {
      if (this.running) this.cancelAction();
      this.movement = { x: 0, z: 0 };
      this.player.clip = 'scared';
    } else if (this.dog.following && before < 2 && this.monster.view.threat >= 2) {
      this.events.push({ type: 'say', target: 'dog', text: 'ウゥ……！' });
    }
  }

  private tick(): void {
    const dt = PHYSICS.tick; this.time += dt; this.movementAge += dt;
    if (!this.sealed && this.time + 1e-9 >= .4) {
      this.sealed = true;
      this.events.push({ type: 'effect', effect: 'seal', target: 'front-door' }, { type: 'sound', cue: 'slam' });
      const slam = 'バタン！ ……げんかんの ドアが しまった！';
      if (!this.lastRemark) this.remark(slam, 'fun');
      else this.events.push({ type: 'remark', text: slam });
    }
    this.player.running = this.time + 1e-9 < this.runUntil;
    const old = { x: this.player.x, z: this.player.z }, oldArea = this.area;
    if (this.monster.caught !== null) { this.advanceMonster(false); return; }
    if (this.running) this.advanceAction(this.running);
    if (!this.player.hidden && (!this.running || this.running.verb === 'jump')) {
      const airborne = !this.player.grounded;
      const jumping = airborne && this.running?.verb === 'jump';
      const vector = jumping ? this.jumpVector : this.movement;
      const speed = jumping ? 1 : this.player.running ? 3.8 : PHYSICS.speed;
      this.translate(vector.x * speed * dt, vector.z * speed * dt);
      if (!airborne && !this.running) this.player.clip = this.seated ? 'sit' : Math.hypot(vector.x, vector.z) > 0 ? (this.player.running ? 'run' : 'walk') : 'idle';
    }
    if (!this.player.hidden && !(this.running && ['climb', 'sit'].includes(this.running.verb) && this.running.success)) this.gravity();
    const moved = !this.player.hidden && distance(old, this.player) > .001;
    if (moved) {
      for (const trail of [this.dog.following ? this.trail : null, this.guest.mode === 'follow' ? this.guest.trail : null]) {
        if (!trail) continue;
        const tail = trail[trail.length - 1];
        if (!tail || distance(tail, this.player) > .09) trail.push({ x: this.player.x, z: this.player.z });
      }
    }
    if (oldArea !== this.area) {
      this.selected = null;
      const host = this.homeNpcs()[0]?.id;
      if (this.dog.area === this.area && this.area === 'sitting' && host) this.events.push({ type: 'say', text: 'わあ、かわいい！', target: host });
      if (this.area === 'kitchen' && this.rooms.carried === 'basket') this.deliverBasket();
    }
    this.advanceDog(dt);
    this.advanceGuest(dt);
    this.advanceRooms(dt);
    this.inhabitants.tick(this.time, this.player, moved, this.homeNpcs());
    this.advanceMonster(moved);
    for (const k of CONNECTIONS) {
      const door = openingCentre(k), area = k.id;
      const guest = this.npcs.find(n => n.id === this.rooms.invited);
      const near = distance(this.player, door) < 1.8 || distance(this.dog, door) < 1.4 || (!!guest && distance(guest, door) < 1.4)
        || (this.monster.view.area !== 'cellar' && distance(this.monster.view, door) < 1.4)
        || this.inhabitants.views.some(v => v.form === 'restored' && distance(v, door) < 1.4);
      this.doors[area] += Math.max(-dt * 3, Math.min(dt * 3, (near ? 1 : 0) - this.doors[area]));
    }
  }
  /** Walking into the kitchen with the harvest: the vegetables go onto the cutting board. */
  private deliverBasket(): void {
    if (this.rooms.carriedVia === 'carry') this.discoverVerb('carry', 'greenhouse');
    deliverBasket(this.rooms);
    this.events.push({ type: 'say', text: 'とれたて やさい、とうちゃく！' });
  }
  /** Slow world changes: vegetables ripen again, trimmed leaves grow back, the juice is refilled. */
  private advanceRooms(dt: number): void {
    const g = this.rooms.greenhouse, k = this.rooms.kitchen;
    regrowVegetables(this.rooms, this.time);
    if (g.trimmed && this.time - g.trimmedAt > 60) g.trimmed = false;
    if (k.juice < 1 && this.running?.verb !== 'drink') k.juice = Math.min(1, k.juice + dt / 12);
  }
  /** An invited guest follows the player's trail, stays in the music room, and walks home when the player leaves it. */
  private advanceGuest(dt: number): void {
    const id = this.rooms.invited;
    if (!id) return;
    const npc = this.npcs.find(n => n.id === id)!, home = OBJECTS.find(o => o.id === id)!, g = this.guest;
    if (this.running?.target?.id === id && this.running.phase !== 'approach') return;
    if (g.mode === 'home') { g.mode = 'follow'; g.left = false; g.trail = this.route(npc, this.player); }
    let moving = false;
    if (g.mode === 'follow') {
      const before = { x: npc.x, z: npc.z };
      const far = distance(npc, this.player) > 3.5;
      walk(npc, g.trail, far ? 3.4 : PHYSICS.guestSpeed, dt, PHYSICS.guestDistance);
      moving = distance(before, npc) > .001;
      npc.area = areaAt(npc.x, npc.z);
      if (npc.area !== 'sitting') g.left = true;
      if (npc.area === 'music' && this.area === 'music') {
        g.mode = 'visit'; g.path = [GUEST_SPOT];
        this.discoverVerb('invite', 'music');
        this.events.push({ type: 'say', text: 'わあ、がっきが いっぱい！', target: id });
      } else if (g.left && npc.area === 'sitting' && this.area === 'sitting') { g.mode = 'return'; g.path = [{ x: home.x, z: home.z }]; }
    } else if (g.mode === 'visit') {
      const before = { x: npc.x, z: npc.z };
      walk(npc, g.path, PHYSICS.guestSpeed, dt);
      moving = distance(before, npc) > .001;
      if (this.area !== 'music') { g.mode = 'return'; g.path = this.route(npc, home); }
    } else if (g.mode === 'return') {
      moving = true;
      if (walk(npc, g.path, PHYSICS.guestSpeed, dt)) {
        npc.x = home.x; npc.z = home.z; npc.facing = HOME_FACING[id]; npc.clip = 'talk'; npc.area = 'sitting';
        this.rooms.invited = null; g.mode = 'home'; g.trail = []; g.path = [];
        return;
      }
    }
    npc.area = areaAt(npc.x, npc.z);
    if (moving) { npc.clip = 'walk'; return; }
    if (npc.area === 'music') {
      const performing = !!this.running?.deed && PERFORMING.test(this.running.clip);
      npc.clip = this.rooms.music.radio ? 'dance' : performing ? 'clap' : 'idle';
      if (!this.rooms.music.radio) npc.facing = Math.atan2(this.player.x - npc.x, this.player.z - npc.z);
    } else npc.clip = 'idle';
  }
  private translate(dx: number, dz: number): void {
    const objects = this.objects(), y = this.player.y;
    // Landing beside an edge can leave the body overlapping a box by a few centimetres: let it step out.
    const stuck = !clearAt(this.player.x, this.player.z, y, objects);
    const free = (x: number, z: number) => clearAt(x, z, y, objects) || (stuck && clearAt(x, z, y, objects, undefined, PHYSICS.radius * .5));
    if (free(this.player.x + dx, this.player.z)) this.player.x += dx;
    if (free(this.player.x, this.player.z + dz)) this.player.z += dz;
    else if (dz < 0 && this.rooms.puzzle.stairsOpen && Math.abs(this.player.x - STAIRCASE.x) < STAIRCASE.width / 2 && this.area === 'hall' && this.player.z < STAIRCASE.bottom + 1) {
      const line = '上は まだ くらくて すすめない……。';
      if (this.lastRemark !== line) this.remark(line, 'refused');
    }
    if (dx || dz) this.player.facing = Math.atan2(dx, dz);
  }
  private gravity(): void {
    const ground = surfaceAt(this.player.x, this.player.z, this.objects(), this.player.y);
    if (this.player.y <= ground + .001 && this.velocityY <= 0) { this.player.y = ground; this.player.grounded = true; this.velocityY = 0; return; }
    this.player.grounded = false;
    const previous = this.player.y; this.velocityY -= PHYSICS.gravity * PHYSICS.tick; this.player.y += this.velocityY * PHYSICS.tick;
    const landing = surfaceAt(this.player.x, this.player.z, this.objects(), previous);
    if (this.velocityY <= 0 && this.player.y <= landing) { this.player.y = landing; this.velocityY = 0; this.player.grounded = true; this.jumpVector = { x: 0, z: 0 }; }
  }
  private advanceAction(a: RunningAction): void {
    const dt = PHYSICS.tick;
    if (a.phase === 'approach') {
      a.pathTime += dt;
      if (a.pathTime > (a.verb === 'hide' && ['hall', 'music'].includes(a.area) ? 16 : a.deed ? 6 : 3.8)) { this.cancelAction(); this.remark(TEXT.path, 'refused'); return; }
      const goal = a.path[0];
      if (!goal) { this.ready(a); return; }
      const d = distance(this.player, goal), n = Math.min(d, PHYSICS.speed * dt);
      if (d > .001) { this.translate((goal.x - this.player.x) / d * n, (goal.z - this.player.z) / d * n); }
      if (distance(this.player, goal) < .04) a.path.shift();
      return;
    }
    a.elapsed = Math.min(a.duration, a.elapsed + dt);
    const progress = a.elapsed / a.duration;
    a.phase = progress < .22 ? 'prepare' : progress < .8 ? 'contact' : 'recover';
    if (a.deed) { this.advanceDeed(a, progress); return; }
    const contact = smooth(Math.max(0, Math.min(1, (progress - .2) / .6)));
    if (a.ballSource && a.ballGoal && !a.ballCaught) {
      const t = Math.max(0, Math.min(1, (progress - .25) / .33));
      this.ball = { x: a.ballSource.x + (a.ballGoal.x - a.ballSource.x) * t, z: a.ballSource.z + (a.ballGoal.z - a.ballSource.z) * t, y: 1 + Math.sin(t * Math.PI) * 1.1 - t * .85 };
      if (t === 1 && distance(this.dog, a.ballGoal) < .35) {
        a.ballCaught = true;
        if (a.dogReturn) this.dogActionPath = approachPath(this.dog, a.dogReturn, 0, this.objects(), this.dog.area, areaAt, 'dog') ?? [];
      }
    }
    if (a.ballCaught) this.ball = { x: this.dog.x + Math.sin(this.dog.facing) * .35, y: .35, z: this.dog.z + Math.cos(this.dog.facing) * .35 };
    if (a.travelPath?.length && progress > .15 && progress < .7) {
      const goal = a.travelPath[0], d = distance(this.player, goal), n = Math.min(d, PHYSICS.speed * dt);
      if (d > .001) this.translate((goal.x - this.player.x) / d * n, (goal.z - this.player.z) / d * n);
      if (distance(this.player, goal) < .04) a.travelPath.shift();
      this.player.clip = a.travelPath.length ? 'walk' : a.clip;
      if (!a.travelPath.length && a.target) this.face(a.target);
    }
    if (a.npcStarts) this.npcs.forEach((npc, index) => {
      const anchor = OBJECTS.find(o => o.id === npc.id)!;
      npc.x = a.npcStarts![index].x + (anchor.x + (index ? .15 : -.15) - a.npcStarts![index].x) * contact;
      npc.z = a.npcStarts![index].z + (anchor.z - .18 - a.npcStarts![index].z) * contact;
    });
    if (a.end && a.success) {
      this.player.x = a.start.x + (a.end.x - a.start.x) * contact;
      this.player.z = a.start.z + (a.end.z - a.start.z) * contact;
      this.player.y = a.start.y + (a.end.y - a.start.y) * contact;
      if (a.boxStart && a.boxEnd) { this.box.x = a.boxStart.x + (a.boxEnd.x - a.boxStart.x) * contact; this.box.z = a.boxStart.z + (a.boxEnd.z - a.boxStart.z) * contact; }
    }
    if (progress >= (a.verb === 'feed' ? .65 : .3) && !a.applied) { a.applied = true; this.react(a); }
    if (progress + 1e-8 >= 1) {
      if (a.success) this.discover(a);
      if (a.verb === 'sit' && a.success) { this.seated = true; this.player.facing = a.target?.facing ?? 0; }
      if (a.verb === 'climb' && a.success) { this.player.grounded = true; this.velocityY = 0; }
      this.cancelAction();
      this.dogActionPath = [];
      this.resetHosts();
      if (!this.dog.following && this.dog.mode !== 'stay') { this.dog.mode = 'idle'; this.dog.clip = 'idle'; }
    }
  }
  private react(a: RunningAction): void {
    this.events.push({ type: 'sound', cue: a.verb, target: a.target?.id });
    if (a.success || a.verb === 'open') this.monster.noise(a.verb, this.player);
    if (!a.success) return;
    if (a.target && ['gardener', 'chef', 'ghost', 'scarecrow'].includes(a.target.id)) {
      this.inhabitants.command(a.target.id, a.verb, this.player);
      return;
    }
    if (a.verb === 'get') this.keyHeld = true;
    if (a.verb === 'open') { this.doorOpen = true; this.events.push({ type: 'say', text: '……くつしたのおうさま！', target: 'locked-door' }); }
    if (a.target?.kind === 'dog' || a.verb === 'feed') {
      const reactions: Record<string, string> = { touch: 'wag', love: 'lick', like: 'spin', play: 'fetch', talk: 'tilt', feed: 'eat', come: 'walk', stay: 'sit' };
      this.dog.clip = reactions[a.verb] ?? 'wag'; this.dog.mode = a.verb === 'stay' ? 'stay' : a.verb === 'come' ? 'follow' : a.verb;
      if (a.verb === 'feed' && a.target) {
        const goal = { x: a.target.x - .6, z: a.target.z };
        this.dogActionPath = approachPath(this.dog, goal, 0, this.objects(), this.dog.area, areaAt, 'dog') ?? [];
      }
      if (a.verb === 'play') {
        // A short throw into clear space, followed by an actual bounded-speed fetch and return.
        const goal = a.ballGoal;
        if (goal) {
          const path = approachPath(this.dog, goal, 0, this.objects(), this.dog.area, areaAt, 'dog');
          a.dogReturn = { x: this.dog.x, z: this.dog.z };
          this.dogActionPath = path ?? [];
        }
      }
      this.events.push({ type: 'effect', effect: a.verb === 'love' || a.verb === 'like' ? 'heart' : a.verb === 'play' ? 'ball' : 'note', target: 'dog' });
      if (a.verb === 'talk') this.events.push({ type: 'say', text: 'わん？', target: 'dog' });
    }
    if (a.target?.kind === 'person') {
      const involved = a.verb === 'join' ? this.npcs : this.npcs.filter(n => n.id === a.target?.id);
      if (a.verb !== 'listen') for (const n of involved) { n.clip = a.verb === 'join' ? 'join' : 'talk'; n.facing = Math.atan2(this.player.x - n.x, this.player.z - n.z); }
      this.events.push({ type: 'say', text: a.verb === 'listen' ? 'それでね……' : a.verb === 'join' ? 'いっしょに、どうぞ！' : 'やあ！ いい日だね。', target: involved[0]?.id });
    }
    if (a.verb === 'play' && this.area === 'sitting') {
      const host = this.homeNpcs()[0];
      host.clip = 'play'; this.events.push({ type: 'say', text: 'それっ！ もっておいで！', target: host.id });
    }
  }
  /** People at home go back to chatting with each other. */
  private resetHosts(): void {
    for (const npc of this.homeNpcs()) { npc.clip = 'talk'; npc.facing = HOME_FACING[npc.id]; }
  }
  /** Seat in and out, the optional walk afterwards, the effect, and the discovery of a deed. */
  private advanceDeed(a: RunningAction, progress: number): void {
    const deed = a.deed!, dt = PHYSICS.tick;
    if (a.end) {
      const w = progress < .15 ? smooth(progress / .15) : progress > .88 ? smooth((1 - progress) / .12) : 1;
      this.player.x = a.start.x + (a.end.x - a.start.x) * w;
      this.player.z = a.start.z + (a.end.z - a.start.z) * w;
    }
    if (deed.travel && progress >= deed.travel.from) {
      a.deedPath ??= approachPath(this.player, deed.travel, 0, this.objects(), this.area, areaAt) ?? [];
      if (a.deedPath.length) {
        const goal = a.deedPath[0], d = distance(this.player, goal), n = Math.min(d, PHYSICS.speed * dt);
        if (d > .001) this.translate((goal.x - this.player.x) / d * n, (goal.z - this.player.z) / d * n);
        if (distance(this.player, goal) < .04) a.deedPath.shift();
        this.player.clip = 'carry-walk';
      } else { this.player.facing = deed.travel.facing; this.player.clip = 'put'; }
    }
    if (!a.applied && progress + 1e-8 >= (deed.applyAt ?? .3)) {
      a.applied = true;
      this.events.push({ type: 'sound', cue: deed.cue ?? deed.verb, target: a.target?.id });
      this.monster.noise(a.verb === 'play' ? deed.cue ?? a.verb : a.verb, this.player);
      deed.apply?.(this.world, a.target);
      if (deed.persistent || this.rooms.puzzle.stairsOpen && a.target?.id === 'stair-gate') this.credit(a);
    }
    if (progress + 1e-8 >= 1) {
      this.credit(a);
      this.cancelAction();
      this.resetHosts();
      if (deed.inspect && a.target) this.beginInspect(deed.inspect, a.target);
    }
  }
  /** Where to stand and what to look at. Named views for puzzle things; otherwise from here, or from just in front. */
  private viewFor(target: WorldObject): ViewDef {
    const named = VIEWS[target.id];
    if (named) return named;
    const focus = { x: target.x, y: Math.min(1.5, Math.max(.25, target.solid === false ? target.height : target.height * .65)), z: target.z };
    const gap = Math.max(0, distance(this.player, target) - Math.max(target.width, target.depth) / 2);
    if (gap <= 1.6) return { stand: { x: this.player.x, z: this.player.z }, focus, fov: 50 };
    const sides = [this.edgePoint(target, .5),
      { x: target.x, z: target.z + target.depth / 2 + .5 }, { x: target.x, z: target.z - target.depth / 2 - .5 },
      { x: target.x + target.width / 2 + .5, z: target.z }, { x: target.x - target.width / 2 - .5, z: target.z }];
    const stand = sides.find(p => areaAt(p.x, p.z) === target.area && clearAt(p.x, p.z, 0, this.objects())) ?? { x: this.player.x, z: this.player.z };
    return { stand, focus, fov: 50 };
  }
  /** Move the camera to the player's eyes, facing the thing. Reading a document puts it in the journal. */
  private beginInspect(mode: Investigation['mode'], target: WorldObject): void {
    const view = this.viewFor(target);
    const dx = view.focus.x - this.player.x, dz = view.focus.z - this.player.z, d = Math.hypot(dx, dz) || 1;
    // The eyes sit a little in front of the face, so the head never fills the view.
    const eye = { x: this.player.x + dx / d * .12, y: this.player.y + 1.4, z: this.player.z + dz / d * .12 };
    this.face(view.focus);
    this.player.clip = 'idle';
    const doc = mode === 'read' ? READABLE[target.id] : undefined;
    this.inspecting = { mode, target: target.id, eye, focus: { ...view.focus }, fov: view.fov, ...(doc ? { doc } : {}), ...(mode === 'lock' ? { lock: target.id } : {}) };
    this.events.push({ type: 'inspect', target: target.id, text: mode });
    const puzzle = this.rooms.puzzle;
    if (doc) {
      this.events.push({ type: 'sound', cue: 'paper' });
      if (!puzzle.read.includes(doc)) { puzzle.read.push(doc); this.events.push({ type: 'journal', text: doc }); }
    }
    if (mode === 'look') {
      const line = lookLine(target.id, target.kind, { dirt: this.rooms.aquarium.dirt, opened: puzzle.opened, doorOpen: this.doorOpen, escaped: puzzle.escaped,
        gardenerStage: this.inhabitants.gardenerStage, tomatoSick: this.rooms.greenhouse.tomatoSick,
        stairsOpen: puzzle.stairsOpen, vinesCleared: puzzle.vinesCleared });
      this.remark(line ?? this.remarks.choose('look', target.kind, this.area), this.lastResponseKind);
      if (target.id === 'aquarium' && this.rooms.aquarium.dirt <= .35 && !puzzle.clues.includes('aquarium-numbers')) {
        puzzle.clues.push('aquarium-numbers'); this.events.push({ type: 'journal', text: 'aquarium-numbers' });
      }
    }
    if (mode === 'lock') this.remark('ダイヤルを まわして、3つの すうじを あわせよう。', this.lastResponseKind);
  }
  /** Back to the normal view. Safe to call at any time. */
  endInspect(): void {
    if (this.monster.caught === null) this.closeInspect();
  }
  private closeInspect(): void {
    if (!this.inspecting) return;
    if (this.inspecting.mode === 'hide') {
      const h = HIDING.find(h => h.id === this.player.hidden)!;
      Object.assign(this.player, h.exit, { hidden: null });
      this.events.push({ type: 'sound', cue: 'hide-out', target: h.object });
    }
    this.inspecting = null;
    this.events.push({ type: 'inspect' });
  }
  /**
   * Try a combination on the lock being looked at. Turning the dials tries quietly (a dial lock opens by itself
   * when the numbers line up); pulling the handle on a wrong combination rattles. Returns whether it is open.
   */
  tryCode(lockId: string, code: string, quiet = false): boolean {
    if (this.monster.caught !== null) return false;
    const lock = LOCKS[lockId], view = this.inspecting;
    if (!lock || view?.mode !== 'lock' || view.lock !== lockId) return false;
    if (this.rooms.puzzle.opened.includes(lockId)) return true;
    if (code !== lock.code) {
      if (!quiet) { this.events.push({ type: 'sound', cue: 'locked' }); this.remark('ガチャッ。……あかない。', 'refused'); }
      return false;
    }
    this.rooms.puzzle.opened.push(lockId);
    this.events.push({ type: 'sound', cue: 'unlock', target: lockId }, { type: 'effect', effect: 'sparkle', target: lockId });
    this.remark('カチャッ！ あいた！ <ruby>中<rt>なか</rt></ruby>に なにか <ruby>入<rt>はい</rt></ruby>っている。', 'fun');
    // Keep looking at the open box, so its contents are seen at once.
    this.inspecting = { ...view, mode: 'look' };
    delete this.inspecting.lock;
    this.events.push({ type: 'inspect', target: lockId, text: 'look' });
    return true;
  }
  private credit(a: RunningAction): void {
    if (a.discovered) return;
    a.discovered = true;
    if (a.credit) this.discoverVerb(a.verb === 'show' && a.credit === 'kitchen' ? 'serve' : a.verb, a.credit); else this.lastResponseKind = 'fun';
  }
  private discover(a: RunningAction): void { this.discoverVerb(a.verb, a.area); }
  private discoverVerb(verb: string, area: Area): void {
    const normal = NORMAL[area].includes(verb);
    const hidden = HIDDEN[area].includes(verb);
    if (!normal && !hidden) { this.lastResponseKind = 'fun'; return; }
    const list = normal ? this.discoveries[area] : this.hidden[area];
    if (list.includes(verb)) { this.lastResponseKind = 'repeat'; return; }
    list.push(verb); this.lastResponseKind = normal ? 'normal' : 'hidden';
    this.events.push({ type: normal ? 'discovery' : 'hidden', verb, area }, { type: 'sound', cue: normal ? 'discovery' : 'hidden' }, { type: 'effect', effect: normal ? 'sparkle' : 'gold' });
    if (normal && list.length === NORMAL[area].length) this.events.push({ type: 'effect', effect: 'confetti' });
  }
  private advanceDog(dt: number): void {
    const before = this.dog.area;
    const previous = { x: this.dog.x, z: this.dog.z };
    const engaged = !!this.running && !this.running.mime && (this.running.target?.kind === 'dog' || this.running.verb === 'feed');
    if (this.inhabitants.greeting && this.dog.following && !engaged) {
      this.dog.clip = 'wag';
      if (!this.dogActionPath.length) this.trail = this.route(this.dog, this.player);
    }
    if (this.dogActionPath.length) {
      let budget = PHYSICS.dogSpeed * dt;
      while (this.dogActionPath.length && budget > .0001) {
        const goal = this.dogActionPath[0], d = distance(this.dog, goal), n = Math.min(d, budget);
        if (d > .001) {
          const dx = (goal.x - this.dog.x) / d, dz = (goal.z - this.dog.z) / d;
          this.dog.x += dx * n; this.dog.z += dz * n; this.dog.facing = Math.atan2(dx, dz); budget -= n;
        }
        if (d <= n + .001) this.dogActionPath.shift();
      }
      this.dog.clip = this.dogActionPath.length ? 'fetch' : this.running?.verb === 'feed' ? 'eat' : 'wag';
    } else if (this.dog.following && !engaged && !this.inhabitants.greeting) {
      let remaining = this.trail.reduce((sum, p, i) => sum + distance(i ? this.trail[i - 1] : this.dog, p), 0);
      let budget = PHYSICS.dogSpeed * dt;
      while (this.trail.length && remaining > PHYSICS.followDistance && budget > .00001) {
        const goal = this.trail[0], d = distance(this.dog, goal), n = Math.min(d, budget, remaining - PHYSICS.followDistance);
        if (d < .001) { this.trail.shift(); continue; }
        const dx = (goal.x - this.dog.x) / d, dz = (goal.z - this.dog.z) / d;
        const objects = this.objects().filter(o => o.kind !== 'person');
        // Follow the actual corridor. On a blocked old waypoint, use the same local path finder as approaches.
        if (clearAt(this.dog.x + dx * n, this.dog.z + dz * n, 0, objects, 'dog', .16)) {
          this.dog.x += dx * n; this.dog.z += dz * n; this.dog.facing = Math.atan2(dx, dz);
          budget -= n; remaining -= n;
          if (d <= n + .001) this.trail.shift();
        } else {
          const path = approachPath(this.dog, goal, 0, objects, areaAt(this.dog.x, this.dog.z), areaAt, 'dog');
          if (path?.length) this.trail.unshift(...path.slice(0, -1));
          break;
        }
      }
      this.dog.clip = remaining > PHYSICS.followDistance + .05 ? 'walk' : 'wag'; this.dog.mode = 'follow';
    } else if (this.dog.mode === 'idle' && !this.running?.target?.capabilities.includes('pettable')) {
      // Small, deterministic, bounded idle movement; stay is deliberately motionless.
      const cycle = this.time % 12;
      this.dog.clip = cycle < 3 ? 'sit' : cycle < 6 ? 'wag' : 'idle';
      if (cycle > 8) {
        const dx = Math.sin(this.time * .7) * .22 * dt, dz = Math.cos(this.time * .7) * .22 * dt;
        if (areaAt(this.dog.x + dx, this.dog.z + dz) === this.dog.area && clearAt(this.dog.x + dx, this.dog.z + dz, 0, this.objects(), 'dog', .16)) { this.dog.x += dx; this.dog.z += dz; this.dog.facing = Math.atan2(dx, dz); }
      }
    }
    const spare = Math.max(0, PHYSICS.dogSpeed * dt - distance(previous, this.dog));
    if (!engaged && distance(this.player, this.dog) < .58 && spare > .001) {
      const dx = Math.cos(this.player.facing), dz = -Math.sin(this.player.facing);
      for (const side of [1, -1]) {
        const x = this.dog.x + dx * side * spare, z = this.dog.z + dz * side * spare;
        if (clearAt(x, z, 0, this.objects(), 'dog', .16)) { this.dog.x = x; this.dog.z = z; this.dog.clip = 'walk'; break; }
      }
    }
    this.dog.area = areaAt(this.dog.x, this.dog.z);
    const hosts = this.homeNpcs();
    if (before !== this.dog.area && this.inhabitants.greetDog()) {
      const goal = { x: 9.6, z: -20.5 };
      this.dogActionPath = approachPath(this.dog, goal, 0, this.objects(), this.dog.area, areaAt, 'dog') ?? [];
    }
    if (before !== 'sitting' && this.dog.area === 'sitting' && hosts.length) { this.events.push({ type: 'say', text: 'わあ、いぬがきた！', target: hosts[0].id }); hosts.forEach(n => { n.clip = 'join'; }); }
    if (before !== 'aquarium' && this.dog.area === 'aquarium') this.events.push({ type: 'say', text: '……じーっ。', target: 'dog' });
    // Settled in the aquarium room, the dog watches the fish; with the radio on, it bobs along.
    const settled = !engaged && !this.dogActionPath.length && ['wag', 'idle', 'sit'].includes(this.dog.clip);
    if (settled && this.dog.area === 'aquarium') {
      const tank = OBJECTS.find(o => o.id === 'aquarium')!;
      this.dog.clip = 'watch'; this.dog.facing = Math.atan2(tank.x - this.dog.x, tank.z - this.dog.z);
    } else if (settled && this.dog.area === 'music' && this.rooms.music.radio) this.dog.clip = 'dance';
  }
}
