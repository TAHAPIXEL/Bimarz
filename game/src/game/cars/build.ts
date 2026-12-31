import * as THREE from 'three';
import { col, Geo, type V3 } from '../geo';
import { CARS, type Cols, type Kind, type Rim } from './catalog';
import { TEX, type TexKind } from './glb';

/** A small parametric cockpit for imported car meshes: dashboard, seats, wheel and headliner.
 *  Sized so the driver's eyes look OVER the dash through the windshield. */
function texCockpit(car: { L: number; W: number; H: number }, out: Built, wheels: { x: number; z: number; r: number }[]) {
  const { T } = out, cx = car.W * 0.36, floorY = car.H * 0.26, dashY = car.H * 0.55, drvX = car.W * 0.17;
  const dashZ = car.L * 0.2, seatZ = -car.L * 0.07, cabinT = car.H * 0.86;
  // dark half-cylinder liners hugging each cut-out wheel, inside the arches
  for (const w of wheels) {
    for (let i = 0; i < 7; i++) {
      const a0 = (i / 7) * Math.PI, a1 = ((i + 1) / 7) * Math.PI;
      const p0: V3 = [w.x, w.r * 0.78 + Math.sin(a0) * w.r * 0.8, w.z + Math.cos(a0) * w.r * 0.8];
      const p1: V3 = [w.x, w.r * 0.78 + Math.sin(a1) * w.r * 0.8, w.z + Math.cos(a1) * w.r * 0.8];
      T.hex([[p0[0] - 0.16, p0[1], p0[2]], [p0[0] + 0.16, p0[1], p0[2]], [p1[0] + 0.16, p1[1], p1[2]], [p1[0] - 0.16, p1[1], p1[2]]],
        [[p0[0] - 0.16, w.r * 0.5, p0[2]], [p0[0] + 0.16, w.r * 0.5, p0[2]], [p1[0] + 0.16, w.r * 0.5, p1[2]], [p1[0] - 0.16, w.r * 0.5, p1[2]]], col(0x0a0b0d), true);
    }
  }
  // floor and firewall, so the cockpit never opens onto the street through the grille
  T.box(0, floorY, 0, cx * 2.1, 0.03, car.L * 0.58, 0x14151a);
  T.box(0, floorY + (dashY - floorY) / 2, dashZ + 0.05, cx * 2.1, dashY - floorY, 0.05, 0x191b20);
  T.box(0, cabinT, -car.L * 0.1, cx * 1.85, 0.02, car.L * 0.34, 0x23252b); // headliner over the seats
  // dashboard slab, low enough to see over; instruments and a centre screen sit on it
  T.box(0, dashY, dashZ, cx * 2.05, 0.12, 0.3, 0x1e2025);
  T.box(drvX, dashY + 0.075, dashZ - 0.05, 0.3, 0.075, 0.12, 0x0c0d10);
  T.box(-cx * 0.5, dashY + 0.07, dashZ - 0.06, 0.18, 0.095, 0.015, 0x14283a);
  for (const s of [-1, 1]) { // seats with backs and headrests
    T.box(s * drvX, floorY + 0.14, seatZ, 0.44, 0.12, 0.48, 0x2a2d33);
    T.box(s * drvX, floorY + 0.42, seatZ - 0.2, 0.44, 0.46, 0.11, 0x2a2d33);
    T.box(s * drvX, floorY + 0.72, seatZ - 0.24, 0.22, 0.13, 0.08, 0x2a2d33);
  }
  // centre console between the seats
  T.box(0, floorY + 0.2, seatZ + 0.26, 0.16, 0.18, 0.36, 0x23252b);
}
/** Steering wheel + column as a separate geometry for the driven car. */
function texSteering(car: { L: number; W: number; H: number }, g: Geo) {
  const drvX = car.W * 0.17, y = car.H * 0.56, z = car.L * 0.14, R = 0.16, tilt = 0.38;
  const at = (a: number, r: number): V3 => [drvX + Math.cos(a) * r, y + Math.sin(a) * r * Math.cos(tilt), z + Math.sin(a) * r * Math.sin(tilt)];
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * Math.PI * 2, a1 = ((i + 1) / 14) * Math.PI * 2;
    g.bar(at(a0, R), at(a1, R), 0.016, 0x101114);
  }
  for (const a of [0, Math.PI]) g.bar(at(a, 0.02), at(a, R - 0.01), 0.02, 0x1d1f24);
  g.ball(drvX, y, z, 0.05, 0.05, 0.03, 8, 5, 0x191b1f);
  g.bar([drvX, y, z + 0.01], [drvX, y - 0.05, z + 0.16], 0.024, 0x141518);
}

/** Vertex "part" tags read by the car shader. */
export const PART = { body: 0, head: 1, tail: 2, inside: 3, screen: 4 } as const;
/** Gloss: 0 rubber/fabric, 0.5 plastic, 1 chrome. */
const MATTE = 0.05, FABRIC = 0.12, PLASTIC = 0.55, GLOSS = 0.8, CHROME = 1;

export interface Model {
  paint: THREE.BufferGeometry; trim: THREE.BufferGeometry | null; glass: THREE.BufferGeometry | null; plate: THREE.BufferGeometry;
  steer: THREE.BufferGeometry | null;
  steerAt: V3; seat: V3; eye: V3; needle: V3;
  wheels: { x: number; z: number; r: number; w: number; front: boolean; gi?: number }[];
  rim: Rim; halfL: number; halfW: number; roof: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
function curve(pts: [number, number][], x: number) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / Math.max(1e-6, pts[i][0] - pts[i - 1][0]));
  return pts[pts.length - 1][1];
}

/** Run a set of Geo calls and stamp their vertices with a part id and gloss. */
function tag(g: Geo, part: number, gloss: number, fn: () => void) {
  const n = g.u.length; fn();
  for (let i = n; i < g.u.length; i += 2) { g.u[i] = part; g.u[i + 1] = gloss; }
}

