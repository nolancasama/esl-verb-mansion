import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, boot, command, enterRoom, idle, leaveRoom, moveAxis, place, precondition, snapshot, startCommand, type Area } from "../mansion-harness";

/** Evidence for the survival-horror phase: new furniture, the monster, every hiding view, restorations, chapter end. */
async function save(page: Page, name: string) {
  await mkdir(resolve("shots"), { recursive: true });
  const state = await snapshot(page);
  await page.screenshot({ path: resolve("shots", `horror-${name}.png`) });
  await writeFile(resolve("shots", `horror-${name}.json`), JSON.stringify(state, null, 2) + "\n");
}
async function settle(page: Page) {
  let last = "", settled = 0;
  await precondition(page, "rendering has settled", state => {
    const signature = `${state.area}:${state.render.calls}:${state.render.triangles}:${state.render.camera}`;
    settled = signature === last ? settled + 1 : 0;
    last = signature;
    return state.render.calls > 0 && settled >= 12;
  });
}
const step = (page: Page, seconds: number) => page.evaluate(s => window.__mansion.step?.(s), seconds);
const monster = (page: Page, command: "wake" | "rest" | { area: string; x: number; z: number; facing?: number }) => page.evaluate(c => window.__mansion.monster?.(c), command);

test("new furniture in every room, the sealed front door, cellar door and stair gate", async ({ page }) => {
  await boot(page);
  await save(page, "start-door-open");
  await step(page, 1.5);
  await settle(page);
  await save(page, "start-door-sealed");
  for (const [area, x, z] of [["study", -8, -5.2], ["sitting", 0, -5.1], ["dog", 8, -5.2], ["storage", 15, -4.4], ["greenhouse", -8, 1.4], ["kitchen", 0, 1.4], ["aquarium", 8, 1.4], ["music", 16, 1.4],
    ["hallway", -9, -1.4], ["hallway", 12, -1.4], ["hallway", 20.5, -1.4]] as [Area, number, number][]) {
    await place(page, area, x, z);
    await step(page, 1);
    await settle(page);
    await save(page, `room-${area}-${x}`);
  }
});

test("the monster: in the hallway, in a room, noticing the player, and catching them", async ({ page }) => {
  await boot(page, "gentle");
  await place(page, "hallway", 4, -1.4);
  await monster(page, { area: "hallway", x: 9, z: -1.6 });
  await step(page, 0.2);
  await settle(page);
  await save(page, "monster-hallway");
  await place(page, "dog", 8, -5.0);
  await monster(page, { area: "dog", x: 9.2, z: -8.3, facing: -0.35 });
  await step(page, 0.2);
  await settle(page);
  await save(page, "monster-dog-room");
  await precondition(page, "it notices the player", state => state.monster?.state === "alert" || state.monster?.state === "chase", 20_000);
  await save(page, "monster-alert");
  await precondition(page, "it catches the player", state => state.caught !== null && state.caught !== undefined && state.caught > 0.3, 30_000);
  await save(page, "caught");
  await precondition(page, "wakes in the sitting room", state => state.caught === null && state.area === "sitting", 15_000);
  await settle(page);
  await save(page, "after-caught");
});

/** Each hiding place, seen from inside, with the monster in the same room for one of them. */
test("hiding views", async ({ page }) => {
  await boot(page, "gentle");
  const places: [string, Area, number, number][] = [
    ["coat-closet", "hallway", -9.6, -1.5], ["study-desk", "study", -8.6, -7.6], ["sitting-curtain", "sitting", 2.9, -7.6], ["dog-cupboard", "dog", 9.6, -8.2],
    ["storage-chest", "storage", 14.2, -8.0], ["greenhouse-bush", "greenhouse", -7, 2], ["kitchen-pantry", "kitchen", 1.6, 1.6], ["aquarium-locker", "aquarium", 6.2, 1.6], ["music-closet", "music", 16.8, 2],
  ];
  for (const [id, area, x, z] of places) {
    await place(page, area, x, z);
    await command(page, "hide");
    await precondition(page, `hidden in ${id}`, state => state.player.hidden === id && state.inspect?.mode === "hide");
    if (id === "kitchen-pantry") { await monster(page, { area: "kitchen", x: -0.5, z: 3.6 }); }
    await step(page, 0.8);
    await settle(page);
    await save(page, `hide-${id}`);
    await page.keyboard.press("Escape");
    await precondition(page, `out of ${id}`, state => !state.player.hidden && !state.inspect);
    await monster(page, "rest");
  }
});

