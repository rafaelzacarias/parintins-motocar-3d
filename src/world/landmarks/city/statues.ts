/** Sculptures: the Christ, the two oxen, the dolphin of the gas depot, station mascots and a sleeping dog. */
import * as THREE from 'three';
import type { Team } from '../../../core/contracts';
import { clamp, lerp, smoothstep } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import type { MatName } from '../../../gfx/materials';
import { Clay, ellipsoid } from './clay';
import { canister, PAL } from './props';
import { type B, heartPts, loft, mix, pipe, prism, type Section, shade, starPts, turn } from './shapes';

const M = new THREE.Matrix4();
const at = (x: number, y: number, z: number, k = 1, rotY = 0) => M.makeRotationY(rotY).scale(new THREE.Vector3(k, k, k)).setPosition(x, y, z);

/** Piecewise-linear lookup in [key, value] rows. */
const table = (rows: [number, number][], t: number) => {
  for (let i = 1; i < rows.length; i++) if (t <= rows[i][0]) return lerp(rows[i - 1][1], rows[i][1], smoothstep(rows[i - 1][0], rows[i][0], t));
  return rows[rows.length - 1][1];
};

/** The same lookup baked to a dense array over [0, end], for fields sampled a hundred thousand times. */
const baked = (rows: [number, number][], end: number) => {
  const n = 96, v = Float32Array.from({ length: n + 2 }, (_, i) => table(rows, (Math.min(i, n) / n) * end));
  return (t: number) => {
    const u = t <= 0 ? 0 : t >= end ? n : (t / end) * n, i = u | 0;
    return v[i] + (v[i + 1] - v[i]) * (u - i);
  };
};

