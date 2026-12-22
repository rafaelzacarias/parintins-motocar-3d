/** Head, ears, hair, hats and everything worn on the face. Local origin: the centre of the head. */
import { lerp, smoothstep as ss } from '../../core/math';
import { P, S } from './parts';
import { RIG, type V3 } from './rig';
import { cap, cast, ell, ft, fx, key, SKIN, smax, smin, sph, type Sculpt, type Sdf } from './sculpt';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const H = RIG.headY;

export const headSdf: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ell(ax, y, z, 0, 0.036, -0.012, 0.102, 0.108, 0.114);
  d = smin(d, ell(ax, y, z, 0, -0.045, 0.014, fx(0.084, 0.078) + ft(0.012), 0.096, 0.081), 0.06);
  // Jaw corners, cheeks, chin.
  d = smin(d, sph(ax, y, z, 0.055, -0.083, 0.004, fx(0.034, 0.024) + ft(0.013)), 0.045);
  d = smin(d, sph(ax, y, z, 0.05, -0.043, 0.057, fx(0.036, 0.038) + ft(0.007)), 0.04);
  d = smin(d, ell(ax, y, z, 0, -0.116, 0.06, fx(0.031, 0.022), 0.022, fx(0.026, 0.022)), 0.035);
  // Brow ridge, sockets, and the soft bulge of the eyes.
  d = smin(d, cap(ax, y, z, 0, 0.031, 0.092, 0.05, 0.029, 0.077, fx(0.0125, 0.0085)), 0.03);
  d = smax(d, -sph(ax, y, z, 0.0445, -0.002, 0.1155, 0.0255), 0.024);
  d = smin(d, ell(ax, y, z, 0.044, -0.002, 0.0725, 0.0265, 0.022, 0.0205), 0.009);
  // Nose: bridge, round tip, wings.
  d = smin(d, cap(x, y, z, 0, 0.008, 0.0925, 0, -0.032, 0.111, 0.0078, fx(0.0108, 0.0095)), 0.018);
  d = smin(d, sph(x, y, z, 0, -0.037, 0.1135, fx(0.0158, 0.0138)), 0.012);
  d = smin(d, sph(ax, y, z, 0.0142, -0.0415, 0.104, fx(0.0098, 0.0086)), 0.01);
  // Mouth volume.
  return smin(d, ell(x, y, z, 0, -0.08, 0.088, 0.028, 0.0145, 0.0105), 0.016);
};

const OZ = -0.004;
/** Radius of the bare head from its centre: phi = azimuth (0 front, + left), th = angle from the top. */
const skull = (phi: number, th: number) => cast(headSdf, 0, 0, OZ, Math.sin(th) * Math.sin(phi), Math.cos(th), Math.sin(th) * Math.cos(phi), 0.24);
const at = (phi: number, th: number, r: number): V3 => [Math.sin(th) * Math.sin(phi) * r, H + Math.cos(th) * r, OZ + Math.sin(th) * Math.cos(phi) * r];
/** A point given in head space. */
const h = (x: number, y: number, z: number): V3 => [x, H + y, z];
/** Signed azimuth in degrees, -180..180. */
const deg = (phi: number) => { const d = phi / RAD; return d > 180 ? d - 360 : d; };

function face(s: Sculpt) {
  // More columns across the face, more rows between brows and chin.
  s.use(P.head, S.face, SKIN.head).grid(s.n(32, 11), s.n(23, 8), (u, v) => {
    const phi = u * TAU - 0.45 * Math.sin(u * TAU);
    const th = v * Math.PI + 0.25 * Math.sin(v * TAU);
    return at(phi, th, skull(phi, th));
  }, { wrap: true, normal: (x, y, z) => headSdf(x, y - H, z) });

  s.mirror(() => {
    const c = Math.cos(32 * RAD), n = Math.sin(32 * RAD);
    // Rings from the hollow, over the rim, to the back of the shell.
    const ring: [number, number][] = s.fine ? [[0, -0.008], [0.42, -0.009], [0.78, 0.0025], [0.97, 0.004], [1, -0.004], [0.6, -0.018]] : [[0.8, 0.002], [0.8, -0.018]];
    const nv = ring.length - 1;
    s.use(P.ears, S.skin, SKIN.head).grid(s.n(10, 5), nv, (u, v) => {
      const a = u * TAU;
      const [r, d] = ring[Math.round(v * nv)];
      const up = Math.sin(a) * 0.0315 * r, back = Math.cos(a) * 0.0195 * r * (1 + 0.28 * Math.sin(a));
      return h(0.097 + back * n + d * c, -0.007 + up, -0.012 - back * c + d * n);
    }, { wrap: true, caps: s.fine ? 0 : 1, uv: (u, v) => [u, 4 + v], ao: (_u, v) => (!s.fine ? 1 : v < 0.3 ? 0.42 : v < 0.45 ? 0.7 : 1) });
  });
}

