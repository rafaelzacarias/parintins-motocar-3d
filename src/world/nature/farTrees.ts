/** Whole patches of canopy for the distance. */
import { TAU, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { PlantBuilder, mix3, norm, paint, scale, type V3 } from './plantBuilder';

const LOW = paint(0x24692d), HIGH = paint(0x43933a), SKIRT = paint(0x17482a);

/** Half a dozen crowns merged into one 26 m tile; stands in for the forest beyond the single trees. */
export function canopyPatch(seed: number) {
  const b = new PlantBuilder(), rng = new Rng(seed);
  const spots: [number, number][] = [[0, 0]];
  for (let i = 0; i < 5; i++) spots.push([Math.cos((i / 5) * TAU + 0.3) * 8.6, Math.sin((i / 5) * TAU + 0.3) * 8.6]);
  for (const [x, z] of spots) {
    const r = rng.range(5.4, 7.2), h = rng.range(3.8, 5.4), y = rng.range(8.5, 13);
    const tint = scale(mix3(LOW, HIGH, (y - 8.5) / 4.5), rng.range(0.9, 1.12));
    const c: V3 = [x + rng.range(-1.6, 1.6), y, z + rng.range(-1.6, 1.6)];
    b.blob(c, [r, h, r], 6, 2, (p) => ({ n: norm([(p[0] - c[0]) / r, (p[1] - c[1]) / h + 0.25, (p[2] - c[2]) / r]), s: { glow: 0.7, tint, dye: 1 } }), { rng, rough: 0.07, bottom: 0.72 });
  }
  // Dark skirt: hides the gap between the crowns and the ground when a patch is seen edge-on.
  const n = 7;
  for (let i = 0; i < n; i++) {
    const [[a0, a1], [b0, b1]] = [i / n, (i + 1) / n].map((t) => {
      const c = Math.cos(t * TAU), s = Math.sin(t * TAU);
      return [0, 1].map((k) => b.vert([c * lerp(12.5, 11.5, k), lerp(-2, 9.5, k), s * lerp(12.5, 11.5, k)], [c, 0.3, s], { tint: SKIRT, dye: 0.4 }));
    });
    b.tri(a0, b0, a1);
    b.tri(a1, b0, b1);
  }
  return b.build();
}
