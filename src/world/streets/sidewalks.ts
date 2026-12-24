/** Raised sidewalks with curb stones, painted curbs, per-lot paving, and the planted median of Av. Amazonas. */
import type { ColliderSpec } from '../../core/contracts';
import { hash, Rng } from '../../core/rng';
import type { MatName } from '../../gfx/materials';
import { type Block, CURB_H, type Layout, type Lot, MEDIAN_GAP, MEDIAN_W, type P2 } from '../layout';
import { orlaZ, teamBias } from '../terrain';
import type { Ground } from './ground';
import { gridCuts, groundY } from './ground';
import { type ChunkSet, type MeshBuf, type Rgb, rgb } from './meshbuf';
import { tuft } from './roads';
import { frontage } from './util';

const STONE = 0.15;

/** Length of one painted stretch of curb. */
const DASH = 1.5;

/** Curb paint schemes, cycled along the street. Null leaves bare concrete. */
type Scheme = readonly number[] | null;
const RED: Scheme = [0xc9202a, 0xf4ece0];
const BLUE: Scheme = [0x1a52c0, 0xf0f0ea];
const YELLOW: Scheme = [0xeeb422];
const WHITE: Scheme = [0xf1ece0];

/** Emits a rounded curb stone along a -> b. `n0`, `n1` point towards the road at each end. */
export function curbStone(buf: MeshBuf, a: P2, b: P2, n0: P2, n1: P2, h: number, color: (t: number) => Rgb, extra: readonly number[] = [], depth = 0.08, width = STONE) {
  const cuts = gridCuts(a[0], a[1], b[0], b[1], extra);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let prev = -1;
  let prevC: Rgb | null = null;
  for (let i = 0; i < cuts.length; i++) {
    const t = cuts[i];
    const c = color(Math.min(0.9999, t + 1e-4 / len));
    const row = (tint: Rgb) => {
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const nx = n0[0] + (n1[0] - n0[0]) * t, nz = n0[1] + (n1[1] - n0[1]) * t;
      const y = groundY(x, z);
      const u = t * len;
      const dark: Rgb = [tint[0] * 0.55, tint[1] * 0.52, tint[2] * 0.48];
      const k = buf.v(x, y - depth, z, nx, 0.05, nz, u, 0, dark);
      buf.v(x - nx * 0.03, y + h - 0.004, z - nz * 0.03, nx * 0.7, 0.7, nz * 0.7, u, h + depth, tint);
      const ix = x - nx * width, iz = z - nz * width;
      buf.v(ix, groundY(ix, iz) + h + 0.006, iz, 0, 1, 0, u, h + depth + width, tint);
      return k;
    };
    if (i > 0) {
      const end = prevC === c ? row(c) : row(prevC!);
      quadUp(buf, prev, end, prev + 1, end + 1, nxSign(a, b, n0));
      quadUp(buf, prev + 1, end + 1, prev + 2, end + 2, nxSign(a, b, n0));
      prev = prevC === c ? end : row(c);
    } else prev = row(c);
    prevC = c;
  }
}

/** +1 when the road lies to the right of a -> b. */
const nxSign = (a: P2, b: P2, n: P2) => (-(b[1] - a[1]) * n[0] + (b[0] - a[0]) * n[1] > 0 ? 1 : -1);

function quadUp(buf: MeshBuf, a: number, b: number, c: number, d: number, s: number) {
  if (s > 0) buf.q(a, b, d, c);
  else buf.q(a, c, d, b);
}

export function buildSidewalks(layout: Layout, g: Ground, plants: ChunkSet) {
  const byBlock = new Map<number, Lot[]>();
  for (const l of layout.lots) {
    const a = byBlock.get(l.blockId);
    if (a) a.push(l);
    else byBlock.set(l.blockId, [l]);
  }
  const showy = layout.blocks.filter((b) => b.placeId && ['catedral', 'praca_cristo', 'praca_bois', 'bumbodromo'].includes(b.placeId));
  for (const b of layout.blocks) blockWalk(layout, g, plants, b, byBlock.get(b.id) ?? [], showy);
}

