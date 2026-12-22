/**
 * Sky, sun, moon, ambient light, fog, environment map and shadow framing for any hour and weather.
 *
 *   const atmo = new Atmosphere(renderer, scene, quality);
 *   scene.add(atmo.group);
 *   each frame: atmo.setTime(hour, storm); atmo.follow(target, forward); atmo.update(ctx);
 */
import * as THREE from 'three';
import type { FrameCtx, Quality } from '../../core/contracts';
import { clamp, lerp, smoothstep } from '../../core/math';
import { fogParams } from '../../gfx/fog';
import { bakeNoise, bakeWaves } from './bake';
import { bakeClouds } from './clouds';
import { F, newSample, sampleKeys } from './keys';
import { createSkyMesh, groundColor } from './sky';
import { S } from './state';

export { Rain } from './rain';
export { createWater } from './water';

/** Half-width of the area with shadows in metres. Everything inside is drawn a second time, so it is kept tight. */
const SHADOWS: Record<Quality, { size: number; extent: number }> = {
  low: { size: 1024, extent: 50 },
  medium: { size: 2048, extent: 64 },
  high: { size: 2048, extent: 76 },
  ultra: { size: 4096, extent: 105 },
};

/** Seasonal offset of the sun towards the north; noon elevation is 90 degrees minus this. */
const SUN_TILT = (30 * Math.PI) / 180;
/** The moon rides lower, so it hangs over the river for most of the night. */
const MOON_TILT = (50 * Math.PI) / 180;
const SUNRISE = 5.85;
const SUNSET = 18.15;
const SHADOW_DISTANCE = 280;

const UP = new THREE.Vector3(0, 1, 0);
const bz = new THREE.Vector3();
const bx = new THREE.Vector3();
const by = new THREE.Vector3();
const centre = new THREE.Vector3();
const flash = new THREE.Color(0.62, 0.74, 1);

/** Points along a day arc: `t` 0 at the eastern horizon, 1 at the western one. */
function arc(t: number, tilt: number, out: THREE.Vector3): THREE.Vector3 {
  const a = t * Math.PI;
  return out.set(Math.cos(tilt) * Math.cos(a), Math.cos(tilt) * Math.sin(a), -Math.sin(tilt));
}

const mixInto = (c: THREE.Color, k: Float32Array, at: number) => c.setRGB(k[at], k[at + 1], k[at + 2]);
function addScaled(c: THREE.Color, o: THREE.Color, k: number): THREE.Color {
  return c.setRGB(c.r + o.r * k, c.g + o.g * k, c.b + o.b * k);
}
const luma = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

export class Atmosphere {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  /** 0 by day, 1 at night: 17:40 to 18:50 at dusk, 5:10 to 6:10 at dawn. */
  night = 0;
  /** Suggested tone-mapping exposure. */
  exposure = 1;
  /** Unit vector towards the light that casts shadows (sun, or moon at night) and its colour times intensity. */
  readonly sunDir = S.uLightDir.value;
  readonly sunColor = S.uLight.value;
  /** Current lightning brightness, 0..1. */
  flash = 0;
  /** Called when lightning strikes, with the delay in seconds until its thunder arrives. */
  onLightning: ((delay: number) => void) | null = null;

  private readonly fog = new THREE.FogExp2(0xffffff, 0.0003);
  private readonly key = newSample();
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly probeScene = new THREE.Scene();
  private probe: THREE.WebGLRenderTarget | null = null;
  private probeLook = new Float32Array(8).fill(-1);
  private probeWait = 0;
  private storm = 0;
  private strikeIn = 3;
  private strikeAge = 10;
  private strikeBolt = 0;
  private readonly castDir = new THREE.Vector3();
  private readonly grey = new THREE.Color();
  private readonly hemiBase = { sky: new THREE.Color(), ground: new THREE.Color() };

