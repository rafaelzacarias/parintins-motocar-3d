/** Two-storey houses: balconies, shops below, outside stairs, roof terraces and timber upper floors. */
import type { Rng } from '../../core/rng';
import { MEDIUM_SIGNS, NAMED_SIGNS, type Sign, WIDE_SIGNS } from './art';
import { antenna, clothesline, downpipe, meter, tank } from './clutter';
import { closeFlush, crown, emblemOf, flankFront, homeFront, type HomeOpts, makeCrown, muralOn, shopFront, shopHeights, solidFlush, spread, teamColor, upperFront, winOpts } from './fronts';
import { fence } from './fence';
import { DOORS, roofLife, service } from './houses';
import { balustrade, bx, type Hole, type Kit, leanTo, plate, rod, roofHip, roofX, roofZ, type RoofBox, type Seg, strip, turned, wall } from './kit';
import { doorAt, railing, windowAt } from './openings';
import { mix, shade } from './palette';
import { groundOf, type Site } from './site';

export interface Signs {
  draw(width: number): Sign;
}

/** Hands out signs so that no two shops within a few blocks repeat. */
export class SignDeck implements Signs {
  private wide: Sign[];
  private medium: Sign[];
  constructor(rng: Rng) {
    this.wide = rng.shuffle([...WIDE_SIGNS]);
    this.medium = rng.shuffle([...MEDIUM_SIGNS]);
  }
  draw(width: number): Sign {
    const d = width >= 7.6 ? this.wide : this.medium;
    d.push(d.shift()!);
    return d[d.length - 1];
  }
  /** The deck as a named shop sees it: its own board first. Cards are burnt all the same, so everybody else keeps theirs. */
  named(shop: string): Signs {
    let own: Sign | null = NAMED_SIGNS[shop];
    return {
      draw: (width) => {
        const card = this.draw(width), sign = own ?? card;
        own = null;
        return sign;
      },
    };
  }
}

const pitched = (s: Site): RoofBox => {
  const tile = s.rng.chance(0.75);
  return { x0: -s.W / 2, x1: s.W / 2, zb: -s.D, zf: 0, y: 0, mat: tile ? 'roofTile' : 'zinc', color: tile ? s.look.roof : s.look.zinc, pitch: tile ? s.rng.range(0.4, 0.5) : s.rng.range(0.22, 0.3), of: 0.55, ob: 0.35, gable: s.look.sideMat, gableColor: s.look.side };
};

/** Thin storey line, painted in the trim colour. */
const beltCourse = (k: Kit, g: Seg, y: number, color: number) => bx(k.base, 'plaster', -g.len / 2, g.len / 2, y - 0.12, y + 0.08, 0, 0.1, color, 'ftb');

/** Garage and door below, balcony above. */
export function balconyHouse(k: Kit, s: Site, old: boolean) {
  const { rng, look: lk } = s, low = s.lo - 1, fl = s.fhi + rng.range(0.1, 0.25), h1 = old ? 3.7 : 3, h2 = old ? 3.5 : 2.85, y2 = fl + h1, top = y2 + h2;
  const win = winOpts(rng), arch = old && rng.chance(0.75) ? 0.45 : 0;
  const o: HomeOpts = { y0: fl, y1: y2, low, win, door: old ? 'double' : rng.pick(DOORS), tall: old, arch, band: rng.chance(0.7), garage: !old && rng.chance(0.75) };
  const flat = s.corner !== 0 || old || rng.chance(0.4), c = makeCrown(rng, lk);
  const bal = old ? 'juliet' : rng.pick(['rail', 'rail', 'masonry'] as const);
  s.segs.forEach((g, i) => {
    k.onSeg(g);
    const main = i === s.front, small = g.len < 4.4;
    if (main) homeFront(k, s, g, o);
    else if (small) homeFront(k, s, g, { ...o, garage: false, pattern: 'D' });
    else flankFront(k, s, g, o, true);
    beltCourse(k, g, y2, lk.trim);
    upperFront(k, s, g, y2, top, win, main ? bal : small && old ? 'juliet' : 'none', { arch, tall: old, ac: old ? 0 : 0.25, margin: s.corner ? 0.4 : 0.12 });
    if (flat) crown(k, g, top, c, lk, main || (old && !small));
    if (old) for (const e of [-1, 1]) bx(k.det, 'plaster', e > 0 ? g.len / 2 - 0.3 : -g.len / 2, e > 0 ? g.len / 2 : -g.len / 2 + 0.3, fl, top - 0.14, 0, 0.055, lk.trim, 'flr');
    if (main) meter(k, g.len / 2 - 0.35, fl + 1.1, 0, y2 - 0.12);
    k.pop();
  });
  if (flat) {
    closeFlush(k, s, top - 0.32, low, 'slab');
    roofLife(k, s, top - 0.3, true, -s.D, 0);
  } else {
    bx(k.base, lk.sideMat, -s.W / 2, s.W / 2, low, top, -s.D, 0, lk.side, 'lrk');
    const r = { ...pitched(s), y: top }, ridge = rng.chance(0.5) ? roofHip(k.base, r) : roofX(k.base, r);
    bx(k.base, 'plaster', -s.W / 2, s.W / 2, top - 0.2, top - 0.02, 0, 0.14, lk.trim, 'fblr');
    roofLife(k, s, 0, false, -s.D, 0, ridge);
  }
  downpipe(k, -s.W / 2 + 0.14, s.lo, top - 0.2, 0, lk.trim);
  service(k, s, s.W / 2 - 0.35, y2 + 0.25, 0.02);
  solidFlush(k, s, top + 0.4);
}