function blockWalk(layout: Layout, g: Ground, plants: ChunkSet, b: Block, lots: Lot[], showy: Block[]) {
  const n = b.curb.length;
  const sgn = ringSign(b.curb);
  const nor = b.curb.map((p, i): P2 => {
    const a = b.curb[(i + n - 1) % n], c = b.curb[(i + 1) % n];
    const x0 = p[1] - a[1], z0 = a[0] - p[0], x1 = c[1] - p[1], z1 = p[0] - c[0];
    const l0 = Math.hypot(x0, z0) || 1, l1 = Math.hypot(x1, z1) || 1;
    const x = x0 / l0 + x1 / l1, z = z0 / l0 + z1 / l1;
    const l = Math.hypot(x, z) || 1;
    return [(x / l) * sgn, (z / l) * sgn];
  });
  const rng = new Rng(b.id * 131 + 17);
  const owned = showy.includes(b);

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const c0 = b.curb[i], c1 = b.curb[j], i0 = b.inner[i], i1 = b.inner[j];
    const len = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]);
    if (len < 0.02) continue;
    const mx = (c0[0] + c1[0]) / 2, mz = (c0[1] + c1[1]) / 2;
    const corner = len < 3;
    const fancy = owned || showy.some((o) => mx > o.bb[0] - 20 && mx < o.bb[2] + 20 && mz > o.bb[1] - 20 && mz < o.bb[3] + 20) || mz - orlaZ(mx) < 9;

    // --- top
    const out0: P2 = [c0[0] - nor[i][0] * 0.13, c0[1] - nor[i][1] * 0.13], out1: P2 = [c1[0] - nor[j][0] * 0.13, c1[1] - nor[j][1] * 0.13];
    const slab = (t0: number, t1: number, key: MatName, color: number) => {
      const at = (p: P2, q: P2, t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const [o0, o1, k0, k1] = [at(out0, out1, t0), at(out0, out1, t1), at(i0, i1, t0), at(i0, i1, t1)];
      g.drape(key, [o0, o1, k1, k0], CURB_H, { color });
      tuck(g.chunks.at(key, mx, mz), k0, k1, at(nor[i], nor[j], t0), at(nor[i], nor[j], t1), rgb(color));
    };
    if (fancy) slab(0, 1, 'calcadao', 0xffffff);
    else if (corner) slab(0, 1, 'sidewalk', 0xf0ece4);
    else {
      let t = 0;
      for (const s of spans(i0, i1, lots)) {
        if (s.t0 > t + 0.002) slab(t, s.t0, 'sidewalk', 0xe9e4da);
        slab(Math.max(t, s.t0), s.t1, s.key, s.color);
        t = s.t1;
      }
      if (t < 0.998) slab(t, 1, 'sidewalk', 0xe9e4da);
    }

    // --- curb
    const scheme = curbScheme(layout, b, mx, mz, corner, i);
    const bare = 0.86 + 0.2 * hash(b.id, i);
    const plain: Rgb = [bare, bare * 0.985, bare * 0.95];
    const marks: number[] = [];
    if (scheme && scheme.length > 1 && !corner) for (let s = DASH; s < len; s += DASH) marks.push(s / len);
    const paint = scheme?.map(rgb);
    const gutter = corner && layout.bumpAt(mx + nor[i][0] * 0.1, mz + nor[i][1] * 0.1);
    curbStone(g.chunks.at('curb', mx, mz), c0, c1, nor[i], nor[j], CURB_H,
      (t) => (paint ? paint[corner ? i % paint.length : Math.floor((t * len) / DASH) % paint.length] : plain), marks, gutter ? 0.08 - gutter.bump.rise : undefined);

    // --- weeds in the joints, mostly in the outskirts
    if (!fancy && !corner) {
      const poor = Math.abs(teamBias(mx)) > 0.9 ? 0.42 : 0.12;
      for (let s = 1; s < len - 1; s += 2.6) {
        if (rng.next() > poor) continue;
        const inner = rng.chance(0.7);
        const t = (s + rng.range(-0.6, 0.6)) / len;
        const p: P2 = inner ? [i0[0] + (i1[0] - i0[0]) * t, i0[1] + (i1[1] - i0[1]) * t] : [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t];
        const o = inner ? 0.12 : -0.17;
        const x = p[0] + nor[i][0] * o, z = p[1] + nor[i][1] * o;
        if (!frontage(layout, x, z)) tuft(plants, x, groundY(x, z) + CURB_H, z, rng.range(0.08, 0.2), rng.next());
      }
    }
  }
}

