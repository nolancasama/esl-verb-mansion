import { VERBS } from "./vocab";
import type { LookupResult } from "./types";

const normalize = (s: string): string => s.normalize("NFKC").trim().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
function forms(value: string): string[] {
  const s = normalize(value), result = [s];
  if (s.endsWith("する")) return [...result, ...["します", "して", "した", "したい"].map(x => s.slice(0, -2) + x)];
  const endings: Record<string, [string, string]> = {
    "う": ["い", "って"], "く": ["き", "いて"], "ぐ": ["ぎ", "いで"], "す": ["し", "して"],
    "つ": ["ち", "って"], "ぬ": ["に", "んで"], "ぶ": ["び", "んで"], "む": ["み", "んで"], "る": ["り", "って"]
  };
  const end = s.slice(-1), stem = s.slice(0, -1), rule = endings[end];
  if (rule) {
    result.push(stem + rule[0] + "ます", stem + rule[0] + "たい", stem + rule[1], stem + rule[1].slice(0, -1) + (rule[1].endsWith("で") ? "だ" : "た"));
    // Ichidan alternatives; exact dictionary entries still take priority.
    if (end === "る") result.push(stem + "ます", stem + "たい", stem + "て", stem + "た");
  }
  if (s === "くる") result.push("きます", "きて", "きた", "きたい");
  if (s === "来る") result.push("来ます", "来て", "来た", "来たい");
  return result;
}
export function lookupVerb(japanese: string): LookupResult[] {
  const query = normalize(japanese);
  if (!query) return [];
  const entries = VERBS.map(v => ({ v, forms: [...new Set([v.ja, ...v.jaAccepted].flatMap(forms))] }));
  const exact = entries.filter(e => e.forms.includes(query));
  const matches = exact.length ? exact : query.length >= 2 && query.length <= 12 && !/[をにへが]/.test(query) ? entries.filter(e => e.forms.some(f => f.startsWith(query))) : [];
  return matches.slice(0, 4).map(({ v }) => ({ en: v.id, ja: v.ja }));
}
