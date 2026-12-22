/** Four places to eat: a riverboat fish restaurant, a tacaca kiosk, a purple acai shop and a hot-dog trailer. */
import { lerp } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import type { P2 } from '../../layout';
import { hammock } from './garage';
import { doorway, railing, windowUnit } from './joinery';
import { acaiClump, banana, bush, palm, tree } from './plants';
import { bench, bottle, bulbs, bunting, chair, condenser, crate, drum, FESTA, litterBin, PAL, parasol, pendant, plasticTable, potPlant, speaker, tableSet, waterTank } from './props';
import { type B, cloth, mix, pipe, prism, rbox, ringSolid, shade, turn } from './shapes';
import type { Site } from './site';
import { bigFish, FISH } from './statues';

/** Paved lot that follows the slope, shared by the four. */
function lot(s: Site, w: number, d: number, tint: (x: number, z: number) => number) {
  s.pad('concrete', -w / 2, -d / 2, w / 2, d / 2 + 0.25, 0.02, { cell: 1.4, tint, surface: 'concrete' });
}

const checker = (a: number, b: number) => (x: number, z: number) => ((Math.floor(x / 1.4 + 0.01) + Math.floor(z / 1.4 + 0.01)) & 1 ? a : b);

// ------------------------------------------------------------------------------- Peixaria da Dona Socorro

