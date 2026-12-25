/** Seeded variety: paint jobs, clothes and what everybody is carrying. */
import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { onModel } from '../../gfx/face';
import { teamBias } from '../../world/terrain';
import { BICYCLE, HATCHBACK, MINIBUS, MOTOCAR_NPC, MOTORBIKE, PICKUP, TRICYCLE } from './kinds';

/** Optional parts of the models. Part 0 is always visible; bit (n - 1) of a vehicle's mask shows part n. */
export const PART = {
  driver: 1,
  passenger: 2,
  /** Two head variants for the driver: closed helmet / cap, open helmet / straw hat. */
  headA: 3,
  headB: 4,
  /** Model-specific extras. */
  x1: 5, x2: 6, x3: 7, x4: 8, x5: 9,
  /** Side stand of parked bikes. */
  stand: 10,
} as const;

export const bit = (part: number) => 1 << (part - 1);
/** Everything that leaves the seat when the riders jump off. */
export const RIDERS = bit(PART.driver) | bit(PART.passenger) | bit(PART.headA) | bit(PART.headB);

export interface Look {
  paint: number;
  paint2: number;
  shirt: number;
  helmet: number;
  pants: number;
  skin: number;
  shirt2: number;
  mask: number;
  /** 0..1, also drives dirt and phase offsets. */
  seed: number;
}

const RED = 0xd7141a;
const BLUE = 0x0f4fc4;
const BIKE_PAINT = [0xc4161c, 0xb01218, 0x14181f, 0x1b1e24, 0x0f4fc4, 0x1a3f8f, 0xe8e6df, 0xf0a818, 0x1f7a3a, 0x7d8288, 0xe2541a, 0x5a1a7a, 0x18a0a8];
const CAR_PAINT = [0xe9e6de, 0xd9d6cc, 0x9aa0a6, 0x5c636b, 0x8c1a1a, 0x1b3f73, 0x23262b, 0xc7a15a, 0x3d6b4a, 0x6fa8c9, 0xc9502a, 0xd9b23a];
const TRUCK_PAINT = [0x2f6f8f, 0x9c2f22, 0xd8c9a0, 0x3f6b46, 0xc98a2a, 0x7a8890, 0xb9c4c0];
const BUS_PAINT = [0xf2efe4, 0xf4d35e, 0xe7ecef];
const ACCENT = [0xffffff, 0x15181c, 0xffc21c, 0xd7141a, 0x0f4fc4, 0x2fae5a, 0xb9bec4];
const SHIRTS = [0xf4f1e8, 0xffc21c, 0x2fae5a, 0xff7a2f, 0x25b3c4, 0xf27fb0, 0x6d4cc4, 0x9ad14b, 0x20242b, 0xb8452f, 0x8fb8de, 0x3a6ea5, 0xe9d9a8, 0x7d1f3a];
const PANTS = [0x2b3f5c, 0x1f2a3d, 0x4a6285, 0x20222a, 0x6b5a45, 0x8a7a5e, 0x3c4a3a, 0x9aa3ad];
const SKINS = [0x5a3620, 0x74482a, 0x8c5a35, 0xa56c42, 0xb87d50, 0xc98f62, 0x432816];
const HELMETS = [0x14161a, 0x14161a, 0xe9e7e0, 0xc4161c, 0x0f4fc4, 0x8d9298, 0xffc21c, 0xf27fb0, 0x2fae5a];
const CANVAS = [RED, BLUE, 0x1f9a55, 0xff8a1f, 0xffc21c, 0x17a2b0];

/** A fan shirt in the colours of this side of town, or any other shirt. */
function shirt(rng: Rng, x: number, fan: number): number {
  if (!rng.chance(fan)) return rng.pick(SHIRTS);
  return rng.chance(clamp(0.5 - teamBias(x) * 0.46)) ? RED : BLUE;
}

export function makeLook(type: number, x: number, rng: Rng, parked = false): Look {
  const l: Look = {
    paint: rng.pick(type === HATCHBACK ? CAR_PAINT : type === PICKUP ? TRUCK_PAINT : type === MINIBUS ? BUS_PAINT : BIKE_PAINT),
    paint2: rng.pick(ACCENT),
    shirt: shirt(rng, x, 0.42),
    helmet: rng.pick(HELMETS),
    pants: rng.pick(PANTS),
    skin: onModel(rng.pick(SKINS)),
    shirt2: shirt(rng, x, 0.42),
    mask: 0,
    seed: rng.next(),
  };
  const drivers = bit(PART.driver) | (rng.chance(type === MOTORBIKE ? 0.58 : 0.5) ? bit(PART.headA) : bit(PART.headB));
  const roll = rng.next();
  if (type === MOTORBIKE) {
    if (parked) l.mask = bit(PART.stand) | (roll < 0.16 ? bit(PART.x4) : 0);
    else {
      l.mask = drivers;
      if (roll < 0.3) l.mask |= bit(PART.passenger);
      else if (roll < 0.37) l.mask |= bit(PART.x1);
      else if (roll < 0.44) l.mask |= bit(PART.x2);
      else if (roll < 0.5) l.mask |= bit(PART.passenger) | bit(PART.x3);
      else if (roll < 0.6) l.mask |= bit(PART.x4);
      else if (roll < 0.67) l.mask |= bit(PART.x5);
    }
  } else if (type === MOTOCAR_NPC) {
    l.paint2 = rng.pick(CANVAS);
    if (!parked) l.mask = drivers;
    if (roll < 0.45) l.mask |= bit(PART.x1) | (parked ? 0 : bit(PART.x2));
    else if (roll < 0.68) l.mask |= bit(PART.x3);
    else if (roll < 0.9) l.mask |= bit(PART.x4);
    else if (!parked) l.mask |= bit(PART.x5);
  } else if (type === TRICYCLE) {
    l.paint2 = rng.pick(CANVAS);
    if (!parked) l.mask = drivers | (roll < 0.66 ? bit(PART.x2) : 0);
    if (rng.chance(0.8)) l.mask |= bit(PART.x1);
    else if (roll > 0.66) l.mask |= bit(PART.x3);
  } else if (type === BICYCLE) {
    l.mask = parked ? bit(PART.stand) : drivers;
    if (roll < 0.4) l.mask |= bit(PART.x1);
    else if (roll < 0.62 && !parked) l.mask |= bit(PART.x2);
  } else {
    // Cars, pickups and buses: what is on the roof or in the bed.
    if (roll < (type === HATCHBACK ? 0.24 : 0.5)) l.mask |= bit(PART.x1);
    else if (roll < (type === HATCHBACK ? 0.5 : 0.85)) l.mask |= bit(PART.x2);
    if (!parked) l.mask |= bit(PART.driver);
  }
  return l;
}
