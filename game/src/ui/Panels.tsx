import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Game, Hud } from '../game/engine';
import { ACTS, STORY } from '../game/missions';
import { OUTFITS } from '../game/people';
import { GFX_LABELS } from '../game/post';
import { fa, faNum } from '../game/util';
import { WEATHER_NAME, type WeatherMode } from '../game/weather';
import { Icon, WeatherGlyph } from './icons';

export function Shade({ children, label, solid }: { children: ReactNode; label: string; solid?: boolean }) {
  return <div role="dialog" aria-modal="true" aria-label={label} className={`safe absolute inset-0 z-30 overflow-y-auto ${solid ? 'bg-night/95' : 'bg-night/78 backdrop-blur-[3px]'}`}><div className="flex min-h-full w-full items-center justify-center">{children}</div></div>;
}
const KEYS = [['W A S D', 'حرکت و رانندگی'], ['ماوس', 'چرخش دوربین'], ['کلیک یا F', 'مشت و شلیک'], ['E', 'سوار، پیاده، تعامل'], ['Space', 'پرش یا ترمز دستی'], ['Shift', 'دویدن'], ['Q یا 1 تا 4', 'تعویض سلاح'], ['R', 'ایستگاه رادیو'], ['H', 'بوق'], ['T', 'شیفت تاکسی'], ['M', 'نقشه'], ['C', 'فاصلهٔ دوربین'], ['V', 'نمای داخل کابین'], ['P یا Esc', 'مکث']];
export function Help({ touch }: { touch: boolean }) {
  return touch ? (
    <ul className="m-0 list-none space-y-1.5 p-0 text-[15px] leading-relaxed">
      <li>سمت چپ صفحه: راه رفتن و فرمان. تا لبه بکشی، می‌دود.</li><li>سمت راست صفحه: کشیدن برای چرخاندن دوربین.</li><li>دکمهٔ زرد خودرو: سوار شدن. دکمه‌های گاز و ترمز بعدش ظاهر می‌شوند.</li><li>لمس نقشهٔ کوچک: نقشهٔ کامل و مسیریابی.</li><li>دکمهٔ چشم هنگام رانندگی: نمای داخل کابین.</li><li>ستاره‌ها چشمک می‌زنند؟ یعنی پلیس نمی‌بیندت. پنهان بمان.</li><li>در تنظیمات گرافیک، آب‌وهوا را دستی هم می‌شود عوض کرد: باران، طوفان یا برف.</li>
    </ul>
  ) : (
    <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">{KEYS.map(([k, v]) => <div key={k} className="flex items-center justify-between gap-3"><dt className="rounded bg-dusk px-2 py-0.5 font-bold"><bdi>{k}</bdi></dt><dd className="m-0">{v}</dd></div>)}</dl>
  );
}
/** Compact segmented control used all over the settings panel. */
function Seg<T extends string | number>({ opts, val, set, label }: { opts: [T, string][]; val: T; set: (v: T) => void; label: string }) {
  return <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>{opts.map(([v, n]) => <button key={String(v)} type="button" aria-pressed={val === v} onClick={() => set(v)} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-bold transition-colors ${val === v ? 'bg-lime text-night' : 'bg-dusk/80 text-lime hover:bg-dusk'}`}>{n}</button>)}</div>;
}
function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <div className="rounded-xl border border-lime/12 bg-night/45 p-3"><div className="mb-2 flex items-baseline justify-between gap-3"><span className="text-sm font-bold">{title}</span>{hint && <span className="text-xs text-lime/60">{hint}</span>}</div>{children}</div>;
}

export function Settings({ h, game }: { h: Hud; game: Game }) {
  const g = h.gfx, q = g.q;
  const wx: [WeatherMode, string][] = [['auto', 'خودکار'], ['clear', 'آفتابی'], ['cloudy', 'ابری'], ['rain', 'بارانی'], ['storm', 'طوفان'], ['snow', 'برفی']];
  return (
    <div className="space-y-2.5">
      <Row title="کیفیت کلی" hint={`${fa(h.fps)} فریم بر ثانیه`}>
        <Seg label="کیفیت کلی" val={q} set={(v) => game.setGfx({ q: v })} opts={GFX_LABELS.map((n, i) => [i, n] as [number, string])} />
        <p className="m-0 mt-2 text-xs leading-relaxed text-lime/65">{['سبک: بدون پس‌پردازش، برای گوشی‌های ضعیف.', 'متعادل: سایه و بلوم روشن، مناسب بیشتر گوشی‌ها.', 'بالا: سایه‌های نرم، بازتاب خیس و جزئیات بیشتر.', 'حداکثر: بهترین حالت برای رایانه؛ بازتاب‌ها با کیفیت بالاتر و رزولوشن بیشتر.'][q]}</p>
      </Row>
      <Row title="افکت‌ها" hint="قابل تغییر مستقل">
        <div className="flex flex-wrap gap-1.5">
          {([['bloom', 'درخشش و بلوم'], ['refl', 'بازتاب زمین خیس'], ['shadows', 'سایه‌های خورشید']] as ['bloom' | 'refl' | 'shadows', string][]).map(([k, n]) => (
            <button key={k} type="button" disabled={q === 0} aria-pressed={g[k] && q > 0} onClick={() => game.setGfx({ [k]: !g[k] })} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-bold transition-colors disabled:opacity-40 ${g[k] && q > 0 ? 'bg-gulf text-night' : 'bg-dusk/80 text-lime'}`}>{n}{g[k] && q > 0 ? ' ✓' : ''}</button>
          ))}
        </div>
      </Row>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Row title="وضوح تصویر" hint={`${fa(Math.round(g.scale * 100))}٪`}>
          <input type="range" min={60} max={125} step={5} value={Math.round(g.scale * 100)} onChange={(e) => game.setGfx({ scale: +e.target.value / 100 })} className="w-full accent-saffron" aria-label="وضوح تصویر" />
          <p className="m-0 mt-1 text-xs text-lime/60">کمتر = سریع‌تر، بیشتر = واضح‌تر. اگر فریم پایین آمد، خودکار هم کم می‌شود.</p>
        </Row>
        <Row title="آب‌وهوا" hint={`اکنون: ${h.weatherName}`}>
          <Seg label="آب‌وهوا" val={g.weather as WeatherMode} set={(v) => game.setGfx({ weather: v })} opts={wx} />
        </Row>
      </div>
      <p className="m-0 text-xs leading-relaxed text-lime/60">نورپردازی، آسمان و خورشید بر پایهٔ ساعت و فصل محاسبه می‌شوند. بازتاب زمین خیس با یک دوربین آینه‌ای و رندر مجدد صحنه ساخته می‌شود و متریال‌ها از نور محیطی PBR استفاده می‌کنند؛ این کار ری‌تریسینگ سخت‌افزاری نیست.</p>
    </div>
  );
}

