/**
 * The two festival oxen. Same loving construction, opposite souls: Garantido is white velvet, a red heart and a flower
 * garland; Caprichoso is black velvet, a blue star and jewels. Body, head and eyelids are separate meshes so the head
 * can sway to the drums and the eyes can blink.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { blink, flower, goldSequins, jewel, streamer } from './festival';
import type { LabelName } from './labels';
import { GOLD, rope, satin, sequins, type Model, type Rig } from './model';
import { bone, carve, ellipsoid, hit, smin, type Field } from './sdf';
import { D, heart, noise, scaled, Sculpt, star, steps, type Skin, type V2, type V3 } from './sculpt';

interface Style {
  body: number;
  shade: number;
  /** Rim light of the velvet. */
  sheen: number;
  muzzle: number;
  nostril: number;
  blush: number;
  liner: number;
  iris: number;
  main: number;
  deep: number;
  pale: number;
  emblem: 'heart' | 'star';
  band: LabelName;
  name: LabelName;
  ribbons: number[];
  petals: number[];
  horn: number;
  stones: number[];
}

const GARANTIDO: Style = {
  body: 0xfffaf1, shade: 0xe6c9b4, sheen: 0xfff1dc, muzzle: 0xf7b3a8, nostril: 0xa8484a, blush: 0xffa89a, liner: 0x3a1c14, iris: 0x5a2c12,
  main: 0xd3121b, deep: 0x7a0710, pale: 0xfff4e6, emblem: 'heart', band: 'bordadoG', name: 'garantido',
  ribbons: [0xe0141c, 0xffffff, 0xffc21c, 0xe0141c, 0xffe9d2], petals: [0xe8202a, 0xffffff, 0xffb3b8, 0xffc21c, 0xe8202a], horn: 0xf6e6c2, stones: [0xff2a3a, 0xffffff],
};
const CAPRICHOSO: Style = {
  body: 0x111116, shade: 0x050507, sheen: 0x5f86e0, muzzle: 0x6d6779, nostril: 0x14121a, blush: 0x2a2c40, liner: 0xcfe0ff, iris: 0x7a4416,
  main: 0x0f4fc4, deep: 0x06246e, pale: 0xeaf3ff, emblem: 'star', band: 'bordadoC', name: 'caprichoso',
  ribbons: [0x1660e0, 0xffffff, 0x35b6ff, 0x0b3fae, 0xffc21c], petals: [0x2f7dff, 0xffffff, 0x6cc6ff, 0x1550d0, 0xffc21c], horn: 0xf1e8d6, stones: [0x2f8dff, 0xbfe6ff],
};

const outline = (st: Style, r: number): V2[] => scaled(st.emblem === 'heart' ? heart(34) : star(5, 0.47, 3), r);

/** Gold-sequin border following the emblem between two scales. */
function piping(s: Sculpt, st: Style, r0: number, r1: number, depth: number) {
  const a = outline(st, r0), b = outline(st, r1), n = a.length;
  s.grid(steps(n), steps(4), (_u, v, p, i) => {
    const [ax, ay] = a[i % n], [bx, by] = b[i % n];
    p.set(lerp(ax, bx, v), lerp(ay, by, v), 0.0008 + depth * Math.sin(Math.PI * v) ** 0.6);
  }, goldSequins, 'keep');
}

const bodyF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 1.0, -0.28, 0.385, 0.335, 0.64);
  d = smin(d, ellipsoid(x, y, z, 0.05, 1.04, -0.69, 0.3, 0.31, 0.285), 0.14);
  d = smin(d, ellipsoid(x, y, z, 0, 1.04, 0.14, 0.325, 0.325, 0.33), 0.14);
  d = smin(d, ellipsoid(x, y, z, 0, 1.36, 0.06, 0.125, 0.115, 0.18), 0.14);
  d = smin(d, bone(x, y, z, 0, 1.04, 0.2, 0, 1.15, 0.47, 0.27, 0.2), 0.12);
  return smin(d, ellipsoid(x, y, z, 0, 0.88, 0.38, 0.06, 0.2, 0.16), 0.12);
};

const headF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.075, 0.165, 0.182, 0.178, 0.205);
  d = smin(d, ellipsoid(x, y, z, 0, 0.175, 0.125, 0.145, 0.1, 0.125), 0.08);
  d = smin(d, bone(x, y, z, 0, 0.05, 0.24, 0, -0.032, 0.42, 0.142, 0.106), 0.09);
  d = smin(d, ellipsoid(x, y, z, 0.03, -0.055, 0.465, 0.108, 0.098, 0.096), 0.06);
  d = smin(d, bone(x, y, z, 0, -0.095, 0.16, 0, -0.125, 0.41, 0.095, 0.072), 0.07);
  d = smin(d, ellipsoid(x, y, z, 0.105, -0.02, 0.17, 0.088, 0.12, 0.125), 0.07);
  d = smin(d, ellipsoid(x, y, z, 0.112, 0.152, 0.262, 0.07, 0.034, 0.06), 0.05);
  d = smin(d, bone(x, y, z, 0, 0, -0.12, 0, 0.03, 0.08, 0.185, 0.16), 0.08);
  d = carve(d, ellipsoid(x, y, z, 0.146, 0.082, 0.3, 0.054, 0.052, 0.05), 0.04);
  return carve(d, ellipsoid(x, y, z, 0.062, -0.04, 0.565, 0.024, 0.016, 0.022), 0.022);
};

