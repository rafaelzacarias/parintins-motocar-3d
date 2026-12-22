/** Empty lots: weeds, rubble, half-built houses, a kids' pitch. The street side is always physically closed. */
import type { Rng } from '../../core/rng';
import type { Batcher } from '../../gfx/batcher';
import { BOARDS, UNLIT } from './art';
import { frieze, muralOn, segGround, spread } from './fronts';
import { bx, face, type Hole, type Kit, type Seg, strip, wall } from './kit';
import { mix, shade } from './palette';
import { groundOf, type Site } from './site';

const WEED = [0x5f9a34, 0x7fae3c, 0x4a8a30, 0x9fb04a, 0xb8a850];

/** Grass clump of a few crossing blades. */
export function tuft(b: Batcher, rng: Rng, x: number, y: number, z: number, s: number) {
  const c = rng.pick(WEED);
  for (let i = 0, n = rng.int(3, 5); i < n; i++) {
    const a = rng.range(0, 6.283), l = s * rng.range(0.6, 1.15), w = 0.045 + s * 0.05, cx = Math.cos(a), cz = Math.sin(a);
    b.triangle('fabric', [x - cz * w, y - 0.05, z + cx * w], [x + cz * w, y - 0.05, z - cx * w], [x + cx * l * 0.45, y + l, z + cz * l * 0.45], { color: shade(c, rng.range(-0.06, 0.06)) });
  }
}

/** Wall with a crumbling top: a row of columns of uneven height, plaster low, bare brick on the broken edge. */
function brokenWall(k: Kit, rng: Rng, x0: number, x1: number, y: number, z: number, color: number, h0: number, h1: number) {
  const n = Math.max(3, Math.round((x1 - x0) / 0.65)), st = (x1 - x0) / n;
  let h = rng.range(h0, h1);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * st, c = a + st, t = h;
    h = Math.min(h1, Math.max(h0, h + rng.range(-0.55, 0.5)));
    face(k.base, 'plaster', a, c, y - 0.8, y + Math.max(0.3, t - 0.35), z, color);
    face(k.base, 'brick', a, c, y + Math.max(0.3, t - 0.35), y + t, z - 0.02, 0xffffff);
    bx(k.base, 'brick', a, c, y - 0.8, y + t, z - 0.16, z - 0.02, 0xf2d8c8, 'klrt');
  }
}

function hoarding(k: Kit, rng: Rng, s: Site, g: Seg) {
  const L = g.len;
  for (let x = -L / 2; x < L / 2 - 0.05; ) {
    const w = Math.min(rng.pick([0.55, 1.1, 1.1]), L / 2 - x), y = segGround(s, g, x + w / 2), h = rng.range(1.95, 2.2), c = rng.pick([0xd9a878, 0xc98d8a, 0xb98a5a, 0xe0b48a, 0xa8b0a0]);
    bx(k.base, 'woodPainted', x, x + w - 0.015, y - 0.2, y + h, -0.05, 0, c, 'fkt');
    x += w;
  }
  for (const v of [0.5, 1.6]) bx(k.det, 'woodPainted', -L / 2, L / 2, v, v + 0.09, 0, 0.04, 0x8a6034, 'ftb');
}

function wireFence(k: Kit, s: Site, g: Seg) {
  const L = g.len, n = Math.max(2, Math.round(L / 2.3));
  for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.07 + ((L - 0.14) * i) / n, y = segGround(s, g, x); bx(k.base, 'concrete', x - 0.06, x + 0.06, y - 0.4, y + 2, -0.12, 0, 0xffffff, 'flrkt'); }
  for (let j = 0; j < 7; j++) strip(k.det, 'metalPaint', -L / 2, segGround(s, g, -L / 2) + 0.3 + j * 0.27, L / 2, segGround(s, g, L / 2) + 0.3 + j * 0.27, -0.05, 0.01, 0x8d949a);
  for (let i = 0; i < n * 4; i++) { const a = -L / 2 + (L * i) / (n * 4), st = L / (n * 4), y = segGround(s, g, a); strip(k.det, 'metalPaint', a, y + 0.3, a + st, y + 1.92, -0.05, 0.007, 0x9aa1a6); strip(k.det, 'metalPaint', a, y + 1.92, a + st, y + 0.3, -0.05, 0.007, 0x9aa1a6); }
}

function rubble(k: Kit, rng: Rng, x: number, y: number, z: number, r: number) {
  k.det.sphere('plaster', x, y - r * 0.1, z, r, r * 0.45, r * 0.8, 7, { color: 0xb8a890, half: true });
  for (let i = 0; i < 6; i++) {
    const a = rng.range(0, 6.28), d = rng.range(0.2, 1.15) * r;
    k.det.box('plaster', x + Math.cos(a) * d, y + Math.max(0, r * 0.32 - d * 0.3), z + Math.sin(a) * d, 0.26, 0.12, 0.13, { rotY: a * 2, color: 0xb5623d });
  }
}

