/** Passenger superstructure: tarp on hoops, padded striped canvas, VIP box. Lives in its own layer so it can be taken off. */
import { Vector3 } from 'three';
import type { Loadout } from '../contracts';
import { decalRect } from './atlas';
import { uprightX, W, Y0, ZF, ZR } from './bed';
import { TEAM_PAINT } from './canvas';
import { GLOW, type Kit, type P2, type Part, S, SOFT, type V3, rrect } from './kit';
import { B } from './rig';

const SIDES = [1, -1] as const;
const LEN = ZF - ZR, MID = (ZF + ZR) / 2;
/** Eaves height above the bed floor. */
const EAVE = 1.33;
export const BENCH = { x: 0.65, top: [0, 0.4, 0.425, 0.435] } as const;

const sway = (p: { y: number }) => [B.body, B.roof, Math.min(1, Math.max(0, (p.y - 1.05) / 0.95))] as const;

function posts(k: Kit, l: Loadout, zs: readonly number[], r: number, top: number) {
  const x = uprightX(l);
  for (const s of SIDES) for (const z of zs) {
    k.pipe([[s * (W + 0.03), Y0 + 0.1, z], [s * (W + 0.036), Y0 + 0.31, z], [s * x, Y0 + 0.39, z], [s * x, Y0 + top, z]], r, { bend: 0.03, sides: 9 });
  }
}

function brackets(k: Kit, x: number) {
  for (const s of SIDES) for (const z of [ZF - 0.16, MID, ZR + 0.16]) k.pipe([[s * (W + 0.03), Y0 + 0.2, z], [s * (x - 0.02), Y0 + 0.352, z], [s * (x - 0.19), Y0 + 0.352, z]], 0.0085, { bend: 0.02, sides: 6 });
}

