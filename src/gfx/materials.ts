/**
 * Material registry. Every surface is one flat colour, tinted by vertex colours and lit by toon.ts.
 * Geometry is authored with UVs in METRES (v = height above the base on walls).
 *
 * Most names differ in nothing but their colour. The batchers bake that colour into the vertices (`flatColor`) and draw
 * all of them with `mat('flat')`, so a whole city block takes one draw call.
 */
import * as THREE from 'three';
import { G } from './globals';
import { inkShare } from './ink';
import './toon';

type FlatName =
  // ground
  | 'asphalt' | 'dirt' | 'grass' | 'sand' | 'sidewalk' | 'curb' | 'concrete' | 'cobble'
  // walls & roofs
  | 'plaster' | 'plasterOld' | 'brick' | 'tileWall' | 'woodPlank' | 'woodPainted' | 'roofTile' | 'zinc' | 'thatch'
  // goods
  | 'metal' | 'metalPaint' | 'chrome' | 'rust' | 'rubber' | 'plastic' | 'carPaint' | 'skin' | 'leather' | 'rope' | 'cardboard' | 'matte';

export type MatName = FlatName
  /** Any flat surface whose colour is already in its vertices. */
  | 'flat'
  /** Placeholder for atlas quads: whoever builds the mesh swaps in the material with the artwork. */
  | 'sign'
  | 'calcadao' | 'woodDeck' | 'clayTile' | 'roadPaint' | 'glass' | 'windowDark' | 'windowLit' | 'lampGlow' | 'fabric' | 'flag';

const PALETTE: Record<FlatName, number> = {
  asphalt: 0x94836b, dirt: 0xb97a4d, grass: 0x6f9433, sand: 0xd8c191, sidewalk: 0xc9baa0, curb: 0xd6cebe, concrete: 0xc2baa9, cobble: 0x94897a,
  plaster: 0xf6f3ed, plasterOld: 0xebe5da, brick: 0xc47f5a, tileWall: 0xf0eee8, woodPlank: 0xa08261, woodPainted: 0xefebe2, roofTile: 0xb5704a, zinc: 0xb7bcbc, thatch: 0xb89d6a,
  metal: 0xbfc5cb, metalPaint: 0xf6f4f0, chrome: 0xe9edf0, rust: 0x93573a, rubber: 0x2a2a2e, plastic: 0xffffff, carPaint: 0xffffff, skin: 0xffffff, leather: 0x322823, rope: 0xc3a978, cardboard: 0xc09a6c, matte: 0xffffff,
};

type Feature =
  /** Gets darker, and holds puddles where it is level, when it rains. */
  | 'WET'
  /** Cloth: sunlight shows on both sides. */
  | 'THIN'
  /** The black and white waves of a Portuguese pavement, drawn along the UVs. */
  | 'WAVES'
  /** Boards laid side by side along v. */
  | 'BOARDS'
  | 'CLAY'
  | 'FLUTTER' | 'WINDOW' | 'LIT' | 'LAMP' | 'GLASS';

interface Def {
  on: Feature[];
  p?: THREE.MeshStandardMaterialParameters;
}

const FLAT: Def = { on: ['WET'] };

const special: Record<Exclude<MatName, FlatName>, Def> = {
  flat: FLAT,
  sign: { on: [] },
  calcadao: { on: ['WET', 'WAVES'], p: { color: 0xf1e8d6 } },
  woodDeck: { on: ['WET', 'BOARDS'], p: { color: 0xa8967a } },
  clayTile: { on: ['WET', 'CLAY'] },
  roadPaint: { on: ['WET'], p: { color: 0xf3efe6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } },
  glass: { on: ['GLASS'], p: { color: 0xb9d6da, transparent: true, opacity: 0.24, depthWrite: false } },
  windowDark: { on: ['WINDOW'] },
  windowLit: { on: ['WINDOW', 'LIT'] },
  lampGlow: { on: ['LAMP'] },
  fabric: { on: ['THIN'], p: { color: 0xf3f0ea, side: THREE.DoubleSide } },
  flag: { on: ['THIN', 'FLUTTER'], p: { color: 0xf3f0ea, side: THREE.DoubleSide } },
};

const isFlat = (name: string): name is FlatName => name in PALETTE;
const linear = new Map<string, readonly [number, number, number]>();

/** Linear colour of a surface that can share the `flat` material, null for everything that needs its own. */
export function flatColor(name: string): readonly [number, number, number] | null {
  if (!isFlat(name)) return null;
  let c = linear.get(name);
  if (!c) {
    const { r, g, b } = new THREE.Color(PALETTE[name]);
    linear.set(name, (c = [r, g, b]));
  }
  return c;
}

