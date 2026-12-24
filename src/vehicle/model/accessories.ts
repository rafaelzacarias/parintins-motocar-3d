/**
 * Ornaments of feathers, seeds, straw, basketry and painted wood, for a motocar as dressed up as the real ones at the Festival.
 * Each is a part of its own and keeps out of the others' way, so any mix fits any motocar.
 */
import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import type { AccessoryId, Loadout } from '../contracts';
import { uprightX, W, Y0, ZF, ZR } from './bed';
import { TEAM_PAINT } from './canvas';
import { type Kit, oval, type Part, S, SOFT, type V3, vec } from './kit';
import { B, steerPt } from './rig';

const SIDES = [1, -1] as const;
const GOLD = 0xffb81f, CREAM = 0xfff1d8, BLACK = 0x1c1712;
const STRAW = [0xe8c67c, 0xd3a956, 0xf1d696, 0xbf9142] as const;
const SEEDS = { acai: 0x3b1840, tento: 0xd0201c, jarina: 0xf6ead0, leaf: 0x2f8f4a } as const;

/** Where each colour ends, 0 at the root .. 1 at the tip. */
type Tones = readonly (readonly [end: number, color: number])[];

const shade = (hex: number, f: number) => new THREE.Color(hex).multiplyScalar(f).getHex();

interface Blade {
  len: number;
  /** Half width at 0..1 along the blade. */
  half: (t: number) => number;
  tones: Tones;
  /** Height of the midrib. A feather folds along it; a `solid` blade bulges on both sides. */
  rib: number;
  solid?: boolean;
  /** How far the tip bends away from `face`, relative to the length. */
  bow?: number;
}

const STOPS = [0, 0.2, 0.42, 0.64, 0.8, 0.9, 0.965, 1];

/** Pointed slip of feather or wood growing from `root` along `dir`, its good side towards `face`. */
function blade(k: Kit, root: V3, dir: V3, face: V3, b: Blade) {
  const D = vec(dir).normalize(), F = vec(face);
  F.addScaledVector(D, -F.dot(D)).normalize();
  const X = new THREE.Vector3().crossVectors(D, F);
  const at = (t: number, x: number, up: number): V3 => {
    const p = vec(root).addScaledVector(D, b.len * t).addScaledVector(F, up - (b.bow ?? 0) * b.len * t * t).addScaledVector(X, x);
    return [p.x, p.y, p.z];
  };
  const ts = [...new Set([...STOPS, ...b.tones.map(([end]) => end)])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < ts.length; i++) {
    const t0 = ts[i], t1 = ts[i + 1], h0 = b.half(t0), h1 = b.half(t1);
    const color = b.tones.find(([end]) => t1 <= end + 1e-6)![1];
    for (const up of b.solid ? [b.rib, -b.rib] : [b.rib]) {
      const c0 = at(t0, 0, up), c1 = at(t1, 0, up), l0 = at(t0, -h0, 0), l1 = at(t1, -h1, 0), r0 = at(t0, h0, 0), r1 = at(t1, h1, 0);
      const two = !b.solid;
      // One half a shade darker: that is all it takes to read as a vane.
      if (up > 0) k.use(S.cloth, color).quad(l0, c0, c1, l1, { two }).use(S.cloth, shade(color, 0.8)).quad(c0, r0, r1, c1, { two });
      else k.use(S.cloth, color).quad(c0, l0, l1, c1).use(S.cloth, shade(color, 0.8)).quad(r0, c0, c1, r1);
    }
  }
}

const vane = (w: number) => (t: number) => (w / 2) * (0.36 + 0.64 * smoothstep(0, 0.5, t)) * Math.sqrt(1 - Math.max(0, (t - 0.72) / 0.28) ** 2);
const feather = (k: Kit, root: V3, dir: V3, face: V3, len: number, w: number, tones: Tones, bow = 0.12) => blade(k, root, dir, face, { len, half: vane(w), tones, rib: w * 0.05, bow });

/** Bends in the wind, more so away from `o`. */
const flutter = (k: Kit, o: V3, f: number) => k.soft(SOFT.curtain, (p) => Math.hypot(p.x - o[0], p.y - o[1], p.z - o[2]) * f);