/** The dining room is a retired riverboat moored on dry land, bow to the east. */
export function buildPeixaria(s: Site) {
  lot(s, 15, 14, (x, z) => shade(0xcfc4b0, 0.95 + 0.05 * Math.sin(x * 2) * Math.sin(z * 1.4)));
  const { a, d } = s;
  const base = Math.max(s.g(-6, 4.4), s.g(5, 4.4), s.g(0, 4.8)) + 0.02;
  const deckY = base + 0.72, up = deckY + 2.65, top = up + 2.45;
  // Hull outline at deck level, seen from above: transom stern, long curved bow.
  const zc = 1.9, hw = 2.7;
  const plan = (k: number, bow: number): P2[] => {
    const p: P2[] = [[-6.4, zc - hw * k], [2.2, zc - hw * k]];
    for (let i = 1; i < 8; i++) p.push([lerp(2.2, 7.1 + bow, Math.sin((i / 8) * Math.PI * 0.5)), zc - hw * k * Math.cos((i / 8) * Math.PI * 0.5) ** 1.15]);
    p.push([7.1 + bow, zc]);
    return p.concat(p.slice(0, -1).reverse().map(([x, z]) => [x, 2 * zc - z] as P2));
  };
  const bottom = plan(0.8, -0.9), sheer = plan(1, 0);
  const y0 = base - 0.6;
  for (let i = 0; i < sheer.length; i++) {
    const j = (i + 1) % sheer.length;
    const A = bottom[j], Q = bottom[i], C = sheer[i], D = sheer[j];
    const rise = (p: P2) => 0.55 * Math.max(0, (p[0] - 1) / 6) ** 2;
    const lay = (h0: number, h1: number, color: number) => {
      const f = (p: P2, q: P2, h: number): V3 => [lerp(p[0], q[0], h), y0 + (deckY + 0.28 - y0 + rise(q)) * h, lerp(p[1], q[1], h)];
      a.quad('woodPainted', f(A, D, h0), f(Q, C, h0), f(Q, C, h1), f(A, D, h1), { color });
    };
    lay(0, 0.42, 0xb3261c);
    lay(0.42, 0.5, 0xffffff);
    lay(0.5, 0.88, 0x1f6fc0);
    lay(0.88, 1, 0xfaf6ea);
  }
  a.poly('woodPainted', plan(0.93, -0.3), deckY, { color: 0xb98a5a });
  s.solid(-1.8, y0, zc, 9.2, deckY - y0, hw * 2);
  s.solid(4.4, y0, zc, 3.4, deckY - y0, 3.4);
  pipe(d, 'woodPainted', sheer.concat([sheer[0]]).map(([x, z]) => [x, deckY + 0.3 + 0.55 * Math.max(0, (x - 1) / 6) ** 2, z] as V3), 0.07, 6, { color: PAL.red });

  // Boarding steps amidships.
  for (let i = 0; i < 4; i++) {
    const g = s.g(-1.6, 5.9), h = ((deckY - g) * (4 - i)) / 5;
    s.block(a, 'concrete', -1.6, g - 0.3, zc + hw + 0.2 + i * 0.32, 2.2, h + 0.3, 0.34, { color: 0xd3c8b2 });
  }

  // Two decks of slender posts, arches and rails.
  const posts = [-6.1, -4.1, -2.7, -0.5, 1.5];
  const levels: [number, number, number][] = [[deckY, up, 0x1f6fc0], [up, top, 0xc8301c]];
  for (const [lo, hi, c] of levels) for (const q of [1, -1]) {
    const z = zc + q * (hw - 0.12);
    for (const x of posts) {
      rbox(d, 'woodPainted', x, lo, z, 0.14, hi - lo - 0.1, 0.14, 0.02, { color: 0xffffff });
      if (lo === deckY) s.pillar(x, lo, z, 0.09, hi - lo, 'wood');
    }
    for (let i = 1; i < posts.length; i++) {
      const x0 = posts[i - 1] + 0.07, x1 = posts[i] - 0.07, w = x1 - x0;
      // Fretwork spandrels.
      for (const e of [0, 1]) prism(d, 'woodPainted', e ? x1 : x0, hi - 0.12, z, [[0, 0], [0, -0.5], [0.06, -0.5], [0.12, -0.26], [0.26, -0.12], [0.5, -0.06], [0.5, 0]].map(([u, v]) => [e ? -u : u, v] as [number, number]), 0.05, { color: c });
      d.box('woodPainted', (x0 + x1) / 2, hi - 0.16, z, w, 0.09, 0.08, { color: 0xffffff, bottom: true });
      if (lo === deckY && q > 0 && posts[i - 1] === -2.7) continue;
      railing(d, 'woodPainted', [[x0, z], [x1, z]], lo, 0.86, { color: c, rail: 0xffffff, gap: 0.21 });
    }
  }
  railing(d, 'woodPainted', [[-6.2, zc + hw - 0.12], [-6.2, zc - hw + 0.12]], up, 0.86, { color: 0xc8301c, rail: 0xffffff, gap: 0.21 });
  // Upper deck floor, roof and their coloured edges.
  for (const [y, x0, x1, c] of [[up, -6.6, 2.9, 0x1f6fc0], [top, -6.8, 2.2, 0xc8301c]] as const) {
    rbox(a, 'woodPainted', (x0 + x1) / 2, y - 0.12, zc, x1 - x0, 0.14, hw * 2 + 0.3, 0.04, { color: 0xffffff, topColor: y === up ? 0xb98a5a : 0xf2ecdc, under: true });
    d.box('woodPainted', (x0 + x1) / 2, y - 0.2, zc + hw + 0.13, x1 - x0, 0.1, 0.05, { color: c, bottom: true });
    d.box('woodPainted', (x0 + x1) / 2, y - 0.2, zc - hw - 0.13, x1 - x0, 0.1, 0.05, { color: c, bottom: true });
    s.solid((x0 + x1) / 2, y - 0.12, zc, x1 - x0, 0.14, hw * 2, 0, 'wood');
  }
  // Wheelhouse up front, curved windows and the ship's name on the bow.
  a.box('woodPainted', 2.9, up, zc, 2.2, 0.95, 3.6, { color: 0xfaf6ea });
  a.box('woodPainted', 2.9, up + 0.95, zc, 2.2, 1.35, 3.6, { color: 0x1f6fc0 });
  rbox(a, 'woodPainted', 3.0, up + 2.3, zc, 2.8, 0.16, 4.2, 0.05, { color: 0xffffff, under: true });
  s.in(4.0, 0, zc, Math.PI / 2, () => { for (const u of [-1.1, 0, 1.1]) windowUnit(s, u, up + 1.02, 0, 0.92, 0.95, { frame: 0xffffff, bars: 1 }); });
  windowUnit(s, 2.9, up + 1.02, zc + 1.8, 1.5, 0.95, { frame: 0xffffff, bars: 2 });
  d.tube('metalPaint', [3.4, up + 2.4, zc], [3.4, up + 4.2, zc], 0.04, 6, { color: 0xffffff });
  d.sphere('lampGlow', 3.4, up + 4.25, zc, 0.09, 0.1, 0.09, 7, { color: 0xfff0c8 });
  s.halo(3.4, up + 4.25, zc, 1.0, 0x9a7a4a);
  // The name bends with the bow: sample the ruled surface between keel line and sheer.
  const skin = (q: number, u: number, h: number): V3 => {
    const t = lerp(0.04, 0.78, u), c = Math.cos(t) ** 1.15, x0 = lerp(2.2, 6.2, Math.sin(t)), x1 = lerp(2.2, 7.1, Math.sin(t));
    const rise = 0.55 * Math.max(0, (x1 - 1) / 6) ** 2;
    return [lerp(x0, x1, h) + 0.02, y0 + (deckY + 0.28 - y0 + rise) * h, zc + q * (lerp(hw * 0.8 * c, hw * c, h) + 0.045)];
  };
  for (const q of [1, -1]) for (let i = 0; i < 6; i++) {
    const u0 = i / 6, u1 = (i + 1) / 6, slice: [number, number] = q > 0 ? [u0, u1] : [1 - u1, 1 - u0];
    const L0 = skin(q, q > 0 ? u0 : u1, 0.53), R0 = skin(q, q > 0 ? u1 : u0, 0.53), R1 = skin(q, q > 0 ? u1 : u0, 0.86), L1 = skin(q, q > 0 ? u0 : u1, 0.86);
    s.signQuad('peix.boat', [L0, R0, R1, L1], { slice });
  }

  // Name board along the upper deck and the enormous catch above it.
  s.sign('peix.main', -2.1, up + 0.42, zc + hw + 0.22, 7.6, 1.42, { glow: 0.6 });
  d.box('woodPainted', -2.1, up - 0.33, zc + hw + 0.17, 7.75, 1.52, 0.06, { color: 0x0a3d7c, bottom: true });
  d.push(-2.2, top + 1.12, zc + 0.6, Math.PI / 2, 0.02);
  bigFish(d, FISH.pirarucu, 7.4);
  d.pop();
  for (const x of [-4, -0.6]) pipe(d, 'metalPaint', [[x, top, zc + 0.6], [x, top + 0.6, zc + 0.6]], 0.07, 7, { color: 0xffffff });
  for (const x of [-4.8, -2.2, 0.4]) {
    d.push(x, top + 0.16, zc + 2.2, 0, -0.7);
    rbox(d, 'metalPaint', 0, -0.1, 0, 0.4, 0.26, 0.2, 0.03, { color: 0x2b3238, under: true });
    d.quad('lampGlow', [-0.15, -0.06, 0.103], [0.15, -0.06, 0.103], [0.15, 0.12, 0.103], [-0.15, 0.12, 0.103], { color: 0xfff0d0 });
    d.pop();
    s.halo(x, top + 0.3, zc + 2.3, 0.9, 0x8a6a40);
  }
  s.halo(-2, top + 1.4, zc + 1.4, 4.4, 0x30281a);

  // Life aboard: tables below, hammocks above.
  for (const [x, z] of [[-5, zc + 1.3], [-5, zc - 1.2], [0.6, zc + 1.2], [0.6, zc - 1.2], [3.6, zc]]) {
    plasticTable(d, x, deckY, z, 0.1, 0xffffff, x > 3 ? PAL.gold : z > zc ? PAL.red : 0x1f6fc0);
    for (const q of [-1, 1]) chair(d, x + q * 0.78, deckY, z, -q * 1.57, 0x8a5a34);
    d.cyl('metalPaint', x, deckY + 0.735, z, 0.17, 0.19, 0.035, 12, { color: 0xffffff });
    d.sphere('metalPaint', x, deckY + 0.77, z, 0.13, 0.05, 0.06, 8, { color: 0xc98a45 });
  }
  for (const [x, c] of [[-5.9, [PAL.red, 0xffffff, PAL.red]], [-3.9, [PAL.blue, PAL.gold, PAL.blue]], [-1.9, [0x1fa85a, 0xffffff, PAL.gold]]] as [number, number[]][]) hammock(s, [x + 0.3, up + 1.7, zc - 2.4], [x + 0.8, up + 1.7, zc + 1.7], c);
  for (const x of [-4.6, -1.6, 1.2]) pendant(s, x, up - 0.15, zc, 0.35, 0xc9a15c, 0.24, 1.6);
  for (const x of [-5.1, 0.6]) lifebuoy(d, x, deckY + 0.46, zc + hw + 0.06, 0.29);
  bulbs(s, [3.4, up + 4.1, zc], [-6.7, top + 0.2, zc + hw], 0.7, 0.55, [0xffd9a0, 0xff8a7a, 0x8ad0ff]);
  bulbs(s, [3.4, up + 4.1, zc], [7.0, deckY + 1.0, zc], 0.3, 0.5, [0xffd9a0, 0x8ad0ff]);
  bunting(d, [-6.7, up - 0.3, zc + hw + 0.2], [2.9, up - 0.3, zc + hw + 0.2], [PAL.red, 0xffffff, 0x1f6fc0], 0.14, 0.24);
  anchor(d, 5.9, deckY - 0.1, zc + 1.62);

  // Brick kitchen astern, with a smoking chimney.
  const kz = -4.7, F = Math.max(s.g(-3, -4), s.g(5, -4)) + 0.12;
  a.box('woodPainted', 0.4, F - 0.7, kz, 12.6, 3.7, 3.6, { color: 0xf3dfb4 });
  a.box('woodPainted', 0.4, F - 0.7, kz, 12.66, 1.7, 3.66, { color: 0x1f6fc0, skip: '+y' });
  rbox(a, 'metalPaint', 0.4, F + 3.0, kz, 13.2, 0.18, 4.2, 0.05, { color: 0xb5482f, under: true });
  s.solid(0.4, F - 0.7, kz, 12.6, 3.8, 3.6);
  doorway(s, 5.4, F, kz + 1.8, 0.95, 2.1, { color: PAL.red });
  s.sign('peix.menu', 4.3, F + 1.55, kz + 1.83, 1.0, 1.27, { glow: 0.4 });
  condenser(d, -4.6, F + 1.9, kz + 1.8);
  d.cyl('metalPaint', -4, F + 3.1, kz, 0.24, 0.2, 1.5, 10, { color: 0x9aa3ab });
  d.cyl('metalPaint', -4, F + 4.75, kz, 0.42, 0.04, 0.26, 10, { color: 0x6b747b });
  for (let i = 0; i < 9; i++) s.puff([-4, F + 4.75, kz], [0.12, 0.85, 0.05], { phase: i / 9, life: 3.4, from: 0.18, to: 0.95, alpha: 0.2 });
  waterTank(d, 2.6, F + 3.15, kz, 0.62);
  palm(s, -6.7, -1.5, 5.6);
  banana(s, 6.7, -1.6, 0.9);
  potPlant(s, -3.4, s.g(-3.4, 5.8), 5.7, 1.4, PAL.red, 'fern');
  potPlant(s, 0.2, s.g(0.2, 5.8), 5.7, 1.4, 0x1f6fc0, 'fern');
  tableSet(s, -5.4, 6.0, s.rng, 0xffffff, { chairs: 2 });
  for (let i = 0; i < 3; i++) crate(d, 5.9 + (i % 2) * 0.5, s.g(6, 5.2) + (i === 2 ? 0.32 : 0), 5.4, i * 0.2, 0.52, 0.3, 0.36, 0x3f9fd0);
  s.pool(-1.6, base + 0.1, 6.0, 7, 2.6, 0x4a3218);
  s.pool(-1.8, deckY + 0.04, zc, 6, 3, 0x5a3c1c);
}

