import { test as base, expect, type Page } from "@playwright/test";

export type Area = "foyer" | "hall" | "gallery" | "service" | "sitting" | "dog" | "storage" | "study" | "kitchen" | "aquarium" | "greenhouse" | "music";
/** Door x of each room, and whether it lies south of the hallway. */
/** A clear standing spot in each room (matches src/sim/legacy.ts SPOTS). */
export const SPOTS: Record<Area, [number, number]> = {
  foyer: [0, 5.4], hall: [2.5, -1.5], gallery: [11.2, 4.5], service: [1, -12.4],
  sitting: [-9.5, 3.9], dog: [-9.5, -11.1], storage: [-11.1, -17.25], study: [-9.5, -4.1],
  greenhouse: [9, -23.1], kitchen: [-2, -19.1], aquarium: [10.5, -15.1], music: [10.5, -8.1],
};
/** Old room-frame coordinates (before the 2026-12-27 redesign) mapped into the new mansion, per room. */
const LEGACY: Partial<Record<Area, [number, number]>> = {
  study: [-1.5, 1], sitting: [-9.5, 9], dog: [-17.5, -6], storage: [-25.5, -13],
  greenhouse: [17, -25], kitchen: [-2, -21], aquarium: [2.5, -17], music: [-5.5, -10],
};
export const L = (area: Area, x: number, z: number): [number, number] => [x + (LEGACY[area]?.[0] ?? 0), z + (LEGACY[area]?.[1] ?? 0)];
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
  overview?(on: boolean): void;
  walkTo?(x: number, z: number): number;
  walking?(): boolean;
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
/** Walk (with the movement input, along the simulation's own route through doorways) to a point or a room's spot. */
export async function walkTo(page: Page, to: Area | [number, number]) {
  const [x, z] = typeof to === "string" ? SPOTS[to] : to;
  await idle(page);
  const steps = await page.evaluate(({ x, z }) => window.__mansion.walkTo!(x, z), { x, z });
  expect(steps, `HARNESS_PRECONDITION_FAILED: a route to ${x},${z} exists`).toBeGreaterThan(0);
  await precondition(page, `walked to ${x},${z}`, state => Math.hypot(state.player.x - x, state.player.z - z) < 0.15, 45_000);
  await page.waitForFunction(() => !window.__mansion.walking!(), undefined, { timeout: 5_000 });
}
export async function enterRoom(page: Page, area: Area) {
  await walkTo(page, area);
  await precondition(page, `player walked into the ${area}`, state => state.area === area);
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
  await precondition(page, "storage box starts away from the platform", state => state.area === "storage" && state.box.x < L("storage", 15, 0)[0]);
  await moveAxis(page, "z", L("storage", 0, -4.2)[1]);
  await moveAxis(page, "x", L("storage", 13.35, 0)[0]);
  await moveAxis(page, "z", L("storage", 0, -5.4)[1]);
  for (let i = 0; i < 4; i++) {
    if (capture && i === 0) await capture("storage-push", "push box");
    else await command(page, "push box");
  }
  await precondition(page, "four pushes moved the box toward the platform", state => state.box.x > L("storage", 16.5, 0)[0]);
  await moveAxis(page, "z", L("storage", 0, -4.25)[1]);
  await moveAxis(page, "x", (await snapshot(page)).box.x);
  for (let i = 0; i < 2; i++) await command(page, "push box");
  await precondition(page, "box is beside the platform", state => state.box.z < L("storage", 0, -6.1)[1]);
  if (capture) await capture("storage-climb", "climb box");
  else await command(page, "climb box");
  await precondition(page, "player climbed onto the moved box", state => state.player.grounded && state.player.y > 0.85);
  await command(page, "climb platform");
  await precondition(page, "player climbed from box to platform", state => state.player.grounded && state.player.y > 1.7);
  if (capture) await capture("storage-hidden-get", "get key");
  else await command(page, "get key");
  await precondition(page, "the real key was collected", state => state.key.held && state.hidden.storage.includes("get"));
}
