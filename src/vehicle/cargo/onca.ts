/** Alegoria "Onça-Pintada": giant roaring jaguar head with a feather mane, riding a decorated float base. */
import { lerp, smoothstep, TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { blink, fan, floatBase, flower, FOOT, goldSequins, jewel, leaf, streamer } from './festival';
import { GOLD, sequins, wood, type Model, type Rig } from './model';
import { bone, carve, ellipsoid, hit, smin, type Field } from './sdf';
import { D, scaled, Sculpt, star, steps, type Skin, type V3 } from './sculpt';

const DECK = 0.17;
const JAW: V3 = [0, 0.7, -0.02];
const EYE: V3 = [0.222, 1.085, 0.385];
const EYE_R = 0.088;
const LID = 0.55;

const mouth = (x: number, y: number, z: number) => ellipsoid(x, y, z, 0, 0.625, 0.42, 0.225, 0.155, 0.47);

const headF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 1.03, -0.08, 0.455, 0.43, 0.38);
  d = smin(d, ellipsoid(x, y, z, 0, 1.18, 0.17, 0.32, 0.235, 0.27), 0.16);
  d = smin(d, bone(x, y, z, 0, 1.11, 0.33, 0, 0.955, 0.72, 0.15, 0.112), 0.14);
  d = smin(d, ellipsoid(x, y, z, 0, 0.87, 0.48, 0.265, 0.145, 0.28), 0.12);
  d = smin(d, ellipsoid(x, y, z, 0.122, 0.84, 0.705, 0.155, 0.118, 0.158), 0.06);
  d = smin(d, ellipsoid(x, y, z, 0.335, 0.82, 0.09, 0.2, 0.25, 0.25), 0.14);
  d = smin(d, bone(x, y, z, 0.1, 1.235, 0.42, 0.33, 1.225, 0.26, 0.052, 0.06), 0.07);
  // Rounded ears, scooped at the front.
  d = smin(d, ellipsoid(x, y, z, 0.345, 1.415, -0.09, 0.13, 0.145, 0.062), 0.07);
  d = carve(d, ellipsoid(x, y, z, 0.35, 1.43, -0.02, 0.088, 0.1, 0.05), 0.03);
  // Chest resting on the deck.
  d = smin(d, ellipsoid(x, y, z, 0, 0.48, -0.2, 0.4, 0.4, 0.27), 0.16);
  d = carve(d, ellipsoid(x, y, z, 0.232, 1.082, 0.43, 0.098, 0.08, 0.09), 0.05);
  return carve(d, mouth(x, y, z), 0.045);
};

const jawF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = bone(x, y, z, 0.19, 0.6, 0, 0.1, 0.39, 0.6, 0.095, 0.085);
  d = smin(d, ellipsoid(x, y, z, 0, 0.365, 0.625, 0.16, 0.095, 0.145), 0.08);
  d = smin(d, ellipsoid(x, y, z, 0, 0.42, 0.32, 0.18, 0.09, 0.32), 0.1);
  return carve(d, ellipsoid(x, y, z, 0, 0.545, 0.4, 0.125, 0.115, 0.36), 0.04);
};

const noseF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.955, 0.82, 0.098, 0.05, 0.062);
  d = smin(d, ellipsoid(x, y, z, 0.045, 0.935, 0.845, 0.05, 0.042, 0.045), 0.03);
  d = smin(d, ellipsoid(x, y, z, 0, 0.895, 0.845, 0.032, 0.05, 0.035), 0.03);
  return carve(d, ellipsoid(x, y, z, 0.052, 0.925, 0.893, 0.026, 0.017, 0.03), 0.014);
};

const pawF: Field = (x, y, z) => {
  let d = bone(x, y, z, 0.45, 0.3, 0.2, 0.455, 0.255, 0.6, 0.12, 0.095);
  for (let i = 0; i < 4; i++) d = smin(d, ellipsoid(x, y, z, 0.355 + i * 0.066, 0.226 + (i === 1 || i === 2 ? 0.012 : 0), 0.755 - Math.abs(i - 1.5) * 0.018, 0.039, 0.05, 0.068), 0.028);
  return d;
};

