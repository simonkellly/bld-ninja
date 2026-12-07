/**
 * Synthesised sound for Stack: mallet tones that climb a pentatonic scale with
 * the perfect streak, soft wooden knocks, an airy slice, all through a small
 * generated reverb so they sit in a space rather than beep.
 */

const PENTATONIC = [0, 2, 4, 7, 9];

class StackAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private wet: GainNode | null = null;
  muted = false;

  /** Must run from a user gesture before sound can play on iOS. */
  unlock() {
    try {
      if (!this.ctx) this.build();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  private build() {
    const ctx = new AudioContext();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 4;
    const master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(compressor).connect(ctx.destination);
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 1.8, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    wet.connect(reverb).connect(master);
    this.ctx = ctx;
    this.master = master;
    this.wet = wet;
  }

  private out() {
    if (this.muted || !this.ctx || !this.master || !this.wet) return null;
    return { ctx: this.ctx, dry: this.master, wet: this.wet };
  }

  /** A mallet: a sine with a quick-decaying overtone and a little noise on the strike. */
  private mallet(freq: number, gain: number, decay: number, delay = 0, bright = 1) {
    const o = this.out();
    if (!o) return;
    const t = o.ctx.currentTime + delay;
    const env = o.ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    env.connect(o.dry);
    env.connect(o.wet);
    for (const [ratio, level] of [[1, 1], [4, 0.18 * bright], [10.2, 0.05 * bright]] as const) {
      const osc = o.ctx.createOscillator();
      const g = o.ctx.createGain();
      osc.frequency.value = freq * ratio;
      g.gain.setValueAtTime(level, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay / ratio ** 0.6);
      osc.connect(g).connect(env);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    }
  }

  private noise(duration: number, gain: number, freq: number, q = 1.2, sweepTo?: number, delay = 0) {
    const o = this.out();
    if (!o) return;
    const t = o.ctx.currentTime + delay;
    const length = Math.floor(o.ctx.sampleRate * duration);
    const buffer = o.ctx.createBuffer(1, length, o.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = o.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = o.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + duration);
    const env = o.ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(env);
    env.connect(o.dry);
    env.connect(o.wet);
    src.start(t);
  }

  private tone(freq: number, gain: number, duration: number, opts: { type?: OscillatorType; to?: number; delay?: number } = {}) {
    const o = this.out();
    if (!o) return;
    const t = o.ctx.currentTime + (opts.delay ?? 0);
    const osc = o.ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + duration);
    const env = o.ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(env);
    env.connect(o.dry);
    env.connect(o.wet);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private scale(step: number, base = 523.25) {
    const octave = Math.floor(step / PENTATONIC.length);
    return base * 2 ** ((PENTATONIC[step % PENTATONIC.length] + octave * 12) / 12);
  }

  perfect(streak: number) {
    const step = Math.min(14, Math.max(0, streak - 1));
    this.mallet(this.scale(step), 0.32, 1.4);
    if (streak >= 5) this.mallet(this.scale(step + 2), 0.12, 1.2, 0.06, 0.6);
  }

  place() {
    this.mallet(196, 0.22, 0.35, 0, 0.4);
    this.noise(0.08, 0.12, 900, 0.8);
  }

  slice() {
    this.noise(0.22, 0.22, 3200, 0.9, 900);
  }

  grow() {
    [0, 2, 4, 7].forEach((s, i) => this.mallet(this.scale(s + 5), 0.12, 1.1, i * 0.05, 0.5));
  }

  wrong() {
    this.tone(155, 0.22, 0.32, { type: 'triangle', to: 110 });
    this.tone(165, 0.12, 0.28, { type: 'triangle', to: 118 });
  }

  miss() {
    this.tone(440, 0.16, 0.9, { type: 'triangle', to: 110 });
    this.noise(0.6, 0.1, 600, 0.7, 200, 0.15);
  }

  saved() {
    [0, 4, 7, 12].forEach((s, i) => this.mallet(392 * 2 ** (s / 12), 0.16, 1.4, i * 0.07, 0.6));
  }

  milestone() {
    [0, 7, 12, 16].forEach((s, i) => this.mallet(261.63 * 2 ** (s / 12), 0.14, 2.2, i * 0.04, 0.8));
  }

  record() {
    [0, 4, 7, 12, 16].forEach((s, i) => this.mallet(392 * 2 ** (s / 12), 0.16, 1.6, i * 0.09, 0.8));
  }

  tick() {
    this.mallet(880, 0.1, 0.25, 0, 0.3);
  }

  go() {
    this.mallet(1318.5, 0.16, 0.8, 0, 0.6);
  }

  over() {
    [7, 4, 0].forEach((s, i) => this.mallet(261.63 * 2 ** (s / 12), 0.12, 1.4, i * 0.16, 0.4));
  }
}

/** A decaying stereo noise burst, used as the reverb's impulse response. */
function impulse(ctx: AudioContext, seconds: number, decay: number) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
  }
  return buffer;
}

export const stackAudio = new StackAudio();
