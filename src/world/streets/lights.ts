/** Night lighting that costs one draw call: pools on the ground, soft cones under lamp heads and glowing halos. */
import * as THREE from 'three';
import type { Quality } from '../../core/contracts';
import { G } from '../../gfx/globals';
import { MeshBuf, type Rgb, rgb } from './meshbuf';

const enum Kind { Pool, Cone, Halo }

/** Vertex layout: normal = (kind, seed, size), colour alpha = gain / 2. */
export class LightField {
  private buf = new MeshBuf();

  private v(x: number, y: number, z: number, u: number, w: number, c: Rgb, kind: Kind, seed: number, size: number, gain: number): number {
    return this.buf.v(x, y, z, kind, seed, size, u, w, c, gain / 2);
  }

  /**
   * Pool of light under a lamp. `rows` are strips across the light (local z, height function) so the pool can step
   * down a curb; the lamp hangs over local z = cz.
   */
  pool(x: number, z: number, heading: number, rows: { z: number; y: (x: number, z: number) => number; cut?: boolean }[], cz: number, rx: number, rz: number, color: number, seed: number, gain = 1) {
    const c = rgb(color);
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const N = 3;
    let prev = -1;
    for (const r of rows) {
      const first = this.buf.nv;
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * 2 - 1;
        const wx = x + fz * u * rx + fx * r.z, wz = z - fx * u * rx + fz * r.z;
        this.v(wx, r.y(wx, wz), wz, u, (r.z - cz) / rz, c, Kind.Pool, seed, 0, gain);
      }
      if (prev >= 0 && !r.cut) for (let i = 0; i < N; i++) this.buf.q(prev + i, first + i, first + i + 1, prev + i + 1);
      prev = first;
    }
  }

  cone(x: number, y: number, z: number, h: number, r0: number, r1: number, color: number, seed: number, gain = 1) {
    const c = rgb(color);
    const N = 8;
    const first = this.buf.nv;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      this.v(x + Math.cos(a) * r0, y, z + Math.sin(a) * r0, a, 0, c, Kind.Cone, seed, 0, gain);
      this.v(x + Math.cos(a) * r1, y - h, z + Math.sin(a) * r1, a, 1, c, Kind.Cone, seed, 0, gain);
    }
    for (let i = 0; i < N; i++) this.buf.q(first + i * 2, first + i * 2 + 1, first + i * 2 + 3, first + i * 2 + 2);
  }

  halo(x: number, y: number, z: number, size: number, color: number, seed: number, gain = 1) {
    const c = rgb(color);
    const a = this.v(x, y, z, -1, -1, c, Kind.Halo, seed, size, gain);
    this.v(x, y, z, 1, -1, c, Kind.Halo, seed, size, gain);
    this.v(x, y, z, 1, 1, c, Kind.Halo, seed, size, gain);
    this.v(x, y, z, -1, 1, c, Kind.Halo, seed, size, gain);
    this.buf.q(a, a + 1, a + 2, a + 3);
  }

  build(quality: Quality): THREE.Mesh {
    const m = new THREE.Mesh(this.buf.geometry(), new THREE.ShaderMaterial({
      name: 'streetLights',
      uniforms: { uTime: G.uTime, uNight: G.uNight, uRain: G.uRain, uCone: { value: quality === 'low' ? 0 : 1 }, uReal: G.uRealLamps },
      transparent: true,
      depthWrite: false,
      // out = src.rgb + dst * src.a. Cones and halos add light (a = 1); pools mostly multiply (a > 1 in the float buffer),
      // so paint, cracks and kerbs stay visible under a lamp.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      // The alpha of the frame belongs to the ink.
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 color;
uniform float uTime, uNight, uCone;
varying vec2 vUv;
varying vec3 vCol;
varying vec2 vKind;
varying float vDist;
varying vec3 vWorld;
void main() {
  vWorld = position;
  float kind = normal.x, seed = normal.y;
  vUv = uv;
  // Lamps come on one after the other at dusk; a few tubes are dying.
  float on = smoothstep(0.12 + 0.4 * seed, 0.2 + 0.4 * seed, uNight);
  if (seed > 0.975) on *= 0.35 + 0.65 * step(0.3, fract(sin(floor(uTime * 11.0) * 12.9898 + seed * 78.0) * 43758.5));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float facing = 1.0;
  if (kind > 1.5) {
    mv.xy += uv * normal.z * (0.85 + 0.15 * uNight);
    mv.z += 0.35;
  } else if (kind > 0.5) {
    vec3 n = normalize(mat3(modelViewMatrix) * vec3(cos(uv.x), 0.0, sin(uv.x)));
    facing = abs(dot(n, normalize(mv.xyz)));
    on *= uCone;
  }
  vCol = color.rgb * color.a * 2.0 * on;
  vKind = vec2(kind, facing);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform float uRain;
varying vec2 vUv;
varying vec3 vCol;
varying vec2 vKind;
varying float vDist;
varying vec3 vWorld;
uniform vec4 uReal[6];
void main() {
  float a;
  if (vKind.x < 0.5) {
    float r = length(vUv);
    a = (0.72 * exp(-r * r * 3.2) + 0.28 * exp(-r * r * 14.0)) * smoothstep(1.0, 0.7, r) * exp(-vDist * 0.004);
    // A real light already shines here.
    for (int i = 0; i < 6; i++) a *= 1.0 - 0.92 * uReal[i].w * smoothstep(13.0, 7.0, distance(uReal[i].xz, vWorld.xz));
    if (a < 0.004) discard;
    gl_FragColor = vec4(vCol * a * 0.085, 1.0 + a * 5.5 * clamp(dot(vCol, vec3(0.4)), 0.0, 1.3));
    return;
  } else if (vKind.x < 1.5) {
    a = pow(vKind.y, 2.4) * pow(1.0 - vUv.y, 1.7) * (0.11 + 0.16 * uRain) * exp(-vDist * 0.006) * smoothstep(1.0, 4.0, vDist);
  } else {
    float r = length(vUv);
    a = (pow(max(0.0, 1.0 - r), 3.0) * 0.7 + exp(-r * r * 60.0)) * exp(-vDist * 0.0016);
  }
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    m.name = 'streetLights';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.renderOrder = 5;
    this.buf = new MeshBuf();
    return m;
  }
}
