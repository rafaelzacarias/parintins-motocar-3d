/** Ground layer: bananas, heliconias, ferns, big-leaved shrubs, grasses and giant water lilies. */
import { TAU, clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { cellUV, type CellName } from './leafAtlas';
import { PlantBuilder, add, norm, scale, type Surf, type V3 } from './plantBuilder';
import type { TreeBuilder } from './trees';

const leafSurf = (base: number, tint: V3, sway = 0.12) => (t: number): Surf => ({
  ao: lerp(base, 1, clamp(t * 1.8)), glow: 1, sway: sway * (0.3 + t * 0.7), flutter: 0.1 + 0.55 * t * t, tint, dye: 0.7,
});

const tone = (rng: Rng, warm = 0.1): V3 => {
  const k = rng.range(0.84, 1.16), w = rng.range(-warm, warm);
  return [k * (1 + w), k, k * (1 - w)];
};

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
    b.tube([foot, add(scale(add(foot, top), 0.5), [0, 0.1, 0]), top], [0.17, 0.13, 0.075], lod ? 4 : 7, 'barkPale', (p) => ({ ao: lerp(0.45, 0.85, clamp(p[1] / 1.2)), sway: 0.05, tint: [0.72, 0.84, 0.36] }), { metres: 2 });
    const n = lod ? 5 : 8;
    for (let k = 0; k < n; k++) {
      const age = k / (n - 1);
      const dry = !lod && age > 0.9;
      b.frond({
        base: add(top, [0, -0.05, 0]), az: a + k * 2.39996 + rng.range(-0.2, 0.2), pitch: dry ? -0.7 : lerp(1.36, 0.42, age), droop: dry ? 0.7 : lerp(0.7, 1.75, age) * rng.range(0.85, 1.15),
        len: rng.range(1.9, 2.5) * (h / 2.5 + 0.25), half: 0.36, segs: lod ? 2 : 6, cell: 'banana', fold: [0.5, -0.12], power: 1.7,
        surf: leafSurf(0.5, dry ? [1.7, 1.15, 0.6] : tone(rng), 0.1), curl: rng.range(-0.25, 0.25),
      });
    }
  }
  return b;
};

export const heliconia: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const n = lod ? 6 : 13;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rng.range(-0.2, 0.2);
    const r = 0.06 + 0.42 * Math.sqrt(i / n);
    b.frond({
      base: [Math.cos(a) * r, -0.05, Math.sin(a) * r], az: a, pitch: rng.range(1.2, 1.48), droop: rng.range(0.45, 1.2), len: rng.range(1.35, 2.1) * (lod ? 1.05 : 1), half: lod ? 0.3 : 0.23,
      segs: lod ? 2 : 5, cell: 'heliLeaf', fold: [0.45, -0.05], power: 2.2, surf: leafSurf(0.3, tone(rng), 0.14), curl: rng.range(-0.2, 0.2),
    });
  }
  const spikes = lod ? 2 : 5;
  for (let i = 0; i < spikes; i++) {
    const a = rng.range(0, TAU);
    const p: V3 = [Math.cos(a) * 0.42, rng.range(0.95, 1.45), Math.sin(a) * 0.42];
    for (const q of [0, 1.57]) {
      b.card(p, [Math.cos(a + q), 0.15, Math.sin(a + q)], rng.range(-0.25, 0.25), 0.5, 0.62, 'heliFlower', () => ({ n: norm([Math.cos(a), 0.8, Math.sin(a)]), s: { ao: 0.95, glow: 0.5, sway: 0.12, flutter: 0.3, tint: [1.1, 1, 1] } }), 0);
      if (lod) break;
    }
  }
  return b;
};

export const fern: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const n = lod ? 7 : 17;
  for (let i = 0; i < n; i++) {
    const age = i / (n - 1);
    b.frond({
      base: [0, 0, 0], az: i * 2.39996 + rng.range(-0.15, 0.15), pitch: lerp(1.25, 0.55, age), droop: lerp(1, 1.5, age), len: rng.range(0.85, 1.25), half: lod ? 0.38 : 0.3, segs: lod ? 2 : 4, cell: 'fern',
      fold: [0.12, -0.3], surf: leafSurf(0.35, tone(rng), 0.06), curl: rng.range(-0.2, 0.2),
    });
  }
  return b;
};

/** Philodendron / aninga: arrow-shaped leaves held out on long stalks. */
export const bigLeaf: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const n = lod ? 7 : 16;
  for (let i = 0; i < n; i++) {
    const k = Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996 + rng.range(-0.25, 0.25);
    const d: V3 = [Math.cos(a), 0, Math.sin(a)];
    const h = lerp(1.35, 0.42, k * k) * rng.range(0.85, 1.15);
    const tip = add(scale(d, 0.16 + 0.75 * k), [0, h, 0]);
    const size = rng.range(0.52, 0.76) * (lod ? 1.45 : 1);
    const t = tone(rng);
    if (!lod) {
      const mid = add(scale(tip, 0.45), [0, h * 0.22, 0]);
      b.tube([[d[0] * 0.05, -0.05, d[2] * 0.05], mid, tip], [0.02, 0.016, 0.01], 3, 'barkPale', () => ({ ao: 0.45, sway: 0.08, tint: [0.62, 0.88, 0.4] }));
    }
    // Blades tilt outwards and hang from the stalk; the roll points the leaf tip away from the plant.
    const face = norm([d[0] * 0.75, 0.9, d[2] * 0.75]);
    const c = add(tip, [d[0] * size * 0.32, -size * 0.18, d[2] * size * 0.32]);
    b.card(c, face, Math.PI, size, size, 'philo', (p) => ({ n: norm([d[0] * 0.45, 0.85, d[2] * 0.45]), s: { ao: lerp(0.42, 1, clamp(p[1] / 0.9)), glow: 1, sway: 0.1, flutter: 0.4, tint: t, dye: 0.7 } }), 0.1);
  }
  return b;
};

