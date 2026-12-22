/** Palms: imperial, coconut and açaí. */
import { TAU, clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { PlantBuilder, add, type Surf, type V3 } from './plantBuilder';
import type { TreeBuilder } from './trees';

const GOLDEN = 2.39996;

interface FanStyle {
  n: number;
  len: [number, number];
  half: number;
  /** Pitch of the youngest and oldest frond, radians above the horizon. */
  pitch: [number, number];
  droop: [number, number];
  segs: number;
  cell: 'palm' | 'acai';
  fold: [number, number];
  sway: number;
  /** Fraction of fronds that hang dead and brown. */
  dead?: number;
}

function fan(b: PlantBuilder, rng: Rng, top: V3, o: FanStyle) {
  const turn = rng.range(0, TAU);
  for (let i = 0; i < o.n; i++) {
    const age = i / (o.n - 1);
    const dead = age > 1 - (o.dead ?? 0);
    const tone = rng.range(0.84, 1.14) * lerp(1.12, 0.9, age);
    const tint: V3 = dead ? [1.75, 1.1, 0.62] : [tone * lerp(1.12, 0.98, age), tone, tone * 0.9];
    const pitch = lerp(o.pitch[0], o.pitch[1], Math.pow(age, 0.9)) + rng.range(-0.08, 0.08);
    const surf = (t: number): Surf => ({
      ao: lerp(0.42, 1, clamp(t * 2.4)) * lerp(1, 0.74, age), glow: dead ? 0.35 : 1, sway: o.sway,
      flutter: Math.min(1, 0.15 + 1.6 * t * t), tint, dye: dead ? 0 : 0.5,
    });
    b.frond({
      base: add(top, [0, -age * 0.16, 0]), az: turn + i * GOLDEN + rng.range(-0.14, 0.14), pitch: dead ? -1.1 : pitch,
      droop: dead ? 0.5 : lerp(o.droop[0], o.droop[1], age) * rng.range(0.88, 1.12), len: rng.range(o.len[0], o.len[1]) * lerp(0.86, 1, Math.min(1, age * 3)),
      half: o.half, segs: o.segs, cell: o.cell, fold: o.fold, surf, curl: rng.range(-0.22, 0.22),
    });
  }
}

const ringed = (h: number, sway: number) => (p: V3): Surf => {
  const k = clamp(p[1] / h);
  return { ao: lerp(0.62, 0.92, Math.min(1, k * 2)) * (k > 0.93 ? 0.8 : 1), sway: sway * k * k };
};

const SHAFT: V3 = [0.62, 1.02, 0.4];

/** Imperial palm: straight grey column, polished green crownshaft. */
export const imperialPalm: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const h = rng.range(7.6, 9.4);
  const lean = rng.range(-0.18, 0.18);
  const at = (y: number): V3 => [lean * (y / h) ** 2, y, 0];
  const ys = lod ? [-0.3, h * 0.4, h] : [-0.3, 0.1, 0.5, h * 0.22, h * 0.45, h * 0.72, h];
  const rad = (y: number) => 0.235 + 0.12 * Math.exp(-Math.max(0, y) / 0.35) + 0.05 * Math.exp(-(((y / h - 0.42) / 0.2) ** 2)) - 0.075 * clamp(y / h - 0.55) * 2;
  b.tube(ys.map(at), ys.map(rad), lod ? 6 : 10, 'barkPalm', ringed(h, 0.42), { metres: 2.1 });
  const top = at(h);
  b.tube([add(top, [0, -0.05, 0]), add(top, [0, 0.25, 0]), add(top, [0, 1.15, 0])], [0.2, 0.19, 0.09], lod ? 5 : 8, 'barkPale', () => ({ ao: 0.8, sway: 0.42, tint: SHAFT }), { metres: 9 });
  fan(b, new Rng(seed + 1), add(top, [0, 1.1, 0]), {
    n: lod ? 11 : 17, len: [2.9, 3.4], half: lod ? 0.72 : 0.6, pitch: [1.42, -0.12], droop: [0.9, 1.75], segs: lod ? 3 : 7, cell: 'palm', fold: [0.45, -0.42], sway: 0.46,
  });
  return b;
};

