/** Campinho da Baixa: worn clay pitch, torn nets, bleachers, painted walls. The south side stays open to the street. */
import { lerp } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import type { P2 } from '../../layout';
import { insetRing, runs } from './blocks';
import { banana, bush, palm, tree, weeds } from './plants';
import { bicycle, bunting, chair, crate, FESTA, PAL, plasticTable, tyreStack } from './props';
import { cloth, pipe, prism, rbox, shade, starPts } from './shapes';
import type { SignKey } from './signs';
import type { Site } from './site';

const CX = -4, CZ = 2, HX = 24.5, HZ = 15.5;

export function buildCampinho(s: Site, inner: P2[]) {
  s.drape('grass', inner, 0, { surface: 'grass', color: 0xd8c890 });
  field(s);
  walls(s, inner);
  for (const q of [-1, 1]) goal(s, CX + q * HX, CZ, q);
  bleachers(s);
  lights(s);
  mound(s);
  clutter(s);
}

function field(s: Site) {
  // Bare clay with frayed edges; the goalmouths and centre are polished by use.
  const n = 44;
  const ring: P2[] = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), k = 0.38;
    const wob = 1 + 0.035 * Math.sin(i * 2.3) + 0.025 * Math.sin(i * 5.1);
    return [CX + Math.sign(c) * Math.abs(c) ** k * (HX + 2.6) * wob, CZ + Math.sign(q) * Math.abs(q) ** k * (HZ + 1.6) * wob];
  });
  const wear = (x: number, z: number) => {
    let k = 0.98 + 0.05 * Math.sin(x * 0.5 + 1) * Math.sin(z * 0.6);
    for (const [px, pz, r] of [[CX, CZ, 5], [CX - HX + 2, CZ, 4], [CX + HX - 2, CZ, 4]]) k += 0.16 * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / (r * r));
    return shade(0xe8d2bc, k);
  };
  s.drape('dirt', ring, 0.03, { tint: wear, surface: 'dirt', cell: 2.5 });
  // The open side runs clay all the way to the pavement: this is the short cut.
  s.drape('dirt', [[-22, CZ + HZ + 0.6], [14, CZ + HZ + 0.6], [17, 32.5], [-25, 32.5]], 0.028, { tint: wear, surface: 'dirt', cell: 3 });
  // Lime lines, half erased.
  const lime = (pts: P2[], closed = false) => {
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, bz - az);
      const m = Math.max(1, Math.round(l / 1.7)), nx = (-(bz - az) / l) * 0.06, nz = ((bx - ax) / l) * 0.06;
      for (let k = 0; k < m; k++) {
        if (s.rng.chance(0.2)) continue;
        const t0 = k / m, t1 = (k + s.rng.range(0.7, 1)) / m;
        const x0 = lerp(ax, bx, t0), z0 = lerp(az, bz, t0), x1 = lerp(ax, bx, t1), z1 = lerp(az, bz, t1);
        s.drape('plaster', [[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]], 0.042, { color: s.rng.chance(0.4) ? 0xe6d6c4 : 0xfaf4ea, cell: 40 });
      }
    }
  };
  lime([[CX - HX, CZ - HZ], [CX + HX, CZ - HZ], [CX + HX, CZ + HZ], [CX - HX, CZ + HZ]], true);
  lime([[CX, CZ - HZ], [CX, CZ + HZ]]);
  lime(Array.from({ length: 18 }, (_, i) => [CX + Math.cos((i / 18) * Math.PI * 2) * 4.2, CZ + Math.sin((i / 18) * Math.PI * 2) * 4.2] as P2), true);
  for (const q of [-1, 1]) lime([[CX + q * HX, CZ - 6], [CX + q * (HX - 5), CZ - 6], [CX + q * (HX - 5), CZ + 6], [CX + q * HX, CZ + 6]]);
}

