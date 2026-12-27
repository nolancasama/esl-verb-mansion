import { test as base, expect, type Page } from "@playwright/test";

export type Area = "hallway" | "sitting" | "dog" | "storage" | "study" | "kitchen" | "aquarium" | "greenhouse" | "music";
/** Door x of each room, and whether it lies south of the hallway. */
export const ROOM_DOORS: Record<Exclude<Area, "hallway">, { x: number; south: boolean }> = {
  study: { x: -8, south: false }, sitting: { x: 0, south: false }, dog: { x: 8, south: false }, storage: { x: 16, south: false },
  greenhouse: { x: -8, south: true }, kitchen: { x: 0, south: true }, aquarium: { x: 8, south: true }, music: { x: 16, south: true },
};
export interface MansionSnapshot {
  area: Area;
  player: { x: number; y: number; z: number; facing: number; action: string | null; clip: string; grounded: boolean; hidden?: string | null; running?: boolean };
  dog: { area: Area; x: number; z: number; mode: string; following: boolean; clip: string };
  box: { x: number; z: number };
  key: { held: boolean };
  lockedDoorOpen: boolean;
  counters: Record<Area, { found: number; total: number }>;
  hidden: Record<Area, string[]>;
  discoveries: Record<Area, string[]>;
  lastRemark: string;
  lastResponseKind: string;
  inputFocused: boolean;
  selected: string | null;
  timeline: { verb: string; phase: string; progress: number; target: string | null } | null;
  render: { calls: number; triangles: number; renderer: string; camera?: "room" | "first-person"; firstPerson?: { blend: number; fov: number; position: number[] } | null };
  inspect: { mode: "look" | "read" | "lock" | "hide"; target: string; doc?: string; lock?: string; hide?: string; style?: string; fov: number; eye: { x: number; y: number; z: number } } | null;
  monster?: { state: string; area: string; x: number; z: number; facing: number; clip: string; threat: number; suspects: string | null; difficulty: string };
  inhabitants?: { id: string; form: string; stage: number; transform: number; area: Area; x: number; z: number; clip: string; following: boolean }[];
  caught?: number | null;
  npcs: { id: string; x: number; z: number; clip: string; area: Area }[];
  rooms: {
    carried: string | null; invited: string | null;
    study: { lines: number; picture: string; pinned: number };
    aquarium: { dirt: number }; music: { radio: boolean };
    greenhouse: { tomato: number; carrot: number; basket: number; pots: number[] };
    kitchen: { plate: string; garden: number };
    puzzle: { read: string[]; clues: string[]; opened: string[]; bigKey: boolean; escaped: boolean; vinesCleared?: boolean; stairsOpen?: boolean };
  };
}
interface MansionSeam {
  snapshot(): MansionSnapshot;
  place?(area: Area, x: number, z: number): void;
  step?(seconds: number): void;
  monster?(command: "wake" | "rest" | { area: string; x: number; z: number; facing?: number }): void;
}
declare global { interface Window { __mansion: MansionSeam } }