/** Tier 1: a farm tarp over bent tubes, two planks to sit on. */
function tarp(k: Kit, l: Loadout) {
  const x1 = uprightX(l), crown = 0.17, T = TEAM_PAINT[l.team];
  k.skin(sway).use(S.steel, 0x8c9094, { wear: 0.18 });
  const zs = [ZF - 0.02, MID + 0.27, MID - 0.27, ZR + 0.02];
  const arch = (u: number) => crown * (1 - Math.abs(u) ** 2.6);
  for (const z of zs) {
    const pts: V3[] = [[W + 0.032, Y0 + 0.1, z], [W + 0.036, Y0 + 0.3, z], [x1, Y0 + 0.39, z]];
    for (let i = 0; i <= 10; i++) pts.push([x1 * (1 - i / 5), Y0 + EAVE + arch(1 - i / 5) - 0.012, z]);
    pts.push([-x1, Y0 + 0.39, z], [-W - 0.036, Y0 + 0.3, z], [-W - 0.032, Y0 + 0.1, z]);
    k.pipe(pts, 0.0125, { bend: 0.05, sides: 8 });
  }
  for (const s of SIDES) k.cyl([s * x1, Y0 + 0.68, ZF], [s * x1, Y0 + 0.68, ZR], 0.009, undefined, { seg: 7 });
  // Canvas sags between hoops and hangs loose at the edges.
  const N = 24, rows: Vector3[][] = [], under: Vector3[][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = ZF + 0.07 - t * (LEN + 0.14);
    const near = Math.min(...zs.map((q) => Math.abs(q - z)));
    const sag = Math.min(1, near / 0.27) ** 1.5 * 0.034;
    const row: Vector3[] = [];
    const skirt = 0.15 + 0.012 * Math.sin(i * 2.1);
    for (let j = 0; j <= 20; j++) {
      const u = (j / 20) * 2 - 1, side = Math.sign(u), a = Math.abs(u);
      if (a > 0.8) {
        const d = (a - 0.8) / 0.2;
        row.push(new Vector3(side * (x1 + 0.014 + 0.014 * d * Math.sin(i * 1.3 + side)), Y0 + EAVE - d * skirt, z));
      } else {
        const v = u / 0.8;
        row.push(new Vector3(v * (x1 + 0.01), Y0 + EAVE + arch(v) - sag * (1 - v * v) + 0.002, z));
      }
    }
    rows.push(row);
    under.push(row.map((p) => new Vector3(p.x * 0.997, p.y - 0.004, p.z)));
  }
  k.soft(SOFT.curtain, (p) => (Y0 + EAVE - p.y) * 5).use(S.cloth, 0x6d7a3f, { wear: 0.28 }).loft(rows, { open: true }).use(S.cloth, 0x4d5630).loft(under, { open: true, flip: true });
  // Patches in team colour and eyelets with cord.
  k.use(S.cloth, T.hex);
  const patch = (x: number, z: number, w: number, d: number, r: number) => k.push(x, Y0 + EAVE + arch(x / x1) - 0.012, z, -Math.PI / 2, 0, r).card(rrect(w, d, 0.01), [0, 0, w, d], 0.004).pop();
  patch(0.22, zs[1] + 0.02, 0.2, 0.15, 0.2);
  patch(-0.3, zs[2] - 0.02, 0.13, 0.17, -0.15);
  k.soft(0).use(S.rope);
  for (const s of SIDES) for (let i = 0; i < 7; i++) {
    const z = ZF - 0.04 - (i / 6) * (LEN - 0.08);
    k.tube([[s * (x1 + 0.02), Y0 + EAVE - 0.13, z], [s * (x1 + 0.012), Y0 + EAVE - 0.24, z - 0.02], [s * (x1 + 0.004), Y0 + EAVE - 0.3 - (i % 2) * 0.05, z - 0.01]], 0.0034, { sides: 5, seg: 3 });
  }
  k.skin(null).on(B.body);
  // Benches: two rough boards on brackets and a slat to lean on.
  k.use(S.steel, 0x7f8386, { wear: 0.2 });
  brackets(k, 0.75);
  for (const s of SIDES) {
    for (const [x, c] of [[0.598, 0xb08a5c], [0.706, 0x9b774b]] as const) k.use(S.wood, c, { wear: 0.25 }).box(s * x, Y0 + 0.387, MID, 0.102, 0.026, LEN - 0.08, { b: 0.005, div: 0.3 });
    k.use(S.wood, 0xa88152, { wear: 0.25 }).box(s * (x1 - 0.022), Y0 + 0.66, MID, 0.02, 0.085, LEN - 0.04, { b: 0.005, div: 0.3 });
    k.use(S.steel);
    for (const z of [ZF - 0.16, MID, ZR + 0.16]) for (const x of [0.598, 0.706]) k.lathe([s * x, Y0 + 0.4, z], [0, 1, 0], [[0.008, 0], [0.006, 0.002], [0, 0.003]], { seg: 7 });
  }
}

const scallop = (w: number, h: number): P2[] => {
  const pts: P2[] = [[-w / 2, 0], [-w / 2, -h * 0.45]];
  for (let i = 1; i < 7; i++) pts.push([-w / 2 + (i / 7) * w, -h * 0.45 - Math.sin((i / 7) * Math.PI) * h * 0.55]);
  pts.push([w / 2, -h * 0.45], [w / 2, 0]);
  return pts;
};

/** Hanging valance along an edge from `a` to `b`, outward normal to the right-hand side of a->b seen from above. */
function valance(k: Kit, a: V3, b: V3, n: number, h: number, colors: readonly number[]) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), w = L / n, yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    k.use(S.cloth, colors[i % colors.length]).push(a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t, 0, yaw).card(scallop(w, h), [0, 0, w, h], 0.001);
    k.push(0, 0, 0, 0, Math.PI).card(scallop(w, h), [0, 0, w, h], 0.001).pop().pop();
  }
}

