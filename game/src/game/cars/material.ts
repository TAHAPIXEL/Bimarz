import * as THREE from 'three';
import { G } from '../materials';

export type CarSurface = 'paint' | 'trim' | 'glass';

const VERT_HEAD = /* glsl */`
attribute vec2 aInfo; attribute vec4 aDmg; attribute vec2 aState; uniform vec2 uHalf;
varying vec2 vInfo; varying vec2 vState; varying vec3 vObj; varying vec3 vObjN; varying float vHurt; varying float vFront;
float cHash(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
`;
// Crumple zones: vertices are pushed inward near the damaged end, with position-seeded noise so shared edges stay joined.
const VERT_MAIN = /* glsl */`
  vInfo = aInfo; vState = aState; vObj = position; vObjN = normal;
  float cn = cHash(floor(position * 5.3 + 0.5));
  float dF = aDmg.x * smoothstep(uHalf.x * 0.42, uHalf.x * 0.93, position.z);
  float dR = aDmg.y * smoothstep(uHalf.x * 0.46, uHalf.x * 0.93, -position.z);
  float dL = aDmg.z * smoothstep(uHalf.y * 0.55, uHalf.y * 0.96, position.x) * (1.0 - smoothstep(uHalf.x * 0.55, uHalf.x, abs(position.z)));
  float dRt = aDmg.w * smoothstep(uHalf.y * 0.55, uHalf.y * 0.96, -position.x) * (1.0 - smoothstep(uHalf.x * 0.55, uHalf.x, abs(position.z)));
  transformed.z += dR * (0.16 + 0.22 * cn) - dF * (0.18 + 0.24 * cn);
  float lift = step(0.45, position.y);
  transformed.y += (dF * sin(position.x * 9.0 + position.z * 7.0) * 0.075 + dR * sin(position.x * 8.0 + 1.0) * 0.05 - dF * 0.04) * lift;
  transformed.x += dRt * (0.07 + 0.16 * cn) - dL * (0.07 + 0.16 * cn);
  vHurt = max(max(dF, dR), max(dL, dRt));
  vFront = aDmg.x;
`;
const FRAG_HEAD = /* glsl */`
varying vec2 vInfo; varying vec2 vState; varying vec3 vObj; varying vec3 vObjN; varying float vHurt; varying float vFront;
uniform float uWet; uniform float uSnow; uniform float uTime;
float cH2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cN2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cH2(i), cH2(i + vec2(1.0, 0.0)), f.x), mix(cH2(i + vec2(0.0, 1.0)), cH2(i + vec2(1.0, 1.0)), f.x), f.y); }
/* beads of water: returns (mask, slope) on the dominant plane of the surface */
vec3 cDrops(vec3 p, vec3 n, float scale, float amount){
  vec3 an = abs(n);
  vec2 q = an.y > 0.6 ? p.xz : (an.x > an.z ? p.zy : p.xy);
  if (an.y <= 0.6) q.y += uTime * 0.05 * step(0.82, cH2(floor(q.xx * scale)));
  q *= scale;
  vec2 c = floor(q), f = fract(q) - 0.5;
  vec2 j = vec2(cH2(c + 3.1), cH2(c + 7.7)) - 0.5;
  vec2 d = f - j * 0.45;
  float rad = 0.1 + 0.22 * cH2(c + 1.3);
  float m = smoothstep(rad, rad * 0.55, length(d)) * step(1.0 - amount * 0.55, cH2(c + 9.2));
  return vec3(m, d / rad);
}
`;

