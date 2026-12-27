/** Maps the bolted-on parts to handling numbers. All driving balance lives here. */
import type { Surface } from '../core/contracts';
import type { VehicleStats } from '../game/types';
import type { Loadout } from './contracts';

export interface Tune {
  /** m/s on asphalt without boost. */
  topSpeed: number;
  /** m/s^2 from standstill. */
  accel: number;
  /** Peak lateral / longitudinal friction coefficient on dry asphalt. */
  grip: number;
  /** Share of asphalt grip kept on loose ground, 0..1. */
  looseGrip: number;
  /** m/s^2 */
  brake: number;
  /** Suspension natural frequency in Hz. */
  springHz: number;
  damping: number;
  /** 0..1: how far lateral forces are raised towards the centre of mass. High = hard to roll over. */
  antiRoll: number;
  boostAccel: number;
  boostTop: number;
  /** Seconds of boost in a full bottle. */
  boostSeconds: number;
  fuelLitres: number;
  slots: number;
  /** What the straps can take before the load gets away from them, as a multiplier. */
  hold: number;
  /** How tightly they are tied, whatever they can take: the tighter, the less the load shifts and hops. */
  tight: number;
  /** Share of shocks that reach the cargo, 0..1. */
  shock: number;
  passengers: number;
  comfort: number;
  tips: number;
  fame: number;
  payBonus: number;
}

const pick = <T>(arr: readonly T[], i: number) => arr[Math.max(0, Math.min(arr.length - 1, i))];

export const PEDAL_TUNE = { topSpeed: 7.5, accel: 3.2, slots: 2 } as const;

export function tuneFor(l: Loadout): Tune {
  return {
    topSpeed: pick([17.6, 19.8, 22, 24.4, 27.3], l.engine),
    accel: pick([5.7, 6.5, 7.4, 8.4, 9.6], l.engine),
    grip: pick([1.28, 1.44, 1.57, 1.74], l.tires),
    looseGrip: pick([0.68, 0.77, 0.94, 0.82], l.tires),
    brake: pick([7.5, 9.4, 11.3, 13.5], l.brakes),
    springHz: pick([1.95, 2.05, 2.15, 2.25], l.suspension),
    damping: pick([0.26, 0.38, 0.48, 0.58], l.suspension),
    antiRoll: pick([0.42, 0.56, 0.68, 0.78], l.suspension),
    boostAccel: pick([7, 7.8, 9.2, 11], l.guarana),
    boostTop: pick([1.32, 1.34, 1.38, 1.42], l.guarana),
    boostSeconds: pick([2.6, 3.5, 4.4, 5.5], l.guarana),
    fuelLitres: pick([8, 12, 17, 24], l.tank),
    slots: pick([4, 6, 9, 12], l.bed),
    hold: pick([0.8, 1.08, 1.4, 2.3], l.straps),
    tight: pick([1, 1.35, 1.75, 2.3], l.straps),
    shock: pick([1, 0.75, 0.55, 0.35], l.suspension),
    passengers: pick([0, 2, 4, 4], l.canopy),
    comfort: pick([0.55, 0.75, 1, 1.25], l.canopy) * pick([0.85, 1, 1.12, 1.25], l.suspension),
    tips: 1 + pick([0, 0.08, 0.16, 0.3], l.sound) + (l.canopy >= 3 ? 0.25 : 0),
    fame: 1 + pick([0, 0.05, 0.12], l.lights),
    payBonus: l.bed >= 3 ? 1.1 : 1,
  };
}

/** [grip multiplier, rolling resistance m/s^2, top-speed multiplier] */
export function surfaceFactors(s: Surface, t: Tune, wet: number): [number, number, number] {
  const w = 1 - 0.2 * wet;
  switch (s) {
    case 'dirt': return [t.looseGrip * w, 0.7, 0.95];
    case 'grass': return [t.looseGrip * 0.88 * w, 1.9, 0.72];
    case 'sand': return [t.looseGrip * 0.76, 2.6, 0.58];
    case 'water': return [0.3, 9, 0.2];
    case 'wood': return [0.94 * w, 0.4, 0.96];
    case 'metal': return [0.85 * w, 0.3, 1];
    default: return [w, 0.35, 1];
  }
}

export function statsFor(l: Loadout): VehicleStats {
  const t = tuneFor(l);
  const r = (v: number, a: number, b: number) => Math.round(Math.max(0, Math.min(1, (v - a) / (b - a))) * 100);
  return {
    speed: r(t.topSpeed, 11, 27.3),
    accel: r(t.accel, 3, 9.6),
    grip: r(t.grip * (0.6 + 0.4 * t.looseGrip), 0.85, 1.62),
    braking: r(t.brake, 4.5, 13.5),
    stability: r(t.antiRoll, 0.3, 0.78),
    capacity: r(t.slots, 0, 12),
    protection: r(t.hold / (0.4 + t.shock * 0.6), 0.3, 3.7),
    comfort: r(t.comfort, 0.25, 1.56),
  };
}

export const STOCK: Omit<Loadout, 'team'> = {
  engine: 0, tires: 0, brakes: 0, suspension: 0, tank: 0, bed: 0, straps: 0, canopy: 0, guarana: 0, sound: 0, lights: 0,
  horn: 'bibi', paint: 'ferrugem', accessories: [],
};
