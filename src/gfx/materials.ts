/**
 * Material registry. Geometry is authored with UVs in METRES (v = height above the base on walls), so
 * every texture has a known physical size. Vertex colours tint the base albedo.
 *
 * Textures are procedural: recipes in ./proctex are baked on the GPU, on demand, the first time a material that
 * needs them is requested. `mat()` may run before `initMaterials`; textures are filled in through shared uniforms.
 */
import * as THREE from 'three';
import { Baker, type Recipe } from './proctex/bake';
import * as goods from './proctex/goods';
import * as ground from './proctex/ground';
import { applyLook, type Look } from './proctex/patch';
import * as walls from './proctex/walls';

export type MatName =
  // ground
  | 'asphalt' | 'dirt' | 'grass' | 'sand' | 'sidewalk' | 'curb' | 'calcadao' | 'concrete' | 'cobble' | 'roadPaint'
  // walls & roofs
  | 'plaster' | 'plasterOld' | 'brick' | 'tileWall' | 'woodPlank' | 'woodPainted' | 'woodDeck' | 'roofTile' | 'zinc' | 'thatch'
  // hard goods
  | 'metal' | 'metalPaint' | 'chrome' | 'rust' | 'rubber' | 'plastic' | 'carPaint' | 'glass' | 'windowDark' | 'windowLit' | 'lampGlow'
  // soft goods
  | 'fabric' | 'flag' | 'skin' | 'leather' | 'rope' | 'cardboard' | 'matte';

interface Def extends Look {
  tex?: Recipe;
  physical?: boolean;
  /** Defaults to white, roughness 1, metalness 0 (1 with a METAL texture). */
  p?: THREE.MeshPhysicalMaterialParameters;
}

const CLAY = 0x8a5230;

const defs: Record<MatName, Def> = {
  asphalt: { tex: ground.asphalt, on: ['TEX', 'UNTILE', 'GROUND', 'PUDDLE', 'ROADFIX'], macro: 0.55, second: [0xa07048, 0.4] },
  dirt: { tex: ground.dirt, on: ['TEX', 'UNTILE', 'GROUND', 'PUDDLE'], macro: 0.4, second: [0xd39a68, 0.3] },
  grass: { tex: ground.grass, on: ['TEX', 'UNTILE', 'GROUND'], macro: 0.6, second: [0xa8a04a, 0.42] },
  sand: { tex: ground.sand, on: ['TEX', 'UNTILE', 'GROUND', 'PUDDLE'], macro: 0.3, second: [0xb5905e, 0.35] },
  sidewalk: { tex: ground.sidewalk, on: ['TEX', 'CELLS', 'GROUND', 'PUDDLE'], cells: [4, 4, 4, 4], macro: 0.4, second: [0x9b7650, 0.32] },
  curb: { tex: ground.curb, on: ['TEX', 'CELLS', 'WALL'], cells: [2, 0, 2, 8], macro: 0.3, second: [CLAY, 0.45] },
  calcadao: { tex: ground.calcadao, on: ['TEX', 'GROUND', 'PUDDLE'], macro: 0.3, second: [0x9b7650, 0.14] },
  concrete: { tex: ground.concrete, on: ['TEX', 'UNTILE', 'WALL', 'PUDDLE'], macro: 0.35, second: [CLAY, 0.8] },
  cobble: { tex: ground.cobble, on: ['TEX', 'CELLS', 'GROUND', 'PUDDLE'], cells: [0, 14, 9, 7], macro: 0.4, second: [0x8a6440, 0.35] },
  roadPaint: { tex: ground.roadPaint, on: ['TEX', 'COVER', 'GROUND'], macro: 0.25, second: [0x9b7650, 0.3], p: { alphaTest: 0.5, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } },

  plaster: { tex: walls.plaster, on: ['TEX', 'UNTILE', 'WALL'], macro: 0.2, second: [CLAY, 0.8] },
  plasterOld: { tex: walls.plasterOld, on: ['TEX', 'MASK', 'UNTILE', 'WALL'], macro: 0.3, second: [CLAY, 1.1] },
  brick: { tex: walls.brick, on: ['TEX', 'CELLS', 'WALL'], cells: [0, 20, 20, 10], macro: 0.35, second: [CLAY, 0.8] },
  tileWall: { tex: walls.tileWall, on: ['TEX', 'MASK', 'CELLS', 'WALL'], cells: [10, 10, 10, 10], macro: 0.12, second: [CLAY, 0.6] },
  woodPlank: { tex: walls.woodPlank, on: ['TEX', 'CELLS', 'GRAIN', 'WALL'], cells: [0, 10, 16, 10], macro: 0.35, second: [CLAY, 0.8] },
  woodPainted: { tex: walls.woodPainted, on: ['TEX', 'MASK', 'CELLS', 'GRAIN', 'WALL'], cells: [0, 12, 16, 12], macro: 0.2, second: [CLAY, 0.8] },
  woodDeck: { tex: walls.woodDeck, on: ['TEX', 'CELLS', 'GROUND'], cells: [0, 16, 3, 16], macro: 0.4, second: [0x6b6a48, 0.25] },
  roofTile: { tex: walls.roofTile, on: ['TEX', 'CELLS', 'ROOF'], cells: [10, 0, 10, 5], macro: 0.5, second: [0x5a4a3a, 0.3] },
  zinc: { tex: walls.zinc, on: ['TEX', 'METAL', 'MASK', 'CELLS', 'WALL'], cells: [2, 0, 2, 2], macro: 0.35, second: [CLAY, 0.7] },
  thatch: { tex: walls.thatch, on: ['TEX', 'UNTILE', 'ROOF'], macro: 0.5, second: [0x7d7458, 0.35] },

  metal: { tex: goods.metal, on: ['TEX', 'METAL'] },
  metalPaint: { tex: goods.metalPaint, on: ['TEX', 'METAL', 'MASK'] },
  chrome: { on: ['MICRO'], p: { color: 0xe9edf0, roughness: 0.1, metalness: 1 } },
  rust: { tex: goods.rust, on: ['TEX', 'METAL'] },
  rubber: { on: ['MICRO'], p: { color: 0x1d1d1f, roughness: 0.82 } },
  plastic: { on: ['MICRO'], p: { roughness: 0.42 } },
  carPaint: { on: ['MICRO'], physical: true, p: { roughness: 0.48, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06 } },
  glass: { on: ['GLASS'], p: { color: 0xb9d6da, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false } },
  windowDark: { on: ['WINDOW'], p: { color: 0xffffff } },
  windowLit: { on: ['WINDOW', 'LIT'], p: { color: 0xffffff } },
  lampGlow: { on: ['LAMP'], p: { roughness: 0.4 } },

  fabric: { tex: goods.fabric, on: ['TEX', 'THIN'], p: { side: THREE.DoubleSide } },
  flag: { tex: goods.fabric, on: ['TEX', 'THIN', 'FLUTTER'], p: { side: THREE.DoubleSide } },
  skin: { on: ['MICRO', 'SKIN'], p: { roughness: 0.62 } },
  leather: { tex: goods.leather, on: ['TEX'] },
  rope: { tex: goods.rope, on: ['TEX'] },
  cardboard: { tex: goods.cardboard, on: ['TEX'] },
  matte: { on: ['MICRO'], p: { roughness: 0.92 } },
};

