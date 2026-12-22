/** Single-cylinder engine, induction and exhaust: five stages from a tired 125 to the turbocharged Boiúna. */
import type { Loadout } from '../contracts';
import { decalRect } from './atlas';
import { GLOW, type Kit, type P2, type Part, S, type Surf, type V3, hull, rrect } from './kit';
import { B } from './rig';

const SIDES = [1, -1] as const;
/** Cylinder: foot on the crankcase and direction (leans forward). */
const FOOT: V3 = [0, 0.44, 0.462];
const TIP: V3 = [0, 0.685, 0.522];

/** Outlets in model space, first one is the main pipe. */
export const OUTLETS: readonly (readonly V3[])[] = [
  [[-0.43, 0.385, -1.7]],
  [[-0.44, 0.385, -1.76]],
  [[-0.445, 0.39, -1.78]],
  [[-0.45, 0.415, -1.8]],
  [[-0.455, 0.385, -1.85], [0.455, 0.385, -1.85]],
];

interface Stage {
  block: Surf;
  blockColor?: number;
  fins: Surf;
  finColor?: number;
  cover: Surf;
  coverColor?: number;
  head: Surf;
  headColor?: number;
  wear: number;
}

const STAGES: readonly Stage[] = [
  { block: S.alu, blockColor: 0x7c766c, fins: S.alu, finColor: 0x6f685e, cover: S.alu, coverColor: 0x7f7a71, head: S.alu, headColor: 0x7c766c, wear: 0.4 },
  { block: S.alu, fins: S.alu, cover: S.polished, head: S.alu, wear: 0 },
  { block: S.alu, blockColor: 0x33363b, fins: S.alu, finColor: 0x2b2d31, cover: S.polished, head: S.coat, headColor: 0xcf1a20, wear: 0 },
  { block: S.alu, blockColor: 0x303338, fins: S.alu, finColor: 0x3a3d43, cover: S.gold, head: S.gold, wear: 0 },
  { block: S.polished, fins: S.chrome, cover: S.chrome, head: S.coat, headColor: 0x0d7a45, wear: 0 },
];

