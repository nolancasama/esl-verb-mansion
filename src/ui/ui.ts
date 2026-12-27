import { lookupVerb } from '../language/lookup';
import { NOUNS, verbById } from '../language/vocab';
import { LABELS_JA, nounLabel, OBJECTS, ROOMS, type Area } from '../data/world';
import type { Snapshot, SimEvent } from '../sim/simulation';
import type { MansionAudio } from '../audio/audio';
import { InvestigationUI, type InvestigationHooks } from './investigation';
import { HorrorHUD, type HorrorHooks } from './horror';
import type { Difficulty, InhabitantView, MonsterView } from '../sim/contract';
import './style.css';

/** Collection order: the original three rooms, then the newer ones, then the hall and gallery (hidden verbs only). */
const COLLECTION_ORDER: readonly Area[] = ['sitting', 'dog', 'storage', 'study', 'kitchen', 'aquarium', 'greenhouse', 'music', 'hall', 'gallery'];
const roomName = (area: string): string => area === 'dog' ? '犬のへや' : ROOMS[area as Area]?.name ?? area;
type Project = (position: { x: number; y: number; z: number }) => { x: number; y: number; visible?: boolean };

export class MansionUI {
  readonly input: HTMLInputElement;
  private readonly root: HTMLElement;
  private readonly counter: HTMLElement;
  private readonly room: HTMLElement;
  private readonly key: HTMLElement;
  private readonly remark: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly collection: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly targetLabel: HTMLElement;
  private composing = false;
  private lastCommand = '';
  private collectionSignature = '';
  private toastUntil = 0;
  private bubbleUntil = 0;
  private bubbleTarget = 'player';
  private remarkUntil = 0;
  private counterSignature = '';
  private readonly bigKey: HTMLElement;
  readonly investigation: InvestigationUI;
  readonly horror: HorrorHUD;

