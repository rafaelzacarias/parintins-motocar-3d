/** Hospital Padre Colombo: two storeys of white and teal, covered entrance, ambulance bay and garden. */
import { windowUnit, doorway } from './joinery';
import { ambulance, parkedCar } from './parked';
import { bush, flowerRing, hedge, palm, tree } from './plants';
import { bench, condenser, lampPost, litterBin, PAL, potPlant, waterTank } from './props';
import { circlePts, mix, pipe, prism, rbox, shade } from './shapes';
import type { Site } from './site';
import type { P2 } from '../../layout';
import { insetRing, runs } from './blocks';

const TEAL = 0x12938a, WHITE = 0xfaf8f0, SAND = 0xe9dfc8;

export function buildHospital(s: Site, inner: P2[]) {
  // Lawn everywhere, then driveway and walks on top.
  s.drape('grass', inner, 0, { surface: 'grass' });
  const drive: P2[] = [[-7, 39.2], [7, 39.2], [7, 20], [18, 20], [18, 39.2], [28, 39.2], [28, 14], [24, 6.2], [-13, 6.2], [-13, 18], [-7, 20]];
  s.drape('concrete', drive, 0.03, { color: 0xb9b3a6, surface: 'concrete', cell: 3 });
  for (const edge of [[[-7, 38.6], [-7, 20], [-13, 18], [-13, 6.6]], [[7, 38.4], [7, 20], [18, 20], [18, 38.4]], [[28, 38.2], [28, 14], [24.2, 6.6]]] as P2[][]) s.kerb('concrete', edge, 0.15, 0.2, { color: 0xeae4d5 });
  s.pad('concrete', -34, -1, -13, 3, 0.03, { color: SAND });
  s.pad('concrete', 24, -3, 40, 1, 0.03, { color: SAND });
  building(s);
  entrance(s);
  emergency(s);
  garden(s, inner);
}

const X0 = -20, X1 = 23, Z0 = -14, Z1 = 2, F = 0.44, H = 3.5;

function building(s: Site) {
  const { a, d } = s;
  const cx = (X0 + X1) / 2, w = X1 - X0, cz = (Z0 + Z1) / 2, dd = Z1 - Z0;
  a.box('concrete', cx, -0.3, cz, w + 1.2, F + 0.3, dd + 1.2, { color: 0xc9c1b0 });
  a.box('plaster', cx, F, cz, w, H * 2 + 0.2, dd, { color: WHITE, skip: '+y' });
  a.box('plaster', cx, F, cz, w + 0.06, 0.8, dd + 0.06, { color: TEAL, skip: '+y' });
  a.box('plaster', cx, F + H - 0.1, cz, w + 0.5, 0.34, dd + 0.5, { color: TEAL, bottom: true });
  a.box('plaster', cx, F + H * 2 + 0.2, cz, w + 0.7, 0.9, dd + 0.7, { color: WHITE, topColor: 0xc9c4b6, bottom: true });
  a.box('plaster', cx, F + H * 2 + 0.95, cz, w + 0.8, 0.2, dd + 0.8, { color: TEAL, bottom: true });
  s.solid(cx, -0.3, cz, w + 0.6, H * 2 + 2, dd + 0.6);

  // Structural bays: pilasters, windows and adjustable sun blades.
  const bays = 14, bw = w / bays;
  for (const side of [1, -1]) for (let i = 0; i < bays; i++) {
    const x = X0 + bw * (i + 0.5), z = side > 0 ? Z1 : Z0;
    const hidden = side > 0 && x > -4.6 && x < 6.6;
    if (hidden) continue;
    s.in(x, 0, z, side > 0 ? 0 : Math.PI, () => {
      a.box('plaster', -bw / 2, F + 0.8, 0.07, 0.34, H * 2 - 0.6, 0.3, { color: SAND, skip: '+y' });
      for (const f of [0, 1]) {
        if (side > 0 && f === 0 && x > 9 && x < 21) continue;
        const y = F + f * H + 1.05;
        windowUnit(s, 0, y, 0, bw - 0.9, 1.6, { frame: 0xffffff, bars: 2, sill: true });
        if (side > 0) for (let k = 0; k < 5; k++) {
          d.push(0, y + 0.25 + k * 0.36, 0.42, 0, 0.5);
          d.box('metalPaint', 0, 0, 0, bw - 0.4, 0.035, 0.26, { color: k % 2 ? shade(TEAL, 0.92) : TEAL, bottom: true });
          d.pop();
        }
      }
    });
  }
  for (const [x, q] of [[X0, -1], [X1, 1]] as const) {
    s.in(x, 0, cz, (q * Math.PI) / 2, () => {
      for (const u of [-4.8, 0, 4.8]) for (const f of [0, 1]) windowUnit(s, u, F + f * H + 1.05, 0, 1.8, 1.6, { frame: 0xffffff, bars: 2, sill: true });
      condenser(d, 2.4, F + H + 1.5, 0);
      condenser(d, -2.4, F + 1.7, 0);
    });
  }
  // Roof: tanks, plant room and the sign readable from the whole street.
  a.box('plaster', -10, F + H * 2 + 1.1, -7, 6, 2.2, 5, { color: SAND, topColor: 0xb9b4a6 });
  for (const x of [-16.5, -14.7]) waterTank(d, x, F + H * 2 + 1.1, -7, 0.85, 0x2a6fd0);
  s.sign('hosp.main', 13.6, F + H * 2 + 0.64, Z1 + 0.4, 7.4, 0.86, { glow: 0.8 });
}

