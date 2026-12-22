/** Single-storey houses. Every function builds one site in its lot frame: z = 0 is the building line, -z the backyard. */
import type { Rng } from '../../core/rng';
import type { V3 } from '../../gfx/batcher';
import { antenna, cable, chair, clothesline, dish, downpipe, fringe, hammock, lamp, meter, plant, steps, tank } from './clutter';
import { closeFlush, crown, emblemOf, flankFront, homeFront, type HomeOpts, makeCrown, solidFlush, spread, teamColor, winOpts } from './fronts';
import { fence } from './fence';
import { archY, bx, face, type Hole, type Kit, leanTo, plate, rod, roofHip, roofX, roofZ, type RoofBox, seg, strip, surround, turned, wall } from './kit';
import { type DoorStyle, doorAt, gate, railing, windowAt } from './openings';
import { type Look, luma, makeLook, mix, shade } from './palette';
import { groundOf, type Site } from './site';

export const DOORS: DoorStyle[] = ['panel', 'panel', 'louver', 'iron', 'double'];

/** Overhead service drop from the facade to the utility pole. */
export function service(k: Kit, s: Site, x: number, y: number, z: number) {
  if (!s.pole || !s.rng.chance(0.55)) return;
  const [px, py, pz] = s.pole;
  if (Math.hypot(px - x, pz - z) > 19) return;
  bx(k.det, 'metalPaint', x - 0.03, x + 0.03, y - 0.35, y + 0.25, z, z + 0.06, 0x6a6e70, 'flrt');
  cable(k.det, [x, y + 0.2, z + 0.04], [px, py + 6.4, pz], 0.35 + s.rng.next() * 0.3);
}

/** Antennas and dishes for pitched roofs, water and washing for flat ones. */
export function roofLife(k: Kit, s: Site, y: number, flat: boolean, zb: number, zf: number, ridge = 0) {
  const rng = s.rng, w = s.W / 2 - 1.1;
  if (flat) {
    const tx = rng.range(-w, w), tz = zb + rng.range(1.4, Math.max(1.5, (zf - zb) * 0.55));
    if (rng.chance(0.8)) tank(k, tx, y, tz, rng.range(0.55, 0.78), rng.pick([0, 0.6, 1.1]), rng.chance(0.8) ? 0x2f7fd0 : 0xe8e4da);
    if (rng.chance(0.2)) dish(k, rng.range(-w, w), y, zf - rng.range(0.8, 2.5), rng.pick([0.9, 1.3, 1.9]), rng.range(-0.5, 0.5) - s.heading);
    if (rng.chance(0.35) && zf - zb > 6) {
      const z = (zb + zf) / 2 + rng.range(-1, 1.5), x = w * 0.95;
      for (const q of [-x, x]) k.det.tube('woodPainted', [q, y, z], [q, y + 2, z], 0.035, 4, { color: 0x7a5a3a });
      clothesline(k, rng, [-x, y + 1.95, z], [x, y + 1.95, z]);
    }
  } else if (rng.chance(0.22)) dish(k, rng.range(-w, w), ridge - 0.5, (zb + zf) / 2 + 0.8, rng.pick([0.8, 1.1]), rng.range(-0.5, 0.5) - s.heading);
  if (rng.chance(0.25)) antenna(k, rng, rng.range(-w, w), flat ? y : ridge - 0.25, (zb + zf) / 2, rng.range(1.6, 3));
}

const roofMat = (rng: Rng, lk: Look, tile = 0.7): Pick<RoofBox, 'mat' | 'color' | 'pitch'> => (rng.chance(tile) ? { mat: 'roofTile', color: lk.roof, pitch: rng.range(0.42, 0.55) } : { mat: 'zinc', color: lk.zinc, pitch: rng.range(0.24, 0.36) });

/** Side and back walls of a free-standing volume; the side facing a second street gets windows. */
function flanks(k: Kit, s: Site, x0: number, x1: number, zb: number, zf: number, low: number, y0: number, y1: number, mat: 'plaster' | 'woodPainted' | 'brick', color: number) {
  bx(k.base, mat, x0, x1, low, y1, zb, zf, color, 'k');
  for (const q of [-1, 1] as const) {
    if (s.corner !== q) { bx(k.base, mat, x0, x1, low, y1, zb, zf, color, q > 0 ? 'r' : 'l'); continue; }
    const L = zf - zb, n = Math.max(2, Math.round(L / 3.6)), o = winOpts(s.rng);
    k.push(q > 0 ? x1 : x0, 0, (zb + zf) / 2, (q * Math.PI) / 2);
    const holes: Hole[] = spread(s.rng, L, Array(n).fill(1.2)).map((x) => ({ x, y: y0 + 0.95, w: 1.2, h: 1.2 }));
    wall(k.base, mat, -L / 2, L / 2, low, y1, 0, holes, color, { jamb: s.look.trim });
    for (const h of holes) windowAt(k, s.rng, h, 0, s.look, { ...o, hood: false });
    k.pop();
  }
}

// ---------------------------------------------------------------- 1. painted timber house

