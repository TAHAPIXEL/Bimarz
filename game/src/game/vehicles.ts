import * as THREE from 'three';
import { buildCar, buildWheel, type Model } from './cars/build';
import { CARS, type Kind, type Rim } from './cars/catalog';
import { carMaterial, carTexMaterial, plateTexture, type CarSurface } from './cars/material';
import { TEX, type TexKind } from './cars/glb';
import { Geo } from './geo';
import { snowLambert } from './materials';
import type { Ped } from './people';
import { angDiff, clamp, damp, pick } from './util';
import { SEA, type World } from './world';

export type { Kind };
export interface Spec {
  name: string; maker: string; L: number; W: number; H: number; max: number; acc: number; grip: number; turn: number; mass: number; hp: number;
  wheel: number; wb: number; track: number; drive: 'f' | 'r'; soft: number; open?: boolean; boat?: boolean; bike?: boolean; colors: number[];
}
export const SPECS = {} as Record<Kind, Spec>;
for (const k in CARS) {
  const c = CARS[k as keyof typeof CARS], bike = c.design.type === 'bike';
  SPECS[k as Kind] = {
    name: c.name, maker: c.maker, L: c.L, W: c.W, H: c.H, max: (c.top / 3.6) * 0.93, acc: 150 / c.zeroTo100, grip: c.grip, turn: bike ? 2.5 : 2.05 * Math.sqrt(2.45 / c.wb), mass: c.mass / 1000,
    hp: Math.round(55 + Math.sqrt(c.mass) * 2.1), wheel: c.wheel, wb: c.wb / 2, track: c.track / 2, drive: c.drive, soft: c.soft, colors: c.colors, open: bike, bike,
  };
}
SPECS.moj = { name: 'قایق موج', maker: '', L: 6, W: 2.2, H: 1.4, max: 32, acc: 12, grip: 2.2, turn: 1.5, mass: 1.4, hp: 130, wheel: 0, wb: 1.6, track: 0, drive: 'r', soft: 0, open: true, boat: true, colors: [0xf4efe4, 0xb5432e, 0x17a398] };

