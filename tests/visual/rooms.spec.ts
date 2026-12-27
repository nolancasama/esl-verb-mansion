import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, boot, enterRoom, idle, L, place, precondition, snapshot, startCommand, command, walkTo, type Area } from "../mansion-harness";

/** Evidence for the five newer rooms: an overview of each, and the midpoint of each major interaction. */
async function save(page: Page, name: string) {
  await mkdir(resolve("shots"), { recursive: true });
  const state = await snapshot(page);
  await page.screenshot({ path: resolve("shots", `${name}.png`) });
  await writeFile(resolve("shots", `${name}.json`), JSON.stringify(state, null, 2) + "\n");
}
async function settle(page: Page, area: Area) {
  let last = "", settled = 0;
  await precondition(page, `${area} rendering has settled`, state => {
    const signature = `${state.area}:${state.render.calls}:${state.render.triangles}`;
    settled = signature === last ? settled + 1 : 0;
    last = signature;
    // Long enough for the camera transition to end and the previous room to be hidden.
    return state.area === area && state.render.calls > 0 && settled >= 15;
  });
}
/** Capture the midpoint of a named clip (after the walk to the spot). */
async function capture(page: Page, name: string, text: string, clip: string, at = 0.5) {
  await page.evaluate(() => window.__mansion.step?.(6));
  await startCommand(page, text);
  await precondition(page, `${name} reached the middle of ${clip}`, state =>
    state.player.clip === clip && state.timeline !== null && state.timeline.phase !== "approach" && state.timeline.progress >= at);
  await save(page, name);
  await idle(page);
}

test("overview of each newer room and the grand hall", async ({ page }) => {
  await boot(page);
  for (const [area, x, z] of [["hall", 2.5, -1.5], ["study", ...L("study", -8, -4.6)], ["greenhouse", ...L("greenhouse", -8, 1.4)], ["kitchen", ...L("kitchen", 0, 1.4)], ["aquarium", ...L("aquarium", 8, 1.4)], ["music", ...L("music", 16, 1.4)]] as const) {
    await place(page, area, x, z);
    await page.evaluate(() => window.__mansion.step?.(1));
    await settle(page, area);
    await save(page, `room-${area}`);
  }
});

test("study: write, draw, study, read, then show the picture in the sitting room", async ({ page }) => {
  await boot(page);
  await place(page, "study", ...L("study", -8, -5.1));
  await capture(page, "study-write", "write", "desk-write", 0.6);
  await capture(page, "study-draw", "draw a picture", "desk-draw", 0.7);
  await capture(page, "study-study", "study", "desk-study");
  await capture(page, "study-read", "read a book", "read-book");
  await command(page, "show");
  await precondition(page, "the picture is carried", state => state.rooms.carried === "picture");
  await enterRoom(page, "sitting");
  await capture(page, "sitting-hidden-show", "show the picture", "show", 0.55);
  await precondition(page, "show counted for the study", state => state.hidden.study.includes("show") && state.rooms.study.pinned === 1);
  await save(page, "sitting-pinned-picture");
});

test("aquarium: look, watch, feed, clean, catch, and the dog watching", async ({ page }) => {
  await boot(page);
  await place(page, "aquarium", ...L("aquarium", 8, 1.9));
  await settle(page, "aquarium");
  await save(page, "aquarium-dirty");
  await capture(page, "aquarium-look", "look at the fish", "peer");
  await capture(page, "aquarium-feed", "feed the fish", "feed-fish", 0.55);
  await capture(page, "aquarium-clean", "clean", "wipe", 0.5);
  await capture(page, "aquarium-hidden-catch", "catch a fish", "net", 0.55);
  await capture(page, "aquarium-watch", "watch", "watch", 0.3);
  await place(page, "dog", ...L("dog", 8, -5.1));
  await command(page, "come dog");
  await enterRoom(page, "aquarium");
  await page.evaluate(() => window.__mansion.step?.(3));
  await precondition(page, "the dog watches the fish", state => state.dog.area === "aquarium" && state.dog.clip === "watch");
  await save(page, "aquarium-dog-watching");
});

test("greenhouse: water, grow, cut, pick, and carry the harvest to the kitchen", async ({ page }) => {
  await boot(page);
  await place(page, "greenhouse", ...L("greenhouse", -8, 1.9));
  await capture(page, "greenhouse-water", "water the tomato", "water");
  await capture(page, "greenhouse-grow", "grow", "plant", 0.7);
  await capture(page, "greenhouse-cut", "cut", "snip", 0.6);
  // The tomato plant is withered until the gardener is restored: corn and carrots can be picked from the start.
  await capture(page, "greenhouse-pick", "pick the corn", "pick", 0.6);
  await command(page, "pick a carrot");
  await save(page, "greenhouse-after");
  await command(page, "carry the basket");
  await walkTo(page, [7.6, -18]);
  await save(page, "greenhouse-carrying-basket");
  await enterRoom(page, "kitchen");
  await precondition(page, "carry counted on arrival", state => state.hidden.greenhouse.includes("carry") && state.rooms.kitchen.garden === 2);
});

test("music room: radio, listen, sing, dance, instruments, and an invited guest", async ({ page }) => {
  await boot(page);
  await place(page, "sitting", ...L("sitting", 0, -5.1));
  await command(page, "invite her");
  await place(page, "sitting", ...L("sitting", 0, -5.1));
  await enterRoom(page, "music");
  await page.evaluate(() => window.__mansion.step?.(4));
  await precondition(page, "the guest arrived", state => state.hidden.music.includes("invite"));
  await capture(page, "music-turn-on", "turn on the radio", "press", 0.4);
  await capture(page, "music-listen", "listen", "listen-music", 0.3);
  await capture(page, "music-sing", "sing", "sing");
  await capture(page, "music-dance", "dance", "dance-big", 0.5);
  await capture(page, "music-piano", "play the piano", "piano");
  await capture(page, "music-guitar", "play the guitar", "guitar");
  await capture(page, "music-drum", "play the drum", "drum");
});

test("kitchen: wash, cut, mix, cook, eat, drink, and serve a meal", async ({ page }) => {
  await boot(page);
  await place(page, "kitchen", ...L("kitchen", 0, 1.9));
  await capture(page, "kitchen-wash", "wash the vegetables", "wash");
  await capture(page, "kitchen-cut", "cut", "chop", 0.7);
  await capture(page, "kitchen-mix", "mix", "stir");
  await capture(page, "kitchen-cook", "cook", "cook", 0.35);
  await idle(page);
  await save(page, "kitchen-meal-ready");
  await capture(page, "kitchen-drink", "drink juice", "drink-seat", 0.55);
  await command(page, "serve");
  await enterRoom(page, "sitting");
  await capture(page, "sitting-hidden-serve", "serve dinner", "serve", 0.6);
  await precondition(page, "serve counted for the kitchen", state => state.hidden.kitchen.includes("serve"));
  await place(page, "kitchen", ...L("kitchen", 0, 1.9));
  await capture(page, "kitchen-eat", "eat", "eat-seat", 0.4);
});
