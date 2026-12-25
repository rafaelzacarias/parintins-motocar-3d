/** Things people wear over their clothes or carry. */
import * as THREE from 'three';
import { torso } from './body';
import { P, S } from './parts';
import { RIG, type V3 } from './rig';
import { cast, SKIN, type Sculpt } from './sculpt';

const TAU = Math.PI * 2;
/** Point on the torso surface at height y and azimuth a, lifted by `off`. */
const on = (y: number, a: number, off: number): V3 => {
  const r = cast(torso, 0, y, -0.006, Math.sin(a), 0, Math.cos(a)) + off;
  return [Math.sin(a) * r, y, -0.006 + Math.cos(a) * r];
};
/** Palm centre of the left (+1) or right (-1) hand. */
const palm = (s: number): V3 => [s * (RIG.shX + 0.475 + 0.062), RIG.shY - 0.03, RIG.shZ];

export function props(s: Sculpt) {
  // A string of beads around the neck, with room to hang in front.
  if (s.fine) s.use(P.necklace, S.beads, SKIN.torso).grid(s.n(24, 10), 3, (u, v) => {
    const a = u * TAU, b = v * TAU;
    const c = on(1.396 - 0.05 * Math.pow(0.5 + 0.5 * Math.cos(a), 1.5) + 0.006 * (0.5 - 0.5 * Math.cos(a)), a, 0.0165);
    return [c[0] + Math.sin(a) * Math.cos(b) * 0.0062, c[1] + Math.sin(b) * 0.0062, c[2] + Math.cos(a) * Math.cos(b) * 0.0062];
  }, { wrap: true });

  // Camera on a strap.
  s.use(P.camera, S.dark, SKIN.chest);
  const cz = 0.142;
  s.box([0, 1.085, cz], 0.112, 0.07, 0.042).box([0.004, 1.126, cz], 0.045, 0.02, 0.036);
  s.use(P.camera, S.metal, SKIN.chest).box([0, 1.108, cz], 0.114, 0.018, 0.044);
  s.use(P.camera, S.dark, SKIN.chest).tube([[0, 1.082, cz + 0.015], [0, 1.082, cz + 0.05], [0, 1.082, cz + 0.052]], [0.029, 0.027, 0.022], s.n(12, 6));
  s.use(P.camera, S.glass, SKIN.chest).ball([0, 1.082, cz + 0.048], 0.021, 0.021, 0.008, s.n(10, 6), 4);
  s.use(P.camera, S.cloth, SKIN.chest);
  if (s.fine) s.mirror(() => s.tube([[0.056, 1.11, cz - 0.004], on(1.2, 0.5, 0.017), on(1.3, 0.75, 0.016), on(1.352, 1.35, 0.013), on(1.38, 2.2, 0.012), on(1.385, 3.15, 0.012)], Array(6).fill([0.0085, 0.003]), 4, { up: [0, 0.2, 1] }));

  // Backpack.
  s.use(P.backpack, S.pack, SKIN.torso).grid(s.n(14, 8), s.n(7, 4), (u, v) => {
    const a = u * TAU, p = v * Math.PI;
    const sq = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e;
    return [sq(Math.sin(a), 0.6) * sq(Math.sin(p), 0.45) * 0.128, 1.165 + sq(Math.cos(p), 0.6) * 0.17, -0.185 + sq(Math.cos(a), 0.6) * sq(Math.sin(p), 0.45) * 0.075];
  }, { wrap: true, uv: (u, v) => [u, v] });
  if (s.fine) s.mirror(() => s.use(P.backpack, S.pack, SKIN.torso).tube([on(1.36, 1.9, 0.014), on(1.375, 1.25, 0.02), on(1.31, 0.85, 0.018), on(1.2, 0.78, 0.0175), on(1.1, 1.05, 0.02), on(1.07, 1.7, 0.02)], Array(6).fill([0.015, 0.0045]), 4, { up: [0, 0.3, 1], uv: () => [3, 0.5] }));

  // Walking stick: hangs along the palm normal of the right hand, so it stands upright when the palm faces down.
  const g = palm(-1);
  s.use(P.cane, S.wood, SKIN.grip);
  s.tube([[g[0], g[1] + 0.012, g[2]], [g[0], g[1] - 0.4, g[2]], [g[0], RIG.shY - 0.86, g[2]]], [0.0105, 0.0095, 0.008], s.n(7, 4), { uv: (u, v) => [u, v] });
  s.tube([[g[0], g[1] + 0.008, g[2] - 0.035], [g[0], g[1] + 0.012, g[2]], [g[0], g[1] + 0.01, g[2] + 0.04], [g[0], g[1] - 0.002, g[2] + 0.062]].map(([x, y, z]) => [x - (z - g[2]) * -1.1, y, g[2]] as V3), [0.0115, 0.0125, 0.012, 0.009], s.n(7, 4));

  // Pom-poms: spiky balls of foil ribbon in both fists.
  s.mirror(() => {
    const c = palm(1);
    const nu = s.n(13, 6), nv = s.n(9, 4);
    s.use(P.pompoms, S.tinsel, SKIN.grip).grid(nu, nv, (u, v) => {
      const i = Math.round(u * nu) % nu, j = Math.round(v * nv);
      const a = (u + (j % 2) * 0.5 / nu) * TAU, p = v * Math.PI;
      const r = (i + j) % 2 ? 0.105 : 0.066;
      return [c[0] + 0.03 + Math.sin(p) * Math.sin(a) * r, c[1] - 0.012 + Math.cos(p) * r * 0.95, c[2] + Math.sin(p) * Math.cos(a) * r];
    }, { wrap: true, uv: (u, v) => [u * nu, v * nv] });
  });

  // Hand flag: the pole follows the thumb of the right hand.
  const f = palm(-1);
  s.use(P.flag, S.wood, SKIN.grip).tube([[f[0], f[1], f[2] - 0.13], [f[0], f[1], f[2] + 0.72]], [0.0085, 0.007], s.n(6, 4));
  s.use(P.flag, S.metal, SKIN.grip).ball([f[0], f[1], f[2] + 0.73], 0.014, 0.014, 0.014, 6, 4);
  s.use(P.flag, S.flag, SKIN.grip).grid(s.n(9, 5), s.n(4, 2), (u, v) => [f[0], f[1] + 0.006 + u * 0.5, f[2] + 0.36 + v * 0.34], { two: true, uv: (u, v) => [u, v] });

  // Crate of fruit held against the belly.
  const m = new THREE.Matrix4().makeRotationX(-0.05);
  s.use(P.box, S.cardboard, SKIN.chest).box([0, 1.035, 0.315], 0.38, 0.2, 0.28, m);
  s.use(P.box, S.fruit, SKIN.chest);
  if (s.fine) for (let i = 0; i < 12; i++) {
    const x = ((i % 4) - 1.5) * 0.086, z = (Math.floor(i / 4) - 1) * 0.08;
    s.ball([x + (i % 3) * 0.006, 1.143 + ((i * 7) % 5) * 0.004, 0.315 + z], 0.044, 0.042, 0.044, 6, 3, { uv: () => [i, 0.5] });
  } else s.box([0, 1.14, 0.315], 0.33, 0.05, 0.23);

  // Phone, held upright in the right hand.
  const ph = palm(-1);
  s.use(P.phone, S.dark, SKIN.grip).box([ph[0] - 0.035, ph[1] - 0.006, ph[2] + 0.008], 0.148, 0.009, 0.072);
  s.use(P.phone, S.screen, SKIN.grip).box([ph[0] - 0.035, ph[1] - 0.0115, ph[2] + 0.008], 0.138, 0.002, 0.064);
}
