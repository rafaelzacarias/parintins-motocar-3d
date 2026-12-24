/** Placement of knockable props in believable little scenes: bar tables, market crates, road works, stacks to smash. */
import { hash, Rng } from '../../core/rng';
import { type Lot, alongPoly } from '../layout';
import { bankZ, orlaZ } from '../terrain';
import { PROP_KINDS } from '../props';
import { type Kit, QUAY, colors, standY } from './kit';
import { runwaySpan } from './markings';
import { clearOfStops, frontage, roadUnder, side } from './util';

const CRATES = [0xd7141a, 0x1650c2, 0xffc21c, 0x2b8a3e, 0xf27a1a, 0xf4f4f4];

/** Point on the promenade `back` metres in from the curb of Av. Beira-Rio. */
const quay = (x: number, back: number): [number, number] => [x, orlaZ(x) - 5.5 - back];

/** Pyramids of boxes and crates begging to be hit, all running along the river. */
const PYRAMIDS: { kind: string; at: [number, number]; rows: number }[] = [
  { kind: 'box', at: quay(-196, 2.4), rows: 5 },
  { kind: 'box', at: quay(-140, 2.4), rows: 4 },
  { kind: 'crate', at: [300, bankZ(300) - QUAY + 4], rows: 4 },
];

/** Claims a clear run-up through every pyramid before the solid furniture is placed. */
export function reserveStacks(k: Kit) {
  for (const p of PYRAMIDS) for (let u = -10; u <= 10; u += 2) k.occ.add(p.at[0] + u, p.at[1], 1.1);
}

