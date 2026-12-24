/** Shared build context for everything that stands on the streets. */
import type { ColliderSpec, DynPropSpec } from '../../core/contracts';
import type { Batcher } from '../../gfx/batcher';
import type { Vector3 } from 'three';
import { CURB_H, type Layout } from '../layout';
import { bankZ, orlaZ, terrainHeight } from '../terrain';
import { groundY } from './ground';
import { type ChunkSet, type Rgb, rgb } from './meshbuf';
import type { LightField } from './lights';
import type { Signs } from './signs';
import type { Occupancy } from './util';

export interface Kit {
  layout: Layout;
  /** Tall things that shape the skyline of a street: visible from far away. */
  tall: Batcher;
  /** Small things, hidden beyond ~170 m. */
  small: Batcher;
  /** Hand-built thin geometry (cables, flags, tufts), hidden like `small`. */
  fine: ChunkSet;
  signs: Signs;
  lights: LightField;
  lamps: Vector3[];
  colliders: ColliderSpec[];
  props: DynPropSpec[];
  occ: Occupancy;
  dense: boolean;
}

/** The promenade ends this far beyond the edge of the plateau. */
export const QUAY = 1.2;

export const onPromenade = (x: number, z: number) => Math.abs(x) < 460 && z < orlaZ(x) - 5.4 && z > bankZ(x) - QUAY;

/** Pavement height of the promenade. It runs level to the edge of the quay while the bank below falls away. */
export const quayY = (x: number, z: number) => terrainHeight(x, Math.max(z, bankZ(x) + 0.05)) + CURB_H;

/** Height of the walking surface: sidewalk, promenade or road. */
export function standY(layout: Layout, x: number, z: number): number {
  if (onPromenade(x, z) && !(Math.abs(x + 170) < 6.2 && z > -8)) return quayY(x, z);
  return groundY(x, z) + (layout.blockAt(x, z) ? CURB_H : (layout.bumpAt(x, z)?.rise ?? 0));
}

/**
 * Sagging cable drawn as an upright ribbon in the double-sided flag batch (v = 0 keeps it from fluttering): a third of
 * the triangles of a tube and never closer than five metres to the camera.
 */
export function wire(cs: ChunkSet, a: readonly [number, number, number], b: readonly [number, number, number], sag: number, r: number, seg: number, color: Rgb) {
  const buf = cs.at('flag', (a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const l = Math.hypot(dx, dz) || 1;
  // Spread the ribbon sideways too, so it keeps some width when seen from straight below.
  const nx = -dz / l, nz = dx / l, k = r * 0.7;
  let prev = -1;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = a[0] + dx * t, z = a[2] + dz * t, y = a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t);
    const v = buf.v(x + nx * k, y + r, z + nz * k, nx * 0.7, 0.7, nz * 0.7, 0, 0, color);
    buf.v(x - nx * k, y - r, z - nz * k, nx * 0.7, 0.7, nz * 0.7, 0, 0, color);
    if (prev >= 0) buf.q(prev, prev + 1, v + 1, v);
    prev = v;
  }
}

export const TEAM = { garantido: { main: 0xc9202a, pale: 0xf6efe2, dark: 0x7c0f16 }, caprichoso: { main: 0x1650c2, pale: 0xf2f4f8, dark: 0x0b2a6b } } as const;
export const colors = (x: number) => (x < 0 ? TEAM.garantido : TEAM.caprichoso);
export const BLACK = rgb(0x16161a);
