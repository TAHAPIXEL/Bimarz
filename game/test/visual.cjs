/* Focused visual evidence capture. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, 'vis');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 576 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('__w')) { try { localStorage.clear(); } catch (e) {} sessionStorage.setItem('__w', '1'); } });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('!!window.game', null, { timeout: 90000, polling: 250 });
  const snap = async (name) => {
    for (let a = 0; a < 3; a++) {
      try { await page.screenshot({ path: path.join(OUT, name + '.png'), timeout: 15000 }); console.log('OK ' + name); return; }
      catch (e) { console.log('retry ' + name); }
    }
    console.log('MISS ' + name);
  };
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 30; i++) g.tick(1 / 60); });
  await snap('01-spawn');

  // showroom damage shards
  await page.evaluate(() => { const g = window.game; g.openGarage(); g.garageSet({ kind: 'pars', color: 0xeef0f0 }); g.garageSet({ damage: true }); });
  await page.waitForTimeout(1500); await snap('02-damage-shards');
  await page.evaluate(() => { window.game.garageSet({ damage: false, wet: true }); });
  await page.waitForTimeout(900); await snap('03-wet-showroom');
  await page.evaluate(() => { window.game.garageSet({ wet: false }); window.game.closeGarage(); });

  // chador hands: put camera in front of a chador woman
  await page.evaluate(() => {
    const g = window.game;
    const w = g.peds.find((p) => p.role === 'civ' && !p.car && !p.dead && p.look.dress === 'chador');
    if (w) { w.x = g.me.x + Math.sin(g.yaw) * 3.2; w.z = g.me.z + Math.cos(g.yaw) * 3.2; w.y = g.world.groundH(w.x, w.z); w.h = Math.atan2(g.me.x - w.x, g.me.z - w.z); g.me.h = Math.atan2(w.x - g.me.x, w.z - g.me.z); g.pitch = 0.12; }
  });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 10; i++) g.tick(1 / 60); });
  await snap('04-chador');

  // heli spotlight at night, 4 stars
  await page.evaluate(() => { const g = window.game; g.addHeat(280); g.hour = 22.5; });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 240; i++) g.tick(1 / 60); });
  await snap('05-heli-night');
  await page.evaluate(() => { const g = window.game; g.clearCops(); g.hour = 10; });

  // wet road reflections close-up after storm
  await page.evaluate(() => { const g = window.game; g.setGfx({ weather: 'storm' }); });
  await page.evaluate(() => { const g = window.game; for (let i = 0; i < 300; i++) g.tick(1 / 60); });
  await snap('06-storm-wet');
  await page.evaluate(() => { const g = window.game; g.setGfx({ weather: 'snow' }); for (let i = 0; i < 400; i++) g.tick(1 / 60); });
  await snap('07-snow-cover');
  await page.evaluate(() => { const g = window.game; g.setGfx({ weather: 'clear' }); for (let i = 0; i < 30; i++) g.tick(1 / 60); });

  // bridge view
  await page.evaluate(() => { const g = window.game; const v = new (g.me.car ? g.me.car.constructor : Object); });
  await page.evaluate(() => {
    const g = window.game;
    const W = g.world, a = W.nearestNode({ x: -128, z: 256 }), b = W.nodes[a.nb[0]];
    const v = new (g.cars[0] ? g.cars[0].constructor : Object)( 'samand', 0, 0, 0, 0 );
  }).catch(() => {});
  await page.evaluate(() => {
    const g = window.game;
    // spawn a drivable car directly on the bridge approach
    const V = g.cars.find((c) => c.kind === 'samand');
    if (V) { V.x = -128; V.z = 252; V.h = 0; }
  });
  await page.evaluate(() => { const g = window.game; g.me.x = -126; g.me.z = 255; g.me.y = g.world.groundH(g.me.x, g.me.z); for (let i = 0; i < 5; i++) g.tick(1 / 60); });
  await snap('08-bridge-approach');

  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
