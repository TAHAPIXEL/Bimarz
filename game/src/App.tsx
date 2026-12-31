import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Game } from './game/engine';
import { Hud } from './ui/Hud';
import { BigMap, Briefing, Menu, Pause, Result, Shop } from './ui/Panels';
import { Showroom } from './ui/Showroom';
import { Cutscene, Guide } from './ui/Cinema';
import { KEYART, loadAssets } from './game/assets';
import { Touch } from './ui/Touch';

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState(false);
  const [phase, setPhase] = useState('آماده‌سازی گرافیک…');

  useEffect(() => {
    let g: Game | null = null, off = false;
    const boot = async () => {
      // shop signs are painted with the display font, so it has to be ready first
      await Promise.race([Promise.all([document.fonts.load('30px "Vazir FD"', 'نیمروز'), document.fonts.load('700 30px "Vazir FD"', 'نیمروز'), document.fonts.load('30px Lalezar', 'نیمروز')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
      if (!off) setPhase('بارگذاری بافت‌ها…');
      await loadAssets();
      if (!off) setPhase('ساختن شهر، خیابان‌ها و آسمان…');
      await new Promise((r) => setTimeout(r, 40));
      if (off || !canvas.current) return;
      try {
        g = new Game(canvas.current);
        if (location.hash === '#debug') (window as unknown as { game: Game }).game = g;
        setGame(g);
      } catch (e) { console.error(e); setError(true); }
    };
    void boot();
    return () => { off = true; g?.dispose(); };
  }, []);

  return (
    <main className="game">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" style={{ touchAction: 'none' }} aria-label="صحنهٔ بازی بندر نیمروز" />
      {game ? <Ui game={game} canvas={canvas.current!} /> : (
        <div className="absolute inset-0 grid place-items-center bg-night text-center" style={{ background: `linear-gradient(to top, rgb(18 33 58 / .92), rgb(18 33 58 / .35)), url(${KEYART}) center / cover` }}>
          {error ? <p className="max-w-sm px-6 leading-relaxed">گرافیک سه‌بعدی (WebGL) در این مرورگر روشن نیست. مرورگر را به‌روز کن یا شتاب سخت‌افزاری را فعال کن.</p>
            : <div><p className="m-0 font-display text-6xl leading-tight text-saffron">بندر نیمروز</p><p className="mt-2 text-sm text-lime/75">{phase}</p><div className="mx-auto mt-4 h-1 w-40 overflow-hidden rounded bg-night/70"><div className="h-full w-1/2 animate-pulse bg-saffron" /></div></div>}
        </div>
      )}
    </main>
  );
}

function Ui({ game, canvas }: { game: Game; canvas: HTMLCanvasElement }) {
  const h = useSyncExternalStore(game.subscribe, game.getHud);
  const [touch, setTouch] = useState(game.touch);

  useEffect(() => {
    const first = () => { game.touch = true; setTouch(true); };
    addEventListener('touchstart', first, { passive: true, once: true });
    // desktop mouse: first click captures the pointer, later clicks fire
    let drag = false;
    const down = (e: MouseEvent) => {
      if (game.mode === 'cutscene') { game.nextLine(); return; }
      if (game.mode !== 'play' || game.touch) return;
      if (document.pointerLockElement === canvas) { if (e.button === 0) game.input.fire = true; } else { drag = true; try { const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined; if (p && p.catch) p.catch(() => { /* drag still works */ }); } catch { /* drag still works */ } }
    };
    const up = () => { drag = false; if (!game.touch) game.input.fire = false; };
    const move = (e: MouseEvent) => { if (game.mode === 'play' && !game.touch && (drag || document.pointerLockElement === canvas)) game.look(e.movementX * 0.0026, e.movementY * 0.0022); };
    const lock = () => { if (game.touch) { if (document.pointerLockElement) document.exitPointerLock(); return; } if (!document.pointerLockElement && game.mode === 'play' && document.hasFocus()) game.setMode('paused'); };
    canvas.addEventListener('mousedown', down); addEventListener('mouseup', up); addEventListener('mousemove', move); document.addEventListener('pointerlockchange', lock);
    return () => { removeEventListener('touchstart', first); canvas.removeEventListener('mousedown', down); removeEventListener('mouseup', up); removeEventListener('mousemove', move); document.removeEventListener('pointerlockchange', lock); };
  }, [game, canvas]);

  const start = (fresh: boolean) => {
    if (game.touch) {
      document.documentElement.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {});
    }
    game.play(fresh);
  };
  const live = h.mode !== 'menu' && h.mode !== 'garage';
  return (
    <>
      {live && touch && h.mode === 'play' && <Touch game={game} inCar={h.inCar} boat={h.boat} canEnter={h.canEnter} fist={h.weapon === 'fist'} taxi={h.taxi} prompt={!!h.prompt} steer={h.ctl.steer} cockpit={h.cockpit} canCockpit={h.canCockpit} />}
      {h.mode === 'cutscene' && <Cutscene h={h} game={game} />}
      {h.mode === 'guide' && <Guide h={h} game={game} />}
      {(h.mode === 'play' || h.mode === 'down') && <Hud h={h} game={game} touch={touch} />}
      {h.mode === 'garage' && <Showroom h={h} game={game} />}
      {h.mode === 'menu' && <Menu h={h} game={game} touch={touch} onStart={start} />}
      {h.mode === 'paused' && <Pause h={h} game={game} touch={touch} />}
      {h.mode === 'map' && <BigMap game={game} />}
      {h.mode === 'shop' && <Shop h={h} game={game} />}
      {h.mode === 'result' && <Result h={h} game={game} />}
      {h.mode === 'brief' && <Briefing h={h} game={game} touch={touch} />}
      {h.mode === 'down' && <div role="alert" className="absolute inset-0 z-20 grid place-items-center bg-night/55"><p className={`ink m-0 font-display text-[clamp(56px,12vw,120px)] leading-none ${h.down === 'busted' ? 'text-[#8fc7ff]' : 'text-[#ff7a5c]'}`}>{h.down === 'busted' ? 'بازداشت شدی' : 'از پا افتادی'}</p></div>}
    </>
  );
}
