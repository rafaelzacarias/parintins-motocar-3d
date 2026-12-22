/** Three fuel stations from one kit: same machinery, different canopy, colours, shop side and river mascot. */
import { lerp } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import { doorway, windowUnit } from './joinery';
import { banana, bush, flowerRing, palm, tree } from './plants';
import { bench, bunting, chair, condenser, drum, extinguisher, litterBin, PAL, plasticTable, potPlant, tyreStack, waterTank } from './props';
import { circlePts, mix, pipe, prism, rbox, ringSolid, shade, turn } from './shapes';
import type { SignKey } from './signs';
import type { Site } from './site';
import { bigFish, boiuna, FISH } from './statues';

export interface FuelStyle {
  main: number;
  accent: number;
  trim: number;
  sign: SignKey;
  price: SignKey;
  canopy: 'slab' | 'wing' | 'arch';
  mascot: 'tucunare' | 'boiuna' | 'jaraqui';
  /** Side of the shop, seen from the street. */
  side: 1 | -1;
}

export const STATIONS: Record<string, FuelStyle> = {
  posto_centro: { main: 0x149a52, accent: PAL.gold, trim: 0xfff6e6, sign: 'posto.tucunare', price: 'preco.tucunare', canopy: 'slab', mascot: 'tucunare', side: 1 },
  posto_baixa: { main: 0x2b1b4d, accent: 0x8fe04a, trim: 0xe8e2f2, sign: 'posto.boiuna', price: 'preco.boiuna', canopy: 'arch', mascot: 'boiuna', side: -1 },
  posto_francesa: { main: 0xf0670f, accent: 0x1f8fd0, trim: 0xfff6e6, sign: 'posto.jaraqui', price: 'preco.jaraqui', canopy: 'wing', mascot: 'jaraqui', side: 1 },
};

export function buildFuel(s: Site, k: FuelStyle) {
  forecourt(s, k);
  const top = canopy(s, k);
  for (const x of [-4.1, 4.1]) island(s, k, x, 2.0, top);
  shop(s, k);
  priceTotem(s, k);
  airPost(s, k);
  garden(s, k);
}

const CX = 0, CZ = 2.0, CW = 17.5, CD = 9.6;

function forecourt(s: Site, k: FuelStyle) {
  s.pad('concrete', -16, -11, 16, 11.2, 0.02, { cell: 1.6, surface: 'concrete', tint: (x, z) => {
    let c = 0.95 + 0.05 * Math.sin(x * 1.3) * Math.sin(z * 0.9 + 2);
    for (const q of [-4.1, 4.1]) for (const e of [-1.9, 1.9]) c -= 0.22 * Math.exp(-((x - q) ** 2 / 5 + (z - CZ - e * 1.4) ** 2 / 1.1));
    return shade(0xd6cfc0, c);
  } });
  // Entry and exit arrows plus a painted band under the canopy edge.
  const paint = (ring: [number, number][], color: number) => s.drape('metalPaint', ring, 0.036, { color, batch: s.a });
  for (const [x, dir] of [[-11.8, -1], [11.8, 1]] as const) {
    const q = (v: number) => 8 - dir * v;
    paint([[x - 0.17, q(1.2)], [x + 0.17, q(1.2)], [x + 0.17, q(0)], [x + 0.5, q(0)], [x, q(-0.9)], [x - 0.5, q(0)], [x - 0.17, q(0)]], 0xf6f1e2);
  }
  for (const z of [CZ - CD / 2 - 0.2, CZ + CD / 2 + 0.2]) paint([[-CW / 2, z - 0.09], [CW / 2, z - 0.09], [CW / 2, z + 0.09], [-CW / 2, z + 0.09]], k.accent);
  for (let i = 0; i < 12; i++) for (const z of [CZ - 2.9, CZ + 2.9]) paint([[-6.6 + i * 1.15, z - 0.05], [-6 + i * 1.15, z - 0.05], [-6 + i * 1.15, z + 0.05], [-6.6 + i * 1.15, z + 0.05]], 0xf0c83a);
}

