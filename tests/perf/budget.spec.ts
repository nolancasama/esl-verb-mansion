import { test, expect, boot, place, precondition, snapshot, SPOTS, type Area } from "../mansion-harness";

test("every active area stays within the primitive-rendering budgets", async ({ page }) => {
  await boot(page);
  for (const [area, [x, z]] of Object.entries(SPOTS) as [Area, [number, number]][]) {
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
    console.log(`[budget] ${area}: ${info.calls} calls, ${info.triangles} triangles ${JSON.stringify((info as unknown as { breakdown: unknown }).breakdown)}`);
    expect(info.calls, `${area}: draw calls (${info.renderer})`).toBeLessThanOrEqual(120);
    expect(info.triangles, `${area}: triangles (${info.renderer})`).toBeLessThanOrEqual(60_000);
  }
});

test("the busiest scenes with the monster stay within budget, room view and hiding view", async ({ page }) => {
  await boot(page, "gentle");
  for (const [area, x, z, mx, mz] of [["greenhouse", 9, -23.1, 8.4, -20], ["kitchen", -2, -19.1, 2.8, -16], ["hall", 2.5, -1.5, -2.8, -8.6], ["music", 10.5, -8.1, 9.6, -1.8]] as const) {
    await place(page, area, x, z);
    await page.evaluate(m => window.__mansion.monster?.(m), { area, x: mx, z: mz });
    await page.evaluate(() => window.__mansion.step?.(0.2));
    let previous = "", stable = 0;
    await precondition(page, `${area} with the monster settles`, state => {
      const signature = `${state.area}:${state.render.calls}:${state.render.triangles}`;
      stable = signature === previous ? stable + 1 : 0;
      previous = signature;
      return state.area === area && stable >= 5 && state.render.calls > 0 && state.monster?.area === area;
    });
    const info = (await snapshot(page)).render;
    console.log(`[budget] ${area}+monster: ${info.calls} calls, ${info.triangles} triangles ${JSON.stringify((info as unknown as { breakdown: unknown }).breakdown)}`);
    expect(info.calls, `${area} + monster: draw calls`).toBeLessThanOrEqual(120);
    expect(info.triangles, `${area} + monster: triangles`).toBeLessThanOrEqual(60_000);
  }
});
