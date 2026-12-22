// Everything you hear is synthesised here: an adaptive score, the town as an instrument, voices, and alerts.
const N2F = (n) => 440 * Math.pow(2, (n - 69) / 12);
// D dorian colour; the leitmotif is "the sun remembered": a rising fifth that falls a step short.
const SCALE = [50, 52, 53, 55, 57, 59, 60];
const note = (deg, oct = 0) => SCALE[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct);
const CHORDS = [[0, 2, 4], [3, 5, 7], [6, 8, 10], [4, 6, 8], [0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]];
const MOTIF = [0, 4, 3, null, 2, 4, 6, null];

export class Audio {
  constructor() { this.ctx = null; this.vol = { master: 0.8, music: 0.6, sfx: 0.8, amb: 0.7 }; this.voices = 0; this.last = new Map(); this.caption = null; this.step = 0; this.next = 0; this.state = {}; this.rr = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(c.destination);
    this.bus = {};
    this.master = c.createGain(); this.master.connect(comp);
    for (const k of ['music', 'sfx', 'amb']) { this.bus[k] = c.createGain(); this.bus[k].connect(this.master); }
    // a small stone-hollow reverb
    const len = c.sampleRate * 1.8, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg); vg.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.beds = { wind: this.bed('bandpass', 500, 0.6), night: this.bed('lowpass', 180, 1.2), fire: this.bed('highpass', 2500, 0.4), rain: this.bed('highpass', 4200, 0.2) };
    this.apply();
    this.next = c.currentTime + 0.1;
  }
  apply() { if (!this.ctx) return; this.master.gain.value = this.vol.master; this.bus.music.gain.value = this.vol.music * 0.55; this.bus.sfx.gain.value = this.vol.sfx; this.bus.amb.gain.value = this.vol.amb; }
  suspend() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }
  bed(type, freq, q) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.bus.amb); src.start();
    return { g: g.gain, f: f.frequency };
  }
  tone(freq, t, dur, o = {}) {
    const c = this.ctx;
    if (!c || this.voices > 40) return;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    const a = o.attack ?? 0.008, v = o.gain ?? 0.15;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    let out = g;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; }
    if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; out.connect(p); out = p; }
    osc.connect(g); out.connect(this.bus[o.bus || 'sfx']);
    if (o.verb) out.connect(this.verb);
    this.voices++; osc.onended = () => this.voices--;
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  noise(t, dur, o = {}) {
    const c = this.ctx;
    if (!c || this.voices > 40) return;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.freq || 1200, t); f.Q.value = o.q ?? 1.2;
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(o.gain ?? 0.2, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g);
    let out = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    out.connect(this.bus[o.bus || 'sfx']);
    this.voices++; src.onended = () => this.voices--;
    src.start(t, Math.random()); src.stop(t + dur + 0.02);
  }
  // ---------------------------------------------------------------- effects
  play(name, o = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, pan = o.pan || 0;
    if (this.last.get(name) > t - (o.gap ?? 0.045)) return;
    this.last.set(name, t);
    const v = 1 + (Math.random() - 0.5) * 0.12; // round robin pitch variation
    const T = (f, at, d, p) => this.tone(f * v, t + at, d, { pan, ...p });
    const Z = (at, d, p) => this.noise(t + at, d, { pan, ...p });
    const say = (s) => this.caption?.(s);
    switch (name) {
      case 'click': T(720, 0, 0.06, { gain: 0.08 }); T(1080, 0.01, 0.05, { gain: 0.05 }); break;
      case 'hover': T(1400, 0, 0.03, { gain: 0.02, type: 'sine' }); break;
      case 'deny': T(190, 0, 0.16, { type: 'square', gain: 0.07, lp: 900 }); T(150, 0.07, 0.18, { type: 'square', gain: 0.07, lp: 700 }); break;
      case 'place': Z(0, 0.12, { freq: 300, gain: 0.35, type: 'lowpass' }); T(160, 0, 0.14, { type: 'sine', gain: 0.25, to: 70 }); T(520, 0.05, 0.09, { gain: 0.06 }); break;
      case 'built': Z(0, 0.25, { freq: 240, gain: 0.4, type: 'lowpass' }); [62, 66, 69, 74].forEach((n, i) => T(N2F(n), 0.06 + i * 0.07, 0.45, { gain: 0.09, verb: true })); say('a building is finished'); break;
      case 'chop': Z(0, 0.07, { freq: 900, gain: 0.3 }); T(210, 0, 0.08, { type: 'sine', gain: 0.18, to: 110 }); break;
      case 'clink': T(1850, 0, 0.09, { gain: 0.06, type: 'sine' }); Z(0, 0.04, { freq: 3500, gain: 0.14 }); break;
      case 'rustle': Z(0, 0.11, { freq: 3200, to: 1800, gain: 0.14 }); break;
      case 'splash': Z(0, 0.18, { freq: 700, to: 2200, gain: 0.16 }); break;
      case 'store': T(330, 0, 0.07, { type: 'sine', gain: 0.08 }); Z(0, 0.05, { freq: 500, gain: 0.12 }); break;
      case 'dip': T(480, 0, 0.14, { type: 'sine', to: 240, gain: 0.14 }); T(560, 0.16, 0.2, { type: 'sine', to: 900, gain: 0.12 }); say('a new Wick is dipped'); break;
      case 'discover': [57, 62, 64, 69, 76].forEach((n, i) => T(N2F(n), i * 0.11, 1.1, { gain: 0.09, verb: true, type: 'sine' })); say('chimes of discovery'); break;
      case 'tech': [62, 69, 74, 78].forEach((n, i) => T(N2F(n), i * 0.09, 0.8, { gain: 0.1, verb: true })); T(N2F(38), 0, 1.2, { gain: 0.14, type: 'sine' }); say('a fanfare: something is learned'); break;
      case 'note': T(N2F(74), 0, 0.3, { gain: 0.07, verb: true }); break;
      case 'warn': T(N2F(69), 0, 0.35, { gain: 0.14, verb: true }); T(N2F(63), 0.22, 0.55, { gain: 0.14, verb: true }); say('two falling tones: a warning'); break;
      case 'crisis': for (let i = 0; i < 3; i++) { T(N2F(50), i * 0.28, 0.42, { type: 'sawtooth', gain: 0.13, lp: 1100, verb: true }); T(N2F(56), i * 0.28 + 0.12, 0.3, { type: 'sawtooth', gain: 0.09, lp: 1100 }); } say('low horns: crisis'); break;
      case 'forecast': [74, 73, 74].forEach((n, i) => T(N2F(n), i * 0.2, 0.3, { type: 'sine', gain: 0.1, verb: true })); say('a bell trembles: trouble is forecast'); break;
      case 'death': T(N2F(57), 0, 1.6, { type: 'sine', gain: 0.14, to: N2F(45), verb: true }); Z(0, 0.5, { freq: 1500, to: 200, gain: 0.1 }); say('a flame goes out'); break;
      case 'dusk': [50, 57, 53].forEach((n, i) => T(N2F(n + 12), i * 0.5, 1.8, { type: 'sine', gain: 0.1, verb: true })); say('the dusk bell'); break;
      case 'dawn': [62, 64, 69, 74].forEach((n, i) => T(N2F(n), i * 0.18, 0.9, { gain: 0.06, verb: true })); say('birdsong and a rising figure: dawn'); break;
      case 'ceremony': [62, 66, 69].forEach((n, i) => T(N2F(n + 12), i * 0.06, 0.7, { gain: 0.06, type: 'sine', verb: true })); break;
      case 'win': [50, 57, 62, 66, 69, 74, 78, 81].forEach((n, i) => T(N2F(n), i * 0.22, 3.5, { gain: 0.11, verb: true })); say('the sunrise theme'); break;
      case 'lose': [57, 53, 50, 45].forEach((n, i) => T(N2F(n), i * 0.5, 2.2, { type: 'sine', gain: 0.13, verb: true })); say('a slow descending bell'); break;
    }
  }
  // Wick chatter: little vowel blips, pitched per Wick. Never words, always a mood.
  voice(id, mood = 'ok') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.last.get('voice') > t - 0.12) return;
    this.last.set('voice', t);
    const base = 330 + ((id * 47) % 13) * 28 * (mood === 'sad' ? 0.6 : 1);
    const n = 2 + (id % 3) + (mood === 'again' ? 2 : 0);
    for (let i = 0; i < n; i++) {
      const f = base * (1 + ((id * 7 + i * 5 + this.rr++) % 7) * 0.07) * (mood === 'happy' ? 1 + i * 0.08 : mood === 'sad' ? 1 - i * 0.07 : 1);
      this.tone(f, t + i * 0.085, 0.085, { type: 'square', gain: 0.045, lp: 1300 + (id % 5) * 250, to: f * (i % 2 ? 0.85 : 1.15) });
      this.tone(f * 2, t + i * 0.085, 0.06, { type: 'sine', gain: 0.025 });
    }
  }
  // ---------------------------------------------------------------- score & soundscape
  update(state) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    this.state = state;
    const set = (p, v) => p.setTargetAtTime(v, c.currentTime, 0.8);
    const zoomOut = Math.min(1, (state.zoom - 8) / 40);
    set(this.beds.wind.g, 0.012 + zoomOut * 0.06 + (state.gale ? 0.2 : 0) + (state.winter ? 0.035 : 0));
    set(this.beds.wind.f, state.gale ? 750 : 420);
    set(this.beds.night.g, state.night ? 0.05 + state.tide * 0.02 : 0);
    set(this.beds.fire.g, state.nearFire * (1 - zoomOut) * 0.02);
    set(this.beds.rain.g, state.rain ? 0.018 : 0);
    if (Math.random() < 0.012 * state.nearFire) this.noise(c.currentTime, 0.02, { freq: 2600, gain: 0.08, bus: 'amb' });
    if (!state.night && !state.winter && Math.random() < 0.006) { const f = 2200 + Math.random() * 1500; for (let i = 0; i < 3; i++) this.tone(f, c.currentTime + i * 0.09, 0.06, { type: 'sine', gain: 0.02, to: f * 1.25, bus: 'amb', pan: Math.random() * 2 - 1 }); }
    if (state.night && !state.winter && Math.random() < 0.03) this.tone(4300, c.currentTime, 0.03, { type: 'sine', gain: 0.012, bus: 'amb', pan: Math.random() * 2 - 1 });
    // the town as an instrument: every working district keeps a beat; a stalled one leaves a hole
    while (this.next < c.currentTime + 0.25) { this.tick(this.next, this.step++); this.next += 60 / (state.crisis ? 96 : 78) / 2; }
    if (this.next < c.currentTime) this.next = c.currentTime;
  }
  tick(t, s) {
    const st = this.state, bar = Math.floor(s / 8), beat = s % 8, chord = CHORDS[bar % CHORDS.length];
    const scale = st.scale || 0; // 0..1 how big the town is
    const phrase = Math.floor(bar / 8) % 4;
    const M = (deg, at, dur, o) => this.tone(N2F(note(deg, o.oct || 0)), t + at, dur, { bus: 'music', verb: true, ...o });
    // stem 1: pad, always, sparse at first
    if (beat === 0 && bar % 2 === 0) for (const d of chord) M(d, 0, 6.2, { type: 'sine', gain: st.night ? 0.05 : 0.04, attack: 1.4, oct: 0 });
    if (st.title || st.won) { if (MOTIF[beat] !== null && bar % 2 === 0) M(MOTIF[beat], 0, 0.9, { gain: 0.07, oct: 1 }); }
    // stem 2: plucked melody, a developing motif that rests between phrases
    else if (phrase !== 3 && (bar % 2 === 0 || scale > 0.5)) {
      const m = MOTIF[(beat + (phrase === 1 ? 2 : 0)) % 8];
      if (m !== null && (s % 2 === 0 || scale > 0.35) && !(st.night && beat % 2)) M(m + (bar % 4 >= 2 ? chord[0] % 3 : 0), 0, 0.55, { gain: 0.05, oct: phrase === 2 ? 2 : 1, lp: 2600 });
    }
    // stem 3: bass, once there is a town
    if (scale > 0.18 && (beat === 0 || beat === 5)) M(chord[0], 0, 0.7, { oct: -1, gain: 0.11, type: 'triangle', lp: 500 });
    // stem 4: workshop percussion scales with how much is actually working
    const busy = st.busy || 0;
    if (busy > 0.12 && s % 4 === 2) this.noise(t, 0.04, { bus: 'music', freq: 4200, gain: 0.04 * busy });
    if (busy > 0.35 && s % 8 === 4) this.noise(t, 0.09, { bus: 'music', freq: 260, type: 'lowpass', gain: 0.16 * busy });
    // stem 5: the town's own instruments, one voice per active trade
    const trades = st.trades || {};
    if (trades.saw && s % 4 === 1) this.noise(t, 0.12, { bus: 'music', freq: 1500, to: 900, gain: 0.03 });
    if (trades.metal && s % 8 === 6) this.tone(N2F(note(chord[1], 2)), t, 0.18, { bus: 'music', type: 'square', gain: 0.018, lp: 3500 });
    if (trades.glow && s % 16 === 10) M(chord[2], 0, 1.6, { oct: 2, type: 'sine', gain: 0.03 });
    if (trades.food && s % 8 === 3) this.tone(N2F(note(chord[0], 1)), t, 0.09, { bus: 'music', type: 'sine', gain: 0.05, to: N2F(note(chord[0], 0)) });
    // tension: a beating low drone when things go wrong
    if (st.tension > 0.3 && beat === 0 && bar % 2 === 0) { this.tone(N2F(38), t, 6, { bus: 'music', type: 'sawtooth', gain: 0.035 * st.tension, lp: 240, attack: 2 }); this.tone(N2F(39), t, 6, { bus: 'music', type: 'sawtooth', gain: 0.025 * st.tension, lp: 220, attack: 2 }); }
    if (st.tension > 0.6 && s % 2 === 0) this.noise(t, 0.05, { bus: 'music', freq: 140, type: 'lowpass', gain: 0.12 });
    // triumph: the last rite adds the choir
    if (st.rite > 0 && beat === 0) for (const d of chord) M(d, 0, 3, { type: 'sawtooth', gain: 0.012 * st.rite, lp: 1400, attack: 0.8, oct: 1 });
  }
}