  constructor(host: HTMLElement, audio: MansionAudio, submit: (command: string) => void, clearMovement: () => void, hooks: InvestigationHooks & HorrorHooks & { difficulty: Difficulty }) {
    const root = document.createElement('div');
    root.className = 'mansion-ui';
    root.innerHTML = `
      <header class="topbar"><div class="room-tag"><span class="house-mark" aria-hidden="true">⌂</span><span id="room-name"></span></div>
        <div class="hud-right"><span id="key-icon" aria-label="かぎをもっている" hidden>⚿ かぎ</span><span id="bigkey-icon" data-testid="bigkey-icon" aria-label="大きなかぎをもっている" hidden>🗝 <ruby>大<rt>おお</rt></ruby>きなかぎ</span><span id="discovery-counter" data-testid="counter"></span>
          <button type="button" id="collection-toggle" data-testid="collection-button" aria-expanded="false" aria-controls="collection-panel">みつけたことば</button>
          <button type="button" id="journal-toggle" data-testid="journal-button" aria-expanded="false" aria-controls="journal-panel">📓 てちょう</button>
          <button type="button" id="dictionary-toggle" data-testid="dictionary-button" aria-expanded="false" aria-controls="dictionary-panel">じしょ</button>
          <button type="button" id="sound-toggle" data-testid="sound-button" aria-pressed="true">音：オン</button></div></header>
      <aside id="collection-panel" data-testid="collection-panel" class="panel" aria-label="みつけたことば" hidden><h2>みつけたことば</h2><div id="collection-content"></div><button type="button" class="panel-close">とじる</button></aside>
      <aside id="journal-panel" data-testid="journal-panel" class="panel" aria-label="てちょう" hidden><h2>📓 てちょう</h2><div id="journal-content"></div><button type="button" class="panel-close">とじる</button></aside>
      <aside id="dictionary-panel" class="panel" aria-label="じしょ" hidden><h2>じしょ</h2><label for="dictionary-input">日本語のことばをひとつ</label><input id="dictionary-input" data-testid="dictionary-input" placeholder="日本語でしらべる" autocomplete="off"><div id="dictionary-results" data-testid="dictionary-results" aria-live="polite"></div><button type="button" class="panel-close">とじる</button></aside>
      <div id="discovery-toast" role="status" hidden></div><div id="speech-bubble" class="speech-bubble" hidden></div><div id="target-label" hidden></div>
      <div class="bottom-ui"><p id="first-hint" data-testid="first-hint">ドアが しまった……！ やじるし・WASDで あるこう。Enterで ことばを 入れてみよう。</p><p id="remark" role="status" aria-live="polite"></p>
        <form id="command-form"><label for="command-input" class="sr-only"><ruby>英語<rt>えいご</rt></ruby>を入力</label><span class="enter-mark" aria-hidden="true">↵</span><input id="command-input" data-testid="command-input" placeholder="えいごを入れて Enter" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80"><button type="submit" aria-label="ことばを送る">↵</button></form></div>`;
    host.append(root);
    this.root = root;
    this.input = root.querySelector<HTMLInputElement>('#command-input')!;
    this.counter = root.querySelector('#discovery-counter')!;
    this.room = root.querySelector('#room-name')!;
    this.key = root.querySelector('#key-icon')!;
    this.remark = root.querySelector('#remark')!;
    this.toast = root.querySelector('#discovery-toast')!;
    this.collection = root.querySelector('#collection-content')!;
    this.bubble = root.querySelector('#speech-bubble')!;
    this.hint = root.querySelector('#first-hint')!;
    this.targetLabel = root.querySelector('#target-label')!;
    this.bigKey = root.querySelector('#bigkey-icon')!;
    this.investigation = new InvestigationUI(root, audio, hooks);
    this.horror = new HorrorHUD(root, hooks, hooks.difficulty);
    root.querySelector('#command-form')!.addEventListener('submit', event => {
      event.preventDefault();
      if (this.composing) return;
      const command = this.input.value.trim();
      this.input.value = '';
      this.input.blur();
      clearMovement();
      if (command) { this.remark.replaceChildren(); this.lastCommand = command; this.hint.hidden = true; submit(command); }
    });
    this.input.addEventListener('compositionstart', () => { this.composing = true; });
    this.input.addEventListener('compositionend', () => { this.composing = false; });
    this.input.addEventListener('keydown', event => {
      if (event.isComposing || this.composing || event.keyCode === 229) {
        if (event.key === 'Enter') event.preventDefault();
        return;
      }
      if (event.key === 'Escape') { event.preventDefault(); this.input.value = ''; this.input.blur(); clearMovement(); }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.input.value = this.lastCommand;
        this.input.setSelectionRange(this.input.value.length, this.input.value.length);
      }
    });
    const collectionButton = root.querySelector<HTMLButtonElement>('#collection-toggle')!;
    const dictionaryButton = root.querySelector<HTMLButtonElement>('#dictionary-toggle')!;
    const collectionPanel = root.querySelector<HTMLElement>('#collection-panel')!;
    const dictionaryPanel = root.querySelector<HTMLElement>('#dictionary-panel')!;
    const journalButton = root.querySelector<HTMLButtonElement>('#journal-toggle')!;
    const journalPanel = root.querySelector<HTMLElement>('#journal-panel')!;
    const setPanel = (which: HTMLElement, open: boolean) => {
      collectionPanel.hidden = which !== collectionPanel || !open;
      dictionaryPanel.hidden = which !== dictionaryPanel || !open;
      journalPanel.hidden = which !== journalPanel || !open;
      collectionButton.setAttribute('aria-expanded', String(!collectionPanel.hidden));
      dictionaryButton.setAttribute('aria-expanded', String(!dictionaryPanel.hidden));
      journalButton.setAttribute('aria-expanded', String(!journalPanel.hidden));
      clearMovement();
    };
    collectionButton.addEventListener('click', () => setPanel(collectionPanel, Boolean(collectionPanel.hidden)));
    journalButton.addEventListener('click', () => setPanel(journalPanel, Boolean(journalPanel.hidden)));
    dictionaryButton.addEventListener('click', () => {
      setPanel(dictionaryPanel, Boolean(dictionaryPanel.hidden));
      if (!dictionaryPanel.hidden) root.querySelector<HTMLInputElement>('#dictionary-input')!.focus();
    });
    root.querySelectorAll<HTMLElement>('.panel-close').forEach(button => button.addEventListener('click', () => {
      (document.activeElement as HTMLElement | null)?.blur();
      setPanel(collectionPanel, false);
    }));
    root.querySelector('#sound-toggle')!.addEventListener('click', event => {
      const enabled = audio.toggle(), button = event.currentTarget as HTMLButtonElement;
      button.textContent = `音：${enabled ? 'オン' : 'オフ'}`;
      button.setAttribute('aria-pressed', String(enabled));
    });
    const dictionaryInput = root.querySelector<HTMLInputElement>('#dictionary-input')!;
    dictionaryInput.addEventListener('input', () => {
      const results = root.querySelector<HTMLElement>('#dictionary-results')!;
      results.replaceChildren();
      const matches = lookupVerb(dictionaryInput.value);
      for (const match of matches) {
        const row = document.createElement('p'), word = document.createElement('strong');
        row.dataset.verb = match.en;
        word.textContent = match.en;
        row.append(word, `　${match.ja}`, this.soundButton(match.en, audio));
        results.append(row);
      }
      if (!matches.length && dictionaryInput.value.trim()) results.textContent = 'みつからないな。みじかいことばでしらべてね。';
    });
    dictionaryInput.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.isComposing) { dictionaryInput.blur(); setPanel(dictionaryPanel, false); }
      if (event.key === 'Enter') event.preventDefault();
    });
    root.addEventListener('focusin', clearMovement);
    root.addEventListener('focusout', clearMovement);
    this.collection.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-speak]');
      if (button?.dataset.speak) audio.speak(button.dataset.speak);
    });
  }

  focusCommand(): void { this.input.focus(); }

  update(snapshot: Snapshot, project?: Project): void {
    const count = snapshot.counters[snapshot.area];
    const counterSignature = `${snapshot.area}:${count?.found}:${count?.total}`;
    if (counterSignature !== this.counterSignature) {
      this.counterSignature = counterSignature;
      this.room.innerHTML = roomName(snapshot.area);
      this.counter.hidden = !count?.total;
      this.counter.innerHTML = count ? `発見した<ruby>動詞<rt>どうし</rt></ruby>：${count.found} / ${count.total}` : '';
    }
    this.key.hidden = !snapshot.key.held;
    this.bigKey.hidden = !snapshot.rooms.puzzle.bigKey;
    this.investigation.update(snapshot);
    const horror = snapshot as Snapshot & { monster?: MonsterView; inhabitants?: InhabitantView[]; caught?: number | null };
    this.horror.update(horror, project);
    const inspecting = !!snapshot.inspect;
    const targetId = snapshot.selected ?? snapshot.nearby;
    const person = horror.inhabitants?.find(p => p.id === targetId || (targetId === 'scarecrow' && p.id === 'gardener') || (targetId === 'ghost' && p.id === 'chef'));
    const target = OBJECTS.find(object => object.id === targetId) ?? (person ? { id: person.id, kind: 'person', height: 1.5, x: person.x, z: person.z, area: person.area } : undefined);
    const guest = snapshot.npcs.find(npc => npc.id === target?.id) ?? person;
    const targetArea = target?.kind === 'dog' ? snapshot.dog.area : guest ? guest.area : target?.area;
    this.targetLabel.hidden = !project || !target || !!snapshot.timeline || inspecting || snapshot.player.clip === 'sit' || !this.bubble.hidden || targetArea !== snapshot.area || (target.id === 'key' && snapshot.key.held);
    if (!this.targetLabel.hidden && target && project) {
      const dynamic = target.id === 'box' ? snapshot.box : target.id === 'dog' ? snapshot.dog : guest ?? target;
      const screen = project({ x: dynamic.x, y: target.height + .24, z: dynamic.z });
      this.targetLabel.hidden = screen.visible === false;
      this.targetLabel.textContent = `${NOUNS.find(noun => noun.id === target.kind)?.ja ?? LABELS_JA[target.kind] ?? ''} / ${nounLabel(target.kind)}`;
      this.targetLabel.style.left = `${screen.x}px`;
      this.targetLabel.style.top = `${screen.y}px`;
    }
    if (snapshot.time > this.remarkUntil) this.remark.replaceChildren();
    const signature = JSON.stringify([snapshot.discoveries, snapshot.hidden]);
    if (signature !== this.collectionSignature) {
      this.collectionSignature = signature;
      this.collection.replaceChildren();
      let foundAny = false;
      for (const area of COLLECTION_ORDER) {
        const normal = snapshot.discoveries[area] ?? [], hidden = snapshot.hidden[area] ?? [];
        const verbs = [...new Set([...normal, ...hidden])];
        if (!verbs.length) continue;
        foundAny = true;
        const group = document.createElement('section'), title = document.createElement('h3');
        group.dataset.room = area;
        title.innerHTML = roomName(area);
        group.append(title);
        verbs.forEach(verb => {
          const row = document.createElement('p'), word = document.createElement('strong'), sound = document.createElement('button');
          row.dataset.verb = verb;
          row.dataset.room = area;
          word.textContent = `${hidden.includes(verb) ? '★ ' : ''}${verb}`;
          sound.type = 'button'; sound.textContent = '▶'; sound.dataset.speak = verb;
          sound.setAttribute('aria-label', `${verb} の音をきく`);
          row.append(word, `　${verbById(verb)?.ja ?? ''} `, sound);
          group.append(row);
        });
        this.collection.append(group);
      }
      if (!foundAny) this.collection.textContent = 'みつけたことばが、ここにふえるよ。';
    }
    if (snapshot.time > this.toastUntil) this.toast.hidden = true;
    if (snapshot.time > this.bubbleUntil || inspecting) this.bubble.hidden = true;
    if (!this.bubble.hidden && project) {
      let position = { x: snapshot.player.x, y: snapshot.player.y + 1.9, z: snapshot.player.z };
      if (this.bubbleTarget === 'dog') position = { x: snapshot.dog.x, y: 1, z: snapshot.dog.z };
      else {
        const npc = snapshot.npcs.find(person => person.id === this.bubbleTarget)
          ?? horror.inhabitants?.find(p => p.id === this.bubbleTarget || (this.bubbleTarget === 'scarecrow' && p.id === 'gardener') || (this.bubbleTarget === 'ghost' && p.id === 'chef'));
        const object = OBJECTS.find(o => o.id === this.bubbleTarget);
        if (npc) position = { x: npc.x, y: 1.95, z: npc.z };
        else if (this.bubbleTarget === 'monster' && horror.monster) position = { x: horror.monster.x, y: 2.3, z: horror.monster.z };
        else if (object && this.bubbleTarget !== 'player') position = { x: object.x, y: object.height + 0.4, z: object.z };
      }
      const screen = project(position);
      this.bubble.style.left = `${screen.x}px`;
      this.bubble.style.top = `${screen.y}px`;
    }
  }

  handleEvent(event: SimEvent, time: number): void {
    this.investigation.handleEvent(event, time);
    this.horror.handleEvent(event, time);
    if (event.type === 'discovery' || event.type === 'hidden') {
      this.toast.textContent = `${event.type === 'hidden' ? '★ ' : ''}${event.verb ?? ''}`;
      this.toast.classList.toggle('gold', event.type === 'hidden');
      this.toast.hidden = false;
      this.toastUntil = time + 3.2;
    }
    if (event.type === 'say' && event.text) {
      this.bubble.innerHTML = event.text;
      this.bubbleTarget = event.target ?? 'player';
      this.bubble.hidden = false;
      this.bubbleUntil = time + 2.4;
    }
    if (event.type === 'remark' && event.text) { this.remark.innerHTML = event.text; this.remarkUntil = time + 5; }
  }

  showNoWebGL(): void {
    const message = document.createElement('div');
    message.id = 'no-webgl';
    message.setAttribute('role', 'alert');
    message.textContent = 'このブラウザーでは3Dをうつせないよ。ほかのブラウザーで、もういちどひらいてね。';
    this.root.append(message);
  }
  private soundButton(word: string, audio: MansionAudio): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = '▶';
    button.setAttribute('aria-label', `${word} の音をきく`);
    button.addEventListener('click', () => audio.speak(word));
    return button;
  }
}
