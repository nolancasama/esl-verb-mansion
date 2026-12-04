import { describe, expect, it } from "vitest";
import { parseCommand } from "./parser";
import { VERBS } from "./vocab";

describe("command parsing", () => {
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
    ["ＰＵＳＨ ｂｏｘ！", "push", "box"], ["want to climb up", "climb", undefined]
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
    for (const word of ["hike", "bike", "book", "seat", "ist"]) expect(parseCommand(word).kind).toBe("unknown");
    for (const word of ["look", "cook", "sit", "hit", "like", "sing", "swing", "ski"]) expect(parseCommand(word)).toEqual({ kind: "command", verb: word });
    expect(parseCommand("zzzz")).toEqual({ kind: "unknown", word: "zzzz" });
    expect(parseCommand("halk").kind).toBe("ambiguous-spelling");
  });
});
