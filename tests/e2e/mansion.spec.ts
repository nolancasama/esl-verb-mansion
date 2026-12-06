import { test, expect, boot, command, enterRoom, idle, leaveRoom, moveAxis, precondition, ROOM_DOORS, snapshot, solveKey } from "../mansion-harness";

test("walk through every doorway and back using only the keyboard", async ({ page }) => {
  await boot(page);
  for (const area of ["sitting", "dog", "storage", "music", "aquarium", "kitchen", "greenhouse", "study"] as const) {
    await enterRoom(page, area);
    expect((await snapshot(page)).area).toBe(area);
    await leaveRoom(page, ROOM_DOORS[area].x);
  }
  await moveAxis(page, "x", 0);
  expect((await snapshot(page)).area).toBe("hallway");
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
  await moveAxis(page, "z", -5.1);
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
  await leaveRoom(page, 0);
  await enterRoom(page, "dog");
  await moveAxis(page, "z", -5.5);
  await command(page, "come dog");
  await precondition(page, "come made the dog a follower", state => state.dog.following && state.hidden.dog.includes("come"));
  await leaveRoom(page, 8);
  await precondition(page, "dog followed through its doorway", state => state.dog.area === "hallway");
  await enterRoom(page, "sitting");
  await moveAxis(page, "z", -5.2);
  await precondition(page, "dog walked into the sitting room", state => state.dog.area === "sitting");
  const count = (await snapshot(page)).counters.sitting.found;
  await command(page, "play dog");
  await precondition(page, "play with the visiting dog is a hidden discovery", state => state.hidden.sitting.includes("play"));
  expect((await snapshot(page)).counters.sitting.found).toBe(count);
});

test("the complete key puzzle uses moved box, climbing and the locked door", async ({ page }) => {
  await boot(page);
  await moveAxis(page, "x", 18.5);
  await command(page, "open door");
  expect((await snapshot(page)).lockedDoorOpen).toBe(false);
  await enterRoom(page, "storage");
  await command(page, "get key");
  expect((await snapshot(page)).key.held).toBe(false);
  await solveKey(page);
  await leaveRoom(page, 16);
  await moveAxis(page, "x", 18.5);
  await command(page, "open door");
  await precondition(page, "held key opened the locked hallway door", state => state.lockedDoorOpen && state.hidden.hallway.includes("open"));
});
