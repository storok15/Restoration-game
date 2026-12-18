export type Hiss = 'scrape' | 'blast' | 'spray' | null;

/** Tiny synthesized sound effects (no audio files needed). */
export class Sfx {
  private ctx: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  muted = false;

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
    this.ctx = ctx;
  }

  hiss(kind: Hiss) {
    if (!this.ctx || !this.filter || !this.gain) return;
    if (this.muted) kind = null;
    const t = this.ctx.currentTime;
    const cfg = { scrape: [900, 1.2, 0.18], blast: [2600, 0.6, 0.22], spray: [6500, 0.8, 0.12] } as const;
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
  pick() { this.tone('sine', 700, 900, 0.06, 0.15); }
  coin() { [988, 1319].forEach((f, i) => this.tone('square', f, f, 0.12, 0.08, i * 0.08)); }
  tada() { [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.35, 0.2, i * 0.11)); }
}