function walls(s: Site, inner: P2[]) {
  const { a } = s;
  // Masonry on the north and west, wire on the east, nothing on the south.
  const ring = insetRing(inner, 0.35);
  const tones = [0xe9d3a4, 0xd9e2d4, 0xe6b8a0, 0xf0e6cc];
  let n = 0;
  for (const r of runs(ring, (x, z) => (z < -28 && x < 28) || (x < -34 && z < 27.5))) for (let i = 1; i < r.length; i++) {
    const [ax, az] = r[i - 1], [bx, bz] = r[i], l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l / 7.4)), rot = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k < m; k++) {
      const x = lerp(ax, bx, (k + 0.5) / m), z = lerp(az, bz, (k + 0.5) / m), y = Math.min(s.g(lerp(ax, bx, k / m), lerp(az, bz, k / m)), s.g(lerp(ax, bx, (k + 1) / m), lerp(az, bz, (k + 1) / m)));
      const h = 2.35, seg = l / m;
      a.box('plaster', x, y - 0.4, z, 0.2, h + 0.4, seg + 0.02, { rotY: rot, color: tones[n % 4], topColor: 0xa89c88 });
      a.box('plaster', lerp(ax, bx, k / m), y - 0.4, lerp(az, bz, k / m), 0.34, h + 0.62, 0.34, { rotY: rot, color: 0xc9bca4 });
      s.solid(x, y - 0.4, z, 0.3, h + 0.5, seg, rot);
      if (seg > 4) {
        // Face towards the pitch.
        const inX = CX - x, inZ = CZ - z, side = Math.sign(Math.cos(rot) * inX - Math.sin(rot) * inZ);
        const f = rot + (side * Math.PI) / 2, ads: SignKey[] = ['ad.acai', 'ad.posto', 'ad.zeca', 'ad.contrario', 'ad.gas', 'ad.kikao', 'ad.radio'];
        s.sign(ads[n % 7], x + Math.sin(f) * 0.115, y + 1.22, z + Math.cos(f) * 0.115, Math.min(seg - 0.7, 6.4), Math.min(2.1, (seg - 0.7) / 2.93), { rotY: f, glow: 0.06 });
      }
      n++;
    }
  }
  const east = runs(ring, (x, z) => x > 28 && z > -27 && z < 20);
  for (const r of east) for (let i = 1; i < r.length; i++) {
    const [ax, az] = r[i - 1], [bx, bz] = r[i], l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l / 3.2));
    for (let k = 0; k <= m; k++) {
      const x = lerp(ax, bx, k / m), z = lerp(az, bz, k / m), y = s.g(x, z);
      s.d.box('woodPainted', x, y - 0.2, z, 0.13, 3.4, 0.13, { color: 0x8a6a44 });
      if (k === m) continue;
      const x1 = lerp(ax, bx, (k + 1) / m), z1 = lerp(az, bz, (k + 1) / m), y1 = s.g(x1, z1);
      s.net([[x, y + 0.05, z], [x1, y1 + 0.05, z1], [x1, y1 + 3.05, z1], [x, y + 3.05, z]], 0.2, 0xb9bfc4);
      for (const h of [0.1, 3.05]) s.d.tube('metalPaint', [x, y + h, z], [x1, y1 + h, z1], 0.02, 4, { color: 0x8a9299 });
    }
    s.solid((ax + bx) / 2, Math.min(s.g(ax, az), s.g(bx, bz)), (az + bz) / 2, 0.14, 3.2, l, Math.atan2(bx - ax, bz - az), 'metal');
  }
}

function goal(s: Site, x: number, z: number, q: number) {
  const d = s.d, y = s.g(x, z), W = 2.75, H = 2.25, D = 1.5;
  const pole = (a: V3, b: V3, r = 0.075) => d.tube('woodPainted', a, b, r, 7, { color: 0xf0e8d8, caps: true });
  for (const e of [-W, W]) {
    pole([x, y - 0.1, z + e], [x, y + H, z + e]);
    d.tube('woodPainted', [x, y - 0.05, z + e], [x, y + 0.6, z + e], 0.078, 7, { color: 0xa9774a });
    d.tube('woodPainted', [x, y + H, z + e], [x + q * D, y, z + e * 0.96], 0.035, 5, { color: 0x9a7246 });
    s.pillar(x, y, z + e, 0.09, H, 'wood');
  }
  pole([x + 0.02, y + H - 0.05, z - W - 0.12], [x - 0.02, y + H + 0.02, z + W + 0.12]);
  // Net panels with holes: a few squares are simply missing.
  const n = 5, m = 3;
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    if ((q > 0 && i === 3 && k === 0) || (q < 0 && i === 1 && k === 1) || (q < 0 && i === 2 && k === 0)) continue;
    const p = (u: number, v: number): V3 => {
      const sag = 0.16 * Math.sin((v / m) * Math.PI) * Math.sin((u / n) * Math.PI);
      return [x + q * (D * (1 - v / m) + sag), y + H * (v / m) - sag * 0.4, z + lerp(-W, W, u / n)];
    };
    s.net([p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)], 0.2, 0xf5f2e8);
  }
  for (const e of [-W, W]) s.net([[x, y, z + e], [x + q * D, y, z + e * 0.96], [x + q * 0.05, y + H, z + e], [x, y + H, z + e]], 0.2, 0xf5f2e8);
  for (const e of [-1.4, 0.6]) d.tube('metalPaint', [x + q * 0.8, y + 0.9, z + e], [x + q * 1.0, y + 0.1, z + e + 0.25], 0.008, 3, { color: 0xf5f2e8 });
}

