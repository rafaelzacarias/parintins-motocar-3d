/** Market goods: fish on ice, pirarucu, açaí, ice bars and the fruit crate. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { plastic, rope, solidOnly, wood, type Model } from './model';
import { curve, D, noise, Sculpt, steps, type Skin, type V3, type Vtx } from './sculpt';

/** Fin membrane between a base line and a tip line, with alternating rays. */
function fin(s: Sculpt, base: V3[], tip: V3[], skin: Skin, rays = 8, edge?: number, rows = edge === undefined ? 1 : 2) {
  const A = new THREE.CatmullRomCurve3(base.map((p) => new THREE.Vector3(...p))), B = new THREE.CatmullRomCurve3(tip.map((p) => new THREE.Vector3(...p)));
  const a = new THREE.Vector3();
  s.grid(steps(rays * 2), steps(rows), (u, v, p, i) => p.copy(A.getPoint(u, a)).lerp(B.getPoint(u, a.clone()), v * (i % 2 ? 0.93 : 1)), {
    rough: 0.4, ...skin,
    paint: (p) => {
      p.mul(Math.round(p.u * rays * 2) % 2 ? 0.72 : 1.12);
      if (edge !== undefined) p.mix(edge, smoothstep(0.55, 0.95, p.v));
    },
  }, 'both');
}

// ---------------------------------------------------------------- small fish

interface Species {
  up: (t: number) => number;
  lo: (t: number) => number;
  w: (t: number) => number;
  skin: Skin;
  fins: Skin;
  fork: number;
  /** h: -1 belly .. 1 back */
  paint: (p: Vtx, t: number, h: number) => void;
}

const TAMBAQUI: Species = {
  up: curve([0, 0.03], [0.08, 0.13], [0.25, 0.25], [0.45, 0.285], [0.7, 0.2], [0.9, 0.09], [1, 0.075]),
  lo: curve([0, 0.03], [0.08, 0.12], [0.25, 0.23], [0.45, 0.26], [0.7, 0.18], [0.9, 0.085], [1, 0.075]),
  w: curve([0, 0.035], [0.1, 0.085], [0.3, 0.115], [0.6, 0.09], [0.9, 0.035], [1, 0.022]),
  skin: { color: 0xb59438, tint: 0x3a3216, rough: 0.24, metal: 0.25, det: D.scales, amt: 0.55, rep: [26, 22], cell: 0.012 },
  fins: { color: 0x25221d }, fork: 0.35,
  paint: (p, t, h) => {
    p.mix(0x3d3f22, smoothstep(0.1, 0.85, h)).mix(0x191713, smoothstep(-0.05, -0.55, h) * smoothstep(0.1, 0.3, t));
    if (t < 0.24) p.mix(0x8a7a3e, 0.4).mix(0xd9c98e, smoothstep(-0.1, -0.7, h) * 0.7);
  },
};
const TUCUNARE: Species = {
  up: curve([0, 0.03], [0.08, 0.085], [0.25, 0.15], [0.42, 0.165], [0.7, 0.115], [0.9, 0.062], [1, 0.056]),
  lo: curve([0, 0.035], [0.08, 0.09], [0.25, 0.14], [0.45, 0.145], [0.7, 0.1], [0.9, 0.058], [1, 0.056]),
  w: curve([0, 0.04], [0.1, 0.075], [0.3, 0.09], [0.6, 0.07], [0.9, 0.03], [1, 0.02]),
  skin: { color: 0xc9c13a, tint: 0x6d6a18, rough: 0.22, metal: 0.2, det: D.scales, amt: 0.45, rep: [22, 26], cell: 0.01 },
  fins: { color: 0xe8541c }, fork: 0.12,
  paint: (p, t, h) => {
    p.mix(0x55691f, smoothstep(0.25, 0.9, h)).mix(0xfff1c4, smoothstep(-0.35, -0.85, h)).mix(0xf08a24, smoothstep(-0.05, -0.5, h) * (1 - smoothstep(0.3, 0.6, t)) * 0.7);
    for (const b of [0.33, 0.52, 0.7]) p.mix(0x14150c, (1 - smoothstep(0.02, 0.042, Math.abs(t - b + h * 0.012))) * smoothstep(-0.55, -0.2, h));
    const eye = Math.hypot((t - 0.93) * 3.2, h * 0.62);
    p.mix(0xffe27a, 1 - smoothstep(0.17, 0.2, eye)).mix(0x0d0d0d, 1 - smoothstep(0.1, 0.125, eye));
  },
};
const JARAQUI: Species = {
  up: curve([0, 0.025], [0.1, 0.09], [0.35, 0.15], [0.7, 0.1], [0.92, 0.05], [1, 0.045]),
  lo: curve([0, 0.025], [0.1, 0.08], [0.35, 0.135], [0.7, 0.09], [0.92, 0.048], [1, 0.045]),
  w: curve([0, 0.03], [0.1, 0.06], [0.35, 0.075], [0.7, 0.05], [1, 0.018]),
  skin: { color: 0xd5dde2, tint: 0x6d7f8c, rough: 0.16, metal: 0.5, det: D.scales, amt: 0.55, rep: [20, 26], cell: 0.008 },
  fins: { color: 0xf0a81e }, fork: 0.4,
  paint: (p, _t, h) => p.mix(0x4d6470, smoothstep(0.15, 0.85, h)),
};

