/** Tree species. Every builder produces the full plant (lod 0) and a reduced one (lod 1) from the same skeleton; cartoon trees also their own silhouette (lod 2). */
import { TAU, clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { cellUV, type CellName } from './leafAtlas';
import { PlantBuilder, add, crown, inPuff, mix3, paint, scale, skyAt, toonCrown, type Puff, type Surf, type V3 } from './plantBuilder';

export type Lod = 0 | 1 | 2;
export type TreeBuilder = (seed: number, lod: Lod) => PlantBuilder;

const MOSS: V3 = [0.72, 0.98, 0.55];

/** Barks repeat by mirroring: an atlas cell cannot wrap. */
const barkUV = (cell: CellName, s: number, t: number) => cellUV(cell, Math.abs(((s + 1) % 2) - 1), Math.abs(((t + 1) % 2) - 1));

const bark = (sway: number, top: number, moss = 0): ((p: V3) => Surf) => (p) => {
  const k = clamp(p[1] / top);
  return { ao: lerp(0.6, 0.86, Math.min(1, k * 1.6)), sway: sway * k * k, tint: moss ? mix3(MOSS, [0.82, 0.8, 0.74], clamp(p[1] / moss)) : undefined };
};

/** Curved limb from a fork to the heart of a puff. */
function limb(b: PlantBuilder, a: V3, c: V3, r0: number, r1: number, sides: number, cell: CellName, surf: (p: V3) => Surf, sag = 0.18, segs = 3) {
  const pts: V3[] = [];
  const radii: number[] = [];
  const reach = Math.hypot(c[0] - a[0], c[2] - a[2]);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = mix3(a, c, t);
    // Limbs leave the trunk flat and turn up towards the light.
    p[1] -= Math.sin(Math.PI * t) * reach * sag;
    pts.push(p);
    radii.push(lerp(r0, r1, t));
  }
  b.tube(pts, radii, sides, cell, surf);
}

// ------------------------------------------------------------ mango: the shade tree of every street

const MANGO = {
  wash: paint(0xf2ede0), wood: paint(0x7a4f33), low: paint(0x2a7228), high: paint(0x4a972b),
  fruit: [paint(0xffa21f), paint(0xe8491d), paint(0x9fc52e)],
};

export const mangoTree: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const fork = rng.range(1.95, 2.3);
  const R = rng.range(2, 2.35);
  const lz = rng.range(0.35, 0.8);
  const puffs: Puff[] = [{ c: [rng.range(-0.4, 0.4), rng.range(5.6, 6.1), lz], r: rng.range(2.1, 2.4), q: 0.84 }];
  const ring = rng.int(5, 6);
  const turn = rng.range(0, TAU);
  for (let i = 0; i < ring; i++) {
    const a = turn + ((i + rng.range(-0.2, 0.2)) / ring) * TAU;
    const k = R * rng.range(0.86, 1.12);
    puffs.push({ c: [Math.cos(a) * k, rng.range(4.35, 5.1), lz + Math.sin(a) * k], r: rng.range(1.6, 2), q: 0.86 });
  }
  for (let i = 0; i < 4; i++) {
    const a = turn + 0.5 + ((i + rng.range(-0.25, 0.25)) / 4) * TAU;
    const k = R * rng.range(1.02, 1.24);
    puffs.push({ c: [Math.cos(a) * k, rng.range(3.5, 3.95), lz + Math.sin(a) * k], r: rng.range(1.2, 1.45), q: 0.84 });
  }
  const sides = [10, 6, 4][lod];
  const wob = rng.range(-0.08, 0.08);
  const wash = rng.range(1.05, 1.3);
  const rad = (y: number) => 0.31 + 0.3 * Math.exp(-Math.max(0, y + 0.2) / 0.28) + (y > fork - 0.4 ? 0.05 : 0);
  const at = (y: number): V3 => [wob * y, y, lz * 0.22 * (y / fork) ** 2];
  const low = [-0.35, 0, 0.22, 0.6, wash];
  const high = [wash, lerp(wash, fork, 0.55), fork, fork + 0.35];
  const lobe = (list: number[]) => (i: number) => 0.09 * Math.exp(-Math.max(0, list[i]) / 0.7);
  // The crown shades its trunk, but not beyond the reach of the shadow map.
  const dim = lod < 2 ? 1 : 0.5;
  const wood = (): Surf => ({ sway: 0.1, tint: scale(MANGO.wood, dim) });
  b.tube(low.map(at), low.map(rad), sides, 'flat', () => ({ tint: scale(MANGO.wash, dim) }), { lobes: 5, lobe: lobe(low) });
  b.tube(high.map(at), high.map(rad).map((r, i) => (i === 3 ? r * 0.55 : r)), sides, 'flat', wood, { lobes: 5, lobe: lobe(high) });
  if (lod < 2) puffs.slice(0, ring + 1).forEach((f, i) => limb(b, at(fork), add(f.c, [0, -f.r * 0.2, 0]), i ? 0.17 : 0.24, 0.05, lod ? 3 : 6, 'flat', wood, i ? 0.16 : 0));

  const cards = new Rng(seed + 1);
  toonCrown(b, cards, puffs, { low: MANGO.low, high: MANGO.high, sprigs: 6, leaf: 0.9, sway: 0.16 }, lod);
  if (lod < 2) {
    // Mangoes hang on stalks under the rim of the crown, where they show.
    for (let i = 0, tries = 0; i < 13 && tries < 200; tries++) {
      const f = cards.pick(puffs.slice(1));
      const a = cards.range(0, TAU);
      const p: V3 = [f.c[0] + Math.cos(a) * f.r * 0.86, f.c[1] - f.r * cards.range(0.5, 0.7), f.c[2] + Math.sin(a) * f.r * 0.86];
      if (puffs.some((g) => inPuff(p, g, 1.03))) continue;
      i++;
      const tint = cards.pick(MANGO.fruit);
      b.blob(p, [0.13, 0.19, 0.13], lod ? 4 : 7, lod ? 2 : 4, 'flat', (_q, n) => ({ n, s: { sway: 0.16, flutter: 0.3, tint } }));
    }
  }
  return b;
};