// ---------------------------------------------------------------- hair

type Keys = readonly (readonly [number, number])[];
/** Hairlines: |azimuth| -> angle from the crown, both in degrees. */
const LINE_SHORT: Keys = [[0, 47], [25, 48], [44, 54], [60, 64], [72, 83], [81, 101], [89, 101], [96, 80], [108, 84], [124, 110], [142, 125], [180, 130]];
const LINE_LONG: Keys = [[0, 44], [28, 46], [48, 55], [64, 74], [76, 94], [90, 90], [102, 88], [122, 112], [180, 128]];
const LINE_BOB: Keys = [[0, 67], [28, 68], [43, 73], [53, 98], [64, 117], [80, 123], [110, 125], [180, 127]];

interface Shell {
  part: number;
  slot?: number;
  line: Keys;
  segs: number;
  rows: number;
  /** Thickness over the skull at azimuth p (degrees) and w = 0 crown .. 1 hairline. */
  t(p: number, w: number): number;
  /** Below the widest point the hair hangs straight down at this half width. */
  hang?: number;
  /** Depth of the closing lip under the edge. */
  dive?: number;
  strands?: number;
  /** Tells the shader to draw curls instead of strands. */
  curls?: boolean;
}

function shell(s: Sculpt, o: Shell) {
  const nv = s.n(o.rows, 3);
  s.use(o.part, o.slot ?? S.hair, SKIN.head).grid(s.n(o.segs, 9), nv + 1, (u, v) => {
    const phi = u * TAU, p = deg(phi), j = Math.round(v * (nv + 1));
    const w = Math.min(1, j / nv);
    const th = (key(Math.abs(p), o.line) * Math.pow(w, 0.92) + (j > nv ? 0.8 : 0)) * RAD;
    let r = skull(phi, th) + (j > nv ? (o.dive ?? -0.007) : o.t(p, w));
    if (o.hang && th > 1.45 && j <= nv) r = Math.max(r, (o.hang / Math.hypot(Math.sin(phi), Math.cos(phi) * 0.9)) / Math.sin(th));
    return at(phi, th, r);
  }, { wrap: true, uv: (u, v) => [u * (o.strands ?? 24), v + (o.curls ? 10 : 0)], ao: (_u, v) => (v > 1 - 0.5 / (nv + 1) ? 0.35 : 1) });
}

