import asphalt from '../assets/tex/asphalt.jpg';
import keyart from '../assets/tex/keyart.jpg';
import pavers from '../assets/tex/pavers.jpg';
import sand from '../assets/tex/sand.jpg';
import tiles from '../assets/tex/tiles.jpg';
import { loadGlbCars, registerGlbUrls } from './cars/glb';

/** Generated photo textures and real car meshes, inlined into the single HTML file and decoded before the world is built. */
export const IMG: Partial<Record<'asphalt' | 'pavers' | 'sand' | 'tiles', HTMLImageElement>> = {};
export const KEYART = keyart;

/** Music dropped into src/assets/radio — the ONLY radio content: one network (station) per track. */
const radioRaw = import.meta.glob('../assets/radio/*.{mp3,ogg,wav,m4a,flac,opus,aac}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
/** Persian titles for the uploaded tracks (falls back to the cleaned file name). */
const RADIO_TITLES: [string, string][] = [
  ['ashegh-nabodi', 'عاشق نبودی می‌دونم | امید عامری'],
  ['be-delam-moond', 'به دلم موند (رمیکس) | حمید عسکری'],
  ['eshghe-man', 'عشقه من | کورش سنتی'],
  ['vaysa-donya', 'وایسا دنیا | رضا صادقی'],
];
export const RADIO_STATIONS: { name: string; url: string }[] = Object.keys(radioRaw).sort().map((k) => {
  const base = k.split('/').pop()!.replace(/\.[a-z0-9]+$/i, '');
  const title = RADIO_TITLES.find(([key]) => base.includes(key));
  return { name: title ? title[1] : base.replace(/[-_]+/g, ' '), url: radioRaw[k] };
});
export const RADIO_TRACKS: string[] = RADIO_STATIONS.map((s) => s.url);

/** Every car mesh uploaded to the repo, resolved to build URLs. */
const glbRaw = import.meta.glob('../assets/cars/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export async function loadAssets() {
  const list = { asphalt, pavers, sand, tiles } as const;
  await Promise.all(Object.entries(list).map(async ([k, src]) => {
    const im = new Image(); im.src = src;
    try { await im.decode(); IMG[k as keyof typeof list] = im; } catch { /* fall back to procedural */ }
  }));
  registerGlbUrls(glbRaw);
  await loadGlbCars();
}
