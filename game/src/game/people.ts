import * as THREE from 'three';
import { Geo } from './geo';
import { damp, pick, rand } from './util';
import type { Vehicle } from './vehicles';

export type Hair = 'short' | 'side' | 'bald' | 'bun' | 'scarf' | 'cap' | 'curly';
export type Dress = 'none' | 'manteau' | 'chador' | 'coat' | 'overall';
export interface Look {
  skin: number; hair: number; style: Hair; shirt: number; pants: number; size: number;
  build?: number; dress?: Dress; coat?: number; beard?: 0 | 1 | 2; beardHex?: number; shoes?: number; elder?: boolean; glasses?: boolean; sleeves?: boolean;
}
export type Role = 'player' | 'civ' | 'cop' | 'thug' | 'friend';
export type WeaponId = 'fist' | 'pistol' | 'smg' | 'shotgun';

const SKIN = [0xeec1a0, 0xe0ac7e, 0xd49a6a, 0xc68a5c, 0xb07650, 0xa66c43, 0x8a5634, 0x6e4128];
const MEN_TOP = [0xf0ece2, 0x8ea3b8, 0x3a5a8c, 0x2f3540, 0x5b6a62, 0x7b2f2f, 0xd8c8a8, 0x4d7a4a, 0xe8e2d0, 0x1f2a3a, 0x9c8c74];
const WOMEN_COAT = [0x16171a, 0x16171a, 0x232a3a, 0x3a3f47, 0xb9a47e, 0x6b5a4a, 0x4a5a48, 0x7d2f57, 0x8a7a6a, 0x2a4a5a];
const SCARF = [0x16171a, 0x7d2f57, 0x1f8f8a, 0xe2a11f, 0x3a5a8c, 0xf0e6d2, 0xc43a7c, 0x6a8a5a, 0xb5432e, 0xd8c3a0];
const PANTS = [0x2f3a4d, 0x22262c, 0x3b3f46, 0x6f6655, 0x4b3b30, 0x2a3550, 0x7b8a8f, 0x1b1c20];
const HAIR = [0x141010, 0x1c1613, 0x2a1a16, 0x3a2418, 0x4a2f20];
const SHOES = [0x15161a, 0x2a1f18, 0xe8e6e0, 0x4a3a2a, 0x2b2f3a];
export const LOOKS = {
  nava: { skin: 0xc68a5c, hair: 0x2a1a16, style: 'bun', shirt: 0x17a398, pants: 0x3a3048, size: 1, build: 0.96, shoes: 0xe8e6e0, sleeves: true } as Look,
  cop: { skin: 0xc68a5c, hair: 0x1f3d2c, style: 'cap', shirt: 0x3f5f45, pants: 0x2a3a2e, size: 1.03, build: 1.08, beard: 1, beardHex: 0x1c1613, shoes: 0x15161a, sleeves: true } as Look,
  thug: { skin: 0xa66c43, hair: 0x1c1613, style: 'side', shirt: 0x6b1f2c, pants: 0x1d1d22, size: 1.05, build: 1.15, beard: 2, beardHex: 0x1c1613, dress: 'coat', coat: 0x1b1c20 } as Look,
  boss: { skin: 0xd49a6a, hair: 0xd8d2c8, style: 'side', shirt: 0xf5efe0, pants: 0xf0e6d2, size: 1.15, build: 1.3, beard: 2, beardHex: 0xcfc8be, dress: 'coat', coat: 0xf0e6d2, glasses: true } as Look,
};
export const OUTFITS = [0x17a398, 0xe2a11f, 0xc43a7c, 0xf3e9d6, 0x2b2f3a, 0xb5432e];

/** Characters who give missions get hand-made looks. */
export function giverLook(name: string): Look {
  if (name === 'ننه‌گلاب') return { skin: 0xd49a6a, hair: 0x101012, style: 'scarf', shirt: 0x16171a, pants: 0x16171a, size: 0.94, build: 1.12, dress: 'chador', coat: 0x101114, elder: true, shoes: 0x15161a };
  if (name === 'بهروز') return { skin: 0xb07650, hair: 0x2a1f18, style: 'cap', shirt: 0x2c4a7a, pants: 0x2c4a7a, size: 1.04, build: 1.22, dress: 'overall', coat: 0x2c4a7a, beard: 2, beardHex: 0x3a2a20, shoes: 0x2a1f18, sleeves: true };
  if (name === 'دکتر صدف') return { skin: 0xe0ac7e, hair: 0x1f8f8a, style: 'scarf', shirt: 0xf0e6d2, pants: 0x2a3550, size: 0.99, build: 0.95, dress: 'manteau', coat: 0xb9a47e, glasses: true, shoes: 0x4a3a2a };
  return civLook();
}

