import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { G } from './materials';

export interface Gfx { q: number; bloom: boolean; refl: boolean; shadows: boolean; scale: number; weather: string; }
export const GFX_DEFAULT: Gfx = { q: 2, bloom: true, refl: true, shadows: true, scale: 1, weather: 'auto' };
export const GFX_LABELS = ['سبک', 'متعادل', 'بالا', 'حداکثر'];
const PLANE = 0.06, LAYER = 2;

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.06 }, uCon: { value: 1.04 }, uTint: { value: new THREE.Color(1, 1, 1) }, uVig: { value: 0.32 }, uGrain: { value: 0.022 }, uFlash: { value: 0 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uSat, uCon, uVig, uGrain, uFlash, uTime; uniform vec3 uTint; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uCon + 0.5;
      c *= uTint;
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVig * dot(q, q) * 1.7;
      c += (rnd(vUv * 900.0 + fract(uTime) * 40.0) - 0.5) * uGrain;
      c += vec3(0.72, 0.8, 1.0) * uFlash * 0.3 * (0.4 + l);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

const _pl = new THREE.Plane(), _v4q = new THREE.Vector4(), _v5q = new THREE.Vector4();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3(), _m1 = new THREE.Matrix4(), _n = new THREE.Vector3(0, 1, 0);

/**
 * Rendering pipeline: optional HDR composer (bloom + ACES output + FXAA + colour grade) and a mirrored
 * camera that feeds real planar reflections to the wet ground shader. Nothing here is hardware ray tracing;
 * it is a screen-aligned reflection render plus PBR image-based lighting.
 */
export class Post {
  composer: EffectComposer | null = null;
  reflRT: THREE.WebGLRenderTarget; reflCam = new THREE.PerspectiveCamera();
  active = false; wetAmount = 0; mobile = false;
  private w = 1; private h = 1; private dpr = 1; private gfx: Gfx = { ...GFX_DEFAULT }; private key = '';
  private scenePass: RenderPass | null = null;
  private bloom: UnrealBloomPass | null = null; private fxaa: ShaderPass | null = null; private grade: ShaderPass | null = null;
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.reflRT = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.reflRT.texture.colorSpace = THREE.NoColorSpace;
    this.reflCam.layers.set(0); this.reflCam.matrixAutoUpdate = true;
    camera.layers.enable(LAYER);
  }
  setSize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; this.dpr = dpr;
    const q = this.gfx.q, sc = (q >= 3 ? 0.8 : 0.55) * (this.mobile ? 0.62 : 1);
    this.reflRT.setSize(Math.max(64, Math.round(w * dpr * sc)), Math.max(64, Math.round(h * dpr * sc)));
    if (this.composer) { this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); }
    if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / (w * dpr), 1 / (h * dpr));
    G.res.value.set(w * dpr, h * dpr);
  }
  /** Rebuild passes only when the configuration actually changes. */
  configure(gfx: Gfx, night: number) {
    this.gfx = gfx;
    G.res.value.set(this.w * this.dpr, this.h * this.dpr);
    const key = `${gfx.q}|${gfx.bloom}|${gfx.refl}|${gfx.scale}`;
    if (key !== this.key) {
      this.key = key; this.composer?.dispose(); this.composer = null; this.bloom = null; this.fxaa = null; this.grade = null;
      if (gfx.q >= 1) {
        const rt = new THREE.WebGLRenderTarget(Math.max(2, Math.round(this.w * this.dpr)), Math.max(2, Math.round(this.h * this.dpr)), { type: THREE.HalfFloatType, samples: gfx.q >= 2 ? 4 : 0 });
        const c = new EffectComposer(this.renderer, rt);
        this.scenePass = new RenderPass(this.scene, this.camera); c.addPass(this.scenePass);
        if (gfx.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(this.w, this.h).multiplyScalar(this.mobile ? 0.5 : 1), 0.3, 0.55, 0.82); c.addPass(this.bloom); }
        c.addPass(new OutputPass());
        if (gfx.q < 3) { this.fxaa = new ShaderPass(FXAAShader); this.fxaa.material.uniforms.resolution.value.set(1 / Math.max(1, this.w * this.dpr), 1 / Math.max(1, this.h * this.dpr)); c.addPass(this.fxaa); }
        this.grade = new ShaderPass(GRADE); c.addPass(this.grade);
        this.composer = c; c.setPixelRatio(this.dpr); c.setSize(this.w, this.h);
      }
    }
    if (this.bloom) this.bloom.strength = (0.2 + night * 0.4) * (gfx.q >= 3 ? 1.15 : 1);
    const g = this.grade;
    if (g) { g.uniforms.uSat.value = 1.02 + night * 0.05; g.uniforms.uCon.value = 1.045; g.uniforms.uVig.value = 0.28 + night * 0.1; g.uniforms.uGrain.value = 0.02; g.uniforms.uTint.value.setRGB(1 + night * 0.02, 1 + night * 0.0, 1 + night * 0.06); }
  }
  private renderReflection() {
    const cam = this.camera, mc = this.reflCam, r = this.renderer;
    cam.updateMatrixWorld();
    const pos = _v1.setFromMatrixPosition(cam.matrixWorld);
    if (pos.y <= PLANE + 0.02) return;
    const rot = _m1.extractRotation(cam.matrixWorld);
    mc.position.copy(_v2.set(0, PLANE, 0).sub(pos).reflect(_n).negate().add(_v3.set(0, PLANE, 0)));
    const look = _v4.set(0, 0, -1).applyMatrix4(rot).add(pos);
    mc.up.set(0, 1, 0).applyMatrix4(rot).reflect(_n);
    mc.lookAt(_v5.set(0, PLANE, 0).sub(look).reflect(_n).negate().add(_v6.set(0, PLANE, 0)));
    mc.near = cam.near; mc.far = cam.far; mc.fov = cam.fov; mc.aspect = cam.aspect;
    mc.updateMatrixWorld(); mc.projectionMatrix.copy(cam.projectionMatrix); mc.matrixWorldInverse.copy(mc.matrixWorld).invert();
    // world -> reflection texture coordinates; the shader projects each ground point through this
    G.reflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    // oblique near plane: nothing below the water line leaks into the mirror image
    const plane = _pl.setFromNormalAndCoplanarPoint(_n, _v2.set(0, PLANE, 0)).applyMatrix4(mc.matrixWorldInverse);
    const cp = _v4q.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), pm = mc.projectionMatrix.elements;
    const q = _v5q.set((Math.sign(cp.x) + pm[8]) / pm[0], (Math.sign(cp.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    pm[2] = cp.x; pm[6] = cp.y; pm[10] = cp.z + 1 - 0.003; pm[14] = cp.w;
    const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.reflRT); r.clear(); r.render(this.scene, mc); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh;
  }
  /** Call once per frame after all gameplay updates. */
  render(wet: number, flash: number, time: number) {
    this.wetAmount = wet;
    const wantRefl = this.gfx.refl && wet > 0.05;
    if (wantRefl) this.renderReflection();
    G.reflOn.value = wantRefl ? Math.min(1, (wet - 0.04) / 0.45) * 0.95 : 0;
    if (G.refl.value !== this.reflRT.texture) G.refl.value = this.reflRT.texture;
    this.active = !!this.composer;
    if (this.grade) { this.grade.uniforms.uFlash.value = flash; this.grade.uniforms.uTime.value = time; }
    if (this.composer) this.composer.render();
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
  }
  /** Draw a different scene (the showroom) through the same pipeline. */
  renderOther(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) {
    G.reflOn.value = 0;
    if (!this.composer || !this.scenePass) { this.renderer.setRenderTarget(null); this.renderer.render(scene, camera); return; }
    this.scenePass.scene = scene; this.scenePass.camera = camera;
    const strength = this.bloom?.strength ?? 0; if (this.bloom) this.bloom.strength = 0.08;
    if (this.grade) { this.grade.uniforms.uFlash.value = 0; this.grade.uniforms.uTime.value = time; }
    this.composer.render();
    this.scenePass.scene = this.scene; this.scenePass.camera = this.camera; if (this.bloom) this.bloom.strength = strength;
  }
  dispose() { this.composer?.dispose(); this.reflRT.dispose(); }
}
