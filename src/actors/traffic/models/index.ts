/** Registry of vehicle models, in the order of KINDS, with their rigs and lamp positions. */
import type * as THREE from 'three';
import { PART } from '../looks';
import type { RigParams } from '../material';
import { bicycle, CYCLIST, motorbike, RAKE } from './bikes';
import { hatchback, minibus, pickup } from './cars';
import { Kit } from './kit';
import { complainer } from './person';
import { motocar, PEDALLER, tricycle } from './trikes';

export interface Lamp {
  x: number;
  y: number;
  z: number;
  /** Headlight (true) or tail light. Lamps off the centre line are mirrored. */
  head: boolean;
  size: number;
}

interface Model {
  build(k: Kit): void;
  rig: RigParams;
  /** Ambient-occlusion voxel size. */
  cell: number;
  lamps: Lamp[];
}

const lamp = (x: number, y: number, z: number, head: boolean, size: number): Lamp => ({ x, y, z, head, size });

export const MODELS: readonly Model[] = [
  { build: motorbike, cell: 0.045, rig: { rake: RAKE, band: [1, 0.62, 0.9, 0.955], dust: 0.75 }, lamps: [lamp(0, 0.87, 0.58, true, 0.55), lamp(0, 0.77, -0.9, false, 0.34)] },
  { build: motocar, cell: 0.05, rig: { rake: RAKE, band: [1, 0.62, 1.185, 1.24], dust: 0.9 }, lamps: [lamp(0, 0.87, 1.04, true, 0.55), lamp(0.6, 0.69, -1.76, false, 0.32)] },
  { build: tricycle, cell: 0.05, rig: { leg: PEDALLER.leg, crank: PEDALLER.crank, dust: 0.6 }, lamps: [lamp(0.3, 0.5, 0.63, true, 0.22), lamp(0, 0.7, -1.1, false, 0.22)] },
  { build: bicycle, cell: 0.045, rig: { rake: CYCLIST.rake, leg: CYCLIST.leg, crank: CYCLIST.crank, dust: 0.55 }, lamps: [lamp(0, 0.93, 0.4, true, 0.24), lamp(0, 0.63, -0.92, false, 0.18)] },
  { build: hatchback, cell: 0.07, rig: { dust: 0.85 }, lamps: [lamp(0.52, 0.655, 1.88, true, 0.6), lamp(0.66, 0.74, -1.84, false, 0.4)] },
  { build: pickup, cell: 0.08, rig: { band: [1, 0, 0.42, 0.875], dust: 1 }, lamps: [lamp(0.6, 0.815, 2.34, true, 0.62), lamp(0.88, 0.86, -2.37, false, 0.36)] },
  { build: minibus, cell: 0.1, rig: { band: [1, 0, 0.72, 1.16], dust: 1.1 }, lamps: [lamp(0.66, 0.79, 3.17, true, 0.68), lamp(0.82, 0.88, -3.15, false, 0.45)] },
];

/** Drawn separately, and only for the vehicles that carry them. */
const EXTRAS = [PART.passenger, PART.x1, PART.x2, PART.x3, PART.x4, PART.x5];
const cache = new Map<string, THREE.BufferGeometry>();

/** Shared vehicle geometry; built on first use. */
export function geometryOf(type: number, near: boolean): THREE.BufferGeometry {
  const key = `${type}${near ? 'n' : 'f'}`;
  let g = cache.get(key);
  if (!g) {
    const k = new Kit(near);
    MODELS[type].build(k);
    cache.set(key, (g = k.finish(MODELS[type].cell, EXTRAS)));
  }
  return g;
}

export const complainerGeometry = () => complainer().finish(0.045);