export function timberHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, W = s.W, wood = 'woodPainted' as const;
  const pass = W > 8.2 ? rng.range(0.95, 1.5) : 0.3, ps = s.corner ? -s.corner : rng.sign();
  const x0 = -W / 2 + (ps < 0 ? pass : 0.16), x1 = W / 2 - (ps > 0 ? pass : 0.16), w = x1 - x0, xm = (x0 + x1) / 2;
  const fl = s.hi + rng.range(0.38, 0.62), front = -rng.range(1.35, 1.9), zw = front - rng.range(1.7, 2.1), zb = -s.D + rng.range(0.4, 1.6);
  const H = rng.range(2.75, 2.95), y1 = fl + H, low = s.lo - 1;
  const board = mix(lk.trim, 0xffffff, 0.3), stump = 0x6b5442;

  bx(k.base, 'concrete', x0 + 0.15, x1 - 0.15, low, fl - 0.1, zb + 0.15, zw - 0.1, 0x6f665a, 'flrk');
  bx(k.base, wood, x0, x1, fl - 0.14, fl, zw, front, 0x9a6b42, 'flrtb');
  flanks(k, s, x0, x1, zb, zw, fl - 0.12, fl, y1, wood, lk.wall);
  const nd = w > 6.6 ? 'WDW' : rng.pick(['DW', 'WD']);
  const xs = spread(rng, w, [...nd].map((c) => (c === 'D' ? 0.95 : 1.15))).map((x) => x + xm);
  const holes: Hole[] = [...nd].map((c, i) => (c === 'D' ? { x: xs[i], y: fl, w: 0.95, h: 2.12 } : { x: xs[i], y: fl + 0.9, w: 1.15, h: 1.2 }));
  wall(k.base, wood, x0, x1, fl, y1, zw, holes, lk.wall, { depth: 0.1, jamb: board, band: rng.chance(0.4) ? { h: fl + 0.85, color: lk.base } : undefined });
  const win = { style: rng.pick(['louver', 'louver', 'casement', 'closed'] as const), trim: 0.06, flowers: rng.chance(0.3) };
  const door = holes.find((h) => h.w < 1)!;
  holes.forEach((h) => (h === door ? doorAt(k, rng, h, zw, lk, rng.pick(['panel', 'louver']), 0.1) : windowAt(k, rng, h, zw, lk, win, 0.1)));
  for (const x of [x0 + 0.06, x1 - 0.06]) rod(k.det, wood, x, fl, x, y1, zw, 0.075, 0.035, board);
  lamp(k, door.x + 0.75, fl + 1.8, zw);

  // Roof: gable to the street with a lower veranda, broken long slope, or one big hip.
  const kind = rng.int(0, 2), rm = roofMat(rng, lk, 0.5), ol = ps < 0 ? 0.4 : 0.14, or = ps > 0 ? 0.4 : 0.14;
  const eave = front + 0.36;
  let ye: number, ridge: number;
  const gc = rng.chance(0.5) ? lk.wall : rng.chance(0.5) ? lk.accent : shade(lk.wall, 0.08);
  if (kind === 2) {
    ye = y1 - rm.pitch * 0.45;
    ridge = roofHip(k.base, { ...rm, x0, x1, zb, zf: front, y: y1, of: 0.45, ob: 0.35, ol, or });
  } else {
    ye = y1 - 0.5;
    const r: RoofBox = { ...rm, x0, x1, zb, zf: zw, y: y1, of: kind ? 0.02 : 0.4, ob: 0.35, ol, or, gable: wood, gableColor: gc, sideMat: wood, sideColor: lk.wall };
    if (kind === 0) {
      r.pitch = rm.mat === 'zinc' ? rng.range(0.42, 0.55) : rng.range(0.58, 0.78);
      ridge = roofZ(k.base, r);
      const zf = zw + 0.41, pl = r.pitch;
      for (const q of [-1, 1]) rod(k.det, wood, q > 0 ? x1 + or : x0 - ol, y1 - pl * (q > 0 ? or : ol) - 0.06, xm, ridge - 0.06, zf, 0.1, 0.03, board);
      const vy = y1 + (ridge - y1) * 0.4;
      if (rng.chance(0.5)) plate(k.det, wood, emblemOf(lk), xm, vy, zw, 0.62, 0.62, 0.05, teamColor(lk));
      else { plate(k.det, wood, 'diamond', xm, vy, zw, 0.7, 0.7, 0.04, board); for (let i = -2; i < 3; i++) rod(k.det, wood, xm - 0.22 + Math.abs(i) * 0.07, vy + i * 0.085, xm + 0.22 - Math.abs(i) * 0.07, vy + i * 0.085, zw + 0.04, 0.026, 0.02, lk.accent); }
    } else ridge = roofX(k.base, r);
    leanTo(k.base, rm.mat, x0 - ol, x1 + or, zw, y1 - (kind ? 0 : 0.03), eave, ye, rm.color);
  }
  fringe(k.det, x0 - ol, x1 + or, ye - 0.09, eave + 0.012, 0.3, board, rng.int(0, 1));

  // Turned posts, balustrade and stairs at the door bay.
  const n = Math.max(3, Math.round(w / 2.3) + 1), pz = front - 0.1, pt = kind === 2 ? y1 - 0.2 : ye + 0.02;
  const px = Array.from({ length: n }, (_, i) => x0 + 0.1 + ((w - 0.2) * i) / (n - 1));
  let bay = 0;
  for (let i = 0; i < n - 1; i++) if (door.x > px[i] && door.x <= px[i + 1]) bay = i;
  const style = rng.int(0, 2), pc = rng.chance(0.65) ? board : lk.accent;
  for (const x of px) {
    turned(k.base, wood, 'post', x, fl, pz, 0.085, pt - fl, pc);
    bx(k.base, 'concrete', x - 0.12, x + 0.12, low, fl - 0.14, pz - 0.12, pz + 0.08, stump, 'flr');
    if (kind !== 1) for (const q of [-1, 1]) if (x + q * 0.45 > x0 && x + q * 0.45 < x1) rod(k.det, wood, x + q * 0.05, pt - 0.5, x + q * 0.42, pt - 0.06, pz, 0.035, 0.03, pc);
  }
  for (let i = 0; i < n - 1; i++) {
    if (i === bay) continue;
    const a = px[i] + 0.08, c = px[i + 1] - 0.08;
    bx(k.base, wood, a, c, fl + 0.82, fl + 0.9, pz - 0.045, pz + 0.045, pc, 'fktb');
    bx(k.det, wood, a, c, fl + 0.12, fl + 0.19, pz - 0.03, pz + 0.03, pc, 'fkt');
    if (style === 0) for (const [p, q] of [[0.19, 0.82], [0.82, 0.19]]) rod(k.det, wood, a, fl + p, c, fl + q, pz, 0.03, 0.03, pc);
    else for (let j = 1, m = Math.round((c - a) / 0.26); j < m; j++) { const x = a + ((c - a) * j) / m; strip(k.det, wood, x, fl + 0.19, x, fl + 0.82, pz + 0.01, style === 1 ? 0.05 : 0.022, style === 1 && j % 2 ? lk.accent : pc); }
  }
  const sx = (px[bay] + px[bay + 1]) / 2, gy = groundOf(s, sx, front + 0.4), ns = Math.ceil((fl - gy) / 0.19);
  for (let i = 0; i < ns; i++) bx(k.base, wood, sx - 0.6, sx + 0.6, i ? gy + (i * (fl - gy)) / ns : gy - 0.4, gy + ((i + 1) * (fl - gy)) / ns - 0.02, front, front + (ns - i - 0.98) * 0.27, 0xa9784c, 'flrt');
  bx(k.base, 'concrete', sx - 0.5, sx + 0.5, gy - 0.4, groundOf(s, sx, -0.3) + 0.03, front + 0.9, -0.02, 0xcfc6b6, 'flrt');

  // Veranda life.
  if (n > 3 && rng.chance(0.75)) {
    const b = bay === 0 ? n - 2 : 0;
    hammock(k.det, [px[b] + 0.1, fl + 1.75, pz - 0.35], [px[b + 1] - 0.05, fl + 1.75, zw + 0.35], 0.95, rng.pick([[0xd7141a, 0xfff6e6], [0x0f4fc4, 0xfff6e6], [0xffc21c, 0x1f9a5a], [0xff7a1c, 0x7a1f5c]] as [number, number][]));
  }
  if (rng.chance(0.6)) chair(k, door.x + (door.x > xm ? -1.1 : 1.1), fl, zw + 0.45, rng.range(-0.4, 0.4), rng.pick([0xffffff, 0xf4f0e2, 0x2f7fb8]));
  for (let i = 0; i < 2; i++) if (rng.chance(0.7)) plant(k, rng, rng.range(x0 + 0.4, x1 - 0.4), fl, zw + 0.3 + rng.next() * 0.2, rng.range(0.7, 1.1));
  bx(k.det, 'fabric', door.x - 0.35, door.x + 0.35, fl, fl + 0.02, zw + 0.03, zw + 0.4, rng.pick([0x7a3a1c, 0xa3271a, 0x1f6b50]), 't');
  if (pass > 0.9) {
    const a = ps > 0 ? x1 : -W / 2, y = groundOf(s, a + pass / 2, zw);
    bx(k.base, wood, a, a + pass, y - 0.3, y + 2.05, zw - 0.08, zw - 0.03, mix(lk.accent, 0x6b4a2c, 0.35), 'ft');
  }
  roofLife(k, s, 0, false, zb, zw, ridge);
  service(k, s, x0 + 0.2, ye - 0.35, front + 0.02);
  const gx = Math.min(W / 2 - 0.9, Math.max(-W / 2 + 0.9, sx));
  fence(k, s, rng.pick(['picket', 'picket', 'solid', 'baluster']), rng.range(0.9, 1.15), [{ x: gx, w: 1.05 }]);
  k.solid(xm, s.lo - 0.5, (zb + front) / 2, w, y1 - s.lo + 0.5, front - zb);
}