/** Christ with open arms, 11.7 m tall, facing +z, feet on the origin. */
export function christ(b: B, m: MatName, x: number, y: number, z: number) {
  const stone = 0xf3efe4, robe = 0xeeeae0, mantle = 0xe6e0d2;
  const rx = baked([[0, 1.72], [0.8, 1.5], [3, 1.28], [5.4, 1.12], [6.8, 1.14], [8.2, 1.38], [9.0, 1.42], [9.7, 0.62]], 9.7);
  const rz = baked([[0, 1.42], [0.8, 1.22], [3, 1.05], [5.4, 0.88], [6.8, 0.84], [8.2, 0.9], [9.0, 0.76], [9.7, 0.5]], 9.7);
  const body = new Clay().blend(0.12).paint(robe);
  body.shape((px, py, pz) => {
    const a = rx(py), c = rz(py);
    const q = Math.sqrt((px / a) ** 2 + (pz / c) ** 2);
    // Folds are only worth computing close to the cloth.
    if (q > 1.6 || py < -0.4 || py > 10.2) return Math.max((q - 1) * Math.min(a, c) * 0.92, -py, py - 9.72);
    const th = Math.atan2(pz / c, px / a);
    const depth = 0.05 + 0.075 * smoothstep(7.5, 1, py);
    // Long vertical folds, sharper in the valleys, drifting sideways with height.
    const w = Math.sin(th * 7.5 + Math.sin(py * 0.55) * 0.9);
    const fold = depth * (Math.abs(w) - 0.55) * (1 - smoothstep(8.2, 9.2, py));
    return Math.max((q - 1) * Math.min(a, c) * 0.92 - fold, -py, py - 9.72);
  }, [-1.9, 0, -1.6], [1.9, 9.75, 1.6]);
  // Wide hanging sleeves along both arms.
  const arm = (ax: number) => ({ y: 9.02 + 0.07 * ax * 0.6, z: 0.05 + 0.09 * ax });
  body.mirror().blend(0.35).shape((px, py, pz) => {
    const t = clamp((px - 0.7) / 3.9);
    const a = arm(px), ry = lerp(0.6, 0.98, t), rzz = lerp(0.52, 0.4, t);
    const drop = lerp(0.05, 0.6, t * t);
    const fold = 0.055 * (Math.abs(Math.sin(px * 3.1 + py * 0.9)) - 0.5) * smoothstep(0, 0.35, t);
    const q = Math.sqrt(((py - a.y + drop) / ry) ** 2 + ((pz - a.z) / rzz) ** 2);
    return Math.max((q - 1) * rzz * 0.85 - fold, 0.4 - px, px - 4.55);
  }, [0.4, 7.2, -0.6], [4.6, 10, 1.2]);
  body.blend(0.1).carve().ball(4.75, 8.95, 0.48, 0.45, 0.72, 0.26).carve(false);
  // Mantle across the chest and over the left forearm.
  body.mirror(false).blend(0.16).paint(mantle);
  for (const d of [0, 0.3, 0.62]) body.chain([[1.15, 9.15 - d * 0.5, 0.35, 0.2], [0.55, 8.2 - d, 0.86, 0.2], [-0.35, 7.0 - d * 1.2, 0.95, 0.19], [-1.05, 6.1 - d * 1.3, 0.55, 0.17]]);
  body.blend(0.2).limb([0, 9.4, 0.02], [0, 10.35, 0.12], 0.42, 0.36);
  // Bare feet under the hem.
  body.mirror().blend(0.08).paint(stone).ball(0.42, 0.14, 1.45, 0.26, 0.2, 0.52);
  b.add(m, body.mesh(0.2, { ao: 0.62 }), at(x, y, z));

  const head = new Clay().paint(stone).blend(0.1).ball(0, 10.72, 0.14, 0.47, 0.68, 0.54).limb([0, 9.7, 0.02], [0, 10.4, 0.1], 0.38, 0.34);
  head.blend(0.05).limb([0, 10.93, 0.62], [0, 10.67, 0.75], 0.055, 0.085).ball(0, 10.45, 0.62, 0.17, 0.05, 0.08);
  head.mirror().ball(0.2, 10.98, 0.56, 0.17, 0.05, 0.1).carve().ball(0.19, 10.84, 0.68, 0.13, 0.075, 0.1).carve(false).ball(0.19, 10.83, 0.55, 0.11, 0.055, 0.07);
  head.paint(0xe9e3d6).blend(0.12).ball(0.2, 10.32, 0.34, 0.24, 0.34, 0.27).mirror(false).ball(0, 10.16, 0.42, 0.2, 0.32, 0.23);
  // Hair falling on the shoulders, with wavy strands.
  head.blend(0.06).shape((px, py, pz) => {
    const e = ellipsoid(0, 10.93, -0.12, 0.66, 0.76, 0.66)(px, py, pz);
    const wave = 0.03 * Math.sin(Math.atan2(px, pz) * 13 + py * 2);
    const face = ellipsoid(0, 10.68, 0.72, 0.42, 0.66, 0.6)(px, py, pz);
    return Math.max(e - wave, -face);
  }, [-0.72, 10.1, -0.85], [0.72, 11.75, 0.6]);
  head.mirror().blend(0.1).chain([[0.5, 10.9, 0.1, 0.2], [0.6, 10.2, 0.08, 0.22], [0.66, 9.55, 0.14, 0.2], [0.58, 9.05, 0.3, 0.12]]).chain([[0.3, 10.7, -0.45, 0.32], [0.34, 9.6, -0.42, 0.34], [0.26, 8.7, -0.55, 0.2]]);
  b.add(m, head.mesh(0.1, { ao: 0.6 }), at(x, y, z));

  const hand = new Clay().paint(stone).blend(0.06).limb([4.2, 9.2, 0.43], [4.95, 9.3, 0.5], 0.2, 0.15).ball(5.18, 9.33, 0.53, 0.3, 0.21, 0.09);
  for (let i = 0; i < 4; i++) hand.limb([5.35, 9.47 - i * 0.095, 0.54], [5.78 - Math.abs(i - 1.3) * 0.06, 9.52 - i * 0.12, 0.62], 0.056, 0.042);
  hand.limb([5.08, 9.46, 0.58], [5.3, 9.68, 0.72], 0.062, 0.048);
  const g = hand.mesh(0.07, { ao: 0.5 });
  b.add(m, g, at(x, y, z));
  b.add(m, g, at(x, y, z).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)));
}

