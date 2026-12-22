/** Underneath the bed: ladder chassis, live axle, springs, final drive and rear mudguards. */
import { Vector3 } from 'three';
import type { Loadout } from '../contracts';
import { MOTOCAR as M } from '../spec';
import { decalRect } from './atlas';
import { type Frame, type Kit, type P2, type Part, S, type V3, circle, rrect } from './kit';
import { paintUv } from './paint';
import { B, REST, SHAFT, SPRING_BOT, SPRING_LEN, SPRING_TOP } from './rig';

const SIDES = [1, -1] as const;
const AX: V3 = [0, M.rearR, M.rearZ];

function chassis(k: Kit, l: Loadout) {
  const old = l.engine === 0 ? 0.32 : 0;
  k.on(B.body).use(S.frame, undefined, { wear: old });
  for (const s of SIDES) {
    k.box(s * 0.28, 0.574, -0.785, 0.045, 0.052, 1.8, { b: 0.006 });
    // Braces from the engine cradle up to the bed, with weld gussets.
    k.pipe([[s * 0.085, 0.25, 0.17], [s * 0.2, 0.42, -0.02], [s * 0.28, 0.555, -0.2]], 0.0145);
    k.pipe([[s * 0.12, 0.71, 0.0], [s * 0.2, 0.655, -0.02], [s * 0.28, 0.6, -0.08]], 0.0145);
    k.push(s * 0.28, 0.555, -0.17, 0, Math.PI / 2).plate([[0, 0], [0.1, 0], [0, -0.075]], 0.006).pop();
    k.push(s * 0.28, 0.555, -0.24, 0, -Math.PI / 2).plate([[0, 0], [0.09, 0], [0, -0.06]], 0.006).pop();
    for (const z of [M.rearZ + 0.4, M.rearZ - 0.4]) {
      k.box(s * 0.345, 0.545, z, 0.09, 0.05, 0.05, { b: 0.005 });
      k.use(S.steel).bolt([s * 0.392, 0.51, z], [s, 0, 0], 0.01).use(S.frame, undefined, { wear: old });
    }
    k.box(s * 0.42, 0.604, M.rearZ + 0.07, 0.12, 0.03, 0.07, { b: 0.005 });
  }
  for (const z of [-0.09, -0.5, -1.36, -1.6]) k.box(0, 0.618, z, 1.31, 0.036, 0.045, { b: 0.005 });
  k.box(0, 0.618, M.rearZ, 0.98, 0.036, 0.045, { b: 0.005 });
  k.pipe([[-0.28, 0.575, -0.48], [0.28, 0.575, -0.48]], 0.016).pipe([[-0.28, 0.575, -1.38], [0.28, 0.575, -1.38]], 0.016);
}

