import type { Game, Hud } from '../game/engine';
import { fa } from '../game/util';

/** Letterboxed cutscene: bars slide in, subtitles stay until read, tap or Space advances. */
export function Cutscene({ h, game }: { h: Hud; game: Game }) {
  const c = h.cut; if (!c) return null;
  const titleO = c.i === 0 ? Math.min(1, c.t / 0.6) * (c.t < 4.2 ? 1 : Math.max(0, (5 - c.t) / 0.8)) : 0;
  const p = Math.min(1, c.t / c.dur);
  return (
    <div className="absolute inset-0 z-40 select-none" onClick={() => game.nextLine()} role="dialog" aria-label="میان‌پرده">
      <div className="absolute inset-x-0 top-0 bg-black transition-[height] duration-700" style={{ height: '12vh' }} />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black px-6 transition-[height] duration-700" style={{ height: '17vh', minHeight: 86 }}>
        <p key={c.i} className="cine-line m-0 max-w-3xl text-center text-[clamp(15px,2.3vw,23px)] font-semibold leading-relaxed text-lime">
          <span className="text-saffron">{c.who}: </span>{c.text}
        </p>
      </div>
      <div className="absolute inset-x-0 h-[2px] bg-lime/10" style={{ bottom: 'max(17vh, 86px)' }}><div className="h-full bg-saffron/70" style={{ width: `${p * 100}%` }} /></div>
      {titleO > 0 && (
        <div className="ink pointer-events-none absolute right-[5vw] text-right" style={{ bottom: 'calc(max(17vh, 86px) + 18px)', opacity: titleO }}>
          <p className="m-0 text-sm font-bold text-saffron">{c.chapter}</p>
          <h2 className="m-0 font-display text-[clamp(34px,6vw,64px)] font-normal leading-none">{c.title}</h2>
          <p className="m-0 text-sm">با {c.giver}</p>
        </div>
      )}
      <div className="absolute left-3 top-3 flex items-center gap-2" style={{ top: 'calc(12vh - 46px)' }}>
        <button type="button" className="rounded-lg border border-lime/30 bg-black/60 px-3 py-1.5 text-sm font-bold text-lime" onClick={(e) => { e.stopPropagation(); game.skipCut(); }}>رد کردن ⏭ <kbd className="mr-1 text-xs opacity-70">Esc</kbd></button>
      </div>
      <div className="absolute right-4 flex items-center gap-2 text-xs text-lime/70" style={{ top: 'calc(12vh - 34px)' }}>
        <span className="num">{fa(c.i + 1)} / {fa(c.n)}</span><span>{h.mobile ? 'برای ادامه صفحه را لمس کن' : 'Space یا کلیک برای ادامه'}</span>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: c.fade }} />
    </div>
  );
}

const KEYS_FOOT: [string, string][] = [['W A S D', 'راه رفتن'], ['Shift', 'دویدن'], ['ماوس', 'چرخش دوربین'], ['کلیک / F', 'مشت یا شلیک'], ['Space', 'پرش'], ['E', 'سوار شدن و صحبت'], ['Q', 'تعویض سلاح'], ['M', 'نقشه'], ['G', 'همین راهنما'], ['Esc', 'مکث']];
const KEYS_CAR: [string, string][] = [['W', 'گاز'], ['S', 'ترمز / دنده‌عقب'], ['A  D', 'فرمان چپ و راست'], ['Space', 'ترمز دستی'], ['E', 'پیاده شدن'], ['V', 'نمای کابین'], ['R', 'رادیو'], ['H', 'بوق'], ['C', 'فاصلهٔ دوربین'], ['G', 'همین راهنما']];
export function KeyList({ car }: { car: boolean }) {
  return <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-1.5 text-sm">{(car ? KEYS_CAR : KEYS_FOOT).map(([k, v]) => <div key={k} className="flex items-center justify-between gap-3"><dt><kbd className="rounded-md border border-lime/25 bg-night px-2 py-0.5 font-bold"><bdi>{k}</bdi></kbd></dt><dd className="m-0">{v}</dd></div>)}</dl>;
}

