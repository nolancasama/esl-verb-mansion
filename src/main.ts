import { Mansion } from './sim/simulation';
import { MansionView } from './view/scene';
import { MansionUI } from './ui/ui';
import { MansionAudio } from './audio/audio';

const host = document.querySelector<HTMLElement>('#app')!;
const world = document.createElement('div');
world.id = 'world';
host.append(world);
const mansion = new Mansion(), audio = new MansionAudio();
const keys = new Set<string>();
const movementCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const clearMovement = (): void => { keys.clear(); mansion.move(0, 0); };
const textFocused = (): boolean => {
  const active = document.activeElement;
  return active instanceof HTMLElement && (active.matches('input, textarea, select') || active.isContentEditable);
};
const ui = new MansionUI(host, audio, command => {
  mansion.submit(command);
  consumeEvents();
  ui.update(mansion.snapshot(), view ? position => view!.project(position) : undefined);
}, clearMovement);
let view: MansionView | null = null;
try {
  view = new MansionView(world, id => mansion.select(id));
  view.setObjects(mansion.objects());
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
function frame(now: number): void {
  const dt = Math.min((now - previousTime) / 1000, 0.1);
  previousTime = now;
  let x = 0, z = 0;
  if (!textFocused()) {
    x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    z = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
  }
  mansion.move(x, z); mansion.step(dt); consumeEvents();
  const snapshot = mansion.snapshot();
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
