import type { Difficulty, MonsterView } from '../sim/contract';

/**
 * Survival-horror HUD. Every warning is visible without sound: the eye (how near the monster is), a dark pulsing
 * vignette, a "!" or "?" over the monster, an arrow after "listen", and the hiding place's frame around the view.
 */
type Project = (position: { x: number; y: number; z: number }) => { x: number; y: number; visible?: boolean };
export interface HorrorHUDView {
  time: number;
  monster?: MonsterView;
  caught?: number | null;
  inspect?: { mode: string; style?: string } | null;
}
export interface HorrorHooks { setDifficulty(difficulty: Difficulty): void }

const DIFFICULTY_LABEL: Record<Difficulty, string> = { off: 'なし', gentle: 'やさしい', normal: 'ふつう' };
const ORDER: Difficulty[] = ['gentle', 'normal', 'off'];
const THREAT_LABEL = ['', 'どこかに いる', 'ちかくに いる', 'この へやに いる！', 'にげて！'];
const ARROWS: Record<string, string> = { left: '←', right: '→', up: '↑', down: '↓', here: '‼', below: '↓', none: '…' };

export class HorrorHUD {
  private readonly eye: HTMLElement;
  private readonly vignette: HTMLElement;
  private readonly veil: HTMLElement;
  private readonly caught: HTMLElement;
  private readonly marker: HTMLElement;
  private readonly listen: HTMLElement;
  private readonly difficultyButton: HTMLButtonElement;
  private difficulty: Difficulty;
  private listenUntil = 0;
  private threat = -1;
  private style = '';

  constructor(root: HTMLElement, private hooks: HorrorHooks, initial: Difficulty) {
    const add = (html: string, parent: HTMLElement = root): HTMLElement => { const t = document.createElement('template'); t.innerHTML = html.trim(); const e = t.content.firstElementChild as HTMLElement; parent.append(e); return e; };
    // Under the HUD: the frame of the hiding place and the vignette belong to the world, not to the panels.
    this.vignette = add(`<div id="threat-vignette" aria-hidden="true"></div>`);
    this.veil = add(`<div id="hide-veil" data-testid="hide-veil" aria-hidden="true" hidden></div>`);
    // Reuse the same foliage through every visit to the greenhouse.
    for (let i = 0; i < 10; i++) this.veil.append(document.createElement('span'));
    root.prepend(this.vignette, this.veil);
    this.eye = add(`<div id="threat-eye" data-testid="threat-eye" role="status" aria-live="polite" hidden><span class="eye-icon" aria-hidden="true"><span class="lid"></span><span class="pupil"></span></span><span class="eye-text"></span></div>`);
    this.marker = add(`<div id="monster-marker" aria-hidden="true" hidden></div>`);
    this.listen = add(`<div id="listen-cue" data-testid="listen-cue" role="status" hidden><span class="ear">👂</span><span class="arrow"></span></div>`);
    this.caught = add(`<div id="caught" data-testid="caught" role="alert" hidden><p class="caught-1">つかまった……！</p><p class="caught-2">……気が つくと、おしゃべりの へやに いた。</p></div>`);
    this.difficulty = initial;
    this.difficultyButton = add(`<button type="button" id="difficulty-toggle" data-testid="difficulty-button"></button>`, root.querySelector('.hud-right') ?? root) as HTMLButtonElement;
    this.difficultyButton.addEventListener('click', () => {
      this.difficulty = ORDER[(ORDER.indexOf(this.difficulty) + 1) % ORDER.length];
      this.paintDifficulty();
      this.hooks.setDifficulty(this.difficulty);
    });
    this.paintDifficulty();
  }
  private paintDifficulty(): void {
    this.difficultyButton.textContent = `こわさ：${DIFFICULTY_LABEL[this.difficulty]}`;
    this.difficultyButton.setAttribute('aria-label', `かいぶつの こわさ：${DIFFICULTY_LABEL[this.difficulty]}`);
  }

  update(view: HorrorHUDView, project?: Project): void {
    const m = view.monster, threat = m && m.difficulty !== 'off' ? m.threat : 0;
    if (threat !== this.threat) {
      this.threat = threat;
      this.eye.hidden = !m || m.state === 'asleep' || m.difficulty === 'off';
      this.eye.dataset.threat = String(threat);
      this.eye.querySelector('.eye-text')!.textContent = threat ? THREAT_LABEL[threat] : 'ねむっている……';
      this.vignette.dataset.threat = String(threat);
    }
    // The hiding place's frame: slats, a door gap, the desk above, a lid, curtains or leaves.
    const style = view.inspect?.mode === 'hide' ? view.inspect.style ?? 'gap' : '';
    if (style !== this.style) { this.style = style; this.veil.hidden = !style; this.veil.className = style ? `hide-${style}` : ''; }
    // "!" when it has noticed the player (or saw them hide), "?" while it investigates or searches.
    const mark = m && (m.state === 'alert' || m.state === 'chase' || m.suspects) ? '!' : m && (m.state === 'investigate' || m.state === 'search') ? '?' : '';
    let shown = false;
    if (mark && m && project && m.area !== 'cellar') {
      const screen = project({ x: m.x, y: 2.45, z: m.z });
      if (screen.visible !== false) {
        shown = true;
        this.marker.textContent = mark;
        this.marker.className = mark === '!' ? 'alert' : 'curious';
        this.marker.style.left = `${screen.x}px`; this.marker.style.top = `${screen.y}px`;
      }
    }
    this.marker.hidden = !shown;
    if (view.time > this.listenUntil) this.listen.hidden = true;
    const caught = view.caught ?? null;
    this.caught.hidden = caught === null;
    if (caught !== null) this.caught.style.setProperty('--t', String(caught));
  }

  handleEvent(event: { type: string; effect?: string; text?: string }, time: number): void {
    if (event.type === 'effect' && event.effect === 'listen') {
      const direction = event.text ?? 'none';
      this.listen.hidden = false;
      this.listen.dataset.direction = direction;
      this.listen.querySelector('.arrow')!.textContent = ARROWS[direction] ?? '…';
      this.listenUntil = time + 3;
    }
  }
}
