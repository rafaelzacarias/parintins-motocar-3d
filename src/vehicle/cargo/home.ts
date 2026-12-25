/** House-move furniture and party gear: fridge, sofa, TV, mattress, stove, drum, speaker. */
import * as THREE from 'three';
import type { Team } from '../../core/contracts';
import { lerp, smoothstep, TAU } from '../../core/math';
import { BRASS, CHROME, cloth, GOLD, IRON, plastic, rope, RUBBER, solidOnly, STEEL, wood, type Model } from './model';
import { D, heart, noise, scaled, Sculpt, star, steps, type Skin, type V3 } from './sculpt';

const enamel = (color: number, amt = 0.14): Skin => ({ color, tint: 0x6b5a4a, rough: 0.24, det: D.scuff, amt });

/** Knob with a grip ridge, axis +y. */
function knob(s: Sculpt, r: number, h: number, skin: Skin, mark = 0xffffff) {
  s.lathe([[r * 1.12, 0], [r * 1.12, h * 0.18], [r, h * 0.26], [r * 0.9, h * 0.9], [r * 0.7, h], [0, h]], 18, skin);
  s.rbox(0, h * 0.86, -r * 0.45, r * 0.22, h * 0.2, r * 0.75, r * 0.08, { color: mark, rough: 0.4 }, { round: 1 });
}

// ---------------------------------------------------------------- geladeira

/** The ceramic penguin that guards every self-respecting Brazilian fridge. */
function penguin(s: Sculpt) {
  const glaze = plastic(0x15161c, 0.08);
  s.ell(0, 0.058, 0, 0.041, 0.056, 0.036, glaze, { seg: 16 });
  s.ell(0, 0.054, 0.0085, 0.031, 0.047, 0.031, plastic(0xfffdf5, 0.08), { seg: 16 });
  s.ell(0, 0.121, 0, 0.028, 0.0275, 0.027, glaze, { seg: 14 });
  s.twin(() => {
    s.ell(0.0095, 0.124, 0.0165, 0.0135, 0.0165, 0.0125, plastic(0xfffdf5, 0.08), { seg: 10 });
    s.bead([0.0105, 0.128, 0.0275], [0.2, 0.1, 1], 0.0042, plastic(0x0a0a0a, 0.05), { seg: 8 });
    s.push(0.038, 0.088, -0.002, 0, 0, 0.42).ell(0, -0.022, 0, 0.009, 0.03, 0.017, glaze, { seg: 10 }).pop();
    s.ell(0.016, 0.005, 0.021, 0.014, 0.006, 0.02, plastic(0xff9a1f, 0.12), { seg: 10 });
  });
  s.push(0, 0.1165, 0.024, Math.PI / 2 + 0.12).lathe([[0.0085, 0], [0.006, 0.01], [0, 0.021]], 10, plastic(0xff9a1f, 0.12)).pop();
  s.tube(steps(12).slice(0, 12).map((t): V3 => [Math.sin(t * TAU) * 0.0285, 0.0985, Math.cos(t * TAU) * 0.0275]), 0.0062, cloth(0xd7141a, 0x7d0a0e), { closed: true, seg: 7, n: 24 });
  s.ribbon([[0.012, 0.098, 0.03], [0.017, 0.082, 0.038], [0.018, 0.064, 0.0385]], [1, 0, -0.2], 0.012, cloth(0xd7141a, 0x7d0a0e), 4);
}