/** Returns the soffit height above the centre of the forecourt. */
function canopy(s: Site, k: FuelStyle): number {
  const { a, d } = s;
  const y = s.g(CX, CZ) + 4.85, hx = CW / 2, hz = CD / 2;
  const fascia = k.canopy === 'wing' ? 0.7 : 0.95;
  const lift = (x: number) => (k.canopy === 'wing' ? 0.115 * Math.abs(x) : k.canopy === 'arch' ? 1.0 * Math.cos((x / hx) * 1.35) - 0.22 : 0);
  const n = k.canopy === 'slab' ? 1 : k.canopy === 'wing' ? 2 : 10;
  for (let i = 0; i < n; i++) {
    const x0 = lerp(-hx, hx, i / n), x1 = lerp(-hx, hx, (i + 1) / n);
    const y0 = y + lift(x0), y1 = y + lift(x1);
    const c = { color: k.main };
    a.quad('metalPaint', [x0, y0, hz], [x1, y1, hz], [x1, y1 + fascia, hz], [x0, y0 + fascia, hz], c);
    a.quad('metalPaint', [x1, y1, -hz], [x0, y0, -hz], [x0, y0 + fascia, -hz], [x1, y1 + fascia, -hz], c);
    a.quad('metalPaint', [x0, y0 + fascia - 0.12, hz], [x1, y1 + fascia - 0.12, hz], [x1, y1 + fascia - 0.12, -hz], [x0, y0 + fascia - 0.12, -hz], { color: 0xc9c9c2 });
    a.quad('metalPaint', [x1, y1 + 0.02, hz], [x0, y0 + 0.02, hz], [x0, y0 + 0.02, -hz], [x1, y1 + 0.02, -hz], { color: 0xf4f1e6 });
    // Accent band and the glowing lower edge.
    for (const q of [1, -1]) {
      const z = q * (hz + 0.012);
      const strip = (b: typeof a, m: 'metalPaint' | 'lampGlow', lo: number, hi: number, color: number, e: number) => {
        const p: [V3, V3, V3, V3] = [[x0, y0 + lo, z + q * e], [x1, y1 + lo, z + q * e], [x1, y1 + hi, z + q * e], [x0, y0 + hi, z + q * e]];
        if (q > 0) b.quad(m, ...p, { color });
        else b.quad(m, p[1], p[0], p[3], p[2], { color });
      };
      strip(a, 'metalPaint', fascia - 0.2, fascia - 0.06, k.accent, 0);
      strip(d, 'lampGlow', -0.03, 0.09, mix(k.accent, 0xffffff, 0.35), 0.03);
    }
  }
  for (const q of [1, -1]) {
    const yy = y + lift(hx);
    s.in(q * hx, yy, 0, (q * Math.PI) / 2, () => {
      a.quad('metalPaint', [-hz, 0, 0], [hz, 0, 0], [hz, fascia, 0], [-hz, fascia, 0], { color: k.main });
      a.quad('metalPaint', [-hz, fascia - 0.2, 0.012], [hz, fascia - 0.2, 0.012], [hz, fascia - 0.06, 0.012], [-hz, fascia - 0.06, 0.012], { color: k.accent });
      d.box('lampGlow', 0, -0.03, 0.03, CD, 0.12, 0.05, { color: mix(k.accent, 0xffffff, 0.35), bottom: true });
    });
  }
  // Name on both long sides; the arch gets a raised crest for it.
  const sy = k.canopy === 'arch' ? y + 1.72 : k.canopy === 'wing' ? y + 0.98 : y + 0.44;
  const sh = 1.35;
  for (const q of [1, -1]) s.in(0, 0, q * (hz + 0.06), q > 0 ? 0 : Math.PI, () => {
    if (k.canopy !== 'slab') rbox(a, 'metalPaint', 0, sy - sh / 2 - 0.08, -0.04, 7.5, sh + 0.16, 0.18, 0.04, { color: k.accent, under: true });
    s.sign(k.sign, 0, sy, 0.07, k.canopy === 'slab' ? 4.9 : 7.2, k.canopy === 'slab' ? 0.92 : sh, { glow: 0.75 });
  });
  s.solid(0, y + 0.1, CZ, CW, fascia, CD);
  // Recessed luminaires.
  for (const x of [-6.4, -2.2, 2.2, 6.4]) for (const z of [CZ - 2.7, CZ + 2.7]) {
    const yy = y + lift(x) + 0.015;
    d.box('metalPaint', x, yy - 0.05, z, 1.0, 0.05, 0.62, { color: 0x9aa3ab, bottom: true });
    d.quad('lampGlow', [x + 0.42, yy - 0.056, z - 0.25], [x + 0.42, yy - 0.056, z + 0.25], [x - 0.42, yy - 0.056, z + 0.25], [x - 0.42, yy - 0.056, z - 0.25], { color: 0xf4f8ff });
    s.halo(x, yy - 0.15, z, 1.5, 0x7a8290);
  }
  s.pool(0, s.g(0, CZ) + 0.05, CZ, 11.5, 8, 0x5a5c58);
  bunting(d, [-hx, y + lift(hx), CZ + hz], [-15.4, s.g(-15.4, 9.6) + 3.3, 9.8], [k.main, k.accent, 0xffffff], 0.5, 0.3);
  bunting(d, [hx, y + lift(hx), CZ + hz], [15.6, s.g(15.6, 9.6) + 3.0, 9.8], [k.main, k.accent, 0xffffff], 0.5, 0.3);
  return y;
}

