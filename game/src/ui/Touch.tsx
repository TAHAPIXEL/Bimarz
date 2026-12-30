import { memo, useEffect, useRef, useState, type CSSProperties, type PointerEvent as PE } from 'react';
import type { Game } from '../game/engine';
import { Icon } from './icons';

function Pad({ icon, label, size = 60, style, down, up, hot, tag }: { icon: string; label: string; size?: number; style: CSSProperties; down: () => void; up?: () => void; hot?: boolean; tag?: string }) {
  const [on, setOn] = useState(false);
  const held = useRef(false), rel = useRef(up);
  rel.current = up;
  useEffect(() => () => { if (held.current) rel.current?.(); }, []);
  const end = () => { if (!held.current) return; held.current = false; setOn(false); up?.(); };
  return (
    <button type="button" aria-label={label} className={`pad ${on ? 'on' : hot ? 'hot' : ''}`} style={{ width: size, height: size, ...style }}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); if (document.pointerLockElement) document.exitPointerLock(); e.currentTarget.setPointerCapture(e.pointerId); held.current = true; setOn(true); down(); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={(e) => e.preventDefault()}>
      <Icon n={icon} s={size * 0.44} />
      <span className="pad-tag">{tag ?? label}</span>
    </button>
  );
}

interface Props { game: Game; inCar: boolean; boat: boolean; canEnter: boolean; fist: boolean; taxi: boolean; prompt: boolean; steer: 'stick' | 'buttons'; cockpit: boolean; canCockpit: boolean }
export const Touch = memo(function Touch({ game, inCar, boat, canEnter, fist, taxi, prompt, steer, cockpit, canCockpit }: Props) {
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null);
  const stick = useRef({ id: -1, x: 0, y: 0 }), look = useRef({ id: -1, x: 0, y: 0 });
  const I = game.input, R = 52, buttons = inCar && steer === 'buttons';

  const rest = () => {
    const b = base.current, k = knob.current;
    if (b) { b.style.left = ''; b.style.top = ''; b.style.opacity = '.6'; }
    if (k) k.style.transform = '';
    stick.current.id = -1; I.mx = I.my = 0; I.run = false;
  };
  useEffect(() => { rest(); I.steer = 0; return () => { rest(); I.steer = 0; }; }, [buttons]); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: PE) => {
    if (document.pointerLockElement) document.exitPointerLock();
    const r = e.currentTarget.getBoundingClientRect();
    if (!buttons && e.clientX - r.left < r.width * 0.45 && stick.current.id < 0) {
      stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      const b = base.current!; b.style.left = `${e.clientX - r.left - 64}px`; b.style.top = `${e.clientY - r.top - 64}px`; b.style.opacity = '1';
    } else if (look.current.id < 0) look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PE) => {
    const s = stick.current, l = look.current;
    if (e.pointerId === s.id) {
      let x = e.clientX - s.x, y = e.clientY - s.y; const d = Math.hypot(x, y);
      if (d > R) { x *= R / d; y *= R / d; }
      knob.current!.style.transform = `translate(${x}px,${y}px)`;
      I.mx = Math.abs(x) < 5 ? 0 : x / R; I.my = Math.abs(y) < 5 ? 0 : -y / R; I.run = d > R * 0.9;
    } else if (e.pointerId === l.id) { game.look((e.clientX - l.x) * 0.0062, (e.clientY - l.y) * 0.0045); l.x = e.clientX; l.y = e.clientY; }
  };
  const up = (e: PE) => { if (e.pointerId === stick.current.id) rest(); if (e.pointerId === look.current.id) look.current.id = -1; };

  const at = (right: number, bottom: number): CSSProperties => ({ right: `calc(${right}px + env(safe-area-inset-right))`, bottom: `calc(${bottom}px + env(safe-area-inset-bottom))` });
  const atL = (left: number, bottom: number): CSSProperties => ({ left: `calc(${left}px + env(safe-area-inset-left))`, bottom: `calc(${bottom}px + env(safe-area-inset-bottom))` });
  return (
    <div className="absolute inset-0" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {!buttons && <div ref={base} className="pointer-events-none absolute bottom-[26px] left-[calc(24px+env(safe-area-inset-left))] grid size-32 place-items-center rounded-full border-2 border-lime/50 bg-night/35" style={{ opacity: 0.6 }}>
        <div ref={knob} className="size-14 rounded-full border-2 border-night bg-lime/85" />
        <span className="pad-tag" style={{ bottom: -18 }}>{inCar ? 'فرمان' : 'حرکت'}</span>
      </div>}
      {buttons && <>
        <Pad key="L" icon="left" label="فرمان به چپ" tag="چپ" size={78} style={atL(22, 24)} down={() => { I.steer = -1; }} up={() => { if (I.steer < 0) I.steer = 0; }} />
        <Pad key="R" icon="right" label="فرمان به راست" tag="راست" size={78} style={atL(118, 24)} down={() => { I.steer = 1; }} up={() => { if (I.steer > 0) I.steer = 0; }} />
      </>}
      {inCar ? <>
        <Pad key="g" icon="gas" label="گاز" size={82} style={at(18, 26)} down={() => { I.gas = 1; }} up={() => { I.gas = 0; }} />
        <Pad key="b" icon="brake" label="ترمز و دنده‌عقب" tag="ترمز" size={66} style={at(114, 22)} down={() => { I.gas = -1; }} up={() => { I.gas = 0; }} />
        {!boat && <Pad key="h" icon="hand" label="ترمز دستی" size={56} style={at(100, 108)} down={() => { I.hand = true; }} up={() => { I.hand = false; }} />}
        {!fist && <Pad key="f" icon="fire" label="شلیک" size={54} style={at(28, 130)} down={() => { I.fire = true; }} up={() => { I.fire = false; }} />}
        <Pad key="x" icon={prompt ? 'close' : 'exit'} label="پیاده شدن" tag="پیاده" size={52} style={at(176, 104)} down={() => game.action()} />
        <Pad key="n" icon="horn" label="بوق" size={46} style={at(198, 30)} down={() => game.horn()} />
        <Pad key="r" icon="radio" label="رادیو" size={46} style={at(244, 96)} down={() => game.radio()} />
        {canCockpit && <Pad key="v" icon="eye" label={cockpit ? 'نمای بیرون' : 'نمای کابین'} tag={cockpit ? 'بیرون' : 'کابین'} size={46} hot={cockpit} style={at(30, 196)} down={() => game.toggleCockpit()} />}
        {taxi && <Pad key="t" icon="taxi" label="شیفت تاکسی" tag="تاکسی" size={52} hot style={at(96, 178)} down={() => game.taxiJob()} />}
      </> : <>
        <Pad key="F" icon={fist ? 'fist' : 'fire'} label={fist ? 'مشت' : 'شلیک'} size={82} style={at(18, 26)} down={() => { I.fire = true; }} up={() => { I.fire = false; }} />
        <Pad key="J" icon="jump" label="پرش" size={60} style={at(116, 22)} down={() => { I.jump = true; }} up={() => { I.jump = false; }} />
        <Pad key="W" icon="swap" label="تعویض سلاح" tag="سلاح" size={50} style={at(30, 136)} down={() => game.cycleWeapon()} />
        <Pad key="S" icon="run" label="دویدن" size={50} style={at(196, 30)} down={() => { I.run = true; }} up={() => { I.run = false; }} />
        {canEnter && <Pad key="E" icon="car" label="سوار شدن" tag="سوار شو" size={66} hot style={at(104, 112)} down={() => game.action()} />}
      </>}
    </div>
  );
});
