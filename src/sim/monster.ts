import { HIDING, type HidingDef } from '../data/hiding';
import {
  CELLAR_POINTS, DEFAULT_DIFFICULTY, FIRST_REST, MONSTER, NOISE,
  PATROL_POINTS, SAFE_AREA, WAKE_AFTER, type MonsterTuning,
} from '../data/monster';
import { AREAS, areaAt, PHYSICS, type Area, type WorldObject } from '../data/world';
import { CONNECTIONS, doorPoint } from '../data/architecture';
import { approachPath, clearAt, distance, type Point } from './collision';
import type { Difficulty, MonsterState, MonsterView, PlayerHorror } from './contract';
import { doorwayRoute, neighbours, walk, type Passable } from './navigation';
import type { SimEvent } from './simulation';

export type MonsterDebug = 'wake' | 'rest' | (Point & { area: Area; facing?: number });
interface Frame {
  player: Point & PlayerHorror;
  time: number;
  keyHeld: boolean;
  chapterEnded: boolean;
  typing: boolean;
  objects(): WorldObject[];
  /** Doorways that are open now (locked shortcuts are not). */
  open: Passable;
  events: SimEvent[];
  remark(text: string): void;
  respawn(): void;
}

const dt = PHYSICS.tick;
const caughtSeconds = 2.5;
const point = ({ x, z }: Point): Point => ({ x, z });
const heading = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

/** Test the straight segment first. This also allows a moving target to be followed without rebuilding a grid each frame. */
function clearLine(from: Point, to: Point, objects: WorldObject[]): boolean {
  const steps = Math.ceil(distance(from, to) / .1);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!clearAt(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, 0, objects)) return false;
  }
  return true;
}

/** The player can be on top of a box, or the box can move onto a planned stop. Approach its edge in that case. */
function localPath(from: Point, to: Point, objects: WorldObject[]): Point[] | null {
  const area = areaAt(from.x, from.z);
  if (clearLine(from, to, objects)) return [to];
  if (!clearAt(to.x, to.z, 0, objects)) {
    const edges: Point[] = [];
    for (let r = .25; r <= 1.5 && !edges.length; r += .25) {
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const p = { x: to.x + r * Math.sin(angle), z: to.z + r * Math.cos(angle) };
        if (areaAt(p.x, p.z) === area && clearAt(p.x, p.z, 0, objects)) edges.push(p);
      }
    }
    edges.sort((a, b) => distance(from, a) - distance(from, b));
    if (!edges.length) return null;
    to = edges[0];
  }
  const path = approachPath(from, to, 0, objects, area, areaAt);
  if (!path) return null;
  // Skip grid corners whenever the monster can walk straight through the gap.
  const result: Point[] = [];
  let start = from;
  while (path.length) {
    let next = path.length - 1;
    while (next > 0 && !clearLine(start, path[next], objects)) next--;
    start = path[next];
    result.push(start);
    path.splice(0, next + 1);
  }
  return result;
}

/** Both hearing and walking use the same doorways: through open ones only, and never into the safe room. */
function route(from: Point, to: Point, objects: WorldObject[], passable: Passable): Point[] | null {
  const doors = doorwayRoute(from, to, k => k.monster !== false && passable(k));
  if (!doors) return null;
  const result: Point[] = [];
  let start = from, area = areaAt(from.x, from.z);
  for (const k of doors) {
    const next = k.a === area ? k.b : k.a, inside = doorPoint(k, area), beyond = doorPoint(k, next);
    const leg = localPath(start, inside, objects);
    if (!leg) return null;
    result.push(...leg, beyond);
    start = beyond; area = next;
  }
  const last = localPath(start, to, objects);
  if (!last) return null;
  result.push(...last);
  return result;
}

/** One physical creature. Only the current plan, sightings and audible events supply its destinations. */
export class Monster {
  readonly view: MonsterView = {
    ...CELLAR_POINTS.below, facing: 0, area: 'cellar', state: 'asleep', clip: 'idle',
    threat: 0, interest: null, suspects: null, difficulty: DEFAULT_DIFFICULTY,
  };
  caught: number | null = null;
  private timer = 0;
  private notice = 0;
  private unseen = 0;
  private grace = 0;
  private typingUsed = 0;
  private patrolCount = 0;
  private patrol: Point[] = [];
  private path: Point[] = [];
  private goal: Point | null = null;
  private replan = 0;
  private noises: { cue: string; source: Point }[] = [];
  private heardCue: string | null = null;
  private checks: HidingDef[] = [];
  private safeDoor = false;
  private descending = false;
  private searchTime = 0;