function island(s: Site, k: FuelStyle, x: number, z: number, soffit: number) {
  const { a, d } = s;
  const y = s.g(x, z);
  // Rounded kerb island running away from the street.
  const ring: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const q = (i / 16) * Math.PI;
    ring.push([Math.cos(q) * 0.62, 1.75 + Math.sin(q) * 0.62]);
  }
  for (let i = 0; i <= 16; i++) {
    const q = Math.PI + (i / 16) * Math.PI;
    ring.push([Math.cos(q) * 0.62, -1.75 + Math.sin(q) * 0.62]);
  }
  a.push(x, y, z);
  a.walls('concrete', ring, -0.3, 0.19, { color: 0xe9e2d0 });
  a.poly('concrete', ring, 0.19, { color: 0xd9d1bf });
  a.pop();
  for (const q of [1, -1]) for (let i = 0; i < 5; i++) d.box('metalPaint', x + q * 0.622, y + 0.02, z - 1.5 + i * 0.75, 0.02, 0.16, 0.38, { color: 0xffc21c });
  s.solid(x, y - 0.3, z, 1.26, 0.49, 4.6);
  // Column with a coloured collar.
  rbox(a, 'metalPaint', x, y + 0.19, z, 0.42, soffit - y - 0.1, 0.42, 0.06, { color: k.trim });
  for (const [h, t] of [[1.9, 0.5], [2.55, 0.12]] as const) rbox(d, 'metalPaint', x, y + h, z, 0.47, t, 0.47, 0.05, { color: h < 2 ? k.main : k.accent, under: true });
  s.solid(x, y, z, 0.46, 4.8, 0.46, 0, 'metal');
  for (const q of [-1.15, 1.15]) pump(s, k, x, y + 0.19, z + q);
  // Bollards, bin and a bucket with a squeegee.
  for (const q of [-2.1, 2.1]) {
    d.tube('metalPaint', [x, y + 0.1, z + q], [x, y + 0.95, z + q], 0.07, 8, { color: k.accent, caps: true });
    ringSolid(d, 'metalPaint', x, y + 0.7, z + q, 0.072, 0.02, { seg: 9, sides: 4, color: 0xffffff });
  }
  turn(d, 'metalPaint', x + 0.02, y + 0.19, z + 0.42, [[0.1, 0], [0.13, 0.24], [0.11, 0.23], [0, 0.18]], 9, { color: 0x2f7fd0 });
  d.tube('metalPaint', [x + 0.02, y + 0.3, z + 0.42], [x + 0.12, y + 0.95, z + 0.4], 0.012, 4, { color: PAL.gold });
  extinguisher(d, x, y + 0.75, z + 0.2, 0);
}

