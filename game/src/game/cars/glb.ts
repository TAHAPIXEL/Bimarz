import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CARS, type Kind } from './catalog';

export type TexKind = Exclude<Kind, 'moj'>;
export interface TexWheelDef { x: number; z: number; r: number; w: number; front: boolean; gi: number }
export interface TexCar {
  geo: THREE.BufferGeometry; map: THREE.Texture; normalMap: THREE.Texture | null; mrMap: THREE.Texture | null;
  /** 0 = factory livery (instance colour ignored), 1 = multiply (light base), 2 = mix lum-shade (any base) */
  tint: 0 | 1 | 2; mixK: number;
  /** wheels cut out of the mesh so they can spin; empty when detection fails (wheels stay baked) */
  wheelGeos: THREE.BufferGeometry[];
  wheels: TexWheelDef[];
}
export const TEX = {} as Partial<Record<TexKind, TexCar>>;
const kindCache = new Map<string, TexCar>();
const fileCache = new Map<string, Raw>();
export const TEX_READY = { ok: false };

/** kind → asset file + recolour strategy. Every uploaded GLB is used. */
const MAP: Record<string, { file: string; tint: 0 | 1 | 2; mixK?: number }> = {
  samand: { file: 'silver-sedan-car', tint: 1 },
  taxi: { file: 'silver-sedan-car', tint: 1 },
  pride: { file: 'black-car', tint: 2, mixK: 0.85 },
  saina: { file: 'black-car', tint: 2, mixK: 0.85 },
  tiba: { file: '1960s-fastback-coupe', tint: 2, mixK: 0.75 },
  paykan: { file: '1940s-classic-sedan', tint: 2, mixK: 0.7 },
  quik: { file: 'group-b-rally-car', tint: 2, mixK: 0.55 },
  p206: { file: 'jdm-tuner-sports-car', tint: 1 },
  pars: { file: 'black-sports-car', tint: 2, mixK: 0.82 },
  dena: { file: '1990s-supercar', tint: 2, mixK: 0.82 },
  shahin: { file: '1990s-supercar', tint: 2, mixK: 0.82 },
  ev: { file: 'electric-hypercar', tint: 2, mixK: 0.82 },
  cyber: { file: 'cyberpunk-sports-car', tint: 0 },
  hyper: { file: 'track-only-hypercar', tint: 0 },
  gt: { file: 'gt-race-car', tint: 0 },
  f1: { file: 'formula-race-car', tint: 0 },
  gasht: { file: 'black-and-white-police-car', tint: 0 },
};
const FILES = [...new Set(Object.values(MAP).map((m) => m.file))];

const urls: Record<string, string> = {};
/** Feed the ?url map produced by the assets glob. */
export function registerGlbUrls(list: Record<string, string>) {
  for (const f of FILES) {
    const hit = Object.entries(list).find(([p]) => p.includes('/' + f + '.glb'));
    if (hit) urls[f] = hit[1];
  }
}
/** Whether the showroom colour palette applies (factory-livery kinds get their single paint). */
export const canTint = (k: TexKind) => (MAP[k] ? MAP[k].tint !== 0 : true);
export const hasTex = (k: TexKind) => !!TEX[k];

interface Raw { geo: THREE.BufferGeometry; map: THREE.Texture; normalMap: THREE.Texture | null; mr: THREE.Texture | null; width: number; height: number; length: number }

async function loadFile(file: string): Promise<Raw> {
  const res = await fetch(urls[file]);
  if (!res.ok) throw new Error('GLB fetch ' + file);
  const buf = await res.arrayBuffer();
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (!mesh && m.isMesh && m.geometry) mesh = m; });
  if (!mesh) throw new Error('no mesh in ' + file);
  const mm: THREE.Mesh = mesh;
  mm.updateWorldMatrix(true, false);
  const g = mm.geometry.clone();
  g.applyMatrix4(mm.matrixWorld);
  // keep only drawing attributes; instance colour must own the tint
  for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'tangent'].includes(n)) g.deleteAttribute(n);
  const mat = mm.material as THREE.MeshStandardMaterial;
  if (!mat.map) throw new Error('no baseColor texture in ' + file);
  mat.map.colorSpace = THREE.SRGBColorSpace; mat.map.anisotropy = 8;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const dims = { width: bb.max.x - bb.min.x, height: bb.max.y - bb.min.y, length: bb.max.z - bb.min.z };
  g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  return { geo: g, map: mat.map, normalMap: mat.normalMap ?? null, mr: mat.roughnessMap ?? null, ...dims };
}