const TILT = 0.2;
const SIZE = 1.08;
const NECK: V3 = [0, 1.18, 0.43];
const EYE: V3 = [0.137, 0.083, 0.281];
const EYE_R = 0.0605;
/** Elevation of the resting upper lid. */
const LID = 0.98;

function buildHead(st: Style): Sculpt {
  const h = new Sculpt();
  const white = st.emblem === 'heart';
  const velvet: Skin = { color: st.body, tint: st.sheen, sheen: white ? 0.5 : 0.26, rough: 0.82, det: D.velvet, amt: 0.8 };
  h.push(0, 0, 0, TILT, 0, 0, SIZE);
  h.field(headF, [-0.26, -0.24, -0.34], [0.26, 0.32, 0.62], 0.0205, {
    ...velvet,
    paint: (p) => {
      const { ly: y, lz: z } = p, x = Math.abs(p.lx);
      p.mix(st.shade, 0.55 * smoothstep(0.02, -0.18, y) * (1 - smoothstep(0.3, 0.4, z)));
      const m = smoothstep(0.375, 0.445, z - y * 0.25 - x * 0.12);
      p.mix(st.muzzle, m);
      p.sheen *= 1 - 0.7 * m;
      p.rough = lerp(p.rough, 0.42, m);
      p.amt = lerp(p.amt, 0.25, m);
      p.mix(st.blush, 0.6 * (1 - smoothstep(0.02, 0.085, Math.hypot(x - 0.165, y + 0.035, (z - 0.27) * 0.8))));
      p.mix(st.nostril, 1 - smoothstep(0.012, 0.031, Math.hypot(x - 0.062, y + 0.04, (z - 0.557) * 0.8)));
      p.mix(st.liner, 0.75 * (1 - smoothstep(0.056, 0.07, Math.hypot(x - EYE[0], y - EYE[1], z - EYE[2]))));
    },
  });

  // Smile, following the muzzle.
  const smile = steps(16, -1, 1).map((k): V3 => {
    const a = k * 1.25, o: V3 = [0, -0.078, 0.44], dy = -0.36 + 0.34 * k * k, l = Math.hypot(1, dy);
    const d: V3 = [Math.sin(a) / l, dy / l, Math.cos(a) / l], t = hit(headF, o, ...d, 0.4) + 0.0005;
    return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  });
  h.tube(smile, (t) => 0.0052 * Math.sin(Math.PI * clamp(t, 0.06, 0.94)) ** 0.5, { color: st.nostril, rough: 0.5 }, { seg: 6, n: 40 });

  h.twin((side) => {
    h.eye(EYE, EYE_R, [0.5, 0.09, 0.86], { iris: st.iris, white: 0xfffaf2, pupil: 0.52, size: 0.88, hot: 0.9 });
    // Lower lid.
    h.tube(steps(8).map((t): V3 => {
      const b = lerp(-0.5, 1.4, t), e = -0.56 + 0.42 * (t * 2 - 1) ** 2, r = EYE_R * 1.01;
      return [EYE[0] + Math.sin(b) * r * 0.98, EYE[1] + Math.cos(b) * Math.sin(e) * r, EYE[2] + Math.cos(b) * Math.cos(e) * r];
    }), 0.0085, { ...velvet, color: white ? 0xf3cfc0 : 0x2a3350 }, { seg: 7, n: 18 });

    // Drooping ear, soft pink (or silver-blue) inside, with a tassel.
    h.push(0.165, 0.128, 0.07, 0.12, -0.25, -1.86);
    h.ell(0, 0.092, -0.006, 0.05, 0.102, 0.021, velvet, { seg: 16, rows: 14, warp: (p) => { const k = clamp((p.y + 0.102) / 0.204); p.x *= 0.72 + 0.62 * k * (1.25 - k); p.z += 0.02 * (p.x / 0.05) ** 2 - 0.03 * k * k; } });
    h.push(0, 0.012, 0.012).blade(0.165, 0.074, { color: white ? 0xf9b9ab : 0x3a4266, tint: st.body, rough: 0.8, sheen: 0.3, det: D.velvet, paint: (p) => p.mul(0.72 + 0.35 * Math.abs(p.u)) }, { bend: -0.34, cup: 0.34, nv: 8, shape: (t) => Math.sin(Math.PI * t ** 0.85) ** 0.6 }).pop();
    h.push(0, 0.185, -0.022, -0.2).bead([0, 0.012, 0], [0, 1, 0], 0.011, GOLD, { reach: 3 });
    for (let i = 0; i < 7; i++) h.tube([[0, 0.02, 0], [Math.sin(i * 0.9) * 0.012, 0.052, Math.cos(i * 0.9) * 0.012], [Math.sin(i * 0.9) * 0.015, 0.082, Math.cos(i * 0.9) * 0.014]], 0.0032, { ...satin(st.ribbons[i % 2 ? 0 : 1]), sway: 0.25 }, { seg: 4, n: 4 });
    h.pop().pop();

    // Lyre horns: ivory shaft, golden tip.
    const curve = new THREE.CatmullRomCurve3([[0.088, 0.206, 0.085], [0.158, 0.252, 0.07], [0.23, 0.314, 0.076], [0.265, 0.39, 0.112], [0.252, 0.462, 0.152], [0.232, 0.498, 0.172]].map((p) => new THREE.Vector3(...p)));
    const part = (a: number, b: number): V3[] => steps(9, a, b).map((t) => curve.getPoint(t).toArray() as V3);
    const rad = (t: number) => 0.041 * (1 - t) ** 0.72 + 0.0055;
    h.tube(part(0, 0.7), (t) => rad(t * 0.7) * (1 + 0.035 * Math.sin(t * 60) * (1 - t)), { color: st.horn, tint: 0xa98550, rough: 0.3, det: D.grain, amt: 0.3, paint: (p) => p.mix(0xc9a26a, 0.5 * (1 - smoothstep(0, 0.25, p.v))) }, { seg: 14, n: 30, caps: false });
    h.tube(part(0.69, 1), (t) => rad(0.69 + t * 0.31) * 1.06, { ...GOLD, rough: 0.18 }, { seg: 14, n: 14 });
    for (const t of [0.7, 0.735]) {
      const c = curve.getPoint(t), n = curve.getTangent(t);
      h.aim([c.x, c.y, c.z], [n.x, n.y, n.z]).tube(steps(10).slice(0, 10).map((k): V3 => [Math.sin(k * TAU) * rad(t) * 1.12, Math.cos(k * TAU) * rad(t) * 1.12, 0]), 0.0048, GOLD, { closed: true, seg: 6, n: 24 }).pop();
    }
    // Ribbon wound round the horn root, tied with a rosette and long tails.
    const base = curve.getPoint(0.1), tan = curve.getTangent(0.1);
    h.aim([base.x, base.y, base.z], [tan.x, tan.y, tan.z]);
    h.lathe([[0.042, -0.02], [0.0465, -0.008], [0.046, 0.012], [0.04, 0.022]].map(([a, b]): [number, number] => [a, b]), 20, sequins(st.main, 0.45));
    h.pop();
    h.push(0.112, 0.232, 0.128, -0.35, 0.45);
    if (white) flower(h, 0.047, st.petals[side > 0 ? 0 : 1], 0xffc21c, 7);
    else jewel(h, 0.022, st.stones[0], 0.2, 9);
    h.pop();
    for (let i = 0; i < 4; i++) streamer(h, [0.14 + i * 0.013, 0.215 - i * 0.004, 0.085 - i * 0.018], [0.9, 0, 0.35 - i * 0.3], 0.3 + (i % 2) * 0.07, 0.024, st.ribbons[(i + (side > 0 ? 0 : 1)) % st.ribbons.length], (i * 0.23 + (side > 0 ? 0 : 0.4)) % 1, { side: [0.3, 0.1, 1], trail: [0.22, -1, -0.12] });
  });

  // Forelock: tapered locks combed forward from the poll, stopping short of the emblem.
  for (let i = 0; i < 17; i++) {
    const k = (i % 9) / 8 - 0.5, back = i > 8, w = noise(i * 7.7, 3), x = k * (back ? 0.085 : 0.12), y = back ? 0.272 : 0.262, z = back ? 0.085 : 0.115;
    const L = (back ? 0.105 : 0.085) * (1.12 - 0.6 * Math.abs(k)) * (0.85 + 0.35 * w), out = k * 0.55 + (w - 0.5) * 0.35;
    h.tube([[x, y - 0.018, z - 0.02], [x + out * L * 0.2, y + 0.016, z + L * 0.2], [x + out * L * 0.6, y + 0.02, z + L * 0.62], [x + out * L, y - 0.004 - 0.03 * w, z + L]], (t) => 0.0165 * (1 - t) ** 0.6 * Math.min(1, 0.6 + t * 3), {
      ...velvet, color: white ? 0xffeed8 : 0x1b1c26, tint: white ? 0xd9b08a : 0x39508c, det: D.straw, turn: true, amt: 0.55, sheen: white ? 0.35 : 0.3,
    }, { seg: 7, n: 12 });
  }

  // The emblem: puffed satin and sequins wrapped over the forehead, edged with gold cord and pearls.
  const core: V3 = [0, 0.085, 0.16], N = new THREE.Vector3(0, 0.56, 0.83).normalize(), Y = new THREE.Vector3(0, N.z, -N.y);
  const reach = 0.21, dir = new THREE.Vector3();
  const wrap = (p: THREE.Vector3) => {
    const z = p.z;
    dir.copy(N).multiplyScalar(reach).addScaledVector(Y, p.y);
    dir.x += p.x;
    dir.normalize();
    p.set(...core).addScaledVector(dir, hit(headF, core, dir.x, dir.y, dir.z, 0.5) + z);
  };
  h.warp = wrap;
  const c: V2 = [0, 0], R = white ? 0.089 : 0.102;
  piping(h, st, R * 1.24, R * 0.94, 0.009);
  h.puff(outline(st, R), 0.03, { ...sequins(white ? 0xe5101a : 0x1c6dff, 0.35), rough: 0.3, glow: 0.12 }, { rings: 6, skirt: 0.004, c });
  h.warp = null;
  outline(st, R * 1.1).forEach(([x, y], i) => {
    if (i % 2) return;
    const p = new THREE.Vector3(x, y, 0.009);
    wrap(p);
    h.bead([p.x, p.y, p.z], [p.x * 3, 0.5, 0.85], 0.0056, { color: 0xfffaf0, rough: 0.18, sheen: 0.4, tint: 0xffffff }, { seg: 7, rows: 2 });
  });

  // Halter: jewelled noseband and cheek straps lying on the velvet.
  const bandAt = (a: number, z: number, lift: number): V3 => {
    const o: V3 = [0, -0.02, z], t = hit(headF, o, Math.sin(a), Math.cos(a), 0, 0.4) + lift;
    return [Math.sin(a) * t, o[1] + Math.cos(a) * t, z];
  };
  h.grid(steps(48), steps(3), (u, v, p) => p.set(...bandAt(u * TAU, 0.392 + (v - 0.5) * 0.026 - 0.012 * Math.cos(u * TAU), v === 0 || v === 1 ? 0.002 : 0.006)), sequins(st.main, 0.5), 'out');
  for (const v of [-1, 1]) h.tube(steps(36).slice(0, 36).map((t) => bandAt(t * TAU, 0.392 + v * 0.014 - 0.012 * Math.cos(t * TAU), 0.0035)), 0.0034, GOLD, { closed: true, seg: 5, n: 48 });
  h.twin(() => {
    h.grid(steps(14), [0, 0.5, 1], (u, v, p) => p.set(...bandAt(lerp(1.8, 1.42, u) + (v - 0.5) * 0.13, lerp(0.39, 0.03, u), v === 0.5 ? 0.006 : 0.002)), sequins(st.main, 0.5), 'out');
    for (const u of [0.02, 0.36, 0.7]) {
      const p = bandAt(lerp(1.8, 1.42, u), lerp(0.39, 0.03, u), 0.006);
      h.aim(p, [1, 0.05, u < 0.1 ? 0.35 : 0.1]);
      jewel(h, u < 0.1 ? 0.0165 : 0.012, st.stones[u < 0.1 ? 0 : 1], u);
      h.pop();
    }
  });
  const top = bandAt(0, 0.38, 0.006);
  h.push(top[0], top[1], top[2], -0.95);
  jewel(h, 0.017, st.stones[0], 0.6, 8);
  h.pop();
  // Little brass bell under the chin.
  const chin = bandAt(Math.PI, 0.404, 0.004);
  h.push(chin[0], chin[1] - 0.004, chin[2]).lathe([[0.004, -0.043], [0.024, -0.04], [0.021, -0.024], [0.014, -0.01], [0.005, -0.004], [0.004, 0.004]], 16, GOLD).bead([0, -0.043, 0], [0, -1, 0], 0.0075, GOLD, { reach: 2.4 }).pop();
  h.pop();
  return h;
}