/** Tier 2: striped circus canvas, rolled side curtains, padded seats. */
function padded(k: Kit, l: Loadout) {
  const x1 = uprightX(l) + 0.02, crown = 0.13, T = TEAM_PAINT[l.team];
  const f = ZF + 0.08, r = ZR - 0.08, ye = Y0 + EAVE;
  k.skin(sway).use(S.coat, 0xe9e6dc);
  posts(k, l, [ZF - 0.02, MID, ZR + 0.02], 0.0155, EAVE);
  k.pipe([[x1 - 0.015, ye, f - 0.02], [x1 - 0.015, ye, r + 0.02], [-x1 + 0.015, ye, r + 0.02], [-x1 + 0.015, ye, f - 0.02]], 0.0125, { loop: true, bend: 0.05 });
  // Hipped canvas, one strip per stripe.
  const at = (u: number, v: number, dy: number) => {
    const d = Math.min(1, Math.min(v, 1 - v) * 5), rise = crown * (1 - Math.abs(u) ** 2.2) * Math.sqrt(d * (2 - d));
    return new Vector3(u * x1, ye + 0.012 + rise + dy, f + (r - f) * v);
  };
  const strips = 11, N = 16;
  for (let i = 0; i < strips; i++) {
    const u0 = (i / strips) * 2 - 1, u1 = ((i + 1) / strips) * 2 - 1;
    const grid = (dy: number) => Array.from({ length: N + 1 }, (_, j) => [0, 0.5, 1].map((e) => at(u0 + (u1 - u0) * e, j / N, dy)));
    k.use(S.cloth, i % 2 ? 0xfaf6ea : T.hex).loft(grid(0), { open: true }).loft(grid(-0.004), { open: true, flip: true });
  }
  k.soft(SOFT.curtain, (p) => (ye - p.y) * 7);
  const h = 0.105, cols = [T.hex, 0xfaf6ea], y = ye + 0.012;
  valance(k, [x1, y, f], [x1, y, r], 12, h, cols);
  valance(k, [-x1, y, r], [-x1, y, f], 12, h, cols);
  valance(k, [x1, y, r], [-x1, y, r], 11, h, cols);
  valance(k, [-x1, y, f], [x1, y, f], 11, h, cols);
  k.soft(0);
  // Rolled-up rain curtains with their buckled ties.
  for (const s of SIDES) {
    const x = s * (x1 - 0.055), yy = ye - 0.055, spiral: P2[] = [];
    for (let i = 0; i < 14; i++) spiral.push([0.034 + 0.003 * Math.sin(i * 2.4), (i / 13) * (LEN - 0.12)]);
    k.use(S.cloth, 0xe6dfc8).lathe([x, yy, ZF - 0.06], [0, 0, -1], [[0, 0], ...spiral, [0, LEN - 0.12]], { seg: 14, crease: 1 });
    for (const z of [ZF - 0.22, ZF - 0.62, ZR + 0.62, ZR + 0.22]) k.use(S.leather, 0x5a3218).lathe([x, yy, z], [0, 0, -1], [[0.037, 0], [0.0395, 0.002], [0.0395, 0.022], [0.037, 0.024]], { seg: 14 }).use(S.gold).box(x - s * 0.001, yy - 0.039, z - 0.012, 0.018, 0.006, 0.026);
  }
  k.skin(null).on(B.body).use(S.steel);
  brackets(k, 0.75);
  for (const s of SIDES) {
    k.use(S.wood, 0x8a6038).box(s * 0.65, Y0 + 0.372, MID, 0.222, 0.02, LEN - 0.1, { b: 0.004 });
    for (let i = 0; i < 4; i++) {
      const w = (LEN - 0.12) / 4, z = ZF - 0.06 - w * (i + 0.5);
      k.use(S.leather, i % 2 ? 0xf0eadb : T.hex).box(s * 0.65, Y0 + 0.402, z, 0.224, 0.048, w - 0.006, { b: 0.017 });
      k.box(s * 0.754, Y0 + 0.62, z, 0.034, 0.2, w - 0.006, { b: 0.014 });
    }
    k.use(S.coat, 0xe9e6dc).cyl([s * 0.775, Y0 + 0.62, ZF - 0.02], [s * 0.775, Y0 + 0.62, ZR + 0.02], 0.0105, undefined, { seg: 8 });
  }
}

