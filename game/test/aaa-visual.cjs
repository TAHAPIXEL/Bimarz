const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
(async () => {
  const browser = await pw.launch({ executablePath: await spartacus.executablePath(), args: [...spartacus.args, '--use-gl=angle', '--use-angle=swiftshader'], headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 150)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('PCFSoft')) errors.push(m.text().slice(0, 150)); });
  const Q = Number(process.env.VISQ ?? 2);
  await page.addInitScript((q) => localStorage.setItem('nimrooz-gfx-v1', JSON.stringify({ q, bloom: true, refl: true, shadows: true, scale: 1, weather: 'auto' })), Q);
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { const g = window.game; g.garageSet({ kind: 'samand' }); g.closeGarage(); g.driveFromGarage(); });
  await page.mouse.click(320, 220);
  await page.waitForTimeout(700);
  const shots = [['vis-golden', 0, 130, 17.6], ['vis-night-lv', 576, -440, 22], ['vis-day', -100, 130, 10]];
  for (const [name, x, z, hr] of shots) {
    const url = await page.evaluate(([px, pz, phr]) => {
      const g = window.game; if (g.me.car) g.exitCar(true);
      g.placePlayer(px, pz); g.hour = phr; g.cx = px; g.cz = pz; g.cy = (g.world.groundH(px, pz) || 0) + 2.6;
      for (let i = 0; i < 10; i++) g.tick(1 / 60);
      g.r.render(g.scene, g.cam); return g.r.domElement.toDataURL('image/png');
    }, [x, z, hr]);
    fs.writeFileSync(__dirname + '/shots3/' + name + '.png', Buffer.from(url.split(',')[1], 'base64'));
    console.log('Q' + Q, name, 'y=' + await page.evaluate(() => Math.round(window.game.me.y)), 'd=' + await page.evaluate(() => window.game.world.district(window.game.me)));
  }
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 6)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', String(e).slice(0, 200)); process.exit(1); });