  private get tuning(): MonsterTuning {
    return MONSTER[this.view.difficulty === 'normal' ? 'normal' : 'gentle'];
  }

  private change(state: MonsterState, clip: string, duration = 0): void {
    Object.assign(this.view, { state, clip, interest: null, suspects: null });
    this.timer = duration;
    this.path = [];
    this.goal = null;
    this.replan = 0;
    this.heardCue = null;
    this.notice = this.unseen = 0;
    this.safeDoor = false;
    this.descending = false;
    this.checks = [];
    this.caught = null;
  }

  setDifficulty(d: Difficulty): void {
    this.view.difficulty = d;
    if (d === 'off') this.rest();
  }

  rest(first = false): void {
    const [min, max] = this.tuning.rest;
    const duration = first ? FIRST_REST : min + (max - min) * ((this.patrolCount * 37 % 101) / 100);
    this.change(this.view.difficulty === 'off' ? 'asleep' : 'resting', 'idle', duration);
    Object.assign(this.view, CELLAR_POINTS.below, { area: 'cellar', facing: 0, threat: 0 });
    this.patrol = [];
    this.noises.length = 0;
    this.typingUsed = 0;
  }

  debug(state: MonsterDebug): void {
    if (this.view.difficulty === 'off') return;
    this.rest();
    this.grace = 0;
    if (state === 'wake') this.change('emerging', 'walk');
    else if (state !== 'rest' && state.area !== SAFE_AREA && areaAt(state.x, state.z) === state.area) {
      this.change('patrol', 'look', this.tuning.linger);
      Object.assign(this.view, point(state), { area: state.area, facing: state.facing ?? 0 });
    }
  }

  noise(cue: string, source: Point): void {
    if (NOISE[cue] && ['patrol', 'investigate', 'search'].includes(this.view.state) && areaAt(source.x, source.z) !== SAFE_AREA) {
      this.noises.push({ cue, source: point(source) });
    }
  }

  private sees(player: Point): boolean {
    const m = this.view;
    if (m.area === SAFE_AREA || m.area !== areaAt(player.x, player.z)) return false;
    const d = distance(m, player);
    if (d > this.tuning.sight) return false;
    return !d || Math.cos(heading(m, player) - m.facing) >= Math.cos(this.tuning.halfAngle);
  }

  hide(h: HidingDef): void {
    const m = this.view;
    if (this.grace > 0 || m.state === 'catching' || m.state === 'leaving' || !this.sees(h.entry)) return;
    this.change('chase', 'chase');
    m.interest = point(h.entry);
    m.suspects = h.id;
  }

  private threat(player: Point): MonsterView['threat'] {
    const m = this.view;
    if (m.area === 'cellar') return 0;
    if (m.state === 'alert' || m.state === 'chase' || m.state === 'catching') return 4;
    const area = areaAt(player.x, player.z);
    if (m.area === area) return 3;
    return neighbours(area).includes(m.area) ? 2 : 1;
  }

  listen(player: Point): { text: string; direction: string } {
    const m = this.view;
    if (m.state === 'asleep') return { text: 'しずかだね。', direction: 'none' };
    if (m.area === 'cellar') return { text: 'ゆかの したから……ゴトゴト。', direction: 'below' };
    if (m.area === areaAt(player.x, player.z) && this.threat(player) >= 3) return { text: 'すぐ そばで、足音が する！', direction: 'here' };
    const dx = m.x - player.x, dz = m.z - player.z;
    const direction = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : (dz > 0 ? 'down' : 'up');
    return { text: this.threat(player) >= 2 ? 'となりから、足音が する……。' : 'とおくで、なにかが うごいている。', direction };
  }

  private planPatrol(player: Frame['player']): void {
    const rooms: Area[] = AREAS.filter(area => area !== SAFE_AREA && PATROL_POINTS[area]);
    const count = ++this.patrolCount;
    const playerArea = areaAt(player.x, player.z);
    // A different start and stride each visit, without a random source or sampling the player again en route.
    const seek = !player.hidden && count * 37 % 100 < this.tuning.seekPlayer * 100 && rooms.includes(playerArea);
    const start = seek ? rooms.indexOf(playerArea) : count * 3 % rooms.length;
    const stride = 1 + count % (rooms.length - 1);
    this.patrol = Array.from({ length: this.tuning.roomsPerPatrol }, (_, i) => {
      const room = rooms[(start + i * stride) % rooms.length];
      const points = PATROL_POINTS[room]!;
      return points[(count + i) % points.length];
    });
    this.change('patrol', 'walk');
  }