function engine(k: Kit, l: Loadout) {
  const e = l.engine, st = STAGES[e];
  const metal = () => k.use(S.steel, undefined, { wear: st.wear });
  k.on(B.body);
  // Crankcase halves, extruded sideways from their silhouette.
  k.push(0, 0, 0, 0, -Math.PI / 2).use(st.block, st.blockColor, { wear: st.wear });
  const sil = hull([[0.48, 0.352, 0.088], [0.3, 0.352, 0.082], [0.2, 0.37, 0.05], [0.455, 0.43, 0.05], [0.3, 0.43, 0.04]], 20);
  k.plate(sil, 0.168, { b: 0.014 }).plate(sil.map(([z, y]) => [0.37 + (z - 0.37) * 1.035, 0.37 + (y - 0.37) * 1.05]), 0.012, { b: 0.003 });
  k.plate(hull([[0.46, 0.3, 0.05], [0.28, 0.3, 0.05]], 14), 0.13, { b: 0.01 }).pop();
  for (let i = 0; i < 6; i++) k.box(0, 0.262, 0.29 + i * 0.034, 0.12, 0.022, 0.006, { b: 0.001 });
  metal().bolt([0, 0.252, 0.38], [0, -1, 0], 0.011);

  // Right: clutch cover and kick-starter. Left: magneto and sprocket cover.
  k.use(st.cover, st.coverColor, { wear: st.wear * 0.8 });
  k.push(-0.09, 0, 0, 0, -Math.PI / 2).plate(hull([[0.42, 0.352, 0.079], [0.3, 0.345, 0.058]], 24), 0.05, { b: 0.012 }).pop();
  k.lathe([-0.112, 0.352, 0.425], [-1, 0, 0], [[0.064, 0], [0.06, 0.01], [0.045, 0.016], [0.042, 0.012], [0, 0.012]], { seg: 26, crease: 0.9 });
  k.push(0.09, 0, 0, 0, -Math.PI / 2).plate(hull([[0.46, 0.355, 0.07], [0.3, 0.35, 0.05], [0.215, 0.362, 0.052]], 24), 0.05, { b: 0.012 }).pop();
  k.lathe([0.112, 0.355, 0.46], [1, 0, 0], [[0.054, 0], [0.051, 0.01], [0.036, 0.018], [0, 0.02]], { seg: 26, crease: 1 });
  if (e >= 2) k.use(S.decal).push(-0.1286, 0.352, 0.425, 0, -Math.PI / 2).card(rrect(0.072, 0.016, 0.004), decalRect('badge'), 0.0035).pop();
  metal();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + 0.3;
    k.bolt([-0.114, 0.352 + Math.sin(a) * 0.071, 0.42 + Math.cos(a) * 0.071], [-1, 0, 0], 0.0052);
    k.bolt([0.114, 0.355 + Math.sin(a) * 0.063, 0.46 + Math.cos(a) * 0.063], [1, 0, 0], 0.0052);
  }
  k.use(e >= 3 ? S.gold : S.chrome, undefined, { wear: st.wear * 0.6 });
  k.cyl([-0.105, 0.345, 0.292], [-0.15, 0.345, 0.292], 0.014, undefined, { seg: 12 });
  k.tube([[-0.146, 0.345, 0.292], [-0.156, 0.41, 0.262], [-0.162, 0.48, 0.222], [-0.166, 0.52, 0.195]], 0.0078, { sides: 7, seg: 8, caps: true });
  k.use(S.rubber).cyl([-0.158, 0.516, 0.199], [-0.215, 0.53, 0.188], 0.0125, 0.0115, { seg: 10 });

  // Cylinder and head in their own leaning frame, height up the bore.
  k.aim(FOOT, TIP);
  const plate = (y: number, w: number, d: number, t: number, r = 0.022) => k.push(0, y, 0, Math.PI / 2).plate(rrect(w, d, r, 2), t, { b: t < 0.007 ? 0 : 0.0016 }).pop();
  k.use(st.fins, st.finColor, { wear: st.wear });
  k.cyl([0, -0.03, 0], [0, 0.23, 0], 0.05, undefined, { seg: 18 });
  for (let i = 0; i < 8; i++) plate(0.012 + i * 0.0142, 0.15 - Math.abs(i - 4) * 0.0015, 0.142, 0.0052);
  k.use(st.block, st.blockColor, { wear: st.wear });
  plate(0.13, 0.136, 0.13, 0.012);
  k.use(st.fins, st.finColor, { wear: st.wear });
  for (let i = 0; i < 4; i++) plate(0.145 + i * 0.0138, 0.162, 0.155, 0.0055, 0.03);
  // Valve cover.
  k.use(st.head, st.headColor, { wear: st.wear * 0.8 });
  if (e >= 3) {
    // Twin cam boxes.
    for (const s of SIDES) k.box(0, 0.222, s * 0.034, 0.142, 0.034, 0.05, { b: 0.01 }).cyl([0.071, 0.222, s * 0.034], [0.08, 0.222, s * 0.034], 0.018, undefined, { seg: 14 }).cyl([-0.071, 0.222, s * 0.034], [-0.08, 0.222, s * 0.034], 0.018, undefined, { seg: 14 });
    k.box(0, 0.214, 0, 0.13, 0.02, 0.07);
  } else {
    k.box(0, 0.214, 0, 0.112, 0.032, 0.108, { b: 0.01 }).box(0, 0.234, 0.0, 0.076, 0.018, 0.078, { b: 0.008 });
    for (const s of SIDES) k.lathe([0, 0.215, s * 0.052], [0, 0, s], [[0.023, 0], [0.021, 0.008], [0.012, 0.011], [0, 0.011]], { seg: 14 });
  }
  metal();
  for (const x of SIDES) for (const z of SIDES) k.bolt([x * 0.05, 0.228, z * 0.046], [0, 1, 0], 0.0062);
  // Spark plug and lead.
  k.use(S.lens, 0xf3efe6).cyl([0.07, 0.172, 0.012], [0.104, 0.186, 0.016], 0.0075, 0.006, { seg: 8 });
  k.use(S.rubber, e >= 2 ? 0xe5511a : 0x201c1a).cyl([0.1, 0.184, 0.016], [0.122, 0.194, 0.018], 0.0095, 0.008, { seg: 8 }).pop();
  k.tube([[0.118, 0.646, 0.52], [0.13, 0.7, 0.54], [0.075, 0.74, 0.58], [0.02, 0.742, 0.62]], 0.0042, { sides: 6 });
  if (e === 0) {
    // Oil weeping from the base gasket.
    k.use({ ...S.gloss, r: 0.12 }, 0x0f0a07);
    for (const [y, z, h] of [[0.42, 0.52, 0.09], [0.4, 0.5, 0.12], [0.43, 0.43, 0.06]] as const) k.push(0.0855, y - h / 2, z, 0, Math.PI / 2).plate(rrect(0.013, h, 0.0065), 0.003).pop();
  }
  induction(k, e);
}

