// Frozen contract between the language layer (pure, no DOM/three) and the game.

/** One entry per canonical verb. */
export interface VerbEntry {
  /** Canonical English verb, lower case. Also the action id. */
  id: string;
  /** Main Japanese gloss shown to the player (kana or very easy kanji). */
  ja: string;
  /** Other Japanese spellings (kana and kanji) that should find this verb in the lookup. */
  jaAccepted: readonly string[];
  /** English synonyms / inflections that mean this verb, e.g. pet -> touch, chat -> talk. */
  synonyms: readonly string[];
}

/** One entry per kind of thing that can be named in "verb object" commands. */
export interface NounEntry {
  /** Object kind, e.g. "dog". */
  id: string;
  ja: string;
  /** Other English words for it, e.g. puppy. */
  synonyms: readonly string[];
}

export type ParseResult =
  /** A known verb, optionally with a known noun. `corrected` is set when a typo was fixed. */
  | { kind: "command"; verb: string; noun?: string; color?: string; corrected?: string }
  /** Nothing typed. */
  | { kind: "empty" }
  /** Japanese text was typed (IME left on). */
  | { kind: "japanese" }
  /** A known verb with an object word that is not known. */
  | { kind: "unknown-noun"; verb: string; word: string }
  /** Only a known noun, no verb ("dog"). */
  | { kind: "noun-only"; noun: string }
  /** A typo equally close to several verbs. Candidates are not shown to the player. */
  | { kind: "ambiguous-spelling"; word: string }
  /** Too long / several verbs. The game takes one short command at a time. */
  | { kind: "too-complex" }
  | { kind: "unknown"; word: string };

export interface LookupResult { en: string; ja: string }

// src/language/parser.ts exports:   parseCommand(input: string): ParseResult
// src/language/lookup.ts exports:   lookupVerb(japanese: string): LookupResult[]
// src/language/vocab.ts exports:    VERBS: readonly VerbEntry[], NOUNS: readonly NounEntry[],
//                                   verbById(id): VerbEntry | undefined, nounById(id): NounEntry | undefined