/** Smooth-shaded surface through a grid of points; outward normal is d(row) × d(col). */
function sheet(g: Geo, grid: V3[][], hex: number, part = 0, gloss = 0.5, flip = false) {
  const R = grid.length, C = grid[0].length, k = col(hex);
  const N: V3[][] = grid.map((row, r) => row.map((_, c) => {
    const a = grid[Math.min(R - 1, r + 1)][c], b = grid[Math.max(0, r - 1)][c], d = grid[r][Math.min(C - 1, c + 1)], e = grid[r][Math.max(0, c - 1)];
    const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = d[0] - e[0], vy = d[1] - e[1], vz = d[2] - e[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    if (l < 1e-9) return [0, 1, 0];
    const s = flip ? -1 / l : 1 / l; x *= s; y *= s; z *= s;
    return [x, y, z];
  }));
  const uv: [number, number] = [part, gloss];
  const tri = (i: [number, number], j: [number, number], m: [number, number]) => {
    const a = grid[i[0]][i[1]], b = grid[j[0]][j[1]], c = grid[m[0]][m[1]];
    const area = Math.hypot((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    if (area < 1e-8) return;
    g.tri(a, b, c, k, uv, uv, uv, [N[i[0]][i[1]], N[j[0]][j[1]], N[m[0]][m[1]]]);
  };
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
    if (flip) { tri([r, c], [r + 1, c + 1], [r + 1, c]); tri([r, c], [r, c + 1], [r + 1, c + 1]); }
    else { tri([r, c], [r + 1, c], [r + 1, c + 1]); tri([r, c], [r + 1, c + 1], [r, c + 1]); }
  }
}
/** The same surface on both sides of the car. */
function both(g: Geo, grid: V3[][], hex: number, part = 0, gloss = 0.5, flip = false) {
  sheet(g, grid, hex, part, gloss, flip);
  sheet(g, grid.map((r) => r.map((p) => [-p[0], p[1], p[2]] as V3)), hex, part, gloss, !flip);
}
const range = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

interface Built { P: Geo; T: Geo; G: Geo; steer: Geo; plate: Geo }

/** Core parametric body. `zo` shifts it along z (used for the truck cab). */
function body(kind: Exclude<Kind, 'moj'>, lod: number, out: Built, L: number, zo: number) {
  const car = CARS[kind], D = car.design, { P, T, G } = out, hi = lod === 0;
  const half = car.W / 2, H = D.type === 'truck' ? 2.45 : car.H, r = car.wheel;
  const isTruck = D.type === 'truck', pickup = D.type === 'pickup', hatch = D.type === 'hatch';
  const axleF = D.fo, axleR = D.fo + car.wb, archR = r + 0.055;
  const axles = isTruck ? [axleF] : [axleF, axleR];
  const Z = (d: number) => zo + L / 2 - d;
  const top = (d: number): number => {
    const pts: [number, number][] = [[0, D.noseY - 0.075], [0.13, D.noseY], [D.cowl * 0.55, lerp(D.noseY, D.cowlY, 0.68)], [D.cowl, D.cowlY], [D.deck, D.deckY]];
    if (pickup) pts.push([D.deck + 0.02, D.tailY], [L - 0.04, D.tailY], [L, D.tailY - 0.02]);
    else if (hatch) pts.push([L - 0.06, D.deckY - 0.015], [L, D.deckY - 0.055]);
    else pts.push([L - 0.14, D.tailY], [L, D.tailY - 0.08]);
    return curve(pts, d);
  };
  const bottom = (d: number) => {
    let y = D.clear + (d < 0.3 ? 0.025 : 0) + Math.max(0, d - (L - 0.55)) * (isTruck ? 0 : 0.22);
    for (const a of axles) { const dz = d - a; if (Math.abs(dz) < archR) y = Math.max(y, r + Math.sqrt(archR * archR - dz * dz)); }
    return y;
  };
  const halfW = (d: number) => half * curve([[0, 0.93], [0.3, 0.965], [0.9, 0.995], [1.5, 1], [L - 1, 0.995], [L - 0.35, 0.965], [L, pickup ? 0.98 : 0.9]], d);

  // curved nose and tail: every point is kept behind these surfaces, which rounds the plan view
  const bumpF = D.noseY - 0.2, bumpR = D.tailY - 0.28;
  const zF = (x: number, y: number) => Z(0) - D.round * Math.pow(Math.min(1, Math.abs(x) / half), 3.6) - Math.max(0, y - bumpF) * D.slope - Math.max(0, D.clear + 0.16 - y) * 0.3;
  const rearRound = pickup || isTruck ? 0.04 : D.round * 0.75;
  const zR = (x: number, y: number) => Z(L) + rearRound * Math.pow(Math.min(1, Math.abs(x) / half), 3.6) + Math.max(0, y - bumpR) * (hatch ? 0.22 : pickup || isTruck ? 0 : 0.16) + Math.max(0, D.clear + 0.14 - y) * 0.25;
  const fit = (x: number, y: number, z: number): V3 => [x, y, clamp(z, zR(x, y), zF(x, y))];

  /** 12-point half cross-section from the floor centre to the top centre. */
  const section = (d: number): V3[] => {
    const w = halfW(d), yb = bottom(d), yt = Math.max(top(d), yb + 0.1), z = Z(d);
    const ym = Math.max(yb + 0.035, Math.min(yt - 0.13, lerp(D.noseY, D.tailY, clamp(d / L, 0, 1)) - 0.19));
    const y3 = Math.min(yb + 0.15, ym - 0.012);
    const pts: [number, number][] = [[0, yb + 0.02], [0.84, yb], [0.95, yb + 0.02], [0.978, y3], [1, lerp(y3, ym, 0.6)], [0.992, ym], [0.968, ym + 0.018], [0.945, yt - 0.048], [0.895, yt], [0.62, yt + 0.02], [0.3, yt + 0.033], [0, yt + 0.038]];
    return pts.map(([fx, y]) => fit(fx * w, y, z));
  };

  // ── station list, denser at the ends and around wheel arches
  const set: number[] = [0, 0.025, 0.06, 0.11, 0.17, 0.25, L - 0.25, L - 0.16, L - 0.09, L - 0.045, L - 0.015, L, D.cowl, D.deck, D.bp, D.deck + 0.02];
  const step = hi ? 0.19 : 0.36;
  for (let d = 0.36; d < L - 0.3; d += step) set.push(d);
  const na = hi ? 10 : 5;
  for (const a of axles) { for (let i = 0; i <= na; i++) set.push(a + Math.cos((i / na) * Math.PI) * archR * 0.999); set.push(a - archR - 0.012, a + archR + 0.012); }
  const ds = set.filter((d) => d >= 0 && d <= L).sort((a, b) => a - b).filter((d, i, a) => i === 0 || d - a[i - 1] > 0.006);
  const secs = ds.map(section);

  const cladHex = D.cladding ? 0x1c1d1f : null;
  const strip = (from: number, to: number) => secs.map((s) => s.slice(from, to + 1));
  both(T, strip(0, 2), 0x0d0e10, PART.body, MATTE);
  if (cladHex) both(T, strip(2, 4), cladHex, PART.body, FABRIC + 0.2); else { both(P, strip(2, 3), 0xdadada); both(P, strip(3, 4), 0xffffff); }
  both(P, strip(4, 5), 0xffffff); both(P, strip(5, 6), 0xffffff); both(P, strip(6, 8), 0xffffff);
  // hood and trunk, leaving the cabin (and the pickup bed) open
  const openTo = pickup ? L - 0.06 : D.deck;
  const a0 = ds.findIndex((d) => d >= D.cowl - 0.001), a1 = ds.findIndex((d) => d >= openTo - 0.001);
  both(P, secs.slice(0, a0 + 1).map((s) => s.slice(8, 12)), 0xffffff);
  if (a1 >= 0 && a1 < ds.length - 1) both(P, secs.slice(a1).map((s) => s.slice(8, 12)), 0xffffff);

  // ── nose and tail caps
  const cap = (d: number, front: boolean) => {
    const s = section(d), yb = bottom(d), yt = Math.max(top(d), yb + 0.1), w = halfW(d);
    const side: [number, number][] = [[yb, 0.84 * w], ...s.slice(2, 9).map((p) => [p[1], Math.abs(p[0])] as [number, number])];
    const topY = (x: number) => yt + 0.038 * (1 - Math.min(1, x / (0.895 * w)) ** 2);
    const rows = range(hi ? 10 : 6).map((u) => range(hi ? 8 : 5).map((v) => {
      const xe = u * 0.945 * w, y = lerp(yb, topY(xe), v), x = u * curve(side, y);
      return [x, y, front ? zF(x, y) : zR(x, y)] as V3;
    }));
    both(P, rows, 0xffffff, PART.body, 0.5, !front);
  };
  cap(0, true); if (!pickup) cap(L, false);
  if (pickup) { // flat tailgate
    const w = halfW(L), y0 = bottom(L) + 0.1, y1 = D.tailY;
    both(P, range(4).map((u) => range(3).map((v) => [u * w * 0.96, lerp(y0, y1, v), Z(L) + 0.01] as V3)), 0xffffff, 0, 0.5, true);
    T.box(0, lerp(y0, y1, 0.66), Z(L) - 0.012, w * 1.5, 0.05, 0.025, 0x20242a);
  }

  // ── decals that follow the nose / tail surface
  const decal = (g: Geo, cols: Cols, ref: number, front: boolean, hex: number, part: number, gloss: number, off: number, grow = 0) => {
    if (!cols.length) return;
    const pts: [number, number, number][] = [];
    for (let i = 0; i < cols.length - 1; i++) for (const t of range(hi ? 3 : 1).slice(0, -1)) pts.push([lerp(cols[i][0], cols[i + 1][0], t), lerp(cols[i][1], cols[i + 1][1], t), lerp(cols[i][2], cols[i + 1][2], t)]);
    pts.push(cols[cols.length - 1]);
    const e = grow;
    const grid = pts.map(([fx, lo, hi_], i) => {
      const x = fx * half + (i === 0 && cols[0][0] > 0 ? -e : i === pts.length - 1 ? e : 0);
      return range(hi ? 2 : 1).map((v) => { const y = lerp(ref + lo - e, ref + hi_ + e, v); return [x, y, front ? zF(x, y) + off : zR(x, y) - off] as V3; });
    });
    both(g, grid, hex, part, gloss, !front);
  };
  const headRef = D.noseY, tailRef = D.tailRef ?? D.tailY;
  if (D.round4) {
    for (const [fx] of D.head) for (const s of [-1, 1]) {
      const x = s * fx * half, y = D.noseY - 0.11, rr = 0.074, n = hi ? 16 : 8;
      const disc = (g: Geo, rad: number, off: number, hex: number, part: number, gloss: number) => tag(g, part, gloss, () => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; g.tri([x, y, zF(x, y) + off], [x + Math.cos(a) * rad, y + Math.sin(a) * rad, zF(x, y) + off], [x + Math.cos(b) * rad, y + Math.sin(b) * rad, zF(x, y) + off], col(hex)); } });
      disc(T, rr + 0.014, 0.014, 0xd9dcdc, PART.body, CHROME); disc(T, rr, 0.02, 0xfff1cf, PART.head, GLOSS);
    }
    decal(T, D.grille, headRef, true, 0x24272a, PART.body, PLASTIC, 0.012);
  } else {
    decal(T, D.head, headRef, true, D.grilleStyle === 'mesh' ? 0x121416 : 0xc9cdd0, PART.body, CHROME, 0.008, 0.018);
    const inset: Cols = D.head.map(([x, lo, up], i) => [i === 0 ? x + 0.015 : i === D.head.length - 1 ? x - 0.012 : x, lo + 0.012, up - 0.012]);
    decal(T, inset, headRef, true, 0xf2ecd8, PART.head, GLOSS, 0.017);
    if (hi) for (const [t, hex] of [[0.34, 0x50565c], [0.72, 0xd9dde0]] as [number, number][]) { // projector and reflector
      const i = Math.min(D.head.length - 2, Math.floor(t * (D.head.length - 1))), a = D.head[i], b = D.head[i + 1], u = t * (D.head.length - 1) - i;
      const x = lerp(a[0], b[0], u), y = lerp((a[1] + a[2]) / 2, (b[1] + b[2]) / 2, u);
      decal(T, [[x - 0.045, y - 0.018, y + 0.018], [x, y - 0.026, y + 0.026], [x + 0.045, y - 0.018, y + 0.018]], headRef, true, hex, PART.head, CHROME, 0.022);
    }
    // indicator
    const last = D.head[D.head.length - 1], prev = D.head[D.head.length - 2];
    decal(T, [[lerp(prev[0], last[0], 0.45), lerp(prev[1], last[1], 0.45) + 0.008, lerp(prev[1], last[1], 0.45) + 0.03], [last[0] - 0.012, last[1] + 0.006, last[1] + 0.024]], headRef, true, 0xf0921e, PART.body, GLOSS, 0.021);
  }
  // grille and lower intake
  if (!D.round4) decal(T, D.grille, headRef, true, 0x0a0b0d, PART.body, PLASTIC, 0.01, 0.004);
  if (D.grille.length) {
    const g0 = D.grille[0], g1 = D.grille[D.grille.length - 1];
    const bars = D.grilleStyle === 'mesh' ? 4 : D.grilleStyle === 'bar' ? 1 : 3, hex = D.grilleStyle === 'mesh' ? 0x3a3f44 : 0xcfd3d5;
    for (let i = 1; i <= bars; i++) {
      const t = i / (bars + 1), line = (c: [number, number, number]): [number, number, number] => { const y = lerp(c[1], c[2], t), h = D.grilleStyle === 'bar' ? 0.014 : 0.0055; return [c[0], y - h, y + h]; };
      decal(T, [line(g0), line(g1)], headRef, true, hex, PART.body, D.grilleStyle === 'mesh' ? PLASTIC : CHROME, D.round4 ? 0.02 : 0.018);
    }
    if (D.grilleStyle === 'chrome') decal(T, [[g0[0], g0[2] - 0.004, g0[2] + 0.014], [g1[0], g1[2] - 0.004, g1[2] + 0.014]], headRef, true, 0xd6d9da, PART.body, CHROME, 0.02);
    if (!D.round4) decal(T, [[0, (g0[1] + g0[2]) / 2 - 0.028, (g0[1] + g0[2]) / 2 + 0.028], [0.055, (g0[1] + g0[2]) / 2 - 0.018, (g0[1] + g0[2]) / 2 + 0.018]], headRef, true, 0xd2d5d7, PART.body, CHROME, 0.026); // plain badge, no trademark
  }
  decal(T, D.intake, headRef, true, 0x0a0b0d, PART.body, PLASTIC, 0.012);
  if (D.intake.length && !D.chromeBumper) { // fog lamps and lip
    const i = D.intake[D.intake.length - 1], x = Math.min(0.8, i[0] + 0.16);
    decal(T, [[x - 0.07, i[1] + 0.02, i[1] + 0.085], [x + 0.06, i[1] + 0.035, i[1] + 0.085]], headRef, true, 0x0c0d0f, PART.body, PLASTIC, 0.012);
    decal(T, [[x - 0.04, i[1] + 0.035, i[1] + 0.07], [x + 0.035, i[1] + 0.045, i[1] + 0.07]], headRef, true, 0xe8ebef, PART.head, GLOSS, 0.018);
  }
  const lipHex = D.chromeBumper ? 0xd4d7d8 : 0x17181a, lipG = D.chromeBumper ? CHROME : PLASTIC;
  if (D.chromeBumper) {
    decal(T, [[0, -0.34, -0.25], [0.6, -0.34, -0.25], [0.98, -0.34, -0.25]], headRef, true, lipHex, PART.body, lipG, 0.055);
    decal(T, [[0, -0.36, -0.27], [0.6, -0.36, -0.27], [0.98, -0.36, -0.27]], tailRef, false, lipHex, PART.body, lipG, 0.055);
  } else {
    const yl = D.clear + 0.05 - headRef;
    decal(T, [[0, yl - 0.02, yl + 0.035], [0.55, yl - 0.02, yl + 0.035], [0.86, yl, yl + 0.05]], headRef, true, lipHex, PART.body, lipG, 0.016);
    const yr = D.clear + (isTruck ? 0.05 : 0.17) - tailRef;
    if (!pickup && !isTruck) decal(T, [[0, yr - 0.04, yr + 0.07], [0.55, yr - 0.04, yr + 0.07], [0.88, yr - 0.02, yr + 0.08]], tailRef, false, 0x1a1b1d, PART.body, PLASTIC, 0.012);
  }
  // tail lamps
  if (D.strip === 'red') decal(T, [[0, D.tail[0][1] + 0.015, D.tail[0][2] - 0.015], [D.tail[0][0], D.tail[0][1] + 0.01, D.tail[0][2] - 0.01]], tailRef, false, 0x5a0d10, PART.body, GLOSS, 0.011);
  if (D.tail.length) {
    decal(T, D.tail, tailRef, false, 0x2a0708, PART.body, GLOSS, 0.008, 0.012);
    decal(T, D.tail, tailRef, false, 0xc4121a, PART.tail, GLOSS, 0.016);
    const t0 = D.tail[0], t1 = D.tail[D.tail.length - 1];
    if (!isTruck && !pickup) {
      const vertical = hatch;
      const rev: Cols = vertical ? [[t0[0] + 0.015, t0[1] + 0.11, t0[1] + 0.17], [t1[0] - 0.02, t1[1] + 0.09, t1[1] + 0.15]] : [[t1[0] - 0.12, t1[1] + 0.012, t1[1] + 0.05], [t1[0] - 0.02, t1[1] + 0.015, t1[1] + 0.05]];
      if (t0[0] > 0 || !vertical) decal(T, rev, tailRef, false, 0xe9e4d6, PART.body, GLOSS, 0.022);
      decal(T, [[t1[0] - 0.13, t1[2] - 0.045, t1[2] - 0.012], [t1[0] - 0.02, t1[2] - 0.045, t1[2] - 0.012]], tailRef, false, 0xf08a14, PART.body, GLOSS, 0.022);
    }
    if (D.strip === 'chrome' && !D.chromeBumper) { const y = t0[1] - 0.04; decal(T, [[0, y, y + 0.022], [0.38, y, y + 0.022]], tailRef, false, 0xd2d5d7, PART.body, CHROME, 0.018); }
    if (D.strip === 'black') { const y = (t0[1] + t0[2]) / 2; decal(T, [[0, y - 0.03, y + 0.02], [t0[0] - 0.04, y - 0.03, y + 0.02]], tailRef, false, 0x1c1e21, PART.body, PLASTIC, 0.011); }
  }

  // ── side details: shut lines, handles, arch lips, mirrors, sill
  const sideAt = (d: number, a: number, b: number, grow = 1.004): V3[] => section(d).slice(a, b + 1).map((p) => [p[0] * grow, p[1], p[2]]);
  const shut = (d: number) => both(T, [sideAt(d, 3, 8), sideAt(d + 0.013, 3, 8)], 0x0b0c0e, PART.body, MATTE);
  const rearDoor = isTruck || pickup ? 0 : Math.min(D.deck - 0.06, axleR - archR * 0.55);
  shut(D.cowl + 0.04); shut(D.bp);
  if (rearDoor > D.bp + 0.4) shut(rearDoor);
  const handleAt = (d: number) => {
    const y = top(d) - 0.14, w = halfW(d) * 0.985;
    for (const s of [-1, 1]) { tag(T, 0, D.chromeBumper || kind === 'dena' || kind === 'shahin' ? CHROME : PLASTIC, () => T.box(s * w, y, Z(d), 0.04, 0.036, 0.16, D.chromeBumper || kind === 'dena' || kind === 'shahin' ? 0xd2d5d7 : 0x1b1d20, 0, 1, true)); }
  };
  handleAt(D.bp - 0.2); if (rearDoor > D.bp + 0.4) handleAt(Math.min(rearDoor - 0.15, D.bp + 0.75));
  for (const a of axles) {
    const n = hi ? 16 : 8, inner: V3[] = [], outer: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const an = (i / n) * Math.PI, d = a - Math.cos(an) * archR, w = halfW(d);
      const y0 = r + Math.sin(an) * archR, y1 = r + Math.sin(an) * (archR + (cladHex ? 0.075 : 0.028));
      const d1 = a - Math.cos(an) * (archR + (cladHex ? 0.075 : 0.028));
      inner.push(fit(w * 1.006, y0, Z(d))); outer.push(fit(w * 1.008, y1, Z(d1)));
    }
    both(T, [inner, outer], cladHex ?? 0x222427, PART.body, PLASTIC, false);
    // dark wheel well
    both(T, [inner, inner.map((p) => [p[0] - 0.3, p[1], p[2]] as V3)], 0x050506, PART.inside, MATTE);
  }
  if (D.strip === 'black' || kind === 'samand' || kind === 'pars' || kind === 'taxi') { // side protection strip
    const rows = range(12).map((t) => { const d = lerp(axleF + archR + 0.04, axleR - archR - 0.04, t), w = halfW(d), y = lerp(D.noseY, D.tailY, d / L) - 0.28; return [[w * 1.008, y - 0.026, Z(d)], [w * 1.011, y + 0.026, Z(d)]] as V3[]; });
    both(T, rows, 0x1b1d1f, PART.body, PLASTIC);
  }
  if (kind === 'gasht') { // police livery: green band, no emblem
    const rows = range(18).map((t) => { const d = lerp(0.12, L - 0.12, t), w = halfW(d), y = lerp(D.noseY, D.tailY, d / L) - 0.17; return [fit(w * 1.012, y - 0.08, Z(d)), fit(w * 1.012, y + 0.04, Z(d))]; });
    both(T, rows, 0x0f7a4a, PART.body, GLOSS);
    const hood = range(6).map((t) => { const d = lerp(D.cowl - 0.05, 0.2, t); return [[0.34, top(d) + 0.047, Z(d)], [0, top(d) + 0.05, Z(d)]] as V3[]; });
    both(T, hood, 0x0f7a4a, PART.body, GLOSS, true);
  }
  if (kind === 'taxi') for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const d = D.cowl + 0.2 + i * 0.17; T.box(s * halfW(d) * 1.004, top(d) - 0.2 - (i % 2) * 0.06, Z(d), 0.012, 0.06, 0.17, 0x121316); }
  // mirrors
  { const d = D.cowl + (isTruck ? 0.02 : 0.1), y = top(d) + (isTruck ? 0.12 : 0.04), w = halfW(d) * 0.93;
    for (const s of [-1, 1]) {
      const mx = s * (w + (isTruck ? 0.22 : 0.135)), mh = isTruck ? 0.42 : pickup ? 0.24 : 0.12, mw = isTruck ? 0.14 : 0.2;
      tag(T, 0, PLASTIC, () => T.bar([s * w, y, Z(d)], [mx - s * 0.05, y + 0.04, Z(d) - 0.01], 0.022, 0x17181a));
      const shell = isTruck || pickup || kind === 'pride' || kind === 'paykan' ? T : P;
      shell.ball(mx, y + 0.05 + mh * 0.4, Z(d), mw / 2 + 0.012, mh / 2 + 0.008, 0.065, hi ? 10 : 6, hi ? 7 : 4, shell === P ? 0xffffff : 0x16171a);
      tag(T, 0, CHROME, () => T.box(mx, y + 0.05 + mh * 0.4 - mh * 0.34, Z(d) - 0.066, mw * 0.8, mh * 0.68, 0.01, 0x9fb4c4, 0, 1, true));
    } }

  // ── greenhouse
  const beltX = (d: number) => halfW(d) * 0.895;
  const roofX = halfW(D.bp) * D.roofW, roofTop = H - (D.rails ? 0.04 : 0);
  const edgeY = roofTop - 0.055;
  const sidePt = (d: number, t: number, grow = 0): V3 => {
    const x = lerp(beltX(d), roofX, t) + Math.sin(t * Math.PI) * 0.014 + grow;
    const roofSag = 0.03 * clamp((Math.abs(d - (D.roofF + D.roofR) / 2) / ((D.roofR - D.roofF) / 2 + 0.01) - 0.55) / 0.45, 0, 1);
    return [x, lerp(top(d), edgeY - roofSag, t), Z(d)];
  };
  const dA = (t: number) => lerp(D.cowl, D.roofF, t), dC = (t: number) => lerp(D.deck, D.roofR, t);
  const cw = (t: number) => D.cw * lerp(1.25, 0.8, t);
  const pane = (g: Geo, from: (t: number) => number, to: (t: number) => number, t0: number, t1: number, hex: number, gloss: number, grow = 0) => {
    const rows = range(hi ? 6 : 3).map((u) => range(hi ? 5 : 2).map((v) => { const t = lerp(t0, t1, v); return sidePt(lerp(from(t), to(t), u), t, grow); }));
    both(g, rows, hex, PART.body, gloss);
  };
  const B = D.bp;
  pane(P, dA, (t) => dA(t) + 0.075, 0, 1, 0xffffff, 0.5, 0.004);                 // A pillar
  pane(G, (t) => dA(t) + 0.075, () => B - 0.04, 0.04, 0.93, 0x86a6b4, 1);        // front side glass
  pane(T, () => B - 0.04, () => B + 0.045, 0, 1, 0x0b0c0e, GLOSS, 0.005);        // B pillar
  const rearFrom = () => B + 0.045, cEnd = (t: number) => dC(t) - cw(t);
  if (pickup || isTruck) pane(P, rearFrom, (t) => dC(t), 0, 1, 0xffffff, 0.5);
  else {
    const q = hatch ? 0 : 0.2;
    pane(G, rearFrom, (t) => Math.max(rearFrom(), cEnd(t) - q), 0.04, 0.93, 0x86a6b4, 1);
    if (q) { // fixed quarter light behind the rear door
      pane(T, (t) => cEnd(t) - q, (t) => cEnd(t) - q + 0.03, 0.02, 0.95, 0x0b0c0e, GLOSS, 0.004);
      pane(G, (t) => cEnd(t) - q + 0.03, cEnd, 0.04, 0.93, 0x86a6b4, 1);
    }
    pane(P, cEnd, dC, 0, 1, 0xffffff, 0.5, 0.003);
  }
  pane(P, dA, dC, 0.93, 1.001, 0xffffff, 0.5, 0.008);                            // roof rail
  pane(T, dA, dC, 0, 0.045, D.strip === 'chrome' ? 0xc9cdcf : 0x0d0e10, D.strip === 'chrome' ? CHROME : PLASTIC, 0.01); // belt seal
  // windshield, roof and rear window
  const screen = (d0: number, d1: number, y0: number, x0: number, bulge: number, front: boolean) => {
    const rows = range(hi ? 8 : 4).map((u) => range(hi ? 6 : 3).map((v) => {
      const k = 1 - u * u, d = lerp(d0, d1, v) + (front ? -1 : 1) * k * lerp(bulge, 0.035, v);
      return [u * lerp(x0, roofX, v), lerp(y0, edgeY, v) + k * lerp(0.03, 0.055, v), Z(d)] as V3;
    }));
    return rows;
  };
  const ws = screen(D.cowl, D.roofF, top(D.cowl) + 0.004, beltX(D.cowl), 0.13, true);
  both(G, ws, 0x86a6b4, PART.body, 1, false);
  const rearGlass = screen(D.deck, D.roofR, top(D.deck) + 0.004, beltX(D.deck), pickup || isTruck ? 0.02 : 0.1, false);
  if (pickup || isTruck) {
    both(P, rearGlass, 0xffffff, 0, 0.5, true);
    both(G, rearGlass.map((row) => row.slice(1, -1).map((p) => [p[0] * 0.82, p[1], p[2] - 0.008] as V3)), 0x86a6b4, 0, 1, true);
  } else both(G, rearGlass, 0x86a6b4, PART.body, 1, true);
  // black surrounds
  for (const [grid, fl] of [[ws, false], [rearGlass, true]] as [V3[][], boolean][]) {
    const lift = (p: V3): V3 => [p[0], p[1] + 0.008, p[2]];
    both(T, grid.map((row) => [lift(row[0]), lift([row[0][0], lerp(row[0][1], row[1][1], 0.35), lerp(row[0][2], row[1][2], 0.35)])]), 0x0b0c0e, 0, PLASTIC, fl);
  }
  const roof = range(hi ? 10 : 5).map((u) => range(hi ? 6 : 4).map((x) => {
    const d = lerp(D.roofF, D.roofR, u), k = 1 - x * x, endF = u === 0 ? -0.035 * k : 0, endR = u === 1 ? 0.035 * k : 0;
    const sag = sidePt(d, 1)[1];
    return [x * roofX, sag + k * 0.055 + (x === 1 ? 0.006 : 0), Z(d + endF + endR)] as V3;
  }));
  both(P, roof, 0xffffff, 0, 0.5, true);
  // headliner, seen from the cockpit
  both(T, roof.map((row) => row.map((p) => [p[0] * 0.97, p[1] - 0.035, p[2]] as V3)), 0xb9b5ab, PART.inside, FABRIC, false);
  if (D.rails) for (const s of [-1, 1]) tag(T, 0, GLOSS, () => { T.bar([s * roofX * 0.86, H - 0.01, Z(D.roofF + 0.12)], [s * roofX * 0.86, H - 0.01, Z(D.roofR - 0.12)], 0.02, 0x2a2d30); for (const d of [D.roofF + 0.15, D.roofR - 0.18]) T.box(s * roofX * 0.86, H - 0.07, Z(d), 0.05, 0.06, 0.1, 0x222427); });
  if (D.spoiler) tag(P, 0, 0.5, () => P.box(0, D.tailY + 0.01, Z(L - 0.2), car.W * 0.66, 0.035, 0.18, 0xffffff, 0, 0.94, true));
  if (hatch) { P.box(0, sidePt(D.roofR, 1)[1] + 0.012, Z(D.roofR + 0.08), roofX * 1.7, 0.035, 0.2, 0xffffff, 0, 0.92, true); tag(T, PART.tail, GLOSS, () => T.box(0, sidePt(D.roofR, 1)[1] + 0.02, Z(D.roofR + 0.19), 0.24, 0.02, 0.012, 0xc4121a)); }
  // wipers, antenna, exhaust
  if (hi) for (const x of [0.36, -0.14]) tag(T, 0, PLASTIC, () => { T.bar([x, top(D.cowl) + 0.035, Z(D.cowl + 0.015)], [x - 0.42, top(D.cowl) + 0.1, Z(D.cowl + 0.13)], 0.008, 0x0a0a0c); });
  if (!pickup && !isTruck) {
    tag(T, 0, PLASTIC, () => T.bar([0, sidePt(D.roofR - 0.15, 1)[1] + 0.06, Z(D.roofR - 0.15)], [0, sidePt(D.roofR - 0.15, 1)[1] + 0.28, Z(D.roofR + 0.12)], 0.006, 0x0c0d0f));
    tag(T, 0, CHROME, () => T.box(-half * 0.56, D.clear + 0.075, Z(L - 0.13), 0.09, 0.06, 0.14, 0x8d9296, 0, 1, true));
  }
  if (kind === 'taxi') { tag(T, PART.screen, PLASTIC, () => T.box(0, sidePt(B, 1)[1] + 0.075, Z(B), 0.56, 0.16, 0.22, 0xf6e6b0, 0, 0.8)); tag(T, 0, PLASTIC, () => T.box(0, sidePt(B, 1)[1] + 0.05, Z(B), 0.62, 0.03, 0.26, 0x17181a)); }
  if (kind === 'gasht') tag(T, 0, PLASTIC, () => T.box(0, sidePt(B, 1)[1] + 0.055, Z(B), 1.08, 0.045, 0.3, 0x14161a));

  // ── interior
  const floorY = D.clear + (pickup || isTruck ? 0.16 : 0.1);
  const inHex = D.cabin, dark = 0x2b2e34, cx = beltX(D.bp) * 0.96;
  const zc = (d: number) => Z(d);
  const seatD = B - 0.27, seatY = floorY + 0.17, drvX = Math.min(0.37, cx * 0.5);
  tag(T, PART.inside, FABRIC, () => {
    T.flat(-cx, zc(pickup || isTruck ? D.deck : Math.min(D.deck, L - 0.35)), cx, zc(D.cowl - 0.08), floorY, 0x141518);
    T.box(0, floorY, zc(D.cowl - 0.08), cx * 1.9, top(D.cowl) - floorY - 0.1, 0.03, dark);
    // door cards with armrests
    for (const s of [-1, 1]) {
      const rows = range(8).map((u) => { const d = lerp(D.cowl, pickup || isTruck ? D.deck : D.deck - 0.1, u), x = s * beltX(d) * 0.955; return [[x, floorY, Z(d)], [x, top(d) - 0.015, Z(d)]] as V3[]; });
      sheet(T, rows, inHex, PART.inside, FABRIC, s > 0);
      T.box(s * (cx - 0.035), floorY + 0.3, zc(B), 0.09, 0.05, 0.9, dark, 0, 1, true);
    }
  });
  tag(T, PART.inside, PLASTIC, () => { // dashboard
    const y1 = top(D.cowl) - 0.035;
    T.box(0, y1 - 0.2, zc(D.cowl + 0.1), cx * 1.93, 0.2, 0.3, inHex === 0x6a3b32 ? 0x241a16 : 0x26282c, 0, 0.96, true);
    T.box(0, y1 - 0.02, zc(D.cowl + 0.06), cx * 1.93, 0.035, 0.34, dark);
    T.box(drvX, y1 - 0.01, zc(D.cowl + 0.2), 0.34, 0.075, 0.12, dark, 0, 0.8);        // instrument hood
    for (const s of [-1, 1]) T.box(s * cx * 0.8, y1 - 0.12, zc(D.cowl + 0.257), 0.14, 0.06, 0.015, 0x0b0b0d);
    T.box(0, floorY, zc(D.cowl + 0.34), 0.2, y1 - floorY - 0.18, 0.16, 0x202226);         // centre console
    T.box(0, floorY, zc(seatD), 0.18, 0.16, 0.5, 0x202226);
    T.bar([0, floorY + 0.15, zc(D.cowl + 0.55)], [0, floorY + 0.34, zc(D.cowl + 0.6)], 0.017, 0x8d9296);
    T.ball(0, floorY + 0.36, zc(D.cowl + 0.6), 0.04, 0.04, 0.04, 8, 5, 0x101113);
    T.box(0, H - 0.165, zc(D.roofF - 0.04), 0.17, 0.048, 0.03, 0x111214);                    // rear-view mirror
  });
  tag(T, PART.screen, PLASTIC, () => {
    const y1 = top(D.cowl) - 0.035;
    T.box(0, y1 - 0.13, zc(D.cowl + 0.256), 0.22, 0.11, 0.01, kind === 'paykan' || kind === 'pride' || isTruck || pickup ? 0x1a1a14 : 0x123844);
    for (const s of [-1, 1]) T.box(drvX + s * 0.072, y1 - 0.045, zc(D.cowl + 0.262), 0.105, 0.075, 0.008, 0x14333c); // gauges
  });
  const seat = (x: number, d: number, w: number, back: number, head: boolean) => tag(T, PART.inside, FABRIC, () => {
    const h = inHex === 0x6a3b32 ? 0x6a3b32 : new THREE.Color(inHex).multiplyScalar(0.82).getHex();
    T.box(x, floorY, zc(d + 0.02), w * 0.9, seatY - floorY - 0.08, 0.36, dark);
    T.box(x, seatY - 0.08, zc(d - 0.02), w, 0.1, 0.5, h, 0, 0.94, true);
    const z0 = zc(d + 0.22), z1 = zc(d + 0.36), y1 = back;
    T.hex([[x - w / 2, seatY, z0 - 0.11], [x + w / 2, seatY, z0 - 0.11], [x + w / 2, seatY, z0 + 0.02], [x - w / 2, seatY, z0 + 0.02]],
      [[x - w * 0.42, y1, z1 - 0.07], [x + w * 0.42, y1, z1 - 0.07], [x + w * 0.42, y1, z1 + 0.02], [x - w * 0.42, y1, z1 + 0.02]], col(h), true);
    for (const s of [-1, 1]) T.bar([x + s * w * 0.46, seatY + 0.02, z0 - 0.02], [x + s * w * 0.4, y1 - 0.05, z1 - 0.01], 0.035, inHex);
    if (head) { T.bar([x, y1, z1 - 0.02], [x, y1 + 0.08, z1 - 0.025], 0.012, 0x777a7e); T.box(x, y1 + 0.05, z1 - 0.03, 0.24, 0.15, 0.09, h, 0, 0.85, true); }
  });
  const backTop = Math.min(top(D.bp) + 0.15, H - 0.37);
  seat(drvX, seatD, 0.46, backTop, true); seat(-drvX, seatD, 0.46, backTop, true);
  if (!pickup && !isTruck) {
    const rd = Math.min(D.deck - 0.5, axleR - 0.15);
    seat(0, rd, cx * 1.75, Math.min(backTop, top(D.deck) + 0.1), false);
    for (const s of [-1, 1]) tag(T, PART.inside, FABRIC, () => T.box(s * drvX, Math.min(backTop, top(D.deck) + 0.1) - 0.01, zc(rd + 0.36), 0.22, 0.12, 0.08, inHex, 0, 0.85, true));
    if (!hatch) tag(T, PART.inside, FABRIC, () => T.flat(-cx, zc(D.deck), cx, zc(rd + 0.36), top(D.deck) - 0.06, dark));
    else tag(T, PART.inside, FABRIC, () => T.box(0, floorY, zc(L - 0.3), cx * 1.8, top(D.deck) - floorY - 0.2, 0.04, dark));
  }
  if (pickup) { // cargo bed
    const x = halfW(L - 0.5) * 0.9, z0 = Z(L - 0.05), z1 = Z(D.deck + 0.08), y = D.clear + 0.36;
    T.box(0, y - 0.05, (z0 + z1) / 2, x * 2, 0.05, z1 - z0, 0x26282a);
    for (let i = -3; i <= 3; i++) T.box(i * x * 0.27, y, (z0 + z1) / 2, 0.05, 0.012, z1 - z0 - 0.1, 0x151617);
    for (const s of [-1, 1]) {
      sheet(T, [[[s * x, y, z1], [s * x, D.tailY - 0.01, z1]], [[s * x, y, z0], [s * x, D.tailY - 0.01, z0]]], 0x1d2f4a, 0, PLASTIC, s > 0);
      P.box(s * (halfW(L - 0.5) * 0.93), D.tailY - 0.02, (z0 + z1) / 2, 0.09, 0.05, z1 - z0, 0xffffff);
      for (let i = 0; i < 4; i++) T.box(s * halfW(L - 0.5) * 1.004, y + 0.12, lerp(z0 + 0.25, z1 - 0.25, i / 3), 0.02, D.tailY - y - 0.22, 0.05, 0x10325c);
    }
    T.box(0, y, z1 - 0.02, x * 2, D.tailY - y, 0.03, 0x1d2f4a);
    T.box(0, D.clear - 0.1, Z(L + 0.03), car.W * 0.86, 0.14, 0.09, 0x202326, 0, 1, true);
  }
  // steering wheel (separate for the driven car so it can turn)
  const steerY = top(D.cowl) - 0.12, steerZ = zc(D.cowl + 0.42);
  {
    const g = hi ? out.steer : T, ox = hi ? 0 : drvX, oy = hi ? 0 : steerY, oz = hi ? 0 : steerZ, n = hi ? 20 : 8, R = 0.175, tilt = 0.38;
    const at = (a: number, rad: number): V3 => [ox + Math.cos(a) * rad, oy + Math.sin(a) * rad * Math.cos(tilt), oz + Math.sin(a) * rad * Math.sin(tilt)];
    tag(g, PART.inside, PLASTIC, () => {
      for (let i = 0; i < n; i++) g.bar(at((i / n) * 6.2832, R), at(((i + 1) / n) * 6.2832, R), 0.017, 0x101113);
      for (const a of [0, Math.PI, Math.PI * 1.5]) g.bar(at(a, 0.02), at(a, R - 0.01), 0.022, 0x1d1f23);
      g.ball(ox, oy, oz, 0.062, 0.055, 0.03, 10, 6, 0x222428);
      g.bar([ox, oy, oz + 0.01], [ox, oy - 0.07, oz + 0.2], 0.028, 0x151619);
    });
  }
  return { seat: [drvX, seatY, zc(seatD + 0.12)] as V3, steerAt: [drvX, steerY, steerZ] as V3, eye: [drvX, Math.min(H - 0.2, Math.max(top(D.cowl) + 0.2, seatY + 0.66)), zc(seatD + 0.17)] as V3, needle: [drvX + 0.072, top(D.cowl) - 0.043, zc(D.cowl + 0.272)] as V3, zF, zR, bumpF };
}