/** Fish of body length L, head at +x, back at +y, centred on its middle. */
function fish(s: Sculpt, sp: Species, L: number) {
  const X = (t: number) => (0.5 - t) * L;
  const seg = 12, rows = [0, 0.03, 0.09, 0.16, 0.235, 0.25, 0.3, 0.33, 0.36, 0.42, 0.5, 0.54, 0.62, 0.69, 0.8, 0.9, 0.95, 1];
  s.grid(steps(seg), rows, (u, t, p) => {
    const a = u * TAU, c = Math.cos(a), h = Math.sin(a);
    const gill = t > 0.2 && t < 0.24 ? 1.035 : 1;
    p.set(X(t) + (t === 0 ? -0.012 * L * h : 0), (h > 0 ? sp.up(t) : sp.lo(t)) * h * L, sp.w(t) * Math.sign(c) * Math.abs(c) ** 0.85 * L * gill);
  }, {
    ...sp.skin,
    paint: (p) => {
      const h = Math.sin(p.u * TAU);
      sp.paint(p, p.v, h);
      if (p.v < 0.24) p.amt = 0.12;
      p.mix(0x2a2010, 0.55 * (1 - smoothstep(0.006, 0.02, Math.abs(p.v - 0.245 - 0.03 * (1 - h * h)))));
      if (p.v < 0.03) p.mix(0x3a1410, 0.8);
    },
  });
  const y = sp.up(0.12) * L * 0.42;
  for (const k of [1, -1]) {
    const z = sp.w(0.12) * L * 0.9;
    s.bead([X(0.12), y, k * z], [0.15, 0.1, k], 0.021 * L + 0.003, { color: 0xffd65a, rough: 0.12, metal: 0.3 }, { seg: 12 });
    s.bead([X(0.12) + 0.0004, y, k * (z + 0.008 * L + 0.001)], [0.15, 0.1, k], 0.0145 * L + 0.002, { color: 0x080808, rough: 0.05 }, { seg: 10 });
    fin(s, [[X(0.27), -0.02 * L, k * sp.w(0.27) * L * 0.96], [X(0.27), -0.05 * L, k * sp.w(0.27) * L * 0.95]], [[X(0.44), 0.03 * L, k * (sp.w(0.4) + 0.05) * L], [X(0.46), -0.05 * L, k * (sp.w(0.4) + 0.06) * L], [X(0.4), -0.1 * L, k * (sp.w(0.4) + 0.04) * L]], sp.fins, 5);
  }
  const u = sp.up, l = sp.lo;
  fin(s, [[X(0.34), u(0.34) * L * 0.97, 0], [X(0.55), u(0.55) * L * 0.97, 0], [X(0.8), u(0.8) * L * 0.95, 0]], [[X(0.4), (u(0.34) + 0.09) * L, 0], [X(0.6), (u(0.55) + 0.12) * L, 0.004], [X(0.88), (u(0.8) + 0.05) * L, 0]], sp.fins, 6);
  fin(s, [[X(0.66), -l(0.66) * L * 0.97, 0], [X(0.85), -l(0.85) * L * 0.95, 0]], [[X(0.74), -(l(0.66) + 0.11) * L, 0], [X(0.92), -(l(0.85) + 0.05) * L, 0]], sp.fins, 6);
  fin(s, [[X(0.36), -l(0.36) * L * 0.97, 0], [X(0.42), -l(0.42) * L * 0.97, 0]], [[X(0.46), -(l(0.36) + 0.1) * L, 0.01], [X(0.52), -(l(0.42) + 0.06) * L, 0.01]], sp.fins, 4);
  const T = u(0.6) * 0.95 + 0.06;
  fin(s, [[X(0.985), u(1) * L, 0], [X(0.985), 0, 0], [X(0.985), -l(1) * L, 0]], [[X(1.27), T * L, 0], [X(1.24 - sp.fork * 0.1), T * 0.5 * L, 0], [X(1.24 - sp.fork * 0.3), 0, 0.004], [X(1.24 - sp.fork * 0.1), -T * 0.5 * L, 0], [X(1.27), -T * L, 0]], sp.fins, 7, sp === JARAQUI ? 0x1b1b1b : undefined);
}

/** Broken ice: flat-shaded chips scattered by `where`. */
function chips(s: Sculpt, rng: Rng, n: number, r0: number, r1: number, where: () => V3, skin: Skin = {}) {
  const g = new THREE.OctahedronGeometry(1, 0);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = where(), r = rng.range(r0, r1);
    s.push(x, y, z, rng.range(0, 6), rng.range(0, 6), rng.range(0, 6), [r, r * rng.range(0.5, 1), r * rng.range(0.6, 1.2)]);
    s.geo(g, { color: rng.pick([0xf2fbff, 0xdff3ff, 0xc6e8fb]), rough: 0.1, sheen: 0.6, tint: 0xffffff, flat: true, ...skin }).pop();
  }
}