/** Uniform scale that keeps the model's proportions: fit the length, then never exceed a hair over catalog height/width. */
function fitScale(car: { L: number; W: number; H: number }, w: number, h: number, l: number) {
  const s = car.L / l;
  const kH = h * s > car.H * 1.06 ? (car.H * 1.06) / h : s;
  const kW = w * s > car.W * 1.12 ? (car.W * 1.12) / w : s;
  return Math.min(s, kH, kW);
}

/** Cut the four baked wheels out of an indexed mesh so they can spin. Returns null when detection is untrustworthy. */
function splitWheels(src: THREE.BufferGeometry, car: { L: number; W: number; H: number; wheel: number; fo: number; wb: number }) {
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const idx = src.getIndex();
  if (!idx) return null;
  const nV = pos.count, nT = idx.count / 3;
  const yThr = car.H * 0.42;
  let minX = 1e9, maxX = -1e9;
  for (let i = 0; i < nV; i++) { const y = pos.getY(i); if (y < yThr) { const x = pos.getX(i); if (x < minX) minX = x; if (x > maxX) maxX = x; } }
  if (minX > maxX) return null;
  const band = (maxX - minX) * 0.14;
  // seed centres from the catalog layout, then refine on real vertices
  const zf = car.L / 2 - car.fo, zr = zf - car.wb;
  const seeds = [-1, 1].flatMap((sx) => [[sx * car.W / 2, zf], [sx * car.W / 2, zr]] as [number, number][]);
  const wheels: { x: number; y: number; z: number; r: number; halfW: number; front: boolean; tris: number[] }[] = [];
  for (const [seedX, seedZ] of seeds) {
    let cx = 0, cz = 0, cy = 0, n = 0, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < nV; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (y > yThr) continue;
      if (Math.hypot(x - seedX, z - seedZ) < Math.max(0.5, car.wheel * 1.7)) { cx += x; cy += y; cz += z; n++; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (n < 40) return null;
    cx /= n; cy /= n; cz /= n;
    const r = Math.max(0.5 * (y1 - y0), car.wheel * 0.7);
    if (r < car.wheel * 0.6 || r > car.wheel * 1.6) return null;
    // half width: how far the wheel surface extends along x from its centre
    let wMax = 0;
    for (let i = 0; i < nV; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (y < yThr && Math.hypot(y - cy, z - cz) < r * 1.05) wMax = Math.max(wMax, Math.abs(x - cx));
    }
    const halfW = Math.min(Math.max(wMax, 0.09), band + 0.06);
    wheels.push({ x: cx, y: cy, z: cz, r, halfW, front: seedZ > 0, tris: [] });
  }
  if (wheels.length !== 4) return null;
  // assign triangles: a triangle belongs to a wheel when its centroid sits inside that wheel cylinder
  const body: number[] = [];
  for (let t = 0; t < nT; t++) {
    const a = idx.getX(t * 3), b = idx.getX(t * 3 + 1), c = idx.getX(t * 3 + 2);
    const gx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, gy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, gz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    let hit = -1;
    for (let wi = 0; wi < wheels.length && hit < 0; wi++) {
      const w = wheels[wi];
      if (gy > w.y + w.r * 0.78) continue;
      if (Math.hypot(gy - w.y, gz - w.z) < w.r * 1.1 && Math.abs(gx - w.x) < w.halfW + 0.03) hit = wi;
    }
    if (hit < 0) body.push(a, b, c); else wheels[hit].tris.push(a, b, c);
  }
  const totalWheel = wheels.reduce((s, w) => s + w.tris.length / 3, 0);
  if (totalWheel < nT * 0.03 || wheels.some((w) => w.tris.length / 3 < 90)) return null;
  const remap = (tris: number[]) => {
    const used = new Map<number, number>();
    const out: number[] = [];
    const grab = (i: number) => { let m = used.get(i); if (m === undefined) { m = used.size; used.set(i, m); } return m; };
    for (let k = 0; k < tris.length; k++) out.push(grab(tris[k]));
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(used.size * 3), nm = new Float32Array(used.size * 3), uv = new Float32Array(used.size * 2);
    const nrm = src.getAttribute('normal') as THREE.BufferAttribute | undefined, uva = src.getAttribute('uv') as THREE.BufferAttribute | undefined;
    let minX2 = 1e9, maxX2 = -1e9, minY2 = 1e9, maxY2 = -1e9, minZ2 = 1e9, maxZ2 = -1e9;
    for (const [orig, m] of used) {
      p[m * 3] = pos.getX(orig); p[m * 3 + 1] = pos.getY(orig); p[m * 3 + 2] = pos.getZ(orig);
      if (nrm) { nm[m * 3] = nrm.getX(orig); nm[m * 3 + 1] = nrm.getY(orig); nm[m * 3 + 2] = nrm.getZ(orig); }
      if (uva) { uv[m * 2] = uva.getX(orig); uv[m * 2 + 1] = uva.getY(orig); }
      minX2 = Math.min(minX2, p[m * 3]); maxX2 = Math.max(maxX2, p[m * 3]);
      minY2 = Math.min(minY2, p[m * 3 + 1]); maxY2 = Math.max(maxY2, p[m * 3 + 1]);
      minZ2 = Math.min(minZ2, p[m * 3 + 2]); maxZ2 = Math.max(maxZ2, p[m * 3 + 2]);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    if (nrm) g.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
    if (uva) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(out);
    g.computeBoundingBox();
    // normalise to the wheel space the fleet renders in: radius 1 about the origin, half width 0.5
    const rW = Math.max(0.5 * (maxY2 - minY2), 0.5 * (maxZ2 - minZ2), 1e-4);
    const hw = Math.max(0.5 * (maxX2 - minX2), 1e-4);
    const mx = (minX2 + maxX2) / 2, my = (minY2 + maxY2) / 2, mz = (minZ2 + maxZ2) / 2;
    g.translate(-mx, -my, -mz);
    g.scale(0.5 / hw, 1 / rW, 1 / rW);
    return { geo: g, r: rW, halfW: hw };
  };
  const geos: THREE.BufferGeometry[] = [];
  const defs: { x: number; z: number; r: number; w: number; front: boolean; gi: number }[] = [];
  wheels.forEach((w) => {
    const m = remap(w.tris);
    if (!m) return;
    geos.push(m.geo);
    defs.push({ x: w.x, z: w.z, r: w.r, w: m.halfW * 2, front: w.front, gi: geos.length - 1 });
  });
  if (geos.length !== 4) return null;
  // body without the wheels
  const bodyGeo = (() => {
    const used = new Map<number, number>();
    const out: number[] = [];
    const grab = (i: number) => { let m = used.get(i); if (m === undefined) { m = used.size; used.set(i, m); } return m; };
    for (let k = 0; k < body.length; k++) out.push(grab(body[k]));
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(used.size * 3), nm = new Float32Array(used.size * 3), uv = new Float32Array(used.size * 2);
    const nrm = src.getAttribute('normal') as THREE.BufferAttribute | undefined, uva = src.getAttribute('uv') as THREE.BufferAttribute | undefined;
    for (const [orig, m] of used) {
      p[m * 3] = pos.getX(orig); p[m * 3 + 1] = pos.getY(orig); p[m * 3 + 2] = pos.getZ(orig);
      if (nrm) { nm[m * 3] = nrm.getX(orig); nm[m * 3 + 1] = nrm.getY(orig); nm[m * 3 + 2] = nrm.getZ(orig); }
      if (uva) { uv[m * 2] = uva.getX(orig); uv[m * 2 + 1] = uva.getY(orig); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    if (nrm) g.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
    if (uva) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(out);
    return g;
  })();
  return { body: bodyGeo, geos, defs };
}

/** Normalised, catalog-sized geometry for one kind (cached). */
function texCarFor(kind: TexKind): TexCar | null {
  const hit = kindCache.get(kind);
  if (hit) return hit;
  const spec = MAP[kind], raw = fileCache.get(spec.file);
  if (!raw) return null;
  const car = CARS[kind as keyof typeof CARS];
  const g = raw.geo.clone();
  const sc = fitScale(car, raw.width, raw.height, raw.length);
  g.scale(sc, sc, sc);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  let geo = g, wheelGeos: THREE.BufferGeometry[] = [], wheelDefs: TexWheelDef[] = [];
  try {
    const split = splitWheels(g, { L: car.L, W: car.W, H: car.H, wheel: car.wheel, fo: car.design.fo, wb: car.wb });
    if (split) { geo = split.body; wheelGeos = split.geos; wheelDefs = split.defs; }
  } catch { /* keep the baked wheels */ }
  const t: TexCar = { geo, map: raw.map, normalMap: raw.normalMap, mrMap: raw.mr, tint: spec.tint, mixK: spec.mixK ?? 0, wheelGeos, wheels: wheelDefs };
  kindCache.set(kind, t); TEX[kind] = t;
  return t;
}

/** Parse every registered car file and build per-kind geometry. Called once at boot. */
export async function loadGlbCars() {
  for (const f of FILES) {
    if (!urls[f]) { console.warn('[glb] missing url for', f); continue; }
    try { fileCache.set(f, await loadFile(f)); } catch (e) { console.warn('car model failed:', f, e); }
  }
  for (const k of Object.keys(MAP)) texCarFor(k as TexKind);
  TEX_READY.ok = Object.keys(TEX).length > 0;
  let wheels = 0;
  for (const k of Object.keys(TEX)) wheels += TEX[k as TexKind]!.wheels.length;
  console.log('[glb] built', Object.keys(TEX).length, 'cars,', wheels, 'spinning wheels');
}