/** Tier 3: moulded roof with gold fringe, LEDs, sign and velvet. */
function vip(k: Kit, l: Loadout) {
  const x1 = uprightX(l) + 0.035, T = TEAM_PAINT[l.team], ye = Y0 + EAVE + 0.02;
  const f = ZF + 0.12, r = ZR - 0.1;
  k.skin(sway).use(S.chrome);
  posts(k, l, [ZF - 0.02, ZR + 0.02], 0.019, EAVE + 0.02);
  posts(k, l, [MID], 0.0125, EAVE + 0.02);
  for (const s of SIDES) for (const z of [ZF - 0.02, ZR + 0.02]) k.use(S.gold).lathe([s * uprightX(l), Y0 + 0.42, z], [0, 1, 0], [[0.02, 0], [0.027, 0.006], [0.027, 0.018], [0.02, 0.024]], { seg: 14 }).use(S.chrome);
  // Roof pan: rounded in plan, crowned in section.
  const ring = (grow: number, y: number) => rrect(2 * (x1 + grow), f - r + 2 * grow, 0.13, 5, 0, (f + r) / 2).map(([x, z]) => new Vector3(x, y, z));
  k.use(S.coat, 0xf7f2e4).loft([ring(-0.02, ye - 0.004), ring(0, ye), ring(0.006, ye + 0.03), ring(0, ye + 0.055)], {});
  k.use(S.gold).loft([ring(0.002, ye + 0.052), ring(0.012, ye + 0.058), ring(0.01, ye + 0.07), ring(-0.004, ye + 0.074)], {});
  const shell: Vector3[][] = [];
  for (let i = 0; i <= 6; i++) shell.push(ring(-0.006 - i * 0.085, ye + 0.072 + 0.075 * Math.sin((i / 6) * Math.PI * 0.5)));
  k.use(S.coat, T.hex).loft(shell, { cap1: true });
  k.use(S.gold).pipe([[0.27, ye + 0.151, MID + 0.4], [0.27, ye + 0.151, MID - 0.4], [-0.27, ye + 0.151, MID - 0.4], [-0.27, ye + 0.151, MID + 0.4]], 0.007, { loop: true, bend: 0.1, sides: 6 });
  // Crest on the roof: it is what the chase camera sees all day.
  k.use(S.gold).push(0, ye + 0.1475, MID, -Math.PI / 2, Math.PI).plate(rrect(0.5, 0.5, 0.05), 0.008, { b: 0.003 }).use(S.decal).card(rrect(0.47, 0.47, 0.04), decalRect('crest'), 0.0046).pop();
  // Quilted headliner with a glowing halo.
  k.use(S.leather, T.darkHex).push(0, ye - 0.002, MID + 0.01, Math.PI / 2).card(rrect(2 * x1 - 0.06, f - r - 0.06, 0.11, 5), [0, 0, 1.6, 1.8]).pop();
  k.use(S.lens, 0xffe9c0, { glow: GLOW.ledB }).pipe([[0.42, ye - 0.01, MID + 0.45], [0.42, ye - 0.01, MID - 0.45], [-0.42, ye - 0.01, MID - 0.45], [-0.42, ye - 0.01, MID + 0.45]], 0.009, { loop: true, bend: 0.12, sides: 6 });
  k.use(S.lens, 0xffffff, { glow: GLOW.ledA });
  k.pipe([[x1 + 0.006, ye + 0.016, f - 0.13], [x1 + 0.006, ye + 0.016, r + 0.13], [x1 - 0.1, ye + 0.016, r - 0.004], [-x1 + 0.1, ye + 0.016, r - 0.004], [-x1 - 0.006, ye + 0.016, r + 0.13], [-x1 - 0.006, ye + 0.016, f - 0.13], [-x1 + 0.1, ye + 0.016, f + 0.004], [x1 - 0.1, ye + 0.016, f + 0.004]], 0.0065, { loop: true, bend: 0.12, sides: 6 });
  // Sign boards over tail and brow.
  for (const [z, ry] of [[r - 0.012, Math.PI], [f + 0.012, 0]] as const) {
    k.push(0, ye + 0.052, z, 0, ry).use(S.gold).plate(rrect(0.78, 0.19, 0.05), 0.02, { b: 0.006 }).use(S.decal).card(rrect(0.75, 0.165, 0.04), decalRect('vip'), 0.0112).pop();
  }
  // Gold fringe.
  k.soft(SOFT.curtain, (p) => (ye - p.y) * 9).use(S.cloth, 0xf2b32c);
  const edge = ring(0.002, ye + 0.002);
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length], L = a.distanceTo(b), n = Math.max(1, Math.round(L / 0.026));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, len = 0.062 + 0.014 * Math.sin((i * 7 + j) * 0.9);
      const dx = ((b.x - a.x) / L) * 0.008, dz = ((b.z - a.z) / L) * 0.008;
      k.quad([x - dx, ye - len, z - dz], [x + dx, ye - len, z + dz], [x + dx * 1.25, ye, z + dz * 1.25], [x - dx * 1.25, ye, z - dz * 1.25], { two: true });
    }
  }
  k.soft(0);
  // Pennants on the four corners.
  for (const s of SIDES) for (const z of [f - 0.1, r + 0.1]) {
    const x = s * (x1 - 0.06), y = ye + 0.075;
    k.use(S.gold).cyl([x, y, z], [x, y + 0.3, z], 0.0045, 0.003, { seg: 6 }).ball(x, y + 0.305, z, 0.009, 0.009, 0.009, { seg: 8 });
    k.soft(SOFT.flag, (p) => (z - p.z) * 2).use(S.cloth, s * (z > MID ? 1 : -1) > 0 ? T.hex : 0xffc62e);
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6, t1 = (i + 1) / 6, h0 = 0.058 * (1 - t0), h1 = 0.058 * (1 - t1), c = y + 0.235;
      k.quad([x, c - h0, z - t0 * 0.24], [x, c - h1, z - t1 * 0.24], [x, c + h1, z - t1 * 0.24], [x, c + h0, z - t0 * 0.24], { two: true });
    }
    k.soft(0);
  }
  k.skin(null).on(B.body).use(S.chrome);
  brackets(k, 0.75);
  for (const s of SIDES) {
    k.use(S.gold).box(s * 0.65, Y0 + 0.368, MID, 0.226, 0.018, LEN - 0.08, { b: 0.005 });
    for (let i = 0; i < 3; i++) {
      const w = (LEN - 0.12) / 3, z = ZF - 0.06 - w * (i + 0.5);
      k.use(S.leather, T.darkHex).box(s * 0.65, Y0 + 0.406, z, 0.226, 0.058, w - 0.008, { b: 0.02 }).box(s * 0.75, Y0 + 0.64, z, 0.042, 0.26, w - 0.008, { b: 0.018 });
      k.use(S.gold);
      for (const dz of [-0.13, 0, 0.13]) for (const y of [0.57, 0.7]) k.lathe([s * 0.7295, Y0 + y, z + dz], [-s, 0, 0], [[0.009, 0], [0.006, 0.004], [0, 0.005]], { seg: 6, crease: 1.4 });
    }
    k.use(S.chrome).pipe([[s * 0.55, Y0 + 0.4, ZR + 0.05], [s * 0.55, Y0 + 0.6, ZR + 0.05], [s * 0.76, Y0 + 0.6, ZR + 0.05]], 0.0105, { bend: 0.06 });
    k.use(S.chrome).cyl([s * 0.778, Y0 + 0.78, ZF - 0.02], [s * 0.778, Y0 + 0.78, ZR + 0.02], 0.0115, undefined, { seg: 8 });
  }
}

export const CANOPY_PARTS: readonly Part[] = [
  {
    id: 'canopy', key: (l) => `${l.canopy}|${l.canopy ? l.team : ''}`,
    build(k, l) {
      k.into('roof').on(B.body);
      if (l.canopy === 1) tarp(k, l);
      else if (l.canopy === 2) padded(k, l);
      else if (l.canopy === 3) vip(k, l);
    },
  },
];