function StickArt({ on }: { on: boolean }) {
  return <svg viewBox="0 0 160 96" className="h-24 w-full" aria-hidden="true"><rect x="2" y="2" width="156" height="92" rx="14" fill="#12213a" stroke={on ? '#ffc93c' : '#3a5070'} strokeWidth="3" /><circle cx="48" cy="50" r="28" fill="none" stroke="#fbf1dc" strokeOpacity=".5" strokeWidth="3" /><circle cx="60" cy="48" r="13" fill="#fbf1dc" /><path d="M20 50h-8M84 50h8" stroke="#ffc93c" strokeWidth="3" strokeLinecap="round" /><circle cx="128" cy="62" r="16" fill="#fbf1dc" fillOpacity=".85" /><path d="M128 54v16M121 61l7-7 7 7" stroke="#12213a" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>;
}
function ButtonsArt({ on }: { on: boolean }) {
  return <svg viewBox="0 0 160 96" className="h-24 w-full" aria-hidden="true"><rect x="2" y="2" width="156" height="92" rx="14" fill="#12213a" stroke={on ? '#ffc93c' : '#3a5070'} strokeWidth="3" />{[30, 72].map((x, i) => <g key={x}><circle cx={x} cy="58" r="17" fill="#fbf1dc" fillOpacity=".85" /><path d={i ? `M${x - 5} 50l9 8-9 8` : `M${x + 5} 50l-9 8 9 8`} stroke="#12213a" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>)}<circle cx="128" cy="62" r="16" fill="#fbf1dc" fillOpacity=".85" /><path d="M128 54v16M121 61l7-7 7 7" stroke="#12213a" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>;
}

/** Shown the first time on foot and the first time in a car; the game is paused meanwhile. */
export function Guide({ h, game }: { h: Hud; game: Game }) {
  const car = h.guide === 'car';
  return (
    <div role="dialog" aria-modal="true" aria-label="راهنمای کنترل" className="safe absolute inset-0 z-40 overflow-y-auto bg-night/85 backdrop-blur-[3px]">
      <div className="flex min-h-full items-center justify-center"><div className="w-full max-w-2xl rounded-2xl border border-lime/15 bg-dusk/95 p-5 shadow-2xl">
        <p className="m-0 text-sm font-bold text-saffron">بازی متوقف است</p>
        <h2 className="m-0 font-display text-[clamp(30px,6vw,44px)] font-normal leading-tight">{car ? 'هدایت خودرو را انتخاب کن' : 'کنترل‌ها'}</h2>
        {car && <>
          <p className="mb-3 mt-1 text-[15px] leading-relaxed">برای صفحهٔ لمسی، یکی از دو روش فرمان را انتخاب کن. بعداً از «مکث ← راهنما» هم می‌شود عوضش کرد.</p>
          <div className="mb-3 grid grid-cols-2 gap-3 [@media(max-height:480px)]:[&_svg]:h-16">
            {(['stick', 'buttons'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={h.ctl.steer === k} onClick={() => game.setCtl({ steer: k })} className={`rounded-xl p-2 text-right transition-colors ${h.ctl.steer === k ? 'bg-saffron/15 ring-2 ring-saffron' : 'bg-night/60 hover:bg-night'}`}>
                {k === 'stick' ? <StickArt on={h.ctl.steer === k} /> : <ButtonsArt on={h.ctl.steer === k} />}
                <b className="mt-1 block text-[15px]">{k === 'stick' ? 'جوی‌استیک' : 'دکمه‌های چپ و راست'}</b>
                <span className="text-xs text-lime/70">{k === 'stick' ? 'انگشت را روی نیمهٔ چپ صفحه بکش؛ فرمان نرم و دقیق.' : 'دو دکمهٔ ثابت پایین سمت چپ؛ مثل بازی‌های مسابقه‌ای موبایل.'}</span>
              </button>
            ))}
          </div>
          <p className="m-0 mb-3 text-sm leading-relaxed text-lime/80">دکمه‌های سمت راست: <b>گاز</b> (بزرگ)، <b>ترمز و دنده‌عقب</b>، <b>ترمز دستی</b> برای دریفت، <b>پیاده شدن</b>، <b>چشم</b> برای نمای کابین. زیر هر دکمه اسمش نوشته شده.</p>
        </>}
        {!car && <ul className="m-0 mb-3 mt-1 list-none space-y-1.5 p-0 text-[15px] leading-relaxed">
          <li><b className="text-saffron">نیمهٔ چپ صفحه:</b> جوی‌استیک راه رفتن. تا لبه بکشی، می‌دوی.</li>
          <li><b className="text-saffron">نیمهٔ راست صفحه:</b> بکش تا دوربین بچرخد.</li>
          <li><b className="text-saffron">دکمهٔ زرد خودرو:</b> نزدیک ماشین ظاهر می‌شود و سوارت می‌کند.</li>
          <li><b className="text-saffron">دایرهٔ زرد:</b> آدمی که مأموریت می‌دهد آنجا ایستاده؛ پیاده جلو برو و «صحبت» را بزن.</li>
        </ul>}
        {!h.mobile && <div className="rounded-xl bg-night/50 p-3"><p className="m-0 mb-2 text-xs font-bold text-lime/60">کلیدهای صفحه‌کلید</p><KeyList car={car} /></div>}
        <button autoFocus type="button" className="btn main mt-4 w-full" onClick={() => game.closeGuide()}>فهمیدم، ادامه بده</button>
      </div></div>
    </div>
  );
}
