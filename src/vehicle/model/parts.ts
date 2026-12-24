/** Every bolt-on assembly of the vehicle, in build order. */
import { ACCESSORY_PARTS } from './accessories';
import { BED_PARTS } from './bed';
import { BIKE_PARTS } from './bike';
import { CANOPY_PARTS } from './canopy';
import { ENGINE_PARTS } from './engine';
import { EXTRA_PARTS } from './extras';
import { FRONT_PARTS } from './front';
import type { Part } from './kit';
import { UNDER_PARTS } from './under';

export { WHEEL_PARTS } from './wheels';
export const BODY_PARTS: readonly Part[] = [...FRONT_PARTS, ...BIKE_PARTS, ...ENGINE_PARTS, ...UNDER_PARTS, ...BED_PARTS, ...EXTRA_PARTS, ...CANOPY_PARTS, ...ACCESSORY_PARTS];
