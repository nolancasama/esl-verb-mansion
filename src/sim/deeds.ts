import type { Area, WorldObject } from '../data/world';
import type { ConnectionDef } from '../data/architecture';
import { FLOWER_NAMES, LOCKS, READABLE_KINDS, VIEWS } from '../data/puzzles';
import { INGREDIENTS, POT_COLORS, type FlowerColor, type Ingredient } from '../data/inhabitants';

/**
 * Deeds: data for the verbs of the newer rooms. A deed names the verb, the room, the kinds of thing it acts on,
 * where to stand, the animation, and what it changes in the persistent room state. The simulation runs them all
 * through one pipeline (target, eligibility, approach, timeline, effect, discovery).
 */
export type Carried = 'picture' | 'basket' | 'meal' | 'flower' | null;
export interface RoomState {
  carried: Carried;
  carriedFlower: FlowerColor | null;
  /** The verb that picked the carried thing up. Only "carry" earns the basket's hidden discovery. */
  carriedVia: string | null;
  /** The sitting-room guest who was invited along. */
  invited: string | null;
  study: { lines: number; picture: 'none' | 'desk' | 'carried'; drawings: number; pinned: number };
  aquarium: { dirt: number; fedAt: number };
  greenhouse: {
    tomato: number; tomatoSick: boolean; carrot: number; corn: number;
    trimmed: boolean; trimmedAt: number; pots: number[]; growPot: number; growAt: number;
    basket: number; basketItems: Record<Ingredient, number>; basketHome: boolean;
    wateredAt: number; watered: string; regrowAt: number;
  };
  music: { radio: boolean };
  kitchen: {
    veg: 'whole' | 'washed' | 'cut'; bowl: 'empty' | 'mixed'; bowlVeg: boolean;
    plate: 'clean' | 'cooked' | 'dirty' | 'carried'; juice: number; garden: number; mealGarden: boolean; fridgeAt: number;
    ingredients: Ingredient[]; dish: Ingredient[];
  };
  /** Investigation progress. Nothing here is ever taken away again, so a solved puzzle stays solved. */
  puzzle: {
    /** Documents read at least once, in order: the journal. */
    read: string[];
    /** Things seen with one's own eyes that the journal keeps (the numbers in the tank). */
    clues: string[];
    /** Combination locks that are open. */
    opened: string[];
    bigKey: boolean;
    escaped: boolean;
    vinesCleared: boolean;
    stairsOpen: boolean;
    /** Locked shortcuts (connection ids) that have been opened: the bolt, the overgrown glass door. */
    shortcuts: string[];
  };
}
export const initialRooms = (): RoomState => ({
  carried: null, carriedFlower: null, carriedVia: null, invited: null,
  study: { lines: 0, picture: 'none', drawings: 0, pinned: 0 },
  aquarium: { dirt: 1, fedAt: -99 },
  greenhouse: {
    tomato: 0, tomatoSick: true, carrot: 3, corn: 3, trimmed: false, trimmedAt: -99,
    pots: [0, 0, 0], growPot: -1, growAt: -99, basket: 0, basketItems: { tomato: 0, carrot: 0, corn: 0 },
    basketHome: true, wateredAt: -99, watered: '', regrowAt: 0,
  },
  music: { radio: false },
  kitchen: { veg: 'whole', bowl: 'empty', bowlVeg: false, plate: 'clean', juice: 1, garden: 0, mealGarden: false, fridgeAt: -99, ingredients: [], dish: [] },
  puzzle: { read: [], clues: [], opened: [], bigKey: false, escaped: false, vinesCleared: false, stairsOpen: false, shortcuts: [] },
});

