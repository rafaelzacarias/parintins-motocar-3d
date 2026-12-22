/**
 * The single material shared by all vegetation. Instances are placed, swayed and tinted in the vertex shader. Normals
 * follow the crown instead of the leaf cards, so a tree reads as one lit and one shaded mass.
 */
import * as THREE from 'three';
import type { Quality } from '../../core/contracts';
import { G } from '../../gfx/globals';
import { inkShare } from '../../gfx/ink';
import { leafAtlas } from './leafAtlas';

/** Floats per plant instance: x, y, z, horizontal scale | heading, vertical scale, packed tint, random phase. */
export const STRIDE = 8;

/** Camera position used by distance fades; also valid during the shadow pass, unlike cameraPosition. */
export const uEye = { value: new THREE.Vector3() };

const VERTEX_PARS = /* glsl */ `
attribute vec4 aFol;   // occlusion, translucency, flutter, sway
attribute vec4 aCol;   // tint / 2, share of the instance tint
attribute vec4 iA;
attribute vec4 iB;
uniform float uTime;
uniform float uWind;
uniform vec3 uEye;
varying vec4 vFol;
varying vec3 vLeafTint;

vec3 plantPoint(vec3 p) {
  float c = cos(iB.x), s = sin(iB.x);
  #ifdef FADE_OUT
    float reach = FADE_OUT * (0.45 + 0.55 * iB.w);
    p *= 1.0 - smoothstep(reach * 0.78, reach, distance(uEye.xz, iA.xz));
  #endif
  p *= vec3(iA.w, iB.y, iA.w);
  p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  float ph = iB.w * 6.2832;
  float gust = 0.55 + 0.45 * sin(dot(iA.xz, vec2(0.031, 0.019)) - uTime * 0.8);
  float bend = aFol.w * uWind * (0.75 * gust + 0.4 * sin(uTime * 1.15 + ph));
  p.xz += vec2(0.86, 0.5) * bend * 1.5;
  p.y -= abs(bend) * aFol.w * 0.2;
  vec3 q = p * 1.9 + ph;
  p += aFol.z * uWind * (0.35 + 0.65 * gust) * 0.24 * vec3(sin(uTime * 2.9 + q.x + q.y), 0.7 * sin(uTime * 3.7 + q.z), cos(uTime * 2.4 + q.y + q.z));
  return p + iA.xyz;
}

vec3 plantTint() {
  vec3 t = vec3(mod(iB.z, 256.0), mod(floor(iB.z / 256.0), 256.0), floor(iB.z / 65536.0)) / 127.5;
  return aCol.rgb * 2.0 * mix(vec3(1.0), t, aCol.a);
}
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec4 vFol;
varying vec3 vLeafTint;
uniform float uRain;
`;

/** Leaves right in front of the lens dissolve instead of blocking the view of the road. */
const LENS_FADE = /* glsl */ `
#include <alphatest_fragment>
if (vFol.y > 0.02) {
  float near = length(vViewPosition);
  if (near < 2.8 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > (near - 0.6) / 2.2) discard;
}
`;

const uniforms = { uTime: G.uTime, uWind: G.uWind, uRain: G.uRain, uEye };

const placeVertex = (src: string) =>
  src
    .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
    .replace('#include <begin_vertex>', 'vec3 transformed = plantPoint(position);\nvFol = aFol;');

export interface FoliageMaterials {
  color: THREE.MeshStandardMaterial;
  depth: THREE.MeshDepthMaterial;
}

const cache = new Map<string, FoliageMaterials>();

/** `fade` in metres makes plants shrink away with distance (ground cover); 0 keeps them at any range. */
export function foliageMaterials(quality: Quality, fade = 0): FoliageMaterials {
  const key = `${leafAtlas(quality).image.width}|${fade}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const map = leafAtlas(quality);
  const color = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  color.name = 'foliage';
  if (fade) color.defines = { ...color.defines, FADE_OUT: fade.toFixed(1) };
  color.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = placeVertex(s.vertexShader)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(cos(iB.x) * normal.x + sin(iB.x) * normal.z, normal.y, cos(iB.x) * normal.z - sin(iB.x) * normal.x);')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvLeafTint = plantTint();')
      // Shadow lookups start outside the crown, otherwise neighbouring leaf cards speckle each other.
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#ifdef USE_SHADOWMAP\nworldPosition.xyz += objectNormal * aFol.y * 0.6;\n#endif');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <alphatest_fragment>', LENS_FADE)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vLeafTint * (1.0 - 0.2 * uRain);')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', 'toonOcclusion = vFol.x;')
      .replace('#include <dithering_fragment>', inkShare(`vFol.y > 0.02 && length(vViewPosition) < 2.8 ? 0.0 : ${fade ? 0.2 : 0.55}`));
  };
  color.customProgramCacheKey = () => `foliage${fade}`;

  const depth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  if (fade) depth.defines = { ...depth.defines, FADE_OUT: fade.toFixed(1) };
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = placeVertex(s.vertexShader);
  };
  depth.customProgramCacheKey = () => `foliage-depth${fade}`;

  const out = { color, depth };
  cache.set(key, out);
  return out;
}

/** Packs an RGB multiplier (1 = unchanged, up to 2) into one float. */
export function packTint(r: number, g: number, b: number): number {
  const q = (v: number) => Math.max(0, Math.min(255, Math.round(v * 127.5)));
  return q(r) + q(g) * 256 + q(b) * 65536;
}
