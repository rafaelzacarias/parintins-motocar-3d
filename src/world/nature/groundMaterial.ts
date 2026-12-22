/** Splatted ground in flat colours: wherever two surfaces meet, one of them wins outright along a wobbly border. */
import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { G } from '../../gfx/globals';

const glsl = (hex: number) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

const PARS = /* glsl */ `
uniform sampler2D uNoise;
uniform float uRain;
varying vec4 vSplat;   // clay, forest, beach, mown
varying vec3 vWorldP;
varying vec3 vWorldN;
`;

const COLOR = /* glsl */ `
{
  vec2 p = vWorldP.xz;
  float broad = texture2D(uNoise, p * 0.0041).r;
  vec2 patchy = texture2D(uNoise, p * 0.029 + 0.37).rg;
  float jag = patchy.r - 0.5;
  float y = vWorldP.y + jag * 0.6, slope = 1.0 - normalize(vWorldN).y;
  // Meadow in two greens, then everything that covers it, from the forest floor down to the river mud.
  vec3 c = mix(${glsl(0x6f9433)}, ${glsl(0x8fa945)}, toonStep(broad + (patchy.g - 0.5) * 0.5 - 0.52));
  c = mix(c, ${glsl(0x9dbb52)}, toonStep(vSplat.w - 0.5) * 0.6);
  c = mix(c, ${glsl(0x4c6630)}, toonStep(vSplat.y + jag * 0.5 - 0.5));
  c = mix(c, ${glsl(0xb97a4d)}, max(toonStep(vSplat.x + jag * 0.8 - 0.5), toonStep(slope + jag * 0.1 - 0.2)));
  c = mix(c, ${glsl(0xd8c191)}, toonStep(mix(0.95, 5.0, vSplat.z) - y));
  c = mix(c, ${glsl(0x84674a)}, toonStep(0.32 - y));
  diffuseColor.rgb = c * (1.0 - 0.3 * uRain);
}
`;

/** Two independent channels of tiling fractal value noise. */
function noiseTexture(): THREE.DataTexture {
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  const rng = new Rng(404);
  for (let c = 0; c < 2; c++) {
    const f = new Float32Array(S * S);
    let amp = 1, total = 0;
    for (let cells = 4; cells <= 64; cells *= 2) {
      const grid = Float32Array.from({ length: cells * cells }, () => rng.next());
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * cells, v = (y / S) * cells;
        const i = Math.floor(u), j = Math.floor(v);
        const fu = u - i, fv = v - j;
        const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
        const at = (a: number, b: number) => grid[((b + cells) % cells) * cells + ((a + cells) % cells)];
        f[y * S + x] += amp * lerp(lerp(at(i, j), at(i + 1, j), su), lerp(at(i, j + 1), at(i + 1, j + 1), su), sv);
      }
      total += amp;
      amp *= 0.55;
    }
    for (let i = 0; i < S * S; i++) data[i * 4 + c] = clamp((f[i] / total - 0.5) * 1.7 + 0.5) * 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

let material: THREE.MeshStandardMaterial | null = null;

export function groundMaterial(): THREE.MeshStandardMaterial {
  if (material) return material;
  const noise = { value: noiseTexture() };
  const m = new THREE.MeshStandardMaterial();
  m.name = 'terrain';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: noise, uRain: G.uRain });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSplat;\nvarying vec4 vSplat;\nvarying vec3 vWorldP;\nvarying vec3 vWorldN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat;\nvWorldP = position;\nvWorldN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <map_fragment>', COLOR);
  };
  m.customProgramCacheKey = () => 'terrain-splat';
  material = m;
  return m;
}
