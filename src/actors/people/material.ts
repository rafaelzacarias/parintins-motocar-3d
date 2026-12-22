/** The people material: MeshStandardMaterial with its vertex stage and surface inputs replaced. */
import * as THREE from 'three';
import { G } from '../../gfx/globals';
import { clipTexture } from './clips';
import { fragmentPars, vertexPars } from './shader';

const vertex = (src: string, depth: boolean) =>
  src
    .replace('#include <common>', `#include <common>\n${depth ? '#define PEOPLE_DEPTH\n' : ''}${vertexPars}`)
    .replace('#include <uv_vertex>', 'if (!people()) { gl_Position = vec4(0., 0., 2., 1.); return; }\n#include <uv_vertex>')
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pplNor;')
    .replace('#include <begin_vertex>', 'vec3 transformed = pplPos;');

/** Perturbs `normal` by the painted height field. */
const bumpGlsl = /* glsl */ `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(pBump) * r1 + dFdy(pBump) * r2);
  normal = normalize(abs(det) * normal - g * smoothstep(.02, .004, pPx));
}`;

const lightGlsl = /* glsl */ `
{
  float ao = vRest.w;
  reflectedLight.indirectDiffuse *= ao;
  reflectedLight.indirectSpecular *= ao * ao;
  reflectedLight.directDiffuse *= mix(1., ao, .4);
  reflectedLight.directSpecular *= ao;
  // Light bleeding through skin: warmer ambient, stronger towards the silhouette.
  float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);
  reflectedLight.indirectDiffuse += pSkin * reflectedLight.indirectDiffuse * vec3(.75, .2, .1) * (.3 + rim);
  reflectedLight.indirectDiffuse += (1. - pSkin) * reflectedLight.indirectDiffuse * rim * .35;
}`;

export function peopleMaterials(data: THREE.DataTexture): { main: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const uniforms = { uPeople: { value: data }, uClips: { value: clipTexture() }, uTime: G.uTime, uNight: G.uNight };
  const main = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  main.name = 'people';
  main.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = vertex(sh.vertexShader, false);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <color_fragment>', 'pPx = max(length(dFdx(vRest.xyz)), length(dFdy(vRest.xyz)));\npaintPeople(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMetal;')
      .replace('#include <normal_fragment_maps>', bumpGlsl)
      // A little street light at night, so nobody turns into a silhouette.
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pGlow + diffuseColor.rgb * uNight * vec3(.05, .043, .036) * (.6 + .4 * inverseTransformDirection(normal, viewMatrix).y) * vRest.w;')
      .replace('#include <aomap_fragment>', lightGlsl)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (dissolve(gl_FragCoord.xy) >= vSolid) discard;');
  };
  main.customProgramCacheKey = () => 'people';

  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = vertex(sh.vertexShader, true);
  };
  depth.customProgramCacheKey = () => 'people-depth';
  return { main, depth };
}
