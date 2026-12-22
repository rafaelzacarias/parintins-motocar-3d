/** Where the static street furniture goes: benches, carts, bus stops, ox phones, signs. */
import { hash, Rng } from '../../core/rng';
import { type Layout, type P2, alongPoly } from '../layout';
import { teamBias } from '../terrain';
import { type Kit, TEAM, colors, standY } from './kit';
import type { Bump } from './markings';
import { bench, busStop, foodCart, litterBin, nameSign, newsStand, noticeSign, oxPhone, planter, popcornCart } from './models';
import type { Food } from './signs';
import { type Walk, clearOfStops, frontage, junctionInset, onWalk, roadUnder, side, sidewalks } from './util';

const CART_FOODS: Food[] = ['TACACÁ', 'CHURRASQUINHO', 'X-CABOQUINHO', 'MILHO VERDE', 'GUARANÁ', 'BANANA FRITA', 'BOMBOM DE CUPUAÇU', 'SORVETE'];

/** Doors sit near the middle of a facade: keep bulky things out of that line. */
export function blocksDoor(layout: Layout, x: number, z: number, half: number): boolean {
  return layout.lots.some((l) => {
    const dx = x - l.x, dz = z - l.z;
    if (Math.abs(dx) + Math.abs(dz) > 8) return false;
    const f = dx * Math.sin(l.heading) + dz * Math.cos(l.heading), u = dx * Math.cos(l.heading) - dz * Math.sin(l.heading);
    return f > -0.5 && f < 3.2 && Math.abs(u) < half + 0.7;
  });
}

export function buildFurniture(k: Kit, bumps: Bump[]) {
  const { layout } = k;
  const rng = new Rng(layout.seed + 211);
  const walks = rng.shuffle(sidewalks(layout));

  phones(k, walks);
  busStops(k, walks);
  newsStands(k, walks);
  carts(k, walks, rng);
  cornerSigns(k);
  warningSigns(k, bumps);

  // The rest is sprinkled along whatever sidewalk is still free.
  for (const w of walks) {
    const b = layout.blocks[w.block];
    const central = b.kind === 'commerce' || b.kind === 'park' || b.kind === 'landmark';
    const c = colors(w.a[0]);
    for (let s = rng.range(1, central ? 14 : 24); s < w.len - 1; s += rng.range(13, central ? 30 : 48)) {
      const r = rng.next();
      if (r < (central ? 0.26 : 0.14)) {
        spot(k, w, s, 0.72, 1, (x, y, z) => {
          bench(k.small.at(x, y, z, w.heading), c, rng.next());
          k.colliders.push({ kind: 'box', pos: [x, y + 0.42, z], half: [0.85, 0.42, 0.26], rotY: w.heading, surface: 'wood', tag: 'bench' });
        });
      } else if (r < (central ? 0.5 : 0.36)) {
        spot(k, w, s, 0.5, 0.5, (x, y, z) => litterBin(k.small.at(x, y, z, w.heading), c));
      } else if (r < (central ? 0.72 : 0.58)) {
        spot(k, w, s, 0.6, 0.85, (x, y, z) => {
          planter(k.small.at(x, y, z, w.heading), c, new Rng(Math.floor(hash(x, z) * 1e6)));
          k.colliders.push({ kind: 'cyl', pos: [x, y + 0.25, z], halfH: 0.25, r: 0.38, surface: 'concrete', tag: 'planter' });
        });
      }
    }
  }
}

/** Runs `make` if a disc of radius r fits at (s, d) on the sidewalk without blocking doors, stops or driveways. */
function spot(k: Kit, w: Walk, s: number, d: number, r: number, make: (x: number, y: number, z: number) => void, doors = r > 0.7, stop = 12): boolean {
  if (s < r || s > w.len - r) return false;
  const [x, z] = onWalk(w, s, d);
  if (!clearOfStops(k.layout, x, z, stop) || frontage(k.layout, x, z, 1 + r) || (doors && blocksDoor(k.layout, x, z, r))) return false;
  if (roadUnder(k.layout, [x, z], -1, 0.1)) return false;
  if (!k.occ.take(x, z, r)) return false;
  make(x, standY(k.layout, x, z), z);
  return true;
}

