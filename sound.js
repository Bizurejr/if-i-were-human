/**
 * Minimal generative spatial acoustic field tuned per gallery room.
 * Pure Web Audio synthesis (zero audio file assets).
 */
(function () {
  "use strict";

  const SCALE = [220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33];

  class AcousticSpace {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.droneFilter = null;
      this.oscs = [];
      this.enabled = false;
      this.room = 0;
    }

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;

      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      this.droneFilter = this.ctx.createBiquadFilter();
      this.droneFilter.type = "lowpass";
      this.droneFilter.frequency.value = 380;
      this.droneFilter.Q.value = 0.7;
      this.droneFilter.connect(this.master);

      // Slow harmonic drone: root, fifth, octave, and subtle detuned binaural shimmer
      const baseFreqs = [110.0, 164.81, 220.0, 220.42, 329.63];
      baseFreqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = f;

        const g = this.ctx.createGain();
        g.gain.value = idx === 0 ? 0.14 : idx < 3 ? 0.075 : 0.035;

        osc.connect(g);
        g.connect(this.droneFilter);
        osc.start();
        this.oscs.push({ osc, base: f });
      });
    }

    toggle() {
      if (!this.enabled) {
        this.init();
        if (!this.ctx) return false;
        if (this.ctx.state === "suspended") this.ctx.resume();
        this.enabled = true;
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(0.65, now, 0.75);
        this.setRoom(this.room);
        return true;
      } else {
        this.enabled = false;
        if (this.ctx && this.master) {
          const now = this.ctx.currentTime;
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setTargetAtTime(0.0001, now, 0.3);
        }
        return false;
      }
    }

    setRoom(roomIdx) {
      this.room = roomIdx;
      if (!this.enabled || !this.ctx || !this.droneFilter) return;
      const now = this.ctx.currentTime;
      // Each gallery chamber has its own harmonic resonance
      const ratios = [1.0, 1.122, 0.891, 1.059][roomIdx % 4];
      const cutoffs = [340, 520, 440, 620][roomIdx % 4];
      this.droneFilter.frequency.setTargetAtTime(cutoffs, now, 0.9);
      this.oscs.forEach((item) => {
        item.osc.frequency.setTargetAtTime(item.base * ratios, now, 1.2);
      });
    }

    modulate(intensity) {
      if (!this.enabled || !this.ctx || !this.droneFilter) return;
      const now = this.ctx.currentTime;
      const target = 240 + Math.max(0, Math.min(1, intensity)) * 680;
      this.droneFilter.frequency.setTargetAtTime(target, now, 0.25);
    }

    bell(index = 0) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = SCALE[Math.abs(index) % SCALE.length];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 3.4);
    }
  }

  window.AcousticSpace = new AcousticSpace();
})();