/** Seeds on a string through `pts`, colours in turns. */
function seeds(k: Kit, pts: readonly V3[], r: number, colors: readonly number[]) {
  const c = new THREE.CatmullRomCurve3(pts.map(vec), false, 'centripetal'), n = Math.round(c.getLength() / (r * 2));
  c.getSpacedPoints(n).forEach((p, i) => k.use(S.coat, colors[i % colors.length]).ball(p.x, p.y, p.z, r, r, r, { seg: 6, rows: 3 }));
}

// ---------------------------------------------------------------- feathers

/** A spray of plumes behind each hand. */
function penas(k: Kit, l: Loadout) {
  const T = TEAM_PAINT[l.team];
  k.on(B.steer);
  for (const s of SIDES) {
    const o = steerPt(s * 0.29, 0.352, 0.004);
    flutter(k, o, 1.8);
    for (let i = 0; i < 5; i++) {
      const a = 0.12 + i * 0.32, len = [0.33, 0.37, 0.36, 0.31, 0.25][i];
      feather(k, o, [s * Math.sin(a), Math.cos(a), -0.12], [0, 0.1, -1], len, 0.082, i % 2 ? [[0.5, CREAM], [0.64, GOLD], [1, T.hex]] : [[0.56, T.hex], [0.7, CREAM], [1, T.darkHex]]);
    }
    k.soft(0).use(S.leather, 0x6b3a1c).lathe([o[0] - s * 0.012, o[1] - 0.028, o[2]], [s * 0.45, 1, 0], [[0, 0], [0.017, 0], [0.021, 0.02], [0.019, 0.05], [0.012, 0.06]], { seg: 8 });
    k.use(S.coat, SEEDS.tento).ball(o[0], o[1] + 0.012, o[2] - 0.02, 0.015, 0.015, 0.012, { seg: 6 });
  }
}

/** Feathers around the headlight, leaning forward so that they never hide the road from the saddle. */
function testeira(k: Kit, l: Loadout) {
  const T = TEAM_PAINT[l.team], o: V3 = [0, 0.982, 0.9], r = l.lights ? 0.11 : 0.097, lean = 0.42;
  const cl = Math.cos(lean), sl = Math.sin(lean);
  const out = (a: number): V3 => [Math.sin(a), Math.cos(a) * cl, Math.cos(a) * sl];
  const at = (a: number, d: number, up = 0): V3 => {
    const q = out(a);
    return [o[0] + q[0] * d, o[1] + q[1] * d - sl * up, o[2] + q[2] * d + cl * up];
  };
  const face: V3 = [0, -sl, cl];
  k.on(B.steer);
  flutter(k, o, 1.3);
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) * 2 - 1) * 1.5;
    feather(k, at(a, r + 0.015, (i % 2) * 0.004), out(a), face, 0.2 - 0.045 * Math.abs(a), 0.072, i % 2 ? [[0.55, CREAM], [1, T.hex]] : [[0.62, T.hex], [0.76, CREAM], [1, GOLD]], 0.05);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = (((i + 0.5) / (n - 1)) * 2 - 1) * 1.5;
    feather(k, at(a, r + 0.012, 0.012), out(a), face, 0.085, 0.056, [[0.6, GOLD], [1, CREAM]], 0);
  }
  k.soft(0);
  // Woven band that holds them.
  const m = 24;
  for (let i = 0; i < m; i++) {
    const a0 = ((i / m) * 2 - 1) * 1.68, a1 = (((i + 1) / m) * 2 - 1) * 1.68;
    k.use(S.cloth, [T.darkHex, STRAW[0], BLACK, STRAW[0]][i % 4]).quad(at(a0, r, 0.02), at(a0, r + 0.032, 0.02), at(a1, r + 0.032, 0.02), at(a1, r, 0.02), { two: true });
  }
}