/** Carburettor side of the head, plus the cooling and boost hardware of the wilder stages. */
function induction(k: Kit, e: number) {
  const hose = (pts: readonly V3[], r: number, c: number) => {
    k.use(S.rubber, c).tube(pts, r, { sides: 12 });
    k.use(S.steel);
    const clip = (a: V3, b: V3) => {
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      k.lathe(a, d, [[r, 0], [r + 0.002, 0.0005], [r + 0.002, 0.009], [r, 0.0095]], { seg: 14 });
    };
    clip(pts[0], pts[1]);
    clip(pts[pts.length - 1], pts[pts.length - 2]);
  };
  // Manifold and carburettor body.
  k.use(S.alu, e === 0 ? 0x86807a : undefined, { wear: e === 0 ? 0.3 : 0 });
  k.cyl([-0.012, 0.61, 0.445], [-0.012, 0.605, 0.385], 0.021, undefined, { seg: 14 });
  k.box(-0.012, 0.606, 0.365, 0.05, 0.062, 0.044, { b: 0.008 }).lathe([-0.012, 0.548, 0.365], [0, 1, 0], [[0, 0], [0.016, 0], [0.024, 0.006], [0.024, 0.032]], { seg: 14 }).cyl([-0.012, 0.634, 0.365], [-0.012, 0.67, 0.365], 0.014, 0.011, { seg: 12 });
  if (e < 2) k.use(S.rubber).lathe([-0.012, 0.605, 0.343], [0, 0, -1], [[0.02, 0], [0.024, 0.008], [0.021, 0.014], [0.027, 0.024], [0.024, 0.03], [0.032, 0.05]], { seg: 14, crease: 0.5 });
  else if (e === 2) {
    // Open cone filter poking out of the left cover.
    k.use(S.rubber).tube([[-0.012, 0.605, 0.343], [0.03, 0.608, 0.3], [0.09, 0.615, 0.27]], 0.022, { sides: 12 });
    k.use(S.chrome).lathe([0.09, 0.615, 0.27], [1, 0.05, -0.35], [[0.026, 0], [0.04, 0.004], [0.04, 0.012]], { seg: 20 });
    const pleat: P2[] = [];
    for (let i = 0; i <= 10; i++) pleat.push([0.0385 - i * 0.0011 - (i % 2) * 0.003, 0.012 + i * 0.0075]);
    k.use(S.cloth, 0xc81e24).lathe([0.09, 0.615, 0.27], [1, 0.05, -0.35], pleat, { seg: 24, crease: 0.4 });
    k.use(S.chrome).lathe([0.09, 0.615, 0.27], [1, 0.05, -0.35], [[0.03, 0.086], [0.029, 0.094], [0.02, 0.098], [0, 0.098]], { seg: 20 });
  }
  if (e >= 3) {
    // Radiator (rally) or intercooler (turbo) in the slipstream.
    const turbo = e === 4, w = turbo ? 0.31 : 0.25, h = turbo ? 0.15 : 0.19, y = turbo ? 0.605 : 0.6, z = 0.726;
    k.push(0, y, z, 0.2);
    k.use(S.alu, turbo ? undefined : 0x26282c).box(0, 0, 0, w, h, 0.034, { b: 0.004 });
    k.use(S.polished, turbo ? 0xd8dce0 : 0x3a3d42);
    const n = 15;
    for (let i = 0; i < n; i++) k.box(0, -h / 2 + ((i + 0.5) / n) * h, 0.019, w * 0.86, h / n * 0.42, 0.006, { b: 0 });
    for (const s of SIDES) k.use(turbo ? S.polished : S.gloss).push(s * (w / 2 + 0.006), 0, 0).box(0, 0, 0, 0.032, h * 1.03, 0.042, { b: 0.012 }).pop();
    if (!turbo) {
      k.use(S.frame);
      for (let i = 0; i < 5; i++) k.box(-w * 0.4 + (i * w * 0.8) / 4, 0, 0.034, 0.005, h * 1.05, 0.004, { b: 0 });
      k.use(S.gold).cyl([0.08, h / 2, 0], [0.08, h / 2 + 0.022, 0], 0.016, undefined, { seg: 14 });
    }
    k.pop();
    if (!turbo) {
      hose([[0.12, 0.665, 0.715], [0.13, 0.7, 0.66], [0.1, 0.68, 0.585], [0.055, 0.655, 0.555]], 0.0135, 0x1c5fd0);
      hose([[-0.12, 0.53, 0.735], [-0.14, 0.46, 0.7], [-0.125, 0.41, 0.6], [-0.1, 0.4, 0.53]], 0.0135, 0x1c5fd0);
      // Snorkel up the side for deep crossings.
      k.use(S.plastic).pipe([[-0.012, 0.605, 0.343], [-0.02, 0.61, 0.28], [-0.16, 0.65, 0.26], [-0.175, 0.86, 0.2], [-0.175, 0.93, 0.19]], 0.021, { bend: 0.05, sides: 12 });
      k.lathe([-0.175, 0.93, 0.19], [0, 1, 0.1], [[0.021, 0], [0.034, 0.012], [0.036, 0.034], [0.026, 0.046], [0, 0.048]], { seg: 18, crease: 0.9 });
    } else turbocharger(k, hose);
    // Bash plate.
    k.use(S.polished);
    const bash: V3[][] = [[[-0.11, 0.42, 0.7], [0.11, 0.42, 0.7]], [[-0.12, 0.29, 0.66], [0.12, 0.29, 0.66]], [[-0.12, 0.214, 0.58], [0.12, 0.214, 0.58]], [[-0.105, 0.206, 0.24], [0.105, 0.206, 0.24]]];
    for (let i = 0; i < 3; i++) {
      const [a, b] = bash[i], [c, d] = bash[i + 1];
      k.quad(a, c, d, b, { two: true }).quad(c, a, b, d, { two: false });
    }
    k.use(S.frame);
    for (const x of [-0.06, 0, 0.06]) k.box(x, 0.207, 0.41, 0.012, 0.006, 0.3, { b: 0.002 });
  }
}

