/**
 * Runtime half of the material system: patches MeshStandard/PhysicalMaterial to read the packed A/B textures and
 * layers the world effects on top (anti-tiling, macro variation, grime, rain, windows, cloth, skin...).
 *
 * World effects use the MODEL-SPACE position on purpose: static batches are authored in world coordinates with an
 * identity matrix, so patterns stick to the city, while nothing "swims" over vehicles and props that move.
 */
import * as THREE from 'three';
import { terrainHeight } from '../../world/terrain';
import { G } from '../globals';

export type Feature =
  /** Packed A/B textures. */
  | 'TEX'
  /** B.a is metalness (otherwise occlusion). */
  | 'METAL'
  /** A.a masks the vertex tint. */
  | 'MASK'
  /** A.a is coverage; use with alphaTest. */
  | 'COVER'
  /** Blends two offset copies chosen by large noise. For patterns without a grid. */
  | 'UNTILE'
  /** Shuffles grid cells (slabs, courses, tiles) per cell. */
  | 'CELLS'
  /** Boards: pieces narrower than one board, and round posts, get their grain along v instead of u. */
  | 'GRAIN'
  /** Planar xz mapping of the macro noise, puddles. */
  | 'GROUND' | 'PUDDLE' | 'ROADFIX'
  /** Wall mapping of the macro noise, splash dirt at the base, rain streaks. */
  | 'WALL' | 'ROOF'
  /** Untextured, slight roughness and tone breakup. */
  | 'MICRO'
  | 'THIN' | 'FLUTTER' | 'SKIN' | 'WINDOW' | 'LIT' | 'LAMP' | 'GLASS';

export interface Look {
  on: Feature[];
  /** Relief multiplier on top of the baked normal. */
  relief?: number;
  /** Contrast of the large tonal clouds. */
  macro?: number;
  /** Second tone (dust, dry grass, damp) blended in by the clouds: sRGB hex and amount. */
  second?: [number, number];
  /** Cells per tile (x, y; 0 leaves the axis whole) and shift steps per tile (x, y). */
  cells?: [number, number, number, number];
}

const VERT_PARS = /* glsl */ `
varying vec3 vPtUv;  // uv in metres, world normal y
varying vec4 vPtPos; // model-space position, height above the terrain
#ifdef PT_WALL
uniform sampler2D ptHt;
uniform vec4 ptHr;
#endif
#ifdef PT_FLUTTER
uniform float ptTime, ptWind;
float ptDisp = 0.0;
#endif
#ifdef PT_WINDOW
flat varying vec3 vPtSeed;
#endif
`;

const VERT_NORMAL = /* glsl */ `
#ifdef PT_FLUTTER
{
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec3 w = (m * vec4(position, 1.0)).xyz;
  const vec3 k0 = vec3(2.6, -1.3, 2.1), k1 = vec3(-5.7, 2.9, 4.9);
  float a = dot(w, k0) - ptTime * (2.6 + 4.5 * ptWind), b = dot(w, k1) - ptTime * (4.4 + 6.0 * ptWind);
  float amp = uv.y * (0.04 + 0.2 * ptWind);
  ptDisp = amp * (sin(a) + 0.4 * sin(b) + 0.35);
  vec3 g = (amp * (cos(a) * k0 + 0.4 * cos(b) * k1)) * mat3(m);
  objectNormal = normalize(objectNormal - (g - objectNormal * dot(g, objectNormal)));
}
#endif
`;

const VERT_WORLD = /* glsl */ `
vPtUv = vec3(uv, transformNormalByInverseViewMatrix(transformedNormal, viewMatrix).y);
vPtPos = vec4(transformed, 0.0);
#ifdef PT_WINDOW
#ifdef USE_COLOR
vPtSeed = vColor.rgb;
#else
vPtSeed = vec3(0.37, 0.61, 0.83);
#endif
#endif
#ifdef PT_WALL
{
  vec4 w = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
  w = batchingMatrix * w;
  #endif
  #ifdef USE_INSTANCING
  w = instanceMatrix * w;
  #endif
  w = modelMatrix * w;
  float h = w.y - textureLod(ptHt, (w.xz - ptHr.xy) * ptHr.zw, 0.0).r;
  vPtPos.w = h < -2.5 ? w.y : h; // far below the terrain: a test bench with its own floor at y = 0
}
#endif
#if defined(PT_THIN) && defined(USE_SHADOWMAP)
worldPosition.y += 0.22; // thin cloth must not shadow its own lit side
#endif
`;