export function civLook(): Look {
  const r = Math.random(), elder = Math.random() < 0.14, kid = !elder && Math.random() < 0.05, grey = elder ? pick([0xd8d2c8, 0xb8b2aa, 0x8c8680]) : pick(HAIR);
  const size = kid ? rand(0.66, 0.76) : rand(0.92, 1.07), skin = pick(SKIN), shoes = pick(SHOES);
  if (r < 0.46) { // women
    const chador = Math.random() < (elder ? 0.55 : 0.17), coat = pick(WOMEN_COAT);
    return { skin, hair: chador ? 0x101012 : pick(SCARF), style: 'scarf', shirt: coat, pants: pick(PANTS), size: size * 0.96, build: rand(0.88, elder ? 1.2 : 1.05), dress: chador ? 'chador' : 'manteau', coat: chador ? 0x101114 : coat, elder, shoes, glasses: Math.random() < 0.12, sleeves: true };
  }
  const style: Hair = elder ? pick(['bald', 'side', 'short'] as Hair[]) : pick(['short', 'short', 'side', 'side', 'curly', 'cap', 'bald'] as Hair[]);
  const beard = kid ? 0 : (pick([0, 0, 1, 1, 2]) as 0 | 1 | 2);
  return {
    skin, hair: style === 'cap' ? pick(MEN_TOP) : grey, style, shirt: pick(MEN_TOP), pants: pick(PANTS), size, build: rand(0.9, elder ? 1.28 : 1.22),
    dress: Math.random() < (elder ? 0.4 : 0.15) ? 'coat' : 'none', coat: pick([0x2f3540, 0x4b3b30, 0x5b5a52, 0x1f2a3a, 0x6f6655]), beard, beardHex: elder ? grey : pick(HAIR), elder, shoes, glasses: Math.random() < 0.14, sleeves: Math.random() < 0.6,
  };
}

let uid = 1;
export class Ped {
  id = uid++;
  x = 0; y = 0; z = 0; h = 0; vy = 0;
  speed = 0; phase = Math.random() * 6;
  hp = 100; maxHp = 100;
  role: Role; look: Look;
  car: Vehicle | null = null;
  weapon: WeaponId = 'fist';
  aim = 0; punch = 0; fall = 0; swim = false; air = false; talk = 0; giverOf = '';
  dead = false; deadT = 0; stun = 0; flee = 0; cool = Math.random();
  wp: { x: number; z: number } | null = null;
  block: [number, number, number, number] = [0, 0, 0, 1];
  kx = 0; kz = 0; think = 0;
  acc = 0.4; dmg = 6; mission = false; gone = false; alert = false; sit = false;
  constructor(role: Role, look: Look) { this.role = role; this.look = look; }
}

const MAX = 80;
type Part = 'head' | 'brow' | Exclude<Hair, 'bald'> | 'beard' | 'stubble' | 'glasses' | 'torso' | 'hips' | 'uarm' | 'farm' | 'hand' | 'thigh' | 'shin' | 'shoe' | 'manteau' | 'chador' | 'coat' | 'gun' | 'blob';

export class Crowd {
  group = new THREE.Group();
  private parts = {} as Record<Part, THREE.InstancedMesh>;
  private n = {} as Record<Part, number>;
  private A = new THREE.Matrix4(); private B = new THREE.Matrix4(); private C = new THREE.Matrix4(); private D = new THREE.Matrix4(); private T = new THREE.Matrix4(); private S = new THREE.Vector3();
  private e = new THREE.Euler(); private col = new THREE.Color();

