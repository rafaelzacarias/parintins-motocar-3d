/**
 * Tree species. Every builder produces the full plant (lod 0), a reduced one (lod 1) and its silhouette (lod 2) from the same
 * skeleton. Random numbers are drawn in the same order for all three, or the tree would change its shape from one to the next.
 */
import { TAU, clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { FOREST, PlantBuilder, add, crown, inPuff, paint, scale, type Lod, type Puff, type Round, type Surf, type V3 } from './plantBuilder';

export type { Lod };
export type TreeBuilder = (seed: number, lod: Lod) => PlantBuilder;

const BARK = paint(0x7a4f33), PALE = paint(0xb7a78e), GREY = paint(0x8f7a62);

/** Wood of a trunk that ends at height `top`. A crown shades its trunk, but not beyond the reach of the shadow map. */
export const wood = (tint: V3, sway: number, top: number, lod: Lod): ((p: V3) => Surf) => {
  const t = scale(tint, lod < 2 ? 1 : 0.55);
  return (p) => ({ sway: sway * clamp(p[1] / top) ** 2, tint: t });
};

/** Curved limb from a fork to the heart of a puff. */
function limb(b: PlantBuilder, a: V3, c: V3, r0: number, r1: number, sides: number, surf: (p: V3) => Surf, sag = 0.18, segs = 3) {
  const pts: V3[] = [];
  const radii: number[] = [];
  const reach = Math.hypot(c[0] - a[0], c[2] - a[2]);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    // Limbs leave the trunk flat and turn up towards the light.
    pts.push([lerp(a[0], c[0], t), lerp(a[1], c[1], t) - Math.sin(Math.PI * t) * reach * sag, lerp(a[2], c[2], t)]);
    radii.push(lerp(r0, r1, t));
  }
  b.tube(pts, radii, sides, surf);
}

// ------------------------------------------------------------ mango: the shade tree of every street

const MANGO = {
  wash: paint(0xf2ede0), low: paint(0x2a7228), high: paint(0x4a972b),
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
  // The silhouette has no limbs: its trunk runs on into the crown.
  if (lod === 2) high.push(5);
  const lobe = (list: number[]) => (i: number) => 0.09 * Math.exp(-Math.max(0, list[i]) / 0.7);
  const bark = wood(BARK, 0.1, 5, lod);
  b.tube(low.map(at), low.map(rad), sides, wood(MANGO.wash, 0.1, 5, lod), { lobes: 5, lobe: lobe(low) });
  b.tube(high.map(at), high.map(rad).map((r, i) => (i > 2 ? r * 0.55 : r)), sides, bark, { lobes: 5, lobe: lobe(high) });
  if (lod < 2) puffs.slice(0, ring + 1).forEach((f, i) => limb(b, at(fork), add(f.c, [0, -f.r * 0.2, 0]), i ? 0.17 : 0.24, 0.05, lod ? 3 : 6, bark, i ? 0.16 : 0));

  const cards = new Rng(seed + 1);
  crown(b, cards, puffs, { low: MANGO.low, high: MANGO.high, sprigs: 6, leaf: 0.9, sway: 0.16 }, lod);
  if (lod < 2) {
    // Mangoes hang on stalks under the rim of the crown, where they show.
    for (let i = 0, tries = 0; i < 13 && tries < 200; tries++) {
      const f = cards.pick(puffs.slice(1));
      const a = cards.range(0, TAU);
      const p: V3 = [f.c[0] + Math.cos(a) * f.r * 0.86, f.c[1] - f.r * cards.range(0.5, 0.7), f.c[2] + Math.sin(a) * f.r * 0.86];
      if (puffs.some((g) => inPuff(p, g, 1.03))) continue;
      i++;
      const tint = cards.pick(MANGO.fruit);
      b.blob(p, [0.13, 0.19, 0.13], lod ? 4 : 7, lod ? 2 : 4, (_q, n) => ({ n, s: { sway: 0.16, flutter: 0.3, tint } }));
    }
  }
  return b;
};

