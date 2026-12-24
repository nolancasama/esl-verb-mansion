import type { SimEvent } from '../sim/simulation';

/** Optional, locally synthesised sound: no asset or network request. */
/** A cheerful original loop in C major pentatonic (0 = rest), with a simple bass line. */
const TUNE = [523, 0, 659, 784, 880, 784, 659, 0, 587, 659, 523, 0, 440, 523, 587, 0];
const BASS = [131, 110, 147, 98];
/** Short sound cues for actions in the newer rooms. */
const CUES: Record<string, number[]> = {
  water: [988, 880, 784], wash: [880, 988, 880], feed: [1175, 1319], clean: [1319, 1568], catch: [784, 988, 1319],
  chop: [600, 600, 600], mix: [523, 587, 523], cook: [220, 247, 220], eat: [523, 659], drink: [392, 523],
  'turn on': [659, 880], 'turn off': [880, 659], grow: [392, 523, 659, 784], pick: [784, 1047], write: [1047], draw: [880, 1047],
  // Investigation: paper unfolding, a lock giving way, the front door.
  paper: [1568, 1397], unlock: [392, 784, 1175], open: [262, 330, 392, 523],
};

export class MansionAudio {
  private context: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private musicTime = 0;
  private musicStep = 0;
  enabled = true;
  gesture(): void {
    if (!this.enabled) return;
    try {
      const Audio = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      this.context ??= new Audio();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    } catch { /* Audio is optional. */ }
  }
  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) this.gesture();
    else { try { window.speechSynthesis?.cancel(); } catch { /* Optional API. */ } }
    return this.enabled;
  }
  speak(word: string): void {
    if (!this.enabled) return;
    try {
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.8;
      window.speechSynthesis.speak(utterance);
    } catch { /* Missing speech must not interrupt play. */ }
  }
  /** A dial clicking one step. */
  click(): void {
    const context = this.context;
    if (!this.enabled || !context || context.state !== 'running') return;
    this.tone(2200, context.currentTime, 0.03, 'square', 0.02);
  }
  handleEvent(event: SimEvent): void {
    if (!this.enabled) return;
    if (event.type === 'discovery' || event.type === 'hidden') {
      this.notes(event.type === 'hidden' ? [523, 659, 784, 1047] : [523, 659, 784]);
      if (event.verb) this.speak(event.verb);
    } else if (event.type === 'sound') {
      const cue = event.cue ?? '';
      if (/discovery|hidden|chime/.test(cue)) return;
      if (cue === 'piano') { this.notes([523, 587, 659, 784, 659, 880], 'triangle', 0.16); return; }
      if (cue === 'guitar') { this.notes([196, 247, 294, 392, 294, 392], 'sawtooth', 0.07, 0.035); return; }
      if (cue === 'drum') { this.drum(); return; }
      const tune = CUES[cue];
      this.notes(tune ?? (/bark/.test(cue) ? [220, 260] : /locked|strain|hurt/.test(cue) ? [165, 147] : [330]));
    }
  }
  /** The radio's tune: original, synthesised, looping. Quieter outside the music room, silent far away. */
  music(on: boolean, area: string): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    if (!this.musicGain) { this.musicGain = context.createGain(); this.musicGain.gain.value = 0; this.musicGain.connect(context.destination); }
    const volume = !this.enabled || !on ? 0 : area === 'music' ? 1 : area === 'hallway' ? 0.3 : 0.08;
    this.musicGain.gain.setTargetAtTime(volume, context.currentTime, 0.25);
    if (!on || !this.enabled) { this.musicStep = 0; this.musicTime = 0; return; }
    if (this.musicTime < context.currentTime) this.musicTime = context.currentTime + 0.05;
    while (this.musicTime < context.currentTime + 0.4) {
      const step = this.musicStep++ % TUNE.length, note = TUNE[step];
      if (note) this.tone(note, this.musicTime, 0.24, 'triangle', 0.045, this.musicGain);
      if (step % 4 === 0) this.tone(BASS[Math.floor(step / 4) % BASS.length], this.musicTime, 0.42, 'sine', 0.05, this.musicGain);
      this.musicTime += 0.2;
    }
  }
  private drum(): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    for (let i = 0; i < 6; i++) {
      const start = context.currentTime + i * 0.24, oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.frequency.setValueAtTime(i % 2 ? 180 : 120, start);
      oscillator.frequency.exponentialRampToValueAtTime(50, start + 0.15);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(start); oscillator.stop(start + 0.21);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
  }
  private notes(frequencies: number[], type: OscillatorType = 'sine', spacing = 0.11, level = 0.055): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    frequencies.forEach((frequency, index) => this.tone(frequency, context.currentTime + index * spacing, 0.2, type, level));
  }
  private tone(frequency: number, start: number, length: number, type: OscillatorType, level: number, output?: AudioNode): void {
    const context = this.context!;
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(gain);
    gain.connect(output ?? context.destination);
    oscillator.start(start);
    oscillator.stop(start + length + 0.01);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
}