/** Upper lids with their famous eyelashes, built around the axis through both eyes. */
function buildLids(st: Style, pivot: V3): Sculpt {
  const l = new Sculpt();
  const white = st.emblem === 'heart';
  l.push(-pivot[0], -pivot[1], -pivot[2]).push(0, 0, 0, TILT, 0, 0, SIZE);
  l.twin(() => {
    l.push(...EYE);
    const r = EYE_R * 1.075, at = (b: number, e: number, k: number): V3 => [Math.sin(b) * r * k, Math.cos(b) * Math.sin(e) * r * k, Math.cos(b) * Math.cos(e) * r * k];
    l.grid(steps(16, -1.15, 1.5), steps(8, LID, 2.75), (b, e, p) => p.set(...at(b, e, 1)), {
      color: st.body, tint: st.sheen, sheen: white ? 0.4 : 0.26, rough: 0.7,
      paint: (p) => p.mix(white ? 0xf5c3b4 : 0x2b5fd0, 0.8 * (1 - smoothstep(LID, LID + 0.7, p.v))),
    }, 'out');
    l.tube(steps(10, -1.12, 1.48).map((b) => at(b, LID, 1.015)), 0.0056, { color: st.liner, rough: 0.35, metal: white ? 0 : 0.5 }, { seg: 6, n: 20 });
    for (let i = 0; i < 7; i++) {
      const b = lerp(-0.25, 1.38, i / 6), L = 0.028 + 0.02 * Math.sin((i / 6) * 2.4), a = at(b, LID - 0.02, 1.02), d = at(b, LID - 0.3, 1);
      const o: V3 = [d[0] / r + 0.25, d[1] / r, d[2] / r];
      l.tube([a, [a[0] + o[0] * L * 0.6, a[1] + o[1] * L * 0.35, a[2] + o[2] * L * 0.6], [a[0] + o[0] * L * 1.02, a[1] + o[1] * L * 0.3 + L * 0.42, a[2] + o[2] * L * 0.95]], (t) => 0.0042 * (1 - t * 0.8), { color: white ? 0x24120c : 0xe6eeff, rough: 0.4 }, { seg: 5, n: 6 });
    }
    l.pop();
  });
  return l;
}