/** One casting serves both oxen: Garantido in the main colours, Caprichoso in the alternative set. */
export function oxCast(): THREE.BufferGeometry {
  const c = new Clay().blend(0.17);
  const hide = () => c.paint(0xf6f2e8, 0x15161c), under = () => c.paint(0xe4dac6, 0x20222c), hoof = () => c.paint(0x3a2c22, 0x0b0b0e);
  hide().ball(0, 1.04, -0.12, 0.38, 0.4, 0.84).ball(0, 1.08, 0.5, 0.41, 0.48, 0.43).ball(0, 1.13, -0.74, 0.38, 0.41, 0.43);
  c.blend(0.1).ball(0, 1.57, 0.4, 0.17, 0.22, 0.27, [-0.25, 0, 0]);
  c.blend(0.13).limb([0, 1.26, 0.62], [0, 1.68, 1.1], 0.32, 0.2);
  under().blend(0.07).ball(0, 1.05, 0.95, 0.05, 0.4, 0.27, [0.55, 0, 0]);
  hide().blend(0.09).ball(0, 1.8, 1.24, 0.18, 0.175, 0.21).limb([0, 1.75, 1.34], [0, 1.52, 1.64], 0.145, 0.105);
  c.blend(0.04).paint(0xd99a8c, 0x2b2d38).ball(0, 1.5, 1.69, 0.12, 0.088, 0.075);
  // Proud front leg raised, the other three planted.
  hide().blend(0.1).limb([0.2, 0.95, 0.5], [0.21, 0.66, 0.84], 0.18, 0.1).blend(0.06).limb([0.21, 0.66, 0.84], [0.21, 0.34, 0.7], 0.09, 0.062);
  c.blend(0.1).limb([-0.2, 0.95, 0.48], [-0.22, 0.54, 0.54], 0.18, 0.095).blend(0.06).limb([-0.22, 0.54, 0.54], [-0.22, 0.12, 0.52], 0.085, 0.065);
  c.mirror().blend(0.1).limb([0.2, 1.02, -0.76], [0.23, 0.64, -0.7], 0.23, 0.13).blend(0.07).limb([0.23, 0.64, -0.7], [0.23, 0.46, -0.98], 0.115, 0.082).limb([0.23, 0.46, -0.98], [0.23, 0.12, -0.9], 0.078, 0.064);
  c.blend(0.05).ball(0.3, 1.77, 1.13, 0.16, 0.05, 0.085, [0.3, -0.2, -0.3]).ball(0.1, 1.88, 1.35, 0.055, 0.035, 0.07);
  hoof().blend(0.025).ball(0.23, 0.055, -0.87, 0.085, 0.085, 0.11).mirror(false).ball(-0.22, 0.055, 0.55, 0.085, 0.085, 0.11).ball(0.21, 0.27, 0.71, 0.075, 0.085, 0.09, [-0.5, 0, 0]);
  hide().blend(0.05).chain([[0, 1.42, -1.12, 0.06], [0.05, 1.2, -1.27, 0.04], [0.08, 0.8, -1.3, 0.032]]).paint(0xb98a5a, 0x0b0b0e).ball(0.08, 0.64, -1.3, 0.07, 0.17, 0.07);
  // Festival blanket: a shell over the back.
  const t1 = ellipsoid(0, 1.04, -0.12, 0.38, 0.4, 0.84), t2 = ellipsoid(0, 1.13, -0.74, 0.38, 0.41, 0.43), t3 = ellipsoid(0, 1.08, 0.5, 0.41, 0.48, 0.43);
  const torso = (px: number, py: number, pz: number) => Math.min(t1(px, py, pz), t2(px, py, pz), t3(px, py, pz));
  const hem = (pz: number) => 0.86 + 0.035 * Math.abs(Math.sin(pz * 11));
  c.paint(PAL.red, PAL.blue).blend(0.02).shape((px, py, pz) => Math.max(torso(px, py, pz) - 0.045, hem(pz) - py, Math.abs(pz + 0.22) - 0.46), [-0.5, 0.84, -0.7], [0.5, 1.62, 0.26]);
  const gold = new THREE.Color(PAL.gold), white = new THREE.Color(0xffffff);
  return c.mesh(0.056, {
    ao: 0.5,
    tint: (px, py, pz, col, alt) => {
      if (Math.abs(pz + 0.22) > 0.475 || py < hem(pz) - 0.01 || torso(px, py, pz) < 0.02) return;
      const edge = Math.min(0.46 - Math.abs(pz + 0.22), py - hem(pz));
      const trim = edge < 0.05 ? gold : edge > 0.085 && edge < 0.11 ? white : null;
      if (trim) {
        col.copy(trim);
        alt.copy(trim);
      }
    },
  });
}