function lifebuoy(b: B, x: number, y: number, z: number, r: number) {
  b.push(x, y, z, 0, Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    pipe(b, 'metalPaint', Array.from({ length: 4 }, (_, k) => [Math.cos(t + (k / 3) * 0.786) * r, 0, Math.sin(t + (k / 3) * 0.786) * r] as V3), r * 0.25, 7, { color: i % 2 ? 0xffffff : 0xe8352b });
  }
  b.pop();
}

function anchor(b: B, x: number, y: number, z: number) {
  b.push(x, y, z, 0.75);
  const c = { color: 0x23262b };
  b.tube('metalPaint', [0, -0.45, 0.06], [0, 0.42, 0.06], 0.035, 6, c);
  b.tube('metalPaint', [-0.2, 0.26, 0.06], [0.2, 0.26, 0.06], 0.028, 6, c);
  pipe(b, 'metalPaint', Array.from({ length: 9 }, (_, i) => [Math.cos(Math.PI + (i / 8) * Math.PI) * 0.34, -0.14 + Math.sin(Math.PI + (i / 8) * Math.PI) * 0.34, 0.06] as V3), 0.035, 6, { ...c, caps: true });
  b.push(0, 0.5, 0.06, 0, Math.PI / 2);
  ringSolid(b, 'metalPaint', 0, 0, 0, 0.08, 0.018, { seg: 12, sides: 5, ...c });
  b.pop();
  b.pop();
}

// ------------------------------------------------------------------------------------ Tacacá da Tia Nazaré

