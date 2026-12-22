/** Alegoria "Arara Vermelha": scarlet macaw with spread, beating wings on a jungle float. */
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { blink, floatBase, flower, goldSequins, jewel, leaf, plume, streamer } from './festival';
import { GOLD, wood, type Model, type Rig } from './model';
import { bone, ellipsoid, hit, smin, type Field } from './sdf';
import { D, scaled, Sculpt, star, steps, type Skin, type V3 } from './sculpt';

const DECK = 0.15;
const RED = 0xd8101a, DEEP = 0x8f0812, YELLOW = 0xffc414, BLUE = 0x1258d8, NAVY = 0x08246e, GREEN = 0x1c9c4a;
const SHOULDER: V3 = [0.17, 1.2, -0.03];
const EYE: V3 = [0.128, 1.487, 0.235];
const EYE_R = 0.043;

const bodyF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.83, 0.02, 0.235, 0.36, 0.225);
  d = smin(d, ellipsoid(x, y, z, 0, 1.11, 0.06, 0.215, 0.24, 0.205), 0.15);
  d = smin(d, ellipsoid(x, y, z, 0, 1.45, 0.11, 0.18, 0.185, 0.205), 0.14);
  d = smin(d, ellipsoid(x, y, z, 0.075, 1.4, 0.19, 0.105, 0.12, 0.11), 0.06);
  d = smin(d, bone(x, y, z, 0, 0.66, -0.08, 0, 0.44, -0.3, 0.15, 0.08), 0.12);
  d = smin(d, ellipsoid(x, y, z, 0.17, 1.16, -0.02, 0.1, 0.14, 0.13), 0.1);
  return smin(d, bone(x, y, z, 0.115, 0.62, 0.06, 0.12, 0.42, 0.06, 0.1, 0.062), 0.07);
};

const beakF: Field = (x, y, z) => {
  x *= 1.35;
  let d = bone(x, y, z, 0, 1.45, 0.27, 0, 1.475, 0.39, 0.105, 0.088);
  d = smin(d, bone(x, y, z, 0, 1.475, 0.39, 0, 1.4, 0.495, 0.088, 0.062), 0.03);
  d = smin(d, bone(x, y, z, 0, 1.4, 0.495, 0, 1.29, 0.525, 0.062, 0.034), 0.03);
  return smin(d, bone(x, y, z, 0, 1.29, 0.525, 0, 1.205, 0.5, 0.034, 0.007), 0.02);
};