/** Shop on the ground floor, flat above it. */
export function shopHouse(k: Kit, s: Site, deck: Signs) {
  const { rng, look: lk } = s, low = s.lo - 1, fl = shopFloor(s), W = s.segs[s.front].len, sg = deck.draw(W), awn = rng.chance(0.65) ? rng.int(1, 2) : 0;
  const { ys, hs } = shopHeights(W, sg, awn), y2 = fl + ys + hs + 0.22, top = y2 + 2.9, win = winOpts(rng), c = makeCrown(rng, lk);
  const style = rng.pick(['rollup', 'rollup', 'glazed', 'bar'] as const), bal = rng.pick(['none', 'none', 'juliet'] as const), painted = rng.chance(0.4);
  s.segs.forEach((g, i) => {
    k.onSeg(g);
    const main = i === s.front, small = g.len < 4.4;
    if (main || small) shopFront(k, s, g, { y0: fl, y1: y2, low, sign: small ? smallSign(sg) : sg, style: small ? 'rollup' : style, awning: small ? 0 : awn, main, painted, lamps: main && !awn && rng.chance(0.5) });
    else sideShop(k, s, g, fl, y2, low, sg);
    beltCourse(k, g, y2, lk.trim);
    upperFront(k, s, g, y2, top, win, main ? bal : 'none', { ac: 0.45 });
    crown(k, g, top, c, lk, main);
    k.pop();
  });
  closeFlush(k, s, top - 0.32, low, rng.chance(0.4) ? 'zinc' : 'slab');
  roofLife(k, s, top - 0.3, true, -s.D, 0);
  service(k, s, -s.W / 2 + 0.3, y2 + 0.4, 0.02);
  solidFlush(k, s, top + 0.4);
}