type Mode = 'traffic' | 'chase' | 'flee' | 'parked' | 'race';
let vid = 1;
export class Vehicle {
  id = vid++;
  spec: Spec;
  x = 0; y = 0; z = 0; h = 0; vx = 0; vz = 0; vy = 0;
  pitch = 0; roll = 0; lean = 0; steer = 0; spin = 0; air = false; airT = 0; slip = 0; vf = 0;
  /** crumple amount per side: front, rear, left, right */
  dmg: [number, number, number, number] = [0, 0, 0, 0];
  bodyRoll = 0; bodyPitch = 0; rollV = 0; pitchV = 0; prevVf = 0;
  hp: number; color: number; dead = false; deadT = 0; burn = 0;
  driver: Ped | null = null; player = false; braking = false;
  mode: Mode = 'parked';
  from = 0; to = 0; stage = 0; wait = 0; stuck = 0; rev = 0; cruise = 10;
  route: number[] = []; routeT = 0; siren = false; hostile = false; mission = false; cops = 0; fireCool = 1; panic = 0; near = 0; goal: { x: number; z: number } | null = null;
  thr = 0; st = 0; hand = false; next = -1;
  constructor(public kind: Kind, x: number, z: number, h: number, y = 0) {
    this.spec = SPECS[kind]; this.hp = this.spec.hp; this.color = pick(this.spec.colors);
    this.x = x; this.z = z; this.h = h; this.y = y;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  /** Crumple the side facing the world direction (wx, wz). */
  dent(wx: number, wz: number, amount: number) {
    if (this.spec.boat || amount <= 0) return;
    const s = Math.sin(this.h), c = Math.cos(this.h), fwd = wx * s + wz * c, left = wx * c - wz * s;
    const i = Math.abs(fwd) * 1.5 > Math.abs(left) ? (fwd > 0 ? 0 : 1) : left > 0 ? 2 : 3;
    this.dmg[i] = Math.min(1, this.dmg[i] + amount);
  }
  repair() { this.dmg = [0, 0, 0, 0]; }
}

/** Arcade car model on real figures: thrust, side grip, drive layout, damage penalties and a sprung body. */
export function stepVehicle(v: Vehicle, dt: number, w: World, onHit: (impact: number, wx: number, wz: number) => void) {
  const S = v.spec, s = Math.sin(v.h), c = Math.cos(v.h);
  let vf = v.vx * s + v.vz * c, vl = v.vx * c - v.vz * s;
  v.steer = damp(v.steer, v.st, S.boat ? 4 : 9, dt);
  const thr = v.dead ? 0 : v.thr, off = !S.boat && !w.onRoad(v.x, v.z) && (Math.abs(v.x) > 263 || Math.abs(v.z) > 270);
  const max = S.max * (off && v.kind !== 'zamyad' && v.kind !== 'khavar' ? 0.72 : 1) * (1 - v.dmg[0] * 0.26 - v.dmg[1] * 0.1);
  v.braking = (thr < 0 && vf > 0.5) || (v.hand && Math.abs(vf) > 0.5);
  const h0 = v.h;
  if (!v.air) {
    if (thr > 0) vf += (vf < 0 ? 26 : S.acc * Math.max(0, 1 - Math.pow(Math.max(0, vf) / max, 2))) * thr * dt;
    else if (thr < 0) vf += (vf > 0.5 ? -(22 + S.grip) : vf > -9 ? -9 : 0) * -thr * dt;
    else vf -= clamp(vf, -1, 1) * 2.6 * dt;
    if (vf > max) vf = damp(vf, max, 1.4, dt);
    vf *= Math.exp(-0.05 * dt);
    if (v.hand && !S.boat) vf = damp(vf, 0, 0.85, dt);
    // rear drive steps out under power, front drive pushes wide
    const power = thr > 0.6 && Math.abs(v.steer) > 0.55 && vf > 9 && !S.boat && !S.bike;
    const gripK = power ? (S.drive === 'r' ? 0.5 : 0.92) : 1;
    vl *= Math.exp(-(v.hand ? 1.3 : S.grip * gripK * (off ? 0.6 : 1)) * dt);
    const k = clamp(vf / 7, -1, 1), pull = (v.dmg[2] - v.dmg[3]) * 0.07 * clamp(vf / 15, 0, 1);
    const yr = (v.steer * S.turn * (power && S.drive === 'f' ? 0.93 : 1) + pull) * k / (1 + Math.max(0, vf - 8) * 0.032) * (v.hand ? 1.45 : 1);
    v.h += yr * dt;
  }
  v.vf = vf; v.slip = vl;
  v.vx = s * vf + c * vl; v.vz = c * vf - s * vl;
  v.spin += (vf / Math.max(0.2, S.wheel || 1)) * dt;
  // sprung body: rolls outward in corners, squats and dives with throttle and brake
  if (!S.boat && !S.bike && dt > 0) {
    const lat = clamp(((v.h - h0) / dt) * vf, -14, 14), acc = clamp((vf - v.prevVf) / dt, -24, 18), k = 95 - S.soft * 50, dm = Math.sqrt(k) * 0.9;
    v.rollV += ((lat * 0.0036 * (0.45 + S.soft) - v.bodyRoll) * k - v.rollV * dm) * dt; v.bodyRoll = clamp(v.bodyRoll + v.rollV * dt, -0.1, 0.1);
    v.pitchV += ((-acc * 0.0017 * (0.45 + S.soft) - v.bodyPitch) * k - v.pitchV * dm) * dt; v.bodyPitch = clamp(v.bodyPitch + v.pitchV * dt, -0.07, 0.07);
  }
  v.prevVf = vf;
  const px = v.x, pz = v.z;
  v.x += v.vx * dt; v.z += v.vz * dt;

  const r = Math.max(0.42, S.W * 0.5), n = S.bike ? 1 : S.L > 5.5 ? 3 : 2, span = Math.max(0, S.L / 2 - r);
  for (let i = 0; i <= n; i++) {
    const o = (i / n) * 2 * span - span, fs = Math.sin(v.h), fc = Math.cos(v.h);
    const p = { x: v.x + fs * o, z: v.z + fc * o }, ox = p.x, oz = p.z;
    let nx = 0, nz = 0;
    w.resolve(p, r, (a, b) => { nx = a; nz = b; }, S.boat ? -1.2 : v.y);
    if (nx || nz) {
      v.x += p.x - ox; v.z += p.z - oz;
      const vn = v.vx * nx + v.vz * nz;
      if (vn < 0) { v.vx -= nx * vn * 1.25; v.vz -= nz * vn * 1.25; v.h += clamp(o * (fc * nx - fs * nz) * -vn * 0.012, -0.09, 0.09); if (vn < -4) onHit(-vn, -nx, -nz); }
    }
  }
  const fs = Math.sin(v.h), fc = Math.cos(v.h), wb = S.wb, dirx = v.vx / (v.speed || 1), dirz = v.vz / (v.speed || 1);
  if (S.boat) {
    if (w.groundH(v.x + fs * 2.4, v.z + fc * 2.4, false) > -1.5 || w.groundH(v.x - fs * 2.4, v.z - fc * 2.4, false) > -1.5) {
      v.x = px; v.z = pz; if (v.speed > 5) onHit(v.speed * 0.6, dirx, dirz); v.vx *= -0.35; v.vz *= -0.35;
    }
    v.y = SEA + 0.12 + Math.sin(performance.now() / 600 + v.id) * 0.07 + Math.min(0.35, Math.abs(vf) * 0.012);
    v.pitch = damp(v.pitch, -clamp(vf * 0.008, 0, 0.17) + Math.sin(performance.now() / 700) * 0.02, 5, dt);
    v.roll = damp(v.roll, v.steer * clamp(vf / 20, 0, 1) * 0.28, 4, dt);
    return;
  }
  let hf = w.groundH(v.x + fs * wb, v.z + fc * wb), hb = w.groundH(v.x - fs * wb, v.z - fc * wb);
  if (hf > v.y + 1.15 || hb > v.y + 1.15) { // side of a ramp or pier
    v.x = px; v.z = pz; if (v.speed > 5) onHit(v.speed * 0.5, dirx, dirz);
    v.vx *= -0.25; v.vz *= -0.25; hf = Math.min(hf, v.y); hb = Math.min(hb, v.y);
  }
  const g = (hf + hb) / 2, slope = (hf - hb) / (2 * wb);
  if (v.air) {
    v.vy -= 20 * dt; v.y += v.vy * dt; v.airT += dt;
    if (v.y <= g) { v.y = g; v.air = false; v.pitchV += 0.6 * S.soft; if (v.vy < -11) onHit(-v.vy * 0.55, 0, 0); v.vy = 0; }
  } else {
    const drop = v.y - g;
    if (drop > 0.28 && v.speed > 5) { v.air = true; v.airT = 0; v.y += v.vy * dt; }
    else { v.vy = clamp(slope * vf, -9, 11); v.y = Math.abs(drop) < 0.3 ? damp(v.y, g, 24, dt) : g > v.y ? damp(v.y, g, 30, dt) : v.y - Math.min(drop, 7 * dt); }
  }
  const rx = Math.cos(v.h), rz = -Math.sin(v.h), tr = Math.max(0.4, S.track);
  const hl = w.groundH(v.x + rx * tr, v.z + rz * tr), hr = w.groundH(v.x - rx * tr, v.z - rz * tr);
  v.pitch = damp(v.pitch, v.air ? clamp(-v.vy * 0.025, -0.25, 0.35) : -Math.atan(slope), v.air ? 2 : 12, dt);
  v.roll = damp(v.roll, v.air ? 0 : Math.atan(clamp(hl - hr, -1.4, 1.4) / (2 * tr)), 10, dt);
  v.lean = S.bike ? damp(v.lean, v.steer * clamp(vf / 16, 0, 1) * 0.5, 7, dt) : 0;
}

export function steerTo(v: Vehicle, tx: number, tz: number, want: number) {
  const d = angDiff(Math.atan2(tx - v.x, tz - v.z), v.h), a = Math.abs(d);
  v.st = clamp(d * 2.4, -1, 1);
  const w = want * (a > 1.2 ? 0.3 : a > 0.5 ? 0.55 : 1);
  v.thr = v.vf < w - 0.5 ? clamp((w - v.vf) * 0.35, 0.25, 1) : v.vf > w + 1.5 ? -clamp((v.vf - w) * 0.16, 0.2, 1) : 0;
  if (want < 0.2) v.thr = v.vf > 0.6 ? -1 : 0;
  return a;
}

// ───────── rendering ─────────
function boatGeo() {
  const P = new Geo(), T = new Geo();
  const b = (z: number, w: number, y0: number, y1: number) => ({ z, pts: [[-w * 0.3, y0], [w * 0.3, y0], [w, y1 - 0.15], [w * 0.95, y1], [-w * 0.95, y1], [-w, y1 - 0.15]] as [number, number][] });
  P.loft([b(-3, 1.05, -0.35, 0.62), b(-0.5, 1.12, -0.45, 0.66), b(1.6, 0.9, -0.35, 0.8), b(2.7, 0.35, 0.05, 0.98), b(3.05, 0.05, 0.5, 1.05)], 0xffffff);
  T.box(0, 0.64, -1.35, 1.7, 0.05, 2.5, 0xb08a62); T.box(0, 0.6, -0.4, 0.62, 0.42, 0.6, 0xe9dfca); T.box(0, 0.62, -1.9, 1.6, 0.4, 0.5, 0xb5432e);
  T.frus(0.3, 0.95, 0.8, 0.74, 0.1, 0.3, 0.6, 1.3, 0x5fa3ad); T.box(0, 0.3, -3.1, 0.5, 0.85, 0.42, 0x24272b); for (const s of [-1, 1]) T.box(s * 1.08, 0.3, -0.6, 0.06, 0.1, 4, 0x1a8f88);
  return { paint: P.build(), trim: T.build() };
}
function driverGeo() {
  const shirt = new Geo(), skin = new Geo();
  // hips at the origin, hands reaching the wheel
  shirt.hex([[-0.17, 0, -0.14], [0.17, 0, -0.14], [0.17, 0, 0.08], [-0.17, 0, 0.08]], [[-0.21, 0.48, -0.2], [0.21, 0.48, -0.2], [0.21, 0.48, -0.02], [-0.21, 0.48, -0.02]], [1, 1, 1], true);
  for (const s of [-1, 1]) { shirt.bar([s * 0.2, 0.44, -0.11], [s * 0.21, 0.23, 0.07], 0.045, 0xffffff); shirt.bar([s * 0.21, 0.23, 0.07], [s * 0.14, 0.33, 0.29], 0.036, 0xffffff); skin.ball(s * 0.14, 0.34, 0.31, 0.04, 0.04, 0.045, 6, 4, 0xc68a5c); shirt.bar([s * 0.1, 0.02, -0.02], [s * 0.11, 0.03, 0.34], 0.07, 0x555566); }
  skin.cyl(0, 0.47, -0.1, 0.055, 0.052, 0.09, 7, 0xc68a5c);
  skin.ball(0, 0.66, -0.085, 0.1, 0.125, 0.11, 10, 7, 0xc68a5c);
  skin.ball(0, 0.7, -0.1, 0.11, 0.11, 0.12, 10, 4, 0x1c1310, 0, 0.55);
  return { shirt: shirt.build(), skin: skin.build() };
}

const CAP = 14, WCAP = 96;
interface Set_ { paint: THREE.InstancedMesh; trim: THREE.InstancedMesh | null; glass: THREE.InstancedMesh | null; plate: THREE.InstancedMesh | null; dmg: THREE.InstancedBufferAttribute; state: THREE.InstancedBufferAttribute; model: Model; tex: boolean }
type Road = Exclude<Kind, 'moj'>;
const FLIP = new THREE.Matrix4().makeRotationY(Math.PI);

export class Fleet {
  group = new THREE.Group();
  private sets = {} as Record<Road, Set_>;
  private wheels = {} as Record<Rim, { tyre: THREE.InstancedMesh; rim: THREE.InstancedMesh }>;
  /** per-kind cut-out wheel geometry meshes for imported cars (4 geometries each) */
  private texWheels = {} as Record<Road, THREE.InstancedMesh[]>;
  private lights: THREE.InstancedMesh; private beams: THREE.InstancedMesh; private blob: THREE.InstancedMesh;
  private boat: { paint: THREE.InstancedMesh; trim: THREE.InstancedMesh };
  private driver: { shirt: THREE.InstancedMesh; skin: THREE.InstancedMesh };
  private M = new THREE.Matrix4(); private B = new THREE.Matrix4(); private W = new THREE.Matrix4(); private T = new THREE.Matrix4();
  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private v = new THREE.Vector3(); private col = new THREE.Color();
  // the driven car: high detail, its own materials and a live reflection probe
  private hero: { kind: Road; set: Set_; steer: THREE.Mesh | null; needle: THREE.Mesh | null; mats: THREE.MeshStandardMaterial[] } | null = null;
  private heroGroup = new THREE.Group();
  private cubeRT: THREE.WebGLCubeRenderTarget | null = null; private cubeCam: THREE.CubeCamera | null = null; private face = 0; private cubeReady = false;
  private q = 2; private frame = 0; mobile = false;
  cockpit = false;