const VERT_PARS = /* glsl */ `
#ifdef PT_FLUTTER
uniform float uTime, uWind;
float flutter = 0.0;
#endif
#ifdef PT_WINDOW
flat varying vec3 vSeed;
#endif
#if defined(PT_WINDOW) || defined(PT_WAVES) || defined(PT_BOARDS) || defined(PT_CLAY)
varying vec2 vMetres;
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
  float a = dot(w, k0) - uTime * (2.6 + 4.5 * uWind), b = dot(w, k1) - uTime * (4.4 + 6.0 * uWind);
  float amp = uv.y * (0.04 + 0.2 * uWind);
  flutter = amp * (sin(a) + 0.4 * sin(b) + 0.35);
  vec3 g = (amp * (cos(a) * k0 + 0.4 * cos(b) * k1)) * mat3(m);
  objectNormal = normalize(objectNormal - (g - objectNormal * dot(g, objectNormal)));
}
#endif
`;

const VERT_WORLD = /* glsl */ `
#if defined(PT_WINDOW) || defined(PT_WAVES) || defined(PT_BOARDS) || defined(PT_CLAY)
vMetres = uv;
#endif
#ifdef PT_WINDOW
#ifdef USE_COLOR
vSeed = vColor.rgb;
#else
vSeed = vec3(0.37, 0.61, 0.83);
#endif
#endif
#if defined(PT_THIN) && defined(USE_SHADOWMAP)
worldPosition.y += 0.22; // thin cloth must not shadow its own lit side
#endif
`;

