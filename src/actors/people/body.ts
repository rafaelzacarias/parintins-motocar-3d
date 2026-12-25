/** Body and clothes, authored in the T-pose of rig.ts (metres). */
import { clamp, lerp, smoothstep as ss } from '../../core/math';
import { P, S } from './parts';
import { RIG, type V3 } from './rig';
import { cap, cast, ell, ft, fx, key, smin, SKIN, sph, type Sculpt, type Sdf } from './sculpt';

const TAU = Math.PI * 2;
const Y = RIG.shY;
const Z = RIG.shZ;

/** Bare torso from the crotch to the neck. */
export const torso: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ell(ax, y, z, 0, 1.19, -0.008, fx(0.15, 0.128) + ft(0.022), 0.165, fx(0.104, 0.092) + ft(0.03));
  d = smin(d, ell(ax, y, z, 0, 1.02, 0.004 + ft(0.03), fx(0.133, 0.106) + ft(0.055), 0.17, fx(0.097, 0.083) + ft(0.078)), 0.07);
  d = smin(d, ell(ax, y, z, 0, 0.885, -0.008, fx(0.15, 0.163) + ft(0.032), 0.12, fx(0.104, 0.112) + ft(0.032)), 0.08);
  d = smin(d, sph(ax, y, z, 0.07, 0.85, -0.052, fx(0.076, 0.089) + ft(0.01)), 0.05);
  d = smin(d, ell(ax, y, z, 0.067, fx(1.228, 1.195), fx(0.05, 0.062), fx(0.076, 0.06), fx(0.058, 0.06), fx(0.049, 0.064)), fx(0.06, 0.034));
  d = smin(d, cap(ax, y, z, 0, 1.338, -0.016, fx(0.13, 0.108), 1.297, -0.013, 0.05, fx(0.054, 0.045)), 0.06);
  d = smin(d, cap(ax, y, z, 0, 1.405, -0.022, 0.1, 1.336, -0.018, 0.034, 0.03), 0.05);
  return smin(d, cap(ax, y, z, 0, 1.3, -0.014, 0, 1.5, -0.002, fx(0.0485, 0.043) + ft(0.01)), 0.03);
};

/** Torso plus the tops of the thighs: what a loose shirt drapes over. */
const hips: Sdf = (x, y, z) => smin(torso(x, y, z), cap(Math.abs(x), y, z, 0.087, 0.84, -0.005, 0.09, 0.6, 0, fx(0.0805, 0.083) + ft(0.012), 0.075), 0.05);
/** Rows that roll a hem inwards and give the cloth a visible thickness; the distant model does without. */
const lip = (s: Sculpt) => (s.fine ? 2 : 0);
const lipAo = (s: Sculpt, nv: number) => (_u: number, v: number) => (!s.fine ? 1 : v < 0.6 / nv ? 0.35 : v < 1.6 / nv ? 0.6 : 1);
const AX = -0.006;
const bare = (y: number, a: number) => cast(y < 0.98 ? hips : torso, 0, y, AX, Math.sin(a), 0, Math.cos(a));
/** Slack of a T-shirt over the body at height y and azimuth a (0 = front). It closes around the neck. */
const slack = (y: number, a: number) => {
  const low = 1 - ss(0.86, 1.08, y);
  return 0.009 - 0.005 * ss(1.34, 1.4, y) + low * (0.011 + 0.0035 * Math.sin(5 * a + 0.8) + 0.003 * Math.sin(3 * a + y * 31));
};
const shirtR = (y: number, a: number) => {
  let r = bare(y, a);
  // A belly holds the cloth away from everything below it.
  if (y < 1.05) for (const up of [0.06, 0.12, 0.18]) r = Math.max(r, bare(Math.min(y + up, 1.06), a) - up * (fx(0.28, 0.62) - ft(0.24)));
  return r + slack(y, a);
};
/** Neck openings sit close, dip at the front and climb at the nape. */
const NECK = 1.416;
const neckline = (a: number) => -0.03 * Math.pow(0.5 + 0.5 * Math.cos(a), 1.3) + 0.006 * (0.5 - 0.5 * Math.cos(a));
/** Clothes are lit as the plain volumes of a drawing: folds show in the outline, not as stains. */
const plain: Sdf = (x, y, z) => smin(ell(x, y, z, 0, 1.17, -0.006, 0.17, 0.26, 0.098), ell(x, y, z, 0, 0.88, -0.006, 0.175, 0.24, 0.115), 0.12);

