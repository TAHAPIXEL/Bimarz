import * as THREE from 'three';
import { clamp, smooth } from './util';

const DEG = Math.PI / 180;
const LAT = 27.4 * DEG;
/** [sun elevation°, zenith, horizon, light colour, light intensity, hemisphere intensity] */
type K = [number, number, number, number, number, number];
const KEYS: K[] = [
  [-90, 0x060b1e, 0x0c1430, 0x0a1024, 0, 0.36],
  [-18, 0x070d22, 0x101a3a, 0x0a1024, 0, 0.36],
  [-9, 0x0d1838, 0x263462, 0x1b2748, 0, 0.38],
  [-3, 0x1a2c64, 0x7a4a6c, 0x4a3a5c, 0.15, 0.46],
  [0, 0x27427f, 0xd46a52, 0xff7c46, 0.8, 0.6],
  [4, 0x2c62a6, 0xffaa6c, 0xffb262, 2.1, 0.86],
  [10, 0x2f82c2, 0xffd2a4, 0xffdcaa, 2.8, 1.0],
  [22, 0x2a84c8, 0xd2eaee, 0xfff4e2, 3.2, 1.08],
  [45, 0x2174c0, 0xb6d9eb, 0xffffff, 3.35, 1.12],
  [90, 0x1c6aba, 0xa9d2ea, 0xffffff, 3.4, 1.14],
];

const FRAG = /* glsl */`
uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSunC; uniform vec3 uSunD; uniform vec3 uMoonD;
uniform float uNight; uniform float uCloud; uniform float uTime; uniform float uFlash;
varying vec3 vDir;
float h21(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.7); return fract(p.x * p.y); }
float h31(vec3 p){ p = fract(p * vec3(127.1, 311.7, 74.7)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 3.7); a *= 0.5; }
  return s;
}
void main(){
  vec3 v = normalize(vDir);
  float y = max(v.y, 0.0);
  vec3 sky = mix(uHor, uZen, pow(smoothstep(0.0, 0.78, y), 0.62));
  float sd = max(dot(v, uSunD), 0.0);
  float sunUp = smoothstep(-0.12, 0.03, uSunD.y);
  float clear = 1.0 - uCloud * 0.72;
  // warm scattering around the sun, strongest when it is low
  sky += uSunC * (pow(sd, 5.0) * 0.08 + pow(sd, 70.0) * 0.3) * sunUp * clear;
  // sun disc
  float disc = smoothstep(0.99965, 0.99990, sd);
  float limb = 1.0 - 0.4 * smoothstep(0.99965, 1.0, sd);
  vec3 sunCol = uSunC * 22.0 + vec3(7.0, 5.5, 3.0);
  sky += sunCol * disc * limb * sunUp * (1.0 - uCloud * 0.86) * smoothstep(-0.01, 0.035, uSunD.y);
  // stars
  vec3 sp = v * 185.0, cell = floor(sp), fc = fract(sp) - 0.5;
  float sh = h31(cell);
  float star = step(0.986, sh) * smoothstep(0.44, 0.0, length(fc + (vec3(h31(cell + 11.0), h31(cell + 23.0), h31(cell + 37.0)) - 0.5) * 0.55));
  star *= 0.55 + 0.45 * sin(uTime * 2.3 + sh * 320.0);
  sky += vec3(0.82, 0.88, 1.0) * star * uNight * smoothstep(0.02, 0.3, y) * (1.0 - uCloud) * 1.5;
  // moon
  float md = max(dot(v, uMoonD), 0.0);
  float mdisc = smoothstep(0.9985, 0.99930, md);
  vec3 mt = normalize(cross(uMoonD, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
  float ph = smoothstep(-0.014, 0.008, dot(v - uMoonD, mt) + 0.004);
  float moonUp = smoothstep(-0.02, 0.05, uMoonD.y);
  sky += vec3(0.84, 0.89, 1.0) * (mdisc * (0.3 + 0.7 * ph) * 2.4 + pow(md, 260.0) * 0.18) * uNight * moonUp * (1.0 - uCloud * 0.82);
  // clouds projected on a virtual dome
  if (v.y > 0.008) {
    vec2 cp = v.xz / (v.y + 0.22) * 1.5 + vec2(uTime * 0.0065, uTime * 0.0035);
    float f = fbm(cp);
    float lo = mix(1.03, -0.24, uCloud);
    float m = smoothstep(lo, lo + 0.34, f);
    float f2 = fbm(cp + uSunD.xz * 0.17);
    float lit = clamp(0.5 + (f - f2) * 2.8, 0.0, 1.0);
    vec3 cLit = mix(uHor * 1.15 + uSunC * 0.4 * sunUp, vec3(1.0, 0.99, 0.97) * (1.0 - uNight * 0.9) + vec3(0.1, 0.14, 0.24) * uNight, 0.5 + 0.5 * lit);
    vec3 cShade = mix(uZen * 0.78 + uHor * 0.22, uHor * 0.65, 0.55) * (1.0 - uNight * 0.72);
    vec3 cc = mix(cShade, cLit, 0.22 + 0.78 * lit);
    cc += vec3(0.62, 0.72, 1.0) * uFlash * (0.5 + f * 0.9);
    sky = mix(sky, cc, clamp(m * smoothstep(0.008, 0.17, v.y), 0.0, 1.0));
  }
  sky = mix(uHor, sky, smoothstep(-0.03, 0.13, v.y));
  sky += vec3(0.5, 0.6, 0.95) * uFlash * 0.24;
  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const VERT = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = position;
  gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
}`;