/** Half a fan on each rear corner, swept back, with the middle left open for the cargo. */
function leque(k: Kit, l: Loadout) {
  const T = TEAM_PAINT[l.team];
  k.on(B.body);
  for (const s of SIDES) {
    const o: V3 = [s * 0.725, Y0 + 0.31, ZR - 0.075];
    // Outwards and up, in the plane of the fan.
    const O = new THREE.Vector3(s, 0, -0.42).normalize(), U = new THREE.Vector3(0, 1, -0.16).normalize(), F = new THREE.Vector3().crossVectors(U, O).multiplyScalar(s);
    const face: V3 = [F.x, F.y, F.z];
    const dir = (a: number): V3 => [O.x * Math.sin(a) + U.x * Math.cos(a), U.y * Math.cos(a), O.z * Math.sin(a) + U.z * Math.cos(a)];
    const at = (a: number, d: number, up: number): V3 => {
      const q = dir(a);
      return [o[0] + q[0] * d + F.x * up, o[1] + q[1] * d + F.y * up, o[2] + q[2] * d + F.z * up];
    };
    flutter(k, o, 1.5);
    for (let i = 0; i < 7; i++) {
      const a = -0.22 + i * 0.32;
      feather(k, at(a, 0.03, (i % 2) * 0.006), dir(a), face, 0.45 - 0.022 * Math.abs(i - 1.5) ** 1.5, 0.125, i % 2 ? [[0.6, CREAM], [0.72, GOLD], [1, T.hex]] : [[0.62, T.hex], [0.76, CREAM], [1, T.darkHex]], 0.1);
    }
    for (let i = 0; i < 6; i++) {
      const a = -0.06 + i * 0.32;
      feather(k, at(a, 0.03, 0.016), dir(a), face, 0.21, 0.1, i % 2 ? [[0.62, T.darkHex], [1, GOLD]] : [[0.62, GOLD], [1, CREAM]], 0.02);
    }
    // Straw boss on a stem from the corner post.
    k.soft(0).use(S.steel).pipe([[s * (W + 0.02), Y0 + 0.2, ZR - 0.02], [s * 0.715, Y0 + 0.24, ZR - 0.05], [o[0], o[1], o[2]]], 0.009, { bend: 0.03, sides: 6 });
    k.use(S.cloth, STRAW[1]).lathe(at(0, 0, 0.018), face, [[0.062, 0], [0.064, 0.008], [0.048, 0.018]], { seg: 14 }).use(S.cloth, T.hex).lathe(at(0, 0, 0.034), face, [[0.05, 0], [0.036, 0.008], [0, 0.01]], { seg: 14 });
    k.use(S.coat, CREAM).ball(...at(0, 0, 0.046), 0.016, 0.016, 0.016, { seg: 8 });
  }
}

// ---------------------------------------------------------------- seeds, straw and basketry

/** A necklace under the headlight and garlands along the tailgate. */
function sementes(k: Kit) {
  k.on(B.steer).soft(SOFT.hang, (p) => (0.93 - p.y) * 0.8);
  const loop = (x: number, y: number, z: number): V3[] => [[x * 0.92, 0.95, 0.9], [x, 0.87, 0.95], [x * 0.78, y + 0.06, z - 0.004], [0, y, z], [-x * 0.78, y + 0.06, z - 0.004], [-x, 0.87, 0.95], [-x * 0.92, 0.95, 0.9]];
  seeds(k, loop(0.135, 0.715, 1.0), 0.0165, [SEEDS.acai, SEEDS.tento, SEEDS.acai, SEEDS.jarina]);
  seeds(k, loop(0.118, 0.775, 1.004), 0.013, [SEEDS.jarina, SEEDS.leaf, SEEDS.jarina, SEEDS.tento]);
  // Ring carved from the black shell of a tucumã.
  k.use(S.gloss, BLACK).path(oval([0, 0.676, 1.002], [0.024, 0, 0], [0, 0.026, 0], 12), 0.0075, { loop: true, sides: 6 });
  k.on(B.body).soft(SOFT.hang, (p) => (Y0 + 0.325 - p.y) * 1.2);
  const pin = [-0.62, -0.21, 0.21, 0.62], z = ZR - 0.047;
  for (let i = 0; i < 3; i++) {
    const a = pin[i], b = pin[i + 1], y = Y0 + 0.318;
    seeds(k, [[a, y, z], [a * 0.75 + b * 0.25, y - 0.043, z - 0.004], [(a + b) / 2, y - 0.058, z - 0.006], [a * 0.25 + b * 0.75, y - 0.043, z - 0.004], [b, y, z]], 0.0145, [SEEDS.tento, SEEDS.jarina, SEEDS.acai, SEEDS.jarina]);
  }
  k.soft(0).use(S.coat, GOLD);
  for (const x of pin) k.ball(x, Y0 + 0.322, z, 0.021, 0.021, 0.018, { seg: 8 });
}