const FRAG_PARS = /* glsl */ `
varying vec3 vPtUv;
varying vec4 vPtPos;
uniform float ptTime, ptNight, ptRain;
uniform sampler2D ptN;
#ifdef PT_TEX
uniform sampler2D ptA, ptB;
uniform vec4 ptS; // tiles per metre, relief, macro contrast
uniform vec4 ptC; // second tone, amount
uniform vec4 ptG; // shuffled cells per tile, shift steps per tile
#endif

float ptAo = 1.0, ptWet = 0.0, ptPud = 0.0, ptRough = 1.0, ptMetal = 1.0;
vec3 ptNt = vec3(0.0, 0.0, 1.0);

vec3 ptHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}

vec2 ptRipple(vec2 p) {
  vec2 s = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 2.9 : 4.3) + float(k) * 7.3, i = floor(q);
    vec3 h = ptHash(i + float(k) * 31.0);
    float c = ptTime * (0.9 + 0.5 * h.z) + h.x * 7.0, t = fract(c);
    vec2 d = q - i - 0.5 - (ptHash(i + floor(c)).xy - 0.5) * 0.4;
    float r = length(d), w = r - t * 0.3;
    s += d / max(r, 1e-3) * sin(w * 48.0) * smoothstep(0.08, 0.0, abs(w)) * (1.0 - t);
  }
  return s;
}
`;