// ------------------------------------------------------------ flowering street trees

/** Flamboyant: flat umbrella of feathery leaves under a sheet of blossom. */
export const flamboyant: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const fork = rng.range(1.5, 1.9);
  const top = rng.range(3.7, 4.2);
  const puffs: Puff[] = [{ c: [0, top + 0.35, 0.3], r: 1.5, q: 0.5 }];
  const n = 6;
  const turn = rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + rng.range(-0.2, 0.2)) / n) * TAU;
    const k = rng.range(1.6, 2.1);
    puffs.push({ c: [Math.cos(a) * k, top - rng.range(0, 0.4), 0.3 + Math.sin(a) * k], r: rng.range(1.15, 1.4), q: 0.52 });
  }
  const pts: V3[] = [[0, -0.3, 0], [0.02, 0.1, 0], [0.07, fork * 0.55, 0.03], [rng.range(-0.1, 0.1), fork, 0.1]];
  b.tube(pts, [0.36, 0.23, 0.17, 0.17], lod ? 5 : 8, 'barkPale', bark(0.1, 4), { lobes: 4, lobe: (i) => (i < 2 ? 0.12 : 0.03) });
  puffs.slice(0, lod ? 3 : 7).forEach((f, i) => limb(b, pts[3], f.c, 0.1, 0.03, lod ? 3 : 5, 'barkPale', (p) => ({ ao: 0.5 + 0.45 * skyAt(p, puffs), sway: 0.14 }), i ? 0.1 : 0));
  const cards = new Rng(seed + 1);
  crown(b, cards, puffs, lod
    ? { cells: ['fine'], size: 1.9, n: 5, bulge: 0, core: 0.5, coreSeg: 4, sway: 0.2, dye: 0, floor: -0.1 }
    : { cells: ['fine'], size: 1.5, n: 20, sway: 0.2, dye: 0, floor: -0.35 });
  crown(b, cards, puffs.map((f) => ({ ...f, c: add(f.c, [0, 0.16, 0]) })), lod
    ? { cells: ['flowers'], size: 1.7, n: 5, bulge: 0, sway: 0.2, dye: 1, floor: 0.15, glow: 0.5 }
    : { cells: ['flowers'], size: 1.15, n: 16, sway: 0.2, dye: 1, floor: 0, glow: 0.5 });
  return b;
};