function bleachers(s: Site) {
  const { d } = s;
  s.in(-5, s.g(-5, -23.4), -23.4, 0, () => {
    const W = 21, rows = 4;
    for (let r = 0; r < rows; r++) {
      const y = 0.42 + r * 0.42, z = 1.6 - r * 0.8;
      for (const e of [-0.13, 0.13]) for (let k = 0; k < 3; k++) d.box('woodPainted', -W / 2 + (k + 0.5) * (W / 3), y, z + e, W / 3 - 0.04, 0.05, 0.23, { color: [[PAL.red, 0xe0c090], [0xe8ddc8, PAL.blue], [PAL.gold, 0xc9a274], [0x1fa85a, 0xe8ddc8]][r][(k + (e > 0 ? 1 : 0)) % 2], bottom: true });
      for (let k = 0; k <= 7; k++) d.box('woodPainted', -W / 2 + 0.2 + (k * (W - 0.4)) / 7, 0, z, 0.12, y, 0.12, { color: 0x7d5a36 });
      s.solid(0, 0, z, W, y + 0.05, 0.8, 0, 'wood');
    }
    // Patchwork awning on poles.
    for (let k = 0; k <= 5; k++) {
      const x = -W / 2 + (k * W) / 5;
      d.tube('woodPainted', [x, 0, 2.3], [x, 3.7, 2.3], 0.06, 6, { color: 0x8a6a44 });
      d.tube('woodPainted', [x, 0, -1.7], [x, 4.5, -1.7], 0.06, 6, { color: 0x8a6a44 });
      s.pillar(x, 0, 2.3, 0.08, 3.6, 'wood');
      if (k === 5) continue;
      const w = W / 5;
      for (let j = 0; j < 4; j++) {
        const x0 = x + (j * w) / 4, x1 = x0 + w / 4, sag = (u: number) => -0.18 * Math.sin(((u - x) / w) * Math.PI);
        const c = [PAL.red, 0xffffff, PAL.blue, 0xffffff][(j + k) % 4];
        cloth(d, [x0, 3.72 + sag(x0), 2.6], [x1, 3.72 + sag(x1), 2.6], [x1, 4.5 + sag(x1), -1.8], [x0, 4.5 + sag(x0), -1.8], c);
        cloth(d, [x0, 3.42 + sag(x0), 2.62], [x1, 3.42 + sag(x1), 2.62], [x1, 3.72 + sag(x1), 2.6], [x0, 3.72 + sag(x0), 2.6], shade(c, 0.85), 0.2);
      }
    }
    s.sign('campo.nome', -4, 4.15, 2.72, 5.6, 1.2, { glow: 0.35 });
    d.box('woodPainted', -4, 3.52, 2.66, 5.7, 1.28, 0.06, { color: 0x6e4a2c, bottom: true });
  });
  s.in(13.5, s.g(13.5, -25), -25, -0.12, () => {
    for (const q of [-1.6, 1.6]) {
      d.box('woodPainted', q, 0, -0.1, 0.16, 4.4, 0.16, { color: 0x7d5a36 });
      s.pillar(q, 0, -0.1, 0.12, 4.2, 'wood');
    }
    d.box('woodPainted', 0, 2.3, -0.06, 4, 2.24, 0.08, { color: 0x6e4a2c, bottom: true });
    s.sign('campo.placar', 0, 3.42, 0, 3.8, 2.11, { glow: 0.4 });
    for (const q of [-1, 1]) {
      pipe(d, 'metalPaint', [[q, 4.4, -0.1], [q, 4.9, 0.2], [q, 4.85, 0.6]], 0.025, 5, { color: 0x24303a });
      d.sphere('lampGlow', q, 4.8, 0.66, 0.1, 0.07, 0.1, 7, { color: 0xffe9b8 });
      s.halo(q, 4.75, 0.66, 1, 0x9a6a34);
    }
  });
}

