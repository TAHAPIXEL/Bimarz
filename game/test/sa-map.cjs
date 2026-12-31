const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
(async () => {
  const browser = await pw.launch({ executablePath: await spartacus.executablePath(), args: [...spartacus.args, '--use-gl=angle', '--use-angle=swiftshader'], headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('PCFSoft')) errors.push(m.text().slice(0, 160)); });
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 180000, polling: 500 });
  const D = await page.evaluate(() => { const W = window.game.world, d = (x, z) => W.district({ x, z }); return { ls: d(0, 0), sf: d(-524, 160), sf2: d(-430, 300), lv: d(576, -456), chiliad: d(-620, 560), bone: d(600, -700), beach: d(100, 300), terra: d(-700, -100), flint: d(-500, 350), ganton: d(-96, 96) }; });
  console.log('DISTRICTS', JSON.stringify(D));
  const T = await page.evaluate(() => { const W = window.game.world; return { sfH: W.groundH(-524, 128), lvH: W.groundH(576, -456), lvRoad: W.onRoad(576, -456), sfRoad: W.onRoad(-524, 128), high: W.onRoad(-588, -200), chiliadH: Math.round(W.terrainH(-620, 560)) }; });
  console.log('TERRAIN', JSON.stringify(T));
  // full map canvas → png
  const mapUrl = await page.evaluate(() => { const g = window.game, cv = document.createElement('canvas'); cv.width = 1000; cv.height = 1000; g.drawBig(cv); return cv.toDataURL('image/png'); });
  fs.writeFileSync(__dirname + '/shots3/sa-bigmap.png', Buffer.from(mapUrl.split(',')[1], 'base64'));
  // radio OFF: 4 networks then OFF
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const g = window.game; g.garageSet({ kind: 'samand' }); g.closeGarage(); g.driveFromGarage(); });
  await page.mouse.click(512, 400);
  await page.waitForTimeout(600);
  const st0 = await page.evaluate(() => { const g = window.game; return { n: g.sound.stationCount, name: g.sound.stationName() }; });
  const offs = [];
  for (let i = 0; i < 5; i++) { await page.evaluate(() => window.game.radio()); await page.waitForTimeout(120); offs.push(await page.evaluate(() => { const g = window.game; return { name: g.sound.stationName(), any: g.sound.tracks.some((t) => !t.el.paused) }; })); }
  console.log('RADIO', JSON.stringify({ st0, offs }));
  // teleport tours: SF street, LV strip, Chiliad slope
  const shots = [];
  for (const [name, x, z] of [['sa-sf', -524, 128], ['sa-lv', 576, -456], ['sa-chiliad', -560, 470]]) {
    await page.evaluate(([px, pz]) => { const g = window.game; const p = g.me; if (p.car) g.exitCar(true); g.placePlayer(px, pz); g.hour = 10; }, [x, z]);
    await page.waitForTimeout(500);
    await page.evaluate(() => { const g = window.game; for (let i = 0; i < 30; i++) g.tick(1 / 60); g.r.render(g.scene, g.cam); });
    const url = await page.evaluate(() => window.game.r.domElement.toDataURL('image/png'));
    fs.writeFileSync(__dirname + '/shots3/' + name + '.png', Buffer.from(url.split(',')[1], 'base64'));
    const st = await page.evaluate(() => { const g = window.game; return { dist: g.state.district ?? g.world.district(g.me), y: Math.round(g.me.y) }; });
    console.log(name, JSON.stringify(st));
  }
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 8)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', String(e).slice(0, 250)); process.exit(1); });