/** Ipê in full bloom: almost bare branches hidden by blossom. */
export const ipe: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const fork = rng.range(1.7, 2.1);
  const puffs: Puff[] = [{ c: [rng.range(-0.2, 0.2), rng.range(4.8, 5.3), 0.2], r: 1.35, q: 0.95 }];
  const turn = rng.range(0, TAU);
  for (let i = 0; i < 6; i++) {
    const a = turn + ((i + rng.range(-0.22, 0.22)) / 6) * TAU;
    const k = rng.range(1.15, 1.6);
    puffs.push({ c: [Math.cos(a) * k, rng.range(3.4, 4.4), 0.2 + Math.sin(a) * k], r: rng.range(0.95, 1.2), q: 0.85 });
  }
  const pts: V3[] = [[0, -0.3, 0], [0, 0.1, 0], [0.05, fork * 0.6, 0], [0, fork, 0.06], [0, fork + 1.2, 0.1]];
  b.tube(pts, [0.3, 0.19, 0.14, 0.13, 0.07], lod ? 5 : 8, 'bark', bark(0.1, 5));
  puffs.slice(0, lod ? 3 : 7).forEach((f, i) => limb(b, i % 2 ? pts[3] : add(pts[3], [0, 0.55, 0]), f.c, 0.08, 0.02, lod ? 3 : 5, 'bark', (p) => ({ ao: 0.45 + 0.5 * skyAt(p, puffs), sway: 0.16 }), 0.08));
  const cards = new Rng(seed + 1);
  crown(b, cards, puffs, lod
    ? { cells: ['flowers'], size: 1.6, n: 8, bulge: 0, sway: 0.2, dye: 1, glow: 0.55, core: 0.4, coreSeg: 4 }
    : { cells: ['flowers'], size: 1.05, n: 25, sway: 0.2, dye: 1, glow: 0.55, floor: -0.6 });
  if (!lod) crown(b, cards, puffs, { cells: ['broadB'], size: 0.95, n: 4, sway: 0.2, dye: 0, floor: -0.5 });
  return b;
};

// ------------------------------------------------------------ rainforest

interface CanopyShape {
  trunk: number;
  /** Trunk height to the first limb. */
  clear: number;
  cell: CellName;
  leaves: CellName[];
  /** Tiers of puffs: height, ring radius, puff radius, count. */
  tiers: [number, number, number, number][];
  squash: number;
  size: number;
  vines: number;
  core: number;
  buttress?: number;
}

function hangVines(b: PlantBuilder, rng: Rng, puffs: Puff[], n: number, sway: number) {
  for (let i = 0; i < n; i++) {
    const f = rng.pick(puffs);
    const a = rng.range(0, TAU);
    const w = rng.range(1, 1.7), h = rng.range(2.6, 4.8);
    const p: V3 = [f.c[0] + Math.cos(a) * f.r * 0.7, f.c[1] - f.r * 0.35 - h * 0.45, f.c[2] + Math.sin(a) * f.r * 0.7];
    b.card(p, [Math.cos(a), 0.05, Math.sin(a)], 0, w, h, 'vine', (v) => ({
      n: [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8],
      s: { ao: lerp(0.45, 0.75, clamp((p[1] + h / 2 - v[1]) / h)), glow: 0.8, sway, flutter: 0.5 + (p[1] + h / 2 - v[1]) * 0.12, dye: 0.6 },
    }), 0.08);
  }
}

