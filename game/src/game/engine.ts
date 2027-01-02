import * as THREE from 'three';
import { buildCar } from './cars/build';
import { CARS } from './cars/catalog';
import { Showroom, type GarageState } from './cars/showroom';
import { Sound } from './audio';
import { RADIO_STATIONS } from './assets';
import { buildHeli, Marker, Particles } from './fx';
import { G } from './materials';
import { ACTS, STORY, contract, type Line, type Mission, type Step } from './missions';
import { civLook, Crowd, giverLook, LOOKS, OUTFITS, Ped, type WeaponId } from './people';
import { GFX_DEFAULT, Post, type Gfx } from './post';
import { Sky } from './sky';
import { glowTexture } from './textures';
import { angDiff, clamp, damp, dist2, fa, faNum, pick, rand, type P2 } from './util';
import { Fleet, stepVehicle, steerTo, Vehicle, type Kind } from './vehicles';
import { Weather, WEATHER_NAME, seasonOfDoy, type WeatherKind, type WeatherMode } from './weather';
import { pois, SEA, World, flatCity } from './world';

export type Mode = 'menu' | 'play' | 'paused' | 'map' | 'shop' | 'down' | 'result' | 'brief' | 'garage' | 'cutscene' | 'guide';
export interface Ctl { steer: 'stick' | 'buttons'; footSeen: boolean; carSeen: boolean }
export interface CutHud { who: string; text: string; i: number; n: number; t: number; dur: number; title: string; giver: string; chapter: string; fade: number; total: number }
export interface Pop { id: number; text: string; pts: number }
export interface Brief { title: string; giver: string; brief: string; pay: number; act: string; chapter: string; idx: number }
export interface Hud {
  mode: Mode; hp: number; armor: number; money: number; score: number; high: number; combo: number; comboT: number;
  stars: number; hidden: boolean; clock: string; weapon: WeaponId; ammo: number; inCar: boolean; boat: boolean; speed: number; carName: string; carHp: number;
  district: string; objective: string; timer: number; line: Line | null; pops: Pop[]; prompt: string; canEnter: boolean; level: number; missionTitle: string; inMission: boolean;
  down: 'wasted' | 'busted' | null; result: { ok: boolean; title: string; sub: string; pay: number; canRetry: boolean } | null; shop: 'guns' | 'tailor' | null; station: string; stationT: number; pearls: number; pearlMax: number;
  hurt: number; toast: string; taxi: boolean; progress: number; swimming: boolean; muted: boolean; outfit: number; armed: Record<WeaponId, number>;
  weather: WeatherKind; weatherName: string; weatherMode: WeatherMode; season: number; seasonName: string; day: number; wet: number; snow: number; flash: number; fps: number; gfx: Gfx;
  cut: CutHud | null; guide: 'foot' | 'car' | null; ctl: Ctl; objBanner: string; mobile: boolean;
  night: number; garage: GarageState | null; cockpit: boolean; canCockpit: boolean; brief: Brief | null; card: { act: string; chapter: string; title: string; t: number } | null;
}
interface Save { money: number; score: number; high: number; level: number; pearls: number[]; outfit: number; ammo: Record<WeaponId, number>; armor: number }
const KEY = 'nimrooz-save-v1', GKEY = 'nimrooz-gfx-v1';
const fresh = (high = 0): Save => ({ money: 200, score: 0, high, level: 1, pearls: [], outfit: 0, ammo: { fist: 1, pistol: 36, smg: 0, shotgun: 0 }, armor: 0 });
export const WEAPONS: Record<WeaponId, { name: string; dmg: number; range: number; rate: number }> = {
  fist: { name: 'مشت', dmg: 20, range: 1.9, rate: 0.42 }, pistol: { name: 'کلت', dmg: 28, range: 45, rate: 0.32 }, smg: { name: 'مسلسل', dmg: 15, range: 42, rate: 0.09 }, shotgun: { name: 'ساچمه‌زن', dmg: 95, range: 17, rate: 0.85 },
};
export const SEASON_NAMES = ['بهار', 'تابستان', 'پاییز', 'زمستان'];
const ORDER: WeaponId[] = ['fist', 'pistol', 'smg', 'shotgun'];
const STAR = [20, 70, 150, 270, 430];
const TRAFFIC: Kind[] = ['pride', 'pride', 'pride', 'p206', 'p206', 'p206', 'pars', 'pars', 'pars', 'samand', 'samand', 'taxi', 'taxi', 'dena', 'dena', 'saina', 'saina', 'tiba', 'tiba', 'quik', 'l90', 'l90', 'shahin', 'paykan', 'zamyad', 'zamyad', 'khavar', 'cg125', 'cg125', 'cg125', 'gt', 'cyber'];
const PARKED: Kind[] = ['pride', 'pride', 'p206', 'p206', 'pars', 'samand', 'dena', 'saina', 'tiba', 'quik', 'l90', 'shahin', 'paykan', 'zamyad', 'cg125', 'cg125', 'taxi', 'gt', 'cyber', 'ev'];
const Q_DEF: [boolean, boolean, boolean][] = [[false, false, false], [true, false, true], [true, true, true], [true, true, true]];
interface Pickup { x: number; y: number; z: number; kind: 'cash' | 'pearl' | 'ammo'; v: number; life: number; idx: number }

export class Game {
  hud: Hud; private subs = new Set<() => void>();
  input = { mx: 0, my: 0, run: false, fire: false, jump: false, gas: 0, hand: false, steer: 0 };
  keys = new Set<string>(); touch = false; mini: HTMLCanvasElement | null = null;
  save: Save; gfx: Gfx;
  world: World; sound = new Sound(); sky: Sky; weather: Weather;
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(62, 1, 0.3, 760);
  private fx = new Particles(); private crowd = new Crowd(); private fleet: Fleet; private heli = buildHeli(); private post: Post;
  private mk: Marker; private storyMk: Marker; private shopMks: { m: Marker; key: string; hex: number }[] = []; private reticle: THREE.Mesh;
  private boxes: THREE.InstancedMesh; private balls: THREE.InstancedMesh; private raf = 0; private last = 0; private t = 0; private uiT = 0; private miniT = 0;
  me: Ped; peds: Ped[] = []; cars: Vehicle[] = []; private picks: Pickup[] = [];
  yaw = Math.PI; pitch = 0.22; private lookT = 0; private camD = 5; private shake = 0; private cx = 0; private cy = 3; private cz = 0; private zoom = 1;
  private hour = 9.2; private dayCount = 0; private doy = 300; season = 2; mode: Mode = 'menu';
  private armor = 0; private weapon: WeaponId = 'pistol'; private cool = 0; private target: Ped | Vehicle | null = null; private tgtT = 0;
  heat = 0; private stars = 0; private hiddenT = 0; private seen = false; private bust = 0; private copT = 0; private spawnT = 0; private downT = 0; private regen = 0;
  private combo = 1; private comboT = 0; private drift = 0; private pops: Pop[] = []; private popId = 1; private lines: Line[] = []; private lineT = 0; private toast = ''; private toastT = 0; private hurt = 0; private stationT = 0; private lastDistrict = ''; private distT = 0;
  mission: Mission | null = null; private lastMission: Mission | null = null; private si = 0; private timer = -1; private mcar: Vehicle | null = null; private foes: Ped[] = []; private fcars: Vehicle[] = []; private items: P2[] = []; private side = false; private streak = 0; private fare: Ped | null = null; private surv = 0; private stepTotal = 0;
  private wayp: P2 | null = null; private gps: P2[] = []; private gpsT = 0; private promptAct: (() => void) | null = null; private prompt = ''; private flagT = 0; private pending: Mission | null = null;
  private autoScale = 1; private fps = 60; private fpsT = 0; private far = 300; private w = 1; private h = 1; private down: 'wasted' | 'busted' | null = null; private result: Hud['result'] = null; private shop: Hud['shop'] = null; private disposed = false;
  private brief: (Brief & { m: Mission }) | null = null; private card: Hud['card'] = null; private wasWet = false; private wasSnow = false; private wKind: WeatherKind = 'clear'; private dprNow = 1;
  private room: Showroom | null = null; private garageFrom: Mode = 'menu'; cockpit = false; private lookOff = 0; private lookUp = -0.06;
  /** real night lights: the player's headlights, a street-lamp aura and the LV strip neons */
  private headlight = new THREE.SpotLight(0xffeecb, 0, 58, 0.6, 0.5, 1.3); private aura = new THREE.PointLight(0xffd9a0, 0, 36, 1.8);
  private neons: THREE.PointLight[] = [];
  private onKey: (e: KeyboardEvent) => void; private offKey: (e: KeyboardEvent) => void; private onVis: () => void; private onResize: () => void; private onLeave: () => void;

