export type Hiss = 'scrape' | 'blast' | 'spray' | 'sizzle' | null;

// Chord roots and voicings (MIDI notes) for the garage radio loop: Cmaj7, Am7, Fmaj7, G6.
const CHORDS = [[48, 55, 59, 64], [45, 52, 55, 60], [41, 52, 57, 60], [43, 50, 52, 59]];
// Eighth-note melody, one row per bar; 0 = rest.
const MELODY = [
  [76, 0, 79, 76, 74, 0, 72, 0],
  [72, 0, 76, 0, 74, 72, 69, 0],
  [69, 72, 0, 76, 77, 0, 76, 0],
  [74, 0, 71, 74, 0, 79, 0, 0],
];
const BPM = 84;
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Tiny synthesized sound effects and background music (no audio files needed). */
export class Sfx {
  private ctx: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicBus: GainNode | null = null;
  private musicTimer = 0;
  private nextStep = 0;
  private stepN = 0;
  muted = false;
  musicMuted = false;

  setMusicMuted(m: boolean) {
    this.musicMuted = m;
    if (!this.ctx || !this.musicBus) return;
    this.musicBus.gain.setTargetAtTime(m ? 0 : 0.07, this.ctx.currentTime, 0.15);
    if (m) { clearInterval(this.musicTimer); this.musicTimer = 0; } else this.startMusic();
  }

  private startMusic() {
    if (!this.ctx || this.musicTimer || this.musicMuted) return;
    this.nextStep = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 100);
    this.schedule();
  }

  /** Queue the eighth-note steps that fall in the next 0.3 s. */
  private schedule() {
    const ctx = this.ctx, bus = this.musicBus;
    if (!ctx || !bus) return;
    const step = 60 / BPM / 2;
    if (this.nextStep < ctx.currentTime) this.nextStep = ctx.currentTime + 0.05;
    while (this.nextStep < ctx.currentTime + 0.3) {
      const t = this.nextStep, i = this.stepN % 8, bar = Math.floor(this.stepN / 8) % 4;
      const chord = CHORDS[bar];
      if (i === 0) for (const n of chord.slice(1)) this.note(bus, 'triangle', midi(n), t, step * 8, 0.12, 0.25);
      if (i === 0 || i === 4) this.note(bus, 'sine', midi(chord[0] - 12 + (i === 4 ? 7 : 0)), t, step * 3, 0.5, 0.01);
      const m = MELODY[bar][i];
      if (m) this.note(bus, 'triangle', midi(m), t, step * 1.6, 0.16, 0.01);
      if (i % 2 === 1) this.tick(bus, t);
      this.nextStep += step;
      this.stepN++;
    }
  }

  private note(bus: AudioNode, type: OscillatorType, f: number, t: number, dur: number, vol: number, attack: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Soft hi-hat. */
  private tick(bus: AudioNode, t: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + 0.06);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) this.hiss(null);
  }

  /** Must be called from a user gesture (browsers block audio until then). */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'bandpass';
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    src.connect(this.filter).connect(this.gain).connect(ctx.destination);
    src.start();
    this.noise = buf;
    // Music goes through a low-pass so it stays in the background.
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicMuted ? 0 : 0.07;
    this.musicBus.connect(lp).connect(ctx.destination);
    this.ctx = ctx;
    // Go quiet while the app is in the background.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend(); else void ctx.resume();
    });
    this.startMusic();
  }

  hiss(kind: Hiss) {
    if (!this.ctx || !this.filter || !this.gain) return;
    if (this.muted) kind = null;
    const t = this.ctx.currentTime;
    const cfg = { scrape: [900, 1.2, 0.18], blast: [2600, 0.6, 0.22], spray: [6500, 0.8, 0.12], sizzle: [4800, 0.7, 0.07] } as const;
    if (!kind) { this.gain.gain.setTargetAtTime(0, t, 0.04); return; }
    const [f, q, g] = cfg[kind];
    this.filter.frequency.setTargetAtTime(f, t, 0.02);
    this.filter.Q.value = q;
    this.gain.gain.setTargetAtTime(g, t, 0.03);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur);
  }

  clink() { this.tone('triangle', 2200, 900, 0.12, 0.25); }
  ratchet() { this.tone('square', 300, 200, 0.03, 0.05); }
  clunk() { this.tone('sine', 160, 50, 0.2, 0.5); }
  /** Wire cutters. */
  snip() { this.tone('square', 1800, 500, 0.05, 0.08); this.tone('triangle', 2600, 1200, 0.08, 0.2, 0.05); }
  /** One puff of a steam engine. */
  chuff() {
    if (!this.ctx || !this.noise || this.muted) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = 700;
    f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    s.connect(f).connect(g).connect(this.ctx.destination);
    s.start(t, Math.random());
    s.stop(t + 0.18);
  }
  /** Steam whistle. */
  whistle() { [622, 740, 932].forEach((f) => { this.tone('triangle', f * 0.94, f, 0.25, 0.09); this.tone('triangle', f, f * 0.97, 0.7, 0.09, 0.3); }); }
  /** A light coming on. */
  zap() { this.tone('sawtooth', 120, 900, 0.12, 0.06); this.tone('triangle', 880, 1320, 0.3, 0.18, 0.1); }
  pick() { this.tone('sine', 700, 900, 0.06, 0.15); }
  coin() { [988, 1319].forEach((f, i) => this.tone('square', f, f, 0.12, 0.08, i * 0.08)); }
  tada() { [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.35, 0.2, i * 0.11)); }
}

/** One sound system for the whole app, so music keeps playing between levels. */
export const sfx = new Sfx();
