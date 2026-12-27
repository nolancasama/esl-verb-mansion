import { NOUNS, VERBS } from "./vocab";
import type { ParseResult } from "./types";

type Match = { id: string; spelling: string; length: number };
const verbTerms = VERBS.flatMap(v => [v.id, ...v.synonyms].map(spelling => ({ id: v.id, spelling })));
const nounTerms = NOUNS.flatMap(n => [n.id, ...n.synonyms].map(spelling => ({ id: n.id, spelling })));
const fillers = new Set(["a", "an", "the", "my", "this", "that", "please", "to", "on", "onto", "in", "into", "under", "behind", "at", "with", "for", "up", "down", "over", "off", "it", "i", "let's"]);
const colors = new Set(["red", "blue", "yellow", "green", "white", "pink", "orange", "purple", "black", "brown"]);
const stop = new Set("ist hike bike lake book cool ship skip pray fool food seat meat hat hot lick luck pick sell tell wall like take make cake bake cook look dog ball water walk talk ski sit hit sing swing".split(" "));

function exact(words: string[], index: number, terms: typeof verbTerms): Match | undefined {
  return terms.map(t => ({ ...t, length: t.spelling.split(" ").length }))
    .filter(t => words.slice(index, index + t.length).join(" ") === t.spelling)
    .sort ( (a, b) => b.length - a.length )[0];
}

// Optimal string alignment distance, including adjacent transpositions.
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) d[i][0] = i;
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1]+Number(a[i-1] !== b[j-1]));
    if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2]+1);
  }
  return d[a.length][b.length];
}
function typo(word: string, terms: typeof verbTerms): { match?: Match; ambiguous?: boolean } {
  if (stop.has(word) || !/^[a-z]+$/.test(word) || word.length < 3) return {};
  const max = word.length >= 7 ? 2 : 1;
  const candidates = terms.filter(t => !t.spelling.includes(" ") && (word.length >= 4 || (t.id === t.spelling && t.spelling.length === 3 && [...word].sort().join("") === [...t.spelling].sort().join(""))))
    .map(t => ({ ...t, score: distance(word, t.spelling) })).filter(t => t.score <= max);
  if (!candidates.length) return {};
  const best = Math.min(...candidates.map(t => t.score));
  const closest = candidates.filter(t => t.score === best);
  if (new Set(closest.map(t => t.id)).size !== 1) return { ambiguous: true };
  return { match: { ...closest[0], length: 1 } };
}

export function parseCommand(input: string): ParseResult {
  const normalized = input.normalize("NFKC").toLowerCase().replace(/[’]/g, "'");
  if (/[\u3040-\u30ff\u3400-\u9fff]/u.test(normalized)) return { kind: "japanese" };
  const words = normalized.replace(/[^a-z0-9']+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { kind: "empty" };
  if (words.length > 6) return { kind: "too-complex" };
  // "want to" is introductory only when another verb actually follows.
  if (words[0] === "want" && words[1] === "to" && exact(words, 2, verbTerms)) words.splice(0, 2);
  let verb: string | undefined, noun: string | undefined, color: string | undefined, corrected: string | undefined;
  for (let i = 0; i < words.length;) {
    if (colors.has(words[i])) {
      if (color && color !== words[i]) return { kind: "too-complex" };
      color = words[i++];
      continue;
    }
    const v = exact(words, i, verbTerms), n = exact(words, i, nounTerms);
    if (v && !(verb && n)) {
      if (verb && verb !== v.id) return { kind: "too-complex" };
      verb = v.id; i += v.length; continue;
    }
    if (n) { noun ??= n.id; i += n.length; continue; }
    if (fillers.has(words[i])) { i++; continue; }
    const result = typo(words[i], verb ? nounTerms : verbTerms);
    if (result.ambiguous) return { kind: "ambiguous-spelling", word: words[i] };
    if (result.match) {
      if (verb) noun ??= result.match.id; else verb = result.match.id;
      corrected ??= result.match.spelling; i++; continue;
    }
    if (verb) return { kind: "unknown-noun", verb, word: words[i] };
    const nounResult = typo(words[i], nounTerms);
    if (nounResult.ambiguous) return { kind: "ambiguous-spelling", word: words[i] };
    if (nounResult.match) { noun = nounResult.match.id; i++; continue; }
    return { kind: "unknown", word: words[i] };
  }
  // "turn the radio on": the particle may come after the object.
  if (verb === "turn" && (words.includes("on") || words.includes("off"))) verb = words.includes("on") ? "turn on" : "turn off";
  if (verb) return { kind: "command", verb, ...(noun ? { noun } : {}), ...(color ? { color } : {}), ...(corrected ? { corrected } : {}) };
  if (noun) return { kind: "noun-only", noun };
  if (color) return { kind: "unknown", word: color };
  return { kind: "empty" };
}
