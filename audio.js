/**
 * Gentle procedural Web Audio soundscape:
 * - Soft rain filtered pink noise
 * - Sparse felt-piano / warm Rhodes chords
 * - Delicate pentatonic chimes on interaction
 */
(function () {
  const PENTATONIC = [311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46, 783.99];
  const CHORDS = [
    [155.56, 233.08, 311.13, 392.0, 466.16], // Ebmaj9
    [130.81, 196.0, 233.08, 311.13, 392.0],  // Cm9
    [174.61, 261.63, 311.13, 392.0, 466.16], // Fm9
    [116.54, 233.08, 293.66, 349.23, 466.16] // Bb6/9
  ];

  class Soundscape {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.rainGain = null;
      this.holdGain = null;
      this.holdOscs = [];
      this.enabled = false;
      this.chordTimer = null;
      this.chordIdx = 0;
    }

    init() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      this.setupRain();
      this.setupHoldPad();
    }

    setupRain() {
      const sampleRate = this.ctx.sampleRate;
      const bufferSize = sampleRate * 4;
      const buffer = this.ctx.createBuffer(1, bufferSize, sampleRate);
      const out = buffer.getChannelData(0);

      // Paul Kellet pink noise filter
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 980;
      lowpass.Q.value = 0.6;

      const highpass = this.ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 180;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.22;

      noise.connect(lowpass);
      lowpass.connect(highpass);
      highpass.connect(this.rainGain);
      this.rainGain.connect(this.master);
      noise.start();
    }

    setupHoldPad() {
      this.holdGain = this.ctx.createGain();
      this.holdGain.gain.value = 0.0001;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 540;

      this.holdGain.connect(filter);
      filter.connect(this.master);

      const freqs = [155.56, 233.08, 311.13];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx === 0 ? "sine" : "triangle";
        osc.frequency.value = f;
        const g = this.ctx.createGain();
        g.gain.value = idx === 0 ? 0.28 : 0.14;
        osc.connect(g);
        g.connect(this.holdGain);
        osc.start();
        this.holdOscs.push(osc);
      });
    }

    playChord() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const chord = CHORDS[this.chordIdx % CHORDS.length];
      this.chordIdx += 1;

      chord.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = "sine";
        osc.frequency.value = freq;
        overtone.type = "triangle";
        overtone.frequency.value = freq * 2;

        const overtoneGain = this.ctx.createGain();
        overtoneGain.gain.value = 0.06;

        filter.type = "lowpass";
        filter.frequency.value = 880;

        const start = now + i * 0.14;
        noteGain.gain.setValueAtTime(0.0001, start);
        noteGain.gain.linearRampToValueAtTime(0.042, start + 0.55);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, start + 6.4);

        osc.connect(filter);
        overtone.connect(overtoneGain);
        overtoneGain.connect(filter);
        filter.connect(noteGain);
        noteGain.connect(this.master);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 6.6);
        overtone.stop(start + 6.6);
      });
    }

    enable() {
      this.init();
      if (!this.ctx) return false;
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      this.enabled = true;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.75, now, 0.55);

      this.playChord();
      clearInterval(this.chordTimer);
      this.chordTimer = setInterval(() => this.playChord(), 8400);
      return true;
    }

    disable() {
      this.enabled = false;
      clearInterval(this.chordTimer);
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(0.0001, now, 0.25);
      }
    }

    toggle() {
      if (this.enabled) {
        this.disable();
        return false;
      }
      return this.enable();
    }

    chime(index = 0) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = PENTATONIC[Math.abs(index) % PENTATONIC.length];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

      osc.connect(gain);
      gain.connect(this.master);

      osc.start(now);
      osc.stop(now + 2.5);
    }

    setHoldSwell(active) {
      if (!this.enabled || !this.ctx || !this.holdGain) return;
      const now = this.ctx.currentTime;
      this.holdGain.gain.cancelScheduledValues(now);
      this.holdGain.gain.setTargetAtTime(active ? 0.34 : 0.0001, now, active ? 0.9 : 0.45);
    }

    playPorchWarmth() {
      if (!this.enabled || !this.ctx) return;
      [311.13, 392.0, 466.16, 622.25].forEach((freq, i) => {
        const now = this.ctx.currentTime + i * 0.11;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.055, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(now);
        osc.stop(now + 3.6);
      });
    }
  }

  window.Soundscape = new Soundscape();
})();