  constructor(private canvas: HTMLCanvasElement) {
    let s: Save | null = null;
    try { s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* private mode */ }
    this.save = { ...fresh(), ...(s ?? {}) }; this.armor = this.save.armor;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.gfx = this.loadGfx();
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1;
    this.r.shadowMap.type = THREE.PCFShadowMap; this.r.shadowMap.autoUpdate = false;
    this.world = new World(); this.far = [210, 280, 430, 580][this.gfx.q];
    this.sky = new Sky(this.r, this.far); this.scene.fog = this.sky.fog; this.scene.environmentIntensity = 0.6;
    this.weather = new Weather(this.scene, Math.max(1, this.gfx.q));
    this.weather.thunder = () => { this.sound.thunder(); this.shake = Math.max(this.shake, 0.22); };
    this.crowd = new Crowd(); this.fleet = new Fleet(glowTexture(), this.gfx.q); this.post = new Post(this.r, this.scene, this.cam);
    this.headlight.visible = false; this.headlight.target.position.set(0, 0, -1); this.scene.add(this.headlight, this.headlight.target);
    this.aura.visible = false; this.scene.add(this.aura);
    for (const [i, c2] of [0xffd27a, 0xff5aa8, 0x7ad8ff, 0xffd27a, 0x7ad8ff].entries()) { const l = new THREE.PointLight(c2, 0, 62, 1.7); l.position.set(480 + i * 64, 7.5, -451); l.visible = false; this.scene.add(l); this.neons.push(l); }
    this.sound.setTracks(RADIO_STATIONS.map((x) => x.url), RADIO_STATIONS.map((x) => x.name));
    this.mk = new Marker(0xffc93c); this.storyMk = new Marker(0xffc93c);
    this.scene.add(this.world.group, this.sky.group, this.crowd.group, this.fleet.group, this.fx.points, this.fx.lines, this.fx.skids, this.heli, this.mk.group, this.storyMk.group);
    for (const [key, hex] of [['guns', 0xe2552e], ['hospital', 0x37d0c0], ['snack', 0x7bd05a], ['tailor', 0xe85aa0], ['spray1', 0x4aa8ff], ['spray2', 0x4aa8ff], ['home', 0xf3e9d6]] as [string, number][]) { const m = new Marker(hex); this.scene.add(m.group); this.shopMks.push({ m, key, hex }); }
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 4), new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, depthTest: false, side: THREE.DoubleSide })); this.reticle.renderOrder = 9; this.reticle.visible = false; this.scene.add(this.reticle);
    const im = (g: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ emissive: 0x333333 }), n); m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); this.scene.add(m); return m; };
    this.boxes = im(new THREE.BoxGeometry(1, 1, 1), 60); this.balls = im(new THREE.SphereGeometry(0.28, 10, 8), 40);
    this.me = new Ped('player', { ...LOOKS.nava, shirt: OUTFITS[this.save.outfit] });
    this.placePlayer(pois.home.x - 4, pois.home.z + 7); this.peds.push(this.me);
    this.resetPearls();
    this.hud = this.snap();
    this.onKey = (e) => this.keydown(e); this.offKey = (e) => { this.keys.delete(e.code); };
    this.onVis = () => { this.keys.clear(); if (document.hidden && this.mode === 'play') this.setMode('paused'); };
    this.onResize = () => this.resize();
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.offKey); document.addEventListener('visibilitychange', this.onVis); addEventListener('blur', this.onVis); addEventListener('resize', this.onResize);
    // leaving the page must never leave sound behind
    this.onLeave = () => { this.sound.shutdown(); };
    addEventListener('pagehide', this.onLeave); addEventListener('beforeunload', this.onLeave);
    this.applyGfx(); this.weather.force(this.gfx.weather === 'auto' ? null : this.gfx.weather as WeatherKind);
    this.last = performance.now();
    for (let i = 0; i < 12; i++) { this.spawnTraffic(true); this.spawnCiv(true); }
    this.raf = requestAnimationFrame(this.loop);
  }
  private loadGfx(): Gfx {
    const g: Gfx = { ...GFX_DEFAULT, q: this.touch ? 1 : 2, refl: !this.touch, ...(Q_DEF[this.touch ? 1 : 2][1] ? {} : {}) };
    const f = Q_DEF[g.q]; g.bloom = f[0]; g.refl = f[1] && (!this.touch || g.q >= 2); g.shadows = f[2];
    try { const s = JSON.parse(localStorage.getItem(GKEY) ?? 'null'); if (s) Object.assign(g, s); } catch { /* ignore */ }
    g.q = clamp(g.q, 0, 3); g.scale = clamp(g.scale, 0.55, 1.25); return g;
  }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf); this.sound.dispose();
    removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.offKey); document.removeEventListener('visibilitychange', this.onVis); removeEventListener('blur', this.onVis); removeEventListener('resize', this.onResize);
    removeEventListener('pagehide', this.onLeave); removeEventListener('beforeunload', this.onLeave);
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); this.room?.dispose(); this.sky.dispose(); this.post.dispose(); this.r.dispose();
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  getHud = () => this.hud;
  private emit() { this.hud = this.snap(); this.subs.forEach((f) => f()); }

  // ───────── graphics & weather settings ─────────
  setGfx(p: Partial<Gfx>) {
    const qChanged = p.q !== undefined && p.q !== this.gfx.q;
    this.gfx = { ...this.gfx, ...p };
    if (qChanged) { const f = Q_DEF[this.gfx.q]; this.gfx.bloom = f[0]; this.gfx.refl = f[1]; this.gfx.shadows = f[2]; }
    if (p.weather !== undefined) this.weather.force(p.weather === 'auto' ? null : p.weather as WeatherKind);
    if (p.scale !== undefined) this.autoScale = 1;
    try { localStorage.setItem(GKEY, JSON.stringify(this.gfx)); } catch { /* ignore */ }
    this.applyGfx(); this.emit();
  }
  toggleMute() { this.sound.mute(!this.sound.muted); this.emit(); }
  private applyGfx() {
    const g = this.gfx, q = g.q;
    this.far = (this.touch ? [190, 250, 360, 460] : [210, 280, 430, 580])[q];
    const sh = g.shadows && q >= 1; this.r.shadowMap.enabled = sh; this.sky.sun.castShadow = sh;
    // shadow quality follows the chosen tier exactly; changing size needs a map reset
    const ext = this.touch ? [36, 48, 58, 66][q] : [42, 58, 70, 82][q];
    const sm = this.touch ? (q >= 2 ? 1536 : 1024) : [1024, 2048, 2048, 4096][q]; this.post.mobile = this.touch;
    const sunSh = this.sky.sun.shadow;
    if (sunSh.mapSize.x !== sm) { sunSh.mapSize.set(sm, sm); sunSh.map?.dispose(); sunSh.map = null; }
    sunSh.camera.left = sunSh.camera.bottom = -ext; sunSh.camera.right = sunSh.camera.top = ext; sunSh.camera.updateProjectionMatrix();
    sunSh.radius = q >= 2 ? 3.4 : 2.4;
    this.sky.setFar(this.far);
    this.fleet.mobile = this.touch; this.fleet.setQuality(q); this.fleet.setShadows(sh); this.fleet.setReflections(g.bloom && q >= 2);
    this.crowd.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = sh; });
    this.scene.environmentIntensity = 0.8 + this.sky.night * 0.4;
    this.world.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = sh; });
    this.boxes.castShadow = false; this.fx.points.visible = q >= 1;
    this.post.configure(g, this.sky.night); this.resize();
  }
  private resize() {
    const p = this.canvas.parentElement; if (!p) return;
    this.w = p.clientWidth || innerWidth; this.h = p.clientHeight || innerHeight;
    const cap = (this.touch ? [0.9, 1.15, 1.35, 1.6] : [1, 1.3, 1.7, 2])[this.gfx.q], dpr = Math.max(0.55, Math.min(devicePixelRatio || 1, cap) * this.gfx.scale * this.autoScale);
    this.dprNow = dpr; this.r.setPixelRatio(dpr); this.r.setSize(this.w, this.h, false);
    this.cam.aspect = this.w / this.h; this.cam.fov = this.w < this.h ? 76 : 60; this.cam.updateProjectionMatrix();
    this.fx.scale(this.h * dpr); this.post.setSize(this.w, this.h, dpr);
  }

  // ───────── flow ─────────
  play(newGame: boolean) {
    this.sound.start();
    if (newGame) { this.save = fresh(this.save.high); this.armor = 0; this.weapon = 'pistol'; this.dayCount = 0; this.resetPearls(); }
    this.me.look = { ...LOOKS.nava, shirt: OUTFITS[this.save.outfit] };
    this.cleanMission(); this.clearCops(); this.placePlayer(pois.home.x - 4, pois.home.z + 7); this.me.h = Math.PI; this.yaw = Math.PI + 0.25; this.pitch = 0.2; this.hour = 9.2;
    this.result = null; this.down = null; this.brief = null; this.card = null;
    this.cars = this.cars.filter((c) => dist2(c, this.me) > 12);
    this.setMode('play'); this.persist();
    this.say([['نوا', 'بوی نمک و گازوئیل. هیچ‌چیز عوض نشده.'], ['راهنما', 'ننه‌گلاب جلوی چای‌خانه منتظر است؛ دایرهٔ زرد را دنبال کن و با او صحبت کن.']]);
    if (!this.ctl.footSeen) this.openGuide('foot');
  }
  setMode(m: Mode) {
    if (this.mode === 'menu' && m === 'paused') return;
    this.mode = m; this.input.fire = false; this.keys.clear();
    this.input.mx = this.input.my = this.input.gas = this.input.steer = 0; this.input.hand = this.input.jump = this.input.run = false;
    if (m !== 'play') { this.shop = m === 'shop' ? this.shop : null; this.input.fire = false; }
    if (document.pointerLockElement && (this.touch || (m !== 'play' && m !== 'cutscene'))) document.exitPointerLock();
    this.sound.pause(m === 'paused'); this.emit();
  }
  toMenu() { this.persist(); this.cleanMission(); this.clearCops(); this.lines = []; this.result = null; this.down = null; this.brief = null; this.card = null; this.setMode('menu'); }
  setWaypoint(p: P2 | null) { this.wayp = p; this.gpsT = 0; }
  waypoint() { return this.wayp; }
  private persist() { this.save.high = Math.max(this.save.high, this.save.score); this.save.armor = this.armor; try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* ignore */ } }
  private resetPearls() {
    this.picks = this.picks.filter((p) => p.kind !== 'pearl');
    this.world.pearls.forEach((p, idx) => { if (!this.save.pearls.includes(idx)) this.picks.push({ x: p.x, z: p.z, y: this.world.groundH(p.x, p.z), kind: 'pearl', v: 250, life: 1e9, idx }); });
  }
  private placePlayer(x: number, z: number) {
    const p = this.me; if (p.car) { p.car.driver = null; p.car.player = false; p.car = null; }
    p.x = x; p.z = z; this.world.resolve(p, 0.4); p.y = this.world.groundH(x, z); p.hp = 100; p.dead = false; p.stun = 0; p.fall = 0; p.kx = p.kz = p.vy = p.speed = 0; p.swim = p.air = false;
    this.cx = x; this.cy = 3; this.cz = z - 5;
  }

  // ───────── controls guide ─────────
  ctl: Ctl = (() => { try { return { steer: 'stick', footSeen: false, carSeen: false, ...JSON.parse(localStorage.getItem('nimrooz-ctl') ?? '{}') } as Ctl; } catch { return { steer: 'stick', footSeen: false, carSeen: false } as Ctl; } })();
  private guide: 'foot' | 'car' | null = null;
  setCtl(p: Partial<Ctl>) { this.ctl = { ...this.ctl, ...p }; try { localStorage.setItem('nimrooz-ctl', JSON.stringify(this.ctl)); } catch { /* ignore */ } this.emit(); }
  openGuide(k: 'foot' | 'car') { this.guide = k; this.setMode('guide'); }
  closeGuide() { const k = this.guide; this.guide = null; if (k === 'foot') this.setCtl({ footSeen: true }); if (k === 'car') this.setCtl({ carSeen: true }); this.setMode('play'); }

  // ───────── cutscenes ─────────
  private cut: { m: Mission; lines: Line[]; from: number; i: number; t: number; giver: Ped; fade: number; total: number; out: number } | null = null;
  private giverPed: Ped | null = null; private objBannerT = 0;
  private lineDur(l: Line) { return clamp(2.2 + l[1].length * 0.085, 3.6, 11); }
  private updateGiver() {
    const want = !this.mission && this.mode !== 'menu' ? this.nextMission() : null, spot = want ? this.storySpot() : null;
    const g = this.giverPed;
    if (!want || !spot || dist2(spot, this.me) > 170) { if (g && this.mode !== 'cutscene') { g.gone = true; this.giverPed = null; } return; }
    if (g && g.giverOf === want.giver && !g.gone) return;
    if (g) g.gone = true;
    const p = new Ped('friend', giverLook(want.giver)); p.giverOf = want.giver; p.x = spot.x; p.z = spot.z; p.y = this.world.groundH(spot.x, spot.z); p.h = 0; p.hp = p.maxHp = 9999;
    this.peds.push(p); this.giverPed = p;
  }
  startCutscene(m: Mission) {
    const g = this.giverPed; if (!g) { this.startMission(m); return; }
    if (this.stars) { this.toastMsg('اول پلیس را گم کن'); return; }
    const lines: Line[] = []; let from = 0;
    while (m.steps[from]?.t === 'say') { lines.push(...(m.steps[from] as { lines: Line[] }).lines); from++; }
    if (!lines.length) lines.push([m.giver, m.brief]);
    const me = this.me; if (me.car) this.exitCar(true);
    g.h = Math.atan2(me.x - g.x, me.z - g.z); if (!Number.isFinite(g.h)) g.h = 0;
    me.x = g.x + Math.sin(g.h) * 1.55; me.z = g.z + Math.cos(g.h) * 1.55; this.world.resolve(me, 0.3); me.y = this.world.groundH(me.x, me.z); me.h = Math.atan2(g.x - me.x, g.z - me.z); me.speed = 0; me.aim = 0;
    g.h = Math.atan2(me.x - g.x, me.z - g.z);
    for (const p of this.peds) if (p.role === 'civ' && dist2(p, g) < 7) p.gone = true;
    this.cut = { m, lines, from, i: 0, t: 0, giver: g, fade: 1, total: lines.length, out: 0 };
    this.lines = []; this.setMode('cutscene');
  }
  nextLine() { const c = this.cut; if (!c || c.out) return; if (c.t < 0.35) return; c.i++; c.t = 0; if (c.i >= c.lines.length) this.skipCut(); this.emit(); }
  skipCut() { const c = this.cut; if (!c || c.out) return; c.out = 0.001; }
  private endCut() {
    const c = this.cut!; this.cut = null; c.giver.talk = 0; this.me.talk = 0;
    this.startMission(c.m, false, c.from); this.objBannerT = 5;
  }
  private tickCut(dt: number) {
    const c = this.cut!; c.fade = Math.max(0, c.fade - dt * 1.6);
    if (c.out) { c.out += dt; if (c.out > 0.55) { this.endCut(); return; } }
    else { c.t += dt; if (c.t > this.lineDur(c.lines[c.i])) { c.i++; c.t = 0; if (c.i >= c.lines.length) { c.i = c.lines.length - 1; c.out = 0.001; } } }
    const l = c.lines[Math.min(c.i, c.lines.length - 1)], speakerIsMe = l[0] === 'نوا';
    (speakerIsMe ? this.me : c.giver).talk = 0.3; (speakerIsMe ? c.giver : this.me).talk = 0;
    c.giver.h = Math.atan2(this.me.x - c.giver.x, this.me.z - c.giver.z); this.me.h = Math.atan2(c.giver.x - this.me.x, c.giver.z - this.me.z);
  }
  private cutCamera(dt: number) {
    const c = this.cut!, cam = this.cam, me = this.me, g = c.giver, i = Math.min(c.i, c.lines.length - 1), l = c.lines[i];
    const sp = l[0] === 'نوا' ? me : g, li = sp === me ? g : me, u = clamp(c.t / this.lineDur(l), 0, 1);
    const head = (p: Ped) => new THREE.Vector3(p.x, p.y + 1.6 * p.look.size, p.z);
    const hs = head(sp), hl = head(li), dir = hs.clone().sub(hl).setY(0).normalize(), side = new THREE.Vector3(dir.z, 0, -dir.x);
    const shot = i === 0 ? 0 : 1 + ((i - 1) % 3);
    const pos = new THREE.Vector3(), look = new THREE.Vector3(); let fov = 42;
    if (shot === 0) { const mid = hs.clone().add(hl).multiplyScalar(0.5); pos.copy(mid).addScaledVector(side, 4.6 - u * 0.8).addScaledVector(dir, -0.6).setY(mid.y + 0.35); look.copy(mid).setY(mid.y - 0.12); fov = 40; }
    else if (shot === 1 || shot === 3) { pos.copy(hl).addScaledVector(dir, -0.95 + u * 0.12).addScaledVector(side, shot === 1 ? 0.62 : -0.62).setY(hl.y + 0.12); look.copy(hs).setY(hs.y - 0.05); fov = 36; }
    else { pos.copy(hs).addScaledVector(dir, -0.95 + u * 0.12).addScaledVector(side, 1.05).setY(hs.y + 0.02); look.copy(hs).setY(hs.y - 0.04); fov = 30; }
    const gy = this.world.groundH(pos.x, pos.z) + 0.4; if (pos.y < gy) pos.y = gy;
    const fr = this.world.trace(look.x, look.y, look.z, pos.x, pos.y, pos.z, 0.25); if (fr < 1) pos.lerpVectors(look, pos, Math.max(0.15, fr * 0.95));
    cam.position.copy(pos); cam.lookAt(look); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.cx = pos.x; this.cy = pos.y; this.cz = pos.z; void dt;
  }

  // ───────── briefing ─────────
  chapterInfo(m: Mission) { const idx = STORY.indexOf(m), act = idx >= 0 ? Math.floor(idx / 3) : -1; return { act: act >= 0 ? ACTS[act] : '', actNo: act + 1, chapter: idx >= 0 ? `فصل ${fa(act + 1)} از ${fa(ACTS.length)}` : '' }; }
  openBriefing(m: Mission) {
    if (this.stars) { this.toastMsg('اول پلیس را گم کن'); return; }
    const c = this.chapterInfo(m); this.brief = { m, title: m.title, giver: m.giver, brief: m.brief, pay: m.pay, act: c.act, chapter: c.chapter || 'سفارش آزاد', idx: STORY.indexOf(m) };
    this.setMode('brief');
  }
  acceptBriefing() { const b = this.brief; this.brief = null; if (b) this.startMission(b.m); else this.setMode('play'); }
  closeBriefing() { this.brief = null; this.setMode('play'); }
  retry() { this.result = null; const m = this.lastMission; this.setMode('play'); if (!m) return; this.placePlayer(m.at.x - 6, m.at.z + 3); this.clearCops(); let f = 0; while (m.steps[f]?.t === 'say') f++; this.startMission(m, false, f); this.objBannerT = 5; }
  closeResult() { this.result = null; this.setMode('play'); }

  // ───────── input ─────────
  look(dx: number, dy: number) {
    if (this.canCockpit() && this.cockpit) { this.lookOff = clamp(this.lookOff - dx, -2.6, 2.6); this.lookUp = clamp(this.lookUp - dy, -0.7, 0.45); this.yaw = this.me.car!.h + this.lookOff; this.lookT = 1.6; return; }
    this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.35, 1.15); this.lookT = 1.6;
  }
  private canCockpit() { const v = this.me.car; return !!v && !v.spec.boat && !v.spec.bike; }
  toggleCockpit() { if (!this.canCockpit()) return; this.cockpit = !this.cockpit; this.lookOff = 0; this.lookUp = -0.06; this.sound.click(); this.emit(); }

  // ───────── showroom ─────────
  openGarage() {
    this.garageFrom = this.mode === 'menu' ? 'menu' : 'paused';
    this.room ??= new Showroom(this.r);
    const v = this.me.car; if (v && v.kind !== 'moj' && this.garageFrom === 'paused') this.room.set({ kind: v.kind, color: v.color });
    this.setMode('garage');
  }
  closeGarage() { this.setMode(this.garageFrom); }
  garageSet(p: Partial<GarageState>) { this.room?.set(p); this.sound.click(); this.emit(); }
  garageDrag(dx: number, dy: number) { this.room?.drag(dx, dy); }
  garageZoom(f: number) { this.room?.dolly(f); }
  garageView(yaw: number, pitch: number) { this.room?.view(yaw, pitch); this.emit(); }
  /** Take the car on show out into the city. */
  driveFromGarage() {
    const g = this.room?.state; if (!g) return;
    if (this.mission) { this.toastMsg('وسط مأموریت نمی‌شود خودرو عوض کرد'); this.setMode('play'); return; }
    if (this.garageFrom === 'menu') this.play(false); else this.setMode('play');
    if (this.me.car) this.exitCar(true);
    const W = this.world, a = W.nearestNode(this.me), b = W.nodes[a.nb[0]], L = dist2(a, b) || 1, dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
    const x = a.x + dx * 24 - dz * 3.5, z = a.z + dz * 24 + dx * 3.5;
    this.cars = this.cars.filter((c) => dist2(c, { x, z }) > 9);
    const v = new Vehicle(g.kind, x, z, Math.atan2(dx, dz), W.groundH(x, z)); v.color = g.color; this.cars.push(v);
    this.me.x = x; this.me.z = z; this.me.y = v.y; this.enterCar(v); this.yaw = v.h; this.pitch = 0.22; this.cx = x; this.cz = z; this.say([['راهنما', `${CARS[g.kind].name} آماده است. ${g.kind === 'cg125' ? 'کلاه ایمنی یادت نرود.' : this.touch ? 'دکمهٔ چشم، نمای داخل کابین است.' : 'V نمای داخل کابین است.'}`]]); this.persist(); this.emit();
  }
  private keydown(e: KeyboardEvent) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && this.mode !== 'menu' && this.mode !== 'result') e.preventDefault();
    if (e.repeat) return;
    if (this.mode === 'garage') { if (e.code === 'Escape') this.closeGarage(); return; }
    if (this.mode !== 'cutscene' && this.mode !== 'guide' && (e.code === 'Escape' || e.code === 'KeyP')) { if (this.mode === 'play') this.setMode('paused'); else if (['paused', 'map', 'shop', 'brief'].includes(this.mode)) { if (this.mode === 'brief') this.closeBriefing(); else this.setMode('play'); } return; }
    if (e.code === 'KeyM') { if (this.mode === 'play') this.setMode('map'); else if (this.mode === 'map') this.setMode('play'); return; }
    if (this.mode === 'brief' && (e.code === 'KeyE' || e.code === 'Enter')) { this.acceptBriefing(); return; }
    if (this.mode === 'cutscene') { e.preventDefault(); if (e.code === 'Escape' || e.code === 'Backspace') this.skipCut(); else if (['Space', 'Enter', 'KeyE', 'NumpadEnter'].includes(e.code)) this.nextLine(); return; }
    if (this.mode === 'guide') { if (['Escape', 'Enter', 'Space', 'KeyE'].includes(e.code)) this.closeGuide(); return; }
    if (e.code === 'F1' || e.code === 'KeyG') { e.preventDefault(); if (this.mode === 'play') this.openGuide(this.me.car ? 'car' : 'foot'); return; }
    if (this.mode !== 'play') return;
    this.keys.add(e.code);
    if (e.code === 'KeyE' || e.code === 'Enter') this.action();
    else if (e.code === 'KeyQ') this.cycleWeapon();
    else if (e.code.startsWith('Digit')) { const w = ORDER[+e.code[5] - 1]; if (w && this.save.ammo[w] > 0) this.weapon = w; }
    else if (e.code === 'KeyR') this.radio();
    else if (e.code === 'KeyH') this.horn();
    else if (e.code === 'KeyT') this.taxiJob();
    else if (e.code === 'KeyC') this.zoom = this.zoom === 1 ? 1.5 : this.zoom === 1.5 ? 0.75 : 1;
    else if (e.code === 'KeyV') this.toggleCockpit();
  }
  cycleWeapon() { let i = ORDER.indexOf(this.weapon); do i = (i + 1) % 4; while (this.save.ammo[ORDER[i]] <= 0); this.weapon = ORDER[i]; this.sound.click(); this.emit(); }
  radio() { if (!this.me.car) return; this.sound.nextStation(); this.stationT = 2.5; this.sound.click(); }
  horn() { if (!this.me.car) return; this.sound.horn(); for (const p of this.peds) if (p.role === 'civ' && dist2(p, this.me) < 14) this.scare(p, 2); }
  action() {
    if (this.mode !== 'play' || this.me.dead) return;
    if (this.promptAct) { this.sound.click(); this.promptAct(); this.prompt = ''; this.promptAct = null; return; }
    if (this.me.car) this.exitCar(); else { const c = this.nearCar(); if (c) this.enterCar(c); }
    this.emit();
  }
  private nearCar() {
    let b: Vehicle | null = null, bd = 1e9;
    for (const c of this.cars) { if (c.dead || c.player || Math.abs(c.y - this.me.y) > 3.5) continue; const d = dist2(c, this.me) - c.spec.L * 0.5; if (d < (c.spec.boat ? 4.5 : 2.4) && d < bd) { bd = d; b = c; } }
    return b;
  }
  private enterCar(v: Vehicle) {
    if (v.driver) {
      const d = v.driver, cop = d.role === 'cop'; this.ejectDriver(v); if (d.role === 'civ') { d.flee = 8; d.hp -= 5; }
      this.addHeat(cop ? 45 : 14); this.cars.forEach((c) => { if (c.kind === 'gasht' && dist2(c, this.me) < 45) this.addHeat(10); });
    } else if (v.kind === 'gasht' && !v.mission) this.addHeat(30);
    const p = this.me; p.car = v; v.driver = p; v.player = true; v.mode = 'parked'; v.siren = false; v.hostile = false; v.thr = 0; p.swim = p.air = false; p.speed = 0; this.lookT = 0; this.stationT = 2.5; this.drift = 0;
    this.toastMsg(v.spec.maker ? `${v.spec.name} · ${v.spec.maker}` : v.spec.name);
    if (!this.ctl.carSeen && this.mode === 'play') setTimeout(() => { if (!this.disposed && this.mode === 'play' && this.me.car) this.openGuide('car'); }, 60);
  }
  private exitCar(force = false) {
    const p = this.me, v = p.car; if (!v) return;
    if (v.speed > 14 && !force) { this.toastMsg('اول سرعت را کم کن'); return; }
    p.car = null; v.driver = null; v.player = false; v.thr = v.st = 0; v.hand = false;
    if (v.spec.boat) {
      let best: P2 | null = null, bd = 1e9;
      for (let a = 0; a < 16; a++) for (const d of [3, 5, 7, 9]) { const x = v.x + Math.sin(a * 0.393) * d, z = v.z + Math.cos(a * 0.393) * d; if (this.world.groundH(x, z) > -0.9 && d < bd) { bd = d; best = { x, z }; } }
      p.x = best?.x ?? v.x + Math.cos(v.h) * 2; p.z = best?.z ?? v.z - Math.sin(v.h) * 2;
    } else { const o = v.spec.W / 2 + 0.55; p.x = v.x + Math.cos(v.h) * o; p.z = v.z - Math.sin(v.h) * o; }
    const q = { x: p.x, z: p.z }; this.world.resolve(p, 0.35); if (dist2(q, p) > 1.5) { p.x = v.x - Math.cos(v.h) * (v.spec.W / 2 + 0.55); p.z = v.z + Math.sin(v.h) * (v.spec.W / 2 + 0.55); this.world.resolve(p, 0.35); }
    p.y = this.world.groundH(p.x, p.z); p.h = v.h; p.vy = 0;
  }
  private ejectDriver(v: Vehicle) {
    const d = v.driver; if (!d) return; v.driver = null; v.mode = 'parked'; v.siren = false; v.thr = 0; d.car = null;
    d.x = v.x + Math.cos(v.h) * (v.spec.W / 2 + 0.8); d.z = v.z - Math.sin(v.h) * (v.spec.W / 2 + 0.8); this.world.resolve(d, 0.35); d.y = this.world.groundH(d.x, d.z); d.h = v.h;
  }

  // ───────── score / messages ─────────
  private score(n: number, text: string) {
    if (this.comboT > 0) this.combo = Math.min(5, this.combo + 1); this.comboT = 6;
    const pts = Math.round(n * this.combo); this.save.score += pts; this.save.high = Math.max(this.save.high, this.save.score);
    this.pops.push({ id: this.popId++, text, pts }); if (this.pops.length > 4) this.pops.shift(); const id = this.popId - 1; setTimeout(() => { this.pops = this.pops.filter((p) => p.id !== id); }, 2200);
  }
  private money(n: number) { this.save.money = Math.max(0, this.save.money + n); if (n > 0) this.sound.coin(); }
  private say(l: Line[]) { this.lines = [...l]; this.lineT = 0; }
  private toastMsg(s: string) { this.toast = s; this.toastT = 2.8; }

  // ───────── wanted ─────────
  private addHeat(n: number) { if (this.mode !== 'play') return; this.heat = Math.min(520, this.heat + n); this.hiddenT = 0; this.calcStars(); }
  private calcStars() { const s = STAR.filter((x) => this.heat >= x).length; if (s > this.stars) { this.sound.tick(); this.score(s * 20, 'تحت تعقیب'); } this.stars = s; }
  private setStars(n: number) { this.heat = Math.max(this.heat, STAR[n - 1] + 5); this.hiddenT = 0; this.calcStars(); }
  private clearCops() { this.heat = this.stars = 0; this.hiddenT = this.bust = 0; for (const c of this.cars) if (c.mode === 'chase' && !c.hostile) { c.mode = c.driver && !c.player ? 'traffic' : 'parked'; c.siren = false; this.snapRoute(c); } for (const p of this.peds) if (p.role === 'cop' && !p.car) p.gone = dist2(p, this.me) > 40; }
  private snapRoute(v: Vehicle) { const a = this.world.nearestNode(v); v.from = a.nb[0]; v.to = a.id; v.stage = 0; v.next = -1; }

  // ───────── damage ─────────
  private hurtMe(d: number, bullet = true) {
    const p = this.me; if (p.dead || this.mode !== 'play') return;
    if (p.car && bullet) { this.hurtCar(p.car, d * 0.9, false); d *= 0.35; }
    const a = Math.min(this.armor, d * 0.85); this.armor -= a; p.hp -= d - a; this.hurt = 1; this.regen = 7;
    if (p.hp <= 0) this.goDown('wasted');
  }
  private goDown(k: 'wasted' | 'busted') {
    if (this.down) return; this.down = k; this.downT = 3.4; const p = this.me; if (k === 'wasted') { p.hp = 0; p.dead = true; if (p.car) this.exitCar(true); }
    this.combo = 1; this.comboT = 0; this.sound.fail(); this.setMode('down');
  }
  private respawn() {
    const k = this.down!, at = k === 'wasted' ? pois.hospital : pois.police; this.down = null; this.clearCops(); this.peds = this.peds.filter((p) => p.role !== 'cop' || p.car); this.cars = this.cars.filter((c) => c.player || c.kind !== 'gasht');
    this.placePlayer(at.x, at.z + 4); this.me.h = 0; this.yaw = 0; const fee = Math.min(this.save.money, Math.max(100, Math.round(this.save.money * 0.1))); this.money(-fee);
    if (k === 'busted') for (const w of ORDER) if (w !== 'fist') this.save.ammo[w] = Math.floor(this.save.ammo[w] / 2);
    if (this.save.ammo[this.weapon] <= 0) this.weapon = 'fist';
    if (this.mission && !this.side) this.fail(k === 'wasted' ? 'از پا افتادی.' : 'پلیس گرفتت.'); else { this.cleanMission(); this.setMode('play'); this.toastMsg(`${k === 'wasted' ? 'هزینهٔ درمان' : 'وثیقه'}: ${faNum(fee)} سکه`); }
    this.persist();
  }
  private hurtPed(p: Ped, d: number, mine: boolean) {
    if (p.dead || p === this.me || p.giverOf) { if (p === this.me) this.hurtMe(d); return; }
    p.hp -= d; if (p.role === 'thug' || p.role === 'cop') { p.alert = true; for (const q of this.foes) if (dist2(q, p) < 30) q.alert = true; }
    if (mine) this.addHeat(p.role === 'cop' ? 22 : p.role === 'civ' ? 9 : 0);
    if (p.role === 'civ') this.scare(p, 7);
    if (p.hp <= 0) {
      p.dead = true; p.deadT = 0; if (p.car) this.ejectDriver(p.car);
      if (mine) {
        if (p.role === 'thug') this.score(p.look.size > 1.1 ? 600 : 100, p.look.size > 1.1 ? 'شاه‌ماهی شکست خورد' : 'دشمن از پا افتاد'); else if (p.role === 'cop') { this.addHeat(30); this.score(40, 'درگیری با پلیس'); } else this.addHeat(20);
        if (p.role !== 'cop') this.picks.push({ x: p.x + 0.4, y: p.y, z: p.z, kind: 'cash', v: Math.round(rand(15, 60)) * (p.role === 'thug' ? 2 : 1), life: 25, idx: 0 });
        if (p.role !== 'civ' && Math.random() < 0.7) this.picks.push({ x: p.x - 0.5, y: p.y, z: p.z + 0.3, kind: 'ammo', v: 14, life: 25, idx: 0 });
      }
    }
  }
  private scare(p: Ped, t: number) { p.flee = Math.max(p.flee, t); }
  private hurtCar(v: Vehicle, d: number, mine: boolean) {
    if (v.dead) return; v.hp -= d;
    if (mine && v.kind === 'gasht' && !v.player) this.addHeat(3);
    if (v.mode === 'traffic' && v.driver && !v.hostile) v.panic = 6;
    if (v.hp <= 0 && v.burn <= 0) { v.hp = 0; v.burn = v.player ? 3.2 : 1.1; if (v.player) this.toastMsg('ماشین آتش گرفت، بپر بیرون!'); if (mine && v.hostile) this.score(250, 'خودروی دشمن نابود شد'); }
  }
  private explode(v: Vehicle) {
    v.dead = true; v.deadT = 0; v.burn = 0; v.dmg = [1, 1, 0.8, 0.8]; this.fx.boom(v.x, v.y + 0.6, v.z); this.sound.boom(); this.shake = Math.max(this.shake, 1.2 - dist2(v, this.me) / 50);
    const inside = v.player; if (inside) { this.exitCar(true); this.me.hp = 1; this.armor = 0; this.hurtMe(50, false); } else if (v.driver) { const d = v.driver; this.ejectDriver(v); this.hurtPed(d, 200, false); }
    for (const p of this.peds) { const d = dist2(p, v); if (d < 7.5 && !p.car && !(p === this.me && inside)) { p.stun = 1.4; p.kx = (p.x - v.x) * 2; p.kz = (p.z - v.z) * 2; if (p === this.me) this.hurtMe((8 - d) * 11, false); else this.hurtPed(p, (8 - d) * 22, false); } }
    for (const c of this.cars) if (c !== v && dist2(c, v) < 7) this.hurtCar(c, 50, false);
    for (const p of this.peds) if (p.role === 'civ' && dist2(p, v) < 40) this.scare(p, 8);
  }

  // ───────── combat ─────────
  private findTarget() {
    const p = this.me, W = WEAPONS[this.weapon], fy = this.weapon === 'fist' ? p.h : this.yaw; let best: Ped | Vehicle | null = null, bs = 1e9;
    const test = (o: Ped | Vehicle, hostile: boolean) => {
      const d = dist2(o, p); if (d > W.range + (this.weapon === 'fist' ? 0.6 : 0) || d < 0.1) return; const a = Math.abs(angDiff(Math.atan2(o.x - p.x, o.z - p.z), fy)); if (a > (this.weapon === 'fist' ? 1.3 : hostile ? 0.85 : 0.22)) return;
      const s = a * 2 + d / W.range - (hostile ? 1 : 0); if (s < bs && this.world.trace(p.x, p.y + 1.4, p.z, o.x, o.y + 1, o.z) > 0.97) { bs = s; best = o; }
    };
    for (const o of this.peds) if (o !== p && !o.dead && !o.car && o.role !== 'friend') test(o, o.role === 'thug' || (o.role === 'cop' && this.stars > 0));
    if (this.weapon !== 'fist') for (const c of this.cars) if (!c.dead && !c.player && (c.hostile || (c.siren && this.stars > 1))) test(c, true);
    this.target = best;
  }
  private fire() {
    const p = this.me, W = WEAPONS[this.weapon]; if (this.cool > 0 || p.swim) return; if (this.weapon === 'fist' && p.car) return;
    this.cool = W.rate; this.findTarget(); const tg = this.target as Ped | Vehicle | null;
    if (this.weapon === 'fist') {
      p.punch = 1; if (tg instanceof Ped) { p.h = Math.atan2(tg.x - p.x, tg.z - p.z); this.sound.punch(); this.hurtPed(tg, W.dmg, true); if (!tg.dead) { tg.kx = Math.sin(p.h) * 2.5; tg.kz = Math.cos(p.h) * 2.5; } }
      return;
    }
    this.save.ammo[this.weapon] = Math.max(0, this.save.ammo[this.weapon] - 1);
    p.aim = 0.7; const a = tg ? Math.atan2(tg.x - p.x, tg.z - p.z) : this.yaw; if (!p.car) p.h = a;
    const sy = p.car ? p.car.y + 1.2 : p.y + 1.42, sx = p.x + Math.sin(a) * 0.8 - Math.cos(a) * 0.24, sz = p.z + Math.cos(a) * 0.8 + Math.sin(a) * 0.24;
    this.sound.shot(this.weapon); this.fx.emit(sx, sy, sz, 0xffe08a, 0.7, 0.06, 0, 0, 0, 0, 1); this.shake = Math.max(this.shake, this.weapon === 'shotgun' ? 0.25 : 0.07); this.addHeat(this.weapon === 'smg' ? 0.5 : 1.4);
    for (const q of this.peds) if (q.role === 'civ' && !q.dead && dist2(q, p) < 26) this.scare(q, 6);
    if (tg) {
      const d = dist2(tg, p), hit = Math.random() < (p.car ? 0.7 : 0.93), dm = this.weapon === 'shotgun' ? W.dmg * clamp(1.25 - d / 17, 0.3, 1) : W.dmg, e = { x: tg.x + rand(-0.15, 0.15), y: tg.y + (tg instanceof Ped ? 1.2 : 0.8), z: tg.z + rand(-0.15, 0.15) };
      this.fx.tracer({ x: sx, y: sy, z: sz }, e); if (hit) { this.fx.sparks(e.x, e.y, e.z, 3, tg instanceof Ped ? 0xf3e9d6 : 0xffc65c); if (tg instanceof Ped) this.hurtPed(tg, dm, true); else { this.hurtCar(tg, dm * 0.75, true); tg.dent((p.x - tg.x) / (d || 1), (p.z - tg.z) / (d || 1), 0.05); } }
    } else {
      const dy = p.car ? 0 : -Math.sin(this.pitch - 0.12) * 0.7, ex = sx + Math.sin(a) * W.range, ez = sz + Math.cos(a) * W.range, ey = sy + dy * W.range, f = this.world.trace(sx, sy, sz, ex, ey, ez); let bt = f, bc: Vehicle | null = null;
      for (const c of this.cars) { if (c.player || c.dead) continue; const al = (c.x - sx) * Math.sin(a) + (c.z - sz) * Math.cos(a), sd = Math.abs((c.x - sx) * Math.cos(a) - (c.z - sz) * Math.sin(a)); if (al > 0 && sd < 1.3 && al / W.range < bt) { bt = al / W.range; bc = c; } }
      const e = { x: sx + (ex - sx) * bt, y: bc ? sy - 0.4 : sy + (ey - sy) * bt, z: sz + (ez - sz) * bt }; this.fx.tracer({ x: sx, y: sy, z: sz }, e); if (bt < 1) this.fx.sparks(e.x, e.y, e.z, 4); if (bc) { this.hurtCar(bc, W.dmg * 0.75, true); bc.dent(p.x - bc.x, p.z - bc.z, 0.04); }
    }
    if (this.save.ammo[this.weapon] <= 0) this.cycleWeapon();
  }
  private foeShoot(x: number, y: number, z: number, acc: number, dmg: number) {
    const p = this.me, d = dist2({ x, z }, p); this.sound.shot('pistol', clamp(1 - d / 60, 0.1, 0.7)); const mv = p.car ? clamp(1 - p.car.speed / 55, 0.35, 1) : p.speed > 5 ? 0.6 : 1, hit = Math.random() < acc * mv * (1 - d / 55);
    const e = { x: p.x + (hit ? 0 : rand(-1.5, 1.5)), y: p.y + (hit ? 1.1 : rand(0.3, 2.4)), z: p.z + (hit ? 0 : rand(-1.5, 1.5)) }; this.fx.tracer({ x, y, z }, e); this.fx.emit(x, y, z, 0xffe08a, 0.6, 0.06, 0, 0, 0, 0, 1); if (hit) { this.hurtMe(dmg); if (p.car) this.fx.sparks(e.x, e.y, e.z, 3); }
  }

  // ───────── spawning ─────────
  private focus(): P2 { return this.mode === 'menu' ? { x: 0, z: 150 } : this.me; }
  private inView(p: P2) { const v = new THREE.Vector3(p.x, 1, p.z).project(this.cam); return v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.3; }
  private mkDriver(v: Vehicle, role: Ped['role']) { const d = new Ped(role, role === 'cop' ? LOOKS.cop : role === 'thug' ? LOOKS.thug : civLook()); d.car = v; d.x = v.x; d.z = v.z; v.driver = d; this.peds.push(d); return d; }
  private spawnTraffic(any = false) {
    const f = this.focus(), W = this.world;
    for (let k = 0; k < 8; k++) {
      const a = pick(W.nodes), d = dist2(a, f); if (d > 175 || (!any && d < 60)) continue;
      const b = W.nodes[pick(a.nb)], L = dist2(a, b), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L, t = rand(12, L - 16), x = a.x + dx * t - dz * 3.5, z = a.z + dz * t + dx * 3.5;
      if ((!any && dist2({ x, z }, f) < 110 && this.inView({ x, z })) || dist2({ x, z }, f) < 14 || this.cars.some((c) => dist2(c, { x, z }) < 11)) continue;
      const v = new Vehicle(pick(Math.random() < 0.045 ? (['gasht'] as Kind[]) : TRAFFIC), x, z, Math.atan2(dx, dz)); v.mode = 'traffic'; v.from = a.id; v.to = b.id; v.cruise = rand(8.5, 12.5); v.vx = dx * 7; v.vz = dz * 7; this.mkDriver(v, v.kind === 'gasht' ? 'cop' : 'civ'); this.cars.push(v); return;
    }
  }
  private spawnParked() {
    const f = this.focus(), s = pick(this.world.parking), d = dist2(s, f); if (d > 170 || d < 45 || (d < 100 && this.inView(s)) || this.cars.some((c) => dist2(c, s) < 7)) return;
    this.cars.push(new Vehicle(pick(PARKED), s.x, s.z, s.h));
  }
  private corner(b: Ped['block'], k: number): P2 { const o = 21.9; return { x: -224 + b[0] * 64 + (k === 0 || k === 3 ? -o : o), z: -224 + b[1] * 64 + (k < 2 ? -o : o) }; }
  private spawnCiv(any = false) {
    const f = this.focus(), bi = Math.floor((f.x + 256) / 64) + Math.floor(rand(-2, 3)), bj = Math.floor((f.z + 256) / 64) + Math.floor(rand(-2, 3)); if (bi < 0 || bj < 0 || bi > 7 || bj > 7) return;
    const p = new Ped('civ', civLook()); p.block = [bi, bj, Math.floor(rand(0, 4)), Math.random() < 0.5 ? 1 : 3]; const a = this.corner(p.block, p.block[2]), b = this.corner(p.block, (p.block[2] + p.block[3]) % 4), t = Math.random(); p.x = a.x + (b.x - a.x) * t; p.z = a.z + (b.z - a.z) * t;
    if (dist2(p, f) < 12 || (!any && dist2(p, f) < 60 && this.inView(p))) return; p.y = 0.15; p.hp = p.maxHp = 45; this.peds.push(p);
  }
  private spawnChaser(kind: Kind, role: 'cop' | 'thug') {
    const W = this.world, c = W.nodes.filter((n) => { const d = dist2(n, this.me); return d > 65 && d < 170; }); const n = c.length ? pick(c) : W.nearestNode(this.me), b = W.nodes[pick(n.nb)], h = Math.atan2(b.x - n.x, b.z - n.z);
    const x = n.x + Math.sin(h) * 8 - Math.cos(h) * 3.5, z = n.z + Math.cos(h) * 8 + Math.sin(h) * 3.5; if (this.cars.some((q) => dist2(q, { x, z }) < 7)) return null;
    const v = new Vehicle(kind, x, z, h); v.mode = 'chase'; v.siren = role === 'cop'; v.hostile = v.mission = role === 'thug'; this.mkDriver(v, role); this.cars.push(v); return v;
  }
  private spawnFoe(x: number, z: number, hp: number, armed: boolean, boss = false) {
    const p = new Ped('thug', boss ? LOOKS.boss : { ...LOOKS.thug, skin: pick([0xa66c43, 0xc68a5c, 0x7c4c2e]), shirt: pick([0x6b1f2c, 0x4a1a3a, 0x2b2f3a]) }); p.x = x; p.z = z; this.world.resolve(p, 0.4); p.y = this.world.groundH(p.x, p.z); p.h = rand(0, 6); p.hp = p.maxHp = boss ? hp * 3.5 : hp; p.weapon = armed ? 'pistol' : 'fist'; const lv = this.save.level; p.acc = Math.min(0.62, 0.24 + lv * 0.022); p.dmg = armed ? 5 + lv * 0.35 : 7; p.mission = true; this.peds.push(p); this.foes.push(p); return p;
  }

  // ───────── missions ─────────
  private nextMission() { return this.save.level <= STORY.length ? STORY[this.save.level - 1] : (this.pending ??= contract(this.save.level)); }
  private storySpot(): P2 { const m = this.nextMission(); return { x: m.at.x - 6, z: m.at.z + 1 }; }
  startMission(m: Mission, side = false, from = 0) {
    this.cleanMission(); this.mission = m; this.side = side; this.si = from - 1; this.result = null; this.cut = null;
    if (!side) {
      this.lastMission = m; const idx = STORY.indexOf(m);
      if (idx >= 0) this.card = { act: ACTS[Math.floor(idx / 3)], chapter: `فصل ${fa(Math.floor(idx / 3) + 1)} · ${fa(idx % 3 + 1)} از ۳`, title: m.title, t: 0 };
      if (idx === 6 && this.save.ammo.smg < 120) this.save.ammo.smg = 120; if (idx >= 3 && this.save.ammo.pistol < 40) this.save.ammo.pistol = 40; if (idx >= 9) { this.save.ammo.smg = Math.max(this.save.ammo.smg, 160); this.save.ammo.pistol = Math.max(this.save.ammo.pistol, 60); }
    }
    this.brief = null; this.setMode('play'); this.advance();
  }
  private cleanMission() {
    for (const p of this.foes) p.gone = true; for (const v of this.fcars) { v.mission = false; v.hostile = false; if (v.mode !== 'traffic' && v.driver) { v.mode = 'traffic'; this.snapRoute(v); } } if (this.mcar) this.mcar.mission = false; if (this.fare) this.fare.gone = true;
    this.foes = []; this.fcars = []; this.items = []; this.mcar = null; this.fare = null; this.timer = -1; this.mission = null; this.side = false; this.surv = 0; this.wayp = null; this.gps = []; this.gpsT = 0;
  }
  private roadLen(a: P2, b: P2) { const W = this.world, p = W.path(W.nearestNode(a).id, W.nearestNode(b).id); let L = dist2(a, W.nodes[p[0]]); for (let i = 1; i < p.length; i++) L += dist2(W.nodes[p[i - 1]], W.nodes[p[i]]); return L + dist2(W.nodes[p[p.length - 1]], b); }
  private advance() {
    const m = this.mission!; this.si++; this.timer = -1; this.gpsT = 0; const s = m.steps[this.si]; if (!s) { this.complete(); return; } if (this.si > 1) this.sound.tick();
    switch (s.t) {
      case 'say': this.say(s.lines); this.advance(); break;
      case 'wanted': this.setStars(s.stars); this.advance(); break;
      case 'chasers': for (let i = 0; i < s.n; i++) { const v = this.spawnChaser(i % 2 ? 'zamyad' : 'shahin', 'thug'); if (v) this.fcars.push(v); } this.advance(); break;
      case 'goto': if (s.timed) this.timer = 12 + (this.roadLen(this.me, s.at) / 13) * s.timed; break;
      case 'steal': { this.cars = this.cars.filter((c) => c.player || dist2(c, s.at) > 6); const v = new Vehicle(s.kind, s.at.x, s.at.z, s.h, s.kind === 'moj' ? SEA : this.world.groundH(s.at.x, s.at.z)); v.mission = true; if (s.kind === 'shahin' || s.kind === 'dena') v.color = 0x9c1420; this.cars.push(v); this.mcar = v; break; }
      case 'kill': for (let i = 0; i < s.n; i++) { const a = (i / s.n) * 6.28 + 0.4, r = 5 + (i % 3) * 2.6; this.spawnFoe(s.at.x + Math.sin(a) * r, s.at.z + Math.cos(a) * r * 0.8, s.hp, s.armed, !!s.boss && i === 0); } this.stepTotal = s.n; break;
      case 'destroy': for (let i = 0; i < s.n; i++) { const W = this.world, a = W.nearestNode({ x: s.near.x + rand(-130, 130), z: s.near.z + rand(-40, 130) }), b = W.nodes[pick(a.nb)], h = Math.atan2(b.x - a.x, b.z - a.z), v = new Vehicle(s.kind, a.x + Math.sin(h) * 14 - Math.cos(h) * 3.5, a.z + Math.cos(h) * 14 + Math.sin(h) * 3.5, h); v.mode = 'traffic'; v.from = a.id; v.to = b.id; v.cruise = s.speed; v.hostile = v.mission = true; v.cops = s.armed ? 1 : 0; this.mkDriver(v, 'thug'); this.cars.push(v); this.fcars.push(v); } this.stepTotal = s.n; break;
      case 'collect': this.items = [...s.pts]; this.stepTotal = s.pts.length; if (s.timed) { let L = 0, q: P2 = this.me; for (const p of s.pts) { L += dist2(q, p); q = p; } this.timer = 14 + (L / 14) * s.timed; } break;
      case 'race': { this.items = [...s.pts]; this.stepTotal = s.pts.length; let L = 0, q: P2 = this.me; for (const p of s.pts) { L += this.roadLen(q, p); q = p; } this.timer = 10 + (L / 16.5) * s.timed; break; }
      case 'survive': this.surv = s.time; break;
      case 'lose': if (!this.stars) this.setStars(1); break;
    }
  }
  private objective(): { text: string; at: P2 | null; hex: number; r: number } {
    const m = this.mission; if (!m) return { text: '', at: null, hex: 0, r: 0 }; const s = m.steps[this.si] as Step | undefined; if (!s) return { text: '', at: null, hex: 0, r: 0 };
    const Y = 0xffc93c, R = 0xff5a3c, me = this.me;
    if (s.t === 'goto') {
      if (s.car === 'mission' && this.mcar && me.car !== this.mcar) return { text: 'به خودروی مأموریت برگرد', at: this.mcar, hex: 0x4aa8ff, r: 2 }; if (s.car === 'boat' && this.mcar && me.car !== this.mcar) return { text: 'به قایق برگرد', at: this.mcar, hex: 0x4aa8ff, r: 3 };
      return { text: s.car === 'any' && !me.car ? `${s.text} (یک خودرو لازم داری)` : s.text, at: s.at, hex: Y, r: s.r ?? 5 };
    }
    if (s.t === 'steal') return { text: s.text, at: this.mcar, hex: 0x4aa8ff, r: 3 };
    if (s.t === 'kill') { const l = this.foes.filter((f) => !f.dead), b = l.sort((a, c) => dist2(a, me) - dist2(c, me))[0]; return { text: `${s.text} · ${fa(l.length)} نفر مانده`, at: b ?? null, hex: R, r: 0.8 }; }
    if (s.t === 'destroy') { const l = this.fcars.filter((f) => !f.dead), b = l.sort((a, c) => dist2(a, me) - dist2(c, me))[0]; return { text: `${s.text} · ${fa(l.length)} مانده`, at: b ?? null, hex: R, r: 2.6 }; }
    if (s.t === 'collect') { const b = [...this.items].sort((a, c) => dist2(a, me) - dist2(c, me))[0]; return { text: `${s.text} · ${this.weapon === 'fist' ? '' : ''}${fa(this.stepTotal - this.items.length)} از ${fa(this.stepTotal)}`, at: b ?? null, hex: Y, r: 2.4 }; }
    if (s.t === 'race') return { text: !me.car ? 'برای مسابقه سوار یک خودرو شو' : `${s.text} · ${fa(this.stepTotal - this.items.length)} از ${fa(this.stepTotal)}`, at: this.items[0] ?? null, hex: 0x37d0c0, r: 8 };
    if (s.t === 'survive') return { text: s.text, at: null, hex: 0, r: 0 };
    return { text: s.t === 'lose' ? s.text : '', at: null, hex: 0, r: 0 };
  }
  private updateMission(dt: number) {
    const m = this.mission; if (!m) return; const s = m.steps[this.si], me = this.me; if (!s) return;
    if (this.timer > 0) { const b = Math.ceil(this.timer); this.timer -= dt; if (b <= 6 && Math.ceil(this.timer) < b) this.sound.tick(); if (this.timer <= 0) { this.fail('وقت تمام شد.'); return; } }
    if (this.mcar?.dead && m.steps.slice(this.si).some((q) => q.t === 'steal' || (q.t === 'goto' && (q.car === 'mission' || q.car === 'boat')))) { this.fail('خودروی مأموریت از بین رفت.'); return; }
    if (this.side && this.fare && !this.fare.gone && s.t === 'goto' && this.si > 1) this.fare.gone = true;
    if (s.t === 'goto') { const v = me.car, okCar = s.car === 'mission' || s.car === 'boat' ? v === this.mcar : s.car === 'any' ? !!v && !v.spec.boat : true; if (okCar && dist2(me, s.at) < (s.r ?? 5) + 0.8 && (!s.stop || !v || v.speed < 4)) { this.score(100, 'هدف انجام شد'); if (this.side && this.si > 1) this.fare = null; this.advance(); } }
    else if (s.t === 'steal') { if (me.car && me.car === this.mcar) this.advance(); }
    else if (s.t === 'kill') { if (this.foes.every((f) => f.dead)) this.advance(); }
    else if (s.t === 'destroy') { if (this.fcars.every((f) => f.dead)) this.advance(); }
    else if (s.t === 'collect') { const i = this.items.findIndex((p) => dist2(p, me) < (me.car ? 5 : 1.8)); if (i >= 0) { this.items.splice(i, 1); this.sound.coin(); this.score(60, 'پیدا شد'); this.gpsT = 0; if (!this.items.length) this.advance(); } }
    else if (s.t === 'race') { if (me.car && this.items[0] && dist2(this.items[0], me) < 11) { this.items.shift(); this.sound.tick(); this.score(50, 'دروازه'); this.gpsT = 0; if (!this.items.length) this.advance(); } }
    else if (s.t === 'survive') { this.surv -= dt; if (this.surv <= 0) this.advance(); }
    else if (s.t === 'lose') { if (this.stars === 0) this.advance(); }
  }
  private complete() {
    const m = this.mission!, side = this.side, tail = this.lines, pay = Math.round(m.pay * (side ? 1 + this.streak * 0.15 : 1)); this.cleanMission(); this.money(pay);
    if (side) { this.streak++; this.score(150, 'کرایه'); this.toastMsg(`کرایه: ${faNum(pay)} سکه`); this.persist(); if (this.me.car?.kind === 'taxi') setTimeout(() => { if (!this.disposed && this.mode === 'play' && !this.mission && this.me.car?.kind === 'taxi') this.taxiJob(); }, 1800); return; }
    const lv = this.save.level, idx = STORY.indexOf(m); this.score(500 + lv * 150, 'مأموریت'); this.save.level++; this.pending = null; this.sound.win(); this.persist(); this.lines = tail;
    const last = idx === STORY.length - 1;
    const sub = last ? 'داستان نوا کامل شد: صدف مدرک‌ها را پخش کرد و چراغ چای‌خانه روشن ماند. از این پس سفارش‌های آزاد می‌رسند، هر کدام سخت‌تر از قبلی، و باران و برف هم مهمان شهر می‌شوند.'
      : idx >= 0 && (idx + 1) % 3 === 0 ? `فصل ${fa(Math.floor((idx + 1) / 3) + 1)} آغاز شد: «${ACTS[Math.floor((idx + 1) / 3)]}». دشمن‌ها تندتر و دقیق‌تر می‌شوند.`
        : `مرحلهٔ ${fa(lv + 1)} باز شد: «${this.nextMission().title}»` + (this.nextMission().giver ? ` از طرف ${this.nextMission().giver}` : '');
    this.result = { ok: true, title: m.title, sub, pay, canRetry: false }; this.setMode('result');
  }
  private fail(why: string) {
    const m = this.mission!, side = this.side; this.cleanMission(); this.lines = []; this.sound.fail(); if (side) { this.streak = 0; this.setMode('play'); this.toastMsg(`مسافر پیاده شد: ${why}`); return; }
    this.result = { ok: false, title: m.title, sub: why, pay: 0, canRetry: true }; this.setMode('result');
  }
  taxiJob() {
    if (this.me.car?.kind !== 'taxi' || this.mode !== 'play') return; if (this.mission) { if (this.side) { this.cleanMission(); this.streak = 0; this.toastMsg('شیفت تاکسی تمام شد'); } return; }
    const W = this.world, spot = (min: number, max: number, from: P2): P2 => { for (let k = 0; k < 60; k++) { const a = W.nodes[Math.floor(rand(0, 81))], b = W.nodes[pick(a.nb)], d = dist2(a, from); if (b.id > 80 || d < min || d > max) continue; const dx = (b.x - a.x) / 64, dz = (b.z - a.z) / 64; return { x: a.x + dx * 32 - dz * 4.6, z: a.z + dz * 32 + dx * 4.6 }; } return { x: 0, z: 0 }; };
    const a = spot(30, 150, this.me), b = spot(120, 330, a); this.startMission({ title: 'تاکسی', giver: '', at: a, brief: '', pay: Math.round(40 + dist2(a, b) * 0.6), steps: [{ t: 'goto', at: a, text: 'مسافر را سوار کن', car: 'any', stop: true }, { t: 'say', lines: [['مسافر', pick(['ساحل مرجان؟ نه، همین نزدیکی. فقط تند برو.', 'دیرم شده. اگر زود برسی انعام داری.', 'لطفاً از روی پیاده‌رو نرو. دفعهٔ قبل رفتند.'])]] }, { t: 'goto', at: b, text: 'مسافر را برسان', car: 'any', stop: true, timed: Math.max(0.95, 1.45 - this.streak * 0.05) }] }, true);
    const p = new Ped('friend', civLook()); const nx = Math.round(a.x / 64) * 64, dx = a.x - nx, onV = Math.abs(dx) < 7; p.x = onV ? a.x + Math.sign(dx) * 3.6 : a.x; const nz = Math.round(a.z / 64) * 64; p.z = onV ? a.z : a.z + Math.sign(a.z - nz) * 3.6; p.y = 0.15; p.h = Math.atan2(a.x - p.x, a.z - p.z); this.peds.push(p); this.fare = p;
  }

  // ───────── shops ─────────
  private poiSpot(k: string): P2 { const p = pois[k]; return k === 'home' ? { x: p.x + 8, z: p.z + 8 } : k.startsWith('spray') ? { x: p.x, z: p.z - 1 } : { x: p.x + 5, z: p.z - 5 }; }
  private findPrompt() {
    this.prompt = ''; this.promptAct = null; const me = this.me; if (me.dead) return; const v = me.car;
    if (!this.mission) {
      const m = this.nextMission(), g = this.giverPed, at = g ?? this.storySpot(), d = dist2(me, at);
      if (v && d < 9 && v.speed < 8) { this.prompt = `برای صحبت با ${m.giver} پیاده شو`; this.promptAct = () => this.exitCar(); return; }
      if (!v && d < 2.6) { this.prompt = `صحبت با ${m.giver} · «${m.title}»`; this.promptAct = () => this.startCutscene(m); return; }
    }
    for (const { key } of this.shopMks) {
      const spray = key.startsWith('spray'); if (dist2(me, this.poiSpot(key)) > (spray ? 4.2 : 1.9)) continue;
      if (spray) { if (v && v.speed < 5 && !v.spec.boat) { this.prompt = 'رنگ و تعمیر · ۱۵۰ سکه'; this.promptAct = () => { if (!this.pay(150)) return; v.hp = v.spec.hp; v.burn = 0; v.repair(); if (v.kind !== 'gasht' && v.kind !== 'taxi') v.color = pick(v.spec.colors); const had = this.stars; this.clearCops(); this.toastMsg(had ? 'رنگ تازه، ردّی نماند' : 'مثل روز اول'); this.sound.win(); }; } return; }
      if (v) return;
      if (key === 'guns' || key === 'tailor') { this.prompt = key === 'guns' ? 'ورود به فروشگاه' : 'ورود به خیاطی'; this.promptAct = () => { this.shop = key; this.setMode('shop'); }; }
      else if (key === 'hospital') { this.prompt = 'درمان کامل · ۱۰۰ سکه'; this.promptAct = () => { if (this.pay(100)) { me.hp = 100; this.sound.win(); } }; }
      else if (key === 'snack') { this.prompt = 'یک فلافل تند · ۲۰ سکه'; this.promptAct = () => { if (this.pay(20)) { me.hp = Math.min(100, me.hp + 45); this.toastMsg('جان گرفتی'); this.sound.coin(); } }; }
      else { this.prompt = 'ذخیره و استراحت'; this.promptAct = () => { if (this.stars) { this.toastMsg('پلیس دنبالت است'); return; } this.hour = (this.hour + 6) % 24; me.hp = 100; this.persist(); this.toastMsg('بازی ذخیره شد'); this.sound.win(); }; }
      return;
    }
  }
  private pay(n: number) { if (this.save.money < n) { this.toastMsg('سکهٔ کافی نداری'); this.sound.fail(); return false; } this.save.money -= n; return true; }
  buy(k: 'pistol' | 'smg' | 'shotgun' | 'armor') { const c = { pistol: 80, smg: 350, shotgun: 450, armor: 250 }[k]; if (!this.pay(c)) { this.emit(); return; } if (k === 'armor') this.armor = 100; else { this.save.ammo[k] += { pistol: 60, smg: 150, shotgun: 24 }[k]; this.weapon = k; } this.sound.coin(); this.persist(); this.emit(); }
  wear(i: number) { if (i === this.save.outfit || !this.pay(60)) { this.emit(); return; } this.save.outfit = i; this.me.look.shirt = OUTFITS[i]; this.sound.coin(); this.persist(); this.emit(); }

  // ───────── AI ─────────
  private aiTraffic(v: Vehicle, dt: number) {
    const W = this.world, A = W.nodes[v.from], B = W.nodes[v.to], L = dist2(A, B) || 1, dx = (B.x - A.x) / L, dz = (B.z - A.z) / L; let want = v.panic > 0 ? 20 : v.cruise, tx: number, tz: number; const rush = v.panic > 0 || v.cruise > 16;
    if (v.stage === 0) {
      const al = (v.x - A.x) * dx + (v.z - A.z) * dz, ex = L - 10.5; if (v.next < 0) { const o = B.nb.filter((n) => n !== v.from); v.next = o.length ? pick(o) : v.from; }
      if (al > ex - 12) want = Math.min(want, 8);
      if (al >= ex - 1.5) { if (rush || B.res === v.id || this.t > B.until) { B.res = v.id; B.until = this.t + 2.6; v.stage = 1; v.wait = 0; } else want = 0; }
      const q = Math.min(al + 9, ex + 4); tx = A.x + dx * q - dz * 3.5; tz = A.z + dz * q + dx * 3.5;
    } else {
      const C = W.nodes[v.next], l2 = dist2(B, C) || 1, ex = (C.x - B.x) / l2, ez = (C.z - B.z) / l2; tx = B.x + ex * 10 - ez * 3.5; tz = B.z + ez * 10 + ex * 3.5; want = Math.min(want, 7.5); v.wait += dt;
      if (dist2(v, { x: tx, z: tz }) < 4.5 || v.wait > 7) { if (B.res === v.id) B.until = 0; v.from = v.to; v.to = v.next; v.next = -1; v.stage = 0; v.wait = 0; }
    }
    const s = Math.sin(v.h), c = Math.cos(v.h); let block = false;
    if (v.near < 5) {
      for (const o of this.cars) { if (o === v) continue; const ox = o.x - v.x, oz = o.z - v.z, al = ox * s + oz * c, sd = Math.abs(ox * c - oz * s); if (al > 0 && al < v.spec.L / 2 + o.spec.L / 2 + 2.2 + v.vf * 0.55 && sd < 1.9) { want = Math.min(want, Math.max(0, o.vx * s + o.vz * c - 1)); block = true; } }
      for (const o of this.peds) { if (o.car || o.dead) continue; const ox = o.x - v.x, oz = o.z - v.z, al = ox * s + oz * c; if (al > 0 && al < v.spec.L / 2 + 2.5 + v.vf * 0.6 && Math.abs(ox * c - oz * s) < 1.5) { want = 0; block = true; } }
    }
    if (rush) want = Math.max(want, v.cruise * 0.6);
    v.near = block && v.vf < 1 ? v.near + dt : Math.max(0, v.near - dt * 2); if (v.near > 4.9 && v.near < 5) { v.near = 9; if (dist2(v, this.me) < 25) this.sound.horn(); }
    v.panic = Math.max(0, v.panic - dt); this.unstick(v, dt, want > 2); if (v.rev <= 0) steerTo(v, tx, tz, want);
  }
  private unstick(v: Vehicle, dt: number, trying: boolean) {
    if (v.rev > 0) { v.rev -= dt; v.thr = -1; v.st = -Math.sign(v.st || 1) * 0.8; return; }
    if (trying && Math.abs(v.vf) < 0.7) v.stuck += dt; else v.stuck = Math.max(0, v.stuck - dt * 2); if (v.stuck > 2.2) { v.stuck = 0; v.rev = 1.1; if (v.mode === 'traffic' && !v.mission && !this.inView(v) && dist2(v, this.me) > 50) v.deadT = 99; }
  }
  private aiChase(v: Vehicle, dt: number) {
    const W = this.world, me = this.me, d = dist2(v, me), mv = me.car?.speed ?? me.speed; let tx = me.x, tz = me.z, want: number; v.routeT -= dt;
    if (v.routeT <= 0) { v.routeT = 0.9; v.near = W.trace(v.x, v.y + 1.2, v.z, me.x, me.y + 1.2, me.z, 2) > 0.95 ? 1 : 0; v.route = W.path(W.nearestNode({ x: v.x + v.vx * 0.5, z: v.z + v.vz * 0.5 }).id, W.nearestNode(me).id); if (v.route.length > 1) { const a = W.nodes[v.route[0]], b = W.nodes[v.route[1]]; if (dist2(v, b) < dist2(a, b) + 4 || dist2(v, a) < 9) v.route.shift(); } }
    if ((v.near && d < 60) || v.route.length < 2) { const lead = clamp(d / 30, 0, 0.8); tx += (me.car?.vx ?? 0) * lead; tz += (me.car?.vz ?? 0) * lead; want = d > 22 ? v.spec.max * 0.85 : mv + 7; if (!me.car && d < 13) want = d < 9 ? 0 : 4; }
    else { let n = W.nodes[v.route[0]]; if (dist2(v, n) < 11 && v.route.length > 1) { v.route.shift(); n = W.nodes[v.route[0]]; } tx = n.x; tz = n.z; want = Math.min(v.spec.max * 0.8, dist2(v, n) < 24 ? 12 : 17 + this.stars * 1.6 + this.save.level * 0.3); }
    if (this.world.groundH(me.x, me.z) < -1 && d < 45) want = Math.min(want, 5); if (W.groundH(v.x + Math.sin(v.h) * 7, v.z + Math.cos(v.h) * 7) < -0.5) want = 0;
    this.unstick(v, dt, want > 3); if (v.rev <= 0) steerTo(v, tx, tz, want);
    if (v.hostile || this.stars >= 3) { v.fireCool -= dt; if (v.fireCool <= 0 && d < 28 && v.near) { v.fireCool = rand(0.5, 1.2); this.foeShoot(v.x, v.y + 1.2, v.z, v.hostile ? 0.36 : 0.3, 3.5 + this.save.level * 0.2); } }
    if (!v.hostile && d < 15 && mv < 3.5 && v.vf < 5 && v.driver && !me.swim) { this.ejectDriver(v); if (this.stars > 1) { const p = new Ped('cop', LOOKS.cop); p.x = v.x - Math.cos(v.h) * 1.8; p.z = v.z + Math.sin(v.h) * 1.8; W.resolve(p, 0.35); p.y = W.groundH(p.x, p.z); this.peds.push(p); } }
  }
  private walk(p: Ped, h: number, sp: number, dt: number) {
    p.h += clamp(angDiff(h, p.h), -9 * dt, 9 * dt); p.speed = damp(p.speed, sp, 8, dt); let hit = false; p.x += Math.sin(p.h) * p.speed * dt; p.z += Math.cos(p.h) * p.speed * dt; this.world.resolve(p, 0.32, () => { hit = true; }, p.y); p.y = damp(p.y, Math.max(-1.4, this.world.groundH(p.x, p.z)), 14, dt); return hit;
  }
  private aiPed(p: Ped, dt: number) {
    if (p.car) { const v = p.car; p.x = v.x; p.y = v.spec.boat ? v.y + 0.15 : v.y + 0.23; p.z = v.z; if (v.spec.bike) { p.x -= Math.sin(v.h) * 0.25; p.z -= Math.cos(v.h) * 0.25; } p.h = v.h; return; }
    if (p.kx || p.kz) { p.x += p.kx * dt; p.z += p.kz * dt; p.kx = damp(p.kx, 0, 4, dt); p.kz = damp(p.kz, 0, 4, dt); this.world.resolve(p, 0.32); if (Math.abs(p.kx) + Math.abs(p.kz) < 0.1) p.kx = p.kz = 0; }
    if (p.dead) { p.deadT += dt; p.speed = 0; if (p.deadT > 14) p.gone = true; return; } if (p.stun > 0) { p.stun -= dt; p.speed = 0; return; }
    const me = this.me, d = dist2(p, me), toMe = Math.atan2(me.x - p.x, me.z - p.z); p.cool -= dt; p.think -= dt;
    if (p.role === 'friend') { p.speed = 0; return; }
    if (p.role === 'civ') {
      if (p.flee > 0) { p.flee -= dt; if (this.walk(p, toMe + Math.PI + Math.sin(p.id) * 0.5, 5.2, dt)) p.h += 1.3; if (p.flee <= 0) p.wp = null; return; }
      if (!p.wp) p.wp = this.corner(p.block, (p.block[2] + p.block[3]) % 4); if (dist2(p, p.wp) < 1.2) { p.block[2] = (p.block[2] + p.block[3]) % 4; p.wp = this.corner(p.block, (p.block[2] + p.block[3]) % 4); }
      const near = this.cars.some((c) => c.speed > 9 && dist2(c, p) < 7 && !this.world.onRoad(c.x, c.z)); if (near) this.scare(p, 1.5); if (this.walk(p, Math.atan2(p.wp.x - p.x, p.wp.z - p.z), 1.35, dt)) { p.think = 0; if (Math.random() < dt) p.wp = null, p.block[3] = p.block[3] === 1 ? 3 : 1; } return;
    }
    const cop = p.role === 'cop';
    if (cop && !this.stars) { p.alert = false; if (p.think <= 0) { p.think = rand(2, 5); p.wp = { x: p.x + rand(-9, 9), z: p.z + rand(-9, 9) }; } if (p.wp && dist2(p, p.wp) > 1) this.walk(p, Math.atan2(p.wp.x - p.x, p.wp.z - p.z), 1.2, dt); else p.speed = 0; return; }
    if (cop) {
      p.weapon = this.stars > 1 ? 'pistol' : 'fist'; p.acc = 0.2 + this.stars * 0.05 + this.save.level * 0.008; p.dmg = 5 + this.stars * 0.7; p.alert = true;
      if (d > 26) { const c = this.cars.find((q) => q.kind === 'gasht' && !q.driver && !q.dead && dist2(q, p) < 30); if (c) { if (dist2(c, p) < 3.2) { p.car = c; c.driver = p; c.mode = 'chase'; c.siren = true; c.stuck = 0; } else this.walk(p, Math.atan2(c.x - p.x, c.z - p.z), 5.5, dt); return; } if (d > 80) p.gone = true; }
    } else if (!p.alert) { p.speed = 0; if (p.think <= 0) { p.think = 0.5; if (d < 26 && this.world.trace(p.x, p.y + 1.5, p.z, me.x, me.y + 1.4, me.z) > 0.95) for (const f of this.foes) if (dist2(f, p) < 25) f.alert = true; } return; }
    const armed = p.weapon !== 'fist', rg = armed ? 13 + (p.id % 4) * 2 : cop ? 1.1 : 1.3, see = this.world.trace(p.x, p.y + 1.5, p.z, me.x, me.y + 1.3, me.z, 2) > 0.95;
    if (d > rg || !see) { if (this.walk(p, toMe + (see ? 0 : Math.sin(this.t * 0.6 + p.id) * 0.9), cop ? 5.4 : 4.9, dt)) p.h += (p.id % 2 ? 1 : -1) * 5 * dt; }
    else { p.speed = damp(p.speed, 0, 10, dt); p.h += clamp(angDiff(toMe, p.h), -8 * dt, 8 * dt); }
    if (p.cool <= 0 && see && !me.dead) { if (armed && d < 26) { p.cool = rand(0.7, 1.5) * (p.look.size > 1.1 ? 0.45 : 1); p.aim = 1; this.foeShoot(p.x + Math.sin(p.h) * 0.8, p.y + 1.4, p.z + Math.cos(p.h) * 0.8, p.acc, p.dmg); } else if (!armed && d < 1.7 && !me.car) { p.cool = 0.95; p.punch = 1; this.sound.punch(); this.hurtMe(cop ? 3 : p.dmg); } }
  }

  // ───────── player ─────────
  private updatePlayer(dt: number) {
    const p = this.me, k = this.keys, I = this.input, has = (...c: string[]) => c.some((x) => k.has(x)); let mx = I.mx, my = I.my; if (has('KeyD', 'ArrowRight')) mx += 1; if (has('KeyA', 'ArrowLeft')) mx -= 1; if (has('KeyW', 'ArrowUp')) my += 1; if (has('KeyS', 'ArrowDown')) my -= 1;
    this.cool -= dt; this.regen -= dt; if (this.regen < 0 && p.hp < 45) p.hp = Math.min(45, p.hp + 3 * dt); if (I.fire || k.has('KeyF')) this.fire(); this.tgtT -= dt; if (this.tgtT <= 0) { this.tgtT = 0.15; this.findTarget(); }
    const v = p.car;
    if (v) {
      const kbd = has('KeyW', 'ArrowUp') ? 1 : has('KeyS', 'ArrowDown') ? -1 : 0; v.thr = kbd || I.gas; v.st = -clamp((has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + I.mx + I.steer, -1, 1); v.hand = has('Space') || I.hand;
      if (v.st) this.lookT = Math.min(this.lookT, 0.5);
      if (!v.air && Math.abs(v.slip) > 4.5 && v.speed > 9 && !v.spec.boat) this.drift += dt; else if (this.drift > 0 && Math.abs(v.slip) < 2.5) { if (this.drift > 0.7) this.score(this.drift * 60, 'دریفت'); this.drift = 0; }
      if (v.airT > 0.75 && !v.air) { this.score(v.airT * 180, 'پرش'); v.airT = 0; } if (!v.air) v.airT = 0; p.speed = 0; return;
    }
    if (p.stun > 0) return; const l = Math.min(1, Math.hypot(mx, my)); p.swim = this.world.groundH(p.x, p.z) < -1.45 && p.y < -0.7;
    const run = has('ShiftLeft', 'ShiftRight') || I.run, max = p.swim ? 2.6 : run ? 7 : 4.2;
    if (l > 0.12) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), wx = s * my - c * mx, wz = c * my + s * mx, h = Math.atan2(wx, wz); if (p.aim > 0.35) { p.speed = damp(p.speed, max * 0.6 * l, 10, dt); p.x += Math.sin(h) * p.speed * dt; p.z += Math.cos(h) * p.speed * dt; } else { p.h += clamp(angDiff(h, p.h), -11 * dt, 11 * dt); p.speed = damp(p.speed, max * l, 9, dt); p.x += Math.sin(p.h) * p.speed * dt; p.z += Math.cos(p.h) * p.speed * dt; } }
    else p.speed = damp(p.speed, 0, 13, dt);
    this.world.resolve(p, 0.36, undefined, p.swim ? -1.4 : p.y); for (const c of this.cars) { const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > 25) continue; const s = Math.sin(c.h), q = Math.cos(c.h), al = dx * s + dz * q, sd = dx * q - dz * s, hl = c.spec.L / 2 + 0.3, hw = c.spec.W / 2 + 0.3; if (Math.abs(al) < hl && Math.abs(sd) < hw && p.y < c.y + 1.1) { if (hw - Math.abs(sd) < hl - Math.abs(al)) { const m = Math.sign(sd) * hw - sd; p.x += q * m; p.z -= s * m; } else { const m = Math.sign(al) * hl - al; p.x += s * m; p.z += q * m; } } }
    p.x = clamp(p.x, -452, 452); p.z = clamp(p.z, -490, 565); const g = this.world.groundH(p.x, p.z); if (g > p.y + 1.3) { p.x -= Math.sin(p.h) * p.speed * dt * 1.5; p.z -= Math.cos(p.h) * p.speed * dt * 1.5; }
    if (!p.air && (has('Space') || I.jump) && !p.swim) { p.vy = 7; p.air = true; } if (!p.air && p.y - g > 0.6) p.air = true; const fl = Math.max(g, -1.45);
    if (p.air) { p.vy -= 19 * dt; p.y += p.vy * dt; if (p.y <= fl) { if (p.vy < -13) this.hurtMe((-p.vy - 12) * 5, false); p.y = fl; p.vy = 0; p.air = false; } } else p.y = damp(p.y, Math.min(fl, p.y + 1.3), 18, dt);
  }

  private collide(dt: number) {
    const C = this.cars, me = this.me;
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const a = C[i], b = C[j], dx = b.x - a.x, dz = b.z - a.z, R = (a.spec.L + b.spec.L) / 2; if (dx * dx + dz * dz > R * R || Math.abs(a.y - b.y) > 1.6 || (a.speed < 0.05 && b.speed < 0.05)) continue;
      const ra = a.spec.W / 2 + 0.08, rb = b.spec.W / 2 + 0.08, sa = a.spec.L / 2 - ra, sb = b.spec.L / 2 - rb; let bp = 0, bx = 0, bz = 0, bo = 0, bq = 0; const as = Math.sin(a.h), ac = Math.cos(a.h), bs = Math.sin(b.h), bc = Math.cos(b.h);
      for (const o of [-1, 0, 1]) for (const q of [-1, 0, 1]) { const ex = dx + bs * q * sb - as * o * sa, ez = dz + bc * q * sb - ac * o * sa, d = Math.hypot(ex, ez) || 0.01, pen = ra + rb - d; if (pen > bp) { bp = pen; bx = ex / d; bz = ez / d; bo = o * sa; bq = q * sb; } }
      if (bp <= 0) continue; const ma = a.spec.mass, mb = b.spec.mass, tot = ma + mb; a.x -= bx * bp * (mb / tot); a.z -= bz * bp * (mb / tot); b.x += bx * bp * (ma / tot); b.z += bz * bp * (ma / tot);
      const rv = (b.vx - a.vx) * bx + (b.vz - a.vz) * bz; if (rv >= 0) continue; const J = (-1.25 * rv) / (1 / ma + 1 / mb); a.vx -= (bx * J) / ma; a.vz -= (bz * J) / ma; b.vx += (bx * J) / mb; b.vz += (bz * J) / mb; const im = -rv;
      a.h += clamp(bo * (ac * -bx + as * bz) * im * 0.006, -0.06, 0.06); b.h += clamp(bq * (bc * bx - bs * bz) * im * 0.006, -0.06, 0.06);
      if (im > 3) { const dk = clamp((im - 2.5) / 22, 0, 0.55); a.dent(bx, bz, dk * Math.min(1.5, mb / ma)); b.dent(-bx, -bz, dk * Math.min(1.5, ma / mb)); }
      if (im > 4) { const mine = a.player || b.player; this.hurtCar(a, im * 0.75 * (a.player ? 0.6 : 1), b.player); this.hurtCar(b, im * 0.75 * (b.player ? 0.6 : 1), a.player); if (mine) { this.fx.sparks((a.x + b.x) / 2, 0.8, (a.z + b.z) / 2, 8); this.sound.crash(im); this.shake = Math.max(this.shake, im * 0.02); const o = a.player ? b : a; if (o.kind === 'gasht' && o.driver?.role === 'cop' && (a.player ? a : b).vf > 6) this.addHeat(9); if (a.player ? b.panic > -9 : a.panic > -9) o.airT = -1; if (im > 14) this.hurtMe((im - 14) * 1.2, false); } }
    }
    for (const v of C) { if (v.speed < 3.2 || v.spec.boat) continue; const s = Math.sin(v.h), c = Math.cos(v.h); for (const p of this.peds) { if (p.car || p.dead || p.stun > 0.9 || p.giverOf) continue; const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz > 20) continue; if (Math.abs(dx * s + dz * c) < v.spec.L / 2 + 0.3 && Math.abs(dx * c - dz * s) < v.spec.W / 2 + 0.25 && Math.abs(p.y - v.y) < 1.4) { p.stun = 1.7; p.kx = v.vx * 0.9; p.kz = v.vz * 0.9; this.sound.punch(); if (p === me) this.hurtMe(v.speed * 1.6, false); else this.hurtPed(p, v.speed * 3.4, v.player); } } }
    const pv = me.car; if (pv && pv.speed > 17 && !pv.spec.boat) for (const v of C) { if (v === pv || !v.driver || v.speed < 3) continue; const d = dist2(v, pv); if (d < 3.7 && v.airT === 0) v.airT = -0.6; } for (const v of C) if (!v.player && v.airT < 0 && v.airT > -0.95) { v.airT += dt; if (v.airT >= 0) { v.airT = 0; if (pv && pv.speed > 15) this.score(30, 'از بیخ گوشش'); } } else if (!v.player && v.airT <= -0.95) v.airT = 0;
  }

  // ───────── police ─────────
  private updatePolice(dt: number) {
    if (this.stars) {
      this.seen = false; for (const p of this.peds) if (p.role === 'cop' && !p.dead) { const d = dist2(p, this.me); if (d < 26 || (d < 75 && (p.car ? p.car.near : this.world.trace(p.x, p.y + 1.5, p.z, this.me.x, this.me.y + 1.5, this.me.z, 2.5) > 0.95))) { this.seen = true; break; } } if (this.stars >= 4 && this.heli.visible) this.seen = this.seen || this.hiddenT < 6;
      if (this.seen) this.hiddenT = Math.max(0, this.hiddenT - dt * 3); else { this.hiddenT += dt; if (this.hiddenT > 8 + this.stars * 1.2) { const s = this.stars - 1; this.heat = s > 0 ? STAR[s - 1] + 2 : 0; this.stars = s; this.hiddenT = 3; if (!s) { this.score(200, 'فرار موفق'); this.clearCops(); } } }
      this.copT -= dt; const n = this.cars.filter((c) => c.kind === 'gasht' && c.mode === 'chase' && c.driver).length + this.peds.filter((p) => p.role === 'cop' && !p.car && !p.dead).length * 0.5; if (this.copT <= 0) { this.copT = 2.2; if (n < [0, 1, 2, 3, 4, 6][this.stars]) this.spawnChaser('gasht', 'cop'); }
      for (const c of this.cars) if (c.kind === 'gasht' && c.mode === 'traffic' && c.driver?.role === 'cop' && dist2(c, this.me) < 70) { c.mode = 'chase'; c.siren = true; }
    }
    const h = this.heli, on = this.stars >= 4; if (on && !h.visible) { h.visible = true; h.position.set(this.me.x + 90, 50, this.me.z + 60); }
    if (h.visible) { const a = this.t * 0.35, tx = this.me.x + Math.sin(a) * (on ? 17 : 200), tz = this.me.z + Math.cos(a) * (on ? 17 : 200); h.position.x = damp(h.position.x, tx, 0.9, dt); h.position.z = damp(h.position.z, tz, 0.9, dt); h.position.y = damp(h.position.y, on ? 30 : 90, 0.6, dt); h.rotation.y = a + Math.PI / 2; h.getObjectByName('rotor')!.rotation.y += dt * 24; const b = h.getObjectByName('beam')!; b.visible = this.sky.night > 0.3; b.rotation.z = clamp((this.me.x - h.position.x) * 0.01, -0.5, 0.5); if (!on && h.position.y > 85) h.visible = false; if (on && dist2(h.position, this.me) < 30) { this.flagT -= dt; if (this.flagT <= 0) { this.flagT = 1.3; this.foeShoot(h.position.x, h.position.y - 1, h.position.z, 0.24, 5); } } }
    const near = this.stars > 0 && !this.me.dead && this.peds.some((p) => p.role === 'cop' && !p.car && !p.dead && p.stun <= 0 && dist2(p, this.me) < (this.me.car ? 3.2 : 1.8)), slow = this.me.car ? this.me.car.speed < 1.6 : this.me.speed < 2.5; this.bust = near && slow ? this.bust + dt * (this.stars === 1 ? 0.8 : 0.5) : Math.max(0, this.bust - dt); if (this.bust > 1) { this.bust = 0; this.goDown('busted'); }
  }

  // ───────── main loop ─────────
  private loop = (now: number) => {
    if (this.disposed) return; this.raf = requestAnimationFrame(this.loop); const raw = (now - this.last) / 1000; this.last = now; const dt = Math.min(0.05, Math.max(0.001, raw));
    this.fps = damp(this.fps, 1 / Math.max(raw, 0.004), 1.5, dt); this.fpsT += dt;
    const live = this.mode === 'play' || this.mode === 'menu' || this.mode === 'down' || this.mode === 'cutscene'; if (live) this.tick(dt);
    if (this.mode === 'garage' && this.room) {
      this.t += dt; this.room.update(dt, this.w / Math.max(1, this.h), this.t); this.r.toneMappingExposure = 0.82;
      this.r.shadowMap.needsUpdate = false; this.post.renderOther(this.room.scene, this.room.camera, this.t);
    } else { if (this.mode !== 'garage') G.wet.value = this.weather.wet; G.snow.value = this.weather.snowCover; this.draw(live ? dt : 0); }
    this.uiT -= raw; if (this.uiT <= 0) { this.uiT = 0.1; this.emit(); } this.miniT -= raw; if (this.miniT <= 0 && this.mini && this.mode !== 'menu') { this.miniT = 0.05; this.drawMini(); }
  };
  /** Exposed so automated checks can step the simulation without rendering. */
  tick(dt: number) {
    this.t += dt; this.hour += dt / 35; if (this.hour >= 24) { this.hour -= 24; this.dayCount++; }
    this.doy = (300 + this.dayCount * 91.25 + this.hour / 24) % 365.25; this.season = seasonOfDoy(this.doy);
    const me = this.me, f = this.focus(), playing = this.mode === 'play'; const lowT = [10, 13, 18][this.gfx.q], lowP = [12, 18, 28][this.gfx.q];
    if (playing) { this.updatePlayer(dt); this.updateMission(dt); }
    if (this.mode === 'cutscene' && this.cut) { this.tickCut(dt); me.speed = 0; }
    this.objBannerT = Math.max(0, this.objBannerT - dt);
    if (this.card) { this.card.t += dt; if (this.card.t > 5) this.card = null; }
    if (this.mode === 'down') { this.downT -= dt; if (me.car) { me.car.thr = 0; me.car.hand = true; } if (this.downT <= 0) { this.respawn(); return; } }
    for (const v of this.cars) {
      if (v.dead) { v.deadT += dt; v.thr = 0; v.vx = damp(v.vx, 0, 2, dt); v.vz = damp(v.vz, 0, 2, dt); if (v.deadT < 9 && Math.random() < dt * 7 && dist2(v, f) < 90) this.fx.smoke(v.x, v.y + 1, v.z, 0x26221f, 1.2); }
      else if (!v.player) { if (!v.driver) { v.thr = 0; v.st = 0; v.hand = true; } else { v.hand = false; if (v.mode === 'chase') { if (playing) this.aiChase(v, dt); else v.thr = 0; } else if (v.mode === 'traffic') { this.aiTraffic(v, dt); if (v.hostile && v.cops && playing) { v.fireCool -= dt; if (v.fireCool < 0) { v.fireCool = rand(0.8, 1.8); if (dist2(v, me) < 26) this.foeShoot(v.x, v.y + 1.3, v.z, 0.3, 4); } } } } }
      if (v.burn > 0) { v.burn -= dt; if (Math.random() < dt * 40) this.fx.emit(v.x + rand(-0.4, 0.4), v.y + 0.9, v.z + rand(-0.4, 0.4), 0xff8a2c, 0.9, 0.4, 0, 2.5, 0, 0, 0.9); if (v.burn <= 0) { this.explode(v); continue; } } else if (!v.dead && v.hp < v.spec.hp * 0.4 && Math.random() < dt * 9) this.fx.smoke(v.x + Math.sin(v.h) * v.spec.L * 0.4, v.y + 1, v.z + Math.cos(v.h) * v.spec.L * 0.4);
      if (v.speed > 0.03 || v.player || v.thr || v.air || v.spec.boat) {
        const n = dt > 0.022 ? 2 : 1; for (let i = 0; i < n; i++) stepVehicle(v, dt / n, this.world, (im, wx, wz) => { if (wx || wz) v.dent(wx, wz, clamp((im - 4) / 26, 0, 0.55)); if (v.player) { this.hurtCar(v, im * 0.7, false); this.sound.crash(im); this.shake = Math.max(this.shake, im * 0.022); this.fx.sparks(v.x + Math.sin(v.h) * v.spec.L * 0.45, v.y + 0.6, v.z + Math.cos(v.h) * v.spec.L * 0.45, 7); if (im > 15) this.hurtMe((im - 15) * (v.spec.bike ? 3 : 1.2), false); } else if (im > 9) this.hurtCar(v, im * 0.4, false); });
        const lx = clamp(v.x, -450, 450), lz = clamp(v.z, -488, 560); if (lx !== v.x || lz !== v.z) { v.x = lx; v.z = lz; v.vx *= 0.5; v.vz *= 0.5; }
        if (!v.spec.boat && !v.air && Math.abs(v.slip) > 4 && v.speed > 7 && this.world.onRoad(v.x, v.z) && dist2(v, f) < 60) for (const o of [-1, 1]) this.fx.skid(v.x - Math.sin(v.h) * v.spec.wb + Math.cos(v.h) * o * v.spec.track, v.y + 0.045, v.z - Math.cos(v.h) * v.spec.wb - Math.sin(v.h) * o * v.spec.track, Math.atan2(v.vx, v.vz), Math.max(0.3, v.speed * dt * 1.1));
        if (v.spec.boat && v.speed > 5 && Math.random() < dt * 40) this.fx.emit(v.x - Math.sin(v.h) * 3 + rand(-0.7, 0.7), SEA + 0.2, v.z - Math.cos(v.h) * 3 + rand(-0.7, 0.7), 0xe8fffb, 0.6, 0.7, rand(-1, 1), 1.6, rand(-1, 1), 1.2, 0.7, 5);
        if (!v.spec.boat && v.speed > 9 && !this.world.onRoad(v.x, v.z) && Math.max(Math.abs(v.x), Math.abs(v.z)) > 266 && Math.random() < dt * 20) this.fx.smoke(v.x - Math.sin(v.h) * 2, v.y + 0.3, v.z - Math.cos(v.h) * 2, this.weather.snowCover > 0.3 ? 0xe8eef8 : 0xc98a5c, 0.9);
      }
      if (!v.spec.boat && !v.dead && v.y < -1.9) { v.dead = true; v.deadT = 5; if (v.player) { this.exitCar(true); this.toastMsg('ماشین به دریا رفت'); } else if (v.driver) { v.driver.gone = true; v.driver = null; } }
    }
    this.collide(dt); for (const p of this.peds) { if (p === me && !p.car) { if (p.stun > 0) { p.stun -= dt; p.speed = 0; } if (p.kx || p.kz) { p.x += p.kx * dt; p.z += p.kz * dt; p.kx = damp(p.kx, 0, 4, dt); p.kz = damp(p.kz, 0, 4, dt); this.world.resolve(p, 0.36); if (Math.abs(p.kx) + Math.abs(p.kz) < 0.1) p.kx = p.kz = 0; } } else this.aiPed(p, dt); }
    if (playing) { this.updatePolice(dt); this.findPrompt(); this.updatePicks(dt); }
    if (playing || this.mode === 'cutscene') this.updateGiver();
    this.spawnT -= dt; if (this.spawnT <= 0) {
      this.spawnT = 0.25; let tr = 0, pk = 0, cv = 0; for (const v of this.cars) { const d = dist2(v, f); if (v.player || v.mission) continue; if (d > 215 || (v.dead && v.deadT > 22 && d > 45) || (v.deadT > 90 && !v.dead)) { v.deadT = 999; continue; } if (v.mode === 'traffic') tr++; else if (v.mode === 'parked' && !v.dead) pk++; }
      this.cars = this.cars.filter((v) => { if (v.deadT >= 999) { if (v.driver) v.driver.gone = true; return false; } return true; }); for (const p of this.peds) if (p.role === 'civ' && !p.car) { if (dist2(p, f) > 135) p.gone = true; else if (!p.dead) cv++; } this.peds = this.peds.filter((p) => !p.gone || p === me);
      if (tr < lowT) this.spawnTraffic(); if (pk < 9) this.spawnParked(); if (cv < lowP) { this.spawnCiv(); this.spawnCiv(); } if (!this.cars.some((c) => c.kind === 'moj') && f.z > 180) this.cars.push(new Vehicle('moj', -110, 306, 0, SEA));
    }
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 1; this.toastT -= dt; this.stationT -= dt; this.hurt = Math.max(0, this.hurt - dt * 2.2); if (this.lines.length) { this.lineT += dt; if (this.lineT > 1.7 + this.lines[0][1].length * 0.055) { this.lines.shift(); this.lineT = 0; } }
    if (playing) { const d = this.world.district(me); if (d !== this.lastDistrict) { this.lastDistrict = d; this.distT = 3; } this.distT -= dt; }
    // weather, wetness and snow cover
    const sunUp = clamp((this.sky.sunElevation + 3) / 20, 0, 1), wd = this.weather;
    wd.update(dt, this.t, { x: this.cx, y: this.cy, z: this.cz }, this.season, sunUp, this.h * this.dprNow);
    G.wet.value = wd.wet; G.snow.value = wd.snowCover; G.time.value = this.t; G.rain.value = wd.rain;
    if (playing) {
      if (wd.kind !== this.wKind) {
        const was = this.wKind; this.wKind = wd.kind;
        if (wd.kind === 'rain') this.toastMsg('باران شروع شد؛ زمین دارد خیس می‌شود');
        else if (wd.kind === 'storm') this.toastMsg('طوفان رعدوبرق رسید');
        else if (wd.kind === 'snow') this.toastMsg('برف می‌بارد');
        else if (wd.kind === 'clear' && (was === 'rain' || was === 'storm')) this.toastMsg('آسمان باز شد؛ زمین کم‌کم خشک می‌شود');
        else if (wd.kind === 'clear' && was === 'snow') this.toastMsg('برف بند آمد');
        else if (wd.kind === 'cloudy') this.toastMsg('هوا ابری شد');
      }
      if (!this.wasWet && wd.wet > 0.55) { this.wasWet = true; this.toastMsg('زمین خیس شد؛ بازتاب‌ها را ببین'); }
      if (this.wasWet && wd.wet < 0.07) { this.wasWet = false; this.toastMsg('زمین خشک شد'); }
      if (!this.wasSnow && wd.snowCover > 0.4) { this.wasSnow = true; this.toastMsg('برف روی شهر نشست'); }
      if (this.wasSnow && wd.snowCover < 0.05) { this.wasSnow = false; this.toastMsg('برف آب شد'); }
    }
    this.fx.update(dt); const v = me.car; let sir = 0; for (const c of this.cars) if (c.siren && c.driver) sir = Math.max(sir, 1 - dist2(c, me) / 110); const m = this.mode === 'menu';
    this.sound.frame(v && !m ? { v: v.vf, max: v.spec.max, thr: v.thr, boat: !!v.spec.boat, ev: v.kind === 'ev', bike: !!v.spec.bike, truck: v.spec.mass > 2.2 } : null, v && !v.air && !v.spec.boat && !m ? Math.max(0, Math.abs(v.slip) - 3) : 0, m ? 0 : Math.max(0, sir), clamp((f.z - 170) / 110, 0.15, 1));
    this.sound.weather(m ? 0 : wd.rain, m ? 0 : wd.snow, wd.wind.x);
  }
  private updatePicks(dt: number) {
    const me = this.me; this.picks = this.picks.filter((p) => { p.life -= dt; if (p.life < 0) return false; if (Math.abs(p.x - me.x) > 3 || dist2(p, me) > (me.car ? 2.4 : 1.4) || Math.abs(p.y - me.y) > 3) return true; if (p.kind === 'cash') this.money(p.v); else if (p.kind === 'ammo') { this.save.ammo.pistol += p.v; this.sound.click(); } else { this.save.pearls.push(p.idx); this.money(p.v); this.score(200, 'مروارید'); this.toastMsg(`مروارید ${fa(this.save.pearls.length)} از ${fa(this.world.pearls.length)}`); this.persist(); } return false; });
  }

  private updateCamera(dt: number) {
    const c = this.cam; if (this.mode === 'cutscene' && this.cut) { this.cutCamera(dt); return; }
    if (this.mode === 'menu') { const a = this.t * 0.028 + 2.6, x = 10 + Math.sin(a) * 95, z = 205 + Math.cos(a) * 70; c.position.set(x, 30 + Math.sin(this.t * 0.1) * 4, z); c.lookAt(10 - Math.sin(a) * 30, 9, 190 - Math.cos(a) * 60); this.cx = x; this.cy = c.position.y; this.cz = z; return; }
    const p = this.me, v = p.car; this.lookT -= dt;
    this.fleet.cockpit = this.cockpit && this.canCockpit();
    const near = this.fleet.cockpit ? 0.06 : 0.3; if (c.near !== near) { c.near = near; c.updateProjectionMatrix(); }
    if (this.fleet.cockpit && v && v.kind !== 'moj') {
      if (this.lookT <= 0) { this.lookOff = damp(this.lookOff, v.steer * 0.12, 3, dt); this.lookUp = damp(this.lookUp, -0.06, 2, dt); }
      const m = buildCar(v.kind, 0), piv = v.spec.H * 0.32;
      const mat = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(v.pitch, v.h, v.roll, 'YXZ')).setPosition(v.x, v.y, v.z)
        .multiply(new THREE.Matrix4().makeTranslation(0, piv, 0)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(v.bodyPitch, 0, v.bodyRoll))).multiply(new THREE.Matrix4().makeTranslation(0, -piv, 0));
      const eye = new THREE.Vector3(...m.eye).applyMatrix4(mat);
      const dir = new THREE.Vector3(Math.sin(this.lookOff), Math.sin(this.lookUp) - v.pitch * 0.5, Math.cos(this.lookOff)).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.h);
      c.position.copy(eye); c.lookAt(eye.add(dir)); this.yaw = v.h + this.lookOff; this.pitch = 0.2; this.cx = v.x; this.cy = c.position.y; this.cz = v.z; this.camD = 4;
      const fov = this.w < this.h ? 88 : 70; if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); }
      return;
    }
    if (v && this.lookT <= 0 && v.speed > 2) { const h = v.vf < -2 ? v.h + Math.PI : Math.atan2(v.vx * 0.5 + Math.sin(v.h) * v.speed * 0.5, v.vz * 0.5 + Math.cos(v.h) * v.speed * 0.5); this.yaw += angDiff(h, this.yaw) * (1 - Math.exp(-3.4 * dt)); this.pitch = damp(this.pitch, 0.24, 2, dt); } else if (!v && this.touch && this.lookT <= 0 && p.speed > 3 && Math.abs(this.input.mx) > 0.25) this.yaw -= this.input.mx * dt * 0.9;
    const D = (v ? 4.2 + v.spec.L * 0.75 + v.speed * 0.045 : p.aim > 0 ? 3.6 : 4.6) * this.zoom, H = v ? v.spec.H + 0.75 : 1.65, tx = p.x, ty = (v ? v.y : p.swim ? -1.2 : p.y) + H, tz = p.z, cp = Math.cos(this.pitch), dx = -Math.sin(this.yaw) * cp, dy = Math.sin(this.pitch), dz = -Math.cos(this.yaw) * cp;
    const fr = this.world.trace(tx, ty, tz, tx + dx * D, ty + dy * D, tz + dz * D, 0.25), want = Math.max(0.9, D * fr - 0.25); this.camD = want < this.camD ? want : damp(this.camD, want, 4, dt); let x = tx + dx * this.camD, y = ty + dy * this.camD, z = tz + dz * this.camD; y = Math.max(y, Math.max(SEA + 0.4, this.world.groundH(x, z) + 0.35)); if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.8); const k = Math.min(0.5, this.shake) * 0.5; x += rand(-k, k); y += rand(-k, k); z += rand(-k, k); }
    this.cx = x; this.cy = y; this.cz = z; c.position.set(x, y, z); c.lookAt(tx - dx * 2, ty + (v ? 0.1 : 0.05) - dy * 2, tz - dz * 2); const fov = (this.w < this.h ? 76 : 60) + (v ? clamp(v.speed - 15, 0, 25) * 0.45 : 0); if (Math.abs(c.fov - fov) > 0.1) { c.fov = damp(c.fov, fov, 4, Math.max(dt, 0.001)); c.updateProjectionMatrix(); }
  }
  private dummy = new THREE.Object3D(); private kol = new THREE.Color();
  draw(dt: number) {
    if (dt > 0) this.updateCamera(dt); const cam = { x: this.cx, z: this.cz }, t = this.t, me = this.me, play = this.mode !== 'menu'; this.sky.update({ hour: this.hour, doy: this.doy, t, cloud: this.weather.cloud, flash: this.weather.flash, cam: { x: this.cx, y: this.cy, z: this.cz }, fogScale: this.weather.fogScale() });
    this.sky.updateEnv(this.hour, this.weather.cloud, dt || 0.016); if (this.sky.envTexture && this.scene.environment !== this.sky.envTexture) this.scene.environment = this.sky.envTexture;
    this.r.toneMappingExposure = 1.02 + this.sky.night * 0.16; this.post.configure(this.gfx, this.sky.night, this.hour);
    this.post.setSun(this.sky.sunDir, this.sky.sun.intensity, this.weather.cloud);
    const night = this.sky.night, pv = me.car;
    if (pv && night > 0.25 && play && !pv.spec.boat) {
      this.headlight.visible = this.gfx.q >= 1; const sx = Math.sin(pv.h), sz = Math.cos(pv.h);
      this.headlight.position.set(pv.x + sx * pv.spec.L * 0.45, pv.y + pv.spec.H * 0.6, pv.z + sz * pv.spec.L * 0.45);
      this.headlight.target.position.set(pv.x + sx * 24, pv.y + 0.3, pv.z + sz * 24);
      this.headlight.intensity = 260 * night;
    } else this.headlight.visible = false;
    if (night > 0.3 && play && flatCity(me.x, me.z)) { this.aura.visible = this.gfx.q >= 1; this.aura.position.set(me.x, (pv ? pv.y : me.y) + 7, me.z); this.aura.intensity = 15 * night; } else this.aura.visible = false;
    const neonOn = night > 0.2 && this.gfx.q >= 1;
    for (const l of this.neons) { l.visible = neonOn; l.intensity = neonOn ? 220 * night : 0; }
    this.world.update(t, this.sky.night, cam, this.far);
    const hid = this.mode === 'menu' ? this.peds.filter((p) => p !== me) : this.peds; const G_ = (x: number, z: number) => this.world.groundH(x, z); this.crowd.render(hid, dt, G_, cam, Math.min(135, this.far)); this.fleet.render(this.cars, t, this.sky.night, cam, this.far, this.world);
    let b = 0, l = 0; const D = this.dummy, put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: number) => { D.position.set(x, y, z); D.rotation.set(0, t * 1.8, 0); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(i, D.matrix); m.setColorAt(i, this.kol.setHex(hex)); };
    for (const p of this.picks) { if (Math.abs(p.x - cam.x) > 120 || Math.abs(p.z - cam.z) > 120) continue; const y = p.y + 0.55 + Math.sin(t * 2.5 + p.x) * 0.1; if (p.kind === 'pearl') { if (l < 40) put(this.balls, l++, p.x, y + 0.25, p.z, 1, 1, 1, 0xf6f0ff); } else if (b < 50) put(this.boxes, b++, p.x, y, p.z, p.kind === 'cash' ? 0.42 : 0.3, 0.16, 0.24, p.kind === 'cash' ? 0x58b368 : 0xe2a11f); }
    const st = this.mission?.steps[this.si]; if (st?.t === 'collect') for (const p of this.items) if (b < 60) put(this.boxes, b++, p.x, Math.max(SEA + 0.35 + Math.sin(t * 2 + p.x) * 0.1, G_(p.x, p.z) + 0.5), p.z, 1.1, 0.9, 1.1, 0xc99a5e);
    this.boxes.count = b; this.balls.count = l; this.boxes.instanceMatrix.needsUpdate = this.balls.instanceMatrix.needsUpdate = true; if (this.boxes.instanceColor) this.boxes.instanceColor.needsUpdate = true; if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
    const o = this.objective(), mkOn = play && this.mode !== 'cutscene'; if (o.at && mkOn) { const ped = o.at instanceof Ped, car = o.at instanceof Vehicle; this.mk.show(o.at.x, Math.max(SEA, G_(o.at.x, o.at.z)) + 0.05, o.at.z, t, ped ? 0.01 : o.r, o.hex, ped ? 2.2 : car ? (o.at as Vehicle).spec.H + 1.2 : 2.7); } else this.mk.group.visible = false;
    if (mkOn && !this.mission) { const s = this.storySpot(); this.storyMk.show(s.x, 0.17, s.z, t, 1.7); } else this.storyMk.group.visible = false; for (const s of this.shopMks) { const q = this.poiSpot(s.key); if (mkOn && Math.abs(q.x - cam.x) < 120 && Math.abs(q.z - cam.z) < 120) s.m.show(q.x, 0.17, q.z, t, s.key.startsWith('spray') ? 3.4 : 1.3); else s.m.group.visible = false; }
    const tg = this.target, rt = this.reticle; if (play && tg && !tg.dead && this.weapon !== 'fist') { rt.visible = true; rt.position.set(tg.x, tg.y + 1.1, tg.z); rt.quaternion.copy(this.cam.quaternion); rt.rotateZ(t * 1.5); rt.scale.setScalar(tg instanceof Ped ? 1.4 : 3); } else rt.visible = false;
    if (me.car && play && !me.car.spec.boat && !me.car.spec.bike) this.fleet.reflect(this.r, this.scene, me.car);
    this.r.shadowMap.needsUpdate = true;
    this.post.render(this.weather.wet, this.weather.flash + this.weather.snow * 0.0, t);
  }

  // ───────── maps ─────────
  private route() { const o = this.objective(); return o.at ?? this.wayp ?? (this.mission ? null : this.storySpot()); }
  private blips(): { p: P2; c: string; r: number; edge?: boolean }[] {
    const out: { p: P2; c: string; r: number; edge?: boolean }[] = []; const col: Record<string, string> = { guns: '#ff6a3d', hospital: '#37d0c0', snack: '#7bd05a', tailor: '#ff78b8', spray1: '#5ab2ff', spray2: '#5ab2ff', home: '#fff6dd' }; for (const s of this.shopMks) out.push({ p: this.poiSpot(s.key), c: col[s.key], r: 4 });
    for (const p of this.peds) if (p.role === 'cop' && !p.dead && this.stars) out.push({ p, c: Math.floor(this.t * 4) % 2 ? '#ff4433' : '#4a9cff', r: 3 }); else if (p.role === 'thug' && !p.dead) out.push({ p, c: '#ff4433', r: 3.5 }); if (this.wayp) out.push({ p: this.wayp, c: '#ff78b8', r: 5, edge: true }); if (!this.mission) out.push({ p: this.storySpot(), c: '#ffc93c', r: 6, edge: true }); const o = this.objective(); if (o.at) { if (this.mission?.steps[this.si].t === 'collect') for (const p of this.items) out.push({ p, c: '#ffc93c', r: 4 }); out.push({ p: o.at, c: '#' + o.hex.toString(16).padStart(6, '0'), r: 6, edge: true }); } return out;
  }
  private drawMini() {
    const cv = this.mini!, g = cv.getContext('2d')!, S = cv.width, me = this.me, W = this.world, sc = (S / 200) * (me.car ? 1.15 - Math.min(0.35, me.car.speed * 0.012) : 1.45); this.gpsT -= 0.05; const tgt = this.route(); if (this.gpsT <= 0) { this.gpsT = 0.8; this.gps = tgt && tgt.z < 275 && dist2(tgt, me) > 45 ? W.path(W.nearestNode(me).id, W.nearestNode(tgt).id).map((i) => W.nodes[i]) : []; if (this.wayp && dist2(this.wayp, me) < 9) this.wayp = null; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#176f7c'; g.fillRect(0, 0, S, S); const rot = this.yaw - Math.PI; g.translate(S / 2, S * 0.56); g.scale(sc, sc); g.rotate(rot); g.translate(-me.x, -me.z); g.drawImage(W.map, W.mapX0, W.mapZ0);
    if (this.gps.length && tgt) { g.strokeStyle = this.mission ? '#ffc93c' : '#ff78b8'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); let P = this.gps; if (P.length > 1 && dist2(me, P[1]) < dist2(P[0], P[1])) P = P.slice(1); if (P.length > 1 && dist2(tgt, P[P.length - 2]) < dist2(P[P.length - 1], P[P.length - 2])) P = P.slice(0, -1); g.moveTo(me.x, me.z); for (const n of P) g.lineTo(n.x, n.z); g.lineTo(tgt.x, tgt.z); g.stroke(); }
    g.setTransform(1, 0, 0, 1, 0, 0); const cs = Math.cos(rot), sn = Math.sin(rot); for (const b of this.blips()) { let x = (b.p.x - me.x) * sc, y = (b.p.z - me.z) * sc; [x, y] = [x * cs - y * sn, x * sn + y * cs]; const lx = S / 2 - 9; if (b.edge) { const k = Math.min(1, lx / Math.max(1, Math.abs(x)), (y > 0 ? S * 0.44 - 9 : S * 0.56 - 9) / Math.max(1, Math.abs(y))); x *= k; y *= k; } else if (Math.abs(x) > lx + 9 || y > S * 0.46 || y < -S * 0.58) continue; g.fillStyle = '#14233b'; g.beginPath(); g.arc(x + S / 2, y + S * 0.56, b.r * (S / 200) + 1.5, 0, 7); g.fill(); g.fillStyle = b.c; g.beginPath(); g.arc(x + S / 2, y + S * 0.56, b.r * (S / 200), 0, 7); g.fill(); }
    g.save(); g.translate(S / 2, S * 0.56); g.rotate(rot + Math.PI - (me.car?.h ?? me.h)); const u = S / 200; g.fillStyle = '#fff6dd'; g.strokeStyle = '#14233b'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(0, -9 * u); g.lineTo(6.5 * u, 7 * u); g.lineTo(0, 3.5 * u); g.lineTo(-6.5 * u, 7 * u); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  drawBig(cv: HTMLCanvasElement) { const g = cv.getContext('2d')!, W = this.world, k = cv.width / W.mapW; g.setTransform(k, 0, 0, k, 0, 0); g.drawImage(W.map, 0, 0); g.translate(-W.mapX0, -W.mapZ0); for (const b of this.blips()) { g.fillStyle = '#14233b'; g.beginPath(); g.arc(b.p.x, b.p.z, b.r * 2 + 3, 0, 7); g.fill(); g.fillStyle = b.c; g.beginPath(); g.arc(b.p.x, b.p.z, b.r * 2, 0, 7); g.fill(); } g.translate(this.me.x, this.me.z); g.rotate(Math.PI - (this.me.car?.h ?? this.me.h)); g.fillStyle = '#fff6dd'; g.strokeStyle = '#14233b'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -18); g.lineTo(13, 14); g.lineTo(0, 7); g.lineTo(-13, 14); g.closePath(); g.stroke(); g.fill(); }

  private snap(): Hud {
    const v = this.me.car, s = this.save, o = this.objective(), st = this.mission?.steps[this.si], h = Math.floor(this.hour), mi = Math.floor((this.hour % 1) * 60), wd = this.weather, b = this.brief, idx = b ? STORY.indexOf(b.m) : -1;
    return {
      mode: this.mode, hp: Math.max(0, this.me.hp), armor: this.armor, money: s.money, score: s.score, high: s.high, combo: this.combo, comboT: Math.max(0, this.comboT / 6), stars: this.stars, hidden: this.stars > 0 && !this.seen, clock: fa(`${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`), weapon: this.weapon, ammo: s.ammo[this.weapon], inCar: !!v, boat: !!v?.spec.boat, speed: v ? Math.round(v.speed * 3.6) : 0, carName: v?.spec.name ?? '', carHp: v ? v.hp / v.spec.hp : 1, district: this.distT > 0 ? this.lastDistrict : '', objective: o.text, timer: st?.t === 'survive' ? this.surv : this.timer, line: this.lines[0] ?? null, pops: [...this.pops], prompt: this.prompt, canEnter: !v && !!this.nearCar(), level: s.level, missionTitle: this.mission?.title ?? this.nextMission().title, inMission: !!this.mission, down: this.down, result: this.result, shop: this.shop, station: this.sound.stationName(), stationT: v ? this.stationT : 0, pearls: s.pearls.length, pearlMax: this.world.pearls.length, hurt: this.hurt, toast: this.toastT > 0 ? this.toast : '', taxi: v?.kind === 'taxi' && (!this.mission || this.side), progress: this.bust, swimming: this.me.swim, muted: this.sound.muted, outfit: s.outfit, armed: { ...s.ammo },
      night: this.sky.night, cut: this.cut ? (() => { const c = this.cut!, i = Math.min(c.i, c.lines.length - 1), l = c.lines[i], ci = this.chapterInfo(c.m); return { who: l[0], text: l[1], i, n: c.lines.length, t: c.t, dur: this.lineDur(l), title: c.m.title, giver: c.m.giver, chapter: ci.act ? `${ci.chapter} · ${ci.act}` : 'سفارش آزاد', fade: Math.max(c.fade, c.out ? Math.min(1, c.out / 0.5) : 0), total: c.total }; })() : null,
      guide: this.mode === 'guide' ? this.guide : null, ctl: { ...this.ctl }, objBanner: this.objBannerT > 0 ? o.text : '', mobile: this.touch,
      garage: this.mode === 'garage' && this.room ? { ...this.room.state } : null, cockpit: this.cockpit && this.canCockpit(), canCockpit: this.canCockpit(),
      weather: wd.kind, weatherName: WEATHER_NAME[wd.kind], weatherMode: this.gfx.weather as WeatherMode, season: this.season, seasonName: SEASON_NAMES[this.season], day: this.dayCount + 1, wet: wd.wet, snow: wd.snowCover, flash: wd.flash, fps: Math.round(this.fps), gfx: { ...this.gfx },
      brief: b ? { m: b.m, title: b.title, giver: b.giver, brief: b.brief, pay: b.pay, act: idx >= 0 ? ACTS[Math.floor(idx / 3)] : '', chapter: idx >= 0 ? `فصل ${fa(Math.floor(idx / 3) + 1)} از ${fa(ACTS.length)}` : 'سفارش آزاد', idx, ...(b as object) } as Brief : null,
      card: this.card ? { ...this.card } : null,
    };
  }
}
