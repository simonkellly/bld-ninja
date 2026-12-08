type Mode = readonly [ratio: number, amp: number, decay: number];

const KNOCK: readonly Mode[] = [[1, 1, 0.07], [1.62, 0.55, 0.05], [2.43, 0.35, 0.035], [3.6, 0.18, 0.025]];
const CLEAN_KNOCK: readonly Mode[] = [[1, 1, 0.11], [1.62, 0.5, 0.08], [2.43, 0.3, 0.05], [3.6, 0.15, 0.03]];
const BOWL: readonly Mode[] = [[1, 1, 2.4], [2.32, 0.45, 1.6], [4.25, 0.25, 1], [6.63, 0.12, 0.6]];

type Route = { pan?: number; delay?: number; bus?: AudioNode };
type Whoosh = Route & { gain: number; attack?: number; motion?: number; air?: number };
type Impact = Route & { modes: readonly Mode[]; base: number; gain: number; contact: number; contactFreq: number; body: number };
type Knock = { perfect: boolean; streak: number; size: number; pan: number };
type Moment = { knock?: Knock; slice?: number; grow?: boolean; milestone?: boolean; record?: boolean };

const sizePitch = (size: number) => Math.min(1.9, Math.max(1, Math.max(0.05, size) ** -0.35));
const clampPan = (pan: number) => Math.max(-1, Math.min(1, pan));
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

function swell(attack: number, gain: number, points = 96) {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1);
    curve[i] = gain * (x < attack ? Math.sin((Math.PI / 2) * (x / attack)) ** 2 : (1 - (x - attack) / (1 - attack)) ** 2.2);
  }
  return curve;
}

class StackAudio {
  private ctx: AudioContext | null = null;
  private dry: GainNode | null = null;
  private room: GainNode | null = null;
  private white: AudioBuffer | null = null;
  private pink: AudioBuffer | null = null;
  private countdownBus: GainNode | null = null;
  private moment: Moment | null = null;
  muted = false;

  // iOS only plays sound once this has run from a user gesture.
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
    compressor.threshold.value = -6;
    compressor.knee.value = 4;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.12;
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 7000;
    shelf.gain.value = -4;
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 35;
    lowCut.connect(shelf).connect(compressor).connect(ctx.destination);

    const dry = ctx.createGain();
    dry.connect(lowCut);

    const room = ctx.createGain();
    room.gain.value = 0.08;
    const roomCut = ctx.createBiquadFilter();
    roomCut.type = 'highpass';
    roomCut.frequency.value = 300;
    const reverb = ctx.createConvolver();
    reverb.buffer = roomImpulse(ctx);
    room.connect(roomCut).connect(reverb).connect(lowCut);

