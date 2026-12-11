/**
 * A very calm, natural soundscape for the whole site: soft moving air, leaves
 * stirring, the odd bird in the trees and a single far-off note now and then. Everything is synthesised in the browser, so there is
 * no audio file to load.
 */
const CHORDS = [
  [293.66, 440.0, 587.33, 739.99], // D
  [246.94, 369.99, 440.0, 587.33], // Bm7
  [196.0, 293.66, 392.0, 493.88], // G
  [220.0, 329.63, 440.0, 554.37], // A
];

export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer = 0;
  private chord = 0;
  private strikes = 0;
  private on = true;

  private ensure() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.master = master;

    // nature bed: soft noise through a wandering band-pass – moving air
    const len = ctx.sampleRate * 5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
      d[i] = last * 2.4;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const air = ctx.createBiquadFilter();
    air.type = 'bandpass';
    air.frequency.value = 210;
    air.Q.value = 0.3;
    const ag = ctx.createGain();
    ag.gain.value = 0.1;
    const al = ctx.createOscillator();
    al.frequency.value = 0.06;
    const alg = ctx.createGain();
    alg.gain.value = 0.04;
    al.connect(alg);
    alg.connect(ag.gain);

    // leaves stirring – barely there, and it comes and goes
    const leaves = ctx.createBiquadFilter();
    leaves.type = 'bandpass';
    leaves.frequency.value = 1300;
    leaves.Q.value = 0.6;
    const lv = ctx.createGain();
    lv.gain.value = 0.005;
    const ll = ctx.createOscillator();
    ll.frequency.value = 0.09;
    const llg = ctx.createGain();
    llg.gain.value = 0.004;
    ll.connect(llg);
    llg.connect(lv.gain);

    src.connect(air);
    air.connect(ag);
    ag.connect(master);
    src.connect(leaves);
    leaves.connect(lv);
    lv.connect(master);
    src.start();
    al.start();
    ll.start();

    // a warm drone under everything
    const dg = ctx.createGain();
    dg.gain.value = 0.007;
    const dl = ctx.createBiquadFilter();
    dl.type = 'lowpass';
    dl.frequency.value = 500;
    dg.connect(dl);
    dl.connect(master);
    for (const f of [73.42, 110.0, 146.83]) {
      for (const det of [-4, 4]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(dg);
        o.start();
      }
    }
  }

  /** A soft plucked note – harp-like, with a long tail. */
  private pluck(freq: number, when: number, vol: number) {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 3.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    g.connect(lp);
    lp.connect(master);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    o2.detune.value = 5;
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    o.start(when);
    o2.start(when);
    o.stop(when + 3.7);
    o2.stop(when + 3.7);
  }

  /** A short, soft bird call. */
  private bird(when: number) {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 2400 + Math.random() * 900;
    for (let i = 0; i < notes; i++) {
      const t = when + i * 0.17;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(base * (1 + Math.random() * 0.08), t);
      o.frequency.exponentialRampToValueAtTime(base * (1.16 + Math.random() * 0.2), t + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.004, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + 0.15);
    }
  }

  private tick = () => {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.2;
    const chord = CHORDS[this.chord % CHORDS.length];
    // one soft, far-off note – nothing busier than that
    this.pluck(chord[Math.floor(Math.random() * chord.length)], t0 + 4 + Math.random() * 3, 0.008 + Math.random() * 0.004);
    if (Math.random() < 0.5) this.bird(t0 + 6 + Math.random() * 4);
    this.chord++;
  };

  /** Call on any user gesture – browsers keep audio locked until then. */
  unlock() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended' && this.on) void this.ctx.resume();
  }

  setOn(on: boolean) {
    this.on = on;
    this.ensure();
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    if (on) {
      if (ctx.state === 'suspended') void ctx.resume();
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 6);
      if (!this.timer) {
        this.tick();
        this.timer = window.setInterval(this.tick, 10000);
      }
    } else {
      if (this.timer) window.clearInterval(this.timer);
      this.timer = 0;
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
    }
  }

  /**
   * Thunder that follows the flash: two soft, distant rumbles for every one
   * heavy thunderclap.
   */
  thunder() {
    const ctx = this.ctx;
    const master = this.master;
    if (!this.on || !ctx || !master || ctx.state !== 'running') return;
    const strong = this.strikes % 3 === 2;
    this.strikes++;
    const t0 = ctx.currentTime + 0.02;

    if (!strong) {
      // a small, far-off roll
      const dur = 3.6;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / ctx.sampleRate;
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        const env = t < 0.09 ? t / 0.09 : Math.exp(-(t - 0.09) / 0.95);
        d[i] = last * 4.2 * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 250;
      const g = ctx.createGain();
      g.gain.value = 0.7;
      src.connect(lp);
      lp.connect(g);
      g.connect(master);
      src.start(t0);
      return;
    }

    // the heavy one: crack, deep thump and a long roar
    const dur = 5.4;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate;
      last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03;
      const env = t < 0.04 ? t / 0.04 : Math.exp(-(t - 0.04) / 1.5);
      d[i] = last * 7.5 * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    const g = ctx.createGain();
    g.gain.value = 1.9;
    src.connect(lp);
    lp.connect(g);
    g.connect(master);
    src.start(t0);

    for (const [delay, vol] of [
      [0, 0.85],
      [0.17, 0.55],
    ] as [number, number][]) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      const b2 = ctx.createBuffer(1, len, ctx.sampleRate);
      const d2 = b2.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate;
        d2[i] = (Math.random() * 2 - 1) * Math.exp(-t / 0.055);
      }
      const s2 = ctx.createBufferSource();
      s2.buffer = b2;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 420;
      const g2 = ctx.createGain();
      g2.gain.value = vol;
      s2.connect(hp);
      hp.connect(g2);
      g2.connect(master);
      s2.start(t0 + delay);
    }

    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(98, t0 + 0.05);
    boom.frequency.exponentialRampToValueAtTime(30, t0 + 1.3);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t0 + 0.05);
    bg.gain.exponentialRampToValueAtTime(1.0, t0 + 0.09);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
    boom.connect(bg);
    bg.connect(master);
    boom.start(t0 + 0.05);
    boom.stop(t0 + 2.7);
  }

  dispose() {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
    void this.ctx?.close();
    this.ctx = null;
  }
}
