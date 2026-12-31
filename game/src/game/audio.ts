import { rng } from './util';

export const STATIONS = ['خاموش', 'رادیو نیمروز', 'موج شب', 'کویر آرام'];

export interface CarAudio { v: number; max: number; thr: number; boat: boolean; ev?: boolean; bike?: boolean; truck?: boolean }

/** All sounds are synthesised live; radio stations 1–3 are generative. File tracks registered via setTracks()
 *  (the music dropped into src/assets/radio) appear as an extra station at the end. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode; private music!: GainNode; private noiseBuf!: AudioBuffer;
  private eng?: { o: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode };
  private whine?: { o: OscillatorNode; g: GainNode };
  private sir?: { o: OscillatorNode; g: GainNode }; private skid?: GainNode; private sea?: GainNode; private rainG?: GainNode; private windG?: GainNode;
  station = 1; muted = false; private next = 0; private step = 0; private bar = 0; private timer = 0; private inCar = false;
  private phrase: number[] = []; private rand = rng(Date.now() & 0xffff);
  // file-based radio: music uploaded by the player
  private pending: string[] = []; private tracks: { el: HTMLAudioElement; g: GainNode }[] = []; private trackIdx = 0; private fileStation = -1;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor(); comp.connect(c.destination);
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.7; this.out.connect(comp);
    this.music = c.createGain(); this.music.gain.value = 0; this.music.connect(this.out);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0;
    // a soft drive stage gives the engine its growl
    const drive = c.createWaveShaper(); const curve = new Float32Array(257);
    for (let i = 0; i <= 256; i++) { const x = (i / 128) - 1; curve[i] = Math.tanh(2.6 * x); }
    drive.curve = curve; drive.oversample = '2x';
    o.connect(f); o2.connect(f); f.connect(drive); drive.connect(g); g.connect(this.out); o.start(); o2.start();
    this.eng = { o, o2, f, g };
    const w = c.createOscillator(), wg = c.createGain(); w.type = 'sine'; wg.gain.value = 0; w.connect(wg); wg.connect(this.out); w.start(); this.whine = { o: w, g: wg };
    const s = c.createOscillator(), sg = c.createGain(); s.type = 'triangle'; sg.gain.value = 0; s.connect(sg); sg.connect(this.out); s.start(); this.sir = { o: s, g: sg };
    this.skid = this.loop(1900, 6); this.sea = this.loop(420, 0.5); this.rainG = this.loop(2600, 0.7); this.windG = this.loop(240, 0.9);
    this.timer = window.setInterval(() => this.schedule(), 90);
    if (this.pending.length) this.buildTracks();
  }
  private loop(freq: number, q: number) {
    const c = this.ctx!, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noiseBuf; n.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; n.connect(f); f.connect(g); g.connect(this.out); n.start(); return g;
  }
  weather(rain: number, snow: number, wind: number) { if (!this.ctx) return; const t = this.ctx.currentTime; this.rainG?.gain.setTargetAtTime(rain * 0.15 + snow * 0.02, t, 0.5); this.windG?.gain.setTargetAtTime((rain * 0.5 + snow * 0.35) * (0.35 + Math.abs(wind) * 0.5) * 0.16, t, 0.7); }
  thunder() { this.burst(2.4, 240, 0.55); this.burst(0.9, 1100, 0.22); this.tone(46, 2, 0.35, 'sine', 0, 24); }
  /** Stop absolutely everything: tracks, oscillators, ambient loops, then close the context. */
  shutdown() {
    clearInterval(this.timer); this.timer = 0;
    for (const tr of this.tracks) { try { tr.el.pause(); tr.el.src = ''; } catch { /* already gone */ } }
    this.tracks = []; this.fileStation = -1;
    if (this.ctx) {
      try { this.ctx.currentTime; } catch { /* closed */ }
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
  dispose() { this.shutdown(); }
  pause(p: boolean) { if (p) for (const t of this.tracks) t.el.pause(); if (this.ctx) void (p ? this.ctx.suspend() : this.ctx.resume()); }
  mute(m: boolean) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.05); }

  /** Register uploaded music files (urls) as the trailing station. Call any time; applied on start(). */
  setTracks(urls: string[]) {
    this.pending = urls;
    if (this.ctx && this.pending.length && this.fileStation < 0) this.buildTracks();
  }
  private buildTracks() {
    const c = this.ctx;
    if (!c || !this.pending.length || this.fileStation >= 0) return;
    this.pending.forEach((url, i) => {
      const el = new Audio(); el.src = url; el.preload = 'auto'; el.loop = false;
      const g = c.createGain(); g.gain.value = 0.55;
      try { c.createMediaElementSource(el).connect(g); g.connect(this.out); } catch { /* element already bound */ }
      el.addEventListener('ended', () => {
        if (this.tracks.length < 2) return;
        this.trackIdx = (this.trackIdx + 1 + Math.floor(this.rand() * 2)) % this.tracks.length;
        const nx = this.tracks[this.trackIdx].el;
        nx.currentTime = 0; if (this.inCar && this.station === this.fileStation) void nx.play().catch(() => {});
      });
      this.tracks.push({ el, g });
      if (i === 0) el.load();
    });
    this.fileStation = STATIONS.length;
    STATIONS.push('رادیو کاست');
  }

  frame(car: CarAudio | null, slip: number, siren: number, sea: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p: AudioParam, v: number, k = 0.06) => p.setTargetAtTime(v, t, k);
    if (car) {
      const r = Math.abs(car.v) / car.max, gear = (r * 4) % 1;
      if (car.ev) { // silent drivetrain: faint inverter hum plus a rising motor whine
        set(this.eng!.o.frequency, 38 + r * 30); set(this.eng!.o2.frequency, 19 + r * 15);
        set(this.eng!.f.frequency, 120 + r * 240 + Math.abs(car.thr) * 160); set(this.eng!.g.gain, 0.02 + Math.abs(car.thr) * 0.02);
        set(this.whine!.o.frequency, 160 + r * 1250); set(this.whine!.g.gain, 0.014 + r * 0.02 + Math.abs(car.thr) * 0.02);
      } else {
        set(this.whine!.g.gain, 0);
        const kindF = car.truck ? 0.62 : car.bike ? 1.9 : 1;
        const f = (42 + (r > 0.98 ? 1 : gear) * 55 + r * 45) * (car.boat ? 0.75 : kindF);
        set(this.eng!.o.frequency, f); set(this.eng!.o2.frequency, f * 0.5); set(this.eng!.f.frequency, 240 + r * 900 + Math.abs(car.thr) * 300); set(this.eng!.g.gain, 0.05 + Math.abs(car.thr) * 0.05);
      }
    } else set(this.eng!.g.gain, 0), set(this.whine!.g.gain, 0);
    set(this.skid!.gain, Math.min(0.2, slip * 0.025)); set(this.sea!.gain, sea * 0.09 * (0.7 + Math.sin(t * 0.7) * 0.3));
    set(this.sir!.g.gain, siren * 0.07); set(this.sir!.o.frequency, 720 + Math.sin(t * 5.2) * 260, 0.02);
    this.inCar = !!car;
    const file = this.station === this.fileStation;
    if (file && car) { const el = this.tracks[this.trackIdx]?.el; if (el && el.paused) void el.play().catch(() => {}); }
    else for (const tr of this.tracks) if (!tr.el.paused) tr.el.pause();
    set(this.music.gain, car && this.station && !file ? 0.3 : 0, 0.2);
  }
  private burst(dur: number, freq: number, vol: number, type: BiquadFilterType = 'lowpass', at = 0, dest: AudioNode = this.out) {
    if (!this.ctx) return;
    const c = this.ctx, t = at || c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); if (type === 'lowpass') f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.15), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random() * 0.5, dur);
  }
  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'triangle', at = 0, to = 0, dest: AudioNode = this.out) {
    if (!this.ctx) return;
    const c = this.ctx, t = at || c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }
  shot(w: string, vol = 1) { this.burst(w === 'shotgun' ? 0.35 : 0.16, w === 'smg' ? 3200 : 2400, 0.4 * vol); this.tone(160, 0.1, 0.25 * vol, 'square', 0, 50); }
  boom() { this.burst(1.3, 900, 0.9); this.tone(90, 0.8, 0.6, 'sine', 0, 28); }
  crash(v: number) { this.burst(0.25, 1700, Math.min(0.5, v * 0.03)); this.tone(110, 0.12, Math.min(0.3, v * 0.02), 'square', 0, 50); }
  punch() { this.burst(0.09, 700, 0.35); }
  horn() { this.tone(392, 0.4, 0.13, 'sawtooth'); this.tone(494, 0.4, 0.13, 'sawtooth'); }
  coin() { this.tone(880, 0.09, 0.13); const t = this.ctx?.currentTime ?? 0; this.tone(1320, 0.18, 0.13, 'triangle', t + 0.07); }
  click() { this.tone(620, 0.05, 0.1); }
  tick() { this.tone(1100, 0.05, 0.08, 'square'); }
  win() { const t = this.ctx?.currentTime ?? 0; [0, 3, 7, 10, 12, 15].forEach((n, i) => this.tone(293.7 * 2 ** (n / 12), 0.5, 0.16, 'triangle', t + 0.01 + i * 0.11)); }
  fail() { const t = this.ctx?.currentTime ?? 0; [7, 5, 1, 0].forEach((n, i) => this.tone(220 * 2 ** (n / 12), 0.6, 0.16, 'triangle', t + 0.01 + i * 0.2)); }

  // Three generated stations. Melodies are random walks over a scale, so every phrase is new.
  private schedule() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    if (!this.inCar || !this.station || this.station === this.fileStation) { this.next = c.currentTime + 0.1; return; }
    const st = this.station, bpm = st === 1 ? 126 : st === 2 ? 98 : 70, len = st === 1 ? 12 : 16, dt = st === 1 ? 60 / bpm / 3 : 60 / bpm / 4;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.3) {
      const s = this.step % len, t = this.next, M = this.music, r = this.rand;
      const scale = st === 1 ? [0, 1.5, 3, 5, 7, 8, 10, 12] : st === 2 ? [0, 2, 3, 7, 9, 12, 14, 15] : [0, 1, 4, 5, 7, 8, 11, 12];
      const root = st === 1 ? 293.7 : st === 2 ? 220 : 196, hz = (i: number) => root * 2 ** (scale[i] / 12);
      if (s === 0 && this.bar % 2 === 0) { let p = Math.floor(r() * 5); this.phrase = Array.from({ length: len }, () => { p = Math.max(0, Math.min(7, p + Math.floor(r() * 5) - 2)); return r() < (st === 3 ? 0.35 : 0.62) ? p : -1; }); this.phrase[0] = 0; }
      const n = this.phrase[s] ?? -1, chord = [0, 5, 3, 7][this.bar % 4];
      if (st === 1) {
        if (s === 0 || s === 6) this.tone(120, 0.16, 0.7, 'sine', t, 48, M);
        if ([3, 5, 9, 10, 11].includes(s)) this.burst(0.05, 2600 + r() * 900, 0.35, 'bandpass', t, M);
        this.burst(0.025, 7000, s % 3 === 0 ? 0.16 : 0.07, 'highpass', t, M);
        if (s % 3 === 0) this.tone(root / 4 * 2 ** ([0, 0, 5, 3][this.bar % 4] / 12), dt * 2, 0.4, 'triangle', t, 0, M);
        if (n >= 0) this.tone(hz(n) * 2, dt * 1.5, 0.15, 'sawtooth', t, 0, M);
      } else if (st === 2) {
        if (s % 8 === 0) this.tone(105, 0.18, 0.7, 'sine', t, 42, M); if (s % 8 === 4) this.burst(0.16, 1900, 0.3, 'bandpass', t, M); if (s % 2 === 0) this.burst(0.03, 8000, 0.09, 'highpass', t, M);
        if (s % 4 === 2 || s === 0) this.tone(root / 4 * 2 ** (chord / 12), dt * 2.4, 0.34, 'square', t, 0, M);
        if (s === 0) for (const k of [0, 3, 7]) this.tone(root * 2 ** ((chord + k) / 12), dt * 15, 0.07, 'sawtooth', t, 0, M);
        if (n >= 0 && s % 2 === 0) this.tone(hz(n) * 2, dt * 4, 0.12, 'triangle', t, 0, M);
      } else {
        if (s === 0) { this.tone(root / 2, dt * 17, 0.24, 'triangle', t, 0, M); this.tone(root * 0.75, dt * 17, 0.12, 'triangle', t, 0, M); }
        if (s === 0 || s === 10) this.tone(85, 0.4, 0.4, 'sine', t, 50, M);
        if (n >= 0) { this.tone(hz(n), dt * 4, 0.24, 'triangle', t, 0, M); if (r() > 0.6) this.tone(hz(Math.min(7, n + 1)), 0.1, 0.12, 'triangle', t + dt * 0.5, 0, M); }
      }
      this.next += dt; this.step++;
      if (this.step % len === 0) this.bar++;
    }
  }
}