export interface DeedWorld {
  readonly rooms: RoomState;
  readonly time: number;
  say(text: string, target?: string): void;
  effect(effect: string, target?: string): void;
  /** Make a guest react to the player: turn to them and play a clip until the deed ends. */
  guest(id: string, clip: string): void;
  cooked(): void;
  offerFlower(): void;
  serveGhost(): void;
  canClearVines(): boolean;
  clearVines(): void;
  chapterEnd(): void;
}
type Side = 'east' | 'west' | 'north' | 'south' | 'beside' | 'here';
export interface Deed {
  verb: string;
  area: Area | 'any';
  /** Kinds this deed acts on. Empty: it is done on the spot. ['*']: anything in the room (except rugs). */
  kinds: readonly string[];
  /** Ignore things farther than this (m, from their edge), even when named. */
  range?: number;
  /** A bare verb with nothing named or selected only reaches things this close. */
  near?: number;
  /** After the deed, the camera goes to the player's eyes: to look, to read, or to turn a combination lock. */
  inspect?: 'look' | 'read' | 'lock';
  /** Nouns naming what is handed over rather than who gets it ("show the picture"). */
  about?: readonly string[];
  clip: string;
  /** A different animation for some kinds (pulling a carrot rather than picking a tomato). */
  clips?: Readonly<Record<string, string>>;
  duration: number;
  /** Which side of the object to stand on (per kind if needed). Default: here, no walking. */
  side?: Side | Readonly<Record<string, Side>>;
  /** A fixed standing spot, for objects reached across furniture. */
  stand?: { x: number; z: number };
  /** Turn this way once in place (read facing the room rather than the shelf). */
  facing?: number;
  /** Sit on this object for the deed, facing its `facing`. The player returns to the standing spot after. */
  seat?: string;
  /** Walking ends it, like listening or watching. Discovery comes early. */
  persistent?: boolean;
  /** Room whose collection it counts for; null never counts. Default: the room it happens in. */
  credit?: Area | null;
  /** Progress at which the effect happens. */
  applyAt?: number;
  /** After the effect, walk to this spot while still in the deed (carry a meal to the table). */
  travel?: { x: number; z: number; from: number; to: number; facing: number };
  /** Sound cue; default the verb. */
  cue?: string;
  /** This variant applies only in this situation (the first matching variant wins). */
  when?(w: DeedWorld): boolean;
  /** A reason it cannot happen now: a gentle line, a shrug, and no discovery. */
  needs?(w: DeedWorld, target?: WorldObject): string | null;
  apply?(w: DeedWorld, target?: WorldObject): void;
  /** Inner monologue shown while it happens. */
  line?(w: DeedWorld, target?: WorldObject): string | null;
}

const STUDY_SEAT = { seat: 'chair-study', stand: { x: -10.4, z: -6.95 } } as const;
const KITCHEN_SEAT = { seat: 'chair-kitchen', stand: { x: 1.05, z: -17.4 } } as const;
const TABLE_SPOT = { x: -.2, z: -18.15 };
const handsFull = (w: DeedWorld): string | null => w.rooms.carried ? '手が、いっぱいだよ。' : null;
const PICKUP_VERBS = ['carry', 'get', 'hold', 'grab', 'lift'];
const VEGETABLE_NAMES: Record<Ingredient, string> = { carrot: 'にんじん', tomato: 'トマト', corn: 'コーン' };
const MEAL_WORDS = ['meal', 'plate', 'food', 'soup'];

/** Ingredients are kinds, while the basket and kitchen counters still count individual vegetables. */
export function deliverBasket(rooms: RoomState): void {
  const { greenhouse: g, kitchen: k } = rooms;
  for (const kind of INGREDIENTS) {
    if (g.basketItems[kind] && !k.ingredients.includes(kind)) k.ingredients.push(kind);
    g.basketItems[kind] = 0;
  }
  k.garden += g.basket;
  k.veg = 'whole';
  g.basket = 0;
  g.basketHome = true;
  rooms.carried = null;
  rooms.carriedVia = null;
}

export function regrowVegetables(rooms: RoomState, time: number): void {
  const g = rooms.greenhouse;
  if (!g.regrowAt || time < g.regrowAt) return;
  const growing = INGREDIENTS.filter(kind => kind !== 'tomato' || !g.tomatoSick);
  for (const kind of growing) if (g[kind] < 3) g[kind]++;
  g.regrowAt = growing.some(kind => g[kind] < 3) ? time + 30 : 0;
}

