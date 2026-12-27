import { AQUARIUM_DIGITS, DOCUMENTS, GLOSSARY, tokens } from '../data/puzzles';
import { LABELS_JA, nounLabel, OBJECTS, ROOMS } from '../data/world';
import { NOUNS, verbById } from '../language/vocab';
import type { Snapshot, SimEvent } from '../sim/simulation';
import type { MansionAudio } from '../audio/audio';

export interface InvestigationHooks {
  endInspect(): void;
  /** Try a combination on the lock being turned; quiet when only a dial moved. Returns whether it opened. */
  tryCode(lock: string, code: string, quiet: boolean): boolean;
  zoom(amount: number): void;
}
const nounJa = (kind: string): string => NOUNS.find(n => n.id === kind)?.ja ?? LABELS_JA[kind] ?? '';
const CLUE_TITLES: Record<string, string> = { 'aquarium-numbers': '<ruby>水<rt>すい</rt></ruby>そうの <ruby>中<rt>なか</rt></ruby>の すうじ' };

/**
 * Everything on screen while investigating: the bar that says what is being looked at, the paper being read
 * (each word can be tapped for its meaning, never the whole sentence), the dials of a combination lock,
 * the journal of documents already read, and the ending.
 */
export class InvestigationUI {
  private readonly bar: HTMLElement;
  private readonly reader: HTMLElement;
  private readonly paperText: HTMLElement;
  private readonly paper: HTMLElement;
  private readonly wordPop: HTMLElement;
  private readonly lockPanel: HTMLElement;
  private readonly journal: HTMLElement;
  private readonly journalToast: HTMLElement;
  private readonly ending: HTMLElement;
  private readerDoc: string | null = null;
  /** Who opened the reader: the simulation (reading in the world) or the journal (rereading). */
  private readerSource: 'world' | 'journal' | null = null;
  private lock: string | null = null;
  private dials = new Map<string, number[]>();
  private dial = 0;
  private journalSignature = '';
  private barSignature = '';
  private journalToastUntil = 0;
  private endingAt = 0;

