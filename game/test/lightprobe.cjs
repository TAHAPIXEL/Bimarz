/* Bright-light A/B matrix: isolate what makes the showroom render mosaic. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  const shots = await page.evaluate(() => {
    const g = window.game;
    g.play(false); g.setCtl({ footSeen: true, carSeen: true });
    g.openGarage(); g.garageSet({ kind: 'samand', color: 0xffffff });
    const room = g.room, TEX = window.__TEX, t = TEX.samand;
    const bodyMesh = room.car.children.find((m) => m.name === 'tex');
    let anyMesh = null, anyBasic = null, anyDir = null;
    g.scene.traverse((o) => { if (o.isMesh && !anyMesh) anyMesh = o; if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !anyBasic) anyBasic = o; if (o.isDirectionalLight && !anyDir) anyDir = o; });
    if (!anyBasic) g.fleet.group.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !anyBasic) anyBasic = o; });
    const Scene = g.scene.constructor, Mesh = anyMesh.constructor, Cam = g.cam.constructor,
      Basic = anyBasic.material.constructor, DirL = anyDir.constructor,
      DirTarget = anyDir.target.constructor;
    const mat = bodyMesh.material;
    const uniforms = {};
    if (mat.userData && mat.userData.shader) { /* shader not exposed here */ }
    const mk = (label, geo, material, flipY) => {
      if (flipY !== undefined && material.map) { material.map.flipY = flipY; material.map.needsUpdate = true; }
      const sc = new Scene();
      const cam = new Cam(35, 1.7, 0.05, 60); cam.position.set(3.4, 1.5, 4.6); cam.lookAt(0, 0.6, 0);
      const d = new DirL(0xffffff, 3.5); d.position.set(4, 7, 5);
      d.target = new DirTarget(); sc.add(d, d.target);
      sc.add(new Mesh(geo, material));
      g.r.render(sc, cam);
      return g.r.domElement.toDataURL('image/png');
    };
    const out = {};
    out['1-basicMap'] = mk('1', t.geo, new Basic({ map: t.map }), undefined);
    out['2-texmat'] = mk('2', t.geo, mat, undefined);
    out['3-texmat-flipY'] = mk('3', t.geo, mat, true);
    // fresh tex material without maps to isolate map slots
    const clean = mat.clone();
    out['4-texmat-noNormal'] = mk('4', t.geo, (() => { clean.normalMap = null; clean.needsUpdate = true; return clean; })(), undefined);
    const clean2 = mat.clone(); clean2.metalnessMap = null; clean2.metalness = 0.2; clean2.roughnessMap = null; clean2.roughness = 0.4; clean2.needsUpdate = true;
    out['5-texmat-noMR'] = mk('5', t.geo, clean2, undefined);
    const clean3 = mat.clone(); clean3.vertexColors = false; clean3.needsUpdate = true;
    out['6-texmat-noVColor'] = mk('6', t.geo, clean3, undefined);
    return { shots: out, hasMap: !!mat.map, hasNormal: !!mat.normalMap, hasMR: !!mat.metalnessMap };
  });
  console.log('maps', JSON.stringify(shots));
  for (const [k, v] of Object.entries(shots.shots)) fs.writeFileSync('test/shots3/lt-' + k + '.png', Buffer.from(v.split(',')[1], 'base64'));
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