/** Plank buttresses of the big rainforest trees: curved fins fading into the trunk. */
function buttress(b: PlantBuilder, rng: Rng, n: number, r: number, h: number, reach: number, cell: CellName) {
  const turn = rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + rng.range(-0.18, 0.18)) / n) * TAU;
    const L = reach * rng.range(0.75, 1.15), H = h * rng.range(0.75, 1.15);
    const curl = rng.range(-0.25, 0.25);
    const steps = 6;
    const ridge: V3[] = [], foot: V3[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const d = r * 0.55 + (L - r * 0.4) * t;
      const w = a + curl * t * t;
      const y = H * Math.pow(1 - t, 2.1);
      ridge.push([Math.cos(w) * d, y - 0.12, Math.sin(w) * d]);
      foot.push([Math.cos(w) * d, -0.5, Math.sin(w) * d]);
    }
    const sd: V3 = [-Math.sin(a), 0, Math.cos(a)];
    for (const side of [-1, 1]) {
      let prev: [number, number] | null = null;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const thick = lerp(0.2, 0.09, t) * r;
        const n0: V3 = [sd[0] * side * 0.9 + Math.cos(a) * 0.2, 0.25, sd[2] * side * 0.9 + Math.sin(a) * 0.2];
        const s = (y: number): Surf => ({ ao: lerp(0.4, 0.85, clamp(y / 2 + t * 0.4)), tint: mix3(MOSS, [1, 1, 1], clamp(y / 2.6)) });
        const top = b.vert(add(ridge[k], sd, side * thick * 0.3), [n0[0] * 0.6, 0.75, n0[2] * 0.6], barkUV(cell, t, ridge[k][1] / 4), s(ridge[k][1]));
        const bot = b.vert(add(foot[k], sd, side * thick), n0, barkUV(cell, t, 0), s(0));
        if (prev) {
          b.tri(prev[0], prev[1], top);
          b.tri(top, prev[1], bot);
        }
        prev = [top, bot];
      }
    }
  }
}

function canopyTree(shape: CanopyShape): TreeBuilder {
  return (seed, lod) => {
    const rng = new Rng(seed);
    const b = new PlantBuilder();
    const puffs: Puff[] = [];
    let turn = rng.range(0, TAU);
    for (const [h, ring, r, count] of shape.tiers) {
      turn += 0.7;
      for (let i = 0; i < count; i++) {
        const a = turn + ((i + rng.range(-0.25, 0.25)) / count) * TAU;
        const k = ring * rng.range(0.8, 1.18);
        puffs.push({ c: [Math.cos(a) * k, h + rng.range(-0.7, 0.7), Math.sin(a) * k], r: r * rng.range(0.86, 1.16), q: shape.squash });
      }
    }
    const topY = shape.tiers[0][0];
    const drift: V3 = [rng.range(-0.6, 0.6), 0, rng.range(-0.6, 0.6)];
    const at = (y: number): V3 => {
      const t = clamp(y / topY);
      return [drift[0] * t * t + Math.sin(t * 5 + seed) * 0.12, y, drift[2] * t * t];
    };
    const ys = lod ? [-0.6, shape.clear, topY] : [-0.6, 0.15, 1, shape.clear * 0.5, shape.clear, lerp(shape.clear, topY, 0.5), topY];
    const R = shape.trunk;
    const rad = (y: number) => R * (lerp(1, 0.35, clamp(y / topY)) + (shape.buttress ? 0 : 0.7 * Math.exp(-Math.max(0, y + 0.4) / 0.5)));
    b.tube(ys.map(at), ys.map(rad), lod ? 5 : 8, shape.cell, bark(0.5, topY, 4), { lobes: 4, lobe: (i) => 0.08 * Math.exp(-Math.max(0, ys[i]) / 2), metres: 2.4, wraps: R > 0.7 ? 2 : 1 });
    if (shape.buttress) buttress(b, rng, lod ? 4 : 6, R, shape.buttress, shape.buttress * 0.9, shape.cell);
    puffs.forEach((f, i) => {
      if (lod && i % 3) return;
      const y = clamp(f.c[1] - f.r * 1.1 - Math.hypot(f.c[0], f.c[2]) * 0.35, shape.clear * 0.92, topY - 0.4);
      limb(b, at(y), add(f.c, [0, -f.r * 0.25, 0]), rad(y) * 0.5, 0.05, lod ? 3 : 5, shape.cell, (p) => ({ ao: 0.45 + 0.5 * skyAt(p, puffs), sway: 0.45 }), 0.06);
    });
    const cards = new Rng(seed + 1);
    crown(b, cards, puffs, lod
      ? { cells: shape.leaves, size: shape.size * 1.7, n: 5, bulge: 0, core: shape.core * 1.4, coreSeg: 4, coreRings: 2, sway: 0.5, dye: 1 }
      : { cells: shape.leaves, size: shape.size, n: 25, core: shape.core, coreSeg: 6, sway: 0.5, dye: 1, floor: -0.85 });
    if (!lod && shape.vines) hangVines(b, cards, puffs, shape.vines, 0.45);
    return b;
  };
}

