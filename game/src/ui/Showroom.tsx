import { useRef, type PointerEvent as PE } from 'react';
import { CARS, PAINTS, SHOWROOM } from '../game/cars/catalog';
import { canTint } from '../game/cars/glb';
import type { Game, Hud } from '../game/engine';
import { fa, faNum } from '../game/util';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
export function Showroom({ h, game }: { h: Hud; game: Game }) {
  const s = h.garage, pts = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef(0);
  if (!s) return null;
  const car = CARS[s.kind], idx = SHOWROOM.indexOf(s.kind);
  const step = (d: number) => game.garageSet({ kind: SHOWROOM[(idx + d + SHOWROOM.length) % SHOWROOM.length] });
  const down = (e: PE) => { pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); e.currentTarget.setPointerCapture(e.pointerId); pinch.current = 0; };
  const move = (e: PE) => {
    const p = pts.current.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.current.size === 1) game.garageDrag(dx, dy);
    else { const [a, b] = [...pts.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch.current) game.garageZoom(pinch.current / d); pinch.current = d; }
  };
  const up = (e: PE) => { pts.current.delete(e.pointerId); pinch.current = 0; };
  const tog = (on: boolean, label: string, fn: () => void, disabled = false) => <button type="button" aria-pressed={on} disabled={disabled} onClick={fn} className={`min-h-10 rounded-lg px-3 text-sm font-bold [@media(max-height:480px)]:min-h-8 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:text-xs transition-colors disabled:opacity-35 ${on ? 'bg-gulf text-night' : 'bg-night/80 text-lime hover:bg-dusk'}`}>{label}</button>;
  const specs: [string, string][] = [
    ['طول × عرض × ارتفاع', `${fa(Math.round(car.L * 1000))} × ${fa(Math.round(car.W * 1000))} × ${fa(Math.round(car.H * 1000))} م‌م`], ['فاصلهٔ محوری', `${fa(Math.round(car.wb * 1000))} م‌م`],
    ['وزن', `${faNum(car.mass)} کیلوگرم`], ['بیشینه سرعت', `${fa(car.top)} کیلومتر بر ساعت`], ['صفر تا صد', `${fa(car.zeroTo100)} ثانیه`], ['محور محرک', car.drive === 'f' ? 'جلو' : 'عقب'],
  ];
  return (
    <div className="absolute inset-0 z-30">
      <div className="absolute inset-0" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => game.garageZoom(e.deltaY > 0 ? 1.08 : 0.92)} aria-label="برای چرخاندن خودرو بکش" />
      <div className="safe pointer-events-none absolute inset-0">
        <div className="relative h-full">
          <div className="ink absolute right-0 top-0">
            <p className="m-0 text-xs font-bold text-saffron">نمایشگاه خودرو · {fa(idx + 1)} از {fa(SHOWROOM.length)}</p>
            <h2 className="m-0 font-display text-[clamp(28px,7vh,52px)] font-normal leading-none">{car.name}</h2>
            <p className="m-0 text-sm">{car.maker} · <bdi>{car.tyre}</bdi></p>
          </div>
          {!s.inside && <dl className="absolute left-0 top-0 m-0 w-[min(250px,40vw)] space-y-0.5 rounded-xl bg-night/75 p-3 text-xs max-[620px]:top-[92px] max-[620px]:w-[200px] [@media(max-height:480px)]:w-[190px] [@media(max-height:480px)]:p-2 [@media(max-height:480px)]:text-[10px]">
            {specs.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-lime/65">{k}</dt><dd className="num m-0 font-bold">{v}</dd></div>)}
          </dl>}
          <div className="absolute bottom-0 left-0 right-0 flex flex-col items-center gap-2 [@media(max-height:480px)]:gap-1.5">
            <div className="pointer-events-auto flex flex-wrap justify-center gap-1.5">
              {tog(s.inside, s.inside ? 'بیرون از کابین' : 'داخل کابین', () => game.garageSet({ inside: !s.inside }), s.kind === 'cg125')}
              {!s.inside && tog(false, 'روبه‌رو', () => game.garageView(0, 0.06))}
              {!s.inside && tog(false, 'بغل', () => game.garageView(Math.PI / 2, 0.04))}
              {!s.inside && tog(false, 'پشت', () => game.garageView(Math.PI, 0.1))}
              {tog(s.lights, 'چراغ‌ها', () => game.garageSet({ lights: !s.lights }))}
              {tog(s.wet, 'باران', () => game.garageSet({ wet: !s.wet }))}
              {tog(s.damage, 'آسیب', () => game.garageSet({ damage: !s.damage }))}
            </div>
            {!s.inside && <div className="pointer-events-auto flex flex-wrap justify-center gap-1.5" role="group" aria-label="رنگ بدنه">
              {(s.kind === 'taxi' || s.kind === 'gasht' || !canTint(s.kind as never) ? [{ hex: car.colors[0], name: 'رنگ کارخانه' }] : PAINTS).map((p) => <button key={p.hex} type="button" title={p.name} aria-label={p.name} aria-pressed={s.color === p.hex} onClick={() => game.garageSet({ color: p.hex })} className={`size-8 rounded-full border-[3px] [@media(max-height:480px)]:size-7 ${s.color === p.hex ? 'border-saffron' : 'border-lime/30'}`} style={{ background: hex(p.hex) }} />)}
            </div>}
            {!s.inside && <div className="pointer-events-auto flex w-full max-w-xl gap-2">
              <button type="button" className="btn" onClick={() => step(-1)}>قبلی</button>
              <button type="button" className="btn main flex-1" onClick={() => game.driveFromGarage()}>رانندگی با {car.name}</button>
              <button type="button" className="btn" onClick={() => step(1)}>بعدی</button>
              <button type="button" className="btn" onClick={() => game.closeGarage()}>برگشت</button>
            </div>}
          </div>
        </div>
      </div>
    </div>
  );
}
