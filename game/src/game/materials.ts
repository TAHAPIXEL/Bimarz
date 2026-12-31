import * as THREE from 'three';

/** Uniforms shared by every patched material. One object per value, so the engine updates them once a frame. */
export const G = {
  wet: { value: 0 }, snow: { value: 0 }, time: { value: 0 }, reflOn: { value: 0 }, rain: { value: 0 }, reflMat: { value: new THREE.Matrix4() },
  refl: { value: null as THREE.Texture | null }, res: { value: new THREE.Vector2(1, 1) },
};
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
black.needsUpdate = true; G.refl.value = black;

const NOISE = /* glsl */`
float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;
/**
 * Wetness: a height field decides which spots drain first. Roads collect water along the gutters and in
 * worn wheel tracks; high spots stay dry. Coverage grows with the global wet value and shrinks as it dries.
 */
const WET = /* glsl */`
float gFbm(vec2 p){ return gNoise(p) * 0.55 + gNoise(p * 2.3 + 7.1) * 0.3 + gNoise(p * 5.7 + 2.9) * 0.15; }
vec3 wetField(vec2 p, float wet){
  if (wet < 0.003) return vec3(0.0);
  float n = gFbm(p * 0.085) * 0.62 + gFbm(p * 0.33) * 0.38;
  float low = clamp((n - 0.5) * 2.7 + 0.5, 0.0, 1.0);
  vec2 rc = abs(vec2(263.0, 263.0)); float nearLS = step(abs(p.x) + 1.0, 263.0) * step(abs(p.y) + 1.0, 263.0);
  float nearSF = step(abs(p.x + 492.0), 172.0) * step(abs(p.y - 160.0), 136.0);
  float nearLV = step(abs(p.x - 576.0), 172.0) * step(abs(p.y + 456.0), 104.0);
  float inCity = max(max(nearLS, nearSF), nearLV);
  if (inCity > 0.5) {
    float dx = abs(p.x - floor(p.x / 64.0 + 0.5) * 64.0), dz = abs(p.y - floor(p.y / 64.0 + 0.5) * 64.0);
    float d = dx < 7.0 && dz >= 7.0 ? dx : dz < 7.0 && dx >= 7.0 ? dz : 99.0;
    if (d < 7.0) {
      low += smoothstep(4.6, 6.7, d) * 0.32;                                       // gutter along the kerb
      low += (smoothstep(0.7, 1.4, abs(d - 3.5)) < 0.5 ? 0.08 : 0.0);              // wheel ruts
      low -= smoothstep(1.2, 0.0, d) * 0.12;                                       // crowned centre line
    }
  }
  float edge = (gNoise(p * 1.9) - 0.5) * 0.06;
  float t1 = 1.0 - wet * 0.64, t2 = 1.0 - wet * 0.38;
  float damp = smoothstep(t1 - 0.015, t1 + 0.015, low + edge);
  float pud = smoothstep(t2 - 0.008, t2 + 0.008, low + edge * 0.5);
  return vec3(damp, pud, clamp((low - t2) * 4.0, 0.0, 1.0));
}
/* expanding rain rings: returns a slope vector */
vec2 ripple(vec2 p, float t){
  vec2 c = floor(p), f = fract(p) - 0.5;
  vec2 o = vec2(gHash(c), gHash(c + 5.3)) - 0.5;
  float k = fract(t * 1.25 + gHash(c + 9.1));
  vec2 d = f - o * 0.55; float len = length(d) + 1e-4;
  float r = k * 0.5;
  float w = smoothstep(0.09, 0.0, abs(len - r)) * (1.0 - k) * (1.0 - k);
  return (d / len) * sin((len - r) * 55.0) * w;
}
`;
const VWORLD = /* glsl */`
varying vec3 vWPos; varying vec3 vWNrm;
`;
const VMAIN = /* glsl */`
  vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
  vWNrm = normalize(mat3(modelMatrix) * normal);