export function buildTacaca(s: Site) {
  const { a, d } = s;
  lot(s, 14, 14, checker(0xe9b48a, 0xf6e3c0));
  const F = Math.max(s.g(-2.4, 1.4), s.g(2.4, 1.4), s.g(0, -2.4)) + 0.18, z = -0.8;
  // Kiosk: hexagonal stand in Tia Nazaré's favourite five colours.
  const R = 2.75, n = 6, off = 0;
  const v = (i: number, r: number): P2 => [Math.sin((i / n) * Math.PI * 2 + off + Math.PI / 6) * r, z + Math.cos((i / n) * Math.PI * 2 + off + Math.PI / 6) * r];
  const hex = (r: number) => Array.from({ length: n }, (_, i) => v(i, r));
  a.walls('concrete', hex(R + 0.55), F - 0.8, F, { color: 0xd9cbb0 });
  a.poly('concrete', hex(R + 0.55), F, { color: 0xc4644a });
  s.pillar(0, F - 0.8, z, R + 0.3, 0.8);
  const cols = [0xff8a1f, 0xffc21c, 0x1fa85a, 0xff6fae, 0x1f9fb5, 0xe8452c];
  for (let i = 0; i < n; i++) {
    const p = v(i, R), q = v(i + 1, R), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, rot = Math.atan2(mx, mz - z), w = Math.hypot(q[0] - p[0], q[1] - p[1]);
    d.box('woodPainted', p[0], F, p[1], 0.16, 2.75, 0.16, { color: 0xffffff, rotY: rot + Math.PI / 6 });
    s.pillar(p[0], F, p[1], 0.11, 2.7, 'wood');
    s.in(mx, F, mz, rot, () => {
      if (i === 2) {
        // Service door at the back.
        a.box('woodPainted', 0, 0, 0, w, 2.7, 0.1, { color: cols[i] });
        doorway(s, 0, 0, 0.05, 0.85, 2.05, { color: 0xffffff, frame: 0xffe39a });
        s.solid(0, 0, 0, w, 2.7, 0.14, 0, 'wood');
        return;
      }
      const m = 7;
      for (let k = 0; k < m; k++) a.box('woodPainted', -w / 2 + ((k + 0.5) * w) / m, 0, 0, w / m - 0.02, 0.98, 0.08, { color: k % 2 ? shade(cols[i], 0.88) : cols[i] });
      rbox(a, 'woodPainted', 0, 0.98, 0.1, w + 0.12, 0.07, 0.6, 0.02, { color: 0xffe9b8 });
      s.solid(0, 0, 0.05, w, 1.05, 0.5, 0, 'wood');
      // Fretted valance under the eaves.
      const c = 6;
      for (let k = 0; k < c; k++) prism(d, 'woodPainted', -w / 2 + ((k + 0.5) * w) / c, 2.5, 0.02, [[-w / c / 2, 0.24], [-w / c / 2, 0], [0, -0.2], [w / c / 2, 0], [w / c / 2, 0.24]], 0.035, { color: k % 2 ? 0xffffff : cols[(i + 3) % 6] });
      if (i === 0 || i === 5 || i === 4 || i === 1) for (const u of [-0.62, 0.62]) stool(d, u, 0, 0.92, cols[(i + 2) % 6]);
    });
  }
  // Two-tier roof with a steaming cuia as its crown.
  const tier = (r0: number, y0: number, r1: number, y1: number) => {
    for (let i = 0; i < n; i++) {
      const A = v(i, r0), Q = v(i + 1, r0), C = v(i + 1, r1), D = v(i, r1);
      a.quad('metalPaint', [A[0], y0, A[1]], [Q[0], y0, Q[1]], [C[0], y1, C[1]], [D[0], y1, D[1]], { color: i % 2 ? 0xe8452c : 0xffb01c });
    }
  };
  a.poly('woodPainted', hex(R + 0.95), F + 2.74, { color: 0xf4e4c4, down: true });
  tier(R + 0.95, F + 2.74, 1.35, F + 3.9);
  a.walls('woodPainted', hex(1.3), F + 3.8, F + 4.25, { color: 0xffffff });
  tier(1.75, F + 4.2, 0.35, F + 4.85);
  cuia(d, 0, F + 4.8, z, 1.15, true);
  for (let i = 0; i < 12; i++) s.puff([s.rng.range(-0.4, 0.4), F + 5.7, z + s.rng.range(-0.4, 0.4)], [0.03, 0.62, 0], { phase: i / 12, life: 3, from: 0.16, to: 0.7, alpha: 0.22 });

  // Sign on the two front faces and the lamps that go with it.
  s.sign('taca.main', 0, F + 3.55, z + R + 0.62, 4.9, 1.09, { glow: 0.55 });
  d.box('woodPainted', 0, F + 2.98, z + R + 0.57, 5.05, 1.16, 0.06, { color: 0x8f2f10, bottom: true });
  for (const q of [-1.6, 1.6]) d.tube('metalPaint', [q, F + 3.3, z + R + 0.55], [q, F + 3.2, z + R - 0.6], 0.03, 5, { color: 0x3a2418 });
  for (const q of [-1.5, 0, 1.5]) pendant(s, q, F + 2.7, z + 1.3 - Math.abs(q) * 0.5, 0.4, cols[(q + 3) | 0], 0.24, 1.5);

  // Behind the counter: three cauldrons, stacked gourds, jambu, chilli bottles.
  const top = F + 1.05;
  [[-1.05, 0xb0b6bc, 0xe8b52c], [0, 0x3a3d42, 0xf0d58a], [1.05, 0xb0b6bc, 0xd98a2c]].forEach(([x, c, broth], i) => {
    d.box('metalPaint', x, F, z + 0.55, 0.85, 0.72, 0.7, { color: 0x4a4f55 });
    for (let k = 0; k < 5; k++) d.box('lampGlow', x - 0.28 + k * 0.14, F + 0.62, z + 0.905, 0.06, 0.06, 0.01, { color: 0x4a90ff });
    turn(d, 'metal', x, F + 0.72, z + 0.55, [[0.28, 0], [0.38, 0.1], [0.4, 0.42], [0.43, 0.44], [0.43, 0.47], [0.38, 0.47], [0.37, 0.4]], 16, { color: c });
    d.cyl('metalPaint', x, F + 1.11, z + 0.55, 0.37, 0.37, 0.01, 16, { color: broth });
    for (let k = 0; k < 7; k++) {
      const q = k * 1.9 + i, r = 0.08 + (k % 3) * 0.09;
      if (k % 2) pipe(d, 'metalPaint', [[x + Math.cos(q) * r, F + 1.12, z + 0.55 + Math.sin(q) * r], [x + Math.cos(q + 0.5) * r * 1.3, F + 1.15, z + 0.55 + Math.sin(q + 0.5) * r * 1.3], [x + Math.cos(q + 0.9) * r, F + 1.12, z + 0.55 + Math.sin(q + 0.9) * r]], 0.025, 5, { color: 0xff8a5c });
      else d.sphere('matte', x + Math.cos(q) * r, F + 1.125, z + 0.55 + Math.sin(q) * r, 0.05, 0.02, 0.07, 6, { color: 0x3c8f36 });
    }
    d.tube('metal', [x + 0.1, F + 1.0, z + 0.5], [x + 0.36, F + 1.62, z + 0.2], 0.012, 5, { color: 0xd8dde2 });
    for (let k = 0; k < 8; k++) s.puff([x + s.rng.range(-0.2, 0.2), F + 1.2, z + 0.55 + s.rng.range(-0.2, 0.2)], [s.rng.range(-0.05, 0.05), 0.55, 0.05], { phase: s.rng.next(), life: 2.2, from: 0.12, to: 0.5, alpha: 0.3 });
  });
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - k; i++) cuia(d, -2.05 + k * 0.03, top + i * 0.07, z + 1.35 - k * 0.3, 0.17, false);
  for (let i = 0; i < 5; i++) bottle(d, 1.75 + (i % 3) * 0.14, top, z + 1.6 - Math.floor(i / 3) * 0.16, [PAL.red, PAL.gold, 0x1fa85a, 0xff8a1f, PAL.red][i], 0.24);
  cuia(d, 0.5, top, z + R * 0.866 + 0.12, 0.16, true);
  cuia(d, -0.6, top, z + R * 0.866 + 0.16, 0.16, true);
  s.sign('taca.menu', -4.9, s.g(-4.9, 5.6) + 1.35, 5.6, 1.25, 1.59, { glow: 0.45, rotY: 0.2 });
  s.in(-4.9, s.g(-4.9, 5.6), 5.57, 0.2, () => {
    for (const q of [-0.5, 0.5]) d.box('woodPainted', q, 0, -0.05, 0.07, 2.25, 0.07, { color: 0x6e4a2c });
    d.box('woodPainted', 0, 0.5, -0.02, 1.36, 1.7, 0.04, { color: 0x0b5f42, bottom: true });
    s.solid(0, 0, 0, 1.3, 2.2, 0.15, 0, 'wood');
  });

  // Terrace furniture under big two-tone parasols.
  for (const [x, zz, c0, c1, c] of [[-4.6, 2.2, 0xff8a1f, 0xfff6e6, PAL.gold], [4.7, 2.6, 0x1fa85a, 0xfff6e6, 0xff6fae], [4.9, -3.4, 0xff6fae, 0xfff6e6, 0x1f9fb5]] as const) {
    tableSet(s, x, zz, s.rng, c);
    parasol(s, x, s.g(x, zz), zz, 1.7, 2.45, c0, c1);
    d.cyl('metalPaint', x + 0.05, s.g(x, zz) + 0.735, zz - 0.25, 0.09, 0.14, 0.07, 10, { color: 0x6b3a1c });
  }
  const g = (x: number, zz: number) => s.g(x, zz);
  for (const [x, zz] of [[-6.6, 6.4], [6.6, 6.4], [-6.6, -6.4], [6.6, -6.4]]) {
    d.tube('woodPainted', [x, g(x, zz), zz], [x, g(x, zz) + 3.9, zz], 0.07, 7, { color: 0x8a6a44 });
    s.pillar(x, g(x, zz), zz, 0.1, 3.8, 'wood');
    bulbs(s, [x, g(x, zz) + 3.8, zz], [0, F + 4.6, z], 0.5, 0.6, [0xffd9a0, 0xff9a5a]);
  }
  bunting(d, [-6.6, g(-6.6, 6.4) + 3.5, 6.4], [6.6, g(6.6, 6.4) + 3.5, 6.4], cols, 0.7, 0.32);
  potPlant(s, -6.2, g(-6.2, 5), 5.0, 1.5, 0xff6fae, 'fern');
  potPlant(s, 6.2, g(6.2, 5), 5.2, 1.5, 0x1f9fb5, 'flower');
  tree(s, -5.4, -4.8, 0.85);
  banana(s, 6.2, -5.8, 0.9);
  bush(s, -2.4, -6.2, 0.7, { flowers: [PAL.red, PAL.gold] });
  bench(s, 2.2, -5.9, 0, 0x1fa85a);
  litterBin(s, 2.9, 5.9, 0x1fa85a);
  drum(s, -2.9, F - 0.02, z - 2.5, 0x2f7fd0);
  s.pool(0, F + 0.04, z + 1.6, 6.5, 5.2, 0x6a3c18);
}

function stool(b: B, x: number, y: number, z: number, color: number) {
  turn(b, 'metalPaint', x, y + 0.62, z, [[0.14, 0], [0.18, 0.03], [0.18, 0.07], [0, 0.09]], 11, { color });
  b.cyl('metalPaint', x, y, z, 0.17, 0.05, 0.05, 11, { color: 0xc9d0d6 });
  b.tube('metalPaint', [x, y, z], [x, y + 0.63, z], 0.03, 6, { color: 0xc9d0d6 });
}

/** Lacquered gourd bowl; `full` serves it with tucupi, shrimp and jambu. */
function cuia(b: B, x: number, y: number, z: number, r: number, full: boolean) {
  turn(b, 'metalPaint', x, y, z, [[0.001, 0], [r * 0.55, r * 0.06], [r * 0.9, r * 0.36], [r, r * 0.72], [r * 0.95, r * 0.74], [r * 0.84, r * 0.4], [r * 0.4, r * 0.14]], full && r > 0.5 ? 22 : 12, { color: 0x3a1c10, tint: (q, h) => (h > r * 0.4 && h < r * 0.62 && q > r * 0.9 ? 0xffb050 : 0xffffff) });
  if (!full) return;
  b.cyl('metalPaint', x, y + r * 0.58, z, r * 0.9, r * 0.92, r * 0.03, r > 0.5 ? 20 : 10, { color: 0xf0c02c });
  if (r < 0.5) return;
  for (let i = 0; i < 5; i++) {
    const q = i * 1.25 + 0.3, cx = x + Math.cos(q) * r * 0.5, cz = z + Math.sin(q) * r * 0.5;
    pipe(b, 'metalPaint', [[cx - 0.16, y + r * 0.62, cz], [cx - 0.1, y + r * 0.78, cz + 0.07], [cx + 0.08, y + r * 0.8, cz + 0.06], [cx + 0.18, y + r * 0.66, cz - 0.04]], (t) => 0.095 * (1 - t * 0.6), 7, { color: 0xff7a4a, caps: true });
    b.sphere('matte', x + Math.cos(q + 0.6) * r * 0.55, y + r * 0.63, z + Math.sin(q + 0.6) * r * 0.55, 0.2, 0.05, 0.14, 7, { color: i % 2 ? 0x2f8f3a : 0x49a842 });
  }
}

