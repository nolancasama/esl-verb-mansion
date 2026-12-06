import { describe, expect, it } from "vitest";
import { parseCommand } from "./parser";
import { NOUNS, VERBS } from "./vocab";

describe("command parsing", () => {
  it.each([["verbs", VERBS], ["nouns", NOUNS]] as const)("has unique English spellings across %s", (_name, entries) => {
    const seen = new Set<string>();
    for (const entry of entries) for (const word of [entry.id, ...entry.synonyms]) {
      expect(seen.has(word), word).toBe(false);
      seen.add(word);
    }
  });
  it("recognizes every verb and synonym without collisions", () => {
    const seen = new Set<string>();
    for (const verb of VERBS) for (const word of [verb.id, ...verb.synonyms]) {
      expect(seen.has(word), word).toBe(false); seen.add(word);
      expect(parseCommand(word), word).toEqual({ kind: "command", verb: verb.id });
    }
  });
  it.each([
    ["play ball", "play", "ball"], ["sit on chair", "sit", "chair"], ["feed the dog", "feed", "dog"],
    ["talk to dog", "talk", "dog"], ["feed dog food", "feed", "dog"], ["drink water", "drink", "water"],
    ["ＰＵＳＨ ｂｏｘ！", "push", "box"], ["want to climb up", "climb", undefined],
    ["turn on the radio", "turn on", "radio"], ["turn the radio off", "turn off", "radio"], ["turn the radio on", "turn on", "radio"],["switch off radio", "turn off", "radio"],
    ["pick a tomato", "pick", "tomato"], ["pick up the key", "get", "key"],
    ["feed the fish", "feed", "fish"], ["cut the carrot", "cut", "carrot"],
    ["show the picture", "show", "picture"], ["invite her", "invite", "person"],
    ["serve dinner", "serve", "meal"], ["mix", "mix", undefined],
    ["water the tomatoes", "water", "tomato"], ["play the piano", "play", "piano"],
    ["watch fish", "watch", "fish"], ["look at the aquarium", "look", "aquarium"]
  ])("parses %s", (input, verb, noun) => {
    expect(parseCommand(input)).toEqual({ kind: "command", verb, ...(noun ? { noun } : {}) });
  });
  it.each([["clibm", "climb"], ["pussh", "push"], ["lisen", "listen"], ["gte", "get"]])("corrects %s", (input, verb) => {
    expect(parseCommand(input)).toEqual({ kind: "command", verb, corrected: verb });
  });
  it("handles boundaries and safety", () => {
    expect(parseCommand("水")).toEqual({ kind: "japanese" });
    expect(parseCommand("water")).toEqual({ kind: "command", verb: "water" });
    expect(parseCommand("dog")).toEqual({ kind: "noun-only", noun: "dog" });
    expect(parseCommand("look cook")).toEqual({ kind: "too-complex" });
    expect(parseCommand("please please please please please please push")).toEqual({ kind: "too-complex" });
    for (const word of ["hike", "bike", "seat", "ist"]) expect(parseCommand(word).kind).toBe("unknown");
    expect(parseCommand("book")).toEqual({ kind: "noun-only", noun: "book" });
    for (const word of ["look", "cook", "sit", "hit", "like", "sing", "swing", "ski"]) expect(parseCommand(word)).toEqual({ kind: "command", verb: word });
    expect(parseCommand("zzzz")).toEqual({ kind: "unknown", word: "zzzz" });
    expect(parseCommand("halk").kind).toBe("ambiguous-spelling");
  });
});
