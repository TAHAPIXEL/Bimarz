/** Real-world figures (metres, kg, km/h, s) and body design parameters for every road vehicle. */
export type Kind = 'pride' | 'tiba' | 'saina' | 'quik' | 'p206' | 'pars' | 'samand' | 'dena' | 'shahin' | 'l90' | 'paykan' | 'zamyad' | 'khavar' | 'cg125' | 'gt' | 'hyper' | 'ev' | 'cyber' | 'f1' | 'taxi' | 'gasht' | 'moj';
export type Rim = 'cover' | 'steel' | 'five' | 'multi' | 'split' | 'sport' | 'moto';
/** Lamp / grille outline as columns: [x as fraction of half width, bottom, top] with heights relative to a reference line. */
export type Cols = [number, number, number][];

export interface Design {
  type: 'sedan' | 'hatch' | 'pickup' | 'truck' | 'bike' | 'boat';
  fo: number; clear: number; noseY: number; cowl: number; cowlY: number; roofF: number; roofR: number; deck: number; deckY: number; tailY: number;
  bp: number; cw: number; roofW: number; round: number; slope: number;
  head: Cols; grille: Cols; intake: Cols; tail: Cols; tailRef?: number;
  grilleStyle: 'slats' | 'chrome' | 'mesh' | 'bar'; rim: Rim; cabin: number;
  round4?: boolean; cladding?: boolean; rails?: boolean; chromeBumper?: boolean; strip?: 'red' | 'chrome' | 'black'; spoiler?: boolean;
}
export interface CarInfo {
  name: string; maker: string; L: number; W: number; H: number; wb: number; track: number; tyre: string; wheel: number; mass: number;
  top: number; zeroTo100: number; grip: number; drive: 'f' | 'r'; soft: number; colors: number[]; design: Design;
}

export const PAINTS: { hex: number; name: string }[] = [
  { hex: 0xeef0f0, name: 'سفید' }, { hex: 0xaab0b6, name: 'نقره‌ای متالیک' }, { hex: 0x565d66, name: 'نوک‌مدادی' }, { hex: 0x0e1013, name: 'مشکی متالیک' },
  { hex: 0x9c1420, name: 'آلبالویی' }, { hex: 0x173a74, name: 'سرمه‌ای' }, { hex: 0x2f7f86, name: 'آبی دریایی' }, { hex: 0xb9a47e, name: 'بژ' }, { hex: 0xd2541c, name: 'نارنجی' },
];
const W = 0xeef0f0, S = 0xaab0b6, G = 0x565d66, K = 0x0e1013, R = 0x9c1420, B = 0x173a74;
/** Weighted the way Iranian streets look: mostly white, silver and grey. */
const STREET = [W, W, W, W, W, S, S, G, G, K, R, B];