function springs(k: Kit, l: Loadout) {
  const t = l.suspension;
  const wear = t === 0 ? 0.62 : 0;
  // Leaf packs flex between chassis and axle through their weights.
  const N = 10;
  const leaves = [2, 4, 5, 5][t];
  const eyeY = 0.505, midY = M.rearR + 0.048 + leaves * 0.0075;
  k.skin((p) => {
    const d = (p.z - M.rearZ) / 0.4;
    return [B.body, B.axle, Math.max(0, 1 - d * d)];
  });
  for (const s of SIDES) {
    for (let i = 0; i < leaves; i++) {
      const half = 0.4 - i * 0.078, off = i * 0.0078;
      k.use(t === 3 && i === 0 ? S.polished : S.darkSteel, t === 0 ? 0x6a5442 : 0x4b4e54, { wear });
      const frames: Frame[] = [];
      for (let j = 0; j <= N; j++) {
        const d = ((j / N) * 2 - 1) * half, q = d / 0.4, y = midY + (eyeY - midY) * q * q - off;
        const slope = (2 * (eyeY - midY) * q) / 0.4, inv = 1 / Math.hypot(1, slope);
        frames.push({ c: new Vector3(s * 0.365, y, M.rearZ + d), u: new Vector3(1, 0, 0), v: new Vector3(0, inv, -slope * inv) });
      }
      k.sweep([[-0.0225, -0.0033], [0.0225, -0.0033], [0.0225, 0.0033], [-0.0225, 0.0033]], frames, { closed: true, caps: true });
    }
    k.use(S.steel, undefined, { wear });
    for (const z of [-0.4, 0.4]) k.cyl([s * 0.34, eyeY, M.rearZ + z], [s * 0.39, eyeY, M.rearZ + z], 0.014, undefined, { seg: 10 });
  }
  k.skin(null).on(B.axle);
  for (const s of SIDES) {
    // U-bolts and saddle clamp.
    k.use(t === 3 ? S.coat : S.steel, t === 3 ? 0xcf1a20 : undefined, { wear }).box(s * 0.365, midY + 0.008, M.rearZ, 0.062, 0.01, 0.09);
    k.use(S.steel, undefined, { wear });
    for (const z of [-0.03, 0.03]) k.pipe([[s * 0.338, midY + 0.022, M.rearZ + z], [s * 0.338, M.rearR - 0.034, M.rearZ + z], [s * 0.392, M.rearR - 0.034, M.rearZ + z], [s * 0.392, midY + 0.022, M.rearZ + z]], 0.0045, { sides: 6, bend: 0.02 });
    k.box(s * 0.365, M.rearR - 0.03, M.rearZ, 0.066, 0.008, 0.086);
  }

  // Coil-over units.
  const wire = [0.0042, 0.0068, 0.0066, 0.0085][t], R = [0.031, 0.034, 0.034, 0.04][t], turns = [10, 7, 7.5, 6.5][t];
  const color = [0x8a5a3a, 0xffb81c, 0x1f6fe8, 0xe11d22][t];
  for (const s of SIDES) {
    const up = s > 0 ? B.shockLU : B.shockRU, down = up + 1, coil = up + 2;
    k.on(up).pushM(REST[up]);
    k.use(S.steel, undefined, { wear }).cyl([-0.022, 0, 0], [0.022, 0, 0], 0.013, undefined, { seg: 12 }).use(S.rubber).cyl([-0.026, 0, 0], [0.026, 0, 0], 0.008, undefined, { seg: 8 });
    k.use(t === 0 ? S.steel : t === 1 ? S.gloss : S.polished, undefined, { wear });
    const r = [0.009, 0.019, 0.02, 0.023][t];
    k.lathe([0, 0.008, 0], [0, 1, 0], [[0, 0], [r, 0.003], [r, 0.17], [r * 0.8, 0.176], [0, 0.176]], { seg: 14 });
    k.use(t >= 2 ? S.gold : S.steel, undefined, { wear }).lathe([0, SPRING_TOP - 0.012, 0], [0, 1, 0], [[r, 0], [R + wire, 0.002], [R + wire, 0.01], [r, 0.012]], { seg: 18 });
    if (t >= 2) {
      // Piggyback gas reservoir.
      const g = t === 3 ? 0.021 : 0.017;
      k.use(t === 3 ? S.gold : S.polished, undefined).lathe([0, -0.004, -R - g - 0.008], [0, 1, 0], [[0, 0], [g * 0.8, 0], [g, 0.006], [g, 0.12], [g * 0.8, 0.128], [0, 0.128]], { seg: 14 });
      k.use(S.gloss).lathe([0, 0.03, -R - g - 0.008], [0, 1, 0], [[g + 0.001, 0], [g + 0.0022, 0.002], [g + 0.0022, 0.05], [g + 0.001, 0.052]], { seg: 14 });
      k.use(S.steel).box(0, 0.008, -R * 0.55, 0.016, 0.016, R + 0.02);
    }
    k.pop().on(down).pushM(REST[down]);
    k.use(S.steel, undefined, { wear }).cyl([-0.022, 0, 0], [0.022, 0, 0], 0.013, undefined, { seg: 12 });
    k.use(t === 0 ? S.steel : S.chrome, undefined, { wear }).cyl([0, 0.01, 0], [0, 0.2, 0], t === 0 ? 0.006 : 0.0095, undefined, { seg: 10 });
    k.use(t >= 2 ? S.gold : S.steel, undefined, { wear }).lathe([0, 0.012, 0], [0, 1, 0], [[0.012, 0], [0.022, 0.03], [R + wire, SPRING_BOT - 0.022], [R + wire, SPRING_BOT - 0.012], [0.01, SPRING_BOT - 0.01]], { seg: 18 });
    k.pop().on(coil).pushM(REST[coil]).use(S.coat, color, { wear: t === 0 ? 0.66 : 0 });
    if (t === 3) {
      // Dual-rate stack split by a floating collar.
      k.spring([0, 0, 0], [0, SPRING_LEN * 0.3, 0], R, wire * 0.8, 3.5, { per: 10, sides: 5 }).use(S.gold).lathe([0, SPRING_LEN * 0.3, 0], [0, 1, 0], [[R - 0.012, 0], [R + wire, 0.001], [R + wire, 0.007], [R - 0.012, 0.008]], { seg: 18 });
      k.use(S.coat, color).spring([0, SPRING_LEN * 0.3 + 0.008, 0], [0, SPRING_LEN, 0], R, wire, 4.2, { per: 10, sides: 5 });
    } else k.spring([0, 0, 0], [0, SPRING_LEN, 0], R, wire, turns, { per: 9, sides: 4 });
    k.pop();
  }
}

