import type { ReactNode } from 'react';
import type { WeatherKind } from '../game/weather';

const P: Record<string, ReactNode> = {
  fire: <><circle cx="12" cy="12" r="6" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></>,
  fist: <path d="M6 11V8a2 2 0 0 1 4 0 2 2 0 0 1 4 0 2 2 0 0 1 4 0v6a6 6 0 0 1-6 6h-1a5 5 0 0 1-5-5v-2a2 2 0 0 1 2-2h5" />,
  jump: <path d="M12 20V6M6 11l6-6 6 6M5 21h14" />,
  car: <><path d="M4 16v-4l2-5h12l2 5v4zM4 12h16" /><circle cx="7.5" cy="16.5" r="1.8" /><circle cx="16.5" cy="16.5" r="1.8" /></>,
  exit: <path d="M13 4H5v16h8M10 12h11M17 8l4 4-4 4" />,
  gas: <path d="M12 4 5 12h4v8h6v-8h4z" />,
  brake: <path d="M12 20 5 12h4V4h6v8h4z" />,
  hand: <><circle cx="12" cy="12" r="8" /><path d="M12 8v5M12 16v.5" /></>,
  horn: <path d="M4 10v4h3l6 4V6l-6 4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11" />,
  radio: <><path d="M4 9h16v10H4zM8 9l8-5" /><circle cx="9" cy="14" r="2" /><path d="M14 13h3M14 16h3" /></>,
  pause: <path d="M8 5v14M16 5v14" />,
  map: <path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />,
  taxi: <><path d="M4 17v-4l2-4h12l2 4v4zM9 9V6h6v3" /><circle cx="8" cy="17" r="1.6" /><circle cx="16" cy="17" r="1.6" /></>,
  swap: <path d="M4 8h14l-3-3M20 16H6l3 3" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" /></>,
  book: <><path d="M4 5c3-1.2 5.5-1.2 8 0 2.5-1.2 5-1.2 8 0v14c-3-1.2-5.5-1.2-8 0-2.5-1.2-5-1.2-8 0z" /><path d="M12 5v14" /></>,
  play: <path d="M8 5v14l11-7z" />,
  eye: <><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z" /><circle cx="12" cy="12" r="3" /></>,
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  run: <><circle cx="14" cy="4.5" r="2" /><path d="M10 21l3-6-3-3 2-5 4 3 3 1M8 10l4-3M13 15l3 1 1 5" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7M12 17v.5" /></>,
  drop: <path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" />,
};
export function Icon({ n, s = 26 }: { n: string; s?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;
}
/** Eight-pointed khatam star used for the wanted level */
export function Khatam({ on, s = 24 }: { on: boolean; s?: number }) {
  return (
    <svg width={s} height={s} viewBox="-12 -12 24 24" aria-hidden="true">
      <g fill={on ? '#ffc93c' : 'rgba(18,33,58,.45)'} stroke={on ? '#12213a' : 'rgba(251,241,220,.45)'} strokeWidth="1.4" strokeLinejoin="round">
        <path d="M0-11 3.2-7.8H7.8V-3.2L11 0 7.8 3.2V7.8H3.2L0 11-3.2 7.8H-7.8V3.2L-11 0-7.8-3.2V-7.8H-3.2Z" />
        {on && <circle r="3" fill="#c8432b" stroke="none" />}
      </g>
    </svg>
  );
}
export function WeatherGlyph({ k, wet = 0, snow = 0, s = 24 }: { k: WeatherKind; wet?: number; snow?: number; s?: number }) {
  const c = snow > 0.2 ? '#eaf1ff' : wet > 0.2 ? '#9fd4ff' : k === 'snow' ? '#eaf1ff' : '#ffd479';
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {k === 'clear' && <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6" /></>}
      {k !== 'clear' && <path d="M7 16.5a4 4 0 0 1 .4-8 5.4 5.4 0 0 1 10.2 1.6 3.3 3.3 0 0 1-.6 6.4z" />}
      {k === 'rain' && <path d="M9 19v2M13 18.5v2.2M17 19v2" />}
      {k === 'storm' && <path d="m12 17-2 3h2.6l-1.6 3" />}
      {k === 'snow' && <><path d="M9.5 19v2.5M8.2 20.2l2.6 0M9.5 19.2l.9 1.6M9.5 19.2l-.9 1.6" /><path d="M15 19v2.5M13.7 20.2l2.6 0M15 19.2l.9 1.6M15 19.2l-.9 1.6" /></>}
      {k === 'cloudy' && <path d="M6 20.5h11" opacity=".5" />}
    </svg>
  );
}
