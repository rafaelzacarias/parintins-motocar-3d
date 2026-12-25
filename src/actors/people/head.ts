/**
 * Head, ears, hair, hats and everything worn on the face, cut to the same measures as the portraits (ui/faces.ts): a new
 * hairstyle or hat goes into both. Units of the portraits throughout, see gfx/face.ts; the origin is the point between the eyes.
 */
import { lerp, smoothstep as ss } from '../../core/math';
import { EAR, egg, EGG_Y, EYE, HEAD } from '../../gfx/face';
import { P, S } from './parts';
import { RIG, type V3 } from './rig';
import { fx, ft, key, SKIN, type Sculpt } from './sculpt';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
/** Metres in a unit of the portraits. */
export const UNIT = 0.00243;
/** Depth of the middle of the egg, from the middle of the body. */
const CZ = -2;

/** A point of the portrait: to the right, above the eyes, and out of the picture. */
const h = (x: number, y: number, z: number): V3 => [x * UNIT, RIG.headY + y * UNIT, z * UNIT];
/** From the centre of the egg: azimuth (0 ahead, positive to the left), angle from the crown, distance. */
const at = (phi: number, th: number, r: number): V3 => h(Math.sin(th) * Math.sin(phi) * r, EGG_Y + Math.cos(th) * r, CZ + Math.sin(th) * Math.cos(phi) * r);
const skull = (phi: number, th: number) => egg(phi, th, fx(0, -2) + ft(4));
/** How far the face comes out at a point seen from the front, both in units. */
const front = (x: number, y: number) => {
  const d = Math.max(0, 1 - Math.pow(Math.abs(x) / HEAD.w, 2.2) - Math.pow(Math.abs(y - EGG_Y) / (y > EGG_Y ? HEAD.up : HEAD.down), 2.2));
  return CZ + 46 * Math.pow(d, 1 / 2.2);
};
/** Signed azimuth in degrees, -180..180. */
const deg = (phi: number) => { const d = phi / RAD; return d > 180 ? d - 360 : d; };

/**
 * Light falls on a head as on the plain egg it is drawn as, a little flatter ahead: one clean edge between light and shade,
 * wherever the sun is, instead of a stain per bump.
 */
const smooth = (x: number, y: number, z: number) => {
  const Y = (y - RIG.headY) / UNIT - EGG_Y, Z = z / UNIT - CZ;
  return Math.hypot(x / UNIT / 49, Y / (Y > 0 ? 54 : 66), Z / (Z > 0 ? 36 : 50));
};
/** A row whose open edge is drawn in ink: the shader does it wherever the baked shade is next to nothing. */
const EDGE = 0;

function face(s: Sculpt) {
  // More columns ahead. The features are paint; only the tip of the nose stands out, for whoever is seen from the side.
  s.use(P.head, S.face, SKIN.head).grid(s.n(27, 10), s.n(17, 8), (u, v) => {
    const phi = u * TAU - 0.4 * Math.sin(u * TAU), th = v * Math.PI, r = skull(phi, th), x = Math.sin(th) * Math.sin(phi) * r, y = Math.cos(th) * r + EGG_Y;
    return at(phi, th, r + (Math.cos(phi) > 0 ? 6 * Math.exp(-((x / 7) ** 2) - ((y + 16) / 7.5) ** 2) : 0));
  }, { wrap: true, normal: smooth, ao: () => 1 });
  s.mirror(() => s.use(P.ears, S.skin, SKIN.head).ball(h(EAR.x, EYE.y - EAR.y, -5), 5.5 * UNIT, EAR.ry * UNIT, EAR.rx * UNIT, s.n(9, 4), s.n(6, 3), { uv: (u, v) => [u, 4 + v], ao: () => 1 }));
}

// ---------------------------------------------------------------- hair

type Keys = readonly (readonly [number, number])[];
/** Hairlines: signed azimuth (left of the picture first) to angle from the crown, in degrees. The back is the same for all. */
const NAPE: Keys = [[97, 88], [108, 88], [126, 112], [148, 124], [180, 127]];
const SHORT: Keys = [[-90, 97], [-82, 85], [-67, 56], [-40, 53], [0, 55], [13, 55], [40, 60], [68, 72], [84, 90], [90, 97]];
const SLEEK: Keys = [[-90, 99], [-78, 84], [-55, 68], [-9, 67], [0, 65], [30, 57], [57, 73], [80, 88], [90, 99]];
const CURLY: Keys = [[-92, 106], [-80, 96], [-60, 76], [-38, 58], [0, 55], [38, 58], [60, 76], [80, 96], [92, 106]];
const BOB: Keys = [[-92, 135], [-86, 122], [-78, 98], [-48, 72], [0, 78], [48, 72], [78, 98], [86, 122], [92, 135]];
const line = (front: Keys, back = NAPE) => (p: number) => (Math.abs(p) <= front[front.length - 1][0] ? key(p, front) : key(Math.abs(p), back));

