import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, boot, place, precondition, snapshot, type Area } from "../mansion-harness";

/** Evidence for the architectural redesign: the whole ground floor from above, and every room from its fixed camera. */
async function save(page: Page, name: string) {
  await mkdir(resolve("shots"), { recursive: true });
  await page.screenshot({ path: resolve("shots", `arch-${name}.png`) });
  await writeFile(resolve("shots", `arch-${name}.json`), JSON.stringify(await snapshot(page), null, 2) + "\n");
}
async function settle(page: Page) {
  let last = "", settled = 0;
  await precondition(page, "rendering has settled", state => {
    const signature = `${state.area}:${state.render.calls}:${state.render.triangles}:${state.render.camera}`;
    settled = signature === last ? settled + 1 : 0;
    last = signature;
    return state.render.calls > 0 && settled >= 12;
  });
  await page.waitForTimeout(900);
}
const SPOTS: [Area, number, number][] = [
  ["foyer", 0, 5.4], ["hall", 2.5, -1.5], ["hall", 2.6, -7.2], ["gallery", 9.6, 4.4], ["service", 1, -12.4], ["sitting", -9.5, 3.9],
  ["study", -9.5, -4.1], ["dog", -9.5, -11.1], ["storage", -11.1, -17.25], ["kitchen", -2, -19.1], ["greenhouse", 9, -23.1],
  ["aquarium", 10.5, -15.1], ["music", 10.5, -8.1], ["music", 10, -.5],
];

test("ground-floor plan and every room", async ({ page }) => {
  await boot(page);
  await page.evaluate(() => window.__mansion.overview?.(true));
  await page.waitForTimeout(600);
  await save(page, "overview");
  await page.evaluate(() => window.__mansion.overview?.(false));
  for (const [area, x, z] of SPOTS) {
    await place(page, area, x, z);
    await page.evaluate(() => window.__mansion.step?.(1));
    await settle(page);
    await save(page, `${area}-${x}-${z}`);
  }
});
