import { DOG_NEAR_SCARECROW, POT_COLORS, FAVORITE_FLOWER, FAVORITE_SOUP, INHABITANTS, TRANSFORM_SECONDS } from '../data/inhabitants';
import { areaAt, OBJECTS, PHYSICS, type WorldObject } from '../data/world';
import { distance, type Point } from './collision';
import { routeBetween, walk } from './navigation';
import { passableFor } from './deeds';
import type { InhabitantView } from './contract';
import type { RoomState } from './deeds';
import type { Dog, NPC, SimEvent } from './simulation';

const object = (id: string) => OBJECTS.find(o => o.id === id)!;
const vines = object('vines');
const facing = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

interface Resident {
  view: InhabitantView;
  trail: Point[];
  task: 'post' | 'vines' | null;
  line: number;
  reunited: boolean;
  reunion?: 'approach' | 'hug' | 'return';
  hugUntil?: number;
  until: number;
}

export class Inhabitants {
  private readonly residents: Resident[] = INHABITANTS.map(def => {
    const { x, z } = object(def.object);
    return {
      view: { id: def.id, form: 'cursed', stage: 0, transform: 0, area: def.area, x, z, facing: 0,
        clip: def.form === 'ghost' ? 'float' : 'still', following: false },
      trail: [], task: null, line: 0, reunited: false, until: 0,
    };
  });
  private readonly gardener = this.residents.find(r => r.view.id === 'gardener')!;
  private readonly chef = this.residents.find(r => r.view.id === 'chef')!;
  private time = 0;
  private dogGreeting = 0;
  private dogApproach = false;

  constructor(private rooms: RoomState, private dog: Dog, private emit: (event: SimEvent) => void,
    private stepBack: () => void) {}

  get views() { return this.residents.map(r => r.view); }
  get gardenerStage() { return this.gardener.view.stage; }

  /** Replace the cursed object with its live position and, after restoration, its human capabilities. */
  worldObject(base: WorldObject): WorldObject {
    const def = INHABITANTS.find(d => d.object === base.id);
    if (!def) return base;
    const { x, z, area, form } = this.residents.find(r => r.view.id === def.id)!.view;
    if (form !== 'restored') return { ...base, x, z, area };
    return { ...base, x, z, area, id: def.id, kind: 'person', capabilities: ['talkable', 'follower'], solid: false };
  }

  private say(target: string, text: string) { this.emit({ type: 'say', target, text }); }

  private stage(r: Resident, stage: 1 | 2, clip: string, text?: string) {
    if (r.view.stage >= stage) return;
    r.view.stage = stage;
    r.view.clip = clip;
    this.emit({ type: 'stage', target: r.view.id, text: String(stage) });
    if (text) this.say(r.view.id, text);
  }

  private dogNear() {
    return this.dog.area === 'greenhouse' && distance(this.dog, this.gardener.view) <= DOG_NEAR_SCARECROW;
  }

  /** The dog runs ahead on entering the greenhouse, then rejoins the player's trail. */
  greetDog(): boolean {
    const g = this.gardener;
    this.dogApproach = !g.view.stage && this.dog.area === 'greenhouse' && this.dog.following;
    return this.dogApproach;
  }

  get greeting() { return this.dogApproach || this.time < this.dogGreeting; }

  private rememberFlowers() {
    if (this.gardenerStage === 1 && this.rooms.greenhouse.pots[POT_COLORS.indexOf(FAVORITE_FLOWER)] === 3) {
      this.stage(this.gardener, 2, 'turn', '……き、いろ……');
      this.gardener.view.facing = facing(this.gardener.view, object('flower-2'));
    }
  }

  offerFlower() {
    const g = this.gardener;
    if (g.view.form !== 'cursed') return;
    if (!this.dogNear() || !g.view.stage) {
      g.view.clip = 'tremble';
      g.until = this.time + 1.5;
      this.say('gardener', '……だれか……たりない……');
    } else if (this.rooms.carriedFlower !== FAVORITE_FLOWER) {
      this.say('gardener', '……はあ……。');
    } else {
      this.rooms.carried = this.rooms.carriedVia = this.rooms.carriedFlower = null;
      this.transform(g);
    }
  }