  private hear(objects: WorldObject[]): void {
    for (const { cue, source } of this.noises) {
      if (this.heardCue === cue && this.view.interest && distance(this.view.interest, source) < .1) continue;
      if (distance(this.view, source) > NOISE[cue]) continue;
      const path = route(this.view, source, objects, this.passable);
      if (!path) continue;
      const length = path.reduce((sum, p, i) => sum + distance(i ? path[i - 1] : this.view, p), 0);
      if (length > NOISE[cue]) continue;
      this.change('investigate', cue === 'radio' ? 'listen' : 'walk');
      this.heardCue = cue;
      this.view.interest = source;
      this.path = path;
      this.goal = source;
      break;
    }
  }

  private advance(to: Point, speed: number, objects: WorldObject[]): boolean {
    const m = this.view;
    const blocked = this.path.length && !clearLine(m, this.path[0], objects);
    if (blocked || !this.goal || (this.replan <= 0 && distance(this.goal, to) > .08)) {
      this.goal = point(to);
      this.path = route(m, to, objects, this.passable) ?? [];
      this.replan = .15;
    }
    this.replan -= dt;
    if (!this.path.length) return true;
    m.clip = m.state === 'chase' ? 'chase' : 'walk';
    return walk(m, this.path, speed, dt);
  }

  private catchPlayer(frame: Frame): void {
    this.change('catching', 'grab', caughtSeconds);
    this.caught = 0;
    frame.events.push({ type: 'caught' });
    frame.remark('つかまった……！');
  }

  private chase(frame: Frame, speed: number, objects: WorldObject[]): void {
    const m = this.view, player = frame.player;
    if (m.suspects && player.hidden === m.suspects) {
      if (this.advance(m.interest!, speed, objects)) {
        if (this.tuning.findsSeenHider) this.catchPlayer(frame);
        else {
          this.change('search', 'sniff', 1);
          this.searchTime = 0;
          frame.events.push({ type: 'monster', cue: 'sniff' });
        }
      }
      return;
    }
    m.suspects = null;
    if (areaAt(player.x, player.z) === SAFE_AREA && !this.safeDoor) {
      // Stop at the safe room's nearest doorway, on its own side.
      const doors = CONNECTIONS.filter(k => k.a === SAFE_AREA || k.b === SAFE_AREA);
      const outside = doors.map(k => doorPoint(k, k.a === SAFE_AREA ? k.b : k.a)).sort((p, q) => distance(m, p) - distance(m, q))[0];
      this.safeDoor = true;
      m.interest = outside;
    }
    if (this.safeDoor) {
      if (this.advance(m.interest!, speed, objects)) {
        frame.events.push({ type: 'monster', cue: 'growl' });
        this.change('leaving', 'look', .8);
      }
      return;
    }
    if (!player.hidden && this.sees(player)) {
      this.unseen = 0;
      m.interest = point(player);
    } else this.unseen += dt;
    if (this.unseen + 1e-9 >= this.tuning.lose) {
      const last = m.interest!;
      this.change('search', 'walk');
      m.interest = last;
      this.searchTime = this.tuning.search;
      frame.events.push({ type: 'monster', cue: 'lost' });
      return;
    }
    if (!player.hidden && m.area === areaAt(player.x, player.z) && distance(m, player) <= this.tuning.catchRadius) {
      this.catchPlayer(frame);
      return;
    }
    this.advance(m.interest!, speed, objects);
  }

  private search(frame: Frame, speed: number, objects: WorldObject[]): void {
    const m = this.view;
    this.searchTime -= dt;
    if (this.timer > 0) return;
    if (m.interest) {
      if (!this.advance(m.interest, speed, objects)) return;
      const area = areaAt(m.interest.x, m.interest.z);
      this.checks = HIDING.filter(h => h.area === area);
      m.interest = null;
      m.clip = 'look';
      this.timer = 1;
    } else if (this.checks.length) {
      if (!this.advance(this.checks[0].entry, speed, objects)) return;
      this.checks.shift();
      m.clip = 'sniff';
      this.timer = 1;
      frame.events.push({ type: 'monster', cue: 'sniff' });
    } else if (this.searchTime <= 0) this.change('leaving', 'walk');
    else m.clip = 'look';
  }

