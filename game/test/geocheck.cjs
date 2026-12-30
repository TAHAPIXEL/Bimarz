/* Inspect the GLB geometry actually loaded in-page: counts, index range, triangle sanity, transforms. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 900, height: 560 } })).newPage();
  page.on('console', (m) => console.log('[' + m.type() + ']', m.text().slice(0, 300)));
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => { const g = window.game; g.play(false); g.setCtl({ footSeen: true, carSeen: true }); g.openGarage(); });
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const g = window.game, room = g.room;
    if (!room) return 'no room';
    const out = [];
    for (const m of room.car.children) {
      if (!(m instanceof room.car.children[0].constructor)) continue;
      const geo = m.geometry;
      const pos = geo.getAttribute('position'), idx = geo.getIndex();
      const bb = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox);
      let maxIdx = -1, degenerate = 0;
      if (idx) { for (let i = 0; i < idx.count; i++) maxIdx = Math.max(maxIdx, idx.getX(i)); }
      if (idx && pos) {
        const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
        for (let t = 0; t < Math.min(2000, idx.count / 3); t++) {
          for (let k = 0; k < 3; k++) {
            const vi = idx.getX(t * 3 + k);
            a[k] = pos.getX(vi), b[k] = pos.getY(vi), c[k] = pos.getZ(vi);
          }
          void a, void b, void c;
        }
      }
      out.push({
        name: m.name, posCount: pos ? pos.count : 0, idxCount: idx ? idx.count : 0, maxIdx,
        inRange: idx ? maxIdx < (pos ? pos.count : 0) : true, attrs: Object.keys(geo.attributes),
        bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map((v) => v.toFixed(2)),
        isInstanced: !!m.isInstancedMesh, count: m.count,
      });
    }
    return out;
  });
  console.log(JSON.stringify(info, null, 1).slice(0, 3000));
  await browser.close();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