// ---------------------------------------------------------------- 2. masonry house behind an arcade

export function archHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, W = s.W, L = W;
  const garden = s.corner || rng.chance(0.45), zf = garden ? -rng.range(0.9, 1.4) : 0;
  const fl = (garden ? s.hi : Math.max(s.fhi, s.hi - 0.15)) + rng.range(0.1, 0.24), depth = rng.range(1.9, 2.3), zw = zf - depth, zb = -s.D + rng.range(0, 1.5);
  const low = s.lo - 1, y1 = fl + rng.range(2.95, 3.15);
  const n = L < 7 ? 2 : L < 10.4 ? 3 : 4, pier = rng.range(0.42, 0.55), w = (L - pier * (n + 1)) / n, enter = rng.int(0, n - 1);
  const rise = Math.min(w / 2, rng.pick([0.42, 0.7, 0.95])), spring = 2.55 - rise * 0.75;
  const holes: Hole[] = Array.from({ length: n }, (_, i) => {
    const y = i === enter ? fl : fl + 0.78;
    return { x: -L / 2 + pier + w / 2 + i * (w + pier), y, w, h: fl + spring - y, arch: rise };
  });
  wall(k.base, 'plaster', -L / 2, L / 2, low, y1, zf, holes, lk.wall, { depth: 0.24, jamb: lk.trim, band: { h: fl + 0.78, color: lk.base } });
  for (const h of holes) {
    surround(k.det, 'plaster', h, zf, lk.trim, 0.085, 0.05, h !== holes[enter]);
    const t = h.y + h.h, z = zf - 0.1, a = h.x - w / 2, c = h.x + w / 2;
    if (h === holes[enter]) gate(k, a + 0.03, c - 0.03, h.y + 0.03, t, z, lk, 0, rng.pick([0, 0.85]));
    else for (let i = 1, m = Math.round(w / 0.28); i < m; i++) { const x = a + (w * i) / m; strip(k.det, 'metalPaint', x, h.y, x, archY(h, x - h.x), z, 0.014, lk.iron); }
    if (h !== holes[enter]) for (const f of [0.25, 0.8]) strip(k.det, 'metalPaint', a, h.y + h.h * f, c, h.y + h.h * f, z, 0.016, lk.iron);
    else for (let i = 1; i < 6; i++) { const q = (i / 6) * Math.PI; strip(k.det, 'metalPaint', h.x, t, h.x + (Math.cos(q) * w) / 2, t + Math.sin(q) * rise, z, 0.014, lk.iron); }
  }
  // Porch interior.
  const inner = luma(lk.wall) > 0.7 ? mix(lk.wall, lk.base, 0.25) : mix(lk.wall, 0xffffff, 0.55);
  k.base.quad('plaster', [-L / 2 + 0.16, fl, zf - 0.2], [-L / 2 + 0.16, fl, zw], [-L / 2 + 0.16, y1, zw], [-L / 2 + 0.16, y1, zf - 0.2], { color: inner });
  k.base.quad('plaster', [L / 2 - 0.16, fl, zw], [L / 2 - 0.16, fl, zf - 0.2], [L / 2 - 0.16, y1, zf - 0.2], [L / 2 - 0.16, y1, zw], { color: inner });
  bx(k.base, 'tileWall', -L / 2, L / 2, fl - 0.05, fl, zw, zf - 0.02, rng.pick([0xd9b48a, 0xc98a6a, 0xe6dfd0, 0xb85a3c]), 't');
  const pat = L > 8.5 ? 'WDW' : 'DW', dx = holes[enter].x;
  const xs = spread(rng, L - 0.4, [...pat].map((c) => (c === 'D' ? 0.95 : 1.3)));
  const hs: Hole[] = [...pat].map((c, i) => (c === 'D' ? { x: xs[i], y: fl, w: 0.95, h: 2.12 } : { x: xs[i], y: fl + 0.95, w: 1.3, h: 1.2 }));
  wall(k.base, 'plaster', -L / 2 + 0.16, L / 2 - 0.16, fl, y1, zw, hs, inner, { jamb: lk.trim });
  const win = winOpts(rng);
  for (const h of hs) h.w < 1 ? doorAt(k, rng, h, zw, lk, rng.pick(DOORS)) : windowAt(k, rng, h, zw, lk, { ...win, hood: false, flowers: false });
  flanks(k, s, -L / 2, L / 2, zb, zf, low, fl, y1, lk.sideMat as 'plaster', lk.side);

  const rm = roofMat(rng, lk, 0.9), side = s.corner ? 0.35 : 0.02, r: RoofBox = { ...rm, x0: -L / 2, x1: L / 2, zb, zf, y: y1, of: 0.45, ob: 0.35, ol: s.corner < 0 ? side : 0.02, or: s.corner > 0 ? side : 0.02, gable: 'plaster', gableColor: lk.wall, sideMat: lk.sideMat, sideColor: lk.side };
  const kind = rng.int(0, 2);
  const ridge = kind === 0 ? roofHip(k.base, r) : kind === 1 ? roofX(k.base, r, 1) : roofZ(k.base, { ...r, pitch: Math.min(0.5, r.pitch), ol: r.ol, or: r.or });
  if (kind === 2) {
    const vy = y1 + (ridge - y1) * 0.42;
    plate(k.det, 'plaster', 'disc', 0, vy, zf, 0.95, 0.95, 0.05, lk.trim);
    plate(k.det, 'plaster', emblemOf(lk), 0, vy, zf + 0.05, 0.6, 0.6, 0.04, teamColor(lk));
  } else bx(k.det, 'metalPaint', -L / 2, L / 2, y1 - r.pitch * 0.45 - 0.14, y1 - r.pitch * 0.45 - 0.02, zf + 0.44, zf + 0.55, lk.trim, 'fb');
  bx(k.base, 'plaster', -L / 2, L / 2, y1 - 0.22, y1, zf, zf + 0.12, lk.trim, 'fblr');

  lamp(k, hs.find((h) => h.w < 1)!.x + 0.72, fl + 1.8, zw);
  if (rng.chance(0.6)) { const h = holes[(enter + 1) % n]; hammock(k.det, [h.x - w * 0.5, fl + 1.8, zf - 0.55], [h.x + w * 0.5, fl + 1.8, zw + 0.5], 0.9, [rng.pick([0xd7141a, 0x1f6be0, 0x1f9a5a, 0xff7a1c]), 0xfff6e6]); }
  for (let i = 0; i < 2; i++) plant(k, rng, rng.range(-L / 2 + 0.6, L / 2 - 0.6), fl, zw + 0.35, rng.range(0.8, 1.2));
  roofLife(k, s, 0, false, zb, zf, ridge);
  meter(k, -L / 2 + 0.22, fl + 1.1, zf, y1 - 0.2);
  downpipe(k, L / 2 - 0.12, s.lo, y1 - 0.2, zf, lk.trim);
  service(k, s, -L / 2 + 0.22, y1 - 0.4, zf);
  if (garden) {
    const gy = groundOf(s, dx, zf + 0.5);
    steps(k, dx, Math.min(1.6, w), gy, fl, zf);
    fence(k, s, rng.pick(['grille', 'grille', 'baluster', 'solid']), rng.range(1.05, 1.6), [{ x: Math.max(-L / 2 + 0.85, Math.min(L / 2 - 0.85, dx)), w: 1.05 }]);
  } else { const gy = groundOf(s, dx, 0.2); if (fl - gy > 0.08) steps(k, dx, w, gy, fl, 0); }
  k.solid(0, s.lo - 0.5, (zb + zf) / 2, L, y1 - s.lo + 0.5, zf - zb);
}