export function caixaPeixe(v: number): Model {
  const s = new Sculpt(), rng = new Rng(311 + v * 17);
  const W = 0.6, Z = 0.42, H = 0.232, t = 0.03;
  const foam: Skin = { color: 0xf7faf8, tint: 0xc9d4d4, rough: 0.82, det: D.grain, amt: 0.4, paint: (p) => p.mix(0x9fb0ae, 0.35 * (1 - smoothstep(0, 0.05, p.y))) };
  s.rbox(0, 0, 0, W - 0.02, 0.03, Z - 0.02, 0.01, foam);
  for (const k of [1, -1]) {
    s.rbox(0, 0, k * (Z / 2 - t / 2), W, H, t, 0.011, foam, { round: 1, div: [3, 3, 1] });
    s.rbox(k * (W / 2 - t / 2), 0, 0, t, H, Z - 0.02, 0.011, foam, { round: 1, div: [1, 3, 2] });
    s.rbox(0, H - 0.05, k * (Z / 2 + 0.003), W + 0.012, 0.02, 0.014, 0.006, foam);
    s.rbox(k * (W / 2 + 0.003), H - 0.05, 0, 0.014, 0.02, Z + 0.012, 0.006, foam);
    s.push(0, 0.098, k * (Z / 2 + 0.0015), 0, k > 0 ? 0 : Math.PI).decal('peixe', 0.42, 0.12, foam).pop();
  }
  const top = (x: number, z: number) => 0.2 + 0.055 * (1 - (x / 0.3) ** 2) * (1 - (z / 0.21) ** 2) + 0.024 * noise(x * 42, z * 42, v) + 0.012 * noise(x * 95, z * 95);
  s.surf(26, 18, (u, w, p) => {
    const x = (u - 0.5) * (W - 0.055), z = (0.5 - w) * (Z - 0.055);
    p.set(x, top(x, z), z);
  }, { color: 0xdcf1fc, rough: 0.12, sheen: 0.5, tint: 0xffffff, flat: true, paint: (p) => p.mix(0x9fd2ee, 0.5 * noise(p.x * 30, p.z * 30, 4)) }, 'keep');
  chips(s, rng, 80, 0.008, 0.018, () => {
    const x = rng.range(-0.26, 0.26), z = rng.range(-0.17, 0.17);
    return [x, top(x, z) + 0.004, z];
  });
  const lay = (sp: Species, L: number, x: number, y: number, z: number, yaw: number, tilt: number, roll = 0) => {
    s.push(x, y, z, 0, yaw).push(0, 0, 0, -Math.PI / 2 + roll, 0, 0).push(0, 0, 0, 0, tilt, 0);
    fish(s, sp, L);
    s.pop().pop().pop();
  };
  lay(TAMBAQUI, 0.31, -0.08, 0.262, 0.05, 0.34, 0.1);
  lay(TUCUNARE, 0.34, 0.09, 0.262, 0.09, Math.PI - 0.24, -0.06);
  lay(TAMBAQUI, 0.29, 0.09, 0.27, -0.075, Math.PI + 0.4, 0.1);
  lay(TUCUNARE, 0.33, -0.075, 0.292, -0.085, 0.12, 0.05, 0.2);
  lay(JARAQUI, 0.24, 0.02, 0.312, 0.005, Math.PI - 0.5, 0.02, -0.15);
  lay(TUCUNARE, 0.3, 0.17, 0.3, 0.02, 1.25, 0.2, 0.15);
  chips(s, rng, 26, 0.008, 0.016, () => [rng.range(-0.22, 0.22), 0.297 + rng.range(-0.02, 0.012), rng.range(-0.13, 0.13)]);
  // Drops running down the wet foam.
  for (let i = 0; i < 26; i++) {
    const k = rng.sign();
    s.bead([rng.range(-0.27, 0.27), rng.range(0.02, 0.17), k * (Z / 2 + 0.0005)], [0, -0.2, k], rng.range(0.002, 0.004), { color: 0xd8f0ff, rough: 0.04 }, { seg: 6, rows: 2 });
  }
  return solidOnly(s, { reach: 0.03 });
}

// ---------------------------------------------------------------- pirarucu

