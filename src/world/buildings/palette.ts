/** Colour schemes. Each lot gets a hand-picked combination, nudged by its seed and kept different from its neighbour. */
import * as THREE from 'three';
import type { Team } from '../../core/contracts';
import type { Rng } from '../../core/rng';
import type { MatName } from '../../gfx/materials';

export interface Look {
  wall: number;
  trim: number;
  /** Doors, shutters, awnings. */
  accent: number;
  /** Painted base band. */
  base: number;
  iron: number;
  /** Window frames. */
  frame: number;
  roof: number;
  zinc: number;
  sideMat: MatName;
  side: number;
  team: Team;
}

type Scheme = [wall: number, trim: number, accent: number, base: number];

const RED: Scheme[] = [
  [0xc92a2a, 0xfff6e6, 0xffc21c, 0x8e1b1f], [0xf2a08a, 0xffffff, 0xb3231b, 0xc9533f], [0xfff3e0, 0xd7141a, 0xd7141a, 0xd7141a], [0xf7c6c0, 0xffffff, 0x9c2740, 0xd0566b],
  [0xe8604c, 0xfff0dc, 0x5b2a1c, 0xa83a2c], [0xf6b85a, 0xffffff, 0xb3231b, 0xc8641c], [0xf4d9b8, 0xc8171c, 0x8a1c1c, 0xb8573a], [0xd94f70, 0xfff6e6, 0x6d0a3c, 0x99254a],
  [0xa8262b, 0xffe1b0, 0xffc21c, 0x6b1216], [0xffb7a0, 0xffffff, 0x1f7a3a, 0xe2553c], [0xffe9c9, 0xe2553c, 0xe2553c, 0xe2553c], [0xe98aa6, 0xffffff, 0xfff6e6, 0xb83a5e],
];
const BLUE: Scheme[] = [
  [0x1f5fbf, 0xffffff, 0xffc21c, 0x123a7a], [0x8cc4e8, 0xffffff, 0x1450a8, 0x2f78be], [0xf4faff, 0x0f4fc4, 0x0f4fc4, 0x0f4fc4], [0xbfe0f2, 0xffffff, 0x12417f, 0x5da2d2],
  [0x2aa3b0, 0xffffff, 0x0b4a5c, 0x17707c], [0x5b8fd6, 0xfff6e6, 0x14264f, 0x2d5aa6], [0x7ed0c6, 0xffffff, 0x0f6f8a, 0x2f9a96], [0x174a9c, 0xe9f3ff, 0xffd75e, 0x0c2c63],
  [0xa9c8f0, 0xffffff, 0x3a56a8, 0x5e86cc], [0xe6f1f2, 0x2a8fa6, 0x1f7a8c, 0x2a8fa6], [0x3f7fd0, 0xffe9b0, 0xfff6e6, 0x1f4c94], [0x9ad8e8, 0xffffff, 0xe2553c, 0x3d9dbb],
];
const ANY: Scheme[] = [
  [0xffd23f, 0xffffff, 0x1f7a3a, 0xd98e1c], [0x6db56a, 0xfff6e6, 0x7a3a1c, 0x3a7d3e], [0x3db8a5, 0xffffff, 0xff8a1c, 0x1f8577], [0xfbc48d, 0xffffff, 0x1f6f8a, 0xd98850],
  [0xb9e0b0, 0xffffff, 0x2a7a45, 0x6db56a], [0xb79ad6, 0xffffff, 0x5b2a86, 0x7d5aa8], [0xf5e9cf, 0x8a5a2c, 0x5b3a1c, 0xb08a5a], [0xfff08a, 0xffffff, 0x1f6f8a, 0xe8b81c],
  [0xe98b3c, 0xfff6e6, 0x14406b, 0xb35a1c], [0xe4ded0, 0xffffff, 0xa33a1c, 0x9a958a], [0x2f8f5b, 0xfff6e6, 0xffc21c, 0x1b5c3a], [0xffdf9e, 0x2a7a45, 0x2a7a45, 0x2a7a45],
];
const ROOF_TINTS = [0xffffff, 0xffe4d2, 0xd9b8a4, 0xf2cdb4, 0xc79f8e, 0xffd9bd];
const ZINC_TINTS = [0xffffff, 0xe6e2da, 0xcfc6b8, 0xd8a98a, 0xb9c8d2, 0xe2604c, 0x6f9fd6, 0x7fb98a];

const c = new THREE.Color();
const p = new THREE.Color();

export function shade(hex: number, dl: number, ds = 0, dh = 0): number {
  return c.set(hex).offsetHSL(dh, ds, dl).getHex();
}

export function mix(a: number, b: number, t: number): number {
  return c.set(a).lerp(p.set(b), t).getHex();
}

const gap = (a: number, b: number) => Math.hypot(((a >> 16) & 255) - ((b >> 16) & 255), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255));

export function luma(hex: number): number {
  return (((hex >> 16) & 255) * 0.3 + ((hex >> 8) & 255) * 0.59 + (hex & 255) * 0.11) / 255;
}

/** @param near wall colours of the previous buildings on the same side of the block. */
export function makeLook(rng: Rng, team: Team, near: number[]): Look {
  let s: Scheme = ANY[0];
  for (let k = 0; k < 10; k++) {
    s = rng.pick(rng.chance(0.62) ? (team === 'garantido' ? RED : BLUE) : ANY);
    if (near.every((n) => gap(n, s[0]) > 95 - k * 6)) break;
  }
  const wall = shade(s[0], rng.range(-0.035, 0.03), rng.range(-0.06, 0.04), rng.range(-0.008, 0.008));
  const r = rng.next();
  const sideMat: MatName = r < 0.4 ? 'plaster' : r < 0.74 ? 'brick' : 'plasterOld';
  return {
    wall, trim: s[1], accent: s[2], base: s[3],
    iron: rng.pick([0xf4f1e8, 0x26262b, s[2], s[3], 0xf4f1e8]),
    frame: rng.chance(0.55) ? 0xf7f3e8 : rng.chance(0.5) ? s[2] : 0x5b3a22,
    roof: rng.pick(ROOF_TINTS),
    zinc: rng.pick(ZINC_TINTS),
    sideMat, side: sideMat === 'plaster' ? wall : sideMat === 'brick' ? rng.pick([0xffffff, 0xf2d8c8, 0xe0c0b0]) : rng.pick([0xd8d0c0, 0xc2bbae, wall]),
    team,
  };
}
