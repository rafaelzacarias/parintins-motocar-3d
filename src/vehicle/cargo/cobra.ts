/** Alegoria "Cobra Grande": the Boiúna of the legends rising from a river of giant water lilies. */
import * as THREE from 'three';
import { lerp, smoothstep, TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { blink, fan, floatBase, FOOT, goldSequins, jewel, plume } from './festival';
import { GOLD, type Model, type Rig } from './model';
import { bone, carve, ellipsoid, hit, smin, type Field } from './sdf';
import { D, noise, scaled, Sculpt, star, steps, type Skin, type V3 } from './sculpt';

const DECK = 0.15;
const JOINT: V3 = [0, 1.6, 0.17];
const JAW: V3 = [0, -0.015, 0.05];
const EYE: V3 = [0.14, 0.135, 0.335];
const EYE_R = 0.054;
const LID = 0.62;
const EMERALD = 0x12a04c, BELLY = 0xffd873, LIPS = 0xf4e39a;

const roof = (x: number, y: number, z: number) => ellipsoid(x, y, z, 0, -0.055, 0.46, 0.118, 0.075, 0.36);

/** Head around the neck joint, looking towards +z. */
const headF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = ellipsoid(x, y, z, 0, 0.095, 0.2, 0.19, 0.12, 0.25);
  d = smin(d, ellipsoid(x, y, z, 0.125, 0.055, 0.1, 0.105, 0.1, 0.165), 0.08);
  d = smin(d, bone(x, y, z, 0, 0.09, 0.32, 0.02, 0.055, 0.62, 0.135, 0.082), 0.08);
  d = smin(d, bone(x, y, z, 0.075, 0.2, 0.22, 0.15, 0.185, 0.38, 0.034, 0.03), 0.05);
  d = smin(d, bone(x, y, z, 0, -0.005, -0.14, 0, 0.03, 0.08, 0.128, 0.14), 0.1);
  d = carve(d, roof(x, y, z), 0.03);
  return carve(d, ellipsoid(x, y, z, 0.05, 0.108, 0.692, 0.018, 0.014, 0.024), 0.014);
};

const pit = (x: number, y: number, z: number) => ellipsoid(x, y, z, 0, -0.045, 0.3, 0.075, 0.062, 0.3);
const jawF: Field = (x, y, z) => {
  x = Math.abs(x);
  let d = bone(x, y, z, 0.115, -0.02, 0, 0.052, -0.175, 0.5, 0.06, 0.045);
  d = smin(d, bone(x, y, z, 0, -0.05, 0.05, 0, -0.18, 0.49, 0.075, 0.052), 0.05);
  // The mouth floor follows the slope of the open jaw.
  return carve(d, pit(x, y + 0.3 * z - 0.035, z), 0.025);
};

const PATH = (() => {
  const pts: V3[] = [[-0.6, 0.47, 0.7], [-0.6, 0.33, 0.79], [-0.44, 0.235, 0.82], [-0.2, 0.245, 0.76], [0.04, 0.28, 0.67]];
  const a0 = 0.55, a1 = 4 * Math.PI + Math.PI;
  for (let i = 0; i <= 36; i++) {
    const k = i / 36, a = lerp(a0, a1, k), R = lerp(0.505, 0.255, k ** 1.15);
    pts.push([Math.sin(a) * R, lerp(0.318, 0.94, k ** 1.12), Math.cos(a) * R * 1.24 - 0.05]);
  }
  pts.push([0, 1.12, -0.5], [0, 1.35, -0.46], [0, 1.53, -0.25], [0, 1.6, -0.02], JOINT);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = 900;
  // Where the last coil ends and the neck starts to climb, as a fraction of the length.
  let neck = 0, best = 9;
  curve.getSpacedPoints(400).forEach((p, i) => {
    const d = p.distanceTo(new THREE.Vector3(...pts[41]));
    if (d < best) [best, neck] = [d, i / 400];
  });
  return { curve, neck };
})();
const N = 200;
const radius = (k: number) => 0.012 + 0.153 * smoothstep(0, 0.2, k) ** 0.8 + 0.01 * Math.sin(k * 9) - 0.032 * smoothstep(PATH.neck - 0.06, 0.98, k);