function hair(s: Sculpt) {
  shell(s, {
    part: P.hairShort, line: LINE_SHORT, segs: 26, rows: 8,
    t: (p, w) => {
      const a = Math.abs(p);
      const side = ss(38, 84, a) * ss(0.25, 0.8, w);
      const quiff = 0.021 * Math.exp(-(((p - 14) / 36) ** 2)) * ss(0.4, 0.78, w) * (1 - 0.5 * ss(0.88, 1, w));
      const locks = 0.0028 * Math.sin(p * 0.17 + w * 5) * ss(0.15, 0.5, w) * (1 - side);
      return lerp(0.021, 0.0085, side) * (1 - 0.5 * ss(0.72, 1, w)) + quiff + locks;
    },
  });
  shell(s, { part: P.hairBuzz, line: LINE_SHORT, segs: 22, rows: 6, t: (_p, w) => 0.0042 - 0.002 * w, dive: -0.004 });
  shell(s, {
    part: P.hairCurly, line: LINE_SHORT, segs: 28, rows: 10, curls: true,
    t: (p, w) => {
      const a = Math.abs(p);
      const side = ss(45, 95, a) * ss(0.3, 0.8, w);
      const lump = Math.sin(p * 0.21 + Math.sin(w * 9) * 1.6) * Math.sin(w * 17 + Math.cos(p * 0.1) * 1.4);
      return lerp(0.037, 0.019, side) * (1 - 0.35 * ss(0.8, 1, w)) + 0.0055 * lump * ss(0.02, 0.2, w);
    },
  });
  shell(s, {
    part: P.hairSleek, line: LINE_LONG, segs: 24, rows: 7, strands: 30,
    t: (p, w) => {
      const parting = Math.exp(-(((p - 9 * w) / 9) ** 2)) * ss(0.02, 0.3, w) * (Math.abs(p) < 90 ? 1 : 0);
      return 0.0125 + 0.005 * ss(0.5, 0.15, w) - 0.0065 * parting - 0.003 * ss(0.8, 1, w);
    },
  });
  shell(s, {
    part: P.hairBob, line: LINE_BOB, segs: 28, rows: 9, hang: 0.119, dive: 0.001, strands: 34,
    t: (p, w) => 0.0165 + 0.004 * ss(0.4, 0.1, w) + 0.0018 * Math.sin(p * 0.35) * ss(0.5, 0.95, w) - 0.003 * ss(0.85, 1, w) * (Math.abs(p) < 48 ? 1 : 0),
  });

  // Bald crown with a horseshoe of hair.
  s.use(P.hairSides, S.hair, SKIN.head).grid(s.n(26, 11), 5, (u, v) => {
    const phi = u * TAU, a = Math.abs(deg(phi)), j = Math.round(v * 5);
    const top = key(a, [[60, 78], [90, 66], [130, 66], [180, 76]]);
    const th = lerp(top, key(a, LINE_SHORT), v);
    const on = ss(66, 78, a);
    return at(phi, th * RAD, skull(phi, th * RAD) + lerp(-0.012, [-0.005, 0.008, 0.0125, 0.01, 0.006, -0.006][j], on));
  }, { wrap: true, uv: (u, v) => [u * 30, v] });

  // Bun, ponytail, loose mane, braids.
  s.use(P.bun, S.hair, SKIN.head).ball(h(0, 0.088, -0.112), 0.046, 0.042, 0.043, s.n(12, 7), s.n(8, 4), { uv: (u, v) => [u * 12 + v * 9, 0.5] });
  s.use(P.bun, S.cloth, SKIN.head).tube([h(0, 0.052, -0.083), h(0, 0.066, -0.0955)], [0.0315, 0.0315], s.n(9, 5));
  s.use(P.pony, S.cloth, SKIN.head).tube([h(0, 0.05, -0.108), h(0, 0.056, -0.128)], [0.02, 0.02], s.n(8, 5));
  s.use(P.pony, S.hair, SKIN.mane).tube([h(0, 0.052, -0.115), h(0, 0.058, -0.142), h(0, 0.04, -0.17), h(0, -0.005, -0.184), h(0, -0.06, -0.182), h(0, -0.115, -0.168), h(0, -0.165, -0.152)],
    [0.015, 0.022, 0.029, 0.031, 0.027, 0.018, 0.004], s.n(8, 5), { up: [1, 0, 0], uv: (u, v) => [u * 10, v] });

  const M: [number, number, number, number, number][] = [
    // y, half width, back, centre z, front
    [0.045, 0.1, 0.112, -0.006, 0.02], [0.0, 0.112, 0.124, -0.01, 0.03], [-0.05, 0.119, 0.13, -0.013, 0.036], [-0.1, 0.12, 0.128, -0.016, 0.034],
    [-0.15, 0.119, 0.118, -0.022, 0.03], [-0.2, 0.116, 0.11, -0.03, 0.02], [-0.25, 0.108, 0.1, -0.036, 0.012], [-0.3, 0.09, 0.084, -0.042, 0.01], [-0.325, 0.055, 0.056, -0.05, 0.008],
  ];
  const mane = s.fine ? M : M.filter((_, i) => i % 2 === 0);
  s.use(P.hairLong, S.hair, SKIN.mane).grid(s.n(18, 9), mane.length - 1, (u, v) => {
    const [y, w, b, z, f] = mane[Math.round(v * (mane.length - 1))];
    const a = u * TAU, c = Math.cos(a), n = Math.sin(a);
    const wave = 1 + 0.035 * Math.sin(a * 5 + y * 26) * ss(0.02, -0.08, y);
    return h(n * w * wave * fx(1, 0.97), y, z + (c < 0 ? c * b * wave : c * f));
  }, { wrap: true, caps: 2, uv: (u, v) => [u * 34, v] });

  s.mirror(() => {
    const path: V3[] = [], rad: number[] = [];
    const n = s.fine ? 15 : 4;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      path.push(h(key(t, [[0, 0.09], [0.25, 0.106], [0.55, 0.099], [1, 0.082]]), lerp(-0.045, -0.35, t), key(t, [[0, -0.03], [0.25, 0.012], [0.5, 0.062], [0.75, 0.094], [1, 0.104]])));
      rad.push(t > 0.86 ? lerp(0.012, 0.004, (t - 0.86) / 0.14) : lerp(0.0205, 0.015, t) * (0.84 + 0.2 * Math.abs(Math.sin(t * 6.2 * Math.PI))));
    }
    s.use(P.braids, S.hair, SKIN.mane).tube(path, rad, s.n(7, 4), { uv: (u, v) => [u * 5 + v * 22, v] });
    s.use(P.braids, S.cloth, SKIN.mane).ball(path[Math.round(n * 0.86)], 0.0155, 0.011, 0.0155, s.n(7, 4), 3);
  });

  const lip = [[0.037, -0.072, 0.093], [0.02, -0.0625, 0.1105], [0, -0.0585, 0.1175], [-0.02, -0.0625, 0.1105], [-0.037, -0.072, 0.093]].map(([x, y, z]) => h(x, y, z));
  s.use(P.moustache, S.hair, SKIN.head).tube(lip, [[0.0015, 0.002], [0.0062, 0.0066], [0.0066, 0.0072], [0.0062, 0.0066], [0.0015, 0.002]], s.n(6, 4), { uv: (u, v) => [v * 16, u] });
}