// ------------------------------------------------------------------------------------------- Açaí do Mano

export function buildAcaiteria(s: Site) {
  const { a, d } = s, PUR = 0x6a1f8f, LIME = 0x9fd64a;
  lot(s, 14, 14, checker(0xd8c8e4, 0xf1e9f4));
  const x0 = -5.6, x1 = 3.8, cx = (x0 + x1) / 2, w = x1 - x0, z0 = -6.4, z1 = 0.6, cz = (z0 + z1) / 2, H = 3.5;
  const F = Math.max(s.g(x0, z1), s.g(x1, z1), s.g(cx, z0)) + 0.2;
  a.box('concrete', cx, F - 0.9, cz + 0.9, w + 0.5, 0.9, z1 - z0 + 2.4, { color: 0xc9bfae, topColor: 0xb58fd0 });
  s.solid(cx, F - 0.9, cz + 0.9, w + 0.5, 0.9, z1 - z0 + 2.4);
  s.soup([[cx - w / 2 - 0.2, s.g(cx, 3.4) - 0.02, 3.5], [cx + w / 2 + 0.2, s.g(cx, 3.4) - 0.02, 3.5], [cx + w / 2 + 0.2, F, 2.6], [cx - w / 2 - 0.2, s.g(cx, 3.4) - 0.02, 3.5], [cx + w / 2 + 0.2, F, 2.6], [cx - w / 2 - 0.2, F, 2.6]], 'concrete');
  a.quad('concrete', [cx - w / 2 - 0.2, s.g(cx - 4, 3.4) + 0.01, 3.5], [cx + w / 2 + 0.2, s.g(cx + 4, 3.4) + 0.01, 3.5], [cx + w / 2 + 0.2, F, 2.6], [cx - w / 2 - 0.2, F, 2.6], { color: 0xb9a9c9 });
  a.box('plaster', cx, F, cz, w, H, z1 - z0, { color: PUR, skip: '+y' });
  a.box('plaster', cx, F, cz, w + 0.05, 0.9, z1 - z0 + 0.05, { color: LIME, skip: '+y' });
  a.box('plaster', cx, F + H, cz, w + 0.4, 0.8, z1 - z0 + 0.4, { color: 0x4a1268, topColor: 0x8a7a94, bottom: true });
  a.box('plaster', cx, F + H + 0.72, cz, w + 0.55, 0.14, z1 - z0 + 0.55, { color: LIME, bottom: true });
  s.solid(cx, F, cz, w, H + 0.8, z1 - z0);
  // Painted drips running down from the parapet: the shop itself is a full bowl.
  for (let i = 0; i < 16; i++) {
    const x = x0 + 0.3 + i * ((w - 0.6) / 15), l = 0.25 + ((i * 7) % 5) * 0.16;
    prism(d, 'metalPaint', x, F + H + 0.02, z1 + 0.05, [[-0.3, 0.1], [-0.3, -0.06], [-0.13, -0.16], [-0.12, -l], [0, -l - 0.13], [0.12, -l], [0.13, -0.16], [0.3, -0.06], [0.3, 0.1]], 0.08, { color: 0x3a0f52 });
  }

  // Serving hatch, door and window.
  const bar = cx - 1.5;
  d.box('metalPaint', bar, F + 1.0, z1 + 0.012, 4.2, 1.45, 0.02, { color: 0x20102a });
  rbox(a, 'plaster', bar, F + 0.94, z1 + 0.25, 4.6, 0.09, 0.62, 0.03, { color: 0xffffff });
  for (const y of [1.55, 2.0]) {
    d.box('woodPainted', bar, F + y, z1 + 0.09, 4.0, 0.035, 0.18, { color: LIME, bottom: true });
    for (let i = 0; i < 11; i++) {
      if ((i * 3 + y * 10) % 4 < 1) continue;
      const x = bar - 1.8 + i * 0.36;
      if (i % 3) turn(d, 'metalPaint', x, F + y + 0.035, z1 + 0.1, [[0.05, 0], [0.075, 0.18], [0, 0.18]], 8, { color: i % 2 ? 0x4a1268 : 0xffffff });
      else bottle(d, x, F + y + 0.035, z1 + 0.1, FESTA[i % 6], 0.27);
    }
  }
  pulper(s, bar + 1.5, F + 1.03, z1 + 0.28);
  for (let i = 0; i < 3; i++) bowl(d, bar - 1.4 + i * 0.75, F + 1.03, z1 + 0.34, 0.15);
  doorway(s, x1 - 1.35, F, z1, 1.05, 2.3, { color: LIME, frame: 0xffffff, glass: true });
  s.sign('acai.menu', bar - 2.85, F + 1.75, z1 + 0.05, 1.0, 1.27, { glow: 0.5 });
  windowUnit(s, x1, F + 1.1, cz, 1.8, 1.3, { frame: 0xffffff, rotY: Math.PI / 2, shutters: LIME });
  condenser(d, x0, F + 2.2, cz, -Math.PI / 2);
  // Awning in two purples.
  for (let i = 0; i < 12; i++) {
    const x = bar - 2.4 + i * 0.4, c = i % 2 ? 0xffffff : 0x8d3bd1;
    cloth(d, [x, F + 2.45, z1 + 1.35], [x + 0.4, F + 2.45, z1 + 1.35], [x + 0.4, F + 2.95, z1 + 0.05], [x, F + 2.95, z1 + 0.05], c);
    cloth(d, [x, F + 2.22, z1 + 1.35], [x + 0.4, F + 2.22, z1 + 1.35], [x + 0.4, F + 2.45, z1 + 1.35], [x, F + 2.45, z1 + 1.35], shade(c, 0.86), 0.2);
  }
  s.sign('acai.main', cx, F + H + 0.62, z1 + 0.36, 5.4, 1.52, { glow: 0.65 });
  d.box('metalPaint', cx, F + H - 0.18, z1 + 0.28, 5.55, 1.62, 0.12, { color: LIME, bottom: true });

  // The giant bowl with everything on top.
  const by = F + H + 1.75, bz = cz + 0.9;
  turn(d, 'metalPaint', cx, F + H + 0.8, bz, [[1.5, 0], [1.5, 0.14], [1.0, 0.3], [0.86, 0.8], [1.0, 1.0]], 20, { color: LIME });
  bowl(d, cx, by, bz, 2.3);
  s.solid(cx, F + H + 0.8, bz, 3, 3, 3);
  for (const q of [-1, 1]) {
    d.push(cx + q * 3.6, F + H + 0.85, z1 - 0.5, -q * 0.3, -0.6);
    rbox(d, 'metalPaint', 0, 0, 0, 0.44, 0.28, 0.2, 0.03, { color: 0x2b3238, under: true });
    d.quad('lampGlow', [-0.17, 0.04, 0.103], [0.17, 0.04, 0.103], [0.17, 0.23, 0.103], [-0.17, 0.23, 0.103], { color: 0xf4e0ff });
    d.pop();
    s.halo(cx + q * 3.6, F + H + 1.05, z1 - 0.4, 1, 0x7a5a90);
  }
  s.halo(cx, by + 1.4, bz + 1, 4.4, 0x2c1a3a);

  // Palm-fibre baskets of fruit by the door, tables outside, the palms it all came from.
  for (const [x, z, r] of [[3.0, 1.5, 0.34], [3.55, 1.15, 0.3], [3.45, 1.85, 0.32]] as const) basket(d, x, F, z, r);
  for (const [x, z, c] of [[-3.9, 1.9, 0x8d3bd1], [-1.4, 5.2, LIME], [2.6, 5.0, 0x8d3bd1], [-5.0, 5.4, 0xffffff]] as const) {
    if (z < 2.5) {
      chair(d, x - 0.5, F, z, 0.4, c);
      continue;
    }
    tableSet(s, x, z, s.rng, c);
    bowl(d, x - 0.15, s.g(x, z) + 0.735, z + 0.08, 0.12);
    parasol(s, x, s.g(x, z), z, 1.45, 2.35, 0x6a1f8f, LIME);
  }
  acaiClump(s, 5.6, -1.2, 7.6);
  acaiClump(s, 5.4, -4.6, 6.8);
  bush(s, 5.6, 1.8, 0.75, { flowers: [0xb06ae0, 0xffffff] });
  potPlant(s, -6.3, s.g(-6.3, 3.4), 3.6, 1.5, PUR, 'fern');
  bulbs(s, [x0, F + H + 0.2, z1 + 0.3], [-6.4, s.g(-6.4, 6.6) + 3.2, 6.6], 0.4, 0.55, [0xd9a0ff, 0xc8ff9a]);
  bulbs(s, [x1, F + H + 0.2, z1 + 0.3], [6.4, s.g(6.4, 6.6) + 3.2, 6.6], 0.4, 0.55, [0xd9a0ff, 0xc8ff9a]);
  bulbs(s, [-6.4, s.g(-6.4, 6.6) + 3.2, 6.6], [6.4, s.g(6.4, 6.6) + 3.2, 6.6], 0.6, 0.55, [0xd9a0ff, 0xc8ff9a]);
  for (const x of [-6.4, 6.4]) {
    d.tube('metalPaint', [x, s.g(x, 6.6), 6.6], [x, s.g(x, 6.6) + 3.3, 6.6], 0.05, 6, { color: PUR });
    s.pillar(x, s.g(x, 6.6), 6.6, 0.08, 3.2, 'metal');
  }
  s.pool(cx, F + 0.03, 2, 5.6, 1.6, 0x4a2c5a);
  s.groundPool(0, 5, 7, 2.6, 0x3a2a40);
  litterBin(s, 5.4, 3.4, LIME);
}