export function pirarucu(): Model {
  const s = new Sculpt();
  const Z = (t: number) => lerp(0.965, -0.79, t);
  const bend = (t: number) => 0.045 * Math.sin(t * 4.6 + 0.4) * smoothstep(0.1, 0.4, t);
  const up = curve([0, 0.017], [0.05, 0.044], [0.12, 0.078], [0.22, 0.12], [0.4, 0.142], [0.6, 0.13], [0.8, 0.088], [0.93, 0.056], [1, 0.05]);
  const lo = curve([0, 0.024], [0.05, 0.066], [0.12, 0.102], [0.22, 0.13], [0.4, 0.143], [0.6, 0.128], [0.8, 0.085], [0.93, 0.055], [1, 0.05]);
  const wd = curve([0, 0.056], [0.03, 0.078], [0.12, 0.116], [0.22, 0.14], [0.4, 0.158], [0.6, 0.134], [0.8, 0.076], [0.93, 0.036], [1, 0.022]);
  const cy = (t: number) => 0.152 + 0.03 * smoothstep(0.65, 1, t) + 0.05 * (1 - smoothstep(0, 0.17, t));
  const at = (t: number, a: number, grow: number, p: THREE.Vector3) => {
    const c = Math.cos(a), h = Math.sin(a);
    const flatTop = h > 0 ? 1 - 0.22 * (1 - smoothstep(0.08, 0.24, t)) * h : 1;
    p.set(bend(t) + (wd(t) + grow) * Math.sign(c) * Math.abs(c) ** 0.9, cy(t) + ((h > 0 ? up(t) : lo(t)) + grow) * h * flatTop, Z(t) - 0.052 * h * (1 - smoothstep(0, 0.1, t)));
    return p;
  };
  const gillT = 0.215;
  // Bony head: bronze plates with engraved ridges.
  s.grid(steps(34), [0, 0.012, 0.03, 0.05, 0.075, 0.1, 0.125, 0.15, 0.175, 0.195, 0.207, gillT, 0.222], (u, t, p) => {
    const a = u * TAU, plate = 0.0035 * Math.sin(a * 9) * Math.sin(t * 130) * smoothstep(0.02, 0.08, t);
    at(t, a, plate + (t > 0.2 ? 0.006 * (1 - (t - 0.2) / 0.03) : 0), p);
  }, {
    color: 0x66603a, tint: 0x2a2a18, rough: 0.34, metal: 0.3, det: D.grain, amt: 0.5,
    paint: (p) => {
      const h = Math.sin(p.u * TAU);
      p.mix(0x2f3a22, smoothstep(0, 0.8, h) * 0.85).mix(0xd6bb84, smoothstep(-0.15, -0.8, h) * 0.8).mix(0x1c1a10, smoothstep(0.2, 0.218, p.v) * 0.8);
      // Sutures between the skull plates.
      const a = Math.abs(((p.u + 0.75) % 1) - 0.5) * 2, k = Math.min(Math.abs(p.v - 0.13 - 0.05 * Math.cos(a * 9)), Math.abs(a - 0.36 - p.v * 1.1) * 0.12);
      p.mix(0x14160c, 0.6 * (1 - smoothstep(0.002, 0.008, k)) * smoothstep(0.03, 0.06, p.v));
    },
  });
  // Armour of big scales, edged ever redder towards the tail.
  s.grid(steps(36), steps(46, gillT, 1), (u, t, p) => { at(t, u * TAU, 0, p); }, {
    color: 0x86907a, rough: 0.23, metal: 0.4, det: D.scales, amt: 0.9, rep: [17, 38], cell: 0.05,
    paint: (p) => {
      const t = p.v, h = Math.sin(p.u * TAU), red = smoothstep(0.34, 0.72, t);
      p.mix(0x3c4a34, smoothstep(0.05, 0.85, h) * 0.85).mix(0xe3cda0, smoothstep(-0.25, -0.9, h) * 0.75).mix(0x7a2a22, red * 0.55);
      p.tint(0x20281c);
      const k = red * 0.95;
      p.tr = lerp(p.tr, 0.72, k);
      p.tg = lerp(p.tg, 0.02, k);
      p.tb = lerp(p.tb, 0.03, k);
    },
  });
  // Mouth: lips, dark throat, bony tongue, row of teeth.
  const ring = (grow: number, back: number): V3[] => steps(20).slice(0, 20).map((k) => {
    const p = at(0, k * TAU, grow, new THREE.Vector3());
    return [p.x, p.y, p.z - back];
  });
  s.tube(ring(0.001, 0), 0.0062, { color: 0x6d6238, rough: 0.28 }, { closed: true, seg: 8, n: 40 });
  s.grid(steps(24), steps(5), (u, k, p) => { at(0, u * TAU, -0.002 - 0.045 * k * k, p); p.z -= 0.13 * k; }, { color: 0xb8453f, rough: 0.35, paint: (p) => p.mix(0x23060a, smoothstep(0.1, 0.8, p.v)) }, 'in');
  s.ell(0, cy(0) - 0.017, 0.94, 0.032, 0.008, 0.05, { color: 0xe08a7c, rough: 0.3 }, { seg: 10 });
  for (const [x, y, z] of ring(-0.007, 0.004)) s.bead([x, y, z], [0, cy(0) - y, 0.03], 0.0036, { color: 0xfff3d8, rough: 0.2 }, { seg: 5, rows: 2 });
  // Eyes, whisker-like nostrils, pectorals.
  for (const k of [1, -1]) {
    const p = at(0.085, k > 0 ? 0.62 : Math.PI - 0.62, 0.0005, new THREE.Vector3());
    s.bead([p.x, p.y, p.z], [k, 0.35, 0.25], 0.0178, { color: 0xf3bd35, rough: 0.1, metal: 0.25 }, { seg: 16 });
    s.bead([p.x + k * 0.0068, p.y + 0.0024, p.z + 0.002], [k, 0.35, 0.25], 0.0122, { color: 0x070707, rough: 0.05 }, { seg: 14 });
    s.bead([p.x + k * 0.0165, p.y + 0.011, p.z + 0.007], [k, 0.5, 0.3], 0.0036, { color: 0xffffff, glow: 0.4 }, { seg: 6 });
    const n = at(0.022, k > 0 ? 1.0 : Math.PI - 1.0, 0.0005, new THREE.Vector3());
    s.bead([n.x, n.y, n.z], [k * 0.4, 1, 0.3], 0.006, { color: 0x15140c, rough: 0.5 }, { seg: 8, rows: 2 });
    fin(s, [[bend(0.24) + k * 0.13, 0.11, Z(0.235)], [bend(0.25) + k * 0.125, 0.075, Z(0.25)]], [[k * 0.2, 0.12, Z(0.32)], [k * 0.21, 0.07, Z(0.35)], [k * 0.185, 0.03, Z(0.33)]], { color: 0x4a4a34 }, 8, 0x8f1d1c);
  }
  // Long posterior fins and the famous red-edged tail.
  const back = (t0: number, t1: number, dir: 1 | -1, h: number) => {
    const b: V3[] = [], q: V3[] = [];
    for (let i = 0; i <= 5; i++) {
      const t = lerp(t0, t1, i / 5), y = cy(t) + dir * (dir > 0 ? up(t) : lo(t)) * 0.95;
      b.push([bend(t), y, Z(t)]);
      q.push([bend(t) + 0.012, y + dir * h * Math.sin(((i + 0.8) / 6.2) * Math.PI) ** 0.6, Z(t) - 0.06]);
    }
    fin(s, b, q, { color: 0x3b3a2e }, 16, 0xc4141f);
  };
  back(0.7, 0.985, 1, 0.085);
  back(0.72, 0.985, -1, 0.07);
  const x1 = bend(1), y1 = cy(1);
  fin(s, [[x1, y1 + 0.05, Z(0.985)], [x1, y1, Z(0.99)], [x1, y1 - 0.05, Z(0.985)]], [[x1 + 0.01, y1 + 0.075, -0.9], [x1 + 0.014, y1 + 0.078, -1], [x1 + 0.016, y1, -1.05], [x1 + 0.014, y1 - 0.078, -1], [x1 + 0.01, y1 - 0.075, -0.9]], { color: 0x35302a }, 16, 0xe01424);

  // Tied with rope over fresh banana leaves.
  const coir = rope(0.0085, 1);
  const p = new THREE.Vector3();
  for (const t of [0.3, 0.315, 0.56, 0.575, 0.76]) {
    s.tube(steps(18).slice(0, 18).map((k): V3 => { at(t, k * TAU, 0.006, p); return [p.x, Math.max(0.009, p.y), p.z]; }), 0.0085, coir, { closed: true, seg: 7, n: 54 });
  }
  for (const t of [0.307, 0.567]) {
    at(t, Math.PI / 2, 0.014, p);
    s.ell(p.x, p.y, p.z, 0.022, 0.014, 0.024, rope(0.012, 0.12), { seg: 10 });
    s.tube([[p.x, p.y, p.z], [p.x + 0.03, p.y + 0.016, p.z + 0.03], [p.x + 0.075, p.y - 0.012, p.z + 0.05]], 0.0075, rope(0.0075, 0.1), { seg: 6 });
    s.tube([[p.x, p.y, p.z], [p.x - 0.035, p.y + 0.014, p.z - 0.02], [p.x - 0.07, p.y - 0.01, p.z - 0.055]], 0.0075, rope(0.0075, 0.1), { seg: 6 });
  }
  const leaf: Skin = { color: 0x2f8f35, tint: 0xb9d96a, rough: 0.42, amt: 0.8, paint: (q) => q.mix(0x7ab33a, noise(q.x * 14, q.z * 9) * 0.5 + 0.35 * Math.abs(q.u) ** 4) };
  for (const [x, z, yaw, len, dir] of [[-0.045, -0.93, 0.03, 1.5, 1], [0.055, 0.86, -0.04, 1.45, -1], [0.0, -0.35, 0.1, 1.1, 1]] as const) {
    s.push(x, 0.012, z, 0, dir > 0 ? yaw : Math.PI + yaw).push(0, 0, 0, Math.PI / 2).blade(len, 0.33, leaf, { nu: 6, nv: 14, cup: -0.13, wave: 0.03, shape: (t) => Math.sin(Math.PI * t ** 0.8) ** 0.55 }).pop().pop();
  }
  return solidOnly(s, { reach: 0.045 });
}