export const CARS: Record<Exclude<Kind, 'moj'>, CarInfo> = {
  pride: {
    name: 'پراید ۱۳۱', maker: 'سایپا', L: 3.935, W: 1.605, H: 1.455, wb: 2.345, track: 1.405, tyre: '165/65 R13', wheel: 0.272, mass: 915, top: 160, zeroTo100: 14, grip: 6.6, drive: 'f', soft: 0.85, colors: STREET,
    design: { type: 'sedan', fo: 0.73, clear: 0.17, noseY: 0.74, cowl: 0.98, cowlY: 0.94, roofF: 1.6, roofR: 2.78, deck: 3.28, deckY: 1.0, tailY: 0.99, bp: 2.2, cw: 0.16, roofW: 0.74, round: 0.17, slope: 0.34,
      head: [[0.42, -0.16, -0.05], [0.68, -0.17, -0.03], [0.9, -0.15, -0.02]], grille: [[0, -0.15, -0.07], [0.38, -0.15, -0.07]], intake: [[0, -0.4, -0.3], [0.55, -0.4, -0.3]],
      tail: [[0.52, -0.2, -0.04], [0.75, -0.2, -0.04], [0.92, -0.19, -0.04]], grilleStyle: 'slats', rim: 'cover', cabin: 0x4b4f55, strip: 'black' },
  },
  tiba: {
    name: 'تیبا', maker: 'سایپا', L: 4.14, W: 1.64, H: 1.47, wb: 2.41, track: 1.41, tyre: '175/60 R14', wheel: 0.283, mass: 1010, top: 165, zeroTo100: 13.5, grip: 7, drive: 'f', soft: 0.7, colors: STREET,
    design: { type: 'sedan', fo: 0.8, clear: 0.165, noseY: 0.73, cowl: 0.98, cowlY: 0.95, roofF: 1.68, roofR: 2.83, deck: 3.48, deckY: 1.04, tailY: 1.03, bp: 2.27, cw: 0.17, roofW: 0.72, round: 0.24, slope: 0.45,
      head: [[0.4, -0.15, -0.07], [0.62, -0.17, -0.02], [0.88, -0.11, 0]], grille: [[0, -0.13, -0.08], [0.34, -0.13, -0.08]], intake: [[0, -0.4, -0.25], [0.3, -0.4, -0.25], [0.52, -0.37, -0.28]],
      tail: [[0.55, -0.2, -0.05], [0.75, -0.22, -0.03], [0.93, -0.18, 0]], grilleStyle: 'bar', rim: 'cover', cabin: 0x56585c },
  },
  saina: {
    name: 'ساینا', maker: 'سایپا', L: 4.215, W: 1.663, H: 1.485, wb: 2.41, track: 1.41, tyre: '185/60 R14', wheel: 0.289, mass: 1050, top: 175, zeroTo100: 13, grip: 7.2, drive: 'f', soft: 0.65, colors: STREET,
    design: { type: 'sedan', fo: 0.84, clear: 0.17, noseY: 0.75, cowl: 1.0, cowlY: 0.97, roofF: 1.72, roofR: 2.88, deck: 3.54, deckY: 1.07, tailY: 1.05, bp: 2.3, cw: 0.18, roofW: 0.72, round: 0.24, slope: 0.45,
      head: [[0.36, -0.13, -0.07], [0.62, -0.16, -0.02], [0.91, -0.08, 0.01]], grille: [[0, -0.19, -0.08], [0.33, -0.17, -0.08]], intake: [[0, -0.42, -0.26], [0.36, -0.42, -0.26], [0.55, -0.38, -0.29]],
      tail: [[0.5, -0.17, -0.05], [0.72, -0.2, -0.04], [0.93, -0.16, -0.02]], grilleStyle: 'chrome', rim: 'multi', cabin: 0x3a3d42, strip: 'chrome' },
  },
  quik: {
    name: 'کوییک', maker: 'سایپا', L: 4.005, W: 1.678, H: 1.515, wb: 2.415, track: 1.41, tyre: '185/60 R14', wheel: 0.29, mass: 1063, top: 170, zeroTo100: 13, grip: 7.3, drive: 'f', soft: 0.6,
    colors: [W, W, W, S, G, K, R, 0x2f7f86, 0xd2541c],
    design: { type: 'hatch', fo: 0.84, clear: 0.19, noseY: 0.77, cowl: 1.0, cowlY: 0.99, roofF: 1.72, roofR: 3.28, deck: 3.84, deckY: 1.08, tailY: 1.02, bp: 2.32, cw: 0.24, roofW: 0.72, round: 0.24, slope: 0.45,
      head: [[0.34, -0.12, -0.06], [0.6, -0.15, -0.02], [0.91, -0.09, 0.02]], grille: [[0, -0.19, -0.07], [0.3, -0.17, -0.07]], intake: [[0, -0.42, -0.27], [0.4, -0.42, -0.27], [0.56, -0.38, -0.3]],
      tail: [[0.72, -0.25, -0.02], [0.93, -0.22, -0.03]], tailRef: 1.08, grilleStyle: 'mesh', rim: 'five', cabin: 0x2e3034, cladding: true, rails: true },
  },
  p206: {
    name: 'پژو ۲۰۶', maker: 'ایران‌خودرو', L: 3.835, W: 1.652, H: 1.428, wb: 2.442, track: 1.43, tyre: '175/65 R14', wheel: 0.292, mass: 1025, top: 172, zeroTo100: 12, grip: 8, drive: 'f', soft: 0.45,
    colors: [W, W, W, S, G, K, R, B],
    design: { type: 'hatch', fo: 0.77, clear: 0.16, noseY: 0.73, cowl: 0.99, cowlY: 0.95, roofF: 1.72, roofR: 3.0, deck: 3.67, deckY: 1.04, tailY: 0.99, bp: 2.28, cw: 0.3, roofW: 0.71, round: 0.3, slope: 0.55,
      head: [[0.38, -0.16, -0.11], [0.54, -0.19, -0.04], [0.74, -0.16, 0], [0.91, -0.06, 0.025]], grille: [[0, -0.14, -0.09], [0.3, -0.15, -0.09]], intake: [[0, -0.42, -0.23], [0.32, -0.42, -0.23], [0.52, -0.35, -0.28]],
      tail: [[0.7, -0.26, -0.03], [0.83, -0.29, 0], [0.94, -0.23, -0.03]], tailRef: 1.03, grilleStyle: 'mesh', rim: 'five', cabin: 0x2b2d31 },
  },
  pars: {
    name: 'پژو پارس', maker: 'ایران‌خودرو', L: 4.498, W: 1.704, H: 1.41, wb: 2.669, track: 1.45, tyre: '185/65 R15', wheel: 0.31, mass: 1174, top: 187, zeroTo100: 12, grip: 7.7, drive: 'f', soft: 0.55, colors: STREET,
    design: { type: 'sedan', fo: 0.92, clear: 0.16, noseY: 0.71, cowl: 1.22, cowlY: 0.93, roofF: 1.98, roofR: 3.18, deck: 3.77, deckY: 0.99, tailY: 0.99, bp: 2.58, cw: 0.2, roofW: 0.73, round: 0.2, slope: 0.42,
      head: [[0.36, -0.14, -0.06], [0.62, -0.16, -0.025], [0.92, -0.12, 0]], grille: [[0, -0.15, -0.06], [0.32, -0.14, -0.06]], intake: [[0, -0.39, -0.29], [0.6, -0.38, -0.3]],
      tail: [[0.44, -0.2, -0.07], [0.7, -0.21, -0.06], [0.93, -0.2, -0.05]], grilleStyle: 'chrome', rim: 'multi', cabin: 0x5d5a55, strip: 'red' },
  },
  samand: {
    name: 'سمند LX', maker: 'ایران‌خودرو', L: 4.502, W: 1.72, H: 1.46, wb: 2.671, track: 1.455, tyre: '185/65 R15', wheel: 0.31, mass: 1220, top: 185, zeroTo100: 12.5, grip: 7.4, drive: 'f', soft: 0.6, colors: STREET,
    design: { type: 'sedan', fo: 0.93, clear: 0.165, noseY: 0.76, cowl: 1.18, cowlY: 0.98, roofF: 1.95, roofR: 3.12, deck: 3.74, deckY: 1.07, tailY: 1.07, bp: 2.54, cw: 0.2, roofW: 0.72, round: 0.27, slope: 0.46,
      head: [[0.4, -0.16, -0.09], [0.62, -0.19, -0.03], [0.9, -0.13, 0.015]], grille: [[0, -0.18, -0.07], [0.33, -0.15, -0.07]], intake: [[0, -0.42, -0.3], [0.5, -0.41, -0.3]],
      tail: [[0.55, -0.2, -0.06], [0.73, -0.23, -0.04], [0.93, -0.2, -0.01]], grilleStyle: 'chrome', rim: 'multi', cabin: 0x55534f, strip: 'chrome' },
  },
  dena: {
    name: 'دنا پلاس', maker: 'ایران‌خودرو', L: 4.559, W: 1.72, H: 1.46, wb: 2.671, track: 1.455, tyre: '205/55 R16', wheel: 0.316, mass: 1334, top: 205, zeroTo100: 10, grip: 8.3, drive: 'f', soft: 0.4,
    colors: [W, W, W, S, G, G, K, K, R],
    design: { type: 'sedan', fo: 0.96, clear: 0.165, noseY: 0.77, cowl: 1.2, cowlY: 1.0, roofF: 1.99, roofR: 3.13, deck: 3.82, deckY: 1.09, tailY: 1.08, bp: 2.57, cw: 0.21, roofW: 0.71, round: 0.28, slope: 0.46,
      head: [[0.37, -0.12, -0.065], [0.66, -0.13, -0.02], [0.93, -0.07, 0.02]], grille: [[0, -0.2, -0.06], [0.3, -0.19, -0.06]], intake: [[0, -0.44, -0.27], [0.42, -0.44, -0.27], [0.66, -0.38, -0.31]],
      tail: [[0.4, -0.13, -0.06], [0.7, -0.16, -0.05], [0.95, -0.13, -0.01]], grilleStyle: 'mesh', rim: 'split', cabin: 0x222327, strip: 'chrome', spoiler: true },
  },
  shahin: {
    name: 'شاهین', maker: 'سایپا', L: 4.46, W: 1.769, H: 1.502, wb: 2.65, track: 1.5, tyre: '205/55 R16', wheel: 0.316, mass: 1270, top: 190, zeroTo100: 13, grip: 8.2, drive: 'f', soft: 0.45,
    colors: [W, W, W, S, G, K, R, B],
    design: { type: 'sedan', fo: 0.92, clear: 0.175, noseY: 0.8, cowl: 1.14, cowlY: 1.02, roofF: 1.9, roofR: 3.04, deck: 3.77, deckY: 1.12, tailY: 1.11, bp: 2.5, cw: 0.22, roofW: 0.71, round: 0.29, slope: 0.4,
      head: [[0.36, -0.1, -0.045], [0.72, -0.11, -0.02], [0.93, -0.1, 0.03]], grille: [[0, -0.25, -0.05], [0.32, -0.23, -0.05]], intake: [[0, -0.47, -0.31], [0.5, -0.46, -0.31], [0.72, -0.4, -0.3]],
      tail: [[0, -0.1, -0.075], [0.5, -0.11, -0.07], [0.72, -0.17, -0.05], [0.94, -0.16, -0.02]], grilleStyle: 'mesh', rim: 'split', cabin: 0x1f2024, strip: 'chrome' },
  },
  l90: {
    name: 'تندر ۹۰ (ال۹۰)', maker: 'رنو پارس', L: 4.248, W: 1.74, H: 1.525, wb: 2.63, track: 1.47, tyre: '185/65 R15', wheel: 0.31, mass: 1115, top: 183, zeroTo100: 10.7, grip: 7.6, drive: 'f', soft: 0.6, colors: STREET,
    design: { type: 'sedan', fo: 0.8, clear: 0.175, noseY: 0.8, cowl: 1.05, cowlY: 1.02, roofF: 1.8, roofR: 3.0, deck: 3.6, deckY: 1.14, tailY: 1.13, bp: 2.42, cw: 0.19, roofW: 0.73, round: 0.25, slope: 0.38,
      head: [[0.44, -0.18, -0.07], [0.68, -0.19, -0.02], [0.9, -0.16, -0.01]], grille: [[0, -0.15, -0.07], [0.4, -0.16, -0.07]], intake: [[0, -0.45, -0.32], [0.5, -0.43, -0.32]],
      tail: [[0.66, -0.26, -0.02], [0.8, -0.28, 0], [0.94, -0.24, -0.01]], grilleStyle: 'slats', rim: 'cover', cabin: 0x45474b, strip: 'black' },
  },
  paykan: {
    name: 'پیکان', maker: 'ایران‌ناسیونال', L: 4.27, W: 1.61, H: 1.42, wb: 2.5, track: 1.33, tyre: '165 R13', wheel: 0.29, mass: 960, top: 145, zeroTo100: 17, grip: 6.1, drive: 'r', soft: 1,
    colors: [W, W, 0xb9a47e, 0x2f7f86, B, R, 0xd2541c],
    design: { type: 'sedan', fo: 0.72, clear: 0.19, noseY: 0.82, cowl: 1.22, cowlY: 0.96, roofF: 1.72, roofR: 2.9, deck: 3.28, deckY: 0.98, tailY: 0.93, bp: 2.3, cw: 0.15, roofW: 0.76, round: 0.07, slope: 0.08,
      head: [[0.53, -0.2, -0.02], [0.75, -0.2, -0.02]], grille: [[0, -0.2, -0.03], [0.42, -0.2, -0.03]], intake: [[0, -0.42, -0.35], [0.4, -0.42, -0.35]],
      tail: [[0.74, -0.25, -0.03], [0.9, -0.25, -0.03]], grilleStyle: 'chrome', rim: 'steel', cabin: 0x6a3b32, round4: true, chromeBumper: true, strip: 'chrome' },
  },
  zamyad: {
    name: 'وانت نیسان زامیاد', maker: 'زامیاد', L: 4.69, W: 1.66, H: 1.76, wb: 2.865, track: 1.4, tyre: '7.00 R16', wheel: 0.37, mass: 1540, top: 135, zeroTo100: 19, grip: 6.2, drive: 'r', soft: 0.5,
    colors: [0x1463b0, 0x1463b0, 0x1463b0, 0x1463b0, 0xeef0f0],
    design: { type: 'pickup', fo: 0.82, clear: 0.36, noseY: 1.06, cowl: 0.82, cowlY: 1.2, roofF: 1.2, roofR: 2.3, deck: 2.44, deckY: 1.22, tailY: 1.04, bp: 2.22, cw: 0.11, roofW: 0.8, round: 0.14, slope: 0.16,
      head: [[0.6, -0.23, -0.07], [0.88, -0.23, -0.07]], grille: [[0, -0.26, -0.06], [0.55, -0.26, -0.06]], intake: [[0, -0.46, -0.39], [0.5, -0.46, -0.39]],
      tail: [[0.8, -0.34, -0.2], [0.93, -0.34, -0.2]], grilleStyle: 'slats', rim: 'steel', cabin: 0x2f3236 },
  },
  khavar: {
    name: 'کامیونت خاور', maker: 'ایران‌خودرو دیزل', L: 6.2, W: 2.2, H: 2.75, wb: 3.6, track: 1.75, tyre: '8.25 R16', wheel: 0.44, mass: 3600, top: 100, zeroTo100: 30, grip: 6.6, drive: 'r', soft: 0.45,
    colors: [0x1463b0, 0x9c1420, 0xd2541c, 0x2f7f86, 0xeef0f0],
    design: { type: 'truck', fo: 1.1, clear: 0.62, noseY: 1.5, cowl: 0.38, cowlY: 1.66, roofF: 0.68, roofR: 1.86, deck: 1.96, deckY: 1.62, tailY: 1.6, bp: 1.78, cw: 0.14, roofW: 0.84, round: 0.3, slope: 0.12,
      head: [[0.62, -0.46, -0.28], [0.82, -0.46, -0.28]], grille: [[0, -0.46, -0.12], [0.52, -0.46, -0.14]], intake: [[0, -0.68, -0.6], [0.5, -0.68, -0.6]],
      tail: [[0.66, -0.1, 0], [0.84, -0.1, 0]], grilleStyle: 'chrome', rim: 'steel', cabin: 0x35383c, chromeBumper: true },
  },
  cg125: {
    name: 'موتور ۱۲۵', maker: 'تولید داخل', L: 2.0, W: 0.74, H: 1.07, wb: 1.27, track: 0, tyre: '3.00-17', wheel: 0.305, mass: 115, top: 105, zeroTo100: 14, grip: 8, drive: 'r', soft: 0.2,
    colors: [0x0e1013, 0x9c1420, 0x173a74, 0x565d66],
    design: { type: 'bike', fo: 0.36, clear: 0.2, noseY: 0.8, cowl: 0.5, cowlY: 0.9, roofF: 1, roofR: 1.2, deck: 1.5, deckY: 0.8, tailY: 0.8, bp: 1, cw: 0, roofW: 0.5, round: 0, slope: 0, head: [], grille: [], intake: [], tail: [], grilleStyle: 'bar', rim: 'moto', cabin: 0x222222 },
  },
  // ── exotic imports: real car meshes, factory liveries (colour is baked in, so only one paint each) ──
  gt: {
    name: 'جی‌تی مسابقه‌ای', maker: 'نیمروز اسپرت', L: 4.55, W: 1.95, H: 1.25, wb: 2.65, track: 1.62, tyre: '285/30 R20', wheel: 0.335, mass: 1250, top: 300, zeroTo100: 3.6, grip: 9.2, drive: 'r', soft: 0.3,
    colors: [0xffffff],
    design: { type: 'sedan', fo: 0.92, clear: 0.14, noseY: 0.62, cowl: 1.1, cowlY: 0.85, roofF: 1.9, roofR: 2.9, deck: 3.7, deckY: 0.92, tailY: 0.94, bp: 2.4, cw: 0.2, roofW: 0.72, round: 0.2, slope: 0.5, head: [], grille: [], intake: [], tail: [], grilleStyle: 'bar', rim: 'sport', cabin: 0x1c1e22 },
  },
  hyper: {
    name: 'هایپرترک', maker: 'نیمروز اسپرت', L: 4.62, W: 2.0, H: 1.14, wb: 2.7, track: 1.66, tyre: '325/25 R21', wheel: 0.345, mass: 1180, top: 330, zeroTo100: 2.9, grip: 9.6, drive: 'r', soft: 0.22,
    colors: [0xffffff],
    design: { type: 'sedan', fo: 0.95, clear: 0.12, noseY: 0.56, cowl: 1.05, cowlY: 0.8, roofF: 1.85, roofR: 2.9, deck: 3.6, deckY: 0.84, tailY: 0.9, bp: 2.4, cw: 0.22, roofW: 0.7, round: 0.16, slope: 0.55, head: [], grille: [], intake: [], tail: [], grilleStyle: 'mesh', rim: 'sport', cabin: 0x1a1b1e },
  },
  ev: {
    name: 'برقی نیمروز', maker: 'آینده‌ساز', L: 4.75, W: 1.95, H: 1.32, wb: 2.9, track: 1.64, tyre: '255/45 R20', wheel: 0.335, mass: 1900, top: 250, zeroTo100: 3.2, grip: 9.0, drive: 'f', soft: 0.35,
    colors: [0xffffff],
    design: { type: 'sedan', fo: 0.98, clear: 0.15, noseY: 0.68, cowl: 1.25, cowlY: 0.92, roofF: 2.05, roofR: 3.1, deck: 3.9, deckY: 0.98, tailY: 1.0, bp: 2.6, cw: 0.24, roofW: 0.72, round: 0.22, slope: 0.48, head: [], grille: [], intake: [], tail: [], grilleStyle: 'bar', rim: 'sport', cabin: 0x202226 },
  },
  cyber: {
    name: 'سایبر نئون', maker: 'آینده‌ساز', L: 4.5, W: 1.96, H: 1.2, wb: 2.75, track: 1.63, tyre: '275/30 R20', wheel: 0.335, mass: 1600, top: 260, zeroTo100: 3.4, grip: 8.8, drive: 'a' as 'r', soft: 0.3,
    colors: [0xffffff],
    design: { type: 'sedan', fo: 0.94, clear: 0.13, noseY: 0.6, cowl: 1.15, cowlY: 0.84, roofF: 1.95, roofR: 3.0, deck: 3.75, deckY: 0.9, tailY: 0.92, bp: 2.45, cw: 0.2, roofW: 0.72, round: 0.18, slope: 0.52, head: [], grille: [], intake: [], tail: [], grilleStyle: 'bar', rim: 'sport', cabin: 0x14151a },
  },
  f1: {
    name: 'فرمول نیمروز', maker: 'تیم مسابقه', L: 5.0, W: 1.9, H: 0.98, wb: 3.1, track: 1.5, tyre: 'سافت اسلیک', wheel: 0.33, mass: 780, top: 315, zeroTo100: 2.8, grip: 10.5, drive: 'r', soft: 0.15,
    colors: [0xffffff],
    design: { type: 'sedan', fo: 1.6, clear: 0.08, noseY: 0.45, cowl: 1.3, cowlY: 0.62, roofF: 1.9, roofR: 2.6, deck: 3.4, deckY: 0.66, tailY: 0.7, bp: 1.9, cw: 0.3, roofW: 0.5, round: 0.1, slope: 0.4, head: [], grille: [], intake: [], tail: [], grilleStyle: 'bar', rim: 'sport', cabin: 0x111114 },
  },
  taxi: null as unknown as CarInfo,
  gasht: null as unknown as CarInfo,
};
CARS.taxi = { ...CARS.samand, name: 'تاکسی سمند', colors: [0xf2b50c] };
CARS.gasht = { ...CARS.samand, name: 'خودروی انتظامی', colors: [0xeef0f0], top: 195, zeroTo100: 10.5, grip: 8.4, soft: 0.45 };

/** Cars listed in the showroom. */
export const SHOWROOM: Exclude<Kind, 'moj'>[] = ['pars', 'pride', 'p206', 'samand', 'dena', 'shahin', 'saina', 'tiba', 'quik', 'l90', 'paykan', 'zamyad', 'khavar', 'gt', 'hyper', 'ev', 'cyber', 'f1', 'cg125', 'taxi', 'gasht'];