function shirt(s: Sculpt) {
  const rows = s.fine
    ? [0.8, 0.86, 0.94, 1.02, 1.1, 1.18, 1.25, 1.3, 1.335, 1.362, 1.388, NECK]
    : [0.8, 0.98, 1.17, 1.32, NECK];
  const hem = fx(0, 0.035);
  const L = lip(s), nv = rows.length - 1 + L;
  s.use(P.torso, S.shirt, SKIN.torso).grid(s.n(18, 8), nv, (u, v) => {
    const a = u * TAU, j = Math.round(v * nv);
    const inner = Math.max(0, L - j);
    let y = rows[Math.max(0, j - L)];
    y += hem * (1 - ss(0.8, 0.98, y));
    y += neckline(a) * ss(1.3, NECK, y);
    const r = shirtR(y, a) - [0, 0.01, 0.022][inner];
    return [Math.sin(a) * r, y + [0, 0.002, 0.03][inner], AX + Math.cos(a) * r];
  }, { wrap: true, ao: lipAo(s, nv), normal: plain });

  // Ribbed neck band, inked where the neck comes out.
  if (s.fine) s.use(P.rib, S.trim, SKIN.torso).grid(s.n(18, 8), 3, (u, v) => {
    const a = u * TAU, j = Math.round(v * 3);
    const y = NECK + neckline(a), r = shirtR(y, a) + [0.004, 0.0075, 0.004, -0.004][j];
    return [Math.sin(a) * r, y + [-0.016, 0, 0.005, 0.001][j], AX + Math.cos(a) * r];
  }, { wrap: true, ao: (_u, v) => (v > 0.5 ? 0 : 1) });

  // Turn-down collar: two flaps that lie on the chest and meet in a V. Azimuth and height of both edges, from the V to the nape.
  if (s.fine) s.mirror(() => s.use(P.collar, S.trim, SKIN.torso).grid(6, 3, (u, v) => {
    const i = Math.round(u * 6), j = Math.round(v * 3);
    const [a0, y0, a1, y1] = COLLAR[i], k = [0, 0.12, 0.8, 1][j], a = lerp(a0, a1, k), y = lerp(y0, y1, k) + (j === 1 ? 0.006 : 0);
    const r = shirtR(y, a) + [-0.002, 0.01, 0.013, 0.012][j] * (i ? 1 : 0.8);
    return [Math.sin(a) * r, y, AX + Math.cos(a) * r];
  }, { two: true, uv: (u, v) => [u, 4 + v], ao: (_u, v) => (v > 0.7 ? -0.8 : 1) }));
}
const COLLAR: readonly (readonly [number, number, number, number])[] = [
  [0.02, 1.366, 0.02, 1.362], [0.34, 1.392, 0.55, 1.34], [0.72, 1.412, 0.82, 1.322], [1.1, 1.424, 1.12, 1.352], [1.57, 1.43, 1.57, 1.38], [2.3, 1.436, 2.3, 1.392], [Math.PI, 1.438, Math.PI, 1.396],
];

const neck = (s: Sculpt) =>
  s.use(P.head, S.skin, SKIN.neck).grid(s.n(12, 7), s.n(4, 3), (u, v) => {
    const a = u * TAU, y = lerp(1.35, 1.485, v);
    const r = Math.min(cast(torso, 0, y, AX, Math.sin(a), 0, Math.cos(a), 0.2), 0.085) - 0.001;
    return [Math.sin(a) * r, y, AX + Math.cos(a) * r];
  }, { wrap: true, uv: (u, v) => [u, 4 + v] });

// ---------------------------------------------------------------- arms

const armR = (x: number) =>
  key(x, [[0.1, 0.046], [0.14, 0.052], [0.175, 0.0545], [0.215, 0.0525], [0.27, 0.0475], [0.33, 0.0455], [0.39, 0.041], [0.425, 0.039], [0.46, 0.0412], [0.505, 0.0425], [0.56, 0.0375], [0.61, 0.0315], [0.65, 0.0275]]) *
    fx(1, 0.85) + ft(0.013) * (1 - 0.7 * ss(0.3, 0.6, x));

