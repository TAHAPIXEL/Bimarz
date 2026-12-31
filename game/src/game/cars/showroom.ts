import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { G } from '../materials';
import { buildCar, buildWheel, type Model } from './build';
import { CARS, type Kind } from './catalog';
import { TEX, type TexKind } from './glb';
import { carMaterial, carTexMaterial, plateTexture, type CarSurface } from './material';

export interface GarageState { kind: Exclude<Kind, 'moj'>; color: number; inside: boolean; damage: boolean; wet: boolean; lights: boolean }

/** A small photo studio: turntable, softbox reflections and an orbit / cabin camera. */
export class Showroom {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(34, 1, 0.05, 80);
  state: GarageState = { kind: 'pars', color: 0xeef0f0, inside: false, damage: false, wet: false, lights: false };
  private car = new THREE.Group(); private model!: Model; private wheels: THREE.Group[] = []; private owned: { dispose(): void }[] = [];
  private yaw = 0.72; private pitch = 0.17; private zoom = 1; private idle = 0; private lookYaw = 0; private lookPitch = -0.08;
  private wet = 0;

  constructor(renderer: THREE.WebGLRenderer) {
    const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    this.scene.environment = pm.fromScene(room, 0.03).texture; this.scene.environmentIntensity = 0.42; pm.dispose(); room.dispose();
    this.scene.background = new THREE.Color(0x101a2c); this.scene.fog = new THREE.Fog(0x101a2c, 16, 34);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x131d30, roughness: 0.3, metalness: 0.4, envMapIntensity: 0.3 }));
    const plate = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.66, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc93c })); plate.position.y = 0.004;
    const sc = document.createElement('canvas'); sc.width = sc.height = 128; const g = sc.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(0.6, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    blob.position.y = 0.008; blob.name = 'blob';
    const key = new THREE.DirectionalLight(0xfff2e0, 0.9); key.position.set(4, 7, 3);
    const rim = new THREE.DirectionalLight(0x8fc4ff, 0.7); rim.position.set(-5, 3, -4);
    this.scene.add(floor, plate, blob, this.car, key, rim, new THREE.HemisphereLight(0xcfe0ff, 0x30221a, 0.28));
    this.build();
  }
  set(patch: Partial<GarageState>) {
    const rebuild = patch.kind !== undefined && patch.kind !== this.state.kind;
    if (rebuild) patch.color = CARS[patch.kind!].colors[0];
    if (patch.inside !== undefined && patch.inside !== this.state.inside) { this.lookYaw = 0; this.lookPitch = -0.08; }
    this.state = { ...this.state, ...patch };
    if (rebuild) this.build(); else this.apply();
  }
  private build() {
    for (const o of this.owned) o.dispose(); this.owned = []; this.car.clear(); this.wheels = [];
    const kind = this.state.kind, model = (this.model = buildCar(kind, 0)), t = TEX[kind as TexKind];
    const body = (src: THREE.BufferGeometry, surf: CarSurface | 'tex') => {
      const geo = new THREE.BufferGeometry(); for (const n in src.attributes) geo.setAttribute(n, src.attributes[n]);
      if (src.index) geo.setIndex(src.index); // imported meshes are indexed; dropping it shatters the triangles
      geo.setAttribute('aDmg', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); geo.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
      const mat = surf === 'tex' ? carTexMaterial(t!, model.halfL, model.halfW) : carMaterial(surf, model.halfL, model.halfW);
      const m = new THREE.InstancedMesh(geo, mat, 1);
      m.setMatrixAt(0, new THREE.Matrix4()); if (surf !== 'glass') m.setColorAt(0, new THREE.Color(1, 1, 1)); else m.renderOrder = 3;
      m.name = surf; m.frustumCulled = false; this.car.add(m); this.owned.push(mat, geo, m);
      return m;
    };
    body(model.paint, t ? 'tex' : 'paint');
    if (model.trim) body(model.trim, 'trim');
    if (model.steer) { const s = body(model.steer, 'trim'); s.name = 'steer'; s.setMatrixAt(0, new THREE.Matrix4().makeTranslation(...model.steerAt)); }
    if (model.glass) body(model.glass, 'glass');
    // stand-in lamps so «چراغ‌ها» works on imported meshes too
    if (t) {
      const lamps = new THREE.Group(); lamps.name = 'lamps'; lamps.visible = false;
      const lm = new THREE.MeshBasicMaterial({ color: 0xfff1cf }), rm = new THREE.MeshBasicMaterial({ color: 0xff3512 });
      this.owned.push(lm, rm);
      for (const s of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.14), lm); h.position.set(s * model.halfW * 0.62, model.roof * 0.44, model.halfL + 0.005); lamps.add(h);
        const r = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.12), rm); r.position.set(s * model.halfW * 0.62, model.roof * 0.44, -model.halfL - 0.005); r.rotation.y = Math.PI; lamps.add(r);
      }
      this.car.add(lamps); for (const c of lamps.children) if ((c as THREE.Mesh).geometry) this.owned.push((c as THREE.Mesh).geometry);
    }
    const tex = plateTexture(Object.keys(CARS).indexOf(kind) + 1, kind === 'taxi' ? 'taxi' : kind === 'gasht' ? 'police' : 'private');
    const pm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }); this.car.add(new THREE.Mesh(model.plate, pm)); this.owned.push(pm, tex);
    const w = buildWheel(model.rim, 0);
    const rm = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.8, roughness: 0.26, side: THREE.DoubleSide }), tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, envMapIntensity: 0.4, side: THREE.DoubleSide });
    this.owned.push(rm, tm, w.rim, w.tyre);
    if (t && t.wheelGeos.length) {
      // the real cut-out wheels, textured with the car's own bake
      const wm = carTexMaterial(t, model.halfL, model.halfW);
      this.owned.push(wm);
      for (const wh of t.wheels) {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(t.wheelGeos[wh.gi], wm));
        g.position.set(wh.x, wh.r, wh.z); g.scale.set(wh.w, wh.r, wh.r);
        if (wh.front) g.rotation.y = 0.32;
        this.car.add(g); this.wheels.push(g);
      }
    } else for (const wh of model.wheels) {
      const g = new THREE.Group(); g.add(new THREE.Mesh(w.tyre, tm), new THREE.Mesh(w.rim, rm));
      g.position.set(wh.x, wh.r, wh.z); g.scale.set(wh.w, wh.r, wh.r); if (wh.x < 0) g.rotation.y = Math.PI;
      if (wh.front && model.wheels.length) g.rotation.y += 0.32;
      this.car.add(g); this.wheels.push(g);
    }
    const L = model.halfL * 2; this.scene.getObjectByName('blob')!.scale.set(model.halfW * 2, 1, L);
    if (kind === 'cg125') this.state.inside = false;
    this.apply();
  }
  private apply() {
    const s = this.state;
    const lamps = this.car.getObjectByName('lamps'); if (lamps) lamps.visible = s.lights;
    for (const m of this.car.children) {
      if (!(m instanceof THREE.InstancedMesh)) continue;
      const dmg = m.geometry.attributes.aDmg as THREE.InstancedBufferAttribute, st = m.geometry.attributes.aState as THREE.InstancedBufferAttribute;
      if (s.damage) dmg.setXYZW(0, 0.85, 0.3, 0.6, 0); else dmg.setXYZW(0, 0, 0, 0, 0);
      st.setXY(0, s.lights ? 1 : 0, s.lights ? 0.4 : 0); dmg.needsUpdate = st.needsUpdate = true;
      if (m.name === 'paint' || m.name === 'tex') { m.setColorAt(0, new THREE.Color(s.color)); m.instanceColor!.needsUpdate = true; }
    }
  }
  drag(dx: number, dy: number) {
    this.idle = -5;
    if (this.state.inside) { this.lookYaw = THREE.MathUtils.clamp(this.lookYaw + dx * 0.006, -2.7, 2.7); this.lookPitch = THREE.MathUtils.clamp(this.lookPitch + dy * 0.004, -0.8, 0.5); }
    else { this.yaw -= dx * 0.008; this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.005, 0.015, 1.35); }
  }
  dolly(f: number) { this.idle = -5; this.zoom = THREE.MathUtils.clamp(this.zoom * f, 0.5, 1.8); }
  view(yaw: number, pitch: number) { this.yaw = yaw; this.pitch = pitch; this.idle = -30; this.state.inside = false; }
  update(dt: number, aspect: number, time: number) {
    const c = this.camera, m = this.model;
    this.idle += dt; if (this.idle > 0 && !this.state.inside) this.yaw += dt * 0.16;
    this.wet = THREE.MathUtils.damp(this.wet, this.state.wet ? 1 : 0, 2.5, dt); G.wet.value = this.wet; G.snow.value = 0; G.time.value = time;
    c.aspect = aspect; this.scene.environmentIntensity = this.state.inside ? 1.15 : 0.42;
    if (this.state.inside) {
      c.fov = aspect < 1 ? 92 : 74;
      c.position.set(m.eye[0], m.eye[1], m.eye[2] - 0.06);
      c.lookAt(m.eye[0] - Math.sin(this.lookYaw), m.eye[1] + Math.sin(this.lookPitch), m.eye[2] - 0.06 + Math.cos(this.lookYaw));
    } else {
      c.fov = 34;
      const len = m.halfL * 2, fit = (len * 0.5 + 0.55) / Math.tan(THREE.MathUtils.degToRad(17)) / Math.max(0.55, Math.min(aspect, 1.7));
      const d = fit * this.zoom * 1.04, cp = Math.cos(this.pitch), ty = m.roof * 0.42;
      c.position.set(Math.sin(this.yaw) * cp * d, ty + Math.sin(this.pitch) * d, Math.cos(this.yaw) * cp * d);
      c.lookAt(0, ty - d * (aspect > 1.8 ? 0.075 : aspect > 1.2 ? 0.04 : -0.02), 0);
    }
    c.updateProjectionMatrix();
  }
  dispose() { for (const o of this.owned) o.dispose(); this.scene.environment?.dispose(); }
}