function buildBody(): Sculpt {
  const s = new Sculpt(), rng = new Rng(21);
  floatBase(s, 1.3, 1.36, DECK, 'pArara', 0x0f4fc4, 0xffb81c, 23);

  // Plumage: scalloped feathers wrap the body; the seam of the pattern hides under the back plumes.
  s.field(bodyF, [-0.34, 0.32, -0.42], [0.34, 1.68, 0.36], 0.0265, {
    color: RED, tint: DEEP, rough: 0.55, sheen: 0.3, det: D.scales, amt: 0.75, cell: 0.05,
    paint: (p) => {
      p.dx = (Math.atan2(p.x, p.z) / TAU) * 26;
      p.dy = -p.y * 21;
      const x = Math.abs(p.x);
      p.mix(0xff4a1c, 0.45 * smoothstep(0.2, 0.3, p.z) * smoothstep(1.25, 1.0, p.y)).mix(BLUE, smoothstep(0.62, 0.5, p.y) * smoothstep(-0.02, -0.12, p.z));
      p.tint(DEEP);
      if (p.y < 0.6 && p.z < -0.05) p.tint(NAVY);
      // Bare white cheek around the eye.
      const face = Math.hypot((p.y - 1.425) / 0.125, (p.z - 0.235) / 0.115);
      const f = smoothstep(1.05, 0.9, face) * smoothstep(0.05, 0.075, x);
      p.mix(0xfff6ea, f);
      p.amt *= 1 - f;
    },
  });
  // Beak: ivory hook with a dark cutting edge, black lower mandible, tongue.
  s.field(beakF, [-0.12, 1.17, 0.16], [0.12, 1.6, 0.6], 0.0165, {
    color: 0xfff0cf, tint: 0xd9b57a, rough: 0.14, det: D.grain, amt: 0.3,
    paint: (p) => p.mix(0x17141a, Math.max(smoothstep(1.385, 1.35, p.y) * smoothstep(0.47, 0.4, p.z), smoothstep(1.27, 1.22, p.y))).mix(0xe0b98a, 0.5 * smoothstep(1.52, 1.57, p.y)),
  });
  s.push(0, 1.335, 0.27, 0.42);
  s.ell(0, 0, 0.045, 0.062, 0.05, 0.095, { color: 0x17151b, rough: 0.16 }, { seg: 14 });
  s.ell(0, 0.036, 0.06, 0.03, 0.02, 0.07, { color: 0x4a2230, rough: 0.25 }, { seg: 10 });
  s.pop();
  s.twin(() => {
    s.eye(EYE, EYE_R, [0.8, 0.08, 0.6], { iris: 0xffe066, rim: 0x5a3a08, white: 0x2a1a10, pupil: 0.4, size: 0.95, glow: 0.8, hot: 1 });
    s.bead([0.045, 1.535, 0.315], [0.5, 0.6, 0.6], 0.0085, { color: 0x1a1512, rough: 0.6 }, { seg: 8, rows: 2 });
    // Fine rows of facial feathers.
    for (let r = 0; r < 4; r++) {
      const pts = steps(6).map((t): V3 => {
        const y = 1.43 - r * 0.028 - 0.018 * Math.sin(t * Math.PI), z = 0.17 + t * 0.12, d = hit(bodyF, [0, y, z], 1, 0, 0, 0.35);
        return [d + 0.001, y, z];
      });
      s.tube(pts, 0.0038, { color: r % 2 ? 0x1a1a1f : RED, rough: 0.7 }, { seg: 5, n: 14 });
    }
    // Feathered thighs and grey claws around the log.
    s.push(0.12, 0.43, 0.06);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      s.push(Math.sin(a) * 0.05, 0.05, Math.cos(a) * 0.05, 0, a).push(0, 0, 0, Math.PI - 0.28).blade(0.17, 0.07, { color: i % 2 ? RED : 0xf0321c, tint: 0xffa08a, rough: 0.55 }, { nu: 2, nv: 5, bend: -0.5 }).pop().pop();
    }
    s.pop();
    const claw: Skin = { color: 0x5a5a64, tint: 0x2a2a30, rough: 0.5, det: D.scales, amt: 0.7, rep: [8, 10], cell: 0.014 };
    s.tube([[0.12, 0.44, 0.06], [0.122, 0.34, 0.075]], 0.026, claw, { seg: 10, n: 2 });
    for (const [dx, dz] of [[-0.035, 1], [0.0, 1.1], [0.037, 1], [0.005, -0.85]]) {
      s.tube([[0.122 + dx * 0.4, 0.345, 0.075], [0.122 + dx, 0.355, 0.06 + dz * 0.055], [0.122 + dx * 1.2, 0.315, 0.05 + dz * 0.098], [0.122 + dx * 1.2, 0.262, 0.045 + dz * 0.106]], (t) => 0.02 - t * 0.007, claw, { seg: 8, n: 12 });
      s.tube([[0.122 + dx * 1.2, 0.272, 0.045 + dz * 0.106], [0.122 + dx * 1.22, 0.235, 0.045 + dz * 0.103], [0.122 + dx * 1.2, 0.205, 0.045 + dz * 0.082]], (t) => 0.0125 * (1 - t) ** 0.7 + 0.001, { color: 0x15151a, rough: 0.12 }, { seg: 7, n: 7 });
    }
  });

  // Mossy log with bromeliads and vines.
  s.tube([[-0.56, 0.235, 0.0], [-0.2, 0.262, 0.05], [0.2, 0.258, 0.05], [0.56, 0.225, 0.015]], (t) => 0.082 + 0.01 * Math.sin(t * 21) + 0.006 * Math.sin(t * 50), { ...wood(0x8a5a33, 0x33190a, 1), turn: true, paint: (p) => p.mix(0x4f8a2c, 0.75 * smoothstep(0.35, 0.85, p.ny + 0.35 * Math.sin(p.x * 25) * Math.cos(p.z * 40))) }, { seg: 14, n: 30 });
  s.twin((side) => {
    s.push(0.562, 0.226, 0.015, 0, Math.PI / 2 - 0.1).lathe([[0.07, 0], [0.066, 0.006], [0.03, 0.004], [0, 0.006]], 16, { color: 0xd9a866, tint: 0x8a5a2c, rough: 0.8, det: D.grain, amt: 0.6 }).pop();
    s.push(side > 0 ? 0.43 : 0.47, 0.3, side > 0 ? -0.04 : 0.02);
    for (let i = 0; i < 12; i++) s.push(0, 0, 0, 0, i * 2.4).push(0, 0, 0.01, lerp(0.3, 1.15, i / 11)).blade(lerp(0.17, 0.23, i / 11), 0.044, { color: i < 4 ? 0xff3b6a : i % 2 ? GREEN : 0x2fae4c, tint: 0xd6f08a, rough: 0.4 }, { nu: 2, nv: 5, bend: 0.6, cup: 0.5, shape: (t) => (1 - t) ** 0.5 }).pop().pop();
    s.pop();
    for (let i = 0; i < 9; i++) {
      const a = lerp(-0.4, 2.7, i / 8);
      s.push(0.4 + 0.17 * Math.sin(a), DECK, -0.12 + 0.42 * Math.cos(a), 0, a + rng.range(-0.2, 0.2)).push(0, 0, 0, 0.45);
      leaf(s, rng.range(0.2, 0.34), rng.range(0.09, 0.13), rng.pick([0x1f7a3a, 0x2f9a45, 0x15603a, 0x5aa832]), rng.range(0.7, 1.2));
      s.pop().pop();
    }
    for (let i = 0; i < 4; i++) {
      s.push(0.3 + 0.09 * i, DECK + 0.06, 0.42 - 0.16 * i, -0.6, 0.35 * i);
      flower(s, 0.062, [0xff4f8a, 0xffffff, 0xff8a1a, 0xffd23c][i], 0xffc21c, 6);
      s.pop();
    }
  });

  // Back plumes running into the long tail.
  for (let r = 0; r < 6; r++) for (const x of r % 2 ? [-0.05, 0.05] : [-0.09, 0, 0.09]) {
    const y = 1.3 - r * 0.125, d = hit(bodyF, [x, y, 0], 0, 0, -1, 0.5);
    s.push(x, y, -d + 0.012, 0, Math.PI).push(0, 0, 0, Math.PI - 0.14, 0, x * -1.2);
    plume(s, 0.2, 0.1, r > 3 ? NAVY : DEEP, r > 3 ? 0x35a0ff : r > 2 ? YELLOW : 0xf0241c, { bend: -0.2, nv: 5, cut: 0.4 });
    s.pop().pop();
  }
  for (let i = 0; i < 11; i++) {
    const k = i / 10 - 0.5, L = 0.74 - Math.abs(k) * 0.44;
    s.push(k * 0.11, 0.5 - Math.abs(k) * 0.02, -0.25, 0, Math.PI - k * 0.5).push(0, 0, 0, Math.PI - 1.06 + Math.abs(k) * 0.12);
    plume(s, L, 0.092, Math.abs(k) > 0.28 ? NAVY : DEEP, Math.abs(k) > 0.28 ? 0x2f86ff : 0xf0241c, { bend: -0.22, nv: 9, cut: 0.32, sway: 0.25, phase: i * 0.11 });
    s.pop().pop();
  }

  // Festival dressing: tiara, crest, necklace.
  for (let i = 0; i < 9; i++) {
    const k = i / 8 - 0.5;
    s.push(k * 0.13, 1.6 - Math.abs(k) * 0.05, 0.03 - Math.abs(k) * 0.04, -0.5, 0, -k * 1.5);
    plume(s, 0.26 - Math.abs(k) * 0.12, 0.06, [DEEP, NAVY, 0x0b5f3e][i % 3], [YELLOW, 0x35c8f0, 0xffc414][i % 3], { bend: -0.5, nv: 6, sway: 0.3, phase: i * 0.2 });
    s.pop();
  }
  for (let i = -6; i <= 6; i++) {
    const a = i * 0.19, e = 0.72, d: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], o: V3 = [0, 1.45, 0.08], t = hit(bodyF, o, ...d, 0.5) + 0.003;
    s.bead([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], d, i % 2 ? 0.0115 : 0.016, i % 2 ? GOLD : { color: i % 4 ? 0x18d08a : 0x35c8f0, rough: 0.05, glow: 0.25, pulse: 0.4, phase: i * 0.1 }, { seg: 8 });
  }
  const chest = (a: number, y: number): { p: V3; d: V3 } => {
    const o: V3 = [0, y, 0.03], t = hit(bodyF, o, Math.sin(a), 0, Math.cos(a), 0.5) + 0.004;
    return { p: [Math.sin(a) * t, y, 0.03 + Math.cos(a) * t], d: [Math.sin(a), 0.1, Math.cos(a)] };
  };
  for (const [y0, dip, n, r] of [[1.25, 0.1, 15, 0.0135], [1.25, 0.18, 19, 0.0155]] as const) for (let i = 0; i < n; i++) {
    const a = lerp(-1.35, 1.35, i / (n - 1)), { p, d } = chest(a, y0 - dip * Math.cos(a * 1.1));
    s.bead(p, d, r, i % 3 === 1 ? { color: 0x18d08a, rough: 0.06, glow: 0.2, pulse: 0.4, phase: i * 0.17 } : GOLD, { seg: 8 });
  }
  {
    const { p, d } = chest(0, 1.035);
    s.aim(p, d).puff(scaled(star(12, 0.74, 2), 0.088), 0.014, goldSequins, { rings: 3, skirt: 0.02 });
    s.push(0, 0, 0.012);
    jewel(s, 0.04, 0x2f8dff, 0.4, 12);
    s.pop().pop();
  }
  for (let i = 0; i < 7; i++) streamer(s, [(i - 3) * 0.12, DECK + 0.1, -0.05], [0, 0, -1], 0.0001 + 0.12, 0.034, [RED, YELLOW, BLUE, 0xffffff][i % 4], i * 0.21);
  return s;
}