export const DEEDS: readonly Deed[] = [
  // Study
  { verb: 'write', area: 'study', kinds: ['notebook', 'desk'], ...STUDY_SEAT, clip: 'desk-write', duration: 2.8,
    apply: w => { w.rooms.study.lines = Math.min(6, w.rooms.study.lines + 1); }, line: () => 'すらすら。ノートに、字がならんでいく。' },
  { verb: 'draw', area: 'study', kinds: ['pencil', 'picture', 'desk', 'notebook'], ...STUDY_SEAT, clip: 'desk-draw', duration: 3.4, applyAt: .85,
    needs: w => w.rooms.carried === 'picture' ? '絵をもったままだと、かけないよ。' : null,
    apply: w => { w.rooms.study.picture = 'desk'; w.rooms.study.drawings++; }, line: w => w.rooms.study.drawings % 2 ? 'いろえんぴつで、ぐるぐる……できた！' : 'しゃっ、しゃっ。いい絵になりそう！' },
  { verb: 'study', area: 'study', kinds: ['textbook', 'desk'], ...STUDY_SEAT, clip: 'desk-study', duration: 3.2,
    apply: w => { w.rooms.study.lines = Math.min(6, w.rooms.study.lines + 1); }, line: () => 'ふむふむ。だいじなところを、ノートにメモ。' },
  // A finished picture is picked up to be shown to someone; showing it is the hidden discovery.
  { verb: 'show', area: 'study', kinds: ['picture'], stand: { x: -9.8, z: -7.65 }, clip: 'reach', duration: 1.4, credit: null,
    when: w => w.rooms.study.picture === 'desk', needs: handsFull,
    apply: w => { w.rooms.study.picture = 'carried'; w.rooms.carried = 'picture'; w.rooms.carriedVia = 'show'; }, line: () => 'だれに、見せようかな？' },
  { verb: 'show', area: 'any', kinds: ['person'], about: ['picture'], side: 'beside', clip: 'show', duration: 3, credit: 'study',
    when: w => w.rooms.carried === 'picture',
    apply: (w, t) => {
      w.guest(t!.id, 'examine'); w.say('わあ、じょうず！ かべに かざろう！', t!.id); w.effect('heart', t!.id);
      w.rooms.carried = null; w.rooms.carriedVia = null; w.rooms.study.picture = 'none'; w.rooms.study.pinned = Math.min(3, w.rooms.study.pinned + 1);
    } },
  // Aquarium
  { verb: 'watch', area: 'aquarium', kinds: ['aquarium', 'bench'], seat: 'bench', stand: { x: 10.5, z: -13.8 }, clip: 'watch', duration: 8, persistent: true, applyAt: .2,
    line: () => 'ゆらゆら……。ずっと見ていられる。' },
  { verb: 'feed', area: 'aquarium', kinds: ['aquarium'], side: 'west', clip: 'feed-fish', duration: 3, applyAt: .45,
    apply: w => { w.rooms.aquarium.fedAt = w.time; w.rooms.aquarium.dirt = Math.min(1, w.rooms.aquarium.dirt + .2); }, line: () => 'ぱらぱら……。金魚が、ぱくぱく！' },
  { verb: 'clean', area: 'aquarium', kinds: ['aquarium'], side: 'west', clip: 'wipe', duration: 3.2, applyAt: .8,
    apply: w => { w.rooms.aquarium.dirt = 0; }, line: w => w.rooms.aquarium.dirt > .1 ? 'きゅっきゅっ。ガラスがピカピカに！' : 'もっとピカピカに！' },
  { verb: 'catch', area: 'aquarium', kinds: ['aquarium'], side: 'west', clip: 'net', duration: 3.6, line: () => 'そっと、そっと……。はい、おかえり！' },
  // Greenhouse
  { verb: 'water', area: 'greenhouse', kinds: ['tomato', 'carrot', 'corn', 'pot'], side: { tomato: 'east', carrot: 'east', corn: 'east', pot: 'west' }, clip: 'water', duration: 2.8, applyAt: .5,
    apply: (w, t) => {
      const g = w.rooms.greenhouse; g.wateredAt = w.time; g.watered = t!.id;
      if (t!.kind === 'pot') { const i = g.pots.indexOf(2); if (i >= 0) { g.pots[i] = 3; g.growPot = i; g.growAt = w.time; } }
    }, line: (w, t) => t?.kind === 'pot' && w.rooms.greenhouse.pots.includes(2) ? 'ぐんぐん……花がさいた！' : 'しゃわしゃわ〜。はっぱが、げんきになった！' },
  { verb: 'grow', area: 'greenhouse', kinds: ['pot'], side: 'west', clip: 'plant', duration: 3.6, applyAt: .45,
    apply: w => { const g = w.rooms.greenhouse, i = g.pots.indexOf(0); if (i >= 0) { g.pots[i] = 2; g.growPot = i; g.growAt = w.time; } },
    line: w => w.rooms.greenhouse.pots.includes(0) ? 'たねを うえて……にょきにょき！' : 'うえきばちは、もういっぱい。やさしく、おせわしよう。' },
  { verb: 'cut', area: 'greenhouse', kinds: ['tomato', 'scissors'], side: 'east', clip: 'snip', duration: 2.8, applyAt: .5,
    apply: w => { w.rooms.greenhouse.trimmed = true; w.rooms.greenhouse.trimmedAt = w.time; },
    line: w => w.rooms.greenhouse.trimmed ? 'もう、すっきりしてるね。ちょきん。' : 'ちょきちょき。のびすぎた はっぱが、すっきり！' },
  { verb: 'pick', area: 'greenhouse', kinds: INGREDIENTS, side: 'east', clip: 'pick', clips: { carrot: 'pull-carrot' }, duration: 2.4, applyAt: .45,
    needs: (w, t) => {
      const g = w.rooms.greenhouse;
      if (t?.kind === 'tomato' && g.tomatoSick) return 'しおれている……。';
      if (t && !g[t.kind as Ingredient]) return 'いまは、とれるのが ないみたい。またあとで。';
      return w.rooms.carried === 'basket' ? null : handsFull(w);
    },
    apply: (w, t) => {
      const g = w.rooms.greenhouse, kind = t!.kind as Ingredient;
      g[kind]--;
      g.basketItems[kind]++;
      g.basket++;
      if (!g.regrowAt) g.regrowAt = w.time + 30;
    },
    line: (_w, t) => t?.kind === 'carrot' ? 'うんとこしょ！ にんじんが ぬけた！' : t?.kind === 'corn' ? 'コーンが とれた！' : 'まっかな トマト、とれた！' },
  { verb: 'pick', area: 'greenhouse', kinds: ['flower'], stand: { x: 11.75, z: -22 }, clip: 'pick', duration: 2.4, applyAt: .45,
    needs: handsFull,
    apply: (w, t) => {
      const color = t!.color as FlowerColor;
      w.rooms.greenhouse.pots[POT_COLORS.indexOf(color)] = 0;
      w.rooms.carried = 'flower';
      w.rooms.carriedFlower = color;
      w.rooms.carriedVia = 'pick';
    },
    line: (_w, t) => FLOWER_NAMES[t!.color as FlowerColor] + ' 花を つんだよ。' },
  { verb: 'show', area: 'greenhouse', kinds: ['scarecrow'], about: ['flower'], side: 'beside', clip: 'show', duration: 2.4, credit: null,
    when: w => w.rooms.carried === 'flower', apply: w => w.offerFlower() },
  { verb: 'carry', area: 'greenhouse', kinds: ['basket'], side: 'east', clip: 'lift-basket', duration: 1.6, credit: null,
    needs: w => handsFull(w) ?? (w.rooms.greenhouse.basket ? null : 'からっぽのかごを はこんでも、しかたないね。'),
    apply: w => { w.rooms.carried = 'basket'; w.rooms.carriedVia = 'carry'; w.rooms.greenhouse.basketHome = false; }, line: () => 'よいしょ。どこへ もっていこうかな？' },
  // Music room
  { verb: 'turn on', area: 'music', kinds: ['radio'], side: 'east', clip: 'press', duration: 1.5, applyAt: .45,
    apply: w => { w.rooms.music.radio = true; w.effect('note', 'radio'); }, line: w => w.rooms.music.radio ? 'もう、ながれているよ♪' : 'カチッ。♪〜' },
  { verb: 'turn off', area: 'music', kinds: ['radio'], side: 'east', clip: 'press', duration: 1.5, applyAt: .45,
    apply: w => { w.rooms.music.radio = false; }, line: () => 'カチッ。しーん……。' },
  { verb: 'listen', area: 'music', kinds: ['radio', 'piano', 'guitar', 'drum'], clip: 'listen-music', duration: 8, persistent: true, applyAt: .2,
    needs: w => w.rooms.music.radio ? null : 'しーん……。なにも きこえないね。', line: () => 'いい曲……。からだが、かってにゆれる。' },
  { verb: 'sing', area: 'music', kinds: [], clip: 'sing', duration: 2.8, line: w => w.rooms.music.radio ? 'ラジオにあわせて、ららら〜♪' : 'ららら〜♪ 声が、へやにひびく！' },
  { verb: 'dance', area: 'music', kinds: [], clip: 'dance-big', duration: 3.4, line: w => w.rooms.music.radio ? 'ノリノリ！ くるっと ターン！' : '音楽なしでも、おどっちゃう！' },
  { verb: 'play', area: 'music', kinds: ['piano', 'stool'], seat: 'stool', stand: { x: 11.95, z: -8.3 }, clip: 'piano', duration: 3.4, cue: 'piano', line: () => 'ポロロン♪ ……いい音！' },
  { verb: 'play', area: 'music', kinds: ['guitar'], side: 'east', clip: 'guitar', duration: 3.4, cue: 'guitar', line: () => 'ジャカジャーン♪' },
  { verb: 'play', area: 'music', kinds: ['drum'], side: 'west', clip: 'drum', duration: 3, cue: 'drum', line: () => 'ドンドコ ドン！' },
  { verb: 'invite', area: 'sitting', kinds: ['person'], side: 'beside', clip: 'come', duration: 2, credit: null,
    needs: (w, t) => w.rooms.invited ? 'もう、ひとり ついてきてくれているよ。' : t?.id.startsWith('npc-') ? null : '子どもたちを さそってみよう。',
    apply: (w, t) => { w.rooms.invited = t!.id; w.guest(t!.id, 'join'); w.say('いいよ！ どこへ いくの？', t!.id); } },
  // Kitchen
  { verb: 'wash', area: 'kitchen', kinds: ['sink', 'plate', 'board'], stand: { x: -4.27, z: -19.45 }, clip: 'wash', duration: 3,
    apply: w => { const k = w.rooms.kitchen; if (k.plate === 'dirty') k.plate = 'clean'; else if (k.veg === 'whole') k.veg = 'washed'; },
    line: w => w.rooms.kitchen.plate === 'dirty' ? 'ごしごし。おさらが ピカピカ！' : w.rooms.kitchen.veg === 'whole' ? 'やさいを ジャブジャブ。' : '手を あらった。さっぱり！' },
  { verb: 'cut', area: 'kitchen', kinds: ['board'], side: 'east', clip: 'chop', duration: 2.8, applyAt: .7,
    apply: w => { w.rooms.kitchen.veg = 'cut'; }, line: () => 'トントントン。こまかく きれた！' },
  { verb: 'mix', area: 'kitchen', kinds: ['mixing-bowl'], side: 'east', clip: 'stir', duration: 2.8, applyAt: .2,
    apply: w => { const k = w.rooms.kitchen; k.bowl = 'mixed'; if (k.veg === 'cut') { k.bowlVeg = true; k.veg = 'whole'; } }, line: () => 'ぐるぐる、ぐるぐる。まざってきた！' },
  { verb: 'cook', area: 'kitchen', kinds: ['stove'], side: 'east', clip: 'cook', duration: 4.8, applyAt: .58,
    travel: { ...TABLE_SPOT, from: .6, to: .92, facing: 0 },
    needs: handsFull,
    apply: w => {
      const k = w.rooms.kitchen;
      k.plate = 'cooked';
      k.dish = k.ingredients.sort();
      k.ingredients = [];
      k.mealGarden = k.garden > 0;
      k.garden = 0;
      k.bowl = 'empty';
      k.bowlVeg = false;
      w.cooked();
    },
    line: w => {
      const ingredients = w.rooms.kitchen.ingredients;
      if (!ingredients.length) return 'ジュージュー！ いいにおい……できあがり！';
      const names = INGREDIENTS.filter(kind => ingredients.includes(kind)).map(kind => VEGETABLE_NAMES[kind]);
      return names.join('と ') + 'の スープが できた！';
    } },
  { verb: 'eat', area: 'kitchen', kinds: ['plate', 'bread', 'table', 'chair'], ...KITCHEN_SEAT, clip: 'eat-seat', duration: 3.2, applyAt: .75,
    apply: w => { if (w.rooms.kitchen.plate === 'cooked') w.rooms.kitchen.plate = 'dirty'; },
    line: w => w.rooms.kitchen.plate === 'cooked' ? 'もぐもぐ……おいしい！ ぜんぶ食べちゃった。' : 'パンを もぐもぐ。おいしい！' },
  { verb: 'drink', area: 'kitchen', kinds: ['cup', 'table', 'chair'], ...KITCHEN_SEAT, clip: 'drink-seat', duration: 2.6, applyAt: .6,
    apply: w => { w.rooms.kitchen.juice = Math.max(0, w.rooms.kitchen.juice - .5); }, line: () => 'ごくごく……ぷはー！ つめたい ジュース！' },
  { verb: 'open', area: 'kitchen', kinds: ['fridge'], side: 'east', clip: 'reach', duration: 1.8, credit: null,
    apply: w => { w.rooms.kitchen.fridgeAt = w.time; w.rooms.kitchen.juice = 1; }, line: () => 'ひんやり！ ジュースを ついでおこう。' },
  { verb: 'serve', area: 'kitchen', kinds: ['plate', 'table'], stand: TABLE_SPOT, clip: 'reach', duration: 1.4, credit: null,
    when: w => w.rooms.kitchen.plate === 'cooked', needs: handsFull,
    apply: w => { w.rooms.kitchen.plate = 'carried'; w.rooms.carried = 'meal'; w.rooms.carriedVia = 'serve'; }, line: () => 'だれに 出そうかな？' },
  ...['serve', 'show'].map((verb): Deed => ({
    verb, area: 'any', kinds: ['person', 'ghost'], about: MEAL_WORDS, side: 'beside', clip: 'serve', duration: 3.4, credit: 'kitchen',
    when: w => w.rooms.carried === 'meal',
    apply: (w, t) => {
      w.rooms.carried = null;
      w.rooms.carriedVia = null;
      w.rooms.kitchen.plate = 'dirty';
      if (t!.kind === 'ghost') w.serveGhost();
      else {
        w.guest(t!.id, 'eat');
        w.say('いただきます！ ……おいしい！', t!.id);
        w.effect('heart', t!.id);
      }
    },
  })),
  // Investigation. Look at anything; read notes and books; turn the dials of a combination lock.
  // The player walks over, then the camera moves to their eyes (see Mansion.beginInspect).
  { verb: 'look', area: 'any', kinds: ['*'], near: 2, inspect: 'look', clip: 'peer', duration: .9 },
  { verb: 'read', area: 'any', kinds: READABLE_KINDS, inspect: 'read', clip: 'peer', clips: { bookshelf: 'read-book' }, duration: 1.2 },
  ...Object.values(LOCKS).flatMap(lock => ['open', 'turn'].map((verb): Deed => ({
    verb, area: lock.area, kinds: [lock.id], inspect: 'lock', clip: 'reach', duration: .8, credit: null,
    needs: w => w.rooms.puzzle.opened.includes(lock.id) ? 'もう、あいているよ。' : null,
  }))),
  // The sealed entrance and the two obstacles at the stairs.
  { verb: 'open', area: 'foyer', kinds: ['frontdoor'], range: 3.5, clip: 'reach', duration: 2.2, credit: null,
    needs: () => 'びくとも しない……。ふしぎな ちからで とじられている。' },
  ...['cut', 'pull', 'pick', 'clear'].map((verb): Deed => ({
    verb, area: 'hall', kinds: ['vine'], stand: VIEWS.vines.stand, clip: 'reach', duration: 1.4, credit: null,
    needs: w => w.canClearVines() ? null : 'かたくて きれない……。すぐに のびてくる。',
    apply: w => w.clearVines(),
  })),
  { verb: 'open', area: 'hall', kinds: ['gate'], stand: VIEWS['stair-gate'].stand, clip: 'reach', duration: 2.2, applyAt: .55, cue: 'stair-gate',
    needs: w => {
      const puzzle = w.rooms.puzzle;
      if (puzzle.stairsOpen) return 'もう、あいているよ。';
      if (!puzzle.vinesCleared) return 'つるが じゃまで あかない。';
      return puzzle.bigKey ? null : 'カギが かかっている。';
    },
    apply: w => {
      w.rooms.puzzle.stairsOpen = true;
      w.chapterEnd();
      w.effect('chapter-end');
    },
    line: () => 'カチャッ！ もんが あいた！' },
  // Locked shortcuts. The storage-room bolt is drawn from inside the storage room; the glass door to the aquarium is
  // overgrown until the gardener is back (he clears it when he is restored).
  ...['open', 'pull', 'push', 'unlock'].map((verb): Deed => ({
    verb, area: 'storage', kinds: ['bolted'], side: 'west', clip: 'reach', duration: 1.6, applyAt: .55, credit: null, cue: 'unlock',
    apply: w => { if (!w.rooms.puzzle.shortcuts.includes('storage-kitchen')) w.rooms.puzzle.shortcuts.push('storage-kitchen'); },
    line: () => 'ガチャン！ かんぬきを はずした。キッチンへの ちかみちだ！' })),
  ...['open', 'pull', 'push', 'unlock'].map((verb): Deed => ({
    verb, area: 'kitchen', kinds: ['bolted'], clip: 'reach', duration: 1, credit: null,
    needs: () => 'あかない……。むこうがわから かんぬきが かかっている。' })),
  ...['open', 'cut', 'pull', 'clear', 'pick'].map((verb): Deed => ({
    verb, area: 'any', kinds: ['thicket'], clip: 'reach', duration: 1, credit: null,
    needs: () => 'ガラスの ドアが、かたい つるで ふさがっている……。' })),
  // Putting a carried thing back.
  { verb: 'drop', area: 'any', kinds: [], clip: 'reach', duration: 1.3, credit: null, when: w => !!w.rooms.carried,
    apply: w => putBack(w.rooms), line: () => 'もとのばしょに、もどしておこう。' },
  // Other words for picking up the picture, the basket or the meal: no discovery.
  ...PICKUP_VERBS.flatMap((verb): Deed[] => [
    { verb, area: 'study', kinds: ['picture'], stand: { x: -9.8, z: -7.65 }, clip: 'reach', duration: 1.4, credit: null, when: w => w.rooms.study.picture === 'desk', needs: handsFull,
      apply: w => { w.rooms.study.picture = 'carried'; w.rooms.carried = 'picture'; w.rooms.carriedVia = verb; } },
    ...(verb === 'carry' ? [] : [{ verb, area: 'greenhouse', kinds: ['basket'], side: 'east', clip: 'lift-basket', duration: 1.6, credit: null,
      needs: (w: DeedWorld) => handsFull(w) ?? (w.rooms.greenhouse.basket ? null : 'かごは、からっぽだよ。'),
      apply: (w: DeedWorld) => { w.rooms.carried = 'basket'; w.rooms.carriedVia = verb; w.rooms.greenhouse.basketHome = false; } } as Deed]),
    { verb, area: 'kitchen', kinds: ['plate'], stand: TABLE_SPOT, clip: 'reach', duration: 1.4, credit: null, when: w => w.rooms.kitchen.plate === 'cooked', needs: handsFull,
      apply: w => { w.rooms.kitchen.plate = 'carried'; w.rooms.carried = 'meal'; w.rooms.carriedVia = verb; } },
  ]),
];

