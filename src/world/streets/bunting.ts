/** Bandeirinhas: zig-zag strings of paper flags, painted posts, cloth banners and strings of bulbs. */
import { hash, Rng } from '../../core/rng';
import { type RoadEdge, SIDEWALK_W, alongPoly } from '../layout';
import { teamBias } from '../terrain';
import { BLACK, type Kit, colors, standY, wire } from './kit';
import { type Rgb, rgb } from './meshbuf';
import { type Station, frontage, roadUnder, side } from './util';

const RED = [0xd7141a, 0xfff6ea, 0xd7141a, 0xffffff, 0xb80f16, 0xfff0e0].map(rgb);
const BLUE = [0x0f4fc4, 0xfafcff, 0x0f4fc4, 0xffffff, 0x3f8cf0, 0xe8f0ff].map(rgb);
const MULTI = [0xe5232b, 0xffc21c, 0x1d64d8, 0xffffff, 0x27a04a, 0xf77f1e, 0xe84d9c, 0x22b4c8].map(rgb);
const HEART = rgb(0xe01620);
const STAR = rgb(0x1450cc);

const TOP = 6.3;

interface Festoon {
  /** Spacing of anchors along the street. */
  step: number;
  /** Second set of strings crossing the first. */
  lattice: boolean;
  /** Distance between flags on a string. */
  pitch: number;
  emblems: boolean;
  bulbs: boolean;
  s0: number;
  s1: number;
}

export function buildBunting(k: Kit) {
  const rng = new Rng(k.layout.seed + 31);
  const curral = k.layout.place('curral_caprichoso');
  const canopy: Support[][] = [[], []];
  for (const e of k.layout.edges) {
    const f = plan(k, e, rng);
    if (!f) continue;
    const rows = supports(k, e, f);
    if (rows.some((r) => r.length < 2)) continue;
    strings(k, rows, f, rng, e);
    if (e.name === 'Rua Clarindo Chaves' && Math.abs(alongPoly(e.pts, e.length / 2).x - curral.x) <= curral.w / 2) {
      // The two blocks meet at the gate. Span the junction without planting posts in the road.
      rows.forEach((row, i) => canopy[i].push(...row.map((p) => ({ ...p, s: p.x }))));
    } else cables(k, rows);
  }
  if (canopy.every((r) => r.length >= 2)) {
    for (const row of canopy) row.sort((a, b) => a.s - b.s);
    cables(k, canopy);
    const s0 = Math.max(...canopy.map((r) => r[0].s)), s1 = Math.min(...canopy.map((r) => r[r.length - 1].s));
    const slim = k.dense ? 1 : 1.6;
    strings(k, canopy, { step: 1.3 * slim, pitch: 0.34 * slim, lattice: false, emblems: true, bulbs: false, s0, s1 }, new Rng(k.layout.seed + 32));
  }
  banners(k);
}

function plan(k: Kit, e: RoadEdge, rng: Rng): Festoon | null {
  const r = rng.next(), r2 = rng.next();
  if (!e.city || e.length < 40) return null;
  const m = alongPoly(e.pts, e.length / 2);
  const slim = k.dense ? 1 : 1.5;
  const whole = { s0: 11, s1: e.length - 11 };
  if (e.median) return { step: 5.4 * slim, lattice: true, pitch: 0.4 * slim, emblems: true, bulbs: true, s0: 4, s1: e.length - 4 };
  const near = (id: string, d: number) => { const p = k.layout.place(id); return Math.max(Math.abs(m.x - p.x) - p.w / 2, Math.abs(m.z - p.z) - p.d / 2) < d; };
  if (near('bumbodromo', 26)) return { step: 6.2 * slim, lattice: k.dense, pitch: 0.41 * slim, emblems: true, bulbs: true, ...whole };
  if (near('curral_garantido', 26) || near('curral_caprichoso', 26)) return { step: 6.6 * slim, lattice: false, pitch: 0.41 * slim, emblems: true, bulbs: true, ...whole };
  if (e.name === 'Av. Beira-Rio') return r < 0.75 ? { step: 9 * slim, lattice: false, pitch: 0.42 * slim, emblems: false, bulbs: false, ...whole } : null;
  if (near('catedral', 24) || (Math.abs(m.x) < 60 && m.z < 110)) return { step: 6.8 * slim, lattice: false, pitch: 0.38 * slim, emblems: false, bulbs: true, ...whole };
  // Neighbourhood streets: whoever won the raffle paid for the flags.
  if (r > 0.62) return null;
  const a = rng.range(12, 26);
  return { step: rng.range(7, 9.5) * slim, lattice: false, pitch: 0.54 * slim, emblems: false, bulbs: r2 < 0.3, s0: a, s1: Math.min(e.length - 11, a + rng.range(34, 60)) };
}