/** Runs right after the vertex colour is applied: diffuseColor.rgb holds material colour x map x tint. */
const FRAG_ALBEDO = /* glsl */ `
#if defined(PT_TEX)
{
  vec3 tint = diffuseColor.rgb;
  #if defined(PT_GROUND) || defined(PT_ROOF)
  vec2 P = vPtPos.xz;
  vec4 m0 = texture(ptN, P * 0.0173), m1 = texture(ptN, P * 0.047 + 0.31);
  #elif defined(PT_WALL)
  vec2 P = abs(vPtUv.z) > 0.7 ? vPtPos.xz : vec2(vPtUv.x + 0.37 * (vPtPos.x + vPtPos.z), vPtPos.y);
  vec4 m0 = texture(ptN, P * 0.029), m1 = texture(ptN, P * 0.113 + 0.31);
  #endif

  // Explicit gradients: the offsets below jump between pixels and would otherwise pick a blurry mip there.
  vec2 t = vPtUv.xy * ptS.xy, dx = dFdx(t), dy = dFdy(t);
  #ifdef PT_GRAIN
  #ifndef FLAT_SHADED
  float curve = length(fwidth(vNormal)) / max(length(fwidth(vPtUv.xy)), 1e-5);
  #else
  const float curve = 0.0;
  #endif
  bool along = vPtUv.x * ptS.y * ptG.y < 1.0 || curve > 1.2;
  if (along) {
    vec2 k = ptS.xy / ptS.yx;
    t = t.yx * k;
    dx = dx.yx * k;
    dy = dy.yx * k;
  }
  #endif
  vec4 A, B;
  #if defined(PT_CELLS)
  vec2 o = floor(ptHash(floor(t * ptG.xy) + 5.0).xy * ptG.zw) / ptG.zw;
  A = textureGrad(ptA, t + o, dx, dy);
  B = textureGrad(ptB, t + o, dx, dy);
  #elif defined(PT_UNTILE) && !defined(PT_LOW)
  float l = m1.g * 9.0, li = floor(l), k = clamp((l - li - 0.3) * 2.5, 0.0, 1.0);
  vec2 oa = ptHash(vec2(li + step(1.0, k), 3.0)).xy;
  A = textureGrad(ptA, t + oa, dx, dy);
  B = textureGrad(ptB, t + oa, dx, dy);
  if (k > 0.0 && k < 1.0) { // only the seams between two copies pay for both
    vec2 ob = ptHash(vec2(li + 1.0, 3.0)).xy;
    vec4 a1 = textureGrad(ptA, t + ob, dx, dy);
    float w = smoothstep(0.0, 1.0, k + (a1.a - A.a) * k * (1.0 - k) * 1.6);
    A = mix(A, a1, w);
    B = mix(B, textureGrad(ptB, t + ob, dx, dy), w);
  }
  #else
  A = texture(ptA, t);
  B = texture(ptB, t);
  #endif
  #ifdef PT_GRAIN
  if (along) B.xy = B.yx;
  #endif

  vec3 c = A.rgb;
  #ifdef PT_MASK
  c *= mix(vec3(1.0), tint, A.a);
  #else
  c *= tint;
  #endif
  #ifdef PT_COVER
  diffuseColor.a *= A.a;
  #endif
  ptNt.xy = (B.xy * 2.0 - 1.0) * ptS.z;
  ptRough = B.z;
  #ifdef PT_METAL
  ptMetal = B.w;
  #ifdef PT_MASK
  { // A saturated tint means painted sheet: dielectric, and as bright as the paint.
    float paint = smoothstep(0.12, 0.45, max(tint.r, max(tint.g, tint.b)) - min(tint.r, min(tint.g, tint.b))) * A.a;
    ptMetal *= 1.0 - 0.85 * paint;
    c *= 1.0 + 0.45 * paint * B.w;
  }
  #endif
  #else
  ptAo = B.w;
  #endif

  #if defined(PT_GROUND) || defined(PT_WALL) || defined(PT_ROOF)
  float mac = (m0.r - 0.5) + (m1.r - 0.5) * 0.8;
  c *= max(0.0, 1.0 + mac * ptS.w);
  float up = smoothstep(0.45, 0.85, vPtUv.z);
  #endif

  #ifdef PT_ROADFIX
  { // Utility cuts and pothole repairs, scattered on a jittered grid so they never repeat.
    vec2 id = floor(P / 11.0), f = P - (id + 0.5) * 11.0;
    vec3 h = ptHash(id), h2 = ptHash(id + 91.0);
    if (h.x > 0.42) {
      vec2 hs = vec2(0.45 + 1.5 * h.y * h.y, 0.4 + 0.9 * h.z);
      vec2 q = f - (h2.xy - 0.5) * (10.0 - 2.0 * hs);
      float an = (h2.z - 0.5) * 0.16;
      q = abs(mat2(cos(an), -sin(an), sin(an), cos(an)) * q) - hs + 0.08;
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.08 + (m1.b - 0.5) * 0.1;
      float aa = max(fwidth(d), 0.012);
      float in_ = smoothstep(aa, -aa, d);
      c = mix(c, c * (h.x > 0.72 ? vec3(0.56, 0.55, 0.56) : vec3(1.2, 1.17, 1.1)), in_);
      float rim = smoothstep(0.045 + aa, 0.02, abs(d));
      c *= 1.0 - 0.5 * rim;
      ptRough -= 0.22 * rim;
      ptNt.xy *= 1.0 - 0.35 * in_;
    }
  }
  #endif

  #if defined(PT_GROUND) || defined(PT_ROOF)
  float sec = smoothstep(0.5, 0.74, m1.r * 0.62 + m0.g * 0.38 + (A.a - 0.5) * -0.16) * ptC.a;
  c = mix(c, ptC.rgb * (0.55 + 0.9 * A.a), sec);
  ptRough = mix(ptRough, 0.96, sec * 0.7);
  #endif

  #ifdef PT_WALL
  {
    float side = 1.0 - smoothstep(0.45, 0.8, abs(vPtUv.z));
    float hb = max(vPtUv.y, vPtPos.w);
    // Clay splashed up by the rain: a ragged band along the ground.
    float hd = 0.08 + 0.95 * max(0.0, m1.r - 0.36);
    float sp = (1.0 - smoothstep(hd * 0.25, hd + 0.2, hb)) * (0.35 + 0.9 * m1.b) * side * ptC.a;
    c = mix(c, mix(c * vec3(0.72, 0.56, 0.44), ptC.rgb, 0.4), min(0.8, sp * 0.8));
    float dirt = sp * 0.8;
    #ifndef PT_LOW
    vec2 px = dFdx(P), py = dFdy(P);
    if (hb < 1.1) {
      float speck = smoothstep(0.56, 0.72, textureGrad(ptN, P * 0.61, px * 0.61, py * 0.61).b) * (1.0 - smoothstep(0.1, 1.1, hb)) * side * ptC.a;
      c = mix(c, ptC.rgb, speck * 0.2);
    }
    // Dark run-off streaks in loose clusters.
    float cl = smoothstep(0.47, 0.72, m1.b * 0.25 + m0.g * 0.75) * side * ptC.a;
    if (cl > 0.0) {
      const vec2 sc = vec2(0.17, 0.055);
      float st = smoothstep(0.56, 0.95, textureGrad(ptN, P * sc, px * sc, py * sc).a) * cl;
      c *= 1.0 - 0.42 * st * vec3(0.9, 1.0, 1.12);
      dirt += st * 0.3;
    }
    #endif
    ptRough = mix(ptRough, 0.95, min(1.0, dirt));
    #ifdef PT_METAL
    ptMetal *= 1.0 - 0.7 * min(1.0, sp);
    #endif
  }
  #endif

  #if defined(PT_GROUND) || defined(PT_WALL) || defined(PT_ROOF)
  if (ptRain > 0.003) {
    ptWet = smoothstep(0.0, 0.45, ptRain);
    #ifdef PT_WALL
    float run = texture(ptN, vec2(P.x * 0.23, vPtPos.y * 0.05)).a;
    ptWet *= mix(0.45 + 0.35 * smoothstep(0.3, 0.7, m1.r * 0.65 + run * 0.35), 1.0, up);
    #endif
    #ifdef PT_PUDDLE
    float lvl = m1.r * 0.62 + m0.g * 0.38 - (A.a - 0.5) * 0.2;
    ptPud = smoothstep(0.0, 0.05, lvl - mix(0.68, 0.51, ptRain)) * up;
    #endif
    c *= mix(vec3(1.0), vec3(0.5, 0.52, 0.55), ptWet);
    c = mix(c, c * 0.45 + vec3(0.012, 0.009, 0.006), ptPud);
    ptRough = mix(ptRough, ptRough * 0.42 + 0.06, ptWet * 0.9);
    ptRough = mix(ptRough, 0.035, ptPud);
    ptNt.xy *= 1.0 - 0.92 * ptPud;
    ptAo = mix(ptAo, 1.0, ptPud);
    float vd = dot(vViewPosition, vViewPosition);
    if (vd < 900.0 && up * ptWet > 0.02)
      ptNt.xy += ptRipple(vPtPos.xz) * ptRain * (0.07 * ptWet + 0.2 * ptPud) * up * (1.0 - vd / 900.0);
    #ifdef PT_METAL
    ptMetal *= 1.0 - 0.2 * ptWet;
    #endif
  }
  #endif
  diffuseColor.rgb = c;
}
#elif defined(PT_MICRO)
{
  vec4 m = texture(ptN, vPtUv.xy * 0.83 + 0.17);
  diffuseColor.rgb *= 0.93 + 0.14 * m.r;
  ptRough = 0.8 + 0.4 * m.g;
}
#endif
`;