/** Palm straw hanging from the edge of the bed, thick enough to swing as one skirt. */
function palha(k: Kit) {
  const r = new Rng(97), top = Y0 - 0.012, n = 40, z0 = ZF - 0.02, z1 = ZR + 0.01, step = (z0 - z1) / n;
  k.on(B.body);
  for (const s of SIDES) {
    k.soft(SOFT.curtain, (p) => (top - p.y) * 3.4);
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < n; i++) {
      const x = s * (W + 0.072 + layer * 0.013), z = z0 - (i + (layer ? 0.5 : 0) + 0.5) * step, w = step * 0.72;
      const len = (layer ? 0.2 : 0.235) + r.range(-0.03, 0.035), dz = r.range(-0.012, 0.012), out = s * r.range(0.012, 0.03);
      const my = top - len * 0.6, mx = x + out * 0.5;
      k.use(S.cloth, STRAW[r.int(0, 3)]);
      const [a, b] = s > 0 ? [z + w, z - w] : [z - w, z + w];
      k.quad([mx, my, a + dz * 0.5], [mx, my, b + dz * 0.5], [x, top, b], [x, top, a], { two: true });
      k.quad([x + out, top - len, z + dz - (b - z) * 0.16], [x + out, top - len, z + dz + (b - z) * 0.16], [mx, my, b + dz * 0.5], [mx, my, a + dz * 0.5], { two: true });
    }
    // Plaited cord over the knots.
    k.soft(0);
    const pts: V3[] = [];
    for (let i = 0; i <= 26; i++) pts.push([s * (W + 0.088), top + (i % 2 ? 0.008 : -0.008), z0 - ((z0 - z1) * i) / 26]);
    k.use(S.rope, 0x9c6a2c).path(pts.map(vec), 0.0125, { sides: 5 });
  }
}

/** Woven carrying basket slung from the left rail, with lunch in it. */
function paneiro(k: Kit) {
  const o: V3 = [W + 0.185, Y0 + 0.01, ZR + 0.235], R = (y: number) => 0.088 + 0.042 * Math.sin(Math.min(1, y / 0.2) * 1.9), h = 0.24;
  k.on(B.body).push(...o);
  const ys = [0, 0.05, 0.1, 0.15, 0.2, h];
  k.use(S.cloth, 0x8a5b28).loft(ys.map((y) => oval([0, y, 0], [R(y), 0, 0], [0, 0, R(y)], 14, 2.6)), { cap0: true });
  k.use(S.cloth, 0x5b3a18).loft(ys.slice(3).map((y) => oval([0, y, 0], [R(y) - 0.008, 0, 0], [0, 0, R(y) - 0.008], 14, 2.6)), { flip: true });
  // Two sets of splints crossing on the slant leave the diamonds between them dark.
  const m = 9;
  for (const turn of SIDES) for (let i = 0; i < m; i++) {
    const p = (t: number, d: number, up: number): V3 => {
      const a = ((i + d) / m) * Math.PI * 2 + turn * t * 1.5, y = t * h, q = oval([0, y, 0], [R(y) + up, 0, 0], [0, 0, R(y) + up], 1, 2.6)[0], c = Math.cos(a), sn = Math.sin(a), e = 2 / 2.6;
      return [q.x * Math.sign(c) * Math.abs(c) ** e, y, q.x * Math.sign(sn) * Math.abs(sn) ** e];
    };
    k.use(S.cloth, turn > 0 ? STRAW[0] : STRAW[1]);
    for (let j = 0; j < 6; j++) {
      const t0 = j / 6, t1 = (j + 1) / 6, up = turn > 0 ? 0.004 : 0.007;
      k.quad(p(t0, 0.17, up), p(t0, -0.17, up), p(t1, -0.17, up), p(t1, 0.17, up));
    }
  }
  k.use(S.rope, STRAW[1]).path(oval([0, h, 0], [R(h) + 0.004, 0, 0], [0, 0, R(h) + 0.004], 14, 2.6), 0.0135, { loop: true, sides: 6 });
  // Plantains on a leaf.
  for (const [x, z, a, c] of [[0.02, 0.035, 0.3, 0xffcf33], [-0.03, 0.0, -0.45, 0xf2b81f], [0.03, -0.035, 0.75, 0xffd750], [-0.01, -0.05, -0.1, 0xe9a915]] as const) {
    const dx = Math.sin(a), dz = Math.cos(a) * 0.4;
    k.use(S.coat, c).tube([[x, 0.13, z], [x + dx * 0.02, 0.24, z + dz * 0.03], [x + dx * 0.06, 0.32, z + dz * 0.07], [x + dx * 0.115, 0.365, z + dz * 0.1]], (t) => 0.023 * Math.sqrt(1 - Math.max(0, (t - 0.55) / 0.5) ** 2) + 0.002, { sides: 6, seg: 6 });
    k.use(S.coat, 0x5a4a1a).ball(x + dx * 0.118, 0.368, z + dz * 0.102, 0.008, 0.008, 0.008, { seg: 5 });
  }
  for (const [x, z, dx, dz] of [[-0.055, 0.03, -0.75, 0.45], [0.035, -0.06, 0.3, -0.85], [0.06, 0.05, 0.8, 0.5]] as const) blade(k, [x, 0.2, z], [dx, 0.85, dz], [-dx, 0.8, -dz], { len: 0.19, half: (t) => 0.056 * Math.sin(Math.PI * (0.06 + 0.94 * t) ** 0.8), tones: [[1, SEEDS.leaf]], rib: 0.01, bow: 0.4 });
  k.pop();
  // Bark strap over the rail.
  k.use(S.leather, 0x6b4322);
  for (const z of [-0.06, 0.06]) k.ribbon([[o[0] - 0.118, Y0 + 0.2, o[2] + z], [W + 0.055, Y0 + 0.31, o[2] + z], [W + 0.02, Y0 + 0.374, o[2] + z], [W - 0.004, Y0 + 0.33, o[2] + z]], [0, 0, 1], 0.03, { seg: 6 });
}

