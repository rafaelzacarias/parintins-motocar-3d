/** Surface materials that belong to the landmarks only: lit signs and painted floors. */
import * as THREE from 'three';
import { matClone } from '../../gfx/materials';
import { artAspect, artAtlas, artUv, type ArtName, FLOOR_ART } from './art';
import { screenMaterial } from './fx';
import { type LightRig, patch } from './lit';

/** Atlas print; aFx.x = back-light strength at night. */
export function signMaterial(rig: LightRig): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ map: artAtlas(), vertexColors: true, roughness: 0.6 });
  patch(m, 'sign|', (s) => {
    rig.attach(s);
    s.uniforms.uNight = rig.u.uNight;
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 aFx;\nvarying float vBack;\nvoid main() {\nvBack = aFx.x;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'varying float vBack;\nuniform float uNight;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBack * mix(.04, .85, uNight);');
  });
  return m;
}

/** Concrete with the big festival painting on top. `cx`, `cz` place arena space in the world. */
export function floorMaterial(rig: LightRig, art: THREE.Texture, cx: number, cz: number): THREE.Material {
  const m = matClone('concrete');
  patch(m, 'arenaFloor|', (s) => {
    rig.attach(s);
    Object.assign(s.uniforms, { uArt: { value: art }, uFloor: { value: new THREE.Vector4(cx + FLOOR_ART.hx, cz + FLOOR_ART.z0, 1 / (2 * FLOOR_ART.hx), 1 / (FLOOR_ART.z1 - FLOOR_ART.z0)) } });
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform sampler2D uArt;\nuniform vec4 uFloor;\nvoid main() {')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 fw = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec4 art = texture2D(uArt, vec2((uFloor.x - fw.x) * uFloor.z, (fw.z - uFloor.y) * uFloor.w));
        float grime = dot(diffuseColor.rgb, vec3(.333));
        diffuseColor.rgb = mix(diffuseColor.rgb, art.rgb * (.45 + .72 * grime), art.a * .94);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1., .62, art.a);');
  });
  return m;
}

export function videoMaterial(rig: LightRig): THREE.Material {
  const v = (n: ArtName) => new THREE.Vector4(...artUv(n));
  return screenMaterial(rig, artAtlas(), { text: [v('ledG'), v('ledC'), v('ledN')], face: [v('faceG'), v('faceC'), v('faceN')] });
}
export { artAspect };
