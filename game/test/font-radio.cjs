/* E2E radio v2: 4 networks = 4 uploaded tracks; sequential advance on end; no repeat when switching networks. */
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
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { const g = window.game; g.garageSet({ kind: 'samand' }); g.closeGarage(); g.driveFromGarage(); });
  await page.mouse.click(512, 400); // trusted gesture → autoplay unlocked
  await page.waitForTimeout(500);
  const base = await page.evaluate(() => { const g = window.game; return { count: g.sound.stationCount, station: g.sound.station, pos: g.sound.pos, names: g.sound.names, inCar: !!g.me.car }; });
  console.log('BASE', JSON.stringify(base));
  await page.waitForTimeout(2200);
  const p0 = await page.evaluate(() => { const g = window.game; const el = g.sound.tracks[g.sound.pos[g.sound.station]].el; return { idx: g.sound.pos[g.sound.station], paused: el.paused, t: +el.currentTime.toFixed(2) }; });
  console.log('NET0', JSON.stringify(p0));
  // simulate track end → same network must move to the NEXT track, in order
  const ended = await page.evaluate(() => { const g = window.game; const el = g.sound.tracks[g.sound.pos[g.sound.station]].el; el.dispatchEvent(new Event('ended')); return { pos: g.sound.pos[g.sound.station], lastIdx: g.sound.lastIdx }; });
  console.log('ENDED', JSON.stringify(ended));
  await page.waitForTimeout(1200);
  const p1 = await page.evaluate(() => { const g = window.game; const el = g.sound.tracks[g.sound.pos[g.sound.station]].el; return { idx: g.sound.pos[g.sound.station], paused: el.paused, t: +el.currentTime.toFixed(2), name: g.sound.stationName() }; });
  console.log('NEXT-TRACK', JSON.stringify(p1), p1.idx === (p0.idx + 1) % 4 ? 'SEQ-OK' : 'SEQ-FAIL');
  // switch networks three times: never the track just heard
  const hist = [p1.idx];
  for (let i = 0; i < 3; i++) {
    const r = await page.evaluate(() => { const g = window.game; const before = g.sound.lastIdx; g.sound.nextStation(); return { station: g.sound.station, idx: g.sound.pos[g.sound.station], before, paused: g.sound.tracks[g.sound.pos[g.sound.station]].el.paused }; });
    await page.waitForTimeout(900);
    const t = await page.evaluate(() => { const g = window.game; return +g.sound.tracks[g.sound.pos[g.sound.station]].el.currentTime.toFixed(2); });
    console.log('SWITCH' + (i + 1), JSON.stringify(r), 'playing t=' + t, r.idx !== r.before ? 'NOREPEAT-OK' : 'REPEAT-FAIL');
    hist.push(r.idx);
  }
  const hud = await page.evaluate(() => window.game.sound.stationName());
  console.log('HUD-STATION', JSON.stringify(hud));
  await fs.promises.writeFile(OUT + '/radio-v2.png', Buffer.from((await page.evaluate(() => { const g = window.game; g.r.render(g.scene, g.cam); return g.r.domElement.toDataURL('image/png'); })).split(',')[1], 'base64'));
  console.log('ERRORS(' + errors.length + ')');
  for (const e of [...new Set(errors)].slice(0, 6)) console.log('  ' + e);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', String(e).slice(0, 300)); process.exit(1); });