  constructor(renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, quality: Quality) {
    this.group.name = 'atmosphere';
    S.uNoise.value ??= bakeNoise(renderer);
    S.uWaves.value ??= bakeWaves(renderer);
    if (!S.uCloudA.value) {
      const maps = bakeClouds(renderer, quality);
      S.uCloudA.value = maps.a;
      S.uCloudB.value = maps.b;
    }
    const { size, extent } = SHADOWS[quality];
    const { shadow } = this.sun;
    this.sun.castShadow = true;
    shadow.mapSize.set(size, size);
    Object.assign(shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: SHADOW_DISTANCE * 2 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -0.09 / (SHADOW_DISTANCE * 2);
    shadow.normalBias = (extent / size) * 1.5;
    this.group.add(createSkyMesh(), this.sun, this.sun.target, this.hemi);

    scene.background = null;
    scene.fog = this.fog;
    this.probeScene.add(createSkyMesh(true));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.setTime(16.8, 0);
    this.follow(centre.set(0, 0, 0), bx.set(0, 0, 1));
  }

  /** hour 0..24, storm 0..1 */
  setTime(hour: number, storm: number): void {
    hour = ((hour % 24) + 24) % 24;
    this.storm = clamp(storm);
    this.night = hour < 12 ? 1 - smoothstep(5.167, 6.167, hour) : smoothstep(17.667, 18.833, hour);
    const k = this.key;
    sampleKeys(hour, k);

    const sunUp = arc((hour - SUNRISE) / (SUNSET - SUNRISE), SUN_TILT, S.uSunDir.value).y;
    const moonHour = hour < 12 ? hour + 24 : hour;
    const moonUp = arc((moonHour - 17.7) / 12.5, MOON_TILT, S.uMoonDir.value).y;
    // The glow, the fog and the clouds follow the sun until its afterglow is gone, then the moon.
    const sunSky = hour > 4.85 && hour < 19.25;
    const skyLight = sunSky ? S.uSunDir.value : S.uMoonDir.value;
    fogParams[0] = skyLight.x;
    fogParams[1] = skyLight.y;
    fogParams[2] = skyLight.z;
    fogParams[3] = 1 / k[F.layer];
    for (let i = 0; i < 3; i++) {
      fogParams[4 + i] = k[F.hazeSun + i];
      fogParams[8 + i] = k[F.glow + i];
    }
    fogParams[7] = k[F.side];
    fogParams[11] = k[F.tight];
    S.uClean.value = smoothstep(0.05, 0.2, sunUp);

    mixInto(S.fogColor.value, k, F.haze);
    mixInto(S.uLow.value, k, F.low);
    mixInto(S.uLowSun.value, k, F.lowSun);
    mixInto(S.uMid.value, k, F.mid);
    mixInto(S.uZenith.value, k, F.zenith);
    mixInto(S.uCloudSun.value, k, F.cloud);
    mixInto(S.uCloudShade.value, k, F.cloudShade);
    mixInto(S.uCirrus.value, k, F.cirrus);

    // Shadow caster: never lower than ~7 degrees, or shadows would run off the map and the roads go black.
    const day = sunUp > -0.02;
    const dir = this.castDir.copy(day ? S.uSunDir.value : S.uMoonDir.value);
    dir.y = Math.max(dir.y, 0.125);
    dir.normalize();
    // Between sunset and the first moonlight (and again before sunrise) nothing shines: the light changes sides unseen.
    const between = hour > 5.35 && hour < 18.4;
    const visible = day ? smoothstep(-0.02, 0.05, sunUp) : between ? 0 : smoothstep(0.02, 0.16, moonUp);
    mixInto(S.uLight.value, k, F.sun).multiplyScalar(visible);
    // The disc is whiter than the light it casts, and reddens on the horizon.
    const { r, g, b } = S.uLight.value;
    this.grey.setScalar(Math.max(r, g, b));
    S.uDisc.value.copy(S.uLight.value).lerp(this.grey, 0.38 * smoothstep(0.02, 0.2, sunUp));
    S.uDisc.value.multiplyScalar(day ? lerp(26, 16, smoothstep(0, 0.4, sunUp)) * (1 - this.storm) : 0);
    S.uMoon.value = smoothstep(18.1, 19.2, moonHour) * smoothstep(-0.03, 0.03, moonUp) * (1 - smoothstep(29, 29.8, moonHour)) * (1 - this.storm);
    S.uStars.value = smoothstep(18.55, 19.6, moonHour) * (1 - smoothstep(28.4, 29.3, moonHour)) * (1 - this.storm);
    const spin = ((moonHour - 21) / 24) * Math.PI * 2;
    S.uSpin.value.set(Math.cos(spin), Math.sin(spin));

    const hemi = this.hemiBase;
    mixInto(hemi.sky, k, F.hemiSky);
    mixInto(hemi.ground, k, F.hemiGround);
    this.exposure = k[F.exposure];
    let density = k[F.fog] * 1e-4;
    let env = k[F.env];
    if (this.storm > 0) density = this.applyStorm(density);
    S.uStorm.value = this.storm;
    env *= 1 + 0.25 * this.storm;

    addScaled(S.uAmbient.value.copy(hemi.sky).multiplyScalar(1.25), S.uMid.value, 1.2);
    S.fogDensity.value = density;
    this.fog.density = density;
    this.fog.color.copy(S.fogColor.value);
    this.scene.environmentIntensity = env;
    this.sun.intensity = Math.max(S.uLight.value.r, S.uLight.value.g, S.uLight.value.b);
    this.sun.color.copy(S.uLight.value).multiplyScalar(1 / Math.max(this.sun.intensity, 1e-4));
    // Distant ground as seen by reflections: warm dusty green lit by the sun and the sky.
    groundColor.value.copy(S.uLight.value).multiplyScalar(Math.max(dir.y, 0)).add(S.uAmbient.value);
    groundColor.value.r *= 0.062;
    groundColor.value.g *= 0.056;
    groundColor.value.b *= 0.036;
    this.applyFlash();
  }

  private slate(c: THREE.Color, r: number, g: number, b: number, amount: number): void {
    c.lerp(this.grey.setRGB(r, g, b), this.storm * amount);
  }

  /** Pulls the palette towards slate, dims the sun and thickens the air. Returns the new fog density. */
  private applyStorm(density: number): number {
    const s = this.storm;
    const day = luma(S.uMid.value) + 0.6 * luma(S.fogColor.value);
    this.slate(S.fogColor.value, 0.36 * day, 0.44 * day, 0.45 * day, 0.95);
    this.slate(S.uLow.value, 0.27 * day, 0.34 * day, 0.36 * day, 0.95);
    this.slate(S.uLowSun.value, 0.3 * day, 0.37 * day, 0.38 * day, 0.93);
    this.slate(S.uMid.value, 0.13 * day, 0.17 * day, 0.195 * day, 0.95);
    this.slate(S.uZenith.value, 0.08 * day, 0.108 * day, 0.13 * day, 0.95);
    this.slate(S.uCloudShade.value, 0.14 * day, 0.18 * day, 0.205 * day, 1);
    S.uCloudSun.value.multiplyScalar(1 - 0.85 * s);
    fogParams[4] = lerp(fogParams[4], 0.38 * day, s * 0.88);
    fogParams[5] = lerp(fogParams[5], 0.45 * day, s * 0.88);
    fogParams[6] = lerp(fogParams[6], 0.45 * day, s * 0.88);
    fogParams[7] *= 1 - 0.9 * s;
    for (let i = 8; i < 11; i++) fogParams[i] *= 1 - 0.93 * s;
    S.uLight.value.multiplyScalar(1 - 0.86 * s);
    const hemi = this.hemiBase;
    const lum = luma(hemi.sky);
    this.slate(hemi.sky, lum * 0.6, lum * 0.7, lum * 0.76, 0.9);
    hemi.ground.multiplyScalar(1 - 0.6 * s);
    this.exposure *= 1 + 0.12 * s;
    fogParams[3] = lerp(fogParams[3], 1 / 320, s);
    return lerp(density, 0.0021, s * s);
  }

  /** Frames the shadow map around the action. `target` is what the camera looks at, `forward` its view direction. */
  follow(target: THREE.Vector3, forward: THREE.Vector3): void {
    const cam = this.sun.shadow.camera;
    const extent = cam.right;
    const flat = Math.hypot(forward.x, forward.z) || 1;
    centre.set(target.x + (forward.x / flat) * extent * 0.42, target.y, target.z + (forward.z / flat) * extent * 0.42);

    // The basis only turns in steps too small to see, so between steps the texel grid is nailed to the world.
    const step = 0.0012 * this.castDir.y * this.castDir.y;
    if (S.uLightDir.value.distanceToSquared(this.castDir) > step * step) S.uLightDir.value.copy(this.castDir);
    bz.copy(S.uLightDir.value);
    bx.crossVectors(UP, bz).normalize();
    by.crossVectors(bz, bx);
    const texel = (2 * extent) / this.sun.shadow.mapSize.x;
    const x = centre.dot(bx), y = centre.dot(by);
    centre.addScaledVector(bx, Math.round(x / texel) * texel - x).addScaledVector(by, Math.round(y / texel) * texel - y);
    this.sun.target.position.copy(centre);
    this.sun.position.copy(centre).addScaledVector(bz, SHADOW_DISTANCE);
    this.sun.shadow.radius = lerp(1.5, 2.6, this.night);
  }

  update(ctx: FrameCtx): void {
    // Swings back and forth over ~40 minutes: a steady drift that never spoils the composition of the skyline.
    S.uDrift.value = 0.035 * Math.sin(ctx.time * 0.0026);
    this.updateLightning(ctx);
    this.probeWait -= ctx.dt;
    if (!this.probe || (this.probeWait <= 0 && this.probeDrift() > 0.09)) this.refreshProbe();
  }

  /** Lightning somewhere in front of the camera; `bolt` draws the channel, otherwise only the clouds light up. */
  strike(camera: THREE.Camera, bolt = true): void {
    this.strikeIn = lerp(9, 3, this.storm) * (0.5 + Math.random());
    this.strikeAge = 0;
    this.strikeBolt = bolt ? 1 : 0;
    const e = camera.matrixWorld.elements;
    S.uBolt.value.x = Math.atan2(-e[10], -e[8]) + (Math.random() - 0.5) * 1.4;
    S.uBolt.value.y = Math.random();
    this.onLightning?.(0.6 + Math.random() * 2.6);
  }

  private updateLightning(ctx: FrameCtx): void {
    const bolt = S.uBolt.value;
    this.strikeAge += ctx.dt;
    if (this.storm > 0.5) {
      this.strikeIn -= ctx.dt;
      if (this.strikeIn <= 0) this.strike(ctx.camera, Math.random() < 0.6);
    }
    const t = this.strikeAge;
    // Two or three return strokes, then a quick decay.
    const pulse = t > 0.9 ? 0 : Math.max(Math.exp(-t * 16), t > 0.12 ? 0.75 * Math.exp(-(t - 0.12) * 13) : 0, t > 0.3 ? 0.5 * Math.exp(-(t - 0.3) * 7) : 0);
    this.flash = pulse;
    bolt.z = pulse * 0.9;
    bolt.w = this.strikeBolt * (t < 0.42 ? pulse : 0);
    this.applyFlash();
  }

  private applyFlash(): void {
    const { hemi, hemiBase } = this;
    addScaled(hemi.color.copy(hemiBase.sky), flash, this.flash * 1.1);
    addScaled(hemi.groundColor.copy(hemiBase.ground), flash, this.flash * 0.25);
    hemi.intensity = 1;
  }

  /** How far the lighting has moved, relative to its brightness, since the environment map was captured. */
  private probeDrift(): number {
    const p = this.probeLook;
    const now = this.look();
    let d = 0;
    for (let i = 0; i < 7; i++) d = Math.max(d, Math.abs(now[i] - p[i]) / (Math.max(now[i], p[i]) + 0.004));
    return Math.max(d, Math.abs(now[7] - p[7]) * 0.5);
  }

  private readonly lookNow = new Float32Array(8);

  private look(): Float32Array {
    const l = this.lookNow;
    l[0] = S.fogColor.value.r;
    l[1] = S.fogColor.value.b;
    l[2] = fogParams[4];
    l[3] = S.uMid.value.g;
    l[4] = S.uCloudSun.value.g;
    l[5] = S.uZenith.value.b;
    l[6] = luma(S.uLight.value) + 0.05;
    l[7] = Math.atan2(fogParams[2], fogParams[0]) + fogParams[1];
    return l;
  }

  private refreshProbe(): void {
    this.probeLook.set(this.look());
    // A capture costs a few milliseconds of GPU time: rare enough to disappear.
    this.probeWait = 3;
    const next = this.pmrem.fromScene(this.probeScene, 0, 0.1, 10);
    this.scene.environment = next.texture;
    this.probe?.dispose();
    this.probe = next;
  }

  dispose(): void {
    this.probe?.dispose();
    this.pmrem.dispose();
    this.sun.shadow.dispose();
  }
}
