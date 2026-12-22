/** Block interiors: draped ground, backyard clutter and the walls that close every gap in the street front. */
import * as THREE from 'three';
import { clamp } from '../../core/math';
import { hash, Rng } from '../../core/rng';
import type { Batcher } from '../../gfx/batcher';
import { type Layout, type P2, pointInPoly } from '../layout';
import { BOARDS, FAIXAS, UNLIT } from './art';
import { clothesline, plant } from './clutter';
import { emblemOf, frieze, muralOn, teamColor } from './fronts';
import { bx, face, type Kit, plate, rod, seg, slope } from './kit';
import { gate } from './openings';
import { type Look, makeLook, mix } from './palette';
import { type BlockPlan, groundY, overlaps, placePoly, toWorld } from './site';
import { tuft } from './vacant';

/** Yards sit a touch below the pavement so the sidewalk always wins. */
const YARD_DROP = 0.03;
const CELL = 5;

/** Part of a polygon on the left (keep > 0) of the line a->b. */
function clip(p: P2[], a: P2, b: P2, keep: 1 | -1): P2[] {
  const out: P2[] = [];
  const f = (q: P2) => ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) * keep;
  for (let i = 0; i < p.length; i++) {
    const u = p[i], v = p[(i + 1) % p.length], fu = f(u), fv = f(v);
    if (fu >= 0) out.push(u);
    if (fu > 0 !== fv > 0 && fu !== fv) { const t = fu / (fu - fv); if (t > 0 && t < 1) out.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); }
  }
  return out;
}

const area = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** Ground of one block: the building-line polygon on a coarse grid, minus the footprints other modules pave. */
export function yardGround(b: Batcher, plan: BlockPlan) {
  const { ring } = plan, xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  const i0 = Math.floor(Math.min(...xs) / CELL), j0 = Math.floor(Math.min(...zs) / CELL), nx = Math.ceil(Math.max(...xs) / CELL) - i0, nz = Math.ceil(Math.max(...zs) / CELL) - j0;
  const holes = plan.places.map(({ poly }) => (area(poly) > 0 ? poly : [...poly].reverse()));
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const grass = plan.block.kind === 'houses';
  const vert = (x: number, z: number) => {
    pos.push(x, groundY(x, z) - YARD_DROP, z);
    uv.push(x, z);
    const d = clamp((hash(Math.round(x / 5), Math.round(z / 5)) * 0.6 + hash(x, z, 3) * 0.4) * 1.5 - 0.35);
    grass ? col.push(1 - d * 0.08, 1 - d * 0.2, 1 - d * 0.18) : col.push(1 - d * 0.25, 1 - d * 0.2, 1 - d * 0.15);
    return pos.length / 3 - 1;
  };
  // Grid corners are shared; only cells cut by the outline or by a footprint get vertices of their own.
  const w = nx + 1, inside = new Uint8Array(w * (nz + 1)), shared = new Int32Array(w * (nz + 1)).fill(-1);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) inside[i + j * w] = pointInPoly((i0 + i) * CELL, (j0 + j) * CELL, ring) ? 1 : 0;
  const corner = (i: number, j: number) => { const k = i + j * w; return shared[k] < 0 ? (shared[k] = vert((i0 + i) * CELL, (j0 + j) * CELL)) : shared[k]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = (i0 + i) * CELL, z = (j0 + j) * CELL, q = i + j * w;
    const c: P2[] = [[x, z], [x + CELL, z], [x + CELL, z + CELL], [x, z + CELL]];
    const full = inside[q] + inside[q + 1] + inside[q + w] + inside[q + w + 1] === 4;
    const cut = holes.filter((h) => overlaps(c, h, 0));
    if (full && !cut.length) {
      const [a, d, e, f] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      idx.push(a, e, d, a, f, e);
      continue;
    }
    let poly = c;
    if (!full) {
      poly = ring;
      for (let s = 0; s < 4 && poly.length > 2; s++) poly = clip(poly, c[s], c[(s + 1) % 4], 1);
    }
    let parts = poly.length > 2 ? [poly] : [];
    for (const h of cut) {
      const next: P2[][] = [];
      for (let rest of parts) for (let s = 0; s < h.length && rest.length > 2; s++) {
        const a = h[s], e = h[(s + 1) % h.length];
        next.push(clip(rest, a, e, -1));
        rest = clip(rest, a, e, 1);
      }
      parts = next;
    }
    for (const p of parts) {
      if (p.length < 3 || Math.abs(area(p)) < 1e-3) continue;
      const base = pos.length / 3, up = area(p) < 0;
      for (const v of p) vert(v[0], v[1]);
      for (let s = 1; s < p.length - 1; s++) up ? idx.push(base, base + s, base + s + 1) : idx.push(base, base + s + 1, base + s);
    }
  }
  const g = new THREE.BufferGeometry(), nor = new Float32Array(pos.length);
  for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  // The batcher picks the culling chunk from the frame origin, so the frame moves instead of the vertices.
  const { cx, cz } = plan.block;
  b.at(cx, 0, cz).add(grass ? 'grass' : 'dirt', g, new THREE.Matrix4().makeTranslation(-cx, 0, -cz));
}