/** One wing around its shoulder. `side` mirrors it; feathers are layered on both faces. */
function buildWing(side: 1 | -1): Sculpt {
  const s = new Sculpt();
  s.push(0, 0, 0, 0, 0, 0, [side, 1, 1]);
  const elbow: V3 = [0.17, 0.13, -0.03], wrist: V3 = [0.36, 0.33, 0], hand: V3 = [0.46, 0.41, 0.02];
  const joints: V3[] = [[0, 0, 0], elbow, wrist, hand];
  const arm = (t: number): V3 => {
    const q = clamp(t) * 3, i = Math.min(2, Math.floor(q)), f = q - i;
    return [0, 1, 2].map((c) => lerp(joints[i][c], joints[i + 1][c], f)) as V3;
  };
  /** Direction of the feathers: down by the body, fanning up and out at the tip. */
  const angle = (t: number) => 0.12 + 1.05 * smoothstep(0, 0.68, t) + 1.32 * smoothstep(0.55, 1, t);
  const put = (t: number, drop: number, z: number, lean: number, f: () => void) => {
    const [x, y, az] = arm(t), a = angle(t);
    s.push(x + Math.sin(a) * drop, y - Math.cos(a) * drop, az + z, 0, 0, Math.PI + a).push(0, 0, 0, lean);
    f();
    s.pop().pop();
  };
  const n1 = 21;
  for (let i = 0; i < n1; i++) {
    const t = i / (n1 - 1), L = lerp(0.42, 0.545, smoothstep(0, 0.7, t)) * (1 - 0.1 * smoothstep(0.85, 1, t));
    put(t, 0.02, -0.012 - 0.0022 * i, 0.02, () => plume(s, L, 0.112, NAVY, BLUE, { mid: i < 9 ? 0x0f7a8a : NAVY, bend: 0.32, cut: i < 9 ? 0.42 : 0.34, nv: 8 }));
  }
  for (const face of [1, -1]) {
    const row = (n: number, L: number, w: number, drop: number, z: number, root: number, tip: number, cut: number) => {
      for (let i = 0; i < n; i++) put(i / (n - 1), drop, face > 0 ? z : -0.05 - z, face * 0.09, () => plume(s, L * lerp(0.86, 1.08, i / (n - 1)), w, root, tip, { bend: 0.25 * face, nv: 4, cut }));
    };
    row(18, 0.255, 0.092, 0.015, 0.012, 0x0f7a3c, 0x23b8c8, 0.62);
    row(17, 0.185, 0.086, 0.005, 0.028, 0xf0a010, YELLOW, 0.4);
    row(16, 0.118, 0.08, -0.004, 0.043, DEEP, 0xf0241c, 0.4);
  }
  // Leading edge: feathered arm studded with jewels.
  s.tube([[-0.05, -0.04, 0], [0.05, 0.05, -0.02], elbow, wrist, hand, [0.5, 0.45, 0.02]], (t) => 0.058 * (1 - t) + 0.024, { color: RED, tint: DEEP, rough: 0.55, sheen: 0.3, det: D.scales, amt: 0.75, rep: [8, 16], cell: 0.045 }, { seg: 14, n: 24 });
  for (let i = 0; i < 7; i++) {
    const p = arm(0.12 + i * 0.14), r = 0.052 * (1 - i / 7) + 0.026;
    for (const face of [1, -1]) s.push(p[0], p[1] + 0.012, p[2] + face * r, 0, face > 0 ? 0 : Math.PI), jewel(s, 0.0155, i % 2 ? 0x18d08a : 0xffffff, i * 0.15), s.pop();
  }
  return s;
}