// ---------------------------------------------------------------- 3. row house with a shaped parapet

export function rowHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, low = s.lo - 1;
  const fl = s.fhi + rng.range(0.12, 0.34), split = !s.corner && s.W > 9.6 && rng.chance(0.8);
  const tall = rng.chance(0.4), top = fl + (tall ? rng.range(3.9, 4.3) : rng.range(3.35, 3.7));
  const make = (): HomeOpts => ({ y0: fl, y1: top, low, win: winOpts(rng), door: rng.pick(DOORS), tall, arch: tall && rng.chance(0.6) ? 0.45 : 0, band: rng.chance(0.75), garage: !tall && !split && s.W > 7 && rng.chance(0.4), mat: rng.chance(0.14) ? 'tileWall' : 'plaster' });
  if (split) {
    const m = rng.range(-0.6, 0.6), b2 = makeLook(rng, lk.team, [lk.wall]);
    [[-s.W / 2, m, lk], [m, s.W / 2, b2]].forEach((q) => {
      const g = seg(q[0] as number, 0, q[1] as number, 0), l = q[2] as Look, dy = rng.range(-0.12, 0.3);
      k.onSeg(g);
      homeFront(k, s, g, { ...make(), y1: top + dy }, l);
      crown(k, g, top + dy, makeCrown(rng, l), l, true);
      for (const e of [-1, 1]) bx(k.det, 'plaster', e > 0 ? g.len / 2 - 0.24 : -g.len / 2, e > 0 ? g.len / 2 : -g.len / 2 + 0.24, fl, top + dy - 0.14, 0, 0.055, l.trim, 'flr');
      meter(k, g.len / 2 - 0.4, fl + 1.15, 0.05, top - 0.2);
      k.pop();
    });
  } else {
    const o = make(), c = makeCrown(rng, lk);
    s.segs.forEach((g, i) => {
      k.onSeg(g);
      if (i === s.front) homeFront(k, s, g, o);
      else if (g.len < 4.4) homeFront(k, s, g, { ...o, garage: false, pattern: 'D', win: { ...o.win, hood: true } });
      else flankFront(k, s, g, o, true);
      crown(k, g, top, c, lk, i === s.front || g.len > 6);
      if (i === s.front) meter(k, -g.len / 2 + 0.28, fl + 1.15, 0, top - 0.2);
      k.pop();
    });
  }
  closeFlush(k, s, top - 0.32, low, rng.chance(0.6) ? 'zinc' : 'slab');
  roofLife(k, s, top - 0.3, true, -s.D, 0);
  service(k, s, s.W / 2 - 0.4, top - 0.35, 0);
  solidFlush(k, s, top + 0.6);
}