// ------------------------------------------------------------ flowering street trees

/** Blossom takes its colour from the plant; this only sets how light it is. */
const DIM: V3 = [0.78, 0.78, 0.78], FULL: V3 = [1.08, 1.08, 1.08];

/** Flamboyant: flat green umbrella under a sheet of blossom. */
export const flamboyant: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const fork = rng.range(1.5, 1.9);
  const top = rng.range(3.7, 4.2);
  const puffs: Puff[] = [{ c: [0, top + 0.35, 0.3], r: 1.6, q: 0.5 }];
  const turn = rng.range(0, TAU);
  for (let i = 0; i < 6; i++) {
    const a = turn + ((i + rng.range(-0.2, 0.2)) / 6) * TAU;
    const k = rng.range(1.6, 2.1);
    puffs.push({ c: [Math.cos(a) * k, top - rng.range(0, 0.4), 0.3 + Math.sin(a) * k], r: rng.range(1.2, 1.45), q: 0.5 });
  }
  const pts: V3[] = [[0, -0.3, 0], [0.02, 0.1, 0], [0.07, fork * 0.55, 0.03], [rng.range(-0.1, 0.1), fork, 0.1]];
  const bark = wood(PALE, 0.14, top, lod);
  const heart: V3[] = lod < 2 ? [] : [puffs[0].c];
  b.tube([...pts, ...heart], [0.36, 0.23, 0.17, 0.17, 0.1], [8, 5, 4][lod], bark, { lobes: 4, lobe: (i) => (i < 2 ? 0.12 : 0.03) });
  if (lod < 2) puffs.forEach((f, i) => limb(b, pts[3], f.c, 0.1, 0.03, lod ? 3 : 5, bark, i ? 0.1 : 0));
  const cards = new Rng(seed + 1);
  crown(b, cards, puffs.map((f) => ({ ...f, q: 0.4 })), { low: paint(0x2f7a2c), high: paint(0x3f8f30), sprigs: 3, leaf: 0.7, sway: 0.2, dye: 0, round: FOREST, bare: true }, lod);
  crown(b, cards, puffs.map((f) => ({ c: add(f.c, [0, f.r * 0.22, 0]), r: f.r * 0.97, q: 0.42 })), { low: DIM, high: FULL, sprigs: 5, leaf: 0.5, sway: 0.2 }, lod);
  return b;
};

/** Ipê in full bloom: almost bare branches hidden by blossom. */
export const ipe: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const fork = rng.range(1.7, 2.1);
  const puffs: Puff[] = [{ c: [rng.range(-0.2, 0.2), rng.range(4.8, 5.3), 0.2], r: 1.4, q: 0.95 }];
  const turn = rng.range(0, TAU);
  for (let i = 0; i < 6; i++) {
    const a = turn + ((i + rng.range(-0.22, 0.22)) / 6) * TAU;
    const k = rng.range(1.15, 1.6);
    puffs.push({ c: [Math.cos(a) * k, rng.range(3.4, 4.4), 0.2 + Math.sin(a) * k], r: rng.range(0.98, 1.22), q: 0.85 });
  }
  const pts: V3[] = [[0, -0.3, 0], [0, 0.1, 0], [0.05, fork * 0.6, 0], [0, fork, 0.06], [0, fork + 1.2, 0.1]];
  const bark = wood(GREY, 0.16, 5, lod);
  b.tube(pts, [0.3, 0.19, 0.14, 0.13, 0.07], [8, 5, 4][lod], bark);
  if (lod < 2) puffs.forEach((f, i) => limb(b, i % 2 ? pts[3] : add(pts[3], [0, 0.55, 0]), f.c, 0.08, 0.02, lod ? 3 : 5, bark, 0.08));
  crown(b, new Rng(seed + 1), puffs, { low: DIM, high: FULL, sprigs: 6, leaf: 0.5, sway: 0.2 }, lod);
  return b;
};

