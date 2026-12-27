import type { SimEvent } from '../sim/simulation';
import type { MonsterView } from '../sim/contract';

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
  // Cursed inhabitants: a memory coming back, the change back into a person, the stairs opening.
  stage: [659, 784, 988], transform: [523, 659, 784, 1047, 1319, 1568, 2093], 'stair-gate': [196, 247, 294, 392, 494, 587],
};

export class MansionAudio {
  private context: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private musicTime = 0;
  private musicStep = 0;
  private drone: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode } | null = null;
  private nextStep = 0;
  private nextBeat = 0;
  private noiseBuffer: AudioBuffer | null = null;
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
    const type = event.type as string;
    if (type === 'monster') { this.monsterCue(event.cue ?? ''); return; }
    if (type === 'caught') { this.sweep(320, 60, 1.2, 'sawtooth', 0.08); this.thump(0, 0.3); return; }
    if (type === 'stage') { this.notes(CUES.stage, 'triangle', 0.16, 0.05); return; }
    if (type === 'transform') { this.notes(CUES.transform, 'triangle', 0.13, 0.06); this.shimmer(3.5); return; }
    if (event.type === 'effect' && event.effect === 'chapter-end') { this.notes([523, 659, 784, 1047, 784, 1047, 1319], 'triangle', 0.18, 0.06); return; }
    if (event.type === 'sound') {
      const cue = event.cue ?? '';
      if (cue === 'slam') { this.thump(0, 0.5); this.noise(0, 0.25, 0.25, 400); return; }
      if (cue === 'hide-in' || cue === 'hide-out') { this.noise(0, 0.35, 0.06, 2500); return; }
      if (cue === 'vines') { for (let i = 0; i < 4; i++) this.noise(i * 0.18, 0.06, 0.1, 5000); return; }
      if (cue === 'ghost') { this.sweep(900, 600, 1.2, 'sine', 0.025); return; }
      if (cue === 'scarecrow') { this.noise(0, 0.5, 0.05, 1200); return; }
      if (cue === 'run') return;
    }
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
    const volume = !this.enabled || !on ? 0 : area === 'music' ? 1 : ['hall', 'gallery', 'aquarium'].includes(area) ? 0.3 : 0.08;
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
  /** Danger you can hear: footsteps by distance, a low drone in the same room, a heartbeat in a chase. */
  horror(monster: MonsterView | undefined, _player: unknown, _area: string): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const threat = this.enabled && monster && monster.difficulty !== 'off' ? monster.threat : 0;
    if (!this.drone) {
      const osc = context.createOscillator(), osc2 = context.createOscillator(), gain = context.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = 55; osc2.type = 'sine'; osc2.frequency.value = 58.3;
      const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 180;
      gain.gain.value = 0;
      osc.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(context.destination);
      osc.start(); osc2.start();
      this.drone = { osc, osc2, gain };
    }
    this.drone.gain.gain.setTargetAtTime(threat >= 4 ? 0.07 : threat === 3 ? 0.045 : threat === 2 ? 0.015 : 0, context.currentTime, 0.6);
    const now = context.currentTime;
    const walking = monster && /walk|chase|search/.test(monster.clip) && threat >= 1;
    if (walking && now >= this.nextStep) {
      const level = threat >= 3 ? 0.32 : threat === 2 ? 0.16 : 0.05;
      this.thump(0, level);
      this.nextStep = now + (monster!.clip === 'chase' ? 0.42 : 0.75);
    }
    if (threat >= 4 && now >= this.nextBeat) {
      this.thump(0, 0.22, 70); this.thump(0.17, 0.16, 70);
      this.nextBeat = now + 0.75;
    }
  }
  private monsterCue(cue: string): void {
    if (cue === 'wake') { this.sweep(90, 45, 2.2, 'sawtooth', 0.09); this.noise(0, 1.8, 0.05, 300); }
    else if (cue === 'alert') { this.sweep(140, 70, 0.9, 'sawtooth', 0.12); this.notes([196, 185], 'square', 0.12, 0.03); }
    else if (cue === 'growl') this.sweep(110, 80, 1.0, 'sawtooth', 0.09);
    else if (cue === 'sniff') { for (let i = 0; i < 3; i++) this.noise(i * 0.22, 0.12, 0.08, 1800); }
    else if (cue === 'emerge') { this.sweep(300, 180, 1.0, 'square', 0.02); this.noise(0, 0.6, 0.05, 700); }
    else if (cue === 'leave-area' || cue === 'lost' || cue === 'rest') this.notes([392, 330, 262], 'sine', 0.2, 0.035);
  }
  private thump(delay: number, level: number, frequency = 90): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(35, start + 0.16);
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(start); oscillator.stop(start + 0.22);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  private sweep(from: number, to: number, length: number, type: OscillatorType, level: number): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const start = context.currentTime, oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(start); oscillator.stop(start + length + 0.02);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  private noise(delay: number, length: number, level: number, cutoff: number): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    if (!this.noiseBuffer) {
      this.noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let seed = 1;
      for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 1073741823.5 - 1; }
    }
    const start = context.currentTime + delay, source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'lowpass'; filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    source.connect(filter); filter.connect(gain); gain.connect(context.destination);
    source.start(start); source.stop(start + length + 0.02);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  }
  private shimmer(length: number): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    for (let i = 0; i < 14; i++) this.tone(1568 + (i % 5) * 330, context.currentTime + 0.3 + i * length / 16, 0.25, 'sine', 0.025);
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
