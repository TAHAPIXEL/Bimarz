import { memo } from 'react';
import { WEAPONS, type Game, type Hud as H } from '../game/engine';
import { fa, faNum, faTime } from '../game/util';
import { Icon, Khatam, WeatherGlyph } from './icons';

const HINT_FOOT: [string, string][] = [['WASD', 'حرکت'], ['Shift', 'دویدن'], ['E', 'سوار / صحبت'], ['کلیک', 'شلیک'], ['M', 'نقشه'], ['G', 'راهنما']];
const HINT_CAR: [string, string][] = [['W/S', 'گاز / ترمز'], ['A/D', 'فرمان'], ['Space', 'ترمز دستی'], ['E', 'پیاده'], ['V', 'کابین'], ['G', 'راهنما']];

const Mini = memo(function Mini({ game, touch }: { game: Game; touch: boolean }) {
  return <canvas width={300} height={300} ref={(c) => { game.mini = c; }} className="block w-full rounded-lg" style={{ height: touch ? 'clamp(84px,25vh,118px)' : 168, objectFit: 'cover' }} />;
});
function Bar({ v, c, label }: { v: number; c: string; label: string }) {
  return <div role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className="h-2 flex-1 overflow-hidden rounded-sm bg-night/80"><div className="h-full rounded-sm" style={{ width: `${v}%`, background: c, transition: 'width .2s linear' }} /></div>;
}
function Card({ card }: { card: NonNullable<H['card']> }) {
  const o = card.t < 0.55 ? card.t / 0.55 : card.t > 4.2 ? Math.max(0, (5 - card.t) / 0.8) : 1;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center" style={{ opacity: o, background: 'radial-gradient(60% 50% at 50% 50%, rgb(18 33 58 / .55), transparent 75%)' }} aria-hidden="true">
      <div className="text-center" style={{ transform: `translateY(${(1 - o) * 14}px)` }}>
        <p className="num m-0 font-display text-[clamp(18px,2.4vw,26px)] text-saffron">{card.chapter}</p>
        <h2 className="m-0 font-display text-[clamp(46px,8vw,92px)] font-normal leading-[.95]">{card.act}</h2>
        <div className="mx-auto my-2 h-[3px] w-28 bg-saffron" />
        <p className="m-0 text-[clamp(16px,2.2vw,22px)] font-bold">{card.title}</p>
      </div>
    </div>
  );
}

