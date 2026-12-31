/* UV stats + flipY A/B + raw-vs-converted comparison for the imported sedan. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  const stats = await page.evaluate(() => {
    const THREE = window.THREE || null;
    const TEX = window.__TEX;
    const t = TEX && TEX.samand;
    if (!t) return 'no TEX';
    const g = t.geo, uv = g.getAttribute('uv');
    let mn = [9, 9], mx = [-9, -9];
    for (let i = 0; i < uv.count; i++) {
      mn[0] = Math.min(mn[0], uv.getX(i)); mn[1] = Math.min(mn[1], uv.getY(i));
      mx[0] = Math.max(mx[0], uv.getX(i)); mx[1] = Math.max(mx[1], uv.getY(i));
    }
    const im = t.map.image;
    return { uvMin: mn, uvMax: mx, uvCount: uv.count, flipY: t.map.flipY, size: [im.width, im.height], normal: !!t.normalMap, mr: !!t.mrMap };
  });
  console.log('STATS', JSON.stringify(stats));
  const shot = async (name, flipY) => {
    await page.evaluate((fy) => {
      const g = window.game, TEX = window.__TEX, t = TEX.samand;
      t.map.flipY = fy; t.map.needsUpdate = true;
      g.openGarage(); g.garageSet({ kind: 'samand', color: 0xffffff });
    }, flipY);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'test/shots3/' + name + '.png', timeout: 30000 }).catch((e) => console.log('fail', name, e.message));
    console.log('shot', name);
  };
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); });
  await shot('ab-flipY-false', false);
  await shot('ab-flipY-true', true);
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
