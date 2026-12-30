const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('__w')) { try { localStorage.clear(); } catch (e) {} sessionStorage.setItem('__w', '1'); }
    try { localStorage.setItem('nimrooz-save-v1', JSON.stringify({ money: '9999abc', level: 'x', hp: -50, ammo: { fist: 'a' }, pearls: 'not-array' })); } catch (e) {}
    sessionStorage.setItem('__w', '2');
  });
  const p = await ctx.newPage();
  p.on('console', (m) => console.log('CON[' + m.type() + ']:', m.text().slice(0, 150)));
  p.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)));
  await p.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
  const t0 = Date.now();
  try {
    await p.waitForFunction('!!window.game', null, { timeout: 60000, polling: 500 });
    console.log('BOOTED in', Date.now() - t0, 'ms');
    const st = await p.evaluate(() => { const g = window.game; return { money: typeof g.save.money, money: g.save.money, level: g.save.level, pearls: Array.isArray(g.save.pearls) ? 'arr' : typeof g.save.pearls, fps: Math.round(g.fps) }; });
    console.log('STATE:', JSON.stringify(st));
    const play = await Promise.race([
      p.evaluate(() => { window.game.play(false); for (let i = 0; i < 10; i++) window.game.tick(1 / 60); return 'play-ok'; }).catch((e) => 'play-err: ' + e.message.slice(0, 120)),
      new Promise((r) => setTimeout(() => r('HUNG'), 6000)),
    ]);
    console.log('PLAY:', play);
    if (play === 'play-ok') {
      const cw = await Promise.race([
        p.evaluate(() => { window.game.cycleWeapon(); return 'cycle-ok'; }).catch((e) => 'cycle-err: ' + e.message.slice(0, 120)),
        new Promise((r) => setTimeout(() => r('HUNG'), 5000)),
      ]);
      console.log('CYCLE:', cw);
    }
  } catch (e) { console.log('BOOT TIMEOUT:', String(e).slice(0, 150)); }
  await browser.close();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
