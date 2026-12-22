/** Uniform objects shared by the sky, water, far bank and rain shaders. Written by Atmosphere. */
import * as THREE from 'three';
import { fogParams } from '../../gfx/fog';

const color = () => ({ value: new THREE.Color() });
const texture = () => ({ value: null as THREE.Texture | null });

export const S = {
  /** Horizon colour away from the sun; also the colour of scene.fog. */
  fogColor: color(),
  fogDensity: { value: 0 },
  fogSun: { value: fogParams },
  /** Sky just above the haze, away from the sun and on its side. */
  uLow: color(),
  uLowSun: color(),
  uMid: color(),
  uZenith: color(),
  /** 1 with the sun well up: the gradient passes from gold to blue without turning pink. */
  uClean: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  /** Radiance of the sun disc. */
  uDisc: color(),
  uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
  /** Visibility of the moon and the stars, 0..1. */
  uMoon: { value: 0 },
  uStars: { value: 0 },
  /** cos, sin of the rotation of the night sky. */
  uSpin: { value: new THREE.Vector2(1, 0) },
  /** Light falling on the clouds, their shadow colour, and the colour of the high cirrus. */
  uCloudSun: color(),
  uCloudShade: color(),
  uCirrus: color(),
  uStorm: { value: 0 },
  /** azimuth, seed, sheet glow, bolt */
  uBolt: { value: new THREE.Vector4() },
  /** Slow rotation of the cloud panorama, in turns. */
  uDrift: { value: 0 },
  uNoise: texture(),
  uCloudA: texture(),
  uCloudB: texture(),
  uWaves: texture(),
  /** Light the scene receives: sun or moon, colour times intensity, and its direction. */
  uLight: color(),
  uLightDir: { value: new THREE.Vector3(0, 1, 0) },
  /** Diffuse light of the whole sky, for unlit shaders. */
  uAmbient: color(),
};