// ---------------------------------------------------------------- açaí

export function acai(v: number): Model {
  const s = new Sculpt(), rng = new Rng(97 + v * 31);
  const H = 0.325, R = (y: number) => 0.146 + 0.042 * (y / H) ** 0.8 - 0.005 * Math.sin((y / H) * Math.PI);
  const N = 28, bands = 13, dy = H / bands;
  const straw = (c: number): Skin => ({ color: c, tint: 0x7a5424, rough: 0.72, det: D.straw, amt: 0.75 });
  s.lathe([[0, 0.008], [0.15, 0.006], [R(0.02) - 0.008, 0.02], [R(0.17) - 0.008, 0.17], [R(H) - 0.008, H]], 30, { color: 0x24120f, rough: 0.9 });
  const amp = 0.0036;
  for (let j = 0; j < bands; j++) {
    const y = (j + 0.5) * dy;
    const dyed = j === 4 || j === 8 ? (v % 2 ? 0x1f7a4e : 0xc23a1c) : j === 6 ? 0x3a2418 : 0;
    const w = 0.0108;
    s.grid(steps(N * 3), [-1, 1], (u, k, p) => {
      const a = u * TAU, r = R(y) + amp * Math.cos(u * N * Math.PI + j * Math.PI) + 0.0012 * (1 - k * k);
      p.set(Math.sin(a) * r, y + k * w, Math.cos(a) * r);
    }, straw(dyed || rng.pick([0xe0b86c, 0xd3a658, 0xe8c67f])), 'keep');
  }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, c = straw(rng.pick([0xc99a4e, 0xd9b066, 0xbd8d43]));
    s.grid([-1, 1], steps(bands * 2), (k, h, p) => {
      const y = h * H, r = R(y) - amp * Math.cos(i * Math.PI + (y / dy - 0.5) * Math.PI) + 0.0012 * (1 - k * k), t = a + (k * 0.0098) / r;
      p.set(Math.sin(t) * r, y, Math.cos(t) * r);
    }, { ...c, turn: true }, 'keep');
  }
  const ring = (r: number, y: number, n = 20): V3[] => steps(n).slice(0, n).map((t) => [Math.sin(t * TAU) * r, y, Math.cos(t * TAU) * r]);
  s.tube(ring(R(0) + 0.002, 0.01), 0.01, rope(0.013, 1), { closed: true, seg: 8, n: 60 });
  s.tube(ring(R(H) + 0.001, H + 0.001), 0.0115, { ...rope(0.0115, 1.27, 0xd9b066), rep: [1, 34] }, { closed: true, seg: 8, n: 80 });
  s.twin(() => {
    const x = R(H) + 0.006;
    s.tube([[x - 0.008, H - 0.045, 0.055], [x + 0.003, H - 0.005, 0.05], [x + 0.001, H + 0.03, 0], [x + 0.003, H - 0.005, -0.05], [x - 0.008, H - 0.045, -0.055]], 0.0075, rope(0.0075, 0.24), { seg: 7 });
  });
  // Lining of fresh leaves peeking over the rim.
  const green: Skin = { color: 0x2f8a3a, tint: 0xa9cf62, rough: 0.45, amt: 0.8 };
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + rng.range(-0.15, 0.15);
    s.push(Math.sin(a) * (R(H) - 0.022), H - 0.03, Math.cos(a) * (R(H) - 0.022), 0, a).push(0, 0, 0, rng.range(0.55, 0.9));
    s.blade(rng.range(0.062, 0.078), 0.075, { ...green, color: rng.pick([0x2f8a3a, 0x3f9c3c, 0x237034]) }, { bend: 0.75, cup: 0.2, nv: 5 }).pop().pop();
  }
  // Berries: golden-angle spiral over the heap, dusted with bloom.
  const heap = (r: number) => H - 0.004 + 0.086 * Math.cos(clamp(r / 0.19) * 1.42);
  s.surf(24, 6, (u, k, p) => { const r = k * 0.174; p.set(Math.sin(u * TAU) * r, heap(r) - 0.01, Math.cos(u * TAU) * r); }, { color: 0x140614, rough: 0.8 });
  const n = 270;
  for (let i = 0; i < n; i++) {
    const r = 0.172 * Math.sqrt((i + 0.5) / n), a = i * 2.39996 + rng.range(-0.12, 0.12), y = heap(r) + rng.range(-0.004, 0.004);
    const slope = 0.086 * Math.sin((r / 0.19) * 1.42) * (1.42 / 0.19);
    const rare = rng.next();
    s.bead([Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(a) * slope + rng.range(-0.3, 0.3), 1, Math.cos(a) * slope + rng.range(-0.3, 0.3)], rng.range(0.0118, 0.0138), {
      color: rare < 0.03 ? 0x6f7d2a : rare < 0.1 ? 0x641634 : rng.pick([0x2a0d30, 0x321037, 0x220a2c]), tint: 0xb79ad0, sheen: 0.65, rough: 0.3,
      paint: (p) => p.mix(0x7d6a9c, 0.42 * smoothstep(0.35, 0.8, noise(p.x * 160, p.y * 160, p.z * 160))),
    }, { rows: 2, reach: 1.5 });
  }
  // A spray cut from the palm, with a leaflet laid across.
  s.tube([[-0.05, 0.4, 0.05], [0.02, 0.437, 0.03], [0.1, 0.428, 0.012], [0.165, 0.38, 0]], (t) => 0.004 - t * 0.0018, { color: 0x9c8a3a, rough: 0.7 }, { seg: 6 });
  for (let i = 0; i < 16; i++) s.bead([lerp(-0.04, 0.15, i / 15), 0.418 + 0.012 * Math.sin(i * 0.4) - 0.03 * (i / 15) ** 2 + 0.004, 0.036 - i * 0.002 + (i % 2 ? 0.012 : -0.012)], [0, 0.6, i % 2 ? 1 : -1], 0.0115, { color: 0x2a0d30, tint: 0xb79ad0, sheen: 0.65, rough: 0.3 }, { reach: 2.6, rows: 4 });
  s.push(-0.1, 0.405, -0.05, 1.2, 0.9).blade(0.24, 0.05, green, { bend: 0.5, cup: 0.35, nv: 8 }).pop();
  s.push(-0.085, 0.4, -0.055, 1.25, 1.5).blade(0.2, 0.045, { ...green, color: 0x46a33f }, { bend: 0.6, cup: 0.35, nv: 8 }).pop();
  return solidOnly(s, { reach: 0.024 });
}