  cooked() {
    const c = this.chef;
    if (c.view.form !== 'cursed') return;
    this.stage(c, 1, 'sniff');
    c.view.clip = 'sniff';
    c.until = this.time + 2;
  }

  serveGhost() {
    const c = this.chef;
    if (c.view.form !== 'cursed') return;
    const dish = this.rooms.kitchen.dish;
    if (!this.rooms.greenhouse.tomatoSick && dish.length === FAVORITE_SOUP.length && FAVORITE_SOUP.every((v, i) => dish[i] === v)) {
      this.transform(c);
    } else {
      this.stage(c, 2, 'taste');
      c.view.clip = 'taste';
      c.until = this.time + 1;
      this.say('chef', '……ちがう。でも、なつかしい……');
    }
  }

  private transform(r: Resident) {
    this.stepBack();
    r.view.form = 'transforming';
    r.view.clip = 'idle';
    this.emit({ type: 'transform', target: r.view.id });
  }

  private restore(r: Resident) {
    const v = r.view;
    v.form = 'restored';
    v.transform = 1;
    v.stage = 3;
    const def = INHABITANTS.find(d => d.id === v.id)!;
    this.sendHome(r);
    this.say(def.child, v.id === 'gardener' ? 'おとうさんに あいたいな。' : 'おかあさんに あいたいな。');
    if (v.id === 'gardener') {
      this.rooms.greenhouse.tomatoSick = false;
      this.rooms.greenhouse.tomato = 3;
      // He also clears the thorns that grew over the glass door to the aquarium room.
      if (!this.rooms.puzzle.shortcuts.includes('greenhouse-aquarium')) this.rooms.puzzle.shortcuts.push('greenhouse-aquarium');
      this.say(v.id, 'ありがとう！ トマトも げんきに なったよ。');
    } else {
      this.rooms.puzzle.bigKey = true;
      v.clip = 'give';
      r.until = this.time + 1.2;
      this.say(v.id, 'ありがとう！ かいだんの カギを あげるね。');
    }
  }

  /** A walking route through open doorways and around furniture. */
  private route(from: Point, to: Point): Point[] { return routeBetween(from, to, passableFor(this.rooms), this.objects?.() ?? OBJECTS, 'gardener'); }
  /** Live objects (set by the simulation), for routing around moved furniture. */
  objects?: () => WorldObject[];

  private sendHome(r: Resident) {
    r.view.following = false;
    r.task = 'post';
    r.trail = this.route(r.view, INHABITANTS.find(d => d.id === r.view.id)!.post);
  }

  caught() {
    this.dogGreeting = 0;
    this.dogApproach = false;
    for (const r of this.residents) if (r.view.following) this.sendHome(r);
  }

  canClearVines() {
    const g = this.gardener.view;
    return g.form === 'restored' && g.area === 'hall' && distance(g, vines) <= 4;
  }

  clearVines() {
    const g = this.gardener;
    g.task = 'vines';
    g.trail = [{ x: vines.x - .8, z: vines.z + .8 }];
  }

  /** A follower's route starts at the nearest doorway when the player is placed by a test. */
  relocate(player: Point) {
    for (const r of this.residents) if (r.view.following) r.trail = this.route(r.view, player);
  }

  command(id: string, verb: string, player: Point) {
    const r = this.residents.find(r => r.view.id === id || INHABITANTS.some(d => d.id === r.view.id && d.object === id));
    if (!r) return;
    const v = r.view;
    if (v.form === 'cursed') {
      this.say(v.id, v.id === 'chef' ? 'おなか……すいた……' : '……。');
      return;
    }
    if (v.form !== 'restored') return;
    if (verb === 'talk') {
      const lines = INHABITANTS.find(d => d.id === v.id)!.talk;
      this.say(v.id, lines[r.line++ % lines.length]);
      v.facing = facing(v, player);
      v.clip = 'talk';
      r.until = this.time + 1.8;
    } else if (verb === 'come' || verb === 'stay') {
      v.following = verb === 'come';
      r.task = null;
      r.trail = v.following ? this.route(v, player) : [];
      v.clip = v.following ? 'walk' : 'idle';
      this.say(v.id, v.following ? 'いっしょに いこう！' : 'ここで まっているよ。');
    }
  }