/** Lotus-like Victoria flower, facing up. */
function lily(s: Sculpt, r: number) {
  for (let l = 0; l < 3; l++) for (let i = 0; i < 9 - l; i++) {
    const a = ((i + l * 0.5) / (9 - l)) * TAU;
    s.push(0, 0, 0, 0, a).push(0, 0, r * 0.1, 1.15 - l * 0.42).blade(r * (1 - l * 0.13), r * 0.42, { color: l === 2 ? 0xff5f9e : l ? 0xffb3d0 : 0xfff4f4, tint: 0xffffff, rough: 0.5, sheen: 0.35, amt: 0.3, paint: (p) => p.mix(0xff4f8f, (0.75 - l * 0.1) * smoothstep(0.5, 0, p.v)) }, { nu: 2, nv: 4, bend: -0.5, cup: 0.45 }).pop().pop();
  }
  s.bead([0, r * 0.12, 0], [0, 1, 0], r * 0.2, { color: 0xffc21c, tint: 0xb06a08, rough: 0.8, det: D.grain, amt: 0.6 }, { seg: 9 });
}

/** Victoria pad: a tray with an upturned red rim and radiating ribs. */
function pad(s: Sculpt, R: number, green: number) {
  const f = (u: number, v: number, p: THREE.Vector3) => {
    const a = u * TAU, notch = 1 - 0.16 * Math.exp(-(((u - 0.5) / 0.02) ** 2)), r = Math.min(1, v / 0.88) * R * notch;
    p.set(Math.sin(a) * r, 0.004 + (v > 0.88 ? (v - 0.88) * 0.3 : 0.003 * Math.sin(a * 18) * v), Math.cos(a) * r);
  };
  s.grid(steps(54), [0, 0.3, 0.6, 0.86, 0.88, 1].reverse(), (u, v, p) => f(u, v, p), {
    color: green, rough: 0.35, sheen: 0.2, tint: 0xd8f08a,
    paint: (p) => p.mul(0.78 + 0.3 * (0.5 + 0.5 * Math.cos(p.u * TAU * 18))).mix(0xc8e06a, 0.5 * smoothstep(0.35, 0, p.v)).mix(0xa8304a, smoothstep(0.9, 1, p.v) * 0.8),
  }, 'keep');
  s.grid(steps(54), [0.86, 0.88, 1], (u, v, p) => { f(u, v, p); p.multiplyScalar(1.012); }, { color: 0xa8304a, rough: 0.5 }, 'keep');
}

