/* A/B: showroom geometry vs raw TEX geometry, showroom material vs basic material. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
  page.on('console', (m) => { const t = m.text(); if (t.includes('glb') || t.includes('error')) console.log('[c]', t.slice(0, 160)); });
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  const shots = await page.evaluate(() => {
    const g = window.game;
    g.play(false); g.setCtl({ footSeen: true, carSeen: true });
    g.openGarage(); g.garageSet({ kind: 'samand', color: 0xffffff });
    const room = g.room, TEX = window.__TEX, t = TEX.samand;
    const bodyMesh = room.car.children.find((m) => m.name === 'tex');
    let hemi = null, anyMesh = null, anyBasic = null;
    g.scene.traverse((o) => { if (o.isHemisphereLight && !hemi) hemi = o; if (o.isMesh && !anyMesh) anyMesh = o; if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !anyBasic) anyBasic = o; });
    if (!anyBasic) g.fleet.group.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && !anyBasic) anyBasic = o; });
    const Scene = g.scene.constructor, Mesh = anyMesh.constructor, Cam = g.cam.constructor,
      Color = anyBasic.material.color.constructor, Basic = anyBasic.material.constructor, HemiL = hemi.constructor;
    const mk = (label, geo, material) => {
      const sc = new Scene(); sc.background = new Color(0x2a3a52);
      const cam = new Cam(35, 1.7, 0.05, 60); cam.position.set(3.4, 1.5, 4.6); cam.lookAt(0, 0.6, 0);
      sc.add(new HemiL(0xffffff, 0x556677, 3.2));
      sc.add(new Mesh(geo, material));
      g.r.render(sc, cam);
      return g.r.domElement.toDataURL('image/png');
    };
    const out = {};
    out['showroomGeoBasic'] = mk('a', bodyMesh.geometry, new Basic({ map: t.map }));
    out['rawGeoBasic'] = mk('b', t.geo, new Basic({ map: t.map }));
    out['showroomGeoShowroomMat'] = mk('c', bodyMesh.geometry, bodyMesh.material);
    out['rawGeoShowroomMat'] = mk('d', t.geo, bodyMesh.material);
    const a = bodyMesh.geometry.getAttribute('uv').count, b = t.geo.getAttribute('uv').count;
    const ia = bodyMesh.geometry.index ? bodyMesh.geometry.index.count : 0, ib = t.geo.index ? t.geo.index.count : 0;
    const dmgA = bodyMesh.geometry.getAttribute('aDmg'), stA = bodyMesh.geometry.getAttribute('aState');
    return { uvA: a, uvB: b, idxA: ia, idxB: ib, dmg0: dmgA ? [dmgA.getX(0), dmgA.getY(0), dmgA.getZ(0), dmgA.getW(0)] : null, st0: stA ? [stA.getX(0), stA.getY(0)] : null, shots: out };
  });
  console.log('uv', shots.uvA, shots.uvB, 'idx', shots.idxA, shots.idxB, 'dmg', JSON.stringify(shots.dmg0), 'st', JSON.stringify(shots.st0));
  for (const [k, v] of Object.entries(shots.shots)) fs.writeFileSync('test/shots3/ab-' + k + '.png', Buffer.from(v.split(',')[1], 'base64'));
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