/** Lip that slips under the block interior, hiding any seam along the building line. `n0`, `n1` point at the road. */
function tuck(buf: MeshBuf, a: P2, b: P2, n0: P2, n1: P2, color: Rgb) {
  const s = nxSign(a, b, n0);
  let prev = -1;
  for (const t of gridCuts(a[0], a[1], b[0], b[1])) {
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    const nx = (n0[0] + (n1[0] - n0[0]) * t) * 0.3, nz = (n0[1] + (n1[1] - n0[1]) * t) * 0.3;
    const y = groundY(x, z) + CURB_H;
    const k = buf.v(x, y, z, 0, 1, 0, x, z, color);
    buf.v(x - nx, y - 0.09, z - nz, 0, 1, 0, x - nx, z - nz, color);
    if (prev >= 0) quadUp(buf, prev, k, prev + 1, k + 1, s);
    prev = k;
  }
}

function ringSign(p: readonly P2[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a > 0 ? 1 : -1;
}

interface Span {
  t0: number;
  t1: number;
  key: MatName;
  color: number;
}

/** Every owner paves their own frontage, so the sidewalk changes from house to house. */
function spans(a: P2, b: P2, lots: Lot[]): Span[] {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz;
  const len = Math.sqrt(l2);
  const out: Span[] = [];
  for (const l of lots) {
    const off = Math.abs((l.x - a[0]) * dz - (l.z - a[1]) * dx) / len;
    if (off > 1) continue;
    const c = ((l.x - a[0]) * dx + (l.z - a[1]) * dz) / l2;
    const h = (l.width + 0.12) / 2 / len;
    const t0 = Math.max(0, c - h), t1 = Math.min(1, c + h);
    if (t1 - t0 < 0.3 / len) continue;
    out.push({ t0, t1, ...paving(l) });
  }
  return out.sort((p, q) => p.t0 - q.t0);
}

function paving(l: Lot): { key: MatName; color: number } {
  const r = hash(l.seed, 3), k = hash(l.seed, 5);
  const red = l.team === 'garantido';
  if (l.kind === 'vacant') return { key: 'dirt', color: 0xe6d2bb };
  if (r < 0.3) return { key: 'sidewalk', color: [0xffffff, 0xe6ded0, 0xd6d2ca, 0xf2e7d2][Math.floor(k * 4)] };
  if (r < 0.58) return { key: 'concrete', color: [0xffffff, 0xdad3c6, 0xcabca8, 0xeceae6][Math.floor(k * 4)] };
  if (r < 0.74) return { key: 'concrete', color: red ? [0xc8705c, 0xb85a4a, 0xd08a6a][Math.floor(k * 3)] : [0x8fa9cc, 0x7d97b8, 0xa9b8c8][Math.floor(k * 3)] };
  if (r < 0.88) return { key: 'cobble', color: [0xffffff, 0xe8dccb, 0xd9cfc4][Math.floor(k * 3)] };
  return { key: 'calcadao', color: [0xffffff, 0xf0e4d0][Math.floor(k * 2)] };
}

function curbScheme(layout: Layout, b: Block, x: number, z: number, corner: boolean, i: number): Scheme {
  const team = teamBias(x);
  for (const p of layout.places) if (p.kind === 'fuel' || p.kind === 'garage' || p.kind === 'hospital') if (Math.hypot(p.stop.x - x, p.stop.z - z) < 13) return YELLOW;
  if (corner) return Math.abs(x) < 170 && z > 60 && z < 430 ? YELLOW : i % 2 ? WHITE : null;
  const club = b.placeId?.startsWith('curral') || b.placeId?.startsWith('galpao') || b.placeId === 'bumbodromo' || b.placeId === 'praca_bois';
  if (club || (Math.abs(x) < 20 && z > 180)) return x < 0 ? RED : BLUE;
  const r = hash(b.id, Math.round(x / 40), Math.round(z / 40));
  if (r < 0.24 + 0.26 * Math.abs(team)) return hash(b.id, 4) < 0.5 - team * 0.45 ? RED : BLUE;
  return r > 0.86 ? WHITE : null;
}

// ------------------------------------------------------------ median

const PLANTER_H = 0.24;
const RED_BLOOM = [0xe0242c, 0xf04a3a, 0xf6e6e0, 0xc2181f].map(rgb);
const BLUE_BLOOM = [0x3a5fe0, 0x6a7df0, 0xe8ecfa, 0x7a48c8].map(rgb);

export function buildMedian(layout: Layout, g: Ground, plants: ChunkSet, colliders: ColliderSpec[], dense: boolean) {
  const palms = layout.trees.filter((t) => t.kind === 'palm');
  for (const e of layout.edges) {
    if (!e.median) continue;
    const [ax, az] = e.pts[0], [bx, bz] = e.pts[e.pts.length - 1];
    const dx = (bx - ax) / e.length, dz = (bz - az) / e.length;
    const s0 = MEDIAN_GAP, s1 = e.length - MEDIAN_GAP;
    const r = MEDIAN_W / 2;
    const at = (s: number, o: number): P2 => [ax + dx * s - dz * o, az + dz * s + dx * o];
    // Stadium outline: straight sides and half-round noses.
    const outline = (w: number): P2[] => {
      const pts: P2[] = [];
      const N = 7;
      for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * Math.PI; pts.push(at(s1 - r + Math.cos(a) * w, Math.sin(a) * w)); }
      for (let i = 0; i <= N; i++) { const a = Math.PI / 2 + (i / N) * Math.PI; pts.push(at(s0 + r + Math.cos(a) * w, Math.sin(a) * w)); }
      return pts;
    };
    const rim = outline(r), soil = outline(r - 0.17);
    const n = rim.length;
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    const buf = g.chunks.at('curb', cx, cz);
    const nor = rim.map((p, i): P2 => {
      const q = soil[i];
      const l = Math.hypot(p[0] - q[0], p[1] - q[1]);
      return [(p[0] - q[0]) / l, (p[1] - q[1]) / l];
    });
    const [red, blue, white] = [rgb(0xc9202a), rgb(0x1a52c0), rgb(0xf4efe4)];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const len = Math.hypot(rim[j][0] - rim[i][0], rim[j][1] - rim[i][1]);
      const marks: number[] = [];
      for (let s = 1.2; s < len; s += 1.2) marks.push(s / len);
      const west = (rim[i][0] + rim[j][0]) / 2 < 0;
      curbStone(buf, rim[i], rim[j], nor[i], nor[j], PLANTER_H, (t) => (len < 2 ? (i % 2 ? white : west ? red : blue) : Math.floor((t * len) / 1.2) % 2 ? white : west ? red : blue), marks, 0.08, 0.19);
    }
    // Two fills: turf with a darker planted soil bed down each side.
    for (let s = s0 + r; s < s1 - r - 0.1; s += 6) {
      const t = Math.min(s1 - r, s + 6);
      g.drape('grass', [at(s, -0.45), at(s, 0.45), at(t, 0.45), at(t, -0.45)], PLANTER_H - 0.03);
      for (const sd of [-1, 1]) g.drape('dirt', [at(s, sd * 0.45), at(s, sd * 1.05), at(t, sd * 1.05), at(t, sd * 0.45)], PLANTER_H - 0.03, { color: 0x8a7060 });
    }
    for (const [c, a0] of [[s1 - r, -Math.PI / 2], [s0 + r, Math.PI / 2]]) {
      const fan = Array.from({ length: 8 }, (_, i): P2 => at(c + Math.cos(a0 + (i / 7) * Math.PI) * 1.05, Math.sin(a0 + (i / 7) * Math.PI) * 1.05));
      g.drape('grass', fan, PLANTER_H - 0.03);
    }

    const rng = new Rng(e.id + 400);
    for (const sd of [-1, 1]) {
      for (let s = s0 + 0.5; s < s1 - 0.4; s += rng.range(0.5, 0.7)) {
        const [x, z] = at(s, sd * rng.range(0.62, 0.84));
        if (palms.some((p) => Math.hypot(p.x - x, p.z - z) < 0.55)) continue;
        const y = groundY(x, z) + PLANTER_H - 0.03;
        const wave = Math.floor((s - s0) / 5.5) % 4;
        bloom(plants, x, y, z, rng.range(0.24, 0.36), (x < 0 ? RED_BLOOM : BLUE_BLOOM)[wave], rng, dense ? 7 : 4);
      }
    }
    for (let s = s0 + 1; s < s1; s += 0.55) {
      const [x, z] = at(s + rng.range(-0.2, 0.2), rng.range(-0.4, 0.4));
      tuft(plants, x, groundY(x, z) + PLANTER_H - 0.04, z, rng.range(0.08, 0.2), rng.next());
    }

    for (let s = s0; s < s1 - 0.1; s += 6) {
      const t = Math.min(s1, s + 6);
      const [x, z] = at((s + t) / 2, 0);
      colliders.push({ kind: 'box', pos: [x, groundY(x, z) + PLANTER_H - 0.35, z], half: [r, 0.35, (t - s) / 2], rotY: Math.atan2(dx, dz), surface: 'grass', tag: 'median' });
    }
  }
}

