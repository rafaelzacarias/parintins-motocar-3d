import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { fogParams } from '../src/gfx/fog';
import { Rng } from '../src/core/rng';
import { Atmosphere } from '../src/world/atmosphere';
import { F, KEYS, newSample, sampleKeys } from '../src/world/atmosphere/keys';
import { shoreTexture } from '../src/world/atmosphere/shore';
import { S } from '../src/world/atmosphere/state';
import { terrainHeight } from '../src/world/terrain';

describe('shore map', () => {
  const { width, height, data } = shoreTexture().image as { width: number; height: number; data: Uint16Array };
  /** Texel under a world position: its centre, stored height and signed distance to the waterline. */
  const texel = (x: number, z: number) => {
    const k = Math.floor(((x + 720) / 1400) * width), j = Math.floor(((z + 170) / 1130) * height);
    const i = (j * width + k) * 2;
    return { x: ((k + 0.5) / width) * 1400 - 720, z: ((j + 0.5) / height) * 1130 - 170, h: THREE.DataUtils.fromHalfFloat(data[i]), d: THREE.DataUtils.fromHalfFloat(data[i + 1]) };
  };

  it('is positive on every body of water and negative on land', () => {
    for (const [x, z] of [[0, -80], [560, 150], [330, 770]]) expect(texel(x, z).d).toBeGreaterThan(5);
    for (const [x, z] of [[0, 140], [-300, 300], [0, 700]]) expect(texel(x, z).d).toBeLessThan(-5);
  });

  it('puts the waterline at the stored distance, and the ground at the stored height in town', () => {
    const rng = new Rng(5);
    for (let i = 0; i < 400; i++) {
      const t = texel(rng.range(-440, 640), rng.range(-120, 900));
      if (t.z > 40 && t.x < 430) expect(Math.abs(t.h - terrainHeight(t.x, t.z))).toBeLessThan(0.35);
      if (Math.abs(t.d) > 60) continue;
      // No shore inside the circle, some shore just outside it.
      const side = (r: number) => {
        let flips = 0;
        for (let a = 0; a < 64; a++) if (terrainHeight(t.x + Math.cos(a / 10.18) * r, t.z + Math.sin(a / 10.18) * r) < 0 !== t.h < 0) flips++;
        return flips;
      };
      expect(side(Math.max(0, Math.abs(t.d) - 3))).toBe(0);
      expect(side(Math.abs(t.d) + 5)).toBeGreaterThan(0);
    }
  });
});

describe('colour script', () => {
  it('runs through ordered keys and closes the loop at midnight', () => {
    KEYS.forEach((k, i) => i && expect(k.h).toBeGreaterThan(KEYS[i - 1].h));
    const a = newSample(), b = newSample();
    sampleKeys(0, a);
    sampleKeys(24, b);
    expect(a).toEqual(b);
  });

  it('interpolates between neighbouring keys', () => {
    const out = newSample();
    const [p, q] = [KEYS[8], KEYS[9]];
    sampleKeys((p.h + q.h) / 2, out);
    expect(out[F.exposure]).toBeCloseTo((p.exposure + q.exposure) / 2, 5);
    expect(out[F.zenith + 2]).toBeCloseTo((p.zenith[2] + q.zenith[2]) / 2, 5);
  });
});