interface Shell {
  part: number;
  slot?: number;
  /** Where it ends: angle from the crown at a signed azimuth. */
  line(p: number): number;
  segs: number;
  rows: number;
  /** Thickness over the skull at azimuth p (degrees) and w = 0 crown .. 1 edge. */
  t(p: number, w: number): number;
  /** Below the widest point the hair hangs straight down at this half width. */
  hang?: number;
  /** How far the closing lip sinks under the edge. */
  dive?: number;
  /** Tells the shader what to draw on it. */
  v?: number;
  /** Shaded bump by bump rather than as one smooth volume. */
  bumpy?: boolean;
}

function shell(s: Sculpt, o: Shell) {
  const nv = s.n(o.rows, 3);
  // Under hair that hangs free one sees its inside: only the edge itself is ink there.
  const edge = o.hang ? (s.fine ? -0.3 : EDGE) : EDGE, under = o.hang ? 1 : EDGE;
  s.use(o.part, o.slot ?? S.hair, SKIN.head).grid(s.n(o.segs, 9), nv + 1, (u, v) => {
    const phi = u * TAU, p = deg(phi), j = Math.round(v * (nv + 1));
    const w = Math.min(1, j / nv);
    const th = (o.line(p) * Math.pow(w, 0.92) + (j > nv ? 0.8 : 0)) * RAD;
    let r = skull(phi, th) + (j > nv ? (o.dive ?? -3) : o.t(p, w));
    if (o.hang && th > 1.5 && j <= nv) r = Math.max(r, o.hang / Math.hypot(Math.sin(phi), Math.cos(phi) * 0.92) / Math.sin(th));
    return at(phi, th, r);
  }, { wrap: true, uv: (u, v) => [u * 360, Math.min(1, v * (nv + 1) / nv) + (o.v ?? 0)], ao: (_u, v) => [1, edge, under][Math.max(0, Math.round(v * (nv + 1)) - nv + 1)], normal: o.bumpy ? undefined : smooth });
}