function buildBody(): Sculpt {
  const s = new Sculpt(), rng = new Rng(77);
  floatBase(s, 1.48, 1.86, DECK, 'pCobra', 0x0d6b8a, 0x12a06a, 41);
  // River over the deck.
  s.grid(steps(26), steps(34), (u, v, p) => {
    const x = (u - 0.5) * 1.42, z = (0.5 - v) * 1.8;
    p.set(x, DECK + 0.006 + 0.012 * noise(x * 7, z * 7) + 0.004 * Math.sin(x * 38 + z * 21), z);
  }, { color: 0x0b6a86, rough: 0.05, metal: 0.15, sheen: 0.5, tint: 0x9ff0ff, paint: (p) => {
    const ring = Math.abs(Math.hypot(p.x / 0.68, (p.z + 0.05) / 0.82) - 1);
    p.mix(0x36c6d0, 0.6 * smoothstep(0.35, 0.75, noise(p.x * 9, p.z * 9, 3))).mix(0xe8ffff, 0.7 * smoothstep(0.07, 0.01, ring) * noise(p.x * 40, p.z * 40, 8));
  } }, 'keep');

  // ---- body: swept along the coil with frames that keep the spine up and outwards
  const C = PATH.curve.getSpacedPoints(N), T = steps(N).map((t) => PATH.curve.getTangentAt(t));
  const dorsal: THREE.Vector3[] = [], cells = [0];
  for (let i = 0; i <= N; i++) {
    const k = i / N, neck = smoothstep(PATH.neck - 0.035, PATH.neck + 0.03, k), coil = smoothstep(0.04, 0.12, k) * (1 - neck);
    const out = new THREE.Vector3(C[i].x, 0, C[i].z / 1.24 + 0.04).normalize();
    const d = new THREE.Vector3(0, 1, 0).multiplyScalar(1 - 0.4 * neck).addScaledVector(out, 0.75 * coil);
    d.z -= 0.8 * neck;
    dorsal.push(d.addScaledVector(T[i], -d.dot(T[i])).normalize());
    if (i) cells.push(cells[i - 1] + C[i].distanceTo(C[i - 1]) / ((TAU * radius(k)) / 24));
  }
  const S = new THREE.Vector3();
  s.grid(steps(22), steps(N), (u, _v, p, _i, j) => {
    const a = u * TAU, r = radius(j / N);
    S.crossVectors(T[j], dorsal[j]);
    p.copy(C[j]).addScaledVector(dorsal[j], Math.cos(a) * r * (Math.cos(a) < 0 ? 0.92 : 1.02)).addScaledVector(S, Math.sin(a) * r * 1.04);
  }, {
    color: EMERALD, tint: BELLY, rough: 0.24, metal: 0.12, det: D.snake, cell: 0.05,
    paint: (p) => {
      p.dx = p.u * 24;
      p.dy = -cells[Math.round(p.v * N)];
    },
  }, 'keep');
  const spine = (k: number, lift: number): { p: V3; d: THREE.Vector3; t: THREE.Vector3 } => {
    const i = Math.round(k * N), r = radius(k) + lift;
    return { p: [C[i].x + dorsal[i].x * r, C[i].y + dorsal[i].y * r, C[i].z + dorsal[i].z * r], d: dorsal[i], t: T[i] };
  };
  // Tail tip: golden bells and a tuft of plumes.
  s.aim([C[1].x, C[1].y, C[1].z], [-T[1].x, -T[1].y, -T[1].z], [0, 0.2, 1]);
  for (let i = 0; i < 4; i++) s.ell(0, 0, 0.012 + i * 0.021, 0.024 - i * 0.003, 0.024 - i * 0.003, 0.0135, GOLD, { seg: 12, rows: 7 });
  for (let i = 0; i < 5; i++) s.push(0, 0, 0.08, Math.PI / 2 - 0.35 * Math.cos(i * 1.257), 0, 0).push(0, 0, 0, 0, i * 1.257, 0.4 * Math.sin(i * 1.257)), plume(s, 0.17, 0.045, [0x8f0812, 0x08246e, 0x0b5f3e][i % 3], [0xffc414, 0x35c8f0, 0xff7a1a][i % 3], { nv: 5, sway: 0.35, phase: i * 0.2 }), s.pop().pop();
  s.pop();
  // Jewels riding on the ocelli of the visible coils.
  for (let i = 0; i < 17; i++) {
    const { p, d } = spine(0.17 + i * 0.038, 0.004);
    s.aim(p, [d.x, d.y, d.z], Math.abs(d.y) > 0.9 ? [0, 0, 1] : [0, 1, 0]);
    jewel(s, 0.021, i % 2 ? 0xff3b4e : 0x35c8f0, i * 0.13);
    s.pop();
  }
  // Plumed ridge up the neck.
  for (let i = 0; i < 16; i++) {
    const { p, d, t } = spine(lerp(PATH.neck + 0.004, 0.95, i / 15), -0.02);
    s.aim(p, [-t.x, -t.y, -t.z], [d.x, d.y, d.z]).push(0, 0, 0, 0.55);
    plume(s, 0.13 + 0.007 * i, 0.07, [0x8f0812, 0xb5480a, 0x08246e, 0x0b5f3e][i % 4], [0xff8a14, 0xffd23c, 0x35a0ff, 0x35e08a][i % 4], { bend: 0.6, nv: 5, sway: 0.2, phase: i * 0.13 });
    s.pop().pop();
  }
  // Collar hides the joint of the moving head.
  const e = C[N - 8], t = T[N - 8];
  s.aim([e.x, e.y, e.z], [t.x, t.y, t.z]);
  s.push(0, 0, 0, Math.PI / 2).lathe([[0.138, -0.035], [0.158, -0.03], [0.162, 0], [0.158, 0.03], [0.138, 0.035]], 34, goldSequins).pop();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    s.push(Math.sin(a) * 0.162, Math.cos(a) * 0.162, 0, -Math.cos(a) * (Math.PI / 2), Math.sin(a) * (Math.PI / 2));
    jewel(s, 0.02, i % 2 ? 0xff3b4e : 0x18d08a, i * 0.21);
    s.pop();
  }
  fan(s, { n: 22, a0: -Math.PI, a1: Math.PI * 0.91, r: 0.14, len: 0.17, wid: 0.07, z: -0.03, lean: -0.75, colors: [[0x8f0812, 0xff5a1c], [0xb5480a, 0xffd23c], [0x08246e, 0x35a0ff]], o: { nv: 5, bend: -0.4 } });
  s.pop();

  // Water lilies around the coil.
  for (const [x, z, R, g] of [[0.5, 0.66, 0.18, 0x3a9a3c], [0.22, 0.79, 0.105, 0x55ad3f], [-0.56, -0.66, 0.17, 0x2f8a3a], [0.56, -0.7, 0.155, 0x4aa53f], [0.2, -0.8, 0.1, 0x55ad3f], [-0.22, -0.8, 0.115, 0x3a9a3c], [0.655, 0.36, 0.085, 0x2f8a3a], [-0.665, 0.42, 0.08, 0x55ad3f]] as const) {
    s.push(x, DECK + 0.02, z, 0, rng.range(0, 6));
    pad(s, R, g);
    s.pop();
  }
  for (const [x, z, r] of [[0.52, 0.69, 0.09], [-0.53, -0.7, 0.085], [0.6, -0.66, 0.07], [-0.02, -0.82, 0.062], [-0.665, 0.42, 0.05]] as const) {
    s.push(x, DECK + 0.04, z, 0, rng.range(0, 6));
    lily(s, r);
    s.pop();
  }
  return s;
}