  constructor() {
    const W = 0xffffff;
    const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 0.5 });
    const clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.35 });
    const glossMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4, envMapIntensity: 0.8 });
    const mk = (k: Part, cap: number, mat: THREE.Material, f: (g: Geo) => void) => {
      const g = new Geo(); f(g);
      const m = new THREE.InstancedMesh(g.build(), mat, cap);
      m.frustumCulled = false; m.castShadow = true; m.setColorAt(0, this.col.set(W)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.parts[k] = m; this.n[k] = 0; this.group.add(m);
    };
    // head: skull, jaw, nose, ears, eyes with whites and irises, lips
    mk('head', MAX, skinMat, (g) => {
      g.cyl(0, -0.11, 0.0, 0.058, 0.054, 0.13, 8, 0xeae2da, 0, 0, false);
      g.ball(0, 0.14, -0.005, 0.108, 0.135, 0.12, 12, 8, W);
      g.ball(0, 0.06, 0.02, 0.088, 0.085, 0.1, 10, 6, W);
      g.box(0, 0.085, 0.112, 0.03, 0.06, 0.035, 0xf4e8e0, 0, 0.55);
      g.ball(0, 0.075, 0.128, 0.018, 0.016, 0.016, 6, 4, 0xf0e2da);
      for (const s of [-1, 1]) {
        g.ball(s * 0.108, 0.115, 0, 0.018, 0.034, 0.024, 6, 4, 0xeee0d8);
        g.ball(s * 0.04, 0.134, 0.097, 0.019, 0.012, 0.01, 8, 4, 0xfcfaf6);
        g.ball(s * 0.04, 0.134, 0.104, 0.0085, 0.0085, 0.006, 6, 4, 0x2a1a10);
      }
      g.box(0, 0.035, 0.105, 0.05, 0.011, 0.016, 0x9a5048, 0, 0.8);
      g.box(0, 0.024, 0.104, 0.04, 0.009, 0.014, 0xb06058, 0, 0.8);
    });
    mk('brow', MAX, clothMat, (g) => { for (const s of [-1, 1]) g.box(s * 0.042, 0.158, 0.1, 0.046, 0.011, 0.016, W, s * 0.12); });
    mk('short', MAX, clothMat, (g) => { g.ball(0, 0.15, -0.012, 0.118, 0.14, 0.128, 10, 4, W, 0, 0.5); g.box(0, 0.08, -0.095, 0.2, 0.12, 0.05, W); });
    mk('side', MAX, clothMat, (g) => { g.ball(0, 0.145, -0.02, 0.116, 0.13, 0.126, 10, 4, W, 0, 0.42); for (const s of [-1, 1]) g.box(s * 0.105, 0.11, -0.03, 0.025, 0.08, 0.14, W); g.box(0, 0.08, -0.098, 0.18, 0.11, 0.04, W); });
    mk('curly', MAX, clothMat, (g) => { for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28; g.ball(Math.cos(a) * 0.085, 0.2 + (i % 3) * 0.015, Math.sin(a) * 0.085 - 0.02, 0.05, 0.045, 0.05, 6, 4, W); } g.ball(0, 0.24, -0.02, 0.08, 0.04, 0.08, 6, 3, W); });
    mk('bun', MAX, clothMat, (g) => { g.ball(0, 0.15, -0.015, 0.122, 0.142, 0.13, 10, 4, W, 0, 0.55); g.box(0, 0.04, -0.09, 0.2, 0.16, 0.07, W); g.ball(0, 0.27, -0.12, 0.065, 0.065, 0.065, 7, 5, W); });
    // headscarf that frames the face and falls over the shoulders
    mk('scarf', MAX, clothMat, (g) => {
      g.ball(0, 0.135, -0.022, 0.132, 0.165, 0.14, 12, 6, W, 0, 0.64);
      for (const s of [-1, 1]) g.box(s * 0.11, 0.02, -0.01, 0.04, 0.2, 0.16, W);
      g.cyl(0, -0.16, -0.015, 0.2, 0.125, 0.2, 10, W, 0, 0, false);
      g.box(0, -0.1, -0.1, 0.22, 0.2, 0.05, W);
    });
    mk('cap', MAX, clothMat, (g) => { g.cyl(0, 0.17, 0, 0.122, 0.13, 0.09, 12, W); g.box(0, 0.175, 0.135, 0.17, 0.018, 0.12, 0xb0b0b0); g.box(0, 0.05, -0.095, 0.18, 0.13, 0.05, 0x3a2a20); });
    mk('beard', MAX, clothMat, (g) => { g.ball(0, 0.04, 0.045, 0.098, 0.085, 0.085, 10, 5, W, 0.35, 1); g.box(0, 0.06, 0.1, 0.07, 0.016, 0.02, W); });
    mk('stubble', MAX, clothMat, (g) => { g.ball(0, 0.045, 0.03, 0.093, 0.08, 0.093, 10, 4, W, 0.45, 1); });
    mk('glasses', MAX, glossMat, (g) => { for (const s of [-1, 1]) { g.box(s * 0.042, 0.135, 0.118, 0.05, 0.03, 0.006, 0x101012); g.box(s * 0.098, 0.138, 0.06, 0.006, 0.008, 0.11, 0x101012); } g.box(0, 0.14, 0.118, 0.03, 0.006, 0.006, 0x101012); });
    mk('torso', MAX, clothMat, (g) => {
      const s = (z: number, w: number, y0: number, y1: number, c = 0.04) => ({ z, pts: [[-w * 0.8, y0], [w * 0.8, y0], [w, y1 - c * 2.4], [w * 0.6, y1], [-w * 0.6, y1], [-w, y1 - c * 2.4]] as [number, number][] });
      g.loft([s(-0.11, 0.15, 0.02, 0.46), s(-0.065, 0.2, 0, 0.52), s(0.055, 0.2, 0, 0.52), s(0.11, 0.15, 0.02, 0.45)], W);
      g.box(0, 0.43, 0.02, 0.19, 0.09, 0.18, 0xdedede); g.box(0, -0.015, 0, 0.3, 0.04, 0.225, 0x33291f);
      g.box(0, 0.06, 0.108, 0.012, 0.36, 0.01, 0x9a9a9a);
    });
    mk('hips', MAX, clothMat, (g) => g.box(0, -0.14, 0, 0.3, 0.16, 0.215, W, 0, 1.03, true));
    mk('uarm', MAX * 2, clothMat, (g) => { g.ball(0, 0, 0, 0.066, 0.068, 0.066, 7, 4, W); g.cyl(0, -0.27, 0, 0.049, 0.062, 0.27, 8, W, 0, 0, false); });
    mk('farm', MAX * 2, skinMat, (g) => g.cyl(0, -0.25, 0, 0.034, 0.046, 0.25, 7, W, 0, 0, false));
    mk('hand', MAX * 2, skinMat, (g) => { g.box(0, -0.33, 0.004, 0.04, 0.09, 0.075, W, 0, 1.05, true); g.box(0.022, -0.31, 0.03, 0.018, 0.05, 0.022, W, 0.4); });
    mk('thigh', MAX * 2, clothMat, (g) => g.cyl(0, -0.43, 0, 0.066, 0.09, 0.45, 8, W));
    mk('shin', MAX * 2, clothMat, (g) => g.cyl(0, -0.41, 0, 0.047, 0.065, 0.41, 8, W));
    mk('shoe', MAX * 2, clothMat, (g) => { g.box(0, -0.49, 0.045, 0.1, 0.085, 0.26, W, 0, 0.86, true); g.box(0, -0.49, 0.045, 0.104, 0.025, 0.27, 0xd8d4c8, 0, 1, true); });
    // long garments hang from the shoulders
    mk('manteau', MAX, clothMat, (g) => { g.cyl(0, -0.52, 0, 0.21, 0.16, 0.98, 12, W, 0, 0, false); for (let i = 0; i < 4; i++) g.box(0, 0.32 - i * 0.18, 0.165, 0.025, 0.025, 0.01, 0x222222); });
    mk('chador', MAX, clothMat, (g) => { g.cyl(0, -1.38, -0.01, 0.34, 0.19, 1.66, 14, W, 0, 0, false); g.ball(0, 0.36, -0.04, 0.2, 0.26, 0.2, 12, 6, W, 0, 0.5); });
    mk('coat', MAX, clothMat, (g) => { g.cyl(0, -0.3, 0, 0.2, 0.2, 0.76, 10, W, 0, 0, false); g.box(0, 0.38, 0.11, 0.16, 0.12, 0.06, W, 0, 0.7); });
    mk('gun', MAX, glossMat, (g) => { g.box(0, -0.42, 0.045, 0.035, 0.12, 0.05, 0x33302e); g.box(0, -0.56, 0.075, 0.034, 0.26, 0.055, 0x4b5257); });
    const bg = new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI / 2);
    const blob = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }), MAX);
    blob.frustumCulled = false; this.parts.blob = blob; this.n.blob = 0; this.group.add(blob);
  }
  set blobs(v: boolean) { this.parts.blob.visible = v; }

  private put(k: Part, m: THREE.Matrix4, hex?: number) {
    const i = this.n[k]++;
    if (i >= this.parts[k].instanceMatrix.count) return;
    this.parts[k].setMatrixAt(i, m);
    if (hex !== undefined) this.parts[k].setColorAt(i, this.col.setHex(hex));
  }
  private at(out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    out.makeRotationFromEuler(this.e.set(rx, ry, rz)).setPosition(x, y, z).premultiply(parent);
    return out;
  }

  render(peds: Ped[], dt: number, groundH: (x: number, z: number) => number, cam: { x: number; z: number }, far: number) {
    for (const k in this.n) this.n[k as Part] = 0;
    for (const p of peds) {
      if (Math.abs(p.x - cam.x) > far || Math.abs(p.z - cam.z) > far) continue;
      const riding = p.car;
      if (riding && !riding.spec.open) continue;
      this.pose(p, dt, !!riding || p.sit, groundH);
    }
    for (const k in this.parts) {
      const m = this.parts[k as Part];
      m.count = Math.min(this.n[k as Part], m.instanceMatrix.count);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  private pose(p: Ped, dt: number, sit: boolean, groundH: (x: number, z: number) => number) {
    const { A, B, C, D, T } = this, L = p.look, build = L.build ?? 1, dress = L.dress ?? 'none', elder = !!L.elder;
    p.phase += dt * (p.speed > 0.2 ? (3.4 + p.speed * 1.45) * (elder ? 0.8 : 1) : 1.6);
    p.fall = damp(p.fall, p.dead || p.stun > 0 ? 1 : 0, 7, dt);
    p.aim = Math.max(0, p.aim - dt); p.punch = Math.max(0, p.punch - dt * 3.2); p.talk = Math.max(0, p.talk - dt * 0.5);
    const run = Math.min(1, p.speed / 6), move = Math.min(1, p.speed / 1.4), s = Math.sin(p.phase), c = Math.cos(p.phase);
    const long = dress === 'chador' || dress === 'manteau';
    const amp = p.swim ? 0.5 : (0.45 + run * 0.5) * move * (dress === 'chador' ? 0.55 : 1);
    let hip = 0.92 + (move ? Math.abs(c) * 0.035 * move - 0.03 : Math.sin(p.phase) * 0.004);
    let y = p.y, tilt = 0;
    if (sit) { hip = 0.55; y += 0.02; }
    if (p.swim) { tilt = 1.15; hip = 0.5; y = -1.25; }
    A.makeRotationFromEuler(this.e.set(-p.fall * 1.5 + tilt, p.h, sit && p.car ? -p.car.lean : 0, 'YXZ')).setPosition(p.x, y + p.fall * 0.16, p.z);
    this.e.order = 'XYZ';
    const sc = L.size; A.scale(this.S.set(sc, sc, sc));
    const wide = (m: THREE.Matrix4) => m.multiply(T.makeScale(build, 1, 0.92 + build * 0.08));
    this.at(B, A, 0, hip, 0, sit ? 0.18 : run * 0.13 * move, s * 0.09 * move);
    const hipsM = B.clone();
    this.put('hips', wide(this.at(C, hipsM, 0, 0, 0)), L.pants);
    for (const side of [-1, 1]) {
      const sw = s * side;
      let th = -sw * amp, kn = Math.max(0, -Math.sin(p.phase + (side > 0 ? 0 : Math.PI) + 0.9)) * (0.4 + run * 1.1) * move + 0.05;
      if (p.air) { th = side > 0 ? -0.8 : 0.15; kn = 0.9; }
      if (sit) { th = -1.3; kn = 1.25; }
      this.at(C, hipsM, side * 0.082 * build, -0.05, 0, th, 0, sit ? side * 0.22 : 0);
      this.put('thigh', C, L.pants);
      this.at(D, C, 0, -0.43, 0, kn);
      this.put('shin', D, L.pants); this.put('shoe', D, L.shoes ?? 0x2a1f18);
    }
    const bend = elder ? 0.2 : 0;
    this.at(C, hipsM, 0, 0, 0, 0.02 + bend, -s * 0.16 * move);
    const torso = C.clone();
    this.put('torso', wide(C.clone()), L.shirt);
    if (dress === 'manteau') this.put('manteau', wide(this.at(D, torso, 0, 0.48, 0)), L.coat ?? L.shirt);
    else if (dress === 'chador') this.put('chador', wide(this.at(D, torso, 0, 0.5, 0, -bend * 0.6)), L.coat ?? 0x101114);
    else if (dress === 'coat' || dress === 'overall') this.put('coat', wide(this.at(D, torso, 0, 0.45, 0)), L.coat ?? L.shirt);
    const nod = p.talk > 0 ? Math.sin(p.phase * 3.1) * 0.06 : 0, turn = p.talk > 0 ? Math.sin(p.phase * 1.3) * 0.08 : 0;
    this.at(D, torso, 0, 0.6, 0.012 + bend * 0.06, -run * 0.12 * move - (p.swim ? 0.7 : 0) - bend * 0.5 + nod, turn);
    this.put('head', D, L.skin);
    if (L.style !== 'scarf' || dress !== 'chador') this.put('brow', D, L.style === 'scarf' ? 0x1c1613 : L.hair);
    if (L.style !== 'bald') this.put(L.style as Exclude<Hair, 'bald'>, D, L.hair);
    else this.put('brow', D, L.hair);
    if (L.beard === 2) this.put('beard', D, L.beardHex ?? L.hair); else if (L.beard === 1) this.put('stubble', D, L.beardHex ?? L.hair);
    if (L.glasses) this.put('glasses', D);
    const aiming = p.aim > 0 && !p.dead, armed = p.weapon !== 'fist', sleeve = L.sleeves || long || dress === 'coat' || dress === 'overall';
    const armTop = dress === 'chador' ? L.coat ?? 0x101114 : dress === 'manteau' || dress === 'coat' || dress === 'overall' ? L.coat ?? L.shirt : L.shirt;
    for (const side of [-1, 1]) {
      let up = s * side * amp * 0.95, el = -(0.18 + run * 1.15 * move), out = side * 0.09, yaw = 0;
      if (p.swim) { up = -2.4 + Math.sin(p.phase * 1.4 + (side > 0 ? 0 : 3.14)) * 1.3; el = -0.2; }
      else if (sit) { up = -0.95; el = -0.35; }
      else if (p.air) { up = -0.5; out = side * 0.7; el = -0.5; }
      else if (aiming && armed) { up = side < 0 ? -1.52 : -1.35; el = side < 0 ? -0.02 : -0.3; yaw = side < 0 ? 0 : -0.45; out = 0; }
      else if (p.punch > 0 || aiming) { const k = side < 0 ? Math.sin(p.punch * Math.PI) : 0.15; up = -0.75 - k * 0.8; el = -1.7 + k * 1.65; }
      else if (p.talk > 0) { const g = Math.sin(p.phase * 2.2 + side); up = side > 0 ? -0.55 + g * 0.18 : -0.2; el = side > 0 ? -1.25 + g * 0.25 : -0.5; out = side * 0.16; }
      else if (dress === 'chador' && !move) { up = -0.35; el = -1.35; out = side * 0.05; }
      if (sit && aiming && side < 0) { up = -1.5; el = 0; }
      this.at(C, torso, side * 0.232 * build, 0.44, 0, up, yaw, out);
      this.put('uarm', C, armTop);
      this.at(D, C, 0, -0.27, 0, el);
      this.put('farm', D, sleeve ? armTop : L.skin); this.put('hand', D, L.skin);
      if (side < 0 && armed && (aiming || p.role === 'player' || p.alert) && !p.swim) this.put('gun', D);
    }
    if (!sit && !p.swim) { A.makeTranslation(p.x, groundH(p.x, p.z) + 0.04, p.z); this.put('blob', A); }
  }
}