// ---------------------------------------------------------------- 4. colonial row house with a tiled eave over the pavement

export function eaveHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, low = s.lo - 1, L = s.W, fl = s.fhi + rng.range(0.12, 0.3), tall = rng.chance(0.35), y1 = fl + (tall ? 3.55 : 3.05), zb = -s.D;
  const g = s.segs[s.front];
  homeFront(k, s, g, { y0: fl, y1, low, win: winOpts(rng), door: rng.pick(DOORS), tall, arch: tall ? 0.4 : 0, band: rng.chance(0.8), garage: !tall && L > 7.5 && rng.chance(0.5) });
  bx(k.base, lk.sideMat, -L / 2, L / 2, low, y1, zb, 0, lk.side, 'lrk');
  const rm = roofMat(rng, lk, 0.92);
  const ridge = roofX(k.base, { ...rm, x0: -L / 2, x1: L / 2, zb, zf: 0, y: y1, of: 0.55, ob: 0.35, gable: lk.sideMat, gableColor: lk.side });
  bx(k.base, 'plaster', -L / 2, L / 2, y1 - 0.24, y1 - 0.06, 0, 0.16, lk.trim, 'fblr');
  for (let i = 0, n = Math.round(L / 0.85); i <= n; i++) { const x = -L / 2 + 0.08 + ((L - 0.16) * i) / n; bx(k.det, 'woodPainted', x - 0.035, x + 0.035, y1 - 0.26, y1 - 0.14, 0.1, 0.5, 0x7a4f2c, 'flrb'); }
  for (const e of [-1, 1]) bx(k.det, 'plaster', e > 0 ? L / 2 - 0.26 : -L / 2, e > 0 ? L / 2 : -L / 2 + 0.26, fl, y1 - 0.24, 0, 0.055, lk.trim, 'flr');
  meter(k, L / 2 - 0.5, fl + 1.1, 0, y1 - 0.25);
  downpipe(k, -L / 2 + 0.36, s.lo, y1 - 0.2, 0, lk.trim);
  roofLife(k, s, 0, false, zb, 0, ridge);
  service(k, s, L / 2 - 0.3, y1 - 0.35, 0.02);
  k.solid(0, s.lo - 0.5, zb / 2, L, y1 - s.lo + 0.5, -zb);
}

// ---------------------------------------------------------------- 5. unfinished brick house ("puxadinho")

const BRICKS = [0xffffff, 0xf7ddcc, 0xe8c4b0, 0xffe8d8];

function rebar(k: Kit, rng: Rng, x: number, y: number, z: number) {
  for (const [a, c] of [[-0.06, -0.06], [0.06, 0], [-0.03, 0.06]]) k.det.tube('metalPaint', [x + a, y, z + c], [x + a + rng.range(-0.07, 0.07), y + rng.range(0.4, 0.85), z + c + rng.range(-0.05, 0.05)], 0.011, 3, { color: 0x8a4a2c });
}

