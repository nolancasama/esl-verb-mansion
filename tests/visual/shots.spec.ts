import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, boot, command, enterRoom, idle, L, place, precondition, snapshot, solveKey, startCommand, walkTo } from "../mansion-harness";

async function save(page: Page, name: string) {
  await mkdir(resolve("shots"), { recursive: true });
  const state = await snapshot(page);
  await page.screenshot({ path: resolve("shots", `${name}.png`) });
  // Sidecars keep the pose, semantic timeline and actual renderer with each evidence image.
  await writeFile(resolve("shots", `${name}.json`), JSON.stringify(state, null, 2) + "\n");
}
async function captureAction(page: Page, name: string, text: string, clip = text.split(" ")[0]) {
  // Let a frame apply any released movement key first: fast-forwarding with a stale walk vector runs into a wall.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  // Let older remarks and discovery cards expire so each picture shows one action.
  await page.evaluate(() => window.__mansion.step?.(6));
  await startCommand(page, text);
  await precondition(page, `${name} reached the middle of its named ${clip} clip`, state =>
    state.player.clip === clip && state.timeline !== null && state.timeline.phase !== "approach" &&
    state.timeline.progress >= 0.35 && state.timeline.progress <= 0.8);
  await save(page, name);
  await idle(page);
}

test("active-area overview evidence at the school viewport", async ({ page }) => {
  await boot(page);
  for (const [area, x, z] of [["hall", 0, -1.4], ["sitting", ...L("sitting", 0, -4.8)], ["dog", ...L("dog", 8, -4.8)], ["storage", ...L("storage", 16, -4.8)]] as const) {
    await place(page, area, x, z);
    // Advance only simulation time; frame conditions below wait for the actual camera/render.
    await page.evaluate(() => window.__mansion.step?.(1));
    let last = "";
    let settled = 0;
    await precondition(page, `${area} area rendering has settled`, state => {
      const signature = `${state.area}:${state.render.calls}:${state.render.triangles}`;
      settled = signature === last ? settled + 1 : 0;
      last = signature;
      return state.area === area && state.render.calls > 0 && settled >= 5;
    });
    await save(page, `area-${area}`);
  }
});

test("each sitting-room discovery has a readable midpoint", async ({ page }) => {
  await boot(page);
  for (const verb of ["talk", "join", "listen", "sit"]) {
    await place(page, "sitting", ...L("sitting", 0, -5.1));
    await captureAction(page, `sitting-${verb}`, verb === "sit" ? "sit chair" : `${verb} person`, verb);
    await precondition(page, `${verb} was discovered in the sitting room`, state => state.discoveries.sitting.includes(verb));
    if (verb === "sit") {
      await precondition(page, "seated and at rest", state => state.player.clip === "sit" && state.timeline === null);
      await save(page, "sitting-sit-final");
      await command(page, "stand");
    }
  }
});

test("each dog discovery and the visiting-dog hidden discovery has a midpoint", async ({ page }) => {
  await boot(page);
  await place(page, "dog", ...L("dog", 8, -5.1));
  for (const verb of ["touch", "love", "like", "feed", "play", "talk", "come"]) {
    const dog = (await snapshot(page)).dog;
    await place(page, "dog", dog.x, Math.min(L("dog", 0, -4.3)[1], dog.z + 1.1));
    await captureAction(page, `dog-${verb === "come" ? "hidden-" : ""}${verb}`, `${verb} dog`, verb === "talk" ? "talk-dog" : verb);
    await precondition(page, `${verb} completed its dog-room discovery`, state =>
      (verb === "come" ? state.hidden.dog : state.discoveries.dog).includes(verb));
  }
  await enterRoom(page, "study");
  await precondition(page, "following dog walked into the study", state => state.dog.area === "study", 20_000);
  await save(page, "study-dog-following");
  await enterRoom(page, "sitting");
  await precondition(page, "following dog walked into the sitting room", state => state.dog.area === "sitting");
  await captureAction(page, "sitting-hidden-play", "play dog", "play");
  await precondition(page, "sitting-room play was found", state => state.hidden.sitting.includes("play"));
});

test("storage puzzle actions, failed reach and unlocked-door surprise", async ({ page }) => {
  await boot(page);
  await place(page, "storage", ...L("storage", 17.2, -5.8));
  await captureAction(page, "storage-get-failed", "get key", "get-failed");
  await precondition(page, "floor reach did not collect the key", state => !state.key.held);
  await place(page, "storage", ...L("storage", 16, -4.4));
  await captureAction(page, "storage-jump", "jump");
  await precondition(page, "jump was discovered", state => state.discoveries.storage.includes("jump"));
  await solveKey(page, (name, text) => captureAction(page, name, text));
  await walkTo(page, "gallery");
  await captureAction(page, "gallery-hidden-open", "open door");
  await precondition(page, "the locked-door hidden discovery completed", state => state.lockedDoorOpen && state.hidden.gallery.includes("open"));
  await page.evaluate(() => window.__mansion.step?.(6));
  await walkTo(page, [10.4, 4.5]);
  await save(page, "gallery-closet-open");
});

test("pull, dance and fly have distinct midpoint evidence", async ({ page }) => {
  await boot(page);
  await place(page, "storage", ...L("storage", 14.4, -4.25));
  await captureAction(page, "storage-pull", "pull box");
  await precondition(page, "pull was discovered", state => state.discoveries.storage.includes("pull"));
  for (const verb of ["kick", "eat"]) {
    await place(page, "storage", ...L("storage", 13.2, -4.8));
    await captureAction(page, `remark-${verb}-box`, verb);
  }
  for (const verb of ["dance", "fly", "touch", "ski"]) {
    await place(page, "sitting", ...L("sitting", 1.8, -4.8));
    await captureAction(page, `fun-${verb}`, verb, verb === "touch" ? "reach" : verb === "ski" ? "wobble" : verb);
  }
});
