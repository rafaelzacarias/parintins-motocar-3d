/** Ground layer: bananas, heliconias, ferns, big-leaved shrubs, grasses and giant water lilies. */
import { TAU, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { FOREST, PlantBuilder, add, crown, norm, paint, scale, type Surf, type V3 } from './plantBuilder';
import type { TreeBuilder } from './trees';

const STALK = paint(0x86a84a), DRY = paint(0xb9893f);

const leafSurf = (tint: V3, sway = 0.12) => (t: number): Surf => ({ glow: 1, sway: sway * (0.3 + t * 0.7), flutter: 0.1 + 0.55 * t * t, tint, dye: 0.7 });
const tone = (rng: Rng, c: V3): V3 => scale(c, rng.range(0.86, 1.16));

const BANANA = paint(0x5fa935);

export const banana: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const stems = 3;
  const turn = rng.range(0, TAU);
  for (let i = 0; i < stems; i++) {
    const a = turn + (i / stems) * TAU;
    const h = lerp(2.5, 1.3, i / (stems - 1)) * rng.range(0.9, 1.12);
    const foot: V3 = [Math.cos(a) * 0.42, -0.15, Math.sin(a) * 0.42];
    const top: V3 = [foot[0] * 1.5, h, foot[2] * 1.5];
    b.tube([foot, add(scale(add(foot, top), 0.5), [0, 0.1, 0]), top], [0.17, 0.13, 0.075], lod ? 4 : 7, () => ({ sway: 0.05, tint: STALK }));
    const n = 7;
    for (let k = 0; k < n; k++) {
      const age = k / (n - 1), dry = k === n - 1;
      b.leaf({
        base: add(top, [0, -0.05, 0]), az: a + k * 2.39996 + rng.range(-0.2, 0.2), pitch: dry ? -0.7 : lerp(1.36, 0.42, age), droop: (dry ? 0.7 : lerp(0.7, 1.75, age)) * rng.range(0.85, 1.15),
        len: rng.range(1.9, 2.5) * (h / 2.5 + 0.25), half: 0.36, segs: lod ? 3 : 5, fold: [0.5, -0.12], power: 1.7,
        shape: (t) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.9))), 0.5), surf: leafSurf(tone(rng, dry ? DRY : BANANA), 0.1), curl: rng.range(-0.25, 0.25),
      });
    }
  }
  return b;
};

const HELICONIA = paint(0x3f9438), BRACT = paint(0xe8341f), BRACT_TIP = paint(0xffb62a);

export const heliconia: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rng.range(-0.2, 0.2);
    const r = 0.06 + 0.42 * Math.sqrt(i / n);
    b.leaf({
      base: [Math.cos(a) * r, -0.05, Math.sin(a) * r], az: a, pitch: rng.range(1.2, 1.48), droop: rng.range(0.45, 1.2), len: rng.range(1.35, 2.1), half: 0.25,
      segs: lod ? 2 : 4, fold: [0.45, -0.05], power: 2.2, surf: leafSurf(tone(rng, HELICONIA), 0.14), curl: rng.range(-0.2, 0.2),
    });
  }
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, TAU), y = rng.range(0.95, 1.35);
    const out: V3 = [Math.cos(a), 0, Math.sin(a)], side: V3 = [-out[2], 0, out[0]];
    // Lobster claws: pointed bracts, left and right of an upright stem.
    for (let k = 0; k < 4; k++) {
      const dir = scale(side, k % 2 ? 1 : -1), p = add(scale(out, 0.42), [0, y + k * 0.1, 0]);
      b.blade([p, add(p, dir, 0.1), add(add(p, dir, 0.24), [0, 0.13, 0]), add(add(p, dir, 0.06), [0, 0.12, 0])], norm(add(out, [0, 0.8, 0])), { glow: 0.5, sway: 0.12, tint: k === 3 ? BRACT_TIP : BRACT });
    }
  }
  return b;
};

const FERN = paint(0x4d9d3a);