function lights(s: Site) {
  const d = s.d;
  for (const [x, z] of [[CX - 19, CZ - HZ - 3], [CX + 19, CZ - HZ - 3], [CX - 26, CZ + HZ + 3.4], [CX + 27, CZ + HZ + 3.4]]) {
    const y = s.g(x, z), a = Math.atan2(CX - x, CZ - z), h = 9.4;
    pipe(d, 'woodPainted', [[x, y - 0.1, z], [x + 0.08, y + h * 0.6, z], [x, y + h, z]], (t) => 0.15 - 0.05 * t, 8, { color: 0x8d7b62 });
    s.pillar(x, y, z, 0.17, h, 'wood');
    d.push(x, y + h - 0.5, z, a);
    for (const e of [0, 0.75]) d.box('metalPaint', 0, e, 0.1, 2.2, 0.08, 0.08, { color: 0x4a4f55 });
    for (let i = 0; i < 6; i++) {
      d.push(-0.8 + (i % 3) * 0.8, i < 3 ? -0.05 : 0.7, 0.24, 0, 0.62);
      rbox(d, 'metalPaint', 0, -0.2, -0.05, 0.6, 0.44, 0.18, 0.04, { color: 0x2b3238, under: true });
      d.quad('lampGlow', [-0.25, -0.15, 0.045], [0.25, -0.15, 0.045], [0.25, 0.19, 0.045], [-0.25, 0.19, 0.045], { color: 0xf6f8ff });
      d.pop();
    }
    d.pop();
    s.halo(x, y + h - 0.1, z, 4.2, 0x8f95a4);
    s.pool(lerp(x, CX, 0.45), s.g(CX, CZ) + 0.07, lerp(z, CZ, 0.45), 17, 13, 0x34373a);
  }
}

/** Launch ramp of packed clay beside the pitch: half play mound, half stunt take-off. */
function mound(s: Site) {
  const x = 25.6, z = 12.5, W = 3, L = 9.5, H = 1.35;
  const y = (px: number, pz: number) => {
    const u = (px - x) / (W / 2 + 0.9), v = (pz - (z - L / 2)) / L;
    const slope = v < 0.72 ? (v / 0.72) ** 1.35 : Math.max(0, 1 - ((v - 0.72) / 0.28) ** 1.6);
    return s.g(px, pz) + 0.02 + H * Math.max(0, slope) * Math.max(0, 1 - Math.max(0, Math.abs(u) - 0.62) / 0.38);
  };
  const nx = 8, nz = 16, tris: V3[] = [];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const X = (e: number) => x + ((e / nx) * 2 - 1) * (W / 2 + 0.9), Z = (e: number) => z - L / 2 + (e / nz) * L;
    const p = (e: number, f: number): V3 => [X(e), y(X(e), Z(f)), Z(f)];
    const A = p(i, k + 1), B = p(i + 1, k + 1), C = p(i + 1, k), D = p(i, k);
    s.a.quad('dirt', A, B, C, D, { color: (i + k) % 3 ? 0xe6cbb0 : 0xdcbfa2 });
    tris.push(A, B, C, A, C, D);
  }
  s.soup(tris, 'dirt');
  weeds(s, [[x - 2.6, z + 1], [x + 2.6, z - 1], [x + 2.4, z + 3.4], [x - 2.4, z + 4]], 8, 0.7);
}

