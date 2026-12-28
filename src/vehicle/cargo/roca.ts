/** Produce of the farming communities outside Parintins. */
import { lerp, smoothstep, TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { plastic, rope, solidOnly, wood, type Model } from './model';
import { D, noise, Sculpt, steps, type Skin, type V3 } from './sculpt';

/** A slatted crate of six amber jars from the Macurany meliponaries. */
export function mel(v: number): Model {
  const s = new Sculpt(), pine = wood(0xe3aa5a), rim = wood(0x985226);
  const lid = plastic(v ? 0x168675 : 0xd44321, 0.32);
  s.rbox(0, 0, 0, 0.5, 0.018, 0.36, 0.004, rim);
  for (const side of [-1, 1]) {
    for (const z of [-0.16, 0.16]) s.rbox(side * 0.23, 0, z, 0.033, 0.258, 0.033, 0.004, rim);
    for (const y of [0.016, 0.095]) {
      s.rbox(0, y, side * 0.171, 0.5, 0.046, 0.018, 0.003, pine);
      s.rbox(side * 0.24, y, 0, 0.018, 0.046, 0.32, 0.003, pine);
    }
    s.rbox(side * 0.232, 0.212, 0, 0.024, 0.047, 0.35, 0.005, pine);
  }
  for (const x of [-0.144, 0, 0.144]) for (const z of [-0.077, 0.077]) {
    s.push(x, 0.018, z);
    s.lathe([[0.06, 0], [0.067, 0.009], [0.067, 0.161], [0.052, 0.178], [0.052, 0.199]], 14,
      { color: v ? 0xee900e : 0xc56709, rough: 0.13, sheen: 0.52, tint: 0xffed92 });
    s.lathe([[0.068, 0.06], [0.068, 0.12]], 14, { color: 0xfff2bc, rough: 0.7 });
    s.lathe([[0.056, 0.189], [0.06, 0.192], [0.06, 0.215], [0.054, 0.22], [0, 0.22]], 14, lid);
    s.lathe([[0.036, 0.221], [0, 0.221]], 6, { color: 0xffcf42, rough: 0.52 });
    s.pop();
  }
  return solidOnly(s, { reach: 0.025 });
}

// ---------------------------------------------------------------- cheiro-verde

const STEM: Skin = { color: 0x57a63a, rough: 0.5, paint: (p) => p.mix(0xf3f6dc, 1 - smoothstep(0.02, 0.3, p.v)).mix(0x2f7f2c, smoothstep(0.55, 1, p.v)) };
const BAND = plastic(0xe0392b, 0.4);

/** Rubber band around the stems. */
const band = (s: Sculpt, y: number, r: number) => s.lathe([[r, y - 0.006], [r + 0.004, y - 0.003], [r + 0.004, y + 0.003], [r, y + 0.006]], 12, BAND);

/** Chives: a sheaf of hollow blades that spread and flop over. */
function chives(s: Sculpt, rng: Rng, len: number) {
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.021 * Math.sqrt((i + 0.5) / 16), out = rng.range(0.03, 0.1), l = len * rng.range(0.8, 1.05), x = Math.sin(a), z = Math.cos(a);
    s.tube([[x * r, 0, z * r], [x * r * 1.1, l * 0.45, z * r * 1.1], [x * (r + out * 0.4), l * 0.8, z * (r + out * 0.4)], [x * (r + out), l * (0.98 - out), z * (r + out)]], (t) => 0.0052 * (1 - 0.7 * t ** 3), STEM, { seg: 4, n: 6 });
  }
  band(s, len * 0.3, 0.026);
}

/** Coriander: thin stalks under a cloud of small fringed leaves. */
function coriander(s: Sculpt, rng: Rng, len: number) {
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.016 * Math.sqrt(i / 9), out = rng.range(0.02, 0.075), x = Math.sin(a), z = Math.cos(a), top: V3 = [x * (r + out), len * rng.range(0.66, 0.86), z * (r + out)];
    s.tube([[x * r, 0, z * r], [x * r, len * 0.4, z * r], top], 0.0032, STEM, { seg: 3, n: 4 });
    for (let k = 0; k < 7; k++) {
      s.push(top[0] + rng.range(-0.022, 0.022), top[1] + rng.range(-0.05, 0.03), top[2] + rng.range(-0.022, 0.022), rng.range(0.2, 1.2), rng.range(0, TAU));
      s.blade(0.046, 0.046, { color: rng.pick([0x3f9a35, 0x55ad3c, 0x2f8230]), rough: 0.5, det: D.none }, { bend: 0.5, cup: 0.2, nu: 2, nv: 3 }).pop();
    }
  }
  band(s, len * 0.3, 0.021);
}