/** Bowl of acai with banana, granola, mint and a spoon, at any size. */
function bowl(b: B, x: number, y: number, z: number, r: number) {
  const big = r > 1, seg = big ? 28 : 12;
  turn(b, 'metalPaint', x, y, z, [[r * 0.36, 0], [r * 0.4, r * 0.06], [r * 0.78, r * 0.3], [r, r * 0.72], [r * 0.95, r * 0.74], [r * 0.86, r * 0.56]], seg, { color: big ? 0xfff6e6 : 0x3a1c10, tint: (_, h) => (big && h > r * 0.28 && h < r * 0.34 ? 0x9fd64a : 0xffffff) });
  turn(b, 'metalPaint', x, y, z, [[r * 0.92, r * 0.6], [r * 0.9, r * 0.72], [r * 0.68, r * 0.9], [r * 0.5, r * 0.96], [r * 0.42, r * 1.08], [r * 0.2, r * 1.2], [r * 0.06, r * 1.34], [0, r * 1.36]], seg, { color: 0x35104a });
  if (!big) return;
  // Swirl ridge winding up the scoop.
  pipe(b, 'metalPaint', Array.from({ length: 46 }, (_, i) => {
    const t = i / 45, a = t * Math.PI * 5.2, q = r * lerp(0.86, 0.06, t);
    return [x + Math.cos(a) * q, y + r * lerp(0.74, 1.36, t ** 0.9), z + Math.sin(a) * q] as V3;
  }), (t) => r * lerp(0.075, 0.03, t), 7, { color: 0x4d1a68 });
  for (let i = 0; i < 9; i++) {
    const a = -0.2 + i * 0.29, q = r * 0.76;
    b.push(x + Math.cos(a) * q, y + r * 0.92, z + Math.sin(a) * q, -a, 0, 0.5);
    b.cyl('metalPaint', 0, -0.04, 0, r * 0.125, r * 0.125, r * 0.06, 14, { color: 0xfff0b8, bottomCap: true });
    for (let k = 0; k < 3; k++) b.sphere('metalPaint', Math.cos(k * 2.1) * r * 0.03, r * 0.045, Math.sin(k * 2.1) * r * 0.03, r * 0.014, r * 0.006, r * 0.014, 5, { color: 0x5a3a1c });
    b.pop();
  }
  for (let i = 0; i < 46; i++) {
    const a = 2.9 + (i % 23) * 0.115 + (i > 22 ? 0.05 : 0), q = r * (0.62 + ((i * 7) % 9) * 0.03);
    b.sphere('metalPaint', x + Math.cos(a) * q, y + r * (0.96 - (q / r - 0.62) * 0.55), z + Math.sin(a) * q, r * 0.045, r * 0.03, r * 0.035, 5, { color: [0xd9a04a, 0xb8782c, 0xf0c878][i % 3] });
  }
  for (const [a, k] of [[1.9, 1], [2.35, 0.8], [2.7, 0.9]]) prism(b, 'matte', x + Math.cos(a) * r * 0.3, y + r * 1.32, z + Math.sin(a) * r * 0.3, [[0, 0], [0.12, 0.1], [0.17, 0.26], [0.1, 0.44], [0, 0.56], [-0.1, 0.44], [-0.17, 0.26], [-0.12, 0.1]], 0.03, { scale: r * 0.7 * k, rotY: -a + 1.2, rotX: -0.55, color: 0x3fa04a });
  pipe(b, 'metalPaint', [[x + r * 0.35, y + r * 0.95, z - r * 0.35], [x + r * 0.95, y + r * 1.5, z - r * 0.75], [x + r * 1.35, y + r * 1.86, z - r * 1.0]], r * 0.045, 8, { color: 0xffc21c, caps: true });
}

function basket(b: B, x: number, y: number, z: number, r: number) {
  turn(b, 'woodPainted', x, y, z, [[r * 0.72, 0], [r * 0.95, r * 0.5], [r, r * 1.15], [r * 0.93, r * 1.15], [r * 0.88, r * 0.9]], 12, { color: 0xc9a15c });
  for (let i = 0; i < 4; i++) ringSolid(b, 'woodPainted', x, y + r * (0.15 + i * 0.32), z, r * (0.79 + i * 0.07), r * 0.035, { seg: 12, sides: 4, color: i % 2 ? 0x8a6236 : 0xb58a48 });
  b.sphere('matte', x, y + r * 0.95, z, r * 0.88, r * 0.36, r * 0.88, 10, { color: 0x2c1138, half: true });
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, q = Math.sqrt((i + 0.5) / 26);
    b.sphere('metalPaint', x + Math.cos(a) * q * r * 0.8, y + r * (0.97 + 0.34 * Math.sqrt(1 - q * q)), z + Math.sin(a) * q * r * 0.8, r * 0.09, r * 0.09, r * 0.09, 5, { color: i % 3 ? 0x3a1650 : 0x241030 });
  }
}

/** Fruit pulper: the noisy heart of every acai shop. */
function pulper(s: Site, x: number, y: number, z: number) {
  const d = s.d;
  rbox(d, 'metal', x, y, z, 0.42, 0.3, 0.36, 0.03, { color: 0xc9d0d6 });
  turn(d, 'metal', x, y + 0.3, z, [[0.15, 0], [0.15, 0.26], [0.2, 0.3], [0.26, 0.42], [0.24, 0.42], [0.17, 0.3]], 14, { color: 0xe0e5e9 });
  d.tube('metal', [x, y + 0.2, z + 0.18], [x, y + 0.14, z + 0.32], 0.03, 7, { color: 0xc9d0d6 });
  d.sphere('metalPaint', x, y + 0.7, z, 0.2, 0.06, 0.2, 9, { color: 0x35104a });
}

