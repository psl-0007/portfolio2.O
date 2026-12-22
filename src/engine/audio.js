const CHAPTER_CUTOFFS = [480, 850, 1700, 520, 1300, 2400, 15000];
const STORAGE_KEY = 'ot-sound';

function readStoredSound() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeSound(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // ignore storage restriction
  }
}

function createImpulseBuffer(ctx, duration = 3.8, decay = 2.6) {
  const len = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
  }
  return buffer;
}

export class AudioEngine {
  constructor(button) {
    this.button = button;
    this.ctx = null;
    this.nodes = null;
    this.preferred = readStoredSound() !== 'off';
    this.active = false;
    this.cooldowns = {};
    this.lastHoverTarget = null;

    this.bindEvents();
    this.syncButton();
  }

  initGraph() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;

    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 20000;
    tone.Q.value = 0.3;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 24;
    comp.ratio.value = 3;
    comp.attack.value = 0.05;
    comp.release.value = 0.4;

    master.connect(tone).connect(comp).connect(ctx.destination);

    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseBuffer(ctx, 4.2, 2.6);

    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    convolver.connect(wet).connect(master);

    const dry = ctx.createGain();
    dry.gain.value = 0.7;
    dry.connect(master);

    const bus = ctx.createGain();
    bus.connect(dry);
    bus.connect(convolver);

