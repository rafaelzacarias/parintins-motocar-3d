/**
 * Cargo materials. Two MeshStandardMaterials (solid, translucent) read metal and glow from vertex attributes and draw
 * their patterns (scales, sequins, rosettes, flowers...) procedurally per pixel in flat shapes, so every prop needs one
 * draw call per material. A third material renders the glowing "ghost" of a dropped item.
 */
import * as THREE from 'three';
import { G } from '../../gfx/globals';
import { labelTexture } from './labels';

/** Apparent wind in the prop's own frame (m of displacement at full sway); fed by updateCargo while driving. */
export const gust = { value: new THREE.Vector3() };

const VERT_PARS = /* glsl */ `
attribute vec4 aTint;
attribute vec4 aSurf;
attribute vec4 aDet;
attribute vec4 aAux;
varying vec4 cgLab;
varying vec4 cgTint;
varying vec4 cgSurf;
varying vec4 cgDet;
varying vec4 cgObj;
uniform float cgTime;
uniform float cgWind;
uniform vec3 cgGust;
`;

const VERT_MAIN = /* glsl */ `
if (aAux.x > 0.) {
  float ph = aAux.y * 6.2832, sw = aAux.x * aAux.x;
  float amp = .02 + cgWind * .06 + length(cgGust) * .35;
  transformed += sw * (cgGust + amp * vec3(sin(cgTime * 2.3 + ph), .3 * sin(cgTime * 3.1 + ph * 2.), cos(cgTime * 1.9 + ph * 1.3)));
}
cgLab = vec4(uv, aAux.zw);
cgTint = aTint;
cgSurf = aSurf;
cgDet = aDet;
cgObj = vec4(position, aAux.y);
`;