/** Embaúba: pale candelabra with silvery umbrella leaves, the pioneer of every Amazon roadside. */
export const embauba: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const H = rng.range(8.5, 11);
  const puffs: Puff[] = [{ c: [rng.range(-0.3, 0.3), H + 0.6, rng.range(-0.3, 0.3)], r: 1.5, q: 0.5 }];
  const arms = 5;
  const turn = rng.range(0, TAU);
  for (let i = 0; i < arms; i++) {
    const a = turn + (i / arms) * TAU + rng.range(-0.25, 0.25);
    const k = rng.range(1.7, 2.7);
    puffs.push({ c: [Math.cos(a) * k, H - rng.range(0.3, 2.6), Math.sin(a) * k], r: rng.range(1, 1.35), q: 0.5 });
  }
  const pts: V3[] = [[0, -0.5, 0], [0, 0.2, 0], [0.1, H * 0.5, 0.05], [0, H, 0]];
  b.tube(pts, [0.24, 0.17, 0.13, 0.07], lod ? 5 : 7, 'barkPale', bark(0.55, H, 3), { metres: 1.4 });
  puffs.slice(1).forEach((f, i) => {
    if (lod && i % 2) return;
    limb(b, [0.05, f.c[1] - 1.9, 0], f.c, 0.075, 0.035, lod ? 3 : 5, 'barkPale', () => ({ ao: 0.8, sway: 0.5 }), 0.3);
  });
  const cards = new Rng(seed + 1);
  for (const f of puffs) {
    const n = lod ? 4 : 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + cards.range(-0.2, 0.2);
      const droop = cards.range(-0.1, 0.45);
      const L = (lod ? 1.7 : 1.15) * f.r;
      const d: V3 = [Math.cos(a), 0, Math.sin(a)];
      const p = add(add(f.c, d, f.r * 0.62), [0, 0.12 - droop * 0.5, 0]);
      b.card(p, add(scale(d, 0.35 + droop), [0, 1, 0]), cards.range(-0.4, 0.4), L, L, 'philo', (v) => ({
        n: [d[0] * 0.4, 0.9, d[2] * 0.4],
        s: { ao: 0.45 + 0.55 * skyAt(v, puffs, 0.35), glow: 1, sway: 0.55, dye: 0.5, tint: [1.12, 1.22, 1.05] },
      }), 0.12);
    }
  }
  return b;
};

export const canopyTrees: TreeBuilder[] = [
  canopyTree({ trunk: 0.42, clear: 8, cell: 'bark', leaves: ['broadA', 'broadA', 'broadB'], tiers: [[16.4, 0.3, 2.7, 1], [14, 3, 2.5, 5], [11.4, 3.7, 2, 4]], squash: 0.8, size: 2.15, vines: 4, core: 0.46 }),
  canopyTree({ trunk: 0.5, clear: 8.5, cell: 'barkPale', leaves: ['broadB', 'mangoB'], tiers: [[14.6, 1.6, 2.4, 3], [13, 4.4, 2.3, 7]], squash: 0.62, size: 2.15, vines: 3, core: 0.46 }),
  canopyTree({ trunk: 0.36, clear: 6, cell: 'bark', leaves: ['mangoA', 'broadA'], tiers: [[18.4, 0.3, 2, 1], [15.6, 1.9, 2.1, 4], [12, 2.7, 2.1, 5], [8.8, 2.9, 1.6, 3]], squash: 0.9, size: 2, vines: 5, core: 0.46 }),
];

export const samaumas: TreeBuilder[] = [
  canopyTree({ trunk: 1.25, clear: 20, cell: 'barkPale', leaves: ['broadB', 'broadA'], tiers: [[32, 2.6, 4.2, 3], [29.5, 8.6, 3.9, 7], [25.5, 6, 3.1, 4]], squash: 0.56, size: 3.3, vines: 5, core: 0.46, buttress: 5.4 }),
  canopyTree({ trunk: 1.05, clear: 17, cell: 'barkPale', leaves: ['broadA', 'mangoB'], tiers: [[28.5, 1.8, 4.2, 2], [26, 7, 3.8, 6], [21, 5.4, 3, 4]], squash: 0.62, size: 3.2, vines: 7, core: 0.46, buttress: 4.6 }),
];