// ---------------------------------------------------------------- gelo

export function gelo(v: number): Model {
  const s = new Sculpt(), c = new Sculpt(), rng = new Rng(53 + v * 7);
  // Wet burlap, folded over itself, sagging at the edges.
  const jute: Skin = { color: 0xa98654, tint: 0x5d4526, rough: 0.55, det: D.cloth, amt: 0.9 };
  const wet = (p: Vtx) => p.mix(0x4a3520, 0.7 * smoothstep(0.42, 0.62, noise(p.x * 9, p.z * 9, 3)));
  for (const [y, k, rot] of [[0.006, 1, 0], [0.022, 0.955, 0.05]] as const) {
    s.push(0, 0, 0, 0, rot).rbox(0, y - 0.004, 0, 0.5 * k, 0.022, 0.355 * k, 0.01, { ...jute, paint: wet }, {
      round: 1, div: [14, 1, 10],
      warp: (p) => {
        const e = Math.max(Math.abs(p.x) / 0.25, Math.abs(p.z) / 0.178);
        p.x += 0.008 * noise(p.z * 30, y * 90);
        p.z += 0.008 * noise(p.x * 30, 5 + y * 90);
        if (p.y > 0) p.y += 0.008 * (noise(p.x * 22, p.z * 22, y * 50) - 0.3) - 0.004 * smoothstep(0.85, 1, e);
      },
    }).pop();
  }
  for (let i = 0; i < 44; i++) {
    const x = (i / 43 - 0.5) * 0.47, k = i % 2 ? 1 : -1;
    s.tube([[x, 0.006, k * 0.176], [x + rng.range(-0.008, 0.008), 0.002, k * rng.range(0.186, 0.194)]], 0.0013, { color: 0x8f6f42, rough: 1 }, { seg: 3, caps: false });
  }

  const bar = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, k: number) => {
    c.push(x, y, z, 0, yaw);
    const melt = (p: THREE.Vector3) => {
      const m = 0.012 * (noise(p.x * 13 + k, p.y * 13, p.z * 13) - 0.5);
      p.x += Math.sign(p.x) * m;
      p.y += p.y > 0 ? m * 1.2 - 0.006 * (Math.abs(p.x) / w) : 0;
      p.z += Math.sign(p.z) * m;
    };
    const opts = { round: 2, div: [6, 2, 4] as V3, warp: melt };
    const skin: Skin = { color: 0x8fd4fa, alpha: 0.16, rough: 0.05, sheen: 0.6, tint: 0xe8f8ff };
    // Far faces, frozen heart, cracks, then near faces.
    c.rbox(0, 0, 0, w, h, d, 0.016, { ...skin, color: 0x3fa6e6, alpha: 0.46 }, opts);
    c.ell(0, h * 0.5, 0, w * 0.4, h * 0.27, d * 0.28, { color: 0xffffff, alpha: 0.42, rough: 1, paint: (p) => { p.a = 0.36 * smoothstep(0.3, 0.8, noise(p.x * 26, p.y * 26, p.z * 26)); } }, { seg: 16 });
    for (let i = 0; i < 7; i++) {
      const cx = rng.range(-0.38, 0.38) * w, cyy = h * rng.range(0.3, 0.7), cz = rng.range(-0.3, 0.3) * d;
      c.push(cx, cyy, cz, rng.range(0, 3), rng.range(0, 3), rng.range(0, 3));
      const spikes = 9, len = steps(spikes).map(() => rng.range(0.25, 1) * h * 0.5);
      len[spikes] = len[0];
      c.grid(steps(spikes), [0, 0.5, 1], (u, t, p, i2) => p.set(Math.cos(u * TAU) * len[i2] * t, Math.sin(u * TAU) * len[i2] * t, 0.006 * Math.sin(u * 19) * t), { color: 0xffffff, rough: 0.2, paint: (p) => { p.a = 0.75 * (1 - p.v) + 0.06; } }, 'both');
      c.pop();
    }
    for (let i = 0; i < 16; i++) c.bead([rng.range(-0.42, 0.42) * w, h * rng.range(0.15, 0.85), rng.range(-0.4, 0.4) * d], [0, 1, 0], rng.range(0.0015, 0.004), { color: 0xffffff, alpha: 0.7, rough: 0.1 }, { reach: 3, rows: 3, seg: 6 });
    c.rbox(0, 0, 0, w, h, d, 0.016, skin, opts);
    c.pop();
  };
  bar(-0.005, 0.034, 0, 0.45, 0.135, 0.285, 0.03, 1 + v);
  bar(0.03, 0.166, -0.012, 0.32, 0.12, 0.2, -0.2, 5 + v);
  chips(s, rng, 16, 0.008, 0.02, () => [rng.range(-0.22, 0.22), 0.042, rng.sign() * rng.range(0.145, 0.165)]);
  for (let i = 0; i < 40; i++) {
    const a = rng.range(0, TAU);
    s.bead([Math.cos(a) * rng.range(0.225, 0.245), 0.036, Math.sin(a) * 0.165], [0, 1, 0], rng.range(0.002, 0.006), { color: 0xcfeaff, rough: 0.03 }, { seg: 7, rows: 2 });
  }
  return { parts: [{ geo: s.build({ reach: 0.02 }) }, { geo: c.build({ ao: 0 }), clear: true }] };
}

