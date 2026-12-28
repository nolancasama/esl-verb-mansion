import { Mansion } from './sim/simulation';
import { MansionView } from './view/scene';
import { MansionUI } from './ui/ui';
import { MansionAudio } from './audio/audio';
import type { Difficulty } from './sim/contract';
import { DEFAULT_DIFFICULTY } from './data/monster';
import { mountQualityButton } from './ui/quality';

const host = document.querySelector<HTMLElement>('#app')!;
const world = document.createElement('div');
world.id = 'world';
host.append(world);
const mansion = new Mansion(), audio = new MansionAudio();
// こわさ: ?monster=off|gentle|normal, remembered on this device; a teacher can switch it off for a whole class.
const params = new URLSearchParams(location.search);
const stored = (() => { try { return localStorage.getItem('verb-mansion-difficulty'); } catch { return null; } })();
const asDifficulty = (value: string | null): Difficulty | null => value === 'off' || value === 'gentle' || value === 'normal' ? value : null;
const difficulty: Difficulty = asDifficulty(params.get('monster')) ?? asDifficulty(stored) ?? DEFAULT_DIFFICULTY;
mansion.setDifficulty(difficulty);
const keys = new Set<string>();
const movementCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const clearMovement = (): void => { keys.clear(); mansion.move(0, 0); };
const textFocused = (): boolean => {
  const active = document.activeElement;
  return active instanceof HTMLElement && (active.matches('input, textarea, select') || active.isContentEditable);
};
const refresh = (): void => { consumeEvents(); ui.update(mansion.snapshot(), view ? position => view!.project(position) : undefined); };
const ui = new MansionUI(host, audio, command => { mansion.submit(command); refresh(); }, clearMovement, {
  endInspect: () => { mansion.endInspect(); clearMovement(); refresh(); },
  tryCode: (lock, code, quiet) => { const open = mansion.tryCode(lock, code, quiet); refresh(); return open; },
  zoom: amount => view?.zoomBy(amount),
  difficulty,
  setDifficulty: next => {
    mansion.setDifficulty(next);
    try { localStorage.setItem('verb-mansion-difficulty', next); } catch { /* Per-device convenience only. */ }
    refresh();
  },
});
let view: MansionView | null = null;
try {
  view = new MansionView(world, id => mansion.select(id));
  view.setObjects(mansion.objects());
  mountQualityButton(document);
} catch { ui.showNoWebGL(); }

function consumeEvents(): void {
  const snapshot = mansion.snapshot();
  for (const event of mansion.drainEvents()) {
    ui.handleEvent(event, snapshot.time);
    audio.handleEvent(event);
    view?.handleEvent(event);
  }
}
document.addEventListener('pointerdown', () => audio.gesture(), { capture: true });
document.addEventListener('keydown', event => {
  audio.gesture();
  if (textFocused()) return;
  if (ui.investigation.captureKey(event)) return;
  if (event.key === 'Escape') {
    // Escape first closes what the screen opened, then leaves the first-person view.
    if (ui.investigation.escape()) { event.preventDefault(); return; }
    if (mansion.snapshot().inspect) { event.preventDefault(); mansion.endInspect(); clearMovement(); refresh(); return; }
  }
  if (mansion.snapshot().inspect && ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'].includes(event.code)) {
    event.preventDefault(); view?.zoomBy(/Equal|Add/.test(event.code) ? 0.25 : -0.25); return;
  }
  if (event.code === 'Enter' || event.key === 'Enter') {
    if (event.isComposing || event.keyCode === 229) return;
    event.preventDefault(); clearMovement(); ui.focusCommand(); return;
  }
  if (movementCodes.has(event.code)) { event.preventDefault(); keys.add(event.code); }
});
document.addEventListener('keyup', event => { keys.delete(event.code); });
document.addEventListener('focusin', clearMovement);
document.addEventListener('focusout', clearMovement);
window.addEventListener('blur', clearMovement);
window.addEventListener('focus', clearMovement);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearMovement(); });