function buildHead(): Sculpt {
  const s = new Sculpt();
  s.field(headF, [-0.27, -0.18, -0.3], [0.27, 0.28, 0.74], 0.021, {
    color: EMERALD, tint: 0x063a24, rough: 0.24, metal: 0.12, det: D.scales, amt: 0.8, cell: 0.03,
    paint: (p) => {
      const x = Math.abs(p.x), { y, z } = p, m = roof(x, y, z);
      p.dx = Math.atan2(p.x, y - 0.03) * 5.6;
      p.dy = -z * 34;
      p.mix(0x7fe04a, 0.55 * smoothstep(0.05, 0, x) * smoothstep(0.1, 0.3, z));
      // Gold brow stripe, black mask through the eye, cream lips.
      const s1 = y - 0.135 - 0.12 * (0.33 - z);
      p.mix(0x06120c, smoothstep(0.05, 0.036, Math.abs(s1)) * smoothstep(0.08, 0.11, x) * smoothstep(-0.12, 0, z) * (1 - smoothstep(0.46, 0.56, z)));
      p.mix(0xffc21c, smoothstep(0.017, 0.009, Math.abs(s1 - 0.058)) * smoothstep(0.07, 0.1, x) * (1 - smoothstep(0.42, 0.5, z)));
      const lip = smoothstep(0.055, 0.035, m) * smoothstep(0.12, 0.2, z);
      p.mix(LIPS, lip);
      p.mix(0xd24a6e, smoothstep(0.018, 0.006, m)).mix(0x2c0614, smoothstep(0.35, 0.12, z) * smoothstep(0.015, 0, m));
      p.amt *= 1 - 0.7 * lip;
      p.mix(0x04100a, smoothstep(0.034, 0.018, Math.hypot(x - 0.05, y - 0.108, (z - 0.69) * 0.8)));
    },
  });
  s.twin(() => {
    s.eye(EYE, EYE_R, [0.72, 0.18, 0.68], { iris: 0xe8ff2a, rim: 0x2f6a00, white: 0x0c1a0a, pupil: 0.62, size: 1.12, glow: 1, slit: 0.27, hot: 1 });
    s.push(0.052, 0.0, 0.612).tube([[0, 0.02, -0.012], [0.002, -0.035, 0.012], [0, -0.09, 0.004], [-0.003, -0.135, -0.022]], (t) => 0.0165 * (1 - t) ** 0.65 + 0.0012, { color: 0xfffbe8, rough: 0.1 }, { seg: 10, n: 12 }).ell(0, 0.006, -0.004, 0.02, 0.016, 0.02, { color: 0xc23a62, rough: 0.25 }, { seg: 10 }).pop();
    for (let i = 0; i < 6; i++) s.push(0.082 + i * 0.0065, 0.008, 0.54 - i * 0.062).tube([[0, 0.006, 0], [0, -0.012, 0.004], [-0.002, -0.032 + i * 0.002, -0.006]], (t) => 0.007 * (1 - t) ** 0.7 + 0.0008, { color: 0xfffbe8, rough: 0.12 }, { seg: 6, n: 5 }).pop();
    // Backswept golden horns.
    s.tube([[0.1, 0.175, 0.12], [0.15, 0.225, 0.03], [0.17, 0.27, -0.08], [0.15, 0.3, -0.19]], (t) => 0.026 * (1 - t) ** 0.7 + 0.002, { ...GOLD, det: D.rope, amt: 0.25, tint: 0x9a5c08, rep: [1, 9], cell: 0.01 }, { seg: 10, n: 18 });
  });
  // Brow jewel in a sun.
  const o: V3 = [0, 0.05, 0.16], n = new THREE.Vector3(0, 0.92, 0.42).normalize(), t = hit(headF, o, n.x, n.y, n.z, 0.5) + 0.002;
  s.aim([o[0] + n.x * t, o[1] + n.y * t, o[2] + n.z * t], [n.x, n.y, n.z]).puff(scaled(star(10, 0.68, 2), 0.066), 0.012, goldSequins, { rings: 3, skirt: 0.02 });
  s.push(0, 0, 0.01);
  jewel(s, 0.029, 0xff2f4e, 0.2, 10);
  s.pop().pop();
  for (let i = 0; i < 6; i++) {
    const z = 0.36 + i * 0.045, d = hit(headF, [0, 0.03, z], 0, 1, 0, 0.4) + 0.001;
    s.push(0, 0.03 + d, z, -Math.PI / 2 + 0.12);
    jewel(s, 0.0125 - i * 0.0009, i % 2 ? 0xffffff : 0x35c8f0, i * 0.15);
    s.pop();
  }
  // Feather crown.
  s.push(0, 0.1, 0.02);
  fan(s, { n: 19, a0: -1.72, a1: 1.72, r: 0.12, len: (k) => 0.17 + 0.13 * Math.sin(k * Math.PI), wid: 0.085, z: -0.05, lean: -0.42, colors: [[0x8f0812, 0xffc414, 0xe8301a, 0x1258d8], [0x08246e, 0x35c8f0, 0x1258d8, 0xff3b4e], [0x0b5f3e, 0xb8f05a, 0x18a04a, 0xff8a14]], o: { bend: -0.25, sway: 0.3, nv: 7 } });
  fan(s, { n: 17, a0: -1.62, a1: 1.62, r: 0.115, len: (k) => 0.09 + 0.075 * Math.sin(k * Math.PI), wid: 0.07, z: -0.015, lean: -0.2, colors: [[0xb5480a, 0xffe27a], [0xe8860c, 0xfff6d8]], o: { bend: 0.3, nv: 5 } });
  s.pop();
  return s;
}