// ---------------------------------------------------------------- frutas

function pineapple(s: Sculpt, rng: Rng, r: number, h: number) {
  s.ell(0, h / 2, 0, r, h / 2, r, { color: 0xc8801c, rough: 0.6 }, { seg: 18, rows: 12 });
  const n = 72;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, k = Math.sqrt(1 - y * y), a = i * 2.39996;
    const d: V3 = [Math.cos(a) * k, y * 1.0, Math.sin(a) * k];
    s.aim([d[0] * r * 0.985, h / 2 + (y * h) / 2 * 0.985, d[2] * r * 0.985], [d[0] / r, y / (h / 2), d[2] / r], [0, 1, 0.01]);
    const w = r * 0.28;
    s.grid(steps(4), [0, 0.7, 1], (u, t, p) => p.set(Math.cos(u * TAU) * w * (1 - t), Math.sin(u * TAU) * w * 1.15 * (1 - t), 0.011 * t), { color: rng.pick([0xf0a81e, 0xe8971a, 0xd98a1c]), rough: 0.45, flat: true, paint: (p) => p.mix(0x6d4a14, smoothstep(0.6, 1, p.v) * 0.8).mix(0x5c7a22, y * 0.3) }, 'keep').pop();
  }
  for (let i = 0; i < 24; i++) {
    const k = i / 24, a = i * 2.39996;
    s.push(Math.cos(a) * 0.012, h * 0.97, Math.sin(a) * 0.012, 0, a + Math.PI / 2).push(0, 0, 0, lerp(1.05, 0.08, k)).blade(lerp(0.07, 0.125, k), 0.022, { color: rng.pick([0x3f7f3a, 0x4f9344, 0x2f6b38]), tint: 0xb9cf8a, rough: 0.5 }, { bend: lerp(0.5, 0.25, k), cup: 0.5, nu: 2, nv: 5, shape: (t) => (1 - t) ** 0.6 }).pop().pop();
  }
}

function bananas(s: Sculpt, rng: Rng, n: number, len: number) {
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1) - 0.5;
    s.push(k * 0.055, 0, Math.abs(k) * -0.012, 0, k * 0.55, 0).push(0, 0, 0, rng.range(-0.06, 0.06));
    const r = curve([0, 0.007], [0.1, 0.011], [0.25, 0.0168], [0.6, 0.0175], [0.88, 0.0125], [0.95, 0.007], [1, 0.0065]);
    s.tube(steps(6).map((t): V3 => [0, len * (0.16 * Math.sin(t * Math.PI) + 0.1 * (1 - t)), t * len - len * 0.1]), r, {
      color: 0xffcf24, tint: 0x7a4d12, rough: 0.42, det: D.grain, amt: 0.25,
      paint: (p) => p.mix(0x9fb52e, (1 - smoothstep(0.05, 0.25, p.v)) * 0.75).mix(0x35220f, smoothstep(0.955, 0.985, p.v)).mix(0x6b4312, 0.5 * smoothstep(0.7, 0.78, noise(p.x * 90, p.y * 90, p.z * 30))),
    }, { seg: 6, n: 14 });
    s.pop().pop();
  }
  s.ell(0, len * 0.1, -len * 0.1, 0.034, 0.017, 0.02, { color: 0x6d6a24, tint: 0x3a2c10, rough: 0.8, det: D.straw, amt: 0.6 }, { seg: 10 });
}

