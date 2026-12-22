/**
 * The colour script of the day. Scene-linear values, authored for the filmic tone mapper and the exposure in the
 * same key: anything with luminance above ~1.05 blooms.
 */
import { lerp } from '../../core/math';

type RGB = [number, number, number];

interface Key {
  h: number;
  /** Sky, from the horizon up. `Sun` variants are the same bands on the side of the sun. */
  haze: RGB;
  hazeSun: RGB;
  low: RGB;
  lowSun: RGB;
  mid: RGB;
  zenith: RGB;
  /** Forward-scattered glow around the sun or moon, and how tight it is. */
  glow: RGB;
  tight: number;
  /** Strength of the sun-side colours; dips to 0 while the sky switches between sun and moon. */
  side: number;
  /** Directional light, colour times intensity. */
  sun: RGB;
  hemiSky: RGB;
  hemiGround: RGB;
  cloud: RGB;
  cloudShade: RGB;
  cirrus: RGB;
  /** Fog density at ground level in 1e-4 / m and thickness of the haze layer in metres. */
  fog: number;
  layer: number;
  env: number;
  exposure: number;
}

const NIGHT: Omit<Key, 'h'> = {
  haze: [0.0105, 0.0205, 0.054], hazeSun: [0.0175, 0.031, 0.071], low: [0.0072, 0.0158, 0.048], lowSun: [0.011, 0.022, 0.06],
  mid: [0.0034, 0.0084, 0.0325], zenith: [0.0017, 0.0044, 0.0205], glow: [0.038, 0.056, 0.098], tight: 26, side: 1,
  sun: [0.33, 0.47, 0.78], hemiSky: [0.05, 0.085, 0.19], hemiGround: [0.022, 0.026, 0.04],
  cloud: [0.105, 0.15, 0.24], cloudShade: [0.0042, 0.0075, 0.024], cirrus: [0.02, 0.03, 0.055],
  fog: 4.2, layer: 130, env: 1.1, exposure: 1.7,
};

