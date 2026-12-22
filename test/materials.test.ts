import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mat, matClone, type MatName } from '../src/gfx/materials';

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

function compile(m: THREE.MeshStandardMaterial): Shader {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  const s: Shader = { uniforms: {}, vertexShader, fragmentShader };
  m.onBeforeCompile(s as never, null as never);
  return s;
}

describe('materials', () => {
  it('shares texture uniforms between a material and clones made before the bake', () => {
    const base = compile(mat('plaster'));
    const clone = compile(matClone('plaster', { color: 0xff0000 }));
    expect(clone.uniforms.ptA).toBe(base.uniforms.ptA);
    expect(clone.uniforms.ptB).toBe(base.uniforms.ptB);
    expect(matClone('plaster').customProgramCacheKey()).toBe(mat('plaster').customProgramCacheKey());
  });

  // A renamed three.js chunk would silently drop the injected code, so look for one landmark of every injection.
  it.each<[MatName, string[], string[]]>([
    ['asphalt', ['vPtPos = vec4(transformed'], ['textureGrad(ptA', 'roughnessFactor * ptRough', 'ptT * ptNt.x', 'vec3(0.13), ptPud', 'indirectDiffuse *= ptAo']],
    ['zinc', ['textureLod(ptHt'], ['metalnessFactor *= ptMetal']],
    ['flag', ['ptDisp = amp', 'transformed += normal * ptDisp', 'worldPosition.y += 0.22'], ['#define RE_Direct RE_Direct_PT']],
    ['windowDark', ['vPtSeed = vColor.rgb'], ['vec4 room = ptInterior']],
    ['lampGlow', [], ['mix(0.2, 5.0, ptNight']],
    ['glass', [], ['mix(diffuseColor.a, 0.92, fr)']],
  ])('injects every part of %s', (name, vertex, fragment) => {
    const s = compile(mat(name));
    for (const code of vertex) expect(s.vertexShader).toContain(code);
    for (const code of fragment) expect(s.fragmentShader).toContain(code);
  });
});