/** Outside stairs climbing behind a row of columns to the upper flat. */
export function stairHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, W = s.W, D = s.D, low = s.lo - 1, fl = s.hi + 0.1, h1 = 3, y2 = fl + h1, top = y2 + 2.8, zw = -1.35, x0 = -W / 2, x1 = W / 2, dir = rng.sign();
  const lower = rng.chance(0.5) ? lk.wall : mix(lk.wall, lk.trim, 0.65), timber = rng.chance(0.45);
  const mat = timber ? 'woodPainted' : 'plaster';
  const sx = -dir * (W / 2 - 0.5), xs = [dir * W * 0.3, dir * W * 0.02].map((x) => x);
  const holes: Hole[] = [{ x: xs[0], y: fl, w: 0.95, h: 2.12 }, { x: xs[1] - dir * 0.35, y: fl + 0.95, w: 1.2, h: 1.15 }];
  wall(k.base, 'plaster', x0, x1, low, y2, zw, holes, lower, { jamb: lk.trim, band: { h: fl + 0.9, color: lk.base } });
  doorAt(k, rng, holes[0], zw, lk, rng.pick(DOORS));
  windowAt(k, rng, holes[1], zw, lk, { style: 'slide', grille: rng.int(0, 4), trim: 0.05 });
  bx(k.base, 'concrete', x0, x1, low, fl, zw, -0.02, 0xc9bfae, 'ft');
  // Flight of steps against the wall.
  const n = 15, run = Math.min(0.28, (W - 2.4) / n), rise = h1 / n;
  for (let i = 0; i < n; i++) {
    const a = sx + dir * i * run, b = a + dir * run;
    bx(k.base, 'concrete', Math.min(a, b), Math.max(a, b), Math.max(fl, fl + (i - 1.4) * rise), fl + (i + 1) * rise, zw, zw + 0.85, 0xcfc6b6, dir > 0 ? 'flt' : 'frt');
  }
  const ex = sx + dir * n * run;
  rod(k.det, 'metalPaint', sx, fl + 0.95, ex, y2 + 0.9, zw + 0.85, 0.03, 0.03, lk.iron);
  for (let i = 0; i <= n; i++) { const x = sx + dir * i * run, y = fl + i * rise; strip(k.det, 'metalPaint', x, y, x, y + 0.95, zw + 0.86, 0.013, lk.iron); }
  // Overhanging upper floor on columns.
  bx(k.base, 'plaster', x0, x1, y2 - 0.2, y2, zw, 0, lk.trim, 'flrb');
  const nc = Math.max(3, Math.round(W / 2.9) + 1);
  for (let i = 0; i < nc; i++) { const x = x0 + 0.16 + ((W - 0.32) * i) / (nc - 1); bx(k.base, 'plaster', x - 0.13, x + 0.13, low, y2 - 0.2, -0.28, -0.02, lk.trim, 'flrk'); bx(k.det, 'plaster', x - 0.17, x + 0.17, y2 - 0.38, y2 - 0.2, -0.32, 0.02, lk.trim, 'flrb'); }
  const uw = spread(rng, W, W > 7.5 ? [1.2, 1.2, 1.2] : [1.2, 1.2]), up: Hole[] = uw.map((x) => ({ x, y: y2 + 0.92, w: 1.2, h: 1.2 })), win = winOpts(rng);
  wall(k.base, mat, x0, x1, y2, top, 0, up, lk.wall, { jamb: lk.trim, band: timber ? undefined : { h: y2 + 0.5, color: lk.base } });
  for (const h of up) windowAt(k, rng, h, 0, lk, win);
  bx(k.base, lk.sideMat, x0, x1, low, y2, -D, zw, lk.side, 'lrk');
  bx(k.base, timber ? 'woodPainted' : lk.sideMat, x0, x1, y2, top, -D, 0, timber ? lk.wall : lk.side, 'lrk');
  const r = { ...pitched(s), y: top }, ridge = timber || rng.chance(0.4) ? roofZ(k.base, { ...r, pitch: r.mat === 'zinc' ? 0.36 : 0.5, ol: 0.1, or: 0.1, gable: mat, gableColor: shade(lk.wall, 0.05) }) : roofX(k.base, r);
  if (timber) plate(k.det, 'woodPainted', emblemOf(lk), 0, top + (ridge - top) * 0.42, 0, 0.6, 0.6, 0.05, teamColor(lk));
  roofLife(k, s, 0, false, -D, 0, ridge);
  service(k, s, dir * (W / 2 - 0.3), y2 + 0.3, 0.02);
  fence(k, s, rng.pick(['grille', 'solid', 'baluster']), rng.range(0.95, 1.3), [{ x: Math.max(x0 + 0.9, Math.min(x1 - 0.9, holes[0].x)), w: 1.05 }]);
  k.solid(0, s.lo - 0.5, -D / 2, W, top - s.lo + 0.5, D);
}