export function geladeira(v: number): Model {
  const s = new Sculpt();
  const color = [0x9fdcc6, 0xf7dc86, 0x97cdea, 0xf4ab9c][v % 4];
  const W = 0.6, top = 1.445, paint: Skin = { ...enamel(color), paint: (p) => p.mix(0x6d5138, 0.3 * (1 - smoothstep(0.03, 0.2, p.y))) };
  s.rbox(0, 0.045, -0.02, W, top - 0.045, 0.47, 0.075, paint, { round: 5, div: [2, 4, 2] });
  s.rbox(0, 0.06, 0.213, W - 0.03, top - 0.09, 0.014, 0.006, { ...RUBBER, color: 0x34343a }, { round: 1 });
  const door = (y: number, h: number) => s.rbox(0, y, 0.255, W, h, 0.078, 0.036, paint, { round: 5, div: [6, 6, 1], warp: (p) => { if (p.z > 0.02) p.z += 0.013 * (1 - (p.x / 0.3) ** 2); } });
  door(1.032, 0.4);
  door(0.115, 0.902);
  s.rbox(0, 0.045, 0.235, W - 0.05, 0.062, 0.03, 0.006, { ...IRON, metal: 0.2 }, { round: 1 });
  for (let i = 0; i < 9; i++) s.rbox(0, 0.05 + i * 0.006, 0.252, W - 0.08, 0.0028, 0.004, 0.001, STEEL, { round: 1 });
  for (const x of [1, -1]) for (const z of [0.2, -0.22]) s.push(x * 0.24, 0, z).lathe([[0.02, 0], [0.024, 0.006], [0.016, 0.02], [0.016, 0.05]], 12, IRON).pop();

  // Chrome: bow handles, brand plate, pinstripe.
  for (const [y0, y1] of [[1.06, 1.27], [0.7, 0.99]]) {
    const x = -0.235, m = (y0 + y1) / 2;
    s.tube([[x, y0, 0.292], [x, y0 + 0.012, 0.33], [x, m, 0.345], [x, y1 - 0.012, 0.33], [x, y1, 0.292]], 0.0115, CHROME, { seg: 10, n: 26, flat: 1.5 });
    for (const y of [y0, y1]) s.push(x, y, 0.288, Math.PI / 2).lathe([[0.022, 0], [0.022, 0.01], [0.016, 0.016], [0, 0.017]], 16, CHROME).pop();
  }
  s.rbox(0.085, 1.352, 0.298, 0.21, 0.044, 0.011, 0.005, { ...CHROME, rough: 0.3 });
  s.push(0.085, 1.374, 0.3098).decal('geleira', 0.17, 0.0425, { alpha: 0, rough: 0.3 }).pop();
  s.tube([[-0.285, 1.0225, 0.29], [0, 1.0225, 0.305], [0.285, 1.0225, 0.29]], 0.0045, CHROME, { seg: 6, n: 12 });

  // Family life: drawing, calendar, stickers and magnets.
  const face = (x: number) => 0.2965 + 0.013 * (1 - (x / 0.3) ** 2);
  const pin = (name: 'desenho' | 'junho' | 'stParintins', x: number, y: number, w: number, h: number, rot: number) => s.push(x, y, face(x) + 0.0015, 0, x * 0.18, rot).decal(name, w, h, { alpha: 0, rough: 0.7 }).pop();
  pin('desenho', 0.055, 0.8, 0.145, 0.174, -0.07);
  pin('junho', 0.19, 0.595, 0.13, 0.121, 0.06);
  pin('stParintins', 0.13, 1.19, 0.19, 0.095, 0.08);
  const magnet = (x: number, y: number, kind: 'heart' | 'star' | 'berry', r: number, rot = 0) => {
    s.push(x, y, face(x) + 0.004, 0, 0, rot);
    if (kind === 'berry') {
      s.ell(0, 0, 0, r, r * 1.1, r * 0.6, plastic(0xff8a1f, 0.15), { seg: 12 });
      s.push(0, r * 0.9, 0.002, 0.5).blade(r * 1.4, r * 0.9, plastic(0x2f9a45, 0.3), { nv: 4 }).pop();
    } else s.puff(scaled(kind === 'heart' ? heart(28) : star(5, 0.48, 2), r), r * 0.45, plastic(kind === 'heart' ? 0xe0141c : 0x1757d6, 0.12), { rings: 3, skirt: 0.004 });
    s.pop();
  };
  magnet(0.06, 0.884, 'heart', 0.024, 0.1);
  magnet(0.19, 0.655, 'star', 0.024, 0.2);
  magnet(-0.08, 0.62, 'berry', 0.02);
  magnet(-0.04, 0.46, 'heart', 0.017, -0.3);
  magnet(0.03, 0.42, 'star', 0.018);
  magnet(0.19, 0.43, 'berry', 0.016);

  // Back: condenser coil, compressor and the tied-up power cord.
  const coil: V3[] = [];
  for (let i = 0; i < 11; i++) {
    const y = 0.46 + i * 0.078;
    coil.push(...((i % 2 ? [[0.215, y, -0.288], [0.225, y + 0.02, -0.288]] : [[-0.215, y, -0.288], [-0.225, y + 0.02, -0.288]]) as V3[]));
    coil.splice(coil.length - 2, 0, [i % 2 ? -0.21 : 0.21, y, -0.288]);
  }
  s.tube(coil, 0.0062, IRON, { seg: 6, n: 200 });
  for (let i = 0; i < 17; i++) s.tube([[-0.2 + i * 0.025, 0.43, -0.281], [-0.2 + i * 0.025, 1.28, -0.281]], 0.0021, IRON, { seg: 4 });
  for (const x of [-0.235, 0.235]) for (const y of [0.45, 1.26]) s.rbox(x * 0.98, y, -0.273, 0.02, 0.03, 0.028, 0.004, STEEL, { round: 1 });
  s.rbox(0, 0.06, -0.262, 0.5, 0.3, 0.012, 0.004, { color: 0x2b2c31, rough: 0.8 }, { round: 1 });
  s.ell(0.07, 0.17, -0.246, 0.105, 0.085, 0.062, { ...IRON, rough: 0.35 }, { seg: 18 });
  s.tube([[0.07, 0.25, -0.268], [0.08, 0.33, -0.292], [0.2, 0.4, -0.292], [0.215, 0.46, -0.288]], 0.006, { color: 0xc0703a, rough: 0.3, metal: 0.9 }, { seg: 6 });
  s.tube(steps(26).map((t): V3 => [-0.13 + Math.cos(t * TAU * 3) * 0.055, 0.21 + Math.sin(t * TAU * 3) * 0.07, -0.276 - t * 0.012]), 0.0052, plastic(0x2f2f35, 0.5), { seg: 6, n: 90 });
  s.rbox(-0.13, 0.115, -0.292, 0.034, 0.026, 0.022, 0.006, plastic(0xf2efe6, 0.4));

  // Crochet doily and penguin on top.
  s.push(0.05, top + 0.001, -0.02);
  s.grid(steps(60), [0, 0.25, 0.5, 0.75, 1], (u, k, p) => {
    const r = 1 - k, a = u * TAU, R = r * (0.115 + (r > 0.7 ? 0.007 * Math.abs(Math.sin(a * 10)) : 0));
    p.set(Math.sin(a) * R, 0.0025 * (1 - r * 0.6), Math.cos(a) * R);
  }, { color: 0xfffaf0, tint: 0xd9c9ae, rough: 1, paint: (p) => p.mul(Math.round(p.u * 60) % 2 ? 0.84 : 1) }, 'keep');
  s.push(0, 0.002, 0.004, 0, 0.35);
  penguin(s);
  s.pop().pop();
  return { ...solidOnly(s, { reach: 0.045 }), tied: top + 0.012 };
}

// ---------------------------------------------------------------- sofa