export function rawHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, low = s.lo - 1, fl = s.fhi + rng.range(0.08, 0.26), h1 = 2.9, y1 = fl + h1, bc = rng.pick(BRICKS), slab = 0xb9b2a6;
  const painted = rng.chance(0.55), D = s.D, W = s.W;
  s.segs.forEach((g, i) => {
    k.onSeg(g);
    const o: HomeOpts = { y0: fl, y1: y1 - 0.02, low, win: { style: rng.pick(['slide', 'grid', 'closed']), grille: rng.int(0, 4), trim: painted ? 0.05 : 0 }, door: rng.pick(['iron', 'panel']), band: painted, garage: rng.chance(0.4), mat: painted ? 'plaster' : 'brick', bare: !painted };
    const l = painted ? lk : { ...lk, wall: bc };
    if (i === s.front) homeFront(k, s, g, o, l);
    else homeFront(k, s, g, { ...o, garage: false, pattern: g.len < 4.4 ? 'W' : 'WW' }, l);
    bx(k.base, 'concrete', -g.len / 2, g.len / 2, y1 - 0.02, y1 + 0.2, 0, 0.09, slab, 'flrtb');
    if (!painted) for (const e of [-1, 1]) bx(k.base, 'concrete', e * (g.len / 2 - 0.12) - 0.12, e * (g.len / 2 - 0.12) + 0.12, low, y1, 0, 0.04, slab, 'flr');
    k.pop();
  });
  for (const g of s.blind) { k.onSeg(g); face(k.base, 'brick', -g.len / 2, g.len / 2, low, y1 + 0.2, 0, bc); k.pop(); }
  k.base.poly('concrete', s.ring, y1 + 0.2, { color: slab });
  // Upper floor in progress: walls of uneven height at the back, open slab in front.
  const y2 = y1 + 0.2, zf = -rng.range(0.2, D * 0.42), zb = -D + 0.02, done = rng.chance(0.5), top = y2 + (done ? 2.6 : rng.range(1.1, 1.9)), x0 = -W / 2 + 0.02, x1 = W / 2 - 0.02;
  const holes: Hole[] = spread(rng, W, W > 8 ? [1.2, 0.95, 1.2] : [1.2, 0.95]).map((x, i) => (i === 1 ? { x, y: y2, w: 0.95, h: Math.min(2.1, top - y2 - 0.05) } : { x, y: y2 + 0.9, w: 1.2, h: Math.min(1.1, Math.max(0.15, top - y2 - 0.95)) }));
  wall(k.base, 'brick', x0, x1, y2, top, zf, holes, bc, { depth: 0.14 });
  for (const h of holes) face(k.base, 'plaster', h.x - h.w / 2, h.x + h.w / 2, h.y, h.y + h.h, zf - 0.9, 0x2b2622);
  bx(k.base, 'brick', x0, x1, y2, top, zb, zf, bc, 'lrk');
  if (done) {
    leanTo(k.base, 'zinc', x0 - 0.1, x1 + 0.1, zb - 0.2, top + 0.75, zf + 0.6, top + 0.08, lk.zinc);
    for (const [q, m] of [[x0, -1], [x1, 1]] as const) { const p: [V3, V3, V3] = [[q, top, zb], [q, top, zf], [q, top + 0.66, zb]]; k.base.triangle('brick', ...(m < 0 ? p : ([p[1], p[0], p[2]] as [V3, V3, V3])), { color: bc }); }
  } else {
    k.base.quad('concrete', [x0, top - 0.02, zf], [x1, top - 0.02, zf], [x1, top - 0.02, zb], [x0, top - 0.02, zb], { color: 0xa8a094 });
    for (let i = 0; i < 4; i++) { const a = rng.range(x0, x1 - 1.6); bx(k.base, 'brick', a, a + rng.range(0.6, 1.5), top - 0.02, top + rng.range(0.15, 0.5), i % 2 ? zf - 0.14 : zb, i % 2 ? zf : zb + 0.14, bc, 'flrkt'); }
  }
  const nc = Math.max(2, Math.round(W / 3.4));
  for (let i = 0; i <= nc; i++) {
    const x = x0 + 0.13 + ((x1 - x0 - 0.26) * i) / nc;
    for (const z of [zf - 0.09, -0.16]) {
      const front = z > zf, t = front ? y2 + rng.range(0.25, 0.9) : done ? top : top + rng.range(0.1, 0.5);
      if (front && zf > -1) continue;
      bx(k.base, 'concrete', x - 0.12, x + 0.12, y2, t, z - 0.12, z + 0.12, slab, 'flrkt');
      if (front || !done) rebar(k, rng, x, t, z);
    }
  }
  if (zf < -2.4) {
    if (rng.chance(0.75)) clothesline(k, rng, [x0 + 0.4, y2 + 1.6, zf * 0.5], [x1 - 0.4, y2 + 1.6, zf * 0.5]);
    for (const q of [x0 + 0.4, x1 - 0.4]) k.det.tube('metalPaint', [q, y2, zf * 0.5], [q, y2 + 1.62, zf * 0.5], 0.03, 4, { color: 0x8a4a2c });
    for (let i = 0; i < 3; i++) bx(k.base, 'brick', x1 - 1.5 + i * 0.1, x1 - 0.5 - i * 0.12, y2 + i * 0.2, y2 + 0.2 + i * 0.2, -1.3, -0.7, bc, 'flrkt');
    railing(k.det, x0 + 0.3, x1 - 0.3, y2, 0.95, -0.16, lk.iron, 0);
  }
  tank(k, rng.range(x0 + 1, x1 - 1), done ? top + 0.35 : top, zb + 1.2, 0.68, done ? 0.5 : 0.8);
  if (rng.chance(0.4)) {
    const a = W / 2 - 1.1, z = 0.62;
    k.solid(a + 0.21, groundOf(s, a, z) - 0.2, 0.36, 0.5, 2, 0.66);
    for (const q of [0, 0.42]) k.det.tube('woodPainted', [a + q, groundOf(s, a, z), z], [a + q, y1 + 0.7, 0.1], 0.03, 4, { color: 0xb8854a });
    for (let i = 1; i < 9; i++) { const t = i / 9; k.det.tube('woodPainted', [a, groundOf(s, a, z) * (1 - t) + (y1 + 0.7) * t, z - 0.52 * t], [a + 0.42, groundOf(s, a, z) * (1 - t) + (y1 + 0.7) * t, z - 0.52 * t], 0.02, 4, { color: 0xb8854a }); }
  }
  meter(k, -W / 2 + 0.5, fl + 1.1, 0.02, y1);
  service(k, s, -W / 2 + 0.5, y1 - 0.1, 0.09);
  antenna(k, rng, 0, done ? top + 0.5 : top, zb + 2, 2.4);
  solidFlush(k, s, y2);
}

// ---------------------------------------------------------------- 6. house behind a gated yard

