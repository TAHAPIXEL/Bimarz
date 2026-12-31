export interface CarAudio { v: number; max: number; thr: number; boat: boolean; ev?: boolean; bike?: boolean; truck?: boolean }

/** All SFX are synthesised live. The radio has exactly the player's uploaded tracks:
 *  one network (station) per track, each network advancing to the next track when one ends. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode; private noiseBuf!: AudioBuffer;
  private eng?: { o: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode };
  private whine?: { o: OscillatorNode; g: GainNode };
  private sir?: { o: OscillatorNode; g: GainNode }; private skid?: GainNode; private sea?: GainNode; private rainG?: GainNode; private windG?: GainNode;
  station = 0; muted = false; private timer = 0; private inCar = false;
  // uploaded music: every track is one network; pos[s] is the track network s plays next
  private pending: string[] = []; private pendingNames: string[] = [];
  private tracks: { el: HTMLAudioElement; g: GainNode }[] = []; private pos: number[] = [];
  private names: string[] = []; private lastIdx = -1;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor(); comp.connect(c.destination);
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.7; this.out.connect(comp);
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
    this.tracks = []; this.pos = [];
    if (this.ctx) {
      try { this.ctx.currentTime; } catch { /* closed */ }
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
  dispose() { this.shutdown(); }
  pause(p: boolean) { if (p) for (const t of this.tracks) t.el.pause(); if (this.ctx) void (p ? this.ctx.suspend() : this.ctx.resume()); }
  mute(m: boolean) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.05); }

  /** Register the uploaded tracks: one network per track, in upload order. Call any time; applied on start(). */
  setTracks(urls: string[], names: string[]) {
    this.pending = urls; this.pendingNames = names;
    if (this.ctx && this.pending.length && !this.tracks.length) this.buildTracks();
  }
  private buildTracks() {
    const c = this.ctx;
    if (!c || !this.pending.length || this.tracks.length) return;
    this.names = this.pendingNames.slice();
    this.pos = this.pending.map((_, i) => i); // network i starts with track i — four distinct networks
    this.pending.forEach((url) => {
      const el = new Audio(); el.src = url; el.preload = 'auto'; el.loop = false;
      const g = c.createGain(); g.gain.value = 0.55;
      // exaggerated comedy bass: warm low-shelf plus a fat sub kick around 55 Hz
      const bass = c.createBiquadFilter(); bass.type = 'lowshelf'; bass.frequency.value = 110; bass.gain.value = 15;
      const sub = c.createBiquadFilter(); sub.type = 'peaking'; sub.frequency.value = 55; sub.Q.value = 0.9; sub.gain.value = 9;
      try { c.createMediaElementSource(el).connect(g); g.connect(bass); bass.connect(sub); sub.connect(this.out); } catch { /* element already bound */ }
      el.addEventListener('ended', () => {
        // the same network keeps playing: when a track ends, the next one starts, in order
        const s = this.station, cur = this.tracks[this.pos[s]];
        if (cur && cur.el === el) { this.lastIdx = this.pos[s]; this.pos[s] = (this.pos[s] + 1) % this.tracks.length; if (this.inCar) this.playFromStart(); }
      });
      this.tracks.push({ el, g });
    });
  }
  /** Name of the network the radio is tuned to (for the HUD). */
  stationName() { return this.station >= this.tracks.length ? 'رادیو خاموش' : this.names[this.station] ?? ''; }
  /** Track count == network count (0 until the uploads are registered). */
  get stationCount() { return this.tracks.length; }
  /** Keep playing the current track of the tuned network exactly where it left off (car re-entry). */
  private playCurrent() {
    const el = this.tracks[this.pos[this.station]]?.el;
    if (!el) return;
    void el.play().catch(() => {}); this.lastIdx = this.pos[this.station];
  }
  /** Start the tuned network's current track from the beginning (track end / manual tuning). */
  private playFromStart() {
    const el = this.tracks[this.pos[this.station]]?.el;
    if (!el) return;
    el.currentTime = 0; void el.play().catch(() => {}); this.lastIdx = this.pos[this.station];
  }
  /** Tune to the next network (or OFF); never the track the player just heard. */
  nextStation() {
    if (this.tracks.length < 2) return;
    for (const tr of this.tracks) tr.el.pause();
    const prev = this.station;
    this.station = (this.station + 1) % (this.tracks.length + 1); // last slot = OFF
    if (this.station < this.tracks.length) {
      while (this.pos[this.station] === this.lastIdx) this.pos[this.station] = (this.pos[this.station] + 1) % this.tracks.length;
      if (this.inCar) this.playCurrent();
    }
    if (this.station >= this.tracks.length || prev >= this.tracks.length) this.lastIdx = -1;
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
    // radio: only inside a car; the tuned network plays its current track where it left off; OFF pauses everything
    const off = this.station >= this.tracks.length;
    const el = off ? null : this.tracks[this.pos[this.station]]?.el;
    if (car && el && el.paused) this.playCurrent();
    else if ((!car || off)) for (const tr of this.tracks) if (!tr.el.paused) tr.el.pause();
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
}