export function StoryRecap({ h }: { h: Hud }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><h3 className="m-0 font-display text-2xl font-normal">داستان نوا تا اینجا</h3><span className="text-xs text-lime/60">مرحلهٔ {fa(h.level)} از {fa(STORY.length)}{h.level > STORY.length ? ' · سفارش‌های آزاد' : ''}</span></div>
      {ACTS.map((act, a) => (
        <div key={act} className="rounded-xl border border-lime/12 bg-night/45 p-3">
          <div className="mb-1.5 flex items-center gap-2"><span className="grid size-6 place-items-center rounded-md bg-saffron font-display text-base text-night">{fa(a + 1)}</span><b className="font-display text-xl font-normal">{act}</b></div>
          <ol className="m-0 list-none space-y-1.5 p-0">
            {STORY.slice(a * 3, a * 3 + 3).map((m, i) => {
              const idx = a * 3 + i, done = idx < h.level - 1, cur = idx === h.level - 1;
              return <li key={m.title} className={`rounded-lg px-2.5 py-1.5 text-sm leading-relaxed ${cur ? 'bg-saffron/15 ring-1 ring-saffron/40' : done ? '' : 'opacity-50'}`}>
                <div className="flex items-baseline justify-between gap-2"><b>{`${fa(a + 1)}.${fa(i + 1)} ${m.title}`}</b><span className="text-xs text-lime/55">{cur ? 'مأموریت بعدی' : done ? `از ${m.giver}` : 'قفل'}</span></div>
                {done && m.recap && <p className="m-0 mt-0.5 text-xs text-lime/70">{m.recap}</p>}
                {cur && <p className="m-0 mt-0.5 text-xs text-saffron/90">{m.brief}</p>}
              </li>;
            })}
          </ol>
        </div>
      ))}
      <div className="rounded-xl border border-lime/12 bg-night/45 p-3 text-sm leading-relaxed"><b className="text-gulf">آدم‌ها: </b>ننه‌گلاب (چای‌خانه) · بهروز (تعمیرگاه) · دکتر صدف (رادیو نیمروز) · کاکل (خبرچین) · شاه‌ماهی (صاحب بارهای کویر)</div>
    </div>
  );
}

