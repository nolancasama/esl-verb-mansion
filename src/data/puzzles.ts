import { OBJECTS, type Area } from './world';
import type { FlowerColor } from './inhabitants';

/**
 * Puzzle data: readable documents, the words they use, combination locks, and where the eyes go when the
 * player looks at or reads something. The combinations are derived from the world itself, so a clue and
 * its answer cannot drift apart (see puzzles.test.ts).
 */

export interface DocumentDef {
  id: string;
  /** Japanese title for the journal (may contain <ruby>). Never a translation of the text. */
  title: string;
  /** How the paper looks: a small note, a book page, or a sign. */
  style: 'note' | 'book' | 'sign';
  /** Where it is found, for the journal. */
  area: Area;
  lines: readonly string[];
}

export const DOCUMENTS: Readonly<Record<string, DocumentDef>> = {
  'door-sign': { id: 'door-sign', title: 'げんかんの はり<ruby>紙<rt>がみ</rt></ruby>', style: 'sign', area: 'foyer',
    lines: ['Help us!', 'A monster lives in this house.', 'It changed our family.', 'Find the notes. Look and read.'] },
  'study-note': { id: 'study-note', title: '<ruby>勉強<rt>べんきょう</rt></ruby>の<ruby>部屋<rt>へや</rt></ruby>の メモ', style: 'note', area: 'study',
    lines: ['The key is on the shelf in the storage room.', 'The wooden box is very strong.'] },
  'old-book': { id: 'old-book', title: 'ふるい <ruby>本<rt>ほん</rt></ruby>', style: 'book', area: 'study',
    lines: ['This is an old house.', 'At night, something walks in the hall.', 'Listen. Be quiet.', 'When it comes, hide!', 'It cannot go into the sitting room.'] },
  'fish-note': { id: 'fish-note', title: 'クローゼットの メモ', style: 'note', area: 'gallery',
    lines: ['There are three numbers behind the fish.', 'But the glass is very dirty.'] },
  'clock-note': { id: 'clock-note', title: 'たからばこの メモ', style: 'note', area: 'music',
    lines: ['Three numbers open the safe.', 'The first number: Look at the big clock. What time is it?',
      'The second number: How many red books are in the study?', 'The third number: How many chairs are in the sitting room?'] },
  // The cursed inhabitants' children wrote these. Each says what their parent loved; the student acts on it.
  diary: { id: 'diary', title: 'ハナの <ruby>日記<rt>にっき</rt></ruby>', style: 'book', area: 'dog',
    lines: ['My father is a gardener.', 'He goes to the greenhouse every morning.', 'Our dog goes with him.', 'My father loves flowers.', 'His favorite flowers are yellow.', '- Hana'] },
  'soup-letter': { id: 'soup-letter', title: 'ケンの <ruby>手紙<rt>てがみ</rt></ruby>', style: 'note', area: 'dog',
    lines: ['My mother is a cook.', 'She makes tomato soup for me.', 'She puts tomatoes and carrots in it.', 'I love her soup!', '- Ken'] },
};

/** Which object holds which document. */
export const READABLE: Readonly<Record<string, string>> = {
  'door-sign': 'door-sign', 'study-note': 'study-note', bookshelf: 'old-book', 'closet-note': 'fish-note', 'chest-note': 'clock-note',
  diary: 'diary', 'safe-letter': 'soup-letter',
};
export const READABLE_KINDS: readonly string[] = [...new Set(OBJECTS.filter(o => READABLE[o.id]).map(o => o.kind))];

