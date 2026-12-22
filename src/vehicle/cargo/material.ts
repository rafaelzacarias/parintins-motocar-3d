/**
 * Cargo materials. Two MeshStandardMaterials (solid, translucent) read roughness / metalness / glow / sheen from vertex
 * attributes and draw their fine detail (wood grain, scales, sequins, rosettes...) procedurally per pixel, so every prop
 * needs one draw call per material. A third material renders the glowing "ghost" of a dropped item.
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
float cgF(vec2 p) { return cgN(p) * .5 + cgN(p * 2.03 + 7.1) * .3 + cgN(p * 4.1 + 3.7) * .2; }
float cgN3(vec3 p) {
  float k = floor(p.z), f = fract(p.z);
  return mix(cgN(p.xy + k * vec2(37.1, 17.3)), cgN(p.xy + (k + 1.) * vec2(37.1, 17.3)), f * f * (3. - 2. * f));
}

/** Overlapping scallops whose tips point towards +y: (radial 0..1, height, shade under the scale above, random). */
vec4 cgScale(vec2 p) {
  float r = floor(p.y), o = mod(r, 2.) * .5;
  vec2 a = vec2(p.x - o, p.y - r);
  float ia = floor(a.x + .5);
  a.x -= ia;
  float ea = length(a * vec2(1., .93)) / .68;
  if (ea < 1.) return vec4(ea, a.y * .55 + .45 - ea * ea * .3, 1., cgHash(vec2(ia, r) + 3.));
  vec2 b = vec2(p.x - .5 + o, p.y - r - 1.);
  float ib = floor(b.x + .5);
  b.x -= ib;
  float eb = length(b * vec2(1., .93)) / .68;
  return vec4(eb, b.y * .55 + .45 - eb * eb * .3, mix(.42, 1., smoothstep(1., 1.4, ea)), cgHash(vec2(ib, r + 1.) + 3.));
}