export const KEYS: Key[] = [
  { h: 0, ...NIGHT },
  { h: 4.2, ...NIGHT },
  {
    h: 4.85, haze: [0.022, 0.034, 0.088], hazeSun: [0.05, 0.036, 0.075], low: [0.015, 0.028, 0.085], lowSun: [0.028, 0.032, 0.085],
    mid: [0.0065, 0.0145, 0.056], zenith: [0.003, 0.0072, 0.034], glow: [0, 0, 0], tight: 10, side: 0,
    sun: [0.2, 0.3, 0.5], hemiSky: [0.06, 0.1, 0.22], hemiGround: [0.026, 0.03, 0.048],
    cloud: [0.003, 0.0035, 0.009], cloudShade: [0.0095, 0.015, 0.045], cirrus: [0.05, 0.035, 0.07],
    fog: 7, layer: 60, env: 1.1, exposure: 1.65,
  },
  {
    h: 5.35, haze: [0.09, 0.075, 0.19], hazeSun: [0.62, 0.13, 0.06], low: [0.1, 0.08, 0.23], lowSun: [0.42, 0.12, 0.14],
    mid: [0.026, 0.045, 0.16], zenith: [0.0075, 0.018, 0.085], glow: [0.22, 0.05, 0.02], tight: 6, side: 1,
    sun: [0, 0, 0], hemiSky: [0.13, 0.15, 0.34], hemiGround: [0.08, 0.06, 0.08],
    cloud: [0.42, 0.11, 0.11], cloudShade: [0.026, 0.028, 0.09], cirrus: [0.32, 0.095, 0.15],
    fog: 10, layer: 38, env: 1, exposure: 1.42,
  },
  {
    h: 5.8, haze: [0.22, 0.13, 0.24], hazeSun: [1.05, 0.24, 0.04], low: [0.32, 0.16, 0.29], lowSun: [0.85, 0.27, 0.12],
    mid: [0.11, 0.105, 0.31], zenith: [0.018, 0.045, 0.2], glow: [0.8, 0.24, 0.04], tight: 16, side: 1,
    sun: [1.5, 0.5, 0.15], hemiSky: [0.28, 0.26, 0.48], hemiGround: [0.22, 0.13, 0.11],
    cloud: [1.55, 0.48, 0.26], cloudShade: [0.085, 0.07, 0.18], cirrus: [0.75, 0.27, 0.24],
    fog: 11, layer: 32, env: 0.8, exposure: 1.22,
  },
  {
    h: 6.6, haze: [0.44, 0.36, 0.38], hazeSun: [1.05, 0.52, 0.1], low: [0.42, 0.37, 0.47], lowSun: [0.86, 0.52, 0.2],
    mid: [0.13, 0.23, 0.53], zenith: [0.026, 0.09, 0.33], glow: [0.85, 0.55, 0.14], tight: 24, side: 1,
    sun: [3.5, 1.95, 0.8], hemiSky: [0.38, 0.42, 0.66], hemiGround: [0.42, 0.27, 0.17],
    cloud: [2.5, 1.45, 0.72], cloudShade: [0.18, 0.195, 0.335], cirrus: [0.92, 0.6, 0.4],
    fog: 9, layer: 40, env: 0.6, exposure: 1.12,
  },
  {
    h: 8.3, haze: [0.4, 0.55, 0.74], hazeSun: [0.72, 0.66, 0.48], low: [0.22, 0.45, 0.86], lowSun: [0.42, 0.54, 0.7],
    mid: [0.058, 0.22, 0.72], zenith: [0.0155, 0.088, 0.41], glow: [0.7, 0.56, 0.36], tight: 30, side: 1,
    sun: [4.2, 3.3, 2.2], hemiSky: [0.42, 0.56, 0.82], hemiGround: [0.44, 0.34, 0.22],
    cloud: [2.45, 2.1, 1.6], cloudShade: [0.22, 0.3, 0.47], cirrus: [0.95, 0.93, 0.9],
    fog: 3.6, layer: 120, env: 0.55, exposure: 1.18,
  },
  {
    h: 12, haze: [0.42, 0.65, 0.9], hazeSun: [0.5, 0.7, 0.9], low: [0.18, 0.46, 0.98], lowSun: [0.24, 0.51, 0.97],
    mid: [0.045, 0.2, 0.74], zenith: [0.014, 0.088, 0.42], glow: [0.6, 0.6, 0.58], tight: 60, side: 1,
    sun: [4.25, 3.9, 3.35], hemiSky: [0.45, 0.62, 0.88], hemiGround: [0.42, 0.35, 0.25],
    cloud: [2.35, 2.25, 2.1], cloudShade: [0.22, 0.33, 0.52], cirrus: [1, 1.03, 1.08],
    fog: 2.9, layer: 220, env: 0.55, exposure: 1.18,
  },
  {
    h: 15.2, haze: [0.48, 0.62, 0.76], hazeSun: [0.7, 0.7, 0.62], low: [0.24, 0.47, 0.88], lowSun: [0.42, 0.55, 0.74],
    mid: [0.058, 0.215, 0.7], zenith: [0.016, 0.086, 0.395], glow: [0.7, 0.6, 0.42], tight: 34, side: 1,
    sun: [4.4, 3.65, 2.65], hemiSky: [0.44, 0.57, 0.82], hemiGround: [0.45, 0.35, 0.23],
    cloud: [2.45, 2.2, 1.8], cloudShade: [0.23, 0.32, 0.5], cirrus: [1.05, 1.02, 0.98],
    fog: 3.4, layer: 180, env: 0.55, exposure: 1.18,
  },
  {
    h: 16.5, haze: [0.5, 0.48, 0.42], hazeSun: [0.95, 0.58, 0.17], low: [0.3, 0.42, 0.62], lowSun: [0.72, 0.55, 0.28],
    mid: [0.075, 0.215, 0.63], zenith: [0.017, 0.078, 0.365], glow: [0.8, 0.58, 0.2], tight: 30, side: 1,
    sun: [5, 3.4, 1.75], hemiSky: [0.4, 0.47, 0.7], hemiGround: [0.48, 0.32, 0.19],
    cloud: [2.7, 1.85, 0.95], cloudShade: [0.24, 0.28, 0.44], cirrus: [0.95, 0.78, 0.6],
    fog: 5, layer: 130, env: 0.6, exposure: 1.12,
  },
  {
    h: 17.3, haze: [0.44, 0.3, 0.24], hazeSun: [1.2, 0.48, 0.045], low: [0.38, 0.33, 0.38], lowSun: [0.95, 0.5, 0.11],
    mid: [0.11, 0.185, 0.49], zenith: [0.0185, 0.062, 0.295], glow: [0.95, 0.58, 0.1], tight: 28, side: 1,
    sun: [5.2, 2.75, 0.95], hemiSky: [0.37, 0.38, 0.6], hemiGround: [0.48, 0.27, 0.15],
    cloud: [2.7, 1.3, 0.42], cloudShade: [0.19, 0.175, 0.31], cirrus: [1.05, 0.58, 0.3],
    fog: 6, layer: 110, env: 0.62, exposure: 1.14,
  },
  {
    h: 17.75, haze: [0.34, 0.165, 0.22], hazeSun: [1.2, 0.3, 0.022], low: [0.4, 0.2, 0.29], lowSun: [0.98, 0.36, 0.075],
    mid: [0.14, 0.125, 0.38], zenith: [0.019, 0.042, 0.245], glow: [1, 0.4, 0.045], tight: 24, side: 1,
    sun: [4.5, 1.85, 0.45], hemiSky: [0.32, 0.29, 0.5], hemiGround: [0.42, 0.2, 0.12],
    cloud: [2.5, 0.9, 0.26], cloudShade: [0.15, 0.115, 0.255], cirrus: [1.1, 0.4, 0.19],
    fog: 6.2, layer: 100, env: 0.66, exposure: 1.18,
  },
  {
    h: 18.12, haze: [0.19, 0.08, 0.2], hazeSun: [1.1, 0.15, 0.012], low: [0.31, 0.1, 0.24], lowSun: [0.88, 0.2, 0.07],
    mid: [0.12, 0.068, 0.3], zenith: [0.0155, 0.027, 0.185], glow: [0.75, 0.2, 0.022], tight: 18, side: 1,
    sun: [1.9, 0.55, 0.1], hemiSky: [0.25, 0.19, 0.41], hemiGround: [0.24, 0.11, 0.1],
    cloud: [1.85, 0.42, 0.19], cloudShade: [0.095, 0.06, 0.19], cirrus: [0.95, 0.23, 0.18],
    fog: 6, layer: 95, env: 0.75, exposure: 1.28,
  },
  {
    h: 18.4, haze: [0.082, 0.043, 0.15], hazeSun: [0.68, 0.08, 0.016], low: [0.14, 0.048, 0.18], lowSun: [0.5, 0.085, 0.075],
    mid: [0.048, 0.035, 0.2], zenith: [0.0088, 0.016, 0.115], glow: [0.32, 0.055, 0.01], tight: 12, side: 1,
    sun: [0, 0, 0], hemiSky: [0.17, 0.15, 0.36], hemiGround: [0.12, 0.07, 0.09],
    cloud: [0.85, 0.16, 0.15], cloudShade: [0.042, 0.032, 0.125], cirrus: [0.5, 0.1, 0.14],
    fog: 5.4, layer: 100, env: 0.9, exposure: 1.42,
  },
  {
    h: 18.8, haze: [0.032, 0.035, 0.115], hazeSun: [0.26, 0.05, 0.035], low: [0.036, 0.036, 0.13], lowSun: [0.15, 0.045, 0.085],
    mid: [0.014, 0.025, 0.115], zenith: [0.0045, 0.0108, 0.062], glow: [0.09, 0.018, 0.01], tight: 6, side: 1,
    sun: [0.1, 0.14, 0.24], hemiSky: [0.09, 0.12, 0.29], hemiGround: [0.045, 0.04, 0.065],
    cloud: [0.13, 0.045, 0.08], cloudShade: [0.0135, 0.018, 0.066], cirrus: [0.06, 0.032, 0.08],
    fog: 4.8, layer: 115, env: 1.05, exposure: 1.6,
  },
  {
    h: 19.25, haze: [0.021, 0.03, 0.084], hazeSun: [0.045, 0.034, 0.075], low: [0.015, 0.025, 0.08], lowSun: [0.028, 0.028, 0.08],
    mid: [0.0072, 0.0148, 0.058], zenith: [0.003, 0.0072, 0.034], glow: [0, 0, 0], tight: 14, side: 0,
    sun: [0.26, 0.37, 0.62], hemiSky: [0.062, 0.098, 0.225], hemiGround: [0.026, 0.03, 0.048],
    cloud: [0.003, 0.0035, 0.009], cloudShade: [0.0095, 0.015, 0.045], cirrus: [0.03, 0.03, 0.06],
    fog: 4.4, layer: 125, env: 1.1, exposure: 1.68,
  },
  { h: 20.4, ...NIGHT },
  { h: 24, ...NIGHT },
];

