/** Stunt ramps: plank kickers knocked together by the neighbourhood kids and packed-clay mounds on the back roads. */
import type { V3 } from '../../gfx/batcher';
import { hash } from '../../core/rng';
import { type Layout, type RoadEdge, alongPoly } from '../layout';
import { bankZ } from '../terrain';
import { groundY } from './ground';
import { type Kit, QUAY, colors, standY } from './kit';
import { MeshBuf, rgb } from './meshbuf';
import { tuft } from './roads';
import { side } from './util';

export interface Ramp {
  x: number;
  z: number;
  /** Direction of travel up the ramp. */
  heading: number;
}

interface Spot extends Ramp {
  kind: 'wood' | 'dirt';
}

function spots(layout: Layout): Spot[] {
  const on = (name: string, x: number, z: number, off: number, reverse: boolean, kind: Spot['kind']): Spot => {
    const hit = layout.nearestEdge(x, z, (e: RoadEdge) => e.name === name);
    const e = layout.edges[hit.edge];
    const q = { s: hit.s, ...alongPoly(e.pts, hit.s) };
    const [px, pz] = side(q, reverse ? -off : off);
    return { x: px, z: pz, heading: Math.atan2(q.dx, q.dz) + (reverse ? Math.PI : 0), kind };
  };
  const quay = (x: number, heading: number): Spot => ({ x, z: bankZ(x) - QUAY + 6.4, heading, kind: 'wood' });
  return [
    { x: -330, z: 685.5, heading: Math.PI / 2, kind: 'wood' },
    { x: -72, z: 694.5, heading: -Math.PI / 2, kind: 'wood' },
    on('Ramal do Aninga', -350, 770, 1.6, false, 'dirt'),
    on('Estrada do Macurany', -60, 768, 1.6, true, 'dirt'),
    on('Rua Paraíba', -334, 494, 1.9, false, 'wood'),
    on('Estrada do Cantagalo', 384, 686, 1.6, false, 'dirt'),
    quay(-352, Math.PI / 2),
    quay(368, -Math.PI / 2),
  ];
}

export function buildRamps(k: Kit): Ramp[] {
  const list = spots(k.layout);
  for (const r of list) {
    // Keep the run-up, the ramp and the landing clear.
    for (let v = -9; v <= 15; v += 3) k.occ.add(r.x + Math.sin(r.heading) * v, r.z + Math.cos(r.heading) * v, 2);
    if (r.kind === 'wood') plankRamp(k, r);
    else mound(k, r);
  }
  return list.map(({ x, z, heading }) => ({ x, z, heading }));
}

const W = 3.2;
const L = 4.8;
const H = 1.15;