/** Dense small trees that close the forest wall down to the ground. */
function bushTree(leaves: CellName[], h: number, w: number): TreeBuilder {
  return (seed, lod) => {
    const rng = new Rng(seed);
    const b = new PlantBuilder();
    const puffs: Puff[] = [{ c: [0, h * 0.72, 0], r: w * 0.62, q: 0.95 }];
    const turn = rng.range(0, TAU);
    for (let i = 0; i < 5; i++) {
      const a = turn + ((i + rng.range(-0.3, 0.3)) / 5) * TAU;
      const k = w * rng.range(0.42, 0.66);
      puffs.push({ c: [Math.cos(a) * k, h * rng.range(0.24, 0.52), Math.sin(a) * k], r: w * rng.range(0.44, 0.58), q: 0.95 });
    }
    if (!lod) for (let i = 0; i < 3; i++) limb(b, [rng.range(-0.2, 0.2), -0.3, rng.range(-0.2, 0.2)], puffs[i].c, 0.07, 0.03, 4, 'bark', bark(0.1, h), 0.1, 2);
    crown(b, new Rng(seed + 1), puffs, lod
      ? { cells: leaves, size: w * 0.92, n: 5, bulge: 0, core: 0.72, coreSeg: 4, sway: 0.16, dye: 1, floor: -0.3 }
      : { cells: leaves, size: w * 0.62, n: 13, core: 0.64, coreSeg: 5, sway: 0.16, dye: 1, floor: -0.55 });
    return b;
  };
}

export const bushTrees: TreeBuilder[] = [bushTree(['broadA', 'broadB'], 4.6, 2.5), bushTree(['bush', 'bush', 'broadA'], 3.4, 2.3), bushTree(['mangoB', 'broadB'], 5.6, 2.3)];

/** Flooded-forest tree standing on arching prop roots. */
export const igapoTree: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const deck = rng.range(1.7, 2.3);
  const top = rng.range(6.6, 7.8);
  const roots = lod ? 5 : 9;
  const turn = rng.range(0, TAU);
  for (let i = 0; i < roots; i++) {
    const a = turn + (i / roots) * TAU + rng.range(-0.2, 0.2);
    const L = rng.range(1.2, 2.3);
    const pts: V3[] = [];
    const n = lod ? 3 : 5;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const d = L * Math.pow(t, 0.75);
      pts.push([Math.cos(a) * d, lerp(deck, -2.2, Math.pow(t, 2.1)), Math.sin(a) * d]);
    }
    b.tube(pts, pts.map((_, k) => lerp(0.13, 0.05, k / n)), lod ? 3 : 5, 'bark', (p) => ({ ao: 0.62, tint: mix3([0.55, 0.5, 0.42], [1, 1, 1], clamp(p[1] / 1.1)) }), { metres: 1.2 });
  }
  const puffs: Puff[] = [{ c: [0, top, 0], r: 1.9, q: 0.7 }];
  for (let i = 0; i < 6; i++) {
    const a = turn + ((i + rng.range(-0.25, 0.25)) / 6) * TAU;
    const k = rng.range(1.9, 2.9);
    puffs.push({ c: [Math.cos(a) * k, top - rng.range(0.6, 2.2), Math.sin(a) * k], r: rng.range(1.2, 1.65), q: 0.72 });
  }
  b.tube([[0, deck - 0.4, 0], [0.1, deck + 1.2, 0], [0, top - 0.6, 0]], [0.2, 0.17, 0.07], lod ? 5 : 7, 'bark', bark(0.2, top, 3));
  puffs.slice(1).forEach((f, i) => {
    if (!lod || i % 2) limb(b, [0.05, f.c[1] - 1.1, 0], f.c, 0.08, 0.03, lod ? 3 : 5, 'bark', (p) => ({ ao: 0.45 + 0.5 * skyAt(p, puffs), sway: 0.2 }), 0.1);
  });
  crown(b, new Rng(seed + 1), puffs, lod
    ? { cells: ['broadB', 'mangoB'], size: 2.5, n: 6, bulge: 0, core: 0.66, coreSeg: 4, sway: 0.24, dye: 1 }
    : { cells: ['broadB', 'mangoB', 'broadA'], size: 1.55, n: 17, core: 0.6, coreSeg: 5, sway: 0.24, dye: 1 });
  return b;
};