/** Flat view of one interpolated key: offsets of each field in the sampled array. */
export const F = {
  haze: 0, hazeSun: 3, low: 6, lowSun: 9, mid: 12, zenith: 15, glow: 18, sun: 21, hemiSky: 24, hemiGround: 27, cloud: 30, cloudShade: 33, cirrus: 36,
  tight: 39, side: 40, fog: 41, layer: 42, env: 43, exposure: 44,
} as const;
const SIZE = 45;

const rows = KEYS.map((k) => {
  const row = new Float32Array(SIZE);
  for (const name of Object.keys(F) as (keyof typeof F)[]) {
    const v = k[name];
    if (typeof v === 'number') row[F[name]] = v;
    else row.set(v, F[name]);
  }
  return row;
});

export const newSample = () => new Float32Array(SIZE);

/** Interpolates the keys at `hour` (0..24) into `out`. */
export function sampleKeys(hour: number, out: Float32Array): void {
  let i = 1;
  while (i < KEYS.length - 1 && KEYS[i].h < hour) i++;
  const t = Math.min(1, Math.max(0, (hour - KEYS[i - 1].h) / (KEYS[i].h - KEYS[i - 1].h)));
  const a = rows[i - 1], b = rows[i];
  for (let k = 0; k < SIZE; k++) out[k] = lerp(a[k], b[k], t);
}