const FRAG_PARS = /* glsl */ `
varying vec4 cgLab;
varying vec4 cgTint;
varying vec4 cgSurf;
varying vec4 cgDet;
varying vec4 cgObj;
uniform sampler2D cgLabels;
uniform float cgTime;
uniform float cgNight;
uniform float cgRain;

float cgHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 cgHash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 cgHash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float cgN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(cgHash(i), cgHash(i + vec2(1, 0)), f.x), mix(cgHash(i + vec2(0, 1)), cgHash(i + vec2(1, 1)), f.x), f.y);
}
float cgN3(vec3 p) {
  float k = floor(p.z), f = fract(p.z);
  return mix(cgN(p.xy + k * vec2(37.1, 17.3)), cgN(p.xy + (k + 1.) * vec2(37.1, 17.3)), f * f * (3. - 2. * f));
}

/** Overlapping scallops whose tips point towards +y: (radial 0..1, 0 in the shade of the scale above, random). */
vec3 cgScale(vec2 p) {
  float r = floor(p.y), o = mod(r, 2.) * .5;
  vec2 a = vec2(p.x - o, p.y - r);
  float ia = floor(a.x + .5);
  a.x -= ia;
  float ea = length(a * vec2(1., .93)) / .68;
  if (ea < 1.) return vec3(ea, 1., cgHash(vec2(ia, r) + 3.));
  vec2 b = vec2(p.x - .5 + o, p.y - r - 1.);
  float ib = floor(b.x + .5);
  b.x -= ib;
  return vec3(length(b * vec2(1., .93)) / .68, step(1.18, ea), cgHash(vec2(ib, r + 1.) + 3.));
}

/** Colour of pattern cgDet.z. px is the size of a pixel in pattern units: what it cannot resolve melts into one tone. */
vec3 cgPattern(vec3 c, float px) {
  int k = int(cgDet.z + .5);
  vec2 d = cgDet.xy;
  float a = cgDet.w;
  vec3 t = cgTint.rgb * cgTint.rgb;
  if (k == 1) {
    // Enamel chipped down to the primer.
    float e = cgN(d * 21.) * .55 + cgN(d * vec2(75., 130.) + 9.) * .45 - (1.05 - a * .62);
    c = mix(mix(c, c * .5 + .35, smoothstep(-.05, -.04, e)), t, smoothstep(0., .01, e));
  } else if (k == 5) {
    vec3 s = cgScale(d);
    float f = clamp(1.6 - px * 2.4, 0., 1.);
    c = mix(mix(c, t, .35 * a), mix(c, t, step(.8, s.x) * a) * mix(.6, 1., s.y) * (.9 + .2 * step(.5, s.z)), f);
  } else if (k == 6) c = mix(c, t, step(abs(d.x), .07) * a * .85);
  else if (k == 9) {
    vec2 ip = floor(d);
    for (int pass = 0; pass < 2; pass++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 id = ip + vec2(x, y), rn = cgHash2(id + 11.);
      vec2 q = d - id - .2 - .6 * rn;
      float an = atan(q.y, q.x) + rn.x * 6.28, rr = length(q);
      if (pass == 0) c = mix(c, t * (.75 + rn.y * .6), step(rr, (.62 + .1 * rn.y) * pow(abs(cos(an * 1.5)), 3.)) * a);
      else {
        float R = .24 + .16 * rn.y, ch = cgHash(id + 5.);
        vec3 pc = ch < .4 ? vec3(.78, .05, .09) : ch < .7 ? vec3(.9, .28, .36) : ch < .88 ? vec3(.93, .5, .06) : vec3(.9, .83, .7);
        c = mix(c, pc, step(rr, R * (.72 + .28 * cos(an * 5.))) * a);
        c = mix(c, vec3(.95, .6, .06), step(rr, R * .27) * a);
      }
    }
  } else if (k == 10) {
    vec3 p = cgObj.xyz * d.x, ip = floor(p), bid = vec3(0.);
    float best = 9.;
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 g = vec3(x, y, z), o = cgHash3(ip + g + 41.);
      vec3 r = g + .12 + o * .76 - fract(p);
      float m = dot(r, r);
      if (m < best) { best = m; bid = o; }
    }
    float r = sqrt(best) + (cgN3(p * 3.6) - .5) * .16, R = .3 + .1 * bid.x;
    c = mix(c, c * vec3(.86, .6, .36), step(r, R) * .75 * a);
    c = mix(c, t, max(step(abs(r - R), .09) * step(.37, cgN3(p * 2.3 + 9.)), step(r, .07) * step(.45, bid.y)) * a);
  } else if (k == 11) {
    vec2 p = d * 125.;
    p.x += .5 * mod(floor(p.y), 2.);
    vec2 rn = cgHash2(floor(p));
    float beat = step(.8, fract(rn.x * 7. + cgTime * .5 + dot(cameraPosition.xz, vec2(.4, .3))));
    c *= mix(1., (.6 + .5 * step(.4, rn.y) + 1.1 * beat) * step(length(fract(p) - .5), .47), clamp(1.7 - px * 150., 0., 1.) * a);
  } else if (k == 12) c = mix(c, t, step(abs(sin((d.x * 3. + d.y) * 3.14159)), .3) * a);
  else if (k == 13) {
    // Ticking: one broad band and two pinstripes per cell.
    float s = fract(d.x);
    c = mix(c, t, clamp(step(s, .4) + step(abs(s - .545), .03) + step(abs(s - .855), .03), 0., 1.) * a);
  } else if (k == 14) {
    // Anaconda: gold-rimmed black ocelli along the spine (d.x = 0), wide belly plates opposite.
    float back = abs(fract(d.x / 24. + .5) - .5) * 24.;
    vec3 s = cgScale(d);
    float e = length(vec2(back / 3.7, (mod(d.y, 7.) - 3.5) / 2.35)) + (s.z - .5) * .12;
    vec3 skin = mix(c, vec3(.02, .3, .27), step(5., back) * .6);
    skin = e < .38 ? vec3(0., .32, .3) : e < .98 ? vec3(.008, .02, .02) : e < 1.27 ? vec3(1., .62, .05) : skin;
    if (length(vec2(back - 5.4, mod(d.y + 3.5, 7.) - 3.5)) < .78) skin = vec3(.9, .16, .02);
    skin *= mix(1., .55, step(.85, s.x)) * mix(.7, 1., s.y);
    c = back > 7.8 ? t * mix(.6, 1., step(.14, fract(d.y * .5))) : skin;
  } else if (k > 0) c = mix(c, t, .28 * a);
  return c;
}
`;