function armRing(x: number, a: number, r: number): V3 {
  // Biceps forward, triceps back, wrist wider than thick.
  const wrist = ss(0.54, 0.645, x);
  const bulge = 0.004 * Math.exp(-(((x - 0.3) / 0.05) ** 2));
  return [x, Y + Math.cos(a) * r * (1 - 0.13 * wrist), Z + Math.sin(a) * r * (1 + 0.1 * wrist) + bulge * Math.sin(a)];
}

function arms(s: Sculpt) {
  const xs = s.fine ? [0.105, 0.15, 0.19, 0.24, 0.32, 0.385, 0.42, 0.455, 0.51, 0.585, 0.66] : [0.14, 0.3, 0.42, 0.53, 0.65];
  s.use(P.arms, S.skin, SKIN.arm).grid(s.n(9, 4), xs.length - 1, (u, v) => {
    const x = xs[Math.round(v * (xs.length - 1))];
    return armRing(x, u * TAU, armR(x));
  }, { wrap: true });

  const sleeve = (part: number, x: number[], off: (x: number) => number, roll: number) => {
    const nv = x.length - 1 + lip(s);
    s.use(part, S.sleeve, SKIN.arm).grid(s.n(10, 5), nv, (u, v) => {
      const a = u * TAU, j = Math.round(v * nv);
      const inner = Math.max(0, j - x.length + 1);
      const X = x[Math.min(j, x.length - 1)];
      const r = armR(X) + off(X) - [0, roll * 0.45, roll][inner];
      const p = armRing(X, a, r);
      return [p[0] - [0, -0.001, 0.028][inner], p[1], p[2]];
    }, { wrap: true, ao: (_u, v) => lipAo(s, nv)(_u, 1 - v) });
  };
  // Short sleeves hang loose; long ones follow the arm with a cuff.
  sleeve(P.sleeve, s.fine ? [0.1, 0.14, 0.175, 0.215, 0.262, 0.318] : [0.12, 0.2, 0.318], (x) => 0.006 + 0.0155 * ss(0.17, 0.3, x), 0.02);
  sleeve(P.longSleeve, s.fine ? [0.1, 0.14, 0.175, 0.225, 0.3, 0.37, 0.4, 0.425, 0.455, 0.53, 0.6, 0.632] : [0.12, 0.2, 0.38, 0.45, 0.63],
    (x) => 0.0075 + 0.005 * ss(0.17, 0.3, x) + 0.004 * Math.exp(-(((x - 0.6) / 0.03) ** 2)), 0.012);
  hand(s);
}

function hand(s: Sculpt) {
  const k = fx(1.12, 0.98);
  const pt = (x: number, y: number, z: number): V3 => [RIG.shX + 0.475 + x * k, Y - 0.002 + y * k, Z + z * k];
  s.use(P.arms, S.skin, SKIN.arm);
  const near = s.fine;
  // Palm: [x, half thickness, half width, z offset]
  const palm: [number, number, number, number][] = [[-0.012, 0.0235, 0.029, 0], [0.018, 0.0225, 0.034, 0.002], [0.045, 0.0225, 0.0425, 0.003], [0.074, 0.02, 0.0455, 0.001], [0.095, 0.0165, 0.0435, -0.001]];
  const rows = near ? palm : [palm[0], palm[3]];
  s.grid(near ? 9 : 5, rows.length - 1, (u, v) => {
    const [x, h, w, z] = rows[Math.round(v * (rows.length - 1))];
    const a = u * TAU;
    const c = Math.cos(a), n = Math.sin(a);
    return pt(x, Math.sign(c) * Math.abs(c) ** 0.8 * h + (c < 0 ? 0.003 : 0), Math.sign(n) * Math.abs(n) ** 0.85 * w + z);
  }, { wrap: true, caps: 2 });
  const finger = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, r: number, thumb: boolean) => {
    const seg = near ? [0, 0.42, 0.8, 1] : [0, 1];
    const n = Math.hypot(dx, dy, dz);
    const path = seg.map((t) => pt(x + (dx / n) * len * t, y + (dy / n) * len * t - (thumb ? 0 : 0.011 * t * t), z + (dz / n) * len * t));
    const rad = near ? [r, r * 1.02, r * 0.93, r * 0.52] : [r, r * 0.7];
    // Fingers curl around the knuckles; the thumb stays put.
    s.tube(path, rad.map((v) => v * k), near ? 5 : 4, {
      caps: 2, up: [0, 1, 0], uv: (u, v) => [u, 2 + v],
      skin: (px) => ({ limb: px > 0 ? 1 : 2, own: 1, spine: 1, w: [1, 1, 1, thumb ? 0 : ss(0, 1.05, (Math.abs(px) - RIG.shX - 0.475 - 0.078 * k) / (0.075 * k))] }),
    });
  };
  if (near) {
    finger(0.082, 0.001, 0.0325, 1, 0, 0.1, 0.082, 0.0118, false);
    finger(0.085, 0.002, 0.0115, 1, 0, 0.02, 0.09, 0.0122, false);
    finger(0.084, 0.001, -0.0095, 1, 0, -0.06, 0.084, 0.0118, false);
    finger(0.078, 0, -0.0295, 1, 0, -0.16, 0.069, 0.0104, false);
    finger(0.026, -0.003, 0.024, 0.66, -0.12, 0.62, 0.074, 0.0145, true);
  } else {
    s.grid(5, 1, (u, v) => {
      const a = u * TAU;
      return pt(lerp(0.07, 0.168, v), Math.cos(a) * lerp(0.018, 0.009, v) - 0.008 * v, Math.sin(a) * lerp(0.044, 0.03, v));
    }, { wrap: true, caps: 2, skin: (px) => ({ limb: px > 0 ? 1 : 2, own: 1, spine: 1, w: [1, 1, 1, ss(0, 1.05, (Math.abs(px) - RIG.shX - 0.553) / 0.075)] }) });
  }
}

