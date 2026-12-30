import * as THREE from 'three';
import { Geo } from './geo';
import { clamp, rand } from './util';

const PN = 300;
export class Particles {
  points: THREE.Points; lines: THREE.LineSegments; skids: THREE.Mesh;
  private pos = new Float32Array(PN * 3); private col = new Float32Array(PN * 4); private size = new Float32Array(PN);
  private vel = new Float32Array(PN * 3); private life = new Float32Array(PN); private max = new Float32Array(PN); private grow = new Float32Array(PN); private a0 = new Float32Array(PN); private g = new Float32Array(PN);
  private i = 0; private lp = new Float32Array(32 * 6); private ll = new Float32Array(32); private li = 0;
  private sk = new Float32Array(240 * 18); private si = 0; private C = new THREE.Color(); private mat: THREE.ShaderMaterial;
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('acol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('asize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { sc: { value: 600 } },
      vertexShader: 'attribute vec4 acol;attribute float asize;uniform float sc;varying vec4 v;void main(){v=acol;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(220.,asize*sc/max(.1,-p.z));}',
      fragmentShader: 'varying vec4 v;void main(){float d=length(gl_PointCoord-.5);if(d>.5||v.a<.01)discard;gl_FragColor=vec4(v.rgb,v.a*smoothstep(.5,.2,d));\n#include <colorspace_fragment>\n}',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(this.lp, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.85 })); this.lines.frustumCulled = false;
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.sk, 3));
    this.skids = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x14110f, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })); this.skids.frustumCulled = false;
  }
  scale(h: number) { this.mat.uniforms.sc.value = h * 0.9; }
  emit(x: number, y: number, z: number, hex: number, size: number, life: number, vx = 0, vy = 0, vz = 0, grow = 0, alpha = 0.7, grav = 0) {
    const i = (this.i = (this.i + 1) % PN), c = this.C.setHex(hex);
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.col.set([c.r, c.g, c.b, alpha], i * 4);
    this.size[i] = size; this.life[i] = this.max[i] = life; this.grow[i] = grow; this.a0[i] = alpha; this.g[i] = grav;
  }
  smoke(x: number, y: number, z: number, hex = 0x4a4744, s = 0.7) { this.emit(x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2), hex, s, 1.3, rand(-0.4, 0.4), 1.6, rand(-0.4, 0.4), 1.3, 0.45); }
  sparks(x: number, y: number, z: number, n = 6, hex = 0xffc65c) { for (let k = 0; k < n; k++) this.emit(x, y, z, hex, 0.12, 0.45, rand(-5, 5), rand(1, 5), rand(-5, 5), 0, 1, 14); }
  boom(x: number, y: number, z: number) {
    for (let k = 0; k < 16; k++) this.emit(x + rand(-1, 1), y + rand(0, 1.5), z + rand(-1, 1), k % 3 ? 0xff9a3c : 0xfff0b0, rand(1.5, 3), rand(0.35, 0.8), rand(-6, 6), rand(2, 8), rand(-6, 6), 3, 0.95);
    for (let k = 0; k < 14; k++) this.emit(x + rand(-1.5, 1.5), y + rand(1, 2), z + rand(-1.5, 1.5), 0x2c2826, rand(1.5, 3), rand(1.4, 2.6), rand(-2, 2), rand(2, 5), rand(-2, 2), 1.6, 0.65);
    this.sparks(x, y + 1, z, 14);
  }
  tracer(a: THREE.Vector3Like, b: THREE.Vector3Like) { const i = (this.li = (this.li + 1) % 32); this.lp.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6); this.ll[i] = 0.07; }
  skid(x: number, y: number, z: number, h: number, L: number) {
    const i = (this.si = (this.si + 1) % 240), s = Math.sin(h), c = Math.cos(h), w = 0.12, l = L / 2;
    const p = (a: number, o: number) => [x + s * a + c * o, y, z + c * a - s * o];
    const q = [p(-l, -w), p(-l, w), p(l, w), p(l, -w)];
    this.sk.set([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]], i * 18);
    this.skids.geometry.attributes.position.needsUpdate = true;
  }
  update(dt: number) {
    for (let i = 0; i < PN; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt; const k = i * 3; this.vel[k + 1] -= this.g[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.size[i] += this.grow[i] * dt; this.col[i * 4 + 3] = this.a0[i] * clamp((this.life[i] / this.max[i]) * 1.6, 0, 1);
    }
    for (let i = 0; i < 32; i++) if (this.ll[i] > 0 && (this.ll[i] -= dt) <= 0) this.lp.fill(0, i * 6, i * 6 + 6);
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.acol.needsUpdate = a.asize.needsUpdate = true; this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

export class Marker {
  group = new THREE.Group(); private ring: THREE.Mesh; private arrow: THREE.Mesh; private mat: THREE.MeshBasicMaterial; private am: THREE.MeshBasicMaterial;
  constructor(hex: number, r = 1.6) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), n = g.attributes.position.count, c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) c.set([1, 1, 1, g.attributes.position.getY(i) > 0.5 ? 0 : 0.85], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(c, 4));
    this.mat = new THREE.MeshBasicMaterial({ color: hex, vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    this.ring = new THREE.Mesh(g, this.mat); this.ring.scale.set(r, 1.6, r);
    const a = new Geo(); a.cyl(0, -0.9, 0, 0.02, 0.55, 0.9, 4, 0xffffff); a.cyl(0, 0.15, 0, 0.55, 0.02, 0.5, 4, 0xffffff);
    this.am = new THREE.MeshBasicMaterial({ color: hex }); this.arrow = new THREE.Mesh(a.build(), this.am); this.group.add(this.ring, this.arrow); this.group.visible = false;
  }
  show(x: number, y: number, z: number, t: number, r: number, hex?: number, top = 2.7) {
    this.group.visible = true; this.group.position.set(x, y, z); this.ring.scale.set(r, 1.3 + r * 0.25, r); this.arrow.position.y = top + 0.6 + Math.sin(t * 3) * 0.2; this.arrow.rotation.y = t * 1.6;
    if (hex !== undefined) { this.mat.color.setHex(hex); this.am.color.setHex(hex); }
  }
}

export function buildHeli() {
  const g = new Geo(), grp = new THREE.Group();
  g.ball(0, 0, 0.6, 1.1, 1, 1.7, 9, 6, 0xf4f1e6); g.ball(0, 0.12, 1.25, 0.9, 0.75, 1.25, 9, 6, 0x24404a); g.bar([0, 0.2, -0.6], [0, 0.6, -5], 0.2, 0x1a8f88); g.box(0, 0.4, -5, 0.1, 1.4, 0.7, 0x1d3a6e); g.cyl(0, 0.9, 0.3, 0.12, 0.12, 0.6, 6, 0x333333);
  for (const s of [-1, 1]) { g.box(s * 0.85, -1.35, 0.5, 0.1, 0.1, 3, 0x333333); g.bar([s * 0.85, -1.3, 1], [s * 0.5, -0.6, 0.9], 0.05, 0x333333); }
  grp.add(new THREE.Mesh(g.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
  const r = new Geo(); r.box(0, 1.5, 0.3, 9, 0.05, 0.28, 0x222222, 0, 1, true); r.box(0, 1.5, 0.3, 0.28, 0.05, 9, 0x222222, 0, 1, true);
  const rm = new THREE.Mesh(r.build().translate(0, 0, -0.3), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6 })); rm.position.z = 0.3; rm.name = 'rotor'; grp.add(rm);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(5, 30, 14, 1, true).translate(0, -15, 0), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); cone.name = 'beam'; grp.add(cone);
  grp.visible = false; return grp;
}