function buildLids(): Sculpt {
  const l = new Sculpt(), r = EYE_R * 1.07;
  l.twin(() => l.push(EYE[0], 0, 0).grid(steps(12, -0.5, 1.55), steps(6, 0.95, 2.7), (b, e, p) => p.set(Math.sin(b) * r, Math.cos(b) * Math.sin(e) * r, Math.cos(b) * Math.cos(e) * r), { color: 0xffe9dc, rough: 0.6, paint: (p) => p.mix(0x3a2018, smoothstep(1.2, 1.05, p.v)) }).pop());
  return l;
}

function flap(rig: Rig, time: number): void {
  const { wingL, wingR, lids } = rig.parts;
  // Two lazy beats, then a held display.
  const beat = Math.sin(time * 2.6) * (0.35 + 0.65 * Math.max(0, Math.sin(time * 0.65)));
  wingL.rotation.set(0.05 * beat, -0.16 * beat - 0.06, 0.11 * beat);
  wingR.rotation.set(0.05 * beat, 0.16 * beat + 0.06, -0.11 * beat);
  lids.rotation.x = 1.45 * blink(time, 3.3);
}

export function alegoriaArara(): Model {
  const wing = { ao: 0.7, reach: 0.045 };
  return {
    parts: [
      { geo: buildBody().build({ reach: 0.05, ao: 0.85 }) },
      { geo: buildWing(1).build(wing), name: 'wingL', pos: SHOULDER },
      { geo: buildWing(-1).build(wing), name: 'wingR', pos: [-SHOULDER[0], SHOULDER[1], SHOULDER[2]] },
      { geo: buildLids().build({ ao: 0 }), name: 'lids', pos: [0, EYE[1], EYE[2]] },
    ],
    animate: flap,
  };
}