function hair(s: Sculpt) {
  shell(s, {
    part: P.hairShort, line: line(SHORT), segs: 27, rows: 8,
    t: (p, w) => {
      const side = ss(52, 86, Math.abs(p)) * ss(0.55, 0.95, w);
      const quiff = 5 * Math.exp(-(((p + 16) / 36) ** 2)) * ss(0.35, 0.75, w) * (1 - 0.7 * ss(0.8, 1, w));
      return lerp(lerp(13, 5.5, ss(0.7, 1, w)), 3.5, side) + quiff;
    },
  });
  shell(s, { part: P.hairBuzz, line: line(SHORT), segs: 22, rows: 6, t: (_p, w) => 3.6 - 1.6 * w, dive: -2 });
  shell(s, {
    // Four rings of ten puffs, each three columns wide and three rows high. From afar only their size is left.
    part: P.hairCurly, line: line(CURLY), segs: s.fine ? 36 : 28, rows: s.fine ? 15 : 9, v: 10,
    t: (p, w) => {
      const ring = Math.min(3, Math.floor(w * 4 + 1e-4)), across = w ? ((((p + 180) / 36 + ring / 3 + 1e-4) % 1) * 2 - 1) * (ring ? 1 : 0.4) : 0, down = (w * 4 - ring) * 2 - 1;
      return lerp(9, 3, ss(0.75, 1, w) * ss(90, 40, Math.abs(p))) + 10.5 * Math.sqrt((1 - 0.94 * across * across) * (1 - 0.94 * down * down));
    },
  });
  shell(s, {
    // Parted on one side and swept across the forehead.
    part: P.hairSleek, line: line(SLEEK), segs: 25, rows: 7,
    t: (p, w) => 13 + 2 * ss(0.25, 0.5, w) - lerp(9, 10, ss(50, 86, Math.abs(p))) * ss(0.6, 1, w) - 4 * Math.exp(-(((p - 30 * w) / 9) ** 2)) * ss(0.1, 0.4, w) * (Math.abs(p) < 90 ? 1 : 0),
  });
  shell(s, {
    part: P.hairBob, line: line(BOB, [[92, 135], [180, 131]]), segs: 28, rows: 9, hang: 57, dive: -1,
    t: (p, w) => 15 - 9.5 * ss(0.65, 1, w) * ss(80, 50, Math.abs(p)) - 4 * ss(0.5, 0.9, w) * ss(60, 90, Math.abs(p)),
  });

  // Bald crown with what is left on both sides.
  s.use(P.hairSides, S.hair, SKIN.head).grid(s.n(24, 11), 4, (u, v) => {
    const phi = u * TAU, a = Math.abs(deg(phi)), j = Math.round(v * 4);
    const top = key(a, [[58, 88], [80, 69], [120, 70], [180, 79]]), th = lerp(top, Math.max(top + 4, key(a, [[58, 92], [80, 110], [96, 108], [112, 104], [140, 122], [180, 127]])), v);
    return at(phi, th * RAD, skull(phi, th * RAD) + lerp(-6, [-3, 7, 8.5, 6, -3][j], ss(62, 76, a)));
  }, { wrap: true, normal: smooth, uv: (u, v) => [u * 360, v], ao: (_u, v) => (v < 0.1 || v > 0.9 ? EDGE : 1) });

  // Bun on the crown, tail to one side, loose mane, braids over the shoulders.
  s.use(P.bun, S.hair, SKIN.head).ball(h(0, 74, -12), 21 * UNIT, 20 * UNIT, 20 * UNIT, s.n(12, 7), s.n(8, 4), { uv: (u, v) => [u * 360, v * 0.9], ao: () => 1 });
  s.use(P.pony, S.plastic, SKIN.head).ball(h(43, 50, -20), 7 * UNIT, 9 * UNIT, 9 * UNIT, s.n(7, 4), 3);
  s.use(P.pony, S.hair, SKIN.mane).tube([h(42, 48, -20), h(56, 47, -26), h(68, 30, -30), h(72, 6, -30), h(68, -20, -28), h(58, -46, -24)],
    [6, 12, 15, 14.5, 11, 1.5].map((r) => r * UNIT), s.n(9, 5), { up: [0, 0, 1], uv: (u, v) => [u * 360 - 180, v * 0.9], ao: () => 1 });

  // Height, half width, depth behind and ahead of a centre that moves back to clear the shoulders.
  const M: readonly (readonly [number, number, number, number, number])[] = [
    [18, 52, 54, 4, -4], [-14, 59, 56, 8, -6], [-40, 63, 52, 8, -9], [-62, 66, 46, 5, -13], [-84, 65, 40, 1, -18], [-106, 57, 33, -1, -23], [-122, 38, 22, -2, -27],
  ];
  const mane = s.fine ? M : M.filter((_, i) => i % 2 === 0);
  s.use(P.hairLong, S.hair, SKIN.mane).grid(s.n(18, 9), mane.length - 1, (u, v) => {
    const [y, w, back, ahead, z] = mane[Math.round(v * (mane.length - 1))], a = u * TAU, c = Math.cos(a), n = Math.sin(a);
    const wave = 1 + 0.03 * Math.sin(a * 5 + y * 0.07) * ss(-5, -40, y);
    return h(n * w * wave, y, z + c * (c < 0 ? back * wave : ahead));
  }, { wrap: true, caps: 2, uv: (u, v) => [u * 360, 0.5 + v * 0.4] });

  s.mirror(() => {
    // Four beads of hair and a tie, straight from the portrait.
    const n = s.fine ? 8 : 4, path: V3[] = [], rad: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      path.push(h(lerp(55, 69, t), lerp(-14, -80, t), key(t, [[0, -14], [0.35, 4], [1, 24]])));
      rad.push((i === 0 ? 5 : i % 2 || !s.fine ? lerp(11, 8.5, t) : lerp(7, 5, t)) * UNIT);
    }
    s.use(P.braids, S.hair, SKIN.mane).tube(path, rad, s.n(8, 4), { uv: (u, v) => [u * 360, v * 0.9], ao: () => 1 });
    s.use(P.braids, S.plastic, SKIN.mane).ball(h(70, -86, 25), 6.5 * UNIT, 5.5 * UNIT, 6.5 * UNIT, s.n(7, 4), 3);
  });

  // Two thick wings under the nose.
  const wing = [[-31, -28], [-23, -23.5], [-13, -22], [0, -25.5], [13, -22], [23, -23.5], [31, -28]].map(([x, y]) => h(x, y, front(x, y) + 1));
  s.use(P.moustache, S.hair, SKIN.head).tube(wing, [[0.6, 0.8], [4.5, 7], [5, 7.5], [4.5, 5.5], [5, 7.5], [4.5, 7], [0.6, 0.8]].map(([a, b]): [number, number] => [a * UNIT, b * UNIT]), s.n(7, 4), {
    caps: 0, up: [0, 1, 0], uv: () => [90, 0.5], ao: (u) => (Math.abs(Math.sin(u * TAU)) > 0.85 ? EDGE : 1),
  });
}