export function gatedHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, W = s.W, x0 = -W / 2, x1 = W / 2, low = s.lo - 1, zs = -rng.range(3, 4), zb = -s.D;
  const fl = s.hi + rng.range(0.06, 0.2), y1 = fl + rng.range(2.85, 3.05), c = s.corner ? -s.corner : rng.sign(), cw = Math.min(3.1, W * 0.42);
  // Carport side [ca, cb], porch side [pa, pb].
  const [ca, cb] = c > 0 ? [x1 - cw, x1] : [x0, x0 + cw], [pa, pb] = c > 0 ? [x0, x1 - cw] : [x0 + cw, x1], pm = (pa + pb) / 2, pw = pb - pa;
  const tile = rng.pick([0xd9b48a, 0xc98a6a, 0xe6dfd0, 0xa8c4c8, 0xb85a3c]);
  bx(k.base, 'tileWall', x0, x1, low, fl, zs, -0.16, tile, 'ft');
  const dx = pm + rng.sign() * pw * 0.27, wx = pm - (dx - pm);
  const holes: Hole[] = [{ x: dx, y: fl, w: 0.95, h: 2.12 }, { x: wx, y: fl + 0.85, w: Math.min(1.6, pw * 0.42), h: 1.3 }, { x: (ca + cb) / 2, y: fl, w: cw - 0.7, h: 2.3 }];
  wall(k.base, 'plaster', x0, x1, fl, y1, zs, holes, lk.wall, { jamb: lk.trim, band: rng.chance(0.6) ? { h: fl + 0.9, color: lk.base } : undefined });
  doorAt(k, rng, holes[0], zs, lk, rng.pick(DOORS));
  windowAt(k, rng, holes[1], zs, lk, { ...winOpts(rng), flowers: false });
  if (rng.chance(0.5)) doorAt(k, rng, { ...holes[2], h: 2.12 }, zs, lk, 'iron');
  else { face(k.base, 'plaster', holes[2].x - holes[2].w / 2, holes[2].x + holes[2].w / 2, fl, fl + 2.3, zs - 1.2, 0x3a332c); face(k.base, 'plaster', holes[2].x - holes[2].w / 2, holes[2].x + holes[2].w / 2, fl + 2.1, fl + 2.3, zs - 0.13, lk.accent); }
  flanks(k, s, x0, x1, zb, zs, low, fl, y1, lk.sideMat as 'plaster', lk.side);
  for (const q of [-1, 1] as const) if (s.corner !== q) bx(k.base, 'plaster', q > 0 ? x1 - 0.14 : x0, q > 0 ? x1 : x0 + 0.14, low, fl + 2, zs, -0.16, mix(lk.wall, 0xffffff, 0.25), 'lrt');

  const rm = roofMat(rng, lk, 0.85), main: RoofBox = { ...rm, x0, x1, zb, zf: zs, y: y1, of: 0.35, ob: 0.3, ol: s.corner < 0 ? 0.35 : 0.02, or: s.corner > 0 ? 0.35 : 0.02, gable: lk.sideMat, gableColor: lk.side };
  const ridge = rng.chance(0.6) ? roofX(k.base, main, 0.6) : roofHip(k.base, main);
  // Porch: small gable or lean-to on columns.
  const pf = -rng.range(0.9, 1.3), py = fl + 2.5, col = lk.trim;
  if (rng.chance(0.55)) {
    const r = roofZ(k.base, { ...rm, x0: pa + 0.15, x1: pb - 0.15, zb: zs - 1.5, zf: pf, y: py, of: 0.35, ob: 0, ol: 0.1, or: 0.1, gable: 'plaster', gableColor: lk.wall, sideColor: lk.wall });
    bx(k.base, 'plaster', pa + 0.15, pb - 0.15, py - 0.26, py, pf - 0.16, pf, lk.trim, 'fkb');
    plate(k.det, 'plaster', emblemOf(lk), pm, py + (r - py) * 0.38, pf, 0.52, 0.52, 0.05, teamColor(lk));
    for (const q of [-1, 1]) rod(k.det, 'plaster', q > 0 ? pb - 0.05 : pa + 0.05, py - 0.06, pm, r - 0.07, pf + 0.35, 0.085, 0.03, lk.trim);
  } else { leanTo(k.base, rm.mat, pa, pb, zs, py + 0.42, pf + 0.35, py - 0.12, rm.color); bx(k.base, 'plaster', pa, pb, py - 0.32, py - 0.1, pf - 0.14, pf, lk.trim, 'fkb'); }
  for (const x of pw > 4.4 ? [pa + 0.32, pm, pb - 0.32] : [pa + 0.32, pb - 0.32]) turned(k.base, 'plaster', 'column', x, fl, pf - 0.08, 0.13, 2.26, col);
  // Carport slab on slim posts.
  const cy = fl + rng.range(2.35, 2.5);
  bx(k.base, 'plaster', ca, cb, cy, cy + 0.2, zs, -0.35, lk.base, 'flrtb', 'concrete', 0xb9b2a6);
  for (const x of [ca + 0.12, cb - 0.12]) bx(k.base, 'plaster', x - 0.09, x + 0.09, fl, cy, -0.62, -0.44, col, 'flrk');
  if (rng.chance(0.3)) tank(k, (ca + cb) / 2, cy + 0.2, zs + 1, 0.6, 0);
  if (rng.chance(0.5)) hammock(k.det, [ca + 0.2, fl + 1.8, zs + 0.8], [cb - 0.2, fl + 1.8, -0.9], 0.95, [rng.pick([0xd7141a, 0x1f6be0, 0x1f9a5a, 0xffc21c]), 0xfff6e6]);
  if (rng.chance(0.6)) chair(k, pm, fl, zs + 0.7, rng.range(-0.5, 0.5), 0xfffdf4);
  for (let i = 0; i < 2; i++) plant(k, rng, rng.range(pa + 0.4, pb - 0.4), fl, zs + rng.range(0.3, 0.5), rng.range(0.9, 1.4));
  lamp(k, dx + (dx < pm ? 0.72 : -0.72), fl + 1.85, zs);
  roofLife(k, s, 0, false, zb, zs, ridge);
  service(k, s, c > 0 ? x1 - 0.12 : x0 + 0.12, cy, -0.42);
  fence(k, s, rng.pick(['grille', 'grille', 'grille', 'solid', 'baluster']), rng.range(1.5, 2), [{ x: (ca + cb) / 2 - c * 0.12, w: cw - 0.66 }, { x: Math.max(x0 + 0.85, Math.min(x1 - 0.85, dx)), w: 1.05 }]);
  k.solid(0, s.lo - 0.5, (zb + zs) / 2, W, y1 - s.lo + 0.5, zs - zb);
}

