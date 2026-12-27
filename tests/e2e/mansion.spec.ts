import { test, expect, boot, command, enterRoom, idle, moveAxis, precondition, snapshot, solveKey, walkTo } from "../mansion-harness";

test("walks from the foyer through the hall into the study and back using only the keyboard", async ({ page }) => {
  await boot(page);
  const route: ["x" | "z", number, string][] = [
    ["z", -1.5, "hall"], ["x", -4.6, "hall"], ["z", -5, "hall"], ["x", -7.2, "study"],
    ["x", -4.6, "hall"], ["z", -1.5, "hall"], ["x", 0, "hall"], ["z", 5.4, "foyer"],
  ];
  for (const [axis, value, area] of route) {
    await moveAxis(page, axis, value);
    expect((await snapshot(page)).area, `${axis}=${value}`).toBe(area);
  }
});

test("typing, composition, command history and movement remain separate", async ({ page }) => {
  await boot(page);
  await expect(page.getByTestId("first-hint")).toBeVisible();
  const before = (await snapshot(page)).player;
  await page.keyboard.press("Enter");
  const input = page.getByTestId("command-input");
  await expect(input).toBeFocused();
  for (const letter of "wasd") {
    // timed-mechanic: each real key is held across frames to expose movement leaking through text focus.
    await page.keyboard.type(letter, { delay: 80 });
    expect((await snapshot(page)).player).toMatchObject({ x: before.x, z: before.z });
  }
  await expect(input).toHaveValue("wasd");
  await page.keyboard.press("Enter");
  await expect(input).not.toBeFocused();
  await expect(page.getByTestId("first-hint")).toBeHidden();
  await moveAxis(page, "x", before.x + 0.7);
  expect((await snapshot(page)).player.x).toBeGreaterThan(before.x + 0.5);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await expect(input).toHaveValue("wasd");
  await page.keyboard.press("Escape");
  await expect(input).not.toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("dance");
  const response = (await snapshot(page)).lastResponseKind;
  await input.dispatchEvent("compositionstart");
  await input.dispatchEvent("keydown", { key: "Enter", code: "Enter", isComposing: true, bubbles: true });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("dance");
  expect((await snapshot(page)).lastResponseKind).toBe(response);
  expect((await snapshot(page)).timeline).toBeNull();
  await input.dispatchEvent("compositionend");
  await page.keyboard.press("Enter");
  await expect(input).not.toBeFocused();
  await idle(page);
  expect((await snapshot(page)).lastResponseKind).toBe("fun");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(input).not.toBeFocused();
});

test("discovery updates the HUD; collection and dictionary reveal only requested words", async ({ page }) => {
  await boot(page);
  await enterRoom(page, "sitting");
  await precondition(page, "sitting discovery counter is initially empty", state => state.counters.sitting.found === 0);
  await command(page, "talk person");
  await precondition(page, "talk completed as a discovery", state => state.discoveries.sitting.includes("talk"));
  await expect(page.getByTestId("counter")).toContainText(/1\s*\/\s*4/);
  await command(page, "talk person");
  expect((await snapshot(page)).counters.sitting.found).toBe(1);
  await page.getByTestId("collection-button").click();
  const collection = page.getByTestId("collection-panel");
  await expect(collection).toBeVisible();
  await expect(collection.locator("[data-verb]")).toHaveCount(1);
  await expect(collection.locator('[data-verb="talk"][data-room="sitting"]')).toBeVisible();
  await expect(collection).not.toContainText(/\bjoin\b|\blisten\b|\bsit\b/);
  await page.getByTestId("collection-button").click();
  await page.getByTestId("dictionary-button").click();
  const lookup = page.getByTestId("dictionary-input");
  await lookup.fill("およぐ");
  await expect(page.getByTestId("dictionary-results").locator('[data-verb="swim"]')).toBeVisible();
  await lookup.fill("");
  await expect(page.getByTestId("dictionary-results").locator("[data-verb]")).toHaveCount(0);
});

test("the dog walks through doors and unlocks sitting-room play", async ({ page }) => {
  await boot(page);
  await enterRoom(page, "sitting");
  await command(page, "play");
  expect((await snapshot(page)).hidden.sitting).not.toContain("play");
  await enterRoom(page, "dog");
  await command(page, "come dog");
  await precondition(page, "come made the dog a follower", state => state.dog.following && state.hidden.dog.includes("come"));
  await enterRoom(page, "study");
  await precondition(page, "dog followed through its doorway", state => state.dog.area === "study", 20_000);
  await enterRoom(page, "sitting");
  await precondition(page, "dog walked into the sitting room", state => state.dog.area === "sitting", 20_000);
  const count = (await snapshot(page)).counters.sitting.found;
  await command(page, "play dog");
  await precondition(page, "play with the visiting dog is a hidden discovery", state => state.hidden.sitting.includes("play"));
  expect((await snapshot(page)).counters.sitting.found).toBe(count);
});

test("the complete key puzzle uses moved box, climbing and the locked closet", async ({ page }) => {
  await boot(page);
  await walkTo(page, "gallery");
  await command(page, "open door");
  expect((await snapshot(page)).lockedDoorOpen).toBe(false);
  await enterRoom(page, "storage");
  await command(page, "get key");
  expect((await snapshot(page)).key.held).toBe(false);
  await solveKey(page);
  await walkTo(page, "gallery");
  await command(page, "open door");
  await precondition(page, "held key opened the locked closet", state => state.lockedDoorOpen && state.hidden.gallery.includes("open"));
});