function buildBody(st: Style): Sculpt {
  const s = new Sculpt();
  const white = st.emblem === 'heart';
  const velvet: Skin = { color: st.body, tint: st.sheen, sheen: white ? 0.5 : 0.28, rough: 0.85, det: D.velvet, amt: 0.85 };
  s.field(bodyF, [-0.46, 0.66, -1.04], [0.46, 1.53, 0.72], 0.05, { ...velvet, paint: (p) => p.mix(st.shade, 0.7 * smoothstep(0.95, 0.76, p.y)) });

  // ---- skirt: k runs 0..1 around the hem by arc length, 0 = front centre, turning towards +x
  const Y0 = 0.81, Z0 = -0.24, N = 240;
  const top: number[] = [], bot: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
    top.push(hit(bodyF, [0, Y0, Z0], Math.sin(a), 0, Math.cos(a), 1.2));
    bot.push(1 / ((n / 0.468) ** 2.7 + (c / 0.752) ** 2.7) ** (1 / 2.7));
  }
  const arc = [0];
  for (let i = 1; i <= N; i++) {
    const p = (j: number) => { const a = (j / N) * TAU, r = lerp(top[j], bot[j], 0.8); return [Math.sin(a) * r, Math.cos(a) * r]; };
    const [x, z] = p(i), [u, w] = p(i - 1);
    arc.push(arc[i - 1] + Math.hypot(x - u, z - w));
  }
  const per = arc[N];
  const at = (k: number, y: number, out: number, p: THREE.Vector3): THREE.Vector3 => {
    const q = (((k % 1) + 1) % 1) * per;
    let lo = 0, hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (arc[m] <= q) lo = m;
      else hi = m;
    }
    const f = lo + (q - arc[lo]) / (arc[hi] - arc[lo]), g = f - lo, a = (f / N) * TAU;
    const t = clamp((Y0 - y) / Y0), r = lerp(lerp(top[lo], top[hi], g), lerp(bot[lo], bot[hi], g), 1 - (1 - t) ** 2.6) + out;
    return p.set(Math.sin(a) * r, y, Z0 + Math.cos(a) * r);
  };
  const T0 = 0.49;
  /** Bends an emblem drawn in XY onto the skirt around (k0, y0). */
  const onSkirt = (k0: number, y0: number) => (p: THREE.Vector3) => { at(k0 + p.x / per, y0 + p.y, p.z, p); };

  // Pleated satin tier, alternating colours, over a white lace frill.
  const K = 42;
  s.grid(steps(K * 8), [0.018, 0.094, 0.097, 0.22, 0.36, T0 + 0.02], (u, y, p) => at(u, y, 0.012 + 0.027 * Math.cos(u * TAU * K) * smoothstep(0.56, 0.2, y), p), {
    ...satin(st.main, white ? 0xffd9c9 : 0x9cc4ff), rough: 0.4,
    paint: (p) => {
      const c = Math.cos(p.u * TAU * K), alt = Math.floor(p.u * K + 0.5) % 2 === 0;
      if (alt) p.set(st.pale);
      p.mul(0.55 + 0.47 * smoothstep(-1, 0.6, c));
      if (p.v < 0.095) {
        p.set(0xffba26).mul(0.7 + 0.3 * c);
        p.metal = 0.6;
      }
    },
  }, 'keep');
  s.grid(steps(K * 10), [0.002, 0.03, 0.062], (u, y, p) => at(u, y, 0.036 + 0.018 * Math.cos(u * TAU * K * 2) * (1 - y * 9), p), {
    color: 0xffffff, tint: 0xbfae9a, rough: 0.85, paint: (p) => p.mul(0.72 + 0.3 * smoothstep(-1, 0.7, Math.cos(p.u * TAU * K * 2))),
  }, 'keep');
  const line = (y: number, out: number, r: number, skin: Skin, n = 64) => s.tube(steps(n).slice(0, n).map((k) => at(k, y, out, new THREE.Vector3()).toArray() as V3), r, skin, { closed: true, seg: 6, n: Math.round(n * 1.4) });
  line(0.1, 0.04, 0.0065, GOLD);

  // Velvet band with metal-thread embroidery, one motif per panel, braids over the joins.
  const panels = 8, velvetMain: Skin = { color: st.main, tint: white ? 0xff5a4a : 0x4f8cff, sheen: 0.2, rough: 0.66, det: D.velvet, amt: 0.7, ink: 1, paint: (p) => p.mix(st.deep, 0.5 * smoothstep(0.6, 0.8, p.y)) };
  for (let i = 0; i < panels; i++) {
    const k0 = (i - 0.5) / panels;
    s.grid(steps(14), steps(8), (u, v, p) => at(k0 + u / panels, lerp(T0, Y0 - 0.02, v), 0.03, p), velvetMain, 'keep', st.band);
    s.tube(steps(7).map((v) => at(k0, lerp(T0 - 0.01, Y0 - 0.02, v), 0.034, new THREE.Vector3()).toArray() as V3), 0.0075, rope(0.0075, 0.4, 0xffc436, 0x9a5c08), { seg: 6 });
  }
  line(Y0 - 0.012, 0.022, 0.024, { ...rope(0.024, per, 0xffc436, 0x9a5c08), metal: 0.45, rough: 0.35 });
  line(T0 + 0.004, 0.034, 0.0095, GOLD);
  // Bullion fringe under the band.
  s.grid(steps(K * 8), [T0 - 0.062, T0 - 0.03, T0], (u, y, p, i) => at(u, y - (y < T0 - 0.05 ? (i % 2) * 0.008 : 0), 0.037 + 0.004 * Math.cos(u * TAU * K * 4), p), { ...GOLD, metal: 0.45, tint: 0x8a5208, det: D.straw, amt: 1, turn: true, rep: [per, 0.06] }, 'keep');

  // Ribbons over the pleats and appliqué emblems; the biggest one rides on the rump.
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < 30; i++) {
    const k = (i + 0.5) / 30;
    if (Math.min(Math.abs(k - 0.5), k, 1 - k) < 0.04 || Math.min(Math.abs(k - 0.25), Math.abs(k - 0.75)) < 0.085) continue;
    at(k, T0 - 0.03, 0.048, v);
    at(k, T0 - 0.03, 0.148, w).sub(v).normalize();
    streamer(s, [v.x, v.y, v.z], [w.x, 0.1, w.z], 0.32 + 0.05 * (i % 3), 0.03, st.ribbons[i % st.ribbons.length], (i * 0.17) % 1, { wave: 0.016 });
  }
  const badge = (k: number, y: number, r: number, depth: number) => {
    const bend = onSkirt(k, y), lifted = (z: number) => (p: THREE.Vector3) => { p.z += z; bend(p); };
    s.warp = lifted(0.052);
    piping(s, st, r * 1.22, r * 0.92, depth * 0.45);
    s.warp = lifted(0.054);
    s.puff(outline(st, r), depth, { ...sequins(white ? 0xe5101a : 0x1c6dff, 0.35), rough: 0.3, glow: 0.1 }, { rings: 5, skirt: 0.01 });
    s.warp = null;
  };
  for (const k of [0, 0.5]) badge(k, 0.268, 0.122, 0.032);
  for (const k of [0.125, 0.375, 0.625, 0.875]) badge(k, 0.262, 0.075, 0.02);
  // Name sash on both flanks.
  for (const k of [0.25, 0.75]) {
    s.grid(steps(14), [0, 1], (u, y, p) => at(k + ((u - 0.5) * 0.6) / per, lerp(0.245, 0.36, y), 0.052, p), { ...satin(st.main), ink: 1 }, 'keep', st.name);
    for (const y of [0.245, 0.36]) s.tube(steps(10).map((u) => at(k + ((u - 0.5) * 0.61) / per, y, 0.053, new THREE.Vector3()).toArray() as V3), 0.0048, GOLD, { seg: 6 });
  }

  // ---- embroidered mantle over the back, readable from the driver's seat
  const O = (z: number): V3 => [0, 0.95, z];
  const cover = (a: number, z: number, lift: number, p: THREE.Vector3) => {
    const t = hit(bodyF, O(z), Math.sin(a), Math.cos(a), 0, 0.8) + lift;
    return p.set(Math.sin(a) * t, 0.95 + Math.cos(a) * t, z);
  };
  const z0 = -0.88, z1 = -0.15, wide = 1.12, rows = 2;
  for (let r = 0; r < rows; r++) {
    s.grid(steps(22), steps(8), (u, q, p) => cover(lerp(wide, -wide, u), lerp(z0, z1, (r + q) / rows), 0.0085, p), { ...velvetMain, paint: undefined }, 'keep', st.band);
  }
  const edge: V3[] = [];
  const put = (a: number, z: number) => edge.push(cover(a, z, 0.01, new THREE.Vector3()).toArray() as V3);
  for (let i = 0; i < 12; i++) put(lerp(wide, -wide, i / 12), z0);
  for (let i = 0; i < 8; i++) put(-wide, lerp(z0, z1, i / 8));
  for (let i = 0; i < 12; i++) put(lerp(-wide, wide, i / 12), z1);
  for (let i = 0; i < 8; i++) put(wide, lerp(z1, z0, i / 8));
  s.tube(edge, 0.011, { ...rope(0.011, 3.4, 0xffc436, 0x9a5c08), metal: 0.45, rough: 0.35 }, { closed: true, seg: 7, n: 160 });
  s.twin(() => {
    s.grid(steps(72), [0, 0.5, 1], (u, q, p, i) => { cover(wide + 0.03 + q * (0.13 + (i % 2) * 0.02), lerp(z0, z1, u), 0.012, p); }, { ...GOLD, metal: 0.45, tint: 0x8a5208, det: D.straw, amt: 1, turn: true, rep: [0.75, 0.07] }, 'both');
    for (let i = 0; i < 5; i++) {
      const p = cover(wide - 0.02, lerp(z0 + 0.05, z1 - 0.05, i / 4), 0.014, new THREE.Vector3());
      s.aim([p.x, p.y, p.z], [1, 0.45, 0]);
      jewel(s, 0.0165, st.stones[i % 2], i * 0.21);
      s.pop();
    }
  });

  // Rosette on the hump with streamers that trail in the slipstream.
  s.push(0, 1.478, 0.045, -Math.PI / 2 + 0.18);
  if (white) {
    flower(s, 0.095, 0xe5101a, 0xffc21c, 8);
    s.push(0, 0, 0.012, 0, 0, 0.39);
    flower(s, 0.062, 0xffffff, 0xffc21c, 7);
    s.pop();
  } else {
    s.puff(scaled(star(8, 0.62, 2), 0.1), 0.02, sequins(0x1c6dff, 0.45), { rings: 3 });
    s.push(0, 0, 0.012);
    s.puff(scaled(star(8, 0.62, 2), 0.066), 0.018, { ...sequins(0xe8f3ff, 0.7) }, { rings: 3 });
    s.push(0, 0, 0.016);
    jewel(s, 0.024, 0x2f8dff, 0.1, 10);
    s.pop().pop();
  }
  s.pop();
  for (let i = 0; i < 12; i++) {
    const a = lerp(-1.15, 1.15, i / 11), trail: V3 = [Math.sin(a) * 0.62, -0.3 - 0.35 * Math.abs(Math.sin(a)), -Math.cos(a) * 0.85 - 0.1];
    streamer(s, [Math.sin(a) * 0.05, 1.475, 0.03], [Math.sin(a) * 0.4, 1, -0.2], 0.4 + 0.08 * (i % 3), 0.032, st.ribbons[i % st.ribbons.length], (i * 0.29) % 1, { trail, side: [Math.cos(a), 0, Math.sin(a)], wave: 0.03 });
  }

  // Garland round the neck hides the joint of the moving head.
  const C: V3 = [0, 1.075, 0.33], n = new THREE.Vector3(0, 0.36, 0.93).normalize(), up = new THREE.Vector3(0, n.z, -n.y);
  const ringAt = (a: number, lift: number, along: number): { p: V3; d: V3 } => {
    const d = new THREE.Vector3(Math.sin(a), 0, 0).addScaledVector(up, Math.cos(a));
    const t = Math.min(0.42, hit(bodyF, C, d.x, d.y, d.z, 0.7)) + lift;
    return { p: [C[0] + d.x * t + n.x * along, C[1] + d.y * t + n.y * along, C[2] + d.z * t + n.z * along], d: [d.x * 0.75 + n.x * 0.7, d.y * 0.75 + n.y * 0.7, d.z * 0.75 + n.z * 0.7] };
  };
  s.tube(steps(28).slice(0, 28).map((t) => ringAt(t * TAU, 0.008, 0).p), 0.019, { color: white ? 0x2f8a3a : 0x0b3fae, tint: white ? 0x9ccf4a : 0x7fb8ff, rough: 0.55, det: D.straw, amt: 0.6 }, { closed: true, seg: 6, n: 56 });
  const blooms = 27;
  for (let i = 0; i < blooms; i++) {
    const a = ((i + 0.5) / blooms) * TAU, { p, d } = ringAt(a, 0.026 + 0.012 * (i % 2), 0.03 * (i % 2 ? 1 : -1));
    if (white) for (const q of [-1, 1]) {
      s.aim(ringAt(a + q * 0.08, 0.02, q * 0.03).p, d).push(0, 0, 0, 0.4, 0, q * 1.3).blade(0.088, 0.04, { color: 0x3c9c3f, tint: 0xc4df7a, rough: 0.45, amt: 0.7 }, { nu: 2, nv: 4, bend: 0.5 }).pop().pop();
    }
    s.aim(p, d);
    if (white || i % 3) flower(s, 0.058 + 0.014 * noise(i * 3.3, 1), st.petals[i % st.petals.length], i % 5 === 3 ? 0xd3121b : 0xffc21c, i % 2 ? 6 : 5);
    else {
      s.puff(scaled(star(5, 0.48, 2), 0.062), 0.018, sequins(0xe8f3ff, 0.75), { rings: 3 });
      s.push(0, 0, 0.013);
      jewel(s, 0.015, 0x2f8dff, i * 0.11);
      s.pop();
    }
    s.pop();
  }

  // Tail with a bow and a silky switch.
  s.tube([[0, 1.19, -0.86], [0, 1.175, -0.935], [0.004, 1.07, -0.985], [0.016, 0.91, -1.0], [0.032, 0.76, -1.035]], (t) => 0.036 * (1 - t) ** 1.5 + 0.0165, velvet, { seg: 10, n: 26 });
  s.push(0.034, 0.635, -1.043, 0.02).ell(0, 0, 0, 0.034, 0.125, 0.03, { ...velvet, color: white ? 0xf4dfc6 : 0x0d0d14, det: D.straw, turn: true, amt: 0.6, tint: white ? 0xc79a6a : 0x3f5f9c, sway: (p) => 0.35 * (1 - p.v) }, { seg: 12, rows: 12, warp: (p, u, q) => { const k = 0.45 + 0.75 * Math.sin(Math.PI * (0.15 + 0.7 * (1 - q))); p.x *= k * (1 + 0.12 * Math.sin(u * TAU * 5)); p.z *= k; } }).pop();
  s.push(0.032, 0.77, -1.045, 0, Math.PI);
  s.twin(() => {
    s.push(0, 0, 0.006, 0, 0, -1.35).blade(0.085, 0.062, satin(st.main), { bend: 0.9, cup: 0.5, nu: 2, nv: 6 }).pop();
    streamer(s, [0.004, -0.006, 0.01], [0.2, 0, 1], 0.17, 0.022, st.ribbons[2], 0.3, { trail: [0.32, -1, 0.1] });
  });
  s.bead([0, 0, 0.012], [0, 0, 1], 0.015, GOLD, { seg: 10 }).pop();
  return s;
}