const texel = (r: number, g: number, b: number, a: number, srgb = false) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

interface Slot {
  a: { value: THREE.Texture };
  b: { value: THREE.Texture };
}

/** Uniform objects by recipe. Every material (and clone) using a recipe references the same objects. */
const slots = new Map<Recipe, Slot>();
const noise = { value: texel(128, 128, 128, 128) as THREE.Texture };
const pending = new Set<Recipe>();
const cache = new Map<MatName, THREE.MeshStandardMaterial>();
let baker: Baker | null = null;
let low = false;
let queued = false;

function flush() {
  if (!baker || !pending.size) return;
  const jobs = [...pending].map((recipe) => ({ recipe, ...slots.get(recipe)! }));
  pending.clear();
  baker.bake(jobs);
}

function slot(recipe: Recipe): Slot {
  let s = slots.get(recipe);
  if (!s) {
    slots.set(recipe, (s = { a: { value: texel(200, 200, 200, 255, true) }, b: { value: texel(128, 128, 220, 255) } }));
    pending.add(recipe);
    // Batch everything requested by the current synchronous build step, so shader compilation runs in parallel.
    if (baker && !queued) {
      queued = true;
      queueMicrotask(() => {
        queued = false;
        flush();
      });
    }
  }
  return s;
}

function install(m: THREE.MeshStandardMaterial, d: Def) {
  const uniforms: Record<string, THREE.IUniform> = { ptN: noise };
  if (d.tex) {
    const { a, b } = slot(d.tex);
    const [hex, amount] = d.second ?? [0, 0];
    const c = new THREE.Color(hex);
    Object.assign(uniforms, {
      ptA: a,
      ptB: b,
      ptS: { value: new THREE.Vector4(1 / d.tex.size[0], 1 / d.tex.size[1], d.relief ?? 1, d.macro ?? 0) },
      ptC: { value: new THREE.Vector4(c.r, c.g, c.b, amount) },
      ptG: { value: new THREE.Vector4(...(d.cells ?? [0, 0, 1, 1])) },
    });
    m.onBeforeRender = flush;
  }
  applyLook(m, d, uniforms, () => low);
  // Geometry without a colour attribute renders untinted instead of black.
  Object.assign(m, { defaultAttributeValues: { color: [1, 1, 1] } });
}

/** Shared material instance. Never mutate it at a call site; use vertex colours or `matClone`. */
export function mat(name: MatName): THREE.MeshStandardMaterial {
  let m = cache.get(name);
  if (!m) {
    const d = defs[name];
    const p = { roughness: 1, metalness: d.on.includes('METAL') ? 1 : 0, vertexColors: true, ...d.p };
    m = d.physical ? new THREE.MeshPhysicalMaterial(p) : new THREE.MeshStandardMaterial(p);
    m.name = name;
    install(m, d);
    cache.set(name, m);
  }
  return m;
}

/** Private copy for things that need their own uniforms (paint colour, damage...). */
export function matClone(name: MatName, over: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = mat(name).clone();
  install(m, defs[name]);
  m.setValues(over);
  return m;
}

/**
 * Hands the renderer to the texture baker. Must run before the first render, before or after `mat()` calls.
 * Calling it again (new renderer or quality) bakes every known texture anew.
 */
export function initMaterials(renderer: THREE.WebGLRenderer, quality: 'low' | 'medium' | 'high' | 'ultra'): void {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = quality !== 'ultra' && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  low = quality === 'low';
  const scale = software || low || quality === 'medium' ? 0.5 : 1;
  baker = new Baker(renderer, scale, software ? 1 : Math.min(low ? 2 : quality === 'medium' ? 4 : 8, renderer.capabilities.getMaxAnisotropy()));
  noise.value = baker.noise();
  for (const recipe of slots.keys()) pending.add(recipe);
  flush();
}
