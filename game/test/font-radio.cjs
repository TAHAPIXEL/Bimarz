/* E2E: user font applied site-wide + the 4 uploaded tracks registered & playing as «رادیو کاست». */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
const fs = require('fs');
const OUT = __dirname + '/shots3';
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: [...spartacus.args, '--use-gl=angle', '--use-angle=swiftshader'], headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('PCFSoft')) errors.push(m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 180000, polling: 500 });
  // font checks
  const font = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily.slice(0, 60),
    display: getComputedStyle(document.querySelector('h1, .font-display, button') || document.body).fontFamily.slice(0, 60),
    loaded: document.fonts.check('16px "Vazir FD"'),
    bold: document.fonts.check('700 16px "Vazir FD"'),
  }));
  console.log('FONT', JSON.stringify(font));
  await fs.promises.writeFile(OUT + '/fr-menu.png', Buffer.from((await page.evaluate(() => { window.game.r.render(window.game.scene, window.game.cam); return window.game.r.domElement.toDataURL('image/png'); })).split(',')[1], 'base64'));
  // enter a car so playback is allowed, then switch to the file station
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { const g = window.game; g.garageSet({ kind: 'samand' }); g.closeGarage(); g.driveFromGarage(); });
  await page.mouse.click(512, 400); // trusted gesture for autoplay
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => { const g = window.game; const n = g.sound.tracks.length; g.sound.station = g.sound.fileStation; return { tracks: n, fileStation: g.sound.fileStation, station: g.sound.station }; });
  console.log('STATION', JSON.stringify(st));
  await page.waitForTimeout(2500);
  const res = await page.evaluate(() => { const g = window.game; const el = g.sound.tracks[g.sound.trackIdx ?? 0]?.el ?? g.sound.tracks[0]?.el; return { err: 'none', paused: el ? el.paused : null, t: el ? +el.currentTime.toFixed(3) : null, name: g.sound.tracks[0]?.name ?? '' }; });
  console.log('PLAY', JSON.stringify(res));
  const hud = await page.evaluate(() => { const g = window.game; return { station: g.state.station ?? '', inCar: !!g.me.car }; }).catch(() => ({}));
  console.log('HUD', JSON.stringify(hud));
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 6)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', String(e).slice(0, 300)); process.exit(1); });
