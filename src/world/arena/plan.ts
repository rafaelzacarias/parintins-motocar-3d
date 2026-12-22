/** Ground plan of the Bumbódromo in arena space: origin at the centre of the footprint, y = 0 on the paved floor, north = -z. */
import type { ColliderSpec, Surface } from '../../core/contracts';
import type { Batcher, V3 } from '../../gfx/batcher';
import type { MatName } from '../../gfx/materials';
import { face } from './kit';

/** The floor is a stadium shape: straight sides joined by arcs around (+-CX, +-CZ). */
export const RIM = { cx: 8, cz: 18, r: 24 };
export const DEG = Math.PI / 180;

export const LOWER = { thN: 64 * DEG, thS: 40 * DEG, d0: 2.6, y0: 1.6, rows: 14, pitch: 0.9, rise: 0.44, end: 15.2, top: 7.76 };
export const UPPER = { thN: 36 * DEG, thS: 36 * DEG, wall: 18.8, d0: 19.9, y0: 10.3, rows: 11, pitch: 0.9, rise: 0.55, end: 29.8, top: 16.35 };
export const VIP = { floor: 17, d1: 36.6, ceil: 20.8 };
export const FACADE = { d: 40.5, h: 22 };
/** Half widths of the two openings. */
export const GATE_HW = 8.4;
export const EXIT_HW = 5.4;
export const TOWER = { x: 45.9, z: 52.1 };

/** A spot on the rim with its outward normal (east side; mirror x for the west). */
export interface St {
  x: number;
  z: number;
  nx: number;
  nz: number;
}

const arcN = (th: number): St => ({ x: RIM.cx + RIM.r * Math.cos(th), z: -RIM.cz - RIM.r * Math.sin(th), nx: Math.cos(th), nz: -Math.sin(th) });
const arcS = (th: number): St => ({ x: RIM.cx + RIM.r * Math.cos(th), z: RIM.cz + RIM.r * Math.sin(th), nx: Math.cos(th), nz: Math.sin(th) });

/** Stations from the north end to the south end of one side. */
export function stations(thN: number, thS: number, step = 6 * DEG, straight = 6): St[] {
  const out: St[] = [];
  const a = Math.max(1, Math.round(thN / step)), c = Math.max(1, Math.round(thS / step));
  for (let i = 0; i < a; i++) out.push(arcN(thN * (1 - i / a)));
  for (let i = 0; i <= straight; i++) out.push({ x: RIM.cx + RIM.r, z: -RIM.cz + (2 * RIM.cz * i) / straight, nx: 1, nz: 0 });
  for (let i = 1; i <= c; i++) out.push(arcS((thS * i) / c));
  return out;
}

/** Stations along the north arc only, from angle a to angle b. */
export const northArc = (a: number, b: number, n: number): St[] => Array.from({ length: n + 1 }, (_, i) => arcN(a + ((b - a) * i) / n));
export const southArc = (a: number, b: number, n: number): St[] => Array.from({ length: n + 1 }, (_, i) => arcS(a + ((b - a) * i) / n));

/** Closed outline of the floor, grown by d metres. */
export function floorOutline(d: number): [number, number][] {
  const e = [...northArc(Math.PI / 2, 0, 14), ...southArc(0, Math.PI / 2, 14)].map((s) => [s.x + s.nx * d, s.z + s.nz * d] as [number, number]);
  return [...e, ...e.map(([x, z]) => [-x, z] as [number, number]).reverse()];
}

export const rowLength = (d: number, thN: number, thS: number) => (thN + thS) * (RIM.r + d) + 2 * RIM.cz;
/** Station at arc length s along the row with offset d. */
export function rowAt(d: number, s: number, thN: number): St {
  const R = RIM.r + d, a = thN * R;
  if (s < a) return arcN(thN - s / R);
  if (s < a + 2 * RIM.cz) return { x: RIM.cx + RIM.r, z: -RIM.cz + s - a, nx: 1, nz: 0 };
  return arcS((s - a - 2 * RIM.cz) / R);
}

/** Aisle positions: angle on the north arc, z on the straight, or angle on the south arc. */
export type Aisle = ['N' | 'M' | 'S', number];
export const aisleS = (a: Aisle, d: number, thN: number) => {
  const R = RIM.r + d;
  return a[0] === 'N' ? (thN - a[1]) * R : a[0] === 'M' ? thN * R + RIM.cz + a[1] : thN * R + 2 * RIM.cz + a[1] * R;
};
export const aisleAt = (a: Aisle): St => (a[0] === 'N' ? arcN(a[1]) : a[0] === 'M' ? { x: RIM.cx + RIM.r, z: a[1], nx: 1, nz: 0 } : arcS(a[1]));
export const LOWER_AISLES: Aisle[] = [['N', 0.88], ['N', 0.52], ['N', 0.16], ['M', -10], ['M', 0], ['M', 10], ['S', 0.16], ['S', 0.5]];
export const UPPER_AISLES: Aisle[] = [['N', 0.46], ['N', 0.16], ['M', -10], ['M', 0], ['M', 10], ['S', 0.16], ['S', 0.46]];