/** Two-sided dispenser with hoses on both faces. */
function pump(s: Site, k: FuelStyle, x: number, y: number, z: number) {
  const d = s.d;
  rbox(d, 'metalPaint', x, y, z, 0.66, 0.14, 0.98, 0.03, { color: 0x3a4148 });
  rbox(d, 'metalPaint', x, y + 0.14, z, 0.56, 1.36, 0.88, 0.05, { color: 0xf6f3ea });
  rbox(d, 'metalPaint', x, y + 1.5, z, 0.62, 0.32, 0.96, 0.06, { color: k.main });
  d.box('lampGlow', x, y + 1.44, z, 0.6, 0.05, 0.92, { color: mix(k.accent, 0xffffff, 0.4) });
  for (const q of [1, -1]) {
    s.sign('posto.bomba', x + q * 0.288, y + 0.86, z, 0.72, 1.13, { rotY: (q * Math.PI) / 2, glow: 0.55 });
    s.sign(k.sign, x + q * 0.318, y + 1.66, z, 0.86, 0.16, { rotY: (q * Math.PI) / 2, glow: 0.6 });
    for (const e of [-0.5, 0.5]) {
      const c = e > 0 ? 0x1f8f4a : PAL.gold;
      d.box('metalPaint', x + q * 0.2, y + 0.72, z + e * 0.98, 0.14, 0.4, 0.08, { color: 0x2b3238 });
      // Nozzle in its holster and the drooping hose.
      rbox(d, 'metalPaint', x + q * 0.2, y + 0.98, z + e * 1.1, 0.07, 0.22, 0.07, 0.015, { color: c, under: true });
      d.tube('metal', [x + q * 0.2, y + 1.0, z + e * 1.1], [x + q * 0.2, y + 0.78, z + e * 1.04], 0.013, 5, { color: 0xc9d0d6 });
      pipe(d, 'matte', [[x + q * 0.2, y + 1.2, z + e * 1.12], [x + q * 0.24, y + 1.3, z + e * 1.24], [x + q * 0.28, y + 0.9, z + e * 1.3], [x + q * 0.3, y + 0.3, z + e * 1.22], [x + q * 0.26, y + 0.24, z + e * 1.08], [x + q * 0.2, y + 0.6, z + e * 1.02], [x + q * 0.16, y + 1.5, z + e * 0.96]], 0.02, 5, { color: 0x17181a });
    }
  }
  s.solid(x, y, z, 0.68, 1.82, 1.1, 0, 'metal');
}