/** One material per body kind and surface; all share a handful of GPU programs. */
export function carMaterial(surface: CarSurface, halfL: number, halfW: number): THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial {
  const m = surface === 'paint'
    ? new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.25, side: THREE.DoubleSide })
    : surface === 'glass'
      ? new THREE.MeshStandardMaterial({ color: 0x223640, metalness: 0.55, roughness: 0.04, transparent: true, opacity: 0.4, envMapIntensity: 2.1, depthWrite: false, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, envMapIntensity: 1.1, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'car-' + surface;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHalf = { value: new THREE.Vector2(halfL, halfW) };
    sh.uniforms.uWet = G.wet; sh.uniforms.uSnow = G.snow; sh.uniforms.uTime = G.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD);
    const wetCode = /* glsl */`
      float inside = step(2.5, vInfo.x);
      float wetK = uWet * (1.0 - inside);
      vec3 drop = wetK > 0.02 ? cDrops(vObj, vObjN, 34.0, wetK) : vec3(0.0);
      float snowK = clamp(uSnow * (1.0 - inside) * smoothstep(0.72, 0.97, vObjN.y) * 1.2 - 0.25 * cN2(vObj.xz * 7.0), 0.0, 1.0);
      float scratch = smoothstep(0.3, 0.85, vHurt) * step(0.68, cN2(vObj.zy * vec2(3.2, 46.0) + vObj.x * 5.0)) * (1.0 - inside);
    `;
    if (surface === 'paint') {
      fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
        ${wetCode}
        float flake = cH2(floor(vObj.zy * 420.0) + floor(vObj.x * 380.0));
        diffuseColor.rgb *= 0.955 + 0.09 * flake;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.22, 0.21), scratch * 0.55);
        diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(0.1, 0.8, vHurt);
        diffuseColor.rgb *= 1.0 - 0.1 * wetK + 0.22 * drop.x;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97), snowK);
      `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, wetK);
        roughnessFactor = mix(roughnessFactor, 0.02, drop.x);
        roughnessFactor = mix(roughnessFactor, 0.8, max(scratch, snowK));
      `).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - snowK;
      `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (drop.x > 0.01) normal = normalize(normal + vec3(drop.yz * 0.55 * drop.x, 0.0));
      `);
    } else if (surface === 'trim') {
      fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
        ${wetCode}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2), scratch * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97), snowK);
      `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.92, 0.1, clamp(vInfo.y, 0.0, 1.0));
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.3, wetK);
        roughnessFactor = mix(roughnessFactor, 0.02, drop.x);
      `).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = step(0.95, vInfo.y) * 0.92 + step(0.7, vInfo.y) * step(vInfo.y, 0.9) * 0.25;
      `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float isHead = step(0.5, vInfo.x) * step(vInfo.x, 1.5), isTail = step(1.5, vInfo.x) * step(vInfo.x, 2.5), isScreen = step(3.5, vInfo.x);
        float alive = 1.0 - step(0.55, vFront) * step(0.0, vObj.x);
        totalEmissiveRadiance += diffuseColor.rgb * isHead * vState.x * alive * 2.6;
        totalEmissiveRadiance += vec3(1.0, 0.05, 0.025) * isTail * (vState.x * 0.55 + vState.y * 2.6);
        totalEmissiveRadiance += diffuseColor.rgb * isScreen * 1.1;
        totalEmissiveRadiance += diffuseColor.rgb * step(2.5, vInfo.x) * step(vInfo.x, 3.5) * 0.22; // cabin bounce light
      `);
    } else {
      fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
        float cr = 0.0;
        if (vHurt > 0.18) {
          vec2 gq = vec2(vObj.x * 1.3 + vObj.z, vObj.y * 1.2 + vObj.z * 0.4);
          float web = abs(cN2(gq * 11.0) - 0.5);
          cr = smoothstep(0.035, 0.0, web) * smoothstep(0.18, 0.55, vHurt);
        }
        vec3 drop = uWet > 0.02 ? cDrops(vObj, vObjN, 42.0, uWet) : vec3(0.0);
        float snowK = clamp(uSnow * smoothstep(0.55, 0.95, vObjN.y), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.9, 0.93), max(cr, snowK * 0.8));
        diffuseColor.a = clamp(diffuseColor.a * (gl_FrontFacing ? 1.0 : 0.28) + cr * 0.6 + drop.x * 0.3 + snowK * 0.45, 0.0, 1.0);
      `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (drop.x > 0.01) normal = normalize(normal + vec3(drop.yz * 0.7 * drop.x, 0.0));
      `);
    }
    sh.fragmentShader = fs;
  };
  return m;
}