export function Pause({ h, game, touch }: { h: Hud; game: Game; touch: boolean }) {
  const [tab, setTab] = useState<'main' | 'gfx' | 'story' | 'help'>('main');
  const tabs: ['main' | 'gfx' | 'story' | 'help', string, string][] = [['main', 'مکث', 'pause'], ['gfx', 'گرافیک', 'gear'], ['story', 'داستان', 'book'], ['help', 'راهنما', 'map']];
  return (
    <Shade label="مکث">
      <div className="w-full max-w-3xl">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="m-0 ml-2 font-display text-4xl font-normal leading-none">مکث</h2>
          {tabs.map(([k, n, ic]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3.5 text-sm font-bold transition-colors ${tab === k ? 'bg-lime text-night' : 'bg-dusk/80 text-lime hover:bg-dusk'}`}><Icon n={ic} s={17} />{n}</button>)}
        </div>
        {tab === 'main' && <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
          <div className="flex flex-col gap-2">
            <button autoFocus type="button" className="btn main" onClick={() => game.setMode('play')}>ادامه</button>
            <button type="button" className="btn" onClick={() => game.setMode('map')}>نقشه</button>
            <button type="button" className="btn" onClick={() => game.openGarage()}>نمایشگاه خودرو</button>
            <button type="button" className="btn" onClick={() => setTab('gfx')}>تنظیمات گرافیک</button>
            <button type="button" className="btn" onClick={() => game.toggleMute()}>{h.muted ? 'روشن کردن صدا' : 'قطع صدا'}</button>
            <button type="button" className="btn" onClick={() => game.toMenu()}>ذخیره و خروج</button>
          </div>
          <div className="space-y-3 text-[15px] leading-relaxed">
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm"><span className="num">مرحلهٔ {fa(h.level)}</span><span className="num">امتیاز {faNum(h.score)}</span><span className="num">مروارید {fa(h.pearls)} از {fa(h.pearlMax)}</span><span className="num">بهترین {faNum(h.high)}</span></div>
            <div className="flex items-center gap-2 rounded-xl bg-night/45 p-3"><WeatherGlyph k={h.weather} wet={h.wet} snow={h.snow} s={30} /><div className="text-sm"><b>{h.weatherName}</b> · {h.seasonName} · روز {fa(h.day)} · ساعت {h.clock}<div className="text-xs text-lime/65">{h.snow > 0.05 ? `برف روی زمین ${fa(Math.round(h.snow * 100))}٪` : h.wet > 0.05 ? `خیسی زمین ${fa(Math.round(h.wet * 100))}٪` : 'زمین خشک است'}</div></div></div>
            <p className="m-0 text-lime/75">مأموریت بعدی: <b className="text-saffron">{h.missionTitle}</b>{h.level <= STORY.length ? ' — دایرهٔ زرد روی نقشه و نشانگر بالای سرت آن را نشان می‌دهد.' : ' — سفارش آزاد از بهروز، صدف یا ننه‌گلاب.'}</p>
          </div>
        </div>}
        {tab === 'gfx' && <Settings h={h} game={game} />}
        {tab === 'story' && <StoryRecap h={h} />}
        {tab === 'help' && <div className="space-y-3"><div className="flex flex-wrap items-center gap-2 rounded-xl bg-night/45 p-3"><span className="text-sm font-bold">فرمان لمسی:</span><Seg label="روش فرمان" val={h.ctl.steer} set={(v) => game.setCtl({ steer: v })} opts={[['stick', 'جوی‌استیک'], ['buttons', 'دکمهٔ چپ و راست']]} /></div><Help touch={touch} /><p className="m-0 text-sm leading-relaxed text-lime/70">شب و روز واقعی است: خورشید و ماه بر اساس ساعت و فصل می‌چرخند، هوا ابری و بارانی و برفی می‌شود و زمین بعد از باران خیس می‌ماند تا کم‌کم خشک شود.</p></div>}
      </div>
    </Shade>
  );
}

export function Briefing({ h, game, touch }: { h: Hud; game: Game; touch: boolean }) {
  const b = h.brief; if (!b) return null;
  const total = STORY.length, actNo = b.idx >= 0 ? Math.floor(b.idx / 3) + 1 : 0;
  return (
    <Shade label="خلاصهٔ مأموریت">
      <div className="w-full max-w-xl rounded-2xl border border-lime/15 bg-dusk/95 p-5 shadow-2xl">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="rounded-md bg-saffron px-2.5 py-1 font-bold text-night">{b.chapter}{b.act ? ` · ${b.act}` : ''}</span>
          <span className="num text-lime/70">{b.idx >= 0 ? `مأموریت ${fa(b.idx + 1)} از ${fa(total)}` : 'سفارش آزاد'}</span>
        </div>
        <h2 className="m-0 font-display text-[clamp(38px,7vw,58px)] font-normal leading-none">{b.title}</h2>
        <p className="m-0 mt-1 text-sm text-gulf">کارفرما: <b>{b.giver}</b>{actNo ? ` · فصل ${fa(actNo)} از ${fa(ACTS.length)}` : ''}</p>
        <p className="mb-4 mt-3 text-[16px] leading-relaxed">{b.brief}</p>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night/50 px-3.5 py-2.5 text-sm"><span>دستمزد پایه</span><b className="num font-display text-2xl font-normal text-saffron">{faNum(b.pay)} سکه</b></div>
        <div className="flex flex-wrap gap-2">
          <button autoFocus type="button" className="btn main flex-1" onClick={() => game.acceptBriefing()}>شروع مأموریت{!touch && <kbd className="mr-2 rounded bg-night/85 px-1.5 py-0.5 text-xs text-lime">E</kbd>}</button>
          <button type="button" className="btn flex-1" onClick={() => game.closeBriefing()}>بعداً</button>
        </div>
      </div>
    </Shade>
  );
}

export function BigMap({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) game.drawBig(ref.current); }, [game]);
  const legend: [string, string][] = [['#ffc93c', 'مأموریت'], ['#5ab2ff', 'صافکاری (پاک شدن ستاره‌ها)'], ['#ff6a3d', 'اسلحه و زره'], ['#37d0c0', 'بیمارستان'], ['#7bd05a', 'فلافل'], ['#ff78b8', 'خیاطی و نشانهٔ تو'], ['#fff6dd', 'خانه (ذخیره)']];
  return (
    <Shade label="نقشه">
      <div className="flex max-h-full items-center gap-6 max-[640px]:flex-col">
        <canvas ref={ref} width={960} height={1120} aria-label="نقشهٔ شهر، برای گذاشتن نشانه لمس کن" className="w-auto cursor-crosshair rounded-lg border-[3px] border-lime max-[640px]:h-[56dvh]" style={{ height: 'min(88dvh,760px)' }}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(), W = game.world; game.setWaypoint({ x: W.mapX0 + ((e.clientX - r.left) / r.width) * W.mapW, z: W.mapZ0 + ((e.clientY - r.top) / r.height) * W.mapH }); game.drawBig(e.currentTarget); }} />
        <div className="w-60 space-y-3 max-[640px]:w-full">
          <h2 className="m-0 font-display text-3xl font-normal leading-none">نقشهٔ نیمروز</h2>
          <p className="m-0 text-sm leading-relaxed">روی نقشه بزن تا مسیرش روی نقشهٔ کوچک کشیده شود.</p>
          <ul className="m-0 list-none space-y-1 p-0 pt-1 text-sm max-[640px]:grid max-[640px]:grid-cols-2">{legend.map(([c, t]) => <li key={t} className="flex items-center gap-2"><span className="size-3 shrink-0 rounded-full" style={{ background: c }} />{t}</li>)}</ul>
          <button type="button" className="btn main mt-3 w-full" onClick={() => game.setMode('play')}>برگشت به بازی</button>
        </div>
      </div>
    </Shade>
  );
}

export function Shop({ h, game }: { h: Hud; game: Game }) {
  const guns = h.shop === 'guns';
  const rows = [['pistol', 'کلت، ۶۰ تیر', 80, h.armed.pistol], ['smg', 'مسلسل، ۱۵۰ تیر', 350, h.armed.smg], ['shotgun', 'ساچمه‌زن، ۲۴ تیر', 450, h.armed.shotgun], ['armor', 'جلیقهٔ زره', 250, Math.round(h.armor)]] as const;
  return (
    <Shade label={guns ? 'اسلحه‌فروشی' : 'خیاطی'}>
      <div className="w-full max-w-lg rounded-2xl border border-lime/15 bg-dusk/95 p-5 shadow-2xl">
        <div className="mb-3 flex items-end justify-between"><h2 className="m-0 font-display text-3xl font-normal leading-none">{guns ? 'اسلحه و زره' : 'خیاطی گل‌ابریشم'}</h2><span className="num font-bold text-[#8ff0a4]">{faNum(h.money)} سکه</span></div>
        {guns ? <div className="space-y-1.5">{rows.map(([k, n, p, have]) => <button key={k} type="button" disabled={h.money < p} onClick={() => game.buy(k)} className="btn num flex w-full items-center justify-between"><span>{n}</span><span className="text-sm font-medium">موجودی {fa(have)}</span><span className="text-saffron">{fa(p)}</span></button>)}</div>
          : <div><p className="mt-0 text-sm">رنگ کاپشن نوا، هر دست ۶۰ سکه</p><div className="grid grid-cols-6 gap-2">{OUTFITS.map((c, i) => <button key={c} type="button" aria-label={`رنگ ${fa(i + 1)}`} aria-pressed={h.outfit === i} onClick={() => game.wear(i)} className={`aspect-square rounded-md border-4 transition-transform hover:scale-105 ${h.outfit === i ? 'border-saffron' : 'border-night'}`} style={{ background: `#${c.toString(16).padStart(6, '0')}` }} />)}</div></div>}
        <button type="button" className="btn main mt-4 w-full" onClick={() => game.setMode('play')}>خروج از فروشگاه</button>
      </div>
    </Shade>
  );
}

export function Result({ h, game }: { h: Hud; game: Game }) {
  const r = h.result; if (!r) return null;
  return (
    <Shade label="نتیجهٔ مأموریت">
      <div className="w-full max-w-lg rounded-2xl border border-lime/15 bg-dusk/95 p-6 text-center shadow-2xl">
        <p className={`m-0 text-lg font-bold ${r.ok ? 'text-gulf' : 'text-[#ff8a6c]'}`}>{r.ok ? 'مأموریت انجام شد' : 'مأموریت شکست خورد'}</p>
        <h2 className="m-0 font-display text-[clamp(48px,9vw,72px)] font-normal leading-tight">{r.title}</h2>
        {r.ok && <p className="num my-1 font-display text-3xl text-saffron">+{faNum(r.pay)} سکه</p>}
        <p className="mx-auto mb-5 mt-1 max-w-md text-[15px] leading-relaxed text-lime/85">{r.sub}</p>
        <div className="flex justify-center gap-2">
          {r.canRetry && <button autoFocus type="button" className="btn main" onClick={() => game.retry()}>تلاش دوباره</button>}
          <button autoFocus={r.ok} type="button" className={`btn ${r.ok ? 'main' : ''}`} onClick={() => game.closeResult()}>{r.ok ? 'ادامه' : 'گشت آزاد'}</button>
        </div>
      </div>
    </Shade>
  );
}

export function Menu({ h, game, touch, onStart }: { h: Hud; game: Game; touch: boolean; onStart: (fresh: boolean) => void }) {
  const [tab, setTab] = useState<'main' | 'help' | 'gfx' | 'new'>('main');
  const saved = h.level > 1 || h.score > 0;
  return (
    <div className="safe absolute inset-0 overflow-y-auto" style={{ background: 'linear-gradient(to left, rgb(18 33 58 / .94), rgb(18 33 58 / .74) 34%, rgb(18 33 58 / .08) 74%)' }}>
      <div className="flex min-h-full w-full max-w-[470px] flex-col justify-center gap-3.5 pr-[clamp(4px,4vw,64px)]">
        <div>
          <h1 className="m-0 font-display text-[clamp(54px,16vh,120px)] font-normal leading-[.86]">بندر<br /><span className="text-saffron">نیمروز</span></h1>
          <p className="m-0 mt-2 max-w-[26rem] text-[15px] leading-relaxed">نوا بعد از هفت سال به شهر برگشته. لنج پدرش را پس بگیر، یا فقط رانندگی کن؛ شهر با باران و برف و آفتاب خودش زنده است.</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
            {['۱۶ خودروی ایرانی', 'شب و روز واقعی', 'باران، برف، طوفان', '۱۲ مرحلهٔ داستانی', '۴ فصل'].map((t) => <span key={t} className="rounded-md bg-night/60 px-2 py-1 text-lime/80">{t}</span>)}
          </div>
        </div>
        {tab === 'main' && <div className="flex max-w-[320px] flex-col gap-2">
          {saved && <button type="button" className="btn main" onClick={() => onStart(false)}>ادامه از مرحلهٔ {fa(h.level)}{h.level <= STORY.length ? `: ${STORY[h.level - 1].title}` : ''}</button>}
          <button type="button" className={`btn ${saved ? '' : 'main'}`} onClick={() => (saved ? setTab('new') : onStart(true))}>بازی تازه</button>
          <button type="button" className="btn" onClick={() => game.openGarage()}>نمایشگاه خودرو</button>
          <div className="flex gap-2">
            <button type="button" className="btn flex-1" onClick={() => setTab('gfx')}>گرافیک</button>
            <button type="button" className="btn flex-1" onClick={() => setTab('help')}>راهنما</button>
          </div>
          <div className="flex items-center justify-between px-1 text-xs text-lime/65"><span className="num">{saved ? `بهترین امتیاز: ${faNum(h.high)}` : 'ذخیرهٔ خودکار پس از هر مأموریت'}</span><span className="flex items-center gap-1.5"><WeatherGlyph k={h.weather} wet={h.wet} snow={h.snow} s={16} />{h.weatherName} · {h.seasonName}</span></div>
        </div>}
        {tab === 'new' && <div className="max-w-[320px] space-y-2"><p className="m-0 text-[15px]">پیشرفت قبلی پاک می‌شود. بهترین امتیاز می‌ماند.</p><button type="button" className="btn main w-full" onClick={() => onStart(true)}>پاک کن و شروع کن</button><button type="button" className="btn w-full" onClick={() => setTab('main')}>برگشت</button></div>}
        {tab === 'gfx' && <div className="max-w-[440px] space-y-2.5"><Settings h={h} game={game} /><button type="button" className="btn flex w-full items-center justify-center gap-2" onClick={() => setTab('main')}><Icon n="close" s={18} />بستن</button></div>}
        {tab === 'help' && <div className="max-w-[440px] space-y-3"><Help touch={touch} /><p className="m-0 text-sm leading-relaxed text-lime/70">شهر چهار فصل دارد: پاییز بارانی، زمستان برفی، بهار و تابستان گرم. آفتاب و ماه بر اساس ساعت می‌چرخند و هر مأموریت به مأموریت بعدی وصل است.</p><button type="button" className="btn flex w-full items-center justify-center gap-2" onClick={() => setTab('main')}><Icon n="close" s={18} />بستن</button></div>}
      </div>
    </div>
  );
}
export { WEATHER_NAME };