/** Two storeys under a covered roof terrace with washing, tank and railing. */
export function terraceHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, W = s.W, D = s.D, low = s.lo - 1, fl = s.fhi + rng.range(0.1, 0.25), y2 = fl + 3, top = y2 + 2.8, win = winOpts(rng), bal = rng.pick(['none', 'rail'] as const);
  const o: HomeOpts = { y0: fl, y1: y2, low, win, door: rng.pick(DOORS), band: true, garage: rng.chance(0.7) };
  s.segs.forEach((g, i) => {
    k.onSeg(g);
    const main = i === s.front, small = g.len < 4.4;
    if (main) homeFront(k, s, g, o); else if (small) homeFront(k, s, g, { ...o, garage: false, pattern: 'D' }); else flankFront(k, s, g, o, true);
    upperFront(k, s, g, y2, top, win, main ? bal : 'none', { ac: 0.3, margin: s.corner ? 0.4 : 0.12 });
    bx(k.base, 'plaster', -g.len / 2, g.len / 2, top - 0.02, top + 0.22, 0, 0.16, lk.trim, 'flrtb');
    if (rng.chance(0.3)) balustrade(k, -g.len / 2, g.len / 2, top + 0.2, 0.9, -0.08, lk.trim, lk.accent);
    else railing(k.det, -g.len / 2, g.len / 2, top + 0.2, 0.95, -0.06, lk.iron, rng.int(0, 2));
    k.pop();
  });
  closeFlush(k, s, top + 0.2, low, 'slab', 0.75);
  const zr = -rng.range(0.6, 1.4), zk = -D + rng.range(2, D * 0.4), hr = top + 2.7, e = W / 2 - 0.35;
  leanTo(k.base, 'zinc', -e - 0.25, e + 0.25, zk, hr + 0.35, zr, hr - 0.2, lk.zinc);
  for (const x of [-e, 0, e]) for (const z of [zr - 0.3, zk + 0.2]) bx(k.base, 'metalPaint', x - 0.06, x + 0.06, top + 0.2, hr - 0.12 + (z < zr - 1 ? 0.35 : 0), z - 0.06, z + 0.06, lk.iron, 'flrk');
  bx(k.base, 'plaster', -e, e * 0.1, top + 0.2, hr + 0.1, zk - 0.2, zk, lk.wall, 'flrkt');
  clothesline(k, rng, [-e + 0.1, top + 2, zr - 0.7], [e - 0.1, top + 2, zr - 0.7], 1.1);
  tank(k, rng.range(-e + 0.6, e - 0.6), top + 0.2, zk - 1.2, 0.7, 1.2);
  antenna(k, rng, e - 0.5, hr, zk + 0.6, 2);
  downpipe(k, -W / 2 + 0.14, s.lo, top, 0, lk.trim);
  service(k, s, W / 2 - 0.3, y2 + 0.2, 0.02);
  solidFlush(k, s, top + 0.9);
}

