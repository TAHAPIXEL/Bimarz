import * as THREE from 'three';
import { Geo, col, type V3 } from './geo';
import { facades, glowTexture, paveTexture, roadTexture, sandTexture, seaTexture, signTexture, tileTexture, type Facade } from './textures';
import { clamp, dist2, rng, smooth, type P2 } from './util';
import { groundMat, snowLambert } from './materials';

export const PITCH = 64, HALF = 256, RW = 7, SEA = -0.8;
const X0 = -1000, Z0 = -1000, STEP = 10, NX = 201, NZ = 201;

export interface AABB { x0: number; z0: number; x1: number; z1: number; h: number; y0?: number }
export interface Node { id: number; x: number; z: number; nb: number[]; res: number; until: number }
export interface Ramp { x: number; z: number; h: number; len: number; w: number; hh: number }
export interface Poi extends P2 { key: string; name: string; bg: string }

const c = (i: number) => -224 + 64 * i;
const POI_BLOCKS: Record<string, { key: string; name: string; bg: string }> = {
  '2,5': { key: 'home', name: 'چای‌خانهٔ ننه‌گلاب', bg: '#8c2f22' },
  '5,6': { key: 'behrooz', name: 'تعمیرگاه بهروز', bg: '#28416b' },
  '3,2': { key: 'guns', name: 'اسلحه و زره', bg: '#4a4a2c' },
  '5,4': { key: 'hospital', name: 'بیمارستان مرجان', bg: '#1a8f88' },
  '3,4': { key: 'police', name: 'کلانتری نیمروز', bg: '#1d3a6e' },
  '1,1': { key: 'spray1', name: 'صافکاری و رنگ', bg: '#c9603a' },
  '6,5': { key: 'spray2', name: 'صافکاری اسکله', bg: '#c9603a' },
  '4,6': { key: 'snack', name: 'سمبوسه و فلافل', bg: '#3f7f45' },
  '2,2': { key: 'tailor', name: 'خیاطی گل‌ابریشم', bg: '#7d2f57' },
  '4,2': { key: 'sadaf', name: 'رادیو نیمروز', bg: '#5a2d6e' },
};
export const pois: Record<string, Poi> = {};
for (const k in POI_BLOCKS) {
  const [i, j] = k.split(',').map(Number);
  const b = POI_BLOCKS[k];
  pois[b.key] = { ...b, x: c(i), z: c(j) + 12 };
}
pois.pier = { key: 'pier', name: 'اسکلهٔ لنج‌ها', bg: '#1a8f88', x: 150, z: 268 };
pois.caravan = { key: 'caravan', name: 'کاروانسرای متروک', bg: '#8c2f22', x: -130, z: -412 };
pois.villa = { key: 'villa', name: 'عمارت شاه‌ماهی', bg: '#8c2f22', x: 130, z: -412 };

export const PIERS: AABB[] = [
  { x0: 180, z0: 258, x1: 192, z1: 350, h: 0 },
  { x0: 226, z0: 258, x1: 238, z1: 370, h: 0 },
  { x0: -106, z0: 258, x1: -98, z1: 325, h: 0 },
];

function noise2(x: number, z: number) {
  const h = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const xi = Math.floor(x), zi = Math.floor(z), u = smooth(0, 1, x - xi), v = smooth(0, 1, z - zi);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v;
}
const DESERT_NODES: P2[] = [{ x: -256, z: -400 }, { x: 0, z: -400 }, { x: 256, z: -400 }];
/** Ring highway, bridge and the new districts around the city. */
export const RING = 300, LINK_ROWS = [-256, -64, 128, 256];
export const BRIDGE = { x: -128, z0: 263, z1: 425 };
export const STADIUM = { x: 400, z: -140 }, REFINERY = { x: -395, z: -64 }, WHEEL = { x: -205, z: 276 };
/** San Andreas geography: three cities, countryside and desert on one island (north = −z). */
export const SF = { x: -492, z: 224 }, LV = { x: 576, z: -456 }, CHILIAD = { x: -620, z: 560 };
const sfXb = [-652, -588, -524, -460, -396, -332], sfZb = [96, 160, 224, 288, 352];
const lvXb = [416, 480, 544, 608, 672, 736], lvZb = [-552, -488, -424, -360];
const CITY_RECTS: [number, number, number, number][] = [
  [-263, -263, 263, 263],       // Los Santos core
  [-668, 88, -316, 360],        // San Fierro
  [400, -568, 752, -344],       // Las Venturas
];
export function flatCity(x: number, z: number) { return CITY_RECTS.some(([a, b, c2, d]) => x > a && x < c2 && z > b && z < d); }
export function deckH(z: number) { const t = (z - BRIDGE.z0) / (BRIDGE.z1 - BRIDGE.z0); return t <= 0 || t >= 1 ? 0 : 9.5 * Math.sin(Math.PI * t) + 0.8 * t; }

/** Signed distance inside the San Andreas coastline (positive = land). */
function coast(x: number, z: number) {
  let d = Math.min((x + 900) * 0.9, (900 - x) * 0.9, (z + 880) * 0.9, (620 - z) * 1.05); // island body
  d = Math.min(d, Math.hypot(x + 820 - Math.max(0, z - 60), z - 170) - 96);            // Easter Basin bay
  d = Math.min(d, Math.hypot(x - 820, z + 620) - 120);                                 // north-east cove
  d = Math.min(d, Math.hypot(x + 700, z + 640) - 130);                                 // Tierra Robada cove
  if (Math.abs(x + 128) < 60 && z > 264 && z < 640) d = Math.min(d, Math.abs(x + 128) - 52); // lagoon channel under the pearl bridge
  d += (noise2(x / 90 + 3, z / 90 + 7) - 0.5) * 90;                                    // winding coast
  return d;
}
function rawHeight(x: number, z: number) {
  if (flatCity(x, z)) return 0.15;
  const land = coast(x, z);
  let h = 0;
  if (land > 0) {
    const n = noise2(x / 55 + 9, z / 55 + 4) * 0.7 + noise2(x / 22, z / 22) * 0.3;
    const desert = smooth(-160, -320, z) * smooth(180, 340, x);                       // Bone County plateau
    h = 1.6 + n * 7 + desert * (7 + noise2(x / 31, z / 41) * 6);
    h += smooth(150, 60, Math.hypot(x - CHILIAD.x + 40, z - CHILIAD.z) * 0.8) * (170 + noise2(x / 40, z / 40) * 26); // Mount Chiliad
    h += smooth(110, 30, Math.hypot(x + 520, z - 400)) * 42;                          // Whetstone hills
    h += smooth(120, 40, Math.hypot(x + 830, z + 210)) * 30;                          // Tierra Robada ridge
    h += smooth(130, 50, Math.hypot(x - 820, z + 130)) * 24;                          // El Castillo del Diablo hills
    let rd = 999;
    if (z < -250) for (const lx of [-256, 0, 256, -588, 416, 736]) if (z > -410) rd = Math.min(rd, Math.abs(x - lx));
    if (Math.abs(x) < 266) rd = Math.min(rd, Math.abs(z + 400));
    rd = Math.min(rd, Math.abs(x + 588) < 700 && z > -410 ? Math.abs(x + 588) : 999, Math.abs(z + 400) < 999 && x < -253 && x > -660 ? Math.abs(z + 400) : 999);
    rd = Math.min(rd, Math.abs(z + 256) < 999 && x > 253 && x < 744 ? Math.abs(z + 256) : 999);
    rd = Math.min(rd, (x > 250 && (Math.abs(x - 416) < 700 || Math.abs(x - 736) < 700)) ? Math.min(Math.abs(x - 416), Math.abs(x - 736)) : 999);
    for (const p of [pois.caravan, pois.villa]) rd = Math.min(rd, Math.max(0, Math.max(Math.abs(x - p.x) - 28, Math.abs(z - p.z + 30) - 28)));
    if (z > -310 && z < 266) rd = Math.min(rd, Math.abs(Math.abs(x) - RING));
    if (Math.abs(x) < 310) rd = Math.min(rd, Math.abs(z + RING));
    for (const [a, b, c2, d] of CITY_RECTS.slice(1)) rd = Math.min(rd, Math.max(0, Math.max(a - x, x - c2, b - z, z - d)) - 6);
    rd = Math.min(rd, Math.max(0, Math.hypot((x - STADIUM.x) / 1.15, z - STADIUM.z) - 58), Math.max(0, Math.max(Math.abs(x - REFINERY.x) - 52, Math.abs(z - REFINERY.z) - 46)));
    if (Math.abs(z - STADIUM.z) < 10 && x > RING && x < STADIUM.x) rd = Math.min(rd, Math.abs(z - STADIUM.z));
    h *= smooth(12, 46, rd);
  } else h = -1.5 - smooth(0, 60, -land) * 7;                                        // seabed slopes below sea level
  h = Math.max(h, -9);
  const isl = Math.hypot(x + 150, z - 440);
  return Math.max(h, 6 - isl * 0.16);
}

export class World {
  group = new THREE.Group();
  nodes: Node[] = [];
  ramps: Ramp[] = [];
  parking: { x: number; z: number; h: number }[] = [];
  pearls: P2[] = [];
  map!: HTMLCanvasElement;
  mapX0 = X0; mapZ0 = Z0; mapW = 2000; mapH = 2000;
  private hash = new Map<number, AABB[]>();
  all: AABB[] = [];
  private grid = new Float32Array(NX * NZ);
  private chunks = new Map<string, { x: number; z: number; props: Geo; fac: Partial<Record<Facade, Geo>> }>();
  private meshes: { m: THREE.Mesh; x: number; z: number }[] = [];
  private glowMats: THREE.MeshLambertMaterial[] = [];
  private lampMat!: THREE.MeshBasicMaterial;
  private seaTex!: THREE.Texture;
  private lampGeo = new Geo();
  private pave = new Geo();
  private signs = new Geo();
  private signList: { text: string; bg: string }[] = Object.values(pois).map((p) => ({ text: p.name, bg: p.bg }));