type WallKind = 'plaster' | 'brick' | 'boards' | 'gate';

interface WallStyle {
  kind: WallKind;
  look: Look;
  h: number;
  color: number;
  band: boolean;
}

/** One straight wall between two world points; the visible side is on the left-to-right front. */
function wallRun(k: Kit, rng: Rng, a: P2, c: P2, w: WallStyle, both: boolean, dress: boolean) {
  const g = seg(a[0], a[1], c[0], c[1]), L = g.len;
  if (L < 0.05) return;
  const y0 = groundY(...a), y1 = groundY(...c), mid = groundY((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
  const hi = Math.max(y0, y1, mid), lo = Math.min(y0, y1, mid);
  k.at((a[0] + c[0]) / 2, hi, (a[1] + c[1]) / 2, g.yaw);
  const low = lo - hi - 0.7, h = w.h, e = L / 2, lk = w.look;
  k.solid(0, low, -0.08, L, h - low + 0.3, 0.17);
  if (w.kind === 'gate' && L > 1.5) {
    const n = Math.max(1, Math.round(L / 3.2)), st = L / n, kind = rng.int(0, 4), sheet = rng.pick([0, 1, 1.2]);
    for (let i = 0; i <= n; i++) { const x = -e + 0.15 + ((L - 0.3) * i) / n; bx(k.base, 'plaster', x - 0.15, x + 0.15, low, h + 0.1, -0.27, 0.03, w.color, 'flrk'); bx(k.base, 'plaster', x - 0.19, x + 0.19, h + 0.1, h + 0.18, -0.31, 0.07, lk.trim, 'flrktb'); }
    for (let i = 0; i < n; i++) gate(k, -e + 0.32 + i * st * ((L - 0.3) / L), -e + (i + 1) * st * ((L - 0.3) / L) - 0.02, 0.05, h, -0.1, lk, kind, sheet);
    return;
  }
  if (w.kind === 'boards') {
    const n = Math.max(1, Math.round(L / 0.3)), t = L / n;
    for (let i = 0; i < n; i++) { const x = -e + i * t; face(k.base, 'woodPainted', x + 0.008, x + t - 0.008, low, h - 0.2 + rng.range(-0.12, 0.08), 0, mix(w.color, 0x8a6a48, rng.range(0.25, 0.6))); }
    bx(k.base, 'woodPainted', -e, e, low, h - 0.32, -0.05, -0.01, 0x8a6a48, 'fkt');
    for (const v of [0.4, h - 0.6]) bx(k.det, 'woodPainted', -e, e, v, v + 0.09, 0, 0.035, 0x8a6a48, 'ftb');
    return;
  }
  const mat = w.kind === 'brick' ? 'brick' : 'plaster', color = w.kind === 'brick' ? 0xf7e0d2 : w.color;
  if (w.band && w.kind === 'plaster') { face(k.base, mat, -e, e, low, 0.7, 0, lk.base); face(k.base, mat, -e, e, 0.7, h, 0, color); } else face(k.base, mat, -e, e, low, h, 0, color);
  bx(k.base, mat, -e, e, low, h, -0.16, 0, both ? color : 0xd8cbb8, 'k');
  bx(k.base, 'concrete', -e, e, h, h + 0.09, -0.21, 0.05, 0xe2dccf, 'fktb');
  if (L > 1.2) for (let i = 0, n = Math.max(1, Math.round(L / 3)); i <= n; i++) {
    const x = clamp(-e + (L * i) / n, -e + 0.1, e - 0.1);
    bx(k.base, w.kind === 'brick' ? 'concrete' : mat, x - 0.1, x + 0.1, low, h, 0, 0.05, w.kind === 'brick' ? 0xd6cfc0 : lk.trim, 'f');
  }
  if (!dress || L < 1.4) return;
  const r = rng.next(), z = 0.03;
  if (r < 0.3 && L > 2.6) for (let i = 0, n = Math.max(1, Math.floor(L / 3)); i < n; i++) muralOn(k, rng, lk, -e + ((i + 0.5) * L) / n, 0.18, z, Math.min(1.9, h - 0.35));
  else if (r < 0.5 && w.kind === 'plaster') frieze(k, rng, lk, -e, e, h * 0.45, Math.min(0.5, L / 8), z);
  else if (r < 0.62 && L > 3) { const f = rng.chance(0.65) ? (lk.team === 'garantido' ? 0 : 1) : rng.int(2, 3), fw = Math.min(4.2, L - 0.4); k.art(false, FAIXAS[f], -fw / 2, h * 0.5, z + 0.03, fw, fw / FAIXAS[f].aspect, UNLIT); }
  else if (r < 0.78) k.art(false, rng.pick(BOARDS), -0.75, h * 0.42, z, 1.5, 0.75, UNLIT);
  else if (r < 0.92 && w.kind === 'plaster') {
    plate(k.det, 'plaster', emblemOf(lk), 0, h * 0.55, 0, 0.95, 0.95, 0.04, teamColor(lk));
    for (const q of [-1, 1]) for (const v of [0.45, 0.65]) if (e > 0.9) rod(k.det, 'plaster', q * 0.65, h * v, q * (e - 0.15), h * v, 0, 0.03, 0.03, lk.trim);
  }
  if (rng.chance(0.3)) for (let i = 0; i < 3; i++) tuft(k.det, rng, rng.range(-e, e), -0.02, 0.06, rng.range(0.15, 0.35));
}

/** Walks a polyline, changing wall style every few metres so long stretches do not look extruded. */
function wallLine(k: Kit, rng: Rng, pts: P2[], team: Look['team'], both: boolean) {
  const style = (len: number): WallStyle => {
    const look = makeLook(rng, team, []), r = rng.next();
    const kind: WallKind = both ? (r < 0.6 ? 'plaster' : 'brick') : len > 2.4 && len < 4.6 && r < 0.5 ? 'gate' : r < 0.6 ? 'plaster' : r < 0.82 ? 'brick' : 'boards';
    return { kind, look, h: rng.range(2.1, 2.45), color: look.wall, band: rng.chance(0.5) };
  };
  // Rounded corners are many short pieces: they repeat the last solid style.
  let bend: WallStyle = { ...style(3), kind: 'plaster' };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], c = pts[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 1.2 && i > 0) { wallRun(k, rng, a, c, bend, both, false); continue; }
    const n = both ? 1 : Math.max(1, Math.round(L / rng.range(4.5, 7)));
    for (let j = 0; j < n; j++) {
      const p = (t: number): P2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
      const w = style(L / n);
      bend = w.kind === 'gate' ? { ...w, kind: 'plaster' } : w;
      wallRun(k, rng, p(j / n), p((j + 1) / n), w, both, !both);
    }
  }
}