/** Masonry below, timber above, with a deep wooden gallery over the pavement. The classic of the Amazon riverfront. */
export function galleryHouse(k: Kit, s: Site) {
  const { rng, look: lk } = s, W = s.W, D = s.D, low = s.lo - 1, fl = s.fhi + 0.15, y2 = fl + 3.1, top = y2 + 2.75, wood = 'woodPainted' as const, out = 1.15, x0 = -W / 2, x1 = W / 2;
  const g = s.segs[s.front], lower = { ...lk, wall: rng.chance(0.5) ? mix(lk.trim, 0xffffff, 0.4) : lk.base, base: lk.base };
  homeFront(k, s, g, { y0: fl, y1: y2, low, win: { style: 'louver', trim: 0.06 }, door: 'double', band: true, garage: rng.chance(0.5) }, lower);
  const n = Math.max(2, Math.round(W / 2.3)), xs = spread(rng, W, Array(n).fill(1.05)), holes: Hole[] = xs.map((x, i) => (i % 2 ? { x, y: y2 + 0.85, w: 1.05, h: 1.25 } : { x, y: y2 + 0.02, w: 1.05, h: 2.1 }));
  wall(k.base, wood, x0, x1, y2, top, 0, holes, lk.wall, { depth: 0.1, jamb: lk.trim });
  holes.forEach((h, i) => (i % 2 ? windowAt(k, rng, h, 0, lk, { style: 'louver', trim: 0.055 }, 0.1) : doorAt(k, rng, h, 0, lk, 'louver', 0.1)));
  bx(k.base, wood, x0 + 0.05, x1 - 0.05, y2 - 0.16, y2, 0, out, 0x9a6b42, 'flrtb');
  const np = Math.max(3, Math.round(W / 2.4) + 1), zp = out - 0.12;
  for (let i = 0; i < np; i++) {
    const x = x0 + 0.17 + ((W - 0.34) * i) / (np - 1);
    turned(k.base, wood, 'post', x, y2, zp, 0.08, 2.35, lk.trim);
    rod(k.det, wood, x, y2 - 0.75, x, y2 - 0.16, 0.02, 0.05, 0.05, lk.trim);
    k.det.tube(wood, [x, y2 - 0.75, 0.04], [x, y2 - 0.18, out - 0.2], 0.045, 4, { color: lk.trim });
  }
  bx(k.base, wood, x0 + 0.1, x1 - 0.1, y2 + 0.88, y2 + 0.96, zp - 0.045, zp + 0.045, lk.trim, 'fktb');
  for (let i = 0, m = Math.round(W / 0.26); i <= m; i++) { const x = x0 + 0.14 + ((W - 0.28) * i) / m; strip(k.det, wood, x, y2, x, y2 + 0.88, zp + 0.01, i % 3 ? 0.026 : 0.055, i % 3 ? lk.trim : lk.accent); }
  bx(k.base, lk.sideMat, x0, x1, low, y2, -D, 0, lk.side, 'lrk');
  bx(k.base, wood, x0, x1, y2, top, -D, 0, lk.wall, 'lrk');
  const tile = rng.chance(0.55), ridge = roofX(k.base, { x0, x1, zb: -D, zf: 0, y: top, mat: tile ? 'roofTile' : 'zinc', color: tile ? lk.roof : lk.zinc, pitch: tile ? 0.44 : 0.3, of: 0.05, ob: 0.35, gable: wood, gableColor: lk.wall });
  leanTo(k.base, tile ? 'roofTile' : 'zinc', x0, x1, 0, top + 0.02, out + 0.4, top - 0.45, tile ? lk.roof : lk.zinc);
  roofLife(k, s, 0, false, -D, 0, ridge);
  meter(k, x1 - 0.4, fl + 1.1, 0, y2 - 0.2);
  service(k, s, x0 + 0.3, y2 - 0.45, 0.02);
  k.solid(0, s.lo - 0.5, -D / 2, W, top - s.lo + 0.5, D);
}

/** Shop floors sit flush with the pavement, clear of the ground right behind the facade. */
export function shopFloor(s: Site): number {
  let y = s.fhi;
  for (const x of [-0.45, 0, 0.45]) y = Math.max(y, groundOf(s, x * s.W, -1.8));
  return y + 0.03;
}

/** The same brand cropped to its pictogram for narrow corner fronts. */
export const smallSign = (sg: Sign): Sign => ({ ...sg, cell: sg.badge });

/** Second-street side of a corner shop: a closed shutter, a window, the painted brand and maybe a mural. */
export function sideShop(k: Kit, s: Site, g: Seg, y0: number, y1: number, low: number, sg: Sign) {
  const { rng, look: lk } = s, L = g.len, n = Math.max(2, Math.round(L / 3.6)), xs = spread(rng, L, Array(n).fill(1.4)), art = rng.int(0, n - 1);
  const holes: Hole[] = xs.filter((_, i) => i !== art).map((x) => ({ x, y: y0 + 1, w: 1.4, h: 1.2 }));
  wall(k.base, 'plaster', -L / 2, L / 2, low, y1, 0, holes, lk.wall, { band: { h: y0 + 0.7, color: lk.base }, jamb: lk.trim });
  const win = { ...winOpts(rng), hood: false };
  for (const h of holes) windowAt(k, rng, h, 0, lk, win);
  muralOn(k, rng, lk, xs[art], y0 + 0.3, 0.035, 2.35);
  const h = Math.min(1.15, L / sg.cell.aspect), w = Math.min(L - 0.4, h * sg.cell.aspect);
  bx(k.base, 'metalPaint', -w / 2 - 0.04, w / 2 + 0.04, y1 - h - 0.3, y1 - 0.22, 0, 0.09, sg.accent, 'flrtb');
  k.art(true, sg.cell, -w / 2, y1 - h - 0.26, 0.1, w, h);
  downpipe(k, L / 2 - 0.2, low + 1, y1, 0, lk.trim);
}
