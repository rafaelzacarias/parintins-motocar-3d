/** Distant silhouettes, normalised to radius 1 and height 1 (scaled per species), plus whole patches of canopy. */
import { TAU, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { cellUV, type CellName } from './leafAtlas';
import { PlantBuilder, norm, type Surf, type V3 } from './plantBuilder';

/** Opaque leafy dome with ragged cards around its edge. */
function dome(b: PlantBuilder, rng: Rng, c: V3, r: V3, o: { seg: number; rings: number; cards: number; size: [number, number]; cell: CellName; bottom: number; dye?: number; low?: number; tint?: V3; mass?: CellName }) {
  const low = o.low ?? 0.4;
  const at = (p: V3) => {
    const n = norm([(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1] + 0.25, (p[2] - c[2]) / r[2]]);
    const h = Math.max(0, Math.min(1, (p[1] - (c[1] - r[1] * 0.45)) / (r[1] * 1.45)));
    const s: Surf = { ao: lerp(low, 1, h), glow: 0.7, sway: 0, tint: o.tint ?? [1.08, 1.08, 1.02], dye: o.dye ?? 1 };
    return { n, s };
  };
  b.blob(c, r, o.seg, o.rings, o.mass ?? 'mass', (p) => at(p), { rng, rough: 0.12, bottom: o.bottom });
  const turn = rng.range(0, TAU);
  for (let i = 0; i < o.cards; i++) {
    const y = lerp(0.92, -0.12, (i + 0.5) / o.cards);
    const a = turn + i * 2.39996;
    const s = Math.sqrt(1 - y * y);
    const d: V3 = [Math.cos(a) * s, y, Math.sin(a) * s];
    b.card([c[0] + d[0] * r[0] * 0.98, c[1] + d[1] * r[1] * 0.98, c[2] + d[2] * r[2] * 0.98], [d[0], d[1] + 0.35, d[2]], rng.range(-0.5, 0.5), o.size[0], o.size[1], o.cell, at, 0);
  }
}

const post = (b: PlantBuilder, h: number, r: number, cell: CellName) =>
  b.tube([[0, -0.04, 0], [0, h, 0]], [r, r * 0.6], 3, cell, () => ({ ao: 0.34, tint: [0.72, 0.7, 0.66] }), { metres: 1 });

const make = (seed: number, fn: (b: PlantBuilder, rng: Rng) => void) => {
  const b = new PlantBuilder();
  fn(b, new Rng(seed));
  return b.build();
};

export const farGeometries = {
  round: () => make(3, (b, rng) => {
    post(b, 0.5, 0.06, 'bark');
    dome(b, rng, [0, 0.62, 0], [0.98, 0.38, 0.98], { seg: 6, rings: 3, cards: 7, size: [1.02, 0.32], cell: 'broadA', bottom: 0.7 });
  }),
  bush: () => make(5, (b, rng) => {
    dome(b, rng, [0, 0.34, 0], [0.98, 0.66, 0.98], { seg: 6, rings: 2, cards: 5, size: [1, 0.55], cell: 'broadB', bottom: 0.66, low: 0.32 });
  }),
  bloom: () => make(7, (b, rng) => {
    post(b, 0.6, 0.07, 'barkPale');
    dome(b, rng, [0, 0.7, 0], [0.8, 0.27, 0.8], { seg: 6, rings: 2, cards: 0, size: [1, 1], cell: 'fine', bottom: 0.62, dye: 0 });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.39996, s = Math.sqrt((i + 0.4) / 11) * 0.82;
      b.card([Math.cos(a) * s, 0.98 - s * s * 0.3, Math.sin(a) * s], [Math.cos(a) * s, 1.1, Math.sin(a) * s], rng.range(-0.5, 0.5), 0.72, 0.72, 'flowers', () => ({ n: norm([Math.cos(a) * s * 0.7, 1, Math.sin(a) * s * 0.7]), s: { ao: 0.92, glow: 0.4, dye: 1 } }), 0);
    }
  }),
  emergent: () => make(11, (b, rng) => {
    post(b, 0.72, 0.09, 'barkPale');
    const n = 5;
    dome(b, rng, [0, 0.87, 0], [0.42, 0.12, 0.42], { seg: 6, rings: 2, cards: 3, size: [0.42, 0.13], cell: 'broadA', bottom: 0.66 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rng.range(-0.2, 0.2);
      dome(b, rng, [Math.cos(a) * 0.6, 0.79 + rng.range(-0.05, 0.03), Math.sin(a) * 0.6], [0.37, 0.095, 0.37], { seg: 6, rings: 2, cards: 3, size: [0.4, 0.12], cell: 'broadB', bottom: 0.66 });
    }
  }),
  palm: () => make(13, (b, rng) => {
    post(b, 0.8, 0.055, 'barkPalm');
    for (let i = 0; i < 9; i++) {
      const age = i / 8;
      b.frond({
        base: [0, 0.8, 0], az: i * 2.39996, pitch: lerp(1.2, -0.05, age), droop: lerp(0.8, 1.5, age), len: rng.range(0.98, 1.12) * lerp(0.6, 1, age), half: 0.24, segs: 2, cell: 'palm', fold: [0.35, -0.4],
        surf: (t) => ({ ao: lerp(0.5, 0.95, t), glow: 0.8, flutter: t * 0.3, dye: 0.5 }),
      });
    }
  }),
};

export type FarKind = keyof typeof farGeometries;

export const PATCH = 26;

/** Half a dozen crowns merged into one 26 m tile; stands in for the forest beyond the tree LODs. */
export const canopyPatch = (seed: number) => make(seed, (b, rng) => {
  const spots: [number, number][] = [[0, 0]];
  for (let i = 0; i < 5; i++) spots.push([Math.cos((i / 5) * TAU + 0.3) * 8.6, Math.sin((i / 5) * TAU + 0.3) * 8.6]);
  for (const [x, z] of spots) {
    const r = rng.range(5.4, 7.2), h = rng.range(3.8, 5.4);
    const y = rng.range(8.5, 13);
    const k = rng.range(0.82, 1.24), w = rng.range(-0.12, 0.14);
    dome(b, rng, [x + rng.range(-1.6, 1.6), y, z + rng.range(-1.6, 1.6)], [r, h, r], {
      seg: 5, rings: 2, cards: 2, size: [6.6, 5], cell: rng.chance(0.5) ? 'broadA' : 'broadB', bottom: 0.72, low: 0.3, tint: [1.08 * k * (1 + w), 1.08 * k, 1.02 * k * (1 - w)],
    });
  }
  // Dark skirt: hides the gap between the crowns and the ground when a patch is seen edge-on.
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
    const q = [a0, a1].map((a) => {
      const c = Math.cos(a), s = Math.sin(a);
      const surf = (ao: number): Surf => ({ ao, tint: [0.62, 0.68, 0.55], dye: 0.4 });
      return [b.vert([c * 12.5, -2, s * 12.5], [c, 0.2, s], cellUV('mass', 0.1 + (0.8 * a) / TAU, 0.05), surf(0.3)), b.vert([c * 11.5, 9.5, s * 11.5], [c, 0.4, s], cellUV('mass', 0.1 + (0.8 * a) / TAU, 0.9), surf(0.5))];
    });
    b.tri(q[0][0], q[1][0], q[0][1]);
    b.tri(q[0][1], q[1][0], q[1][1]);
  }
});