function plankRamp(k: Kit, r: Spot) {
  const b = k.tall.at(r.x, 0, r.z, r.heading);
  const c = colors(r.x);
  const ground = (u: number, v: number) => { const p = b.world(u, 0, v); return standY(k.layout, p.x, p.z); };
  const lift = (v: number) => { const t = (v + L / 2) / L; return 0.03 + H * (0.55 * t + 0.45 * t * t); };
  const P = (u: number, v: number, h: number): V3 => [u, ground(u, v) + h, v];
  const top = (u: number, v: number): V3 => P(u, v, lift(v));
  const n = 16;
  for (let i = 0; i < n; i++) {
    const v0 = -L / 2 + (i * L) / n, v1 = v0 + L / n - 0.025;
    const o = (hash(i, r.x) - 0.5) * 0.12;
    const tone = [0xf3dcb6, 0xe2c79c, 0xffe9c8, 0xd4b88c][Math.floor(hash(r.z, i) * 4)];
    const [a, d, e, f] = [top(-W / 2 + o, v0), top(W / 2 + o, v0), top(W / 2 + o, v1), top(-W / 2 + o, v1)];
    b.quad('woodPlank', d, a, f, e, { color: tone });
    b.quad('woodPlank', [a[0], a[1] - 0.05, a[2]], a, f, [f[0], f[1] - 0.05, f[2]], { color: 0xa88a62 });
    b.quad('woodPlank', d, [d[0], d[1] - 0.05, d[2]], [e[0], e[1] - 0.05, e[2]], e, { color: 0xa88a62 });
    // Painted chevrons point the way.
    if (i % 4 === 1 && i < 12) for (const s of [-1, 1]) {
      const q = (u: number, v: number): V3 => { const t = top(u, v); return [t[0], t[1] + 0.012, t[2]]; };
      const pts: V3[] = [q(0, v1 + 0.45), q(s * 1.15, v0 - 0.15), q(s * 1.15, v0 + 0.25), q(0, v1 + 0.85)];
      b.quad('woodPainted', ...((s < 0 ? pts : [pts[1], pts[0], pts[3], pts[2]]) as [V3, V3, V3, V3]), { color: 0xffc21c });
    }
  }
  // Side sheets, back frame and cross brace.
  for (const s of [-1, 1]) {
    const u = s * (W / 2 - 0.06);
    const m = 6;
    for (let i = 0; i < m; i++) {
      const v0 = -L / 2 + (i * L) / m, v1 = v0 + L / m;
      const q: V3[] = [P(u, v0, 0), P(u, v1, 0), P(u, v1, lift(v1) - 0.05), P(u, v0, lift(v0) - 0.05)];
      b.quad('woodPainted', ...((s < 0 ? q : [q[1], q[0], q[3], q[2]]) as [V3, V3, V3, V3]), { color: i % 2 ? c.pale : c.main });
    }
    b.tube('woodPlank', P(s * (W / 2 - 0.12), L / 2 - 0.08, 0), P(s * (W / 2 - 0.12), L / 2 - 0.08, H), 0.06, 6);
    b.tube('woodPlank', P(s * (W / 2 - 0.12), L / 2 - 0.05, 0.08), P(-s * (W / 2 - 0.12), L / 2 - 0.05, H - 0.12), 0.045, 5);
    // Flag poles frame the take-off.
    const base = P(s * (W / 2 + 0.16), L / 2 - 0.1, 0), tip = P(s * (W / 2 + 0.16), L / 2 - 0.1, 2.9);
    b.tube('woodPainted', base, tip, 0.03, 6, { color: 0xf4ead6, caps: true });
    const w = b.world(tip[0], tip[1], tip[2]);
    const buf = k.fine.at('flag', w.x, w.z);
    const fx = Math.sin(r.heading + Math.PI / 2 + s * 0.4), fz = Math.cos(r.heading + Math.PI / 2 + s * 0.4);
    const t = rgb(s < 0 ? c.main : 0xffc21c);
    const i = buf.v(w.x, w.y, w.z, fz, 0, -fx, 0, 0, t);
    buf.v(w.x, w.y - 0.5, w.z, fz, 0, -fx, 0.5, 0, t);
    buf.v(w.x + fx * 0.85, w.y - 0.25, w.z + fz * 0.85, fz, 0, -fx, 0.25, 1, t);
    buf.t(i, i + 1, i + 2);
  }
  // Collider: curved deck plus closed sides and back.
  const verts: number[] = [], idx: number[] = [];
  const m = 6;
  const push = (p: V3) => { const w = b.world(...p); verts.push(w.x, w.y, w.z); };
  for (let i = 0; i <= m; i++) {
    const v = -L / 2 + (i * L) / m;
    for (const u of [-W / 2, W / 2]) push(P(u, v, i ? lift(v) : -0.02));
    for (const u of [-W / 2, W / 2]) push(P(u, v, -0.2));
  }
  for (let i = 0; i < m; i++) {
    const a = i * 4, d = a + 4;
    idx.push(a, d, a + 1, a + 1, d, d + 1);
    idx.push(a, a + 2, d, d, a + 2, d + 2);
    idx.push(a + 1, d + 1, a + 3, a + 3, d + 1, d + 3);
  }
  const e = m * 4;
  idx.push(e, e + 2, e + 1, e + 1, e + 2, e + 3);
  k.colliders.push({ kind: 'mesh', verts: new Float32Array(verts), idx: new Uint32Array(idx), surface: 'wood', tag: 'ramp' });
}

function mound(k: Kit, r: Spot) {
  const len = 8.4, w = 5, nv = 14, nu = 8;
  const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
  const height = (u: number, v: number) => {
    const t = (v + len / 2) / len;
    const up = t < 0.66 ? (t / 0.66) ** 1.35 : Math.max(0, 1 - ((t - 0.66) / 0.34) ** 1.6);
    const e = Math.abs(u) / (w / 2);
    return 1.08 * up * (1 - e ** 3.5);
  };
  const at = (i: number, j: number): V3 => {
    const u = -w / 2 + (i * w) / nu, v = -len / 2 + (j * len) / nv;
    const x = r.x - fz * u + fx * v, z = r.z + fx * u + fz * v;
    const h = height(u, v);
    return [x, groundY(x, z) + h + (h > 0.1 ? (hash(i, j, r.x) - 0.5) * 0.05 : -0.03), z];
  };
  const verts: number[] = [], idx: number[] = [];
  const buf: MeshBuf = k.fine.at('dirt', r.x, r.z);
  const first = buf.nv;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = at(i, j);
    verts.push(...p);
    const a = at(Math.max(0, i - 1), j), b = at(Math.min(nu, i + 1), j), c = at(i, Math.max(0, j - 1)), d = at(i, Math.min(nv, j + 1));
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], gx = d[0] - c[0], gy = d[1] - c[1], gz = d[2] - c[2];
    let nx = ey * gz - ez * gy, ny = ez * gx - ex * gz, nz = ex * gy - ey * gx;
    const l = (ny < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
    nx *= l; ny *= l; nz *= l;
    const s = 0.88 + 0.22 * hash(i, j);
    buf.v(p[0], p[1], p[2], nx, ny, nz, p[0], p[2], [s, s * 0.97, s * 0.93]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
    buf.q(first + a, first + b, first + d, first + c);
  }
  k.colliders.push({ kind: 'mesh', verts: new Float32Array(verts), idx: new Uint32Array(idx), surface: 'dirt', tag: 'ramp' });
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1;
    const u = s * (w / 2 - 0.1 + hash(i, 1) * 0.7), v = (hash(i, 2) - 0.5) * len;
    const x = r.x - fz * u + fx * v, z = r.z + fx * u + fz * v;
    tuft(k.fine, x, groundY(x, z) + 0.02, z, 0.18 + 0.25 * hash(i, 3), hash(i, 4));
  }
}