/** Snail housings, plumbing and the glowing hot side. */
function turbocharger(k: Kit, hose: (p: readonly V3[], r: number, c: number) => void) {
  const c: V3 = [-0.165, 0.535, 0.6];
  const volute = (x: number, dir: number, surf: Surf, color: number | undefined, R: number, glow: number) => {
    k.use(surf, color, { glow }).push(c[0] + x, c[1], c[2], 0, Math.PI / 2);
    const pts: V3[] = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * 5.6 + (dir > 0 ? 0 : Math.PI), q = R * (0.62 + 0.38 * (i / 18));
      pts.push([Math.cos(a) * q, Math.sin(a) * q * dir, 0]);
    }
    k.tube(pts, (t) => R * (0.24 + t * 0.24), { sides: 10, seg: 20, caps: true });
    k.lathe([0, 0, -R * 0.4], [0, 0, 1], [[R * 0.6, 0], [R * 0.72, R * 0.2], [R * 0.72, R * 0.6], [R * 0.6, R * 0.8]], { seg: 20, crease: 1 }).pop();
  };
  volute(0.035, 1, S.darkSteel, 0x6b4a38, 0.052, GLOW.heat);
  volute(-0.035, -1, S.chrome, undefined, 0.062, 0);
  // Compressor inlet with its spinning-looking wheel.
  k.use(S.chrome).lathe([c[0] - 0.055, c[1], c[2]], [-1, 0, 0], [[0.03, 0], [0.032, 0.02], [0.038, 0.034], [0.035, 0.037], [0.026, 0.022], [0, 0.01]], { seg: 22, crease: 1 });
  k.use(S.gold).lathe([c[0] - 0.066, c[1], c[2]], [-1, 0, 0], [[0.01, 0], [0.006, 0.014], [0, 0.016]], { seg: 6 });
  k.use(S.steel);
  for (let i = 0; i < 8; i++) k.push(c[0] - 0.07, c[1], c[2], (i / 8) * 6.283).box(0, 0.016, 0, 0.01, 0.02, 0.002, { b: 0, ry: 0.6 }).pop();
  hose([[-0.2, 0.585, 0.575], [-0.205, 0.65, 0.6], [-0.2, 0.66, 0.68], [-0.165, 0.625, 0.722]], 0.02, 0x1263d6);
  hose([[0.165, 0.625, 0.722], [0.19, 0.67, 0.66], [0.14, 0.7, 0.53], [0.06, 0.665, 0.4], [0.0, 0.625, 0.345]], 0.02, 0x1263d6);
  // Boiúna crest: a coiled snake cast into the left cover.
  k.use(S.gold);
  const snake: V3[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, a = t * 8.2, r = 0.043 * (1 - t * 0.72);
    snake.push([0.1385 - (1 - t) * 0.004, 0.355 + Math.sin(a) * r, 0.46 + Math.cos(a) * r]);
  }
  k.tube(snake, (t) => 0.0032 + Math.sin(Math.min(1, t * 1.05) * Math.PI) * 0.0032, { sides: 5, seg: 38 });
  k.ball(0.137, 0.355 + Math.sin(8.2) * 0.012, 0.46 + Math.cos(8.2) * 0.012, 0.006, 0.0075, 0.009, { seg: 8 });
}