  constructor(glow: THREE.Texture, q = 2) {
    this.q = q;
    for (const k in CARS) this.sets[k as Road] = this.makeSet(k as Road, buildCar(k as Road, 1), CAP);
    const rimMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.78, roughness: 0.3, envMapIntensity: 1.2, side: THREE.DoubleSide });
    const tyreMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.88, envMapIntensity: 0.35, side: THREE.DoubleSide });
    for (const style of ['cover', 'steel', 'five', 'multi', 'split', 'sport', 'moto'] as Rim[]) {
      const g = buildWheel(style, 1);
      this.wheels[style] = { tyre: this.inst(g.tyre, tyreMat, WCAP, false), rim: this.inst(g.rim, rimMat, WCAP, false) };
    }
    // spinning wheels cut from the imported meshes; no instance colour, so rims keep their baked finish
    for (const k in CARS) {
      const t = TEX[k as TexKind];
      if (t && t.wheelGeos.length) {
        const mat = carTexMaterial(t, CARS[k as keyof typeof CARS].L / 2, CARS[k as keyof typeof CARS].W / 2);
        this.texWheels[k as Road] = t.wheelGeos.map((g) => {
          const wg = new THREE.BufferGeometry();
          for (const n in g.attributes) wg.setAttribute(n, g.attributes[n]);
          if (g.index) wg.setIndex(g.index);
          wg.setAttribute('aDmg', new THREE.InstancedBufferAttribute(new Float32Array(WCAP * 4), 4));
          wg.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(WCAP * 2), 2));
          return this.inst(wg, mat, WCAP, false);
        });
      }
    }
    const bg = boatGeo();
    this.boat = { paint: this.inst(bg.paint, snowLambert({ vertexColors: true, snow: false }), 6), trim: this.inst(bg.trim, snowLambert({ vertexColors: true, snow: false }), 6) };
    const dg = driverGeo(), dm = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.driver = { shirt: this.inst(dg.shirt, dm, 40), skin: this.inst(dg.skin, dm, 40) };
    const lg = new Geo(); lg.box(0, 0, 0, 1, 1, 1, 0xffffff, 0, 0.9, true);
    this.lights = this.inst(lg.build(), new THREE.MeshBasicMaterial({ vertexColors: true }), 100);
    const beam = new THREE.PlaneGeometry(4.4, 11).rotateX(-Math.PI / 2).translate(0, 0, 6.6);
    this.beams = this.inst(beam, new THREE.MeshBasicMaterial({ map: glow, color: 0xffe6b0, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }), 40, false);
    this.blob = this.inst(new THREE.PlaneGeometry(1.3, 1.18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: 0x000000, transparent: true, opacity: 0.82, depthWrite: false }), 60, false);
    this.group.add(this.heroGroup);
    this.setQuality(q);
  }
  private inst(g: THREE.BufferGeometry, m: THREE.Material, n: number, color = true, parent: THREE.Object3D = this.group) {
    const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (color) i.setColorAt(0, this.col.set(0xffffff)); i.count = 0; parent.add(i); return i;
  }
  private makeSet(kind: Road, model: Model, cap: number, parent: THREE.Object3D = this.group): Set_ {
    const dmg = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const state = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const t = TEX[kind as TexKind];
    const mk = (src: THREE.BufferGeometry, surf: CarSurface | 'tex') => {
      const g = new THREE.BufferGeometry();
      for (const n in src.attributes) g.setAttribute(n, src.attributes[n]);
      if (src.index) g.setIndex(src.index); // imported meshes are indexed; dropping it shatters the triangles
      g.setAttribute('aDmg', dmg); g.setAttribute('aState', state);
      const mtl = surf === 'tex' ? carTexMaterial(t!, model.halfL, model.halfW) : carMaterial(surf, model.halfL, model.halfW);
      const m = this.inst(g, mtl, cap, surf !== 'glass', parent);
      m.castShadow = surf !== 'glass'; m.receiveShadow = surf === 'paint' || surf === 'tex'; return m;
    };
    const paint = mk(model.paint, t ? 'tex' : 'paint');
    const trim = model.trim ? mk(model.trim, 'trim') : null;
    const glass = model.glass ? mk(model.glass, 'glass') : null;
    if (glass) glass.renderOrder = 3;
    const plate = model.plate ? this.inst(model.plate, new THREE.MeshStandardMaterial({ map: plateTexture(Object.keys(CARS).indexOf(kind) + 1, kind === 'taxi' ? 'taxi' : kind === 'gasht' ? 'police' : 'private'), roughness: 0.4, metalness: 0.1 }), cap, false, parent) : null;
    return { paint, trim, glass, plate, dmg, state, model, tex: !!t };
  }
  private makeHero(kind: Road) {
    this.disposeHero();
    const model = buildCar(kind, 0), set = this.makeSet(kind, model, 1, this.heroGroup);
    const mats = [set.paint, set.trim, set.glass].filter((m): m is THREE.InstancedMesh => !!m).map((m) => m.material as THREE.MeshStandardMaterial);
    let steer: THREE.Mesh | null = null, needle: THREE.Mesh | null = null;
    if (model.steer) {
      const g = model.steer; g.setAttribute('aDmg', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); g.setAttribute('aState', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      steer = new THREE.Mesh(g, set.trim!.material); steer.matrixAutoUpdate = false; steer.frustumCulled = false; this.heroGroup.add(steer);
      needle = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.004).translate(0, 0.016, 0), new THREE.MeshBasicMaterial({ color: 0xff3a22 })); needle.matrixAutoUpdate = false; needle.frustumCulled = false; this.heroGroup.add(needle);
    }
    this.hero = { kind, set, steer, needle, mats };
    this.applyProbe();
  }
  private disposeHero() {
    if (!this.hero) return;
    for (const m of this.hero.mats) m.dispose();
    for (const o of this.heroGroup.children) { const m = o as THREE.Mesh; m.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); }
    const plate = this.hero.set.plate?.material as THREE.MeshStandardMaterial | undefined; plate?.map?.dispose(); plate?.dispose();
    (this.hero.needle?.material as THREE.Material | undefined)?.dispose();
    this.heroGroup.clear(); this.hero = null;
  }
  private applyProbe() {
    const tex = this.cubeReady && this.q >= 2 ? this.cubeRT!.texture : null;
    for (const m of this.hero?.mats ?? []) if (m.envMap !== tex) { m.envMap = tex; m.needsUpdate = true; }
  }
  /** Live environment reflection for the driven car: one cube face per frame. */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3Like) {
    if (this.q < 2 || !this.hero || (this.frame++ % (this.mobile ? 3 : 2))) return;
    const size = this.q >= 3 && !this.mobile ? 256 : 128;
    if (!this.cubeRT || this.cubeRT.width !== size) {
      this.cubeRT?.dispose(); this.cubeReady = false; this.face = 0;
      this.cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
      this.cubeCam = new THREE.CubeCamera(0.4, 110, this.cubeRT);
      this.cubeCam.coordinateSystem = renderer.coordinateSystem; this.cubeCam.updateCoordinateSystem();
    }
    const cam = this.cubeCam!; cam.position.set(at.x, at.y + 1.15, at.z); cam.updateMatrixWorld(true);
    this.heroGroup.visible = false;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.cubeRT, this.face); renderer.clear(); renderer.render(scene, cam.children[this.face] as THREE.Camera); renderer.setRenderTarget(prev);
    this.heroGroup.visible = true;
    if (++this.face === 6) { this.face = 0; this.cubeRT.texture.needsPMREMUpdate = true; this.cubeReady = true; this.applyProbe(); }
  }
  setQuality(q: number) {
    this.q = q;
    for (const s of [...Object.values(this.sets), ...(this.hero ? [this.hero.set] : [])]) { const p = s.paint.material as THREE.MeshPhysicalMaterial; if (p.clearcoat !== undefined) p.clearcoat = q >= 1 ? 1 : 0; }
    this.applyProbe();
  }
  setShadows(on: boolean) { for (const s of Object.values(this.sets)) { s.paint.castShadow = on; if (s.trim) s.trim.castShadow = on; } }
  setReflections(on: boolean) { this.beams.visible = on; }

  render(list: Vehicle[], t: number, night: number, cam: { x: number; z: number }, far: number, w: World) {
    const cnt = {} as Record<string, number>, wc = {} as Record<string, number>, twc = {} as Record<string, number>;
    let li = 0, bi = 0, si = 0, di = 0, boats = 0, heroUsed = false;
    const { M, B, W, T } = this;
    const light = (x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: number) => {
      if (li >= 100) return;
      W.makeScale(sx, sy, sz).setPosition(x, y, z).premultiply(B); this.lights.setMatrixAt(li, W); this.lights.setColorAt(li++, this.col.setHex(hex));
    };
    for (const v of list) {
      if (!v.player && (Math.abs(v.x - cam.x) > far || Math.abs(v.z - cam.z) > far)) continue;
      const S = v.spec;
      M.makeRotationFromEuler(this.e.set(v.pitch, v.h, v.roll - v.lean)).setPosition(v.x, v.y, v.z);
      const paintK = v.dead ? 0.1 : 0.72 + 0.28 * Math.min(1, v.hp / S.hp + 0.35);
      if (v.kind === 'moj') {
        if (boats >= 6) continue;
        this.boat.paint.setMatrixAt(boats, M); this.boat.trim.setMatrixAt(boats, M); this.boat.paint.setColorAt(boats, this.col.setHex(v.color).multiplyScalar(paintK)); this.boat.trim.setColorAt(boats++, this.col.setScalar(v.dead ? 0.2 : 1));
        continue;
      }
      // sprung body pivots about a point above the axles
      const piv = S.H * 0.32;
      B.copy(M).multiply(T.makeTranslation(0, piv, 0)).multiply(W.makeRotationFromEuler(this.e.set(v.bodyPitch, 0, v.bodyRoll))).multiply(T.makeTranslation(0, -piv, 0));
      let set: Set_, i = 0;
      const isHero = v.player && !heroUsed;
      if (isHero) {
        if (this.hero?.kind !== v.kind) this.makeHero(v.kind);
        set = this.hero!.set; heroUsed = true;
      } else {
        set = this.sets[v.kind]; i = cnt[v.kind] ?? 0;
        if (i >= CAP) continue;
        cnt[v.kind] = i + 1;
      }
      set.paint.setMatrixAt(i, B); if (set.trim) set.trim.setMatrixAt(i, B); if (set.glass) set.glass.setMatrixAt(i, B); if (set.plate) set.plate.setMatrixAt(i, B);
      set.paint.setColorAt(i, this.col.setHex(v.dead ? 0x2a2522 : v.color).multiplyScalar(v.dead ? 1 : paintK)); if (set.trim) set.trim.setColorAt(i, this.col.setScalar(v.dead ? 0.22 : 1));
      set.dmg.setXYZW(i, v.dmg[0], v.dmg[1], v.dmg[2], v.dmg[3]);
      const lit = !v.dead && night > 0.3 && !!v.driver ? 1 : 0;
      set.state.setXY(i, lit, !v.dead && v.braking && v.driver ? 1 : 0);
      const m = set.model;
      if (si < 60) { W.makeRotationY(v.h).scale(this.v.set(S.W * (S.bike ? 1.3 : 1), 1, S.L)).setPosition(v.x, w.groundH(v.x, v.z) + 0.06, v.z); this.blob.setMatrixAt(si++, W); }
      if (set.tex && this.texWheels[v.kind]) {
        // real wheels cut from the mesh: spin and steer in place, no mirroring (baked orientation is already correct)
        const tw = this.texWheels[v.kind];
        for (const wh of m.wheels) {
          const mesh = tw[wh.gi ?? 0];
          if (!mesh) continue;
          const key = v.kind + wh.gi, wi = twc[key] ?? 0;
          if (wi >= WCAP) continue;
          W.makeRotationY(wh.front ? v.steer * 0.5 : 0).multiply(T.makeRotationX(v.spin));
          W.scale(this.v.set(wh.w, wh.r, wh.r)).setPosition(wh.x, wh.r, wh.z).premultiply(M);
          mesh.setMatrixAt(wi, W);
          twc[key] = wi + 1;
        }
      } else {
        const wheelSet = this.wheels[m.rim]; let wi = wc[m.rim] ?? 0;
        for (const wh of m.wheels) {
          if (wi >= WCAP) break;
          W.makeRotationY(wh.front ? v.steer * 0.5 : 0).multiply(T.makeRotationX(v.spin));
          if (wh.x < 0) W.multiply(FLIP);
          W.scale(this.v.set(wh.w, wh.r, wh.r)).setPosition(wh.x, wh.r, wh.z).premultiply(M);
          wheelSet.tyre.setMatrixAt(wi, W); wheelSet.rim.setMatrixAt(wi++, W);
        }
        wc[m.rim] = wi;
      }
      if (v.driver && !S.bike && !set.tex && !v.dead && di < 40 && !(isHero && this.cockpit) && Math.abs(v.x - cam.x) < 80 && Math.abs(v.z - cam.z) < 80) {
        W.makeTranslation(m.seat[0], m.seat[1], m.seat[2] - 0.04).premultiply(B);
        this.driver.shirt.setMatrixAt(di, W); this.driver.skin.setMatrixAt(di, W); this.driver.shirt.setColorAt(di, this.col.setHex(v.driver.look.shirt)); this.driver.skin.setColorAt(di++, this.col.setScalar(1));
      }
      if (isHero && this.hero!.steer) {
        const at = m.steerAt, tilt = 0.38;
        // turn the wheel about its own tilted column
        W.makeTranslation(at[0], at[1], at[2]).multiply(T.makeRotationX(tilt)).multiply(new THREE.Matrix4().makeRotationZ(-v.steer * 2.1)).multiply(T.makeRotationX(-tilt)).premultiply(B);
        this.hero!.steer.matrix.copy(W); this.hero!.steer.matrixWorldNeedsUpdate = true;
        const n = m.needle, a = 2.2 - Math.min(1, Math.abs(v.vf) / S.max) * 4.4;
        W.makeTranslation(n[0], n[1], n[2] - 0.006).multiply(T.makeRotationZ(-a)).premultiply(B);
        this.hero!.needle!.matrix.copy(W); this.hero!.needle!.matrixWorldNeedsUpdate = true;
      }
      if (v.dead) continue;
      if (v.kind === 'gasht') {
        const on = v.siren && Math.floor(t * 7) % 2, y = S.H + 0.11, z = -0.1;
        light(0.3, y, z, 0.42, 0.1, 0.22, v.siren ? (on ? 0xff3322 : 0x551512) : 0x8a2a22); light(-0.3, y, z, 0.42, 0.1, 0.22, v.siren ? (on ? 0x123055 : 0x3aa0ff) : 0x23508a);
      }
      // imported meshes have their lamps baked, so glow boxes stand in for head / tail lights at night.
      // Lights break: each pair dims with the damage of its end, flickers past half damage and dies with the car.
      if (set.tex && v.driver && night > 0.3 && !v.dead) {
        const kF = clamp(1 - v.dmg[0] * 1.5, 0, 1), kT = clamp(1 - v.dmg[1] * 1.5, 0, 1);
        const flickF = v.dmg[0] > 0.5 && Math.sin(t * 29 + v.id * 7) > 0.55 ? 0.25 : 1;
        const flickT = v.dmg[1] > 0.5 && Math.sin(t * 31 + v.id * 5) > 0.55 ? 0.25 : 1;
        const fx = S.L * 0.5 - 0.04, hx = S.W * 0.31, ly = S.H * 0.44;
        const hS = 0.18 * kF * flickF, tS = 0.16 * kT * flickT, tc = v.braking ? 0xff3512 : 0x7e1006;
        if (hS > 0.01) { light(hx, ly, fx, hS, 0.08 * kF, 0.06, 0xfff1cf); light(-hx, ly, fx, hS, 0.08 * kF, 0.06, 0xfff1cf); }
        if (tS > 0.01) { light(hx, ly, -S.L * 0.5 + 0.04, tS, 0.07 * kT, 0.06, tc); light(-hx, ly, -S.L * 0.5 + 0.04, tS, 0.07 * kT, 0.06, tc); }
      }
      if (v.kind === 'taxi' && !v.dead) light(0, S.H + 0.08, -0.05, 0.34, 0.1, 0.15, night > 0.3 && v.driver ? 0xffe37a : 0xf2b50c);
      if (night > 0.3 && v.driver && !v.dead && bi < 40) { W.makeRotationY(v.h).setPosition(v.x, v.y + 0.12, v.z); this.beams.setMatrixAt(bi++, W); }
    }
    const flush = (m: THREE.InstancedMesh, n: number) => { m.count = n; if (!n) return; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
    const flushSet = (s: Set_, n: number) => { flush(s.paint, n); if (s.trim) flush(s.trim, n); if (s.glass) flush(s.glass, n); if (s.plate) flush(s.plate, n); if (n) { s.dmg.needsUpdate = true; s.state.needsUpdate = true; } };
    for (const k in this.sets) flushSet(this.sets[k as Road], cnt[k] ?? 0);
    if (this.hero) { flushSet(this.hero.set, heroUsed ? 1 : 0); if (this.hero.steer) this.hero.steer.visible = this.hero.needle!.visible = heroUsed; }
    for (const k in this.wheels) { const s = this.wheels[k as Rim]; flush(s.tyre, wc[k] ?? 0); flush(s.rim, wc[k] ?? 0); }
    for (const k in this.texWheels) for (const [gi, mesh] of this.texWheels[k as Road].entries()) flush(mesh, twc[k + gi] ?? 0);
    flush(this.boat.paint, boats); flush(this.boat.trim, boats); flush(this.driver.shirt, di); flush(this.driver.skin, di);
    flush(this.lights, li); flush(this.beams, bi); flush(this.blob, si);
  }
}
