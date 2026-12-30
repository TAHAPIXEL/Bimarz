/* Dump GLB structure: nodes, meshes, materials, sizes, orientation — pure JSON chunk parse, no DOM needed. */
const fs = require('fs');
const path = require('path');
const ROOT = '/home/user/Bimarz';
const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.glb'));
const V3 = (a, o = 0) => [a[o], a[o + 1], a[o + 2]];
function quatToMat(q) {
  const [x, y, z, w] = q, x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [1 - (yy + zz), xy - wz, xz + wy, xy + wz, 1 - (xx + zz), yz - wx, xz - wy, yz + wx, 1 - (xx + yy)];
}
function mul(a, b) { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c]; return o; }
function trsNode(n) {
  if (n.matrix) return n.matrix;
  const t = n.translation || [0, 0, 0], q = quatToMat(n.rotation || [0, 0, 0, 1]), s = n.scale || [1, 1, 1];
  const m = [q[0] * s[0], q[3] * s[0], q[6] * s[0], 0, q[1] * s[1], q[4] * s[1], q[7] * s[1], 0, q[2] * s[2], q[5] * s[2], q[8] * s[2], 0, t[0], t[1], t[2], 1];
  return m;
}
for (const f of files) {
  const buf = fs.readFileSync(path.join(ROOT, f));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString());
  const mats = (json.materials || []).map((m) => {
    const p = m.pbrMetallicRoughness || {};
    return `${m.name}|c=${JSON.stringify(p.baseColorFactor || [1, 1, 1, 1])}|m=${(p.metallicFactor ?? 1).toFixed(2)}|r=${(p.roughnessFactor ?? 1).toFixed(2)}${p.baseColorTexture ? '|TEX' : ''}${m.emissiveFactor && m.emissiveFactor.some((e) => e > 0) ? '|EMIT' + JSON.stringify(m.emissiveFactor) : ''}${(p.alphaMode && p.alphaMode !== 'OPAQUE') ? '|' + p.alphaMode : ''}`;
  });
  const accMin = (i) => { const a = json.accessors[i]; return a.min && a.max ? [a.min, a.max] : null; };
  const meshInfo = (json.meshes || []).map((m) => {
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], tris = 0;
    for (const p of m.primitives || []) {
      const r = accMin(p.attributes.POSITION);
      if (r) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], r[0][i]); mx[i] = Math.max(mx[i], r[1][i]); }
      tris += (json.accessors[p.indices].count || 0) / 3;
    }
    const hasCol = (m.primitives || []).some((p) => p.attributes.COLOR_0 !== undefined);
    return `  mesh "${m.name}" tris=${Math.round(tris)} bbox=[${mn.map((v) => v.toFixed(2))}..${mx.map((v) => v.toFixed(2))}]${hasCol ? ' VC' : ''} mats=[${(m.primitives || []).map((p) => json.materials[p.material].name).join(',')}]`;
  });
  console.log(`\n===== ${f} =====`);
  console.log(`nodes=${(json.nodes || []).length} meshes=${(json.meshes || []).length} materials=${mats.length} anims=${(json.animations || []).length}`);
  console.log('MATERIALS: ' + mats.join('  ;;  '));
  console.log('NODE TREE:');
  const walk = (idx, depth, pm) => {
    const n = json.nodes[idx], m = mul(pm, trsNode(n));
    if (n.mesh !== undefined) {
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const p of json.meshes[n.mesh].primitives || []) { const r = accMin(p.attributes.POSITION); if (r) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], r[0][i]); mx[i] = Math.max(mx[i], r[1][i]); } }
      const c0 = [m[0] * mn[0] + m[4] * mn[1] + m[8] * mn[2] + m[12], m[1] * mn[0] + m[5] * mn[1] + m[9] * mn[2] + m[13], m[2] * mn[0] + m[6] * mn[1] + m[10] * mn[2] + m[14]];
      const c1 = [m[0] * mx[0] + m[4] * mx[1] + m[8] * mx[2] + m[12], m[1] * mx[0] + m[5] * mx[1] + m[9] * mx[2] + m[13], m[2] * mx[0] + m[6] * mx[1] + m[10] * mx[2] + m[14]];
      const lo = [Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1]), Math.min(c0[2], c1[2])], hi = [Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1]), Math.max(c0[2], c1[2])];
      console.log(`${' '.repeat(depth)}"${n.name}" w=[${(hi[0] - lo[0]).toFixed(2)}] h=[${(hi[1] - lo[1]).toFixed(2)}] d=[${(hi[2] - lo[2]).toFixed(2)}] y0=${lo[1].toFixed(2)} z=[${lo[2].toFixed(2)},${hi[2].toFixed(2)}]`);
    }
    for (const c of n.children || []) walk(c, depth + 1, m);
  };
  const scene = json.scenes[json.scene || 0];
  const I = new Array(16).fill(0); I[0] = I[5] = I[10] = I[15] = 1;
  for (const r of scene.nodes || []) walk(r, 1, I);
}