export function vacantLot(k: Kit, s: Site) {
  const { rng, look: lk } = s, g = s.segs[s.front], L = g.len, W = s.W, D = s.D, kind = rng.int(0, 3), y = (x: number, z: number) => groundOf(s, x, z) - 0.03;
  k.onSeg(g);
  if (kind === 0) {
    wireFence(k, s, g);
    const gz = -D * 0.62, a = 1.2, gy = y(0, gz);
    for (const x of [-a, a]) k.det.tube('woodPainted', [x, gy, gz], [x, gy + 1.5, gz], 0.045, 5, { color: 0xfffdf4 });
    k.det.tube('woodPainted', [-a, gy + 1.5, gz], [a, gy + 1.5, gz], 0.045, 5, { color: 0xfffdf4 });
    for (let i = 0; i < 9; i++) { const x = -a + (2 * a * i) / 8; k.det.tube('fabric', [x, gy + 1.5, gz], [x, gy, gz - 0.7], 0.008, 3, { color: 0xf0f0ea }); }
    for (let i = 1; i < 6; i++) k.det.tube('fabric', [-a, gy + 1.5 - i * 0.25, gz - i * 0.115], [a, gy + 1.5 - i * 0.25, gz - i * 0.115], 0.008, 3, { color: 0xf0f0ea });
    k.det.sphere('metalPaint', 0.8, y(0.8, -2.6) + 0.12, -2.6, 0.12, 0.12, 0.12, 8, { color: 0xffffff });
    for (const x of [-W / 2 + 1.1, W / 2 - 1.3]) k.det.lathe('metalPaint', x, y(x, -D * 0.4), -D * 0.4, [[0.34, 0], [0.36, 0.1], [0.34, 0.2], [0.2, 0.2]], 8, { color: 0x1d1d20 });
  } else if (kind === 1) {
    brokenWall(k, rng, -L / 2, L / 2, segGround(s, g, 0), 0, mix(lk.wall, 0xd8d0c0, 0.4), 1, 2.1);
    k.art(false, BOARDS[0], -0.9, segGround(s, g, 0) + 0.35, 0.03, 1.5, 0.75, UNLIT);
    rubble(k, rng, W * 0.22, y(W * 0.22, -3.2), -3.2, 0.95);
    rubble(k, rng, -W * 0.25, y(-W * 0.25, -D * 0.55), -D * 0.55, 0.7);
  } else if (kind === 2) {
    // Half-built brick house behind a hoarding.
    hoarding(k, rng, s, g);
    const zf = -3, zb = -Math.min(D - 0.5, 10), x0 = -W / 2 + 0.6, x1 = W / 2 - 0.6, fl = s.hi + 0.15;
    const holes: Hole[] = spread(rng, x1 - x0, [1.3, 0.95, 1.3]).map((x, i) => (i === 1 ? { x, y: fl, w: 0.95, h: 1.9 } : { x, y: fl + 0.9, w: 1.3, h: 1 }));
    wall(k.base, 'brick', x0, x1, s.lo - 1, fl + 2.1, zf, holes, 0xffffff, { depth: 0.14 });
    bx(k.base, 'brick', x0, x1, s.lo - 1, fl + 1.6, zb, zf - 0.14, 0xf2d8c8, 'lrkt');
    for (const x of [x0, (x0 + x1) / 2, x1]) {
      bx(k.base, 'concrete', x - 0.13, x + 0.13, s.lo - 1, fl + 2.7, zf - 0.2, zf + 0.06, 0xffffff, 'flrkt');
      for (const q of [-0.06, 0.06]) k.det.tube('metalPaint', [x + q, fl + 2.7, zf - 0.07], [x + q + rng.range(-0.1, 0.1), fl + 3.4, zf - 0.07], 0.012, 3, { color: 0x8a4a2c });
    }
    rubble(k, rng, W * 0.24, y(W * 0.24, -1.4), -1.4, 0.8);
    k.art(false, BOARDS[0], -0.8, segGround(s, g, 0) + 1, 0.05, 1.6, 0.8, UNLIT);
  } else {
    // Sound wall used as the neighbourhood canvas.
    const base = Math.min(segGround(s, g, -L / 2), segGround(s, g, L / 2)), top = Math.max(segGround(s, g, -L / 2), segGround(s, g, L / 2)) + 2.35;
    bx(k.base, 'plaster', -L / 2, L / 2, base - 0.8, top, -0.16, 0, 0xfff6e6, 'fk');
    bx(k.base, 'concrete', -L / 2, L / 2, top, top + 0.08, -0.22, 0.06, 0xffffff, 'fktb');
    const n = Math.max(1, Math.floor(L / 3.2));
    for (let i = 0; i < n; i++) muralOn(k, rng, lk, -L / 2 + ((i + 0.5) * L) / n, top - 2.2, 0.025, 1.8);
    frieze(k, rng, lk, -L / 2, L / 2, top - 0.36, 0.34, 0.025);
  }
  k.solid(0, s.lo - 0.5, -0.09, L, s.fhi + 2.4 - s.lo, 0.2);
  k.pop();
  for (let i = 0; i < 24; i++) {
    const x = rng.range(-W / 2 + 0.3, W / 2 - 0.3), z = -rng.range(0.4, D - 0.3);
    if (kind === 0 && Math.abs(x) < W * 0.32) continue;
    tuft(k.det, rng, x, y(x, z), z, rng.range(0.35, 0.85));
  }
  for (let i = 0; i < 3; i++) { const x = rng.sign() * rng.range(W * 0.25, W * 0.42), z = -rng.range(D * 0.5, D * 0.9), r = rng.range(0.4, 0.8); k.det.sphere('fabric', x, y(x, z) + r * 0.5, z, r, r * 0.8, r, 5, { color: rng.pick(WEED) }); }
}
