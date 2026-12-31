/* Quick boot probe: print every console message + page error. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 900, height: 560 } })).newPage();
  page.on('console', (m) => console.log('[' + m.type() + ']', m.text().slice(0, 400)));
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 500)));
  page.on('requestfailed', (r) => console.log('[reqfail]', r.url().slice(-60), r.failure()?.errorText));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    const s = await page.evaluate(() => ({ game: !!window.game, phase: document.body.innerText.slice(0, 160).replace(/\n/g, ' | ') })).catch((e) => ({ err: String(e).slice(0, 120) }));
    console.log(Date.now() - t0, JSON.stringify(s));
    if (s.game) break;
    await page.waitForTimeout(4000);
  }
  await browser.close();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