/** Upholstered cushion centred on the origin, thick along z, with piping. */
export function cushion(s: Sculpt, w: number, h: number, d: number, skin: Skin, pipe: Skin, pinch = 0.55) {
  const flat = (x: number, y: number) => (1 - Math.abs(x / (w / 2)) ** 5) * (1 - Math.abs(y / (h / 2)) ** 5);
  s.rbox(0, -h / 2, 0, w, h, d, Math.min(0.03, d * 0.4), skin, {
    round: 2, div: [10, 8, 1],
    warp: (p) => { p.z *= lerp(1 - pinch, 1, Math.max(0, flat(p.x, p.y)) ** 0.5) * (1 + 0.05 * (noise(p.x * 9 + w, p.y * 9, d * 40) - 0.5)); },
  });
  const loop: V3[] = [];
  const r = 0.028, hx = w / 2 - 0.002, hy = h / 2 - 0.002;
  for (const [cx, cy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 2; i++) {
    const a = ((a0 + i / 2) * Math.PI) / 2;
    loop.push([cx * (hx - r) + Math.cos(a) * r, cy * (hy - r) + Math.sin(a) * r, 0]);
  }
  s.tube(loop, 0.0068, pipe, { closed: true, seg: 6, n: 60 });
}

export function sofa(v: number): Model {
  const s = new Sculpt();
  const base = [0xf6e7c6, 0x2f7d84, 0xe0a63a][v % 3], leaf = [0x3f8a44, 0x9fd08a, 0x2f6f3a][v % 3];
  const print: Skin = { color: base, tint: leaf, rough: 0.88, sheen: 0.12, det: D.floral, amt: 1, rep: [7.2, 7.2] };
  const pipe = cloth([0xb8322a, 0xf0dfb8, 0x8e2a1f][v % 3]);
  s.rbox(0, 0.085, 0.005, 1.2, 0.2, 0.62, 0.035, print, { round: 3, div: [12, 3, 6] });
  s.rbox(0, 0.17, -0.27, 1.2, 0.6, 0.15, 0.065, print, { round: 4, div: [14, 8, 1], warp: (p) => { p.z -= 0.05 * smoothstep(-0.1, 0.3, p.y); p.y += 0.022 * Math.cos((p.x / 0.6) * Math.PI) * smoothstep(0.1, 0.3, p.y); } });
  s.twin(() => {
    // Rolled arms with pleated fronts.
    s.rbox(0.555, 0.085, 0.01, 0.15, 0.43, 0.66, 0.05, print, { round: 3, div: [1, 6, 8], warp: (p) => { const k = smoothstep(0.02, 0.19, p.y); p.x = p.x * (1 + 0.34 * k) + 0.012 * k; } });
    s.push(0.569, 0.455, 0.342, Math.PI / 2).lathe([[0.083, -0.03], [0.086, 0], [0.078, 0.012], [0.02, 0.016], [0.016, 0.02], [0, 0.021]], 26, { ...print, rep: [3, 1.6] }).pop();
    s.tube(steps(14).slice(0, 14).map((t): V3 => [0.569 + Math.sin(t * TAU) * 0.084, 0.455 + Math.cos(t * TAU) * 0.084, 0.345]), 0.0062, pipe, { closed: true, seg: 6, n: 42 });
    s.push(0.569, 0.455, 0.363).puff(scaled(star(8, 0.8, 1), 0.013), 0.006, GOLD, { rings: 2 }).pop();
    s.push(0.242, 0.348, 0.052, -Math.PI / 2 + 0.03);
    cushion(s, 0.474, 0.53, 0.165, print, pipe, 0.42);
    s.pop();
    s.push(0.242, 0.585, -0.155, -0.2);
    cushion(s, 0.47, 0.4, 0.17, print, pipe);
    for (const [x, y] of [[-0.1, 0.02], [0.1, 0.02]]) s.push(x, y, 0.079, Math.PI / 2).lathe([[0.014, -0.006], [0.013, 0.002], [0, 0.005]], 10, pipe).pop();
    s.pop();
    for (const z of [0.24, -0.24]) s.push(0.53, 0, z).lathe([[0, 0], [0.018, 0], [0.024, 0.02], [0.018, 0.035], [0.03, 0.06], [0.034, 0.09]], 14, wood(0x6f3f1f, 0x2f170a)).pop();
  });
  // Gathered valance hiding the frame.
  const W = 0.612, Z0 = -0.31, Z1 = 0.325;
  const per = 2 * (2 * W + Z1 - Z0);
  s.grid(steps(220), [0, 0.5, 1], (u, h, p) => {
    let d = u * per;
    const f = 0.008 * Math.sin(u * TAU * 46) * (1 - h);
    if (d < 2 * W) p.set(-W + d, 0, Z1 + f);
    else if ((d -= 2 * W) < Z1 - Z0) p.set(W + f, 0, Z1 - d);
    else if ((d -= Z1 - Z0) < 2 * W) p.set(W - d, 0, Z0 - f);
    else p.set(-W - f, 0, Z0 + d - 2 * W);
    p.y = lerp(0.045, 0.13, h);
  }, { ...print, rep: [per * 7.2, 0.6] });
  // One household, two hearts: a Garantido and a Caprichoso pillow.
  for (const [k, c, em, shape] of [[-1, 0xd7141a, 0xfff6e6, heart(30)], [1, 0x0f4fc4, 0xffffff, star(5, 0.46, 3)]] as const) {
    s.push(k * 0.37, 0.565, 0.02, -0.42, k * -0.32, k * 0.16);
    cushion(s, 0.27, 0.27, 0.115, { ...cloth(c), sheen: 0.4, tint: em }, satinPipe(em), 0.7);
    s.push(0, k < 0 ? 0 : -0.005, 0.0525).puff(scaled(shape, 0.072), 0.012, { ...cloth(em), sheen: 0.3 }, { rings: 3, skirt: 0.012 }).pop();
    s.pop();
  }
  return solidOnly(s, { reach: 0.05 });
}

const satinPipe = (c: number): Skin => ({ color: c, rough: 0.4 });

// ---------------------------------------------------------------- tv

export function tv(v: number): Model {
  const s = new Sculpt();
  const screenGlow = 0.62;
  if (v % 2 === 1) {
    // Flat panel, still in its protective corners.
    const W = 0.895, H = 0.52, y = 0.07;
    s.rbox(0, y, 0, W, H, 0.034, 0.01, plastic(0x17181c, 0.22), { round: 3 });
    s.push(0, y + H / 2 + 0.006, 0.0182).decal('tvOn', W - 0.03, H - 0.042, { color: 0x05060a, rough: 0.08, glow: screenGlow }).pop();
    s.rbox(0, y + 0.004, 0.0165, 0.09, 0.012, 0.005, 0.002, STEEL);
    s.bead([0.4, y + 0.01, 0.018], [0, 0, 1], 0.0035, { color: 0xff3022, glow: 1 }, { seg: 8 });
    s.rbox(0, y + 0.08, -0.028, 0.56, 0.3, 0.04, 0.014, plastic(0x1f2126, 0.55), { round: 2 });
    for (let i = 0; i < 12; i++) s.rbox(-0.22 + i * 0.04, y + 0.27, -0.0495, 0.022, 0.07, 0.004, 0.0018, { color: 0x08080a, rough: 1 }, { round: 1 });
    s.push(0.12, y + 0.17, -0.0492, 0, Math.PI).decal('envio', 0.13, 0.082, { rough: 0.6 }).pop();
    s.twin(() => {
      s.tube([[0.27, y + 0.03, 0], [0.3, 0.012, 0.075]], 0.011, plastic(0x202227, 0.3), { seg: 8 });
      s.tube([[0.27, y + 0.03, 0], [0.3, 0.012, -0.08]], 0.011, plastic(0x202227, 0.3), { seg: 8 });
      for (const yy of [y - 0.006, y + H - 0.054]) s.rbox(W / 2 - 0.028, yy, 0, 0.068, 0.06, 0.05, 0.007, { color: 0xc79a63, tint: 0x8f6536, rough: 0.95, det: D.grain, amt: 0.6 });
    });
    return solidOnly(s, { reach: 0.03 });
  }
  const W = 0.64, H = 0.44, y0 = 0.03;
  const veneer = wood(0x9a5a2b, 0x3f1d0b, 0.9);
  s.rbox(0, y0, 0.01, W, H, 0.15, 0.022, veneer, { round: 3, div: [1, 1, 1] });
  // Tapered tube housing with vents.
  s.rbox(0, y0 + 0.025, -0.085, W - 0.08, H - 0.05, 0.09, 0.03, plastic(0x2b2724, 0.6), { round: 3, div: [4, 4, 2], warp: (p) => { const k = smoothstep(0.03, -0.045, p.z); p.x *= 1 - 0.34 * k; p.y *= 1 - 0.3 * k; } });
  for (let i = 0; i < 9; i++) s.rbox(-0.128 + i * 0.032, y0 + 0.24, -0.133, 0.014, 0.08, 0.006, 0.002, { color: 0x0c0b0a, rough: 1 }, { round: 1 });
  s.rbox(0, y0 + 0.11, -0.134, 0.07, 0.05, 0.01, 0.003, { ...BRASS, rough: 0.5 }, { round: 1 });
  // Front: cream bezel, bulging glass, control column.
  s.rbox(0, y0 + 0.014, 0.083, W - 0.028, H - 0.028, 0.012, 0.005, plastic(0xefe3c8, 0.35));
  const sx = -0.083, sw = 0.415, sh = 0.345, sy = y0 + H / 2;
  const edge = (u: number, k: number): [number, number] => {
    const a = u * TAU, c = Math.cos(a), t = Math.sin(a), n = 0.42;
    return [Math.sign(c) * Math.abs(c) ** n * k * sw / 2, Math.sign(t) * Math.abs(t) ** n * k * sh / 2];
  };
  s.grid(steps(40), [1.07, 1.045, 1], (u, k, p) => { const [x, y] = edge(u, k); p.set(sx + x, sy + y, k > 1.06 ? 0.088 : k > 1.01 ? 0.1 : 0.0915); }, { color: 0x1a1613, rough: 0.35 }, 'keep');
  s.grid(steps(18), steps(14), (a, b, p) => {
    const x = (a - 0.5) * 2, y = (b - 0.5) * 2, k = 0.985 - 0.035 * (x * x) * (y * y);
    p.set(sx + (x * k * sw) / 2, sy + (y * k * sh) / 2, 0.0905 + 0.0145 * (1 - x * x * 0.55 - y * y * 0.45));
  }, { color: 0x0a0c10, rough: 0.05, glow: screenGlow }, 'keep', 'tvOn');
  const cx = 0.222;
  s.rbox(cx, sy - 0.175, 0.089, 0.135, 0.35, 0.008, 0.004, plastic(0x2a2420, 0.45));
  for (const [y, r] of [[sy + 0.115, 0.036], [sy + 0.02, 0.036]]) {
    s.push(cx, y, 0.096, Math.PI / 2).lathe([[r * 1.25, 0], [r * 1.25, 0.003], [r * 1.12, 0.005]], 24, CHROME);
    knob(s, r * 0.92, 0.022, plastic(0x15120f, 0.3), 0xffd36b);
    s.pop();
  }
  for (let i = 0; i < 7; i++) s.rbox(cx, sy - 0.155 + i * 0.0165, 0.0955, 0.105, 0.0065, 0.004, 0.0015, { ...BRASS, rough: 0.45 }, { round: 1 });
  s.twin(() => s.push(0.24, 0, 0.0).lathe([[0.012, 0], [0.013, 0.004], [0.02, 0.034]], 12, BRASS).pop());
  // Rabbit ears, with the mandatory steel wool on the tips.
  s.push(-0.03, y0 + H - 0.004, 0).ell(0, 0.006, 0, 0.06, 0.026, 0.045, plastic(0x1c1a1a, 0.25), { seg: 18, v0: 0.45 });
  for (const k of [1, -1]) {
    const tip: V3 = [k * 0.33 + 0.02, 0.135, k * 0.02];
    s.tube([[k * 0.012, 0.024, 0], tip], (t) => 0.0042 - t * 0.0022, CHROME, { seg: 6, n: 4 });
    s.bead([k * 0.014, 0.027, 0], [k, 1, 0], 0.0085, CHROME, { seg: 10, reach: 3 });
    s.ell(tip[0], tip[1], tip[2], 0.024, 0.021, 0.021, { color: 0x9aa0a6, tint: 0x33373b, rough: 0.5, metal: 0.75, det: D.straw, amt: 1 }, { seg: 14, rows: 9, warp: (p, u, w) => p.multiplyScalar(0.78 + 0.45 * noise(u * 23, w * 15, k)) });
  }
  s.pop();
  s.push(0.24, y0 + H + 0.002, 0.03, -Math.PI / 2, 0, 0.2).decal('stTucano', 0.075, 0.0865, { alpha: 0, rough: 0.5 }).pop();
  return { ...solidOnly(s, { reach: 0.035 }), tied: y0 + H };
}

// ---------------------------------------------------------------- colchão

export function colchao(v: number): Model {
  const s = new Sculpt();
  const W = 1.19, H = 0.185, L = 1.56;
  const ink = [0x2a62b8, 0xc23a4a][v % 2];
  const ticking: Skin = { color: 0xfdf6e8, tint: ink, rough: 0.86, sheen: 0.12, det: D.stripe, amt: 0.92, rep: [11.76, 1] };
  const nx = 6, nz = 8;
  const dimple = (x: number, z: number) => {
    // Distance to the nearest button on a staggered grid.
    const gz = (z / L + 0.5) * nz - 0.5, r = Math.round(gz), gx = (x / W + 0.5) * nx - 0.5 - (r % 2 ? 0.5 : 0), c = Math.round(gx);
    const ox = ((gx - c) * W) / nx, oz = ((gz - r) * L) / nz;
    const inside = r >= 0 && r < nz && c >= 0 && c < nx - (r % 2 ? 1 : 0) ? 1 : 0;
    return inside * Math.exp(-(ox * ox + oz * oz) / 0.0032);
  };
  s.rbox(0, 0.004, 0, W, H, L, 0.05, ticking, {
    round: 2, div: [32, 1, 44],
    warp: (p) => {
      const e = (1 - Math.abs(p.x / (W / 2)) ** 6) * (1 - Math.abs(p.z / (L / 2)) ** 6);
      if (p.y > H / 2 - 0.03) p.y += (0.022 * Math.max(0, e) - 0.036 * dimple(p.x, p.z)) * smoothstep(H / 2 - 0.03, H / 2, p.y);
      const c = Math.hypot(Math.max(0, Math.abs(p.x) - W / 2 + 0.1), Math.max(0, Math.abs(p.z) - L / 2 + 0.1));
      if (c > 0.1) {
        p.x -= Math.sign(p.x) * (c - 0.1) * 0.7;
        p.z -= Math.sign(p.z) * (c - 0.1) * 0.7;
      }
    },
  });
  const pipe: Skin = { color: ink, rough: 0.6 };
  for (const y of [0.028, H - 0.018]) {
    const loop: V3[] = [];
    const r = 0.085, hx = W / 2 - 0.004, hz = L / 2 - 0.004;
    for (const [cx, cz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 3; i++) {
      const a = ((a0 + i / 3) * Math.PI) / 2;
      loop.push([cx * (hx - r) + Math.cos(a) * r, y, cz * (hz - r) + Math.sin(a) * r]);
    }
    s.tube(loop, 0.0085, pipe, { closed: true, seg: 7, n: 90 });
  }
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx - (r % 2 ? 1 : 0); c++) {
    const x = ((c + 0.5 + (r % 2 ? 0.5 : 0)) / nx - 0.5) * W, z = ((r + 0.5) / nz - 0.5) * L;
    s.push(x, H - 0.008, z).lathe([[0.0165, 0], [0.0155, 0.005], [0.008, 0.008], [0, 0.0085]], 10, { ...pipe, rough: 0.35 }).pop();
  }
  s.twin(() => {
    for (const z of [0.42, -0.42]) s.ribbon([[W / 2 - 0.002, 0.095, z - 0.09], [W / 2 + 0.014, 0.1, z - 0.06], [W / 2 + 0.017, 0.1, z + 0.06], [W / 2 - 0.002, 0.095, z + 0.09]], [0, 1, 0], 0.034, { ...pipe, rough: 0.7 }, 8);
    for (const z of [0.12, 0, -0.12]) s.push(W / 2 - 0.001, 0.1, z, 0, 0, -Math.PI / 2).lathe([[0.012, 0], [0.012, 0.003], [0.007, 0.004], [0.006, 0.001], [0, 0.001]], 12, BRASS).pop();
  });
  s.push(0.37, H + 0.024, 0.66, -Math.PI / 2, 0, 0.05).decal('soneca', 0.2, 0.11, { alpha: 0, rough: 0.5 }).pop();
  s.push(0, 0.095, -L / 2 - 0.0015, 0, Math.PI).decal('soneca', 0.2, 0.11, { alpha: 0, rough: 0.5 }).pop();
  s.push(0, 0.095, L / 2 + 0.0015).decal('soneca', 0.2, 0.11, { alpha: 0, rough: 0.5 }).pop();
  return solidOnly(s, { reach: 0.04 });
}

// ---------------------------------------------------------------- fogão

export function fogao(v: number): Model {
  const s = new Sculpt();
  const color = [0xfbfaf4, 0xf4c94e, 0x7fae6a][v % 3];
  const W = 0.505, Z = 0.455, top = 0.755, paint = enamel(color, 0.2), black = { ...enamel(0x18191d, 0.05), rough: 0.18 };
  s.rbox(0, 0.05, -0.02, W, top - 0.05, Z, 0.018, { ...paint, paint: (p) => p.mix(0x5a4028, 0.35 * (1 - smoothstep(0.04, 0.16, p.y))) }, { round: 3, div: [3, 4, 3] });
  for (const x of [1, -1]) for (const z of [0.18, -0.22]) s.push(x * 0.21, 0, z).lathe([[0.017, 0], [0.019, 0.004], [0.012, 0.016], [0.012, 0.055]], 10, IRON).pop();

  // Drawer, oven door with its window, chrome bar.
  const zf = Z / 2 - 0.02;
  s.rbox(0, 0.072, zf + 0.008, W - 0.03, 0.095, 0.022, 0.009, paint, { round: 3 });
  s.rbox(0, 0.18, zf + 0.012, W - 0.03, 0.415, 0.034, 0.013, paint, { round: 3 });
  s.rbox(0, 0.225, zf + 0.0295, 0.36, 0.23, 0.008, 0.004, { ...CHROME, rough: 0.25 });
  s.rbox(0, 0.236, zf + 0.0325, 0.338, 0.208, 0.0065, 0.003, { color: 0x0c0d10, rough: 0.05, sheen: 0.6, tint: 0x6f8aa0, paint: (p) => p.mix(0x9a4a12, 0.55 * smoothstep(0.36, 0.24, p.y)) }, { div: [2, 4, 1] });
  for (const y of [0.3, 0.375]) for (let i = 0; i < 9; i++) s.tube([[-0.15 + i * 0.0375, y, zf + 0.0365], [-0.1375 + i * 0.0375, y, zf + 0.0365]], 0.0015, { ...STEEL, color: 0x5d6268 }, { seg: 4 });
  const bar = (y: number, w: number) => {
    s.tube([[-w, y, zf + 0.028], [-w, y, zf + 0.062], [-w + 0.02, y, zf + 0.067], [w - 0.02, y, zf + 0.067], [w, y, zf + 0.062], [w, y, zf + 0.028]], 0.0085, CHROME, { seg: 10, n: 36 });
  };
  bar(0.545, 0.185);
  s.rbox(0, 0.138, zf + 0.021, 0.16, 0.012, 0.018, 0.005, CHROME);
  s.push(0, 0.492, zf + 0.0302).decal('fogoBrabo', 0.15, 0.032, { alpha: 0, rough: 0.3 }).pop();

  // Control panel, tilted towards the cook.
  s.push(0, 0.612, zf + 0.002, -0.16).rbox(0, 0, 0, W - 0.004, 0.125, 0.034, 0.012, { ...paint, color: 0xe9ebec, metal: 0.55, rough: 0.3 }, { round: 3 });
  s.push(0, 0.062, 0.0178).decal('fogao', W - 0.03, 0.0635, { alpha: 0, rough: 0.4 }).pop();
  for (let i = 0; i < 5; i++) s.push((i - 2) * 0.095, 0.062, 0.017, Math.PI / 2, 0, 0).push(0, 0, 0, 0, [0, 0.9, 0, -0.7, 0][i]), knob(s, 0.0175, 0.022, plastic(i === 2 ? 0xc8231c : 0x17181b, 0.22)), s.pop().pop();
  s.pop();

  // Hob: enamel tray, burners and cast-iron grates.
  s.rbox(0, top - 0.008, -0.02, W + 0.012, 0.016, Z + 0.012, 0.007, { ...CHROME, rough: 0.22 }, { round: 2 });
  s.rbox(0, top - 0.004, -0.02, W - 0.03, 0.016, Z - 0.03, 0.006, black, { round: 2 });
  for (const x of [0.12, -0.12]) for (const z of [0.09, -0.13]) {
    const r = x * z > 0 ? 0.044 : 0.036;
    s.push(x, top + 0.0115, z);
    s.lathe([[r * 1.6, 0], [r * 1.5, 0.003], [r * 1.05, 0.002], [r, 0.004], [r, 0.012], [r * 0.9, 0.014]], 26, STEEL);
    s.lathe([[r * 0.92, 0.012], [r * 0.95, 0.018], [r * 0.7, 0.022], [0, 0.023]], 26, { ...IRON, rough: 0.4 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, c = Math.cos(a), d = Math.sin(a);
      s.tube([[c * 0.095, 0, d * 0.095], [c * 0.095, 0.03, d * 0.095], [c * 0.028, 0.031, d * 0.028]], 0.0046, IRON, { seg: 5, n: 8 });
    }
    s.tube([[0.095, 0.004, 0.095], [-0.095, 0.004, 0.095], [-0.095, 0.004, -0.095], [0.095, 0.004, -0.095]].map(([a, b, c]): V3 => [a, b, c]), 0.0042, IRON, { closed: true, seg: 5, n: 32 });
    s.pop();
  }
  s.rbox(0, top, -Z / 2 - 0.006, W, 0.12, 0.02, 0.008, paint, { round: 3 });
  s.tube([[-W / 2 + 0.02, top + 0.118, -Z / 2 - 0.006], [W / 2 - 0.02, top + 0.118, -Z / 2 - 0.006]], 0.006, CHROME, { seg: 8 });
  s.push(0.13, top + 0.064, -Z / 2 + 0.005, Math.PI / 2).lathe([[0.034, 0], [0.036, 0.004], [0.031, 0.008]], 24, CHROME).lathe([[0.031, 0.006], [0, 0.0062]], 24, plastic(0xfffdf4, 0.2)).pop();
  for (const [a, l] of [[0.7, 0.022], [-1.2, 0.015]]) s.tube([[0.13, top + 0.064, -Z / 2 + 0.0125], [0.13 + Math.sin(a) * l, top + 0.064 + Math.cos(a) * l, -Z / 2 + 0.0125]], 0.0014, IRON, { seg: 4 });

  // Speckled enamel coffee pot, tied down by nobody.
  s.push(-0.12, top + 0.043, 0.09, 0, 0.6);
  const pot: Skin = { color: 0x1f5fb8, tint: 0xeaf2ff, rough: 0.16, det: D.grain, amt: 0.5 };
  s.lathe([[0, 0], [0.047, 0], [0.051, 0.006], [0.047, 0.035], [0.035, 0.064], [0.034, 0.068]], 24, pot);
  s.lathe([[0.037, 0.066], [0.036, 0.071], [0.02, 0.079], [0, 0.081]], 22, pot).bead([0, 0.083, 0], [0, 1, 0], 0.0065, plastic(0x14161a, 0.3), { reach: 2.6 });
  s.tube([[0.04, 0.022, 0], [0.062, 0.032, 0], [0.07, 0.052, 0], [0.082, 0.064, 0]], (t) => 0.011 - t * 0.006, pot, { seg: 8 });
  s.tube([[-0.034, 0.062, 0], [-0.06, 0.066, 0], [-0.069, 0.044, 0], [-0.046, 0.02, 0]], 0.0048, plastic(0x14161a, 0.35), { seg: 7 });
  s.pop();

  // Back: steel panel and the yellow gas hose with its regulator.
  s.rbox(0, 0.1, -Z / 2 - 0.022, W - 0.05, 0.6, 0.008, 0.003, { ...STEEL, det: D.scuff, tint: 0x6b4a33, amt: 0.35, rough: 0.5 }, { round: 1 });
  s.tube([[0.17, 0.6, -Z / 2 - 0.03], [0.17, 0.5, -Z / 2 - 0.055], [0.05, 0.3, -Z / 2 - 0.05], [-0.09, 0.36, -Z / 2 - 0.045], [-0.06, 0.5, -Z / 2 - 0.045], [0.04, 0.46, -Z / 2 - 0.05], [0.02, 0.33, -Z / 2 - 0.058], [-0.1, 0.25, -Z / 2 - 0.05]], 0.0085, plastic(0xffc21c, 0.4), { seg: 8, n: 60 });
  s.push(-0.115, 0.238, -Z / 2 - 0.05, Math.PI / 2).lathe([[0, -0.014], [0.026, -0.012], [0.03, 0], [0.026, 0.012], [0, 0.014]], 18, { ...STEEL, rough: 0.3 }).pop();
  return solidOnly(s, { reach: 0.035 });
}

// ---------------------------------------------------------------- tambor

export function tambor(team: Team): Model {
  const s = new Sculpt();
  const red = team === 'garantido';
  const R = 0.252, main = red ? 0xd0101a : 0x0f4fc4, deep = red ? 0x6f0710 : 0x08246b, pale = red ? 0xfff2e2 : 0xe8f2ff;
  const lacquer: Skin = { color: main, tint: 0xe8d9c4, rough: 0.14, det: D.scuff, amt: 0.1, paint: (p) => p.mix(deep, 0.75 * (1 - smoothstep(0.02, 0.13, Math.min(p.y - 0.05, 0.45 - p.y)))) };
  s.lathe([[R, 0.05], [R + 0.004, 0.12], [R + 0.006, 0.25], [R + 0.004, 0.38], [R, 0.45]], 56, lacquer);
  s.decalCyl(red ? 'batucada' : 'marujada', R + 0.0085, 0.092, 0.142, 0, 0.311, { alpha: 0, rough: 0.3, ink: 1 }, 20);
  s.decalCyl(red ? 'batucada' : 'marujada', R + 0.0085, 0.092, 0.142, Math.PI, 0.311, { alpha: 0, rough: 0.3, ink: 1 }, 20);
  const wrap = (r: number) => (p: THREE.Vector3) => { const a = p.x / r, d = r + p.z; p.set(Math.sin(a) * d, p.y, Math.cos(a) * d); };
  // Painted emblems alternate big and small around the shell.
  s.warp = wrap(R + 0.0055);
  for (let i = 0; i < 12; i++) {
    const big = i % 2 === 0, x = (i / 12) * TAU * (R + 0.0055), k = big ? 0.056 : 0.026, y = big ? 0.262 : i % 4 === 1 ? 0.335 : 0.2;
    const line = red ? heart(32) : star(5, 0.46, 3);
    const move = (o: [number, number][], r: number) => scaled(o, r).map(([a, b]): [number, number] => [a + x, b + y]);
    if (big) s.puff(move(line, k * 1.22), 0.0014, { ...GOLD, rough: 0.35 }, { rings: 2, skirt: 0.004, c: [x, y] });
    s.puff(move(line, k), big ? 0.004 : 0.002, { color: pale, rough: 0.25 }, { rings: 2, skirt: 0.004, c: [x, y] });
    if (big) s.puff(move(line, k * 0.52), 0.0062, { color: main, rough: 0.2 }, { rings: 2, skirt: 0.004, c: [x, y] });
  }
  s.warp = null;
  // Counter-hoops with gold bands, calf skins, claws and zigzag ropes with leather sliders.
  const hoop = wood(0xd9a860, 0x7a4a1e, 0.8);
  for (const k of [0, 1]) {
    const y = k ? 0.447 : 0.003;
    s.lathe([[R - 0.008, y], [R + 0.018, y, 1], [R + 0.022, y + 0.005], [R + 0.022, y + 0.045], [R + 0.018, y + 0.05, 1], [R - 0.008, y + 0.05]], 56, hoop);
    for (const d of [0.009, 0.036]) s.lathe([[R + 0.0215, y + d], [R + 0.0245, y + d + 0.001], [R + 0.0245, y + d + 0.004], [R + 0.0215, y + d + 0.005]], 56, GOLD);
  }
  const hide: Skin = { color: 0xf6e9cd, tint: 0xc09a62, rough: 0.62, det: D.grain, amt: 0.4, paint: (p) => p.mix(0x9d7a48, 0.5 * smoothstep(0.55, 1, Math.hypot(p.x, p.z) / R) * noise(p.x * 12, p.z * 12)) };
  s.lathe([[R - 0.006, 0.488], [R - 0.012, 0.4955], [R - 0.03, 0.4965], [R * 0.5, 0.496], [0, 0.4955]], 48, hide);
  s.push(0, 0.4966, 0, -Math.PI / 2).puff(scaled(red ? heart(40) : star(5, 0.46, 4), 0.125), 0.0008, { color: main, rough: 0.5 }, { rings: 2, skirt: 0.001 });
  s.push(0, 0, 0.0009).puff(scaled(red ? heart(40) : star(5, 0.46, 4), 0.085), 0.0007, { color: pale, rough: 0.5 }, { rings: 2, skirt: 0.001 }).pop().pop();
  const N = 12, rr = R + 0.0265, cord = rope(0.0062, 0.46, 0xfff0d2, 0xa98650);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, b = ((i + 0.5) / N) * TAU, c = ((i + 1) / N) * TAU;
    const at = (t: number, y: number, r = rr): V3 => [Math.sin(t) * r, y, Math.cos(t) * r];
    s.tube([at(a, 0.473), at((a + b) / 2, 0.25, rr - 0.007), at(b, 0.027)], 0.0062, cord, { seg: 6, n: 8 });
    s.tube([at(b, 0.027), at((b + c) / 2, 0.25, rr - 0.007), at(c, 0.473)], 0.0062, cord, { seg: 6, n: 8 });
    for (const [t, y] of [[a, 0.473], [b, 0.027]]) s.bead(at(t, y, rr - 0.003), [Math.sin(t), 0, Math.cos(t)], 0.0125, GOLD, { seg: 10 });
    // Slider cinches the two ropes that meet at the bottom.
    s.push(...at(b, 0.1, rr - 0.004), 0, b);
    s.grid(steps(10), [0, 1], (u, h, p) => { const t = u * TAU, w = lerp(0.014, 0.026, h); p.set(Math.sin(t) * w, h * 0.036, Math.cos(t) * 0.0105); }, { color: 0x6d3a1a, tint: 0x3a1c0a, rough: 0.55, det: D.grain, amt: 0.5 }).pop();
  }
  // Pair of mallets tucked under the ropes.
  s.push(0, 0.5, 0, 0, 0.5);
  for (const k of [1, -1]) {
    s.tube([[k * 0.02 - 0.17, 0.008, k * 0.045], [k * 0.02 + 0.1, 0.012, -k * 0.03]], 0.0085, wood(0xe0b777), { seg: 8, n: 2 });
    s.ell(k * 0.02 + 0.125, 0.0135, -k * 0.037, 0.03, 0.0245, 0.0245, { color: red ? 0xffe9d0 : 0xe4efff, tint: 0xb9a58a, rough: 0.95, sheen: 0.5, det: D.velvet, amt: 1 }, { seg: 14 });
  }
  s.pop();
  return solidOnly(s, { reach: 0.03 });
}

// ---------------------------------------------------------------- caixa de som

export function caixaSom(v: number): Model {
  const s = new Sculpt();
  const W = 0.58, H = 0.99, Z = 0.46, y0 = 0.055;
  const cone = [0xffc21c, 0x18c7d8][v % 2];
  const carpet: Skin = { color: 0x1b1b20, tint: 0x3a3a44, rough: 0.98, det: D.grain, amt: 0.8 };
  s.rbox(0, y0, -0.01, W, H, Z, 0.02, carpet, { round: 3 });
  const zf = Z / 2 - 0.01;
  s.rbox(0, y0 + 0.02, zf - 0.004, W - 0.04, H - 0.04, 0.014, 0.006, plastic(0x101014, 0.35), { round: 2 });

  /** Driver with frame, rubber surround, ribbed cone, dust cap and a chasing LED ring. */
  const driver = (y: number, r: number, bolts: number, cap: number) => {
    s.push(0, y, zf + 0.01, Math.PI / 2);
    s.lathe([[r * 1.14, 0], [r * 1.14, 0.006], [r * 1.08, 0.01], [r * 1.0, 0.009]], 48, { ...IRON, rough: 0.35 });
    s.lathe([[r * 1.01, 0.006], [r * 0.985, 0.014], [r * 0.93, 0.0165], [r * 0.875, 0.013], [r * 0.85, 0.005]], 48, { ...RUBBER, rough: 0.5 });
    const rows = steps(12).map((t): [number, number] => [lerp(r * 0.85, r * 0.3, t), 0.005 - 0.36 * r * t + 0.0016 * Math.sin(t * 30)]);
    s.lathe(rows, 48, { color: cone, rough: 0.42, sheen: 0.2, tint: 0xffffff, paint: (p) => p.mul(0.5 + 0.55 * smoothstep(0.25, 0.8, Math.hypot(p.x, p.y - y) / r)) });
    s.lathe([[r * 0.34, -0.36 * r], [r * 0.32, -0.3 * r], [r * 0.2, -0.22 * r], [0, -0.19 * r]], 32, plastic(cap, 0.12));
    for (let i = 0; i < bolts; i++) {
      const a = ((i + 0.5) / bolts) * TAU;
      s.push(Math.sin(a) * r * 1.07, 0.008, Math.cos(a) * r * 1.07).lathe([[r * 0.034, 0], [r * 0.034, 0.004], [0, 0.0055]], 6, { ...STEEL, flat: true }).pop();
    }
    const ring = steps(24).slice(0, 24).map((t): V3 => [Math.sin(t * TAU) * r * 1.2, 0.004, Math.cos(t * TAU) * r * 1.2]);
    const hue = new THREE.Color();
    s.tube(ring, 0.0085, {
      color: 0xffffff, rough: 0.3, glow: 1, pulse: 0.8,
      paint: (p) => {
        hue.setHSL((p.v * 2) % 1, 1, 0.55);
        [p.r, p.g, p.b] = [hue.r, hue.g, hue.b];
        p.phase = (p.v * 4) % 1;
      },
    }, { closed: true, seg: 8, n: 96 });
    s.pop();
  };
  driver(y0 + 0.285, 0.198, 8, 0x15151a);
  driver(y0 + 0.625, 0.102, 6, 0x15151a);
  s.push(0, y0 + 0.285, zf + 0.0005 - 0.026).puff(scaled(heart(32), 0.034), 0.006, { color: 0xff2f92, rough: 0.2, glow: 0.5, pulse: 0.4 }, { rings: 3 }).pop();

  // Constant-directivity horn on top.
  const hy = y0 + 0.852;
  s.grid(steps(40), [0, 0.12, 0.3, 0.55, 0.85, 1], (u, t, p) => {
    const a = u * TAU, c = Math.cos(a), d = Math.sin(a), e = lerp(1, 0.4, t);
    p.set(Math.sign(c) * Math.abs(c) ** e * lerp(0.03, 0.205, t ** 1.6), hy + Math.sign(d) * Math.abs(d) ** e * lerp(0.02, 0.066, t), zf + 0.012 - 0.09 * (1 - t) ** 1.2);
  }, { color: 0x202026, rough: 0.28, paint: (p) => p.mul(0.35 + 0.75 * p.v) }, 'in');
  s.tube(steps(40).slice(0, 40).map((t): V3 => { const c = Math.cos(t * TAU), d = Math.sin(t * TAU); return [Math.sign(c) * Math.abs(c) ** 0.4 * 0.207, hy + Math.sign(d) * Math.abs(d) ** 0.4 * 0.068, zf + 0.012]; }), 0.006, { ...CHROME, rough: 0.22 }, { closed: true, seg: 7, n: 80 });
  for (const x of [-0.07, 0, 0.07]) s.rbox(x, hy - 0.055, zf - 0.03, 0.006, 0.11, 0.06, 0.002, { color: 0x202026, rough: 0.3 }, { round: 1 });
  s.push(0, y0 + 0.763, zf + 0.0115).decal('treme', 0.2, 0.045, { alpha: 0, rough: 0.25, ink: 0.4 }).pop();
  s.twin(() => {
    s.push(0.222, y0 + 0.625, zf + 0.004, Math.PI / 2).lathe([[0.044, 0], [0.045, 0.006], [0.036, 0.009], [0.028, -0.02], [0, -0.02]], 26, { color: 0x18181c, rough: 0.3 }).pop();
    // Steel corners, side handles and castors.
    for (const y of [y0, y0 + H]) for (const z of [Z / 2 - 0.01, -Z / 2 - 0.01]) {
      const sy = y > 0.5 ? -1 : 1, sz = z > 0 ? -1 : 1;
      s.ell(W / 2 - 0.018, y + sy * 0.018, z + sz * 0.018, 0.0265, 0.0265, 0.0265, { ...CHROME, rough: 0.2 }, { seg: 12 });
      for (const [dx, dy, dz] of [[-0.05, 0, 0], [0, sy * 0.05, 0], [0, 0, sz * 0.05]]) s.ell(W / 2 - 0.014 + dx * 0.6, y + sy * 0.014 + dy * 0.6, z + sz * 0.014 + dz * 0.6, 0.019 + Math.abs(dx) * 0.5, 0.019 + Math.abs(dy) * 0.5, 0.019 + Math.abs(dz) * 0.5, { ...CHROME, rough: 0.2 }, { seg: 10 });
    }
    s.rbox(W / 2 + 0.001, y0 + 0.56, -0.02, 0.006, 0.11, 0.19, 0.003, { ...IRON, rough: 0.4 });
    s.tube([[W / 2, y0 + 0.615, 0.05], [W / 2 + 0.018, y0 + 0.615, 0.04], [W / 2 + 0.018, y0 + 0.615, -0.08], [W / 2, y0 + 0.615, -0.09]], 0.009, RUBBER, { seg: 8, n: 18 });
    for (const z of [0.15, -0.17]) {
      s.rbox(0.22, 0.034, z, 0.04, 0.024, 0.05, 0.004, STEEL, { round: 1 });
      s.push(0.22, 0.027, z, 0, 0, Math.PI / 2).lathe([[0, -0.012], [0.024, -0.012], [0.027, -0.008], [0.027, 0.008], [0.024, 0.012], [0, 0.012]], 18, RUBBER).pop();
    }
  });
  // Back: sound-system name, amplifier plate, looped cable.
  const zb = -Z / 2 - 0.0105;
  s.push(0, y0 + 0.71, zb - 0.001, 0, Math.PI).decal('paredao', 0.46, 0.23, { alpha: 0, rough: 0.5, glow: 0.25 }).pop();
  s.push(0, y0 + 0.22, zb, 0, Math.PI);
  s.rbox(0, 0, 0, 0.32, 0.26, 0.012, 0.005, { ...STEEL, color: 0x3a3d44, rough: 0.4 });
  for (let i = 0; i < 4; i++) s.push(-0.105 + i * 0.07, 0.2, 0.006, Math.PI / 2), knob(s, 0.015, 0.018, plastic(0x101014, 0.3), cone), s.pop();
  for (let i = 0; i < 3; i++) s.push(-0.08 + i * 0.08, 0.12, 0.004, Math.PI / 2).lathe([[0.017, 0], [0.018, 0.006], [0.013, 0.008], [0.011, -0.004], [0, -0.004]], 16, CHROME).pop();
  for (let i = 0; i < 10; i++) s.rbox(-0.11 + i * 0.0245, 0.022, 0.005, 0.007, 0.06, 0.006, 0.002, { color: 0x08080a, rough: 0.9 }, { round: 1 });
  s.bead([0.13, 0.15, 0.006], [0, 0, 1], 0.005, { color: 0x31ff6a, glow: 1 }, { seg: 8 });
  s.tube([[0.08, 0.12, 0.01], [0.085, 0.1, 0.05], [0.13, 0.0, 0.045], [0.06, -0.09, 0.03], [-0.06, -0.08, 0.03], [-0.05, 0.02, 0.045], [0.04, 0.01, 0.04], [0.05, -0.12, 0.03]], 0.0065, plastic(0xff7a1a, 0.45), { seg: 7, n: 70 });
  s.pop();
  return solidOnly(s, { reach: 0.04 });
}
