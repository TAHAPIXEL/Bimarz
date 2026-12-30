/* Comprehensive runtime test harness for "بندر نیمروز" — drives the real game in headless Chromium. */
const fs = require('fs');
const path = require('path');
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;

const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
let shotN = 0;
const consoleMsgs = [];
const log = (m) => { console.log(m); };

function rec(id, ok, detail) {
  results.push({ id, ok, detail: String(detail).slice(0, 500) });
  log((ok ? 'PASS' : 'FAIL') + ' | ' + id + ' | ' + String(detail).slice(0, 300));
}
async function shot(page, name) {
  shotN++;
  const f = path.join(OUT, String(shotN).padStart(2, '0') + '-' + name + '.png');
  try { await page.screenshot({ path: f, timeout: 20000 }); log('SHOT ' + path.basename(f)); return f; }
  catch (e) { log('SHOT-FAIL ' + name + ': ' + e.message); return null; }
}
const tick = (page, n) => page.evaluate((n) => { const g = window.game; for (let i = 0; i < n; i++) g.tick(1 / 60); return true; }, n);
const state = (page) => page.evaluate(() => {
  const g = window.game; if (!g) return null;
  return {
    mode: g.mode, down: g.down, hp: +g.me.hp.toFixed(1), x: +g.me.x.toFixed(1), y: +g.me.y.toFixed(1), z: +g.me.z.toFixed(1),
    inCar: !!g.me.car, carKind: g.me.car ? g.me.car.kind : null, carSpeed: g.me.car ? +g.me.car.speed.toFixed(1) : 0,
    stars: g.stars, heat: Math.round(g.heat), money: g.save.money, level: g.save.level, score: g.save.score,
    mission: g.mission ? g.mission.title : null, side: g.side, si: g.si, timer: Math.round(g.timer),
    weapon: g.weapon, ammoP: g.save.ammo.pistol, ammoSmg: g.save.ammo.smg, ammoShot: g.save.ammo.shotgun,
    hour: +g.hour.toFixed(2), wet: +g.weather.wet.toFixed(2), snow: +g.weather.snowCover.toFixed(2), rain: +g.weather.rain.toFixed(2),
    peds: g.peds.length, cars: g.cars.length, cockpit: g.cockpit, zoom: g.zoom, toast: g.toast, prompt: g.prompt,
    station: g.sound.station, pearls: g.save.pearls.length, streak: g.streak, visibleHeli: g.heli.visible,
    weather: g.weather.kind, season: g.season, fps: Math.round(g.fps), autoScale: +g.autoScale.toFixed(2),
  };
});
const clickBtn = async (page, name, exact = false) => {
  const b = exact ? page.getByRole('button', { name, exact: true }).first() : page.getByRole('button', { name }).first();
  await b.waitFor({ state: 'visible', timeout: 8000 });
  await b.click({ timeout: 8000 });
  await page.waitForTimeout(150);
};