function axle(k: Kit, l: Loadout) {
  const wear = l.engine === 0 ? 0.45 : 0;
  k.on(B.axle).push(...AX);
  k.use(S.frame, 0x24262a, { wear }).cyl([-0.545, 0, 0], [0.545, 0, 0], 0.027, undefined, { seg: 14 });
  for (const s of SIDES) {
    k.lathe([s * 0.2, 0, 0], [s, 0, 0], [[0.052, -0.09], [0.036, 0], [0.027, 0.03]], { seg: 16, crease: 1 });
    k.use(l.brakes >= 2 ? S.polished : S.alu, undefined, { wear }).lathe([s * 0.522, 0, 0], [s, 0, 0], [[0.03, 0], [0.102, 0.004], [0.106, 0.012], [0.1, 0.018], [0.03, 0.02]], { seg: 24 });
    k.use(S.frame, 0x24262a, { wear }).box(s * 0.468, 0.02, -0.032, 0.05, 0.05, 0.05);
    if (l.brakes === 3) {
      k.use(S.coat, 0xd8171e).push(s * 0.592, 0.075, 0.09, 0.85).box(0, 0, 0, 0.05, 0.085, 0.046, { b: 0.008 }).pop();
    }
  }
  // Differential pumpkin with ribbed housing and bolted rear cover.
  const dx = SHAFT.b[0];
  const body = l.engine >= 3 ? S.alu : S.frame;
  k.use(body, l.engine >= 3 ? undefined : 0x2a2c31, { wear }).ball(dx, 0, 0, 0.098, 0.104, 0.1, { seg: 20 });
  k.lathe([dx, 0, 0.05], [0, 0, 1], [[0.075, 0], [0.055, 0.045], [0.036, 0.075], [0.034, 0.1]], { seg: 16, crease: 1 });
  k.use(l.engine >= 3 ? S.gold : S.steel, undefined, { wear }).push(dx, 0, -0.078, 0, Math.PI).plate(circle(0.083, 20), 0.014, { b: 0.004 });
  k.lathe([0, 0, 0.006], [0, 0, 1], [[0.066, 0], [0.056, 0.014], [0.03, 0.022], [0, 0.024]], { seg: 20, crease: 1 }).use(S.steel);
  for (let i = 0; i < 8; i++) k.bolt([Math.cos((i / 8) * 6.283) * 0.074, Math.sin((i / 8) * 6.283) * 0.074, 0.007], [0, 0, 1], 0.0058);
  k.pop().pop();
}

