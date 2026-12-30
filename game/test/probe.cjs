/* Micro-probe: isolate findTarget / fire against a placed civilian. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;

(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 520 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('__w')) { try { localStorage.clear(); } catch (e) {} sessionStorage.setItem('__w', '1'); } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('!!window.game', null, { timeout: 90000, polling: 250 });
  await page.evaluate(() => { window.game.play(true); for (let i = 0; i < 30; i++) window.game.tick(1 / 60); });
  await page.waitForTimeout(400);

  const out = await page.evaluate(() => {
    const g = window.game;
    g.save.ammo.smg = 50; g.weapon = 'smg'; g.heat = 0; g.stars = 0;
    // place the player on an empty road stretch, facing +z (yaw = 0 in atan2(dx,dz))
    let rx = null, rz = null;
    outer: for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const x = i * 64, z = j * 64;
      if (g.world.onRoad(x, z + 5) && g.world.onRoad(x, z + 12) && !g.world.onRoad(x + 9, z + 9)) { rx = x; rz = z; break outer; }
    }
    if (rx === null) return { fail: 'no road spot' };
    g.me.x = rx; g.me.z = rz; g.me.y = g.world.groundH(rx, rz); g.me.car = null; g.yaw = 0; g.pitch = 0.2; g.me.h = 0; g.cool = 0;
    const civ = g.peds.find((p) => p.role === 'civ' && !p.car && !p.dead);
    if (!civ) return { fail: 'no civ in pool' };
    civ.x = rx; civ.z = rz + 6; civ.y = g.me.y; civ.flee = 0; civ.wp = null; civ.speed = 0; civ.h = Math.PI; civ.dead = false;
    g.world.resolve(civ, 0.4, undefined, civ.y);
    const d = Math.hypot(civ.x - g.me.x, civ.z - g.me.z);
    const ang = Math.abs((() => { let dd = (Math.atan2(civ.x - g.me.x, civ.z - g.me.z) - g.yaw) % (Math.PI * 2); if (dd > Math.PI) dd -= Math.PI * 2; if (dd < -Math.PI) dd += Math.PI * 2; return dd; })());
    const los = g.world.trace(g.me.x, g.me.y + 1.4, g.me.z, civ.x, civ.y + 1, civ.z);
    g.findTarget();
    const t1 = g.target ? { role: g.target.role, id: g.target.id, isCiv: g.target === civ } : null;
    // fire one shot
    const hp0 = civ.hp;
    g.fire();
    const hp1 = civ.hp;
    g.findTarget();
    const t2 = g.target ? g.target.role : null;
    return {
      d: +d.toFixed(2), ang: +ang.toFixed(3), los: +los.toFixed(2), find1: t1, find2: t2,
      hp: hp0 + '->' + hp1, ammo: g.save.ammo.smg, cool: +g.cool.toFixed(3), weapon: g.weapon,
      mode: g.mode, civPool: g.peds.filter((p) => p.role === 'civ').length,
    };
  });
  console.log('PROBE:', JSON.stringify(out, null, 1));

  // second probe: hold fire for 1s and watch hp
  const out2 = await page.evaluate(() => {
    const g = window.game;
    const civ = g.peds.find((p) => p.role === 'civ' && !p.car && !p.dead);
    if (!civ) return { fail: 'no civ' };
    civ.x = g.me.x; civ.z = g.me.z + 6; civ.y = g.me.y; civ.flee = 0; civ.wp = null; civ.speed = 0;
    const hp0 = civ.hp;
    g.cool = 0;
    for (let i = 0; i < 60; i++) g.tick(1 / 60);
    return { hp: hp0 + '->' + civ.hp, ammo: g.save.ammo.smg, tgt: g.target ? g.target.role : 'none', civd: +Math.hypot(civ.x - g.me.x, civ.z - g.me.z).toFixed(1), civFlee: civ.flee, dead: civ.dead };
  });
  console.log('PROBE2:', JSON.stringify(out2));
  await browser.close();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
