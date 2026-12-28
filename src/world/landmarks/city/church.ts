import { archPath, thickWall, trim, wall } from '../river/kit';
import type { Site } from './site';

const IVORY = 0xfff5de, EDGE = 0x62463b, BASE = 0x896c5b, GLASS = 0x24343a;

/** São José Operário: five folded gables, a separate clock tower on the left. */
export function buildSaoJose(s: Site) {
  const { a, d } = s, floor = s.g(0, 6);
  s.pad('grass', -10, -10, 10, 10, 0.02);
  s.pad('concrete', -9.8, 6, 9.9, 7.35, 0.05, { color: 0xf1ddbf });
  for (const x of [-5.1, 1.7, 8.5]) s.pad('concrete', x - 1.12, 7.3, x + 1.12, 10, 0.05, { color: 0xf1ddbf });
  s.in(1.7, floor, 6, 0, () => {
    for (let i = -2; i <= 2; i++) {
      const x = i * 3.4, centre = i === 0, windows = Math.abs(i) === 1;
      const w = centre ? 6.8 : 3.4, h = centre ? 4.74 : 4.05, rise = centre ? 1.04 : 0.53;
      const z = windows ? 0.46 : 0, half = w / 2;
      a.box('plaster', x, -0.6, (z - 15) / 2, w, h + 0.6, 15 + z, { color: IVORY });
      a.gable('zinc', x, h, (z - 15) / 2, w, rise, 15 + z, { alongZ: true, thick: 0.09, over: 0.08, end: 'plaster', endColor: IVORY, color: 0xf4ede3 });
      a.box('plaster', x, -0.2, z + 0.04, centre ? 3.4 : w, 0.68, 0.1, { color: BASE });
      const tip = centre ? 3.37 : h - rise;
      trim(a, 'plaster', [[x - half, h], [x, h + rise], [x + half, h]], 0.11, 0.24, { color: EDGE, z: z - 0.09 });
      const span = centre ? 1.7 : half;
      trim(a, 'plaster', [[x - span, tip + 0.53], [x, tip], [x + span, tip + 0.53]], 0.11, 0.15, { color: EDGE, z });
      if (windows) {
        for (let j = -2; j <= 2; j++) {
          const cx = x + j * 0.485, y = 1.18 + 0.15 * Math.abs(j);
          a.box('metalPaint', cx, y, z + 0.025, 0.305, 1.55, 0.06, { color: GLASS });
          for (let k = 0; k < 5; k++) {
            const dx = k % 2 ? -0.135 : 0.135;
            d.tube('metalPaint', [cx - dx, y + k * 0.31, z + 0.066], [cx + dx, y + (k + 1) * 0.31, z + 0.066], 0.019, 4, { color: 0xb1a698 });
          }
        }
      } else {
        const door = centre ? 2.02 : 1.23, high = centre ? 1.99 : 1.79;
        a.box('plaster', x, 0, 0.1, door + 0.17, high + 0.09, 0.18, { color: 0xe4d8c8 });
        a.box('metalPaint', x, 0, 0.2, door, high, 0.08, { color: GLASS });
        for (let k = -4; k <= 4; k++) d.box('metalPaint', x + k * door / 9, 0, 0.25, 0.019, high, 0.02, { color: 0xb9ac93 });
        s.sign('jose.cross', x, high * 0.56, 0.28, door * 0.58, door * 0.58, { glow: 0.36 });
        a.gable('roofTile', x, high + 0.17, 0.38, door + 0.3, 0.32, 0.8, { alongZ: true, end: 'plaster', endColor: BASE, over: 0.09, thick: 0.09 });
        s.halo(x, high + 0.08, 0.72, 1.2, 0xffdb92);
        s.groundPool(x, 1, 2.8);
      }
    }
    s.solid(0, -0.6, -7.5, 17, 5.2, 15);
    for (const x of [-3.4, 3.4]) s.solid(x, 0, 0.23, 3.4, 4, 0.46);
    for (const [x, y, h] of [[0, 3.73, 1.72], [-0.23, 3.5, 0.87], [0.23, 3.42, 0.65]]) {
      a.box('lampGlow', x, y, 0.17, 0.052, h, 0.05, { color: 0xfff8da });
      a.box('lampGlow', x, y + h * 0.76, 0.17, h * 0.42, 0.052, 0.05, { color: 0xfff8da });
    }
  });
  s.in(-8.6, floor, 4.75, 0, () => {
    s.block(a, 'plaster', 0, -0.6, 0, 2.5, 6.38, 2.5, { color: IVORY });
    a.box('plaster', 0, -0.2, 0, 2.56, 0.86, 2.56, { color: BASE });
    a.box('plaster', 0, 7.53, 0, 2.5, 1.94, 2.5, { color: IVORY, bottom: true });
    for (const edge of [-1.19, 1.19]) for (const z of [-1.19, 1.19]) a.box('plaster', edge, 0, z, 0.17, 9.47, 0.17, { color: EDGE });
    for (let f = 0; f < 4; f++) s.in(0, 0, 0, f * Math.PI / 2, () => {
      a.push(0, 0, 1.14);
      const holes = [-0.61, 0, 0.61].map((x) => archPath(0.49, x ? 0.89 : 1.06, 8, x, 5.96));
      thickWall(a, 'plaster', [[-1.2, 5.78], [1.2, 5.78], [1.2, 7.53], [-1.2, 7.53]], holes, 0.22, { color: IVORY, revealColor: EDGE });
      for (const arch of holes) trim(a, 'plaster', arch, 0.06, 0.05, { color: EDGE, z: 0.11 });
      a.pop();
      s.sign('jose.clock', 0, 8.48, 1.28, 1.22, 1.22, { glow: 0.65 });
      for (const x of [-0.58, 0, 0.58]) {
        const h = x ? 1.74 : 1.52;
        a.box('metalPaint', x, h, 1.27, 0.36, 1.34, 0.05, { color: GLASS });
        a.triangle('metalPaint', [x - 0.18, h + 1.34, 1.295], [x + 0.18, h + 1.34, 1.295], [x, h + 1.46, 1.295], { color: GLASS });
      }
    });
    const niche = archPath(0.76, 1.2, 9, 0, 3.68);
    wall(a, 'metalPaint', niche, [], { z: 1.27, color: GLASS });
    trim(d, 'plaster', niche, 0.08, 0.09, { z: 1.25, color: EDGE });
    d.cyl('plaster', 0, 3.74, 1.35, 0.23, 0.1, 0.92, 9, { color: 0x96b4b8 });
    d.sphere('plaster', 0, 4.77, 1.35, 0.13, 0.17, 0.12, 8, { color: 0xefbc81 });
    for (const y of [7.48, 9.46]) a.box('plaster', 0, y, 0, 2.86, 0.13, 2.86, { color: EDGE, bottom: true });
    d.cyl('metalPaint', 0, 6.33, 0, 0.54, 0.23, 0.93, 12, { color: 0xb58d4e, bottomCap: true });
    d.box('metalPaint', 0, 7.24, 0, 0.08, 0.32, 0.08, { color: EDGE });
    a.sphere('metalPaint', 0, 9.73, 0, 0.18, 0.18, 0.18, 9, { color: BASE });
    a.box('metalPaint', 0, 9.75, 0, 0.075, 1.12, 0.075, { color: 0x302423 });
    a.box('metalPaint', 0, 10.5, 0, 0.7, 0.075, 0.075, { color: 0x302423 });
  });
}