function entrance(s: Site) {
  const { a, d } = s;
  // Stair tower with the green cross, slightly proud of the facade.
  a.box('plaster', 1, F, 2.8, 11.4, H * 2 + 0.6, 2.6, { color: SAND, skip: '+y' });
  a.box('plaster', 1, F + H * 2 + 0.6, 2.8, 11.8, 0.3, 3, { color: TEAL, bottom: true });
  a.box('plaster', -6, F, 0.9, 4, 11.2, 5.4, { color: TEAL, topColor: 0x0d6f68 });
  s.solid(1, 0, 2.8, 11.4, H * 2 + 1, 2.6);
  s.solid(-6, 0, 0.9, 4, 11.5, 5.4);
  prism(d, 'metalPaint', -6, 9.6, 3.68, circlePts(1.5, 32), 0.14, { color: 0xffffff });
  s.sign('hosp.cross', -6, 9.6, 3.78, 1.9, 1.9, { glow: 1 });
  s.halo(-6, 9.6, 4, 3, 0x2f6a44);
  for (let i = 0; i < 9; i++) d.box('metalPaint', -6, F + 0.9 + i * 0.78, 3.62, 3.1, 0.22, 0.16, { color: 0x0d6f68, bottom: true });

  // Glazed lobby.
  for (const x of [-2.6, 0.2, 5.0]) windowUnit(s, x, F + 0.15, 4.1, 2.3, 2.7, { frame: 0xffffff, bars: 2 });
  doorway(s, 2.6, F, 4.1, 2.1, 2.6, { double: true, glass: true, color: TEAL });
  for (const x of [-2.4, 1, 4.4]) windowUnit(s, x, F + H + 0.7, 4.1, 2.6, 1.9, { frame: 0xffffff, bars: 3 });
  s.sign('hosp.main', 1.4, F + H * 2 - 0.05, 4.16, 9.4, 1.1, { glow: 0.9 });

  // Drive-through canopy on splayed columns.
  a.box('plaster', 1, 3.95, 9.6, 13.4, 0.42, 9.4, { color: WHITE, bottom: true, topColor: 0xc4beb0 });
  a.box('plaster', 1, 4.05, 9.6, 13.6, 0.2, 9.6, { color: TEAL, bottom: true });
  s.solid(1, 3.95, 9.6, 13.4, 0.45, 9.4);
  for (const x of [-4.4, 6.4]) for (const q of [-1, 1]) {
    pipe(d, 'metalPaint', [[x, 0, 13], [x + q * 0.9, 3.95, 13 + 0.6]], 0.13, 9, { color: 0xffffff });
  }
  for (const x of [-4.4, 6.4]) {
    rbox(a, 'concrete', x, -0.2, 13, 1.1, 0.75, 1.1, 0.08, { color: 0xe9e2d0 });
    s.pillar(x, -0.2, 13, 0.55, 4.1);
  }
  for (const x of [-3, 1, 5]) for (const z of [7.4, 11.8]) {
    d.box('lampGlow', x, 3.93, z, 1.3, 0.03, 0.22, { color: 0xf2f7ff, bottom: true });
    s.halo(x, 3.85, z, 1.2, 0x6a7480);
  }
  s.groundPool(1, 9.4, 9, 6.4, 0x4a4c4a);
  // Raised walk with ramp, rails and pots.
  a.box('concrete', 1, 0.05, 5.0, 12, F - 0.05, 1.9, { color: 0xd8cfbd });
  s.soup([[-5, 0.03, 7.4], [7, 0.03, 7.4], [7, F, 5.9], [-5, 0.03, 7.4], [7, F, 5.9], [-5, F, 5.9]], 'concrete');
  a.quad('concrete', [-5, 0.04, 7.4], [7, 0.04, 7.4], [7, F, 5.9], [-5, F, 5.9], { color: 0xcfc5b2 });
  s.solid(1, 0, 5, 12, F, 1.9);
  for (const x of [-4.8, 6.8]) pipe(d, 'metal', [[x, F, 4.4], [x, F + 0.95, 4.4], [x, F + 0.95, 5.9], [x, 0.98, 7.3], [x, 0.05, 7.4]], 0.03, 6, { color: 0xc9d0d6 });
  potPlant(s, -1.1, F, 4.9, 1.5, 0xffffff, 'fern');
  potPlant(s, 4.2, F, 4.9, 1.5, 0xffffff, 'fern');
  bench(s, 6.0, 4.75, 0, TEAL, F);
}