// ---------------------------------------------------------------- painted wood

/** Paddles standing at the front corners of the bed, lashed outside whatever else stands there. */
function remos(k: Kit, l: Loadout) {
  const T = TEAM_PAINT[l.team], x = l.canopy ? 0.856 : l.bed === 2 ? 0.822 : 0.762, z = ZF - 0.13, y0 = Y0 + 0.02;
  // Leaf-shaped, as they are carved on the Amazon: broad at the shoulders, drawn out to a point.
  const half = (t: number) => 0.108 * Math.sin(Math.PI * Math.min(1, 0.045 + 0.955 * t) ** 0.72) ** 0.8 + 0.002;
  k.on(B.body);
  for (const s of SIDES) {
    const foot: V3 = [s * x, y0, z], neck: V3 = [s * x, y0 + 0.7, z - 0.045];
    k.use(S.wood, 0xb27a43).cyl(foot, neck, 0.0165, 0.015, { seg: 8 }).box(foot[0], foot[1], foot[2], 0.03, 0.032, 0.11, { b: 0.012 });
    // Under a canopy the blade has to stand flat against it.
    blade(k, neck, [0, 1, -0.064], l.canopy ? [s, 0, 0] : [s * 0.55, 0, -1], {
      len: 0.46, half, rib: 0.014, solid: true, tones: [[0.12, 0xb27a43], [0.2, BLACK], [0.32, CREAM], [0.44, T.hex], [0.52, GOLD], [0.64, T.hex], [0.74, CREAM], [0.82, BLACK], [1, T.hex]],
    });
    k.use(S.rope, 0xd8b878);
    for (const y of [Y0 + 0.12, Y0 + 0.3]) for (let i = 0; i < 3; i++) {
      const c = y + i * 0.013;
      k.lathe([s * x, c, z - (c - y0) * 0.064], [0, 1, 0], [[0.017, 0], [0.024, 0.005], [0.017, 0.011]], { seg: 8 });
    }
    // Pegs that keep it off the rail.
    for (const y of [Y0 + 0.14, Y0 + 0.32]) k.use(S.wood, 0x8a5c30).cyl([s * (W + 0.02), y, z - (y - y0) * 0.064], [s * x, y, z - (y - y0) * 0.064], 0.011, undefined, { seg: 6 });
  }
}

/** Perched behind the rider, or on top of whatever is there, looking back at the load. */
function perch(l: Loadout): V3 {
  if (l.sound === 3) return [0.545, Y0 + 1.02, ZF + 0.185];
  if (l.straps === 3) return [0.602, Y0 + 0.9475, ZF + 0.035];
  return l.bed ? [0.602, Y0 + 0.498, ZF + 0.013] : [0.602, Y0 + 0.455, ZF + 0.022];
}

