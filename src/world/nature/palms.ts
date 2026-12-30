/** Palms: imperial, coconut and açaí. */
import { TAU, clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { PlantBuilder, add, mix3, paint, scale, type V3 } from './plantBuilder';
import { wood, type Lod, type TreeBuilder } from './trees';

const GOLDEN = 2.39996;
const COLUMN = paint(0xbdb3a0), HUSK = paint(0xa98d6a), STEM = paint(0xc4b99e), SHAFT = paint(0x86bd3e), DRY = paint(0xb9893f);

interface FanStyle {
  n: number;
  len: [number, number];
  half: number;
  /** Pitch of the youngest and oldest frond, radians above the horizon. */
  pitch: [number, number];
  droop: [number, number];
  fold: [number, number];
  sway: number;
  young: V3;
  old: V3;
  /** Fronds that hang dead and brown. */
  dead?: number;
}

/** Same fronds at every distance; the silhouette only gets by with fewer, wider leaflets. */
function fan(b: PlantBuilder, rng: Rng, top: V3, o: FanStyle, lod: Lod) {
  const turn = rng.range(0, TAU);
  for (let i = 0; i < o.n; i++) {
    const age = i / (o.n - 1);
    const dead = i >= o.n - (o.dead ?? 0);
    const live = scale(mix3(o.young, o.old, age), rng.range(0.9, 1.1)), tint = dead ? DRY : live;
    const pitch = lerp(o.pitch[0], o.pitch[1], Math.pow(age, 0.9)) + rng.range(-0.08, 0.08);
    b.leaf({
      base: add(top, [0, -age * 0.16, 0]), az: turn + i * GOLDEN + rng.range(-0.14, 0.14), pitch: dead ? -1.1 : pitch,
      droop: (dead ? 0.5 : lerp(o.droop[0], o.droop[1], age)) * rng.range(0.88, 1.12), len: rng.range(o.len[0], o.len[1]) * lerp(0.86, 1, Math.min(1, age * 3)),
      half: o.half, segs: lod < 2 ? 7 : 4, fold: o.fold, curl: rng.range(-0.22, 0.22), comb: true,
      surf: (t) => ({ glow: 1, sway: o.sway, flutter: Math.min(1, 0.1 + 0.8 * t * t), tint, dye: dead ? 0 : 0.5 }),
    });
  }
}

/** Imperial palm: straight grey column, polished green crownshaft. */
export const imperialPalm: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const h = rng.range(7.6, 9.4);
  const lean = rng.range(-0.18, 0.18);
  const at = (y: number): V3 => [lean * (y / h) ** 2, y, 0];
  const ys = lod ? [-0.3, 0.3, h * 0.42, h] : [-0.3, 0.1, 0.5, h * 0.22, h * 0.45, h * 0.72, h];
  const rad = (y: number) => 0.235 + 0.12 * Math.exp(-Math.max(0, y) / 0.35) + 0.05 * Math.exp(-(((y / h - 0.42) / 0.2) ** 2)) - 0.075 * clamp(y / h - 0.55) * 2;
  b.tube(ys.map(at), ys.map(rad), [10, 6, 4][lod], wood(COLUMN, 0.42, h, lod));
  const top = at(h);
  b.tube([add(top, [0, -0.05, 0]), add(top, [0, 0.25, 0]), add(top, [0, 1.15, 0])], [0.2, 0.19, 0.09], [8, 6, 4][lod], () => ({ sway: 0.42, tint: SHAFT }));
  fan(b, new Rng(seed + 1), add(top, [0, 1.1, 0]), {
    n: 14, len: [2.9, 3.4], half: 0.72, pitch: [1.42, -0.12], droop: [0.9, 1.75], fold: [0.45, -0.42], sway: 0.46, young: paint(0x6bb038), old: paint(0x33802f),
  }, lod);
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
  const ys = lod ? [-0.3, 0.3, h * 0.5, h] : [-0.3, 0.12, 0.5, h * 0.25, h * 0.5, h * 0.75, h];
  b.tube(ys.map(at), ys.map((y) => 0.125 + 0.15 * Math.exp(-Math.max(0, y) / 0.4) + 0.03 * (1 - y / h)), [9, 6, 4][lod], wood(HUSK, 0.5, h, lod));
  const top = at(h);
  const cards = new Rng(seed + 1);
  fan(b, cards, add(top, [0, 0.12, 0]), {
    n: 15, len: [2.9, 3.6], half: 0.74, pitch: [1.35, -0.62], droop: [0.85, 1.35], fold: [0.3, -0.62], sway: 0.52, young: paint(0x7ab63a), old: paint(0x3d8a30), dead: 2,
  }, lod);
  if (lod < 2) {
    for (let i = 0; i < 8; i++) {
      const a = cards.range(0, TAU);
      const tint = paint(cards.chance(0.6) ? 0x93b83b : 0xd08a34);
      b.blob(add(top, [Math.cos(a) * 0.25, -0.14 - cards.range(0, 0.2), Math.sin(a) * 0.25]), [0.15, 0.18, 0.15], lod ? 4 : 7, lod ? 2 : 4, (_p, n) => ({ n, s: { sway: 0.5, tint } }));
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
    b.tube(ts.map(at), ts.map((t) => lerp(0.085, 0.05, t) + (t < 0.05 ? 0.05 : 0)), [6, 4, 3][lod], wood(STEM, 0.62, h, lod));
    const top = at(1), head = add(top, [d[0] * 0.04, 0.46, d[2] * 0.04]);
    b.tube([top, head], [0.07, 0.04], [5, 4, 3][lod], () => ({ sway: 0.62, tint: SHAFT }));
    fan(b, cards, head, { n: 7, len: [1.75, 2.3], half: 0.5, pitch: [1.3, 0.1], droop: [1, 1.9], fold: [0.05, -0.95], sway: 0.66, young: paint(0x55a03a), old: paint(0x2c7434) }, lod);
    // Berry brooms: purple strands under the crownshaft.
    const w = cards.range(0, TAU);
    if (lod < 2 && i < 3) b.blob(add(top, [Math.cos(w) * 0.17, -0.2, Math.sin(w) * 0.17]), [0.15, 0.32, 0.15], 5, 3, (_p, n) => ({ n, s: { sway: 0.6, tint: paint(0x53226b), flutter: 0.2 } }));
  }
  return b;
};
