/* Harness v2 — robust state machine + deep-dive on the unclear findings. */
const fs = require('fs');
const path = require('path');
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;

const OUT = path.join(__dirname, 'shots2');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
let shotN = 0;
const consoleMsgs = [];
const log = (m) => console.log(m);

function rec(id, ok, detail) {
  results.push({ id, ok, detail: String(detail).slice(0, 400) });
  log((ok ? 'PASS' : 'FAIL') + ' | ' + id + ' | ' + String(detail).slice(0, 220));
}
async function shot(page, name) {
  shotN++;
  const f = path.join(OUT, String(shotN).padStart(2, '0') + '-' + name + '.png');
  try { await page.screenshot({ path: f, timeout: 20000 }); log('SHOT ' + path.basename(f)); return f; }
  catch (e) { log('SHOT-FAIL ' + name); return null; }
}
const tick = (page, n) => page.evaluate((n) => { const g = window.game; for (let i = 0; i < n; i++) g.tick(1 / 60); return true; }, n);
const state = (page) => page.evaluate(() => {
  const g = window.game; if (!g) return null;
  return {
    mode: g.mode, down: g.down, hp: +g.me.hp.toFixed(1), x: +g.me.x.toFixed(1), y: +g.me.y.toFixed(1), z: +g.me.z.toFixed(1),
    inCar: !!g.me.car, carKind: g.me.car ? g.me.car.kind : null, carSpeed: g.me.car ? +g.me.car.speed.toFixed(1) : 0,
    stars: g.stars, money: g.save.money, level: g.save.level, score: g.save.score,
    mission: g.mission ? g.mission.title : null, side: g.side, si: g.si, timer: Math.round(g.timer),
    weapon: g.weapon, ammoP: g.save.ammo.pistol, hour: +g.hour.toFixed(2),
    peds: g.peds.length, cars: g.cars.length, cockpit: g.cockpit, zoom: g.zoom, toast: g.toast, prompt: g.prompt,
    pearls: g.save.pearls.length, streak: g.streak, bust: +g.bust.toFixed(2), hidden: g.hiddenT,
    weather: g.weather.kind, fps: Math.round(g.fps), objective: g.objective().text,
  };
});
const clickBtn = async (page, name) => {
  const b = page.getByRole('button', { name }).first();
  await b.waitFor({ state: 'visible', timeout: 8000 });
  await b.dispatchEvent('click');
  await page.waitForTimeout(180);
};
/** Closes whatever overlay (guide/cutscene/result) is up until mode === 'play'. */
const settle = async (page, maxLoops = 8) => {
  for (let i = 0; i < maxLoops; i++) {
    const s = await state(page);
    if (!s) return s;
    if (s.mode === 'play') return s;
    if (s.mode === 'guide') await clickBtn(page, 'فهمیدم، ادامه بده');
    else if (s.mode === 'cutscene') { await page.keyboard.press('Escape'); }
    else if (s.mode === 'result') { const ok = await page.getByRole('button', { name: 'ادامه' }).count(); await clickBtn(page, 'ادامه'); }
    else if (s.mode === 'brief') { await clickBtn(page, 'بعداً'); }
    else if (s.mode === 'paused') await page.keyboard.press('Escape');
    else if (s.mode === 'map') await page.keyboard.press('m');
    else if (s.mode === 'shop') await clickBtn(page, 'خروج از فروشگاه');
    await tick(page, 12);
  }
  return state(page);
};
const ensureOnFoot = async (page) => {
  await page.evaluate(() => { const g = window.game; if (g.me.car) { g.me.car.thr = 0; for (let i = 0; i < 150; i++) g.tick(1 / 60); g.exitCarSafe ? g.exitCarSafe() : null; } });
  const s = await state(page);
  if (s.inCar) { await page.keyboard.press('e'); await tick(page, 6); }
  return (await state(page)).inCar;
};
/** Guarantees the player is driving a fresh car of a given kind. */
const ensureCar = async (page, kind = null) => {
  // pause -> garage -> pick car -> drive
  await page.keyboard.press('Escape'); await tick(page, 4);
  let s = await state(page);
  if (s.mode === 'paused') { await clickBtn(page, 'نمایشگاه خودرو'); }
  else if (s.mode === 'menu') { await clickBtn(page, 'نمایشگاه خودرو'); }
  else { await page.keyboard.press('Escape'); await clickBtn(page, 'نمایشگاه خودرو'); }
  await page.waitForTimeout(600);
  if (kind) { await page.evaluate((k) => window.game.garageSet({ kind: k }), kind); await page.waitForTimeout(300); }
  await clickBtn(page, /رانندگی با/);
  await tick(page, 10);
  return settle(page);
};

