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

test("quality presets switch live, draw the same scene, and report frame times", async ({ page }) => {
  // Static scene (monster off) so draw calls and triangles can be compared exactly between presets.
  await boot(page);
  await place(page, "hall", 2.5, -1.5);
  const settle = async (label: string, preset: string) => {
    let previous = "", stable = 0;
    await precondition(page, `${label} settles`, state => {
      const q = (state.render as unknown as { quality?: { preset: string } }).quality;
      const signature = `${state.area}:${state.render.calls}:${state.render.triangles}:${q?.preset}`;
      stable = signature === previous ? stable + 1 : 0;
      previous = signature;
      return state.area === "hall" && q?.preset === preset && stable >= 5;
    });
    return (await snapshot(page)).render as unknown as { calls: number; triangles: number; renderer: string; quality: { preset: string; pixelRatio: number; shadowMap: number } };
  };
  const results: Record<string, { calls: number; triangles: number }> = {};
  for (const preset of ["chromebook", "standard", "high"]) {
    if (preset !== "chromebook") await page.getByTestId("quality-button").click();
    const info = await settle(`hall on ${preset}`, preset);
    // Frame pacing in the page itself: requestAnimationFrame intervals over about four seconds.
    const frames = await page.evaluate(() => new Promise<number[]>(resolve => {
      const out: number[] = []; let last = performance.now();
      const tick = (now: number) => { out.push(now - last); last = now; if (out.length < 240) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
    }));
    const sorted = [...frames].sort((a, b) => a - b);
    const average = frames.reduce((a, b) => a + b, 0) / frames.length;
    console.log(`[quality] ${preset}: ${info.calls} calls, ${info.triangles} triangles, pixel ratio ${info.quality.pixelRatio}, shadow map ${info.quality.shadowMap}, ${(1000 / average).toFixed(1)} fps avg, p95 ${sorted[Math.floor(sorted.length * .95)].toFixed(1)} ms (${info.renderer}; desktop figure, not a Chromebook estimate)`);
    results[preset] = { calls: info.calls, triangles: info.triangles };
  }
  expect(results.standard, "standard draws the same scene as chromebook").toEqual(results.chromebook);
  expect(results.high, "high draws the same scene as chromebook").toEqual(results.chromebook);
  await expect(page.getByTestId("quality-button")).toContainText("きれい");
});