function shop(s: Site, k: FuelStyle) {
  const { a, d } = s, q = k.side;
  const w = 9.4, dd = 5.2, cx = q * 9.6, cz = -7.9, z1 = cz + dd / 2, H = 3.4;
  const F = Math.max(s.g(cx - w / 2, z1), s.g(cx + w / 2, z1), s.g(cx, z1 + 1)) + 0.12;
  a.box('concrete', cx, F - 1, cz + 0.5, w + 0.6, 1, dd + 1.6, { color: 0xcbc2b1 });
  s.solid(cx, F - 1, cz + 0.5, w + 0.6, 1, dd + 1.6);
  a.box('metalPaint', cx, F, cz, w, H, dd, { color: 0xf8f3e4, skip: '+y' });
  a.box('metalPaint', cx, F, cz, w + 0.05, 0.75, dd + 0.05, { color: k.main, skip: '+y' });
  a.box('metalPaint', cx, F + H, cz, w + 0.3, 0.75, dd + 0.3, { color: k.main, topColor: 0xb9b5a8, bottom: true });
  a.box('metalPaint', cx, F + H + 0.55, cz, w + 0.36, 0.1, dd + 0.36, { color: k.accent, bottom: true });
  s.solid(cx, F, cz, w, H + 0.7, dd);
  // Shopfront: wide glass, posters and a sliding door.
  for (const [x, ww] of [[cx - q * 3.1, 2.6], [cx - q * 0.1, 2.6]] as const) windowUnit(s, x, F + 0.75, z1, ww, 1.75, { frame: 0xffffff, bars: 2 });
  doorway(s, cx + q * 2.6, F, z1, 1.7, 2.35, { double: true, glass: true, color: k.main });
  s.sign('posto.loja', cx - q * 1.4, F + 3.02, z1 + 0.06, 2.9, 0.72, { glow: 0.6 });
  s.sign('posto.ar', cx + q * 4.15, F + 1.7, z1 + 0.05, 0.8, 0.8);
  // Flat awning with tie rods over the pavement.
  d.box('metalPaint', cx, F + 2.62, z1 + 0.72, w + 0.1, 0.1, 1.5, { color: k.accent, bottom: true });
  for (const e of [-0.45, 0, 0.45]) d.tube('metalPaint', [cx + e * w, F + 2.7, z1 + 1.35], [cx + e * w, F + 3.5, z1 + 0.05], 0.014, 4, { color: 0x3a4148 });
  for (const e of [-0.3, 0.05, 0.36]) {
    d.box('lampGlow', cx + e * w, F + 2.6, z1 + 0.75, 0.9, 0.03, 0.14, { color: 0xfff4dd, bottom: true });
    s.halo(cx + e * w, F + 2.56, z1 + 0.8, 0.9, 0x8a7046);
  }
  // Ice chest, oil display, chairs for the regulars.
  rbox(d, 'metalPaint', cx - q * 4.0, F, z1 + 0.42, 1.0, 1.05, 0.62, 0.05, { color: 0xf4fbff });
  s.sign('gelo.price', cx - q * 4.0, F + 0.6, z1 + 0.74, 0.9, 0.39);
  s.solid(cx - q * 4.0, F, z1 + 0.42, 1.0, 1.05, 0.62);
  for (let r = 0; r < 3; r++) {
    d.box('metalPaint', cx + q * 0.98, F + 0.3 + r * 0.36, z1 + 0.32, 0.8, 0.03, 0.34, { color: 0x3a4148, bottom: true });
    for (let i = 0; i < 6; i++) d.box('metalPaint', cx + q * 0.98 - 0.32 + i * 0.128, F + 0.33 + r * 0.36, z1 + 0.32, 0.1, 0.24, 0.18, { color: [k.main, PAL.gold, PAL.red, 0x2f7fd0, 0xffffff, k.accent][(i + r) % 6] });
  }
  chair(d, cx - q * 2.6, F, z1 + 0.72, 0.2, 0xffffff);
  chair(d, cx - q * 1.9, F, z1 + 0.7, -0.3, 0xffffff);
  condenser(d, cx - (q * w) / 2, F + 1.9, cz - 0.6, (-q * Math.PI) / 2);
  waterTank(d, cx + q * 2.6, F + H + 0.62, cz - 0.6, 0.75);
  s.pool(cx, F + 0.03, z1 + 1.2, 5.4, 2.0, 0x4a3c22);
  // Tyre bay in the opposite corner.
  const bx = -q * 11.6, by = s.g(bx, -8) + 0.02;
  a.box('metalPaint', bx, by - 0.5, -10.4, 7.6, 3.2, 0.2, { color: k.trim });
  s.solid(bx, by - 0.5, -10.4, 7.6, 3.2, 0.2);
  a.box('metalPaint', bx, by + 2.62, -9.0, 7.9, 0.14, 3.2, { color: k.main, bottom: true });
  for (const e of [-3.6, 3.6]) {
    d.tube('metalPaint', [bx + e, by, -7.6], [bx + e, by + 2.62, -7.6], 0.07, 8, { color: k.accent });
    s.pillar(bx + e, by, -7.6, 0.1, 2.6, 'metal');
  }
  s.sign('ad.zeca', bx - 1.2, by + 1.5, -10.28, 4.3, 1.47, { glow: 0.1 });
  tyreStack(s, bx + 2.7, by, -9.6, 5);
  tyreStack(s, bx + 2.0, by, -9.7, 3);
  drum(s, bx - 3.1, by, -9.7, PAL.red);
  drum(s, bx - 2.4, by, -9.75, 0x2f7fd0);
  plasticTable(d, bx + 0.2, by, -8.7, 0.1, 0xffffff);
  chair(d, bx + 1.0, by, -8.6, -1.5, PAL.gold);
  chair(d, bx - 0.6, by, -8.6, 1.5, PAL.gold);
  s.solid(bx + 0.2, by, -8.7, 0.9, 0.75, 0.9, 0, 'metal');
}

