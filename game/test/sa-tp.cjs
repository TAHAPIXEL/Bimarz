const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
(async () => {
  const browser = await pw.launch({ executablePath: await spartacus.executablePath(), args: [...spartacus.args, '--use-gl=angle', '--use-angle=swiftshader'], headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 800, height: 450 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('PCFSoft')) errors.push(m.text().slice(0, 140)); });
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { const g = window.game; g.garageSet({ kind: 'samand' }); g.closeGarage(); g.driveFromGarage(); });
  await page.mouse.click(400, 300);
  await page.waitForTimeout(700);
  for (const [name, x, z] of [['sa-sf', -524, 128], ['sa-lv', 576, -456], ['sa-chiliad', -560, 470], ['sa-lagoon', -128, 330]]) {
    await page.evaluate(([px, pz]) => { const g = window.game; if (g.me.car) g.exitCar(true); g.placePlayer(px, pz); g.hour = 10; g.cx = px; g.cz = pz; g.cy = (g.world.groundH(px, pz) || 0) + 3; }, [x, z]);
    await page.waitForTimeout(400);
    const url = await page.evaluate(() => { const g = window.game; for (let i = 0; i < 8; i++) g.tick(1 / 60); g.r.render(g.scene, g.cam); return g.r.domElement.toDataURL('image/png'); });
    fs.writeFileSync(__dirname + '/shots3/' + name + '.png', Buffer.from(url.split(',')[1], 'base64'));
    const st = await page.evaluate(() => { const g = window.game; return { d: g.world.district(g.me), y: Math.round(g.me.y) }; });
    console.log(name, JSON.stringify(st));
  }
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 8)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', String(e).slice(0, 220)); process.exit(1); });