export function closeBlock(k: Kit, plan: BlockPlan) {
  const rng = new Rng(plan.block.id * 977 + 5);
  const team = (x: number): Look['team'] => (rng.chance(clamp(0.5 - x / 320, 0.08, 0.92)) ? 'garantido' : 'caprichoso');
  for (const g of plan.gaps) wallLine(k, rng, g, team(g[0][0]), false);
  for (const { place } of plan.places) {
    const [fl, fr, br, bl] = placePoly(place, 0.05);
    const inset = (p: P2, q: P2): P2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * 0.08) / l, p[1] + ((q[1] - p[1]) * 0.08) / l]; };
    wallLine(k, rng, [inset(fl, bl), bl, br, inset(fr, br)], team(place.x), true);
  }
}

/** Sheds, washing lines, coops and vegetable beds behind the houses. */
export function yardLife(k: Kit, plan: BlockPlan, layout: Layout) {
  const { block, ring } = plan, rng = new Rng(block.id * 131 + 77);
  const solid: P2[][] = [...plan.sites.map((s) => s.ring.map((p) => toWorld(s, ...p))), ...plan.places.map((p) => placePoly(p.place, 0.4))];
  const trees = layout.trees.filter((t) => t.x > block.bb[0] && t.x < block.bb[2] && t.z > block.bb[1] && t.z < block.bb[3]);
  for (let i = 0, made = 0; i < 40 && made < 2; i++) {
    const x = rng.range(block.bb[0] + 12, block.bb[2] - 12), z = rng.range(block.bb[1] + 12, block.bb[3] - 12), yaw = rng.range(-0.2, 0.2) + rng.int(0, 3) * (Math.PI / 2);
    const kind = rng.int(0, 3), w = kind === 1 ? 6 : 3.2, d = kind === 1 ? 1 : 2.6, c = Math.cos(yaw), s = Math.sin(yaw);
    const poly = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as P2[]).map(([u, v]): P2 => [x + (u * w * c) / 2 + (v * d * s) / 2, z - (u * w * s) / 2 + (v * d * c) / 2]);
    if (!poly.every((p) => pointInPoly(p[0], p[1], ring)) || solid.some((o) => overlaps(poly, o, 0)) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < w / 2 + 0.7)) continue;
    solid.push(poly);
    made++;
    k.at(x, groundY(x, z) - YARD_DROP, z, yaw);
    const wood = rng.pick([0xb98a5a, 0x9a7a5a, 0x7fa8b8, 0xc98d6a]);
    if (kind === 0) {
      bx(k.base, rng.chance(0.5) ? 'brick' : 'woodPainted', -1.5, 1.5, -0.5, 2.1, -1.2, 1.2, wood, 'flrk');
      face(k.base, 'woodPainted', -0.45, 0.45, 0, 1.9, 1.24, 0x6b4a2c);
      slope(k.base, 'zinc', [-1.75, 2.05, 1.5], [1.75, 2.05, 1.5], [1.75, 2.6, -1.5], [-1.75, 2.6, -1.5], rng.pick([0xffffff, 0xd8a98a, 0xcfc6b8]));
    } else if (kind === 1) {
      for (const q of [-2.8, 2.8]) k.det.tube('woodPainted', [q, -0.2, 0], [q, 2.05, 0], 0.045, 5, { color: 0x8a6a48 });
      clothesline(k, rng, [-2.8, 2, 0], [2.8, 2, 0], 1.2);
    } else if (kind === 2) {
      for (const q of [-1.4, 0, 1.4]) for (const v of [-1, 1]) bx(k.base, 'woodPainted', q - 0.05, q + 0.05, -0.3, 1.3, v - 0.05, v + 0.05, 0x8a6a48, 'flrk');
      for (const v of [0.35, 0.75, 1.15]) { rod(k.det, 'woodPainted', -1.4, v, 1.4, v, 1, 0.03, 0.02, wood); bx(k.det, 'woodPainted', -1.4, 1.4, v, v + 0.06, -1.04, -1, wood, 'fk'); }
      slope(k.base, 'zinc', [-1.6, 1.25, 1.25], [1.6, 1.25, 1.25], [1.6, 1.65, -1.25], [-1.6, 1.65, -1.25], 0xd8a98a);
      for (let j = 0; j < 3; j++) { const hx = rng.range(-1.2, 1.2), hz = rng.range(-0.7, 0.8), hc = rng.pick([0xffffff, 0xa3522a, 0x2a2420]); k.det.sphere('fabric', hx, 0.2, hz, 0.17, 0.13, 0.12, 5, { color: hc }); k.det.triangle('fabric', [hx + 0.08, 0.26, hz], [hx + 0.22, 0.4, hz], [hx + 0.1, 0.46, hz], { color: hc }); k.det.triangle('fabric', [hx + 0.12, 0.44, hz], [hx + 0.2, 0.42, hz], [hx + 0.16, 0.52, hz], { color: 0xd7141a }); }
    } else for (let r = 0; r < 3; r++) {
      bx(k.base, 'woodPainted', -1.5, 1.5, -0.2, 0.1, -1 + r * 0.9, -0.5 + r * 0.9, 0x8a6a4c, 'flrkt');
      for (let j = 0; j < 5; j++) tuft(k.det, rng, -1.25 + j * 0.62, 0.1, -0.75 + r * 0.9, 0.45);
    }
    if (rng.chance(0.3)) plant(k, rng, w * 0.6, 0, 0, 1.4);
  }
}
