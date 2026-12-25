/** The rest of a house move, next to the furniture in home.ts: bed, air conditioner, fan and the hammock nobody leaves behind. */
import { hash } from '../../core/rng';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { cushion } from './home';
import { BRASS, CHROME, cloth, IRON, plastic, rope, RUBBER, solidOnly, STEEL, wood, type Model } from './model';
import { D, heart, noise, scaled, Sculpt, star, steps, type Row, type Skin, type V3 } from './sculpt';

const ring = (r: number, z: number, n = 24): V3[] => steps(n).slice(0, n).map((t) => [Math.sin(t * TAU) * r, Math.cos(t * TAU) * r, z]);

// ---------------------------------------------------------------- cama

const PATCHES = [0xd7241a, 0xffc21c, 0x1f63c9, 0x2f9a48, 0xf2741c, 0xfff0d2, 0x8a3fb0, 0xe23a92, 0x28b0b4];

/** Bedpost turned on a lathe, h metres tall. */
const post = (s: Sculpt, x: number, z: number, h: number, skin: Skin) => s.push(x, 0, z).lathe([
  [0, 0], [0.019, 0], [0.025, 0.016], [0.018, 0.042], [0.028, 0.07], [0.028, 0.31], [0.02, 0.334], [0.029, 0.362], [0.0185, 0.392],
  [0.022, h - 0.12], [0.029, h - 0.094], [0.0165, h - 0.07], [0.029, h - 0.036], [0.0265, h - 0.014], [0.014, h - 0.002], [0, h],
], 16, skin).pop();

/** A single bed that left home made up: patchwork or chita quilt, and a pillow with a message for the mosquitoes. Head towards +z. */
export function cama(v: number): Model {
  const s = new Sculpt();
  const timber = wood([0x8a4f26, 0xc58a48, 0x5f3419, 0xa8632e][v % 4], [0x3a1c0a, 0x7a4a1e, 0x241006, 0x4a240c][v % 4], 0.7);
  const X = 0.36, ZH = 0.77, top = 0.445;
  for (const x of [X, -X]) {
    post(s, x, ZH, 0.915, timber);
    post(s, x, -ZH, 0.55, timber);
    s.rbox(x * 1.02, 0.17, 0, 0.026, 0.12, 2 * ZH - 0.05, 0.006, { ...timber, turn: true });
  }
  // Arched boards with the heart of the house carved in: one ox or the other, it depends on who does the dishes.
  const arch = (y: number, h: number, z: number, rise: number) => s.rbox(0, y, z, 2 * X - 0.03, h, 0.024, 0.008, timber, {
    div: [14, 2, 1], warp: (p) => { if (p.y > 0) p.y += rise * Math.cos((p.x / X) * (Math.PI / 2)) * smoothstep(0, h / 2, p.y); },
  });
  arch(0.4, 0.34, ZH, 0.1);
  arch(0.2, 0.24, -ZH, 0.04);
  const inlay = v % 2 ? star(5, 0.46, 3) : heart(30);
  for (const [y, z, k, side] of [[0.665, ZH, 0.072, -1], [0.665, ZH, 0.072, 1], [0.34, -ZH, 0.05, -1]] as const) {
    s.push(0, y, z + side * 0.0125, 0, side > 0 ? 0 : Math.PI).puff(scaled(inlay, k), 0.007, { color: v % 2 ? 0x1757d6 : 0xd7141a, rough: 0.3 }, { rings: 3, skirt: 0.004 }).pop();
  }
  s.rbox(0, 0.23, 0, 2 * X - 0.02, 0.19, 2 * ZH - 0.06, 0.04, cloth(0xf4ead6, 0xb9ab90, 0.3), { div: [3, 1, 6] });

  // Quilt: across the bed and down both sides, ending short of the pillow.
  const nx = 9, nz = 11, side = 0.15, across = 2 * X + 0.03, total = across + 2 * side, z0 = -ZH + 0.035, z1 = 0.42;
  const lines = (n: number) => Array.from({ length: n * 4 }, (_, i) => (Math.floor(i / 4) + [0.001, 0.34, 0.66, 0.999][i % 4]) / n);
  const chita = v % 4 === 3;
  s.grid(lines(nx), lines(nz), (u, w, p) => {
    const d = (u - 0.5) * total, over = Math.max(0, Math.abs(d) - across / 2), z = lerp(z0, z1, w), sg = Math.sign(d);
    const puff = chita ? 0.004 : 0.009 * Math.sin(((u * nx) % 1) * Math.PI) * Math.sin(((w * nz) % 1) * Math.PI);
    const bend = smoothstep(across / 2 - 0.05, across / 2, Math.abs(d));
    p.set(clamp(d, -across / 2, across / 2) + sg * over * (0.05 + 0.07 * Math.sin(z * 31 + sg)), top + puff * (1 - bend) - 0.012 * bend - over + 0.012 * noise(d * 9, z * 7, v), z);
  }, chita
    ? { color: 0xd01c2a, tint: 0x2f8a3c, rough: 0.85, det: D.floral, amt: 1, rep: [7, 7.6] }
    : {
      color: 0xffffff, tint: 0xfff6e6, rough: 0.92, det: D.cloth, amt: 0.35,
      paint: (p) => p.set(PATCHES[Math.floor(hash(Math.floor(p.u * nx) + v * 13, Math.floor(p.v * nz) + 5) * PATCHES.length)]).mul(Math.max(Math.abs(((p.u * nx) % 1) - 0.5), Math.abs(((p.v * nz) % 1) - 0.5)) > 0.4 ? 0.82 : 1),
    });
  // The turned-down sheet, and the pillow facing whoever drives behind.
  s.rbox(0, top - 0.02, z1 + 0.012, across + 0.012, 0.036, 0.1, 0.016, cloth(0xfffaf0, 0xcfc4ae, 0.25), { div: [6, 1, 1] });
  s.push(0, top + 0.05, 0.61, -Math.PI / 2 + 0.24, Math.PI);
  cushion(s, 0.55, 0.3, 0.13, cloth(0xfffdf6, 0xd8ccb4, 0.3), cloth(v % 2 ? 0x1757d6 : 0xd7141a), 0.6);
  s.push(0, 0, 0.069).decal('carapana', 0.36, 0.142, { alpha: 0, rough: 0.8 }).pop();
  s.pop();
  return solidOnly(s, { reach: 0.045 });
}