function emergency(s: Site) {
  const { a, d } = s;
  a.box('plaster', 15, 3.5, 4.8, 12, 0.4, 6.2, { color: 0xe8352b, bottom: true, topColor: 0xb9b4a6 });
  s.solid(15, 3.5, 4.8, 12, 0.4, 6.2);
  for (const x of [9.3, 20.7]) {
    rbox(a, 'plaster', x, 0, 7.5, 0.42, 3.5, 0.42, 0.04, { color: WHITE });
    d.box('metalPaint', x, 0.15, 7.5, 0.46, 0.9, 0.46, { color: PAL.gold, skip: '+y' });
    s.pillar(x, 0, 7.5, 0.28, 3.5);
  }
  s.sign('hosp.emerg', 15, 3.72, 7.94, 5.4, 0.62 * 1.3, { glow: 1 });
  doorway(s, 15, F - 0.2, Z1, 2.6, 2.7, { double: true, glass: true, color: 0xe8352b });
  for (const x of [11.4, 18.6]) windowUnit(s, x, F + 0.9, Z1, 2.4, 1.6, { frame: 0xffffff, bars: 2 });
  for (const x of [12, 18]) {
    d.box('lampGlow', x, 3.47, 5, 1.4, 0.03, 0.22, { color: 0xffe9d8, bottom: true });
    s.halo(x, 3.4, 5, 1.2, 0x80604e);
  }
  s.groundPool(15, 6, 7.5, 5, 0x4a2c24);
  // Hatched ambulance bay.
  for (let i = 0; i < 6; i++) s.drape('concrete', [[11.6 + i * 1.2, 8.6], [11.9 + i * 1.2, 8.6], [12.9 + i * 1.2, 9.6], [12.6 + i * 1.2, 9.6]], 0.045, { color: 0xffd84a });
  ambulance(s, 15.4, 11.6, 0.14);
}