const FRAG_COLOR = /* glsl */ `
float cgPx = max(length(dFdx(cgDet.xy)), length(dFdy(cgDet.xy)));
vec4 cgInk = texture2D(cgLabels, cgLab.xy);
#ifdef OPAQUE
if (vColor.a < .5 && cgInk.a < .5) discard;
#endif
vec3 cgBase = cgPattern(vColor.rgb, cgPx);
float cgMetal = cgSurf.y;
if (cgInk.a > .004) {
  cgBase = mix(cgBase, pow(cgInk.rgb / cgInk.a, vec3(2.2)), cgInk.a);
  cgMetal = mix(cgMetal, cgLab.w * .8, cgInk.a);
}
diffuseColor = vec4(cgBase * (1. - .2 * cgRain), vColor.a);
`;

const FRAG_GLOW = /* glsl */ `
{
  if (cgMetal > .5) diffuseColor.rgb *= toonMetal(normal);
  float beat = 1. - cgLab.z * (.5 + .5 * sin(cgTime * (1.6 + 5. * cgLab.z) + cgObj.w * 6.2832));
  totalEmissiveRadiance = cgBase * cgSurf.z * mix(.7, 3.6, cgNight) * beat;
}
`;

const FRAG_CLEAR = /* glsl */ `
float cgFr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.4);
gl_FragColor = vec4(outgoingLight, clamp(diffuseColor.a + cgFr * .5 * (1. - diffuseColor.a), 0., 1.));
`;

function make(clear: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.name = clear ? 'cargoClear' : 'cargo';
  if (clear) Object.assign(m, { transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cgLabels: { value: labelTexture() }, cgTime: G.uTime, cgNight: G.uNight, cgRain: G.uRain, cgWind: G.uWind, cgGust: gust });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <emissivemap_fragment>', FRAG_GLOW);
    if (clear) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', FRAG_CLEAR);
  };
  m.customProgramCacheKey = () => m.name;
  return m;
}

let solid: THREE.MeshStandardMaterial | null = null;
let clear: THREE.MeshStandardMaterial | null = null;
export const cargoMat = () => (solid ??= make(false));
export const clearMat = () => (clear ??= make(true));

const GHOST_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
void main() {
  vec4 v = modelViewMatrix * vec4(position, 1.);
  vN = normalMatrix * normal;
  vV = -v.xyz;
  vW = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * v;
}`;
const GHOST_FRAG = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
uniform float cgTime;
uniform float cgNight;
void main() {
  float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.5);
  float scan = smoothstep(.55, 1., sin(vW.y * 46. - cgTime * 5.));
  float beat = .86 + .14 * sin(cgTime * 4.2);
  // Deep orange in, gold out: filmic tone mapping washes anything paler to cream.
  vec3 c = mix(vec3(1., .1, .0), vec3(1., .46, .01), clamp(rim + scan * .4, 0., 1.));
  gl_FragColor = vec4(c * mix(1.5, 1.125, cgNight), clamp((.76 + .22 * rim + .12 * scan) * beat, 0., 1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let ghost: [THREE.Material, THREE.Material] | null = null;
/** [depth pre-pass, glow]: the pre-pass hides inner surfaces so only the outer silhouette glows. */
export function ghostMats(): [THREE.Material, THREE.Material] {
  if (!ghost) {
    // Both passes run the same program: identical depths, so the glow never fights with the pre-pass.
    const pass = (glow: boolean) => new THREE.ShaderMaterial({ name: 'cargoGhost', vertexShader: GHOST_VERT, fragmentShader: GHOST_FRAG, uniforms: { cgTime: G.uTime, cgNight: G.uNight }, transparent: true, depthWrite: !glow, colorWrite: glow });
    ghost = [pass(false), pass(true)];
  }
  return ghost;
}
