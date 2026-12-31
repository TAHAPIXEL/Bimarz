import * as THREE from 'three';
import { IMG } from './assets';
import { rng } from './util';

type Ctx = CanvasRenderingContext2D;
function make(w: number, h: number, draw: (c: Ctx) => void, repeat = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
}
function speck(c: Ctx, w: number, h: number, n: number, seed: number, a = 0.08, s = 4) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(30,15,5,${a * r()})`;
    c.fillRect(r() * w, r() * h, 1 + r() * s, 1 + r() * s);
  }
}
function blobs(c: Ctx, w: number, h: number, n: number, seed: number, rgb: string, a = 0.08, rmax = 70) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rmax * (0.25 + r() * 0.75), g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${rgb},${a * (0.4 + r() * 0.6)})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
  }
}
function vgrad(c: Ctx, w: number, h: number, top: string, bot: string) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(0, 0, w, h);
}
const WARM = ['#ffd08a', '#ffe6bc', '#ffbe72', '#c7ecff'];
export type Facade = 'mud' | 'lime' | 'glass' | 'brick' | 'metal' | 'shop';
/** Tile is 12m × 12m: four bays of 3m by four floors. The shop strip is 24m × 4m. */
export function facades(): Record<Facade, { map: THREE.Texture; glow: THREE.Texture }> {
  const S = 512, B = 128, F = 128;

  const mud = (() => {
    const seed = 11, r1 = rng(seed), r2 = rng(seed + 9);
    const win = (c: Ctx, x: number, y: number, r: () => number, g: boolean) => {
      const sh = 32 + Math.floor(r() * 14);
      c.fillStyle = g ? WARM[0] : r() > 0.5 ? '#1f6f73' : '#2a8285';
      c.fillRect(x + sh - 5, y + 26, 26, 82); c.fillRect(x + B - sh - 21, y + 26, 26, 82);
      if (g) { const gr = c.createLinearGradient(0, y + 24, 0, y + 104); gr.addColorStop(0, WARM[1]); gr.addColorStop(1, WARM[2]); c.fillStyle = gr; }
      else c.fillStyle = '#2b2119';
      c.beginPath(); c.moveTo(x + sh, y + 104); c.lineTo(x + sh, y + 54); c.quadraticCurveTo(x + B / 2, y + 20, x + B - sh, y + 54); c.lineTo(x + B - sh, y + 104); c.closePath(); c.fill();
      if (!g) {
        c.strokeStyle = '#6e4a2c'; c.lineWidth = 4; c.stroke();
        c.strokeStyle = 'rgba(120,84,50,.85)'; c.lineWidth = 2.4;
        for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(x + sh + k * 8, y + 40); c.lineTo(x + sh + k * 8, y + 104); c.stroke(); c.beginPath(); c.moveTo(x + B - sh - k * 8, y + 40); c.lineTo(x + B - sh - k * 8, y + 104); c.stroke(); }
        for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x + sh, y + 58 + k * 13); c.lineTo(x + B - sh, y + 58 + k * 13); c.stroke(); }
        c.fillStyle = 'rgba(255,240,210,.25)'; c.fillRect(x + sh - 5, y + 26, 26, 7); c.fillRect(x + B - sh - 21, y + 26, 26, 7);
      }
      c.fillStyle = g ? '#5a4a36' : '#f0d7b2'; c.fillRect(x + sh - 8, y + 104, B - 2 * sh + 16, 7);
      c.fillStyle = 'rgba(60,35,20,.35)'; c.fillRect(x + sh - 8, y + 111, B - 2 * sh + 16, 6);
    };
    const map = make(S, S, (c) => {
      vgrad(c, S, S, '#e3c096', '#cfa97e'); speck(c, S, S, 9000, 3, 0.13, 3); blobs(c, S, S, 18, 4, '120,70,40', 0.17, 90);
      const r = rng(31); for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S; c.strokeStyle = `rgba(90,55,30,${0.1 + r() * 0.18})`; c.lineWidth = 1 + r(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + r() * 40 - 20, y + 20 + r() * 50); c.stroke(); }
      for (let j = 0; j < 4; j++) { c.fillStyle = 'rgba(120,80,50,.3)'; c.fillRect(0, j * F, S, 6); c.fillStyle = 'rgba(255,235,200,.28)'; c.fillRect(0, j * F + 6, S, 4); c.fillStyle = 'rgba(80,45,25,.22)'; c.fillRect(0, j * F + 12, S, 10); }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) win(c, i * B, j * F, r1, false);
    });
    const glow = make(S, S, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (r2() < 0.42) win(c, i * B, j * F, r2, true); });
    return { map, glow };
  })();

  const lime = (() => {
    const p = (() => { const seed = 21, r1 = rng(seed), r2 = rng(seed + 9);
      const win = (c: Ctx, x: number, y: number, r: () => number, g: boolean) => {
        c.fillStyle = g ? WARM[1] : r() > 0.5 ? '#1d3a4a' : '#24505e'; c.fillRect(x + 30, y + 22, 68, 70);
        if (!g) { const gl = c.createLinearGradient(x + 30, y + 22, x + 98, y + 92); gl.addColorStop(0, 'rgba(160,220,230,.5)'); gl.addColorStop(0.5, 'rgba(160,220,230,.05)'); gl.addColorStop(1, 'rgba(10,25,35,.35)'); c.fillStyle = gl; c.fillRect(x + 30, y + 22, 68, 70); c.fillStyle = 'rgba(240,230,200,.55)'; c.fillRect(x + 31, y + 24, 18, 66); }
        c.strokeStyle = '#f4efe4'; c.lineWidth = 5; c.strokeRect(x + 30, y + 22, 68, 70);
        c.fillStyle = '#f4efe4'; c.fillRect(x + 62, y + 22, 4, 70); c.fillRect(x + 30, y + 52, 68, 4);
        c.fillStyle = g ? '#6a5a40' : '#1fa79c'; c.fillRect(x + 12, y + 22, 17, 70); c.fillRect(x + 99, y + 22, 17, 70);
        if (!g) { c.fillStyle = 'rgba(255,255,255,.22)'; for (let k = 0; k < 9; k++) { c.fillRect(x + 13, y + 27 + k * 7, 15, 2); c.fillRect(x + 100, y + 27 + k * 7, 15, 2); } }
        c.fillStyle = 'rgba(60,40,25,.3)'; c.fillRect(x + 16, y + 96, 96, 8);
        c.fillStyle = g ? '#6a5a40' : '#e9e2d2'; c.fillRect(x + 14, y + 93, 100, 6);
        for (let k = 0; k < 11; k++) { c.fillStyle = g ? 'rgba(255,255,255,.06)' : 'rgba(40,60,70,.45)'; c.fillRect(x + 18 + k * 9, y + 99, 3, 22); }
        c.fillStyle = g ? '#6a5a40' : '#e9e2d2'; c.fillRect(x + 12, y + 118, 104, 5);
        if (r() > 0.55 && !g) { c.fillStyle = '#a34f2a'; c.fillRect(x + 104, y + 104, 16, 16); c.fillStyle = '#3f7f45'; c.beginPath(); c.arc(x + 112, y + 100, 11, 0, 7); c.fill(); }
      };
      const map = make(S, S, (c) => { vgrad(c, S, S, '#f6f1e6', '#e3ddd0'); speck(c, S, S, 5000, 5, 0.05, 3); blobs(c, S, S, 10, 6, '120,110,90', 0.1, 80); c.fillStyle = '#cfc6b4'; for (let j = 0; j < 4; j++) c.fillRect(0, j * F + 120, S, 8); c.fillStyle = 'rgba(40,30,20,.16)'; for (let j = 0; j < 4; j++) c.fillRect(0, j * F + 128, S, 9); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) win(c, i * B, j * F, r1, false); });
      const glow = make(S, S, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (r2() < 0.45) win(c, i * B, j * F, r2, true); });
      return { map, glow };
    })(); return p;
  })();

  const glass = (() => {
    const seed = 31, r1 = rng(seed), r2 = rng(seed + 9);
    const win = (c: Ctx, x: number, y: number, r: () => number, g: boolean) => {
      if (g) { c.fillStyle = WARM[Math.floor(r() * 4)]; c.fillRect(x + 6, y + 16, 116, 92); c.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 7; k++) c.fillRect(x + 8, y + 18 + k * 13, 112, 3); return; }
      const gr = c.createLinearGradient(x, y + 16, x + B, y + 108);
      gr.addColorStop(0, r() > 0.5 ? '#a8e0e4' : '#7cc6d2'); gr.addColorStop(0.45, '#3f8296'); gr.addColorStop(1, '#1f4457');
      c.fillStyle = gr; c.fillRect(x + 6, y + 16, 116, 92);
      c.fillStyle = `rgba(10,35,50,${0.1 + r() * 0.3})`; c.fillRect(x + 6, y + 16, 116, 34);
      const b = r(); if (b > 0.5) { c.fillStyle = 'rgba(240,240,225,.2)'; for (let k = 0; k < 6; k++) c.fillRect(x + 10, y + 40 + k * 10, 108, 3); }
      if (r() > 0.6) { c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.moveTo(x + 20, y + 108); c.lineTo(x + 62, y + 16); c.lineTo(x + 84, y + 16); c.lineTo(x + 42, y + 108); c.fill(); }
      c.fillStyle = '#dcd6c6'; c.fillRect(x, y + 2, B, 14); c.fillRect(x, y + 2, 7, F); c.fillRect(x + 4, y + 108, B - 4, 8);
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x, y + 16, B, 5);
    };
    const map = make(S, S, (c) => {
      vgrad(c, S, S, '#3e7c8c', '#20485a'); speck(c, S, S, 4000, 7, 0.06, 2);
      for (let j = 0; j < 4; j++) { c.fillStyle = 'rgba(230,225,205,.55)'; c.fillRect(0, j * F + 2, S, 12); }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) win(c, i * B, j * F, r1, false);
    });
    const glow = make(S, S, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (r2() < 0.52) win(c, i * B, j * F, r2, true); });
    return { map, glow };
  })();

  const brick = (() => {
    const seed = 41, r1 = rng(seed), r2 = rng(seed + 9);
    const win = (c: Ctx, x: number, y: number, r: () => number, g: boolean) => {
      c.fillStyle = g ? WARM[Math.floor(r() * 3)] : r() > 0.5 ? '#20323c' : '#2c3c48'; c.fillRect(x + 26, y + 20, 54, 74);
      if (!g) { const gl = c.createLinearGradient(x + 26, y + 20, x + 80, y + 94); gl.addColorStop(0, 'rgba(170,215,225,.42)'); gl.addColorStop(1, 'rgba(10,20,30,.1)'); c.fillStyle = gl; c.fillRect(x + 26, y + 20, 54, 74); c.fillStyle = r() > 0.5 ? 'rgba(170,50,40,.5)' : 'rgba(150,180,175,.4)'; c.fillRect(x + 28, y + 22, 22, 70); }
      c.strokeStyle = '#e8e2d2'; c.lineWidth = 5; c.strokeRect(x + 26, y + 20, 54, 74); c.fillStyle = '#e8e2d2'; c.fillRect(x + 51, y + 20, 3, 74); c.fillRect(x + 26, y + 54, 54, 3);
      c.fillStyle = g ? '#6a5a40' : '#e0d8c4'; c.fillRect(x + 20, y + 92, 66, 7); c.fillStyle = 'rgba(30,15,10,.4)'; c.fillRect(x + 22, y + 99, 64, 6);
      if (r() > 0.5) { c.fillStyle = '#d8d8d0'; c.fillRect(x + 92, y + 58, 26, 20); c.fillStyle = '#7a7a76'; for (let k = 0; k < 4; k++) c.fillRect(x + 95, y + 62 + k * 4, 20, 2); c.fillStyle = 'rgba(20,15,10,.35)'; c.fillRect(x + 92, y + 78, 26, 5); }
      if (r() > 0.55) { c.fillStyle = 'rgba(25,20,15,.5)'; c.fillRect(x + 22, y + 106, 62, 22); for (let k = 0; k < 7; k++) { c.fillStyle = '#2c2c2c'; c.fillRect(x + 25 + k * 9, y + 106, 3, 22); } c.fillStyle = '#2c2c2c'; c.fillRect(x + 22, y + 104, 62, 4); }
    };
    const map = make(S, S, (c) => {
      vgrad(c, S, S, '#cf9265', '#b97a52');
      const rb = rng(43);
      for (let y = 0; y < S; y += 9) for (let x = (y / 9) % 2 ? -11 : 0; x < S; x += 22) { const v = rb(); c.fillStyle = `rgba(${v > 0.5 ? '255,200,150' : '90,40,20'},${0.04 + v * 0.1})`; c.fillRect(x + 1, y + 1, 20, 7); }
      c.fillStyle = 'rgba(235,225,205,.5)'; for (let y = 0; y < S; y += 9) c.fillRect(0, y, S, 1.4);
      speck(c, S, S, 7000, 7, 0.1, 2); blobs(c, S, S, 12, 8, '60,30,15', 0.16, 80);
      for (let j = 0; j < 4; j++) { c.fillStyle = '#e8d9bd'; c.fillRect(0, j * F, S, 10); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, j * F + 10, S, 6); }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) win(c, i * B, j * F, r1, false);
    });
    const glow = make(S, S, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (r2() < 0.46) win(c, i * B, j * F, r2, true); });
    return { map, glow };
  })();

  const metal = (() => {
    const seed = 51, r1 = rng(seed), r2 = rng(seed + 9);
    const win = (c: Ctx, x: number, y: number, r: () => number, g: boolean) => {
      if (y % 256 !== 0) return;
      c.fillStyle = g ? WARM[Math.floor(r() * 3)] : '#3d5f6a'; c.fillRect(x + 14, y + 18, 100, 30);
      if (!g) { c.fillStyle = 'rgba(180,225,235,.28)'; c.fillRect(x + 16, y + 20, 96, 10); c.fillStyle = '#22343c'; for (let k = 1; k < 5; k++) c.fillRect(x + 14 + k * 20, y + 18, 3, 30); }
      c.strokeStyle = '#8b9a97'; c.lineWidth = 4; c.strokeRect(x + 14, y + 18, 100, 30);
    };
    const map = make(S, S, (c) => {
      c.fillStyle = '#a9b6b2'; c.fillRect(0, 0, S, S);
      for (let x = 0; x < S; x += 8) { c.fillStyle = 'rgba(25,45,50,.32)'; c.fillRect(x, 0, 3, S); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x + 4, 0, 2, S); }
      const r = rng(53); for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S; const gr = c.createLinearGradient(x, y, x, y + 110); gr.addColorStop(0, `rgba(140,70,35,${0.12 + r() * 0.22})`); gr.addColorStop(1, 'rgba(140,70,35,0)'); c.fillStyle = gr; c.fillRect(x, y, 4 + r() * 10, 60 + r() * 80); }
      for (let j = 0; j < 4; j++) { c.fillStyle = '#8b9a97'; c.fillRect(0, j * F + 4, S, 5); }
      blobs(c, S, S, 12, 55, '60,70,70', 0.14, 90);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) win(c, i * B, j * F, r1, false);
    });
    const glow = make(S, S, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (r2() < 0.4) win(c, i * B, j * F, r2, true); });
    return { map, glow };
  })();

  const names = ['نان سنگک', 'فلافل لنج', 'موبایل مرجان', 'عطاری صدف', 'کتاب موج', 'میوهٔ باران', 'قهوهٔ شرجی', 'پارچهٔ آفتاب'];
  const cols = ['#b5432e', '#1a8f88', '#e2a11f', '#28416b', '#7d2f57', '#3f7f45', '#6b4329', '#c9603a'];
  const SW = 1024, SH = 256, sb = SW / 8;
  const shopDraw = (g: boolean) => (c: Ctx) => {
    vgrad(c, SW, SH, g ? '#000' : '#d8ccb6', g ? '#000' : '#c2b59e');
    if (!g) { speck(c, SW, SH, 3000, 61, 0.07, 3); blobs(c, SW, SH, 12, 62, '80,60,40', 0.12, 60); }
    for (let i = 0; i < 8; i++) {
      const x = i * sb;
      if (!g) { c.fillStyle = '#8d7f6b'; c.fillRect(x, 0, 5, SH); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x + 5, 0, 3, SH); }
      // display window
      c.fillStyle = g ? '#e3ac60' : '#1c2f3a'; c.fillRect(x + 12, 104, 82, 138);
      if (!g) {
        const gl = c.createLinearGradient(x + 12, 104, x + 94, 242); gl.addColorStop(0, 'rgba(170,215,225,.42)'); gl.addColorStop(1, 'rgba(12,25,35,.15)'); c.fillStyle = gl; c.fillRect(x + 12, 104, 82, 138);
        c.fillStyle = 'rgba(255,220,160,.25)'; c.fillRect(x + 16, 150, 74, 5); c.fillStyle = 'rgba(255,220,160,.2)'; c.fillRect(x + 16, 200, 74, 5);
        for (let k = 0; k < 4; k++) { c.fillStyle = ['#c9603a', '#3f7f45', '#e2a11f', '#7d2f57'][k]; c.fillRect(x + 20 + k * 17, 168 + (k % 2) * 26, 13, 26); }
        c.strokeStyle = '#e9e2d2'; c.lineWidth = 4; c.strokeRect(x + 12, 104, 82, 138); c.fillStyle = '#e9e2d2'; c.fillRect(x + 51, 104, 3, 138);
      }
      // door
      c.fillStyle = g ? '#8a6a3a' : '#5a3a26'; c.fillRect(x + 102, 104, 24, 152);
      if (!g) { c.fillStyle = 'rgba(240,225,190,.25)'; c.fillRect(x + 106, 112, 16, 60); c.fillStyle = '#d9c07a'; c.beginPath(); c.arc(x + 108, 182, 2.6, 0, 7); c.fill(); }
      // awning
      for (let s = 0; s < 8; s++) { c.fillStyle = g ? '#5a5040' : s % 2 ? '#f3e9d6' : cols[i]; c.fillRect(x + 6 + s * 15.2, 84, 15.2, 20); }
      if (!g) { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x + 6, 104, 122, 5); }
      // sign board
      c.fillStyle = g ? '#2a1c14' : cols[i]; c.fillRect(x + 6, 10, 122, 62);
      if (!g) { c.strokeStyle = 'rgba(255,243,212,.65)'; c.lineWidth = 3; c.strokeRect(x + 10, 14, 114, 54); }
      c.fillStyle = '#fff6dd'; c.font = '42px "Vazir FD", Lalezar, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(names[i], x + 67, 44, 110);
    }
    if (!g) { c.fillStyle = '#8c7c66'; c.fillRect(0, 0, SW, 8); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 8, SW, 4); }
  };
  const shop = { map: make(SW, SH, shopDraw(false)), glow: make(SW, SH, shopDraw(true)) };
  return { mud, lime, glass, brick, metal, shop };
}

/** One lane-less road strip: 14m across, 50m along. Wraps on both axes. */
export function roadTexture(cross: boolean) {
  const W = 512, H = 1024;
  return make(W, H, (c) => {
    vgrad(c, W, H, '#54575c', '#4d5055');
    if (IMG.asphalt) { for (let y = 0; y < H; y += 146) for (let x = 0; x < W; x += 146) c.drawImage(IMG.asphalt, x, y, 146, 146); c.fillStyle = 'rgba(80,83,90,.28)'; c.fillRect(0, 0, W, H); }
    else speck(c, W, H, 26000, 17, 0.13, 2.4);
    const r = rng(19);
    // wheel wear bands
    for (const x of [92, 176, 336, 420]) { const gr = c.createLinearGradient(x - 34, 0, x + 34, 0); gr.addColorStop(0, 'rgba(20,20,24,0)'); gr.addColorStop(0.5, 'rgba(20,20,24,.16)'); gr.addColorStop(1, 'rgba(20,20,24,0)'); c.fillStyle = gr; c.fillRect(x - 34, 0, 68, H); }
    blobs(c, W, H, 26, 21, '18,18,22', 0.2, 110); blobs(c, W, H, 14, 23, '150,150,150', 0.07, 90);
    // cracks and patches
    for (let i = 0; i < 12; i++) { let x = r() * W, y = r() * H; c.strokeStyle = `rgba(16,16,20,${0.25 + r() * 0.3})`; c.lineWidth = 1 + r() * 1.8; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 7; k++) { x += r() * 34 - 17; y += 12 + r() * 26; c.lineTo(x, y); } c.stroke(); }
    for (let i = 0; i < 4; i++) { const x = r() * (W - 120), y = r() * (H - 160), w = 60 + r() * 70, h = 50 + r() * 90; c.fillStyle = 'rgba(40,42,46,.35)'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(15,15,18,.5)'; c.lineWidth = 2; c.strokeRect(x, y, w, h); }
    if (!cross) {
      // double solid centre line, worn
      c.fillStyle = '#e2b23a'; c.fillRect(W / 2 - 9, 0, 6, H); c.fillRect(W / 2 + 3, 0, 6, H);
      c.fillStyle = 'rgba(84,87,92,.55)'; for (let i = 0; i < 70; i++) { const x = W / 2 - 9 + r() * 18, y = r() * H; c.fillRect(x, y, 4 + r() * 6, 3 + r() * 14); }
      c.fillStyle = 'rgba(240,235,220,.8)'; c.fillRect(22, 0, 7, H); c.fillRect(W - 29, 0, 7, H);
      c.fillStyle = 'rgba(84,87,92,.6)'; for (let i = 0; i < 26; i++) { c.fillRect(22, r() * H, 7, 12 + r() * 40); c.fillRect(W - 29, r() * H, 7, 12 + r() * 40); }
      // lane arrows
      c.fillStyle = 'rgba(235,230,215,.5)'; for (const x of [148, 364]) { c.beginPath(); c.moveTo(x, 300); c.lineTo(x - 20, 360); c.lineTo(x - 7, 360); c.lineTo(x - 7, 440); c.lineTo(x + 7, 440); c.lineTo(x + 7, 360); c.lineTo(x + 20, 360); c.closePath(); c.fill(); }
    } else {
      for (const y0 of [20, H - 132]) for (let i = 0; i < 10; i++) { c.fillStyle = 'rgba(238,234,222,.86)'; const x = 16 + i * 48; c.fillRect(x, y0, 28, 112); c.fillStyle = 'rgba(80,83,88,.45)'; for (let k = 0; k < 5; k++) c.fillRect(x + r() * 28, y0 + r() * 112, 9, 7); }
      c.fillStyle = 'rgba(240,235,220,.8)'; c.fillRect(22, 0, 7, 20); c.fillRect(W - 29, 0, 7, 20); c.fillRect(22, H - 20, 7, 20); c.fillRect(W - 29, H - 20, 7, 20);
    }
    // asphalt sheen speckle
    for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(210,215,225,${0.02 + r() * 0.06})`; c.fillRect(r() * W, r() * H, 1.5, 1.5); }
  });
}
/** 2m × 2m tile: four slabs of one metre. */
export function paveTexture() {
  return make(256, 256, (c) => {
    if (IMG.pavers) { c.drawImage(IMG.pavers, 0, 0, 256, 256); c.fillStyle = 'rgba(240,232,215,.18)'; c.fillRect(0, 0, 256, 256); return; }
    vgrad(c, 256, 256, '#e8e1d3', '#dcd4c4'); speck(c, 256, 256, 5000, 23, 0.12, 2.5);
    const r = rng(27);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = i * 128, y = j * 128; c.fillStyle = `rgba(${r() > 0.5 ? '255,250,240' : '120,100,80'},${0.03 + r() * 0.05})`; c.fillRect(x, y, 128, 128); }
    c.strokeStyle = 'rgba(80,65,48,.34)'; c.lineWidth = 2.5;
    for (let i = 0; i <= 256; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); }
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 64) { c.beginPath(); c.moveTo(i + 2.5, 0); c.lineTo(i + 2.5, 256); c.stroke(); c.beginPath(); c.moveTo(0, i + 2.5); c.lineTo(256, i + 2.5); c.stroke(); }
    blobs(c, 256, 256, 8, 29, '70,55,40', 0.14, 50); speck(c, 256, 256, 2600, 24, 0.1, 2);
  });
}
export function sandTexture() {
  return make(512, 512, (c) => {
    if (IMG.sand) { c.drawImage(IMG.sand, 0, 0, 512, 512); c.globalAlpha = 0.35; c.fillStyle = '#f0c088'; c.fillRect(0, 0, 512, 512); c.globalAlpha = 1; return; }
    vgrad(c, 512, 512, '#e6a869', '#d08e55'); speck(c, 512, 512, 14000, 31, 0.16, 3);
    const r = rng(33);
    for (let i = 0; i < 26; i++) { const y = r() * 512, amp = 6 + r() * 16, f = 0.012 + r() * 0.02; c.strokeStyle = `rgba(${r() > 0.5 ? '255,225,180' : '140,80,40'},${0.06 + r() * 0.12})`; c.lineWidth = 3 + r() * 8; c.beginPath(); for (let x = 0; x <= 512; x += 16) { const yy = y + Math.sin(x * f + i) * amp; if (x === 0) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); }
    blobs(c, 512, 512, 18, 35, '110,60,30', 0.14, 100); speck(c, 512, 512, 5000, 36, 0.18, 2);
  });
}
export function seaTexture() {
  return make(512, 512, (c) => {
    vgrad(c, 512, 512, '#1f9fa8', '#177d92');
    const r = rng(77);
    for (let i = 0; i < 420; i++) {
      const x = r() * 512, y = r() * 512, w = 14 + r() * 60, h = 2 + r() * 8;
      c.strokeStyle = r() > 0.35 ? `rgba(200,245,238,${0.07 + r() * 0.3})` : 'rgba(6,60,88,.28)'; c.lineWidth = 1 + r() * 2.6;
      for (const ox of [0, -512]) { c.beginPath(); c.moveTo(x + ox, y); c.quadraticCurveTo(x + ox + w / 2, y - h, x + ox + w, y); c.stroke(); }
    }
    blobs(c, 512, 512, 20, 79, '4,50,80', 0.2, 100);
  });
}
export function glowTexture() {
  return make(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }, false);
}
export function signTexture(labels: { text: string; bg: string }[]) {
  return make(512, 128 * labels.length, (c) => {
    labels.forEach((l, i) => {
      const y = i * 128, gr = c.createLinearGradient(0, y, 0, y + 128); gr.addColorStop(0, l.bg); gr.addColorStop(1, '#1a1a22');
      c.fillStyle = l.bg; c.fillRect(0, y, 512, 128); c.fillStyle = gr; c.globalAlpha = 0.35; c.fillRect(0, y, 512, 128); c.globalAlpha = 1;
      c.strokeStyle = '#fff3d4'; c.lineWidth = 5; c.strokeRect(10, y + 10, 492, 108);
      c.fillStyle = '#fff3d4'; c.font = '76px "Vazir FD", Lalezar, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = '#000'; c.shadowBlur = 14; c.fillText(l.text, 256, y + 68, 430); c.shadowBlur = 0;
    });
  }, false);
}

/** Persian glazed tiles for landmarks. */
export function tileTexture() {
  return make(512, 512, (c) => { if (IMG.tiles) c.drawImage(IMG.tiles, 0, 0, 512, 512); else { c.fillStyle = '#1f6f9c'; c.fillRect(0, 0, 512, 512); } });
}