function drive(k: Kit, l: Loadout) {
  if (l.engine >= 3) {
    // Prop shaft with universal joints.
    const L = Math.hypot(SHAFT.a[1] - SHAFT.b[1], SHAFT.a[2] - SHAFT.b[2]);
    k.on(B.shaft).pushM(REST[B.shaft]).use(l.engine === 4 ? S.chrome : S.darkSteel);
    k.lathe([0, 0.07, 0], [0, 1, 0], [[0.016, 0], [0.026, 0.02], [0.026, L - 0.16], [0.016, L - 0.14]], { seg: 16, crease: 1 });
    k.use(S.coat, 0xd8171e).lathe([0, L * 0.45, 0], [0, 1, 0], [[0.0265, 0], [0.0275, 0.002], [0.0275, 0.05], [0.0265, 0.052]], { seg: 16 });
    k.use(S.steel);
    for (const y of [0.035, L - 0.035]) {
      k.cyl([-0.03, y, 0], [0.03, y, 0], 0.0085, undefined, { seg: 8 }).cyl([0, y, -0.03], [0, y, 0.03], 0.0085, undefined, { seg: 8 });
      for (const s of SIDES) k.box(s * 0.027, y + 0.018, 0, 0.009, 0.045, 0.024).box(0, y - 0.018, s * 0.027, 0.024, 0.045, 0.009);
    }
    k.cyl([0, 0, 0], [0, 0.016, 0], 0.03, undefined, { seg: 14 }).cyl([0, L - 0.012, 0], [0, L + 0.012, 0], 0.032, undefined, { seg: 14 }).pop();
    return;
  }
  // Long roller chain down the left side.
  const x = 0.125, zF = 0.2, yF = 0.362, rF = 0.034, zR = M.rearZ, yR = M.rearR, rR = 0.088;
  const len = zF - zR;
  const color = l.engine === 2 ? S.gold : S.steel;
  k.skin((p) => [B.body, B.axle, Math.min(1, Math.max(0, (zF - p.z) / len))]);
  k.use(color, l.engine === 2 ? undefined : 0x77726b, { wear: l.engine === 0 ? 0.6 : 0 });
  const n = 32;
  for (const e of SIDES) for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, sag = e < 0 ? Math.sin(t * Math.PI) * 0.02 : Math.sin(t * Math.PI) * 0.006;
    const y = yF + e * rF + (yR + e * rR - yF - e * rF) * t - sag;
    k.box(x, y, zF - len * t, i % 2 ? 0.013 : 0.009, i % 2 ? 0.0115 : 0.009, 0.031, { b: 0 });
  }
  k.skin(null).on(B.axle);
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * Math.PI;
    k.push(x, yR, zR, -a).box(0, rR, 0, i % 2 ? 0.013 : 0.009, 0.01, 0.019, { b: 0 }).pop();
  }
  const teeth: P2[] = [];
  for (let i = 0; i < 48; i++) {
    const r = i % 2 ? rR + 0.003 : rR - 0.007;
    teeth.push([Math.cos((i / 48) * 6.283) * r, Math.sin((i / 48) * 6.283) * r]);
  }
  k.push(x, yR, zR, 0, Math.PI / 2).use(S.steel, undefined, { wear: l.engine === 0 ? 0.4 : 0 });
  k.plate(teeth, 0.005, { holes: Array.from({ length: 6 }, (_, i) => circle(0.014, 8, Math.cos((i / 6) * 6.283) * 0.055, Math.sin((i / 6) * 6.283) * 0.055)) }).pop();
  // Guard over the top run.
  k.on(B.body).use(S.frame, undefined, { wear: l.engine === 0 ? 0.35 : 0 });
  k.push(x + 0.016, 0.424, -0.18, 0.035).box(0, 0, 0, 0.003, 0.048, 0.62).box(-0.014, 0.024, 0, 0.031, 0.003, 0.62).pop();
}

function fenders(k: Kit, l: Loadout) {
  const R = M.rearR + 0.052, half = l.tires === 3 ? 0.1 : 0.093;
  for (const s of SIDES) {
    const c: V3 = [s * M.rearX, M.rearR, M.rearZ];
    k.on(B.body).into('paint').use(S.coat, 0xffffff, { wear: l.engine === 0 ? 0.12 : 0 });
    k.map((p, u) => paintUv('gen', 0.1 + u / 1.5, 0.5 + (p.x - c[0]) / 0.512)).fender(c, R, -1.5, 1.42, half, { crown: 0.012, seg: 16, lip: 0.012 }).map(null).into('solid');
    k.use(S.steel, undefined, { wear: l.engine === 0 ? 0.4 : 0 });
    for (const a of [-1.28, 1.2]) {
      const y = c[1] + Math.cos(a) * (R - 0.012), z = c[2] + Math.sin(a) * (R - 0.012);
      k.pipe([[c[0] - s * half, y, z], [c[0] - s * 0.14, y + 0.03, z], [s * 0.3, 0.56, z - Math.sign(a) * -0.02]], 0.0055, { bend: 0.03, sides: 6 });
    }
    // Short rubber flap with the team emblem.
    const y = c[1] + Math.cos(1.5) * R, z = c[2] - Math.sin(1.5) * R;
    k.push(c[0], y - 0.04, z - 0.004, 0.06).use(S.rubber).plate(rrect(half * 1.92, 0.125, 0.012), 0.006);
    k.push(0, -0.004, -0.0036, 0, Math.PI).use(S.decal).card(rrect(0.1, 0.1, 0.012), decalRect('flap')).pop();
    k.use(S.steel);
    for (const x of [-0.06, 0, 0.06]) k.bolt([x, 0.05, -0.003], [0, 0, -1], 0.0055);
    k.pop();
  }
}

export const UNDER_PARTS: readonly Part[] = [
  { id: 'chassis', key: (l) => `${l.engine === 0}`, build: chassis },
  { id: 'springs', noShadow: true, key: (l) => `${l.suspension}`, build: springs },
  { id: 'axle', noShadow: true, key: (l) => `${l.engine}|${l.brakes}`, build: axle },
  { id: 'drive', noShadow: true, key: (l) => `${l.engine}`, build: drive },
  { id: 'fenders', key: (l) => `${l.tires === 3}|${l.engine === 0}`, build: fenders },
];