function clutter(s: Site) {
  const d = s.d;
  // Kids' bikes dropped by the touchline, a stray ball, flip-flops as spare goalposts.
  for (const [x, z, a, c, k] of [[-28.6, 20.6, 0.6, PAL.red, 0.8], [-29.8, 21.4, 0.9, 0x1fa85a, 0.72], [-27.4, 21.6, -0.4, PAL.pink, 0.7]] as const) bicycle(d, x, s.g(x, z) + 0.05, z, a, c, 1.3, k);
  bicycle(d, 20.6, s.g(20.6, -21), -21.2, 1.5, PAL.blue, 0.2, 0.9);
  ball(s, -9.5, 13.2);
  ball(s, -33.2, -20.4);
  // Sidelines: drinks table, cooler, chairs for the reserves.
  const y = s.g(12, -19.6);
  plasticTable(d, 12, y, -20.2, 0.1, 0xffffff);
  s.solid(12, y, -20.2, 0.9, 0.75, 0.9, 0, 'metal');
  chair(d, 13.2, y, -20.4, 0.1, PAL.gold);
  chair(d, 14.1, y, -20.2, -0.2, PAL.gold);
  rbox(d, 'metalPaint', 10.7, y, -20.3, 0.7, 0.42, 0.45, 0.04, { color: 0xfafcff });
  rbox(d, 'metalPaint', 10.7, y + 0.42, -20.3, 0.74, 0.08, 0.49, 0.03, { color: 0xd9402a });
  for (let i = 0; i < 5; i++) crate(d, 16 + (i % 2) * 0.62, y + Math.floor(i / 2) * 0.32, -20.6, 0.1 * i, 0.56, 0.3, 0.4, [PAL.red, 0xc9a274, PAL.blue, 0xc9a274, 0x1fa85a][i]);
  tyreStack(s, -36.4, s.g(-36.4, 23), 23, 4);
  // Painted tyres mark the corners of the opening without narrowing it.
  for (const [x, z] of [[-27.6, 30.6], [-28.6, 30.2], [19.6, 30.6], [20.6, 30.2]]) tyreStack(s, x, s.g(x, z), z, 2, 0.36, 0.12);
  s.in(-37.6, s.g(-37.6, 5), 5, Math.PI / 2 + 0.06, () => s.sign('campo.creuza', 0, 1.35, 1.0, 1.5, 0.86));
  s.in(-36.5, s.g(-36.5, 5), 5, Math.PI / 2, () => {
    for (const q of [-0.6, 0.6]) d.box('woodPainted', q, 0, -0.05, 0.08, 1.9, 0.08, { color: 0x7d5a36 });
    d.box('woodPainted', 0, 0.9, 0, 1.6, 0.95, 0.04, { color: 0xc9a274, bottom: true });
    s.sign('campo.creuza', 0, 1.38, 0.03, 1.5, 0.86);
  });
  tree(s, -32.6, 25.8, 1.25);
  tree(s, 30.6, 25.4, 1.15);
  tree(s, -36, -20, 1.1);
  tree(s, 26.2, -23.4, 1.2);
  palm(s, 31.4, 3, 7);
  banana(s, -38.6, -8, 1.1);
  banana(s, -38.4, -10.2, 0.9);
  bush(s, 24.6, -26.4, 0.9);
  bush(s, -37.4, 14.4, 0.8);
  weeds(s, [[-32, 10], [-31.5, -4], [-31, -14], [-20, -20], [22.6, 0], [23.4, -10], [-31.6, 17.6], [20.4, 20.6], [-26, 26]], 13, 1.8, 0x8a9a48);
  const a: V3 = [CX - 19, s.g(CX - 19, CZ - HZ - 3) + 7.6, CZ - HZ - 3], b: V3 = [CX + 19, s.g(CX + 19, CZ - HZ - 3) + 7.6, CZ - HZ - 3];
  bunting(d, a, b, FESTA, 2.2, 0.38, 0.2);
}

/** Patched leather football. */
function ball(s: Site, x: number, z: number) {
  const y = s.g(x, z) + 0.14;
  s.d.sphere('matte', x, y, z, 0.12, 0.12, 0.12, 12, { color: 0xf3ead8 });
  for (const [rx, ry] of [[0, 0], [0, 1.6], [0, 3.1], [0, 4.7], [-1.45, 0.4], [1.4, 0.9]]) {
    s.d.push(x, y, z, ry, rx);
    prism(s.d, 'matte', 0, 0, 0.117, starPts(0.81, 5), 0.012, { scale: 0.052, color: 0x24201e });
    s.d.pop();
  }
}