const LEAF = [0x2f6a2c, 0x3d7d33, 0x28592a].map(rgb);

/** Low flowering clump: a faceted leafy mound dotted with petals. */
export function bloom(cs: ChunkSet, x: number, y: number, z: number, r: number, petal: Rgb, rng: Rng, flowers: number) {
  const b = cs.at('matte', x, z);
  const leaf = rng.pick(LEAF);
  const dark: Rgb = [leaf[0] * 0.4, leaf[1] * 0.42, leaf[2] * 0.4];
  const a0 = rng.next() * 6;
  const N = 6;
  const top = b.v(x, y + r * 0.95, z, 0, 1, 0, 0, 0, leaf);
  const mid = b.nv;
  for (let i = 0; i < N; i++) {
    const a = a0 + (i / N) * Math.PI * 2, k = r * rng.range(0.7, 0.95);
    b.v(x + Math.cos(a) * k, y + r * rng.range(0.5, 0.75), z + Math.sin(a) * k, Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7, 0, 0, leaf);
  }
  const low = b.nv;
  for (let i = 0; i < N; i++) {
    const a = a0 + ((i + 0.5) / N) * Math.PI * 2;
    b.v(x + Math.cos(a) * r, y - 0.02, z + Math.sin(a) * r, Math.cos(a), 0.2, Math.sin(a), 0, 0, dark);
  }
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    b.t(top, mid + j, mid + i);
    b.t(mid + i, mid + j, low + i);
    b.t(mid + j, low + j, low + i);
  }
  for (let i = 0; i < flowers; i++) {
    const a = rng.next() * 6.283, p = rng.range(0.1, 1.15);
    const nx = Math.cos(a) * Math.sin(p), ny = Math.cos(p), nz = Math.sin(a) * Math.sin(p);
    const cx = x + nx * r * 1.02, cy = y + ny * r * 1.0 + 0.02, cz = z + nz * r * 1.02;
    const s = r * rng.range(0.11, 0.19);
    // Petal quad facing outwards and up.
    const tx = -Math.sin(a), tz = Math.cos(a);
    const ux = ny * tz, uy = nz * tx - nx * tz, uz = -ny * tx;
    const v0 = b.v(cx + tx * s, cy, cz + tz * s, nx, ny, nz, 0, 0, petal);
    b.v(cx + ux * s, cy + uy * s, cz + uz * s, nx, ny, nz, 0, 0, petal);
    b.v(cx - tx * s, cy, cz - tz * s, nx, ny, nz, 0, 0, petal);
    b.v(cx - ux * s, cy - uy * s, cz - uz * s, nx, ny, nz, 0, 0, petal);
    b.q(v0, v0 + 1, v0 + 2, v0 + 3);
  }
}
