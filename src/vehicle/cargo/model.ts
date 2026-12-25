/** What a prop builder returns, and the surface recipes shared by all of them. */
import type * as THREE from 'three';
import { D, Sculpt, type Skin, type V3 } from './sculpt';

export interface Part {
  geo: THREE.BufferGeometry;
  /** Rendered with the translucent material. */
  clear?: boolean;
  /** Pivot of an animated part. */
  pos?: V3;
  name?: string;
  /** Name of the animated part this one is attached to. */
  parent?: string;
}

/** Per-instance animation state; parts are looked up by name. */
export interface Rig {
  parts: Record<string, THREE.Object3D>;
  animate: (rig: Rig, time: number, night: number) => void;
  phase: number;
  last: THREE.Vector3;
  moved: boolean;
  /** Air that blows in through the front, m/s and with some inertia, and how many metres of it have gone by. */
  draught: number;
  blown: number;
}

export interface Model {
  parts: Part[];
  animate?: Rig['animate'];
  /** How high ropes go over it, where that is not over its very top: handles and antennas stick out, and what is tall and delicate is tied by the foot. */
  tied?: number;
}

export const GOLD: Skin = { color: 0xffba26, rough: 0.27, metal: 0.72 };
export const CHROME: Skin = { color: 0xe9eef2, rough: 0.13, metal: 1 };
export const STEEL: Skin = { color: 0xa4abb2, rough: 0.36, metal: 0.9 };
export const IRON: Skin = { color: 0x2a2b30, rough: 0.52, metal: 0.55 };
export const BRASS: Skin = { color: 0xdca544, rough: 0.28, metal: 0.92 };
export const RUBBER: Skin = { color: 0x1d1d20, rough: 0.85 };
export const wood = (color: number, tint = 0x5a3219, amt = 0.8): Skin => ({ color, tint, rough: 0.74, det: D.wood, amt });
export const plastic = (color: number, rough = 0.32): Skin => ({ color, rough });
export const cloth = (color: number, tint = color, amt = 0.4): Skin => ({ color, tint, rough: 0.92, det: D.cloth, amt });
/** Shiny festival fabric. */
export const satin = (color: number, tint = 0xffffff): Skin => ({ color, tint, rough: 0.36, sheen: 0.45 });
export const sequins = (color: number, metal = 0.75): Skin => ({ color, rough: 0.24, metal, det: D.sequin, amt: 1 });
/** Twisted rope of radius r; `len` is its length in metres. */
export const rope = (r: number, len: number, color = 0xe0c58e, tint = 0x7d5c2c): Skin => ({ color, tint, rough: 0.92, det: D.rope, amt: 1, rep: [1, Math.round(len / (r * 5))], cell: r * 0.35 });

export const solidOnly = (s: Sculpt, o?: { ao?: number; reach?: number; shadow?: number }): Model => ({ parts: [{ geo: s.build(o) }] });
