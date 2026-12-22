/** Single-storey commerce. */
import { bladeSign, closeFlush, crown, emblemOf, makeCrown, shopFront, shopHeights, type ShopOpts, solidFlush, teamColor } from './fronts';
import { roofLife, service } from './houses';
import { bx, type Kit, plate, rod, roofZ, seg, type Seg } from './kit';
import { type Look, makeLook } from './palette';
import type { Site } from './site';
import { shopFloor, sideShop, type SignDeck, smallSign } from './sobrados';

const STYLES: ShopOpts['style'][] = ['rollup', 'rollup', 'rollup', 'glazed', 'glazed', 'bar', 'arcade'];

/** Flush shop with a full-width sign; wide lots become two neighbouring businesses. */
export function shop(k: Kit, s: Site, deck: SignDeck) {
  const { rng, look: lk } = s, low = s.lo - 1, fl = shopFloor(s);
  if (!s.corner && s.W > 11.4 && rng.chance(0.62)) {
    const m = rng.range(-1, 1), b2 = makeLook(rng, lk.team, [lk.wall]);
    let hi = 0;
    for (const [a, c, l] of [[-s.W / 2, m, lk], [m, s.W / 2, b2]] as [number, number, Look][]) hi = Math.max(hi, unit(k, { ...s, look: l }, seg(a, 0, c, 0), fl, low, deck));
    closeFlush(k, s, hi - 0.45, low, rng.chance(0.6) ? 'zinc' : 'slab');
    roofLife(k, s, hi - 0.43, true, -s.D, 0);
    service(k, s, m, hi - 0.35, 0.02);
    solidFlush(k, s, hi + 0.3);
    return;
  }
  const g = s.segs[s.front], sg = deck.draw(g.len), awn = rng.chance(0.62) ? rng.int(1, 2) : 0, { ys, hs } = shopHeights(g.len, sg, awn), top = fl + ys + hs + rng.range(0.25, 0.5);
  const style = rng.pick(STYLES), painted = rng.chance(0.45), c = makeCrown(rng, lk);
  s.segs.forEach((q, i) => {
    k.onSeg(q);
    const main = i === s.front, small = q.len < 4.4;
    if (main || small) shopFront(k, s, q, { y0: fl, y1: top, low, sign: small ? smallSign(sg) : sg, style: small ? 'rollup' : style, awning: small ? 0 : awn, main, painted: painted && main, lamps: main && !awn });
    else sideShop(k, s, q, fl, top, low, sg);
    crown(k, q, top, c, lk, main);
    k.pop();
  });
  closeFlush(k, s, top - 0.32, low, rng.chance(0.6) ? 'zinc' : 'slab');
  roofLife(k, s, top - 0.3, true, -s.D, 0);
  service(k, s, s.W / 2 - 0.3, top - 0.35, 0.02);
  solidFlush(k, s, top + 0.4);
}

function unit(k: Kit, s: Site, g: Seg, fl: number, low: number, deck: SignDeck): number {
  const rng = s.rng, sg = deck.draw(g.len), awn = rng.chance(0.6) ? rng.int(1, 2) : 0, { ys, hs } = shopHeights(g.len, sg, awn), top = fl + ys + hs + rng.range(0.2, 0.55);
  k.onSeg(g);
  shopFront(k, s, g, { y0: fl, y1: top, low, sign: sg, style: rng.pick(STYLES), awning: awn, main: true, painted: rng.chance(0.45), lamps: !awn && rng.chance(0.6) });
  crown(k, g, top, makeCrown(rng, s.look), s.look, true);
  k.pop();
  return top;
}

/** Warehouse front: a broad zinc gable with the sign across it. */
export function shedShop(k: Kit, s: Site, deck: SignDeck) {
  const { rng, look: lk } = s, W = s.W, low = s.lo - 1, fl = shopFloor(s), g = s.segs[s.front], sg = deck.draw(W), { ys, hs } = shopHeights(W, sg, 0), top = fl + ys + hs + 0.12;
  k.onSeg(g);
  shopFront(k, s, g, { y0: fl, y1: top, low, sign: sg, style: rng.pick(['rollup', 'bar', 'rollup']), awning: 0, main: true, painted: true, lamps: true });
  k.pop();
  bx(k.base, lk.sideMat, -W / 2, W / 2, low, top, -s.D, 0, lk.side, 'lrk');
  const ridge = roofZ(k.base, { x0: -W / 2, x1: W / 2, zb: -s.D, zf: 0, y: top, mat: 'zinc', color: lk.zinc, pitch: rng.range(0.3, 0.42), of: 0.35, ob: 0.3, ol: 0.04, or: 0.04, gable: 'plaster', gableColor: lk.wall, sideMat: lk.sideMat, sideColor: lk.side });
  const h = ridge - top;
  for (const q of [-1, 1]) rod(k.det, 'metalPaint', (q * W) / 2, top - 0.05, 0, ridge - 0.07, 0.36, 0.1, 0.03, lk.trim);
  if (h > 1.3) {
    plate(k.det, 'plaster', 'disc', 0, top + h * 0.42, 0, h * 0.62, h * 0.62, 0.05, lk.trim);
    plate(k.det, 'plaster', emblemOf(lk), 0, top + h * 0.42, 0.05, h * 0.42, h * 0.42, 0.05, teamColor(lk));
  }
  bladeSign(k, sg, W / 2 - 0.2, fl + ys + 0.1);
  roofLife(k, s, 0, false, -s.D, 0, ridge);
  service(k, s, -W / 2 + 0.3, top - 0.3, 0.02);
  k.solid(0, s.lo - 0.5, -s.D / 2, W, top - s.lo + 0.5, s.D);
}