/** Every tier checks the real page for runtime failures and unexpected network access. */
export const test = base.extend<{ runtimeGuard: void }>({
  runtimeGuard: [async ({ page, baseURL }, use) => {
    const errors: string[] = [];
    const external: string[] = [];
    const origin = new URL(baseURL!).origin;
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.protocol !== "data:" && url.protocol !== "blob:" && url.origin !== origin) external.push(url.href);
    });
    await use();
    expect.soft(errors, "No browser or console errors").toEqual([]);
    expect.soft(external, "No external runtime requests").toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function snapshot(page: Page): Promise<MansionSnapshot> {
  return page.evaluate(() => window.__mansion.snapshot());
}
export async function precondition(page: Page, label: string, predicate: (state: MansionSnapshot) => boolean, timeout = 15_000) {
  await expect.poll(async () => predicate(await snapshot(page)), {
    message: `HARNESS_PRECONDITION_FAILED: ${label}`, timeout, intervals: [25, 50, 100],
  }).toBe(true);
}
/** The monster is off unless a spec asks for it, so it never interferes with specs about other things. */
export async function boot(page: Page, monster: "off" | "gentle" | "normal" = "off") {
  await page.goto(`/?test=1&monster=${monster}`);
  await expect.poll(() => page.evaluate(() => typeof window.__mansion?.snapshot), {
    message: "HARNESS_PRECONDITION_FAILED: the read-only simulation seam is ready",
  }).toBe("function");
  await precondition(page, "WebGL has rendered the active area", state => state.render.calls > 0 && state.render.triangles > 0);
  console.log(`[Mansion WebGL renderer] ${(await snapshot(page)).render.renderer}`);
}
export async function idle(page: Page) {
  await precondition(page, "the previous action and approach have finished", state => state.timeline === null);
}
export async function startCommand(page: Page, text: string) {
  await idle(page);
  await page.keyboard.press("Enter");
  const input = page.getByTestId("command-input");
  await expect(input, "HARNESS_PRECONDITION_FAILED: Enter focuses the command box").toBeFocused();
  await page.keyboard.insertText(text);
  await page.keyboard.press("Enter");
  await expect(input).not.toBeFocused();
}
export async function command(page: Page, text: string) {
  await startCommand(page, text);
  await idle(page);
  return snapshot(page);
}

/** Hold a real physical movement key until the simulation crosses the waypoint. */
export async function moveAxis(page: Page, axis: "x" | "z", target: number) {
  const start = (await snapshot(page)).player[axis];
  if (Math.abs(target - start) < 0.04) return;
  const direction = Math.sign(target - start);
  const key = axis === "x" ? (direction > 0 ? "KeyD" : "KeyA") : (direction > 0 ? "KeyS" : "KeyW");
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(({ axis, target, direction }) => {
      const coordinate = window.__mansion.snapshot().player[axis];
      return direction * (coordinate - target) >= -0.035;
    }, { axis, target, direction }, { polling: "raf", timeout: 15_000 }).catch(error => {
      throw new Error(`HARNESS_PRECONDITION_FAILED: keyboard waypoint ${axis}=${target}: ${String(error)}`);
    });
  } finally { await page.keyboard.up(key); }
}
export async function enterRoom(page: Page, area: Exclude<Area, "hallway">) {
  const door = ROOM_DOORS[area];
  await moveAxis(page, "x", door.x);
  await moveAxis(page, "z", door.south ? 1.25 : -4.25);
  await precondition(page, `player walked through the ${area} doorway`, state => state.area === area);
}
export async function leaveRoom(page: Page, center: number) {
  await moveAxis(page, "z", (await snapshot(page)).player.z > 0 ? 1.2 : -4.2);
  await moveAxis(page, "x", center);
  await moveAxis(page, "z", -1.4);
  await precondition(page, "player walked back into the hallway", state => state.area === "hallway");
}
export async function place(page: Page, area: Area, x: number, z: number) {
  await idle(page);
  await page.evaluate(({ area, x, z }) => {
    if (!window.__mansion.place) throw new Error("HARNESS_PRECONDITION_FAILED: ?test=1 placement helper missing");
    window.__mansion.place(area, x, z);
  }, { area, x, z });
  await precondition(page, `player placement in ${area}`, state => state.area === area && Math.hypot(state.player.x - x, state.player.z - z) < 0.15);
}

/** Solve with physical positioning and commands; the seam never grants puzzle state. */
export async function solveKey(page: Page, capture?: (name: string, command: string) => Promise<void>) {
  await precondition(page, "storage box starts away from the platform", state => state.area === "storage" && state.box.x < 15);
  await moveAxis(page, "z", -4.2);
  await moveAxis(page, "x", 13.35);
  await moveAxis(page, "z", -5.4);
  for (let i = 0; i < 4; i++) {
    if (capture && i === 0) await capture("storage-push", "push box");
    else await command(page, "push box");
  }
  await precondition(page, "four pushes moved the box toward the platform", state => state.box.x > 16.5);
  await moveAxis(page, "z", -4.25);
  await moveAxis(page, "x", (await snapshot(page)).box.x);
  for (let i = 0; i < 2; i++) await command(page, "push box");
  await precondition(page, "box is beside the platform", state => state.box.z < -6.1);
  if (capture) await capture("storage-climb", "climb box");
  else await command(page, "climb box");
  await precondition(page, "player climbed onto the moved box", state => state.player.grounded && state.player.y > 0.85);
  await command(page, "climb platform");
  await precondition(page, "player climbed from box to platform", state => state.player.grounded && state.player.y > 1.7);
  if (capture) await capture("storage-hidden-get", "get key");
  else await command(page, "get key");
  await precondition(page, "the real key was collected", state => state.key.held && state.hidden.storage.includes("get"));
}