/** Monumental festival ox facing +z. Real proportions times `k`. */
export function ox(b: B, d: B, cast: THREE.BufferGeometry, team: Team, x: number, y: number, z: number, k: number, rotY: number) {
  const red = team === 'garantido', main = red ? PAL.red : PAL.blue;
  const g = cast.clone();
  if (!red) g.setAttribute('color', g.getAttribute('colorAlt'));
  b.add('metalPaint', g, at(x, y, z, k, rotY));

  // Ornaments share the statue's frame at full scale.
  d.push(x, y, z, rotY);
  const P = (px: number, py: number, pz: number): V3 => [px * k, py * k, pz * k];
  for (const s of [1, -1]) {
    pipe(d, 'metalPaint', [P(s * 0.1, 1.91, 1.18), P(s * 0.24, 1.98, 1.15), P(s * 0.4, 2.05, 1.15), P(s * 0.5, 2.2, 1.2), P(s * 0.5, 2.38, 1.28), P(s * 0.43, 2.52, 1.34)], (t) => k * lerp(0.062, 0.01, t ** 1.3), 8, { tint: (t) => mix(0xf0dcae, red ? 0x8a5a2c : 0xffc21c, clamp(t * 1.5 - 0.6)), caps: true });
    d.sphere('metalPaint', s * 0.135 * k, 1.8 * k, 1.385 * k, 0.036 * k, 0.036 * k, 0.03 * k, 10, { color: 0xfaf6ea });
    d.sphere('metalPaint', s * 0.147 * k, 1.8 * k, 1.402 * k, 0.024 * k, 0.026 * k, 0.02 * k, 8, { color: 0x120a08 });
    d.sphere('metalPaint', s * 0.05 * k, 1.52 * k, 1.755 * k, 0.022 * k, 0.016 * k, 0.014 * k, 6, { color: 0x170c0a });
    for (let i = 0; i < 3; i++) d.tube('metalPaint', P(s * 0.3, 1.68, 1.12), P(s * (0.31 + i * 0.03), 1.38 - i * 0.04, 1.06 + i * 0.05), 0.016 * k, 4, { color: [main, PAL.gold, 0xffffff][i] });
  }
  const outline = red ? heartPts(26) : starPts(0.44);
  prism(d, 'metalPaint', 0, 1.79 * k, 1.475 * k, outline, 0.05 * k, { rotX: -0.72, scale: (red ? 0.115 : 0.145) * k, bevel: 0.012 * k, color: main });
  prism(d, 'metalPaint', 0, 1.786 * k, 1.47 * k, outline, 0.04 * k, { rotX: -0.72, scale: (red ? 0.137 : 0.175) * k, color: PAL.gold });
  // Flower collar.
  const n = 26, up = new THREE.Vector3(0, 0.72, -0.62).normalize();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 0.33;
    const px = Math.cos(a) * r, q = Math.sin(a) * r * 1.12;
    d.sphere('metalPaint', px * k, (1.4 + up.y * q) * k, (0.84 + up.z * q) * k, 0.055 * k, 0.055 * k, 0.05 * k, 6, { color: [main, PAL.gold, 0xffffff, red ? 0xff8fb8 : 0x7fd0ff][i % 4] });
  }
  d.pop();
}