// ---------------------------------------------------------------- legs

const legX = (y: number) => lerp(0.094, 0.086, ss(0.1, 0.8, y));
const legR = (y: number) =>
  key(y, [[0.06, 0.033], [0.1, 0.0325], [0.15, 0.0345], [0.22, 0.0425], [0.3, 0.0515], [0.355, 0.0525], [0.41, 0.0495], [0.46, 0.0515], [0.5, 0.053], [0.57, 0.0615], [0.67, 0.072], [0.77, 0.079], [0.85, 0.082]]) *
    (1 - fx(0, 0.07) * (1 - ss(0.4, 0.65, y))) + fx(0, 0.004) * ss(0.55, 0.7, y) + ft(0.006 + 0.012 * ss(0.4, 0.7, y));
const legZ = (y: number) => -0.006 - 0.011 * Math.exp(-(((y - 0.33) / 0.075) ** 2)) + 0.008 * Math.exp(-(((y - 0.46) / 0.05) ** 2)) + 0.004 * ss(0.5, 0.7, y);

function legs(s: Sculpt) {
  const leg = (part: number, ys: number[]) =>
    s.use(part, S.skin, SKIN.leg).grid(s.n(9, 5), ys.length - 1, (u, v) => {
      const y = ys[Math.round(v * (ys.length - 1))], a = u * TAU, r = legR(y);
      return [legX(y) + Math.sin(a) * r, y, legZ(y) + Math.cos(a) * r];
    }, { wrap: true });
  leg(P.legs, s.fine ? [0.06, 0.1, 0.15, 0.22, 0.3, 0.37, 0.42, 0.455, 0.49, 0.55, 0.65, 0.76, 0.84] : [0.06, 0.28, 0.43, 0.5, 0.82]);
  leg(P.ankles, [0.06, 0.11, 0.17]);

  const trousers = (part: number, ys: number[], thigh: number, knee: number, hem: number, hemY: number) => {
    const cloth: Sdf = (x, y, z) => {
      let d = Math.max(torso(x, y, z) - 0.009, y - 0.97);
      const f = ft(0.013);
      d = smin(d, cap(x, y, z, 0.087, 0.83, -0.005, 0.092, 0.46, 0.002, thigh + fx(0, 0.003) + f, knee + f * 0.6), 0.05);
      return hemY < 0.4 ? smin(d, cap(x, y, z, 0.092, 0.46, 0.002, 0.094, 0.09, -0.006, knee + f * 0.6, hem), 0.02) : d;
    };
    const L = lip(s), nv = ys.length - 1 + L;
    s.use(part, S.lower, SKIN.pants).grid(s.n(11, 6), nv, (u, v) => {
      const a = u * TAU, j = Math.round(v * nv);
      const inner = Math.max(0, L - j);
      const y = ys[Math.max(0, j - L)];
      const cx = lerp(legX(y), 0.075, ss(0.8, 0.94, y)), cz = -0.006;
      const dx = Math.sin(a), dz = Math.cos(a);
      let r = cast(cloth, cx, y, cz, dx, 0, dz, 0.3);
      // Folds stack up above the shoe and behind the knee.
      if (hemY < 0.4) r += 0.0035 * Math.sin(y * 95 + a) * (1 - ss(0.12, 0.3, y)) + 0.003 * Math.sin(y * 80) * Math.exp(-(((y - 0.46) / 0.05) ** 2)) * (dz < 0 ? 1 : 0.2);
      if (dx < 0) r = Math.min(r, (cx + 0.0015) / -dx);
      r -= [0, 0.008, 0.02][inner];
      return [cx + dx * r, y + [0, 0.001, 0.035][inner], cz + dz * r];
    }, { wrap: true, uv: (u, v) => [u, ys[clamp(Math.round(v * nv) - L, 0, ys.length - 1)]], ao: lipAo(s, nv) });
  };
  trousers(P.pants, s.fine ? [0.085, 0.13, 0.2, 0.3, 0.4, 0.45, 0.5, 0.6, 0.7, 0.775, 0.83, 0.89, 0.955] : [0.085, 0.42, 0.5, 0.74, 0.85, 0.95],
    0.0845, fx(0.0665, 0.061), fx(0.0605, 0.047), 0.085);
  trousers(P.shorts, s.fine ? [0.5, 0.56, 0.64, 0.72, 0.775, 0.83, 0.89, 0.955] : [0.5, 0.74, 0.85, 0.95], 0.088, 0.085, 0, 0.5);
}