const FRAG_ROUGH = /* glsl */ `
#if defined(PT_TEX) || defined(PT_MICRO)
roughnessFactor = min(1.0, roughnessFactor * ptRough);
#endif
`;

const FRAG_METAL = /* glsl */ `
#ifdef PT_METAL
metalnessFactor *= ptMetal;
#endif
`;

const FRAG_NORMAL = /* glsl */ `
#if defined(PT_TEX) || defined(PT_WINDOW)
vec3 ptT, ptB2;
{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vPtUv.xy), s1 = dFdy(vPtUv.xy);
  vec3 a = cross(q1, normal), b = cross(normal, q0);
  ptT = a * s0.x + b * s1.x;
  ptB2 = a * s0.y + b * s1.y;
  float det = max(dot(ptT, ptT), dot(ptB2, ptB2));
  float k = det == 0.0 ? 0.0 : inversesqrt(det);
  #ifdef DOUBLE_SIDED
  k *= faceDirection;
  #endif
  ptT *= k;
  ptB2 *= k;
}
#endif
#ifdef PT_TEX
normal = normalize(ptT * ptNt.x + ptB2 * ptNt.y + normal * sqrt(max(0.04, 1.0 - dot(ptNt.xy, ptNt.xy))));
{ // Specular anti-aliasing: what the pixel cannot resolve in the normal becomes roughness.
  vec3 d = fwidth(normal);
  roughnessFactor = min(1.0, sqrt(roughnessFactor * roughnessFactor + min(0.2, 0.3 * dot(d, d))));
}
#endif
`;