  constructor() {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) this.grid[j * NX + i] = rawHeight(X0 + i * STEP, Z0 + j * STEP);
    this.buildGraph();
    this.buildTerrain();
    this.buildRoads();
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) this.block(i, j);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) this.sfBlock(i, j);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) this.lvBlock(i, j);
    this.streets();
    this.outskirts();
    this.finish();
    this.drawMap();
  }

  // ───────── queries ─────────
  terrainH(x: number, z: number) {
    const fx = clamp((x - X0) / STEP, 0, NX - 1.001), fz = clamp((z - Z0) / STEP, 0, NZ - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, g = this.grid, k = j * NX + i;
    const a = g[k], b = g[k + 1], d = g[k + NX], e = g[k + NX + 1];
    return u + v < 1 ? a + u * (b - a) + v * (d - a) : e + (1 - u) * (d - e) + (1 - v) * (b - e);
  }
  onRoad(x: number, z: number) {
    if (Math.abs(x) <= 263 && Math.abs(z) <= 263) {
      return Math.abs(x - Math.round(x / PITCH) * PITCH) < RW || Math.abs(z - Math.round(z / PITCH) * PITCH) < RW;
    }
    if (z < -260 && z > -407 && ([-256, 0, 256].some((l) => Math.abs(x - l) < RW) || (Math.abs(z + 400) < RW && Math.abs(x) < 263))) return true;
    const ax = Math.abs(x);
    if (Math.abs(ax - RING) < RW && z > -RING - RW && z < 263) return true;
    if (Math.abs(z + RING) < RW && ax < RING + RW) return true;
    if (ax > 255 && ax < RING && LINK_ROWS.some((r) => Math.abs(z - r) < RW)) return true;
    if (Math.abs(x - BRIDGE.x) < RW && z > 255 && z < BRIDGE.z1 + 4) return true;
    if (Math.abs(z - STADIUM.z) < RW && x > RING && x < STADIUM.x - 50) return true;
    if (Math.abs(z - REFINERY.z) < RW && x < -RING && x > REFINERY.x + 40) return true;
    // San Fierro grid + Tierra Robada highway
    if (Math.abs(x + 492) < 184 && Math.abs(z - 224) < 144) {
      if (Math.abs(z - Math.round(z / 64) * 64) < RW || Math.abs(x - Math.round(x / 64) * 64) < RW) return true;
    }
    if (Math.abs(x + 588) < RW && z > -407 && z < 100) return true;
    if (Math.abs(z + 400) < RW && x > -660 && x < -253) return true;
    if (Math.abs(z - 128) < RW && x > -660 && x < -290) return true;
    // Las Venturas grid + desert connectors
    if (x > 392 && x < 760 && Math.abs(z + 456) < 120) {
      if (Math.abs(z - Math.round(z / 64) * 64) < RW || Math.abs(x - Math.round(x / 64) * 64) < RW) return true;
    }
    if (Math.abs(z + 256) < RW && x > 253 && x < 744) return true;
    if ((Math.abs(x - 416) < RW || Math.abs(x - 736) < RW) && z > -568 && z < -249) return true;
    return false;
  }
  groundH(x: number, z: number, deck = true) {
    let h: number;
    if (flatCity(x, z)) h = this.onRoad(x, z) ? 0 : 0.15;
    else {
      h = this.terrainH(x, z);
      if (z > 258) for (const p of PIERS) if (x > p.x0 && x < p.x1 && z < p.z1) h = Math.max(h, 0.1);
      if (deck && Math.abs(x - BRIDGE.x) < 8.2 && z > BRIDGE.z0 && z < BRIDGE.z1) h = Math.max(h, deckH(z) + 0.06);
    }
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z;
      if (dx * dx + dz * dz > 200) continue;
      const s = Math.sin(r.h), k = Math.cos(r.h), al = dx * s + dz * k, sd = dx * k - dz * s;
      if (Math.abs(al) < r.len / 2 && Math.abs(sd) < r.w / 2) h = Math.max(h, (al / r.len + 0.5) * r.hh);
    }
    return h;
  }
  addBox(x0: number, z0: number, x1: number, z1: number, h: number, y0?: number) {
    const b: AABB = { x0, z0, x1, z1, h, y0 };
    this.all.push(b);
    for (let i = Math.floor(x0 / 16); i <= Math.floor(x1 / 16); i++)
      for (let j = Math.floor(z0 / 16); j <= Math.floor(z1 / 16); j++) {
        const k = i * 1000 + j;
        const l = this.hash.get(k);
        if (l) l.push(b); else this.hash.set(k, [b]);
      }
  }
  /** Pushes a circle out of buildings; calls hit(nx,nz) for each contact. */
  resolve(p: P2, r: number, hit?: (nx: number, nz: number) => void, y = 0) {
    const i0 = Math.floor((p.x - r) / 16), i1 = Math.floor((p.x + r) / 16), j0 = Math.floor((p.z - r) / 16), j1 = Math.floor((p.z + r) / 16);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.hash.get(i * 1000 + j);
      if (!l) continue;
      for (const b of l) {
        if (b.y0 !== undefined && (y + 1.3 < b.y0 || y > b.h)) continue;
        const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
        let dx = p.x - cx, dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d < 1e-5) {
          const e = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = e.indexOf(Math.min(...e));
          dx = m === 0 ? -1 : m === 1 ? 1 : 0; dz = m === 2 ? -1 : m === 3 ? 1 : 0;
          p.x += dx * (e[m] + r); p.z += dz * (e[m] + r);
        } else { dx /= d; dz /= d; p.x += dx * (r - d); p.z += dz * (r - d); }
        hit?.(dx, dz);
      }
    }
  }
  /** Returns free fraction 0..1 of a 3D segment against buildings and terrain. */
  trace(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, step = 1.2) {
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.ceil(L / step);
    for (let k = 1; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
      const l = this.hash.get(Math.floor(x / 16) * 1000 + Math.floor(z / 16));
      if (l) for (const b of l) if (y < b.h && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return (k - 1) / n;
      if (!flatCity(x, z)) if (y < this.terrainH(x, z)) return (k - 1) / n;
    }
    return 1;
  }
  nearestNode(p: P2) {
    let b = this.nodes[0], bd = 1e9;
    for (const n of this.nodes) { const d = dist2(n, p); if (d < bd) { bd = d; b = n; } }
    return b;
  }
  path(from: number, to: number): number[] {
    const prev = new Int16Array(this.nodes.length).fill(-1), cost = new Float32Array(this.nodes.length).fill(1e9);
    const open = [from]; cost[from] = 0;
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[bi]]) bi = i;
      const u = open.splice(bi, 1)[0];
      if (u === to) break;
      for (const v of this.nodes[u].nb) {
        const d = cost[u] + dist2(this.nodes[u], this.nodes[v]);
        if (d < cost[v]) { cost[v] = d; prev[v] = u; if (!open.includes(v)) open.push(v); }
      }
    }
    const out = [to];
    while (out[0] !== from && prev[out[0]] >= 0) out.unshift(prev[out[0]]);
    return out;
  }
  district(p: P2) {
    // San Andreas region names (north = −z)
    if (Math.hypot(p.x - WHEEL.x, p.z - WHEEL.z) < 40) return 'سنتا ماریا بیچ';
    if (Math.abs(p.z - 440) < 40 && Math.abs(p.x + 150) < 40) return 'جزیرهٔ فانوس';
    if (Math.abs(p.x - BRIDGE.x) < 10 && p.z > 263 && p.z < BRIDGE.z1) return 'پل مروارید';
    if (Math.hypot(p.x - STADIUM.x, p.z - STADIUM.z) < 80) return 'لس سانتوس فوروم';
    if (Math.abs(p.x - REFINERY.x) < 70 && Math.abs(p.z - REFINERY.z) < 60) return 'ایستر بیسین';
    if (Math.hypot(p.x - CHILIAD.x, p.z - CHILIAD.z) < 230) return p.z > 640 && p.x < -760 ? 'انجل پاین' : 'ماونت چیلیاد';
    // San Fierro
    if (p.x > -668 && p.x < -316 && p.z > 88 && p.z < 360) {
      if (p.z < 160) return p.x > -492 ? 'گارسیا' : 'کوئینز';
      if (p.z > 288) return 'کالتن هایتس';
      return p.x > -492 ? 'دوهرتی' : 'فایننشال';
    }
    // Las Venturas
    if (p.x > 400 && p.x < 752 && p.z > -568 && p.z < -344) {
      if (Math.abs(p.x - 576) < 64) return 'استریپ لاس بنتوراس';
      return p.x < 576 ? 'اولد ونچراس' : 'ردسندز';
    }
    if ((Math.abs(Math.abs(p.x) - RING) < 14 && p.z < 266) || (Math.abs(p.z + RING) < 14 && Math.abs(p.x) < 314)) return 'بزرگراه کمربندی';
    if (Math.abs(p.x + 588) < 14 && p.z < 100) return 'تیرا روبادا';
    if (Math.abs(p.z + 400) < 14 && p.x < -253) return 'تیرا روبادا';
    if (Math.abs(p.z + 256) < 14 && p.x > 253) return 'بزرگراه کمربندی';
    if ((Math.abs(p.x - 416) < 14 || Math.abs(p.x - 736) < 14) && p.z < -249) return 'بزرگراه کمربندی';
    if (p.x > -668 && p.x < -316 && p.z > -420 && p.z <= 88) return 'تیرا روبادا';
    if (p.x < -316 && !flatCity(p.x, p.z)) return p.z > 88 ? (p.z > 380 ? 'فلینت کانتی' : 'انجل پاین') : 'تیرا روبادا';
    if (p.z < -344 && p.x > 253) return 'بون کانتی';
    if (p.z > 263) return p.x > 320 ? 'پالومینو کریک' : 'سنتا ماریا بیچ';
    if (Math.abs(p.x) > 275 || p.z < -275) return 'رد کانتی';
    const i = clamp(Math.floor((p.x + 256) / 64), 0, 7), j = clamp(Math.floor((p.z + 256) / 64), 0, 7);
    return { old: 'گنتون', mid: 'داون‌تاون لوس سانتوس', sea: 'ورونا بیچ', port: 'اوکین داکس', home: 'ایدلوود' }[this.zone(i, j)];
  }
  private zone(i: number, j: number): 'old' | 'mid' | 'sea' | 'port' | 'home' {
    if (j <= 1) return 'home';
    if (i >= 6) return 'port';
    if (j >= 6) return 'sea';
    return i <= 2 ? 'old' : 'mid';
  }

  // ───────── building ─────────
  private chunk(x: number, z: number) {
    const i = Math.floor(x / 128), j = Math.floor(z / 128), k = i + ',' + j;
    let g = this.chunks.get(k);
    if (!g) this.chunks.set(k, (g = { x: i * 128 + 64, z: j * 128 + 64, props: new Geo(), fac: {} }));
    return g;
  }
  private fac(x: number, z: number, f: Facade) {
    const g = this.chunk(x, z);
    return (g.fac[f] ??= new Geo());
  }
  private buildGraph() {
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) {
      const id = j * 9 + i, nb: number[] = [];
      if (i > 0) nb.push(id - 1);
      if (i < 8) nb.push(id + 1);
      if (j > 0) nb.push(id - 9);
      if (j < 8) nb.push(id + 9);
      this.nodes.push({ id, x: -256 + 64 * i, z: -256 + 64 * j, nb, res: 0, until: 0 });
    }
    DESERT_NODES.forEach((p, k) => {
      const id = 81 + k, top = k * 4;
      const nb = [top];
      if (k > 0) nb.push(id - 1);
      if (k < 2) nb.push(id + 1);
      this.nodes[top].nb.push(id);
      this.nodes.push({ id, ...p, nb, res: 0, until: 0 });
    });
    const N = this.nodes, find = (x: number, z: number) => { const f = N.find((n) => n.x === x && n.z === z); if (f) return f.id; N.push({ id: N.length, x, z, nb: [], res: 0, until: 0 }); return N.length - 1; };
    const link = (a: number, b: number) => { if (!N[a].nb.includes(b)) N[a].nb.push(b); if (!N[b].nb.includes(a)) N[b].nb.push(a); };
    const unlink = (a: number, b: number) => { N[a].nb = N[a].nb.filter((n) => n !== b); N[b].nb = N[b].nb.filter((n) => n !== a); };
    const top = [-256, 0, 256].map((x, k) => { const n = find(x, -RING); unlink(k * 4, 81 + k); link(k * 4, n); link(n, 81 + k); return n; });
    const cW = find(-RING, -RING), cE = find(RING, -RING);
    link(cW, top[0]); link(top[0], top[1]); link(top[1], top[2]); link(top[2], cE);
    for (const s of [-1, 1]) {
      let prev = s < 0 ? cW : cE;
      for (const z of LINK_ROWS) { const n = find(s * RING, z), j = (z + 256) / 64; link(prev, n); link(n, j * 9 + (s < 0 ? 0 : 8)); prev = n; }
    }
    link(find(BRIDGE.x, BRIDGE.z1), 8 * 9 + 2);
    // San Fierro grid (5×4 blocks) + Tierra Robada highway
    const sfX = sfXb, sfZ = sfZb;
    const sfIds = sfZ.map((z) => sfX.map((x) => find(x, z)));
    for (let jz = 0; jz < sfIds.length; jz++) for (let ix = 0; ix < sfIds[jz].length; ix++) {
      if (ix > 0) link(sfIds[jz][ix], sfIds[jz][ix - 1]);
      if (jz > 0) link(sfIds[jz][ix], sfIds[jz - 1][ix]);
    }
    link(sfIds[1][5], find(-300, 128));                     // east into the ring
    link(sfIds[0][1], find(-588, -400));                    // north onto the highway
    link(find(-588, -400), 81);                             // → desert west road (x=-256)
    // Las Venturas grid (5×3 blocks) + connectors
    const lvX = lvXb, lvZ = lvZb;
    const lvIds = lvZ.map((z) => lvX.map((x) => find(x, z)));
    for (let jz = 0; jz < lvIds.length; jz++) for (let ix = 0; ix < lvIds[jz].length; ix++) {
      if (ix > 0) link(lvIds[jz][ix], lvIds[jz][ix - 1]);
      if (jz > 0) link(lvIds[jz][ix], lvIds[jz - 1][ix]);
    }
    const e256 = find(744, -256);
    link(e256, find(300, -256)); link(e256, lvIds[3][5]); link(lvIds[3][0], find(416, -256)); link(find(416, -256), find(300, -256));
    const r = rng(5);
    for (let a = 0; a < 81; a++) for (const b of this.nodes[a].nb) {
      if (b > 80 || r() > 0.55) continue;
      const A = this.nodes[a], B = this.nodes[b], dx = (B.x - A.x) / 64, dz = (B.z - A.z) / 64, t = 18 + r() * 28;
      this.parking.push({ x: A.x + dx * t - dz * 5.9, z: A.z + dz * t + dx * 5.9, h: Math.atan2(dx, dz) });
    }
  }
  private buildTerrain() {
    const pos = new Float32Array(NX * NZ * 3), cl = new Float32Array(NX * NZ * 3), uv = new Float32Array(NX * NZ * 2), idx: number[] = [];
    const C = new THREE.Color(), D = new THREE.Color();
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, x = X0 + i * STEP, z = Z0 + j * STEP, h = this.grid[k];
      const inside = flatCity(x, z);
      pos.set([x, inside ? -0.6 : h - 0.02, z], k * 3);
      uv.set([x / 14, z / 14], k * 2);
      const n = noise2(x / 18, z / 18);
      if (z > 262) C.setHex(h < -1.2 ? 0x8fb79c : 0xecd29c);
      else if (h > 60) { const rock = noise2(x / 30, z / 30); C.setHex(rock > 0.5 ? 0x6e6157 : 0x8a7a6a); if (h > 120) C.setHex(0xcfd6d8); } // Chiliad rock & snowcap
      else if (h > 8 && x > 120 && z < -120) { const dune = noise2(x / 26, z / 26); C.setHex(dune > 0.55 ? 0xe3c48f : 0xd9b478); }        // Bone County sand
      else if (z > 120 || x < -120) { const grass = noise2(x / 24, z / 24); C.setHex(grass > 0.5 ? 0x7e9a52 : 0x93a85c); }                 // Flint / Red County green
      else {
        const band = Math.sin(h * 0.75 + n * 2.2);
        C.setHex(h < 2 ? 0xd3a06a : band > 0.45 ? 0xb14a2f : band > -0.2 ? 0xd98e48 : band > -0.7 ? 0xc7683c : 0xead7b0);
      }
      D.setHex(0xb87a4c); C.lerp(D, n * 0.3);
      cl.set([C.r, C.g, C.b], k * 3);
      if (i < NX - 1 && j < NZ - 1) idx.push(k, k + NX, k + 1, k + NX + 1, k + 1, k + NX);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, groundMat({ map: sandTexture(), vertexColors: true, rough: 0.95, refl: false, env: 0.35 }));
    m.receiveShadow = true; m.layers.set(2);
    this.group.add(m);

    this.seaTex = seaTexture(); this.seaTex.repeat.set(90, 70);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3000), new THREE.MeshStandardMaterial({ map: this.seaTex, transparent: true, opacity: 0.88, roughness: 0.07, metalness: 0.08, envMapIntensity: 1.15, color: 0xffffff }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, SEA, -80); sea.layers.set(2);
    this.group.add(sea);
  }
  private buildRoads() {
    const seg = new Geo(), plain = new Geo(), W = 0xffffff;
    const uv = (l: number): [[number, number], [number, number], [number, number], [number, number]] => [[0, 0], [1, 0], [1, l], [0, l]];
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) {
      const x = -256 + 64 * i, z = -256 + 64 * j;
      plain.flat(x - 7, z - 7, x + 7, z + 7, 0.02, 0x55575b);
      if (j < 8) seg.flat(x - 7, z + 7, x + 7, z + 57, 0.02, W, uv(1));
      if (i < 8) seg.quad([x + 7, 0.02, z + 7], [x + 57, 0.02, z + 7], [x + 57, 0.02, z - 7], [x + 7, 0.02, z - 7], col(W), [[1, 0], [1, 1], [0, 1], [0, 0]]);
    }
    const long = new Geo();
    for (const x of [-256, 0, 256]) { long.flat(x - 7, -393, x + 7, -263, 0.06, W, uv(2.6)); plain.flat(x - 7, -407, x + 7, -393, 0.06, 0x55575b); }
    for (const x of [-256, 0]) long.quad([x + 7, 0.06, -393], [x + 249, 0.06, -393], [x + 249, 0.06, -407], [x + 7, 0.06, -407], col(W), [[1, 0], [1, 4.8], [0, 4.8], [0, 0]]);
    const add = (g: Geo, map?: THREE.Texture) => {
      const m = new THREE.Mesh(g.build(), groundMat({ map: map ?? null, vertexColors: true, rough: 0.8, refl: true, env: 0.5 }));
      m.receiveShadow = true; m.layers.set(2); this.group.add(m);
    };
    // ring highway, link roads and the bridge deck
    const ew = (z: number, x0: number, x1: number, y = 0.06) => long.quad([x0, y, z + 7], [x1, y, z + 7], [x1, y, z - 7], [x0, y, z - 7], col(W), [[1, 0], [1, (x1 - x0) / 50], [0, (x1 - x0) / 50], [0, 0]]);
    const ns = (x: number, z0: number, z1: number, y = 0.06) => long.flat(x - 7, z0, x + 7, z1, y, W, uv((z1 - z0) / 50));
    const pad = (x: number, z: number) => plain.flat(x - 7, z - 7, x + 7, z + 7, 0.075, 0x55575b);
    for (const s of [-1, 1]) {
      const x = s * RING, stops = [-RING, ...LINK_ROWS];
      for (let i = 0; i < stops.length - 1; i++) ns(x, stops[i] + 7, stops[i + 1] - 7);
      for (const z of stops) pad(x, z);
      for (const z of LINK_ROWS) ew(z, s < 0 ? -RING + 7 : 263, s < 0 ? -263 : RING - 7, 0.05);
    }
    for (const [a, b] of [[-RING, -256], [-256, 0], [0, 256], [256, RING]]) ew(-RING, a + 7, b - 7);
    for (const x of [-256, 0, 256]) pad(x, -RING);
    ew(STADIUM.z, RING + 7, STADIUM.x - 50); ew(REFINERY.z, REFINERY.x + 40, -RING - 7);
    // San Fierro + Las Venturas street grids
    const grid = (xs: number[], zs: number[], plainX0: number, plainX1: number, plainZ0: number, plainZ1: number) => {
      for (const z of zs) { pad(xs[0], z); for (const x of xs.slice(0, -1)) ew(z, x + 7, xs[xs.indexOf(x) + 1] - 7); }
      for (const x of xs) { for (const z of zs.slice(0, -1)) ns(x, z + 7, zs[zs.indexOf(z) + 1] - 7); pad(x, zs[0]); pad(x, zs[zs.length - 1]); }
      plain.flat(plainX0, plainZ0, plainX1, plainZ1, 0.03, 0x55575b);
    };
    grid(sfXb, sfZb, -668, 88, -316, 360);
    grid(lvXb, lvZb, 400, -568, 752, -344);
    // inter-city highways
    ns(-588, -400, 96); ew(-400, -652, -263);
    for (const x of [-652, -588]) pad(x, -400); pad(-588, 96);
    ew(-256, 307, 744); ns(416, -568, -249); ns(736, -568, -249);
    pad(416, -256); pad(736, -256); pad(416, -568); pad(736, -568);
    add(seg, roadTexture(true)); add(long, roadTexture(false)); add(plain);
    const deck = new Geo(), n = 54;
    for (let i = 0; i < n; i++) {
      const z0 = BRIDGE.z0 - 8 + (i / n) * (BRIDGE.z1 - BRIDGE.z0 + 8), z1 = BRIDGE.z0 - 8 + ((i + 1) / n) * (BRIDGE.z1 - BRIDGE.z0 + 8), y0 = deckH(z0) + 0.06, y1 = deckH(z1) + 0.06, v0 = (z0 - 255) / 50, v1 = (z1 - 255) / 50;
      deck.quad([BRIDGE.x - 7, y0, z0], [BRIDGE.x + 7, y0, z0], [BRIDGE.x + 7, y1, z1], [BRIDGE.x - 7, y1, z1], col(W), [[0, v0], [1, v0], [1, v1], [0, v1]]);
      deck.quad([BRIDGE.x - 7, y1, z1], [BRIDGE.x + 7, y1, z1], [BRIDGE.x + 7, y0, z0], [BRIDGE.x - 7, y0, z0], col(0x8f9396), [[0, 0], [0, 0], [0, 0], [0, 0]]);
    }
    const dm = new THREE.Mesh(deck.build(), groundMat({ map: roadTexture(false), vertexColors: true, rough: 0.8, refl: false, env: 0.5, side: THREE.DoubleSide })); dm.receiveShadow = true; this.group.add(dm);
  }

  private palm(x: number, z: number, h: number, seed: number, y = 0.15) {
    const g = this.chunk(x, z).props, r = rng(seed), lx = (r() - 0.5) * 0.8, lz = (r() - 0.5) * 0.8;
    g.cyl(x, y, z, 0.26, 0.2, h * 0.5, 6, 0x8a6a4a, lx, lz, false);
    g.cyl(x + lx, y + h * 0.5, z + lz, 0.2, 0.15, h * 0.5, 6, 0x9a7a55, lx * 1.4, lz * 1.4, false);
    const tx = x + lx * 2.4, tz = z + lz * 2.4, ty = y + h;
    g.ball(tx, ty - 0.35, tz, 0.4, 0.4, 0.4, 5, 3, 0xc77a2c);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r(), L = 2.5 + r() * 0.8, s = Math.sin(a), k = Math.cos(a), w = 0.42;
      const hx = i % 2 ? 0x4e8f4a : 0x3c7a45;
      const p = (d: number, yy: number, o: number): V3 => [tx + s * d + k * o, ty + yy, tz + k * d - s * o];
      const q = [p(0, 0.05, -0.1), p(0, 0.05, 0.1), p(L * 0.55, 0.6, w), p(L * 0.55, 0.6, -w)] as const;
      g.quad(q[0], q[1], q[2], q[3], col(hx)); g.quad(q[3], q[2], q[1], q[0], col(0x5c9a4e));
      g.tri(q[3], q[2], p(L, -0.7, 0), col(hx)); g.tri(p(L, -0.7, 0), q[2], q[3], col(0x5c9a4e));
    }
    this.addBox(x - 0.25, z - 0.25, x + 0.25, z + 0.25, h);
  }
  private tree(x: number, z: number, seed: number, y = 0.15) {
    const g = this.chunk(x, z).props, r = rng(seed), h = 2 + r();
    g.cyl(x, y, z, 0.24, 0.16, h, 5, 0x6e4c33, 0, 0, false);
    const bloom = r() > 0.65;
    for (let i = 0; i < 3; i++) g.ball(x + (r() - 0.5) * 1.8, y + h + 0.6 + r(), z + (r() - 0.5) * 1.8, 1.3 + r() * 0.5, 1 + r() * 0.4, 1.3 + r() * 0.5, 6, 4, bloom && i ? 0xc43a7c : i ? 0x4c8a44 : 0x3a7440);
    this.addBox(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 4);
  }
  private badgir(x: number, y: number, z: number, h: number, s: number) {
    const g = this.chunk(x, z).props;
    g.box(x, y, z, s, h, s, 0xd9b182);
    g.box(x, y + h, z, s * 1.15, 0.3, s * 1.15, 0xf0d7b0);
    for (let i = -1; i <= 1; i++) {
      const o = i * s * 0.28;
      for (const d of [-1, 1]) {
        g.box(x + o, y + h * 0.5, z + d * s * 0.5, s * 0.15, h * 0.42, 0.08, 0x4b2f20);
        g.box(x + d * s * 0.5, y + h * 0.5, z + o, 0.08, h * 0.42, s * 0.15, 0x4b2f20);
      }
    }
    g.box(x, y + h + 0.3, z, s * 0.8, 0.4, s * 0.8, 0xd9b182);
  }
  private building(x: number, z: number, w: number, d: number, h: number, f: Facade, tint: number, shop: boolean, r: () => number) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, base = 0.15;
    let y = base;
    if (shop) { this.fac(x, z, 'shop').walls(x0 - 0.15, z0 - 0.15, x1 + 0.15, z1 + 0.15, y, y + 4, 24, 4, 0xffffff, Math.floor(r() * 8) / 8); y += 4; }
    this.fac(x, z, f).walls(x0, z0, x1, z1, y, base + h, 12, 12, tint, Math.floor(r() * 4) / 4);
    const g = this.chunk(x, z).props, top = base + h, rc = f === 'glass' ? 0x9fa9a5 : f === 'metal' ? 0x8b9a97 : 0xd8c3a0;
    if (shop) g.box(x, y - 0.2, z, w + 0.9, 0.22, d + 0.9, 0xeadfc8);
    g.flat(x0, z0, x1, z1, top, rc);
    const pw = 0.3, ph = 0.8, pc = f === 'mud' ? 0xcfa678 : 0xe9dfca;
    g.box(x, top, z0 + pw / 2, w + 0.2, ph, pw, pc); g.box(x, top, z1 - pw / 2, w + 0.2, ph, pw, pc);
    g.box(x0 + pw / 2, top, z, pw, ph, d, pc); g.box(x1 - pw / 2, top, z, pw, ph, d, pc);
    if (f === 'metal') { const e = col(0x7f8f8d), a = x0 + 0.4, b = x1 - 0.4, c0 = z0 + 0.4, c1 = z1 - 0.4, y1 = top + 2.6; g.hex([[a, top, c0], [b, top, c0], [b, top, c1], [a, top, c1]], [[a, y1, z - 0.6], [b, y1, z - 0.6], [b, y1, z + 0.6], [a, y1, z + 0.6]], e); }
    else {
      const rx = () => x + (r() - 0.5) * (w - 4), rz = () => z + (r() - 0.5) * (d - 4);
      g.box(rx(), top, rz(), 2.6, 2.4, 2.6, pc);
      if (r() > 0.4) g.cyl(rx(), top, rz(), 0.8, 0.8, 1.7, 8, r() > 0.5 ? 0x3b6fa0 : 0xe8e4d8);
      if (r() > 0.4) g.box(rx(), top, rz(), 1.6, 1, 1.1, 0xb9beb8);
      if (h > 34) { g.cyl(x, top, z, 0.15, 0.05, 9, 4, 0xb5432e); }
    }
    this.addBox(x0, z0, x1, z1, base + h);
  }
  private lamp(x: number, z: number, dx: number, dz: number) {
    const g = this.chunk(x, z).props;
    g.cyl(x, 0.1, z, 0.1, 0.06, 6, 5, 0x3d5a5c, 0, 0, false);
    g.bar([x, 6, z], [x + dx * 2, 6.3, z + dz * 2], 0.05, 0x3d5a5c);
    g.box(x + dx * 2, 6.15, z + dz * 2, 0.5, 0.16, 0.5, 0xffe2a0, 0, 1, true);
    const cx = x + dx * 3, cz = z + dz * 3;
    this.lampGeo.flat(cx - 7, cz - 7, cx + 7, cz + 7, 0.2, 0xffb45a, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  private sign(x: number, y: number, z: number, w: number, idx: number) {
    const n = this.signList.length, v1 = 1 - idx / n, v0 = 1 - (idx + 1) / n, h = w / 8;
    this.signs.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], col(0xffffff), [[0, v0], [1, v0], [1, v1], [0, v1]]);
    this.signs.quad([x + w / 2, y, z - 0.1], [x - w / 2, y, z - 0.1], [x - w / 2, y + h, z - 0.1], [x + w / 2, y + h, z - 0.1], col(0xffffff), [[0, v0], [1, v0], [1, v1], [0, v1]]);
  }
  private block(i: number, j: number) {
    const cx = c(i), cz = c(j), zone = this.zone(i, j), r = rng(i * 91 + j * 17 + 3), seed = () => Math.floor(r() * 1e6);
    const pv = this.pave;
    const tint = { old: 0xd9b88c, mid: 0xd6d2c8, sea: 0xf2e3c6, port: 0xaeb0a8, home: 0xddcaa8 }[zone];
    const u = 50 / 4;
    pv.flat(cx - 25, cz - 25, cx + 25, cz + 25, 0.15, tint, [[0, 0], [u, 0], [u, u], [0, u]]);
    pv.walls(cx - 25, cz - 25, cx + 25, cz + 25, 0, 0.15, 4, 4, 0xf5efe2);
    for (const s of [-12, 12]) {
      this.lamp(cx + s, cz + 24.2, 0, 1); this.lamp(cx + s, cz - 24.2, 0, -1);
      this.lamp(cx + 24.2, cz + s, 1, 0); this.lamp(cx - 24.2, cz + s, -1, 0);
    }
    const g = this.chunk(cx, cz).props;
    // street furniture: benches, bins, hydrants (merged into the block chunk)
    if (zone !== 'port' && r() > 0.35) { const bx = cx - 14 + r() * 7; g.box(bx, 0.45, cz + 22.7, 2.2, 0.09, 0.5, 0x8a5a34); g.box(bx, 0.22, cz + 22.95, 2.2, 0.42, 0.07, 0x8a5a34); g.box(bx - 0.9, 0.28, cz + 22.7, 0.09, 0.4, 0.5, 0x55555a); g.box(bx + 0.9, 0.28, cz + 22.7, 0.09, 0.4, 0.5, 0x55555a); }
    if (r() > 0.5) g.cyl(cx + 15, 0.14, cz - 22.6, 0.3, 0.24, 0.72, 8, 0x3e5b48);
    if (r() > 0.6) { g.cyl(cx + 22.5, 0.13, cz + 12 + r() * 6, 0.13, 0.11, 0.6, 6, 0xc23b2a); g.cyl(cx + 22.5, 0.79, cz + 12, 0.17, 0.12, 0.13, 6, 0xc23b2a); }
    if (zone !== 'port' && zone !== 'old') for (const s of [-20, 0, 20]) {
      const put = (x: number, z: number) => (zone === 'home' ? this.tree(x, z, seed()) : this.palm(x, z, 5.5 + r() * 2.5, seed()));
      put(cx + s, cz + 23.6); put(cx + s, cz - 23.6);
      if (s) { put(cx + 23.6, cz + s * 0.4); put(cx - 23.6, cz + s * 0.4); }
    }
    const poi = POI_BLOCKS[i + ',' + j];
    if (poi) {
      const f: Facade = zone === 'old' ? 'mud' : zone === 'port' ? 'metal' : zone === 'mid' ? 'glass' : 'lime';
      const h = poi.key === 'hospital' ? 17 : poi.key === 'police' ? 13 : poi.key === 'sadaf' ? 21 : 8.5;
      this.building(cx, cz - 9.5, 40, 21, h, f, 0xffffff, false, r);
      this.sign(cx, 4.4, cz + 1.25, 18, Object.keys(pois).indexOf(poi.key));
      g.box(cx, 0.15, cz + 1.1, 7, 3.7, 0.2, 0x2f3d42);
      g.box(cx, 3.9, cz + 2.2, 9, 0.2, 2.6, 0xeadfc8, 0, 1, true);
      for (const s of [-1, 1]) {
        this.palm(cx + s * 19, cz + 18, 7, seed()); this.palm(cx + s * 19, cz + 5, 6, seed());
        g.box(cx + s * 13, 0.15, cz + 1.8, 4, 0.7, 1, 0xc9603a); g.ball(cx + s * 13, 1, cz + 1.8, 1.9, 0.6, 0.6, 6, 4, 0xc43a7c);
      }
      if (poi.key.startsWith('spray') || poi.key === 'behrooz') for (let k = 0; k < 4; k++) g.cyl(cx - 17 + (k % 2) * 1.3, 0.15 + Math.floor(k / 2) * 0.35, cz + 9, 0.6, 0.6, 0.34, 9, 0x26282b);
      if (poi.key === 'home') for (const s of [-1, 1]) {
        this.badgir(cx + s * 12, 8.6, cz - 9, 6, 3.4);
        g.box(cx + s * 9, 0.15, cz + 6, 3.4, 0.5, 2, 0x7a4526); g.box(cx + s * 9, 0.65, cz + 6, 3.3, 0.12, 1.9, 0xa3282d);
      }
      if (poi.key === 'sadaf') { for (const s of [-1, 1]) g.bar([cx + s * 2, 21, cz - 9], [cx, 42, cz - 9], 0.18, 0xb5432e); g.cyl(cx, 30, cz - 9, 1.4, 1.4, 0.4, 10, 0xe8e4d8); }
      return;
    }
    if (i === 4 && j === 4) { // the great wind tower plaza
      this.fac(cx, cz, 'mud').walls(cx - 6, cz - 6, cx + 6, cz + 6, 0.15, 26, 12, 12, 0xffffff);
      this.addBox(cx - 6, cz - 6, cx + 6, cz + 6, 50);
      this.badgir(cx, 26, cz, 20, 10); g.box(cx, 25.6, cz, 13.4, 0.6, 13.4, 0xf0d7b0);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + 0.39; this.palm(cx + Math.sin(a) * 15, cz + Math.cos(a) * 15, 7, seed()); g.box(cx + Math.sin(a) * 11, 0.15, cz + Math.cos(a) * 11, 3, 0.5, 0.8, 0x1fa79c, a); }
      return;
    }
    if ((i === 4 && j === 1) || (i === 1 && j === 3) || (i === 2 && j === 7)) { // parks
      pv.flat(cx - 20, cz - 20, cx + 20, cz + 20, 0.19, 0x86b465, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      g.cyl(cx, 0.15, cz, 5.2, 5.2, 0.6, 14, 0x1fa79c); g.cyl(cx, 0.76, cz, 4.7, 4.7, 0.02, 14, 0x7fd8d2); g.cyl(cx, 0.7, cz, 0.7, 0.3, 2, 8, 0xf4efe4);
      this.addBox(cx - 4, cz - 4, cx + 4, cz + 4, 1);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283; (k % 2 ? this.tree : this.palm).call(this, cx + Math.sin(a) * 15, cz + Math.cos(a) * 15, 6.5, seed()); }
      this.pearls.push({ x: cx + 9, z: cz + 2 });
      return;
    }
    if (zone === 'old') {
      const tints = [0xffffff, 0xf3dcc0, 0xe9c9a4, 0xfff0dc];
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        const x = cx - 14 + a * 14, z = cz - 14 + b * 14, w = 10 + r() * 2.2, d = 10 + r() * 2.2, h = 4.5 + Math.floor(r() * 3) * 3;
        if (a === 1 && b === 1) { // courtyard cistern dome
          g.cyl(x, 0.15, z, 4.6, 4.4, 2.4, 12, 0xd9b182); g.ball(x, 2.5, z, 4.4, 3.4, 4.4, 12, 5, i % 2 ? 0x1f9c98 : 0xe3bd8c, 0, 0.5);
          this.addBox(x - 4, z - 4, x + 4, z + 4, 5);
          this.pearls.push({ x: x + 6.6, z: z - 6.8 });
          continue;
        }
        this.building(x, z, w, d, h, 'mud', tints[Math.floor(r() * 4)], h > 7 && r() > 0.3, r);
        if (r() > 0.55) this.badgir(x + 1.5, h, z - 1, 5 + r() * 2, 2.8);
      }
    } else if (zone === 'mid') {
      if (r() > 0.6) {
        this.building(cx, cz, 30, 30, 9, 'lime', 0xffffff, true, r);
        this.building(cx, cz, 21, 21, 42 + Math.floor(r() * 5) * 3, 'glass', 0xffffff, false, r);
      } else for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const f: Facade = r() > 0.55 ? 'glass' : r() > 0.4 ? 'brick' : 'lime';
        this.building(cx + a * 10.7, cz + b * 10.7, 17.5 + r() * 2, 17.5 + r() * 2, 13 + Math.floor(r() * 8) * 3, f, [0xffffff, 0xf3dcc0, 0xd8ece8, 0xffe2cc][Math.floor(r() * 4)], true, r);
      }
    } else if (zone === 'sea') {
      this.building(cx - 11, cz - 8, 18, 24, 13 + Math.floor(r() * 7) * 3, 'lime', [0xffffff, 0xffe8d4, 0xd9f0ea][Math.floor(r() * 3)], true, r);
      this.building(cx + 11, cz - 6, 17, 28, 10 + Math.floor(r() * 4) * 3, r() > 0.5 ? 'lime' : 'brick', 0xfff2e0, true, r);
      g.box(cx - 10, 0.15, cz + 13, 14, 0.2, 8, 0xf4efe4); g.box(cx - 10, 0.3, cz + 13, 12, 0.08, 6, 0x45c4c9);
      for (const s of [0, 1, 2]) { g.cyl(cx + 3 + s * 5, 0.15, cz + 14, 0.06, 0.06, 2.3, 4, 0xf4efe4); g.cyl(cx + 3 + s * 5, 2.2, cz + 14, 1.7, 0.1, 0.7, 8, [0xb5432e, 0x1fa79c, 0xe2a11f][s]); }
    } else if (zone === 'home') {
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) {
        if (r() > 0.88) { this.tree(cx + a * 14, cz + b * 9, seed()); this.pearls.push({ x: cx + a * 14 + 3, z: cz + b * 9 }); continue; }
        this.building(cx + a * 14, cz + b * 11, 11 + r() * 1.5, 14 + r() * 3, 7 + Math.floor(r() * 5) * 3, r() > 0.35 ? 'brick' : 'lime', [0xffffff, 0xf0d2b4, 0xfff0dc, 0xe2e8dc][Math.floor(r() * 4)], r() > 0.7, r);
      }
    } else {
      const open = r() > 0.45;
      this.building(cx, cz - 11, 40, 17, 9 + r() * 4, 'metal', [0xffffff, 0xd9e8e4, 0xf2d0b8][Math.floor(r() * 3)], false, r);
      if (!open) this.building(cx, cz + 11, 40, 16, 8 + r() * 3, 'metal', 0xe8dcc6, false, r);
      else for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) {
        const x = cx - 15 + a * 10, z = cz + 6 + b * 9, st = 1 + Math.floor(r() * 3);
        if (r() > 0.8) { this.pearls.push({ x, z }); continue; }
        for (let k = 0; k < st; k++) {
          const hx = [0xb5432e, 0x1a8f88, 0xe2a11f, 0x28416b, 0xd8d2c2][Math.floor(r() * 5)];
          g.box(x, 0.15 + k * 2.6, z, 6.2, 2.55, 2.5, hx);
          for (let q = -2; q <= 2; q++) g.box(x + q * 1.2, 0.35 + k * 2.6, z, 0.18, 2.1, 2.6, hx);
        }
        this.addBox(x - 3.1, z - 1.25, x + 3.1, z + 1.25, 0.15 + st * 2.6);
      }
    }
  }
  /** San Fierro block: modern glass mid-rise on the west coast hills. */
  private sfBlock(i: number, j: number) {
    const cx = sfXb[i] + 32, cz = sfZb[j] + 32, r = rng(700 + i * 31 + j * 7), seed = () => Math.floor(r() * 1e6);
    const pv = this.pave, u = 50 / 4;
    pv.flat(cx - 25, cz - 25, cx + 25, cz + 25, 0.15, 0xcfd2cc, [[0, 0], [u, 0], [u, u], [0, u]]);
    pv.walls(cx - 25, cz - 25, cx + 25, cz + 25, 0, 0.15, 4, 4, 0xf0f0ec);
    for (const s of [-12, 12]) { this.lamp(cx + s, cz + 24.2, 0, 1); this.lamp(cx + s, cz - 24.2, 0, -1); }
    const g = this.chunk(cx, cz).props;
    if (i === 1 && j === 1) { // city park with fountain
      pv.flat(cx - 20, cz - 20, cx + 20, cz + 20, 0.19, 0x86b465, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      g.cyl(cx, 0.15, cz, 5, 5, 0.5, 14, 0x9aa0a2); g.cyl(cx, 0.62, cz, 4.4, 4.4, 0.02, 14, 0x77d0da);
      for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283; this.tree(cx + Math.sin(a) * 14, cz + Math.cos(a) * 14, seed()); }
      this.pearls.push({ x: cx + 8, z: cz + 3 }); return;
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const f: Facade = r() > 0.6 ? 'glass' : r() > 0.45 ? 'lime' : 'brick';
      const h = 12 + Math.floor(r() * 9) * 3;
      this.building(cx + a * 11, cz + b * 11, 16.5 + r() * 2, 16.5 + r() * 2, h, f, [0xffffff, 0xdfe8ea, 0xf2e6d2][Math.floor(r() * 3)], r() > 0.55, r);
    }
    if (r() > 0.5) for (const s of [-16, 16]) this.palm(cx + s, cz + (r() > 0.5 ? 22 : -22), 6.5, seed());
    if (r() > 0.7) this.pearls.push({ x: cx + 6, z: cz - 6 });
  }
  /** Las Venturas block: neon casino rows on the desert floor. */
  private lvBlock(i: number, j: number) {
    const cx = lvXb[i] + 32, cz = lvZb[j] + 32, r = rng(900 + i * 37 + j * 11), seed = () => Math.floor(r() * 1e6);
    const pv = this.pave, u = 50 / 4;
    pv.flat(cx - 25, cz - 25, cx + 25, cz + 25, 0.15, 0xd9c9a4, [[0, 0], [u, 0], [u, u], [0, u]]);
    pv.walls(cx - 25, cz - 25, cx + 25, cz + 25, 0, 0.15, 4, 4, 0xf2e6cc);
    for (const s of [-12, 12]) { this.lamp(cx + s, cz + 24.2, 0, 1); this.lamp(cx + s, cz - 24.2, 0, -1); }
    const g = this.chunk(cx, cz).props;
    if (r() > 0.72) { // parking lot with neon pylons
      for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) {
        const x = cx - 15 + a * 10, z = cz - 9 + b * 12, st = 1 + Math.floor(r() * 3);
        if (r() > 0.85) { this.pearls.push({ x, z }); continue; }
        for (let k = 0; k < st; k++) g.box(x, 0.15 + k * 2.6, z, 6.2, 2.55, 2.5, [0xe2a11f, 0x28416b, 0xd8d2c2][Math.floor(r() * 3)]);
        this.addBox(x - 3.1, z - 1.25, x + 3.1, z + 1.25, 0.15 + st * 2.6);
      }
      for (const s of [-20, 20]) { g.cyl(cx + s, 0.15, cz, 0.16, 0.1, 9, 6, 0x5a6266); this.glowGeo.box(cx + s, 9.3, cz, 1.4, 2.2, 0.35, r() > 0.5 ? 0xff5aa8 : 0x5ad8ff, 0, 1, true); }
      return;
    }
    // casino: wide podium + tower + neon bands
    const h = 16 + Math.floor(r() * 6) * 3, neon = [0xffd27a, 0xff5aa8, 0x7ad8ff, 0xa9ff7a][Math.floor(r() * 4)];
    this.building(cx, cz - 8, 40, 22, h, 'glass', 0xffffff, true, r);
    this.building(cx, cz + 12, 22, 15, h + 10 + Math.floor(r() * 4) * 3, r() > 0.5 ? 'glass' : 'lime', 0xf6efe0, false, r);
    this.glowGeo.box(cx, 4.2, cz + 3.2, 34, 1.1, 0.3, neon, 0, 1, true);
    this.glowGeo.box(cx, h + 2.4, cz - 19.2, 30, 0.9, 0.3, neon, 0, 1, true);
    for (let k = 0; k < 6; k++) this.glowGeo.box(cx - 15 + k * 6, h + 13 + (j % 2) * 2, cz + 12, 3.2, 1.6, 0.3, k % 2 ? neon : 0xffd27a, 0, 1, true);
    for (const s of [-1, 1]) this.palm(cx + s * 17, cz - 21, 7, seed());
    if (r() > 0.6) this.pearls.push({ x: cx + 10, z: cz + 8 });
    if (i === 2 && j === 1) { this.signList.push({ text: 'استریپ لاس بنتوراس', bg: '#c9603a' }); this.sign(cx, 10, cz + 24, 16, this.signList.length - 1); }
    if (i === 3 && j === 1) { // The High Roller wheel
      g.cyl(cx, 0.15, cz, 4, 4, 0.6, 12, 0x9aa0a2); g.cyl(cx, 2, cz, 0.3, 0.3, 14, 6, 0xf4f1ea);
      for (let k = 0; k < 10; k++) this.glowGeo.box(cx + Math.sin((k / 10) * 6.283) * 3, 15.4, cz + Math.cos((k / 10) * 6.283) * 3, 0.5, 0.5, 0.5, k % 2 ? 0xffd27a : 0xff5aa8, 0, 1, true);
      this.pearls.push({ x: cx + 6, z: cz });
    }
  }
  /** Street infrastructure across San Andreas: power poles with sagging cables and traffic lights. */
  private streets() {
    const drop = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, col: number) => {
      const mx = (ax + bx) / 2, my = (ay + by) / 2 - 0.55, mz = (az + bz) / 2;
      for (const [px, py, pz, qx, qy, qz] of [[ax, ay, az, mx, my, mz], [mx, my, mz, bx, by, bz]] as number[][]) {
        const cxm = (px + qx) / 2, czm = (pz + qz) / 2, len = Math.hypot(qx - px, qz - pz) || 0.01, gg = this.chunk(cxm, czm).props;
        if (Math.abs(qx - px) >= Math.abs(qz - pz)) gg.box(cxm, (py + qy) / 2, czm, len + 0.2, 0.055, 0.055, col);
        else gg.box(cxm, (py + qy) / 2, czm, 0.055, 0.055, len + 0.2, col);
      }
    };
    const run = (x0: number, z0: number, dx: number, dz: number, n: number) => {
      const col = 0x2c2a28;
      for (let k = 0; k < n; k++) {
        const x = x0 + dx * k * 48, z = z0 + dz * k * 48, y = 7.2, g = this.chunk(x, z).props;
        g.cyl(x, 0, z, 0.14, 0.1, y, 6, 0x6b5d4f);
        if (Math.abs(dx) > 0) g.box(x, y, z, 0.14, 0.14, 1.7, 0x6b5d4f); else g.box(x, y, z, 1.7, 0.14, 0.14, 0x6b5d4f);
        this.addBox(x - 0.28, z - 0.28, x + 0.28, z + 0.28, y);
        if (k < n - 1) { const nx = x0 + dx * (k + 1) * 48, nz = z0 + dz * (k + 1) * 48; drop(x, y - 0.35, z, nx, y - 0.35, nz, col); drop(x, y - 0.75, z, nx, y - 0.75, nz, col); }
      }
    };
    run(-265, -240, 0, 1, 10); run(-265 + 18, -240, 0, 1, 10);            // ring west (both sides)
    run(-240, -265, 1, 0, 10); run(-240, -265 + 18, 1, 0, 10);            // ring south
    run(-648, -409, 1, 0, 9); run(264, -409, 1, 0, 10); run(-597, -384, 0, 1, 10); run(425, -494, 1, 0, 7); // highways & LV strip
    const tlight = (x: number, z: number, dir: 0 | 1, red: boolean) => {
      const g = this.chunk(x, z).props;
      g.cyl(x, 0, z, 0.11, 0.09, 5.3, 6, 0x3c4144);
      this.addBox(x - 0.24, z - 0.24, x + 0.24, z + 0.24, 5.3);
      const ax = dir === 0 ? (x > 0 ? -3.2 : 3.2) : 0, az = dir === 1 ? (z > 0 ? -3.2 : 3.2) : 0;
      g.box(x + ax * 0.5, 5.15, z + az * 0.5, dir === 0 ? Math.abs(ax) : 0.16, 0.15, dir === 1 ? Math.abs(az) : 0.16, 0x3c4144);
      const hx = x + ax, hz = z + az;
      g.box(hx, 4.62, hz, 0.3, 0.95, 0.26, 0x23262a);
      this.glowGeo.box(hx, 4.88, hz + 0.15, 0.13, 0.13, 0.06, red ? 0xff3524 : 0x2a0f0c, 0, 1, true);
      this.glowGeo.box(hx, 4.62, hz + 0.15, 0.13, 0.13, 0.06, 0x3a3005, 0, 1, true);
      this.glowGeo.box(hx, 4.36, hz + 0.15, 0.13, 0.13, 0.06, red ? 0x0c2a10 : 0x2fe06a, 0, 1, true);
    };
    tlight(-266, -201, 1, true); tlight(246, -201, 1, false); tlight(-266, -119, 1, false); tlight(246, -119, 1, true);
    tlight(-9, -266, 0, true); tlight(9, 246, 0, false);
    tlight(-538, 97, 0, true); tlight(-447, 287, 0, false);
    tlight(509, -464, 0, false); tlight(643, -464, 0, true);
  }
  private lenj(x: number, z: number, rot: number) { // traditional wooden dhow
    const h = new Geo();
    const sec = (zz: number, w: number, t: number, b: number) => ({ z: zz, pts: [[-w * 0.4, b], [w * 0.4, b], [w, t], [-w, t]] as [number, number][] });
    h.loft([sec(-9, 2.2, 3.6, -1), sec(-5, 2.8, 2.2, -1.6), sec(2, 2.8, 1.9, -1.6), sec(7, 1.6, 2.7, -1), sec(10, 0.2, 4.2, 0.6)], 0x7a4526);
    h.loft([sec(-9.05, 2.3, 3.9, 3.4), sec(-5, 2.9, 2.5, 2.1), sec(2, 2.9, 2.2, 1.8), sec(7, 1.7, 3, 2.5), sec(10.1, 0.25, 4.6, 4)], 0x1fa79c);
    h.box(0, 2.2, -6.5, 3.6, 2.4, 3.6, 0xf4efe4); h.box(0, 4.6, -6.5, 4.2, 0.2, 4.4, 0xb5432e);
    h.cyl(0, 1.5, 0, 0.16, 0.1, 9, 6, 0x5a3a26); h.bar([0, 9, -4], [0, 6.5, 6], 0.1, 0x5a3a26);
    for (let i = 0; i < 4; i++) h.box((i % 2) * 1.6 - 0.8, 1.8, 1 + Math.floor(i / 2) * 1.8, 1.2, 1, 1.2, 0xc99a5e);
    const g = this.chunk(x, z).props, s = Math.sin(rot), k = Math.cos(rot);
    for (let i = 0; i < h.p.length; i += 3) {
      const a = h.p[i], b = h.p[i + 2], na = h.n[i], nb = h.n[i + 2];
      g.p.push(x + a * k + b * s, h.p[i + 1] - 0.6, z - a * s + b * k); g.n.push(na * k + nb * s, h.n[i + 1], -na * s + nb * k);
      g.c.push(h.c[i], h.c[i + 1], h.c[i + 2]); g.u.push(0, 0);
    }
    const w = Math.abs(s) > 0.7 ? 9 : 2.4, d = Math.abs(s) > 0.7 ? 2.4 : 9;
    this.addBox(x - w, z - d, x + w, z + d, 4);
  }
  private wheel: THREE.Group | null = null; private gondolas: THREE.InstancedMesh | null = null; private wheelLights: THREE.MeshBasicMaterial | null = null;
  private flare: THREE.Mesh | null = null; private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3 });
  private tileGeo = new Geo(); private glowGeo = new Geo();
  /** Tiled band with uv in metres for the Persian tile texture. */
  private tileBand(pts: [number, number][], y0: number, y1: number, tile = 3) {
    let u = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), u1 = u + L / tile;
      this.tileGeo.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], col(0xffffff), [[u, 0], [u1, 0], [u1, (y1 - y0) / tile], [u, (y1 - y0) / tile]]);
      u = u1;
    }
  }
  private landmarks() {
    // ── Pearl Bridge: cable-stayed span to the lighthouse island
    { const X = BRIDGE.x, g = this.chunk(X, 340).props;
      for (let z = BRIDGE.z0 - 6; z < BRIDGE.z1; z += 4) {
        const y = deckH(z), y2 = deckH(z + 4);
        for (const s of [-1, 1]) {
          g.bar([X + s * 7.3, y + 0.1, z], [X + s * 7.3, y2 + 0.1, z + 4], 0.28, 0xd9dcda);
          g.bar([X + s * 7.6, y + 1.05, z], [X + s * 7.6, y2 + 1.05, z + 4], 0.05, 0x9aa3a6);
          g.cyl(X + s * 7.6, y + 0.3, z, 0.05, 0.05, 0.8, 4, 0x9aa3a6, 0, 0, false);
        }
        g.box(X, y - 0.9, z + 2, 15.6, 0.9, 4.1, 0xc9cdcb);
        if (z > BRIDGE.z0 + 6 && z < BRIDGE.z1 - 6) for (const s of [-1, 1]) this.addBox(X + s * 7 - 0.7, z, X + s * 7 + 0.7, z + 4, y + 1.4, y - 0.3);
      }
      for (const z of [BRIDGE.z0 + 10, BRIDGE.z0 + 24, BRIDGE.z1 - 24, BRIDGE.z1 - 10]) { g.cyl(X, -9, z, 1.6, 1.4, deckH(z) + 8.2, 10, 0xb9bebd); this.addBox(X - 1.6, z - 1.6, X + 1.6, z + 1.6, deckH(z) - 1, -10); }
      for (const tz of [322, 366]) {
        for (const s of [-1, 1]) { g.cyl(X + s * 9.6, -8, tz, 1.25, 0.7, 46, 8, 0xeef0ee); this.addBox(X + s * 9.6 - 1.2, tz - 1.2, X + s * 9.6 + 1.2, tz + 1.2, 40, -10); }
        g.box(X, 34, tz, 20.4, 1.6, 1.6, 0xeef0ee); g.box(X, 27, tz, 20, 0.9, 1.2, 0xeef0ee);
        for (const s of [-1, 1]) for (let k = 1; k <= 7; k++) for (const dz of [-1, 1]) { const zz = tz + dz * k * 5.6, yd = deckH(zz); g.bar([X + s * 9.6, 37 - k * 1.1, tz], [X + s * 7.4, yd + 0.4, zz], 0.06, 0xd8dbdb); }
        this.tileBand([[X - 10.9, tz - 1.4], [X - 8.3, tz - 1.4], [X - 8.3, tz + 1.4], [X - 10.9, tz + 1.4], [X - 10.9, tz - 1.4]], 0.5, 4.5, 2);
        this.tileBand([[X + 8.3, tz - 1.4], [X + 10.9, tz - 1.4], [X + 10.9, tz + 1.4], [X + 8.3, tz + 1.4], [X + 8.3, tz - 1.4]], 0.5, 4.5, 2);
      }
      for (let z = BRIDGE.z0 + 12; z < BRIDGE.z1 - 8; z += 24) for (const s of [-1, 1]) { const y = deckH(z); g.cyl(X + s * 7.6, y, z, 0.09, 0.07, 6.5, 5, 0x3d5a5c, 0, 0, false); g.bar([X + s * 7.6, y + 6.5, z], [X + s * 5.6, y + 6.7, z], 0.05, 0x3d5a5c); this.glowGeo.box(X + s * 5.5, y + 6.45, z, 0.6, 0.18, 0.4, 0xfff0c8, 0, 1, true); }
      this.pearls.push({ x: X, z: 344 }); }
    // ── Beach fair with a Ferris wheel
    { const { x: X, z: Z } = WHEEL, g = this.chunk(X, Z).props, wg = new Geo(), R = 16, H = 18.5, n = 32;
      for (const dz of [-2.4, 2.4]) {
        for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; wg.bar([Math.cos(a) * R, Math.sin(a) * R, dz], [Math.cos(b) * R, Math.sin(b) * R, dz], 0.22, 0xf4f1ea); wg.bar([Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, dz], [Math.cos(b) * R * 0.55, Math.sin(b) * R * 0.55, dz], 0.12, 0xe2552e); }
        for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; wg.bar([0, 0, dz], [Math.cos(a) * R, Math.sin(a) * R, dz], 0.07, 0xdfe3e2); }
      }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; wg.bar([Math.cos(a) * R, Math.sin(a) * R, -2.4], [Math.cos(a) * R, Math.sin(a) * R, 2.4], 0.08, 0xdfe3e2); }
      wg.cyl(0, 0, -3, 1, 1, 6, 12, 0x5a6266);
      const wheel = new THREE.Group(); wheel.position.set(X, H, Z);
      const wm = new THREE.Mesh(wg.build().rotateX(Math.PI / 2).rotateX(-Math.PI / 2), snowLambert({ vertexColors: true })); wm.castShadow = true; wheel.add(wm);
      const lg = new Geo(); for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.2832; lg.box(Math.cos(a) * (R + 0.25), Math.sin(a) * (R + 0.25) - 0.15, 2.65, 0.32, 0.32, 0.32, [0xffd27a, 0xff6a9a, 0x7ad8ff][i % 3], 0, 1, true); lg.box(Math.cos(a) * (R + 0.25), Math.sin(a) * (R + 0.25) - 0.15, -2.95, 0.32, 0.32, 0.32, [0xffd27a, 0xff6a9a, 0x7ad8ff][i % 3], 0, 1, true); }
      this.wheelLights = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4 }); wheel.add(new THREE.Mesh(lg.build(), this.wheelLights));
      this.group.add(wheel); this.wheel = wheel;
      const cab = new Geo(); cab.box(0, -1.2, 0, 2, 1.9, 2.2, 0xffffff); cab.box(0, 0.7, 0, 2.3, 0.25, 2.5, 0xffffff, 0, 0.8); cab.bar([0, 0.9, 0], [0, 1.6, 0], 0.08, 0x666666);
      const gm = new THREE.InstancedMesh(cab.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), 16); gm.frustumCulled = false;
      for (let i = 0; i < 16; i++) gm.setColorAt(i, new THREE.Color([0x1fa79c, 0xe2552e, 0xe2a11f, 0x3a6ab0][i % 4]));
      this.group.add(gm); this.gondolas = gm;
      for (const dz of [-3.4, 3.4]) for (const s of [-1, 1]) { g.bar([X + s * 9, 0, Z + dz * 1.6], [X, H, Z + dz], 0.45, 0xf4f1ea); this.addBox(X + s * 9 - 0.8, Z + dz * 1.6 - 0.8, X + s * 9 + 0.8, Z + dz * 1.6 + 0.8, 20); }
      g.box(X, 0, Z, 14, 0.4, 9, 0xe8e2d2);
      this.tileBand([[X - 6, Z - 4], [X + 6, Z - 4]], 0.4, 1.4, 1.5); this.tileBand([[X + 6, Z + 4], [X - 6, Z + 4]], 0.4, 1.4, 1.5);
      for (let k = 0; k < 4; k++) { const sx = X - 34 + k * 10 + (k > 1 ? 48 : 0), sz = Z - 1; g.box(sx, 0, sz, 4, 2.6, 3, [0xf4efe4, 0xe2a11f, 0x1fa79c, 0xb5432e][k]); g.frus(-1.7, 1.7, 2.3, 2.6, -1.2, 1.2, 0.2, 3.6, 0xffffff); this.addBox(sx - 2, sz - 1.5, sx + 2, sz + 1.5, 3); for (let q = 0; q < 6; q++) this.glowGeo.box(sx - 2 + q * 0.8, 2.6, sz + 1.55, 0.2, 0.2, 0.2, [0xffd27a, 0xff6a9a, 0x7ad8ff][q % 3], 0, 1, true); }
      this.pearls.push({ x: X + 12, z: Z + 2 }); }
    // ── Stadium in the desert
    { const { x: X, z: Z } = STADIUM, g = this.chunk(X, Z).props, n = 48, ell = (rx: number, rz: number, i: number): [number, number] => [X + Math.cos((i / n) * 6.2832) * rx, Z + Math.sin((i / n) * 6.2832) * rz];
      g.flat(X - 30, Z - 19, X + 30, Z + 19, 0.08, 0x4f9a4a);
      for (const [x0, z0, x1, z1] of [[-29, -18.6, 29, -18.2], [-29, 18.2, 29, 18.6], [-29, -18.6, -28.6, 18.6], [28.6, -18.6, 29, 18.6], [-0.2, -18.6, 0.2, 18.6]]) g.flat(X + x0, Z + z0, X + x1, Z + z1, 0.1, 0xf4f4f0);
      for (let i = 0; i < n; i++) {
        const [ax, az] = ell(34, 24, i), [bx, bz] = ell(34, 24, i + 1), [cx, cz] = ell(50, 38, i + 1), [dx, dz] = ell(50, 38, i);
        const k = col(i % 6 < 3 ? 0x1fa79c : 0xb5432e);
        for (let t = 0; t < 6; t++) {
          const f0 = t / 6, f1 = (t + 1) / 6, y0 = 0.6 + f0 * 15, y1 = 0.6 + f1 * 15, p = (x0: number, z0: number, x1: number, z1: number, f: number): [number, number, number] => [x0 + (x1 - x0) * f, 0, z0 + (z1 - z0) * f];
          const a0 = p(ax, az, dx, dz, f0), b0 = p(bx, bz, cx, cz, f0), a1 = p(ax, az, dx, dz, f1), b1 = p(bx, bz, cx, cz, f1);
          g.quad([a0[0], y0, a0[2]], [a0[0], y1, a0[2]], [b0[0], y1, b0[2]], [b0[0], y0, b0[2]], col(0xd8d4c8));
          g.quad([a0[0], y1, a0[2]], [a1[0], y1, a1[2]], [b1[0], y1, b1[2]], [b0[0], y1, b0[2]], t % 2 ? k : col(0xe9e4d6));
        }
        if (i % 12 !== 6) { g.quad([dx, 0, dz], [cx, 0, cz], [cx, 17, cz], [dx, 17, dz], col(0xe7e1d2)); this.addBox(Math.min(dx, cx) - 1, Math.min(dz, cz) - 1, Math.max(dx, cx) + 1, Math.max(dz, cz) + 1, 17); }
        const [ox, oz] = ell(51.5, 39.5, i), [px, pz] = ell(51.5, 39.5, i + 1);
        if (i % 3 === 0) g.bar([ox, 0, oz], [ox, 22, oz], 0.35, 0xf4f1ea);
        if (i % 12 !== 6) this.tileBand([[px, pz], [ox, oz]], 2, 6, 3); else g.quad([dx, 0, dz], [cx, 0, cz], [cx, 6, cz], [dx, 6, dz], col(0x2a2d30));
        const [rx0, rz0] = ell(52, 40, i), [rx1, rz1] = ell(52, 40, i + 1), [ix0, iz0] = ell(40, 30, i), [ix1, iz1] = ell(40, 30, i + 1);
        g.quad([rx0, 22, rz0], [ix0, 21, iz0], [ix1, 21, iz1], [rx1, 22, rz1], col(0xf1efe8)); g.quad([rx1, 21.8, rz1], [ix1, 20.8, iz1], [ix0, 20.8, iz0], [rx0, 21.8, rz0], col(0xb9bcbc));
      }
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const mx = X + sx * 44, mz = Z + sz * 34; g.cyl(mx, 0, mz, 0.7, 0.5, 34, 8, 0x9aa3a6); g.box(mx, 34, mz, 6, 3.2, 1, 0x3a3f44, Math.atan2(sx, sz)); this.glowGeo.box(mx - sx * 0.3, 34.3, mz - sz * 0.3, 5.4, 2.6, 0.6, 0xfff6e0, Math.atan2(sx, sz), 1, true); this.addBox(mx - 0.8, mz - 0.8, mx + 0.8, mz + 0.8, 36); }
      this.signList.push({ text: 'ورزشگاه خلیج', bg: '#1a8f88' }); this.sign(X, 18, Z + 41, 22, this.signList.length - 1);
      this.pearls.push({ x: X, z: Z }); }
    // ── Desert refinery
    { const { x: X, z: Z } = REFINERY, g = this.chunk(X, Z).props;
      g.flat(X - 50, Z - 44, X + 50, Z + 44, 0.07, 0x9a8f80);
      for (const [dx, dz] of [[-20, -18], [0, -18], [20, -18], [-20, 2], [0, 2], [20, 2]]) { const cx = X + dx, cz = Z + dz; g.cyl(cx, 0, cz, 7, 7, 11, 18, 0xe9ece9); g.cyl(cx, 11, cz, 7, 6.2, 1.2, 18, 0xd9dcda); g.bar([cx + 6.9, 0, cz], [cx + 4, 11.5, cz + 5.5], 0.08, 0xb5432e); g.cyl(cx, 3, cz, 7.04, 7.04, 1.2, 18, 0x1a8f88, 0, 0, false); this.addBox(cx - 6.6, cz - 6.6, cx + 6.6, cz + 6.6, 12); }
      for (const [dx, dz, h] of [[34, -24, 44], [38, 16, 32]]) { const cx = X + dx, cz = Z + dz; for (let k = 0; k < 6; k++) g.cyl(cx, (k * h) / 6, cz, 1.6 - k * 0.12, 1.5 - k * 0.12, h / 6, 10, k % 2 ? 0xb5432e : 0xf4f1ea); this.addBox(cx - 1.7, cz - 1.7, cx + 1.7, cz + 1.7, h); }
      for (let k = 0; k < 7; k++) { const z = Z - 34 + k * 2.2; g.bar([X - 42, 2.4, z], [X + 40, 2.4, z], 0.22, k % 2 ? 0xb9bebd : 0xe2a11f); }
      for (let x = X - 42; x <= X + 40; x += 8) g.bar([x, 0, Z - 35], [x, 2.6, Z - 35], 0.18, 0x6a7070);
      for (let x = X - 50; x < X + 50; x += 5) for (const zz of [Z - 44, Z + 44]) g.bar([x, 0, zz], [x + 5, 0, zz], 0.04, 0x8a9090);
      for (let x = X - 50; x <= X + 50; x += 5) for (const zz of [Z - 44, Z + 44]) g.cyl(x, 0, zz, 0.06, 0.06, 2.4, 4, 0x8a9090, 0, 0, false);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(1.6, 6, 10, 1, true).translate(0, 3, 0), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.position.set(X + 34, 44.2, Z - 24); this.group.add(fl); this.flare = fl;
      this.pearls.push({ x: X - 30, z: Z + 30 }); }
  }
  private outskirts() {
    const r = rng(99);
    this.pave.flat(-263, 263, 263, 269, 0.05, 0xf0dcc0, [[0, 0], [130, 0], [130, 1.5], [0, 1.5]]);
    for (let x = -250; x < 170; x += 21) if (Math.abs(x - BRIDGE.x) > 11 && Math.abs(x - WHEEL.x) > 22) this.palm(x, 267.5, 6 + r() * 3, Math.floor(r() * 1e6), 0);
    for (let x = -240; x < 150; x += 17) {
      const z = 274 + r() * 4, g = this.chunk(x, z).props, y = this.terrainH(x, z);
      if (Math.abs(x + 102) < 8 || Math.abs(x - BRIDGE.x) < 11 || Math.abs(x - WHEEL.x) < 24) continue;
      g.cyl(x, y, z, 0.06, 0.06, 2.4, 4, 0xf4efe4); g.cyl(x, y + 2.2, z, 1.9, 0.1, 0.8, 8, [0xb5432e, 0x1fa79c, 0xe2a11f, 0xc43a7c][Math.floor(r() * 4)]);
      g.box(x + 1.6, y, z, 0.8, 0.35, 2, 0xf3e9d6, 0.2);
    }
    for (const p of PIERS) {
      const g = this.chunk((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2).props, w = p.x1 - p.x0, d = p.z1 - 268;
      g.box((p.x0 + p.x1) / 2, -0.4, 268 + d / 2, w, 0.5, d, 0xb08a62);
      for (let z = 272; z < p.z1; z += 8) for (const x of [p.x0 + 0.3, p.x1 - 0.3]) g.cyl(x, -7, z, 0.3, 0.3, 7.9, 6, 0x5a3a26);
    }
    this.landmarks();
    this.lenj(174, 320, 0); this.lenj(198, 334, Math.PI); this.lenj(219, 345, 0); this.lenj(245, 330, 0); this.lenj(-92, 318, 0);
    // harbour gantry cranes
    for (const x of [209]) for (const z of [272, 290]) {
      const g = this.chunk(x, z).props;
      for (const a of [-1, 1]) for (const b of [-1, 1]) g.bar([x + a * 8, -3, z + b * 3], [x + a * 6, 22, z + b * 2], 0.4, 0xc9603a);
      g.box(x, 22, z, 15, 1.4, 6, 0xc9603a, 0, 1, true); g.box(x, 23.4, z + 8, 2.4, 1.2, 34, 0xe2a11f, 0, 1, true); g.box(x, 20, z + 2, 3, 2, 3, 0x28416b, 0, 1, true);
    }
    // lighthouse island
    { const g = this.chunk(-150, 440).props;
      for (let k = 0; k < 5; k++) g.cyl(-150, 4 + k * 4, 440, 3 - k * 0.3, 2.7 - k * 0.3, 4, 10, k % 2 ? 0xb5432e : 0xf4efe4);
      g.cyl(-150, 24, 440, 1.2, 1.2, 2, 8, 0xffe2a0); g.cyl(-150, 26, 440, 1.8, 0.1, 1.6, 8, 0x1a8f88);
      this.addBox(-152.5, 437.5, -147.5, 442.5, 27); this.pearls.push({ x: -140, z: 436 }); this.palm(-162, 446, 6, 5, 2.4); }
    // caravanserai and villa
    const fort = (p: Poi, f: Facade, villa: boolean) => {
      const x = p.x, z = p.z - 32;
      this.building(x, z - 20, 44, 7, 6, f, 0xffffff, false, r); this.building(x - 20, z, 6, 33, 6, f, 0xffffff, false, r); this.building(x + 20, z, 6, 33, 6, f, 0xffffff, false, r);
      this.building(x - 14, z + 20, 18, 7, 6, f, 0xffffff, false, r); this.building(x + 14, z + 20, 18, 7, 6, f, 0xffffff, false, r);
      this.sign(x, 6.6, z + 23.7, 13, Object.keys(pois).indexOf(p.key));
      const g = this.chunk(x, z).props;
      g.cyl(x, 0, z - 4, 3, 3, 0.7, 12, 0x1fa79c); g.cyl(x, 0.7, z - 4, 2.6, 2.6, 0.03, 12, villa ? 0x7fd8d2 : 0xa88860);
      for (const s of [-1, 1]) if (villa) this.palm(x + s * 10, z - 9, 7, 40 + s, 0); else this.badgir(x + s * 20, 6, z - 20, 7, 4);
      this.pearls.push({ x: x + 9, z: z + 8 });
    };
    fort(pois.caravan, 'mud', false); fort(pois.villa, 'lime', true);
    // rocks and ghaf trees
    for (let k = 0; k < 210; k++) {
      const x = -465 + r() * 930, z = -505 + r() * 735;
      if (Math.max(Math.abs(x) - 278, -z - 278) < 0 || this.onRoad(x, z) || Math.abs(Math.abs(x) - RING) < 12 || Math.abs(z + RING) < 12 || Math.hypot(x - STADIUM.x, z - STADIUM.z) < 85 || (Math.abs(x - REFINERY.x) < 66 && Math.abs(z - REFINERY.z) < 60) || (Math.abs(z + 420) < 60 && Math.abs(Math.abs(x) - 130) < 45) || this.onRoad(x + 5, z + 5) || this.onRoad(x - 5, z - 5)) continue;
      const y = this.terrainH(x, z), g = this.chunk(x, z).props;
      if (k % 3) { const s = 0.7 + r() * 2.4; g.ball(x, y + s * 0.2, z, s, s * (0.6 + r() * 0.6), s * 0.9, 5, 3, [0xb1583a, 0xc98a55, 0xe0c49a][k % 3]); if (s > 1.2) this.addBox(x - s * 0.7, z - s * 0.7, x + s * 0.7, z + s * 0.7, y + s); }
      else this.tree(x, z, k, y - 0.1);
      if (k % 26 === 1) this.pearls.push({ x: x + 5, z: z + 3 });
    }
    // stunt ramps
    const ramp = (x: number, z: number, h: number, len = 11, hh = 3) => {
      this.ramps.push({ x, z, h, len, w: 5, hh });
      const g = this.chunk(x, z).props, y = this.groundH(x + Math.sin(h) * 30, z + Math.cos(h) * 30) * 0, s = Math.sin(h), k = Math.cos(h);
      const pt = (a: number, o: number, yy: number): V3 => [x + s * a + k * o, y + yy, z + k * a - s * o];
      const L = len / 2, b = [pt(-L, -2.5, 0), pt(-L, 2.5, 0), pt(L, 2.5, 0), pt(L, -2.5, 0)], t = [pt(-L, -2.5, 0.03), pt(-L, 2.5, 0.03), pt(L, 2.5, hh), pt(L, -2.5, hh)];
      g.hex(b, t, col(0xe2a11f));
      for (let q = 0; q < 3; q++) { const a = -L + 2 + q * 3.2, yy = (a / len + 0.5) * hh + 0.05, y2 = ((a + 1.2) / len + 0.5) * hh + 0.05; g.quad(pt(a + 1.2, -2.2, y2), pt(a + 1.2, 2.2, y2), pt(a, 2.2, yy), pt(a, -2.2, yy), col(0xb5432e)); g.quad(pt(a, -2.2, yy), pt(a, 2.2, yy), pt(a + 1.2, 2.2, y2), pt(a + 1.2, -2.2, y2), col(0xb5432e)); }
    };
    ramp(-60, -396.5, -Math.PI / 2); ramp(60, -403.5, Math.PI / 2); ramp(-20, 266, Math.PI / 2, 10, 2.4); ramp(186, 338, 0, 11, 2.6); ramp(-252.5, -330, 0); ramp(224, 163.5, -Math.PI / 2, 9, 2.4);
  }
  private finish() {
    const fx = facades(), mats: Partial<Record<Facade, THREE.MeshLambertMaterial>> = {};
    for (const k in fx) {
      const f = fx[k as Facade];
      const m = snowLambert({ map: f.map, emissiveMap: f.glow, emissive: 0xffffff, vertexColors: true }); m.emissiveIntensity = 0;
      mats[k as Facade] = m; this.glowMats.push(m);
    }
    const prop = snowLambert({ vertexColors: true });
    if (!this.tileGeo.empty) { const tm = new THREE.Mesh(this.tileGeo.build(), snowLambert({ map: tileTexture(), vertexColors: true, side: THREE.DoubleSide })); tm.receiveShadow = true; this.group.add(tm); }
    if (!this.glowGeo.empty) this.group.add(new THREE.Mesh(this.glowGeo.build(), this.glowMat));
    const add = (g: Geo, mat: THREE.Material, x: number, z: number) => {
      const m = new THREE.Mesh(g.build(), mat);
      m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
      this.group.add(m); this.meshes.push({ m, x, z });
    };
    this.chunks.forEach((ch) => {
      if (!ch.props.empty) add(ch.props, prop, ch.x, ch.z);
      for (const k in ch.fac) add(ch.fac[k as Facade]!, mats[k as Facade]!, ch.x, ch.z);
    });
    this.chunks.clear();
    const pv = new THREE.Mesh(this.pave.build(), groundMat({ map: paveTexture(), vertexColors: true, rough: 0.78, refl: true, env: 0.5 }));
    pv.receiveShadow = true; pv.layers.set(2); this.group.add(pv);
    this.group.add(new THREE.Mesh(this.signs.build(), new THREE.MeshBasicMaterial({ map: signTexture(this.signList), vertexColors: true })));
    this.lampMat = new THREE.MeshBasicMaterial({ map: glowTexture(), vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const lm = new THREE.Mesh(this.lampGeo.build(), this.lampMat); lm.renderOrder = 2; this.group.add(lm);
    this.pearls = this.pearls.filter((p) => { const q = { ...p }; this.resolve(q, 0.6); p.x = q.x; p.z = q.z; return true; });
  }
  update(t: number, night: number, cam: P2, far: number) {
    this.seaTex.offset.set(t * 0.012, Math.sin(t * 0.25) * 0.12 - t * 0.008);
    for (const m of this.glowMats) m.emissiveIntensity = night * 0.72;
    this.lampMat.opacity = night * 0.5; this.lampMat.visible = night > 0.03;
    if (this.wheel) {
      this.wheel.rotation.z = t * 0.045;
      const M = new THREE.Matrix4(), n = this.gondolas!.count;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + t * 0.045; M.makeTranslation(WHEEL.x + Math.cos(a) * 16, 18.5 + Math.sin(a) * 16 - 1.6, WHEEL.z); this.gondolas!.setMatrixAt(i, M); }
      this.gondolas!.instanceMatrix.needsUpdate = true;
      this.wheelLights!.opacity = 0.35 + night * 0.65;
    }
    if (this.flare) { const f = 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.1) * 0.08; this.flare.scale.set(f, f * (1.1 + Math.sin(t * 9) * 0.15), f); }
    this.glowMat.opacity = 0.25 + night * 0.75;
    for (const e of this.meshes) e.m.visible = Math.max(Math.abs(e.x - cam.x), Math.abs(e.z - cam.z)) - 66 < far;
  }
  private drawMap() {
    const cv = document.createElement('canvas'); cv.width = this.mapW; cv.height = this.mapH;
    const g = cv.getContext('2d')!; g.translate(-X0, -Z0);
    const img = (x: number, z: number) => {
      const h = this.terrainH(x, z);
      if (h < SEA) return '#176f7c';
      if (h > 60) return h > 120 ? '#c3ccd2' : '#7d6f5f';
      if (x > 120 && z < -120) return '#d9bc82';
      if (z > 120 || x < -120) return '#7e9457';
      return z > 266 ? '#d9bd86' : h > 14 ? '#8d3f2b' : h > 6 ? '#a9583a' : '#b9764a';
    };
    for (let z = Z0; z < Z0 + this.mapH; z += 10) for (let x = X0; x < X0 + this.mapW; x += 10) { g.fillStyle = img(x + 5, z + 5); g.fillRect(x, z, 10.5, 10.5); }
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      g.fillStyle = { old: '#c09a6c', mid: '#8f9896', sea: '#d8c39a', port: '#77827f', home: '#a89f7c' }[this.zone(i, j)];
      g.fillRect(c(i) - 25, c(j) - 25, 50, 50);
    }
    for (const rows of [4, 3] as number[]) {
      g.fillStyle = rows === 4 ? '#87919c' : '#a2926f';
      const bx = rows === 4 ? sfXb : lvXb, bz = rows === 4 ? sfZb : lvZb;
      for (let jj = 0; jj < rows; jj++) for (let ii = 0; ii < 5; ii++) g.fillRect(bx[ii] + 7, bz[jj] + 7, 50, 50);
    }
    g.fillStyle = 'rgba(35,28,30,.38)';
    for (const b of this.all) if (b.x1 - b.x0 > 2) g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
    g.strokeStyle = '#f2ead8'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath();
    for (const n of this.nodes) for (const m of n.nb) if (m > n.id) { g.moveTo(n.x, n.z); g.lineTo(this.nodes[m].x, this.nodes[m].z); }
    g.stroke();
    g.fillStyle = '#c99a5e'; for (const p of PIERS) g.fillRect(p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0);
    g.fillStyle = '#6f7a78'; g.beginPath(); g.ellipse(STADIUM.x, STADIUM.z, 56, 44, 0, 0, 7); g.fill(); g.fillStyle = '#5aa056'; g.beginPath(); g.ellipse(STADIUM.x, STADIUM.z, 30, 20, 0, 0, 7); g.fill();
    g.fillStyle = '#8b908e'; for (const [dx, dz] of [[-20, -18], [0, -18], [20, -18], [-20, 2], [0, 2], [20, 2]]) { g.beginPath(); g.arc(REFINERY.x + dx, REFINERY.z + dz, 7, 0, 7); g.fill(); }
    g.strokeStyle = '#ff78b8'; g.lineWidth = 3; g.beginPath(); g.arc(WHEEL.x, WHEEL.z, 9, 0, 7); g.stroke();
    // region labels — the San Andreas atlas view
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const [t, x, z, s] of [
      ['لس سانتوس', 0, 16, 46], ['سن فیرو', -492, 224, 40], ['لاس بنتوراس', 576, -456, 40],
      ['ماونت چیلیاد', -620, 470, 34], ['بون کانتی', 560, -700, 34], ['رد کانتی', 300, -60, 34],
      ['فلینت کانتی', -560, 430, 34], ['تیرا روبادا', -588, -120, 34], ['سنتا ماریا بیچ', 0, 330, 30],
      ['انجل پاین', -780, 560, 28], ['پالومینو کریک', 620, 60, 28], ['اقیانوس', -860, -760, 36], ['اقیانوس', 860, 240, 36],
    ] as [string, number, number, number][]) {
      g.font = `bold ${s}px Vazirmatn, Vazir, sans-serif`;
      g.lineWidth = Math.max(4, s / 7); g.strokeStyle = 'rgba(246,242,230,.92)'; g.strokeText(t, x, z);
      g.fillStyle = 'rgba(30,26,22,.85)'; g.fillText(t, x, z);
    }
    this.map = cv;
  }
}