    this.ctx = ctx;
    this.dry = dry;
    this.room = room;
    this.white = whiteNoise(ctx);
    this.pink = pinkNoise(ctx);
  }

  private out() {
    return this.muted || !this.ctx || !this.dry || !this.room ? null : { ctx: this.ctx, dry: this.dry, room: this.room };
  }

  private route(node: AudioNode, { pan = 0, bus }: Route, wet = true) {
    const o = this.out()!;
    let tail = node;
    if (pan !== 0) {
      const panner = o.ctx.createStereoPanner();
      panner.pan.value = clampPan(pan);
      tail = tail.connect(panner);
    }
    if (bus) {
      tail.connect(bus);
      return;
    }
    tail.connect(o.dry);
    if (wet) tail.connect(o.room);
  }

  private noise(buffer: AudioBuffer, t: number, duration: number) {
    const src = this.ctx!.createBufferSource();
    src.buffer = buffer;
    const offset = Math.random() * Math.max(0, buffer.duration - duration - 0.05);
    src.start(t, offset, duration + 0.05);
    return src;
  }

  private stereoNoise(buffer: AudioBuffer, t: number, duration: number) {
    const merger = this.ctx!.createChannelMerger(2);
    this.noise(buffer, t, duration).connect(merger, 0, 0);
    this.noise(buffer, t, duration).connect(merger, 0, 1);
    return merger;
  }

  private impact({ modes, base, gain, contact, contactFreq, body, ...route }: Impact) {
    const o = this.out();
    if (!o || !this.white) return;
    const t = o.ctx.currentTime + (route.delay ?? 0);
    const bus = o.ctx.createGain();
    this.route(bus, route);
    const total = modes.reduce((sum, [, amp]) => sum + amp, 0);
    for (const [ratio, amp, decay] of modes) {
      const osc = o.ctx.createOscillator();
      osc.frequency.value = base * ratio * vary(0.006);
      const env = o.ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime((gain * amp) / total, t + 0.001);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(env).connect(bus);
      osc.start(t);
      osc.stop(t + decay + 0.02);
    }
    const click = this.noise(this.white, t, 0.01);
    const band = o.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = contactFreq;
    band.Q.value = 0.9;
    const clickEnv = o.ctx.createGain();
    clickEnv.gain.setValueAtTime(contact, t);
    clickEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.006);
    click.connect(band).connect(clickEnv).connect(bus);
    this.sub(150, 80, 0.06, body, route);
  }

  private whoosh(from: number, to: number, duration: number, { gain, attack = 0.45, motion = 0, air = 0.3, ...route }: Whoosh) {
    const o = this.out();
    if (!o || !this.pink) return;
    const t = o.ctx.currentTime + (route.delay ?? 0);
    const end = t + duration;
    const noise = this.stereoNoise(this.pink, t, duration);
    const high = o.ctx.createBiquadFilter();
    high.type = 'highpass';
    high.Q.value = 0.5;
    high.frequency.setValueAtTime(from * 0.25, t);
    high.frequency.exponentialRampToValueAtTime(to * 0.25, end);
    const low = o.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.Q.value = 0.7;
    low.frequency.setValueAtTime(from, t);
    low.frequency.exponentialRampToValueAtTime(to, end);
    const env = o.ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueCurveAtTime(swell(attack, gain), t, duration);
    noise.connect(high).connect(low).connect(env);
    if (air > 0) {
      const band = o.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 1.4;
      band.frequency.setValueAtTime(Math.min(from * 2, 9000), t);
      band.frequency.exponentialRampToValueAtTime(Math.min(to * 2, 9000), end);
      const level = o.ctx.createGain();
      level.gain.value = air;
      noise.connect(band).connect(level).connect(env);
    }
    const pan = route.pan ?? 0;
    const panner = o.ctx.createStereoPanner();
    panner.pan.setValueAtTime(clampPan(pan - motion / 2), t);
    panner.pan.linearRampToValueAtTime(clampPan(pan + motion / 2), end);
    env.connect(panner);
    this.route(panner, { bus: route.bus });
  }

  private sub(from: number, to: number, duration: number, gain: number, route: Route = {}, attack = 0.004) {
    const o = this.out();
    if (!o || gain <= 0) return;
    const t = o.ctx.currentTime + (route.delay ?? 0);
    const osc = o.ctx.createOscillator();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    const env = o.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + Math.max(0.004, duration * attack));
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(env);
    this.route(env, route, false);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private glint(gain: number, tail: number, delay = 0) {
    const o = this.out();
    if (!o || !this.white) return;
    const t = o.ctx.currentTime + delay;
    const length = 0.06 + tail;
    const src = this.noise(this.white, t, length);
    const band = o.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 3800 * vary(0.08);
    band.Q.value = 1.6;
    const env = o.ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(gain * 0.25, t + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(band).connect(env);
    this.route(env, {});
  }

  private puff(gain: number, delay = 0) {
    const o = this.out();
    if (!o || !this.pink) return;
    const t = o.ctx.currentTime + delay;
    const src = this.noise(this.pink, t, 0.12);
    const low = o.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(1600, t);
    low.frequency.exponentialRampToValueAtTime(400, t + 0.1);
    const env = o.ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueCurveAtTime(swell(0.12, gain, 32), t, 0.12);
    src.connect(low).connect(env);
    this.route(env, {});
    this.sub(90, 58, 0.12, gain * 0.4, { delay });
  }

  private bowl(base: number, gain: number, delay = 0) {
    const o = this.out();
    if (!o) return;
    const t = o.ctx.currentTime + delay;
    const bus = o.ctx.createGain();
    this.route(bus, {});
    const total = BOWL.reduce((sum, [, amp]) => sum + amp, 0);
    for (const [ratio, amp, decay] of BOWL) {
      for (const detune of [0, 1.4]) {
        const osc = o.ctx.createOscillator();
        osc.frequency.value = base * ratio + detune;
        const env = o.ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime((gain * amp) / total / 2, t + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        osc.connect(env).connect(bus);
        osc.start(t);
        osc.stop(t + decay + 0.02);
      }
    }
  }

  private gather(apply: (moment: Moment) => void) {
    if (!this.out()) return;
    if (!this.moment) {
      this.moment = {};
      queueMicrotask(() => this.flush());
    }
    apply(this.moment);
  }

  private flush() {
    const moment = this.moment;
    this.moment = null;
    if (!moment || !this.out()) return;
    const hero = moment.record ? 'record' : moment.milestone ? 'milestone' : null;
    const step = hero ? 0.6 : 1;
    const { knock, slice } = moment;
    if (knock) {
      const level = vary(0.1);
      if (knock.perfect) {
        const lift = 1 + Math.min(knock.streak, 12) * 0.006;
        this.impact({ modes: CLEAN_KNOCK, base: 470 * sizePitch(knock.size) * lift * vary(0.012), gain: 0.38 * level, pan: knock.pan, contact: 0.1, contactFreq: 3500 * vary(0.1), body: 0.1 });
        if (!hero) this.glint(0.018 + Math.min(knock.streak, 10) * 0.0025, knock.streak >= 3 ? 0.18 : 0, 0.004);
      } else {
        this.impact({ modes: KNOCK, base: 420 * sizePitch(knock.size) * vary(0.012), gain: 0.42 * level, pan: knock.pan, contact: 0.12, contactFreq: 1800 * vary(0.1), body: 0.16 });
      }
    }
    if (slice !== undefined) this.shear(slice, step);
    if (moment.grow) {
      this.whoosh(350, 1500, 0.38, { gain: 0.14 * step, attack: 0.75, air: 0.4, delay: 0.05 });
      if (!hero) this.glint(0.06, 0.15, 0.34);
    }
    if (hero === 'record') this.recordSound(0.035);
    else if (hero === 'milestone') this.milestoneSound(0.035);
  }

  private shear(pan: number, level: number) {
    const o = this.out();
    if (!o || !this.white) return;
    const t = o.ctx.currentTime + 0.012;
    const src = this.noise(this.white, t, 0.07);
    const band = o.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.2;
    band.frequency.setValueAtTime(2600 * vary(0.08), t);
    band.frequency.exponentialRampToValueAtTime(1100, t + 0.06);
    const env = o.ctx.createGain();
    env.gain.setValueAtTime(0.1 * level, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    src.connect(band).connect(env);
    this.route(env, { pan });
    this.whoosh(1100, 300, 0.45, { gain: 0.08 * level, attack: 0.3, delay: 0.06, pan, motion: pan >= 0 ? 0.6 : -0.6 });
  }

  private milestoneSound(delay: number) {
    this.bowl(392, 0.2, delay);
    this.glint(0.035, 0.3, delay);
  }

  private recordSound(delay: number) {
    this.sub(40, 60, 1.6, 0.05, { delay }, 0.35);
    this.bowl(262, 0.2, delay);
    this.bowl(528, 0.1, delay + 0.06);
    this.whoosh(500, 2200, 1.3, { gain: 0.06, attack: 0.3, air: 0.4, delay });
  }

  setHeight(floors: number) {
    const o = this.out();
    o?.room.gain.setTargetAtTime(0.08 + Math.min(1, floors / 45) * 0.12, o.ctx.currentTime, 0.5);
  }

  countdown(seconds: number, step: number) {
    this.hush();
    const o = this.out();
    if (!o || seconds <= 0.05) return;
    const bus = o.ctx.createGain();
    bus.connect(o.dry);
    bus.connect(o.room);
    this.countdownBus = bus;
    const tail = 0.12;
    this.whoosh(240, 1500, seconds + tail, { gain: 0.12, attack: Math.max(0.5, (seconds - 0.25) / (seconds + tail)), air: 0.15, bus });
    this.sub(45, 70, seconds, 0.025, { bus }, 0.95);
    for (let n = Math.ceil(seconds / step - 1e-6); n >= 1; n--) {
      const delay = seconds - n * step;
      if (delay < -0.001) continue;
      const firmness = (4 - Math.min(3, n)) / 3;
      this.impact({ modes: KNOCK, base: 300 * vary(0.01), gain: 0.12 + 0.08 * firmness, contact: 0.03 + 0.03 * firmness, contactFreq: 1400, body: 0.05, delay: Math.max(0, delay), bus });
    }
  }

  hush() {
    const ctx = this.ctx;
    const bus = this.countdownBus;
    this.countdownBus = null;
    if (!ctx || !bus) return;
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    setTimeout(() => bus.disconnect(), 300);
  }

  go() {
    this.countdownBus = null;
    this.whoosh(2400, 650, 0.26, { gain: 0.26, attack: 0.65, air: 0.25 });
    this.puff(0.18, 0.17);
  }

  place(size: number, pan: number) {
    this.gather(moment => (moment.knock = { perfect: false, streak: 0, size, pan }));
  }

  perfect(streak: number, size: number, pan: number) {
    this.gather(moment => (moment.knock = { perfect: true, streak, size, pan }));
  }

  slice(pan: number) {
    this.gather(moment => (moment.slice = pan));
  }

  grow() {
    this.gather(moment => (moment.grow = true));
  }

  milestone() {
    this.gather(moment => (moment.milestone = true));
  }

  record() {
    this.gather(moment => (moment.record = true));
  }

  wrong() {
    const o = this.out();
    if (!o) return;
    const t = o.ctx.currentTime;
    const lowpass = o.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1400;
    this.route(lowpass, {});
    for (const freq of [311, 330]) {
      const osc = o.ctx.createOscillator();
      osc.frequency.value = freq * vary(0.01);
      const env = o.ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.11, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(env).connect(lowpass);
      osc.start(t);
      osc.stop(t + 0.25);
    }
    this.sub(120, 70, 0.12, 0.08);
  }

  miss(pan: number) {
    this.whoosh(1800, 380, 0.85, { gain: 0.24, attack: 0.22, pan, motion: pan >= 0 ? 0.5 : -0.5 });
    this.sub(95, 38, 0.7, 0.05);
  }

  reviveOffer() {
    this.whoosh(380, 1000, 1.3, { gain: 0.14, attack: 0.6, air: 0.2 });
    this.sub(55, 50, 1.4, 0.025, {}, 0.5);
  }

  saved() {
    this.whoosh(450, 2000, 0.3, { gain: 0.08, attack: 0.85 });
    this.impact({ modes: CLEAN_KNOCK, base: 470, gain: 0.36, contact: 0.1, contactFreq: 3500, body: 0.12, delay: 0.27 });
  }

  over() {
    this.hush();
    this.sub(70, 42, 1.1, 0.04);
    this.whoosh(1100, 340, 1.4, { gain: 0.2, attack: 0.12 });
  }
}

function whiteNoise(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function pinkNoise(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2;
  }
  return buffer;
}

function roomImpulse(ctx: AudioContext) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * 1.6);
  const preDelay = Math.floor(rate * 0.015);
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (const [ms, gain] of [[7, 0.5], [13, 0.35], [23, 0.25]]) data[Math.floor(rate * (ms + ch * 3) / 1000)] = gain;
    let smooth = 0;
    for (let i = preDelay; i < length; i++) {
      const k = (i - preDelay) / (length - preDelay);
      smooth += (0.9 - 0.75 * k) * (Math.random() * 2 - 1 - smooth);
      data[i] += smooth * Math.exp(-k * 6) * 0.6;
    }
  }
  return buffer;
}

export const stackAudio = new StackAudio();