`;

export interface GroundOpts {
  map?: THREE.Texture | null; vertexColors?: boolean; rough?: number; metal?: number;
  refl?: boolean; transparent?: boolean; opacity?: number; env?: number; snow?: boolean; color?: number; side?: THREE.Side;
}
/**
 * Ground material: MeshStandardMaterial plus procedural puddles, rain darkening, snow cover and an optional
 * real planar reflection sampled in screen space (see Post.renderReflection).
 */
export function groundMat(o: GroundOpts = {}): THREE.MeshStandardMaterial {
  const refl = !!o.refl, snow = o.snow !== false, key = `g${refl ? 1 : 0}${snow ? 1 : 0}`;
  const m = new THREE.MeshStandardMaterial({
    map: o.map ?? null, vertexColors: !!o.vertexColors, roughness: o.rough ?? 0.9, metalness: o.metal ?? 0,
    transparent: !!o.transparent, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, color: o.color ?? 0xffffff,
  });
  m.envMapIntensity = o.env ?? 0.55;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (sh) => {
    if (snow) { sh.uniforms.uSnow = G.snow; sh.uniforms.uWet = G.wet; sh.uniforms.uTime = G.time; sh.uniforms.uRain = G.rain; }
    if (refl) { sh.uniforms.uReflOn = G.reflOn; sh.uniforms.uRefl = G.refl; sh.uniforms.uReflMat = G.reflMat; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VWORLD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VMAIN);
    let head = '#include <common>\n' + VWORLD;
    if (snow) head += 'uniform float uWet; uniform float uSnow; uniform float uTime; uniform float uRain;\n' + NOISE + WET;
    if (refl) head += 'uniform float uReflOn; uniform sampler2D uRefl; uniform mat4 uReflMat;\n';
    let fs = sh.fragmentShader.replace('#include <common>', head);
    if (snow) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
      float gUp = clamp(vWNrm.y, 0.0, 1.0);
      vec3 gW = wetField(vWPos.xz, uWet);          // x: damp, y: standing water, z: puddle depth
      float gSnow = clamp(uSnow * smoothstep(0.35, 0.9, gUp) * 1.15 - 0.09 * gNoise(vWPos.xz * 4.0), 0.0, 1.0);
      gW *= (1.0 - gSnow) * gUp;
      diffuseColor.rgb *= mix(1.0, 0.6, gW.x);       // darkened where the surface is soaked
      diffuseColor.rgb *= mix(1.0, 0.62, gW.y);      // water film over the darker surface
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.89, 0.97), gSnow);
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.3, gW.x);
      roughnessFactor = mix(roughnessFactor, 0.025, gW.y);
      roughnessFactor = mix(roughnessFactor, 0.8, gSnow * 0.9);
    `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 gRip = vec2(0.0);
      if (gW.y > 0.01) {
        gRip = uRain > 0.02 ? (ripple(vWPos.xz * 1.7, uTime) + ripple(vWPos.xz * 1.7 + 17.3, uTime * 0.87 + 0.37)) * uRain : vec2(0.0);
        vec2 wind = vec2(gNoise(vWPos.xz * 3.1 + uTime * 0.4), gNoise(vWPos.zx * 2.7 - uTime * 0.33)) - 0.5;
        vec2 slope = (gRip * 0.9 + wind * 0.05) * gW.y;
        normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);
      }
    `);
    if (refl && snow) fs = fs.replace('#include <opaque_fragment>', `
      float gFlat = smoothstep(4.0, 0.6, vWPos.y);
      if (uReflOn > 0.001 && gW.x > 0.01 && gFlat > 0.01) {
        vec4 rp = uReflMat * vec4(vWPos.x, 0.06, vWPos.z, 1.0);
        vec2 suv = rp.xy / max(rp.w, 1e-4);
        vec2 jit = (vec2(gNoise(vWPos.xz * 9.0), gNoise(vWPos.zx * 9.0 + 3.0)) - 0.5);
        // standing water: sharp mirror bent by ripples; damp asphalt: soft smeared sheen
        vec2 uvW = suv + gRip * 0.045;
        vec2 uvD = suv + jit * 0.03;
        vec3 rw = texture2D(uRefl, clamp(uvW, 0.002, 0.998)).rgb;
        vec3 rd = (texture2D(uRefl, clamp(uvD, 0.002, 0.998)).rgb + texture2D(uRefl, clamp(uvD + vec2(0.0, 0.012), 0.002, 0.998)).rgb + texture2D(uRefl, clamp(uvD - vec2(0.008, 0.02), 0.002, 0.998)).rgb) / 3.0;
        float ndv = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        float fade = exp(-length(vViewPosition) * 0.004);
        float aW = gW.y * clamp(0.24 + fres * 1.25, 0.0, 0.96) * uReflOn * fade * gFlat;
        float aD = (gW.x - gW.y) * clamp(0.06 + fres * 0.5, 0.0, 0.55) * uReflOn * fade * gFlat;
        outgoingLight = outgoingLight * (1.0 - aW * 0.85 - aD * 0.4) + rw * aW + rd * aD * 0.85;
      }
      #include <opaque_fragment>`);
    sh.fragmentShader = fs;
  };
  return m;
}

export interface LambertOpts {
  map?: THREE.Texture | null; emissiveMap?: THREE.Texture | null; vertexColors?: boolean; emissive?: number;
  snow?: boolean; color?: number; side?: THREE.Side; transparent?: boolean; opacity?: number;
}
/** Cheap lit material for props and facades; top faces turn white as snow settles. */
export function snowLambert(o: LambertOpts = {}): THREE.MeshLambertMaterial {
  const snow = o.snow !== false, key = `l${snow ? 1 : 0}`;
  const m = new THREE.MeshLambertMaterial({
    map: o.map ?? null, vertexColors: !!o.vertexColors, emissive: o.emissive ?? 0x000000, emissiveMap: o.emissiveMap ?? null,
    color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1,
  });
  m.customProgramCacheKey = () => key;
  if (!snow) return m;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = G.snow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWNrm = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWNrm; uniform float uSnow;\n' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gS = clamp(uSnow * smoothstep(0.42, 0.9, clamp(vWNrm.y, 0.0, 1.0)) * 1.12 - 0.08 * gNoise(vWPosDbg()), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.90, 0.97), gS);
      `);
    // no world position available in the lambert path without extra work: use the uv as a cheap patch mask
    sh.fragmentShader = sh.fragmentShader.replace('gNoise(vWPosDbg())', 'gNoise(gl_FragCoord.xy * 0.07)');
  };
  return m;
}