// ------------------------------------------------------------ rainforest

interface CanopyShape {
  trunk: number;
  /** Trunk height to the first limb. */
  clear: number;
  bark: V3;
  low: V3;
  high: V3;
  /** Tiers of puffs: height, ring radius, puff radius, count. */
  tiers: [number, number, number, number][];
  squash: number;
  leaf: number;
  vines: number;
  buttress?: number;
  round?: Round;
}

/** Lianas: long, thin blades hanging from the clumps. */
function hangVines(b: PlantBuilder, rng: Rng, puffs: Puff[], n: number, tint: V3, sway: number) {
  for (let i = 0; i < n; i++) {
    const f = rng.pick(puffs);
    const a = rng.range(0, TAU);
    const w = rng.range(0.14, 0.26), h = rng.range(2.6, 4.8);
    const p: V3 = [f.c[0] + Math.cos(a) * f.r * 0.7, f.c[1] - f.r * 0.3, f.c[2] + Math.sin(a) * f.r * 0.7];
    const side: V3 = [-Math.sin(a) * w, 0, Math.cos(a) * w], mid = add(p, [0, -h * 0.35, 0]);
    b.blade([p, add(mid, side), add(p, [0, -h, 0]), add(mid, side, -1)], [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8], { glow: 0.8, sway, tint, dye: 0.6 });
  }
}

/** Plank buttresses of the big rainforest trees: curved fins fading into the trunk. */
function buttress(b: PlantBuilder, rng: Rng, n: number, r: number, h: number, reach: number, steps: number, surf: (p: V3) => Surf) {
  const turn = rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + rng.range(-0.18, 0.18)) / n) * TAU;
    const L = reach * rng.range(0.75, 1.15), H = h * rng.range(0.75, 1.15);
    const curl = rng.range(-0.25, 0.25);
    const sd: V3 = [-Math.sin(a), 0, Math.cos(a)];
    for (const side of [-1, 1]) {
      const n0: V3 = [sd[0] * side * 0.9 + Math.cos(a) * 0.2, 0.25, sd[2] * side * 0.9 + Math.sin(a) * 0.2];
      let prev: [number, number] | null = null;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, w = a + curl * t * t, d = r * 0.55 + (L - r * 0.4) * t, thick = lerp(0.2, 0.09, t) * r;
        const ridge: V3 = [Math.cos(w) * d, H * Math.pow(1 - t, 2.1) - 0.12, Math.sin(w) * d], foot: V3 = [ridge[0], -0.5, ridge[2]];
        const top = b.vert(add(ridge, sd, side * thick * 0.3), [n0[0] * 0.6, 0.75, n0[2] * 0.6], surf(ridge));
        const bot = b.vert(add(foot, sd, side * thick), n0, surf(foot));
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
        puffs.push({ c: [Math.cos(a) * k, h + rng.range(-0.7, 0.7), Math.sin(a) * k], r: r * rng.range(0.94, 1.2), q: shape.squash });
      }
    }
    const topY = shape.tiers[0][0];
    const drift: V3 = [rng.range(-0.6, 0.6), 0, rng.range(-0.6, 0.6)];
    const at = (y: number): V3 => {
      const t = clamp(y / topY);
      return [drift[0] * t * t + Math.sin(t * 5 + seed) * 0.12, y, drift[2] * t * t];
    };
    const ys = lod ? [-0.6, 0.6, shape.clear, topY - 1] : [-0.6, 0.15, 1, shape.clear * 0.5, shape.clear, topY - 1];
    const R = shape.trunk;
    const rad = (y: number) => R * (lerp(1, 0.35, clamp(y / topY)) + (shape.buttress ? 0 : 0.7 * Math.exp(-Math.max(0, y + 0.4) / 0.5)));
    const bark = wood(shape.bark, 0.5, topY, lod);
    b.tube(ys.map(at), ys.map(rad), [7, 5, 3][lod], bark);
    if (shape.buttress) buttress(b, rng, 5, R, shape.buttress, shape.buttress * 0.9, lod ? 3 : 6, bark);
    if (lod < 2) puffs.forEach((f, i) => {
      if (lod && i % 2) return;
      const y = clamp(f.c[1] - f.r * 1.1 - Math.hypot(f.c[0], f.c[2]) * 0.35, shape.clear * 0.92, topY - 1.4);
      limb(b, at(y), add(f.c, [0, -f.r * 0.25, 0]), rad(y) * 0.5, 0.05, lod ? 3 : 5, bark, 0.06, lod ? 1 : 2);
    });
    const cards = new Rng(seed + 1);
    crown(b, cards, puffs, { low: shape.low, high: shape.high, sprigs: 4, leaf: shape.leaf, sway: 0.5, round: shape.round ?? FOREST, bare: true }, lod);
    if (lod < 2) hangVines(b, cards, puffs, shape.vines, scale(shape.low, 0.8), 0.45);
    return b;
  };
}