export type Side = 1 | -1;
export const pt = (side: Side, s: St, d: number, y: number): V3 => [side * (s.x + s.nx * d), y, s.z + s.nz * d];
/** Heading of something at a station that looks outwards (away from the field). */
export const outward = (side: Side, s: St) => Math.atan2(side * s.nx, s.nz);

type Prof = [d: number, y: number][];

/**
 * Sweeps a section (offset d, height y) along the stations. Walk the profile with the visible side on the left:
 * up the front, back over the top, down the rear.
 */
export function sweep(b: Batcher, name: MatName, side: Side, st: St[], prof: Prof, color: number | ((segment: number, station: number) => number) = 0xffffff, uvScale = 1) {
  for (let k = 0; k < prof.length - 1; k++) {
    const [d0, y0] = prof[k], [d1, y1] = prof[k + 1];
    let u = 0;
    for (let i = 0; i < st.length - 1; i++) {
      const A = pt(side, st[i], d0, y0), B = pt(side, st[i + 1], d0, y0), C = pt(side, st[i + 1], d1, y1), D = pt(side, st[i], d1, y1);
      const o = { color: typeof color === 'number' ? color : color(k, i), uvOffset: [u, 0] as [number, number], uvScale };
      if (side > 0) b.quad(name, A, B, C, D, o);
      else b.quad(name, B, A, D, C, o);
      u += Math.hypot(B[0] - A[0], B[2] - A[2]) * uvScale;
    }
  }
}

/** Closes the end of a swept solid with a wall down to `base`. `at` 0 = north end, 1 = south end. */
export function endWall(b: Batcher, name: MatName, side: Side, s: St, at: 0 | 1, prof: Prof, base: number, color?: number) {
  const k = at ? 1 : -1;
  const want: V3 = [-side * s.nz * k, 0, s.nx * k];
  for (let i = 0; i < prof.length - 1; i++) {
    const [d0, y0] = prof[i], [d1, y1] = prof[i + 1];
    if (Math.abs(d1 - d0) < 1e-3) continue;
    face(b, name, [pt(side, s, d0, base), pt(side, s, d1, base), pt(side, s, d1, y1), pt(side, s, d0, y0)], want, { color, uvOffset: [d0, 0] });
  }
}

/** Collects collision geometry in arena space; `finish` moves it into the world. */
export class Solids {
  private specs: ColliderSpec[] = [];
  private verts: number[] = [];
  private idx: number[] = [];

  box(x: number, y: number, z: number, w: number, h: number, d: number, rotY = 0, surface: Surface = 'concrete', tag = 'arena') {
    this.specs.push({ kind: 'box', pos: [x, y + h / 2, z], half: [w / 2, h / 2, d / 2], rotY, surface, tag });
  }

  cyl(x: number, y: number, z: number, r: number, h: number, tag = 'arena') {
    this.specs.push({ kind: 'cyl', pos: [x, y + h / 2, z], halfH: h / 2, r, tag });
  }

  /** Upright slab from a to b on the ground plane. */
  wall(ax: number, az: number, bx: number, bz: number, y: number, h: number, thick: number, tag = 'arena') {
    const l = Math.hypot(bx - ax, bz - az);
    this.box((ax + bx) / 2, y, (az + bz) / 2, l + thick * 0.3, h, thick, Math.atan2(-(bz - az), bx - ax), 'concrete', tag);
  }

  quad(a: V3, b: V3, c: V3, d: V3) {
    const i = this.verts.length / 3;
    this.verts.push(...a, ...b, ...c, ...d);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  sweep(side: Side, st: St[], prof: Prof) {
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < st.length - 1; i++) {
      const p = [pt(side, st[i], ...prof[k]), pt(side, st[i + 1], ...prof[k]), pt(side, st[i + 1], ...prof[k + 1]), pt(side, st[i], ...prof[k + 1])] as const;
      if (side > 0) this.quad(p[0], p[1], p[2], p[3]);
      else this.quad(p[1], p[0], p[3], p[2]);
    }
  }

  finish(ox: number, oy: number, oz: number, tag = 'arena'): ColliderSpec[] {
    const out: ColliderSpec[] = this.specs.map((s) => (s.kind === 'mesh' ? s : { ...s, pos: [s.pos[0] + ox, s.pos[1] + oy, s.pos[2] + oz] }));
    if (this.idx.length) {
      const v = Float32Array.from(this.verts);
      for (let i = 0; i < v.length; i += 3) {
        v[i] += ox;
        v[i + 1] += oy;
        v[i + 2] += oz;
      }
      out.push({ kind: 'mesh', verts: v, idx: Uint32Array.from(this.idx), surface: 'concrete', tag });
    }
    return out;
  }
}
