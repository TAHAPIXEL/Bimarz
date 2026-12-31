import * as THREE from 'three';
import { damp, rand } from './util';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow';
export type WeatherMode = 'auto' | WeatherKind;
export const WEATHER_NAME: Record<WeatherKind, string> = { clear: 'آفتابی', cloudy: 'ابری', rain: 'بارانی', storm: 'طوفان رعدوبرق', snow: 'برفی' };
export const SEASONS = ['بهار', 'تابستان', 'پاییز', 'زمستان'] as const;

/** Classic Gregorian season index (0 spring … 3 winter) from a day of year. */
export function seasonOfDoy(doy: number): number {
  const d = ((doy % 365) + 365) % 365;
  if (d < 79 || d >= 355) return 3; if (d < 171) return 0; if (d < 265) return 1; return 2;
}

const RAIN_VERT = /* glsl */`
attribute vec3 aBase; attribute float aTip; attribute float aSpd;
uniform vec3 uCam; uniform float uTime; uniform float uInt; uniform vec2 uWind;
varying float vA; varying float vFade;
void main(){
  vec3 box = vec3(56.0, 34.0, 56.0);
  vec3 vel = vec3(uWind.x * 7.5 * aSpd, -34.0 * aSpd, uWind.y * 7.5 * aSpd);   // real fall velocity, wind-tilted
  vec3 c = uCam + vec3(0.0, 9.0, 0.0);
  vec3 base = aBase;
  base.x += uWind.x * uTime * 2.4; base.z += uWind.y * uTime * 2.4; base.y -= uTime * 34.0 * aSpd;
  vec3 p = mod(base - c + box * 0.5, box) - box * 0.5 + c;
  vec3 head = p - vel * (0.001 + aTip * 0.016);                                // streak along the true velocity
  p = mix(head, p, aTip * 0.15 + 0.85);
  vA = mix(0.85, 0.25, aTip) * step(0.001, uInt);
  vFade = smoothstep(-14.0, -2.0, p.y - c.y) * smoothstep(30.0, 16.0, p.y - c.y); // fade before ground / top pop
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RAIN_FRAG = /* glsl */`
uniform float uInt; varying float vA; varying float vFade;
void main(){
  gl_FragColor = vec4(vec3(0.72, 0.83, 0.98), 0.5 * uInt * vA * vFade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SNOW_VERT = /* glsl */`
attribute vec3 aBase; attribute float aSpd, aSize;
uniform vec3 uCam; uniform float uTime; uniform float uInt; uniform vec2 uWind; uniform float uPx;
varying float vA;
void main(){
  vec3 box = vec3(46.0, 26.0, 46.0);
  vec3 p = aBase;
  p.x += uWind.x * uTime * 1.1; p.z += uWind.y * uTime * 1.1; p.y -= uTime * 2.6 * aSpd;
  p.x += sin(uTime * 0.9 + aBase.y * 1.7) * 0.7; p.z += cos(uTime * 0.7 + aBase.x * 1.3) * 0.7;
  vec3 c = uCam + vec3(0.0, 6.0, 0.0);
  p = mod(p - c + box * 0.5, box) - box * 0.5 + c;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uPx / max(0.4, -mv.z), 1.0, 18.0);
  vA = step(0.001, uInt);
}`;
const SNOW_FRAG = /* glsl */`
uniform float uInt; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), smoothstep(0.5, 0.12, d) * 0.85 * uInt * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Rain, snow, cloud cover, lightning and the wetness / snow-cover state of the ground. */
export class Weather {
  kind: WeatherKind = 'clear'; auto = true;
  cloud = 0.18; wet = 0; snowCover = 0; rain = 0; snow = 0; flash = 0; wind = new THREE.Vector2(0.7, 0.25);
  thunder: () => void = () => {};
  private timer = 70; private phase: 'calm' | 'event' = 'calm'; private flashT = 6; private windT = 0;
  private rainU: Record<string, THREE.IUniform>; private snowU: Record<string, THREE.IUniform>;
  private rainMesh: THREE.LineSegments; private snowMesh: THREE.Points;
  private cloudT = 0.18; private rainT = 0; private snowT = 0;
  private wasSnow = false; private wasRain = false;

  constructor(scene: THREE.Scene, quality: number) {
    const nR = [900, 1500, 2300, 3200][quality], nS = [500, 800, 1200, 1800][quality];
    const rb = new Float32Array(nR * 6), rTip = new Float32Array(nR * 2), rSpd = new Float32Array(nR * 2);
    for (let i = 0; i < nR; i++) {
      const b = [rand(-23, 23), rand(0, 30), rand(-23, 23)], s = rand(0.75, 1.35);
      for (let k = 0; k < 2; k++) { rb.set(b, i * 6 + k * 3); rTip[i * 2 + k] = k; rSpd[i * 2 + k] = s; }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nR * 6), 3)); rg.setAttribute('aBase', new THREE.BufferAttribute(rb, 3));
    rg.setAttribute('aTip', new THREE.BufferAttribute(rTip, 1)); rg.setAttribute('aSpd', new THREE.BufferAttribute(rSpd, 1));
    this.rainU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uInt: { value: 0 }, uWind: { value: this.wind } };
    this.rainMesh = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ uniforms: this.rainU, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false }));
    this.rainMesh.frustumCulled = false; this.rainMesh.renderOrder = 8; this.rainMesh.visible = false;
    const sb = new Float32Array(nS * 6), sSpd = new Float32Array(nS), sSize = new Float32Array(nS);
    for (let i = 0; i < nS; i++) { sb.set([rand(-23, 23), rand(0, 26), rand(-23, 23)], i * 6); sSpd[i] = rand(0.7, 1.4); sSize[i] = rand(0.035, 0.085); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nS * 3), 3)); sg.setAttribute('aBase', new THREE.BufferAttribute(sb, 3));
    sg.setAttribute('aSpd', new THREE.BufferAttribute(sSpd, 1)); sg.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    this.snowU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uInt: { value: 0 }, uWind: { value: this.wind }, uPx: { value: 720 } };
    this.snowMesh = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: this.snowU, vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false }));
    this.snowMesh.frustumCulled = false; this.snowMesh.renderOrder = 9; this.snowMesh.visible = false;
    scene.add(this.rainMesh, this.snowMesh);
  }
  /** null returns control to the automatic weather director. */
  force(kind: WeatherKind | null) {
    this.auto = kind === null;
    if (kind) { this.kind = kind; this.phase = 'calm'; this.timer = 1e9; } else { this.phase = 'calm'; this.kind = 'clear'; this.timer = 42; }
  }
  private schedule() {
    const s = this.season;
    if (this.phase === 'calm') { this.timer = rand(45, 105) * (s === 1 ? 1.35 : s === 3 ? 0.8 : 1); this.phase = 'event'; this.kind = this.pickKind(); }
    else { this.kind = 'clear'; this.phase = 'calm'; }
  }
  private season = 2;
  private pickKind(): WeatherKind {
    const r = Math.random();
    if (this.season === 3) return r < 0.42 ? 'snow' : r < 0.66 ? 'rain' : r < 0.88 ? 'cloudy' : 'storm';
    if (this.season === 1) return r < 0.45 ? 'cloudy' : r < 0.72 ? 'storm' : r < 0.9 ? 'rain' : 'clear';
    if (this.season === 0) return r < 0.42 ? 'rain' : r < 0.66 ? 'cloudy' : r < 0.8 ? 'storm' : 'clear';
    return r < 0.44 ? 'rain' : r < 0.68 ? 'cloudy' : r < 0.8 ? 'storm' : 'clear';
  }
  private dur(k: WeatherKind) { return { clear: 70, cloudy: 70, rain: 105, storm: 70, snow: 150 }[k] + rand(-18, 30); }
  /** Returns sun factor (0..1) used for drying and melting. */
  update(dt: number, t: number, cam: { x: number; y: number; z: number }, season: number, sunUp: number, px: number) {
    this.season = season;
    if (this.auto) { this.timer -= dt; if (this.timer <= 0) { this.schedule(); if (this.kind !== 'clear') this.timer = this.dur(this.kind); } }
    const k = this.kind;
    this.cloudT = k === 'clear' ? 0.16 : k === 'cloudy' ? 0.7 : k === 'rain' ? 0.94 : k === 'storm' ? 1 : 0.9;
    this.rainT = k === 'rain' ? 0.78 : k === 'storm' ? 1 : 0; this.snowT = k === 'snow' ? 1 : 0;
    this.cloud = damp(this.cloud, this.cloudT, 0.33, dt); this.rain = damp(this.rain, this.rainT, 0.55, dt); this.snow = damp(this.snow, this.snowT, 0.5, dt);
    // wind wanders slowly
    this.windT -= dt; if (this.windT <= 0) { this.windT = rand(8, 18); this.wind.set(rand(-1.3, 1.3) * (this.kind === 'storm' ? 2.2 : 1), rand(-0.9, 0.9)); }
    const w = this.wind;
    if (this.rain > 0.04) { if (!this.wasRain) this.wasRain = true; this.wet = Math.min(1, this.wet + dt * (0.03 + 0.075 * this.rain) * (this.snowCover > 0.4 ? 0.35 : 1)); }
    else { this.wasRain = false; const dry = 0.0028 + 0.0072 * sunUp * (k === 'clear' ? 1 : k === 'cloudy' ? 0.45 : 0.25); this.wet = Math.max(0, this.wet - dt * dry); }
    if (this.snow > 0.06) { this.wasSnow = true; this.snowCover = Math.min(1, this.snowCover + dt * 0.058 * this.snow); }
    else { const melt = 0.0025 + 0.011 * sunUp * (season === 3 ? 0.35 : 1); this.snowCover = Math.max(0, this.snowCover - dt * melt * (this.wasSnow ? 1 : 2)); if (this.snowCover <= 0.001) this.wasSnow = false; }
    // lightning
    this.flash = Math.max(0, this.flash - dt * 2.8);
    if (k === 'storm' && this.flash < 0.02) { this.flashT -= dt; if (this.flashT <= 0) { this.flashT = rand(4.5, 11); this.flash = 1; this.thunder(); } }
    // particles
    const ru = this.rainU, su = this.snowU;
    (ru.uCam.value as THREE.Vector3).set(cam.x, cam.y, cam.z); ru.uTime.value = t; ru.uInt.value = this.rain;
    this.wind.set(w.x, w.y); (su.uCam.value as THREE.Vector3).set(cam.x, cam.y, cam.z); su.uTime.value = t; su.uInt.value = this.snow; su.uPx.value = px;
    this.rainMesh.visible = this.rain > 0.02; this.snowMesh.visible = this.snow > 0.02;
    return sunUp;
  }
  /** 0..1 fog density multiplier for the current kind. */
  fogScale() { return 1 - Math.min(0.34, this.rain * 0.26 + this.snow * 0.3 + this.cloud * 0.1); }
}
