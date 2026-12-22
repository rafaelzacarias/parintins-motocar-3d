/** Splatted ground shader: five painted surfaces blended by height, with macro colour drift so nothing looks tiled. */
import * as THREE from 'three';
import { G } from '../../gfx/globals';
import { groundTextures } from './groundTextures';

const PARS = /* glsl */ `
uniform sampler2DArray uGround;
uniform sampler2DArray uGroundDetail;
uniform sampler2D uNoise;
uniform vec3 uMean[5];
uniform float uRain;
varying vec4 vSplat;   // clay, forest, beach, mown
varying vec3 vWorldP;
varying vec3 vWorldN;
vec4 gDetail;

/** Repeats per metre of each surface: grass, litter, dirt, sand, mud. */
const float SCALE[5] = float[5](0.36, 0.40, 0.27, 0.25, 0.27);

vec3 groundColor() {
  vec2 p = vWorldP.xz;
  vec2 broad = texture2D(uNoise, p * 0.0041).rg;
  vec2 patchy = texture2D(uNoise, p * 0.029 + 0.37).rg;
  float fine = texture2D(uNoise, p * 0.17 + 0.11).r;
  float jag = (patchy.r - 0.5) * 0.9 + (fine - 0.5) * 0.7;
  float y = vWorldP.y + jag * 0.5;
  float slope = 1.0 - normalize(vWorldN).y;

  float mud = smoothstep(0.55, 0.1, y);
  float sandTop = mix(1.35, 5.4, vSplat.z);
  float sand = smoothstep(sandTop, sandTop - 0.8, y) * (1.0 - mud);
  float clay = saturate(smoothstep(0.3, 0.7, vSplat.x + jag * 0.55) + smoothstep(0.13, 0.27, slope + jag * 0.07));
  clay *= (1.0 - mud) * (1.0 - sand);
  float litter = smoothstep(0.35, 0.75, vSplat.y + jag * 0.3) * (1.0 - mud) * (1.0 - sand) * (1.0 - clay);
  float w[5] = float[5](max(0.0, 1.0 - mud - sand - clay - litter), litter, clay, sand, mud);

  vec2 dx = dFdx(p), dy = dFdy(p);
  vec3 col[5];
  float b[5];
  float top = 0.0;
  for (int i = 0; i < 5; i++) {
    col[i] = vec3(0.0);
    b[i] = 0.0;
    if (w[i] > 0.01) {
      float s = SCALE[i], z = float(i);
      vec4 a = textureGrad(uGround, vec3(p * s, z), dx * s, dy * s);
      // A second, much larger sampling hides the repeat and gives structure at a distance.
      float s2 = s * 0.137;
      vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p * s2;
      vec3 big = textureGrad(uGround, vec3(q, z), dx * s2, dy * s2).rgb / uMean[i];
      col[i] = a.rgb * mix(vec3(1.0), big, 0.62);
      b[i] = w[i] * (0.35 + a.a);
      top = max(top, b[i]);
    }
  }
  vec3 c = vec3(0.0);
  float sum = 0.0;
  gDetail = vec4(0.0);
  for (int i = 0; i < 5; i++) {
    float k = max(b[i] - top + 0.22, 0.0) * step(0.0001, b[i]);
    if (k > 0.0) {
      float s = SCALE[i];
      c += col[i] * k;
      gDetail += textureGrad(uGroundDetail, vec3(p * s, float(i)), dx * s, dy * s) * k;
      sum += k;
    }
  }
  c /= sum;
  gDetail /= sum;
  // Lush and dry meadows, darker hollows.
  vec3 lush = mix(vec3(0.74, 0.94, 0.66), vec3(1.34, 1.16, 0.7), smoothstep(0.3, 0.72, broad.r + (patchy.g - 0.5) * 0.35));
  c *= mix(vec3(1.0), lush * mix(0.82, 1.14, patchy.r), w[0]);
  c *= mix(vec3(1.0), vec3(1.16, 1.12, 0.86), vSplat.w * w[0]);
  c *= mix(vec3(0.94), vec3(1.08, 1.04, 1.0), broad.g);
  c *= mix(1.0, 0.56, vSplat.y);
  // From afar the forest floor reads as undergrowth, not as bare litter.
  c = mix(c, vec3(0.034, 0.074, 0.019) * (0.35 + patchy.r * 0.7 + fine * 0.7), litter * smoothstep(35.0, 120.0, distance(cameraPosition, vWorldP)));
  float wet = max(smoothstep(0.35, 0.02, vWorldP.y) * 0.85, uRain * 0.55);
  c *= mix(1.0, 0.7, wet);
  gDetail.z = mix(gDetail.z, 0.34, wet * 0.8);
  gDetail.w *= mix(1.0, 0.7, vSplat.y);
  return c;
}
`;

let material: THREE.MeshStandardMaterial | null = null;

export function groundMaterial(): THREE.MeshStandardMaterial {
  if (material) return material;
  const t = groundTextures();
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.name = 'terrain';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGround: { value: t.albedo }, uGroundDetail: { value: t.detail }, uNoise: { value: t.noise }, uMean: { value: t.mean }, uRain: G.uRain });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSplat;\nvarying vec4 vSplat;\nvarying vec3 vWorldP;\nvarying vec3 vWorldN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat;\nvWorldP = position;\nvWorldN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `precision highp sampler2DArray;\n#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = groundColor();')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gDetail.z;')
      .replace('#include <normal_fragment_maps>', `vec2 bump = (gDetail.xy * 2.0 - 1.0) * 1.25;
normal = normalize((viewMatrix * vec4(normalize(vWorldN + vec3(bump.x, 0.0, bump.y)), 0.0)).xyz);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gDetail.w;\nreflectedLight.directDiffuse *= mix(1.0, gDetail.w, 0.5);\nreflectedLight.indirectSpecular *= gDetail.w * (1.25 - gDetail.z);');
  };
  m.customProgramCacheKey = () => 'terrain-splat';
  material = m;
  return m;
}
