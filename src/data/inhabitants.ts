import type { Area } from './world';

/**
 * The cursed inhabitants. Phase 1 builds the gardener and the chef; the musician, artist and scientist follow in
 * phase 2 with the first floor (SPEC.md). Each was a person; the monster hid their memories and changed their form.
 * Memory comes back in stages (0 cursed, 1 recognises, 2 partial, 3 restored), shown by behaviour, never by a meter.
 * The conditions live in src/sim/inhabitants.ts; this file is what they are, where they live and what they can do.
 */
export type InhabitantId = 'gardener' | 'chef';

export interface InhabitantDef {
  id: InhabitantId;
  /** Japanese for speech bubbles and the journal. */
  name: string;
  /** The cursed form and the world object that is it. */
  form: 'scarecrow' | 'ghost';
  object: string;
  /** Where the cursed form is, and where the restored person stands when not following (their post). */
  area: Area;
  post: { x: number; z: number; facing: number };
  /** Their child in the sitting room, who wrote the clue. */
  child: 'npc-a' | 'npc-b';
  /** The document that tells the student what they loved. */
  clue: string;
  /** What they do for the player once restored. */
  ability: 'clear-vines' | 'stairs-key';
  /** Japanese lines for "talk" once restored, in rotation. Never English answers. */
  talk: readonly string[];
}

export const INHABITANTS: readonly InhabitantDef[] = [
  { id: 'gardener', name: 'にわしの おじさん', form: 'scarecrow', object: 'scarecrow', area: 'greenhouse',
    post: { x: 7.4, z: -22.8, facing: -Math.PI / 2 }, child: 'npc-a', clue: 'diary', ability: 'clear-vines',
    talk: ['ありがとう！ 花の 色で、ぜんぶ 思い出したよ。', 'かいだんの つるは、のろいの つるだ。わたしなら きれる。', 'ハナは げんきかい？ あの子が 日記を 書いていたんだね。'] },
  { id: 'chef', name: 'コックの おばさん', form: 'ghost', object: 'ghost', area: 'kitchen',
    post: { x: -3.6, z: -15.75, facing: -Math.PI / 2 }, child: 'npc-b', clue: 'soup-letter', ability: 'stairs-key',
    talk: ['かいぶつは、大きな 音に よってくるわ。しずかにね。', 'こわく なったら、かくれるのよ。どの へやにも かくれる ばしょが あるわ。', 'おしゃべりの へやには、かいぶつは 入れないの。', 'かいだんの 上にも、まだ のろわれた 人が いるの……。'] },
];
export const inhabitant = (id: InhabitantId): InhabitantDef => INHABITANTS.find(i => i.id === id)!;

/** Seconds the transformation takes; the form swaps at 60%. */
export const TRANSFORM_SECONDS = 4.5;
/** The dog counts as "with" the scarecrow within this distance in the greenhouse. */
export const DOG_NEAR_SCARECROW = 3.2;
/** Flower colours of the three pots, index 0 (far end) to 2. The gardener loved yellow (see the diary). */
export const POT_COLORS = ['red', 'blue', 'yellow'] as const;
export type FlowerColor = typeof POT_COLORS[number];
export const FAVORITE_FLOWER: FlowerColor = 'yellow';
/** Vegetables the greenhouse grows, and the soup the chef's son remembers (see the letter): exactly these. */
export const INGREDIENTS = ['tomato', 'carrot', 'corn'] as const;
export type Ingredient = typeof INGREDIENTS[number];
export const FAVORITE_SOUP: readonly Ingredient[] = ['carrot', 'tomato'];