function garden(s: Site, inner: P2[]) {
  // Perimeter hedge with gaps at the two gates.
  const ring = insetRing(inner, 0.7);
  for (const r of runs(ring, (x, z) => !(z > 30 && ((x > -8.2 && x < 8.2) || (x > 16.8 && x < 29.2))))) hedge(s, r, 0.95, 0.75);
  for (const x of [-8.4, 8.4, 16.6, 29.4]) {
    const y = s.g(x, 38), g = 38.1;
    rbox(s.a, 'plaster', x, y - 0.5, g, 0.6, 2.1, 0.6, 0.05, { color: WHITE });
    rbox(s.a, 'plaster', x, y + 1.6, g, 0.75, 0.14, 0.75, 0.03, { color: TEAL });
    s.d.sphere('lampGlow', x, y + 1.95, g, 0.17, 0.17, 0.17, 8, { color: 0xfff1d8 });
    s.halo(x, y + 1.95, g, 1.1, 0x8a6a3c);
    s.solid(x, y - 0.5, g, 0.62, 2.2, 0.62);
  }
  // Island between the lanes: sign wall, flags and flowers.
  const y = s.g(12.5, 34);
  rbox(s.a, 'plaster', 12.5, y - 0.4, 34.6, 7.4, 1.75, 0.5, 0.06, { color: TEAL });
  rbox(s.a, 'plaster', 12.5, y - 0.4, 34.5, 8.2, 0.65, 1.1, 0.06, { color: SAND });
  s.solid(12.5, y - 0.4, 34.5, 8, 1.75, 0.9);
  s.sign('hosp.main', 12.5, y + 0.82, 34.87, 6.9, 0.8, { glow: 0.8 });
  s.sign('hosp.guide', 6.0, s.g(6, 28) + 1.55, 28, 1.9, 1.19, { glow: 0.5, rotY: -0.5 });
  s.d.box('metalPaint', 6.0, s.g(6, 28), 27.93, 0.1, 2.2, 0.1, { color: 0x3a4148, rotY: -0.5 });
  [0x1f9a4d, PAL.red, PAL.blue].forEach((c, i) => {
    const x = 9.8 + i * 2.7, gy = s.g(x, 31), h = 7;
    s.d.tube('metalPaint', [x, gy, 31], [x, gy + h, 31], 0.045, 6, { color: 0xe8ecee });
    s.d.sphere('metalPaint', x, gy + h, 31, 0.08, 0.08, 0.08, 6, { color: PAL.gold });
    for (let k = 0; k < 5; k++) s.d.quad('flag', [x + 0.05 + k * 0.32, gy + h - 1.2, 31], [x + 0.05 + (k + 1) * 0.32, gy + h - 1.2, 31], [x + 0.05 + (k + 1) * 0.32, gy + h - 0.15, 31], [x + 0.05 + k * 0.32, gy + h - 0.15, 31], { color: mix(c, 0xffffff, k === 2 ? 0.75 : 0), uv: [0, 0.4 + k * 0.1, 1, 0.4 + k * 0.1] });
    s.pillar(x, gy, 31, 0.08, h, 'metal');
  });
  flowerRing(s, 12.5, 26, 0, 2.6, [PAL.red, 0xffffff, 0x2f7fd0], 3.6);
  s.kerb('concrete', circlePts(2.75, 24).map(([a, b]) => [12.5 + a, 26 + b] as P2), 0.14, 0.18, { closed: true, color: 0xeae4d5 });
  for (const [x, z, k] of [[-20, 24, 1.15], [-27, 12, 1.0], [-14, 31, 0.95], [-28, 30, 1.1], [34, 26, 1.1], [37, 10, 1.0], [32, -14, 1.15], [-28, -12, 1.1]] as const) tree(s, x, z, k);
  for (const [x, z] of [[-23, 5.5], [-16.5, 13], [31, 5], [9.6, 23], [15.6, 23]]) palm(s, x, z, 5.6 + s.rng.range(0, 1.4));
  for (const [x, z, r] of [[-17, 6.8, 0.9], [-19.4, 6.4, 0.7], [27, 5, 0.9], [-22, 18, 0.8], [36, 18, 0.9]] as const) bush(s, x, z, r, { flowers: [PAL.pink, 0xffffff] });
  s.pad('concrete', -24, 16.4, -14.5, 17.8, 0.03, { color: SAND });
  s.pad('concrete', -20.2, 3, -18.6, 16.4, 0.03, { color: SAND });
  bench(s, -22, 16.0, 0);
  bench(s, -17.4, 16.0, 0);
  bench(s, -20, 18.6, Math.PI);
  litterBin(s, -14.9, 16, TEAL);
  for (const [x, z] of [[-9, 25], [-9, 34], [9, 24.4], [16, 35.4], [30, 27], [30, 17], [-19.4, 19.4], [-14, 9]]) lampPost(s, x, z, { color: 0x2b5f5a, h: 3.8 });
  parkedCar(s, 25.6, 11.6, Math.PI + 0.25, 0xd9d4c4);
  parkedCar(s, -10.6, 14.2, 0.05, 0x2f7f9a);
}