export function buildClutter(k: Kit) {
  const rng = new Rng(k.layout.seed + 3131);
  const put = (kind: string, x: number, z: number, rotY: number, color?: number, up = 0) => {
    k.props.push({ kind, x, y: standY(k.layout, x, z) + up, z, rotY, color });
  };
  const ok = (x: number, z: number, r: number, stop = 12) =>
    clearOfStops(k.layout, x, z, stop) && !frontage(k.layout, x, z, 0.8 + r) && k.occ.take(x, z, r);

  /** Column of n equal things. */
  const stack = (kind: string, x: number, z: number, n: number, color?: () => number) => {
    const h = PROP_KINDS[kind].size[1] + 0.006;
    for (let i = 0; i < n; i++) put(kind, x, z, rng.range(-0.12, 0.12) + (i % 2) * 0.05, color?.(), i * h);
  };

  /** Pyramid wall of boxes, `rows` high, running along heading h. */
  const pyramid = (kind: string, x: number, z: number, h: number, rows: number) => {
    const [w, t] = [PROP_KINDS[kind].size[0] + 0.03, PROP_KINDS[kind].size[1] + 0.006];
    for (let r = 0; r < rows; r++) for (let i = 0; i < rows - r; i++) {
      const u = (i - (rows - r - 1) / 2) * w;
      put(kind, x + Math.sin(h) * u, z + Math.cos(h) * u, h + Math.PI / 2 + rng.range(-0.05, 0.05), undefined, r * t);
    }
  };

  const bar = (x: number, z: number, color: number) => {
    put('table', x, z, rng.range(-0.2, 0.2), color);
    const n = rng.int(2, 4), a0 = rng.next() * 6;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2 + rng.range(-0.25, 0.25), d = rng.range(0.74, 0.95);
      put('chair', x + Math.sin(a) * d, z + Math.cos(a) * d, a + Math.PI + rng.range(-0.4, 0.4), color);
    }
  };

  // ---- shop fronts
  const shops = rng.shuffle(k.layout.lots.filter((l) => l.kind === 'shop'));
  const front = (l: Lot, u: number, f: number): [number, number] => [l.x + Math.cos(l.heading) * u + Math.sin(l.heading) * f, l.z - Math.sin(l.heading) * u + Math.cos(l.heading) * f];
  let scenes = 0;
  for (const l of shops) {
    if (scenes >= 34) break;
    const sd = rng.sign();
    const u = sd * Math.min(l.width / 2 - 0.8, rng.range(1.9, 3.4));
    const c = colors(l.x);
    const r = hash(l.seed, 21);
    const [x, z] = front(l, u, 1.35);
    if (r < 0.3) {
      if (!ok(x, z, 1.15)) continue;
      bar(x, z, r < 0.2 ? 0xffffff : rng.pick([0xffc21c, c.main, 0xffffff]));
    } else if (r < 0.48) {
      const [ax, az] = front(l, u, 2.0);
      if (!ok(ax, az, 0.5)) continue;
      put('aboard', ax, az, l.heading + Math.PI / 2 + rng.range(-0.2, 0.2), rng.pick([c.main, 0xffc21c, 0x2b8a3e, 0xffffff]));
    } else if (r < 0.68) {
      const [ax, az] = front(l, u, 0.45);
      if (!ok(ax, az, 0.7)) continue;
      stack('bottleCrate', ax, az, rng.int(2, 3), () => rng.pick(CRATES));
      const [bx, bz] = front(l, u - sd * 0.5, 0.45);
      if (rng.chance(0.6)) stack('bottleCrate', bx, bz, 1, () => rng.pick(CRATES));
    } else if (r < 0.86) {
      const [ax, az] = front(l, u, 0.5);
      if (!ok(ax, az, 0.9)) continue;
      put('fruitCrate', ax, az, l.heading + rng.range(-0.1, 0.1));
      const [bx, bz] = front(l, u - sd * 0.62, 0.52);
      put('fruitCrate', bx, bz, l.heading + rng.range(-0.1, 0.1));
      const [cx, cz] = front(l, u + sd * 0.62, 0.5);
      if (Math.abs(u + sd * 0.62) < l.width / 2) put('sack', cx, cz, rng.next() * 6, 0xe6d3ac);
    } else {
      const [ax, az] = front(l, u, 0.5);
      if (!ok(ax, az, 0.6)) continue;
      put('bigBox', ax, az, l.heading + rng.range(-0.2, 0.2));
      const [bx, bz] = front(l, u, 1.05);
      if (rng.chance(0.6)) put('box', bx, bz, l.heading + rng.range(-0.5, 0.5));
    }
    scenes++;
  }

  // ---- neighbours' doorsteps in the outskirts: chairs out for the evening breeze, buckets, a drum
  let homes = 0;
  for (const l of rng.shuffle(k.layout.lots.filter((o) => o.kind === 'house'))) {
    if (homes >= 18) break;
    const sd = rng.sign();
    const [x, z] = front(l, sd * (l.width / 2 - 1.4), 0.75);
    if (!ok(x, z, 0.8)) continue;
    const r = rng.next();
    if (r < 0.5) {
      put('chair', x, z, l.heading + rng.range(-0.3, 0.3), 0xffffff);
      if (r < 0.3) put('stool', ...front(l, sd * (l.width / 2 - 2.1), 0.8), 0, rng.pick(CRATES));
    } else if (r < 0.75) {
      put('bucket', x, z, 0, rng.pick(CRATES));
      put('bucket', ...front(l, sd * (l.width / 2 - 1.85), 0.7), 1, rng.pick(CRATES));
    } else put('barrel', x, z, 0, rng.pick([0x1650c2, 0xc23a1a, 0x2b8a3e]));
    homes++;
  }

  // ---- litter drums at busy corners
  let bins = 0;
  for (const h of rng.shuffle([...k.layout.hails])) {
    if (bins >= 12) break;
    const x = h.px + Math.sin(h.heading) * 1.7, z = h.pz + Math.cos(h.heading) * 1.7;
    if (!ok(x, z, 0.45)) continue;
    put('bin', x, z, rng.next() * 6, colors(x).main);
    bins++;
  }

  // ---- road works: cones round a hole in the parking lane
  for (const [name, x0, z0] of [['Rua Rui Barbosa', 130, 113], ['Rua Jonathas Pedrosa', -132, 256], ['Av. Nações Unidas', -230, 416], ['Rua Silva Campos', 88, 230], ['Rua da Baixa', -447, 300]] as const) {
    const hit = k.layout.nearestEdge(x0, z0, (e) => e.name === name);
    const e = k.layout.edges[hit.edge];
    const o = e.width / 2;
    // Not on top of a lombada.
    const s0 = [0, 9, -9].map((d) => hit.s + d).find((s) => { const q = alongPoly(e.pts, s); return k.layout.bumps.every((b) => Math.hypot(b.x - q.x, b.z - q.z) > 6); });
    if (s0 === undefined) continue;
    const at = (ds: number, d: number) => side({ s: 0, ...alongPoly(e.pts, s0 + ds) }, d);
    if (!clearOfStops(k.layout, hit.x, hit.z, 14)) continue;
    for (const [s, d] of [[-3.4, o - 0.5], [-2.6, o - 1.5], [-1, o - 2.1], [0.9, o - 2.1], [2.5, o - 1.5], [3.3, o - 0.5]]) put('cone', ...at(s, d), rng.next() * 6);
    put('barrel', ...at(-0.4, o - 0.8), 0, 0xf27a1a);
    put('box', ...at(1.3, o - 0.7), 0.4);
  }

  // ---- market and port: crates, sacks, drums, and a wall of boxes begging to be hit
  for (const [x, back] of [[44, 2.4], [48, 3.4], [122, 2.6], [127, 3.6]] as const) {
    const [px, pz] = quay(x, back);
    if (!ok(px, pz, 0.9)) continue;
    stack('fruitCrate', px, pz, 2);
    put('fruitCrate', px + 0.64, pz + 0.1, 0.1);
    put('sack', px - 0.62, pz + 0.05, 1, 0xe6d3ac);
  }
  for (const p of PYRAMIDS) pyramid(p.kind, ...p.at, 0, p.rows);
  for (let i = 0; i < 3; i++) put('barrel', -146.4 + (i % 2) * 0.64, quay(-146, 1.2 + i * 0.56)[1], 0, [0x1650c2, 0xc23a1a, 0xffc21c][i]);

  // ---- tyres by the workshop
  const g = k.layout.place('oficina');
  for (let i = 0; i < 2; i++) {
    const u = (i ? 1 : -1) * (g.w / 2 + 1.7);
    const x = g.x + Math.sin(g.heading) * (g.d / 2 + 0.9) + Math.cos(g.heading) * u, z = g.z + Math.cos(g.heading) * (g.d / 2 + 0.9) - Math.sin(g.heading) * u;
    if (!roadUnder(k.layout, [x, z], -1, 0.1)) stack(i ? 'tyrePaint' : 'tyre', x, z, 3 + i, i ? () => rng.pick([0xffc21c, 0xd7141a, 0xffffff]) : undefined);
  }

  // ---- slalom on the airstrip
  const r = runwaySpan(k.layout);
  for (let i = 0; i < 11; i++) put('cone', r.x0 + 150 + i * 11, r.z + (i % 2 ? 2.4 : -2.4), rng.next() * 6);
  pyramid('barrel', r.x1 - 52, r.z - 3, 0, 3);
}