// ---------------------------------------------------------------- hats

function hats(s: Sculpt) {
  const RIM: Keys = [[0, 60], [60, 66], [90, 73], [130, 81], [180, 85]];
  shell(s, {
    part: P.cap, slot: S.cap, line: RIM, segs: 24, rows: 6, dive: 0.004, strands: 1,
    t: (p, w) => 0.0185 + 0.007 * ss(0.75, 0.2, w) + 0.008 * Math.exp(-((p / 46) ** 2)) * ss(0.35, 0.7, w) * (1 - 0.4 * ss(0.85, 1, w)),
  });
  s.use(P.cap, S.cap, SKIN.head).ball(at(0, 0.02, skull(0, 0.02) + 0.027), 0.0075, 0.005, 0.0075, 6, 3);
  for (const [part, back] of [[P.brim, 0], [P.brimBack, 180]] as const) {
    s.use(part, S.cap, SKIN.head).grid(s.n(10, 6), s.n(4, 2), (u, v) => {
      const k = u * 2 - 1;
      const p = back + k * 64, phi = p * RAD;
      const th = (key(Math.abs(deg((phi + TAU) % TAU)), RIM) - 0.5) * RAD;
      const b = at(phi, th, skull(phi, th) + 0.0165);
      const f = back ? -1 : 1;
      const reach = 0.092 * Math.pow(Math.max(0, 1 - k * k * 0.94), 0.42);
      const w = Math.sin((v * Math.PI) / 2);
      return [lerp(b[0], b[0] * 1.03, v), b[1] + 0.004 - (0.012 + 0.02 * k * k) * w - 0.006 * v * v, b[2] + f * reach * v];
    }, { two: true, flip: false, uv: (u, v) => [u, 2 + v], ao: () => 1 });
  }

  // Straw hat: crown and rippled brim in one surface. [radius factor, height]
  const crown: [number, number][] = [[0.0, 0.158], [0.45, 0.166], [0.78, 0.158], [0.93, 0.13], [0.985, 0.09], [1.02, 0.058], [1.3, 0.05], [1.62, 0.043], [1.92, 0.04], [1.93, 0.036], [1.5, 0.038], [1.0, 0.048]];
  const rows = s.fine ? crown : [crown[0], crown[2], crown[5], crown[8], crown[11]];
  s.use(P.straw, S.straw, SKIN.head).grid(s.n(24, 10), rows.length - 1, (u, v) => {
    const a = u * TAU;
    const [r, y] = rows[Math.round(v * (rows.length - 1))];
    const out = Math.max(0, r - 1.02);
    const ripple = out * (0.022 * Math.cos(2 * a) + 0.009 * Math.sin(3 * a + 1)) - out * 0.012;
    const dent = r < 0.6 ? -0.012 * (1 - r / 0.6) * Math.abs(Math.cos(a)) : 0;
    return h(Math.sin(a) * r * 0.114, y + ripple + dent, -0.004 + Math.cos(a) * r * 0.127);
  }, { wrap: true, uv: (u, v) => [u, rows[Math.round(v * (rows.length - 1))][0] + (v > 0.7 ? 3 : 0)], ao: (_u, v) => (v > 0.88 ? 0.5 : 1) });

  shell(s, {
    part: P.helmet, slot: S.plastic, line: [[0, 60], [90, 70], [180, 80]], segs: 24, rows: 6, dive: 0.012, strands: 1,
    t: (p, w) => 0.027 + 0.008 * ss(0.8, 0.2, w) + 0.006 * Math.exp(-((Math.abs(Math.sin(p * RAD)) / 0.12) ** 2)) * ss(0.9, 0.6, w),
  });
  s.use(P.helmet, S.plastic, SKIN.head).grid(s.n(24, 9), s.fine ? 2 : 1, (u, v) => {
    const phi = u * TAU, a = Math.abs(deg(phi));
    const th = key(a, [[0, 60], [90, 70], [180, 80]]) * RAD;
    const b = at(phi, th, skull(phi, th) + 0.026);
    const out = (0.014 + 0.03 * Math.exp(-((a / 48) ** 2))) * v;
    return [b[0] + Math.sin(phi) * out, b[1] - 0.005 * v, b[2] + Math.cos(phi) * out];
  }, { two: true });

  // Head band, with a fan of feathers.
  const bandTh = (p: number) => key(Math.abs(p), [[0, 57], [90, 68], [180, 80]]);
  s.use(P.band, S.cloth, SKIN.head).grid(s.n(26, 12), 3, (u, v) => {
    const phi = u * TAU, j = Math.round(v * 3);
    const th = (bandTh(deg(phi)) + [-6, -5, 5, 6][j]) * RAD;
    return at(phi, th, skull(phi, th) + [0.008, 0.024, 0.0225, 0.004][j]);
  }, { wrap: true, uv: (u, v) => [u, v] });
  const nf = s.fine ? 9 : 5;
  for (let i = 0; i < nf; i++) {
    const k = (i / (nf - 1)) * 2 - 1;
    const phi = k * 96 * RAD, th = (bandTh(k * 96) - 3) * RAD;
    const b = at(phi, th, skull(phi, th) + 0.016 - (i % 2) * 0.004);
    const out: V3 = [Math.sin(phi) * 0.6, 1, Math.cos(phi) * 0.2 - 0.24];
    const len = (0.215 - 0.06 * k * k) * (i % 2 ? 0.86 : 1), wide = s.fine ? 0.029 : 0.042;
    const l = Math.hypot(...out);
    s.use(P.feathers, S.feather, SKIN.head).grid(2, s.fine ? 3 : 2, (u, v) => {
      const c = (u * 2 - 1) * wide * Math.pow(Math.sin(Math.PI * Math.min(0.96, 0.07 + 0.89 * v)), 0.8);
      const bend = v * v * 0.022;
      return [
        b[0] + (out[0] / l) * len * v + Math.cos(phi) * c + Math.sin(phi) * (bend + 0.006 * (1 - Math.abs(u * 2 - 1))),
        b[1] + (out[1] / l) * len * v,
        b[2] + (out[2] / l) * len * v - Math.sin(phi) * c + Math.cos(phi) * (bend * 0.4 + 0.006 * (1 - Math.abs(u * 2 - 1))) - bend * 0.8,
      ];
    }, { two: true, uv: (u, v) => [u * 2 - 1 + (i % 2) * 4, v] });
  }

  if (!s.fine) return;
  // Hibiscus tucked behind the ear.
  const c0 = h(0.107, 0.036, 0.034);
  const nrm: V3 = [0.86, 0.22, 0.46], tx: V3 = [-0.47, 0, 0.88], ty: V3 = [-0.194, 0.975, -0.104];
  const petal = (a: number, r: number, lift: number, side: number): V3 => {
    const x = Math.cos(a) * r - Math.sin(a) * side, y = Math.sin(a) * r + Math.cos(a) * side;
    return [c0[0] + tx[0] * x + ty[0] * y + nrm[0] * lift, c0[1] + tx[1] * x + ty[1] * y + nrm[1] * lift, c0[2] + tx[2] * x + ty[2] * y + nrm[2] * lift];
  };
  s.use(P.flower, S.petal, SKIN.head);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    s.grid(1, 2, (u, v) => petal(a, 0.004 + v * 0.031, 0.004 + v * 0.012 * (1 - v * 0.6), (u * 2 - 1) * [0.004, 0.0165, 0.012][Math.round(v * 2)]), { two: true, uv: (u, v) => [u, v] });
  }
  s.use(P.flower, S.fruit, SKIN.head).tube([petal(0, 0, 0.004, 0), petal(0.5, 0.004, 0.03, 0)], [0.003, 0.0055], 5);
}

