import * as THREE from 'three';

export type V3 = [number, number, number];
type V2 = [number, number];
const tmp = new THREE.Color();
const cache = new Map<number, V3>();
export function col(hex: number): V3 {
  let c = cache.get(hex);
  if (!c) {
    tmp.setHex(hex);
    c = [tmp.r, tmp.g, tmp.b];
    cache.set(hex, c);
  }
  return c;
}

/** Accumulates low-poly geometry with vertex colours so that whole city chunks become one draw call. */
export class Geo {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  u: number[] = [];

  tri(a: V3, b: V3, c: V3, k: V3, ua: V2 = [0, 0], ub: V2 = [0, 0], uc: V2 = [0, 0], nn?: [V3, V3, V3]) {
    this.p.push(...a, ...b, ...c);
    if (nn) this.n.push(...nn[0], ...nn[1], ...nn[2]);
    else {
      const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
      const bx = c[0] - a[0], by = c[1] - a[1], bz = c[2] - a[2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
      const l = Math.hypot(x, y, z) || 1;
      x /= l; y /= l; z /= l;
      this.n.push(x, y, z, x, y, z, x, y, z);
    }
    this.c.push(...k, ...k, ...k);
    this.u.push(...ua, ...ub, ...uc);
  }
  quad(a: V3, b: V3, c: V3, d: V3, k: V3, uv?: [V2, V2, V2, V2], nn?: [V3, V3, V3, V3]) {
    this.tri(a, b, c, k, uv?.[0], uv?.[1], uv?.[2], nn && [nn[0], nn[1], nn[2]]);
    this.tri(a, c, d, k, uv?.[0], uv?.[2], uv?.[3], nn && [nn[0], nn[2], nn[3]]);
  }
  /** Four bottom + four top corners, order (-x-z)(+x-z)(+x+z)(-x+z) */
  hex(b: V3[], t: V3[], k: V3, bottom = false) {
    this.quad(b[3], b[2], t[2], t[3], k);
    this.quad(b[2], b[1], t[1], t[2], k);
    this.quad(b[1], b[0], t[0], t[1], k);
    this.quad(b[0], b[3], t[3], t[0], k);
    this.quad(t[3], t[2], t[1], t[0], k);
    if (bottom) this.quad(b[0], b[1], b[2], b[3], k);
  }
  box(cx: number, y: number, cz: number, sx: number, sy: number, sz: number, hex: number, rot = 0, taper = 1, bottom = false) {
    const s = Math.sin(rot), c = Math.cos(rot);
    const pt = (lx: number, ly: number, lz: number): V3 => [cx + lx * c + lz * s, ly, cz - lx * s + lz * c];
    const x = sx / 2, z = sz / 2, tx = x * taper, tz = z * taper;
    this.hex(
      [pt(-x, y, -z), pt(x, y, -z), pt(x, y, z), pt(-x, y, z)],
      [pt(-tx, y + sy, -tz), pt(tx, y + sy, -tz), pt(tx, y + sy, tz), pt(-tx, y + sy, tz)],
      col(hex), bottom);
  }
  /** Frustum along z: used for car cabins */
  frus(zb0: number, zb1: number, wb: number, yb: number, zt0: number, zt1: number, wt: number, yt: number, hex: number) {
    this.hex(
      [[-wb, yb, zb0], [wb, yb, zb0], [wb, yb, zb1], [-wb, yb, zb1]],
      [[-wt, yt, zt0], [wt, yt, zt0], [wt, yt, zt1], [-wt, yt, zt1]], col(hex), true);
  }
  cyl(cx: number, y: number, cz: number, r0: number, r1: number, h: number, seg: number, hex: number, dx = 0, dz = 0, cap = true) {
    const k = col(hex);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const b0: V3 = [cx + ca * r0, y, cz + sa * r0], b1: V3 = [cx + cb * r0, y, cz + sb * r0];
      const t0: V3 = [cx + dx + ca * r1, y + h, cz + dz + sa * r1], t1: V3 = [cx + dx + cb * r1, y + h, cz + dz + sb * r1];
      this.quad(b1, b0, t0, t1, k, undefined, [[cb, 0, sb], [ca, 0, sa], [ca, 0, sa], [cb, 0, sb]]);
      if (cap && r1 > 0.01) this.tri(t1, t0, [cx + dx, y + h, cz + dz], k);
    }
  }
  ball(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seg: number, rings: number, hex: number, from = 0, to = 1) {
    const k = col(hex);
    const at = (i: number, j: number): [V3, V3] => {
      const a = (i / seg) * Math.PI * 2, f = (from + (to - from) * (j / rings)) * Math.PI;
      const x = Math.sin(f) * Math.cos(a), y = Math.cos(f), z = Math.sin(f) * Math.sin(a);
      return [[cx + x * rx, cy + y * ry, cz + z * rz], [x, y, z]];
    };
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < seg; i++) {
        const a = at(i + 1, j + 1), b = at(i, j + 1), c = at(i, j), d = at(i + 1, j);
        this.quad(a[0], b[0], c[0], d[0], k, undefined, [a[1], b[1], c[1], d[1]]);
      }
  }
  /** Skin a hull through cross-sections (ordered back to front). */
  loft(secs: { z: number; pts: V2[] }[], hex: number) {
    const k = col(hex);
    for (let s = 0; s < secs.length - 1; s++) {
      const A = secs[s], B = secs[s + 1], n = A.pts.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.quad([A.pts[i][0], A.pts[i][1], A.z], [A.pts[j][0], A.pts[j][1], A.z],
          [B.pts[j][0], B.pts[j][1], B.z], [B.pts[i][0], B.pts[i][1], B.z], k);
      }
    }
    const F = secs[secs.length - 1], R = secs[0];
    for (let i = 1; i < F.pts.length - 1; i++) {
      this.tri([...F.pts[0], F.z] as V3, [...F.pts[i], F.z] as V3, [...F.pts[i + 1], F.z] as V3, k);
      this.tri([...R.pts[0], R.z] as V3, [...R.pts[i + 1], R.z] as V3, [...R.pts[i], R.z] as V3, k);
    }
  }
  bar(a: V3, b: V3, t: number, hex: number) {
    this.hex(
      [[a[0] - t, a[1], a[2] - t], [a[0] + t, a[1], a[2] - t], [a[0] + t, a[1], a[2] + t], [a[0] - t, a[1], a[2] + t]],
      [[b[0] - t, b[1], b[2] - t], [b[0] + t, b[1], b[2] - t], [b[0] + t, b[1], b[2] + t], [b[0] - t, b[1], b[2] + t]], col(hex));
  }
  /** Box walls with tiling UVs in metres */
  walls(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, tw: number, th: number, hex: number, uo = 0) {
    const k = col(hex);
    const w = (x1 - x0) / tw, d = (z1 - z0) / tw, v0 = 0, v1 = (y1 - y0) / th;
    const uv = (l: number): [V2, V2, V2, V2] => [[uo, v0], [uo + l, v0], [uo + l, v1], [uo, v1]];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k, uv(w));
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k, uv(d));
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k, uv(w));
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k, uv(d));
  }
  flat(x0: number, z0: number, x1: number, z1: number, y: number, hex: number, uv?: [V2, V2, V2, V2]) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col(hex), uv);
  }
  get empty() { return this.p.length === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
}