const FRAG_PARS = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform float uRain;
#ifdef PT_WINDOW
flat varying vec3 vSeed; // interpolation noise would flip the hashes below
#endif
#if defined(PT_WINDOW) || defined(PT_WAVES) || defined(PT_BOARDS) || defined(PT_CLAY)
varying vec2 vMetres;
#endif
`;

const FRAG_SURFACE = /* glsl */ `
#include <emissivemap_fragment>
#ifdef PT_WAVES
{
  float x = vMetres.x * 2.0944;
  float band = abs(fract((vMetres.y + 0.3 * sin(x) + 0.055 * sin(2.0 * x + 0.6)) / 1.5) - 0.5) - 0.25;
  diffuseColor.rgb *= mix(vec3(0.047, 0.05, 0.062), vec3(1.0), toonStep(band));
}
#endif
#ifdef PT_BOARDS
{
  float v = vMetres.y / 0.21, near = 1.0 - smoothstep(0.1, 0.5, fwidth(v));
  float tone = floor(3.0 * fract(sin(floor(v) * 12.9898) * 43758.5453));
  diffuseColor.rgb *= (1.0 - 0.09 * near * tone) * (1.0 - 0.6 * toonStep(abs(fract(v) - 0.5) - 0.45));
}
#endif
#ifdef PT_CLAY
{
  vec2 tile = vMetres / vec2(0.36, 0.145);
  vec2 pixel = max(fwidth(tile), vec2(0.001));
  tile.x += 0.5 * mod(floor(tile.y), 2.0);
  vec2 edge = 0.5 - abs(fract(tile) - 0.5);
  vec2 grout = 1.0 - smoothstep(vec2(0.0), pixel + vec2(0.024, 0.058), edge);
  float tone = fract(dot(floor(tile), vec2(0.38197, 0.6187)));
  float detail = 1.0 - smoothstep(0.16, 0.56, max(pixel.x, pixel.y));
  diffuseColor.rgb *= 1.0 + detail * (0.075 * (tone - 0.5) - 0.2 * max(grout.x, grout.y));
}
#endif
#if defined(PT_WET) && defined(USE_FOG)
if (uRain > 0.003) {
  float level = dot(normal, viewMatrix[1].xyz);
  vec2 p = (cameraPosition + vFogRay).xz;
  float n = sin(p.x * 0.41 + 1.9 * sin(p.y * 0.23)) + sin(p.y * 0.47 + 1.6 * sin(p.x * 0.19 + 2.0)) + 0.35 * sin(dot(p, vec2(1.7, -1.3)));
  float pool = toonStep(n - mix(2.3, 1.5, uRain)) * step(0.95, level);
  diffuseColor.rgb *= (1.0 - uRain * (level > 0.7 ? 0.34 : 0.14)) * (1.0 - 0.6 * pool);
  totalEmissiveRadiance += pool * fogColor * (0.2 + 0.12 * toonStep(n - 1.9));
}
#endif
#if defined(PT_THIN) && NUM_DIR_LIGHTS > 0
if (dot(normal, directionalLights[0].direction) < 0.0) {
  normal = -normal;
  diffuseColor.rgb *= 0.85;
}
#endif
#ifdef PT_WINDOW
{
  vec4 r = fract(dot(vSeed, vec3(17.31, 41.77, 73.13)) * vec4(1.0, 3.71, 7.93, 13.37) + vSeed.xyzx * vec4(5.1, 9.7, 3.3, 7.7));
  vec4 r2 = fract(r * vec4(11.3, 17.9, 23.7, 29.1) + r.yzwx * 3.7);
  // Dark panes with two slanted glints that slide as the viewer moves; some have a curtain drawn.
  float slant = vMetres.x + vMetres.y * 0.6 + r.y * 5.0 + 0.6 * vViewPosition.x / max(vViewPosition.z, 1.0);
  float f = abs(fract(slant * 0.45) - 0.5);
  float glint = toonStep(0.12 - f) + toonStep(0.035 - abs(f - 0.19));
  vec3 cloth = r2.z < 0.4 ? vec3(0.72, 0.62, 0.45) : r2.z < 0.6 ? vec3(0.62, 0.17, 0.09) : r2.z < 0.8 ? vec3(0.14, 0.29, 0.45) : vec3(0.58, 0.46, 0.12);
  float curtain = r.z < 0.3 ? 1.0 : r.z < 0.55 ? toonStep(0.26 + 0.22 * r2.y - vMetres.x) : 0.0;
  diffuseColor.rgb = mix(mix(vec3(0.035, 0.06, 0.08), vec3(0.16, 0.26, 0.3), min(glint, 1.0)), cloth, curtain * 0.75);
  #ifdef PT_LIT
  float on = 0.28 + 0.72 * uNight;
  #else
  float on = step(r.x, 0.56) * smoothstep(0.0, 0.12, uNight - 0.2 - 0.45 * r.y);
  #endif
  vec3 lamp = r2.w < 0.42 ? vec3(1.0, 0.56, 0.22) : r2.w < 0.7 ? vec3(1.0, 0.74, 0.44) : r2.w < 0.88 ? vec3(0.78, 0.92, 1.0) : vec3(0.32, 0.5, 1.0);
  if (r2.w >= 0.88) on *= 0.7 + 0.3 * step(0.0, sin(uTime * 7.3 + r.y * 40.0) * sin(uTime * 3.1 + r.w * 9.0));
  totalEmissiveRadiance += lamp * on * mix(vec3(0.55), cloth * 0.9, curtain);
}
#endif
#ifdef PT_LAMP
totalEmissiveRadiance += diffuseColor.rgb * mix(0.2, 5.0, uNight * uNight * (3.0 - 2.0 * uNight));
#endif
#ifdef PT_GLASS
diffuseColor.a = mix(diffuseColor.a, 0.9, pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 4.0));
#endif
`;

function install(m: THREE.MeshStandardMaterial, d: Def) {
  const defines = d.on.map((f) => `#define PT_${f}\n`).join('');
  m.customProgramCacheKey = () => `flat:${d.on.join()}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uNight: G.uNight, uRain: G.uRain, uWind: G.uWind });
    let v = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${VERT_NORMAL}`);
    if (d.on.includes('FLUTTER')) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * flutter;');
    s.vertexShader = defines + v.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n${VERT_WORLD}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <emissivemap_fragment>', FRAG_SURFACE);
    // Rows of bunting would turn into a black tangle in the distance.
    if (d.on.includes('FLUTTER')) f = f.replace('#include <dithering_fragment>', inkShare('0.5'));
    s.fragmentShader = defines + f;
  };
  // Geometry without a colour attribute renders untinted instead of black.
  Object.assign(m, { defaultAttributeValues: { color: [1, 1, 1] } });
}

const cache = new Map<MatName, THREE.MeshStandardMaterial>();
const def = (name: MatName) => (isFlat(name) ? FLAT : special[name]);

/** Shared material instance. Never mutate it at a call site; use vertex colours or `matClone`. */
export function mat(name: MatName): THREE.MeshStandardMaterial {
  let m = cache.get(name);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, ...(isFlat(name) ? { color: PALETTE[name] } : special[name].p) });
    m.name = name;
    install(m, def(name));
    cache.set(name, m);
  }
  return m;
}

/** Private copy for things that need their own uniforms (paint colour, damage...). */
export function matClone(name: MatName, over: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = mat(name).clone();
  install(m, def(name));
  m.setValues(over);
  return m;
}