function sway(rig: Rig, time: number): void {
  const { head, lids } = rig.parts;
  // A calm two-beat dance, like the ox answering the drums.
  head.rotation.set(0.045 * Math.sin(time * 2.1) - 0.01, 0.1 * Math.sin(time * 1.05), 0.055 * Math.sin(time * 1.05 + 0.6));
  lids.rotation.x = 1.5 * blink(time) + 0.07 * Math.sin(time * 0.7);
}

function boi(st: Style): Model {
  const c = Math.cos(TILT), n = Math.sin(TILT);
  const pivot: V3 = [0, SIZE * (EYE[1] * c - EYE[2] * n), SIZE * (EYE[1] * n + EYE[2] * c)];
  return {
    parts: [
      { geo: buildBody(st).build({ reach: 0.05, ao: 0.85, shadow: 0.2 }) },
      { geo: buildHead(st).build({ reach: 0.03, ao: 0.7, shadow: 0.1 }), name: 'head', pos: NECK },
      { geo: buildLids(st, pivot).build({ ao: 0 }), name: 'lids', pos: pivot, parent: 'head' },
    ],
    animate: sway,
  };
}

export const boiGarantido = (): Model => boi(GARANTIDO);
export const boiCaprichoso = (): Model => boi(CAPRICHOSO);
