/** Valetas: the concrete gutters across the mouths of side streets, and the rain that gathers in them. */
import * as THREE from 'three';
import type { FrameCtx } from '../../core/contracts';
import { clamp } from '../../core/math';
import { hash } from '../../core/rng';
import { G } from '../../gfx/globals';
import type { Bump, Layout, P2 } from '../layout';
import { type Ground, groundY } from './ground';

/** Cast slabs from the middle of the gutter outwards: outer edge as a share of its half length, and colour. */
const BANDS: readonly [number, number][] = [[0.28, 0x968d7e], [0.84, 0xbdb5a6], [1, 0xdcd5c7]];
/** Under traffic paint and sand, over the asphalt. */
const LIFT = 0.003;

const frame = (b: Bump) => {
  const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
  return (u: number, v: number): P2 => [b.x - fz * u + fx * v, b.z + fx * u + fz * v];
};

export function buildValetas(layout: Layout, g: Ground): { mesh: THREE.Mesh; update(ctx: FrameCtx): void } {
  const list = layout.bumps.filter((b) => b.rise < 0);
  for (const b of list) slabs(g, b);
  const drops = { value: 0 };
  const mesh = new THREE.Mesh(poolGeometry(list), poolMaterial(drops));
  mesh.name = 'valetas';
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  return {
    mesh,
    update(ctx) {
      drops.value = ctx.rain;
      mesh.visible = G.uFlood.value > 0.02;
    },
  };
}

function slabs(g: Ground, b: Bump) {
  const at = frame(b), n = Math.round(b.width / 2.4), w = b.width / n, half = b.length / 2;
  const tone = new THREE.Color();
  for (let i = 0; i < n; i++) {
    // The joints let the asphalt show through.
    const u0 = i * w - b.width / 2 + 0.02, u1 = u0 + w - 0.04, worn = 0.93 + 0.1 * hash(b.x, b.z, i);
    let v0 = 0;
    for (const [share, hex] of BANDS) {
      const v1 = share * half, color = tone.set(hex).multiplyScalar(worn).getHex();
      for (const [a, c] of v0 ? [[-v1, -v0], [v0, v1]] : [[-v1, v1]]) g.drape('roadPaint', [at(u0, a), at(u1, a), at(u1, c), at(u0, c)], LIFT, { color });
      v0 = v1;
    }
  }
}

/** The surface of the water lies at the bottom of the gutter; the shader lifts it. */
function poolGeometry(list: readonly Bump[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], pool: number[] = [], idx: number[] = [];
  for (const b of list) {
    const at = frame(b), n = Math.ceil(b.width / 0.8);
    const height = (u: number) => groundY(...at(u, 0));
    const low = Math.min(height(-b.width / 2 + 3), height(b.width / 2 - 3));
    for (let i = 0; i <= n; i++) {
      const u = (i / n - 0.5) * b.width;
      // It gathers at the lower end and leaves a trickle at the other.
      const share = clamp(1 - (0.35 * (height(u) - low)) / -b.rise, 0.35, 1);
      for (const t of [-1, 0, 1]) {
        const [x, z] = at(u, (t * b.length) / 2);
        pos.push(x, groundY(x, z) + b.rise, z);
        nor.push(0, 1, 0);
        pool.push(t, share, -b.rise);
      }
      if (i) for (const k of [0, 1]) {
        const c = pos.length / 3 - 3 + k, a = c - 3;
        idx.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPool', new THREE.Float32BufferAttribute(pool, 3));
  g.setIndex(idx);
  return g;
}

const VERT_PARS = /* glsl */ `
attribute vec3 aPool; // -1..1 across the gutter, share of the rain that stays here, depth of the gutter
uniform float uFlood;
varying vec4 vPool;   // across, how full, world xz
`;

const FRAG_PARS = /* glsl */ `
uniform float uTime, uDrops;
varying vec4 vPool;
// Thin rings spreading from random drops, one per cell at a time.
float dropRings( vec2 p ) {
  vec2 id = floor( p ), f = fract( p ) - 0.5;
  float h = fract( sin( dot( id, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  float t = uTime * 1.4 + h * 7.0, n = floor( t );
  t -= n;
  vec2 c = 0.5 * fract( vec2( h * 13.7 + n * 0.618, h * 37.1 + n * 0.414 ) ) - 0.25;
  return ( 1.0 - t ) * step( abs( length( f - c ) - t * 0.42 ), 0.045 * ( 1.0 - t ) );
}
`;

/** Same two flat tones as the puddles in materials.ts. */
const SURFACE = /* glsl */ `
#include <emissivemap_fragment>
{
  vec2 p = vPool.zw;
  // Too thin to be drawn from afar.
  float ring = uDrops * dropRings( p * 1.5 ) * ( 1.0 - smoothstep( 14.0, 26.0, length( vViewPosition ) ) );
  // Light strokes drift along with the current.
  float drift = toonStep( sin( p.x * 1.3 + uTime * 0.5 ) * sin( p.y * 1.1 - uTime * 0.4 ) + 0.6 * deep - 0.72 );
  #ifdef USE_FOG
  vec3 sky = fogColor;
  #else
  vec3 sky = vec3( 0.55, 0.68, 0.8 );
  #endif
  totalEmissiveRadiance += sky * ( 0.2 + 0.1 * toonStep( deep - 0.3 ) + 0.08 * drift + 0.3 * ring );
}
`;

function poolMaterial(drops: { value: number }): THREE.MeshStandardMaterial {
  // Drawn over the slabs, which are drawn over the asphalt.
  const m = new THREE.MeshStandardMaterial({ color: 0x4d4436, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.name = 'valetas';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uFlood: G.uFlood, uDrops: drops });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = vec4( aPool.x, 0.94 * uFlood * aPool.y, position.xz );\ntransformed.y += aPool.z * vPool.y;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      // The gutter is round: its floor rises with the square of the distance from the middle.
      .replace('#include <map_fragment>', 'float deep = vPool.y - vPool.x * vPool.x + 0.05 * sin( vPool.z * 2.3 ) * sin( vPool.w * 1.9 );\nif ( deep < 0.0 ) discard;')
      .replace('#include <emissivemap_fragment>', SURFACE);
  };
  m.customProgramCacheKey = () => 'valetas';
  return m;
}
