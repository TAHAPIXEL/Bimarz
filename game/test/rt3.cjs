/* Runtime verification for the GLB fleet: boot, all-model showroom sweep, street, night police, console errors. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, 'shots3');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 576 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('__w')) { try { localStorage.clear(); } catch (e) {} sessionStorage.setItem('__w', '1'); } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (msg) => { if (['error', 'warning'].includes(msg.type())) errors.push(msg.type() + ': ' + msg.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 300)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  console.log('BOOT OK');
  const snap = async (name) => {
    for (let a = 0; a < 2; a++) {
      try { await page.screenshot({ path: path.join(OUT, name + '.png'), timeout: 20000 }); console.log('OK ' + name); return true; }
      catch (e) { console.log('retry ' + name); }
    }
    console.log('MISS ' + name); return false;
  };

  // showroom sweep across every kind
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { const g = window.game; g.openGarage(); });
  await page.waitForTimeout(1200);
  await snap('01-garage-pars');
  const kinds = ['gt', 'f1', 'hyper', 'cyber', 'ev', 'samand', 'taxi', 'gasht', 'pride'];
  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[i];
    const ok = await page.evaluate((kind) => { try { window.game.garageSet({ kind }); return true; } catch (e) { return 'ERR ' + e; } }, k);
    await page.waitForTimeout(700);
    await snap('0' + (2 + i) + '-garage-' + k);
    console.log(k, JSON.stringify(ok));
  }
  // street: spawn traffic around player, hero drives
  await page.evaluate(() => { const g = window.game; g.closeGarage(); g.garageSet({ kind: 'samand' }); g.driveFromGarage(); });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 60; i++) g.tick(1 / 60); });
  await page.waitForTimeout(400);
  await snap('10-hero-street');
  // radio stations cycle without exceptions (no file tracks registered)
  await page.evaluate(() => { const g = window.game; g.radio(); g.radio(); g.radio(); g.radio(); });
  // night police chase with the GLB patrol car
  await page.evaluate(() => { const g = window.game; g.addHeat(280); g.hour = 22.4; });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 150; i++) g.tick(1 / 60); });
  await page.waitForTimeout(300);
  await snap('11-night-police');
  await page.evaluate(() => { const g = window.game; g.clearCops(); g.hour = 10; });
  // a quiet look at parked exotics near spawn
  await page.evaluate(() => { const g = window.game; const k = g.cars.length; for (const kind of ['gt', 'cyber', 'ev']) { const v = new (g.cars[0].constructor)(kind, g.me.x + 6 + g.cars.length * 4, g.me.z + 9, 0.2); g.cars.push(v); } for (let i = 0; i < 20; i++) g.tick(1 / 60); });
  await page.waitForTimeout(300);
  await snap('12-exotics');
  const state = await page.evaluate(() => { const g = window.game; return { cars: g.cars.length, peds: g.peds.length, hp: g.me.hp, mode: g.mode }; });
  console.log('STATE', JSON.stringify(state));
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 12)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
