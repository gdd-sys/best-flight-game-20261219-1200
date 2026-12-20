// audio.js — all sound is synthesised live with WebAudio: a puttering prop
// engine, wind over the airframe, hoop chimes, warning beeps and thuds.
// Nothing is loaded; the context starts on the first user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null; this.muted = false;
    this.engineOsc = null; this.engineGain = null;
    this.windGain = null; this.windFilter = null;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(ctx.destination);

    // Engine: sawtooth growl through a low-pass, plus exhaust putter LFO.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 52;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 2.2;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    const putter = ctx.createOscillator(); putter.frequency.value = 26;
    const putterGain = ctx.createGain(); putterGain.gain.value = 0.012;
    putter.connect(putterGain).connect(this.engineGain.gain); putter.start();
    this.putter = putter;

    // Wind: looped filtered noise, louder and brighter with airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {           // pinkish noise
      const white = Math.random() * 2 - 1;
      last = last * 0.94 + white * 0.06;
      data[i] = last * 3.2;
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buffer; wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 520; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();
  }

  // Continuous state, called every frame while flying.
  update(s) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = s.engineOut ? 0 : 0.22 + s.throttle * 0.78;
    this.engineOsc.frequency.setTargetAtTime(46 + rpm * 88, t, 0.09);
    this.putter.frequency.setTargetAtTime(18 + rpm * 42, t, 0.09);
    this.engineGain.gain.setTargetAtTime(s.engineOut ? 0 : 0.028 + s.throttle * 0.075, t, 0.12);
    const windAmt = Math.min(s.speed / 95, 1);
    this.windGain.gain.setTargetAtTime(windAmt * windAmt * 0.16, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(380 + windAmt * 900, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  noiseBurst(dur, gain = 0.2, freq = 300) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
  }

  event(type, data = {}) {
    if (!this.ctx) return;
    switch (type) {
      case 'ring':                       // bright two-note chime, higher for centre hits
        this.tone(880 + (data.centre || 0) * 440, 0.34, 'sine', 0.18);
        this.tone(1320 + (data.centre || 0) * 440, 0.42, 'sine', 0.14, 0.09);
        break;
      case 'ring-clip': this.noiseBurst(0.22, 0.24, 900); this.tone(190, 0.25, 'square', 0.08); break;
      case 'stall': this.tone(1040, 0.16, 'square', 0.07); this.tone(1040, 0.16, 'square', 0.07, 0.2); break;
      case 'takeoff': this.tone(523, 0.22, 'triangle', 0.12); this.tone(784, 0.3, 'triangle', 0.12, 0.13); break;
      case 'touchdown': this.noiseBurst(0.18, 0.16 + Math.min(data.sink || 0, 6) * 0.03, 260); break;
      case 'hurt': this.noiseBurst(0.14, 0.13, 520); break;
      case 'gear': this.tone(320, 0.12, 'triangle', 0.1); this.tone(240, 0.16, 'triangle', 0.1, 0.12); break;
      case 'flaps': this.tone(420, 0.1, 'triangle', 0.08); break;
      case 'engine-out': this.tone(300, 0.9, 'sawtooth', 0.1, 0, 70); break;
      case 'crash': this.noiseBurst(0.8, 0.4, 180); this.tone(90, 0.8, 'sine', 0.3, 0, 40); break;
      case 'ditched': this.noiseBurst(0.6, 0.26, 700); break;
      case 'landed':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.14, i * 0.13));
        break;
      case 'click': this.tone(660, 0.07, 'triangle', 0.09); break;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }
}