function buildJaw(): Sculpt {
  const s = new Sculpt();
  const skin: Skin = { color: EMERALD, tint: 0x063a24, rough: 0.26, metal: 0.1, det: D.scales, amt: 0.6, cell: 0.03 };
  s.push(-JAW[0], -JAW[1], -JAW[2]);
  s.field(jawF, [-0.21, -0.27, -0.1], [0.21, 0.07, 0.58], 0.021, {
    ...skin,
    paint: (p) => {
      const x = Math.abs(p.lx), y = p.ly, z = p.lz, m = pit(x, y + 0.3 * z - 0.035, z);
      p.dx = p.lx * 34;
      p.dy = -z * 34;
      p.mix(BELLY, smoothstep(-0.2, -0.75, p.ny)).mix(LIPS, smoothstep(0.05, 0.03, m) * smoothstep(0.05, 0.15, z));
      p.mix(0xd24a6e, smoothstep(0.018, 0.006, m)).mix(0x2c0614, smoothstep(0.2, 0.02, z) * smoothstep(0.015, 0, m));
    },
  });
  // Forked tongue tasting the air.
  const red: Skin = { color: 0xff2038, rough: 0.18, glow: 0.12, sway: (p) => 0.75 * smoothstep(0.35, 0.95, p.z + 0.05), phase: 0.3 };
  s.tube([[0, -0.07, 0.08], [0, -0.1, 0.32], [0, -0.105, 0.55], [0, -0.09, 0.68]], (t) => 0.021 - 0.009 * t, red, { seg: 10, n: 16, flat: 0.45, up: [1, 0, 0] });
  s.twin(() => s.tube([[0.002, -0.09, 0.67], [0.014, -0.085, 0.74], [0.036, -0.066, 0.81], [0.052, -0.028, 0.865]], (t) => 0.0108 * (1 - t) ** 0.8 + 0.001, red, { seg: 8, n: 12 }));
  s.twin(() => {
    s.tube([[0.04, -0.135, 0.485], [0.041, -0.1, 0.5], [0.04, -0.066, 0.492]], (t) => 0.0115 * (1 - t) ** 0.65 + 0.001, { color: 0xfffbe8, rough: 0.1 }, { seg: 8, n: 8 });
    for (let i = 0; i < 5; i++) s.push(0.056 + i * 0.008, -0.118 + i * 0.017, 0.43 - i * 0.06).tube([[0, -0.006, 0], [0, 0.014, 0.003], [-0.001, 0.03, -0.004]], (t) => 0.0062 * (1 - t) ** 0.7 + 0.0008, { color: 0xfffbe8, rough: 0.12 }, { seg: 6, n: 5 }).pop();
  });
  return s;
}