export const fern: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const n = 10;
  for (let i = 0; i < n; i++) {
    const age = i / (n - 1);
    b.leaf({
      base: [0, 0, 0], az: i * 2.39996 + rng.range(-0.15, 0.15), pitch: lerp(1.25, 0.55, age), droop: lerp(1, 1.5, age), len: rng.range(0.9, 1.25), half: 0.34, segs: lod ? 3 : 6,
      fold: [0.12, -0.3], surf: leafSurf(tone(rng, FERN), 0.06), curl: rng.range(-0.2, 0.2), comb: true,
    });
  }
  return b;
};

const ANINGA = paint(0x3d9040);

/** Philodendron / aninga: arrow-shaped leaves held out on long stalks. */
export const bigLeaf: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const n = 11;
  for (let i = 0; i < n; i++) {
    const k = Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996 + rng.range(-0.25, 0.25);
    const d: V3 = [Math.cos(a), 0, Math.sin(a)];
    const h = lerp(1.35, 0.42, k * k) * rng.range(0.85, 1.15);
    const tip = add(scale(d, 0.16 + 0.6 * k), [0, h, 0]);
    const size = rng.range(0.66, 0.92), tint = tone(rng, ANINGA);
    const stalk: V3[] = [[d[0] * 0.05, -0.05, d[2] * 0.05], add(scale(tip, 0.45), [0, h * 0.22, 0]), tip];
    b.tube(lod ? [stalk[0], tip] : stalk, lod ? [0.02, 0.012] : [0.02, 0.016, 0.01], lod ? 2 : 3, () => ({ sway: 0.08, tint: STALK }));
    b.leaf({
      base: tip, az: Math.PI / 2 - a, pitch: 0.1, droop: rng.range(0.7, 1.1), len: size, half: size * 0.42, segs: lod ? 2 : 4, fold: [0.3, 0.1],
      // Heart-shaped: broad right behind the stalk, then a long taper.
      shape: (t) => Math.sin(Math.PI * Math.pow(t, 0.55)), surf: (t) => ({ glow: 1, sway: 0.1, flutter: 0.4 * t, tint, dye: 0.7 }),
    });
  }
  return b;
};

/** Low rounded shrub. */
export const shrub: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const turn = rng.range(0, TAU);
  const puffs = Array.from({ length: 4 }, (_, i) => {
    const a = turn + (i / 3) * TAU, k = i ? rng.range(0.34, 0.46) : 0;
    return { c: [Math.cos(a) * k, i ? rng.range(0.24, 0.36) : 0.5, Math.sin(a) * k] as V3, r: i ? rng.range(0.4, 0.5) : 0.52, q: 0.9 };
  });
  crown(b, new Rng(seed + 1), puffs, { low: paint(0x2f7830), high: paint(0x57a038), sprigs: 5, leaf: 0.42, sway: 0.08, round: FOREST }, lod ? 2 : 0);
  return b;
};

const PETALS = [paint(0xffd23c), paint(0xf4f1ff), paint(0xe85aa0), paint(0xb06ce0)];
const GRASS = [paint(0x5e9a2c), paint(0x7fb236)];