function exhaust(k: Kit, l: Loadout) {
  const e = l.engine;
  const pipe: Surf = [S.steel, S.gloss, S.polished, S.gold, S.chrome][e];
  const wear = e === 0 ? 0.72 : 0;
  const r = [0.0155, 0.017, 0.019, 0.021, 0.023][e];
  k.on(B.exhaust);
  // Header flange and front bend.
  k.use(S.steel, undefined, { wear }).push(-0.004, 0.622, 0.578, -0.24).plate(hull([[-0.032, 0, 0.011], [0.032, 0, 0.011], [0, 0, 0.026]]), 0.01).bolt([-0.032, 0, 0.005], [0, 0, 1], 0.006).bolt([0.032, 0, 0.005], [0, 0, 1], 0.006).pop();
  k.use(pipe, e === 0 ? 0x8d7460 : e === 3 ? 0xcfa88a : undefined, { wear, glow: e === 4 ? GLOW.heat : 0 });
  const head: V3[] = e === 4
    ? [[-0.004, 0.622, 0.58], [-0.02, 0.605, 0.64], [-0.075, 0.555, 0.655], [-0.128, 0.54, 0.62]]
    : [[-0.004, 0.622, 0.58], [-0.012, 0.6, 0.645], [-0.06, 0.5, 0.672], [-0.105, 0.36, 0.64], [-0.13, 0.245, 0.52], [-0.14, 0.215, 0.36], [-0.145, 0.215, 0.12]];
  k.tube(head, r, { sides: 12, seg: 22 });
  k.use(pipe, e === 0 ? 0x8d7460 : undefined, { wear });
  const run: V3[] = [[-0.145, 0.215, 0.12], [-0.17, 0.235, -0.08], [-0.215, 0.33, -0.38], [-0.24, 0.43, -0.64], [-0.245, 0.445, -0.95], [-0.25, 0.42, -1.16]];
  if (e === 4) run.unshift([-0.14, 0.49, 0.56], [-0.15, 0.36, 0.55], [-0.15, 0.24, 0.46]);
  k.tube(run, r, { sides: 12, seg: e === 4 ? 34 : 26 });
  if (e === 4) k.tube([[-0.16, 0.225, -0.02], [-0.06, 0.225, -0.14], [0.1, 0.29, -0.3], [0.225, 0.42, -0.6], [0.245, 0.445, -0.95], [0.25, 0.42, -1.16]], r, { sides: 12, seg: 28 });
  if (e === 0) {
    // Split seam wrapped in wire and a beer-can patch, blowing soot.
    k.use(S.polished, 0xc8332b, { wear: 0.25 }).push(-0.2, 0.3, -0.29, -0.24).cyl([0, 0, -0.05], [0, 0, 0.05], r + 0.0035, undefined, { seg: 14, b: 0.001 }).pop();
    k.use(S.steel, undefined, { wear: 0.5 }).tube([[-0.25, 0.46, -1.25], [-0.27, 0.52, -1.26], [-0.25, 0.555, -1.27], [-0.23, 0.52, -1.26], [-0.25, 0.46, -1.25]], 0.0022, { sides: 5 });
  }
  if (e >= 1) {
    // Slotted heat shield where the leg would touch.
    k.use(e >= 3 ? S.polished : S.chrome).push(-0.157, 0.222, 0.2, 0, Math.PI / 2 + 0.03).plate(rrect(0.2, 0.042, 0.016), 0.003, { holes: [-0.06, -0.02, 0.02, 0.06].map((x) => rrect(0.024, 0.012, 0.006, 3, x)) }).pop();
  }
  for (const [ox, oy, oz] of OUTLETS[e]) silencer(k, e, Math.sign(ox), [ox, oy, oz], wear);
}

