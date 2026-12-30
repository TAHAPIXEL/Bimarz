/* Deterministic canvas capture using constructors harvested from live game objects. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
  page.on('console', (m) => console.log('[c]', m.text().slice(0, 160)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  const shots = await page.evaluate(() => {
    const g = window.game, TEX = window.__TEX, t = TEX.samand;
    // harvest three.js constructors from live objects
    let dir = null, hemi = null, anyMesh = null, anyBasic = null;
    g.scene.traverse((o) => {
      if (o.isDirectionalLight && !dir) dir = o;
      if (o.isHemisphereLight && !hemi) hemi = o;
      if (o.isMesh && !anyMesh) anyMesh = o;
      if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !anyBasic) anyBasic = o;
    });
    if (!anyBasic) g.fleet.group.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !anyBasic) anyBasic = o; });
    console.log('[probe] dir', !!dir, 'hemi', !!hemi, 'mesh', !!anyMesh, 'basic', !!anyBasic);
    const Scene = g.scene.constructor, Mesh = (anyMesh || anyBasic).constructor, Cam = g.cam.constructor,
      Color = anyBasic.material.color.constructor, Basic = anyBasic.material.constructor,
      HemiL = hemi.constructor;
    const out = {};
    const mk = (label, material) => {
      const sc = new Scene(); sc.background = new Color(0x2a3a52);
      const cam = new Cam(35, 1.7, 0.05, 60); cam.position.set(3.4, 1.5, 4.6); cam.lookAt(0, 0.6, 0);
      const h = new HemiL(0xffffff, 0x556677, 3.2); sc.add(h);
      sc.add(new Mesh(t.geo, material));
      g.r.render(sc, cam);
      out[label] = g.r.domElement.toDataURL('image/png');
    };
    mk('basic', new Basic({ map: t.map }));
    mk('basicFlip', (() => { t.map.flipY = !t.map.flipY; t.map.needsUpdate = true; const m = new Basic({ map: t.map }); return m; })());
    t.map.flipY = !t.map.flipY; t.map.needsUpdate = true;
    const bb = t.geo.boundingBox || (t.geo.computeBoundingBox(), t.geo.boundingBox);
    return {
      dims: [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z],
      idxCount: t.geo.index ? t.geo.index.count : 0, posCount: t.geo.getAttribute('position').count, shots: out,
    };
  });
  console.log('dims', JSON.stringify(shots.dims), 'idx', shots.idxCount, 'pos', shots.posCount);
  for (const [k, v] of Object.entries(shots.shots)) fs.writeFileSync('test/shots3/canvas-' + k + '.png', Buffer.from(v.split(',')[1], 'base64'));
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