/** Standing water: a bit more reflective than physics asks for, it sells the downpour. */
const FRAG_PHYS = /* glsl */ `
#ifdef PT_PUDDLE
material.specularColor = mix(material.specularColor, vec3(0.13), ptPud);
material.specularColorBlended = mix(material.specularColorBlended, vec3(0.13), ptPud);
#endif
`;

const FRAG_AO = /* glsl */ `
#ifdef PT_TEX
reflectedLight.indirectDiffuse *= ptAo;
reflectedLight.indirectSpecular *= ptAo * ptAo;
reflectedLight.directDiffuse *= mix(1.0, ptAo, 0.45);
reflectedLight.directSpecular *= ptAo;
#endif
`;

/** Cloth lets sunlight through and skin wraps it: both hook the direct-light evaluation. */
const FRAG_BRDF = /* glsl */ `
#if defined(PT_THIN) || defined(PT_SKIN)
void RE_Direct_PT(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  #ifdef PT_THIN
  reflectedLight.directDiffuse += max(0.0, -nl) * directLight.color * material.diffuseContribution * (0.3 + 0.7 * material.diffuseColor) * RECIPROCAL_PI * 0.85;
  #else
  float wrap = max(0.0, (nl + 0.4) / 1.4);
  reflectedLight.directDiffuse += max(0.0, wrap * wrap - max(0.0, nl)) * directLight.color * material.diffuseContribution * vec3(1.0, 0.45, 0.3) * RECIPROCAL_PI;
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_PT
#endif
`;

const WINDOW_PARS = /* glsl */ `
#ifdef PT_WINDOW
flat varying vec3 vPtSeed; // interpolation noise would flip the hashes below
const vec3 PT_ROOM = vec3(3.3, 2.7, 3.0);
/** Interior mapping: p on the glass in metres from its lower-left corner, v into the room. Returns surface colour, light falloff in a. */
vec4 ptInterior(vec2 p, vec3 v, vec4 r) {
  vec3 o = vec3(mod(p + vec2(0.9, 0.95), PT_ROOM.xy), 0.0);
  v += vec3(1e-4, 1e-4, 0.0);
  vec3 tt = (step(vec3(0.0), v) * PT_ROOM - o) / v;
  float t = min(tt.x, min(tt.y, tt.z));
  vec3 h = o + v * t;
  vec3 paint = r.x < 0.25 ? vec3(0.80, 0.70, 0.50) : r.x < 0.5 ? vec3(0.42, 0.66, 0.52) : r.x < 0.75 ? vec3(0.42, 0.60, 0.74) : vec3(0.82, 0.50, 0.42);
  vec3 c = paint * (h.y < 1.0 ? 0.62 : 1.0);
  if (t == tt.y) c = v.y < 0.0 ? vec3(0.30, 0.10, 0.07) : vec3(0.62, 0.56, 0.46);
  if (t == tt.z) {
    vec2 q = abs(h.xy - vec2(0.7 + r.y * 1.8, 1.65)) - vec2(0.2 + 0.16 * r.z, 0.24);
    float d = max(q.x, q.y);
    c = mix(c, d < -0.035 ? vec3(0.20, 0.30, 0.34) + 0.25 * r.zwx : vec3(0.16, 0.09, 0.05), smoothstep(0.01, 0.0, d));
  }
  // A shelf or sofa back halfway into the room.
  float z = 1.25 + 0.7 * r.w;
  vec3 f = o + v * (z / v.z);
  float x0 = r.z * 1.6, top = 0.72 + 0.5 * step(0.5, r.y);
  float fur = smoothstep(0.02, 0.0, max(abs(f.x - x0 - 0.55) - 0.55, f.y - top + 0.08 * smoothstep(0.35, 0.55, abs(f.x - x0 - 0.55))));
  if (z / v.z < t) { c = mix(c, vec3(0.13, 0.075, 0.05), fur); h = mix(h, f, fur); }
  vec3 l = h - vec3(1.6, 2.45, 1.5);
  return vec4(c, 1.0 / (0.55 + 0.75 * dot(l, l)));
}
#endif
`;