function palette(x: number, z: number, s: number): Rgb[] {
  const t = teamBias(x);
  if (Math.abs(x) < 14 && z > 170) return MULTI;
  if (Math.abs(t) < 0.62) return hash(Math.floor(s / 14), Math.round(x)) < 0.5 ? MULTI : t < 0 ? RED : BLUE;
  return t < 0 ? RED : BLUE;
}

interface Support {
  s: number;
  x: number;
  y: number;
  z: number;
}

function supports(k: Kit, e: RoadEdge, f: Festoon) {
  const off = e.width / 2 + (k.layout.rehearsalEdges.has(e.id) ? SIDEWALK_W - 0.12 : 0.6);
  const station = (s: number): Station => ({ s, ...alongPoly(e.pts, s) });
  const poles = k.layout.poles.filter((p) => p.edge === e.id);
  // Supports along both curbs: existing poles where possible, painted posts elsewhere.
  return [-1, 1].map((sd) => {
    const out: Support[] = [];
    const gaps = Math.max(1, Math.round((f.s1 - f.s0) / 21));
    for (let i = 0; i <= gaps; i++) {
      const s = f.s0 + ((f.s1 - f.s0) * i) / gaps;
      for (const d of [0, 1.2, -1.2, 2.4, -2.4, 3.6, -3.6]) {
        const q = station(Math.max(3, Math.min(e.length - 3, s + d)));
        const [x, z] = side(q, sd * off);
        const pole = poles.find((p) => Math.hypot(p.x - x, p.z - z) < 2);
        if (pole) {
          out.push({ s: q.s, x: pole.x, z: pole.z, y: standY(k.layout, pole.x, pole.z) + TOP });
          break;
        }
        // Neither on a street that crosses nor in the valeta at its mouth.
        if (frontage(k.layout, x, z) || roadUnder(k.layout, [x, z], e.id, 0.4) || k.layout.bumpAt(x, z) || !k.occ.free(x, z, 0.35)) continue;
        k.occ.add(x, z, 0.3);
        post(k, x, z, sd < 0 ? 0 : 1);
        out.push({ s: q.s, x, z, y: standY(k.layout, x, z) + TOP });
        break;
      }
    }
    return out;
  });
}

function cables(k: Kit, rows: Support[][]) {
  for (const row of rows) for (let i = 1; i < row.length; i++) wire(k.fine, [row[i - 1].x, row[i - 1].y, row[i - 1].z], [row[i].x, row[i].y, row[i].z], 0.22, 0.008, 4, BLACK);
}

function strings(k: Kit, rows: Support[][], f: Festoon, rng: Rng, e?: RoadEdge) {
  /** Point on the longitudinal line at arc length s. */
  const anchor = (sd: number, s: number): [number, number, number] | null => {
    const row = rows[sd];
    for (let i = 1; i < row.length; i++) {
      if (s < row[i - 1].s - 0.01 || s > row[i].s + 0.01) continue;
      const t = (s - row[i - 1].s) / (row[i].s - row[i - 1].s || 1);
      return [row[i - 1].x + (row[i].x - row[i - 1].x) * t, row[i - 1].y + (row[i].y - row[i - 1].y) * t - 0.88 * t * (1 - t), row[i - 1].z + (row[i].z - row[i - 1].z) * t];
    }
    return null;
  };
  const n = Math.floor((f.s1 - f.s0) / f.step);
  for (const start of f.lattice ? [0, 1] : [0]) {
    for (let i = 0; i < n; i++) {
      const a = anchor((i + start) % 2, f.s0 + i * f.step + 0.02), b = anchor((i + start + 1) % 2, f.s0 + (i + 1) * f.step - 0.02);
      // Let the bulbs take the crossing strings and leave gaps to see the arena through.
      const flags = start === 0 && (!e?.median || i % 2 === 0);
      if (a && b) string(k, a, b, f, e, f.s0 + i * f.step, rng, flags);
    }
  }
}