function priceTotem(s: Site, k: FuelStyle) {
  const { a, d } = s, x = -k.side * 13.9, z = 9.3;
  const y = s.g(x, z);
  rbox(a, 'concrete', x, y - 0.3, z, 2.5, 0.62, 1.5, 0.06, { color: 0xd9d1bf });
  s.solid(x, y - 0.3, z, 2.5, 0.62, 1.5);
  const low = 2.25, top = low + 3.75;
  if (k.mascot === 'boiuna') rbox(a, 'metalPaint', x, y + 0.3, z, 0.72, low, 0.6, 0.05, { color: 0x4a3a78 });
  else for (const e of [-0.66, 0.66]) rbox(a, 'metalPaint', x + e, y + 0.3, z, 0.24, low + 3.4, 0.3, 0.04, { color: k.trim });
  rbox(a, 'metalPaint', x, y + low, z, 2.1, 3.75, 0.42, 0.08, { color: k.main, under: true });
  s.solid(x, y, z, 2.1, top, 0.62, 0, 'metal');
  for (const q of [1, -1]) s.in(x, 0, z, q > 0 ? 0 : Math.PI, () => s.sign(k.price, 0, y + low + 1.875, 0.225, 1.93, 3.51, { glow: 0.85 }));
  // Totem faces the traffic: a slim lit frame around the panel.
  for (const q of [1, -1]) d.box('lampGlow', x + q * 1.06, y + low + 0.1, z, 0.04, 3.55, 0.3, { color: mix(k.accent, 0xffffff, 0.3), bottom: true });
  if (k.mascot === 'boiuna') boiuna(d, x, y, z, 0.42, low, top);
  else {
    // Fish leaping over its own splash.
    const w = k.mascot === 'tucunare' ? 3.1 : 2.7;
    d.push(x, y + top + 0.95, z, Math.PI / 2 * k.side, -0.32);
    bigFish(d, FISH[k.mascot], w);
    d.pop();
    for (let i = 0; i < 7; i++) {
      const q = (i / 6 - 0.5) * 2.2;
      pipe(d, 'metalPaint', [[x + q * 0.5, y + top - 0.02, z], [x + q * 0.8, y + top + 0.35 + (i % 2) * 0.2, z], [x + q * 1.05, y + top + 0.3 + (i % 3) * 0.16, z]], (t) => 0.1 * (1 - 0.6 * t), 6, { color: i % 2 ? 0x8fdcff : 0xeaf8ff, caps: true });
    }
  }
  s.halo(x, y + top - 1.6, z + 0.3, 3.4, shade(k.accent, 0.12));
  for (const e of [-0.95, 0.95]) bush(s, x + e, z + 0.35, 0.42, { y: y + 0.28, flowers: [k.accent, PAL.pink] });
}

function airPost(s: Site, k: FuelStyle) {
  const d = s.d, x = k.side * 14.6, z = 5.2, y = s.g(x, z);
  rbox(d, 'metalPaint', x, y, z, 0.5, 1.5, 0.4, 0.05, { color: 0x1763c9 });
  s.sign('posto.ar', x - k.side * 0.26, y + 1.15, z, 0.38, 0.38, { rotY: (-k.side * Math.PI) / 2 });
  s.sign('posto.ar', x, y + 1.15, z + 0.21, 0.42, 0.42);
  prism(d, 'metalPaint', x, y + 1.72, z, circlePts(0.2, 16), 0.1, { color: 0xffffff });
  for (const r of [0, 1]) pipe(d, 'matte', Array.from({ length: 22 }, (_, i) => {
    const a = i * 0.72, q = 0.17 + r * 0.04;
    return [x + Math.cos(a) * q, y + 0.55 + Math.sin(a) * q, z + 0.24 + i * 0.004] as V3;
  }), 0.013, 4, { color: r ? 0x1d1d1f : PAL.red });
  s.solid(x, y, z, 0.55, 1.6, 0.45, 0, 'metal');
  litterBin(s, x, z - 1.1, k.main);
}

function garden(s: Site, k: FuelStyle) {
  // Planters close the corners without blocking the drive-through.
  const bed = (x: number, z: number, r: number) => {
    const y = s.g(x, z);
    turn(s.a, 'concrete', x, y - 0.3, z, [[r, 0], [r, 0.58], [r - 0.14, 0.58], [r - 0.16, 0.48]], 18, { color: 0xe4dcc8 });
    s.a.poly('concrete', circlePts(r - 0.15, 18).map(([a, b]) => [x + a, z + b]), y + 0.17, { color: 0x6b4a30 });
    s.pillar(x, y - 0.3, z, r, 0.58);
    flowerRing(s, x, z, 0.2, r - 0.2, [k.accent, PAL.pink, k.main === 0x2b1b4d ? 0xb06ae0 : PAL.gold], 7, { y: y + 0.17 });
    return y + 0.17;
  };
  const x = k.side * 14.3, z = 9.3;
  const y = bed(x, z, 1.15);
  if (k.canopy === 'wing') tree(s, x, z, 0.75, { y });
  else palm(s, x, z, 5.2, { y });
  palm(s, -k.side * 6.4, -9.6, 6.6);
  banana(s, -k.side * 5.2, -10, 1.1);
  bush(s, k.side * 3.9, -9.6, 0.8, { flowers: [PAL.red, PAL.gold] });
  bench(s, -k.side * 3.6, -9.9, 0, k.accent);
  potPlant(s, k.side * 14.6, s.g(k.side * 14.6, -4.2) + 0.1, -4.4, 1.3, k.main, 'sword');
}
