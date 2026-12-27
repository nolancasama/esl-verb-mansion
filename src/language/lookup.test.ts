import { describe, expect, it } from "vitest";
import { lookupVerb } from "./lookup";

describe("Japanese lookup", () => {
  it.each([
    ["まぜる", "mix"], ["つける", "turn on"], ["見せる", "show"], ["そだてる", "grow"],
    ["かくれる", "hide"], ["にげる", "run"], ["はしる", "run"], ["でる", "come out"],
    ["あげる", "give"], ["ついていく", "follow"], ["とりのぞく", "clear"]
  ])("finds %s as %s", (input, verb) => {
    expect(lookupVerb(input).some(v => v.en === verb)).toBe(true);
  });
  it("finds kana, kanji, katakana and inflected forms", () => {
    for (const input of ["すわる", "座る", "スワリマス", "すわって"]) expect(lookupVerb(input).some(v => v.en === "sit"), input).toBe(true);
    expect(lookupVerb("押した").some(v => v.en === "push")).toBe(true);
    expect(lookupVerb("おす").some(v => v.en === "push")).toBe(true);
  });
  it("limits prefixes and rejects sentences", () => {
    expect(lookupVerb("すわ").some(v => v.en === "sit")).toBe(true);
    expect(lookupVerb("")).toEqual([]);
    expect(lookupVerb("犬にえさをやる")).toEqual([]);
    expect(lookupVerb("これはとてもながいぶんしょうです")).toEqual([]);
    expect(lookupVerb("えさをやる").some(v => v.en === "feed")).toBe(true);
    expect(lookupVerb("すき").length).toBeLessThanOrEqual(4);
  });
});
