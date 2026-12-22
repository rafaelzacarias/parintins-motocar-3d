/**
 * One shader for the whole fleet. Per-vertex attributes carry the finish (roughness, metalness, paint slot, glow) and
 * the rig (which wheel / fork / leg a vertex belongs to); per-instance attributes carry colours and motion:
 *   iPalA  packed sRGB: paint, second paint, shirt, helmet
 *   iPalB  packed sRGB: trousers, skin, second shirt; w = mask of the optional parts shown
 *   iState wheel roll, steering angle, light flags + seed, speed
 */
import * as THREE from 'three';
import { G } from '../../gfx/globals';

export interface RigParams {
  /** Steering axis tilt of bikes, radians. */
  rake?: number;
  /** Pedalling: hip y, hip z, thigh and shin length. */
  leg?: [number, number, number, number];
  /** Crank y, z, radius and turns per wheel turn. */
  crank?: [number, number, number, number];
  /** Two-tone paint: second colour where lo < y * a + z * b < hi. */
  band?: [a: number, b: number, lo: number, hi: number];
  /** Height at which road dust fades out. */
  dust?: number;
}

/** Bits of the integer part of iState.z. */
export const LAMP = { on: 1, brake: 2, left: 4, right: 8 } as const;

const PARS = /* glsl */ `
attribute vec4 aCol;
attribute vec4 aMat;
attribute vec4 aRig;
attribute vec4 iPalA;
attribute vec4 iPalB;
attribute vec4 iState;
uniform float uTime;
uniform vec2 uRake;
uniform vec4 uLeg;
uniform vec4 uCrank;

void rollX(inout vec3 p, inout vec3 n, vec3 c, float a) {
  float s = sin(a), k = cos(a);
  p -= c;
  p.yz = vec2(p.y * k - p.z * s, p.y * s + p.z * k);
  p += c;
  n.yz = vec2(n.y * k - n.z * s, n.y * s + n.z * k);
}
vec3 about(vec3 v, vec3 ax, float a) {
  float c = cos(a);
  return v * c + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1.0 - c);
}
bool rides(int part) {
  return part == 0 || ((int(iPalB.w + 0.5) >> (part - 1)) & 1) == 1;
}
/** Moves a vertex with the part it belongs to. Hidden parts collapse to a point and never reach the rasteriser. */
int animate(inout vec3 p, inout vec3 n) {
  int code = int(aRig.x + 0.5);
  int part = code / 32;
  int kind = code - part * 32;
  if (!rides(part)) { p = vec3(0.0); return kind; }
  if (kind == 0) return kind;
  vec3 c = aRig.yzw;
  float roll = iState.x, steer = iState.y, speed = iState.w;
  if (kind == 1 || kind == 2 || kind == 4) rollX(p, n, c, roll);
  if (kind == 2 || kind == 3 || kind == 4) {
    vec3 ax = kind == 4 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, uRake.y, -uRake.x);
    p = c + about(p - c, ax, steer);
    n = about(n, ax, steer);
  } else if (kind == 5) {
    float a = uTime * 2.5 + roll * 0.8;
    p = c + about(p - c, vec3(0.0, 0.0, 1.0), a);
    n = about(n, vec3(0.0, 0.0, 1.0), a);
  } else if (kind == 6) {
    float h = max(0.0, p.y - c.y);
    float sway = sin(uTime * 2.1 + fract(iState.z) * 6.28 + p.x * 3.0);
    rollX(p, n, c, -clamp(speed * 0.08, 0.0, 0.95) + sway * 0.05);
    p.x += sway * h * 0.09;
  } else if (kind >= 7 && kind <= 12) {
    // Two-bone leg driven by the pedal.
    float a = roll * uCrank.w + ((kind & 1) == 1 ? 0.0 : 3.14159265);
    vec2 ankle = uCrank.xy + uCrank.z * vec2(cos(a), sin(a)) + vec2(0.085, -0.05);
    vec2 d = ankle - uLeg.xy;
    float len = min(length(d), uLeg.z + uLeg.w - 0.004);
    float th = atan(d.y, -d.x) + acos(clamp((uLeg.z * uLeg.z + len * len - uLeg.w * uLeg.w) / (2.0 * uLeg.z * len), -1.0, 1.0));
    vec2 knee = uLeg.xy + uLeg.z * vec2(-cos(th), sin(th));
    vec2 k = ankle - knee;
    if (kind <= 8) { rollX(p, n, vec3(0.0), -th); p.yz += uLeg.xy; }
    else if (kind <= 10) { rollX(p, n, vec3(0.0), -atan(k.y, -k.x)); p.yz += knee; }
    else p.yz += ankle;
  } else if (kind == 13) rollX(p, n, c, roll * uCrank.w);
  else if (kind == 14) rollX(p, n, c, sin(uTime * 13.0 + fract(iState.z) * 6.28) * 0.38 - 0.1);
  return kind;
}
`;