// ------------------------------------------------------------------------------------------ Kikão do Bodó

export function buildKikao(s: Site) {
  const { a, d } = s;
  lot(s, 14, 14, checker(0xe8c9a0, 0xf3e6cc));
  const z = -1.2, L = 6.2, W = 2.5, g = Math.max(s.g(-3, z), s.g(3, z)), F = g + 0.62, H = 2.35;
  // Rounded caravan body in ketchup and mustard.
  const cap = (r: number): P2[] => {
    const p: P2[] = [];
    for (const [cx, cz, a0] of [[L / 2 - r, W / 2 - r, 0], [-L / 2 + r, W / 2 - r, 1], [-L / 2 + r, -W / 2 + r, 2], [L / 2 - r, -W / 2 + r, 3]]) for (let i = 0; i <= 4; i++) {
      const q = ((a0 + i / 4) * Math.PI) / 2;
      p.push([cx + Math.cos(q) * r, z + cz + Math.sin(q) * r]);
    }
    return p;
  };
  const ring = cap(0.45);
  const grow = (k: number): P2[] => ring.map(([x, zz]) => [x * (1 - k / (L / 2)), z + (zz - z) * (1 - k / (W / 2))]);
  a.walls('metalPaint', ring, F - 0.25, F + 0.75, { color: 0xe8352b });
  a.walls('metalPaint', grow(-0.012), F + 0.72, F + 0.84, { color: 0xffffff });
  a.walls('metalPaint', ring, F + 0.8, F + H, { color: 0xffc21c });
  const lids: [number, number][] = [[0, H], [0.06, H + 0.16], [0.2, H + 0.27], [0.45, H + 0.32]];
  for (let i = 1; i < lids.length; i++) {
    const A = grow(lids[i - 1][0]), C = grow(lids[i][0]), n = A.length;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      a.quad('metalPaint', [A[j][0], F + lids[i - 1][1], A[j][1]], [A[k][0], F + lids[i - 1][1], A[k][1]], [C[k][0], F + lids[i][1], C[k][1]], [C[j][0], F + lids[i][1], C[j][1]], { color: 0xfff6e6 });
    }
  }
  a.poly('metalPaint', grow(0.45), F + H + 0.32, { color: 0xfff6e6 });
  a.poly('metalPaint', ring, F - 0.25, { color: 0x2b2f33, down: true });
  s.solid(0, g - 0.1, z, L, F + H + 0.3 - g + 0.1, W, 0, 'metal');
  // Wheels, drawbar, props and steps: it has not moved since 1998.
  for (const q of [1, -1]) for (const x of [-0.45, 0.45]) {
    d.push(x + 0.4, g + 0.33, z + q * (W / 2 - 0.1), 0, (q * Math.PI) / 2);
    ringSolid(d, 'matte', 0, 0, 0, 0.23, 0.1, { seg: 16, sides: 7, squash: 0.6, color: 0x1f1f21 });
    turn(d, 'metalPaint', 0, 0, 0, [[0.16, 0.07], [0.12, 0.03], [0.05, 0.06], [0, 0.06]], 12, { color: 0xffffff });
    d.pop();
  }
  pipe(d, 'metalPaint', [[L / 2 - 0.2, F - 0.2, z + 0.6], [L / 2 + 1.1, F - 0.25, z], [L / 2 - 0.2, F - 0.2, z - 0.6]], 0.05, 6, { color: 0x3a4148 });
  d.tube('metalPaint', [L / 2 + 1.05, g, z], [L / 2 + 1.05, F + 0.1, z], 0.045, 6, { color: 0x3a4148 });
  for (const x of [-2.6, 2.6]) for (const q of [-0.9, 0.9]) {
    d.box('metalPaint', x, s.g(x, z + q), z + q, 0.12, F - 0.25 - s.g(x, z + q), 0.12, { color: 0x3a4148 });
    a.box('concrete', x, s.g(x, z + q), z + q, 0.36, 0.16, 0.36, { color: 0xb0a898 });
  }

  // Hatch, counter, flap and the busy inside.
  const zf = z + W / 2, hx = -0.4;
  d.box('metalPaint', hx, F + 0.98, zf + 0.012, 4.1, 1.15, 0.02, { color: 0x2a1410 });
  rbox(d, 'metalPaint', hx, F + 0.9, zf + 0.22, 4.4, 0.07, 0.56, 0.025, { color: 0xffffff });
  for (const q of [-1, 1]) d.box('metalPaint', hx + q * 2.1, F + 0.96, zf + 0.03, 0.09, 1.2, 0.08, { color: 0xffffff });
  d.push(hx, F + 2.16, zf + 0.04, 0, -0.42);
  for (let i = 0; i < 9; i++) {
    const x = -2.12 + i * 0.471;
    d.box('metalPaint', x + 0.236, 0, 0.62, 0.465, 0.05, 1.24, { color: i % 2 ? 0xffffff : 0xe8352b, bottom: true });
  }
  d.box('lampGlow', 0, -0.05, 0.25, 3.4, 0.05, 0.07, { color: 0xfff0c8, bottom: true });
  d.pop();
  for (const q of [-1, 1]) d.tube('metalPaint', [hx + q * 2.0, F + 1.5, zf + 0.04], [hx + q * 2.0, F + 2.56, zf + 1.05], 0.016, 4, { color: 0xc9d0d6 });
  s.halo(hx, F + 1.9, zf + 0.5, 2.6, 0x8a5a28);
  d.box('metal', hx - 1.1, F + 0.97, zf + 0.06, 1.1, 0.1, 0.08, { color: 0x8a9299 });
  for (let i = 0; i < 6; i++) d.tube('metalPaint', [hx - 1.55 + i * 0.17, F + 1.09, zf + 0.02], [hx - 1.55 + i * 0.17, F + 1.09, zf + 0.14], 0.032, 6, { color: 0xb5452a, caps: true });
  for (let i = 0; i < 8; i++) bottle(d, hx + 0.1 + i * 0.13, F + 0.97, zf + 0.1 + (i % 2) * 0.09, [0xe8352b, 0xffc21c, 0xfff6e6][i % 3], 0.24);
  for (let i = 0; i < 4; i++) miniKikao(d, hx + 1.35 + (i % 2) * 0.3, F + 0.98, zf + 0.2 + Math.floor(i / 2) * 0.16, 0.24);
  s.sign('kikao.menu', hx + 2.72, F + 1.35, zf + 0.05, 0.78, 0.99, { glow: 0.6 });
  s.sign('kikao.menu', -4.9, s.g(-4.9, 5.4) + 1.35, 5.4, 1.2, 1.53, { glow: 0.4, rotY: 0.25 });
  s.in(-4.9, s.g(-4.9, 5.4), 5.37, 0.25, () => {
    d.box('woodPainted', 0, 0.5, -0.02, 1.32, 1.66, 0.04, { color: 0x3a1c14, bottom: true });
    for (const q of [-0.5, 0.5]) d.box('woodPainted', q, 0, -0.06, 0.07, 2.2, 0.07, { color: 0x6e4a2c });
    s.solid(0, 0, 0, 1.3, 2.1, 0.15, 0, 'wood');
  });
  s.in(-L / 2, 0, z, -Math.PI / 2, () => {
    windowUnit(s, 0, F + 1.1, 0.0, 0.8, 0.7, { frame: 0xffffff, bars: 1 });
  });

  // The sign, and the reason people cross town.
  const ry = F + H + 0.32;
  for (const x of [-1.7, 1.7]) d.tube('metalPaint', [x, ry - 0.1, z + 0.2], [x, ry + 1.5, z + 0.2], 0.05, 6, { color: 0x3a4148 });
  s.sign('kikao.main', 0, ry + 0.52, zf - 0.32, 4.7, 1.32, { glow: 0.7 });
  d.box('metalPaint', 0, ry - 0.2, zf - 0.4, 4.85, 1.44, 0.1, { color: 0xb01016, bottom: true });
  hotDog(d, 0, ry + 2.0, z + 0.1, 5.6);
  s.halo(0, ry + 2.1, z + 1.4, 3.6, 0x33200e);
  for (const q of [-1, 1]) {
    d.push(q * 2.9, ry + 0.08, zf - 0.3, -q * 0.5, -0.75);
    rbox(d, 'metalPaint', 0, 0, 0, 0.36, 0.24, 0.18, 0.03, { color: 0x2b3238, under: true });
    d.quad('lampGlow', [-0.13, 0.04, 0.093], [0.13, 0.04, 0.093], [0.13, 0.2, 0.093], [-0.13, 0.2, 0.093], { color: 0xfff0d0 });
    d.pop();
    s.halo(q * 2.9, ry + 0.3, zf - 0.1, 0.8, 0x8a6a40);
  }
  for (let i = 0; i < 6; i++) s.puff([hx - 1.1, F + 1.2, zf + 0.15], [0.02, 0.5, 0.1], { phase: i / 6, life: 2, from: 0.1, to: 0.42, alpha: 0.22 });

  // Yard: tables on beer crates, squeeze-bottle bollards, speakers, generator.
  for (const [x, zz, c] of [[-3.6, 3.4, PAL.red], [0.2, 4.4, PAL.gold], [3.9, 3.2, PAL.red]] as const) {
    tableSet(s, x, zz, s.rng, c);
    if (x !== 0.2) parasol(s, x, s.g(x, zz), zz, 1.5, 2.4, 0xe8352b, 0xffc21c);
    miniKikao(d, x + 0.1, s.g(x, zz) + 0.74, zz + 0.05, 0.26);
  }
  for (const [x, c] of [[-6.3, 0xe8352b], [6.3, 0xffc21c]] as const) {
    const y = s.g(x, 6.3);
    turn(d, 'metalPaint', x, y, 6.3, [[0.32, 0], [0.36, 0.1], [0.36, 1.15], [0.28, 1.35], [0.13, 1.42], [0.12, 1.5], [0.03, 1.95], [0, 1.95]], 14, { color: c, tint: (_, h) => (h > 0.45 && h < 0.85 ? 0xffffff : h > 1.4 ? 0xf0e0c0 : 0xffffff) });
    s.pillar(x, y, 6.3, 0.38, 1.9, 'metal');
  }
  for (const [x, zz] of [[-6.4, 5.4], [6.4, 5.4], [-6.4, -4.4], [6.4, -4.4]]) {
    d.tube('woodPainted', [x, s.g(x, zz), zz], [x, s.g(x, zz) + 3.9, zz], 0.06, 6, { color: 0x8a6a44 });
    s.pillar(x, s.g(x, zz), zz, 0.09, 3.8, 'wood');
    bulbs(s, [x, s.g(x, zz) + 3.8, zz], [x > 0 ? 2.6 : -2.6, ry + 0.3, z], 0.4, 0.55, [0xffd9a0, 0xff8a6a, 0xffe27a]);
  }
  bunting(d, [-6.4, s.g(-6.4, 5.4) + 3.5, 5.4], [6.4, s.g(6.4, 5.4) + 3.5, 5.4], [0xe8352b, 0xffc21c, 0xffffff], 0.75, 0.32);
  speaker(d, 5.3, s.g(5.3, 0.4), 0.2, 0.6, 1.1, 0.5, -0.5, 0x23262b);
  crate(d, -5.4, s.g(-5.4, 0.4), 0.2, 0.2, 0.56, 0.32, 0.4, 0xe8352b);
  crate(d, -5.4, s.g(-5.4, 0.4) + 0.32, 0.2, 0.35, 0.56, 0.32, 0.4, 0xffc21c);
  crate(d, -5.9, s.g(-5.9, 0.8), 0.75, -0.2, 0.56, 0.32, 0.4, 0x2f7fd0);
  drum(s, 5.6, s.g(5.6, -2.4), -2.4, 0x3f7f4f);
  drum(s, 5.0, s.g(5, -2.8), -3.0, 0xc8301c);
  litterBin(s, 2.4, 5.9, 0xe8352b);
  tree(s, -4.9, -5.4, 0.95);
  banana(s, 5.4, -5.8, 0.9);
  bush(s, -0.6, -5.9, 0.75);
  s.groundPool(hx, 2.4, 6.4, 3.8, 0x6a3c18);
}

