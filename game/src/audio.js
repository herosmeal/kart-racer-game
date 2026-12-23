// All sound is synthesised with WebAudio: an engine hum that follows the
// player's speed, drift screech, item jingles and a finish fanfare. No
// audio files, nothing fetched. The context starts on the first click or
// key press, as browsers require.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.screech = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      // Engine: two detuned saws through a lowpass, pitched by speed.
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 70;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 35;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.5;
      this.engineOsc.connect(filter);
      this.engineOsc2.connect(g2);
      g2.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Drift screech: looped filtered noise, gain opened while sliding.
      const noise = this.noiseSource();
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      band.Q.value = 6;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      noise.connect(band);
      band.connect(this.screechGain);
      this.screechGain.connect(this.master);
      noise.start();
    } catch {
      this.ctx = null;
    }
  }

  noiseSource() {
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = seed / 0x40000000 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  // Called every frame while racing.
  updateEngine(speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 62 + Math.min(1.35, Math.abs(speedRatio)) * 215;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq / 2, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.075 : 0, t, 0.12);
    this.screechGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, t, 0.05);
  }

  tone(freq, dur, type = 'sine', gain = 0.22, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noiseBurst(dur, gain = 0.3, freq = 800, when = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.noiseSource();
    src.loop = false;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.25), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  click() { this.tone(660, 0.08, 'triangle', 0.16); }
  countBeep() { this.tone(440, 0.22, 'square', 0.14); }
  go() {
    this.tone(880, 0.5, 'square', 0.16);
    this.tone(1320, 0.5, 'triangle', 0.12, 0.02);
  }
  pickup() {
    this.tone(880, 0.1, 'triangle', 0.18);
    this.tone(1174, 0.12, 'triangle', 0.18, 0.07);
  }
  itemReady() {
    this.tone(1046, 0.1, 'square', 0.1);
    this.tone(1568, 0.16, 'square', 0.1, 0.08);
  }
  boost() {
    this.noiseBurst(0.55, 0.2, 2400);
    this.tone(300, 0.5, 'sawtooth', 0.07, 0, 900);
  }
  pad() { this.tone(520, 0.32, 'sawtooth', 0.09, 0, 1240); }
  rocketLaunch() {
    this.noiseBurst(0.7, 0.22, 1600);
    this.tone(220, 0.6, 'sawtooth', 0.06, 0, 880);
  }
  explosion() {
    this.noiseBurst(0.6, 0.42, 500);
    this.tone(90, 0.5, 'sine', 0.34, 0, 42);
  }
  hit() {
    this.noiseBurst(0.3, 0.3, 700);
    this.tone(660, 0.45, 'triangle', 0.16, 0, 180);
  }
  shieldBlock() {
    this.tone(1568, 0.25, 'sine', 0.2);
    this.tone(2093, 0.3, 'sine', 0.14, 0.05);
  }
  bump() { this.noiseBurst(0.14, 0.24, 420); }
  rescue() {
    this.tone(784, 0.14, 'triangle', 0.16);
    this.tone(1046, 0.2, 'triangle', 0.16, 0.11);
  }
  lap(finalLap) {
    const base = finalLap ? 880 : 659;
    this.tone(base, 0.16, 'square', 0.11);
    this.tone(base * 1.335, 0.16, 'square', 0.11, 0.14);
    this.tone(base * 2, 0.3, 'square', 0.11, 0.28);
  }
  fanfare(won) {
    const notes = won ? [523, 659, 784, 1046, 784, 1046] : [392, 523, 659, 784];
    notes.forEach((freq, i) => {
      this.tone(freq, 0.34, 'triangle', 0.2, i * 0.16);
      this.tone(freq / 2, 0.34, 'sine', 0.12, i * 0.16);
    });
  }
}