const WINDOW_MAIN = /* glsl */ `
#ifdef PT_WINDOW
{
  vec4 r = fract(dot(vPtSeed, vec3(17.31, 41.77, 73.13)) * vec4(1.0, 3.71, 7.93, 13.37) + vPtSeed.xyzx * vec4(5.1, 9.7, 3.3, 7.7));
  vec4 r2 = fract(r * vec4(11.3, 17.9, 23.7, 29.1) + r.yzwx * 3.7);
  vec3 e = normalize(vViewPosition);
  vec3 v = vec3(-dot(e, ptT / max(length(ptT), 1e-4)), -dot(e, ptB2 / max(length(ptB2), 1e-4)), max(0.08, dot(e, normal)));
  vec2 p = vPtUv.xy;
  vec4 room = ptInterior(p, v, r2);

  // Curtain hanging just behind the glass.
  vec2 q = p + v.xy / v.z * 0.09;
  float fold = 0.5 + 0.5 * sin(q.x * 34.0 + 2.2 * sin(q.x * 7.0 + r2.x * 9.0));
  float cur = 0.0;
  if (r.z < 0.34) cur = 0.9;
  else if (r.z < 0.52) cur = smoothstep(0.015, 0.0, q.x - 0.24 - 0.22 * r2.y - 0.05 * sin(q.y * 4.0 + r2.x * 6.0)) * 0.95;
  else if (r.z < 0.68) cur = smoothstep(0.02, 0.0, q.y - 0.42 - 0.2 * r2.y - 0.02 * fold) * 0.95;
  else if (r.z < 0.8) { cur = 0.55 + 0.45 * smoothstep(0.25, 0.4, abs(fract(q.y * 15.0) - 0.5) * 1.4); fold = 0.7; }
  vec3 cloth = r2.z < 0.4 ? vec3(0.86, 0.78, 0.62) : r2.z < 0.6 ? vec3(0.80, 0.30, 0.16) : r2.z < 0.8 ? vec3(0.26, 0.46, 0.62) : vec3(0.72, 0.62, 0.22);

  #ifdef PT_LIT
  float on = 0.28 + 0.72 * ptNight;
  #else
  float on = step(r.x, 0.56) * smoothstep(0.0, 0.12, ptNight - 0.2 - 0.45 * r.y);
  #endif
  vec3 lamp = r2.w < 0.42 ? vec3(1.0, 0.56, 0.22) : r2.w < 0.7 ? vec3(1.0, 0.74, 0.44) : r2.w < 0.88 ? vec3(0.78, 0.92, 1.0) : vec3(0.32, 0.5, 1.0);
  if (r2.w >= 0.88) on *= 0.55 + 0.25 * sin(ptTime * 7.3 + r.y * 40.0) * sin(ptTime * 3.1 + r.w * 9.0);
  float day = (1.0 - ptNight) * 0.075;
  vec3 inside = room.rgb * (lamp * on * 2.6 * room.a + day * (0.35 + 0.9 * room.a));
  vec3 veil = cloth * (0.45 + 0.55 * fold) * (lamp * on * 1.25 * (0.55 + 0.45 * smoothstep(-0.2, 1.1, p.y)) + day * 1.7);
  vec3 glow = mix(inside, veil, cur);

  float fr = pow(1.0 - max(0.0, dot(e, normal)), 5.0);
  totalEmissiveRadiance += glow * (1.0 - 0.9 * fr);
  // Panes never sit perfectly flat: each one catches a different bit of sky.
  normal = normalize(normal + ptT * ((r.x - 0.5) * 0.05 + 0.006 * sin(p.y * 5.0 + r.z * 9.0)) + ptB2 * ((r.y - 0.5) * 0.05 + 0.006 * sin(p.x * 6.0 + r.w * 9.0)));
  diffuseColor.rgb = vec3(0.17, 0.2, 0.22);
  metalnessFactor = 1.0;
  roughnessFactor = 0.07;
}
#endif
#ifdef PT_LAMP
totalEmissiveRadiance += diffuseColor.rgb * mix(0.2, 5.0, ptNight * ptNight * (3.0 - 2.0 * ptNight));
#endif
`;