/** Carried things go back where they came from. */
export function putBack(rooms: RoomState): void {
  if (rooms.carried === 'picture') rooms.study.picture = 'desk';
  if (rooms.carried === 'basket') rooms.greenhouse.basketHome = true;
  if (rooms.carried === 'meal') rooms.kitchen.plate = 'cooked';
  if (rooms.carriedFlower) rooms.greenhouse.pots[POT_COLORS.indexOf(rooms.carriedFlower)] = 3;
  rooms.carriedFlower = null;
  rooms.carried = null; rooms.carriedVia = null;
}

/** Objects whose presence depends on room state. */
export function present(o: WorldObject, rooms: RoomState): boolean {
  if (o.id === 'drawing') return rooms.study.picture === 'desk';
  if (o.kind === 'bolted') return !rooms.puzzle.shortcuts.includes('storage-kitchen');
  if (o.kind === 'thicket') return !rooms.puzzle.shortcuts.includes('greenhouse-aquarium');
  if (o.id === 'basket') return rooms.greenhouse.basketHome;
  if (o.id === 'chest-note') return rooms.puzzle.opened.includes('chest');
  if (o.id === 'safe-letter') return rooms.puzzle.opened.includes('safe');
  if (o.id === 'vines') return !rooms.puzzle.vinesCleared;
  if (o.kind === 'flower') return rooms.greenhouse.pots[POT_COLORS.indexOf(o.color as FlowerColor)] === 3;
  return true;
}

/** Doorways open now: every unlocked one, and the locked shortcuts once opened. */
export const passableFor = (rooms: RoomState) => (k: ConnectionDef): boolean => !k.lock || rooms.puzzle.shortcuts.includes(k.id);