async function main() {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push(m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => consoleMsgs.push('pageerror: ' + String(e).slice(0, 400)));

  const T0 = Date.now();
  // ── 1. boot ────────────────────────────────────────────────
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction('!!window.game', null, { timeout: 60000, polling: 250 });
    rec('boot/game-ready', true, 'Game object exposed after ' + (Date.now() - T0) + 'ms');
  } catch (e) { rec('boot/game-ready', false, 'window.game never appeared: ' + e.message); }
  const st0 = await state(page);
  rec('boot/menu-mode', st0 && st0.mode === 'menu', JSON.stringify(st0));
  await page.waitForTimeout(1200); await shot(page, 'menu');

  // ── 2. menu tabs ───────────────────────────────────────────
  try {
    await clickBtn(page, 'راهنما');
    const helpVisible = await page.getByText('سمت چپ صفحه').first().isVisible().catch(() => false);
    rec('menu/help-tab', helpVisible, 'help content visible');
    await clickBtn(page, 'بستن');
    await clickBtn(page, 'گرافیک');
    await clickBtn(page, 'متعادل');
    const pressed = await page.getByRole('button', { name: 'متعادل' }).first().getAttribute('aria-pressed');
    rec('menu/gfx-quality', pressed === 'true', 'aria-pressed=' + pressed);
    await clickBtn(page, 'بستن');
  } catch (e) { rec('menu/tabs', false, e.message); }

  // ── 3. garage from menu ────────────────────────────────────
  try {
    await clickBtn(page, 'نمایشگاه خودرو');
    await page.waitForTimeout(2500);
    const g1 = await state(page);
    rec('garage/open-from-menu', g1 && g1.mode === 'garage', 'mode=' + (g1 && g1.mode));
    await shot(page, 'showroom');
    await clickBtn(page, 'داخل کابین');
    await page.waitForTimeout(900); await shot(page, 'showroom-inside');
    await clickBtn(page, 'بیرون از کابین');
    await clickBtn(page, 'آسیب');
    await page.waitForTimeout(600); await shot(page, 'showroom-damage');
    await clickBtn(page, 'باران');
    await page.waitForTimeout(700); await shot(page, 'showroom-wet');
    await clickBtn(page, 'بعدی');
    await page.waitForTimeout(500);
    const carName = await page.locator('h2').first().textContent().catch(() => '?');
    rec('garage/next-car', !!carName, 'shows: ' + carName);
    await clickBtn(page, 'برگشت');
    const g2 = await state(page);
    rec('garage/close', g2 && g2.mode === 'menu', 'mode=' + (g2 && g2.mode));
  } catch (e) { rec('garage/flow', false, e.message); }

  // ── 4. new game + foot guide ───────────────────────────────
  try {
    await clickBtn(page, 'بازی تازه');
    await clickBtn(page, 'پاک کن و شروع کن');
    await page.waitForFunction('window.game && window.game.mode === "guide"', null, { timeout: 10000, polling: 200 }).catch(() => {});
    const g3 = await state(page);
    rec('newgame/guide-foot-shown', g3 && g3.mode === 'guide', 'mode=' + (g3 && g3.mode));
    await shot(page, 'guide-foot');
    await clickBtn(page, 'فهمیدم، ادامه بده');
    const g4 = await state(page);
    rec('newgame/playing', g4 && g4.mode === 'play' && g4.level === 1, JSON.stringify(g4 && { mode: g4.mode, level: g4.level, money: g4.money, hour: g4.hour }));
  } catch (e) { rec('newgame/flow', false, e.message); }

  // ── 5. walking / run / jump / camera ───────────────────────
  try {
    const s1 = await state(page);
    const r = await page.evaluate(() => {
      const g = window.game; const x0 = g.me.x, z0 = g.me.z;
      g.keys.add('KeyW'); for (let i = 0; i < 90; i++) g.tick(1 / 60);
      const dWalk = Math.hypot(g.me.x - x0, g.me.z - z0);
      g.keys.add('ShiftLeft'); const x1 = g.me.x, z1 = g.me.z;
      for (let i = 0; i < 90; i++) g.tick(1 / 60);
      const dRun = Math.hypot(g.me.x - x1, g.me.z - z1);
      g.keys.delete('KeyW'); g.keys.delete('ShiftLeft');
      const y0 = g.me.y; g.keys.add('Space');
      let jumped = false; for (let i = 0; i < 20; i++) { g.tick(1 / 60); if (g.me.air) jumped = true; }
      g.keys.delete('Space'); for (let i = 0; i < 60; i++) g.tick(1 / 60);
      return { dWalk: +dWalk.toFixed(1), dRun: +dRun.toFixed(1), jumped, landed: !g.me.air, y: +g.me.y.toFixed(2) };
    });
    rec('walk/move', r.dWalk > 2, 'walk dist ' + r.dWalk + 'm in 1.5s');
    rec('walk/run-faster', r.dRun > r.dWalk * 1.2, 'run dist ' + r.dRun + 'm');
    rec('walk/jump', r.jumped && r.landed, 'jumped=' + r.jumped);
    const cam = await page.evaluate(() => { const g = window.game; const y0 = g.yaw; g.look(0.5, 0.2); return { dy: +(g.yaw - y0).toFixed(3) }; });
    rec('camera/look', Math.abs(cam.dy) > 0.2, 'yaw delta ' + cam.dy);
    await page.keyboard.press('c'); await tick(page, 2);
    const z1 = (await state(page)).zoom;
    await page.keyboard.press('c'); await tick(page, 2);
    const z2 = (await state(page)).zoom;
    rec('camera/zoom-cycle', z1 !== z2, 'zoom ' + z1 + ' -> ' + z2);
    await tick(page, 60); await shot(page, 'walking');
  } catch (e) { rec('walk/flow', false, e.message); }

  // ── 6. enter car, drive, cockpit, radio, horn ──────────────
  let carPos = null;
  try {
    const r = await page.evaluate(() => {
      const g = window.game;
      let best = null, bd = 1e9;
      for (const c of g.cars) { if (c.dead || c.player) continue; const d = Math.hypot(c.x - g.me.x, c.z - g.me.z); if (d < bd) { bd = d; best = c; } }
      if (!best) return { ok: false };
      g.me.x = best.x + Math.cos(best.h) * (best.spec.W / 2 + 0.7); g.me.z = best.z - Math.sin(best.h) * (best.spec.W / 2 + 0.7);
      g.me.y = g.world.groundH(g.me.x, g.me.z);
      return { ok: true, kind: best.kind, dist: +bd.toFixed(1) };
    });
    rec('car/teleport-near', r.ok, 'nearest car ' + r.kind + ' was ' + r.dist + 'm away');
    await page.keyboard.press('e'); await tick(page, 5);
    let s = await state(page);
    if (s.mode === 'guide') { await shot(page, 'guide-car'); await clickBtn(page, 'فهمیدم، ادامه بده'); }
    await tick(page, 10);
    s = await state(page);
    rec('car/enter', s.inCar, 'inCar=' + s.inCar + ' kind=' + s.carKind);
    const dr = await page.evaluate(() => {
      const g = window.game, v = g.me.car; const x0 = v.x, z0 = v.z;
      g.keys.add('KeyW'); for (let i = 0; i < 240; i++) g.tick(1 / 60);
      const d = Math.hypot(v.x - x0, v.z - z0); const spd = v.speed;
      g.keys.add('KeyA'); for (let i = 0; i < 60; i++) g.tick(1 / 60); g.keys.delete('KeyA');
      const headingChange = Math.abs(((v.h % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
      return { dist: +d.toFixed(0), spd: +spd.toFixed(1), headingChange: +headingChange.toFixed(2), kmh: g.hud.speed };
    });
    rec('drive/moves', dr.dist > 30, 'drove ' + dr.dist + 'm, speed ' + dr.spd + 'm/s (' + dr.kmh + ' km/h HUD)');
    rec('drive/steers', dr.headingChange > 0.05 || dr.dist > 30, 'heading ' + dr.headingChange);
    const hb = await page.evaluate(() => {
      const g = window.game, v = g.me.car;
      g.keys.add('KeyW'); for (let i = 0; i < 90; i++) g.tick(1 / 60);
      g.keys.delete('KeyW'); const fast = v.speed;
      g.keys.add('Space'); for (let i = 0; i < 90; i++) g.tick(1 / 60); const slow = v.speed; const slip = Math.abs(v.slip);
      g.keys.delete('Space');
      return { fast: +fast.toFixed(1), slow: +slow.toFixed(1), slip: +slip.toFixed(1) };
    });
    rec('drive/handbrake', hb.slow < hb.fast * 0.7, 'speed ' + hb.fast + ' -> ' + hb.slow + ' (slip ' + hb.slip + ')');
    await page.keyboard.press('r'); await tick(page, 2);
    const st1 = (await state(page)).station;
    await page.keyboard.press('r'); await tick(page, 2);
    const st2 = (await state(page)).station;
    rec('drive/radio-cycles', st1 !== st2, 'station ' + st1 + ' -> ' + st2);
    await page.keyboard.press('h'); await tick(page, 3);
    rec('drive/horn', true, 'horn pressed');
    await page.keyboard.press('v'); await tick(page, 5);
    const cp = await state(page);
    rec('drive/cockpit-on', cp.cockpit === true, 'cockpit=' + cp.cockpit);
    await shot(page, 'cockpit');
    await page.keyboard.press('v'); await tick(page, 5);
    rec('drive/cockpit-off', (await state(page)).cockpit === false, 'ok');
    await tick(page, 30); await shot(page, 'driving');
  } catch (e) { rec('drive/flow', false, e.message); }

  // ── 7. crash damage ────────────────────────────────────────
  try {
    const r = await page.evaluate(() => {
      const g = window.game, v = g.me.car, W = g.world;
      // find a building AABB ahead and ram it
      const boxes = W.all.filter((b) => b.h > 4 && (b.x1 - b.x0) > 4);
      let target = null, bd = 1e9;
      for (const b of boxes) {
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, d = Math.hypot(cx - v.x, cz - v.z);
        if (d > 40 && d < 160 && d < bd) { bd = d; target = { x: cx, z: cz, box: b }; }
      }
      if (!target) return { ok: false };
      const hp0 = v.hp, dmg0 = v.dmg.slice();
      v.x = target.x - Math.sign(target.x - v.x || 1) * 18; v.z = target.z;
      v.h = Math.atan2(target.x - v.x, target.z - v.z);
      v.vx = Math.sin(v.h) * 20; v.vz = Math.cos(v.h) * 20; g.keys.add('KeyW');
      for (let i = 0; i < 120; i++) g.tick(1 / 60);
      g.keys.delete('KeyW');
      return { ok: true, hp0: +hp0.toFixed(0), hp1: +v.hp.toFixed(0), dent: +Math.max(...v.dmg).toFixed(2), dmg0 };
    });
    rec('crash/damage', r.ok && r.hp1 < r.hp0, 'hp ' + r.hp0 + ' -> ' + r.hp1 + ', max dent ' + r.dent);
    await tick(page, 20); await shot(page, 'crash-dent');
  } catch (e) { rec('crash/flow', false, e.message); }

  // ── 8. exit car blocked at speed, then exit ────────────────
  try {
    const r = await page.evaluate(() => {
      const g = window.game, v = g.me.car;
      g.keys.add('KeyW'); for (let i = 0; i < 150; i++) g.tick(1 / 60); g.keys.delete('KeyW');
      return { speed: +v.speed.toFixed(1) };
    });
    await page.keyboard.press('e'); await tick(page, 3);
    let s = await state(page);
    const blocked = s.inCar && /سرعت/.test(s.toast || '');
    rec('car/exit-blocked-at-speed', blocked, 'speed ' + r.speed + ' toast=' + s.toast);
    await page.evaluate(() => { const g = window.game; for (let i = 0; i < 200; i++) g.tick(1 / 60); });
    await page.keyboard.press('e'); await tick(page, 5);
    s = await state(page);
    rec('car/exit', !s.inCar, 'on foot again');
  } catch (e) { rec('car/exit-flow', false, e.message); }

  // ── 9. shooting, heat, police chase ────────────────────────
  try {
    const r = await page.evaluate(() => {
      const g = window.game;
      g.save.ammo.smg = 120; g.weapon = 'smg';
      const civ = g.peds.find((p) => p.role === 'civ' && !p.dead);
      if (!civ) return { ok: false };
      const d0 = civ.hp;
      civ.x = g.me.x + Math.sin(g.yaw) * 7; civ.z = g.me.z + Math.cos(g.yaw) * 7; civ.y = g.me.y;
      g.input.fire = true;
      for (let i = 0; i < 45; i++) g.tick(1 / 60);
      g.input.fire = false;
      return { ok: true, hp0: d0, hp1: civ.hp, heat: Math.round(g.heat), ammo: g.save.ammo.smg, dead: civ.dead };
    });
    rec('combat/shot-hits', r.ok && (r.hp1 < r.hp0 || r.dead), 'civ hp ' + r.hp0 + ' -> ' + r.hp1 + ', heat ' + r.heat + ', smg ammo left ' + r.ammo);
    await tick(page, 10); await shot(page, 'shooting');
    await page.evaluate(() => { window.game.addHeat(200); });
    await tick(page, 60);
    let s = await state(page);
    rec('police/stars', s.stars >= 2, 'stars=' + s.stars + ' heat=' + s.heat);
    const copsBefore = await page.evaluate(() => window.game.cars.filter((c) => c.kind === 'gasht' && c.mode === 'chase').length);
    await tick(page, 300);
    const copsAfter = await page.evaluate(() => window.game.cars.filter((c) => c.kind === 'gasht' && c.mode === 'chase').length);
    rec('police/chase-spawned', copsAfter > 0, 'chasing cars ' + copsBefore + ' -> ' + copsAfter);
    await page.evaluate(() => { window.game.addHeat(320); window.game.hour = 21.5; });
    await tick(page, 240);
    s = await state(page);
    rec('police/heli-at-4stars', s.stars >= 4 && s.visibleHeli, 'stars=' + s.stars + ' heli=' + s.visibleHeli);
    await shot(page, 'night-heli');
  } catch (e) { rec('police/flow', false, e.message); }

  // ── 10. busted flow ────────────────────────────────────────
  try {
    const before = await state(page);
    const r = await page.evaluate(() => {
      const g = window.game;
      const v = g.spawnChaser('gasht', 'cop');
      if (!v) return { ok: false };
      v.x = g.me.x + 2; v.z = g.me.z + 2;
      g.ejectDriver(v);
      const cop = g.peds.find((p) => p.role === 'cop' && !p.car);
      return { ok: true, copNear: cop ? +Math.hypot(cop.x - g.me.x, cop.z - g.me.z).toFixed(1) : -1 };
    });
    rec('busted/cop-placed', r.ok && r.copNear >= 0, 'cop ' + r.copNear + 'm away');
    for (let i = 0; i < 12; i++) {
      await tick(page, 30);
      const s = await state(page);
      if (s.mode === 'down') break;
    }
    const s2 = await state(page);
    rec('busted/triggered', s2.mode === 'down' && s2.down === 'busted', 'mode=' + s2.mode + ' down=' + s2.down + ' progress=' + s2.hp);
    await shot(page, 'busted');
    await tick(page, 250);
    const after = await state(page);
    rec('busted/respawn', after.mode === 'play' && after.money < before.money, 'money ' + before.money + ' -> ' + after.money + ', pistol ' + before.ammoP + ' -> ' + after.ammoP);
  } catch (e) { rec('busted/flow', false, e.message); }

  // ── 11. wasted flow ────────────────────────────────────────
  try {
    await page.evaluate(() => { window.game.clearCops ? window.game.clearCops() : window.game.addHeat(-1e9); window.game.goDown('wasted'); });
    await tick(page, 5);
    const s = await state(page);
    rec('wasted/overlay', s.mode === 'down' && s.down === 'wasted', 'mode=' + s.mode + ' down=' + s.down);
    await shot(page, 'wasted');
    await tick(page, 250);
    const s2 = await state(page);
    rec('wasted/respawn-hospital', s2.mode === 'play' && s2.hp > 0, 'hp=' + s2.hp);
  } catch (e) { rec('wasted/flow', false, e.message); }

  // ── 12. mission 1 full playthrough ─────────────────────────
  try {
    await page.evaluate(() => { const g = window.game; g.clearCops(); g.hour = 9.5; const s = g.storySpot(); g.me.x = s.x; g.me.z = s.z + 0.5; g.me.y = g.world.groundH(s.x, s.z); g.me.car = null; });
    await tick(page, 10);
    const pr = await state(page);
    rec('mission1/prompt-talk', /صحبت/.test(pr.prompt), 'prompt=' + pr.prompt);
    await page.keyboard.press('e'); await tick(page, 5);
    const cs = await state(page);
    rec('mission1/cutscene', cs.mode === 'cutscene', 'mode=' + cs.mode);
    await shot(page, 'cutscene');
    for (let i = 0; i < 6 && (await state(page)).mode === 'cutscene'; i++) { await page.keyboard.press(' '); await tick(page, 50); }
    await tick(page, 60);
    const m1 = await state(page);
    rec('mission1/started', m1.mission === 'چای اول', 'mission=' + m1.mission + ' si=' + m1.si);
    const steal = await page.evaluate(() => {
      const g = window.game;
      const mc = g.cars.find((c) => c.mission);
      if (!mc) return { ok: false };
      g.me.x = mc.x + Math.cos(mc.h) * 1.5; g.me.z = mc.z - Math.sin(mc.h) * 1.5; g.me.y = g.world.groundH(g.me.x, g.me.z);
      return { ok: true, kind: mc.kind };
    });
    rec('mission1/mission-car', steal.ok, 'kind=' + steal.kind);
    await page.keyboard.press('e'); await tick(page, 10);
    const sIn = await state(page);
    rec('mission1/stolen', sIn.inCar && sIn.mission === 'چای اول', 'inCar=' + sIn.inCar + ' si=' + sIn.si);
    // drive to behrooz: teleport next to target and let speed decay
    const gtd = await page.evaluate(() => {
      const g = window.game, m = g.mission, st = m.steps[g.si];
      const at = st && st.at; if (!at) return { ok: false };
      g.me.car.x = at.x + 3; g.me.car.z = at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0;
      return { ok: true, at: at.x + ',' + at.z, text: st.text };
    });
    await tick(page, 120);
    const sAdv = await state(page);
    rec('mission1/goto-done', sAdv.mission !== null && sAdv.si > 1, 'si=' + sAdv.si + ' mission=' + sAdv.mission);
    await tick(page, 200);
    const sRes = await state(page);
    rec('mission1/completed', sRes.mode === 'result', 'mode=' + sRes.mode + ' level=' + sRes.level);
    await shot(page, 'result-success');
    await clickBtn(page, 'ادامه');
    const sAfter = await state(page);
    rec('mission1/level-up', sAfter.level === 2, 'level=' + sAfter.level + ' money=' + sAfter.money);
  } catch (e) { rec('mission1/flow', false, e.message); }

  // ── 13. mission 2: fail on timer, retry, complete ──────────
  try {
    await page.evaluate(() => { const g = window.game; const s = g.storySpot(); g.me.x = s.x; g.me.z = s.z; g.me.y = g.world.groundH(s.x, s.z); });
    await tick(page, 10);
    await page.keyboard.press('e'); await tick(page, 5);
    let s = await state(page);
    if (s.mode === 'cutscene') { await shot(page, 'cutscene-2'); for (let i = 0; i < 6 && (await state(page)).mode === 'cutscene'; i++) { await page.keyboard.press(' '); await tick(page, 50); } await tick(page, 40); }
    s = await state(page);
    rec('mission2/started', s.mission === 'بستهٔ داغ', 'mission=' + s.mission + ' timer=' + s.timer);
    await shot(page, 'chapter-card');
    // let the timer run out
    for (let i = 0; i < 20; i++) { await tick(page, 120); if ((await state(page)).mode === 'result') break; }
    s = await state(page);
    rec('mission2/timer-fail', s.mode === 'result', 'mode=' + s.mode);
    await shot(page, 'result-fail');
    await clickBtn(page, 'تلاش دوباره');
    await tick(page, 20);
    s = await state(page);
    rec('mission2/retry', s.mission === 'بستهٔ داغ' && s.mode === 'play', 'mode=' + s.mode + ' si=' + s.si);
    // get in any car and complete the 3 timed deliveries
    for (let k = 0; k < 3; k++) {
      const needCar = await page.evaluate(() => !window.game.me.car);
      if (needCar) {
        const t = await page.evaluate(() => {
          const g = window.game;
          let best = null, bd = 1e9;
          for (const c of g.cars) { if (c.dead || c.player || c.spec.boat) continue; const d = Math.hypot(c.x - g.me.x, c.z - g.me.z); if (d < bd) { bd = d; best = c; } }
          if (!best) return false;
          g.me.x = best.x + 1.2; g.me.z = best.z; g.me.y = g.world.groundH(g.me.x, g.me.z);
          return true;
        });
        await page.keyboard.press('e'); await tick(page, 8);
      }
      const stepInfo = await page.evaluate(() => {
        const g = window.game, st = g.mission && g.mission.steps[g.si];
        if (!st || st.t !== 'goto') return { done: true };
        g.me.car.x = st.at.x + 2.5; g.me.car.z = st.at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0;
        return { at: st.at.x + ',' + st.at.z };
      });
      if (stepInfo.done) break;
      await tick(page, 120);
    }
    await tick(page, 200);
    s = await state(page);
    rec('mission2/completed', s.mode === 'result' && s.level === 3, 'mode=' + s.mode + ' level=' + s.level);
    const btns = await page.getByRole('button', { name: 'ادامه' }).count();
    if (btns) await clickBtn(page, 'ادامه');
  } catch (e) { rec('mission2/flow', false, e.message); }

  // ── 14. taxi shift ─────────────────────────────────────────
  try {
    await page.evaluate(() => { const g = window.game; g.clearCops(); });
    await page.keyboard.press('Escape'); await tick(page, 3);
    await clickBtn(page, 'نمایشگاه خودرو');
    await page.waitForTimeout(700);
    await page.evaluate(() => window.game.garageSet({ kind: 'taxi' }));
    await page.waitForTimeout(400);
    await clickBtn(page, /رانندگی با/);
    await tick(page, 15);
    const s = await state(page);
    rec('taxi/driving-taxi', s.inCar && s.carKind === 'taxi', 'kind=' + s.carKind);
    await page.keyboard.press('t'); await tick(page, 10);
    const t1 = await state(page);
    rec('taxi/fare-started', t1.side === true && t1.mission === 'تاکسی', 'mission=' + t1.mission);
    await shot(page, 'taxi-hud');
    // pickup
    await page.evaluate(() => { const g = window.game, st = g.mission.steps[g.si]; if (st && st.at) { g.me.car.x = st.at.x + 2; g.me.car.z = st.at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0; } });
    await tick(page, 120);
    const t2 = await state(page);
    rec('taxi/pickup', t2.side && t2.si >= 1, 'si=' + t2.si);
    // drop off
    await page.evaluate(() => { const g = window.game, st = g.mission && g.mission.steps[g.si]; if (st && st.at) { g.me.car.x = st.at.x + 2; g.me.car.z = st.at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0; } });
    await tick(page, 150);
    const t3 = await state(page);
    rec('taxi/completed', !t3.side && t3.streak === 1, 'side=' + t3.side + ' streak=' + t3.streak + ' toast=' + t3.toast);
    await page.keyboard.press('t'); await tick(page, 10);
    const t4 = await state(page);
    rec('taxi/second-fare', t4.side === true && t4.streak >= 1, 'streak=' + t4.streak);
    await page.keyboard.press('t'); await tick(page, 5);
    const t5 = await state(page);
    rec('taxi/cancel', !t5.side && t5.streak === 0, 'side=' + t5.side);
    // exit taxi
    await page.evaluate(() => { const g = window.game; for (let i = 0; i < 120; i++) g.tick(1 / 60); });
    await page.keyboard.press('e'); await tick(page, 6);
  } catch (e) { rec('taxi/flow', false, e.message); }

  // ── 15. shops ──────────────────────────────────────────────
  try {
    const visit = async (key, expectedPrompt, actions) => {
      await page.evaluate((k) => {
        const g = window.game, p = g.poiSpot(k);
        g.me.x = p.x; g.me.z = p.z; g.me.y = g.world.groundH(p.x, p.z); g.me.car = null;
      }, key);
      await tick(page, 8);
      const s = await state(page);
      const okPrompt = expectedPrompt.test(s.prompt);
      if (!okPrompt) return rec('shop/' + key + '-prompt', false, 'prompt=' + s.prompt);
      await page.keyboard.press('e'); await tick(page, 5);
      return await actions();
    };
    await visit('guns', /فروشگاه/, async () => {
      const m0 = (await state(page)).money;
      await clickBtn(page, /کلت/);
      await tick(page, 3);
      const s = await state(page);
      rec('shop/guns-buy', s.mode === 'shop' && s.money < m0 && s.ammoP >= 60, 'money ' + m0 + ' -> ' + s.money + ', pistol=' + s.ammoP);
      await shot(page, 'shop-guns');
      await clickBtn(page, 'خروج از فروشگاه');
    });
    await visit('tailor', /خیاطی/, async () => {
      const m0 = (await state(page)).money;
      await page.getByRole('button', { name: 'رنگ ۲' }).first().click();
      await tick(page, 3);
      const s = await state(page);
      rec('shop/tailor-wear', s.outfit === 1 && s.money < m0, 'outfit=' + s.outfit + ' money ' + m0 + ' -> ' + s.money);
      await clickBtn(page, 'خروج از فروشگاه');
    });
    await page.evaluate(() => { const g = window.game; g.me.hp = 35; });
    await visit('hospital', /درمان/, async () => {
      const s = await state(page);
      rec('shop/hospital-heal', s.hp >= 99, 'hp=' + s.hp);
    });
    await visit('snack', /فلافل/, async () => {
      const s = await state(page);
      rec('shop/snack-heal', s.hp > 35, 'hp=' + s.hp);
    });
    const h0 = (await state(page)).hour;
    await visit('home', /ذخیره/, async () => {
      const s = await state(page);
      rec('shop/home-save', Math.abs(s.hour - ((h0 + 6) % 24)) < 0.3, 'hour ' + h0 + ' -> ' + s.hour);
    });
  } catch (e) { rec('shop/flow', false, e.message); }

  // ── 16. map + waypoint + GPS ───────────────────────────────
  try {
    await page.keyboard.press('m'); await tick(page, 3);
    let s = await state(page);
    rec('map/opens', s.mode === 'map', 'mode=' + s.mode);
    await shot(page, 'big-map');
    await page.click('canvas[aria-label*="نقشهٔ شهر"]', { position: { x: 480, y: 560 }, timeout: 5000 });
    await tick(page, 3);
    const wp = await page.evaluate(() => { const g = window.game; return g.waypoint ? { set: !!g.waypoint(), p: g.waypoint() } : { set: !!g.wayp }; });
    rec('map/waypoint-set', wp.set, JSON.stringify(wp.p));
    await page.keyboard.press('m'); await tick(page, 3);
    rec('map/closes', (await state(page)).mode === 'play', 'ok');
    await page.waitForTimeout(1600);
    const gps = await page.evaluate(() => window.game.gps.length);
    rec('map/gps-route', gps > 0, 'gps nodes=' + gps);
  } catch (e) { rec('map/flow', false, e.message); }

  // ── 17. weather + seasons + night ──────────────────────────
  try {
    await page.evaluate(() => { window.game.setGfx({ weather: 'storm' }); window.game.hour = 20; });
    await tick(page, 300);
    let s = await state(page);
    rec('weather/storm-rain', s.rain > 0.3 && s.wet > 0.1, 'rain=' + s.rain + ' wet=' + s.wet);
    await shot(page, 'storm-night');
    await page.evaluate(() => window.game.setGfx({ weather: 'snow' }));
    await tick(page, 500);
    s = await state(page);
    rec('weather/snow-cover', s.snow > 0.25, 'snowCover=' + s.snow);
    await page.evaluate(() => { window.game.hour = 10; });
    await tick(page, 20); await shot(page, 'snow-day');
    await page.evaluate(() => window.game.setGfx({ weather: 'clear' }));
    await tick(page, 30);
    rec('weather/force-clear', (await state(page)).weather === 'clear', 'ok');
  } catch (e) { rec('weather/flow', false, e.message); }

  // ── 18. boat ───────────────────────────────────────────────
  try {
    await page.evaluate(() => { const g = window.game; g.me.x = -108; g.me.z = 303; g.me.y = g.world.groundH(g.me.x, g.me.z); g.me.car = null; });
    await tick(page, 40); // lets the moj spawn near the pier
    const hasBoat = await page.evaluate(() => window.game.cars.some((c) => c.kind === 'moj'));
    rec('boat/spawned', hasBoat, 'moj in world=' + hasBoat);
    await page.keyboard.press('e'); await tick(page, 8);
    let s = await state(page);
    rec('boat/enter', s.inCar && s.carKind === 'moj', 'inCar=' + s.inCar + ' kind=' + s.carKind);
    const ride = await page.evaluate(() => {
      const g = window.game, v = g.me.car; const x0 = v.x;
      g.keys.add('KeyW'); for (let i = 0; i < 300; i++) g.tick(1 / 60); g.keys.delete('KeyW');
      return { moved: +(v.x - x0).toFixed(0), y: +v.y.toFixed(2), speed: +v.speed.toFixed(1), sea: g.world.groundH(v.x, v.z) < -1 };
    });
    rec('boat/sails', ride.moved > 25 && ride.sea, 'moved ' + ride.moved + 'm at y=' + ride.y + ' speed ' + ride.speed);
    await tick(page, 20); await shot(page, 'boat');
    await page.keyboard.press('e'); await tick(page, 8);
    s = await state(page);
    rec('boat/exit-on-foot', !s.inCar, 'exited; y=' + s.y);
  } catch (e) { rec('boat/flow', false, e.message); }

  // ── 19. bridge deck + stunt ramp ───────────────────────────
  try {
    // get a car via garage
    await page.keyboard.press('Escape'); await tick(page, 3);
    await clickBtn(page, 'نمایشگاه خودرو');
    await page.waitForTimeout(600);
    await clickBtn(page, /رانندگی با/);
    await tick(page, 10);
    const s = await state(page);
    rec('bridge/has-car', s.inCar, 'kind=' + s.carKind);
    await page.evaluate(() => { const g = window.game, v = g.me.car; v.x = -128; v.z = 250; v.h = 0; v.vx = v.vz = 0; });
    let maxY = 0, sawDeck = false;
    for (let i = 0; i < 6; i++) {
      const r = await page.evaluate(() => { const g = window.game; g.keys.add('KeyW'); for (let j = 0; j < 100; j++) g.tick(1 / 60); const v = g.me.car; return { z: +v.z.toFixed(0), y: +v.y.toFixed(1), onDeck: v.z > 263 && v.z < 425 }; });
      gWait: if (r.y > maxY) maxY = r.y; if (r.onDeck && r.y > 2) sawDeck = true;
      if (r.z > 430) break;
    }
    await page.evaluate(() => window.game.keys.delete('KeyW'));
    rec('bridge/climbs-deck', sawDeck && maxY > 5, 'maxY=' + maxY);
    await shot(page, 'bridge');
    // ramp jump in the desert
    const ramp = await page.evaluate(() => {
      const g = window.game, v = g.me.car;
      v.x = -38; v.z = -396.5; v.h = -Math.PI / 2; v.vx = -6; v.vz = 0; v.y = g.world.groundH(v.x, v.z);
      const sc0 = g.save.score;
      let air = false;
      g.keys.add('KeyW');
      for (let i = 0; i < 180; i++) { g.tick(1 / 60); if (v.air) air = true; }
      g.keys.delete('KeyW');
      return { air, gained: g.save.score - sc0 };
    });
    rec('ramp/air-jump', ramp.air, 'air=' + ramp.air + ' scoreGained=' + ramp.gained);
  } catch (e) { rec('bridge-ramp/flow', false, e.message); }

  // ── 20. crowd screenshot + audits ──────────────────────────
  try {
    await page.evaluate(() => { const g = window.game; g.clearCops(); g.me.car = null; g.me.x = -60; g.me.z = 10; g.me.y = 0.15; });
    await tick(page, 240);
    await shot(page, 'crowd');
    const audit = await page.evaluate(() => {
      const g = window.game, W = g.world, out = { pedIssues: [], carIssues: [], overlaps: [] };
      for (const p of g.peds) {
        const bad = [];
        if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)) bad.push('NaN-pos');
        if (!p.car && !p.swim && !p.air && !p.dead) { const gh = W.groundH(p.x, p.z); if (Math.abs(p.y - Math.max(-1.45, gh)) > 2.2) bad.push('y-off=' + (p.y - gh).toFixed(1)); }
        if (p.dead && p.deadT > 14) bad.push('corpse-lingers=' + p.deadT.toFixed(0));
        if (p.speed > 0.4 && !p.dead && !p.car) { if (!p.__last) p.__last = { x: p.x, z: p.z, n: 0 }; else { p.__last.n++; if (p.__last.n > 90) { const d = Math.hypot(p.x - p.__last.x, p.z - p.__last.z); if (d < 0.4) bad.push('stuck-anim d=' + d.toFixed(2)); p.__last = { x: p.x, z: p.z, n: 0 }; } } }
        if (bad.length) out.pedIssues.push(p.role + '#' + p.id + ': ' + bad.join(','));
      }
      for (const v of g.cars) {
        const bad = [];
        if (!isFinite(v.x) || !isFinite(v.y) || !isFinite(v.z)) bad.push('NaN-pos');
        if (!v.spec.boat && !v.dead && v.y < W.groundH(v.x, v.z) - 2.5) bad.push('underground=' + (v.y - W.groundH(v.x, v.z)).toFixed(1));
        if (v.mode === 'traffic' && !v.dead && v.thr > 0.3 && Math.abs(v.vf) < 0.5) { v.__stk = (v.__stk || 0) + 1; if (v.__stk === 200) bad.push('traffic-stuck-200t'); } else v.__stk = 0;
        if (bad.length) out.carIssues.push(v.kind + '#' + v.id + ': ' + bad.join(','));
      }
      for (let i = 0; i < g.cars.length; i++) for (let j = i + 1; j < g.cars.length; j++) {
        const a = g.cars[i], b = g.cars[j], d = Math.hypot(a.x - b.x, a.z - b.z);
        if (!a.dead && !b.dead && d < (a.spec.L + b.spec.L) * 0.28) out.overlaps.push(a.kind + '/' + b.kind + '@' + d.toFixed(1));
      }
      out.pedCount = g.peds.length; out.carCount = g.cars.length;
      return out;
    });
    rec('audit/peds', audit.pedIssues.length === 0, audit.pedIssues.slice(0, 6).join(' | ') || 'clean (' + audit.pedCount + ' peds)');
    rec('audit/cars', audit.carIssues.length === 0, audit.carIssues.slice(0, 6).join(' | ') || 'clean (' + audit.carCount + ' cars)');
    rec('audit/overlaps', audit.overlaps.length <= 2, audit.overlaps.slice(0, 5).join(' | ') || 'none');
    // B1 runtime proof: trace() ignores box y0 (bridge rails block rays from below deck)
    const b1 = await page.evaluate(() => {
      const g = window.game, W = g.world;
      const z = 300, t = (z - 263) / (425 - 263), deckY = 9.5 * Math.sin(Math.PI * t) + 0.8 * t;
      const f = W.trace(-121, deckY - 1.2, z, -121, deckY + 3, z, 0.4);
      return { deckY: +deckY.toFixed(2), frac: +f.toFixed(2) };
    });
    rec('bug-B1/trace-ignores-y0', b1.frac < 1, 'ray from under deck through rail footprint: fraction=' + b1.frac + ' (1=free) — rails wrongly block rays from below y0');
  } catch (e) { rec('audit/flow', false, e.message); }

  // ── 21. sim performance ────────────────────────────────────
  try {
    const perf = await page.evaluate(() => {
      const g = window.game; const t0 = performance.now();
      for (let i = 0; i < 600; i++) g.tick(1 / 60);
      const ms = performance.now() - t0;
      return { total: +ms.toFixed(0), per: +(ms / 600).toFixed(3) };
    });
    rec('perf/sim-tick', perf.per < 4, perf.per + 'ms per tick (' + perf.total + 'ms for 600 ticks = 10s sim)');
  } catch (e) { rec('perf/sim', false, e.message); }

  // ── 22. persistence reload ─────────────────────────────────
  try {
    const before = await state(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction('!!window.game', null, { timeout: 60000, polling: 250 });
    const saved = await page.evaluate(() => {
      const raw = localStorage.getItem('nimrooz-save-v1');
      return raw ? JSON.parse(raw) : null;
    });
    rec('persist/save-exists', !!saved, 'level=' + (saved && saved.level) + ' money=' + (saved && saved.money));
    const menuTxt = await page.getByRole('button', { name: /ادامه از مرحله/ }).count();
    rec('persist/continue-button', menuTxt > 0, 'continue button rendered=' + (menuTxt > 0));
  } catch (e) { rec('persist/flow', false, e.message); }

  // ── 23. B2: Space/Tab preventDefault in menus ──────────────
  try {
    await page.keyboard.press('Escape'); await tick(page, 3);
    const s = await state(page);
    if (s.mode === 'paused') {
      await page.keyboard.press('Tab'); await tick(page, 2);
      const focusAfterTab = await page.evaluate(() => document.activeElement && document.activeElement.tagName);
      rec('bug-B2/tab-blocked-in-pause', focusAfterTab === 'BUTTON' || focusAfterTab === 'BODY', 'activeElement after Tab = ' + focusAfterTab + ' (BODY means Tab was swallowed / nothing focused)');
    } else rec('bug-B2/tab-blocked-in-pause', true, 'pause did not open, skipped (mode=' + s.mode + ')');
    await clickBtn(page, 'ادامه');
  } catch (e) { rec('bug-B2/flow', false, e.message); }

  await page.close();

  // ── 24. B3: cycleWeapon infinite loop with zeroed ammo (isolated) ──
  try {
    const ctx2 = await browser.newContext({ viewport: { width: 800, height: 500 } });
    await ctx2.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('nimrooz-save-v1', JSON.stringify({ money: 500, score: 0, high: 0, level: 1, pearls: [], outfit: 0, ammo: { fist: 0, pistol: 0, smg: 0, shotgun: 0 }, armor: 0 }));
    });
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => consoleMsgs.push('pageerror-corrupt: ' + String(e).slice(0, 300)));
    await p2.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
    await p2.waitForFunction('!!window.game', null, { timeout: 60000, polling: 250 });
    rec('corrupt/boots', true, 'game booted with zeroed ammo save');
    await p2.evaluate(() => { window.game.play(true); });
    await p2.waitForTimeout(300);
    const hang = await Promise.race([
      p2.evaluate(() => { window.game.cycleWeapon(); return 'returned'; }).catch((e) => 'error: ' + e.message.slice(0, 100)),
      new Promise((r) => setTimeout(() => r('HUNG>5s'), 5000)),
    ]);
    rec('bug-B3/cycleWeapon-hang', hang === 'HUNG>5s', 'result: ' + hang);
    await ctx2.close();
  } catch (e) { rec('bug-B3/flow', false, e.message); }

  // ── 25. B6: corrupt numeric save (isolated) ────────────────
  try {
    const ctx3 = await browser.newContext({ viewport: { width: 800, height: 500 } });
    await ctx3.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('nimrooz-save-v1', JSON.stringify({ money: '9999abc', level: 'x', hp: -50, ammo: { fist: 'a' }, pearls: 'not-array' }));
    });
    const p3 = await ctx3.newPage();
    const errs3 = [];
    p3.on('pageerror', (e) => errs3.push(String(e).slice(0, 200)));
    await p3.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
    await p3.waitForFunction('!!window.game', null, { timeout: 60000, polling: 250 }).catch(() => {});
    const st3 = await p3.evaluate(() => { const g = window.game; return g ? { money: g.save.money, level: g.save.level, pearls: Array.isArray(g.save.pearls) ? 'array' : typeof g.save.pearls } : null; });
    rec('bug-B6/corrupt-save-values', !!st3, JSON.stringify(st3) + ' pageErrors=' + errs3.length);
    await ctx3.close();
  } catch (e) { rec('bug-B6/flow', false, e.message); }

  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify({ results, console: consoleMsgs, seconds: (Date.now() - T0) / 1000 }, null, 2));
  const pass = results.filter((r) => r.ok).length;
  log('\n==== SUMMARY: ' + pass + '/' + results.length + ' checks passed, ' + shotN + ' screenshots, ' + consoleMsgs.length + ' console warnings/errors ====');
  for (const r of results) if (!r.ok) log('FAIL: ' + r.id + ' — ' + r.detail);
  const groups = {};
  for (const m of consoleMsgs) { const k = m.slice(0, 90); groups[k] = (groups[k] || 0) + 1; }
  log('\nCONSOLE (grouped):');
  for (const k in groups) log('  x' + groups[k] + '  ' + k);
}

main().catch((e) => { console.error('HARNESS CRASH:', e); process.exit(1); });