/* ───────── material for imported GLB car meshes (baked texture + instanced tint) ───────── */
const VERT_TEX = /* glsl */`
attribute vec4 aDmg; attribute vec2 aState; uniform vec2 uHalf;
varying vec2 vState; varying vec3 vObj; varying vec3 vObjN; varying float vHurt;
float cHash(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
`;
const MAIN_TEX = /* glsl */`
  vState = aState; vObj = position; vObjN = normal;
  float cn = cHash(floor(position * 5.3 + 0.5));
  float dF = aDmg.x * smoothstep(uHalf.x * 0.42, uHalf.x * 0.93, position.z);
  float dR = aDmg.y * smoothstep(uHalf.x * 0.46, uHalf.x * 0.93, -position.z);
  float dL = aDmg.z * smoothstep(uHalf.y * 0.55, uHalf.y * 0.96, position.x) * (1.0 - smoothstep(uHalf.x * 0.55, uHalf.x, abs(position.z)));
  float dRt = aDmg.w * smoothstep(uHalf.y * 0.55, uHalf.y * 0.96, -position.x) * (1.0 - smoothstep(uHalf.x * 0.55, uHalf.x, abs(position.z)));
  transformed.z += dR * (0.16 + 0.22 * cn) - dF * (0.18 + 0.24 * cn);
  float lift = step(0.45, position.y);
  transformed.y += (dF * sin(position.x * 9.0 + position.z * 7.0) * 0.075 + dR * sin(position.x * 8.0 + 1.0) * 0.05 - dF * 0.04) * lift;
  transformed.x += dRt * (0.07 + 0.16 * cn) - dL * (0.07 + 0.16 * cn);
  vHurt = max(max(dF, dR), max(dL, dRt));
`;
const FRAG_TEX = /* glsl */`
varying vec2 vState; varying vec3 vObj; varying vec3 vObjN; varying float vHurt;
uniform float uWet; uniform float uSnow; uniform float uTime;
float cH2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cN2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cH2(i), cH2(i + vec2(1.0, 0.0)), f.x), mix(cH2(i + vec2(0.0, 1.0)), cH2(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 cDrops(vec3 p, vec3 n, float scale, float amount){
  vec3 an = abs(n);
  vec2 q = an.y > 0.6 ? p.xz : (an.x > an.z ? p.zy : p.xy);
  if (an.y <= 0.6) q.y += uTime * 0.05 * step(0.82, cH2(floor(q.xx * scale)));
  q *= scale;
  vec2 c = floor(q), f = fract(q) - 0.5;
  vec2 j = vec2(cH2(c + 3.1), cH2(c + 7.7)) - 0.5;
  vec2 d = f - j * 0.45;
  float rad = 0.1 + 0.22 * cH2(c + 1.3);
  float m = smoothstep(rad, rad * 0.55, length(d)) * step(1.0 - amount * 0.55, cH2(c + 9.2));
  return vec3(m, d / rad);
}
`;

import type { TexCar } from './glb';

/* Imported meshes carry no colour attribute, so the built-in vertexColour path reads zeros.
   Instead the instanced colour (tint) is taken straight from instanceColor in the vertex stage. */
const VERT_TINT = /* glsl */`
#ifdef USE_INSTANCING_COLOR
  varying vec3 vInst;
#endif
`;
const MAIN_TINT = /* glsl */`
#ifdef USE_INSTANCING_COLOR
  vInst = instanceColor;
#endif
`;
const FRAG_TINT = /* glsl */`
#ifdef USE_INSTANCING_COLOR
  varying vec3 vInst;
#endif
`;

/** Material for a real car mesh: baked base/normal/metal-rough textures + the shared crumple & weather shaders.
 *  Physical clearcoat + strong env for sharp, glossy body reflections. */
