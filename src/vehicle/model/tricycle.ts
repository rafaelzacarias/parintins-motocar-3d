/** Grandpa's cargo trike. Same three contact patches and tie-down points, no motor or tank. */
import { TAU } from '../../core/math';
import { MOTOCAR as M, WHEELS } from '../spec';
import { TEAM_PAINT } from './canvas';
import { GLOW, type Kit, type Part, S, type V3 } from './kit';
import { B, CRANK, GRIP, GRIP_DIR, steerPt } from './rig';

const sides = [-1, 1] as const;
const cream = 0xffe8b5;

function wheels(k: Kit) {
  WHEELS.forEach(({ x, z, r }, i) => {
    k.on([B.wheelF, B.wheelL, B.wheelR][i]).push(x, r, z);
    const rim = r - 0.041;
    k.use(S.tyre).lathe([0, 0, 0], [1, 0, 0], [
      [rim, -0.014], [r - 0.026, -0.024], [r - 0.008, -0.02], [r, -0.008],
      [r, 0.008], [r - 0.008, 0.02], [r - 0.026, 0.024], [rim, 0.014],
    ], { seg: 36 });
    k.use(S.polished).lathe([0, 0, 0], [1, 0, 0], [[rim, 0.016], [rim - 0.014, 0.013], [rim - 0.014, -0.013], [rim, -0.016]], { seg: 36 });
    k.cyl([-0.052, 0, 0], [0.052, 0, 0], 0.024);
    for (let j = 0; j < 20; j++) {
      const a = j * TAU / 20;
      k.cyl([j % 2 ? 0.029 : -0.029, 0, 0], [0, Math.cos(a) * (rim - 0.012), Math.sin(a) * (rim - 0.012)], 0.003, 0.003, { seg: 4, open: true, b: 0 });
    }
    k.use(S.lens, 0xffa018).box(0, 0.18, 0, 0.018, 0.028, 0.075, { b: 0.006 });
    k.pop();
  });
}

function pedals(k: Kit) {
  const { y, z, radius, stance } = CRANK;
  k.on(B.body).use(S.steel).cyl([-0.103, y, z], [0.103, y, z], 0.032);
  for (const s of sides) k.use(S.darkSteel).cyl([-0.078, y + s * 0.093, z], [-0.078, M.rearR + s * 0.052, M.rearZ], 0.009);
  k.on(B.crank).use(S.polished).lathe([-0.078, y, z], [1, 0, 0], [[0.07, -0.004], [0.096, -0.004], [0.096, 0.004], [0.07, 0.004], [0.07, -0.004]], { seg: 30 });
  for (let j = 0; j < 5; j++) {
    const a = j * TAU / 5;
    k.cyl([-0.078, y, z], [-0.078, y + Math.cos(a) * 0.082, z + Math.sin(a) * 0.082], 0.009);
  }
  for (const s of sides) {
    const tip = z + s * radius, x = s * stance;
    k.on(B.crank).use(S.steel).cyl([s * 0.1, y, z], [s * 0.1, y, tip], 0.016, 0.012);
    k.cyl([s * 0.1, y, tip], [x, y, tip], 0.01);
    k.on(s > 0 ? B.pedalL : B.pedalR).use(S.rubber).box(x, y, tip, 0.111, 0.026, 0.081, { b: 0.005 });
    k.use(S.lens, 0xffba20).box(x, y, tip - 0.041, 0.08, 0.014, 0.004);
  }
}