const COLOR_PARS = /* glsl */ `
uniform float uNight;
varying vec3 vTint;
varying vec3 vTint2;
varying vec3 vGlow;
varying vec3 vObj;
varying vec4 vSurf;
vec3 unpackColor(float f) {
  vec3 c = vec3(floor(f / 65536.0), floor(mod(f, 65536.0) / 256.0), mod(f, 256.0)) / 255.0;
  return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878);
}
float seedOf(float lamps) { return fract(lamps); }
void dress(int kind, vec3 p) {
  int slot = int(aMat.z * 255.0 + 0.5);
  vec3 dye = vec3(1.0);
  if (slot == 1) dye = unpackColor(iPalA.x);
  else if (slot == 2) dye = unpackColor(iPalA.y);
  else if (slot == 3) dye = unpackColor(iPalA.z);
  else if (slot == 4) dye = unpackColor(iPalA.w);
  else if (slot == 5) dye = unpackColor(iPalB.x);
  else if (slot == 6) dye = unpackColor(iPalB.y);
  else if (slot == 7) dye = unpackColor(iPalB.z);
  vTint = aCol.rgb * dye;
  vTint2 = slot == 1 ? aCol.rgb * unpackColor(iPalA.y) : vTint;
  bool wheel = kind == 1 || kind == 2 || kind == 4;
  vObj = wheel ? vec3(p.x * 2.0, 0.34, seedOf(iState.z) * 9.0) : p;
  float seed = seedOf(iState.z);
  vSurf = vec4(aMat.xy, aCol.a, seed * seed);
  int glow = int(aMat.w * 255.0 + 0.5);
  int flags = int(floor(iState.z));
  float on = float(flags & 1), brake = float((flags >> 1) & 1);
  float blink = step(0.5, fract(uTime * 1.5 + seed)) * 4.5;
  vGlow = vec3(0.0);
  if (glow == 1) vGlow = vec3(1.0, 0.93, 0.8) * on * mix(0.6, 7.0, uNight);
  else if (glow == 2) vGlow = vec3(1.0, 0.045, 0.03) * (on * mix(0.08, 1.7, uNight) + brake * mix(1.4, 4.0, uNight));
  else if (glow == 3) vGlow = vec3(1.0, 0.42, 0.04) * blink * float((flags >> 2) & 1);
  else if (glow == 4) vGlow = vec3(1.0, 0.42, 0.04) * blink * float((flags >> 3) & 1);
  else if (glow == 5) vGlow = vec3(1.0, 0.78, 0.46) * on * uNight * 0.55;
}
`;

const FRAG_PARS = /* glsl */ `
uniform vec4 uBand;
uniform float uDust;
uniform float uRain;
varying vec3 vTint;
varying vec3 vTint2;
varying vec3 vGlow;
varying vec3 vObj;
varying vec4 vSurf;
float cellHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float grimeNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(cellHash(i), cellHash(i + vec3(1, 0, 0)), f.x), mix(cellHash(i + vec3(0, 1, 0)), cellHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cellHash(i + vec3(0, 0, 1)), cellHash(i + vec3(1, 0, 1)), f.x), mix(cellHash(i + vec3(0, 1, 1)), cellHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

const FRAG_COLOR = /* glsl */ `
  float bandAt = vObj.y * uBand.x + vObj.z * uBand.y;
  float bandW = fwidth(bandAt) + 1e-4;
  float band = smoothstep(uBand.z - bandW, uBand.z + bandW, bandAt) * (1.0 - smoothstep(uBand.w - bandW, uBand.w + bandW, bandAt));
  float grime = grimeNoise(vObj * 7.0 + vSurf.w * 40.0);
  float dust = clamp((0.08 + 0.85 * vSurf.w) * (1.0 - smoothstep(uDust * 0.15, uDust, vObj.y)) * (0.35 + 1.1 * grime), 0.0, 0.72);
  diffuseColor.rgb = mix(mix(vTint, vTint2, band), vec3(0.35, 0.165, 0.08), dust);
`;

type Patchable = THREE.Material & { onBeforeCompile: THREE.Material['onBeforeCompile'] };

/** Lit material plus the matching shadow-pass material for one kind of vehicle. */
export function vehicleMaterials(p: RigParams = {}): { main: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const rake = p.rake ?? 0;
  const own = {
    uRake: { value: new THREE.Vector2(Math.sin(rake), Math.cos(rake)) },
    uLeg: { value: new THREE.Vector4(...(p.leg ?? [1, 0, 0.4, 0.4])) },
    uCrank: { value: new THREE.Vector4(...(p.crank ?? [0, 0, 0, 0])) },
    uBand: { value: new THREE.Vector4(...(p.band ?? [0, 0, 1, 2])) },
    uDust: { value: p.dust ?? 0.9 },
  };
  const attach = (m: Patchable, key: string, edit: (s: THREE.WebGLProgramParametersWithUniforms) => void) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own, { uTime: G.uTime, uNight: G.uNight, uRain: G.uRain });
      edit(s);
    };
    m.customProgramCacheKey = () => key;
  };

  const main = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  main.name = 'traffic';
  attach(main, 'traffic-main', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}\n${COLOR_PARS}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;\nvec3 rigged = position;\nint rigKind = animate(rigged, objectNormal);\ndress(rigKind, rigged);')
      .replace('#include <begin_vertex>', 'vec3 transformed = rigged;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp((vSurf.x + dust * 0.65 + (grime - 0.5) * 0.09) * (1.0 - 0.45 * uRain), 0.035, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y * (1.0 - 0.85 * dust);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;')
      .replace('#include <aomap_fragment>', /* glsl */ `
        float occ = vSurf.z;
        reflectedLight.indirectDiffuse *= occ;
        reflectedLight.indirectSpecular *= clamp(occ * occ * 1.15, 0.0, 1.0);
        reflectedLight.directDiffuse *= mix(0.62, 1.0, occ);
        reflectedLight.directSpecular *= mix(0.3, 1.0, occ);`);
  });

  const depth = new THREE.MeshDepthMaterial();
  attach(depth, 'traffic-depth', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position;\nvec3 unusedNormal = vec3(0.0, 1.0, 0.0);\nanimate(transformed, unusedNormal);');
  });
  return { main, depth };
}