export function frutas(v: number): Model {
  const s = new Sculpt(), rng = new Rng(733 + v * 19);
  const W = 0.55, Z = 0.39, H = 0.205;
  const plank = () => wood(rng.pick([0xd9b07a, 0xcfa066, 0xe2bd88]), 0x7d4f26, 0.8);
  s.rbox(0, 0.012, 0, W - 0.03, 0.01, Z - 0.03, 0.002, { color: 0x4a2f18, rough: 1 }, { round: 1 });
  for (let i = 0; i < 5; i++) s.rbox((i - 2) * 0.108, 0, 0, 0.082, 0.012, Z - 0.02, 0.002, { ...plank(), turn: true }, { round: 1 });
  for (let j = 0; j < 3; j++) for (const k of [1, -1]) {
    const y = 0.014 + j * 0.066, h = 0.054, tilt = rng.range(-0.008, 0.008);
    s.push(0, y, k * (Z / 2 - 0.006), 0, 0, tilt).rbox(0, 0, 0, W, h, 0.012, 0.0025, plank(), { round: 1 }).pop();
    s.push(k * (W / 2 - 0.006), y, 0, tilt).rbox(0, 0, 0, 0.012, h, Z - 0.026, 0.0025, plank(), { round: 1 }).pop();
    for (const x of [1, -1]) for (const q of [0.014, 0.04]) s.bead([x * (W / 2 - 0.024), y + q, k * (Z / 2 + 0.0005)], [0, 0, k], 0.0035, { color: 0x77797c, rough: 0.4, metal: 0.8 }, { seg: 6, rows: 2 });
  }
  for (const x of [1, -1]) for (const z of [1, -1]) s.rbox(x * (W / 2 - 0.024), 0.006, z * (Z / 2 - 0.024), 0.026, H - 0.006, 0.026, 0.003, { ...wood(0xb98850), turn: true }, { round: 1 });
  for (const a of [0, Math.PI]) s.push(0, 0, 0, 0, a).push(0, 0.107, Z / 2 + 0.0012).decal('frutas', 0.36, 0.05, { alpha: 0, rough: 0.8 }).pop().pop();
  // Straw bedding hides the crate's inside.
  s.surf(20, 14, (a, b, p) => p.set((a - 0.5) * (W - 0.03), 0.155 + 0.018 * noise(a * 14, b * 10), (0.5 - b) * (Z - 0.03)), { color: 0xc9a457, tint: 0x6b4a1e, rough: 1, det: D.straw, amt: 1 }, 'keep');

  s.push(-0.115, 0.17, 0.055, 0.12, 0.3, 0.62);
  pineapple(s, rng, 0.064, 0.165);
  s.pop();
  if (v % 2 === 0) {
    s.push(0.185, 0.155, -0.11, -0.1, 0, -0.12);
    pineapple(s, rng, 0.05, 0.13);
    s.pop();
  }
  // Cupuaçu: brown felted ovals, one of them open.
  const felt: Skin = { color: 0x7b4a22, tint: 0xc08a4c, rough: 0.95, sheen: 0.5, det: D.grain, amt: 0.6 };
  for (const [x, y, z, yaw, L] of [[-0.02, 0.215, -0.1, 0.4, 0.098], [-0.185, 0.2, -0.105, 1.35, 0.085]] as const) {
    s.push(x, y, z, 0, yaw).ell(0, 0, 0, L, 0.057, 0.057, felt, { seg: 16, rows: 12 }).tube([[L * 0.96, 0, 0], [L + 0.018, 0.006, 0]], 0.0065, { color: 0x4a3216, rough: 0.9 }, { seg: 6 }).pop();
  }
  s.push(0.06, 0.232, 0.085, -0.45, -0.3);
  s.ell(0, 0, 0, 0.078, 0.056, 0.056, felt, { seg: 18, rows: 8, v0: 0, v1: 0.5 });
  s.lathe([[0.056, 0], [0.0555, 0.003], [0.049, 0.002]], 26, { color: 0x9a6a3a, rough: 0.8 });
  s.push(0, 0, 0, 0, 0, 0, [1.4, 1, 1]).surf(22, 5, (u, k, p) => { const r = 1 - k; p.set(Math.sin(u * TAU) * r * 0.05, 0.004 + 0.012 * (1 - r * r) + 0.006 * noise(u * 14, r * 7), Math.cos(u * TAU) * r * 0.05); }, { color: 0xfff4d6, tint: 0xe8c98e, rough: 0.35, det: D.grain, amt: 0.5 }, 'keep').pop();
  for (let i = 0; i < 6; i++) s.ell(Math.cos(i * 1.05) * 0.036, 0.014, Math.sin(i * 1.05) * 0.024, 0.011, 0.007, 0.0085, { color: 0x6d3a1a, rough: 0.35 }, { seg: 8 });
  s.pop();
  s.push(0.15, 0.225, 0.045, 0.1, -0.5, 0.06);
  bananas(s, rng, 6, 0.17);
  s.pop();
  s.push(0.06, 0.24, -0.09, 0.15, 2.4, -0.1);
  bananas(s, rng, 5, 0.155);
  s.pop();
  // Tucumã: glossy orange-green stone fruit with a woody beak.
  for (let i = 0; i < 17; i++) {
    const front = i < 9;
    const x = front ? lerp(-0.23, 0.235, i / 8) : lerp(-0.23, 0.13, (i - 9) / 7), z = front ? 0.135 + 0.022 * Math.sin(i * 2.3) : -0.155 + 0.012 * Math.sin(i * 1.7);
    const c = rng.pick([0xf08a18, 0xe8a01e, 0xc9a22a, 0xea6f14]);
    s.push(x, 0.186 + rng.range(0, 0.012), z, rng.range(-0.9, 0.9), rng.range(0, 6), rng.range(-0.9, 0.9));
    s.ell(0, 0, 0, 0.0235, 0.027, 0.0235, { color: c, rough: 0.2, paint: (p) => p.mix(0x6f9a2c, 0.75 * smoothstep(0.35, 0.8, noise(p.x * 34, p.y * 34, p.z * 34))) }, { seg: 12 });
    s.lathe([[0.011, 0.0235], [0.0075, 0.029], [0, 0.0345]], 7, { color: 0x4a2c12, rough: 0.8 });
    s.pop();
  }
  // A couple of leaves as garnish.
  s.push(-0.21, 0.205, 0.125, 1.1, -0.9).blade(0.12, 0.05, plastic(0x2f8a3a, 0.45), { bend: 0.6 }).pop();
  s.push(0.235, 0.205, 0.0, 1.0, 1.4).blade(0.11, 0.05, plastic(0x46a33f, 0.45), { bend: 0.7 }).pop();
  return { ...solidOnly(s, { reach: 0.03 }), tied: 0.3 };
}