let previousTime = performance.now();
let autopilot: { x: number; z: number }[] = [];
let autopilotGoal = { x: 0, z: 0 }, autopilotBest = Infinity, autopilotStall = 0;
let inspecting = false;
function frame(now: number): void {
  const dt = Math.min((now - previousTime) / 1000, 0.1);
  previousTime = now;
  let x = 0, z = 0;
  if (!textFocused()) {
    x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    z = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
  }
  // While investigating, the movement keys look around (a little) instead of walking.
  if (inspecting && ui.investigation.looking) { view?.lookAround(-x * dt * 1.1, -z * dt * 0.8); x = 0; z = 0; }
  // Typing in danger slows the monster (within a budget the simulation keeps).
  mansion.setTyping(document.activeElement === ui.input);
  // Test autopilot (?test=1 only): walk the real movement input along the planned route.
  if (autopilot.length && !x && !z) {
    const p = mansion.snapshot().player;
    while (autopilot.length && Math.hypot(autopilot[0].x - p.x, autopilot[0].z - p.z) < 0.06) { autopilot.shift(); autopilotBest = Infinity; }
    if (autopilot.length) {
      const d = Math.hypot(autopilot[0].x - p.x, autopilot[0].z - p.z);
      // No progress for half a second (blocked, or the route was planned from on top of something): plan again from here.
      if (d < autopilotBest - .01) { autopilotBest = d; autopilotStall = 0; } else if ((autopilotStall += dt) > .5) {
        autopilot = mansion.planRoute(autopilotGoal.x, autopilotGoal.z); autopilotBest = Infinity; autopilotStall = 0;
      }
      if (autopilot.length) { const n = Math.hypot(autopilot[0].x - p.x, autopilot[0].z - p.z) || 1; x = (autopilot[0].x - p.x) / n; z = (autopilot[0].z - p.z) / n; }
    }
  }
  mansion.move(x, z); mansion.step(dt); consumeEvents();
  const snapshot = mansion.snapshot();
  audio.horror(snapshot.monster, snapshot.player, snapshot.area);
  inspecting = !!snapshot.inspect;
  view?.update(snapshot, dt);
  ui.update(snapshot, view ? position => view!.project(position) : undefined);
  audio.music(snapshot.rooms.music.radio, snapshot.area);
  requestAnimationFrame(frame);
}
const testMode = new URLSearchParams(location.search).get('test') === '1';
const seam = {
  snapshot: () => ({ ...mansion.snapshot(), inputFocused: textFocused(), render: view?.info() ?? { calls: 0, triangles: 0, renderer: 'WebGL unavailable' } }),
  ...(testMode ? {
    place: (area: Parameters<Mansion['place']>[0], x: number, z: number) => {
      clearMovement(); mansion.place(area, x, z);
      const snapshot = mansion.snapshot();
      view?.update(snapshot, 0); ui.update(snapshot, view ? position => view!.project(position) : undefined);
    },
    /** Walk to a point with the movement input along the simulation's own route (doorways, around furniture). */
    walkTo: (x: number, z: number) => { clearMovement(); autopilotGoal = { x, z }; autopilotBest = Infinity; autopilotStall = 0; autopilot = mansion.planRoute(x, z); return autopilot.length; },
    walking: () => autopilot.length > 0,
    /** Evidence only: look down on the whole ground floor. */
    overview: (on: boolean) => { if (view) view.overview = on; const snapshot = mansion.snapshot(); view?.update(snapshot, 0); },
    /** Wake the monster, send it to rest, or put it somewhere (tests only; grants nothing). */
    monster: (command: Parameters<Mansion['debugMonster']>[0]) => {
      mansion.debugMonster(command); consumeEvents();
      const snapshot = mansion.snapshot();
      view?.update(snapshot, 0); ui.update(snapshot, view ? position => view!.project(position) : undefined);
    },
    step: (seconds: number) => {
      mansion.step(seconds); consumeEvents();
      const snapshot = mansion.snapshot();
      view?.update(snapshot, 0); ui.update(snapshot, view ? position => view!.project(position) : undefined);
    },
  } : {}),
};
Object.defineProperty(window, '__mansion', { value: Object.freeze(seam), configurable: false, writable: false });
ui.update(mansion.snapshot());
requestAnimationFrame(frame);