/** Skirt worn over the tucked-in shirt. */
export const skirtR = (y: number, a: number) => {
  const flare = ss(0.93, 0.52, y);
  const c = Math.cos(a), n = Math.sin(a);
  const wide = 1 / Math.hypot(n / lerp(0.12, fx(0.21, 0.222), flare), c / lerp(0.1, 0.188, flare));
  const over = shirtR(Math.max(y, 0.8), a) + lerp(0.004, 0.009, ss(0.97, 0.9, y));
  return Math.max(over, wide + ft(0.02)) + flare * 0.012 * Math.sin(7 * a + 0.6);
};

function skirt(s: Sculpt) {
  const ys = s.fine ? [0.525, 0.6, 0.69, 0.78, 0.86, 0.925, 0.965, 0.995] : [0.525, 0.76, 0.93, 0.995];
  const L = lip(s), nv = ys.length - 1 + L;
  s.use(P.skirt, S.skirt, SKIN.skirt).grid(s.n(21, 10), nv, (u, v) => {
    const a = u * TAU, j = Math.round(v * nv);
    const inner = Math.max(0, L - j);
    const y = ys[Math.max(0, j - L)];
    const r = skirtR(y, a) - [0, 0.006, 0.02][inner];
    return [Math.sin(a) * r, y + [0, 0.001, 0.05][inner], AX + Math.cos(a) * r];
  }, { wrap: true, uv: (u, v) => [u, ys[clamp(Math.round(v * nv) - L, 0, ys.length - 1)]], ao: lipAo(s, nv) });

  s.use(P.apron, S.cloth, (x, y) => (y > 0.97 ? SKIN.torso(x, y) : SKIN.skirt(x, y)));
  const rows = s.fine ? [0.57, 0.7, 0.82, 0.92, 1.0, 1.09, 1.17, 1.235] : [0.57, 0.82, 1.0, 1.235];
  s.grid(s.n(10, 4), rows.length - 1, (u, v) => {
    const y = rows[Math.round(v * (rows.length - 1))];
    const half = key(y, [[0.55, 0.92], [0.98, 1.12], [1.05, 0.95], [1.12, 0.72], [1.24, 0.6]]);
    const a = (u - 0.5) * 2 * half;
    const r = Math.max(y < 1 ? skirtR(y, a) * lerp(0.97, 1, ss(0.6, 0.95, y)) : 0, shirtR(Math.max(y, 0.8), a)) + 0.007;
    return [Math.sin(a) * r, y, AX + Math.cos(a) * r];
  }, { two: true });
  if (s.fine) s.use(P.apron, S.cloth, SKIN.torso).grid(s.n(16, 8), 1, (u, v) => {
    const a = u * TAU, y = 0.988 + v * 0.028, r = Math.max(skirtR(y, a), shirtR(y, a)) + 0.0085;
    return [Math.sin(a) * r, y, AX + Math.cos(a) * r];
  }, { wrap: true });
  if (s.fine) s.mirror(() => s.tube([[0.085, 1.225, 0.105], [0.082, 1.3, 0.085], [0.074, 1.36, 0.03], [0.05, 1.392, -0.045]].map(([x, y]) => {
    const a = key(y, [[1.2, 0.6], [1.3, 0.75], [1.36, 1.25], [1.392, 2.4]]);
    const r = shirtR(y, a) + 0.007;
    return [Math.sin(a) * r, y, AX + Math.cos(a) * r] as V3;
  }), [0.006, 0.006, 0.006, 0.006], 4));
}