const FUR: Skin = { color: 0xe98f17, tint: 0x1a0d06, rough: 0.92, sheen: 0.22, det: D.rosette };
const IVORY: Skin = { color: 0xfff6de, tint: 0xd9b57a, rough: 0.16, det: D.grain, amt: 0.25 };

/** Curved fang growing along `down` from its root. */
function fang(s: Sculpt, root: V3, len: number, r: number, down: 1 | -1, skin: Skin = IVORY) {
  const [x, y, z] = root;
  s.tube([[x, y, z - 0.012], [x, y - down * len * 0.35, z + 0.012], [x * 0.97, y - down * len * 0.72, z + 0.008], [x * 0.93, y - down * len, z - 0.022]], (t) => r * (1 - t) ** 0.62 + 0.0015, skin, { seg: 12, n: 12 });
  s.ell(x, y + down * 0.012, z - 0.012, r * 1.12, 0.02, r * 1.12, { color: 0xb5323f, rough: 0.25 }, { seg: 12 });
}

function buildHead(): Sculpt {
  const s = new Sculpt();
  floatBase(s, 1.5, 1.82, DECK, 'pOnca', 0xb3370f, 0x0d6b4a, 11);
  s.field(headF, [-0.62, 0.12, -0.52], [0.62, 1.62, 0.96], 0.036, {
    ...FUR,
    paint: (p) => {
      p.dx = 8.2;
      const x = Math.abs(p.x), { y, z } = p;
      const eye = Math.hypot(x - EYE[0], y - EYE[1], z - EYE[2]);
      p.mix(0xffc552, smoothstep(0.24, 0.44, x) * 0.7);
      // Cream mask: muzzle, brow spots, cheeks and throat.
      const cream = Math.max(smoothstep(0.5, 0.66, z) * smoothstep(0.98, 0.9, y), smoothstep(0.88, 0.7, y) * smoothstep(-0.05, 0.12, z), 0.9 * (1 - smoothstep(0.05, 0.09, Math.hypot(x - 0.2, y - 1.225, (z - 0.42) * 0.7))));
      p.mix(0xfff0d2, cream);
      p.mix(0xd97a10, 0.5 * smoothstep(0.1, 0.03, x) * smoothstep(1.0, 1.1, y));
      p.amt = 1 - 0.95 * Math.max(smoothstep(0.42, 0.56, z), smoothstep(0.17, 0.12, eye), cream * 0.4 * smoothstep(0.2, 0.4, z));
      p.mix(0x120805, smoothstep(0.125, 0.1, eye));
      // Ears: dark back, blushing inside.
      if (y > 1.33 && x > 0.2) {
        const inside = Math.hypot((x - 0.35) / 0.088, (y - 1.42) / 0.1);
        if (p.nz > 0.25) p.mix(0xf0a58c, smoothstep(1.05, 0.8, inside));
        else if (p.nz < -0.1) p.mix(0x1c0f08, 0.85 * smoothstep(1.36, 1.44, y));
        p.amt = 0;
      }
      const m = mouth(x, y, z);
      if (m < 0.03) {
        p.mix(0xa3202c, smoothstep(0.03, 0.006, m)).mix(0x2a0408, smoothstep(0.45, 0.05, z) * smoothstep(0.02, 0, m));
        p.amt = 0;
        p.rough = lerp(p.rough, 0.3, smoothstep(0.03, 0.006, m));
        p.sheen = 0;
      }
      p.mix(0x120805, smoothstep(0.045, 0.03, m) * smoothstep(0.012, 0.028, m) * 0.85);
    },
  });
  s.field(noseF, [-0.13, 0.82, 0.72], [0.13, 1.03, 0.93], 0.0135, { color: 0xd9786c, rough: 0.28, paint: (p) => p.mix(0x140807, Math.max(smoothstep(0.036, 0.02, Math.hypot(Math.abs(p.x) - 0.052, p.y - 0.925, (p.z - 0.885) * 0.6)), 0.7 * smoothstep(0.985, 1.005, p.y))) });
  s.tube([[0, 0.862, 0.872], [0, 0.82, 0.868], [0, 0.785, 0.845]], 0.0075, { color: 0x1a0a08, rough: 0.5 }, { seg: 6 });

  s.twin((side) => {
    s.eye(EYE, EYE_R, [0.3, 0.06, 0.95], { iris: 0xf2d21c, rim: 0x3c5a08, white: 0x2a1608, pupil: 0.32, size: 1.08, glow: 1, slit: 0.72, hot: 1 });
    // Fangs (one of them gold: every star has a story), molars and incisors.
    s.push(0.137, 0.752, 0.762);
    fang(s, [0, 0, 0], 0.215, 0.036, 1, side > 0 ? { ...GOLD, rough: 0.15 } : IVORY);
    s.pop();
    for (let i = 0; i < 3; i++) s.push(0.028 + i * 0.03, 0.748, 0.815 - i * 0.008).ell(0, -0.016, 0, 0.0135, 0.026, 0.0115, IVORY, { seg: 8 }).pop();
    for (let i = 0; i < 4; i++) s.push(0.208 - i * 0.004, 0.742 + i * 0.006, 0.6 - i * 0.085, 0, 0, 0.1).ell(0, -0.02, 0, 0.018, 0.035 - i * 0.003, 0.034, IVORY, { seg: 9 }).pop();
    // Tear line from the eye to the corner of the lip, plus two cheek stripes.
    for (const [w, line] of [[0.0125, [[0.155, 1.05], [0.16, 0.98], [0.195, 0.9], [0.235, 0.83]]], [0.0085, [[0.3, 1.0], [0.335, 0.94], [0.36, 0.87]]], [0.007, [[0.34, 1.07], [0.385, 1.02], [0.415, 0.95]]]] as [number, [number, number][]][]) {
      const c: V3 = [0.12, 0.93, 0.1], pts = line.map(([a, b]): V3 => {
        const d: V3 = [a - c[0], b - c[1], 0.5 - a * 0.45], l = Math.hypot(...d), t = hit(headF, c, d[0] / l, d[1] / l, d[2] / l, 0.9) - w * 0.45;
        return [c[0] + (d[0] / l) * t, c[1] + (d[1] / l) * t, c[2] + (d[2] / l) * t];
      });
      s.tube(pts, (t) => w * Math.sin(Math.PI * (0.12 + 0.8 * t)) ** 0.6, { color: 0x140906, rough: 0.9 }, { seg: 6, n: 14 });
    }
    // Whiskers spring from dark pores on the pads.
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
      const d: V3 = [0.62 - i * 0.13, 0.12 - r * 0.24, 0.66 + i * 0.1], l = Math.hypot(...d), o: V3 = [0.11, 0.85, 0.68];
      const t = hit(headF, o, d[0] / l, d[1] / l, d[2] / l, 0.5), p: V3 = [o[0] + (d[0] / l) * t, o[1] + (d[1] / l) * t, o[2] + (d[2] / l) * t];
      s.bead(p, d, 0.0095, { color: 0x1a0c07, rough: 0.6 }, { seg: 7, rows: 2, reach: 1.3 });
      if (i < 3) s.tube([p, [p[0] + 0.13 + i * 0.01, p[1] + 0.012 - r * 0.022, p[2] + 0.05], [p[0] + 0.29 - i * 0.03, p[1] - 0.012 - r * 0.05, p[2] + 0.03]], (k) => 0.0042 * (1 - k) + 0.0008, { color: 0xffffff, rough: 0.3, sway: (q) => 0.2 * q.v, phase: i * 0.3 + r * 0.17 }, { seg: 4, n: 8 });
    }
    // Paws gripping the edge of the deck, with golden cuffs.
    s.field(pawF, [0.28, DECK - 0.01, 0.1], [0.62, 0.45, 0.86], 0.0215, { ...FUR, paint: (p) => { p.dx = 11; p.mix(0xffe2ac, smoothstep(0.62, 0.78, p.z) * 0.85); p.amt = smoothstep(0.7, 0.6, p.z); } });
    for (let i = 0; i < 4; i++) {
      const x = 0.355 + i * 0.066, z = 0.808 - Math.abs(i - 1.5) * 0.018;
      s.tube([[x, 0.235, z], [x, 0.232, z + 0.035], [x, 0.2, z + 0.058], [x, 0.183, z + 0.056]], (t) => 0.0145 * (1 - t) ** 0.7 + 0.001, { color: 0x2a1a12, rough: 0.12, paint: (p) => p.mix(0xf7e2b0, smoothstep(0.75, 0.1, p.v)) }, { seg: 8, n: 9 });
    }
    s.push(0.452, 0.272, 0.47, Math.PI / 2 + 0.1);
    s.lathe([[0.105, -0.045], [0.12, -0.04], [0.12, 0.04], [0.105, 0.045]], 26, goldSequins);
    for (let i = 0; i < 7; i++) s.aim([Math.sin(i * 0.9 - 2.7) * 0.12, 0, Math.cos(i * 0.9 - 2.7) * 0.12], [Math.sin(i * 0.9 - 2.7), 0, Math.cos(i * 0.9 - 2.7)]), jewel(s, 0.018, i % 2 ? 0x18d08a : 0xff3b4e, i * 0.13), s.pop();
    s.pop();
    // Earrings of green parrot feathers.
    s.push(0.47, 1.36, 0.0);
    jewel(s, 0.02, 0x18d08a, 0.4);
    for (let i = 0; i < 3; i++) s.push((i - 1) * 0.018, -0.02, 0, 0.1, 0, Math.PI + (i - 1) * -0.28).blade(0.17 - Math.abs(i - 1) * 0.03, 0.04, { color: [0x1fb25a, 0xffc21c, 0x18a0c8][i], tint: 0xfff0cf, rough: 0.5, sway: (p) => 0.35 * p.v, phase: i * 0.2 }, { nu: 2, nv: 6 }).pop();
    s.pop();
  });

  // Diadem: emerald on the brow and a golden chain running to the ears.
  const O: V3 = [0, 1.05, 0.05];
  const onBrow = (a: number, e: number, lift: number): { p: V3; d: V3 } => {
    const d: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], t = hit(headF, O, ...d, 0.9) + lift;
    return { p: [O[0] + d[0] * t, O[1] + d[1] * t, O[2] + d[2] * t], d };
  };
  for (let i = -13; i <= 13; i++) {
    const k = i / 13, { p, d } = onBrow(k * 1.15, 0.72 + 0.2 * k * k - 0.1 * Math.cos(k * 9), 0.004);
    if (Math.abs(i) > 1) s.bead(p, d, i % 3 ? 0.0135 : 0.021, i % 3 ? GOLD : { color: i % 2 ? 0xff3b4e : 0x18d08a, rough: 0.05, glow: 0.2, pulse: 0.4, phase: i * 0.13 }, { seg: 8 });
  }
  {
    const { p, d } = onBrow(0, 0.6, 0.006);
    s.aim(p, d);
    s.puff(scaled(star(8, 0.7, 2), 0.1), 0.014, goldSequins, { rings: 3, skirt: 0.02 });
    s.push(0, 0, 0.012);
    jewel(s, 0.044, 0x12d47e, 0.1, 12);
    s.pop().pop();
  }

  // Triple mane of plumes.
  s.push(0, 0.93, -0.36);
  const ray = (top: number, sideways: number) => (k: number) => lerp(sideways, top, Math.sin(k * Math.PI) ** 0.8);
  fan(s, { n: 25, a0: -2.05, a1: 2.05, r: 0.36, len: ray(0.46, 0.44), wid: 0.15, z: -0.05, lean: -0.05, colors: [[0xb3121a, 0xff8a14, 0xe8401a, 0x1486c8], [0x8a0d1c, 0xffc21c, 0xe8401a, 0x12a06a]], o: { bend: 0.25, sway: 0.4, nv: 8 } });
  fan(s, { n: 22, a0: -1.95, a1: 1.95, r: 0.34, len: ray(0.33, 0.32), wid: 0.13, z: 0.0, lean: 0.12, colors: [[0x0b5f3e, 0x2fe08a, 0x12a06a], [0x0a4f7a, 0x35c8f0, 0x1486c8]], o: { bend: 0.4, sway: 0.25, nv: 6 } });
  fan(s, { n: 21, a0: -1.9, a1: 1.9, r: 0.35, len: ray(0.2, 0.2), wid: 0.105, z: 0.05, lean: 0.35, colors: [[0xe8860c, 0xffe27a], [0xffa81c, 0xfff6d8]], o: { bend: 0.6, nv: 5 } });
  // Rear face: sequinned sun shield, because half the city sees the float from behind.
  s.push(0, 0, -0.075, 0, Math.PI);
  s.puff(scaled(star(24, 0.93, 1), 0.41), 0.1, { ...sequins(0xa50f1c, 0.35), rough: 0.35 }, { rings: 5, skirt: 0.03 });
  s.push(0, 0, 0.06).puff(scaled(star(16, 0.6, 2), 0.3), 0.055, goldSequins, { rings: 4, skirt: 0.05 }).pop();
  s.push(0, 0, 0.115);
  jewel(s, 0.085, 0x12d47e, 0.6, 14);
  s.pop();
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    s.push(Math.sin(a) * 0.335, Math.cos(a) * 0.335, 0.062);
    jewel(s, 0.02, i % 2 ? 0xff3b4e : 0x35c8f0, i * 0.17);
    s.pop();
  }
  for (let i = 0; i < 9; i++) streamer(s, [(i - 4) * 0.075, -0.36 + Math.abs(i - 4) * 0.012, 0.03], [0, 0, 1], 0.32 - Math.abs(i - 4) * 0.02, 0.042, [0xe8401a, 0xffc21c, 0x12a06a, 0xffffff][i % 4], i * 0.19);
  s.pop();
  s.pop();
  for (const x of [-0.3, 0.3]) s.tube([[x, DECK, -0.82], [x * 0.8, 0.72, -0.45]], 0.022, wood(0xb97f47), { seg: 8 });
  s.tube([[-0.31, 0.32, -0.74], [0.31, 0.32, -0.74]], 0.016, wood(0xa06a38), { seg: 7 });

  // Jungle at its feet.
  const rng = new Rng(5);
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2) / 10;
    s.push(side * lerp(0.42, 0.63, rng.next()), DECK, lerp(0.02, -0.78, k), 0, side * lerp(0.9, 2.6, k) + rng.range(-0.3, 0.3)).push(0, 0, 0, 0.35);
    leaf(s, rng.range(0.24, 0.42), rng.range(0.1, 0.15), rng.pick([0x1f7a3a, 0x2f9a45, 0x15603a, 0x5aa832]), rng.range(0.7, 1.2));
    s.pop().pop();
  }
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    s.push(side * rng.range(0.5, 0.66), DECK + rng.range(0.05, 0.1), lerp(0.0, -0.75, (i >> 1) / 5), -0.7, side * 0.8);
    flower(s, rng.range(0.05, 0.07), [0xff4f8a, 0xffd23c, 0xff7a1a, 0xffffff][i % 4], 0xffc21c, 6);
    s.pop();
  }
  return s;
}

