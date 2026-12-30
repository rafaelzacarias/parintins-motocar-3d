/** Catalogue of plant kinds: which shapes they use at each distance and how big they are. */
import * as THREE from 'three';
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
  /** Bushes fade out early; giants keep their full shape for longer. */
  size?: 'bush' | 'giant';
  cast?: boolean;
}

const tree = (build: TreeBuilder, seed: number, r: number, h: number, size?: Kind['size']): Kind => ({ build, seed, role: 'tree', r, h, size, cast: true });
const under = (build: TreeBuilder, seed: number, r: number, h: number, cast = true): Kind => ({ build, seed, role: 'under', r, h, cast });

const table = {
  mango0: tree(mangoTree, 101, 5, 7.8),
  mango1: tree(mangoTree, 118, 5, 7.8),
  imperial0: tree(imperialPalm, 201, 3.4, 11.4),
  imperial1: tree(imperialPalm, 218, 3.4, 11.4),
  coconut0: tree(coconutPalm, 301, 4, 8),
  coconut1: tree(coconutPalm, 318, 4, 8),
  acai0: tree(acaiPalm, 401, 3.2, 10),
  acai1: tree(acaiPalm, 418, 3.2, 10),
  flamboyant0: tree(flamboyant, 501, 3.4, 4.8),
  flamboyant1: tree(flamboyant, 518, 3.4, 4.8),
  ipe0: tree(ipe, 601, 2.6, 6.2),
  ipe1: tree(ipe, 618, 2.6, 6.2),
  canopy0: tree(canopyTrees[0], 701, 6, 18.6),
  canopy1: tree(canopyTrees[1], 718, 6.6, 16.4),
  canopy2: tree(canopyTrees[2], 735, 5, 20.2),
  embauba: tree(embauba, 801, 3.8, 11),
  samauma0: tree(samaumas[0], 901, 12.6, 35.5, 'giant'),
  samauma1: tree(samaumas[1], 918, 11, 32, 'giant'),
  bush0: tree(bushTrees[0], 1001, 2.7, 4.8, 'bush'),
  bush1: tree(bushTrees[1], 1018, 2.5, 3.8, 'bush'),
  igapo0: tree(igapoTree, 1101, 4.2, 8.4),
  igapo1: tree(igapoTree, 1118, 4.2, 8.4),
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