/** Low rounded shrub of leaf cards. */
export const shrub: TreeBuilder = (seed, lod) => {
  const rng = new Rng(seed);
  const b = new PlantBuilder();
  const n = lod ? 6 : 17;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n;
    const a = i * 2.39996;
    const s = Math.sqrt(1 - y * y);
    const d: V3 = [Math.cos(a) * s, y, Math.sin(a) * s];
    const size = (lod ? 1.25 : 0.86) * rng.range(0.85, 1.15);
    const t = tone(rng, 0.14);
    b.card([d[0] * 0.55, 0.28 + d[1] * 0.55, d[2] * 0.55], add(d, [rng.range(-0.3, 0.3), 0.35, rng.range(-0.3, 0.3)]), rng.range(-0.5, 0.5), size, size, rng.pick<CellName>(['bush', 'broadA', 'broadB']), (p) => ({
      n: norm([p[0], 0.55 + p[1] * 0.4, p[2]]), s: { ao: lerp(0.3, 1, clamp(p[1] / 0.85)), glow: 1, sway: 0.08, tint: t, dye: 1 },
    }), lod ? 0 : 0.24);
  }
  return b;
};

/** Three crossed grass cards that lean outwards. */
function tuft(cell: 'grass' | 'meadow', w: number, h: number): TreeBuilder {
  return (seed) => {
    const rng = new Rng(seed);
    const b = new PlantBuilder();
    const turn = rng.range(0, TAU);
    for (let i = 0; i < 3; i++) {
      const a = turn + (i / 3) * Math.PI + rng.range(-0.2, 0.2);
      const r: V3 = [Math.cos(a), 0, -Math.sin(a)];
      const f: V3 = [Math.sin(a), 0, Math.cos(a)];
      const off = rng.range(-0.1, 0.1);
      const lean = rng.range(-0.16, 0.16);
      const H = h * rng.range(0.85, 1.12);
      const t = tone(rng, 0.14);
      const ids = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([s, v]) => {
        const p = add(add(scale(r, (s - 0.5) * w * (1 + v * 0.12)), f, off + lean * v), [0, v * H - 0.04, 0]);
        return b.vert(p, norm([r[0] * (s - 0.5) * 0.7, 1, r[2] * (s - 0.5) * 0.7]), cellUV(cell, s, v), { ao: lerp(0.42, 1, v), glow: 0.9, flutter: v * 0.9, sway: v * 0.12, tint: t, dye: 0.8 });
      });
      b.tri(ids[0], ids[1], ids[2]);
      b.tri(ids[0], ids[2], ids[3]);
    }
    return b;
  };
}

export const grassTuft = tuft('grass', 1.25, 0.66);
export const reedTuft = tuft('grass', 0.95, 1.05);
export const meadowTuft = tuft('meadow', 1.2, 0.6);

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
  const seg = lod ? 8 : 18;
  for (const [x, z, r] of pads) {
    const y = rng.range(0.03, 0.06);
    const turn = rng.range(0, TAU);
    const tint = tone(rng, 0.08);
    const flat: Surf = { ao: 1, glow: 0.35, tint, dye: 0.6 };
    const mid = b.vert([x, y, z], [0, 1, 0], cellUV('lily', 0.5, 0.5), flat);
    const ring: number[] = [], lip: number[] = [], out: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const w = turn + (j / seg) * TAU;
      const c = Math.cos(w), s = Math.sin(w);
      ring.push(b.vert([x + c * r, y, z + s * r], [-c * 0.25, 1, -s * 0.25], cellUV('lily', 0.5 + c * 0.45, 0.5 + s * 0.45), flat));
      lip.push(b.vert([x + c * r * 1.05, y + 0.1, z + s * r * 1.05], [-c * 0.7, 0.7, -s * 0.7], cellUV('lily', 0.5 + c * 0.475, 0.5 + s * 0.475), { ...flat, tint: [tint[0] * 1.15, tint[1], tint[2] * 0.95] }));
      out.push(b.vert([x + c * r * 1.03, y - 0.05, z + s * r * 1.03], [c, 0.1, s], cellUV('lily', 0.5 + c * 0.43, 0.5 + s * 0.43), { ao: 0.66, tint: [1.2, 0.74, 0.62] }));
    }
    for (let j = 0; j < seg; j++) {
      b.tri(mid, ring[j + 1], ring[j]);
      b.tri(ring[j], ring[j + 1], lip[j]);
      b.tri(ring[j + 1], lip[j + 1], lip[j]);
      b.tri(lip[j], lip[j + 1], out[j]);
      b.tri(lip[j + 1], out[j + 1], out[j]);
    }
  }
  if (!lod) {
    const [x, z, r] = pads[0];
    const p: V3 = [x + r + 0.16, 0.24, z + 0.1];
    for (const a of [0, 1.05, 2.1]) b.card(p, [Math.sin(a), 0, Math.cos(a)], 0, 0.46, 0.44, 'lilyFlower', () => ({ n: [0, 1, 0], s: { ao: 1, glow: 0.6, flutter: 0.05 } }), 0);
  }
  return b;
};
