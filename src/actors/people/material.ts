/** The people material: MeshStandardMaterial with its vertex stage and surface inputs replaced. */
import * as THREE from 'three';
import { G } from '../../gfx/globals';
import { inkShare } from '../../gfx/ink';
import { clipTexture } from './clips';
import { fragmentPars, vertexPars } from './shader';

const vertex = (src: string, depth: boolean) =>
  src
    .replace('#include <common>', `#include <common>\n${depth ? '#define PEOPLE_DEPTH\n' : ''}${vertexPars}`)
    .replace('#include <uv_vertex>', 'if (!people()) { gl_Position = vec4(0., 0., 2., 1.); return; }\n#include <uv_vertex>')
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pplNor;')
    .replace('#include <begin_vertex>', 'vec3 transformed = pplPos;');

export function peopleMaterials(data: THREE.DataTexture): { main: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const uniforms = { uPeople: { value: data }, uClips: { value: clipTexture() }, uTime: G.uTime, uNight: G.uNight };
  const main = new THREE.MeshStandardMaterial();
  main.name = 'people';
  main.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = vertex(sh.vertexShader, false);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <color_fragment>', 'pPx = max(length(dFdx(vRest.xyz)), length(dFdy(vRest.xyz)));\npaintPeople(diffuseColor.rgb);')
      // A little street light at night, so nobody turns into a silhouette.
      .replace('#include <emissivemap_fragment>', 'toonOcclusion = vRest.w;\ntotalEmissiveRadiance += pGlow + diffuseColor.rgb * uNight * (vec3(.05, .043, .036) + vStage * vec3(.45, .39, .35));')
      .replace('#include <dithering_fragment>', `${inkShare('vSolid < 1. ? 0. : 1.')}\nif (dissolve(gl_FragCoord.xy) >= vSolid) discard;`);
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