export function Hud({ h, game, touch }: { h: H; game: Game; touch: boolean }) {
  const low = h.timer > 0 && h.timer < 10;
  return (
    <div className="safe pointer-events-none absolute inset-0">
      <div className="relative h-full">
        {/* map and vitals */}
        <div className={`absolute left-0 ${touch ? 'top-0 w-[clamp(110px,19vw,158px)]' : 'bottom-0 w-[236px]'}`}>
          <button type="button" aria-label="باز کردن نقشه" onClick={() => game.setMode('map')} className="pointer-events-auto block w-full rounded-[11px] border-2 border-lime/25 bg-night p-[3px] shadow-lg"><Mini game={game} touch={touch} /></button>
          <div className="mt-1.5 flex gap-1.5"><Bar v={h.hp} c={h.hp < 30 ? '#ff5a3c' : '#6fcf62'} label="سلامت" />{h.armor > 0 && <Bar v={h.armor} c="#8fc7ff" label="زره" />}</div>
          {h.inCar && <div className="ink mt-1 flex items-baseline justify-between text-sm font-bold"><span>{h.carName}</span><span className="num"><b className="font-display text-xl font-normal">{fa(h.speed)}</b> ک‌م</span></div>}
          {h.inCar && <div className="mt-1 flex"><Bar v={h.carHp * 100} c={h.carHp < 0.35 ? '#ff5a3c' : '#ffc93c'} label="سلامت خودرو" /></div>}
          <div className="ink mt-1 text-[10px] opacity-70">نقشهٔ سن‌آندرس · نسخهٔ ۸</div>
        </div>

        {/* score, money, weather, wanted */}
        <div className="absolute right-0 top-0 flex items-start gap-2.5">
          <button type="button" title="مکث (Esc)" aria-label="مکث و تنظیمات" onClick={() => game.setMode('paused')} className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-xl border border-lime/20 bg-night/80"><Icon n="pause" s={21} /></button>
          <button type="button" aria-label="راهنمای کنترل‌ها" title="راهنمای کنترل‌ها (G)" onClick={() => game.openGuide(h.inCar ? 'car' : 'foot')} className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-xl border border-lime/20 bg-night/80"><Icon n="help" s={22} /></button>
          {h.canCockpit && <button title="نمای داخل کابین (V)" type="button" aria-label="نمای داخل کابین" aria-pressed={h.cockpit} onClick={() => game.toggleCockpit()} className={`pointer-events-auto grid size-11 shrink-0 place-items-center rounded-xl border border-lime/20 ${h.cockpit ? 'bg-gulf text-night' : 'bg-night/80'}`}><Icon n="eye" s={22} /></button>}
          <div className="ink flex flex-col items-end text-right">
            <div className="flex items-baseline gap-2"><span className="num font-display text-[clamp(26px,5vw,36px)] leading-none">{faNum(h.score)}</span><span className="num text-sm font-bold text-[#8ff0a4]">{faNum(h.money)} سکه</span></div>
            <div className="num mt-0.5 flex items-center gap-1.5 text-xs font-bold"><span>{h.clock}</span><span className="text-lime/50">|</span><span>مرحلهٔ {fa(h.level)}</span>{h.inMission && <><span className="text-lime/50">|</span><span className="text-saffron">{h.missionTitle}</span></>}</div>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-bold"><WeatherGlyph k={h.weather} wet={h.wet} snow={h.snow} s={18} /><span>{h.weatherName} · {h.seasonName} · روز {fa(h.day)}</span></div>
            {(h.wet > 0.12 || h.snow > 0.12) && <div className="mt-0.5 text-xs font-bold text-[#9fd4ff]">{h.snow > 0.12 ? `برف روی زمین ${fa(Math.round(h.snow * 100))}٪` : `زمین خیس ${fa(Math.round(h.wet * 100))}٪`}</div>}
            <div className={`mt-1.5 flex ${h.hidden ? 'blink' : ''}`} role="img" aria-label={`سطح تعقیب ${fa(h.stars)} از ۵`}>{[1, 2, 3, 4, 5].map((i) => <Khatam key={i} on={i <= h.stars} s={touch ? 21 : 26} />)}</div>
            <div className="num mt-1 flex items-center gap-1.5 rounded-lg bg-night/45 px-2 py-0.5 text-sm font-bold"><Icon n={h.weapon === 'fist' ? 'fist' : 'fire'} s={17} />{WEAPONS[h.weapon].name}{h.weapon !== 'fist' && <span className="text-lime/80">{fa(h.ammo)}</span>}{h.combo > 1 && <span className="font-display text-xl leading-none text-saffron">×{fa(h.combo)}</span>}</div>
            {h.combo > 1 && <div className="mt-1 h-1 rounded bg-saffron" style={{ width: `${h.comboT * 64}px` }} />}
          </div>
        </div>

        {/* objective */}
        <div className="absolute inset-x-0 top-0 mx-auto flex w-[min(44vw,430px)] flex-col items-center text-center max-[560px]:top-[150px] max-[560px]:w-[86vw]">
          {h.timer > 0 && <div className={`ink num font-display text-4xl leading-none ${low ? 'text-[#ff7a5c]' : ''}`}>{faTime(h.timer)}</div>}
          {h.objBanner && <div className="obj-banner mt-1 rounded-xl border-2 border-saffron bg-night/90 px-4 py-2 shadow-2xl"><p className="m-0 text-xs font-bold text-saffron">هدف تو</p><p className="m-0 font-display text-[clamp(20px,3.2vw,30px)] font-normal leading-snug">{h.objBanner}</p></div>}
          {h.objective && !h.objBanner && <div className="mt-1 rounded-lg border border-saffron/30 bg-night/80 px-3 py-1.5 text-[14px] font-bold leading-snug text-saffron shadow-lg">{h.objective}</div>}
          {!h.inMission && h.district && <div className="ink font-display text-3xl">{h.district}</div>}
          {h.stationT > 0 && <div className="ink mt-1 text-base font-bold">رادیو: {h.station}</div>}
          <div className="mt-2 flex flex-col items-center gap-0.5">{h.pops.map((p) => <div key={p.id} className="pop ink num text-base font-bold">{p.text} <span className="text-saffron">+{faNum(p.pts)}</span></div>)}</div>
        </div>

        {/* subtitles and prompts */}
        <div className={`absolute inset-x-0 mx-auto flex flex-col items-center gap-2 text-center ${touch ? 'bottom-1 w-[min(40vw,460px)] max-[640px]:bottom-[264px] max-[640px]:w-[90vw]' : 'bottom-4 w-[min(560px,46vw)]'}`}>
          {h.toast && <div className="max-w-full rounded-lg bg-lime px-3 py-1 text-sm font-bold text-night shadow-lg">{h.toast}</div>}
          {h.prompt && <button type="button" onClick={() => game.action()} className="pointer-events-auto rounded-lg bg-saffron px-4 py-2.5 text-[15px] font-bold text-night shadow-lg">{h.prompt}{!touch && <kbd className="mr-2 rounded bg-night px-1.5 py-0.5 text-xs text-lime">E</kbd>}</button>}
          {!touch && !h.prompt && h.canEnter && <div className="ink text-sm font-semibold"><kbd className="rounded bg-night px-1.5 py-0.5">E</kbd> سوار شو</div>}
          {!touch && h.taxi && !h.inMission && <div className="ink text-sm font-semibold"><kbd className="rounded bg-night px-1.5 py-0.5">T</kbd> شروع شیفت تاکسی</div>}
          {h.progress > 0.1 && <div className="w-44 rounded-lg bg-night/85 p-1.5"><div className="h-2 overflow-hidden rounded-sm bg-night"><div className="h-full bg-ochre" style={{ width: `${Math.min(100, h.progress * 100)}%` }} /></div><span className="text-xs font-bold">در حال بازداشت</span></div>}
          {!touch && !h.line && <div className="flex flex-wrap justify-center gap-1.5 opacity-80">{(h.inCar ? HINT_CAR : HINT_FOOT).map(([k, v]) => <span key={k} className="rounded-md bg-night/70 px-1.5 py-0.5 text-[11px] font-semibold"><kbd className="ml-1 rounded bg-lime/90 px-1 text-night"><bdi>{k}</bdi></kbd>{v}</span>)}</div>}
          {h.line && <p className="m-0 max-w-full rounded-xl bg-night/60 px-4 py-1.5 text-[clamp(15px,2vw,19px)] font-semibold leading-relaxed"><span className="text-gulf">{h.line[0]}: </span>{h.line[1]}</p>}
        </div>
      </div>
      {h.flash > 0.02 && <div className="absolute inset-0" style={{ background: '#dfe8ff', opacity: Math.min(0.34, h.flash * 0.3) }} />}
      <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 ${60 + h.hurt * 80}px rgb(200 40 25 / ${Math.max(h.hurt * 0.75, h.hp < 25 ? 0.4 : 0)})` }} />
      {h.card && <Card card={h.card} />}
    </div>
  );
}
