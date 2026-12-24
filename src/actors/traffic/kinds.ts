/** Everything the simulation needs to know about each type of vehicle. */
import type { Quality, TrafficKind } from '../../core/contracts';

export interface KindSpec {
  name: TrafficKind;
  /** Fraction of the population. */
  share: number;
  /** Half extents of the collision box, and the gap below it. */
  hw: number;
  hh: number;
  hl: number;
  clear: number;
  mass: number;
  /** Cruise speed on an ordinary street, m/s. */
  speed: number;
  accel: number;
  brake: number;
  /** Following distance: seconds and standstill metres. */
  headway: number;
  gap: number;
  /** Preferred position across the lane, metres to the right of its middle (min, max). */
  home: [number, number];
  wheelR: number;
  wheelbase: number;
  /** Single-track vehicles lean into corners. */
  lean: boolean;
  /** Riders that jump off (and complain) when the vehicle is knocked over. */
  riders: boolean;
  /** Hip height and position of the driver. */
  seatY: number;
  seatZ: number;
}

export const MOTORBIKE = 0;
export const MOTOCAR_NPC = 1;
export const TRICYCLE = 2;
export const BICYCLE = 3;
export const HATCHBACK = 4;
export const PICKUP = 5;
export const MINIBUS = 6;

export const KINDS: readonly KindSpec[] = [
  { name: 'motorbike', share: 0.55, hw: 0.36, hh: 0.56, hl: 0.98, clear: 0.16, mass: 130, speed: 9.6, accel: 2.8, brake: 3.4, headway: 0.95, gap: 1.1, home: [-0.45, 0.65], wheelR: 0.3, wheelbase: 1.32, lean: true, riders: true, seatY: 0.86, seatZ: -0.2 },
  { name: 'motocar', share: 0.15, hw: 0.72, hh: 0.62, hl: 1.72, clear: 0.18, mass: 250, speed: 7.8, accel: 1.9, brake: 2.8, headway: 1.1, gap: 1.3, home: [0.1, 0.45], wheelR: 0.29, wheelbase: 2.05, lean: false, riders: true, seatY: 0.88, seatZ: 0.24 },
  { name: 'tricycle', share: 0.08, hw: 0.56, hh: 0.62, hl: 1.28, clear: 0.18, mass: 95, speed: 4.5, accel: 1.1, brake: 2.4, headway: 1, gap: 1, home: [0.7, 0.85], wheelR: 0.32, wheelbase: 1.5, lean: false, riders: true, seatY: 0.98, seatZ: -0.55 },
  { name: 'bicycle', share: 0.08, hw: 0.3, hh: 0.62, hl: 0.88, clear: 0.18, mass: 60, speed: 4.9, accel: 1.3, brake: 2.6, headway: 0.9, gap: 0.9, home: [0.85, 1.15], wheelR: 0.33, wheelbase: 1.06, lean: true, riders: true, seatY: 0.92, seatZ: -0.2 },
  { name: 'hatchback', share: 0.08, hw: 0.82, hh: 0.56, hl: 1.84, clear: 0.2, mass: 760, speed: 9, accel: 2.1, brake: 3, headway: 1.2, gap: 1.6, home: [-0.05, 0.15], wheelR: 0.29, wheelbase: 2.32, lean: false, riders: false, seatY: 0.5, seatZ: 0 },
  { name: 'pickup', share: 0.04, hw: 0.94, hh: 0.66, hl: 2.36, clear: 0.26, mass: 1150, speed: 8.2, accel: 1.7, brake: 2.8, headway: 1.3, gap: 1.8, home: [-0.05, 0.1], wheelR: 0.36, wheelbase: 2.84, lean: false, riders: false, seatY: 0.8, seatZ: 0.2 },
  { name: 'minibus', share: 0.02, hw: 1.04, hh: 1.08, hl: 3.12, clear: 0.3, mass: 2300, speed: 7.4, accel: 1.4, brake: 2.6, headway: 1.4, gap: 2, home: [0, 0.1], wheelR: 0.38, wheelbase: 3.5, lean: false, riders: false, seatY: 1.1, seatZ: 2 },
];

/** Vehicles alive around the player at density 1. */
export const POPULATION: Record<Quality, number> = { low: 25, medium: 38, high: 52, ultra: 60 };
/** Hard ceiling whatever the density. */
export const MAX_VEHICLES = 80;