/** Bamboo post wound with coloured paper. */
function post(k: Kit, x: number, z: number, i: number) {
  const c = colors(x);
  const y = standY(k.layout, x, z);
  const b = k.small.at(x, y, z, hash(x, z) * 6);
  const N = 3, h = (TOP + 0.12) / N;
  for (let j = 0; j < N; j++) b.cyl('woodPainted', 0, j * h, 0, 0.055 - j * 0.004, 0.051 - j * 0.004, h, 4, { caps: false, color: (j + i) % 2 ? c.pale : c.main });
  b.cyl('woodPainted', 0, TOP + 0.1, 0, 0.09, 0.0, 0.22, 4, { color: 0xffc21c, caps: false });
}

function string(k: Kit, a: readonly [number, number, number], b: readonly [number, number, number], f: Festoon, e: RoadEdge | undefined, s: number, rng: Rng, flags: boolean) {
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const L = Math.hypot(dx, dz);
  const ux = dx / L, uz = dz / L;
  const sag = 0.3 + L * 0.028 * rng.range(0.8, 1.2);
  const buf = k.fine.at('flag', (a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
  const pal = f.emblems ? null : palette((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, s);
  const at = (d: number): [number, number, number] => {
    const t = d / L;
    return [a[0] + dx * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + dz * t];
  };
  const style = rng.chance(0.5) ? 1 : 0;
  const w = 0.235, h = style === 1 ? 0.34 : 0.31;
  const n = Math.floor((L - 0.7) / f.pitch);
  const phase = rng.int(0, 7);
  for (let i = 0; i < n; i++) {
    if (rng.next() < 0.025) continue;
    // Sample every tie, even on bare twine: the same seed places posts on later streets.
    const hh = h * (0.94 + 0.12 * rng.next());
    const skew = (rng.next() - 0.5) * 0.05;
    if (!flags) continue;
    const d = 0.35 + i * f.pitch;
    const p = at(d), q = at(d + w);
    const emblem = f.emblems && k.dense && (i + phase) % 9 === 4;
    const cloth = pal ?? (p[0] < 0 ? RED : BLUE);
    const c = emblem ? rgb(0xfffdf6) : cloth[(i + phase) % cloth.length];
    const v = buf.v(p[0], p[1], p[2], uz, 0, -ux, 0, 0, c);
    buf.v(q[0], q[1], q[2], uz, 0, -ux, w, 0, c);
    if (style === 1 && !emblem) {
      buf.v((p[0] + q[0]) / 2 + ux * skew, (p[1] + q[1]) / 2 - hh, (p[2] + q[2]) / 2 + uz * skew, uz, 0, -ux, w / 2, 1, c);
      buf.t(v, v + 2, v + 1);
      continue;
    }
    buf.v(q[0] + ux * skew, q[1] - hh, q[2] + uz * skew, uz, 0, -ux, w, 1, c);
    buf.v(p[0] + ux * skew, p[1] - hh, p[2] + uz * skew, uz, 0, -ux, 0, 1, c);
    // Two overlapping triangles leave the swallow-tail notch of a festa junina flag.
    buf.t(v, v + 3, v + 1);
    buf.t(v, v + 2, v + 1);
    if (emblem) badge(buf, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - hh * 0.36, (p[2] + q[2]) / 2], ux, uz, 0.075, hh, p[0] < 0);
  }
  const bulbs = f.bulbs && rng.chance(0.55);
  if (!flags && !bulbs) return;
  const twine = rgb(0xe8dcc4);
  let prev = -1;
  const seg = Math.max(4, Math.round(L / 2.6));
  for (let i = 0; i <= seg; i++) {
    const p = at((i / seg) * L);
    const v = buf.v(p[0], p[1] + 0.012, p[2], uz, 0, -ux, 0, 0, twine);
    buf.v(p[0], p[1] - 0.006, p[2], uz, 0, -ux, 0, 0, twine);
    if (prev >= 0) buf.q(prev, prev + 1, v + 1, v);
    prev = v;
  }
  if (bulbs && e) for (let d = 0.8; d < L; d += 1.35) {
    const p = at(d);
    const c = !f.emblems && Math.abs(teamBias(p[0])) < 0.5 ? [0xffd27a, 0xff6a5a, 0x7ab4ff, 0x9affa0][Math.floor(d) % 4] : p[0] < 0 ? 0xff8a6a : 0x8ab8ff;
    k.lights.halo(p[0], p[1] - 0.03, p[2], 0.3, c, hash(e.id, d) * 0.5, 0.85);
  }
}

/** Tiny heart or star on both faces of a flag. */
function badge(buf: ReturnType<Kit['fine']['at']>, c: [number, number, number], ux: number, uz: number, r: number, h: number, heart: boolean) {
  const n = 10;
  const col = heart ? HEART : STAR;
  const v = 0.36;
  // Both copies keep the flag's own normal: the flutter pushes along it.
  for (const s of [1, -1]) {
    const o = s * 0.013;
    const m = buf.v(c[0] + uz * o, c[1], c[2] - ux * o, uz, 0, -ux, 0.12, v, col);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      let x: number, y: number;
      if (heart) {
        x = Math.sin(a) ** 3;
        y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
      } else {
        const q = i % 2 ? 0.42 : 1.1;
        x = Math.sin(a) * q;
        y = Math.cos(a) * q;
      }
      buf.v(c[0] + ux * x * r + uz * o, c[1] + y * r, c[2] + uz * x * r - ux * o, uz, 0, -ux, 0.12, v - (y * r) / h, col);
    }
    for (let i = 0; i < n; i++) buf.t(m, m + 1 + i, m + 1 + ((i + 1) % n));
  }
}

/** Painted cloth banners strung across the avenues. */
function banners(k: Kit) {
  const put = (name: string, x: number, z: number, key: string, flip = false) => {
    const hit = k.layout.nearestEdge(x, z, (e) => e.name === name);
    const e = k.layout.edges[hit.edge];
    const w = Math.min(e.width - 0.6, 9.6);
    const h = w / 8;
    const y = standY(k.layout, hit.x, hit.z) + 5.75;
    k.small.at(hit.x, y, hit.z, Math.atan2(hit.dx, hit.dz) + (flip ? Math.PI : 0));
    k.signs.board(k.small, `bn:${key}`, 0, -h / 2, 0, w, h, { both: true });
    for (const s of [-1, 1]) {
      const a = side(hit, s * (e.width / 2 + 0.55)), b = side(hit, s * w / 2);
      for (const dy of [0, -h]) wire(k.fine, [a[0], standY(k.layout, a[0], a[1]) + 6.2 + dy * 0.6, a[1]], [b[0], y + dy, b[1]], 0.08, 0.008, 3, BLACK);
    }
  };
  put('Av. Amazonas', 0, 194, 'welcome', true);
  put('Av. Amazonas', 0, 294, 'one');
  put('Av. Amazonas', 0, 62, 'welcome');
  put('Rua Clarindo Chaves', -404, 337, 'red');
  put('Rua Clarindo Chaves', 396, 339, 'blue');
  put('Rua São José', -356, 372, 'red');
  put('Rua da Francesa', 341, 372, 'blue');
  put('Rua Cordovil', -178, 372, 'contrario');
  put('Av. Beira-Rio', 40, 28, 'one');
}