/** Pink river dolphin in a white hat, hugging a gas canister. About 3.2 m tall at k = 1. */
export function boto(b: B, props: B, m: MatName, x: number, y: number, z: number, k: number, rotY = 0) {
  const skin = 0xff86b2, belly = 0xffd6e4;
  const c = new Clay().blend(0.2).paint(skin);
  c.chain([[0, 0.3, -1.25, 0.13], [0, 0.32, -0.7, 0.3], [0, 0.75, -0.25, 0.5], [0, 1.5, -0.08, 0.57], [0, 2.15, 0.02, 0.48]]);
  c.ball(0, 2.62, 0.18, 0.44, 0.42, 0.46).blend(0.12).ball(0, 2.78, 0.38, 0.3, 0.24, 0.28);
  c.blend(0.1).limb([0, 2.52, 0.5], [0, 2.5, 1.28], 0.17, 0.085).paint(belly).limb([0, 2.42, 0.45], [0, 2.4, 1.2], 0.14, 0.07);
  c.blend(0.16).ball(0, 1.45, 0.3, 0.38, 0.75, 0.28);
  c.paint(0xf26f9f).blend(0.08).ball(0, 1.5, -0.66, 0.05, 0.42, 0.2);
  c.mirror().ball(0.42, 0.28, -1.5, 0.44, 0.07, 0.24, [0, 0.45, 0]);
  c.blend(0.1).chain([[0.46, 1.78, 0.1, 0.17], [0.66, 1.5, 0.45, 0.14], [0.55, 1.3, 0.95, 0.11], [0.2, 1.24, 1.28, 0.1]]);
  c.paint(0xff5f98).blend(0.06).ball(0.34, 2.5, 0.44, 0.1, 0.07, 0.08);
  b.add(m, c.mesh(0.085, { ao: 0.45 }), at(x, y, z, k, rotY));
  b.push(x, y, z, rotY);
  for (const s of [1, -1]) {
    b.sphere(m, s * 0.33 * k, 2.72 * k, 0.5 * k, 0.085 * k, 0.1 * k, 0.07 * k, 10, { color: 0xffffff });
    b.sphere(m, s * 0.35 * k, 2.72 * k, 0.55 * k, 0.05 * k, 0.062 * k, 0.04 * k, 8, { color: 0x15131a });
  }
  // White straw hat: legend says it hides his blowhole when he turns into a man.
  b.push(0, 3.0 * k, 0.1 * k, 0, -0.14);
  turn(b, m, 0, 0, 0, [[0, -0.02], [0.72, 0.0], [0.74, 0.03], [0.42, 0.06], [0.38, 0.36], [0.3, 0.42], [0, 0.38]].map(([r, h]) => [r * k, h * k] as [number, number]), 18, { color: 0xfff8e6 });
  turn(b, m, 0, 0.06 * k, 0, [[0.425 * k, 0], [0.412 * k, 0.1 * k]], 18, { color: PAL.red });
  b.pop();
  b.pop();
  props.push(x, y, z, rotY);
  canister(props, 0, 0.42 * k, 0.86 * k, 0xff7a1a, { scale: 2.55 * k, seg: 16 });
  props.pop();
}

export interface FishLook {
  /** Rows of [t along the body 0 tail..1 nose, half height above, half height below, half width], in body lengths. */
  shape: [number, number, number, number][];
  paint(t: number, v: number): number;
  fin: number;
  eye: number;
}

export const FISH: Record<'tucunare' | 'jaraqui' | 'pirarucu', FishLook> = {
  tucunare: {
    shape: [[0, 0.045, 0.045, 0.02], [0.1, 0.055, 0.055, 0.035], [0.3, 0.12, 0.12, 0.07], [0.5, 0.165, 0.15, 0.095], [0.68, 0.19, 0.15, 0.1], [0.82, 0.16, 0.13, 0.09], [0.93, 0.085, 0.1, 0.065], [1, 0.02, 0.06, 0.035]],
    paint: (t, v) => {
      if (Math.hypot((t - 0.05) * 3, v * 1.2) < 0.13) return 0x101010;
      for (const q of [0.3, 0.47, 0.64]) if (Math.abs(t - q) < 0.028 && v > -0.35) return 0x1c2a18;
      return v < -0.35 ? 0xff9a2e : mix(0xe8c62f, 0x5d8a2c, clamp(v * 0.9 + 0.35));
    },
    fin: 0xf0641e, eye: 0xe02a1c,
  },
  jaraqui: {
    shape: [[0, 0.04, 0.04, 0.018], [0.12, 0.06, 0.06, 0.035], [0.32, 0.14, 0.13, 0.065], [0.55, 0.19, 0.16, 0.08], [0.75, 0.165, 0.14, 0.08], [0.9, 0.1, 0.085, 0.06], [1, 0.035, 0.035, 0.03]],
    paint: (t, v) => mix(0xdfe7ea, 0x6d8690, clamp(v * 0.8 + 0.3 + (Math.sin(t * 90) > 0.4 ? 0.12 : 0))),
    fin: 0xd7341e, eye: 0xffd23c,
  },
  pirarucu: {
    shape: [[0, 0.05, 0.05, 0.02], [0.08, 0.07, 0.07, 0.04], [0.3, 0.085, 0.085, 0.065], [0.6, 0.1, 0.1, 0.085], [0.8, 0.095, 0.09, 0.08], [0.92, 0.065, 0.07, 0.065], [1, 0.02, 0.045, 0.04]],
    paint: (t, v) => {
      const scale = Math.sin(t * 120) * Math.sin(v * 16 + (Math.floor(t * 38) % 2) * 1.6) > 0.25;
      const base = mix(0xc0392b, 0x5f7f78, clamp((t - 0.22) * 2.1));
      return scale && t < 0.78 ? mix(base, 0xf0d9a8, 0.4) : v < -0.45 ? mix(base, 0xe9dcc0, 0.55) : base;
    },
    fin: 0xa62b20, eye: 0xffd23c,
  },
};

