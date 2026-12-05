// ─── sfx.js ────────────────────────────────────────────────────────
// Zero-dependency procedural Web Audio API sound effects (Safari-safe).

export class MagicSFX {
  #ctx = null;
  #master = null;
  #muted = false;

  unlock() {
    try {
      if (!this.#ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.#ctx = new Ctx();
        this.#master = this.#ctx.createGain();
        this.#master.gain.value = this.#muted ? 0 : 0.18;
        this.#master.connect(this.#ctx.destination);
      }
      if (this.#ctx.state === "suspended") {
        this.#ctx.resume().catch(() => {});
      }
    } catch {
      this.#ctx = null;
      this.#master = null;
    }
  }

  setMuted(muted) {
    this.#muted = Boolean(muted);
    if (this.#master && this.#ctx) {
      this.#master.gain.setTargetAtTime(this.#muted ? 0 : 0.18, this.#ctx.currentTime, 0.03);
    }
  }

  get muted() {
    return this.#muted;
  }

  #ready() {
    return Boolean(this.#ctx && this.#master && !this.#muted);
  }

  typeTick() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {}
  }

  boltSnap() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.32, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch {}
  }

  metalClank(intensity = 1) {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const vol = Math.min(0.32, 0.07 + intensity * 0.22);
      const filter = this.#ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(380 + Math.random() * 120, now);
      filter.Q.value = 2.6;

      const gain = this.#ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

      filter.connect(gain);
      gain.connect(this.#master);

      for (const freq of [145, 286, 431]) {
        const osc = this.#ctx.createOscillator();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.19);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + 0.22);
      }
    } catch {}
  }

  dashWhoosh() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.17);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {}
  }

  powerDown() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.48);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.28, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.52);
    } catch {}
  }

  powerUp() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(85, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.34);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.28, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.44);
    } catch {}
  }

  alertBuzz() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      for (let i = 0; i < 2; i++) {
        const start = now + i * 0.11;
        const osc = this.#ctx.createOscillator();
        const gain = this.#ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(210 - i * 35, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.22, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
        osc.connect(gain);
        gain.connect(this.#master);
        osc.start(start);
        osc.stop(start + 0.1);
      }
    } catch {}
  }

  escapeSqueak() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.13);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.24, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {}
  }

  sliderRoll() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.38);
    } catch {}
  }

  gravityOff() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const filter = this.#ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(90, now + 0.75);

      const gain = this.#ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.32, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);

      filter.connect(gain);
      gain.connect(this.#master);

      for (const f of [196, 293.66]) {
        const osc = this.#ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.35, now + 0.78);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + 0.82);
      }
    } catch {}
  }

  progressPop() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      for (const [offset, freq] of [[0, 392], [0.07, 587.33]]) {
        const osc = this.#ctx.createOscillator();
        const gain = this.#ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.24, now + offset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
        osc.connect(gain);
        gain.connect(this.#master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.2);
      }
    } catch {}
  }

  keyInsert() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      for (const [offset, freq] of [[0, 440], [0.09, 659.25], [0.18, 880]]) {
        const osc = this.#ctx.createOscillator();
        const gain = this.#ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.24, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
        osc.connect(gain);
        gain.connect(this.#master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.24);
      }
    } catch {}
  }

  finaleChord() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const filter = this.#ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(1900, now + 1.0);
      filter.frequency.exponentialRampToValueAtTime(420, now + 3.6);

      const gain = this.#ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.32, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);

      filter.connect(gain);
      gain.connect(this.#master);

      for (const f of [110, 130.81, 164.81, 220, 329.63]) {
        const osc = this.#ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + 3.9);
      }
    } catch {}
  }

  portalSpawn(nodeCount = 1) {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const root = 220 * Math.pow(1.06, Math.min(8, Math.max(0, nodeCount - 1)));
      for (const [offset, mult] of [[0, 1], [0.07, 1.5], [0.15, 2]]) {
        const osc = this.#ctx.createOscillator();
        const gain = this.#ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(root * mult, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.34);
        osc.connect(gain);
        gain.connect(this.#master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.36);
      }
    } catch {}
  }

  portalMorph() {
    if (!this.#ready()) return;
    try {
      const now = this.#ctx.currentTime;
      const osc = this.#ctx.createOscillator();
      const gain = this.#ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.#master);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {}
  }
}

export default MagicSFX;