describe('sun and moon', () => {
  // With the textures in place nothing is baked, and no GL context is needed until the first update().
  for (const u of [S.uNoise, S.uCloudA, S.uCloudB]) u.value = new THREE.Texture();
  const atmo = new Atmosphere({} as THREE.WebGLRenderer, new THREE.Scene(), 'high');
  const origin = new THREE.Vector3(), south = new THREE.Vector3(0, 0, 1);
  const at = (hour: number, storm = 0) => {
    atmo.setTime(hour, storm);
    atmo.follow(origin, south);
  };

  it('hands the light over between sun and moon without a jump', () => {
    const light = (i: number) => atmo.sunDir.getComponent(i);
    for (const storm of [0, 1]) {
      let previous: number[] | null = null;
      for (let h = 0; h <= 24; h += 0.01) {
        at(h, storm);
        const now = [0, 1, 2].flatMap((i) => [light(i) * atmo.sunColor.r, light(i) * atmo.sunColor.b]);
        // The glow of the sky changes sides as well: compare what it adds, not where it points.
        now.push(...[0, 1, 2].map((i) => fogParams[i] * fogParams[8] * 2), ...[0, 1, 2].map((i) => fogParams[i] * fogParams[7] * fogParams[4]));
        if (previous) for (let i = 0; i < now.length; i++) expect(Math.abs(now[i] - previous[i]), `hour ${h.toFixed(2)}`).toBeLessThan(0.14);
        previous = now;
      }
    }
  });

  it('keeps shadows readable and the sun off the zenith', () => {
    for (let h = 0; h < 24; h += 0.25) {
      at(h);
      const elevation = (Math.asin(atmo.sunDir.y) * 180) / Math.PI;
      expect(elevation).toBeGreaterThan(6);
      expect(elevation).toBeLessThanOrEqual(62);
    }
    at(9);
    expect(atmo.sunDir.x).toBeGreaterThan(0);
    at(16);
    expect(atmo.sunDir.x).toBeLessThan(0);
  });

  it('follows the agreed night ramp', () => {
    for (const [h, night] of [[12, 0], [17.6, 0], [18.9, 1], [23, 1], [2, 1], [5.1, 1], [6.2, 0]]) {
      at(h);
      expect(atmo.night).toBe(night);
    }
  });
});

describe('shadow layers', () => {
  it('redraw the city a few times a second and what moves in every frame', () => {
    for (const u of [S.uNoise, S.uCloudA, S.uCloudB]) u.value = new THREE.Texture();
    const scene = new THREE.Scene(), city = new THREE.Group(), motocar = new THREE.Group();
    scene.add(city, motocar);
    const drawn = { city: 0, motocar: 0, other: 0 };
    const map = { depthTexture: {}, width: 8, height: 8 };
    let copies = 0;
    const renderer = {
      shadowMap: {
        autoUpdate: true,
        render(_l: unknown, root: THREE.Object3D, _c?: unknown) {
          if (root.children.includes(city)) drawn.city++;
          else if (root.children.includes(motocar)) drawn.motocar++;
          else drawn.other++;
          renderer.clear();
          atmo.sun.shadow.map ??= { ...map } as never;
        },
      },
      clear() {}, getContext: () => ({ blitFramebuffer: () => copies++ }), getRenderTarget: () => map, properties: { get: () => ({}) }, state: { bindFramebuffer() {} },
    };
    const atmo = new Atmosphere(renderer as never, scene, 'low');
    atmo.layerShadows(renderer as never, scene, [city]);
    const camera = new THREE.PerspectiveCamera(), at = new THREE.Vector3(), south = new THREE.Vector3(0, 0, 1);
    const second = (speed: number, turn = 0) => {
      Object.assign(drawn, { city: 0, motocar: 0 });
      copies = 0;
      for (let i = 0; i < 60; i++) {
        at.z += speed / 60;
        south.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn / 60);
        atmo.setTime(17 + i / 1740, 0);
        atmo.follow(at, south, 1 / 60);
        renderer.shadowMap.render([atmo.sun], scene, camera);
        // The framing never falls far behind, or shadows would end inside the picture.
        const reach = atmo.sun.shadow.camera.right * 0.42;
        expect(Math.hypot(atmo.sun.target.position.x - at.x - south.x * reach, atmo.sun.target.position.z - at.z - south.z * reach)).toBeLessThan(1.6);
      }
      return drawn;
    };
    expect(second(0)).toMatchObject({ city: 15, motocar: 60 });
    expect(second(25).city).toBeLessThan(25);
    expect(second(0, 3).city).toBeGreaterThan(20);
    expect(copies).toBe(60);
    // Scenes other than the game's, such as the passes over the finished picture, are none of its business.
    renderer.shadowMap.render([], new THREE.Scene(), camera);
    expect(drawn.other).toBe(1);
  });
});