/** Fibreglass fish of length L whose nose points to +z, centred on its own middle. */
export function bigFish(b: B, look: FishLook, L: number, m: MatName = 'metalPaint') {
  const secs: Section[] = [];
  const n = 26;
  const row = (t: number, c: 1 | 2 | 3) => table(look.shape.map((r) => [r[0], r[c]]), t);
  for (let i = 0; i <= n; i++) {
    const t = i / n, up = row(t, 1) * L, dn = row(t, 2) * L;
    secs.push({ z: (t - 0.5) * L, y: (up - dn) / 2, ry: (up + dn) / 2, rx: row(t, 3) * L });
  }
  loft(b, m, secs, 16, { caps: true, tint: (_, y, z) => {
    const t = z / L + 0.5, up = row(t, 1) * L, dn = row(t, 2) * L;
    return look.paint(t, (y - (up - dn) / 2) / ((up + dn) / 2));
  } });
  const fin = (pts: [number, number][], x = 0, rotY = 0, rotZ = 0) => {
    // Outline is authored in (z, y) body lengths, then turned to face sideways.
    b.push(x, 0, 0, rotY, 0, rotZ);
    prism(b, m, 0, 0, 0, pts.map(([z, y]) => [-z * L, y * L]), 0.018 * L, { rotY: Math.PI / 2, color: look.fin, side: shade(look.fin, 0.7) });
    const root = pts[0], end = pts[pts.length - 1];
    for (let i = 1; i < pts.length - 1; i++) {
      const f = i / (pts.length - 1);
      const r: V3 = [0.01 * L, (root[1] + (end[1] - root[1]) * f) * L, (root[0] + (end[0] - root[0]) * f) * L];
      for (const s of [1, -1]) b.tube(m, [s * r[0], r[1], r[2]], [s * 0.009 * L, pts[i][1] * 0.94 * L, pts[i][0] * L], 0.004 * L, 3, { color: shade(look.fin, 0.6) });
    }
    b.pop();
  };
  fin([[-0.47, 0.035], [-0.6, 0.15], [-0.66, 0.13], [-0.6, 0.0], [-0.66, -0.13], [-0.6, -0.15], [-0.47, -0.035]]);
  const h = row(0.6, 1), h2 = row(0.3, 1);
  fin([[0.16, h * 0.9], [0.1, h + 0.1], [0.0, h + 0.115], [-0.1, h2 + 0.07], [-0.2, h2 + 0.09], [-0.28, h2 * 0.7]]);
  fin([[-0.1, -row(0.4, 2) * 0.85], [-0.16, -row(0.35, 2) - 0.07], [-0.24, -row(0.28, 2) - 0.05], [-0.27, -row(0.22, 2) * 0.7]]);
  for (const s of [1, -1]) {
    const w = row(0.66, 3);
    fin([[0.18, -0.02], [0.1, -0.055], [0.02, -0.075], [0.04, -0.01], [0.16, 0.02]], s * w * L * 0.95, s * -0.5, s * 0.5);
    const ez = 0.36, ey = row(0.86, 1) * 0.35, ex = row(0.86, 3);
    b.sphere(m, s * ex * 0.86 * L, ey * L, ez * L, 0.022 * L, 0.03 * L, 0.03 * L, 10, { color: look.eye });
    b.sphere(m, s * (ex * 0.86 + 0.012) * L, ey * L, ez * L, 0.014 * L, 0.017 * L, 0.017 * L, 8, { color: 0x0c0c0c });
    pipe(b, m, Array.from({ length: 7 }, (_, i) => {
      const f = i / 6, t = 0.765 - 0.045 * Math.sin(f * Math.PI), v = 0.75 - 1.5 * f;
      return [s * row(t, 3) * L * Math.sqrt(1 - v * v) * 1.02, (v * (row(t, 1) + row(t, 2)) / 2 + (row(t, 1) - row(t, 2)) / 2) * L, (t - 0.5) * L] as V3;
    }), 0.006 * L, 4, { color: 0x2a2a22 });
  }
}