// ---------------------------------------------------------------- hats

function hats(s: Sculpt) {
  const RIM: Keys = [[0, 68], [50, 72], [90, 82], [130, 90], [180, 93]];
  const rim = (p: number) => key(Math.abs(p), RIM);
  shell(s, {
    part: P.cap, slot: S.cap, line: rim, segs: 24, rows: 6, dive: 0,
    t: (p, w) => 16 - 8 * ss(0.65, 1, w) + 2 * Math.exp(-((p / 50) ** 2)) * ss(0.4, 0.8, w),
  });
  s.use(P.cap, S.cap, SKIN.head).ball(at(0, 0, skull(0, 0) + 16), 4 * UNIT, 2.5 * UNIT, 4 * UNIT, 5, 3, { uv: () => [180, 2] });
  for (const [part, back] of [[P.brim, 0], [P.brimBack, 180]] as const) {
    s.use(part, S.cap, SKIN.head).grid(s.n(11, 6), s.n(4, 2), (u, v) => {
      // A crescent that reaches past the temples and droops at both ends.
      const k = u * 2 - 1, p = back + k * 72, phi = p * RAD, th = (rim(deg((phi + TAU) % TAU)) - 1) * RAD, b = at(phi, th, skull(phi, th) + 7);
      const reach = 34 * UNIT * Math.pow(Math.max(0, 1 - k * k * 0.96), 0.42) * v, f = back ? -1 : 1;
      return [b[0] * (1 + (back ? 0 : 0.06) * v * k * k), b[1] - (4 + 5 * k * k) * UNIT * Math.sin((v * Math.PI) / 2) - 5 * UNIT * v * v, b[2] + f * reach];
    }, { two: true, uv: (u, v) => [u, 2 + v], ao: (_u, v) => (v > 0.99 ? EDGE : 1) });
  }

  // Straw hat, crown and brim in one: half width in units and height above the eyes, from the top down and back underneath.
  const C: readonly (readonly [number, number, number])[] = [[0, 78, 0], [24, 80.5, 0], [37, 77.5, 0], [43, 69, 0], [46, 52, 1], [48.5, 38, 1], [51, 33.5, 0], [69, 29, 0], [87, 26, 0], [87.5, 23.5, 3], [66, 26.5, 3], [47, 31, 3]];
  const rows = s.fine ? C : [C[1], C[3], C[5], C[8], C[11]];
  s.use(P.straw, S.straw, SKIN.head).grid(s.n(24, 10), rows.length - 1, (u, v) => {
    const a = u * TAU, [r, y] = rows[Math.round(v * (rows.length - 1))], out = Math.max(0, r - 51) / 36;
    const dent = r < 30 ? -4 * (1 - r / 30) * Math.abs(Math.cos(a)) : 0;
    return h(Math.sin(a) * r, y + dent - out * out * (9 * Math.sin(a) ** 2 - 2), CZ + Math.cos(a) * r * 1.08);
  }, { wrap: true, uv: (_u, v) => { const [r, , z] = rows[Math.round(v * (rows.length - 1))]; return [r, z]; }, ao: (_u, v) => { const [r, , z] = rows[Math.round(v * (rows.length - 1))]; return r > 80 && z > 2 ? EDGE : 1; } });

  const edge = (p: number) => key(Math.abs(p), [[0, 72], [90, 80], [180, 88]]);
  shell(s, { part: P.helmet, slot: S.plastic, line: edge, segs: 24, rows: 6, dive: 5, t: (_p, w) => 18 - 5 * ss(0.7, 1, w), v: 1 });
  s.use(P.helmet, S.plastic, SKIN.head).grid(s.n(24, 9), 1, (u, v) => {
    const phi = u * TAU, th = edge(deg(phi)) * RAD, b = at(phi, th, skull(phi, th) + 12), out = (6 + 10 * Math.exp(-((deg(phi) / 48) ** 2))) * UNIT * v;
    return [b[0] + Math.sin(phi) * out, b[1] - 4 * UNIT * v, b[2] + Math.cos(phi) * out];
  }, { two: true, uv: (u, v) => [deg(u * TAU), 4 + v], ao: (_u, v) => (v > 0.99 ? EDGE : 1) });

  // Head band over the hair, with a fan of feathers.
  const round = (p: number) => key(Math.abs(p), [[0, 73], [90, 86], [180, 95]]);
  s.use(P.band, S.cloth, SKIN.head).grid(s.n(26, 12), 3, (u, v) => {
    const phi = u * TAU, j = Math.round(v * 3), th = (round(deg(phi)) + [-9, -8, 8, 9][j]) * RAD;
    return at(phi, th, skull(phi, th) + [4, 11, 10, 0][j]);
  }, { wrap: true, normal: smooth, uv: (u, v) => [u * 26, 20 + v], ao: (_u, v) => (v < 0.1 || v > 0.9 ? EDGE : 1) });
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 21 * RAD, len = 96 - 3 * Math.abs(i - 2), z = -14 - Math.abs(i - 2) * 1.5;
    s.use(P.feathers, S.feather, SKIN.head).grid(2, s.fine ? 4 : 2, (u, v) => {
      const k = u * 2 - 1, c = k * 11 * Math.pow(Math.sin(Math.PI * Math.min(0.94, 0.22 + 0.72 * v)), 0.7), l = lerp(38, len, v);
      return h(Math.sin(a) * l + Math.cos(a) * c, EGG_Y + Math.cos(a) * l - Math.sin(a) * c, z - 6 * v * v + 3 * (1 - k * k));
    }, { two: true, uv: (u, v) => [u * 2 - 1 + i * 4, v], ao: () => 1 });
  }

  if (!s.fine) return;
  // Hibiscus over the temple.
  const o = [46, 45, 28] as const, nrm = [0.72, 0.42, 0.55] as const, tx = [-0.607, 0, 0.795] as const, ty = [0.334, -0.906, 0.255] as const;
  const petal = (a: number, r: number, lift: number, side: number): V3 => {
    const x = Math.cos(a) * r - Math.sin(a) * side, y = Math.sin(a) * r + Math.cos(a) * side;
    return h(o[0] + tx[0] * x + ty[0] * y + nrm[0] * lift, o[1] + tx[1] * x + ty[1] * y + nrm[1] * lift, o[2] + tx[2] * x + ty[2] * y + nrm[2] * lift);
  };
  s.use(P.flower, S.petal, SKIN.head);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    s.grid(1, 2, (u, v) => petal(a, 2 + v * 17, 2 + v * 5 * (1 - v * 0.6), (u * 2 - 1) * [2, 9.5, 5][Math.round(v * 2)]), { two: true, uv: (u, v) => [u, v], ao: () => 1 });
  }
  s.use(P.flower, S.plastic, SKIN.head).ball(petal(0, 0, 4, 0), 5 * UNIT, 5 * UNIT, 5 * UNIT, 6, 3, { uv: () => [0, 0] });
}