/** Physical sun path, palette-driven atmosphere, moon, stars, volumetric-looking clouds and an IBL probe. */
export class Sky {
  group = new THREE.Group();
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fog: THREE.Fog;
  night = 0; sunElevation = 0; sunDir = new THREE.Vector3(); moonDir = new THREE.Vector3();
  envTexture: THREE.Texture | null = null;
  private mat: THREE.ShaderMaterial; private pmrem: THREE.PMREMGenerator; private envScene = new THREE.Scene(); private envRT: THREE.WebGLRenderTarget | null = null;
  private envHour = -99; private envCloud = -99; private envT = 0;
  private a = new THREE.Color(); private b = new THREE.Color(); private c = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer, private far: number) {
    this.sun = new THREE.DirectionalLight(0xffffff, 4); this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0xc9946a, 1);
    this.fog = new THREE.Fog(0xbcd6e2, far * 0.5, far * 1.08);
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow; s.camera.left = s.camera.bottom = -58; s.camera.right = s.camera.top = 58; s.camera.near = 1; s.camera.far = 320; s.bias = -0.0006; s.normalBias = 0.055;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: {
        uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() },
        uSunD: { value: new THREE.Vector3(0, 1, 0) }, uMoonD: { value: new THREE.Vector3(0, 1, 0) },
        uNight: { value: 0 }, uCloud: { value: 0.2 }, uTime: { value: 0 }, uFlash: { value: 0 },
      },
      vertexShader: VERT, fragmentShader: FRAG,
    } as THREE.ShaderMaterialParameters);
    const geo = new THREE.SphereGeometry(1, 24, 16);
    const dome = new THREE.Mesh(geo, this.mat); dome.frustumCulled = false; dome.renderOrder = -20; this.group.add(dome);
    this.group.add(this.sun, this.sun.target, this.hemi);
    const envSky = new THREE.Mesh(geo, this.mat); envSky.frustumCulled = false; this.envScene.add(envSky);
    const ground = new THREE.Mesh(new THREE.SphereGeometry(1.02, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b5340, side: THREE.BackSide, fog: false }));
    this.envScene.add(ground);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene.add(new THREE.AmbientLight(0xffffff, 0));
  }
  setFar(far: number) { this.fog.far = far * 1.08; this.fog.near = far * 0.5; }
  private key(el: number, out: THREE.Color, idx: number) {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= el) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = clamp((el - A[0]) / (B[0] - A[0]), 0, 1);
    out.copy(this.a.setHex(A[idx] as number).lerp(this.b.setHex(B[idx] as number), t)); return out;
  }
  /** Scalar keys (light intensities) interpolate as plain numbers, not colours. */
  private num(el: number, idx: 4 | 5) {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= el) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = clamp((el - A[0]) / (B[0] - A[0]), 0, 1);
    return A[idx] + (B[idx] - A[idx]) * t;
  }
  /** Sun and moon positions from latitude, day of year and clock hour. */
  private positions(hour: number, doy: number) {
    const decl = 23.44 * DEG * Math.sin(2 * Math.PI * (284 + doy) / 365.24), H = (hour - 12) * 15 * DEG;
    const el = Math.asin(clamp(Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H), -1, 1));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(decl) * Math.cos(LAT)) + Math.PI;
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)).normalize();
    const mel = Math.max(0.34, -el * 0.5 + 0.45);
    this.moonDir.set(-this.sunDir.x, mel, -this.sunDir.z).normalize();
    this.sunElevation = el / DEG;
  }

  update(o: { hour: number; doy: number; t: number; cloud: number; flash: number; cam: { x: number; y: number; z: number }; fogScale: number }) {
    const { hour, t } = o, u = this.mat.uniforms as Record<string, THREE.IUniform>;
    this.positions(hour, o.doy);
    const el = this.sunElevation, zen = this.key(el, new THREE.Color(), 1), hor = this.key(el, new THREE.Color(), 2), sc = this.key(el, new THREE.Color(), 3);
    const li = this.num(el, 4), hi = this.num(el, 5);
    this.night = 1 - smooth(-8, 5, el);
    // cloud cover washes the sky toward a grey ceiling and cuts direct light
    const overcast = o.cloud * 0.72;
    zen.lerp(this.c.setHex(0x4c5560).multiplyScalar(0.28 + 0.72 * (1 - this.night)), overcast * 0.8);
    hor.lerp(this.c.setHex(0x9aa3ad).multiplyScalar(0.22 + 0.78 * (1 - this.night)), overcast * 0.85);
    u.uZen.value.copy(zen); u.uHor.value.copy(hor); u.uSunC.value.copy(sc);
    u.uSunD.value.copy(this.sunDir); u.uMoonD.value.copy(this.moonDir); u.uNight.value = this.night; u.uCloud.value = o.cloud; u.uTime.value = t; u.uFlash.value = o.flash;
    this.fog.color.copy(hor).lerp(zen, 0.18);
    const fs = o.fogScale;
    this.fog.near = this.far * 0.5 * fs; this.fog.far = this.far * 1.08 * fs;
    // lighting: the sun by day, the moon by night
    const dayK = smooth(-6, 1.5, el), useSun = el > -4;
    const dir = useSun ? this.sunDir : this.moonDir;
    const snap = (v: number) => Math.round(v / 5) * 5;
    this.sun.target.position.set(snap(o.cam.x), 0, snap(o.cam.z));
    this.sun.position.copy(dir).multiplyScalar(150).add(this.sun.target.position);
    const sunI = li * dayK * (1 - o.cloud * 0.62);
    const moonI = 0.95 * this.night * (1 - o.cloud * 0.6);
    this.sun.intensity = useSun ? Math.max(0.02, sunI) : moonI;
    this.sun.color.copy(useSun ? sc : this.c.setHex(0x93aaff));
    // hemisphere: sky dome + sandy bounce, dimmed at night and under cloud
    this.hemi.color.copy(zen).lerp(sc, 0.22).lerp(this.c.setHex(0xffffff), 0.25 * (1 - this.night));
    this.hemi.groundColor.copy(hor).lerp(this.c.setHex(0x8a6040), 0.45).multiplyScalar(1 - this.night * 0.55);
    this.hemi.intensity = hi * (1 - o.cloud * 0.3) + 0.12;
    const lf = u.uFlash.value as number; if (lf > 0.001) { this.sun.intensity += lf * 3.5; this.hemi.intensity += lf * 1.5; }
  }
  /** Refresh the image-based lighting probe; throttled because it re-renders the sky into a cubemap. */
  updateEnv(hour: number, cloud: number, dt: number) {
    this.envT -= dt;
    if (this.envRT && Math.abs(hour - this.envHour) < 0.14 && Math.abs(cloud - this.envCloud) < 0.12) return;
    if (this.envT > 0) return; this.envT = 0.35; this.envHour = hour; this.envCloud = cloud;
    const cube = this.pmrem.fromScene(this.envScene, 0, 0.1, 30);
    if (this.envRT) this.envRT.dispose();
    this.envRT = cube; this.envTexture = cube.texture;
  }
  dispose() { this.envRT?.dispose(); this.pmrem.dispose(); }
}
