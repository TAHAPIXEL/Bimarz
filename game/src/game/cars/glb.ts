import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CARS, type Kind } from './catalog';

export type TexKind = Exclude<Kind, 'moj'>;
export interface TexCar {
  geo: THREE.BufferGeometry; map: THREE.Texture; normalMap: THREE.Texture | null; mrMap: THREE.Texture | null;
  /** 0 = factory livery (instance colour ignored), 1 = multiply (light base), 2 = mix lum-shade (any base) */
  tint: 0 | 1 | 2; mixK: number;
}
export const TEX = {} as Partial<Record<TexKind, TexCar>>;
const kindCache = new Map<string, TexCar>();
const fileCache = new Map<string, Raw>();
export const TEX_READY = { ok: false };

/** Set true if a render shows the GLB fleet authored nose-toward -Z. */
const FLIP = false;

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

/** Normalised, catalog-sized geometry for one kind (cached). */
function texCarFor(kind: TexKind): TexCar | null {
  const hit = kindCache.get(kind);
  if (hit) return hit;
  const spec = MAP[kind], raw = fileCache.get(spec.file);
  if (!raw) return null;
  const car = CARS[kind as keyof typeof CARS];
  const g = raw.geo.clone();
  if (FLIP) g.rotateY(Math.PI);
  g.scale(car.W / raw.width, car.H / raw.height, car.L / raw.length);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  const t: TexCar = { geo: g, map: raw.map, normalMap: raw.normalMap, mrMap: raw.mr, tint: spec.tint, mixK: spec.mixK ?? 0 };
  kindCache.set(kind, t); TEX[kind] = t;
  return t;
}

/** Parse every registered car file and build per-kind geometry. Called once at boot. */
export async function loadGlbCars() {
  console.log('[glb] registered', Object.keys(urls).length, 'of', FILES.length);
  for (const f of FILES) {
    if (!urls[f]) { console.warn('[glb] missing url for', f); continue; }
    try { fileCache.set(f, await loadFile(f)); } catch (e) { console.warn('car model failed:', f, e); }
  }
  for (const k of Object.keys(MAP)) texCarFor(k as TexKind);
  TEX_READY.ok = Object.keys(TEX).length > 0;
  (window as unknown as { __TEX?: unknown }).__TEX = TEX;
  console.log('[glb] built', Object.keys(TEX).length, 'cars');
}