/** A handful of upright blades, one triangle each, some of them with a flower on top. */
function tuft(w: number, h: number, blades: number, flowers: number, colours: V3[]): TreeBuilder {
  return (seed) => {
    const rng = new Rng(seed);
    const b = new PlantBuilder();
    const turn = rng.range(0, TAU);
    for (let i = 0; i < blades; i++) {
      const a = turn + i * 2.39996, r = w * 0.5 * Math.sqrt((i + 0.4) / blades);
      const out: V3 = [Math.cos(a), 0, Math.sin(a)], spin = rng.range(0, TAU), H = h * rng.range(0.75, 1.2);
      const side: V3 = [Math.cos(spin) * 0.075, 0, Math.sin(spin) * 0.075];
      const foot = add(scale(out, r), [0, -0.04, 0]), tip = add(add(foot, out, H * rng.range(0.15, 0.5)), [0, H, 0]);
      const n = norm(add(scale(out, 0.35), [0, 1, 0])), tint = tone(rng, colours[i % colours.length]);
      const surf = (v: number): Surf => ({ glow: 0.9, flutter: v * 0.9, sway: v * 0.12, tint: scale(tint, v ? 1.12 : 0.8), dye: 0.8 });
      b.tri(b.vert(add(foot, side), n, surf(0)), b.vert(add(foot, side, -1), n, surf(0)), b.vert(tip, n, surf(1)));
      if (i >= flowers) continue;
      const s = 0.07, petal: Surf = { glow: 0.6, sway: 0.12, tint: rng.pick(PETALS) };
      b.blade([add(tip, [-s, 0, 0]), add(tip, [0, 0.03, s]), add(tip, [s, 0, 0]), add(tip, [0, 0.03, -s])], [0, 1, 0], petal);
      b.blade([add(tip, [0, -s, 0]), add(tip, [s, 0, 0]), add(tip, [0, s, 0]), add(tip, [-s, 0, 0])], [0, 1, 0], petal);
    }
    return b;
  };
}

export const grassTuft = tuft(1.25, 0.6, 8, 0, GRASS);
export const reedTuft = tuft(0.95, 1.05, 8, 0, [paint(0x5a9440), STALK]);
export const meadowTuft = tuft(1.2, 0.52, 7, 3, GRASS);

const PAD = paint(0x4f9f46), PAD_LIP = paint(0x86bd4a), PAD_RIM = paint(0xa8503c);

/** Vitória-régia: a raft of giant pads with upturned rims and one flower. */
export const lilyRaft: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const pads: [number, number, number][] = [];
  for (let i = 0; i < 40 && pads.length < 5; i++) {
    const r = rng.range(0.55, 1.05);
    const a = rng.range(0, TAU), d = rng.range(0, 2.1);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (pads.every(([px, pz, pr]) => Math.hypot(px - x, pz - z) > pr + r + 0.06)) pads.push([x, z, r]);
  }
  const seg = lod ? 10 : 18;
  for (const [x, z, r] of pads) {
    const y = rng.range(0.03, 0.06);
    const turn = rng.range(0, TAU);
    const flat: Surf = { tint: tone(rng, PAD), dye: 0.6 };
    const mid = b.vert([x, y, z], [0, 1, 0], flat);
    const ring: number[] = [], lip: number[] = [], out: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const w = turn + (j / seg) * TAU;
      const c = Math.cos(w), s = Math.sin(w);
      ring.push(b.vert([x + c * r, y, z + s * r], [-c * 0.25, 1, -s * 0.25], flat));
      lip.push(b.vert([x + c * r * 1.05, y + 0.1, z + s * r * 1.05], [-c * 0.7, 0.7, -s * 0.7], { tint: PAD_LIP, dye: 0.6 }));
      out.push(b.vert([x + c * r * 1.03, y - 0.05, z + s * r * 1.03], [c, 0.1, s], { tint: PAD_RIM }));
    }
    for (let j = 0; j < seg; j++) {
      b.tri(mid, ring[j + 1], ring[j]);
      b.tri(ring[j], ring[j + 1], lip[j]);
      b.tri(ring[j + 1], lip[j + 1], lip[j]);
      b.tri(lip[j], lip[j + 1], out[j]);
      b.tri(lip[j + 1], out[j + 1], out[j]);
    }
  }
  const [x, z, r] = pads[0];
  const p: V3 = [x + r + 0.16, 0.05, z + 0.1];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, d: V3 = [Math.cos(a), 0, Math.sin(a)], side: V3 = [-d[2] * 0.07, 0, d[0] * 0.07];
    const lean = i % 2 ? 0.12 : 0.24, heart = add(add(p, d, lean * 0.7), [0, 0.13, 0]);
    b.blade([p, add(heart, side), add(add(p, d, lean), [0, 0.42 - lean, 0]), add(heart, side, -1)], [d[0] * 0.3, 1, d[2] * 0.3], { glow: 0.6, tint: paint(i % 2 ? 0xffd9ec : 0xfff6fb) });
  }
  return b;
};