// ---------------------------------------------------------------- ar-condicionado

/** A split unit as it leaves the shop: the outdoor half with the indoor one tied on top. Around here it is called a "central de ar". */
export function arCondicionado(v: number): Model {
  const s = new Sculpt();
  // Loaded back to front: whoever drives behind it gets to look at the good side.
  s.push(0, 0, 0, 0, Math.PI);
  const W = 0.78, H = 0.49, Z = 0.27, y0 = 0.032, zf = Z / 2;
  const shell: Skin = { color: v % 2 ? 0xe4e0d2 : 0xf6f5ee, tint: 0x7a5a42, rough: 0.35, det: D.scuff, amt: v % 2 ? 0.3 : 0.1, paint: (p) => p.mix(0x8a6a4a, 0.3 * (1 - smoothstep(0.03, 0.12, p.y))) };
  for (const x of [0.27, -0.27]) s.rbox(x, 0, 0, 0.055, 0.034, Z + 0.055, 0.007, IRON);
  s.rbox(0, y0, 0, W, H, Z, 0.016, shell, { round: 3, div: [3, 3, 2] });

  // The big fan: dark well, blades and a cage of rings.
  const cx = -0.14, cy = y0 + 0.25, R = 0.2;
  s.push(cx, cy, zf, Math.PI / 2).lathe([[R * 1.12, 0], [R * 1.12, 0.007], [R * 1.05, 0.013], [R * 1.0, 0.01], [R * 0.99, 0.002]], 48, { ...shell, det: D.none }).lathe([[R, 0.0025], [0, 0.003]], 40, { color: 0x15181c, rough: 0.9 }).pop();
  s.push(cx, cy, zf);
  for (let k = 0; k < 4; k++) s.grid(steps(6), steps(4), (u, w, p) => {
    const r = lerp(0.03, R * 0.93, u), a = k * (TAU / 4) + 0.5 + (w - 0.5) * lerp(0.7, 1.15, u) + u * 0.5;
    p.set(Math.sin(a) * r, Math.cos(a) * r, 0.0045 + 0.008 * w);
  }, { color: 0x4a525a, rough: 0.5 }, 'both');
  for (let r = 0.055; r < R; r += 0.0285) s.tube(ring(r, 0.0185), 0.0026, IRON, { closed: true, seg: 4, n: 40 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, c = Math.cos(a), d = Math.sin(a);
    s.tube([[d * 0.03, c * 0.03, 0.021], [d * R, c * R, 0.0185], [d * R * 1.06, c * R * 1.06, 0.009]], 0.0033, IRON, { seg: 4, n: 5 });
  }
  s.push(0, 0, 0.017, Math.PI / 2).lathe([[0.036, 0], [0.036, 0.007], [0.03, 0.011], [0, 0.012]], 20, plastic(v % 2 ? 0xd7241a : 0x1f63c9, 0.25)).pop().pop();

  // Service panel with the badge, louvres and the only two screws that were put back.
  s.rbox(0.26, y0 + 0.03, zf - 0.003, 0.205, H - 0.06, 0.01, 0.005, { ...shell, amt: 0.05 });
  s.push(0.26, y0 + 0.37, zf + 0.0078).decal('friagem', 0.186, 0.0465, { alpha: 0, rough: 0.35 }).pop();
  for (let i = 0; i < 8; i++) s.push(0.26, y0 + 0.075 + i * 0.03, zf + 0.007, 0.5).rbox(0, 0, 0, 0.16, 0.013, 0.004, 0.0015, { color: 0xaeb5ba, rough: 0.5 }, { round: 1 }).pop();
  for (const [x, y] of [[0.17, 0.43], [0.35, 0.05]]) s.push(x, y0 + y, zf + 0.0068, Math.PI / 2).lathe([[0.006, 0], [0.006, 0.002], [0, 0.003]], 8, STEEL).pop();
  // Finned coil on the back and one side.
  const fins: Skin = { color: 0xc3cad0, tint: 0x59626a, rough: 0.4, metal: 0.4, det: D.stripe, amt: 1, rep: [58, 1] };
  s.rbox(-0.05, y0 + 0.04, -zf - 0.001, W - 0.16, H - 0.08, 0.008, 0.002, fins, { round: 1 });
  s.rbox(-W / 2 - 0.001, y0 + 0.04, 0, 0.008, H - 0.08, Z - 0.06, 0.002, fins, { round: 1 });
  // Brass valves, and the copper line rolled up in its white foam.
  for (const [y, k] of [[0.13, 1], [0.19, 0.8]]) s.push(W / 2 - 0.002, y, 0.05, 0, 0, -Math.PI / 2, k).lathe([[0.02, 0], [0.02, 0.014], [0.013, 0.017], [0.013, 0.028], [0, 0.029]], 6, { ...BRASS, flat: true }).pop();
  const coil = steps(40).map((t): V3 => [W / 2 + 0.012 - 0.018 * Math.cos(t * TAU * 3), 0.33 + Math.cos(t * TAU * 2.6) * 0.1, -0.015 + Math.sin(t * TAU * 2.6) * 0.092]);
  s.tube(coil, 0.0125, { color: 0xf4f1e8, tint: 0xb8b2a4, rough: 0.9, det: D.grain, amt: 0.4 }, { seg: 7, n: 90 });
  s.tube([coil[40], [W / 2 + 0.004, 0.24, 0.075], [W / 2 + 0.012, 0.2, 0.085]], 0.0055, { color: 0xc8703a, rough: 0.25, metal: 0.9 }, { seg: 7 });

  // Indoor unit: glossy, new, and already set to the temperature everybody dreams about.
  const y1 = y0 + H + 0.003, gloss: Skin = { color: 0xfdfefd, tint: 0xffffff, rough: 0.1, sheen: 0.25 };
  s.rbox(0, y1, -0.01, 0.805, 0.255, 0.19, 0.05, gloss, { round: 5, div: [4, 5, 1], warp: (p) => { if (p.z > 0.03) p.z += 0.014 * (1 - (p.y / 0.13) ** 2); } });
  s.rbox(0, y1 + 0.022, 0.079, 0.7, 0.05, 0.014, 0.006, { color: 0x2a2f34, rough: 0.6 });
  s.push(0, y1 + 0.03, 0.09, -0.35).rbox(0, 0, 0, 0.69, 0.034, 0.008, 0.0035, plastic(0xeef2f3, 0.2)).pop();
  s.rbox(0, y1 + 0.082, 0.0938, 0.77, 0.0028, 0.006, 0.001, { color: 0xaab2b7, rough: 0.5 }, { round: 1 });
  s.push(-0.2, y1 + 0.16, 0.1).decal('friagem', 0.21, 0.0525, { alpha: 0, rough: 0.2 }).pop();
  s.push(0.27, y1 + 0.158, 0.0995).decal('lcd16', 0.072, 0.042, { alpha: 0, rough: 0.2, glow: 0.9 }).pop();
  // Remote control and manual, taped on by somebody who has lost one before.
  s.push(0.13, y1 + 0.2545, -0.01, 0, 0.5);
  s.rbox(0, 0, 0, 0.046, 0.016, 0.135, 0.007, plastic(0xf4f5f3, 0.25));
  s.rbox(0, 0.013, 0.036, 0.034, 0.0045, 0.036, 0.002, { color: 0x7f9a8c, rough: 0.2 });
  for (let i = 0; i < 6; i++) s.rbox((i % 2 ? 1 : -1) * 0.0095, 0.0135, -0.002 - Math.floor(i / 2) * 0.018, 0.011, 0.0045, 0.009, 0.002, plastic(i ? 0x9aa2a8 : 0xd7241a, 0.4), { round: 1 });
  s.rbox(0, 0.0125, -0.0065, 0.09, 0.0055, 0.022, 0.001, { color: 0xd7a252, tint: 0xfff0cf, rough: 0.16, sheen: 0.35 }, { round: 1 });
  s.pop();
  const tie = rope(0.0048, 2.2, 0xffd23c, 0x9a6a12);
  for (const x of [-0.335, 0.06]) {
    const f = zf + 0.006, h = y1 + 0.258, side = (z: number, k: number): V3[] => [[x, y0 - 0.006, z * 0.7], [x, y0 + 0.012, z], [x, y1 - 0.03, z], [x, y1 + 0.03, k], [x, y1 + 0.2, k], [x, y1 + 0.244, k * 0.82]];
    s.tube([...side(f, 0.112), [x, h, 0.05], [x, h, -0.06], ...side(-f, -0.111).reverse()], 0.0048, tie, { seg: 6, n: 80, closed: true });
  }
  s.pop();
  return solidOnly(s, { reach: 0.035 });
}

// ---------------------------------------------------------------- ventilador

/** Pedestal fan. The road does what the socket will do later: its blades turn with the wind of the ride. */
export function ventilador(v: number): Model {
  const s = new Sculpt(), b = new Sculpt();
  const y = 0.965, R = 0.212;
  const body = plastic([0x23262c, 0xf6f2e6, 0x1f8f94][v % 3], 0.32), wire: Skin = v % 3 === 1 ? CHROME : { ...IRON, color: [0x3a3f47, 0, 0xdfe6e8][v % 3], metal: 0.3 };
  s.lathe([[0, 0.003], [0.158, 0], [0.167, 0.006], [0.163, 0.02], [0.12, 0.034], [0.05, 0.046], [0.029, 0.066], [0.025, 0.1]], 36, body);
  s.lathe([[0.0165, 0.09], [0.0165, 0.48]], 14, body);
  s.lathe([[0.0125, 0.47], [0.0125, 0.79]], 14, CHROME);
  s.lathe([[0.0165, 0.464], [0.024, 0.469], [0.024, 0.51], [0.0135, 0.516]], 16, body);
  s.push(0.022, 0.49, 0, 0, 0, -Math.PI / 2).lathe([[0.008, 0], [0.008, 0.01], [0.017, 0.012], [0.017, 0.026], [0, 0.028]], 8, { ...body, flat: true }).pop();
  // Switch box. Three speeds, none of them convincing.
  s.rbox(0, 0.755, -0.004, 0.088, 0.088, 0.066, 0.014, body, { round: 3 });
  s.push(0, 0.777, 0.0296).decal('bafoVel', 0.076, 0.0187, { color: 0xffffff, alpha: 0, rough: 0.4 }).pop();
  for (let i = 0; i < 4; i++) s.rbox((i - 1.5) * 0.0185, 0.806, 0.031, 0.013, 0.017, 0.012, 0.003, plastic(i ? 0xf4f1e6 : 0xd7241a, 0.3), { round: 1 });
  s.tube([[0, 0.83, -0.02], [0, 0.875, -0.045], [0, 0.92, -0.075]], 0.017, body, { seg: 10 });
  s.push(0, y, -0.15, Math.PI / 2).lathe([[0, 0], [0.028, 0.002], [0.047, 0.018], [0.056, 0.045], [0.056, 0.09], [0.046, 0.108], [0, 0.11]], 26, body).pop();
  s.push(0, y + 0.055, -0.1).lathe([[0.007, 0], [0.007, 0.012], [0.011, 0.014], [0.011, 0.024], [0, 0.026]], 10, CHROME).pop();

  // Cage: two rims clipped together and enough wire to keep fingers out.
  s.push(0, y, 0);
  for (const [r, z, k] of [[R, 0.012, 0.0055], [R, 0.026, 0.0055], [0.13, 0.081, 0.0026], [0.14, -0.032, 0.0026]]) s.tube(ring(r, z, 32), k, wire, { closed: true, seg: 6, n: 48 });
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU, c = Math.cos(a), d = Math.sin(a), at = (r: number, z: number): V3 => [d * r, c * r, z];
    s.tube([at(0.042, 0.086), at(0.13, 0.079), at(0.188, 0.057), at(R, 0.026)], 0.0021, wire, { seg: 4, n: 7, caps: false });
    s.tube([at(0.05, -0.042), at(0.15, -0.031), at(R, 0.012)], 0.0021, wire, { seg: 4, n: 5, caps: false });
  }
  s.push(0, 0, 0.082, Math.PI / 2).lathe([[0.046, 0], [0.048, 0.004], [0.044, 0.01], [0, 0.0115]], 28, body).pop();
  s.push(0, 0, 0.0945).decal('bafo', 0.078, 0.078, { alpha: 0, rough: 0.3 }).pop();
  s.pop();
  // Cord wound round the pole for the journey.
  const cord = plastic(v % 3 === 1 ? 0xe8e2d2 : 0x18191c, 0.5);
  s.tube(steps(48).map((t): V3 => [Math.sin(t * TAU * 5) * 0.026, 0.2 + t * 0.09 + 0.012 * Math.sin(t * TAU * 5), Math.cos(t * TAU * 5) * 0.026]), 0.0042, cord, { seg: 6, n: 130 });
  s.tube([[0, 0.29, 0.026], [0.03, 0.27, 0.036], [0.036, 0.2, 0.036], [0.03, 0.15, 0.034]], 0.0042, cord, { seg: 6 });
  s.rbox(0.03, 0.115, 0.034, 0.022, 0.036, 0.018, 0.006, cord);
  for (const k of [-1, 1]) s.tube([[0.03 + k * 0.006, 0.116, 0.034], [0.03 + k * 0.006, 0.098, 0.034]], 0.0022, BRASS, { seg: 5 });

  b.push(0, 0, -0.018, Math.PI / 2).lathe([[0, 0], [0.034, 0.002], [0.036, 0.03], [0.026, 0.044], [0, 0.047]], 20, { ...IRON, color: 0x2c3036 }).pop();
  for (let k = 0; k < 3; k++) b.grid(steps(8), steps(6), (u, w, p) => {
    const r = lerp(0.028, 0.19, u), half = lerp(0.32, 0.6, smoothstep(0, 0.55, u)) * (1 - 0.45 * smoothstep(0.72, 1, u)), a = k * (TAU / 3) + (w - 0.5) * 2 * half + 0.4 * u;
    p.set(Math.sin(a) * r, Math.cos(a) * r, (w - 0.5) * lerp(0.05, 0.036, u) + 0.004);
  }, { color: [0x2f8fe8, 0xff7a1c, 0xffd23c][v % 3], tint: 0xffffff, rough: 0.14, sheen: 0.4 }, 'both');
  return {
    parts: [{ geo: s.build({ reach: 0.025 }) }, { geo: b.build({ ao: 0 }), name: 'blades', pos: [0, y, 0.022] }],
    animate: (rig) => {
      rig.parts.blades.rotation.z = rig.blown * 2.6;
    },
    tied: 0.05,
  };
}