    // 3-second pink/brownian noise buffer for atmospheric drone & sweep SFX
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < ch.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      ch[i] = (b0 + b1 + b2 + white * 0.02) * 0.9;
    }

    const noiseSrc = () => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      src.start(0, Math.random() * 2.5);
      return src;
    };

    const airF = ctx.createBiquadFilter();
    airF.type = 'lowpass';
    airF.frequency.value = 300;
    airF.Q.value = 0.9;
    const airG = ctx.createGain();
    airG.gain.value = 0.04;
    noiseSrc().connect(airF).connect(airG).connect(bus);

    const bedF = ctx.createBiquadFilter();
    bedF.type = 'bandpass';
    bedF.frequency.value = CHAPTER_CUTOFFS[0];
    bedF.Q.value = 0.85;
    const bedG = ctx.createGain();
    bedG.gain.value = 0.08;
    noiseSrc().connect(bedF).connect(bedG).connect(bus);

    // Warm 41.2 Hz sub-bass drone + harmonic fifth
    const subG = ctx.createGain();
    subG.gain.value = 0.028;
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 41.2;
    subOsc.connect(subG).connect(bus);
    subOsc.start();

    this.nodes = { master, bus, noiseSrc, airF, airG, bedF, bedG, subG };
  }

  env(gainNode, startTime, attack, peak, decay) {
    gainNode.gain.setValueAtTime(1e-4, startTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak), startTime + attack);
    gainNode.gain.exponentialRampToValueAtTime(1e-4, startTime + attack + decay);
  }

  tone(freq, { type = 'sine', a = 0.005, d = 0.25, peak = 0.08, to = null, at = 0 } = {}) {
    if (!this.ctx || !this.nodes) return;
    const t = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + a + d);
    const g = this.ctx.createGain();
    this.env(g, t, a, peak, d);
    osc.connect(g).connect(this.nodes.bus);
    osc.start(t);
    osc.stop(t + a + d + 0.05);
  }

  whoosh({ from = 300, to = 2400, back = 400, a = 0.35, d = 0.9, peak = 0.2, q = 1.4 } = {}) {
    if (!this.ctx || !this.nodes) return;
    const t = this.ctx.currentTime;
    const src = this.nodes.noiseSrc();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + a);
    filter.frequency.exponentialRampToValueAtTime(back, t + a + d);
    const g = this.ctx.createGain();
    this.env(g, t, a, peak, d);
    src.connect(filter).connect(g).connect(this.nodes.bus);
    src.stop(t + a + d + 0.1);
  }

  sfx(name, arg = 0) {
    if (!this.ctx || !this.active) return;
    const now = performance.now();
    if (now - (this.cooldowns[name] || 0) < 60) return;
    this.cooldowns[name] = now;

    switch (name) {
      case 'hover':
        this.tone(2100, { d: 0.05, peak: 0.012 });
        break;
      case 'click':
        this.tone(900, { d: 0.08, peak: 0.03, to: 600 });
        break;
      case 'title':
        this.tone(523.3, { a: 0.02, d: 1.1, peak: 0.025 });
        this.tone(784, { a: 0.02, d: 1.3, peak: 0.018, at: 0.09 });
        break;
      case 'tag': {
        const notes = [880, 988, 1175, 1319, 1568];
        const f = notes[arg % notes.length];
        this.tone(f, { d: 0.35, peak: 0.045 });
        this.tone(f * 2, { d: 0.12, peak: 0.015 });
        break;
      }
      case 'card':
        this.tone(1320, { type: 'triangle', d: 0.09, peak: 0.03 });
        break;
      case 'open':
        this.tone(420, { d: 0.35, peak: 0.06, to: 840 });
        this.whoosh({ from: 500, to: 3000, back: 900, a: 0.12, d: 0.35, peak: 0.07 });
        break;
      case 'close':
        this.tone(760, { d: 0.3, peak: 0.05, to: 380 });
        this.whoosh({ from: 2600, to: 700, back: 300, a: 0.08, d: 0.3, peak: 0.05 });
        break;
      default:
        break;
    }
  }

  start() {
    if (!this.preferred) return;
    if (!this.ctx) this.initGraph();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.active = true;
    this.nodes.master.gain.setTargetAtTime(0.85, this.ctx.currentTime, 1.4);
    this.syncButton();
  }

  stop() {
    if (this.ctx && this.nodes) {
      this.nodes.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    }
    this.active = false;
    this.syncButton();
  }

  enter(enableSound) {
    this.preferred = enableSound;
    storeSound(enableSound ? 'on' : 'off');
    if (enableSound) this.start();
    else this.syncButton();
  }

  toggle() {
    this.preferred = !this.preferred || !this.active;
    storeSound(this.preferred ? 'on' : 'off');
    if (this.preferred) this.start();
    else this.stop();
  }

  syncButton() {
    if (!this.button) return;
    const on = this.active && this.preferred;
    this.button.setAttribute('aria-pressed', String(on));
    this.button.classList.toggle('on', on);
    const label = this.button.querySelector('span');
    if (label) label.textContent = on ? 'on' : 'off';
  }

  bindEvents() {
    window.addEventListener('sfx', (e) => {
      const detail = e.detail;
      if (typeof detail === 'string') this.sfx(detail);
      else if (detail?.name) this.sfx(detail.name, detail.arg);
    });

    window.addEventListener('pointerover', (e) => {
      const el = e.target.closest?.('a, button, .wl, .wm-thumb');
      if (el && el !== this.lastHoverTarget) this.sfx('hover');
      this.lastHoverTarget = el;
    });

    window.addEventListener(
      'click',
      (e) => {
        if (e.target.closest?.('a, button')) this.sfx('click');
      },
      true
    );

    if (this.button) {
      this.button.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggle();
      });
    }

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (this.active) this.ctx.resume();
    });
  }

  update({ scrollV = 0, sceneF = 0, speed = 0, footer = 0, modal = false }) {
    if (!this.ctx || !this.active || !this.nodes) return;
    const now = this.ctx.currentTime;
    const maxIdx = CHAPTER_CUTOFFS.length - 1;
    const i0 = Math.floor(Math.max(0, Math.min(maxIdx, sceneF)));
    const i1 = Math.min(maxIdx, i0 + 1);
    const frac = Math.max(0, Math.min(1, sceneF - i0));

    let cutoff = Math.exp(
      Math.log(CHAPTER_CUTOFFS[i0]) * (1 - frac) + Math.log(CHAPTER_CUTOFFS[i1]) * frac
    );
    const duck = modal ? 0.3 : 1;
    if (modal) cutoff = Math.min(cutoff, 420);
    cutoff = Math.min(cutoff, 20000 - footer * 19000);

    const vel = Math.min(1, scrollV * 1.6);
    this.nodes.bedF.frequency.setTargetAtTime(Math.max(120, Math.min(18000, cutoff)), now, 0.2);
    this.nodes.bedG.gain.setTargetAtTime((0.06 + vel * 0.08) * duck * (1 - footer * 0.35), now, 0.25);

    const rush = Math.min(1, speed / 55);
    this.nodes.airG.gain.setTargetAtTime((0.03 + rush * 0.09) * duck, now, 0.3);
    this.nodes.airF.frequency.setTargetAtTime(240 + rush * 900, now, 0.3);
    this.nodes.subG.gain.setTargetAtTime(0.025 * duck * (1 - footer * 0.5), now, 0.5);
  }
}