export function carTexMaterial(t: TexCar, halfL: number, halfW: number): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    map: t.map, normalMap: t.normalMap ?? undefined, roughnessMap: t.mrMap ?? undefined, metalnessMap: t.mrMap ?? undefined,
    metalness: 1, roughness: 1, envMapIntensity: 1.7, side: THREE.DoubleSide,
    clearcoat: 1, clearcoatRoughness: 0.08,
  });
  m.customProgramCacheKey = () => 'cartex-' + t.tint;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHalf = { value: new THREE.Vector2(halfL, halfW) };
    sh.uniforms.uWet = G.wet; sh.uniforms.uSnow = G.snow; sh.uniforms.uTime = G.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_TEX + VERT_TINT)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MAIN_TEX + MAIN_TINT);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_TEX + FRAG_TINT);
    // factory liveries keep their own colours; light bases multiply; dark bases mix toward the lum-shaded tint
    const sample = t.tint === 1
      ? `vec4 texel = texture2D( map, vMapUv );
        #ifdef USE_INSTANCING_COLOR
          texel.rgb *= vInst;
        #endif
        diffuseColor.rgb *= texel.rgb;`
      : t.tint === 2
        ? `vec4 texel = texture2D( map, vMapUv );
        #ifdef USE_INSTANCING_COLOR
          float lum = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
          texel.rgb = mix(texel.rgb, vInst * (0.30 + 1.05 * lum), ${t.mixK.toFixed(3)});
        #endif
        diffuseColor.rgb *= texel.rgb;`
        : `vec4 texel = texture2D( map, vMapUv );
        diffuseColor.rgb *= texel.rgb;`;
    fs = fs.replace('#include <map_fragment>', sample).replace('#include <color_fragment>', `#include <color_fragment>
      float wetK = uWet;
      vec3 drop = wetK > 0.02 ? cDrops(vObj, vObjN, 34.0, wetK) : vec3(0.0);
      float snowK = clamp(uSnow * smoothstep(0.72, 0.97, vObjN.y) * 1.2 - 0.25 * cN2(vObj.xz * 7.0), 0.0, 1.0);
      float scratch = smoothstep(0.3, 0.85, vHurt) * step(0.68, cN2(vObj.zy * vec2(3.2, 46.0) + vObj.x * 5.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.22, 0.21), scratch * 0.5);
      diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(0.1, 0.8, vHurt);
      diffuseColor.rgb *= 1.0 - 0.1 * wetK + 0.22 * drop.x;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97), snowK);
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.16, wetK);
      roughnessFactor = mix(roughnessFactor, 0.02, drop.x);
      roughnessFactor = mix(roughnessFactor, 0.8, max(scratch, snowK));
    `).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor *= 1.0 - snowK;
      ${t.tint === 2 ? `metalnessFactor *= ${Math.max(0.3, 1 - t.mixK * 0.55).toFixed(3)};` : ''}
    `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (drop.x > 0.01) normal = normalize(normal + vec3(drop.yz * 0.55 * drop.x, 0.0));
    `);
    sh.fragmentShader = fs;
  };
  return m;
}

const fa = (s: string) => s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);
/** Iranian-format number plate; public service plates are yellow, police green. */
export function plateTexture(serial: number, style: 'private' | 'taxi' | 'police') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112;
  const g = c.getContext('2d')!;
  const bg = style === 'taxi' ? '#f2c318' : style === 'police' ? '#1e7a48' : '#f4f4f0', ink = style === 'police' ? '#f4f4f0' : '#101216';
  g.fillStyle = bg; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#101216'; g.lineWidth = 8; g.strokeRect(4, 4, 504, 104);
  g.fillStyle = '#163a8c'; g.fillRect(8, 8, 52, 96);
  g.fillStyle = '#239f40'; g.fillRect(16, 18, 36, 8); g.fillStyle = '#fff'; g.fillRect(16, 26, 36, 8); g.fillStyle = '#da0000'; g.fillRect(16, 34, 36, 8);
  g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.fillText('I.R.', 34, 72); g.fillText('IRAN', 34, 92);
  g.fillStyle = '#101216'; g.fillRect(392, 8, 5, 96);
  const letter = style === 'taxi' ? 'ت' : style === 'police' ? 'پ' : ['ب', 'ج', 'د', 'س', 'ص', 'ط', 'ق', 'م', 'ن', 'و'][serial % 10];
  g.fillStyle = ink; g.textBaseline = 'middle'; g.font = '68px "Vazir FD", Lalezar, sans-serif';
  g.fillText(fa(String(12 + (serial * 37) % 87)), 112, 62); g.fillText(letter, 190, 58); g.fillText(fa(String(100 + (serial * 263) % 899)), 298, 62);
  g.font = '28px "Vazir FD", Vazirmatn, sans-serif'; g.fillText('ایران', 450, 32); g.font = '56px "Vazir FD", Lalezar, sans-serif'; g.fillText(fa(String(11 + (serial * 11) % 88)), 450, 76);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