  constructor(root: HTMLElement, private audio: MansionAudio, private hooks: InvestigationHooks) {
    const add = (html: string): HTMLElement => { const t = document.createElement('template'); t.innerHTML = html.trim(); const e = t.content.firstElementChild as HTMLElement; root.append(e); return e; };
    this.bar = add(`<div id="inspect-bar" data-testid="inspect-bar" hidden><span class="inspect-what"></span>
      <span class="inspect-tools"><button type="button" data-zoom="-1" aria-label="はなれる">－</button><button type="button" data-zoom="1" aria-label="ちかづく">＋</button>
      <button type="button" data-back data-testid="inspect-back">もどる（Esc）</button></span><span class="inspect-help"></span></div>`);
    this.reader = add(`<div id="reader" data-testid="reader" role="dialog" aria-label="よむ" hidden><div class="paper"><div class="paper-text" lang="en"></div></div>
      <div class="reader-tools"><button type="button" data-aloud data-testid="read-aloud">🔊 よみあげ</button><button type="button" data-close data-testid="reader-close">とじる（Esc）</button></div>
      <p class="reader-help">ことばを おすと、いみが わかるよ。</p><div id="word-pop" data-testid="word-pop" hidden></div></div>`);
    this.paper = this.reader.querySelector('.paper')!;
    this.paperText = this.reader.querySelector('.paper-text')!;
    this.wordPop = this.reader.querySelector('#word-pop')!;
    this.lockPanel = add(`<div id="lock-panel" data-testid="lock-panel" hidden><div class="dials"></div>
      <button type="button" class="pull" data-testid="lock-pull">ひっぱる（Space）</button>
      <p class="lock-help">← → で えらぶ　↑ ↓ で まわす　すうじキーでも OK</p></div>`);
    this.journalToast = add(`<div id="journal-toast" role="status" hidden>📓 てちょうに かきとめた</div>`);
    this.ending = add(`<div id="ending" data-testid="ending" role="dialog" hidden><p class="ending-chapter">だい 1 しょう　おわり</p><h2>かいだんの とびらが ひらいた！</h2>
      <p>にわしの おじさんと コックの おばさんが、もとの すがたに もどった。<br>でも、2かいにも まだ のろわれた 人が いる……。</p><p class="ending-count"></p>
      <p class="ending-next">つづく……</p><button type="button" data-testid="ending-continue">つづける</button></div>`);
    this.journal = root.querySelector('#journal-content')!;
    const dials = this.lockPanel.querySelector('.dials')!;
    for (let i = 0; i < 3; i++) {
      const dial = document.createElement('div');
      dial.className = 'dial'; dial.dataset.index = String(i);
      dial.innerHTML = `<button type="button" data-step="1" aria-label="ひとつ ふやす">▲</button><span class="digit" data-testid="dial-${i}">0</span><button type="button" data-step="-1" aria-label="ひとつ へらす">▼</button>`;
      dials.append(dial);
    }
    // Buttons on these overlays never keep focus: Space and the arrows belong to the dials and the view.
    for (const panel of [this.bar, this.reader, this.lockPanel]) panel.addEventListener('mousedown', event => { if ((event.target as HTMLElement).closest('button')) event.preventDefault(); });
    this.bar.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (button?.dataset.zoom) this.hooks.zoom(Number(button.dataset.zoom) * 0.4);
      if (button?.hasAttribute('data-back')) this.hooks.endInspect();
    });
    this.reader.addEventListener('click', event => {
      const target = event.target as HTMLElement, button = target.closest<HTMLButtonElement>('button');
      if (button?.dataset.word) { this.showWord(button); return; }
      if (button?.hasAttribute('data-aloud') && this.readerDoc) { this.audio.speak(DOCUMENTS[this.readerDoc].lines.join(' ')); return; }
      if (button?.hasAttribute('data-speak')) { this.audio.speak(button.dataset.speak!); return; }
      if (button?.hasAttribute('data-close')) { this.closeReader(); return; }
      if (!target.closest('#word-pop')) this.wordPop.hidden = true;
    });
    this.lockPanel.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!button) return;
      if (button.classList.contains('pull')) { this.pull(); return; }
      const index = Number(button.closest<HTMLElement>('.dial')?.dataset.index);
      if (button.dataset.step) { this.dial = index; this.turn(Number(button.dataset.step)); }
    });
    this.journal.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-doc]');
      if (button?.dataset.doc) this.openReader(button.dataset.doc, 'journal');
    });
    this.ending.querySelector('button')!.addEventListener('click', () => { this.ending.hidden = true; });
  }

  /** Keys while turning a lock: arrows choose and turn dials, digits set them, Space pulls. Returns true if used. */
  captureKey(event: KeyboardEvent): boolean {
    if (!this.lock || event.isComposing) return false;
    const digit = /^(Digit|Numpad)(\d)$/.exec(event.code)?.[2] ?? (/^\d$/.test(event.key) ? event.key : undefined);
    if (digit !== undefined) { this.set(Number(digit)); this.dial = Math.min(2, this.dial + 1); this.paint(); }
    else if (event.code === 'ArrowLeft') { this.dial = Math.max(0, this.dial - 1); this.paint(); }
    else if (event.code === 'ArrowRight') { this.dial = Math.min(2, this.dial + 1); this.paint(); }
    else if (event.code === 'ArrowUp') this.turn(1);
    else if (event.code === 'ArrowDown') this.turn(-1);
    else if (event.code === 'Space') this.pull();
    else return false;
    event.preventDefault();
    return true;
  }
  /** Escape closes what the UI opened on its own (a word, a reread note, the ending). Returns true if it did. */
  escape(): boolean {
    if (!this.wordPop.hidden) { this.wordPop.hidden = true; return true; }
    if (!this.ending.hidden) { this.ending.hidden = true; return true; }
    if (this.readerSource === 'journal') { this.closeReader(); return true; }
    return false;
  }
  /** True when the arrow keys should look around rather than turn dials. */
  get looking(): boolean { return !this.lock && this.readerSource !== 'journal'; }

  update(snapshot: Snapshot): void {
    const inspect = snapshot.inspect;
    // The bar: what is being examined (its noun label, as elsewhere; never a verb).
    const barSignature = inspect ? `${inspect.mode}:${inspect.target}` : '';
    if (barSignature !== this.barSignature) {
      this.barSignature = barSignature;
      this.bar.hidden = !inspect;
      if (inspect) {
        const kind = OBJECTS.find(o => o.id === inspect.target)?.kind ?? '';
        const icon = inspect.mode === 'read' ? '📖' : inspect.mode === 'lock' ? '🔒' : inspect.mode === 'hide' ? '🤫' : '🔍';
        this.bar.querySelector('.inspect-what')!.textContent = inspect.mode === 'hide' ? `${icon} かくれている……` : `${icon} ${nounJa(kind)} / ${nounLabel(kind)}`;
        this.bar.querySelector('.inspect-help')!.textContent = inspect.mode === 'look' ? 'やじるし・ドラッグ：見まわす　＋－・ホイール：ちかづく' : inspect.mode === 'hide' ? 'やじるし・ドラッグ：のぞく' : '';
        this.bar.querySelector('[data-back]')!.textContent = inspect.mode === 'hide' ? 'でる（Esc）' : 'もどる（Esc）';
        this.bar.classList.toggle('hiding', inspect.mode === 'hide');
        (this.bar.querySelector('.inspect-tools') as HTMLElement).classList.toggle('no-zoom', inspect.mode !== 'look');
      }
    }
    // The paper being read in the world follows the simulation; a reread from the journal stays until closed.
    if (inspect?.mode === 'read' && inspect.doc && (this.readerDoc !== inspect.doc || this.readerSource !== 'world')) this.openReader(inspect.doc, 'world');
    if (this.readerSource === 'world' && inspect?.mode !== 'read') this.hideReader();
    // The dials.
    const lock = inspect?.mode === 'lock' ? inspect.lock ?? null : null;
    if (lock !== this.lock) {
      this.lock = lock; this.lockPanel.hidden = !lock;
      if (lock) { this.dial = 0; this.paint(); }
    }
    // The journal: documents in the order they were first read, then things seen.
    const puzzle = snapshot.rooms.puzzle;
    const signature = JSON.stringify([puzzle.read, puzzle.clues]);
    if (signature !== this.journalSignature) {
      this.journalSignature = signature;
      this.journal.replaceChildren();
      for (const id of puzzle.read) {
        const doc = DOCUMENTS[id], row = document.createElement('p');
        row.innerHTML = `<button type="button" data-doc="${id}" data-testid="journal-${id}">${doc.title}</button><span class="journal-where">${ROOMS[doc.area].name}</span><span class="journal-first" lang="en">${doc.lines[0]}</span>`;
        this.journal.append(row);
      }
      for (const id of puzzle.clues) {
        const row = document.createElement('p');
        row.className = 'journal-clue';
        row.innerHTML = `<strong>${CLUE_TITLES[id] ?? id}</strong>${id === 'aquarium-numbers' ? `<span class="clue-digits" data-testid="clue-digits">${AQUARIUM_DIGITS.join(' ')}</span>` : ''}`;
        this.journal.append(row);
      }
      if (!puzzle.read.length && !puzzle.clues.length) this.journal.innerHTML = 'よんだ メモが、ここに のこるよ。';
    }
    if (snapshot.time > this.journalToastUntil) this.journalToast.hidden = true;
    if (this.endingAt && snapshot.time >= this.endingAt) {
      this.endingAt = 0;
      const found = Object.values(snapshot.discoveries).reduce((n, list) => n + list.length, 0), total = Object.values(snapshot.counters).reduce((n, c) => n + c.total, 0);
      this.ending.querySelector('.ending-count')!.innerHTML = `みつけた <ruby>動詞<rt>どうし</rt></ruby>：${found} / ${total}`;
      this.ending.hidden = false;
    }
  }

  handleEvent(event: SimEvent, time: number): void {
    if (event.type === 'journal') { this.journalToast.hidden = false; this.journalToastUntil = time + 2.6; }
    if (event.type === 'effect' && (event.effect === 'chapter-end' || event.effect === 'escape')) this.endingAt = time + 2.2;
  }

  openReader(id: string, source: 'world' | 'journal'): void {
    const doc = DOCUMENTS[id];
    if (!doc) return;
    this.readerDoc = id; this.readerSource = source;
    this.paper.className = `paper paper-${doc.style}`;
    this.paperText.replaceChildren(...doc.lines.map(line => {
      const p = document.createElement('p');
      for (const t of tokens(line)) {
        if (!t.word) { p.append(t.text); continue; }
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'word'; button.dataset.word = t.word; button.textContent = t.text;
        p.append(button);
      }
      return p;
    }));
    this.wordPop.hidden = true;
    this.reader.hidden = false;
  }
  private closeReader(): void {
    if (this.readerSource === 'world') this.hooks.endInspect();
    this.hideReader();
  }
  private hideReader(): void { this.reader.hidden = true; this.wordPop.hidden = true; this.readerDoc = null; this.readerSource = null; }
  /** One word's meaning, with its sound. Verbs and nouns the game knows use the same Japanese as elsewhere. */
  private showWord(button: HTMLButtonElement): void {
    const word = button.dataset.word!, gloss = GLOSSARY[word] ?? verbById(word)?.ja ?? NOUNS.find(n => n.id === word)?.ja ?? '……';
    this.wordPop.innerHTML = `<strong lang="en">${word}</strong><span>${gloss}</span><button type="button" data-speak="${word}" aria-label="${word} の 音を きく">▶</button>`;
    const box = button.getBoundingClientRect(), host = this.reader.getBoundingClientRect();
    this.wordPop.style.left = `${box.left - host.left + box.width / 2}px`;
    this.wordPop.style.top = `${box.bottom - host.top + 6}px`;
    this.wordPop.hidden = false;
    this.audio.speak(word);
  }
  private code(): string { return (this.dials.get(this.lock!) ?? [0, 0, 0]).join(''); }
  private set(value: number): void {
    const digits = this.dials.get(this.lock!) ?? [0, 0, 0];
    digits[this.dial] = (value + 10) % 10;
    this.dials.set(this.lock!, digits);
    this.audio.click();
    // A real dial lock simply opens when the numbers line up.
    if (this.hooks.tryCode(this.lock!, this.code(), true)) return;
  }
  private turn(step: number): void {
    const digits = this.dials.get(this.lock!) ?? [0, 0, 0];
    this.set(digits[this.dial] + step);
    this.paint();
  }
  private pull(): void { if (this.lock) this.hooks.tryCode(this.lock, this.code(), false); }
  private paint(): void {
    if (!this.lock) return;
    const digits = this.dials.get(this.lock) ?? [0, 0, 0];
    this.lockPanel.querySelectorAll<HTMLElement>('.dial').forEach((dial, i) => {
      dial.classList.toggle('active', i === this.dial);
      dial.querySelector('.digit')!.textContent = String(digits[i]);
    });
  }
}
