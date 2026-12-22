/** Animated fountain water: rippling basins and falling strands in a single mesh. */
import * as THREE from 'three';
import { TAU } from '../../../core/math';
import { G } from '../../../gfx/globals';
import type { NightLights } from './lights';

export interface Pool {
  r: number;
  y: number;
}

export interface Fall {
  /** Launch radius and height, landing radius and height. */
  r0: number;
  y0: number;
  r1: number;
  y1: number;
  /** Apex above the launch point. */
  rise: number;
  n: number;
  width: number;
  phase?: number;
}

/** Geometry around the local origin. aFlow = (across, along in metres, kind): kind 0 basin, 1 strand. */
export function fountainWater(pools: Pool[], falls: Fall[], night: NightLights): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], flow: number[] = [], idx: number[] = [];
  const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, a: number, b: number, k: number) => {
    pos.push(x, y, z);
    nor.push(nx, ny, nz);
    flow.push(a, b, k);
    return pos.length / 3 - 1;
  };
  for (const p of pools) {
    const N = 28, R = 4;
    const base = pos.length / 3;
    for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
      const a = (i / N) * TAU, r = (p.r * j) / R;
      v(Math.cos(a) * r, p.y, Math.sin(a) * r, 0, 1, 0, Math.cos(a) * r, Math.sin(a) * r, 0);
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) {
      const a = base + j * (N + 1) + i, d = a + N + 1;
      idx.push(a, a + 1, d + 1, a, d + 1, d);
    }
  }
  const S = 9;
  for (const f of falls) for (let q = 0; q < f.n; q++) {
    const a = ((q + (f.phase ?? 0)) / f.n) * TAU, c = Math.cos(a), s = Math.sin(a);
    const drop = f.y0 + f.rise - f.y1;
    // Time to the apex and down again, in units where g = 2.
    const up = Math.sqrt(f.rise), T = up + Math.sqrt(drop);
    for (const cross of [0, 1]) {
      const base = pos.length / 3;
      let run = 0, py = f.y0, pr = f.r0;
      for (let i = 0; i <= S; i++) {
        const t = (i / S) * T, y = f.y0 + f.rise - (t - up) ** 2, r = f.r0 + (f.r1 - f.r0) * (i / S);
        run += Math.hypot(y - py, r - pr);
        py = y;
        pr = r;
        const w = f.width * (0.45 + 0.75 * (i / S));
        const ox = cross ? c * w * 0.7 : -s * w, oz = cross ? s * w * 0.7 : c * w;
        v(c * r - ox, y, s * r - oz, cross ? -s : c, 0.3, cross ? c : s, 0, run + q * 1.7, 1);
        v(c * r + ox, y, s * r + oz, cross ? -s : c, 0.3, cross ? c : s, 1, run + q * 1.7, 1);
        if (i < S) {
          const k = base + i * 2;
          idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  g.setIndex(idx);

  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, roughness: 0.08, metalness: 0, side: THREE.DoubleSide });
  m.name = 'river-fountain';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = G.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aFlow;\nvarying vec3 vFlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vFlow;
uniform float uTime;
float wHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1130 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float wNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wHash( i ), wHash( i + vec2( 1, 0 ) ), f.x ), mix( wHash( i + vec2( 0, 1 ) ), wHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
float wFoam = 0.0;
if ( vFlow.z > 0.5 ) {
  float w = wNoise( vec2( vFlow.x * 5.0, vFlow.y * 7.0 - uTime * 9.0 ) ) * 0.6 + wNoise( vec2( vFlow.x * 11.0 + 4.0, vFlow.y * 17.0 - uTime * 19.0 ) ) * 0.4;
  float edge = 1.0 - abs( vFlow.x * 2.0 - 1.0 );
  diffuseColor = vec4( vec3( 0.86, 0.95, 1.0 ), smoothstep( 0.12, 0.6, edge * ( 0.35 + w ) ) * 0.8 );
} else {
  float r = length( vFlow.xy );
  wFoam = smoothstep( 0.52, 0.8, wNoise( vFlow.xy * 5.0 + vec2( uTime * 0.6, - uTime * 0.4 ) ) * 0.6 + 0.5 * wNoise( vFlow.xy * 13.0 - uTime * 0.9 ) );
  diffuseColor = vec4( mix( vec3( 0.05, 0.33, 0.36 ), vec3( 0.75, 0.93, 0.95 ), wFoam * 0.75 ), 0.9 );
}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
if ( vFlow.z < 0.5 ) {
  float r = length( vFlow.xy ) + 1e-3;
  float k = cos( r * 16.0 - uTime * 7.0 ) * 0.1 + ( wNoise( vFlow.xy * 9.0 + uTime ) - 0.5 ) * 0.35;
  normal = normalize( normal + ( viewMatrix * vec4( vFlow.x / r * k, 0.0, vFlow.y / r * k, 0.0 ) ).xyz );
}`);
  };
  m.customProgramCacheKey = () => 'river-fountain';
  const mesh = new THREE.Mesh(g, night.inject(m));
  mesh.renderOrder = 2;
  return mesh;
}