/** Nearest free sidewalk spot to a wished position. */
function nearest(walks: Walk[], x: number, z: number, max: number): { w: Walk; s: number }[] {
  const out: { w: Walk; s: number; d: number }[] = [];
  for (const w of walks) {
    if (Math.hypot((w.a[0] + w.b[0]) / 2 - x, (w.a[1] + w.b[1]) / 2 - z) > max + w.len / 2 + 1) continue;
    const tx = (w.b[0] - w.a[0]) / w.len, tz = (w.b[1] - w.a[1]) / w.len;
    const s0 = (x - w.a[0]) * tx + (z - w.a[1]) * tz;
    for (const ds of [0, 2, -2, 4, -4, 7, -7]) {
      const s = Math.max(1.2, Math.min(w.len - 1.2, s0 + ds));
      const [px, pz] = onWalk(w, s, 0.8);
      const d = Math.hypot(px - x, pz - z);
      if (d < max) out.push({ w, s, d });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

function phones(k: Kit, walks: Walk[]) {
  const wish: P2[] = [[-34, 178], [38, 184], [-250, 176], [104, 336], [-300, 336], [-396, 336], [300, 338], [396, 338], [-122, 16], [66, 35], [252, 190], [-60, 412], [64, 412]];
  for (const [x, z] of wish) {
    for (const { w, s } of nearest(walks, x, z, 26)) {
      const ok = spot(k, w, s, 0.78, 0.75, (px, y, pz) => {
        const team = px < 0 ? 'garantido' : 'caprichoso';
        oxPhone(k.small.at(px, y, pz, w.heading), team);
        k.colliders.push({ kind: 'cyl', pos: [px, y + 1.1, pz], halfH: 1.1, r: 0.36, surface: 'concrete', tag: 'phone' });
        k.lights.halo(px, y + 2.0, pz, 0.8, px < 0 ? 0xffb0a0 : 0xa0c4ff, 0.15, 0.35);
      });
      if (ok) break;
    }
  }
}

function busStops(k: Kit, walks: Walk[]) {
  const names = ['Av. Nações Unidas', 'Av. Beira-Rio', 'Rua Rui Barbosa', 'Rua Jonathas Pedrosa', 'Rua da Baixa', 'Rua Lindolfo Monteverde', 'Estrada Odovaldo Novo'];
  const placed: P2[] = [];
  for (const w of walks) {
    if (placed.length >= 14) return;
    if (!names.includes(w.edge.name) || w.edge.surface === 'dirt' || w.len < 7) continue;
    const s = w.len / 2;
    const [x, z] = onWalk(w, s, 1.2);
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 150)) continue;
    spot(k, w, s, 1.15, 2.1, (px, y, pz) => {
      placed.push([px, pz]);
      busStop(k, k.small.at(px, y, pz, w.heading), colors(px));
      const back = onWalk(w, s, 1.72);
      k.colliders.push({ kind: 'box', pos: [back[0], y + 1.2, back[1]], half: [1.65, 1.2, 0.12], rotY: w.heading, surface: 'metal', tag: 'busStop' });
    });
  }
}

function newsStands(k: Kit, walks: Walk[]) {
  for (const [x, z] of [[-60, 180], [60, 108], [160, 340]] as P2[]) {
    for (const { w, s } of nearest(walks, x, z, 40)) {
      const ok = spot(k, w, s, 1.35, 1.9, (px, y, pz) => {
        newsStand(k, k.small.at(px, y, pz, w.heading), colors(px));
        k.colliders.push({ kind: 'box', pos: [px, y + 1.3, pz], half: [1.5, 1.35, 1.0], rotY: w.heading, surface: 'metal', tag: 'kiosk' });
      });
      if (ok) break;
    }
  }
}

function carts(k: Kit, walks: Walk[], rng: Rng) {
  const lively = walks.filter((w) => {
    const b = k.layout.blocks[w.block];
    return b.kind !== 'houses' || Math.abs(w.a[0]) > 280;
  });
  const placed: P2[] = [];
  for (const w of lively) {
    if (placed.length >= 30) break;
    const s = rng.range(2, w.len - 2);
    const [x, z] = onWalk(w, s, 0.8);
    const busy = Math.abs(x) < 110 && z > 80 && z < 430;
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < (busy ? 26 : 60))) continue;
    const popcorn = placed.length % 4 === 0;
    spot(k, w, s, popcorn ? 0.75 : 0.8, popcorn ? 0.8 : 1.15, (px, y, pz) => {
      placed.push([px, pz]);
      const b = k.small.at(px, y, pz, w.heading);
      if (popcorn) popcornCart(k, b, colors(px));
      else foodCart(k, b, colors(px), CART_FOODS[placed.length % CART_FOODS.length], rng);
      k.colliders.push({ kind: 'box', pos: [px, y + 0.55, pz], half: [popcorn ? 0.52 : 0.74, 0.55, 0.36], rotY: w.heading, surface: 'wood', tag: 'cart' });
    });
  }
}