/** Embaúba: pale candelabra with silvery umbrella leaves, the pioneer of every Amazon roadside. */
export const embauba: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const H = rng.range(8.5, 11);
  const heads: { c: V3; r: number }[] = [{ c: [rng.range(-0.3, 0.3), H + 0.6, rng.range(-0.3, 0.3)], r: 1.5 }];
  const arms = 5;
  const turn = rng.range(0, TAU);
  for (let i = 0; i < arms; i++) {
    const a = turn + (i / arms) * TAU + rng.range(-0.25, 0.25);
    const k = rng.range(1.7, 2.7);
    heads.push({ c: [Math.cos(a) * k, H - rng.range(0.3, 2.6), Math.sin(a) * k], r: rng.range(1, 1.35) });
  }
  const bark = wood(paint(0xc9c0aa), 0.55, H, lod);
  b.tube([[0, -0.5, 0], [0, 0.2, 0], [0.1, H * 0.5, 0.05], [0, H + 0.4, 0]], [0.24, 0.17, 0.13, 0.07], [7, 5, 3][lod], bark);
  heads.slice(1).forEach((f) => limb(b, [0.05, f.c[1] - 1.9, 0], f.c, 0.075, 0.035, lod ? 3 : 5, bark, 0.3, lod ? 2 : 3));
  const cards = new Rng(seed + 1);
  for (const f of heads) {
    for (let i = 0; i < 8; i++) {
      const tint = scale(paint(i % 2 ? 0x6faf4f : 0x84bd62), cards.range(0.9, 1.1));
      b.leaf({
        base: f.c, az: (i / 8) * TAU + cards.range(-0.15, 0.15), pitch: cards.range(0.2, 0.45), droop: cards.range(0.8, 1.2), len: f.r * 1.35, half: f.r * 0.3, segs: lod ? 2 : 4, fold: [0.25, -0.1],
        surf: (t) => ({ glow: 1, sway: 0.55, flutter: 0.4 * t, tint, dye: 0.5 }),
      });
    }
  }
  return b;
};

export const canopyTrees: TreeBuilder[] = [
  canopyTree({ trunk: 0.42, clear: 8, bark: BARK, low: paint(0x1f6a2c), high: paint(0x3f9438), tiers: [[16.4, 0.3, 2.7, 1], [14, 3, 2.5, 5], [11.4, 3.7, 2, 4]], squash: 0.8, leaf: 1.4, vines: 4 }),
  canopyTree({ trunk: 0.5, clear: 8.5, bark: PALE, low: paint(0x2c7230), high: paint(0x569c36), tiers: [[14.6, 1.6, 2.4, 3], [13, 4.4, 2.3, 7]], squash: 0.62, leaf: 1.4, vines: 3 }),
  canopyTree({ trunk: 0.36, clear: 6, bark: BARK, low: paint(0x1b5c30), high: paint(0x348a42), tiers: [[18.4, 0.3, 2, 1], [15.6, 1.9, 2.1, 4], [12, 2.7, 2.1, 5], [8.8, 2.9, 1.6, 3]], squash: 0.9, leaf: 1.3, vines: 5 }),
];