/** Great black river snake: coils up a post, climbs behind the price panel and peers over its top. */
export function boiuna(b: B, x: number, y: number, z: number, half: number, low: number, high: number) {
  const pts: V3[] = [];
  const n = 54, turns = 2.25, r = half + 0.2;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = Math.PI - t * turns * Math.PI * 2;
    pts.push([x + Math.cos(a) * r * (1 + 0.15 * (1 - t)), y + 0.2 + (low - 0.35) * t, z + Math.sin(a) * r * (1 + 0.15 * (1 - t))]);
  }
  for (let i = 1; i <= 14; i++) {
    const t = i / 14;
    pts.push([x + Math.sin(t * Math.PI * 2) * half * 1.1, y + low + (high - low) * t, z - r - 0.05]);
  }
  pts.push([x, y + high + 0.32, z - r * 0.7], [x, y + high + 0.62, z - r * 0.2], [x, y + high + 0.78, z + 0.18], [x, y + high + 0.76, z + 0.5]);
  const skin = (t: number, a: number) => {
    const belly = Math.cos(a) < -0.62;
    const spot = Math.sin(t * 190) > 0.2 && Math.abs(Math.sin(a * 1.5 + 0.6)) > 0.5;
    return belly ? 0x9fb04a : spot ? 0xd8c228 : 0x18301f;
  };
  pipe(b, 'metalPaint', pts, (t) => 0.05 + 0.15 * smoothstep(0, 0.25, t) - 0.05 * smoothstep(0.88, 1, t), 9, { tint: skin });
  const head = new Clay().blend(0.1).paint(0x1c3a24).ball(0, 0, 0, 0.27, 0.17, 0.34).ball(0, -0.02, 0.32, 0.18, 0.11, 0.22).paint(0x9fb04a).ball(0, -0.09, 0.2, 0.2, 0.08, 0.34);
  head.carve().blend(0.03).ball(0, -0.055, 0.5, 0.2, 0.02, 0.26).carve(false).mirror().paint(0x1c3a24).ball(0.14, 0.12, 0.12, 0.08, 0.06, 0.1);
  const hy = y + high + 0.74, hz = z + 0.78;
  b.add('metalPaint', head.mesh(0.05, { ao: 0.4 }), at(x, hy, hz, 1.35));
  for (const s of [1, -1]) {
    b.sphere('lampGlow', x + s * 0.235, hy + 0.17, hz + 0.24, 0.05, 0.06, 0.06, 8, { color: 0xffe14a });
    b.sphere('metalPaint', x + s * 0.262, hy + 0.17, hz + 0.28, 0.026, 0.05, 0.026, 6, { color: 0x0a0a0a });
    pipe(b, 'metalPaint', [[x, hy - 0.08, hz + 0.68], [x, hy - 0.1, hz + 0.88], [x + s * 0.07, hy - 0.06, hz + 1.0]], 0.014, 4, { color: 0xe0203a });
  }
}

/** Caramel mutt asleep in a ring. */
export function sleepingDog(b: B, x: number, y: number, z: number, rotY: number) {
  const fur = 0xc98a45, pale = 0xe8c795;
  const c = new Clay().blend(0.08).paint(fur);
  c.chain([[0.16, 0.11, -0.16, 0.11], [0.24, 0.12, 0.02, 0.12], [0.12, 0.13, 0.19, 0.12], [-0.08, 0.13, 0.22, 0.1]]);
  c.blend(0.05).ball(-0.2, 0.12, 0.13, 0.085, 0.075, 0.085).paint(pale).limb([-0.24, 0.1, 0.07], [-0.24, 0.07, -0.04], 0.045, 0.032);
  c.paint(0x9a6428).ball(-0.13, 0.17, 0.12, 0.03, 0.045, 0.05, [0, 0.4, 0.8]).ball(-0.27, 0.15, 0.15, 0.03, 0.045, 0.045, [0, -0.4, -0.7]);
  c.paint(pale).limb([0.05, 0.05, 0.06], [-0.13, 0.04, -0.06], 0.045, 0.03).limb([0.2, 0.05, -0.22], [0.0, 0.04, -0.17], 0.05, 0.032).paint(fur).blend(0.03).chain([[0.14, 0.06, -0.26, 0.035], [-0.04, 0.05, -0.27, 0.028], [-0.18, 0.05, -0.18, 0.02]]);
  b.add('matte', c.mesh(0.026, { ao: 0.5 }), at(x, y, z, 1.15, rotY));
  b.push(x, y, z, rotY);
  b.sphere('matte', -0.277, 0.085, -0.085, 0.022, 0.018, 0.018, 6, { color: 0x1a1414 });
  b.pop();
}