/** Collard greens: broad blue-green leaves with a pale rib. */
function collards(s: Sculpt, rng: Rng, len: number) {
  const skin: Skin = { color: 0x2c7a4a, tint: 0x9fce9a, rough: 0.5, amt: 0.5, paint: (p) => p.mix(0xd9ecc0, 0.85 * (1 - smoothstep(0.03, 0.14, Math.abs(p.u)))).mix(0x5da66a, 0.4 * noise(p.x * 40, p.y * 40, p.z * 40)) };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rng.range(-0.2, 0.2);
    s.push(Math.sin(a) * 0.012, 0, Math.cos(a) * 0.012, 0, a).push(0, 0, 0, rng.range(0.04, 0.16));
    s.blade(len * rng.range(0.9, 1.05), 0.13, skin, { bend: rng.range(0.45, 0.8), cup: 0.4, nu: 4, nv: 8, wave: 0.12, shape: (t) => (t < 0.34 ? 0.1 : 0.1 + 0.9 * Math.sin(Math.PI * ((t - 0.34) / 0.66) ** 0.62) ** 0.6) }).pop().pop();
  }
  band(s, len * 0.24, 0.02);
}

export function verdura(v: number): Model {
  const s = new Sculpt(), rng = new Rng(1907 + v * 31);
  const W = 0.52, Z = 0.36, H = 0.19;
  const crate = plastic([0xffc21c, 0xf4efe2][v % 2], 0.4);
  // Vented plastic crate: floor, corner posts, slotted walls and a thick rim.
  s.rbox(0, 0, 0, W - 0.02, 0.012, Z - 0.02, 0.004, crate, { round: 1 });
  for (const x of [1, -1]) for (const z of [1, -1]) s.rbox(x * (W / 2 - 0.016), 0, z * (Z / 2 - 0.016), 0.032, H, 0.032, 0.008, crate);
  for (const k of [1, -1]) {
    for (const y of [0.012, 0.074, 0.136]) {
      s.rbox(0, y, k * (Z / 2 - 0.008), W - 0.05, 0.034, 0.012, 0.004, crate, { round: 1 });
      s.rbox(k * (W / 2 - 0.008), y, 0, 0.012, 0.034, Z - 0.05, 0.004, crate, { round: 1 });
    }
    for (let i = -2; i <= 2; i++) s.rbox(i * 0.088, 0.01, k * (Z / 2 - 0.009), 0.012, H - 0.02, 0.01, 0.003, crate, { round: 1 });
    for (const z of [-0.07, 0, 0.07]) s.rbox(k * (W / 2 - 0.009), 0.01, z, 0.01, H - 0.02, 0.012, 0.003, crate, { round: 1 });
    s.rbox(0, H - 0.022, k * (Z / 2 - 0.004), W + 0.008, 0.024, 0.02, 0.006, crate);
    s.rbox(k * (W / 2 - 0.004), H - 0.022, 0, 0.02, 0.024, Z + 0.008, 0.006, crate);
  }
  // Wet cloth around the roots.
  s.surf(16, 10, (a, b, p) => p.set((a - 0.5) * (W - 0.04), 0.1 + 0.03 * noise(a * 9, b * 7), (0.5 - b) * (Z - 0.04)), { color: 0xd9dcc4, tint: 0x9aa083, rough: 0.9, det: D.cloth, amt: 0.6 }, 'keep');
  const kinds = [chives, coriander, collards];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const x = (i - 1.5) * 0.118, z = (j - 0.5) * 0.15;
    // Every bunch leans away from the middle of the crate.
    s.push(x, 0.085, z, z * 1.5 + rng.range(-0.08, 0.08), rng.range(-0.5, 0.5), -x * 1.1 + rng.range(-0.08, 0.08));
    kinds[(i + j * 2 + v) % 3](s, rng, 0.31);
    s.pop();
  }
  return solidOnly(s, { reach: 0.03 });
}

// ---------------------------------------------------------------- castanha

const SHELL: Skin = { color: 0x7a4a26, tint: 0x3f2210, rough: 0.8, det: D.grain, amt: 0.8 };

/** Brazil nut in its shell: a three-sided wedge, like the segment of an orange. */
function nut(s: Sculpt, rng: Rng, x: number, y: number, z: number, k = 1) {
  s.push(x, y, z, rng.range(-0.7, 0.7), rng.range(0, TAU), rng.range(-0.7, 0.7));
  s.ell(0, 0, 0, 0.026 * k, 0.0125 * k, 0.0125 * k, { ...SHELL, color: rng.pick([0x7a4a26, 0x8a5a30, 0x693c1e]) }, { seg: 9, rows: 5, warp: (p) => { p.y += 0.35 * Math.abs(p.z) - (p.x * p.x) / (0.05 * k); } });
  s.pop();
}