// ---------------------------------------------------------------- feet

/** Sole outline of the left foot, clockwise from the heel; -x is the inner side. */
const OUTLINE: [number, number][] = [[0, -0.078], [0.03, -0.062], [0.036, -0.01], [0.044, 0.065], [0.04, 0.125], [0.014, 0.168], [-0.024, 0.167], [-0.037, 0.12], [-0.031, 0.04], [-0.029, -0.058]];

function feet(s: Sculpt) {
  const pts = s.fine ? OUTLINE : OUTLINE.filter((_, i) => i % 2 === 0);
  const nu = pts.length;
  const at = (u: number) => pts[Math.round(u * nu) % nu];
  const k = fx(1.04, 0.92);
  const cx = 0.094;
  const sole = (part: number, slot: number, h: number, grow: number) =>
    s.use(part, slot, SKIN.foot).grid(nu, 2, (u, v) => {
      const [x, z] = at(u), j = Math.round(v * 2);
      const g = [grow * 0.97, grow, grow * 0.84][j] * k;
      return [cx + x * g, [0, h - 0.004, h][j], z * g + (z > 0.1 ? 0.003 : 0)];
    }, { wrap: true, caps: s.fine ? 3 : 0 });
  const upper = (part: number, slot: number, base: number, top: number, ankle: number, grow: number, toe: number) =>
    s.use(part, slot, SKIN.foot).grid(nu, s.fine ? 4 : 2, (u, v) => {
      const [x, z] = at(u);
      const t = Math.min(1, v * (s.fine ? 4 / 3 : 1)), inside = s.fine && v > 0.99 ? 1 : 0;
      const a = Math.atan2(x, z + 0.012);
      const front = ss(0.0, 0.16, z);
      const e = t * t * (3 - 2 * t);
      const r = ankle * (inside ? 0.8 : 1);
      return [
        cx + lerp(x * grow * k, Math.sin(a) * r, e) * (1 + 0.1 * Math.sin(Math.PI * t) * front),
        lerp(base, top, t) + toe * Math.sin(Math.PI * Math.min(1, t * 1.15)) * front - inside * 0.006,
        lerp(z * grow * k, -0.012 + Math.cos(a) * r * 1.12, e),
      ];
    }, { wrap: true, ao: (_u, v) => (v > 0.99 ? 0.4 : 1) });
  upper(P.feet, S.skin, 0.016, 0.105, 0.033, 0.88, 0.0);
  sole(P.flipflop, S.sole, 0.018, 1);
  if (s.fine) {
    s.use(P.flipflop, S.shoe, SKIN.foot);
    for (const side of [1, -1]) s.tube([[cx - 0.008, 0.026, 0.128 * k], [cx - 0.004 + side * 0.012, 0.055, 0.1 * k], [cx + side * 0.028, 0.055, 0.062 * k], [cx + side * 0.036 * k, 0.018, 0.022]], [0.005, 0.006, 0.0065, 0.0055], 3);
  }
  sole(P.shoe, S.sole, 0.026, 1.06);
  upper(P.shoe, S.shoe, 0.022, 0.108, 0.043, 1.0, 0.026);
  s.use(P.boot, S.shoe, SKIN.leg).grid(s.n(9, 5), 5, (u, v) => {
    const a = u * TAU, j = Math.round(v * 5);
    const y = [0.085, 0.15, 0.24, 0.345, 0.35, 0.31][j];
    const r = [0.047, 0.052, 0.063, 0.071, 0.064, 0.058][j] + ft(0.006);
    return [legX(y) + Math.sin(a) * r, y, legZ(y) + Math.cos(a) * r];
  }, { wrap: true, ao: (_u, v) => (v > 0.9 ? 0.4 : 1) });
}

export function body(s: Sculpt) {
  shirt(s);
  neck(s);
  s.mirror(() => {
    arms(s);
    legs(s);
    feet(s);
  });
  skirt(s);
}