function buildLids(): Sculpt {
  const l = new Sculpt(), r = EYE_R * 1.07;
  l.twin(() => l.push(EYE[0], 0, 0).grid(steps(14, -0.6, 1.55), steps(7, LID, 2.7), (b, e, p) => {
    const k = e + 0.42 * (1 - (e - LID) / 2.1) * (b - 0.75);
    p.set(Math.sin(b) * r, Math.cos(b) * Math.sin(k) * r, Math.cos(b) * Math.cos(k) * r);
  }, { color: 0x0f7a3c, tint: 0x063a24, rough: 0.3, det: D.scales, amt: 0.8, rep: [5, 5], cell: 0.02, paint: (p) => p.mix(0x04100a, smoothstep(LID + 0.3, LID + 0.18, p.v)) }).pop());
  return l;
}

function hypnotise(rig: Rig, time: number): void {
  const { head, jaw, lids } = rig.parts;
  head.rotation.set(0.07 * Math.sin(time * 0.9), 0.17 * Math.sin(time * 0.62), 0.08 * Math.sin(time * 0.62 + 1.1));
  jaw.rotation.x = 0.05 + 0.07 * Math.sin(time * 1.4);
  lids.rotation.x = 1.4 * blink(time, 6.1);
}

export function alegoriaCobra(): Model {
  return {
    parts: [
      { geo: buildBody().build({ reach: 0.055, ao: 0.9, shadow: 0.2 }) },
      { geo: buildHead().build({ reach: 0.035, ao: 0.75, shadow: 0.14 }), name: 'head', pos: JOINT },
      { geo: buildJaw().build({ reach: 0.03, ao: 0.6 }), name: 'jaw', pos: JAW, parent: 'head' },
      { geo: buildLids().build({ ao: 0 }), name: 'lids', pos: [0, EYE[1], EYE[2]], parent: 'head' },
    ],
    animate: hypnotise,
    tied: FOOT,
  };
}
