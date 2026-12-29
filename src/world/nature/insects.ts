/** Butterflies over the flowers by day and fireflies over the grass by night; both live entirely in the vertex shader. */
import * as THREE from 'three';
import { TAU } from '../../core/math';
import type { Quality } from '../../core/contracts';
import { G } from '../../gfx/globals';
import { GLARE } from '../../gfx/ink';
import { Rng } from '../../core/rng';
import { alongPoly, type Layout } from '../layout';
import { terrainHeight } from '../terrain';
import { SiteMap } from './siteMap';

/** Points on the verges of rural roads and around the airfield and lake. */
function verges(layout: Layout, rng: Rng, n: number, near: number, far: number): [number, number, number][] {
  const site = SiteMap.of(layout);
  const rural = layout.edges.filter((e) => !e.city && (e.surface === 'dirt' || e.surface === 'asphalt'));
  const total = rural.reduce((a, e) => a + e.length, 0);
  const out: [number, number, number][] = [];
  for (let guard = 0; guard < n * 6 && out.length < n; guard++) {
    let s = rng.range(0, total);
    const e = rural.find((q) => (s -= q.length) < 0) ?? rural[0];
    const p = alongPoly(e.pts, rng.range(0, e.length));
    const off = (e.width / 2 + rng.range(near, far)) * rng.sign();
    const x = p.x - p.dz * off, z = p.z + p.dx * off;
    if (site.builtAt(x, z) > 0 || site.roadDist(x, z) < near * 0.6) continue;
    const y = terrainHeight(x, z);
    if (y > 0.4) out.push([x, y, z]);
  }
  return out;
}

export function createButterflies(layout: Layout, quality: Quality): THREE.Mesh {
  const rng = new Rng(616);
  const spots = verges(layout, rng, quality === 'low' ? 120 : 260, 1.6, 8);
  const cols: number[] = [], pos: number[] = [], side: number[] = [], idx: number[] = [];
  // Fore and hind wing per side; x is the distance from the body.
  for (const s of [-1, 1]) {
    const o = pos.length / 3;
    const pts: [number, number, number][] = [[0, 0.1, 0], [0.62, 0.52, 1], [1, 0.42, 1], [0.86, 0.02, 1], [0.12, 0, 0], [0.7, -0.4, 1], [0.34, -0.62, 1], [0, -0.16, 0]];
    for (const [x, z, edge] of pts) {
      pos.push(x * s, 0, z);
      side.push(s);
      cols.push(edge);
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 3, o + 4, o + 4, o + 3, o + 5, o + 4, o + 5, o + 6, o + 4, o + 6, o + 7);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(cols, 1));
  g.setIndex(idx);
  const home = new Float32Array(spots.length * 4), tint = new Float32Array(spots.length * 4);
  // Blue morphos first, then sulphurs, monarch-like oranges and whites.
  const wings = [[0.03, 0.26, 1.15], [0.03, 0.26, 1.15], [1, 0.72, 0.06], [1, 0.3, 0.03], [0.92, 0.94, 0.8]];
  spots.forEach(([x, y, z], i) => {
    home.set([x, y, z, rng.range(0, 100)], i * 4);
    const w = Math.floor(rng.next() * wings.length);
    tint.set([...wings[w], w < 2 ? rng.range(0.105, 0.135) : rng.range(0.055, 0.08)], i * 4);
  });
  g.setAttribute('iHome', new THREE.InstancedBufferAttribute(home, 4));
  g.setAttribute('iWing', new THREE.InstancedBufferAttribute(tint, 4));
  g.instanceCount = spots.length;
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uNight: G.uNight, uRain: G.uRain });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aSide; attribute float aEdge; attribute vec4 iHome; attribute vec4 iWing;
uniform float uTime, uNight, uRain;
varying vec3 vWing;`)
      .replace('#include <begin_vertex>', `
float seed = iHome.w, tt = uTime * 0.55 + seed;
float flap = 0.35 + 0.95 * abs(sin(uTime * (iWing.w > 0.09 ? 5.5 : 9.0) + seed * 7.0));
vec3 at = iHome.xyz + vec3(sin(tt * 1.3) * 1.6 + sin(tt * 3.1 + 1.0) * 0.5, 0.75 + 0.45 * sin(tt * 2.3 + seed) + 0.16 * sin(tt * 9.0), cos(tt * 1.1 + 2.0) * 1.6 + cos(tt * 2.7) * 0.5);
float yaw = tt * 1.3 + sin(tt * 2.1) * 1.4;
float size = iWing.w * (1.0 - smoothstep(0.35, 0.6, uNight)) * (1.0 - smoothstep(0.2, 0.5, uRain));
vec3 q = vec3(position.x * cos(flap), abs(position.x) * sin(flap), position.z) * size;
vec3 transformed = at + vec3(cos(yaw) * q.x + sin(yaw) * q.z, q.y, cos(yaw) * q.z - sin(yaw) * q.x);
vWing = iWing.rgb * mix(1.0, iWing.w > 0.09 ? 0.12 : 0.55, aEdge * aEdge);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWing;').replace('#include <color_fragment>', 'diffuseColor.rgb = vWing;');
  };
  m.customProgramCacheKey = () => 'butterfly';
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.name = 'butterflies';
  return mesh;
}

export function createFireflies(layout: Layout, quality: Quality): THREE.Points {
  const rng = new Rng(717);
  const n = quality === 'low' ? 2400 : 7500;
  const spots = verges(layout, rng, n, 0.8, 14);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(spots.flatMap(() => [rng.range(0, TAU), rng.range(0.35, 2.3)]), 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uNight: G.uNight, uRain: G.uRain, uScale: { value: 500 } },
    vertexShader: /* glsl */ `
attribute vec2 aSeed;
uniform float uTime, uNight, uRain, uScale;
varying float vGlow;
void main() {
  // A zero point size can still rasterize one pixel; clip fully dark points instead.
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  float beat = fract(uTime * (0.16 + 0.05 * sin(aSeed.x * 5.0)) + aSeed.x);
  float pulse = smoothstep(0.0, 0.09, beat) * smoothstep(0.5, 0.16, beat);
  if (pulse == 0.0) return;
  float t = uTime * 0.4 + aSeed.x * 9.0;
  vec3 p = position + vec3(sin(t * 1.1) * 0.9 + sin(t * 2.7) * 0.3, aSeed.y + sin(t * 1.7) * 0.32, cos(t * 0.9 + 1.0) * 0.9);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  vGlow = pulse * smoothstep(0.45, 0.85, uNight) * (1.0 - uRain) * (1.0 - smoothstep(46.0, 78.0, d));
  if (vGlow == 0.0) return;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vGlow > 0.004 ? clamp(uScale * 0.42 / max(d, 0.5), 3.0, 64.0) : 0.0;
}`,
    fragmentShader: /* glsl */ `
varying float vGlow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float halo = exp(-r * r * 7.0) - 0.0009;
  float core = smoothstep(0.2, 0.05, r);
  gl_FragColor = vec4((vec3(0.62, 1.0, 0.16) * halo * 0.7 + vec3(1.6, 2.1, 0.7) * core) * vGlow, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    ...GLARE,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.name = 'fireflies';
  const size = new THREE.Vector2();
  p.onBeforeRender = (renderer) => {
    m.uniforms.uScale.value = renderer.getDrawingBufferSize(size).y;
  };
  return p;
}
