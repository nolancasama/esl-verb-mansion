import { test, expect, boot, command, enterRoom, idle, L, moveAxis, place, precondition, snapshot } from "../mansion-harness";

test("read: first-person paper, one-word lookup, Escape back to walking", async ({ page }) => {
  await boot(page);
  await command(page, "read the sign");
  await precondition(page, "reading the front-door sign", state => state.inspect?.mode === "read" && state.inspect.doc === "door-sign");
  await precondition(page, "camera at the eyes", state => state.render.camera === "first-person");
  const reader = page.getByTestId("reader");
  await expect(reader).toBeVisible();
  await expect(reader).toContainText("A monster lives in this house.");
  // No translation of the passage is shown; only a tapped word gets its meaning.
  await expect(page.getByTestId("word-pop")).toBeHidden();
  await reader.locator('button[data-word="monster"]').click();
  await expect(page.getByTestId("word-pop")).toContainText("かいぶつ");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("word-pop")).toBeHidden();
  expect((await snapshot(page)).inspect?.mode).toBe("read");
  // Movement keys never walk while investigating.
  const at = (await snapshot(page)).player;
  await page.keyboard.down("KeyD"); await page.waitForTimeout(400); await page.keyboard.up("KeyD");
  expect((await snapshot(page)).player.x).toBeCloseTo(at.x, 3);
  await page.keyboard.press("Escape");
  await precondition(page, "back to the room camera", state => state.inspect === null && state.render.camera === "room");
  await expect(reader).toBeHidden();
  await moveAxis(page, "x", at.x + 0.8);
  expect((await snapshot(page)).player.x).toBeGreaterThan(at.x + 0.6);
});

test("look: the dirty tank hides its numbers; clean, look, and the journal keeps them", async ({ page }) => {
  await boot(page);
  await enterRoom(page, "aquarium");
  await command(page, "look at the aquarium");
  await precondition(page, "looking at the tank", state => state.inspect?.target === "aquarium" && state.render.camera === "first-person");
  await expect(page.getByTestId("inspect-bar")).toContainText("aquarium");
  expect((await snapshot(page)).rooms.puzzle.clues).toEqual([]);
  // Typing a command from the first-person view leaves it and acts.
  await command(page, "clean");
  await precondition(page, "glass is clean", state => state.rooms.aquarium.dirt === 0 && state.inspect === null);
  await command(page, "look at the fish");
  await precondition(page, "numbers noted", state => state.rooms.puzzle.clues.includes("aquarium-numbers"));
  await page.keyboard.press("Escape");
  await idle(page);
  await page.getByTestId("journal-button").click();
  await expect(page.getByTestId("clue-digits")).toHaveText("5 1 8");
});

test("combination lock: keyboard dials, a wrong pull, the right numbers, the note inside", async ({ page }) => {
  await boot(page);
  await place(page, "music", ...L("music", 16, 1.9));
  await command(page, "open the chest");
  await precondition(page, "turning the chest dials", state => state.inspect?.mode === "lock" && state.inspect.lock === "chest");
  const panel = page.getByTestId("lock-panel");
  await expect(panel).toBeVisible();
  for (const key of ["Digit1", "Digit2", "Digit3"]) await page.keyboard.press(key);
  await page.keyboard.press("Space");
  await precondition(page, "a wrong pull is refused", state => state.lastResponseKind === "refused" && state.rooms.puzzle.opened.length === 0);
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft");
  for (const key of ["Digit5", "Digit1", "Digit8"]) await page.keyboard.press(key);
  await precondition(page, "the right numbers open it", state => state.rooms.puzzle.opened.includes("chest") && state.inspect?.mode === "look");
  await expect(panel).toBeHidden();
  await command(page, "read the note");
  await precondition(page, "reading the clue in the chest", state => state.inspect?.doc === "clock-note");
});

test("journal rereads a document without changing the world; IME Enter never leaves the view", async ({ page }) => {
  await boot(page);
  await place(page, "study", ...L("study", -8, -5.1));
  await command(page, "read the note");
  await precondition(page, "study note read", state => state.rooms.puzzle.read.includes("study-note"));
  // A Japanese IME composition in the command box: Enter must not submit or leave the paper.
  await page.keyboard.press("Enter");
  const input = page.getByTestId("command-input");
  await expect(input).toBeFocused();
  await page.keyboard.insertText("look");
  await input.dispatchEvent("compositionstart");
  await input.dispatchEvent("keydown", { key: "Enter", code: "Enter", isComposing: true, bubbles: true });
  await expect(input).toBeFocused();
  expect((await snapshot(page)).inspect?.doc).toBe("study-note");
  await input.dispatchEvent("compositionend");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await precondition(page, "left the paper", state => state.inspect === null);
  const before = await snapshot(page);
  await page.getByTestId("journal-button").click();
  await page.getByTestId("journal-study-note").click();
  await expect(page.getByTestId("reader")).toContainText("The wooden box is very strong.");
  const during = await snapshot(page);
  expect(during.inspect).toBeNull();
  expect(during.rooms.puzzle).toEqual(before.rooms.puzzle);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("reader")).toBeHidden();
});