function eyewear(s: Sculpt) {
  /** Point of a lens: it lies flat before the eye, turned a little to the side. */
  const lens = (x: number, y: number, off = 0): V3 => h(x, y, 48.5 - (x - 5) * 0.4 + off);
  if (s.fine) s.mirror(() => {
    // Big round frames, thick enough to be seen from the motocar.
    const n = 14, ring = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU; return lens(22 + Math.cos(a) * 16, -1 + Math.sin(a) * 16); });
    const thin = 2.2 * UNIT;
    s.use(P.glasses, S.dark, SKIN.head).tube(ring, ring.map(() => thin), 3, { caps: 0, up: [0, 0, 1], ao: () => 1 });
    s.tube([lens(37, 1), h(47, 1, 18), h(52, 0, -4)], [thin, thin, thin], 3);
    s.tube([lens(6.5, 1), lens(-0.5, 3.5)], [thin, thin], 3);
  });
  s.mirror(() => s.use(P.shades, S.glass, SKIN.head).grid(s.n(12, 7), 2, (u, v) => {
    // Straight on top, round below.
    const a = u * TAU, r = [0, 0.6, 1][Math.round(v * 2)] * 17, y = Math.sin(a);
    return lens(22 + Math.cos(a) * r, -3 + (y > 0 ? Math.min(y * 1.6, 0.72) : y * 0.92) * r, 1 - v);
  }, { two: true, uv: (u, v) => [Math.cos(u * TAU) * v, Math.sin(u * TAU) * v], ao: () => 1 }));
  if (s.fine) s.mirror(() => s.use(P.earrings, S.plastic, SKIN.head).ball(h(51, -27, -3), 6 * UNIT, 6 * UNIT, 6 * UNIT, s.n(7, 4), s.n(5, 3), { uv: () => [0, 0], ao: () => 1 }));
}

export function head(s: Sculpt) {
  face(s);
  hair(s);
  hats(s);
  eyewear(s);
}
