const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
(async () => {
  const browser = await pw.launch({ executablePath: await spartacus.executablePath(), args: [...spartacus.args, '--use-gl=angle', '--use-angle=swiftshader'], headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  page.on('pageerror', (e) => console.log('PERR', String(e).slice(0, 120)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const g = window.game; g.garageSet({ kind: 'samand' }); g.closeGarage(); g.driveFromGarage(); });
  await page.mouse.click(320, 250);
  await page.waitForTimeout(600);
  for (const [name, x, z, dy] of [['diag-sf', -524, 128, 0], ['diag-sf-air', -524, 128, 45], ['diag-lv', 576, -456, 0]]) {
    const info = await page.evaluate(([px, pz, pdy]) => {
      const g = window.game; if (g.me.car) g.exitCar(true);
      g.placePlayer(px, pz); g.hour = 10;
      for (let i = 0; i < 30; i++) g.tick(1 / 60);
      const c = g.cam.position, f = g.scene.fog;
      return { cam: [Math.round(c.x), Math.round(c.y), Math.round(c.z)], me: [Math.round(g.me.x), Math.round(g.me.y), Math.round(g.me.z)], fog: f ? [f.color.r.toFixed(2), f.color.g.toFixed(2), f.color.b.toFixed(2), f.near, f.far] : null, night: +g.sky.night.toFixed(2), far: g.far, mode: g.mode };
    }, [x, z, dy]);
    console.log(name, JSON.stringify(info));
    const nan = await page.evaluate(() => { let bad = []; window.game.scene.traverse((o) => { const m = o.matrixWorld.elements; for (let i = 0; i < 16; i++) if (!isFinite(m[i])) { bad.push(o.name || o.type + (o.geometry ? ':' + o.geometry.type : '')); break; } }); return bad.slice(0, 6); });
    console.log('NAN', name, JSON.stringify(nan));
    const url = await page.evaluate(([pdy]) => { const g = window.game; if (pdy) { g.cam.position.y += pdy; g.cam.lookAt(g.me.x, g.me.y, g.me.z); } g.r.render(g.scene, g.cam); return g.r.domElement.toDataURL('image/png'); }, [dy]);
    fs.writeFileSync(__dirname + '/shots3/' + name + '.png', Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', String(e).slice(0, 200)); process.exit(1); });