/** The gardener and the chef, from cursed to restored, then the stair gate. */
test("restoring the gardener and the chef, and opening the stairs", async ({ page }) => {
  test.setTimeout(420_000);
  await boot(page);
  // Bring the dog to the greenhouse.
  await place(page, "dog", 8, -5.4);
  await command(page, "come");
  await leaveRoom(page, 8);
  await enterRoom(page, "greenhouse");
  await moveAxis(page, "z", 4);
  await step(page, 3);
  await precondition(page, "the scarecrow noticed its dog", state => (state.inhabitants?.find(p => p.id === "gardener")?.stage ?? 0) >= 1);
  await settle(page);
  await save(page, "scarecrow-dog");
  for (let i = 0; i < 3; i++) { await command(page, "grow"); await command(page, "water the pot"); }
  await precondition(page, "three flowers bloom", state => state.rooms.greenhouse.pots.every(p => p === 3));
  await settle(page);
  await save(page, "flowers");
  await command(page, "pick the yellow flower");
  await precondition(page, "a yellow flower is carried", state => state.rooms.carried === "flower");
  await startCommand(page, "show the flower to the scarecrow");
  await precondition(page, "the gardener is changing", state => (state.inhabitants?.find(p => p.id === "gardener")?.transform ?? 0) > 0.45, 20_000);
  await save(page, "transform-gardener");
  await precondition(page, "the gardener is back", state => state.inhabitants?.find(p => p.id === "gardener")?.form === "restored", 20_000);
  await idle(page);
  await settle(page);
  await save(page, "gardener-restored");
  // Tomatoes and carrots for the soup.
  await command(page, "pick a tomato");
  await command(page, "pick a carrot");
  await command(page, "carry the basket");
  await leaveRoom(page, -8);
  await moveAxis(page, "x", 0);
  await enterRoom(page, "kitchen");
  await settle(page);
  await save(page, "ghost");
  for (const text of ["wash", "cut", "mix", "cook"]) await command(page, text);
  await settle(page);
  await save(page, "soup");
  await command(page, "serve");
  await startCommand(page, "serve the ghost");
  await precondition(page, "the chef is changing", state => (state.inhabitants?.find(p => p.id === "chef")?.transform ?? 0) > 0.45, 20_000);
  await save(page, "transform-chef");
  await precondition(page, "the chef is back with the key", state => state.inhabitants?.find(p => p.id === "chef")?.form === "restored" && state.rooms.puzzle.bigKey, 20_000);
  await idle(page);
  await settle(page);
  await save(page, "chef-restored");
  // The gardener comes along and cuts the vines.
  await leaveRoom(page, 0);
  await moveAxis(page, "x", -8);
  await enterRoom(page, "greenhouse");
  await command(page, "come");
  await leaveRoom(page, -8);
  await moveAxis(page, "x", 21.5);
  await step(page, 2);
  await settle(page);
  await save(page, "vines-before");
  await command(page, "cut the vines");
  await precondition(page, "the vines are gone", state => !!state.rooms.puzzle.vinesCleared, 15_000);
  await command(page, "open the gate");
  await precondition(page, "the stairs are open", state => !!state.rooms.puzzle.stairsOpen, 15_000);
  await page.getByTestId("ending").waitFor({ state: "visible", timeout: 10_000 });
  await save(page, "chapter-end");
  await page.getByTestId("ending-continue").click();
  await step(page, 2);
  await settle(page);
  await save(page, "stairs-open");
});