async function main() {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1 });
  // clear storage only on the FIRST document, keep reloads intact
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('__wc')) { try { localStorage.clear(); } catch (e) {} sessionStorage.setItem('__wc', '1'); } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push(m.type() + ': ' + m.text().slice(0, 240)); });
  page.on('pageerror', (e) => consoleMsgs.push('pageerror: ' + String(e).slice(0, 300)));

  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('!!window.game', null, { timeout: 90000, polling: 250 });
  rec('boot', true, 'game ready');
  await page.waitForTimeout(1000); await shot(page, 'menu');

  // ── new game: handle foot guide ──
  await clickBtn(page, 'بازی تازه');
  await page.waitForTimeout(600);
  let st0 = await state(page);
  if (st0.mode === 'menu') { await clickBtn(page, 'پاک کن و شروع کن'); await page.waitForTimeout(600); st0 = await state(page); }
  await page.waitForTimeout(500);
  st0 = await settle(page);
  rec('newgame/playing', st0 && st0.mode === 'play' && st0.level === 1, JSON.stringify(st0 && { mode: st0.mode, money: st0.money, hour: st0.hour }));
  // silence the first-time control guides (they open 60ms after first car entry — UX note, not needed here)
  await page.evaluate(() => window.game.setCtl({ footSeen: true, carSeen: true }));
  await shot(page, 'spawn');

  // ── pause menu keyboard access (B2) ──
  await page.keyboard.press('Escape'); await tick(page, 4);
  let s = await state(page);
  if (s.mode === 'paused') {
    await shot(page, 'pause');
    const before = await page.evaluate(() => (document.activeElement && (document.activeElement.textContent || '').trim().slice(0, 20)) || 'BODY');
    await page.keyboard.press('Tab'); await tick(page, 2);
    const after = await page.evaluate(() => (document.activeElement && (document.activeElement.textContent || '').trim().slice(0, 20)) || 'BODY');
    rec('bug-B2/tab-in-pause', before !== after, 'focus before Tab="' + before + '" after="' + after + '" (same => Tab swallowed by preventDefault)');
    // Escape resumes
    await page.keyboard.press('Escape'); await tick(page, 4);
    rec('pause/escape-resumes', (await state(page)).mode === 'play', 'ok');
  } else rec('bug-B2/tab-in-pause', false, 'pause did not open: ' + s.mode);

  // ── walking ──
  const w = await page.evaluate(() => {
    const g = window.game; const x0 = g.me.x, z0 = g.me.z;
    g.keys.add('KeyW'); for (let i = 0; i < 90; i++) g.tick(1 / 60); const dW = Math.hypot(g.me.x - x0, g.me.z - z0);
    g.keys.add('ShiftLeft'); const x1 = g.me.x, z1 = g.me.z;
    for (let i = 0; i < 90; i++) g.tick(1 / 60); const dR = Math.hypot(g.me.x - x1, g.me.z - z1);
    g.keys.delete('KeyW'); g.keys.delete('ShiftLeft');
    const y0 = g.me.y; let air = false; g.keys.add('Space');
    for (let i = 0; i < 22; i++) { g.tick(1 / 60); if (g.me.air) air = true; }
    g.keys.delete('Space'); for (let i = 0; i < 70; i++) g.tick(1 / 60);
    return { dW: +dW.toFixed(1), dR: +dR.toFixed(1), air, landed: !g.me.air, hp: +g.me.hp.toFixed(0) };
  });
  rec('walk/move', w.dW > 2, 'walk ' + w.dW + 'm / run ' + w.dR + 'm / jump=' + w.air + ' hp=' + w.hp);
  await shot(page, 'walk');

  // ── weapon switch keys + fire ──
  await page.evaluate(() => { window.game.save.ammo.smg = 90; });
  await page.keyboard.press('2'); await tick(page, 3);
  const wp1 = (await state(page)).weapon;
  await page.keyboard.press('q'); await tick(page, 3);
  const wp2 = (await state(page)).weapon;
  rec('weapon/digit-and-q', wp1 === 'pistol' && wp2 === 'smg', 'press2→' + wp1 + ', Q→' + wp2);
  const fire = await page.evaluate(() => {
    const g = window.game;
    // stand on an open road with a clear lane, put a civ 6m ahead in the aim direction
    let rx = 0, rz = 0;
    outer: for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = i * 64, z = j * 64; if (g.world.onRoad(x, z + 8) && g.world.onRoad(x, z + 14)) { rx = x; rz = z; break outer; } }
    g.me.x = rx; g.me.z = rz; g.me.y = g.world.groundH(rx, rz); g.yaw = 0; g.pitch = 0.2; g.me.h = 0; g.me.car = null;
    const civ = g.peds.find((p) => p.role === 'civ' && !p.car && !p.dead);
    if (!civ) return { ok: false, why: 'no civ' };
    // yaw=0 faces +z in this engine's atan2(dx,dz) convention
    civ.x = rx; civ.z = rz + 6; civ.y = g.me.y; civ.flee = 0; civ.wp = null; civ.speed = 0; civ.h = Math.PI;
    g.world.resolve(civ, 0.4, undefined, civ.y);
    const los = g.world.trace(g.me.x, g.me.y + 1.4, g.me.z, civ.x, civ.y + 1, civ.z);
    const hp0 = civ.hp; const a0 = g.save.ammo[g.weapon];
    g.keys.add('KeyF'); for (let i = 0; i < 40; i++) g.tick(1 / 60); g.keys.delete('KeyF');
    return { ok: true, los: +los.toFixed(2), hp0, hp1: civ.hp, ammo: a0 + '→' + g.save.ammo[g.weapon], heat: Math.round(g.heat), dead: civ.dead, tgt: g.target ? (g.target.constructor.name + '#' + g.target.id) : 'none' };
  });
  rec('combat/fire-key', fire.ok === true && (fire.hp1 < fire.hp0 || fire.dead), 'LOS=' + fire.los + ' civ ' + fire.hp0 + '→' + fire.hp1 + ' ammo ' + fire.ammo + ' heat ' + fire.heat + ' tgt=' + fire.tgt);
  await tick(page, 12); await shot(page, 'aim');

  // ── police escalation + heli + busted ──
  await page.evaluate(() => { window.game.addHeat(430); window.game.hour = 21.8; });
  await tick(page, 420);
  s = await state(page);
  rec('police/5stars-heli', s.stars >= 4, 'stars=' + s.stars + ' heliVisible=' + JSON.stringify(await page.evaluate(() => window.game.heli.visible)));
  await shot(page, 'heli-night');
  const copsN = await page.evaluate(() => window.game.cars.filter((c) => c.kind === 'gasht' && c.mode === 'chase').length);
  rec('police/chasers', copsN >= 1, copsN + ' chasing cars');
  // busted, controlled: 1 star, traffic neutralised, cop right beside the player
  await page.evaluate(() => {
    const g = window.game;
    g.clearCops(); g.heat = 0; g.calcStars(); g.addHeat(20); // exactly 1 star
    for (const v of g.cars) if (!v.player && !v.mission && Math.hypot(v.x - g.me.x, v.z - g.me.z) < 30) { v.mode = 'parked'; v.thr = 0; v.vx = v.vz = 0; if (v.driver) { v.driver.car = null; v.driver.gone = true; v.driver = null; } }
    if (g.me.car) { g.me.car.thr = 0; g.me.car.vx = g.me.car.vz = 0; }
    let cop = g.peds.find((p) => p.role === 'cop' && !p.car && !p.dead);
    if (!cop) { const v = g.cars.find((c) => c.kind === 'gasht' && c.driver && !c.player && !c.dead); if (v) { g.ejectDriver(v); cop = g.peds.find((p) => p.role === 'cop' && !p.car && !p.dead); } }
    if (!cop) { cop = new (g.me.constructor)('cop', { skin: 0xc68a5c, hair: 0x1f3d2c, style: 'cap', shirt: 0x3f5f45, pants: 0x2a3a2e, size: 1.03, build: 1.08, beard: 1, beardHex: 0x1c1613, shoes: 0x15161a, sleeves: true }); g.peds.push(cop); }
    cop.x = g.me.x + 0.9; cop.z = g.me.z; cop.y = g.world.groundH(cop.x, cop.z); cop.stun = 0; cop.dead = false; cop.flee = 0; cop.car = null; cop.gone = false;
  });
  const traceLog = [];
  for (let i = 0; i < 16; i++) {
    await tick(page, 30);
    const st = await page.evaluate(() => { const g = window.game; const cop = g.peds.find((p) => p.role === 'cop' && !p.car && !p.dead); return { bust: +g.bust.toFixed(2), mode: g.mode, d: cop ? +Math.hypot(cop.x - g.me.x, cop.z - g.me.z).toFixed(2) : -1, stun: cop ? +cop.stun.toFixed(2) : -1, mySpeed: +g.me.speed.toFixed(1) }; });
    traceLog.push(JSON.stringify(st));
    if (st.mode === 'down') break;
  }
  s = await state(page);
  const maxBust = Math.max(...traceLog.map((t) => JSON.parse(t).bust));
  rec('busted/progress', maxBust > 0.2, 'max bust ' + maxBust + ' samples: ' + traceLog.slice(0, 4).join(' ; '));
  rec('busted/triggers', s.mode === 'down' && s.down === 'busted', 'mode=' + s.mode + ' down=' + s.down);
  await shot(page, 'busted');
  await tick(page, 240);
  s = await settle(page);
  rec('busted/respawn', s.mode === 'play' && s.stars === 0, 'mode=' + s.mode + ' stars=' + s.stars + ' money=' + s.money);

  // ── wasted ──
  const moneyBefore = s.money;
  await page.evaluate(() => window.game.goDown('wasted'));
  await tick(page, 6);
  s = await state(page);
  rec('wasted/overlay', s.mode === 'down' && s.down === 'wasted', 'ok');
  await shot(page, 'wasted');
  await tick(page, 240);
  s = await settle(page);
  rec('wasted/hospital-respawn', s.mode === 'play' && s.hp > 0 && s.money <= moneyBefore, 'hp=' + s.hp + ' money ' + moneyBefore + '→' + s.money);

  // ── mission 1 full ──
  await page.evaluate(() => { const g = window.game; const sp = g.storySpot(); g.me.x = sp.x; g.me.z = sp.z + 0.5; g.me.y = g.world.groundH(sp.x, sp.z); });
  await tick(page, 10);
  s = await state(page);
  rec('mission1/prompt', /صحبت/.test(s.prompt), 'prompt=' + s.prompt);
  await page.keyboard.press('e'); await tick(page, 6);
  await shot(page, 'cutscene');
  s = await state(page);
  rec('mission1/cutscene', s.mode === 'cutscene', 'mode=' + s.mode);
  // advance dialogue
  for (let i = 0; i < 10; i++) { await page.keyboard.press(' '); await tick(page, 45); if ((await state(page)).mode !== 'cutscene') break; }
  await tick(page, 30);
  s = await state(page);
  rec('mission1/started', s.mission === 'چای اول' && s.mode === 'play', 'mission=' + s.mission + ' si=' + s.si);
  // steal the mission car
  const mc = await page.evaluate(() => {
    const g = window.game; const car = g.cars.find((c) => c.mission);
    if (!car) return null;
    g.me.x = car.x + Math.cos(car.h) * 1.4; g.me.z = car.z - Math.sin(car.h) * 1.4; g.me.y = g.world.groundH(g.me.x, g.me.z);
    return car.kind;
  });
  await page.keyboard.press('e'); await tick(page, 8);
  s = await settle(page);
  rec('mission1/stolen', s.inCar && s.si >= 2, 'inCar=' + s.inCar + ' (' + mc + ') si=' + s.si);
  // goto behrooz
  const go = await page.evaluate(() => {
    const g = window.game; const st = g.mission && g.mission.steps[g.si];
    if (!st || st.t !== 'goto') return null;
    g.me.car.x = st.at.x + 3; g.me.car.z = st.at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0;
    return st.text;
  });
  rec('mission1/goto-step', !!go, 'step=' + go);
  await tick(page, 120);
  s = await state(page);
  rec('mission1/arrived', s.si >= 3 || s.mode === 'result', 'si=' + s.si + ' objective="' + s.objective + '"');
  await tick(page, 120);
  s = await state(page);
  rec('mission1/finish-step', s.si >= 4 || s.mode === 'result', 'si=' + s.si + ' mode=' + s.mode);
  await tick(page, 150);
  s = await state(page);
  rec('mission1/result', s.mode === 'result', 'mode=' + s.mode + ' level=' + s.level);
  await shot(page, 'result');
  await settle(page);
  s = await state(page);
  rec('mission1/level2', s.level === 2, 'level=' + s.level + ' money=' + s.money);

  // ── mission 2: timer fail + retry + win ──
  await page.evaluate(() => { const g = window.game; if (g.me.car) { g.me.car.thr = 0; g.me.car.vx = g.me.car.vz = 0; for (let i = 0; i < 150; i++) g.tick(1 / 60); } });
  await page.keyboard.press('e'); await tick(page, 6); // get out of the car first
  await page.evaluate(() => { const g = window.game; const sp = g.storySpot(); g.me.x = sp.x; g.me.z = sp.z; g.me.y = g.world.groundH(sp.x, sp.z); g.me.car = null; });
  await tick(page, 10);
  const m2p = (await state(page)).prompt;
  await page.keyboard.press('e'); await tick(page, 6);
  for (let i = 0; i < 10; i++) { await page.keyboard.press(' '); await tick(page, 45); if ((await state(page)).mode !== 'cutscene') break; }
  await tick(page, 20);
  s = await state(page);
  rec('mission2/started', s.mission === 'بستهٔ داغ' && s.timer > 0, 'mission=' + s.mission + ' timer=' + s.timer);
  await shot(page, 'mission2-timer');
  for (let i = 0; i < 25; i++) { await tick(page, 120); if ((await state(page)).mode === 'result') break; }
  s = await state(page);
  rec('mission2/timeout-fail', s.mode === 'result', 'mode=' + s.mode);
  await shot(page, 'fail');
  await clickBtn(page, 'تلاش دوباره'); await tick(page, 20);
  s = await state(page);
  rec('mission2/retry', s.mode === 'play' && s.mission === 'بستهٔ داغ' && s.timer > 0, 'si=' + s.si + ' timer=' + s.timer);
  for (let k = 0; k < 4; k++) {
    const st = await page.evaluate(() => {
      const g = window.game, s = g.mission && g.mission.steps[g.si];
      if (!s) return { end: true };
      if (s.t === 'say') { g.advance(); return { skipped: true }; }
      if (!g.me.car) { let best = null, bd = 1e9; for (const c of g.cars) { if (c.dead || c.player || c.spec.boat) continue; const d = Math.hypot(c.x - g.me.x, c.z - g.me.z); if (d < bd) { bd = d; best = c; } } if (best) { g.me.x = best.x + 1.2; g.me.z = best.z; g.me.y = g.world.groundH(g.me.x, g.me.z); } return { needEnter: true }; }
      if (s.t === 'goto') { g.me.car.x = s.at.x + 2.5; g.me.car.z = s.at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0; return { goto: s.at.x + ',' + s.at.z }; }
      return { other: s.t };
    });
    if (st.end) break;
    if (st.needEnter) { await page.keyboard.press('e'); await tick(page, 8); await settle(page); }
    await tick(page, 130);
  }
  await tick(page, 150);
  s = await state(page);
  rec('mission2/completed', s.mode === 'result' && s.level === 3, 'mode=' + s.mode + ' level=' + s.level);
  await settle(page);

  // ── taxi shift ──
  s = await ensureCar(page, 'taxi');
  rec('taxi/in-taxi', s.inCar && s.carKind === 'taxi', 'kind=' + s.carKind);
  await page.keyboard.press('t'); await tick(page, 10);
  s = await state(page);
  rec('taxi/fare', s.side && s.mission === 'تاکسی', 'mission=' + s.mission);
  await shot(page, 'taxi');
  await page.evaluate(() => { const g = window.game, st = g.mission && g.mission.steps[g.si]; if (st && st.at) { g.me.car.x = st.at.x + 2; g.me.car.z = st.at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0; } });
  await tick(page, 130);
  s = await state(page);
  rec('taxi/pickup', s.side && s.si >= 2, 'si=' + s.si);
  await page.evaluate(() => { const g = window.game, st = g.mission && g.mission.steps[g.si]; if (st && st.at) { g.me.car.x = st.at.x + 2; g.me.car.z = st.at.z; g.me.car.vx = g.me.car.vz = 0; g.me.car.thr = 0; } });
  await tick(page, 150);
  s = await state(page);
  rec('taxi/paid', !s.side && s.streak === 1, 'side=' + s.side + ' streak=' + s.streak + ' toast=' + s.toast);
  // B4: fare #2 starts with streak=1; die mid-fare; respawn; streak must reset but likely survives (engine: respawn's else-branch never calls fail())
  await page.keyboard.press('t'); await tick(page, 10);
  s = await state(page);
  rec('taxi/second', s.side && s.streak >= 1, 'streak=' + s.streak + ' side=' + s.side);
  const streakBefore = s.streak;
  await page.evaluate(() => window.game.goDown('wasted'));
  await tick(page, 240);
  s = await state(page);
  rec('bug-B4/streak-after-death', !(s.streak === streakBefore && streakBefore > 0), 'streak before death=' + streakBefore + ' after respawn=' + s.streak + (s.streak === streakBefore && streakBefore > 0 ? ' => BUG CONFIRMED: chain bonus survives death' : ''));
  await settle(page);
  await page.keyboard.press('t'); await tick(page, 6);
  s = await state(page);
  rec('taxi/cancel', !s.side, 'side=' + s.side);

  // ── shops ──
  await ensureOnFoot(page);
  const shop = async (key, promptRe, fn, name) => {
    await page.evaluate((k) => { const g = window.game, p = g.poiSpot(k); g.me.x = p.x; g.me.z = p.z; g.me.y = g.world.groundH(p.x, p.z); }, key);
    await tick(page, 10);
    s = await state(page);
    if (!promptRe.test(s.prompt)) return rec('shop/' + name, false, 'prompt="' + s.prompt + '"');
    await page.keyboard.press('e'); await tick(page, 6);
    await fn();
  };
  const m0 = (await state(page)).money;
  await shop('guns', /فروشگاه/, async () => {
    s = await state(page);
    if (s.mode !== 'shop') return rec('shop/guns', false, 'mode=' + s.mode);
    await clickBtn(page, /کلت،/); await tick(page, 3);
    s = await state(page);
    rec('shop/guns', s.money < m0 && s.ammoP >= 60, 'money ' + m0 + '→' + s.money + ' pistol=' + s.ammoP);
    await shot(page, 'shop');
    await clickBtn(page, 'خروج از فروشگاه');
  }, 'guns');
  await shop('hospital', /درمان/, async () => {
    s = await state(page);
    rec('shop/hospital', s.hp >= 99, 'hp=' + s.hp);
  }, 'hospital');
  await shop('snack', /فلافل/, async () => {
    s = await state(page);
    rec('shop/snack', s.hp > 30, 'hp=' + s.hp);
  }, 'snack');
  await shop('home', /ذخیره/, async () => {
    s = await state(page);
    rec('shop/home-save', /ذخیره شد/.test(s.toast), 'toast=' + s.toast);
  }, 'home');

  // ── map + waypoint + GPS ──
  await page.keyboard.press('m'); await tick(page, 4);
  s = await state(page);
  rec('map/open', s.mode === 'map', 'mode=' + s.mode);
  if (s.mode === 'map') {
    await shot(page, 'map');
    const bb = await page.locator('canvas[aria-label*="نقشهٔ شهر"]').boundingBox();
    await page.mouse.click(bb.x + bb.width / 2, Math.min(bb.y + bb.height / 2, 560), { force: true });
    await tick(page, 3);
    const wp = await page.evaluate(() => !!window.game.waypoint());
    rec('map/waypoint', wp, 'waypoint=' + wp);
    await page.keyboard.press('m'); await tick(page, 4);
    await page.waitForTimeout(1800);
    const gps = await page.evaluate(() => window.game.gps.length);
    rec('map/gps', gps > 0, 'gps nodes=' + gps);
  }

  // ── weather ──
  await page.evaluate(() => { window.game.setGfx({ weather: 'storm' }); window.game.hour = 20.5; });
  await tick(page, 320);
  s = await state(page);
  const wv = await page.evaluate(() => { const g = window.game; return { kind: g.weather.kind, rain: +g.weather.rain.toFixed(2), wet: +g.weather.wet.toFixed(2) }; });
  rec('weather/storm', wv.kind === 'storm' && wv.rain > 0.3 && wv.wet > 0.1, JSON.stringify(wv));
  await shot(page, 'storm');
  await page.evaluate(() => { window.game.setGfx({ weather: 'snow' }); window.game.hour = 10; });
  await tick(page, 560);
  const snow = await page.evaluate(() => +window.game.weather.snowCover.toFixed(2));
  rec('weather/snow', snow > 0.25, 'snowCover=' + snow);
  await shot(page, 'snow');
  await page.evaluate(() => window.game.setGfx({ weather: 'clear' }));
  await tick(page, 20);

  // ── boat ──
  await ensureOnFoot(page);
  await page.evaluate(() => { const g = window.game; g.me.x = -104; g.me.z = 300; g.me.y = g.world.groundH(g.me.x, g.me.z); });
  await tick(page, 60); // allow pier-side moj spawn
  s = await state(page);
  const moj = await page.evaluate(() => { const g = window.game; const b = g.cars.find((c) => c.kind === 'moj'); return b ? { d: +Math.hypot(b.x - g.me.x, b.z - g.me.z).toFixed(1) } : null; });
  rec('boat/spawn', !!moj, moj ? 'moj ' + moj.d + 'm away' : 'no moj');
  if (moj && moj.d < 5) {
    await page.keyboard.press('e'); await tick(page, 8);
    await settle(page);
    s = await state(page);
    rec('boat/enter', s.inCar && s.carKind === 'moj', 'inCar=' + s.inCar);
    const sail = await page.evaluate(() => {
      const g = window.game, v = g.me.car; const x0 = v.x;
      g.keys.add('KeyW'); for (let i = 0; i < 300; i++) g.tick(1 / 60); g.keys.delete('KeyW');
      return { moved: +(v.x - x0).toFixed(0), y: +v.y.toFixed(2), spd: +v.speed.toFixed(1), inSea: g.world.groundH(v.x, v.z) < -1 };
    });
    rec('boat/sails', sail.moved > 25 && sail.inSea, 'moved ' + sail.moved + 'm, y=' + sail.y + ', spd=' + sail.spd);
    await shot(page, 'boat');
    await page.keyboard.press('e'); await tick(page, 8);
    s = await state(page);
    rec('boat/exit', !s.inCar, 'y=' + s.y);
  }

  // ── bridge + ramp ──
  s = await ensureCar(page, null);
  if (s.inCar) {
    await page.evaluate(() => { const g = window.game, v = g.me.car; v.x = -128; v.z = 252; v.h = 0; v.vx = v.vz = 0; v.y = g.world.groundH(v.x, v.z); });
    let maxY = 0, deck = false;
    for (let i = 0; i < 7; i++) {
      const r = await page.evaluate(() => { const g = window.game; g.keys.add('KeyW'); for (let j = 0; j < 90; j++) g.tick(1 / 60); const v = g.me.car; return { z: +v.z.toFixed(0), y: +v.y.toFixed(1) }; });
      if (r.y > maxY) maxY = r.y;
      if (r.z > 265 && r.z < 425 && r.y > 2) deck = true;
      if (r.z > 428) break;
    }
    await page.evaluate(() => window.game.keys.delete('KeyW'));
    rec('bridge/deck', deck && maxY > 5, 'maxY=' + maxY);
    await shot(page, 'bridge');
    const ramp = await page.evaluate(() => {
      const g = window.game, v = g.me.car;
      v.x = -38; v.z = -396.5; v.h = -Math.PI / 2; v.vx = -7; v.vz = 0; v.y = g.world.groundH(v.x, v.z);
      let air = false, maxAirT = 0;
      g.keys.add('KeyW');
      for (let i = 0; i < 200; i++) { g.tick(1 / 60); if (v.air) { air = true; maxAirT = Math.max(maxAirT, v.airT); } }
      g.keys.delete('KeyW');
      return { air, maxAirT: +maxAirT.toFixed(2) };
    });
    rec('ramp/jump', ramp.air, 'air=' + ramp.air + ' maxAirT=' + ramp.maxAirT + 's');
    await ensureOnFoot(page);
  } else rec('bridge/deck', false, 'no car');

  // ── graphics switching live ──
  const gfx = await page.evaluate(() => {
    const g = window.game; const out = {};
    g.setGfx({ q: 0 }); out.q0 = { composer: !!g.post.composer };
    g.setGfx({ q: 3 }); out.q3 = { composer: !!g.post.composer, shadows: g.r.shadowMap.enabled };
    g.setGfx({ q: 2, bloom: false, refl: false, shadows: true }); out.q2nb = { composer: !!g.post.composer };
    return out;
  });
  rec('gfx/switch-live', gfx.q0.composer === false && gfx.q3.composer === true, JSON.stringify(gfx));
  await tick(page, 60); await shot(page, 'final-look');

  // ── crowd shot + audits ──
  await page.evaluate(() => { const g = window.game; g.me.x = -60; g.me.z = 10; g.me.y = 0.15; g.hour = 9.3; });
  await tick(page, 260);
  await shot(page, 'crowd');
  const audit = await page.evaluate(() => {
    const g = window.game, W = g.world, out = { ped: [], car: [], over: [] };
    for (const p of g.peds) {
      if (!isFinite(p.x) || !isFinite(p.z)) out.ped.push(p.role + '#' + p.id + ':NaN');
      else if (!p.car && !p.swim && !p.air && !p.dead) { const gh = W.groundH(p.x, p.z); if (Math.abs(p.y - Math.max(-1.45, gh)) > 2.2) out.ped.push(p.role + '#' + p.id + ':y' + (p.y - gh).toFixed(1)); }
    }
    for (const v of g.cars) {
      if (!isFinite(v.x) || !isFinite(v.z)) out.car.push(v.kind + '#' + v.id + ':NaN');
      else if (!v.spec.boat && !v.dead && v.y < W.groundH(v.x, v.z) - 2.5) out.car.push(v.kind + '#' + v.id + ':under');
      else if (v.mode === 'traffic' && !v.dead) { v.__s = (v.__s || 0) + 1; if (v.__s === 260 && Math.abs(v.vf) < 0.4) out.car.push(v.kind + '#' + v.id + ':stuck'); }
    }
    for (let i = 0; i < g.cars.length; i++) for (let j = i + 1; j < g.cars.length; j++) { const a = g.cars[i], b = g.cars[j], d = Math.hypot(a.x - b.x, a.z - b.z); if (!a.dead && !b.dead && d < (a.spec.L + b.spec.L) * 0.28) out.over.push(a.kind + '/' + b.kind); }
    return { ped: out.ped.slice(0, 6), car: out.car.slice(0, 6), over: out.over.slice(0, 5), np: g.peds.length, nc: g.cars.length, draws: g.r.info.render.calls, tris: g.r.info.render.triangles };
  });
  rec('audit/peds', audit.ped.length === 0, audit.ped.join('|') || 'clean ' + audit.np + ' peds');
  rec('audit/cars', audit.car.length === 0, audit.car.join('|') || 'clean ' + audit.nc + ' cars');
  rec('audit/overlaps', audit.over.length <= 2, audit.over.join('|') || 'none');
  rec('render/draw-calls', audit.draws > 0 && audit.draws < 300, audit.draws + ' draw calls, ' + (audit.tris / 1000).toFixed(0) + 'k tris');

  // ── persistence across reload ──
  const preLevel = (await state(page)).level;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('!!window.game', null, { timeout: 90000, polling: 250 });
  const saved = await page.evaluate(() => { const r = localStorage.getItem('nimrooz-save-v1'); return r ? JSON.parse(r) : null; });
  rec('persist/saved', !!saved && saved.level === preLevel, 'saved level=' + (saved && saved.level) + ' (was ' + preLevel + ')');
  const cont = await page.getByRole('button', { name: /ادامه از مرحله/ }).count();
  rec('persist/continue-btn', cont > 0, 'continue button=' + cont);
  await shot(page, 'menu-with-save');

  await page.close();

  // ── B3 isolated re-test ──
  try {
    const c2 = await browser.newContext({ viewport: { width: 800, height: 500 } });
    await c2.addInitScript(() => {
      if (!sessionStorage.getItem('__w')) { try { localStorage.clear(); } catch (e) {} sessionStorage.setItem('__w', '1'); }
      try { localStorage.setItem('nimrooz-save-v1', JSON.stringify({ money: 500, score: 0, high: 0, level: 1, pearls: [], outfit: 0, ammo: { fist: 0, pistol: 0, smg: 0, shotgun: 0 }, armor: 0 })); } catch (e) {}
      sessionStorage.setItem('__w', '2');
    });
    const p2 = await c2.newPage();
    const errs2 = [];
    p2.on('pageerror', (e) => errs2.push(String(e).slice(0, 160)));
    await p2.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
    await p2.waitForFunction('!!window.game', null, { timeout: 90000, polling: 250 }).catch(() => {});
    const booted = await p2.evaluate(() => !!window.game);
    rec('b3/boot-with-zero-ammo', booted, 'errors=' + errs2.length);
    if (booted) {
      const res = await Promise.race([
        p2.evaluate(() => { window.game.play(false); for (let i = 0; i < 5; i++) window.game.tick(1 / 60); window.game.cycleWeapon(); return 'returned'; }).catch((e) => 'err: ' + e.message.slice(0, 80)),
        new Promise((r) => setTimeout(() => r('HUNG'), 5000)),
      ]);
      rec('bug-B3/cycle-weapon', res === 'returned' ? 'returns-fine' : res === 'HUNG', 'outcome=' + res);
    }
    await c2.close();
  } catch (e) { rec('bug-B3/flow', false, e.message.slice(0, 120)); }

  // ── B6 corrupt save boot ──
  try {
    const c3 = await browser.newContext({ viewport: { width: 800, height: 500 } });
    await c3.addInitScript(() => {
      if (!sessionStorage.getItem('__w')) { try { localStorage.clear(); } catch (e) {} sessionStorage.setItem('__w', '1'); }
      try { localStorage.setItem('nimrooz-save-v1', JSON.stringify({ money: '9999abc', level: 'x', hp: -50, ammo: { fist: 'a' }, pearls: 'not-array' })); } catch (e) {}
      sessionStorage.setItem('__w', '2');
    });
    const p3 = await c3.newPage();
    const errs3 = [];
    p3.on('pageerror', (e) => errs3.push(String(e).slice(0, 160)));
    await p3.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded' });
    await p3.waitForFunction('!!window.game', null, { timeout: 90000, polling: 250 }).catch(() => {});
    const st3 = await p3.evaluate(() => { const g = window.game; return g ? { money: g.save.money, level: g.save.level, pearls: Array.isArray(g.save.pearls) ? 'arr' : typeof g.save.pearls, ammoFist: g.save.ammo.fist } : 'NO-GAME'; });
    rec('bug-B6/corrupt-save', st3 !== 'NO-GAME', JSON.stringify(st3) + ' pageErrors=' + errs3.length + (errs3.length ? ' | ' + errs3[0] : ''));
    if (st3 !== 'NO-GAME') {
      const play = await Promise.race([
        p3.evaluate(() => { window.game.play(true); for (let i = 0; i < 10; i++) window.game.tick(1 / 60); return 'ok'; }).catch((e) => 'err: ' + e.message.slice(0, 80)),
        new Promise((r) => setTimeout(() => r('HUNG'), 5000)),
      ]);
      rec('bug-B6/play-after-corrupt', play === 'ok', play);
    }
    await c3.close();
  } catch (e) { rec('bug-B6/flow', false, e.message.slice(0, 120)); }

  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'results2.json'), JSON.stringify({ results, console: consoleMsgs }, null, 2));
  const pass = results.filter((r) => r.ok).length;
  log('\n==== V2 SUMMARY: ' + pass + '/' + results.length + ' passed, ' + shotN + ' shots ====');
  for (const r of results) if (!r.ok) log('FAIL: ' + r.id + ' — ' + r.detail);
  const groups = {};
  for (const m of consoleMsgs) { const k = m.slice(0, 80); groups[k] = (groups[k] || 0) + 1; }
  log('CONSOLE:'); for (const k in groups) log('  x' + groups[k] + '  ' + k);
}

main().catch((e) => { console.error('CRASH:', e); process.exit(1); });