/** One gloss per word, for tapping a single word while reading. Never a whole sentence. */
export const GLOSSARY: Readonly<Record<string, string>> = {
  the: '（ものの <ruby>名前<rt>なまえ</rt></ruby>の まえに つく）', a: 'ひとつの', an: 'ひとつの', this: 'この', it: 'それ', you: 'あなた',
  is: '〜です／〜に ある', are: '〜です／〜が ある', be: '〜で いる', do: 'する', not: '〜しない', there: '（there are 〜：〜が ある）',
  door: 'ドア', locked: 'カギが かかっている', need: 'ひつよう', big: '<ruby>大<rt>おお</rt></ruby>きい', key: 'かぎ', find: 'みつける',
  notes: 'メモ（いくつか）', in: '〜の <ruby>中<rt>なか</rt></ruby>に', house: 'いえ', look: '<ruby>見<rt>み</rt></ruby>る', and: '〜と／そして', read: 'よむ',
  on: '〜の <ruby>上<rt>うえ</rt></ruby>に', shelf: 'たな', storage: 'ものおき', room: 'へや', wooden: '<ruby>木<rt>き</rt></ruby>の', box: 'はこ',
  very: 'とても', strong: 'じょうぶな', old: 'ふるい', at: '〜に（<ruby>時間<rt>じかん</rt></ruby>）', night: 'よる', something: 'なにか',
  walks: 'あるく', hall: 'ろうか', listen: 'きく', quiet: 'しずかな', run: 'はしる', dark: 'くらやみ', three: '3',
  numbers: 'すうじ（いくつか）', number: 'すうじ', behind: '〜の うしろに', fish: 'さかな', but: 'でも', glass: 'ガラス', dirty: 'よごれている',
  open: 'あける', safe: 'きんこ', first: '1ばんめの', second: '2ばんめの', third: '3ばんめの', clock: 'とけい', what: 'なに', time: '<ruby>時間<rt>じかん</rt></ruby>',
  how: 'どのくらい（how many：いくつ）', many: 'たくさんの', red: 'あかい', books: '<ruby>本<rt>ほん</rt></ruby>（いくつか）',
  study: 'べんきょうする（the study：<ruby>勉強<rt>べんきょう</rt></ruby>の<ruby>部屋<rt>へや</rt></ruby>）', chairs: 'いす（いくつか）', sitting: 'すわっている（sitting room：おしゃべりのへや）',
  help: 'たすける', us: 'わたしたちを', monster: 'かいぶつ', lives: 'すんでいる', changed: 'かえた', our: 'わたしたちの', family: 'かぞく',
  when: '〜とき', comes: 'くる', hide: 'かくれる', cannot: '〜できない', go: 'いく', into: '〜の <ruby>中<rt>なか</rt></ruby>へ',
  my: 'わたしの', father: 'おとうさん', gardener: 'にわし（<ruby>植物<rt>しょくぶつ</rt></ruby>の せわを する <ruby>人<rt>ひと</rt></ruby>）', he: 'かれ（おとこの <ruby>人<rt>ひと</rt></ruby>）',
  goes: 'いく', to: '〜へ', greenhouse: 'おんしつ', every: 'まい〜', morning: 'あさ', dog: 'いぬ', with: '〜と いっしょに', him: 'かれを／かれと',
  loves: 'だいすき', flowers: '<ruby>花<rt>はな</rt></ruby>（いくつか）', his: 'かれの', favorite: 'いちばん すきな', yellow: 'きいろい',
  mother: 'おかあさん', cook: 'りょうりする <ruby>人<rt>ひと</rt></ruby>／りょうりする', she: 'かのじょ（おんなの <ruby>人<rt>ひと</rt></ruby>）', makes: 'つくる',
  tomato: 'トマト', soup: 'スープ', for: '〜の ために', me: 'わたしに', puts: 'いれる', tomatoes: 'トマト（いくつか）', carrots: 'にんじん（いくつか）',
  i: 'わたし', love: 'だいすき', her: 'かのじょの', hana: 'ハナ（なまえ）', ken: 'ケン（なまえ）',
};
/** Words and the text between them, for drawing a document with tappable words. */
export function tokens(line: string): { text: string; word?: string }[] {
  return line.split(/([A-Za-z']+)/).filter(Boolean).map(text => /^[A-Za-z']+$/.test(text) ? { text, word: text.toLowerCase() } : { text });
}

/** Thirty-six books, four rows of nine, as they stand on the study shelf. Exactly the red ones are counted. */
export type BookColor = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'cream';
const OTHER: readonly BookColor[] = ['blue', 'green', 'yellow', 'purple', 'cream'];
const RED_SPOTS = new Set(['0:2', '1:6', '2:0', '3:4']);
export const BOOK_COLORS: readonly BookColor[] = Array.from({ length: 36 }, (_, i) => {
  const row = Math.floor(i / 9), slot = i % 9;
  return RED_SPOTS.has(`${row}:${slot}`) ? 'red' : OTHER[(slot + row * 2) % OTHER.length];
});
export const RED_BOOKS = BOOK_COLORS.filter(color => color === 'red').length;
/** The hallway clock stopped at this hour (minute hand on twelve). */
export const CLOCK_HOUR = 7;
/** The three digits standing behind the fish, left to right as seen from the front of the tank. */
export const AQUARIUM_DIGITS = [5, 1, 8] as const;
export const SITTING_CHAIRS = OBJECTS.filter(o => o.area === 'sitting' && o.kind === 'chair').length;

export interface LockDef { id: string; area: Area; code: string }
export const LOCKS: Readonly<Record<string, LockDef>> = {
  chest: { id: 'chest', area: 'music', code: AQUARIUM_DIGITS.join('') },
  safe: { id: 'safe', area: 'dog', code: `${CLOCK_HOUR}${RED_BOOKS}${SITTING_CHAIRS}` },
};

/** Where to stand and what the eyes rest on when looking at or reading a thing. Others use a generic view. */
export interface ViewDef { stand: { x: number; z: number }; focus: { x: number; y: number; z: number }; fov: number }
export const VIEWS: Readonly<Record<string, ViewDef>> = {
  aquarium: { stand: { x: 12.65, z: -13.8 }, focus: { x: 13.75, y: .98, z: -13.8 }, fov: 50 },
  clock: { stand: { x: -4, z: -2.5 }, focus: { x: -5.1, y: 1.45, z: -2.5 }, fov: 42 },
  bookshelf: { stand: { x: -7.8, z: -6.85 }, focus: { x: -7.8, y: .95, z: -8.47 }, fov: 62 },
  chest: { stand: { x: 12.8, z: -6.5 }, focus: { x: 13.45, y: .33, z: -6.5 }, fov: 46 },
  'chest-note': { stand: { x: 12.8, z: -6.5 }, focus: { x: 13.5, y: .45, z: -6.5 }, fov: 46 },
  safe: { stand: { x: -12, z: -14.2 }, focus: { x: -12, y: .45, z: -15.3 }, fov: 50 },
  'safe-letter': { stand: { x: -12, z: -14.2 }, focus: { x: -12, y: .42, z: -15.45 }, fov: 46 },
  diary: { stand: { x: -7.95, z: -14.95 }, focus: { x: -7.95, y: .8, z: -15.72 }, fov: 44 },
  scarecrow: { stand: { x: 8.55, z: -20.25 }, focus: { x: 9.6, y: 1.35, z: -19.7 }, fov: 48 },
  'stair-gate': { stand: { x: 0, z: -2.2 }, focus: { x: 0, y: 1.1, z: -3.4 }, fov: 62 },
  vines: { stand: { x: 0, z: -2.2 }, focus: { x: 0, y: 1.0, z: -3.25 }, fov: 62 },
  'cellar-door': { stand: { x: -3.5, z: -12.6 }, focus: { x: -3.5, y: 1.0, z: -13.95 }, fov: 58 },
  'front-door': { stand: { x: 0, z: 6.6 }, focus: { x: 0, y: 1.1, z: 7.95 }, fov: 64 },
  'door-sign': { stand: { x: .32, z: 6.7 }, focus: { x: .32, y: 1.3, z: 7.86 }, fov: 46 },
  'study-note': { stand: { x: -11.1, z: -7.55 }, focus: { x: -11, y: 1.26, z: -8.92 }, fov: 44 },
  'locked-door': { stand: { x: 12, z: 4.5 }, focus: { x: 12.85, y: .8, z: 4.5 }, fov: 50 },
  'closet-note': { stand: { x: 12, z: 4.5 }, focus: { x: 12.95, y: .85, z: 4.5 }, fov: 46 },
};

export const FLOWER_NAMES: Record<FlowerColor, string> = { red: 'あかい', blue: 'あおい', yellow: 'きいろい' };
interface LookState {
  dirt: number;
  opened: readonly string[];
  doorOpen: boolean;
  escaped: boolean;
  gardenerStage?: number;
  tomatoSick?: boolean;
  stairsOpen?: boolean;
  vinesCleared?: boolean;
}

/** What the player notices when looking. Japanese, and never the English answer. */
export function lookLine(id: string, kind: string, state: LookState): string | null {
  if (id === 'aquarium') return state.dirt > .35 ? 'ガラスが よごれていて、<ruby>中<rt>なか</rt></ruby>が よく<ruby>見<rt>み</rt></ruby>えない……。' : 'さかなの うしろに、なにか ある……！';
  if (id === 'clock') return '<ruby>大<rt>おお</rt></ruby>きな とけい。はりが うごいていない。';
  if (id === 'bookshelf') return 'いろいろな <ruby>色<rt>いろ</rt></ruby>の <ruby>本<rt>ほん</rt></ruby>が ならんでいる。';
  if (id === 'chest' || id === 'safe') return state.opened.includes(id) ? 'もう、あいている。' : 'ダイヤルが 3つ ついている。';
  if (id === 'front-door') return 'ドアが かたく とじている。なにか はってあるよ。';
  if (id === 'cellar-door') return 'ゆかの したへ つづく ドアだ。';
  if (id === 'vines') return 'つるが もんに からみついている。';
  if (id === 'stair-gate') {
    if (state.stairsOpen) return 'もんの むこうは、くらい かいだんだ。';
    return state.vinesCleared ? 'もんに カギが かかっている。' : 'つるで もんが かくれている。';
  }
  if (id === 'scarecrow') {
    if (state.gardenerStage === 2) return 'きいろい 花の ほうを 見ている……。';
    if (state.gardenerStage === 1) return 'かおを あげた！ いぬを 見ているよ。';
    return 'かかしが うつむいている。';
  }
  if (id === 'ghost') return 'ふわふわ……おなかが すいているのかな？';
  if (id === 'tomato' && state.tomatoSick) return 'はっぱが しおれている……。';
  if (id === 'corn') return 'おおきな はっぱの あいだに、コーンが あるよ。';
  if (kind === 'flower') {
    const color = OBJECTS.find(o => o.id === id)?.color as FlowerColor | undefined;
    return color ? FLOWER_NAMES[color] + ' 花が さいている。' : '花が さいている。';
  }
  if (id === 'locked-door') return state.doorOpen ? null : '<ruby>小<rt>ちい</rt></ruby>さな カギあなが ある。';
  if (kind === 'note' || kind === 'letter' || kind === 'diary') return 'なにか <ruby>英語<rt>えいご</rt></ruby>が <ruby>書<rt>か</rt></ruby>いてある。';
  return null;
}
