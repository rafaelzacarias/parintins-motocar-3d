/**
 * One shader for the whole fleet. Per-vertex attributes carry the finish (polish, metal, paint slot, glow) and
 * the rig (which wheel / fork / leg a vertex belongs to); per-instance attributes carry colours and motion:
 *   iPalA  packed sRGB: paint, second paint, shirt, helmet
 *   iPalB  packed sRGB: trousers, skin, second shirt; w = mask of the optional parts shown
 * On a face, aCol is the place on the portrait and aMat the tint of the skin, see Kit.face().
 *   iState wheel roll, steering angle, light flags + seed, speed
 */
import * as THREE from 'three';
import { faceGlsl } from '../../gfx/face';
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
varying vec2 vSurf; // metal (-1 on a face, where vTint2 is the place on it), occlusion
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
  vObj = p;
  float seed = seedOf(iState.z);
  vSurf = vec2(aMat.y, aCol.a);
  if (slot == 8) {
    vTint = unpackColor(iPalB.y) * vec3(aMat.xy, aCol.b);
    vTint2 = vec3((vec2(fract(aCol.r * 2.0), aCol.g) - 0.5) * 200.0, floor(aCol.r * 2.0));
    vSurf.x = -1.0;
  }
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
varying vec3 vTint;
varying vec3 vTint2;
varying vec3 vGlow;
varying vec3 vObj;
varying vec2 vSurf;
${faceGlsl}
`;

const FRAG_COLOR = /* glsl */ `
  float bandAt = vObj.y * uBand.x + vObj.z * uBand.y, band = toonStep(bandAt - uBand.z) * toonStep(uBand.w - bandAt);
  float unit = max(length(dFdx(vTint2.xy)), length(dFdy(vTint2.xy)));
  if (vSurf.x < -0.5) {
    // Somebody on their way to somewhere: eyes open, a calm smile.
    float light;
    diffuseColor.rgb = drawFace(vTint2.xy, unit, vTint, FACE_INK, vec4(step(0.5, vTint2.z), 0.0, 0.0, 0.0), vec4(1.0, 0.0, 0.0, 0.0), vec2(0.5, 0.0), light);
  } else diffuseColor.rgb = mix(vTint, vTint2, band);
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
  };
  const attach = (m: Patchable, key: string, edit: (s: THREE.WebGLProgramParametersWithUniforms) => void) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own, { uTime: G.uTime, uNight: G.uNight });
      edit(s);
    };
    m.customProgramCacheKey = () => key;
  };

  const main = new THREE.MeshStandardMaterial();
  main.name = 'traffic';
  attach(main, 'traffic-main', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}\n${COLOR_PARS}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;\nvec3 rigged = position;\nint rigKind = animate(rigged, objectNormal);\ndress(rigKind, rigged);')
      .replace('#include <begin_vertex>', 'vec3 transformed = rigged;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <emissivemap_fragment>', 'toonOcclusion = vSurf.y;\nif (vSurf.x > 0.5) diffuseColor.rgb *= toonMetal(normal);\ntotalEmissiveRadiance += vGlow;');
  });

  const depth = new THREE.MeshDepthMaterial();
  attach(depth, 'traffic-depth', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position;\nvec3 unusedNormal = vec3(0.0, 1.0, 0.0);\nanimate(transformed, unusedNormal);');
  });
  return { main, depth };
}