function eyewear(s: Sculpt) {
  if (s.fine) {
    s.mirror(() => {
      const ring: V3[] = [];
      for (let i = 0; i <= 11; i++) {
        const a = (i / 11) * TAU;
        const x = Math.cos(a) * 0.0275, y = Math.sin(a) * 0.0235;
        ring.push(h(0.0445 + x, -0.003 + y - x * 0.05, 0.1145 - (0.0445 + x) * 0.14));
      }
      s.use(P.glasses, S.dark, SKIN.head).tube(ring, ring.map(() => 0.0024), 3, { caps: 0, up: [0, 0, 1] });
      s.tube([h(0.0715, 0.002, 0.1035), h(0.1, 0.003, 0.06), h(0.106, 0, 0.0), h(0.105, -0.012, -0.024)], [0.0022, 0.0022, 0.0022, 0.0018], 3);
      s.tube([h(0.0175, 0.003, 0.112), h(0.008, 0.007, 0.1165), h(-0.0005, 0.008, 0.1175)], [0.002, 0.002, 0.002], 3);
    });
  }
  s.mirror(() => s.use(P.shades, S.glass, SKIN.head).grid(s.n(12, 7), 2, (u, v) => {
    const a = u * TAU, r = [0, 0.6, 1][Math.round(v * 2)];
    const x = Math.cos(a) * 0.0275 * r, y = Math.sin(a) * 0.0235 * r;
    return h(0.0445 + x, -0.003 + y - x * 0.05, 0.1145 - (0.0445 + x) * 0.14 + 0.004 * (1 - r * r));
  }, { two: true, uv: (u, v) => [u, v] }));
  if (s.fine) s.mirror(() => {
    s.use(P.earrings, S.metal, SKIN.head).ball(h(0.1035, -0.042, -0.006), 0.0045, 0.0045, 0.0045, 5, 3);
    s.use(P.earrings, S.petal, SKIN.head).ball(h(0.1045, -0.06, -0.006), 0.0065, 0.013, 0.0065, s.n(6, 4), 4);
  });
}

export function head(s: Sculpt) {
  face(s);
  hair(s);
  hats(s);
  eyewear(s);
}
