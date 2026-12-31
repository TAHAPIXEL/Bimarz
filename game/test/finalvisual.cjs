/* Final visual sweep: every tex kind in the showroom + street + night police, captured via canvas. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'shots3');
const kinds = ['pride', 'tiba', 'paykan', 'quik', 'p206', 'pars', 'samand', 'dena', 'shahin', 'ev', 'cyber', 'hyper', 'gt', 'f1', 'taxi', 'gasht'];
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('PCFSoft')) errors.push(m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  console.log('BOOT OK');
  const grab = (name) => page.evaluate((nm) => { const g = window.game; g.r.render(g.scene, g.cam); return [nm, g.r.domElement.toDataURL('image/png')]; }, name).then(([nm, url]) => { fs.writeFileSync(path.join(OUT, nm + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log('OK ' + nm); });
  const grabRoom = (name) => page.evaluate((nm) => { const g = window.game, r = g.room; r.r ? r.r.render(r.scene, r.camera) : g.r.render(r.scene, r.camera); return [nm, g.r.domElement.toDataURL('image/png')]; }, name).then(([nm, url]) => { fs.writeFileSync(path.join(OUT, nm + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log('OK ' + nm); }).catch((e) => console.log('FAIL ' + name + ' ' + e.message.slice(0, 80)));
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(1200);
  for (const k of kinds) {
    await page.evaluate((kind) => { window.game.garageSet({ kind }); }, k);
    await page.waitForTimeout(650);
    await grabRoom('k-' + k);
  }
  // street: drive the samand through traffic
  await page.evaluate(() => { const g = window.game; g.closeGarage(); g.garageSet({ kind: 'samand', color: 0xeef0f0 }); g.driveFromGarage(); });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 120; i++) g.tick(1 / 60); });
  await page.waitForTimeout(300);
  await grab('st-hero-street');
  // parked exotics next to the hero
  await page.evaluate(() => {
    const g = window.game; const V = g.cars[0].constructor;
    const kinds2 = ['gt', 'cyber', 'ev', 'hyper', 'f1'];
    kinds2.forEach((kind, i) => { const v = new V(kind, g.me.x + 4.2 * (i + 1), g.me.z + 6 + 1.5 * (i + 1), 0.15 + 0.05 * i); v.color = g.cars.find((c) => c.kind === kind) ? v.color : v.color; g.cars.push(v); });
    for (let i = 0; i < 40; i++) g.tick(1 / 60);
  });
  await page.waitForTimeout(200);
  await grab('st-exotics');
  // night police chase
  await page.evaluate(() => { const g = window.game; g.addHeat(280); g.hour = 22.4; });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 160; i++) g.tick(1 / 60); });
  await page.waitForTimeout(200);
  await grab('st-night-police');
  // radio station cycle must not throw with file station registered
  const radio = await page.evaluate(() => { try { const g = window.game; for (let i = 0; i < 6; i++) g.radio(); return 'radio-ok'; } catch (e) { return 'radio-ERR ' + e.message; } });
  console.log(radio);
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 8)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