  tick(time: number, player: Point, moved: boolean, children: NPC[]) {
    this.time = time;
    const g = this.gardener;
    if (g.view.form === 'cursed') {
      if (!g.view.stage && this.dogNear()) {
        this.stage(g, 1, 'lift');
        this.say('dog', 'くーん……');
        this.dog.clip = 'wag';
        this.dogApproach = false;
        this.dogGreeting = time + 1.5;
      }
      if (g.view.clip === 'tremble' && time >= g.until) g.view.clip = ['still', 'lift', 'turn'][g.view.stage];
      this.rememberFlowers();
    }
    const c = this.chef;
    if (c.view.form === 'cursed') {
      if (c.view.clip === 'sniff') {
        walk(c.view, [{ x: -3.85, z: -16.1 }], 2, PHYSICS.tick);
        if (time >= c.until) c.view.clip = 'float';
      } else if (c.view.clip === 'taste' && time >= c.until) c.view.clip = 'sad';
      else if (c.view.clip === 'float') {
        c.view.x = -3.45 + .25 * Math.sin(time);
        c.view.z = -16.35 + .35 * Math.cos(time * .7);
      }
    }
    for (const r of this.residents) {
      const v = r.view;
      if (v.form === 'transforming') {
        const previous = v.transform;
        v.transform = Math.min(1, previous + PHYSICS.tick / TRANSFORM_SECONDS);
        if (previous < .6 && v.transform >= .6) this.emit({ type: 'sound', cue: 'discovery' });
        if (v.transform >= 1 - 1e-9) this.restore(r);
      } else if (v.form === 'restored') {
        this.advanceAlly(r, player, moved);
        const child = children.find(n => n.id === INHABITANTS.find(d => d.id === v.id)!.child);
        if (child) this.reunite(r, child);
      }
    }
  }

  private advanceAlly(r: Resident, player: Point, moved: boolean) {
    const v = r.view;
    const def = INHABITANTS.find(d => d.id === v.id)!;
    if (v.following && !r.task && moved && (!r.trail.length || distance(r.trail.at(-1)!, player) > .09)) {
      r.trail.push({ x: player.x, z: player.z });
    }
    if (this.time < r.until) return;
    const following = v.following && !r.task;
    const speed = following && distance(v, player) > 3.5 ? 3.8 : PHYSICS.guestSpeed;
    const arrived = walk(v, r.trail, speed, PHYSICS.tick, following ? 1.5 : 0);
    v.area = areaAt(v.x, v.z);
    v.clip = arrived ? 'idle' : 'walk';
    if (arrived && r.task === 'post') {
      v.facing = def.post.facing;
      r.task = null;
    } else if (arrived && r.task === 'vines') {
      v.facing = facing(v, vines);
      v.clip = 'snip';
      r.until = this.time + 1.3;
      this.rooms.puzzle.vinesCleared = true;
      this.emit({ type: 'sound', cue: 'vines', target: 'vines' });
      r.task = null;
      if (v.following) r.trail = this.route(v, player);
    }
  }

  private reunite(r: Resident, child: NPC) {
    const v = r.view;
    if (!r.reunited && v.area === 'sitting') {
      r.reunited = true;
      r.reunion = 'approach';
      this.say(child.id, v.id === 'gardener' ? 'おとうさん！' : 'おかあさん！');
      this.emit({ type: 'effect', effect: 'heart', target: child.id });
    }
    if (r.reunion === 'approach') {
      child.clip = 'walk';
      if (v.area !== 'sitting') r.reunion = 'return';
      else if (walk(child, [v], 3.4, PHYSICS.tick, .55)) {
        r.reunion = 'hug';
        r.hugUntil = this.time + 1.2;
        v.facing = facing(v, child);
        v.clip = 'hug';
        r.until = r.hugUntil;
      }
    }
    if (r.reunion === 'hug') {
      child.clip = 'hug';
      if (this.time >= r.hugUntil!) r.reunion = 'return';
    }
    if (r.reunion === 'return') {
      child.clip = 'walk';
      if (walk(child, [object(child.id)], PHYSICS.guestSpeed, PHYSICS.tick)) {
        child.clip = 'talk';
        child.facing = child.id === 'npc-a' ? Math.PI / 2 : -Math.PI / 2;
        r.reunion = undefined;
      }
    }
  }
}