/** Enamel name plates on one corner post per junction, parallel to the streets they name. */
function cornerSigns(k: Kit) {
  const { layout } = k;
  const done: P2[] = [];
  for (const b of layout.blocks) {
    const n = b.curb.length;
    for (let i = 0; i < n; i++) {
      // Corner arcs are runs of seven close points; take the middle one.
      const p = b.curb[i], q = b.curb[(i + 1) % n], o = b.curb[(i + n - 1) % n];
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 2.4 || Math.hypot(o[0] - p[0], o[1] - p[1]) > 2.4) continue;
      const a = b.curb[(i + n - 3) % n], c = b.curb[(i + 3) % n];
      if (Math.hypot(a[0] - p[0], a[1] - p[1]) > 6 || Math.hypot(c[0] - p[0], c[1] - p[1]) > 6 || Math.hypot(a[0] - c[0], a[1] - c[1]) < 5.5) continue;
      if (done.some((d) => Math.hypot(d[0] - p[0], d[1] - p[1]) < 36)) continue;
      const l = Math.hypot(b.cx - p[0], b.cz - p[1]);
      const x = p[0] + ((b.cx - p[0]) / l) * 0.6, z = p[1] + ((b.cz - p[1]) / l) * 0.6;
      const near = [a, c].map((e) => layout.edges[layout.nearestEdge(e[0], e[1], (r) => r.city).edge]);
      if (near[0].name === near[1].name || !k.occ.take(x, z, 0.3)) continue;
      done.push([x, z]);
      const h = near.map((e) => { const m = layout.nearestEdge(x, z, (r) => r.id === e.id); return Math.atan2(m.dx, m.dz) + Math.PI / 2; });
      nameSign(k, k.small.at(x, standY(layout, x, z), z), near[0].name, h[0], near[1].name, h[1], teamBias(x) < -0.4 ? TEAM.garantido.main : teamBias(x) > 0.4 ? TEAM.caprichoso.main : 0x9ba0a4);
    }
  }
}

function warningSigns(k: Kit, bumps: Bump[]) {
  const { layout } = k;
  for (const b of bumps) {
    for (const dir of [1, -1]) {
      const h = b.heading + (dir < 0 ? Math.PI : 0);
      const fx = Math.sin(h), fz = Math.cos(h);
      // 7 m ahead of the bump on the right-hand sidewalk, facing oncoming traffic.
      const x = b.x - fx * 7 - fz * (b.width / 2 + 0.6), z = b.z - fz * 7 + fx * (b.width / 2 + 0.6);
      if (frontage(layout, x, z) || !k.occ.take(x, z, 0.3)) continue;
      noticeSign(k, k.small.at(x, standY(layout, x, z), z, h + Math.PI), 'bump');
    }
  }
  const rng = new Rng(layout.seed + 5);
  for (const n of layout.nodes) for (const id of n.edges) {
    const e = layout.edges[id];
    if (!e.city || e.median || e.length < 40 || n.edges.length < 3 || rng.chance(0.62)) continue;
    const inset = junctionInset(layout, e, n, (o) => o.city);
    if (inset <= e.width / 2 + 0.2) continue;
    const s = e.a === n.id ? inset + 6.4 : e.length - inset - 6.4;
    const q = { s, ...alongPoly(e.pts, s) };
    const sd = e.a === n.id ? -1 : 1;
    const [x, z] = side(q, sd * (e.width / 2 + 0.6));
    if (frontage(layout, x, z) || roadUnder(layout, [x, z], e.id, 0.2) || !k.occ.take(x, z, 0.35)) continue;
    noticeSign(k, k.small.at(x, standY(layout, x, z), z, Math.atan2(q.dx * -sd, q.dz * -sd)), 'pare');
  }
}