/** Applies pattern cgDet.z to colour, roughness, metalness, height (m) and a normal tilt. */
void cgPattern(float px, float po, inout vec3 c, inout float ro, inout float me, inout float h, inout vec2 tilt) {
  int k = int(cgDet.z + .5);
  if (k == 0) return;
  vec2 d = cgDet.xy;
  float a = cgDet.w, cell = cgTint.w * cgTint.w * .2;
  vec3 t = cgTint.rgb * cgTint.rgb;
  if (k == 1) {
    float s = cgF(d * 21.) * .4 + cgF(d * vec2(75., 130.) + 9.) * .4 + cgN(d * vec2(14., 230.)) * .2;
    float e = s - (.96 - a * .62), m = smoothstep(.0, .025, e);
    c *= .92 + .16 * cgF(d * 3.1);
    c = mix(c, mix(c, vec3(.75), .35), smoothstep(-.03, .0, e) * (1. - m));
    c = mix(c, t * (.6 + .8 * cgN(d * 60.)), m);
    ro = mix(ro + (cgF(d * 6.) - .5) * .22, .62, m);
    me = mix(me, .45, m);
    h = -m * .0006;
  } else if (k == 2) {
    float w = cgN(d * vec2(1.7, 7.)) * 2.4;
    float g = cgN(vec2(d.x * 2.4, d.y * 42. + w * 2.));
    float f = mix(.5, cgN(vec2(d.x * 11., d.y * 260.)), clamp(1.5 - px * 260., 0., 1.));
    c = mix(c, t, clamp(smoothstep(.42, .9, g) * .7 + (f - .4) * .4, 0., 1.) * a);
    ro += (f - .5) * .2;
    h = (g * .5 + f) * .0008;
  } else if (k == 3) {
    float f = clamp(1.6 - px * 1500. * .4, 0., 1.);
    float w = sin(d.x * 1500.) * sin(d.y * 1500.);
    float n = cgF(d * 7.);
    c = mix(c, t, (n - .35) * a) * (1. + .08 * w * f);
    h = w * f * .00025 + n * .002;
  } else if (k == 4) {
    float f = clamp(1.4 - po * 130., 0., 1.);
    float n = cgN3(cgObj.xyz * vec3(120., 60., 120.)), l = cgN3(cgObj.xyz * 19.);
    c *= 1. + ((n - .5) * .3 * f + (l - .5) * .28) * a;
    h = (n * f * .0012 + l * .003) * a;
  } else if (k == 5) {
    vec4 s = cgScale(d);
    c = mix(c, t, smoothstep(.62, .96, s.x) * a) * s.z * (.86 + .28 * s.w);
    ro = clamp(ro + (s.w - .5) * .16, .05, 1.);
    h = s.y * cell * .34;
  } else if (k == 6) {
    float f = clamp(1.6 - px * 150., 0., 1.), x = abs(d.x);
    float b = sin(d.y * 330. - x * 11.);
    c *= 1. - a * (.16 - .16 * b * f);
    c = mix(c, t, (1. - smoothstep(.03, .1, x)) * a * .85);
    h = b * f * .0004 + (1. - smoothstep(0., .14, x)) * .002;
  } else if (k == 7) {
    float f = mix(.5, cgN(vec2(d.x * 16., d.y * 520.)), clamp(1.6 - px * 420., 0., 1.));
    c = mix(c, t, clamp((f - .28) * 1.1 + (cgF(d * 9.) - .5) * .7, 0., 1.) * a);
    h = f * .0009;
  } else if (k == 8) {
    float f = mix(.5, cgN(d * 420.), clamp(1.6 - px * 380., 0., 1.)) * .55 + cgN(d * 60.) * .45;
    c = mix(c, t, clamp(f - .25 + (cgF(d * 6.) - .5) * .5, 0., 1.) * a);
    h = f * .0006;
  } else if (k == 9) {
    vec2 ip = floor(d);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 id = ip + vec2(x, y), rn = cgHash2(id + 11.);
      vec2 q = d - id - .2 - .6 * rn;
      float an = atan(q.y, q.x) + rn.x * 6.28, rr = length(q);
      float lf = (.62 + .1 * rn.y) * pow(abs(cos(an * 1.5)), 3.);
      c = mix(c, t * (.75 + rn.y * .6), step(rr, lf) * a);
    }
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 id = ip + vec2(x, y), rn = cgHash2(id + 11.);
      vec2 q = d - id - .2 - .6 * rn;
      float an = atan(q.y, q.x) + rn.x * 6.28, rr = length(q);
      float R = .24 + .16 * rn.y, pe = R * (.72 + .28 * cos(an * 5.));
      float ch = cgHash(id + 5.);
      vec3 pc = ch < .4 ? vec3(.78, .05, .09) : ch < .7 ? vec3(.9, .28, .36) : ch < .88 ? vec3(.93, .5, .06) : vec3(.9, .83, .7);
      c = mix(c, pc * (.55 + .6 * smoothstep(0., pe, rr)), step(rr, pe) * a);
      c = mix(c, vec3(.95, .6, .06), step(rr, R * .27) * a);
    }
    h = cgF(d * 9.) * .002;
  } else if (k == 10) {
    vec3 p = cgObj.xyz * d.x, ip = floor(p);
    float best = 9.;
    vec3 bid = vec3(0.);
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 g = vec3(x, y, z), o = cgHash3(ip + g + 41.);
      vec3 r = g + .12 + o * .76 - fract(p);
      float m = dot(r, r);
      if (m < best) { best = m; bid = o; }
    }
    float r = sqrt(best) + (cgN3(p * 3.6) - .5) * .16;
    float R = .3 + .1 * bid.x;
    float gap = smoothstep(.3, .44, cgN3(p * 2.3 + 9.));
    float ring = (1. - smoothstep(.07, .11, abs(r - R))) * gap;
    float dotk = (1. - smoothstep(.05, .09, r)) * step(.45, bid.y);
    c = mix(c, c * vec3(.86, .6, .36), (1. - smoothstep(R - .1, R, r)) * .75 * a);
    c = mix(c, t, clamp(ring + dotk, 0., 1.) * a);
    h = cgN3(cgObj.xyz * vec3(150., 90., 150.)) * .0012 * clamp(1.4 - po * 130., 0., 1.);
  } else if (k == 11) {
    vec2 p = d * 125.;
    p.x += .5 * mod(floor(p.y), 2.);
    vec2 rn = cgHash2(floor(p)), q = fract(p) - .5;
    float f = clamp(1.7 - px * 150., 0., 1.);
    tilt = (rn - .5) * .95 * f * a;
    c *= mix(1., (.5 + .8 * rn.x) * mix(.45, 1., smoothstep(.52, .36, length(q))), f * a);
  } else if (k == 12) {
    float s = abs(sin((d.x * 3. + d.y) * 3.14159));
    c = mix(t, c, smoothstep(.0, .75, s) * a + 1. - a) * (.86 + .28 * cgN(d * vec2(24., 5.)));
    h = s * cell;
  } else if (k == 14) {
    // Anaconda: small scales, gold-rimmed black ocelli along the spine (d.x = 0), wide belly plates opposite.
    float back = abs(fract(d.x / 24. + .5) - .5) * 24.;
    float belly = smoothstep(7.4, 8.2, back);
    vec4 s = cgScale(d);
    vec2 q = vec2(back / 3.7, (mod(d.y, 7.) - 3.5) / 2.35);
    float e = length(q) + (s.w - .5) * .12;
    vec3 skin = mix(c, vec3(.02, .3, .27), smoothstep(3.5, 6.5, back) * .6);
    skin = mix(skin, vec3(1., .62, .05), smoothstep(1.32, 1.22, e));
    skin = mix(skin, vec3(.008, .02, .02), smoothstep(1.02, .94, e));
    skin = mix(skin, vec3(.0, .32, .3), smoothstep(.42, .34, e));
    float dots = length(vec2((back - 5.4) / .8, (mod(d.y + 3.5, 7.) - 3.5) / .8));
    skin = mix(skin, vec3(.9, .16, .02), smoothstep(1.05, .9, dots));
    skin = mix(skin, skin * .35, smoothstep(.72, .98, s.x)) * s.z * (.85 + .3 * s.w);
    float pl = fract(d.y * .5);
    vec3 plate = t * (.62 + .45 * smoothstep(0., .3, pl)) * smoothstep(1., .9, pl);
    c = mix(skin, plate, belly);
    ro = mix(ro + (s.w - .5) * .12, .4, belly);
    h = mix(s.y * cell * .34, pl * cell * .5, belly);
  } else if (k == 13) {
    // Ticking: one broad band and two pinstripes per cell.
    float s = fract(d.x), w = max(px, .002);
    float m = smoothstep(0., w, s) * smoothstep(.4 + w, .4, s);
    m += smoothstep(.52, .52 + w, s) * smoothstep(.57 + w, .57, s) + smoothstep(.83, .83 + w, s) * smoothstep(.88 + w, .88, s);
    c = mix(c, t, clamp(m, 0., 1.) * a) * (.94 + .1 * cgF(d * 1.7));
    h = cgF(d * 1.3) * .002;
  }
}
`;

const FRAG_COLOR = /* glsl */ `
float cgPx = max(length(dFdx(cgDet.xy)), length(dFdy(cgDet.xy)));
float cgPo = max(length(dFdx(cgObj.xyz)), length(dFdy(cgObj.xyz)));
vec4 cgInk = texture2D(cgLabels, cgLab.xy);
#ifdef OPAQUE
if (vColor.a < .5 && cgInk.a < .5) discard;
#endif
vec3 cgBase = vColor.rgb;
float cgRo = cgSurf.x, cgMe = cgSurf.y, cgH = 0.;
vec2 cgTilt = vec2(0.);
cgPattern(cgPx, cgPo, cgBase, cgRo, cgMe, cgH, cgTilt);
if (cgInk.a > .004) {
  cgBase = mix(cgBase, pow(cgInk.rgb / cgInk.a, vec3(2.2)), cgInk.a);
  cgMe = mix(cgMe, cgLab.w * .8, cgInk.a);
  cgRo = mix(cgRo, mix(cgRo, .32, cgLab.w), cgInk.a);
  cgH += cgInk.a * cgLab.w * .0022;
}
float cgWet = cgRain * (1. - cgMe);
cgBase *= 1. - .26 * cgWet * smoothstep(.4, .9, cgRo);
cgRo = mix(cgRo, min(cgRo, .28), cgWet * .75);
diffuseColor = vec4(cgBase, vColor.a);
`;

const FRAG_NORMAL = /* glsl */ `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec2 dh = clamp(vec2(dFdx(cgH), dFdy(cgH)), -.7 * vec2(length(sx), length(sy)), .7 * vec2(length(sx), length(sy)));
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2) + vec3(0., 0., 1e-9));
  normal = normalize(normal + vec3(cgTilt, 0.));
}
`;

const FRAG_GLOW = /* glsl */ `
{
  float beat = 1. - cgLab.z * (.5 + .5 * sin(cgTime * (1.6 + 5. * cgLab.z) + cgObj.w * 6.2832));
  totalEmissiveRadiance = cgBase * cgSurf.z * mix(.7, 3.6, cgNight) * beat;
}
`;

const FRAG_SHEEN = /* glsl */ `
if (cgSurf.w > 0.) {
  float rim = pow(1. - saturate(dot(normal, geometryViewDir)), 2.6);
  vec3 lit = irradiance + iblIrradiance;
  #if NUM_DIR_LIGHTS > 0
  lit += directLight.color * saturate(dot(normal, directLight.direction) * .6 + .4);
  #endif
  reflectedLight.indirectDiffuse += cgTint.rgb * cgTint.rgb * lit * RECIPROCAL_PI * rim * cgSurf.w * 1.6;
}
`;

const FRAG_CLEAR = /* glsl */ `
float cgFr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.4);
gl_FragColor = vec4(outgoingLight, clamp(diffuseColor.a + cgFr * .5 * (1. - diffuseColor.a) + dot(totalSpecular, vec3(.45)), 0., 1.));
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
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(cgRo, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(cgMe, 0., 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
      .replace('#include <emissivemap_fragment>', FRAG_GLOW)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_SHEEN}`);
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