  private passable: Passable = () => true;
  private update(frame: Frame): void {
    const m = this.view, player = frame.player, tuning = this.tuning;
    this.passable = frame.open;
    this.timer -= dt;
    this.grace = Math.max(0, this.grace - dt);
    if (m.state === 'asleep') {
      if (frame.keyHeld || frame.time + 1e-9 >= WAKE_AFTER) {
        this.rest(true);
        frame.events.push({ type: 'monster', cue: 'wake' });
        frame.remark('……どこかで、なにかが 目を さました。');
      }
      return;
    }
    if (m.state === 'resting') {
      if (this.timer <= 1e-9) this.change('emerging', 'walk');
      return;
    }
    if (m.state === 'catching') {
      this.caught = 1 - this.timer / caughtSeconds;
      if (this.timer <= 1e-9) {
        frame.respawn();
        this.change('leaving', 'walk');
        this.grace = tuning.graceAfterCatch;
      }
      return;
    }
    if (m.state === 'alert') {
      if (this.timer <= 1e-9) {
        const last = m.interest;
        this.change('chase', 'chase');
        m.interest = last;
      }
      return;
    }
    const objects = frame.objects().filter(o => o.kind !== 'person');
    this.hear(objects);
    if (['patrol', 'investigate', 'search', 'leaving'].includes(m.state) && this.grace <= 0 && !this.safeDoor) {
      this.notice = !player.hidden && this.sees(player) ? this.notice + dt : 0;
      if (this.notice + 1e-9 >= tuning.notice) {
        this.change('alert', 'alert', tuning.alertPause);
        m.interest = point(player);
        frame.events.push({ type: 'monster', cue: 'alert' });
        return;
      }
    }
    let speed = m.state === 'chase' ? tuning.chase : tuning.walk;
    if (frame.typing && this.threat(player) >= 3 && this.typingUsed + 1e-9 < tuning.typingBudget) {
      speed *= tuning.typingSlow;
      this.typingUsed += dt;
    }
    if (m.state === 'emerging') {
      if (walk(m, [CELLAR_POINTS.hall], speed, dt)) this.planPatrol(player);
    } else if (m.state === 'chase') this.chase(frame, speed, objects);
    else if (m.state === 'search') this.search(frame, speed, objects);
    else if (this.timer > 0) {
      if (m.clip === 'look') m.facing += dt * .7;
    } else if (m.state === 'leaving') {
      if (this.descending || this.advance(CELLAR_POINTS.hall, speed, objects)) {
        this.descending = true;
        m.clip = 'walk';
        if (walk(m, [CELLAR_POINTS.below], speed, dt)) {
          this.rest();
          frame.events.push({ type: 'monster', cue: 'rest' });
        }
      }
    } else if (m.state === 'investigate') {
      if (m.clip === 'look') this.change('patrol', 'walk');
      else if (this.advance(m.interest!, speed, objects)) {
        m.clip = 'look';
        this.timer = tuning.linger;
      }
    } else if (!this.patrol.length) this.change('leaving', 'walk');
    else if (this.advance(this.patrol[0], speed, objects)) {
      this.patrol.shift();
      m.clip = 'look';
      this.timer = tuning.linger;
    }
  }

  tick(frame: Frame): void {
    const m = this.view;
    if (m.difficulty === 'off' || frame.chapterEnded) return;
    const before = m.area;
    this.update(frame);
    this.noises.length = 0;
    const inCellar = (m.state === 'emerging' || this.descending) && m.z < CELLAR_POINTS.door.z;
    if (m.state !== 'asleep' && m.state !== 'resting') m.area = inCellar ? 'cellar' : areaAt(m.x, m.z);
    if (before === 'cellar' && m.area === 'service') frame.events.push({ type: 'monster', cue: 'emerge' });
    if (before !== m.area && before === areaAt(frame.player.x, frame.player.z)) {
      this.typingUsed = 0;
      if (frame.player.hidden) {
        frame.events.push({ type: 'monster', cue: 'leave-area' });
        frame.remark('……いったみたい。');
      }
    }
    m.threat = this.threat(frame.player);
  }
}
