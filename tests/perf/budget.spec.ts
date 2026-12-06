import { test, expect, boot, place, precondition, snapshot } from "../mansion-harness";

test("every active area stays within the primitive-rendering budgets", async ({ page }) => {
  await boot(page);
  for (const [area, x, z] of [["hallway", 0, -1.4], ["sitting", 0, -4.8], ["dog", 8, -4.8], ["storage", 16, -4.8],
    ["hallway", -8, -1.4], ["study", -8, -4.8], ["greenhouse", -8, 1.5], ["kitchen", 0, 1.5], ["aquarium", 8, 1.5], ["music", 16, 1.5]] as const) {
    await place(page, area, x, z);
    // Wait for the per-area camera transition to finish by observing stable render statistics.
    let previous = "";
    let stable = 0;
    await precondition(page, `${area} render statistics settle after the area transition`, state => {
      const signature = `${state.area}:${state.render.calls}:${state.render.triangles}`;
      stable = signature === previous ? stable + 1 : 0;
      previous = signature;
      return state.area === area && stable >= 5 && state.render.calls > 0;
    });
    const info = (await snapshot(page)).render;
    expect(info.calls, `${area}: draw calls (${info.renderer})`).toBeLessThanOrEqual(120);
    expect(info.triangles, `${area}: triangles (${info.renderer})`).toBeLessThanOrEqual(60_000);
  }
});