function plateGeo(front: V3, rear: V3 | null) {
  const g = new Geo(), w = 0.52, h = 0.115, k = col(0xffffff);
  const q = (p: V3, s: number) => g.quad([p[0] - (w / 2) * s, p[1] - h / 2, p[2]], [p[0] + (w / 2) * s, p[1] - h / 2, p[2]], [p[0] + (w / 2) * s, p[1] + h / 2, p[2]], [p[0] - (w / 2) * s, p[1] + h / 2, p[2]], k, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  q(front, 1); if (rear) q(rear, -1);
  return g.build();
}
const finish = (g: Geo) => { const b = g.build(); b.setAttribute('aInfo', b.getAttribute('uv')); b.deleteAttribute('uv'); return b; };

function motorcycle(lod: number, out: Built) {
  const { P, T } = out, hi = lod === 0, n = hi ? 12 : 6;
  const loft = (g: Geo, secs: [number, number, number, number][], hex: number) => {
    const rows = secs.map(([z, w, y0, y1]) => range(n).map((u) => { const a = -Math.PI / 2 + u * Math.PI; return [Math.cos(a) * w, (y0 + y1) / 2 + Math.sin(a) * (y1 - y0) / 2, z] as V3; }));
    both(g, rows, hex, 0, GLOSS);
  };
  loft(P, [[0.36, 0.02, 0.76, 0.86], [0.28, 0.12, 0.7, 0.95], [0.08, 0.15, 0.68, 0.97], [-0.1, 0.1, 0.72, 0.9], [-0.16, 0.02, 0.76, 0.84]], 0xffffff);
  loft(T, [[-0.12, 0.04, 0.72, 0.82], [-0.2, 0.13, 0.72, 0.85], [-0.66, 0.12, 0.75, 0.87], [-0.76, 0.03, 0.78, 0.84]], 0x121214); // saddle
  loft(P, [[-0.55, 0.07, 0.62, 0.72], [-0.78, 0.1, 0.68, 0.79], [-0.98, 0.04, 0.7, 0.76]], 0xffffff);      // tail
  loft(P, [[0.86, 0.02, 0.6, 0.66], [0.66, 0.09, 0.6, 0.72], [0.46, 0.02, 0.56, 0.62]], 0xffffff);        // front fender
  tag(T, 0, PLASTIC, () => {
    for (const s of [-1, 1]) T.box(s * 0.08, 0.5, -0.28, 0.03, 0.2, 0.26, 0x26282b);
    T.bar([0, 0.72, 0.32], [0, 0.36, 0.14], 0.03, 0x14161a); T.bar([0, 0.36, 0.14], [0, 0.34, -0.3], 0.03, 0x14161a); T.bar([0, 0.34, -0.3], [0, 0.76, -0.55], 0.025, 0x14161a);
    T.bar([0, 0.78, 0.3], [0, 0.66, -0.6], 0.025, 0x14161a);
    for (const s of [-1, 1]) { T.bar([s * 0.07, 0.34, -0.3], [s * 0.07, 0.305, -0.635], 0.022, 0x1b1d20); T.bar([s * 0.11, 0.72, -0.56], [s * 0.1, 0.34, -0.635], 0.018, 0x9aa0a4); }
  });
  tag(T, 0, CHROME, () => {
    for (const s of [-1, 1]) T.bar([s * 0.085, 0.31, 0.635], [s * 0.075, 0.98, 0.4], 0.022, 0xc9ced1);
    T.bar([0.12, 0.38, 0.14], [0.16, 0.32, -0.25], 0.035, 0xb9bec2); T.bar([0.16, 0.32, -0.25], [0.17, 0.37, -0.92], 0.045, 0xc9ced1);
    T.bar([0.29, 1.04, 0.33], [-0.29, 1.04, 0.33], 0.014, 0xd2d5d7); T.bar([0, 1.0, 0.37], [0, 1.04, 0.33], 0.02, 0xc9ced1);
    for (const s of [-1, 1]) T.bar([s * 0.22, 1.05, 0.33], [s * 0.3, 1.17, 0.3], 0.007, 0xb9bec2);
    T.bar([-0.14, 0.82, -0.62], [-0.14, 0.82, -0.98], 0.012, 0xc9ced1); T.bar([0.14, 0.82, -0.62], [0.14, 0.82, -0.98], 0.012, 0xc9ced1); T.bar([-0.14, 0.82, -0.98], [0.14, 0.82, -0.98], 0.012, 0xc9ced1);
    for (let i = 0; i < 6; i++) T.box(0, 0.36 + i * 0.038, -0.01, 0.24 - i * 0.008, 0.016, 0.22 - i * 0.008, 0x9da2a5);
    T.cyl(0, 0.3, -0.02, 0.13, 0.13, 0.09, n, 0x8b9093);
    for (const s of [-1, 1]) T.ball(s * 0.31, 1.18, 0.3, 0.055, 0.035, 0.02, 8, 5, 0xb8c6d0);
  });
  tag(T, 0, PLASTIC, () => { T.ball(0, 0.9, 0.46, 0.11, 0.11, 0.09, n, 6, 0x1a1c1f); for (const s of [-1, 1]) T.box(s * 0.27, 1.02, 0.33, 0.09, 0.05, 0.05, 0x0b0b0d, 0, 1, true); T.box(0, 0.99, 0.4, 0.14, 0.06, 0.08, 0x202226); });
  tag(T, PART.head, GLOSS, () => T.ball(0, 0.9, 0.525, 0.085, 0.085, 0.035, n, 6, 0xfff0c8));
  tag(T, PART.tail, GLOSS, () => T.box(0, 0.7, -0.99, 0.09, 0.06, 0.04, 0xc4121a, 0, 1, true));
  for (const s of [-1, 1]) tag(T, 0, GLOSS, () => T.ball(s * 0.14, 0.84, 0.48, 0.028, 0.028, 0.035, 8, 5, 0xf0921e));
}

const cache = new Map<string, Model>();
/** lod 0: the driven / showroom car; lod 1: traffic. */
export function buildCar(kind: Exclude<Kind, 'moj'>, lod: 0 | 1): Model {
  const key = kind + lod, hit = cache.get(key); if (hit) return hit;
  const t = TEX[kind as TexKind];
  if (t) { // real imported mesh, already centred, grounded and scaled to the catalog figures
    const car = CARS[kind];
    const dx = car.W * 0.17;
    const co: Built = { P: new Geo(), T: new Geo(), G: new Geo(), steer: new Geo(), plate: new Geo() };
    texCockpit(car, co, t.wheels);
    texSteering(car, co.steer);
    const trim = finish(co.T);
    const steer = finish(co.steer);
    steer.name = 'steerGeo';
    const m: Model = {
      paint: t.geo, trim, glass: null, plate: plateGeo([0, car.H * 0.44, car.L / 2 + 0.02], [0, car.H * 0.44, -car.L / 2 - 0.02]),
      steer, steerAt: [0, 0, 0], seat: [dx, car.H * 0.4, -car.L * 0.07],
      // driver's eyes: behind the dash, at eye height — the real interior surrounds them
      eye: [dx, car.H * 0.74, car.L * 0.045], needle: [0, 0, 0],
      wheels: t.wheels, rim: 'sport', halfL: car.L / 2, halfW: car.W / 2, roof: car.H,
    };
    cache.set(key, m); return m;
  }
  const car = CARS[kind], D = car.design, out: Built = { P: new Geo(), T: new Geo(), G: new Geo(), steer: new Geo(), plate: new Geo() };
  let seat: V3 = [0, 0.6, -0.2], steerAt: V3 = [0, 0.8, 0.3], eye: V3 = [0, 1.45, -0.1], needle: V3 = [0, 1, 0.4];
  let plateF: V3 = [0, 0, 0], plateR: V3 | null = [0, 0, 0];
  let wheels: Model['wheels'];
  const tw = car.track / 2, ww = car.W > 2 ? 0.26 : car.wheel > 0.34 ? 0.21 : 0.2;
  if (D.type === 'bike') {
    motorcycle(lod, out);
    wheels = [{ x: 0, z: car.wb / 2, r: car.wheel, w: 0.085, front: true }, { x: 0, z: -car.wb / 2, r: car.wheel, w: 0.11, front: false }];
    plateF = [0, -5, 0]; plateR = [0, 0.6, -1.0];
  } else if (D.type === 'truck') {
    const cabL = 2.05, L = car.L, zo = L / 2 - cabL / 2;
    const b = body(kind, lod, out, cabL, zo);
    ({ seat, steerAt, eye, needle } = b);
    const { T } = out, back = L / 2 - cabL - 0.12, rear = -L / 2, mid = (back + rear) / 2, len = back - rear;
    tag(T, 0, PLASTIC, () => { for (const s of [-1, 1]) T.box(s * 0.5, 0.62, -0.1, 0.12, 0.2, L - 0.4, 0x17191c, 0, 1, true); T.box(0, 0.5, rear + 0.05, 2.0, 0.14, 0.1, 0x22252a, 0, 1, true); T.cyl(0.85, 0.52, 0.2, 0.24, 0.24, 0.5, 10, 0x8c9195); });
    // cargo box with ribs, painted panels and rear doors
    tag(T, 0, FABRIC, () => T.box(0, 0.86, mid, 2.2, 0.12, len, 0x4a3222, 0, 1, true));
    tag(T, 0, PLASTIC, () => {
      T.box(0, 0.98, mid, 2.12, 1.72, len - 0.06, 0xd9d6cc);
      for (let i = 0; i <= 8; i++) { const z = rear + 0.05 + (i / 8) * (len - 0.1); for (const s of [-1, 1]) T.box(s * 1.07, 0.98, z, 0.04, 1.72, 0.05, 0x9ca3a5); }
      T.box(0, 2.7, mid, 2.2, 0.06, len, 0xb8bcbd);
      T.box(0, 1.0, rear + 0.01, 0.04, 1.66, 0.02, 0x555a5e); for (const s of [-1, 1]) T.bar([s * 0.18, 1.1, rear], [s * 0.18, 2.55, rear], 0.018, 0x767c80);
    });
    for (const s of [-1, 1]) for (const [y, h] of [[1.25, 0.09], [1.4, 0.05]] as [number, number][]) out.P.box(s * 1.083, y, mid, 0.012, h, len - 0.14, 0xffffff);
    for (const s of [-1, 1]) { tag(T, PART.tail, GLOSS, () => T.box(s * 0.78, 0.6, rear - 0.02, 0.28, 0.12, 0.05, 0xc4121a, 0, 1, true)); tag(T, 0, MATTE, () => { T.box(s * 0.9, 0.36, rear + 0.5, 0.36, 0.5, 0.02, 0x0c0c0e); T.box(s * 0.88, 0.96, -L / 2 + 1.35, 0.42, 0.04, 1.15, 0x17191c); }); }
    // front mudguards over the cab wheels
    wheels = [-1, 1].flatMap((s) => [
      { x: s * 0.93, z: L / 2 - D.fo, r: car.wheel, w: 0.25, front: true },
      { x: s * 0.94, z: L / 2 - D.fo - car.wb, r: car.wheel, w: 0.3, front: false },
      { x: s * 0.65, z: L / 2 - D.fo - car.wb, r: car.wheel, w: 0.26, front: false },
    ]);
    plateF = [0, 0.74, b.zF(0, 0.74) + 0.075]; plateR = [0, 0.74, rear - 0.05];
  } else {
    const L = car.L, b = body(kind, lod, out, L, 0);
    ({ seat, steerAt, eye, needle } = b);
    const zf = L / 2 - D.fo;
    wheels = [-1, 1].flatMap((s) => [{ x: s * tw, z: zf, r: car.wheel, w: ww, front: true }, { x: s * tw, z: zf - car.wb, r: car.wheel, w: ww, front: false }]);
    const yf = D.chromeBumper ? D.noseY - 0.3 : D.type === 'pickup' ? D.noseY - 0.42 : D.noseY - 0.25;
    plateF = [0, yf, b.zF(0, yf) + (D.chromeBumper ? 0.062 : 0.03)];
    const yr = D.type === 'pickup' ? D.clear - 0.03 : D.type === 'hatch' ? D.tailY - 0.3 : D.tailY - (kind === 'l90' ? 0.14 : 0.16);
    plateR = [0, yr, D.type === 'pickup' ? -L / 2 - 0.085 : b.zR(0, yr) - 0.028];
  }
  const m: Model = {
    paint: finish(out.P), trim: finish(out.T), glass: finish(out.G), plate: plateGeo(plateF, plateR),
    steer: lod === 0 && D.type !== 'bike' ? finish(out.steer) : null,
    steerAt, seat, eye, needle, wheels, rim: D.rim, halfL: car.L / 2, halfW: car.W / 2, roof: car.H,
  };
  cache.set(key, m); return m;
}

/** Wheel of radius 1 and width 1, axle along x, outer face toward +x. Tyre and rim are separate materials. */
export function buildWheel(style: Rim, lod: 0 | 1): { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry } {
  const seg = lod === 0 ? 32 : 14, T = new Geo(), R = new Geo();
  const rr = style === 'moto' ? 0.76 : style === 'steel' ? 0.6 : style === 'split' || style === 'sport' ? 0.71 : 0.66;
  const ring = (g: Geo, prof: [number, number, number][]) => {
    for (let i = 0; i < prof.length - 1; i++) {
      const grid: V3[][] = range(seg).map((u) => { const a = u * Math.PI * 2; return [prof[i], prof[i + 1]].map(([x, rad]) => [x, Math.cos(a) * rad, Math.sin(a) * rad] as V3); });
      sheet(g, grid, prof[i][2], 0, 0.5, false);
    }
  };
  // tyre with sidewall bulge and three tread grooves
  const tread = 0x141516, side = 0x1d1e20, groove = 0x060607;
  ring(T, [[-0.42, rr, side], [-0.53, rr + 0.1, side], [-0.5, 0.93, side], [-0.4, 0.995, tread], [-0.2, 1, groove], [-0.16, 0.965, groove], [-0.12, 1, tread], [-0.02, 1, groove], [0.02, 0.965, groove], [0.06, 1, tread], [0.14, 1, groove], [0.18, 0.965, groove], [0.22, 1, tread], [0.4, 0.995, side], [0.5, 0.93, side], [0.53, rr + 0.1, side], [0.42, rr, side]]);
  const alloy = style === 'split' || style === 'sport' ? 0xc4c9ce : 0xd5d8da, shade = 0x55595e;
  const disc = (x: number, r0: number, r1: number, hex: number, x1 = x) => ring(R, [[x, r0, hex], [x1, r1, hex]]);
  disc(0.2, 0.001, rr * 0.99, 0x17181a); // back of the barrel
  ring(R, [[0.42, rr, alloy], [0.5, rr * 0.97, alloy], [0.47, rr * 0.89, alloy], [0.25, rr * 0.86, shade]]);
  if (style !== 'moto') { disc(0.23, rr * 0.2, rr * 0.66, 0x6f7376); R.box(0.26, -rr * 0.62, rr * 0.18, 0.06, rr * 0.36, rr * 0.26, 0xa3242a); }
  const spoke = (a: number, w0: number, w1: number, r0: number, r1: number, hex: number, skew = 0) => {
    const at = (rad: number, ang: number, x: number): V3 => [x, Math.cos(ang) * rad, Math.sin(ang) * rad];
    const b = [at(r0, a - w0, 0.36), at(r1, a + skew - w1, 0.35), at(r1, a + skew + w1, 0.35), at(r0, a + w0, 0.36)] as V3[];
    const t = [at(r0, a - w0 * 0.7, 0.5), at(r1, a + skew - w1 * 0.7, 0.47), at(r1, a + skew + w1 * 0.7, 0.47), at(r0, a + w0 * 0.7, 0.5)] as V3[];
    R.hex(b, t, col(hex));
  };
  const n = { cover: 7, steel: 6, five: 5, multi: 10, split: 5, sport: 6, moto: 14 }[style];
  if (style === 'cover') { // full plastic hub cap with slots
    disc(0.44, 0.001, rr * 0.9, 0xbfc3c6);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; spoke(a, 0.16, 0.14, rr * 0.34, rr * 0.82, 0xd9dcde); R.ball(0.44, Math.cos(a + 0.45) * rr * 0.62, Math.sin(a + 0.45) * rr * 0.62, 0.035, rr * 0.11, rr * 0.11, 8, 4, 0x2a2c2f); }
  } else if (style === 'steel') {
    disc(0.3, 0.001, rr * 0.9, 0x9aa0a4);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; R.ball(0.31, Math.cos(a) * rr * 0.62, Math.sin(a) * rr * 0.62, 0.04, rr * 0.13, rr * 0.13, 8, 4, 0x17181a); }
    R.ball(0.34, 0, 0, 0.16, rr * 0.42, rr * 0.42, 12, 6, 0xd9dcde);
  } else if (style === 'split') for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; spoke(a - 0.09, 0.1, 0.05, rr * 0.16, rr * 0.9, alloy, -0.14); spoke(a + 0.09, 0.1, 0.05, rr * 0.16, rr * 0.9, alloy, 0.14); }
  else if (style === 'moto') for (let i = 0; i < n; i++) spoke((i / n) * 6.2832, 0.07, 0.014, rr * 0.14, rr * 0.9, 0xb9bec2);
  else for (let i = 0; i < n; i++) spoke((i / n) * 6.2832, style === 'five' ? 0.3 : 0.17, style === 'five' ? 0.13 : 0.075, rr * 0.16, rr * 0.9, alloy);
  R.ball(0.46, 0, 0, 0.09, rr * 0.24, rr * 0.24, 10, 5, alloy);
  R.ball(0.54, 0, 0, 0.04, rr * 0.09, rr * 0.09, 8, 4, shade);
  if (lod === 0 && style !== 'moto') for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.2832 + 0.5; R.ball(0.52, Math.cos(a) * rr * 0.16, Math.sin(a) * rr * 0.16, 0.03, 0.032, 0.032, 6, 4, 0x8f9498); }
  return { tyre: T.build(), rim: R.build() };
}