function arara(k: Kit, l: Loadout) {
  const red = l.team === 'garantido', [main, chest, wing, tip] = red ? [0xd8171e, 0xd8171e, GOLD, 0x1c8a45] : [0x1868dc, 0xffc21c, 0x1449b0, 0x0a2f78];
  // Between the speaker wall and a roof there is only room for a small one.
  const size = l.sound === 3 && l.canopy ? 0.78 : 1;
  k.on(B.body).push(...perch(l), 0, Math.PI + 0.22).pushM(new THREE.Matrix4().makeScale(size, size, size));
  k.use(S.wood, 0x8a5c30).cyl([0, -0.012, 0], [0, 0.03, 0], 0.042, 0.036, { seg: 10 });
  k.push(0, 0.032, 0);
  // Body from the root of the tail up to the neck.
  const spine = [[-0.012, 0.012, -0.058], [0.012, 0.034, -0.042], [0.055, 0.05, -0.022], [0.105, 0.058, -0.004], [0.155, 0.052, 0.012], [0.2, 0.042, 0.022], [0.235, 0.036, 0.028]] as const;
  k.use(S.coat, main).loft(spine.map(([y, r, z]) => oval([0, y, z], [r, 0, 0], [0, 0, r * 1.04], 12)), { cap0: true });
  if (!red) k.use(S.coat, chest).ball(0, 0.112, 0.018, 0.047, 0.085, 0.05, { seg: 12 });
  k.use(S.coat, main).ball(0, 0.25, 0.034, 0.05, 0.05, 0.056, { seg: 14 });
  k.use(S.coat, 0xfff8ea);
  for (const s of SIDES) k.ball(s * 0.029, 0.248, 0.062, 0.024, 0.028, 0.026, { seg: 10 });
  k.use(S.gloss, BLACK);
  for (const s of SIDES) k.ball(s * 0.047, 0.257, 0.071, 0.0085, 0.0115, 0.0115, { seg: 8 });
  k.use(S.coat, red ? 0xf3dfb4 : 0x26221f).tube([[0, 0.262, 0.074], [0, 0.254, 0.112], [0, 0.23, 0.134], [0, 0.196, 0.132]], (t) => 0.029 * (1 - t) ** 0.8 + 0.003, { sides: 8, seg: 7 });
  k.use(S.coat, 0x26221f).tube([[0, 0.226, 0.078], [0, 0.212, 0.106]], (t) => 0.019 * (1 - t) + 0.006, { sides: 6, seg: 2, caps: true });
  k.use(S.frame);
  for (const s of SIDES) k.box(s * 0.022, 0.004, 0.012, 0.018, 0.014, 0.036, { b: 0.005 });
  for (const s of SIDES) blade(k, [s * 0.05, 0.19, 0.012], [s * -0.1, -1, -0.42], [s, 0.05, -0.25], { len: 0.265, half: (t) => 0.048 * Math.sin((0.14 + t * 0.86) * Math.PI) ** 0.6 + 0.001, tones: [[0.4, main], [0.6, wing], [1, tip]], rib: 0.017, solid: true });
  // The tail hangs on the rider's side of the board, clear of the load.
  flutter(k, perch(l), 0.7);
  for (const [x, len, c] of [[0, 0.36, tip], [-0.021, 0.3, main], [0.021, 0.3, main]] as const) feather(k, [x, 0.0, -0.05 - Math.abs(x) * 0.2], [x * 1.4, -0.72, -0.7], [0, 0.7, -0.72], len, 0.05, [[0.5, main], [0.68, GOLD], [1, c === main ? tip : c]], -0.1);
  k.soft(0).pop().pop().pop();
}

// ---------------------------------------------------------------- parts

/** The painted band (grafismo) is no part: it belongs to the livery, see paint.ts. */
const BUILD: Record<Exclude<AccessoryId, 'grafismo'>, (k: Kit, l: Loadout) => void> = { penas, sementes, palha, paneiro, remos, testeira, arara, leque };
const SMALL: ReadonlySet<string> = new Set<AccessoryId>(['penas', 'sementes', 'testeira']);

export const ACCESSORY_PARTS: readonly Part[] = Object.entries(BUILD).map(([id, build]) => {
  const worn = (l: Loadout) => l.accessories.includes(id as AccessoryId);
  return {
    id, noShadow: SMALL.has(id),
    key: (l) => (worn(l) ? `${l.team}|${l.bed}|${l.straps === 3}|${uprightX(l)}|${l.sound === 3}|${l.lights > 0}` : ''),
    build: (k, l) => { if (worn(l)) build(k, l); },
  };
});
