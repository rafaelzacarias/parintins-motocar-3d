/**
 * Material registry. Geometry is authored with UVs in METRES (v = height above the base on walls), so
 * every texture has a known physical size. Vertex colours tint the base albedo.
 */
import * as THREE from 'three';

export type MatName =
  // ground
  | 'asphalt' | 'dirt' | 'grass' | 'sand' | 'sidewalk' | 'curb' | 'calcadao' | 'concrete' | 'cobble' | 'roadPaint'
  // walls & roofs
  | 'plaster' | 'plasterOld' | 'brick' | 'tileWall' | 'woodPlank' | 'woodPainted' | 'woodDeck' | 'roofTile' | 'zinc' | 'thatch'
  // hard goods
  | 'metal' | 'metalPaint' | 'chrome' | 'rust' | 'rubber' | 'plastic' | 'carPaint' | 'glass' | 'windowDark' | 'windowLit' | 'lampGlow'
  // soft goods
  | 'fabric' | 'flag' | 'skin' | 'leather' | 'rope' | 'cardboard' | 'matte';

const defs: Record<MatName, [color: number, roughness: number, metalness: number]> = {
  asphalt: [0x5a5a5e, 0.92, 0], dirt: [0xa5623a, 1, 0], grass: [0x5d7f33, 1, 0], sand: [0xd8c093, 1, 0], sidewalk: [0xb3aca0, 0.9, 0],
  curb: [0xc9c4b8, 0.9, 0], calcadao: [0xd8d4c8, 0.75, 0], concrete: [0xa9a59c, 0.9, 0], cobble: [0x8d8578, 0.9, 0], roadPaint: [0xf2efe4, 0.7, 0],
  plaster: [0xffffff, 0.88, 0], plasterOld: [0xf3ede0, 0.94, 0], brick: [0xb5623d, 0.95, 0], tileWall: [0xffffff, 0.3, 0], woodPlank: [0x9a7146, 0.85, 0],
  woodPainted: [0xffffff, 0.7, 0], woodDeck: [0x8a7358, 0.9, 0], roofTile: [0xb9542f, 0.9, 0], zinc: [0xaeb4b8, 0.45, 0.7], thatch: [0xb09258, 1, 0],
  metal: [0xb8bcc2, 0.4, 0.9], metalPaint: [0xffffff, 0.45, 0.15], chrome: [0xe8ecf0, 0.12, 1], rust: [0x8a4a28, 0.9, 0.3], rubber: [0x1b1b1d, 0.9, 0],
  plastic: [0xffffff, 0.4, 0], carPaint: [0xffffff, 0.28, 0.1], glass: [0x9fc4cc, 0.08, 0.1], windowDark: [0x2a3a42, 0.12, 0.3], windowLit: [0xffd9a0, 0.5, 0],
  lampGlow: [0xfff0cc, 0.5, 0], fabric: [0xffffff, 0.95, 0], flag: [0xffffff, 0.9, 0], skin: [0xffffff, 0.65, 0], leather: [0x2a2320, 0.6, 0],
  rope: [0xc9b07a, 1, 0], cardboard: [0xb98d5a, 0.95, 0], matte: [0xffffff, 0.9, 0],
};

const cache = new Map<MatName, THREE.MeshStandardMaterial>();

/** Shared material instance. Never mutate it at a call site; use vertex colours or `matClone`. */
export function mat(name: MatName): THREE.MeshStandardMaterial {
  let m = cache.get(name);
  if (!m) {
    const [color, roughness, metalness] = defs[name];
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true });
    m.name = name;
    if (name === 'glass') Object.assign(m, { transparent: true, opacity: 0.45, depthWrite: false });
    if (name === 'flag' || name === 'fabric') m.side = THREE.DoubleSide;
    if (name === 'windowLit' || name === 'lampGlow') Object.assign(m, { emissive: new THREE.Color(color), emissiveIntensity: 1 });
    cache.set(name, m);
  }
  return m;
}

/** Private copy for things that need their own uniforms (paint colour, damage...). */
export function matClone(name: MatName, over: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const src = mat(name);
  const m = src.clone();
  m.onBeforeCompile = src.onBeforeCompile;
  m.customProgramCacheKey = src.customProgramCacheKey;
  m.setValues(over);
  return m;
}

/** Bakes textures on the GPU. Must run once before the first render. */
export function initMaterials(_renderer: THREE.WebGLRenderer, _quality: 'low' | 'medium' | 'high' | 'ultra'): void {}