const FRAG_OUT = /* glsl */ `
#ifdef PT_GLASS
{
  float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
  diffuseColor.a = saturate(mix(diffuseColor.a, 0.92, fr) + max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)) * 0.6);
}
#endif
`;

/** Bare terrain height on a coarse grid, so walls know how far they are from the ground (sills and cornices stay clean). */
let terrain: { ptHt: THREE.IUniform<THREE.DataTexture>; ptHr: THREE.IUniform<THREE.Vector4> } | null = null;
function terrainUniforms() {
  if (!terrain) {
    const nx = 160, nz = 136, step = 8, x0 = -640, z0 = -80;
    const data = new Uint16Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = THREE.DataUtils.toHalfFloat(terrainHeight(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step));
    const t = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    terrain = { ptHt: { value: t }, ptHr: { value: new THREE.Vector4(x0, z0, 1 / (nx * step), 1 / (nz * step)) } };
  }
  return terrain;
}

/** Installs the look on a material. `uniforms` holds shared objects, so clones pick up textures baked later. */
export function applyLook(m: THREE.MeshStandardMaterial, look: Look, uniforms: Record<string, THREE.IUniform>, isLow: () => boolean) {
  const has = new Set(look.on);
  const defines = look.on.map((f) => `#define PT_${f}\n`).join('');
  m.customProgramCacheKey = () => `pt:${look.on.join()}${isLow() ? ':low' : ''}`;
  m.onBeforeCompile = (s) => {
    const head = defines + (isLow() ? '#define PT_LOW\n' : '');
    Object.assign(s.uniforms, uniforms, { ptTime: G.uTime, ptNight: G.uNight, ptRain: G.uRain, ptWind: G.uWind }, has.has('WALL') ? terrainUniforms() : null);
    const after = (src: string, chunk: string, code: string) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    let v = after(s.vertexShader, 'common', VERT_PARS);
    v = after(v, 'beginnormal_vertex', VERT_NORMAL);
    if (has.has('FLUTTER')) v = after(v, 'begin_vertex', 'transformed += normal * ptDisp;');
    s.vertexShader = head + after(v, 'worldpos_vertex', VERT_WORLD);

    let f = after(s.fragmentShader, 'common', FRAG_PARS + (has.has('WINDOW') ? WINDOW_PARS : ''));
    f = after(f, 'lights_physical_pars_fragment', FRAG_BRDF);
    f = after(f, 'color_fragment', FRAG_ALBEDO);
    f = after(f, 'roughnessmap_fragment', FRAG_ROUGH);
    f = after(f, 'metalnessmap_fragment', FRAG_METAL);
    f = after(f, 'normal_fragment_maps', FRAG_NORMAL);
    f = after(f, 'emissivemap_fragment', WINDOW_MAIN);
    f = after(f, 'lights_physical_fragment', FRAG_PHYS);
    f = after(f, 'aomap_fragment', FRAG_AO);
    s.fragmentShader = head + f.replace('#include <opaque_fragment>', `${FRAG_OUT}\n#include <opaque_fragment>`);
  };
}