export const TRICYCLE: Part = {
  id: 'triciclo',
  key: (l) => l.team,
  build(k, l) {
    const paint = TEAM_PAINT[l.team].hex;
    const head = steerPt(0, 0.02, 0), hub: V3 = [0, CRANK.y, CRANK.z];
    k.on(B.body).use(S.coat, paint);
    k.cyl(hub, [0, 0.72, 0.13], 0.028);
    k.cyl(hub, steerPt(0, -0.1, 0), 0.032);
    k.cyl([0, 0.68, 0.14], head, 0.024);
    k.cyl(steerPt(0, -0.14, 0), steerPt(0, 0.09, 0), 0.038);
    k.use(S.polished).cyl([0, 0.7, 0.13], [0, 0.77, 0.12], 0.019);
    k.use(S.leather, 0x633b29).ball(0, 0.75, 0.1, 0.125, 0.04, 0.14).ball(0, 0.749, 0.2, 0.06, 0.033, 0.11);
    k.on(B.steer).use(S.chrome).cyl(head, steerPt(0, 0.23, 0), 0.018);
    for (const s of sides) {
      const bar = (d: number) => steerPt(s * (GRIP[0] + GRIP_DIR[0] * d), GRIP[1] + GRIP_DIR[1] * d, GRIP[2] + GRIP_DIR[2] * d);
      k.use(S.chrome).tube([steerPt(0, 0.23, 0), steerPt(s * 0.16, 0.245, 0.045), bar(-0.11), bar(0)], 0.014);
      k.use(S.rubber).cyl(bar(-0.081), bar(0.081), 0.021);
      k.on(B.fork).use(S.coat, paint).cyl([s * 0.05, M.frontR, M.frontZ], steerPt(s * 0.032, -0.11, 0), 0.014, 0.023);
      k.on(B.steer);
    }
    k.use(S.gold).ball(0.233, 1.18, 0.73, 0.046, 0.036, 0.046);
    k.use(S.chrome).cyl([0, 0.98, 0.76], [0, 0.98, 0.91], 0.036, 0.081);
    k.use(S.lens, cream, { glow: GLOW.head }).ball(0, 0.98, 0.91, 0.072, 0.072, 0.023);

    k.on(B.axle).use(S.darkSteel).cyl([-M.rearX, M.rearR, M.rearZ], [M.rearX, M.rearR, M.rearZ], 0.032);
    k.cyl([-0.09, M.rearR, M.rearZ], [-0.065, M.rearR, M.rearZ], 0.053);
    const { w, l: length, floorY: y, z } = M.bed;
    const back = z - length / 2;
    k.on(B.body);
    for (const s of sides) {
      const x = s * (w / 2 + 0.018);
      k.use(S.coat, paint).cyl(hub, [s * 0.44, y - 0.09, M.rearZ], 0.025);
      k.cyl([0, 0.68, 0.14], [s * 0.44, y - 0.09, -0.36], 0.021);
      k.cyl([s * 0.44, M.rearR, M.rearZ], [s * 0.44, y - 0.07, M.rearZ], 0.037);
      k.box(s * 0.44, y - 0.07, z, 0.055, 0.063, length);
      for (const f of sides) k.box(x, y + 0.1, z + f * (length / 2 - 0.018), 0.036, 0.31, 0.036);
      for (const h of [0.044, 0.186]) {
        k.use(S.wood, h < 0.1 ? 0xb37138 : 0xe2ad67).box(x, y + h, z, 0.028, 0.088, length - 0.07);
        k.box(0, y + h, z + s * (length / 2 + 0.014), w, 0.088, 0.028);
      }
      k.use(S.coat, paint).box(x, y + 0.25, z, 0.045, 0.04, length);
      k.box(0, y + 0.25, z + s * (length / 2 + 0.014), w, 0.04, 0.04);
      k.use(S.lens, 0xe21921, { glow: GLOW.tail }).cyl([s * 0.54, y + 0.045, back - 0.028], [s * 0.54, y + 0.045, back - 0.045], 0.035);
    }
    for (let i = 0; i < 8; i++) k.use(S.wood, i % 2 ? 0xba803e : 0xd39951).box((i - 3.5) * w / 8, y - 0.02, z, w / 8 - 0.006, 0.04, length);
    wheels(k);
    pedals(k);
  },
};