function silencer(k: Kit, e: number, s: number, out: V3, wear: number) {
  const from: V3 = [s * 0.25, 0.42, -1.14];
  const d: V3 = [out[0] - from[0], out[1] - from[1], out[2] - from[2]], L = Math.hypot(...d);
  const can = (surf: Surf, color: number | undefined, p: P2[], o: { glow?: number; seg?: number; crease?: number } = {}) => k.use(surf, color, { wear, glow: o.glow }).lathe(from, d, p, { seg: o.seg ?? 24, crease: o.crease ?? 0.8 });
  if (e === 0) {
    can(S.steel, 0x8a6a52, [[0.016, 0], [0.034, 0.05], [0.046, 0.07], [0.046, L - 0.09], [0.034, L - 0.07], [0.017, L - 0.06], [0.017, L], [0.0135, L], [0.0135, L - 0.05]]);
    k.use(S.steel, 0x6d4a35, { wear: 0.8 }).push(from[0] - 0.02, from[1] + 0.02, from[2] - 0.2, 0.1, 0, 0.7).box(0, 0.03, 0, 0.05, 0.006, 0.075, { b: 0.002 }).pop();
  } else if (e === 1) {
    can(S.gloss, undefined, [[0.017, 0], [0.03, 0.07], [0.047, 0.16], [0.047, L - 0.12], [0.036, L - 0.08], [0.022, L - 0.07], [0.022, L], [0.018, L], [0.018, L - 0.06]]);
    can(S.chrome, undefined, [[0.0478, 0.18], [0.049, 0.182], [0.049, L - 0.15], [0.0478, L - 0.148]]);
  } else if (e === 2) {
    can(S.polished, undefined, [[0.019, 0], [0.03, 0.06], [0.05, 0.12], [0.053, 0.14]]);
    can(S.alu, 0xd0d3d6, [[0.053, 0.14], [0.054, 0.15], [0.054, L - 0.09], [0.053, L - 0.08]]);
    can(S.gloss, 0x17181b, [[0.055, L - 0.085], [0.056, L - 0.07], [0.05, L - 0.025], [0.03, L - 0.01], [0.03, L], [0.025, L], [0.024, L - 0.05]]);
    can(S.coat, 0xcf1a20, [[0.0545, 0.22], [0.0555, 0.222], [0.0555, 0.262], [0.0545, 0.264]]);
  } else if (e === 3) {
    // Burnt-titanium rally can: straw to violet to blue near the heat.
    can(S.polished, 0xb98b5c, [[0.021, 0], [0.034, 0.05]]);
    can(S.polished, 0x7d5a8c, [[0.034, 0.05], [0.05, 0.1]]);
    can(S.polished, 0x5a78b4, [[0.05, 0.1], [0.06, 0.15]]);
    can(S.polished, 0xc9ccd0, [[0.06, 0.15], [0.0625, 0.17], [0.0625, L - 0.1], [0.061, L - 0.09]]);
    can(S.gloss, 0x15161a, [[0.063, L - 0.1], [0.064, L - 0.08], [0.056, L - 0.03], [0.036, L - 0.012], [0.036, L], [0.03, L], [0.029, L - 0.06]]);
    can(S.lens, 0xff7a2a, [[0.029, L - 0.05], [0, L - 0.05]], { glow: GLOW.heat });
    k.use(S.gold).lathe(from, d, [[0.0635, 0.3], [0.0655, 0.302], [0.0655, 0.32], [0.0635, 0.322]], { seg: 24 });
  } else {
    can(S.chrome, undefined, [[0.023, 0], [0.04, 0.07], [0.06, 0.13], [0.064, 0.16], [0.064, L - 0.2], [0.05, L - 0.16], [0.041, L - 0.12], [0.044, L - 0.06], [0.064, L - 0.012], [0.066, L], [0.062, L + 0.003], [0.056, L - 0.008], [0.038, L - 0.06]], { seg: 28 });
    can(S.lens, 0xff6a1e, [[0.038, L - 0.055], [0, L - 0.05]], { glow: GLOW.heat });
    can(S.gold, undefined, [[0.0645, 0.2], [0.0665, 0.202], [0.0665, 0.214], [0.0645, 0.216]]);
    can(S.gold, undefined, [[0.0645, L - 0.24], [0.0665, L - 0.238], [0.0665, L - 0.226], [0.0645, L - 0.224]]);
  }
  // Rubber-mounted hanger.
  k.use(S.frame, undefined, { wear: wear * 0.5 }).box(s * 0.262, 0.5, -1.4, 0.016, 0.11, 0.03);
}

export const ENGINE_PARTS: readonly Part[] = [
  { id: 'engine', noShadow: true, key: (l) => `${l.engine}`, build: engine },
  { id: 'exhaust', noShadow: true, key: (l) => `${l.engine}`, build: exhaust },
];
