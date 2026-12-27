import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, boot, command, L, place, precondition, snapshot } from "../mansion-harness";

async function save(page: Page, name: string) {
  await mkdir(resolve("shots"), { recursive: true });
  await page.screenshot({ path: resolve("shots", `${name}.png`) });
  await writeFile(resolve("shots", `${name}.json`), JSON.stringify(await snapshot(page), null, 2) + "\n");
}
/** Wait until the first-person camera has finished easing to the eyes. */
async function eyes(page: Page, label: string) {
  await precondition(page, `${label}: first-person camera settled`, state =>
    state.inspect !== null && state.render.firstPerson?.blend === 1);
  await page.waitForTimeout(500);
}
async function room(page: Page) {
  await precondition(page, "room camera is back", state => state.inspect === null && state.render.camera === "room");
  await page.waitForTimeout(700);
}

test("investigation: foyer, sign, clock, bookshelf, study note", async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(800);
  await save(page, "fp-foyer-start");
  await command(page, "read the sign");
  await eyes(page, "door sign");
  await save(page, "fp-read-door-sign");
  await page.getByTestId("reader").locator('button[data-word="monster"]').click();
  await save(page, "fp-word-lookup");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await room(page);
  await save(page, "fp-back-to-room");
  await place(page, "hall", -4, -2.5);
  await command(page, "look at the clock");
  await eyes(page, "clock");
  await save(page, "fp-look-clock");
  await place(page, "study", ...L("study", -6.3, -6));
  await command(page, "look at the bookshelf");
  await eyes(page, "bookshelf");
  await save(page, "fp-look-bookshelf");
  await command(page, "read the note");
  await eyes(page, "study note");
  await save(page, "fp-read-study-note");
});

test("investigation: aquarium dirty and clean, chest dials, safe, the letter, the sealed front door", async ({ page }) => {
  await boot(page);
  await place(page, "aquarium", ...L("aquarium", 8, 1.9));
  await command(page, "look at the aquarium");
  await eyes(page, "dirty aquarium");
  await save(page, "fp-aquarium-dirty");
  await command(page, "clean");
  await room(page);
  await save(page, "fp-aquarium-room-clean");
  await command(page, "look at the fish");
  await eyes(page, "clean aquarium");
  await save(page, "fp-aquarium-clean");
  await page.keyboard.press("Equal");
  await page.keyboard.press("Equal");
  await page.waitForTimeout(300);
  await save(page, "fp-aquarium-zoom");
  await place(page, "music", ...L("music", 16, 1.9));
  await command(page, "open the chest");
  await eyes(page, "chest dials");
  await page.keyboard.press("Digit1");
  await save(page, "fp-chest-dials");
  for (const key of ["Digit5", "Digit1", "Digit8"].slice(1)) await page.keyboard.press(key);
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Digit5");
  await precondition(page, "chest opened by its dials", state => state.rooms.puzzle.opened.includes("chest"));
  await page.waitForTimeout(1200);
  await save(page, "fp-chest-open");
  await page.keyboard.press("Escape");
  await room(page);
  await save(page, "fp-music-room-chest-open");
  await place(page, "dog", ...L("dog", 5.5, -7.2));
  await page.evaluate(() => window.__mansion.step?.(1));
  await page.waitForTimeout(1500);
  await save(page, "fp-dog-room-safe");
  await command(page, "open the safe");
  await eyes(page, "safe");
  for (const key of ["Digit7", "Digit4", "Digit3"]) await page.keyboard.press(key);
  await page.waitForTimeout(1200);
  await save(page, "fp-safe-open");
  await page.keyboard.press("Escape");
  await room(page);
  await save(page, "fp-dog-room-safe-open");
  await command(page, "read the letter");
  await eyes(page, "Ken's letter");
  await save(page, "fp-read-soup-letter");
  await page.keyboard.press("Escape");
  await place(page, "foyer", 0, 6.3);
  await command(page, "open the door");
  await precondition(page, "the front door stays sealed", state => state.lastResponseKind === "refused" || state.lastResponseKind === "fun");
  await page.waitForTimeout(600);
  await save(page, "fp-sealed-door");
});
