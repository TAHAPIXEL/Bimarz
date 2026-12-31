/* Verify: spinning wheels (pixel diff), cockpit interior, broken lights on wreck, showroom wheels. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
const OUT = __dirname + '/shots3';
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('PCFSoft')) errors.push(m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  const grab = (name) => page.evaluate((nm) => { const g = window.game; g.r.render(g.scene, g.cam); return [nm, g.r.domElement.toDataURL('image/png')]; }, name)
    .then(([nm, url]) => { fs.writeFileSync(OUT + '/' + nm + '.png', Buffer.from(url.split(',')[1], 'base64')); console.log('OK ' + nm); return url.length; });
  const grabRoom = (name) => page.evaluate((nm) => { const g = window.game, r = g.room; g.r.render(r.scene, r.camera); return [nm, g.r.domElement.toDataURL('image/png')]; }, name)
    .then(([nm, url]) => { fs.writeFileSync(OUT + '/' + nm + '.png', Buffer.from(url.split(',')[1], 'base64')); console.log('OK ' + nm); });
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(1100);
  for (const k of ['samand', 'gt', 'quik']) {
    await page.evaluate((kind) => window.game.garageSet({ kind }), k);
    await page.waitForTimeout(700);
    await grabRoom('w-garage-' + k);
  }
  // street + spinning wheels proof: two captures at different spin
  await page.evaluate(() => { const g = window.game; g.closeGarage(); g.garageSet({ kind: 'samand', color: 0xffffff }); g.driveFromGarage(); });
  await page.evaluate(() => { const g = window.game; const v = g.me.car; v.vf = 22; v.vx = Math.sin(v.h) * 22; v.vz = Math.cos(v.h) * 22; for (let i = 0; i < 90; i++) g.tick(1 / 60); });
  await grab('w-move-a');
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 30; i++) g.tick(1 / 60); });
  await grab('w-move-b');
  const spinDiff = await page.evaluate(() => { const g = window.game; return Math.abs(g.me.car.spin); });
  console.log('spin accumulated', spinDiff.toFixed(1));
  // cockpit interior
  await page.evaluate(() => { const g = window.game; g.toggleCockpit(); for (let i = 0; i < 10; i++) g.tick(1 / 60); });
  await grab('w-cockpit');
  await page.evaluate(() => { const g = window.game; g.toggleCockpit(); });
  // night wreck: lights must die with damage/death
  await page.evaluate(() => { const g = window.game; g.hour = 22.5; });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 60; i++) g.tick(1 / 60); });
  await grab('w-night-alive');
  await page.evaluate(() => { const g = window.game; const v = g.me.car; v.dmg = [0.9, 0.9, 0.3, 0.3]; v.hp = 1; for (let i = 0; i < 10; i++) g.tick(1 / 60); });
  await grab('w-night-damaged');
  await page.evaluate(() => { const g = window.game; const v = g.me.car; v.dead = true; for (let i = 0; i < 10; i++) g.tick(1 / 60); });
  await grab('w-night-dead');
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 8)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
