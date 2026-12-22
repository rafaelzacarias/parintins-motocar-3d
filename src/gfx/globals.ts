/** Uniform objects shared by every custom shader. Mutated once per frame by the engine. */
export const G = {
  uTime: { value: 0 },
  /** 0 day .. 1 night */
  uNight: { value: 0 },
  /** 0 dry .. 1 downpour; also drives wet surfaces */
  uRain: { value: 0 },
  uWind: { value: 0.35 },
  /** 0 ordinary day .. 1 festival night */
  uFestival: { value: 0 },
};