// ---------------------------------------------------------------- 7. contemporary box house

export function modernHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, W = s.W, low = s.lo - 1, fl = s.fhi + 0.08, two = rng.chance(0.45), body = rng.pick([0xf4f1ea, 0xe2ddd2, 0xc9c4ba, 0x4a4c52, mix(lk.wall, 0xffffff, 0.35)]), dark = 0x3a3a40, frame = rng.pick([dark, 0xffffff, lk.accent, 0x9a6b42]);
  const top = fl + (two ? 6.3 : rng.range(3.7, 4.4)), c = rng.sign(), gw = Math.min(3.4, W * 0.44), gx = c * (W / 2 - gw / 2 - 0.3), rw = W - gw - 0.6, rx = -c * (W / 2 - rw / 2);
  const lx = { ...lk, wall: body, trim: frame, iron: dark };
  const hy = fl + 1.05, win: Hole = { x: rx + c * 0.45, y: hy, w: Math.min(2.6, rw * 0.5), h: 1.15 }, door: Hole = { x: rx - c * (rw / 2 - 0.8), y: fl, w: 1.05, h: 2.35 };
  const garage: Hole = { x: gx, y: fl - 0.04, w: gw, h: 2.55 };
  wall(k.base, 'plaster', -W / 2, W / 2, low, two ? fl + 3 : top, 0, [garage, win, door], body, { depth: 0.3, jamb: frame });
  windowAt(k, rng, win, 0, lx, { style: 'slide', trim: 0 }, 0.22);
  doorAt(k, rng, door, 0, { ...lx, accent: rng.pick([0x9a6b42, lk.accent, dark]) }, 'panel', 0.3, false);
  // Slatted gate.
  const slat = rng.pick([0x9a6b42, 0xd8dadb, dark]);
  face(k.base, 'metalPaint', gx - gw / 2, gx + gw / 2, garage.y, garage.y + garage.h, -0.22, shade(slat, -0.12));
  for (let i = 0; i < 12; i++) strip(k.det, slat === 0x9a6b42 ? 'woodPainted' : 'metalPaint', gx - gw / 2 + 0.05, garage.y + 0.14 + i * 0.205, gx + gw / 2 - 0.05, garage.y + 0.14 + i * 0.205, -0.19, 0.08, slat);
  // Accent tower and floating frame.
  const ax = gx - c * (gw / 2 + 0.34), am = rng.pick(['tileWall', 'woodPainted', 'brick', 'plaster'] as const);
  bx(k.base, am, ax - 0.3, ax + 0.3, low, top + 0.5, -0.2, 0.22, am === 'woodPainted' ? 0x9a6b42 : am === 'brick' ? 0xffffff : lk.team === 'garantido' ? lk.wall : lk.base, 'flrkt');
  const fy = two ? fl + 3 : top;
  bx(k.base, 'plaster', -W / 2, W / 2, fy - 0.12, fy + 0.18, 0, two ? 0.85 : 0.3, frame, 'flrtb');
  if (two) {
    const xs = [gx, rx], ho: Hole[] = [{ x: xs[0], y: fl + 3.2, w: gw * 0.8, h: 2.15 }, { x: xs[1], y: fl + 4, w: Math.min(2.4, rw * 0.6), h: 1.25 }];
    wall(k.base, 'plaster', -W / 2, W / 2, fl + 3, top, 0, ho, body, { depth: 0.22, jamb: frame });
    for (const h of ho) windowAt(k, rng, h, 0, lx, { style: 'slide', trim: 0 }, 0.2);
    k.base.quad('windowDark', [gx - gw / 2, fl + 3.18, 0.78], [gx + gw / 2, fl + 3.18, 0.78], [gx + gw / 2, fl + 4.1, 0.78], [gx - gw / 2, fl + 4.1, 0.78], { color: 0x05070a });
    bx(k.det, 'metalPaint', gx - gw / 2, gx + gw / 2, fl + 4.1, fl + 4.15, 0.75, 0.81, 0xd8dadb, 'fkt');
    bx(k.base, 'plaster', -W / 2, W / 2, top - 0.1, top + 0.22, 0, 0.5, frame, 'flrtb');
  }
  for (const g of s.blind) { k.onSeg(g); face(k.base, 'plaster', -g.len / 2, g.len / 2, low, top + 0.3, 0, body); bx(k.base, 'concrete', -g.len / 2, g.len / 2, top - 0.2, top + 0.3, -0.14, 0.02, 0xcfc8ba, 'kt'); k.pop(); }
  face(k.base, 'plaster', -W / 2, W / 2, top, top + 0.3, 0, body);
  k.base.poly('concrete', s.ring, top - 0.1, { color: 0xc4beb2 });
  for (const q of [-0.35, 0.35]) lamp(k, gx + q * gw, fl + 2.85, 0);
  k.solid(ax, s.lo - 0.4, 0.11, 0.6, top - s.lo + 0.4, 0.22);
  const px = rx + c * 0.45;
  bx(k.base, 'concrete', px - win.w / 2, px + win.w / 2, low, fl + 0.45, 0, 0.42, frame, 'flrt', 'concrete', 0x5a4a34);
  for (let i = 0, n = Math.floor(win.w / 0.42); i < n; i++) plant(k, rng, px - win.w / 2 + 0.25 + i * 0.42, fl + 0.3, 0.2, rng.range(0.6, 0.9));
  k.solid(px, s.lo - 0.4, 0.21, win.w, fl + 0.85 - s.lo, 0.42);
  roofLife(k, s, top - 0.1, true, -s.D, -1);
  service(k, s, ax, top + 0.1, 0.22);
  solidFlush(k, s, top);
}
