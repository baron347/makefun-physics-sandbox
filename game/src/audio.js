// TUMBLEYARD — WebAudio bleeps, no audio files.
// One job: short synthesised thuds, cracks and chimes. Silent until the
// player first interacts (browsers block audio before a gesture).

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no audio */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur);
  }

  thud() { this.tone(90, 0.12, 'sine', 0.25, 45); }
  crack() { this.tone(320, 0.08, 'square', 0.12, 90); this.tone(180, 0.1, 'triangle', 0.1, 60); }
  pop() { this.tone(520, 0.07, 'sine', 0.15, 880); }
  blast() { this.tone(70, 0.35, 'sawtooth', 0.3, 30); }
  chime() { this.tone(660, 0.15, 'sine', 0.18); setTimeout(() => this.tone(880, 0.2, 'sine', 0.18), 120); }
}