const GIANT: Round = [[10, 5], [7, 3], [6, 3]];
export const samaumas: TreeBuilder[] = [
  canopyTree({ trunk: 1.25, clear: 20, bark: PALE, low: paint(0x2a7031), high: paint(0x4d9a3a), tiers: [[32, 2.6, 4.2, 3], [29.5, 8.6, 3.9, 7], [25.5, 6, 3.1, 4]], squash: 0.56, leaf: 2.2, vines: 5, buttress: 5.4, round: GIANT }),
  canopyTree({ trunk: 1.05, clear: 17, bark: PALE, low: paint(0x22662e), high: paint(0x428f39), tiers: [[28.5, 1.8, 4.2, 2], [26, 7, 3.8, 6], [21, 5.4, 3, 4]], squash: 0.62, leaf: 2.2, vines: 7, buttress: 4.6, round: GIANT }),
];

/** Dense small trees that close the forest wall down to the ground. */
function bushTree(low: V3, high: V3, h: number, w: number): TreeBuilder {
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
    crown(b, new Rng(seed + 1), puffs, { low, high, sprigs: 4, leaf: 0.8, sway: 0.16, round: FOREST, bare: true }, lod);
    return b;
  };
}

export const bushTrees: TreeBuilder[] = [bushTree(paint(0x24692c), paint(0x43933a), 4.6, 2.5), bushTree(paint(0x317630), paint(0x5fa338), 3.4, 2.3)];

/** Flooded-forest tree standing on arching prop roots. */
export const igapoTree: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const deck = rng.range(1.7, 2.3);
  const top = rng.range(6.6, 7.8);
  const roots = 7;
  const turn = rng.range(0, TAU);
  const bark = wood(GREY, 0.2, top, lod);
  for (let i = 0; i < roots; i++) {
    const a = turn + (i / roots) * TAU + rng.range(-0.2, 0.2);
    const L = rng.range(1.2, 2.3);
    const n = lod ? 3 : 5;
    const pts = Array.from({ length: n + 1 }, (_, k): V3 => {
      const d = L * Math.pow(k / n, 0.75);
      return [Math.cos(a) * d, lerp(deck, -2.2, Math.pow(k / n, 2.1)), Math.sin(a) * d];
    });
    b.tube(pts, pts.map((_, k) => lerp(0.13, 0.05, k / n)), lod ? 3 : 5, bark);
  }
  const puffs: Puff[] = [{ c: [0, top, 0], r: 1.95, q: 0.7 }];
  for (let i = 0; i < 6; i++) {
    const a = turn + ((i + rng.range(-0.25, 0.25)) / 6) * TAU;
    const k = rng.range(1.9, 2.9);
    puffs.push({ c: [Math.cos(a) * k, top - rng.range(0.6, 2.2), Math.sin(a) * k], r: rng.range(1.25, 1.7), q: 0.72 });
  }
  b.tube([[0, deck - 0.4, 0], [0.1, deck + 1.2, 0], [0, top - 0.6, 0]], [0.2, 0.17, 0.07], [7, 5, 3][lod], bark);
  if (lod < 2) puffs.slice(1).forEach((f) => limb(b, [0.05, f.c[1] - 1.1, 0], f.c, 0.08, 0.03, lod ? 3 : 5, bark, 0.1, lod ? 2 : 3));
  crown(b, new Rng(seed + 1), puffs, { low: paint(0x2b7038), high: paint(0x4a9546), sprigs: 5, leaf: 0.9, sway: 0.24, round: FOREST, bare: true }, lod);
  return b;
};
