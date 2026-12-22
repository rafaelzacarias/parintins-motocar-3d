/** Translucent, lit overlays that age the streets: stains, gutter dust, oil lines, tyre tracks and clay ruts. */
import * as THREE from 'three';
import { G } from '../../gfx/globals';

const NOISE = /* glsl */ `
float gHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
}`;

function overlay(name: string, vary: string, assign: string, fragment: { head: string; color: string; normal?: string; rough?: string }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, metalness: 0 });
  m.name = name;
  m.onBeforeCompile = (s) => {
    s.uniforms.uRain = G.uRain;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vary}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${assign}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uRain;\n${vary}\n${NOISE}\n${fragment.head}`)
      .replace('#include <color_fragment>', fragment.color)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${fragment.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fragment.normal ?? ''}`);
  };
  m.customProgramCacheKey = () => name;
  return m;
}

/** Vertex alpha broken up by world-space noise, so a gradient never looks like a gradient. */
export const grimeMaterial = () => overlay('grime', 'varying vec2 vGrime;', 'vGrime = position.xz;', {
  head: '',
  color: /* glsl */ `
float gN = gNoise(vGrime * 1.3) * 0.5 + gNoise(vGrime * 4.7 + 9.0) * 0.32 + gNoise(vGrime * 17.0) * 0.18;
float gA = vColor.a;
diffuseColor = vec4(vColor.rgb * (0.8 + 0.4 * gN), clamp(gA * (0.35 + 1.3 * smoothstep(0.57 - gA * 0.9, 0.97 - gA * 0.9, gN)), 0.0, 0.92));`,
});

/** Cross-section of a street in one quad: x = signed distance from the centre line, y = fade (+2 on clay), alpha = half width. */
export const wearMaterial = () => overlay('wear', 'varying vec4 vWear;\nvarying float vHalf;', 'vWear = vec4(uv, position.xz);\nvHalf = color.a * 16.0;', {
  head: /* glsl */ `
vec3 wearRelief(vec3 n, float h) {
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  vec3 a = cross(dy, n), b = cross(n, dx);
  float det = dot(dx, a);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b));
}`,
  color: /* glsl */ `
float wO = abs(vWear.x), wEdge = vHalf - wO;
float wClay = step(1.5, vWear.y);
float wFade = clamp(vWear.y - 2.0 * wClay, 0.0, 1.0);
float n1 = gNoise(vWear.zw * 0.31), n2 = gNoise(vWear.zw * 1.9 + 7.0), n3 = gNoise(vWear.zw * 8.3);
float wH = 0.0, wPool = 0.0;
if (wClay < 0.5) {
  // Dust banked against the curb, an oil line down each lane, tyre-polished tracks either side of it.
  float dust = smoothstep(1.9 + n1 * 1.1, -0.1, wEdge + (n2 - 0.5) * 1.1 + (n3 - 0.5) * 0.35);
  dust *= dust;
  float lane = abs(wO - vHalf * 0.5);
  float oil = smoothstep(0.62, 0.0, lane + (n2 - 0.5) * 0.4) * (0.25 + 0.75 * n1);
  float tyre = smoothstep(0.36, 0.08, abs(lane - 0.74)) * (0.4 + 0.6 * n2);
  float dark = max(oil * 0.5, tyre * 0.24);
  diffuseColor.rgb = mix(vec3(0.022, 0.02, 0.019), vColor.rgb * (0.8 + 0.45 * n3), clamp(dust * 2.6, 0.0, 1.0));
  diffuseColor.a = max(dust * 0.86, dark) * wFade * (1.0 - 0.6 * uRain);
  // Rain gathers along the gutters and in the tracks.
  wPool = uRain * smoothstep(0.62, 0.74, n1 * 0.55 + n2 * 0.2 + 0.4 * smoothstep(1.6, 0.0, wEdge) + 0.12 * tyre);
} else {
  // Two meandering ruts with pushed-up lips, a pale crown and moss creeping in from the edges.
  float bend = (gNoise(vec2(dot(vWear.zw, vec2(0.11)), sign(vWear.x) * 3.0)) - 0.5) * 0.9;
  float rut = abs(wO - vHalf * 0.42 + bend * 0.6);
  float core = smoothstep(0.52, 0.12, rut + (n3 - 0.5) * 0.12);
  float lip = smoothstep(0.42, 0.62, rut) * smoothstep(0.98, 0.66, rut);
  float moss = smoothstep(1.15, 0.1, wEdge + (n2 - 0.5) * 1.3);
  float crown = smoothstep(1.0, 0.1, wO + (n2 - 0.5) * 0.6);
  wH = (lip * 0.035 - core * 0.055 + n3 * 0.02 + n2 * 0.02) * wFade;
  vec3 c = mix(vColor.rgb * 1.32, vColor.rgb * vec3(0.32, 0.27, 0.24), core * (0.55 + 0.45 * n1));
  c = mix(c, vec3(0.075, 0.085, 0.022) * (0.7 + 0.7 * n3), moss * 0.85);
  diffuseColor.rgb = c;
  diffuseColor.a = clamp(max(max(core * 0.78, lip * 0.5), max(crown * 0.34, moss * 0.8)), 0.0, 0.9) * wFade;
  // Last night's rain still stands in the deepest ruts.
  float deep = gNoise(vWear.zw * 0.23 + 31.0);
  wPool = smoothstep(0.66, 0.72, deep + 0.05 * n3 + uRain * 0.3) * smoothstep(0.5, 0.36, rut + (n2 - 0.5) * 0.3) * step(0.5, wFade);
  wH *= 1.0 - wPool;
}
diffuseColor = mix(diffuseColor, vec4(wClay > 0.5 ? vec3(0.085, 0.052, 0.03) : vec3(0.02), max(diffuseColor.a, 0.88)), wPool);`,
  rough: 'roughnessFactor = mix(roughnessFactor, 0.045, wPool);',
  normal: 'normal = wearRelief(normal, wH);',
});