/** Coconut palm: leaning, curved trunk with a loose crown and a bunch of nuts. */
export const coconutPalm: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const h = rng.range(5.6, 7.4);
  const lean = rng.range(0.7, 1.7);
  const at = (y: number): V3 => {
    const t = clamp(y / h);
    return [Math.sin(t * 2.4) * 0.22, y, lean * (t * 1.25 - t * t * 0.35)];
  };
  const ys = lod ? [-0.3, h * 0.45, h] : [-0.3, 0.12, 0.5, h * 0.25, h * 0.5, h * 0.75, h];
  b.tube(ys.map(at), ys.map((y) => 0.125 + 0.15 * Math.exp(-Math.max(0, y) / 0.4) + 0.03 * (1 - y / h)), lod ? 5 : 9, 'barkPalm', ringed(h, 0.5), { metres: 1.5 });
  const top = at(h);
  const cards = new Rng(seed + 1);
  fan(b, cards, add(top, [0, 0.12, 0]), {
    n: lod ? 12 : 19, len: [2.9, 3.6], half: lod ? 0.74 : 0.62, pitch: [1.35, -0.62], droop: [0.85, 1.35], segs: lod ? 3 : 7, cell: 'palm', fold: [0.3, -0.62], sway: 0.52, dead: lod ? 0 : 0.1,
  });
  if (!lod) {
    for (let i = 0; i < 8; i++) {
      const a = cards.range(0, TAU);
      const tint: V3 = cards.chance(0.6) ? [0.36, 0.5, 0.1] : [0.72, 0.42, 0.1];
      b.blob(add(top, [Math.cos(a) * 0.23, -0.14 - cards.range(0, 0.2), Math.sin(a) * 0.23]), [0.125, 0.15, 0.125], 6, 3, 'limewash', (_p, n) => ({ n, s: { ao: 0.72, sway: 0.5, tint } }));
    }
  }
  return b;
};

/** Açaí: a clump of slender stems, each with a small crown of combed, hanging leaflets. */
export const acaiPalm: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const stems = rng.int(5, 6);
  const turn = rng.range(0, TAU);
  const cards = new Rng(seed + 1);
  for (let i = 0; i < stems; i++) {
    const a = turn + (i / stems) * TAU + rng.range(-0.3, 0.3);
    const h = lerp(8.6, 3.6, Math.pow(i / (stems - 1), 1.3)) * rng.range(0.92, 1.1);
    const out = rng.range(0.7, 1.7);
    const d: V3 = [Math.cos(a), 0, Math.sin(a)];
    const at = (t: number): V3 => {
      const k = 0.16 + out * Math.pow(t, 1.5);
      return [d[0] * k, -0.3 + (h + 0.3) * t, d[2] * k];
    };
    const ts = lod ? [0, 0.5, 1] : [0, 0.12, 0.4, 0.7, 1];
    b.tube(ts.map(at), ts.map((t) => lerp(0.085, 0.05, t) + (t < 0.05 ? 0.05 : 0)), lod ? 3 : 6, 'barkPale', (p) => ({ ...ringed(h, 0.62)(p), tint: [0.86, 0.84, 0.74] }), { metres: 1.3 });
    const top = at(1);
    b.tube([top, add(top, [d[0] * 0.04, 0.5, d[2] * 0.04])], [0.062, 0.035], lod ? 3 : 5, 'barkPale', () => ({ ao: 0.8, sway: 0.62, tint: [0.72, 0.86, 0.32] }));
    fan(b, cards, add(top, [d[0] * 0.04, 0.46, d[2] * 0.04]), {
      n: lod ? 6 : 9, len: [1.75, 2.3], half: lod ? 0.5 : 0.42, pitch: [1.3, 0.1], droop: [1, 1.9], segs: lod ? 2 : 5, cell: 'acai', fold: [0.05, -0.95], sway: 0.66,
    });
    if (!lod && i < 3) {
      // Berry brooms: purple strands under the crownshaft.
      const w = cards.range(0, TAU);
      b.blob(add(top, [Math.cos(w) * 0.17, -0.2, Math.sin(w) * 0.17]), [0.13, 0.3, 0.13], 5, 3, 'mass', (_p, n) => ({ n, s: { ao: 0.8, sway: 0.6, tint: [0.62, 0.14, 0.72], flutter: 0.2 } }), { rng: cards, rough: 0.2 });
    }
  }
  return b;
};