export function castanha(v: number): Model {
  const s = new Sculpt(), rng = new Rng(2203 + v * 41);
  const w = 0.236, H = 0.31;
  for (const k of [1, -1]) {
    // Square 18-litre tin, dented and worn down to bare metal along its edges.
    const x = k * 0.128, paint = (k > 0) === (v % 2 === 0) ? 0xe8b52a : 0x2f8f57;
    const tin: Skin = {
      color: paint, tint: 0xb9b4a8, rough: 0.38, metal: 0.25, det: D.scuff, amt: 0.35,
      paint: (p) => {
        const edge = Math.max(Math.abs(p.lx - x), Math.abs(p.lz)) / (w / 2), rib = Math.min(Math.abs(p.y - 0.05), Math.abs(p.y - 0.265));
        p.mix(0xb7b2a6, 0.7 * smoothstep(0.93, 1, edge) * noise(p.x * 40, p.y * 30, p.z * 40)).mix(0x7a4a2a, 0.55 * (1 - smoothstep(0, 0.05, p.y))).mul(1 - 0.25 * (1 - smoothstep(0, 0.008, rib)));
      },
    };
    s.rbox(x, 0, 0, w, H, w, 0.012, tin, { round: 2, div: [4, 8, 4], warp: (p) => { p.x += 0.004 * Math.sin(p.y * 31 + p.z * 17 + k); p.z += 0.004 * Math.sin(p.y * 27 + p.x * 19); } });
    for (const y of [0.05, 0.265]) s.rbox(x, y - 0.005, 0, w + 0.005, 0.01, w + 0.005, 0.005, tin, { round: 1 });
    for (const a of [0, Math.PI]) s.push(x, 0.158, 0, 0, a).push(0, 0, w / 2 + 0.0055).decal('castanha', 0.19, 0.134, { color: 0xfff3d2, rough: 0.6 }).pop().pop();
    // Rolled rim, heaped nuts, and the wooden bar everybody carries these tins by.
    for (const q of [1, -1]) {
      s.rbox(x, H - 0.004, q * (w / 2 - 0.004), w + 0.004, 0.01, 0.012, 0.004, { color: 0xc6c1b4, rough: 0.35, metal: 0.7 }, { round: 1 });
      s.rbox(x + q * (w / 2 - 0.004), H - 0.004, 0, 0.012, 0.01, w + 0.004, 0.004, { color: 0xc6c1b4, rough: 0.35, metal: 0.7 }, { round: 1 });
    }
    const heap = (px: number, pz: number) => H - 0.002 + 0.05 * Math.max(0, 1 - Math.hypot(px, pz) / 0.13);
    s.surf(10, 10, (a, b, p) => { const px = (a - 0.5) * (w - 0.02), pz = (0.5 - b) * (w - 0.02); p.set(x + px, heap(px, pz) - 0.012, pz); }, { ...SHELL, color: 0x4a2a14 }, 'keep');
    for (let i = 0; i < 44; i++) {
      const r = 0.098 * Math.sqrt((i + 0.5) / 44), a = i * 2.39996, px = Math.sin(a) * r, pz = Math.cos(a) * r;
      nut(s, rng, x + px, heap(px, pz) + 0.004, pz);
    }
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) nut(s, rng, x + cx * 0.092, H + 0.003, cz * 0.092);
    s.tube([[x - w / 2 - 0.008, H + 0.012, 0.045], [x + w / 2 + 0.008, H + 0.012, 0.045]], 0.0115, wood(0xb98850), { seg: 8, n: 2 });
  }
  // The pod they fall in: hard as a cannonball, one of them sawn open.
  const pod: Skin = { color: 0x5a3a20, tint: 0x2f1c0e, rough: 0.95, det: D.grain, amt: 1, paint: (p) => p.mix(0x8a6a48, 0.5 * noise(p.x * 60, p.y * 60, p.z * 60)) };
  s.push(-0.012, H + 0.062, -0.052, 0.55, 0.3);
  s.ell(0, 0, 0, 0.052, 0.05, 0.052, pod, { seg: 16, rows: 8, v0: 0, v1: 0.62 });
  s.lathe([[0.048, 0.0185], [0.049, 0.0205], [0.039, 0.0195]], 18, { color: 0x9a7448, rough: 0.8 });
  for (let i = 0; i < 6; i++) nut(s, rng, Math.sin(i * 1.05) * 0.021, 0.012, Math.cos(i * 1.05) * 0.021, 0.72);
  s.pop();
  s.ell(0.004, H + 0.045, 0.07, 0.046, 0.045, 0.046, pod, { seg: 16 });
  // One rope keeps the pair together.
  const cord = rope(0.0055, 1.4), a = 0.128 + w / 2 + 0.006, b = w / 2 + 0.006;
  for (const y of [0.078, 0.24]) s.tube(steps(40).slice(0, 40).map((t): V3 => {
    const q = t * TAU, c = Math.cos(q), d = Math.sin(q), e = 0.22;
    return [Math.sign(d) * Math.abs(d) ** e * a, y + 0.004 * Math.sin(q * 3), Math.sign(c) * Math.abs(c) ** e * lerp(b, b - 0.004, Math.abs(c))];
  }), 0.0055, cord, { closed: true, seg: 6, n: 60 });
  return solidOnly(s, { reach: 0.03 });
}