function buildJaw(): Sculpt {
  const s = new Sculpt();
  s.push(-JAW[0], -JAW[1], -JAW[2]);
  s.field(jawF, [-0.32, 0.22, -0.12], [0.32, 0.74, 0.8], 0.026, {
    ...FUR,
    paint: (p) => {
      p.dx = 9;
      const y = p.ly, z = p.lz, x = Math.abs(p.lx), pit = ellipsoid(x, y, z, 0, 0.545, 0.4, 0.125, 0.115, 0.36);
      p.mix(0xfff0d2, smoothstep(0.1, 0.35, z));
      p.amt = smoothstep(0.3, 0.1, z);
      p.mix(0xa3202c, smoothstep(0.035, 0.012, pit)).mix(0x2a0408, smoothstep(0.35, 0.05, z) * smoothstep(0.02, 0, pit));
      p.mix(0x1a0c07, 0.85 * smoothstep(0.052, 0.04, pit) * smoothstep(0.026, 0.036, pit));
    },
  });
  // Tongue lolling over the front teeth.
  s.grid(steps(18), [...steps(12, 0, 0.92), 0.95, 0.975, 0.99, 1], (u, v, p) => {
    const a = u * TAU, w = 0.088 * (0.55 + 0.6 * Math.sin(Math.PI * (0.12 + 0.72 * v))) * (v > 0.93 ? Math.sqrt(Math.max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1), th = v === 0 || v === 1 ? 0 : 0.022;
    const z = lerp(0.08, 0.862, v), y = 0.482 + 0.03 * Math.sin(v * 3) - 0.13 * smoothstep(0.76, 1, v) ** 1.5;
    p.set(Math.cos(a) * w, y + Math.sin(a) * th - (Math.sin(a) > 0 ? 0.013 * Math.exp(-((Math.cos(a) * 3.5) ** 2)) : 0), z + 0.012 * Math.sin(a) * smoothstep(0.8, 1, v));
  }, { color: 0xf0607a, tint: 0xb52f4a, rough: 0.2, det: D.grain, amt: 0.5, paint: (p) => p.mul(0.45 + 0.6 * smoothstep(0, 0.6, p.v)) });
  s.twin(() => {
    s.push(0.112, 0.452, 0.705);
    fang(s, [0, 0, 0], 0.15, 0.03, -1);
    s.pop();
    for (let i = 0; i < 3; i++) s.ell(0.022 + i * 0.026, 0.462, 0.752 - i * 0.009, 0.0115, 0.022, 0.0105, IVORY, { seg: 7 });
    for (let i = 0; i < 4; i++) s.ell(0.158 + i * 0.012, 0.478 + i * 0.018, 0.56 - i * 0.085, 0.0165, 0.031, 0.031, IVORY, { seg: 8 });
  });
  // Tuft of chin beads.
  for (let i = 0; i < 5; i++) s.push((i - 2) * 0.045, 0.285 + Math.abs(i - 2) * 0.012, 0.69 - Math.abs(i - 2) * 0.014, 0.9), jewel(s, 0.0165, i % 2 ? 0xff3b4e : 0x18d08a, i * 0.2), s.pop();
  return s;
}

function buildLids(): Sculpt {
  const l = new Sculpt(), r = EYE_R * 1.06;
  l.twin(() => l.push(EYE[0], 0, 0).grid(steps(16, -1.2, 1.45), steps(8, LID, 2.7), (b, e, p) => {
    // The resting edge slants down towards the nose: a hunter's look.
    const k = e + 0.46 * (1 - (e - LID) / 2.05) * (b - 0.35);
    p.set(Math.sin(b) * r, Math.cos(b) * Math.sin(k) * r, Math.cos(b) * Math.cos(k) * r);
  }, { ...FUR, det: D.velvet, tint: 0xffc552, paint: (p) => p.mix(0x120805, smoothstep(LID + 0.3, LID + 0.2, p.v)) }).pop());
  return l;
}

function roar(rig: Rig, time: number): void {
  const { jaw, lids } = rig.parts;
  jaw.rotation.x = 0.05 * Math.sin(time * 1.3) - 0.07 * Math.max(0, Math.sin(time * 0.53)) ** 4;
  lids.rotation.x = 1.25 * blink(time, 5.3);
}

export function alegoriaOnca(): Model {
  return {
    parts: [
      { geo: buildHead().build({ reach: 0.06, ao: 0.85, shadow: 0.2 }) },
      { geo: buildJaw().build({ reach: 0.045, ao: 0.7, shadow: 0.12 }), name: 'jaw', pos: JAW },
      { geo: buildLids().build({ ao: 0 }), name: 'lids', pos: [0, EYE[1], EYE[2]] },
    ],
    animate: roar,
    tied: FOOT,
  };
}
