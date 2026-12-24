import { Vector4 } from 'three';

/** Uniform objects shared by every custom shader. Mutated once per frame by the engine. */
export const G = {
  uTime: { value: 0 },
  /** 0 day .. 1 night */
  uNight: { value: 0 },
  /** 0 dry .. 1 downpour; also drives wet surfaces */
  uRain: { value: 0 },
  /** 0 dry .. 1 the valetas are full to the brim; rises and drains slowly */
  uFlood: { value: 0 },
  uWind: { value: 0.35 },
  /** 0 ordinary day .. 1 festival night */
  uFestival: { value: 0 },
  /** Street lamps currently backed by a real light: xyz position, w strength 0..1. */
  uRealLamps: { value: Array.from({ length: 6 }, () => new Vector4()) },
};