// ---------------------------------------------------------------- rede

/** Hammock rolled up in its own cords, lace fringe out. */
export function rede(v: number): Model {
  const s = new Sculpt();
  const [a, c, d] = [[0xd7241a, 0xffd23c, 0xfff3dc], [0x1757d6, 0xfff3dc, 0x28b0b4], [0x2f9a48, 0xffc21c, 0xe2551c]][v % 3];
  const r = 0.092, y = 0.1, L = 0.185;
  // Woven stripes run round the bundle; the turns of the roll show at both ends.
  const band = (x: number) => { const t = ((x / L) * 0.5 + 0.5) * 7; return [a, d, c, a, c, d, a][Math.min(6, Math.floor(t))]; };
  const weave: Skin = { color: 0xffffff, tint: 0x5a2a16, rough: 0.95, det: D.cloth, amt: 0.4, paint: (p) => p.set(band(p.x)).mul(0.9 + 0.12 * Math.sin(p.x * 420)) };
  const xs = steps(7, -L, L).flatMap((x, i) => (i === 0 || i === 7 ? [x] : [x - 1e-4, x + 1e-4]));
  s.grid(steps(30), xs, (u, x, p) => {
    const t = u * TAU, k = r * (1 + 0.05 * Math.sin(t * 2 + x * 9) + 0.03 * noise(Math.sin(t) * 3, x * 22, v) - 0.12 * Math.exp(-((x / 0.02) ** 2)));
    p.set(x, y + Math.cos(t) * k * 0.96, Math.sin(t) * k * 1.06);
  }, weave, 'out');
  for (const k of [1, -1]) {
    s.grid(steps(30), steps(7), (u, q, p) => p.set(k * (L + 0.006 * Math.sin(q * 9)), y + Math.cos(u * TAU) * r * 0.96 * (1 - q), Math.sin(u * TAU) * r * 1.06 * (1 - q)), {
      color: 0xffffff, rough: 0.95, paint: (p) => p.set(Math.sin((p.v * 4 + p.u) * TAU) > 0 ? a : c).mul(0.8),
    }, 'keep');
    // The cords of each end gather in a loop, folded back over the roll.
    const cotton = rope(0.0032, 0.4, 0xfff6e6, 0xc9b48c);
    for (let i = 0; i < 7; i++) {
      const t = lerp(-0.9, 0.9, i / 6), z = Math.sin(t) * r * 0.9;
      s.tube([[k * (L - 0.01), y + Math.cos(t) * r * 0.9, z], [k * (L + 0.055), y + 0.05, z * 0.6], [k * (L + 0.045), y + 0.098, z * 0.2], [k * (L - 0.05), y + r + 0.012, z * 0.12]], 0.0032, cotton, { seg: 5, n: 9 });
    }
    s.tube(steps(12).slice(0, 12).map((t): V3 => [k * (L - 0.075) + Math.cos(t * TAU) * 0.034, y + r + 0.012, Math.sin(t * TAU) * 0.021]), 0.0065, cotton, { closed: true, seg: 7, n: 28 });
  }
  // "Varanda": the crocheted fringe hanging out of the bundle.
  for (const k of [1, -1]) s.grid(steps(56), steps(3), (u, w, p) => {
    const x = lerp(-L * 0.95, L * 0.95, u), scallop = 0.028 * Math.abs(Math.sin(u * TAU * 4)) ** 0.7;
    p.set(x, lerp(y + 0.02, 0.012 + 0.03 - scallop, w), k * (r * 1.04 + 0.006 + 0.022 * w + 0.004 * Math.sin(u * 40)));
  }, { color: 0xfffaf0, tint: 0xbfae8c, rough: 1, paint: (p) => p.mul(Math.round(p.u * 56) % 2 ? 0.86 : 1) }, 'both');
  const cord = rope(0.0055, 0.6, 0xffe9b8, 0x9a7434);
  s.tube(steps(20).slice(0, 20).map((t): V3 => [0.004 * Math.sin(t * TAU * 2), y + Math.cos(t * TAU) * r * 0.9, Math.sin(t * TAU) * r * 1.0]), 0.0058, cord, { closed: true, seg: 7, n: 44 });
  s.twin(() => s.tube([[0, y + r * 0.92, 0], [0.034, y + r * 0.92 + 0.024, 0.01], [0.05, y + r * 0.9, 0.02], [0.018, y + r * 0.9, 0.008], [0, y + r * 0.93, 0]], 0.0048, cord, { seg: 6, n: 20 }));
  return solidOnly(s, { reach: 0.03 });
}
