import type { SimEvent } from '../sim/simulation';

/** Optional, locally synthesised sound: no asset or network request. */
export class MansionAudio {
  private context: AudioContext | null = null;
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
  handleEvent(event: SimEvent): void {
    if (!this.enabled) return;
    if (event.type === 'discovery' || event.type === 'hidden') {
      this.notes(event.type === 'hidden' ? [523, 659, 784, 1047] : [523, 659, 784]);
      if (event.verb) this.speak(event.verb);
    } else if (event.type === 'sound') {
      const cue = event.cue ?? '';
      if (/discovery|hidden|chime/.test(cue)) return;
      this.notes(/bark/.test(cue) ? [220, 260] : /locked|strain|hurt/.test(cue) ? [165, 147] : [330]);
    }
  }
  private notes(frequencies: number[]): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    frequencies.forEach((frequency, index) => {
      const start = context.currentTime + index * 0.11;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.21);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
  }
}
