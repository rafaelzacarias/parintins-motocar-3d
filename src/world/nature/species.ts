/** Catalogue of plant kinds: which shapes they use at each distance and how big they are. */
import * as THREE from 'three';
import type { FarKind } from './farTrees';
import { acaiPalm, coconutPalm, imperialPalm } from './palms';
import { bushTrees, canopyTrees, embauba, flamboyant, igapoTree, ipe, mangoTree, samaumas, type Lod, type TreeBuilder } from './trees';
import { banana, bigLeaf, fern, grassTuft, heliconia, lilyRaft, meadowTuft, reedTuft, shrub } from './understory';

export type Role = 'tree' | 'under' | 'grass' | 'water' | 'patch';

export interface Kind {
  build?: TreeBuilder;
  seed: number;
  role: Role;
  /** Radius and height at scale 1, for culling. */
  r: number;
  h: number;
  /** Shared silhouette for the distance; `own` stands for the tree's own shape. */
  far?: FarKind | 'own';
  /** Kinds sharing a reduced shape point to the one that owns it. */
  midOf?: string;
  cast?: boolean;
}

const tree = (build: TreeBuilder, seed: number, r: number, h: number, far: FarKind | 'own', midOf?: string): Kind => ({ build, seed, role: 'tree', r, h, far, midOf, cast: true });
const under = (build: TreeBuilder, seed: number, r: number, h: number, cast = true): Kind => ({ build, seed, role: 'under', r, h, cast });

const table = {
  mango0: tree(mangoTree, 101, 5, 7.8, 'own'),
  mango1: tree(mangoTree, 118, 5, 7.8, 'own'),
  mango2: tree(mangoTree, 135, 5, 7.8, 'own'),
  imperial0: tree(imperialPalm, 201, 3.4, 11.4, 'palm'),
  imperial1: tree(imperialPalm, 218, 3.4, 11.4, 'palm', 'imperial0'),
  coconut0: tree(coconutPalm, 301, 4, 8, 'palm'),
  coconut1: tree(coconutPalm, 318, 4, 8, 'palm', 'coconut0'),
  acai0: tree(acaiPalm, 401, 3.2, 10, 'palm'),
  acai1: tree(acaiPalm, 418, 3.2, 10, 'palm', 'acai0'),
  acai2: tree(acaiPalm, 435, 3.2, 10, 'palm', 'acai0'),
  flamboyant0: tree(flamboyant, 501, 3.4, 4.8, 'bloom'),
  flamboyant1: tree(flamboyant, 518, 3.4, 4.8, 'bloom', 'flamboyant0'),
  ipe0: tree(ipe, 601, 2.6, 6.2, 'bloom'),
  ipe1: tree(ipe, 618, 2.6, 6.2, 'bloom', 'ipe0'),
  canopy0: tree(canopyTrees[0], 701, 6, 18.6, 'round'),
  canopy1: tree(canopyTrees[1], 718, 6.6, 16.4, 'round'),
  canopy2: tree(canopyTrees[2], 735, 5, 20.2, 'round'),
  embauba: tree(embauba, 801, 3.8, 11, 'round'),
  samauma0: tree(samaumas[0], 901, 12.6, 35.5, 'emergent'),
  samauma1: tree(samaumas[1], 918, 11, 32, 'emergent'),
  samauma2: tree(samaumas[0], 935, 12.6, 35.5, 'emergent', 'samauma0'),
  bush0: tree(bushTrees[0], 1001, 2.7, 4.8, 'bush'),
  bush1: tree(bushTrees[1], 1018, 2.5, 3.8, 'bush'),
  bush2: tree(bushTrees[2], 1035, 2.5, 5.8, 'bush', 'bush0'),
  igapo0: tree(igapoTree, 1101, 4.2, 8.4, 'round'),
  igapo1: tree(igapoTree, 1118, 4.2, 8.4, 'round', 'igapo0'),
  banana0: under(banana, 1201, 2.4, 3.8),
  banana1: under(banana, 1218, 2.4, 3.8),
  heliconia0: under(heliconia, 1301, 1.1, 1.9),
  heliconia1: under(heliconia, 1318, 1.1, 1.9),
  fern0: under(fern, 1401, 1.1, 0.8, false),
  fern1: under(fern, 1418, 1.1, 0.8, false),
  bigLeaf0: under(bigLeaf, 1501, 1.3, 1.4),
  bigLeaf1: under(bigLeaf, 1518, 1.3, 1.4),
  shrub0: under(shrub, 1601, 1.1, 1.2),
  shrub1: under(shrub, 1618, 1.1, 1.2),
  grass: { build: grassTuft, seed: 1701, role: 'grass', r: 0.8, h: 0.8, cast: false },
  meadow: { build: meadowTuft, seed: 1718, role: 'grass', r: 0.8, h: 0.8, cast: false },
  reed: { build: reedTuft, seed: 1735, role: 'grass', r: 0.8, h: 1.4, cast: false },
  lily0: { build: lilyRaft, seed: 1801, role: 'water', r: 3.2, h: 0.5, cast: false },
  lily1: { build: lilyRaft, seed: 1818, role: 'water', r: 3.2, h: 0.5, cast: false },
  patch0: { seed: 5, role: 'patch', r: 15, h: 19, cast: false },
  patch1: { seed: 17, role: 'patch', r: 15, h: 19, cast: false },
} satisfies Record<string, Kind>;

export type KindName = keyof typeof table;
export const KINDS: Record<KindName, Kind> = table;
export const KIND_NAMES = Object.keys(table) as KindName[];

export const shapeOf = (k: Kind, lod: Lod): THREE.BufferGeometry => k.build!(k.seed, lod).build();