/** Sausage in a bun with zig-zag sauces, lying along x. */
function hotDog(b: B, x: number, y: number, z: number, L: number) {
  const r = L * 0.115;
  for (const q of [1, -1]) {
    b.push(x, y - r * 0.35, z + q * r * 0.95, 0, 0, Math.PI / 2);
    // Bun halves: fat capsules with a toasted top.
    turn(b, 'metalPaint', 0, 0, 0, Array.from({ length: 13 }, (_, i) => {
      const t = (i / 12) * 2 - 1;
      return [Math.max(0.001, r * 1.02 * (1 - Math.abs(t) ** 6) ** 0.5), t * L * 0.44] as [number, number];
    }), 14, { color: 0xe0a04a });
    b.pop();
  }
  b.push(x, y - r * 1.1, z);
  rbox(b, 'metalPaint', 0, 0, 0, L * 0.8, r * 0.7, r * 1.6, r * 0.25, { color: 0xc9883a, under: true });
  b.pop();
  const saus: V3[] = Array.from({ length: 13 }, (_, i) => {
    const t = (i / 12) * 2 - 1;
    return [x + t * L * 0.5, y + r * 0.3 + t * t * r * 0.42, z];
  });
  pipe(b, 'metalPaint', saus, (t) => r * 0.72 * (1 - Math.abs(t * 2 - 1) ** 9) ** 0.5 + 0.02, 14, { color: 0xb23a1c });
  const sauce = (phase: number, color: number, side: number) => pipe(b, 'metalPaint', Array.from({ length: 41 }, (_, i) => {
    const t = (i / 40) * 2 - 1;
    return [x + t * L * 0.43, y + r * 1.0 + t * t * r * 0.42 - Math.abs(Math.sin(i * 0.785 + phase)) * r * 0.06, z + Math.sin(i * 0.785 + phase) * r * 0.42 + side] as V3;
  }), r * 0.115, 7, { color, caps: true });
  sauce(0, 0xffc21c, 0.02);
  sauce(1.6, 0xd7141a, -0.02);
  for (let i = 0; i < 26; i++) b.sphere('metalPaint', x + (((i * 13) % 26) / 26 - 0.5) * L * 0.8, y + r * 0.62, z + (i % 2 ? 1 : -1) * r * (0.6 + ((i * 5) % 4) * 0.12), r * 0.11, r * 0.08, r * 0.1, 5, { color: [0xffe27a, 0x3c8f36, 0xe8452c][i % 3] });
}

function miniKikao(b: B, x: number, y: number, z: number, L: number) {
  rbox(b, 'metalPaint', x, y, z, L, L * 0.24, L * 0.42, L * 0.08, { color: 0xe0a04a, under: true });
  b.tube('metalPaint', [x - L * 0.55, y + L * 0.26, z], [x + L * 0.55, y + L * 0.26, z], L * 0.1, 7, { color: 0xb23a1c, caps: true });
  b.box('metalPaint', x, y + L * 0.35, z, L * 0.8, L * 0.03, L * 0.05, { color: mix(0xffc21c, 0xff9a1c, 0.3) });
}
