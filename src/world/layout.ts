/**
 * The city plan: a stylised Parintins.
 *
 * A warped street grid gives a planar road graph; its faces become blocks (curb + lots). Landmarks claim
 * whole super-blocks or reserve footprints inside ordinary ones. Pure data, no three.js: it runs in Node
 * for tests and is shared by rendering, physics, AI, GPS and the minimap.
 */
import type { Surface, Team } from '../core/contracts';
import { clamp, headingOf, smoothstep } from '../core/math';
import { hash, Rng } from '../core/rng';
import { driveIns, type DriveIn } from './driveins';
import { SHOPS } from './shops';
import { bankZ, deckHeight, DOCK, gangwayY, isWater, MARKET_FLOOR, orlaZ, QUAY, teamBias, terrainHeight, WATER_Y } from './terrain';

export type P2 = [number, number];

export interface RoadNode {
  id: number;
  x: number;
  z: number;
  edges: number[];
}

export interface RoadEdge {
  id: number;
  a: number;
  b: number;
  name: string;
  width: number;
  surface: Surface;
  /** City streets have curbs and sidewalks; rural ones do not. */
  city: boolean;
  /** Planted median (Av. Amazonas). */
  median: boolean;
  /** Polyline from node a to node b. */
  pts: P2[];
  length: number;
}

export type BlockKind = 'houses' | 'commerce' | 'landmark' | 'park' | 'pitch';

export interface Block {
  id: number;
  kind: BlockKind;
  /** Place id when a landmark owns the whole block. */
  placeId?: string;
  /** Closed outline of the curb (outer edge of the sidewalk). */
  curb: P2[];
  /** Closed outline of the building line (inner edge of the sidewalk). */
  inner: P2[];
  cx: number;
  cz: number;
  /** Bounding box of the curb: minX, minZ, maxX, maxZ */
  bb: [number, number, number, number];
}

export interface Stop {
  x: number;
  z: number;
  /** Direction of travel for a vehicle parked here. */
  heading: number;
}

export type LotKind = 'house' | 'sobrado' | 'shop' | 'vacant';

export interface Lot {
  id: number;
  blockId: number;
  kind: LotKind;
  /** Middle of the front wall, on the building line. */
  x: number;
  z: number;
  /** Direction the facade faces (towards the street). */
  heading: number;
  width: number;
  depth: number;
  edge: number;
  corner: boolean;
  team: Team;
  seed: number;
  /** House number on its street. */
  number: number;
  stop: Stop;
  /** Id of the named shop trading here. */
  shop?: string;
}

export type PlaceKind =
  | 'garage' | 'gasDepot' | 'fuel' | 'market' | 'port' | 'cathedral' | 'arena' | 'curral' | 'warehouse' | 'hospital'
  | 'airport' | 'francesa' | 'park' | 'pitch' | 'food' | 'ice' | 'beach' | 'village' | 'shop';

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  team?: Team;
  /** Footprint centre, size (w along the facade, d away from it) and facing. */
  x: number;
  z: number;
  w: number;
  d: number;
  heading: number;
  y: number;
  stop: Stop;
  /** Mission parking inside the site. The street stop stays available for races and traffic. */
  driveIn?: DriveIn;
}

/** A named shop in an ordinary building (see shops.ts). */
export interface Shop extends Pick<Place, 'id' | 'name' | 'kind' | 'team' | 'x' | 'z'> {
  lot: Lot;
}

export interface TreeSpot {
  x: number;
  z: number;
  kind: 'mango' | 'palm' | 'acai' | 'small' | 'giant';
  scale: number;
  seed: number;
}

/** Utility pole with a lamp arm reaching over the road. `heading` points from the pole to the road. */
export interface PoleSpot {
  x: number;
  z: number;
  heading: number;
  edge: number;
}

/** A lombada or, with a negative rise, its opposite: a valeta, the gutter that carries the rain across a corner. */
export interface Bump {
  x: number;
  z: number;
  /** Direction of travel across it. */
  heading: number;
  /** Extent across the street and along it. */
  width: number;
  length: number;
  /** Height of the middle over the street. */
  rise: number;
}

export interface GroundHit {
  y: number;
  surface: Surface;
  /** 'road' | 'sidewalk' | 'yard' | 'wild' */
  zone: 'road' | 'sidewalk' | 'yard' | 'wild';
}

export const SIDEWALK_W = 2.6;
/** Half of the protected stretch between the two street rehearsal gates. */
export const ENSAIO_END = 18;

/** Local coordinates in the fenced part of a rehearsal block. Across is positive to the right. */
export function rehearsalZone(edge: RoadEdge, x: number, z: number) {
  const p = alongPoly(edge.pts, edge.length / 2);
  const along = (x - p.x) * p.dx + (z - p.z) * p.dz;
  const across = (z - p.z) * p.dx - (x - p.x) * p.dz;
  return { along, across };
}

export const CURB_H = 0.14;
/** Planted median of Av. Amazonas; it stops MEDIAN_GAP metres short of each junction. */
export const MEDIAN_W = 2.4;
export const MEDIAN_GAP = 12;
/** Width reserved along each curb for marked parallel parking. */
export const parkingWidth = (e: RoadEdge) => e.city && e.surface === 'asphalt' && !e.median && e.width >= 11 ? 2.2 : 0;
export const BOUNDS = { minX: -575, maxX: 545, minZ: -62, maxZ: 830 };
const LOMBADA = { rise: 0.09, length: 2.4 };
const VALETA = { rise: -0.11, length: 2.4 };
/** Kerbs turn a corner on this radius. */
export const CORNER_R = 5;

const CX = [-440, -350, -262, -175, -88, 0, 88, 175, 262, 350, 440];
const RZ = [24, 104, 182, 260, 338, 416, 494, 572];

const EW_NAMES = ['Av. Beira-Rio', 'Rua Rui Barbosa', 'Rua Sá Peixoto', 'Rua Jonathas Pedrosa', 'Rua Clarindo Chaves', 'Av. Nações Unidas', 'Rua Paraíba', 'Estrada Odovaldo Novo'];
/** As in the real city, Lindolfo Monteverde runs on the Garantido side and Gomes de Castro past Curral Zeca Xibelão. */
const NS_NAMES = ['Rua da Baixa', 'Rua São José', 'Rua Lindolfo Monteverde', 'Rua Cordovil', 'Rua Faria Neto', 'Av. Amazonas', 'Rua Silva Campos', 'Rua Rio Branco', 'Rua Maués', 'Rua da Francesa', 'Rua Gomes de Castro'];

function warp(x: number, z: number): P2 {
  return [
    x + 11 * Math.sin(z / 88 + 0.7) * smoothstep(88, 300, Math.abs(x)),
    z <= RZ[0] ? orlaZ(x) : z + 15 * Math.sin(x / 165) * (1 - smoothstep(RZ[0], RZ[5], z)),
  ];
}

// ------------------------------------------------------------ geometry helpers

export function polyLength(p: P2[]): number {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return l;
}

/** Point and unit tangent at arc length s along a polyline. */
export function alongPoly(p: P2[], s: number): { x: number; z: number; dx: number; dz: number } {
  for (let i = 1; i < p.length; i++) {
    const dx = p[i][0] - p[i - 1][0];
    const dz = p[i][1] - p[i - 1][1];
    const l = Math.hypot(dx, dz);
    if (s <= l || i === p.length - 1) {
      const t = l > 0 ? clamp(s / l) : 0;
      return { x: p[i - 1][0] + dx * t, z: p[i - 1][1] + dz * t, dx: dx / (l || 1), dz: dz / (l || 1) };
    }
    s -= l;
  }
  return { x: p[0][0], z: p[0][1], dx: 1, dz: 0 };
}

export function pointInPoly(x: number, z: number, poly: P2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Height of a bump `u` metres across the street from its middle and `v` metres along it. */
export function bumpRise(b: Bump, u: number, v: number): number {
  const t = (2 * v) / b.length, side = b.width / 2 - Math.abs(u);
  if (Math.abs(t) >= 1 || side <= 0) return 0;
  // Lombadas slope down to the gutters, valetas run on under the kerb.
  return b.rise * (1 - t * t) * (b.rise > 0 ? Math.min(1, side / 0.35) : 1);
}

const signedArea = (p: P2[]) => {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a / 2;
};

/** Corners of an oriented box: front edge centred at (x, z), extending `d` behind the facade. */
export function lotCorners(l: { x: number; z: number; heading: number; width: number; depth: number }, grow = 0): P2[] {
  const fx = Math.sin(l.heading);
  const fz = Math.cos(l.heading);
  const hw = l.width / 2 + grow;
  const front = grow;
  const back = -l.depth - grow;
  const c = (s: number, f: number): P2 => [l.x + fz * s + fx * f, l.z - fx * s + fz * f];
  return [c(-hw, front), c(hw, front), c(hw, back), c(-hw, back)];
}

function convexOverlap(a: P2[], b: P2[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[(i + 1) % poly.length];
      const nx = z2 - z1;
      const nz = x1 - x2;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of a) { const d = x * nx + z * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const [x, z] of b) { const d = x * nx + z * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      if (a1 <= b0 + 0.02 || b1 <= a0 + 0.02) return false;
    }
  }
  return true;
}

interface OffsetRing {
  pts: P2[];
  corner: boolean[];
}

/** Offsets a closed ring inwards by a per-segment distance and rounds true corners. */
function insetRing(ring: P2[], half: number[], extra: number, radius: number, isNode: boolean[]): OffsetRing {
  const n = ring.length;
  const sgn = Math.sign(signedArea(ring));
  const dir: P2[] = [];
  const nor: P2[] = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % n];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    dir.push([(bx - ax) / l, (bz - az) / l]);
    nor.push([(-(bz - az) / l) * sgn, ((bx - ax) / l) * sgn]);
  }
  const raw: P2[] = [];
  const turn: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n;
    const d0 = half[p] + extra;
    const d1 = half[i] + extra;
    const cross = dir[p][0] * dir[i][1] - dir[p][1] * dir[i][0];
    turn.push(Math.abs(Math.asin(clamp(cross, -1, 1))));
    const ax = ring[i][0] + nor[p][0] * d0;
    const az = ring[i][1] + nor[p][1] * d0;
    if (Math.abs(cross) < 0.06) {
      raw.push([(ax + ring[i][0] + nor[i][0] * d1) / 2, (az + ring[i][1] + nor[i][1] * d1) / 2]);
    } else {
      const bx = ring[i][0] + nor[i][0] * d1;
      const bz = ring[i][1] + nor[i][1] * d1;
      const t = ((bx - ax) * dir[i][1] - (bz - az) * dir[i][0]) / cross;
      raw.push([ax + dir[p][0] * t, az + dir[p][1] * t]);
    }
  }
  const pts: P2[] = [];
  const corner: boolean[] = [];
  for (let i = 0; i < n; i++) {
    if (!isNode[i] || turn[i] < 0.35 || radius <= 0) {
      pts.push(raw[i]);
      corner.push(false);
      continue;
    }
    const a = raw[(i + n - 1) % n];
    const b = raw[(i + 1) % n];
    const v = raw[i];
    const la = Math.hypot(a[0] - v[0], a[1] - v[1]);
    const lb = Math.hypot(b[0] - v[0], b[1] - v[1]);
    const t = Math.min(radius, la * 0.6, lb * 0.6);
    const p0: P2 = [v[0] + ((a[0] - v[0]) / la) * t, v[1] + ((a[1] - v[1]) / la) * t];
    const p2: P2 = [v[0] + ((b[0] - v[0]) / lb) * t, v[1] + ((b[1] - v[1]) / lb) * t];
    const N = 6;
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      const w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u;
      // Rational weight keeps the arc close to circular.
      const w = w0 + w1 * 0.75 + w2;
      pts.push([(p0[0] * w0 + v[0] * w1 * 0.75 + p2[0] * w2) / w, (p0[1] * w0 + v[1] * w1 * 0.75 + p2[1] * w2) / w]);
      corner.push(true);
    }
  }
  return { pts, corner };
}

// ------------------------------------------------------------ places

type PlaceSeed = Omit<Place, 'y' | 'stop'> & { stop?: Stop };

const PLACE_SEEDS: PlaceSeed[] = [
  { id: 'catedral', name: 'Catedral do Carmo', kind: 'cathedral', x: 0, z: 131, w: 40, d: 46, heading: 0, stop: { x: -20, z: 180.2, heading: -Math.PI / 2 } },
  { id: 'bumbodromo', name: 'Bumbódromo', kind: 'arena', x: 0, z: 495, w: 158, d: 138, heading: Math.PI, stop: { x: 22, z: 419.4, heading: Math.PI / 2 } },
  { id: 'curral_garantido', name: 'Cidade Garantido', kind: 'curral', team: 'garantido', x: -350, z: 299, w: 140, d: 52, heading: 0 },
  { id: 'curral_caprichoso', name: 'Curral Zeca Xibelão', kind: 'curral', team: 'caprichoso', x: 350, z: 299, w: 140, d: 52, heading: 0 },
  { id: 'galpao_garantido', name: 'Galpão da Cidade Garantido', kind: 'warehouse', team: 'garantido', x: -218, z: 455, w: 52, d: 40, heading: 0 },
  { id: 'galpao_caprichoso', name: 'Galpão Mestre Jair Mendes', kind: 'warehouse', team: 'caprichoso', x: 218, z: 455, w: 52, d: 40, heading: 0 },
  { id: 'hospital', name: 'Hospital Padre Colombo', kind: 'hospital', x: 218, z: 146, w: 50, d: 34, heading: 0 },
  { id: 'praca_cristo', name: 'Praça Digital', kind: 'park', x: -218, z: 136, w: 64, d: 54, heading: 0 },
  { id: 'praca_bois', name: 'Praça dos Bois', kind: 'park', x: 132, z: 377, w: 64, d: 54, heading: 0 },
  { id: 'campinho', name: 'Campinho da Baixa', kind: 'pitch', x: -306, z: 455, w: 62, d: 44, heading: 0 },
  { id: 'porto', name: 'Porto de Parintins', kind: 'port', x: -170, z: -14, w: 124, d: 30, heading: 0 },
  { id: 'mercado', name: 'Mercado Municipal', kind: 'market', x: 84, z: 6, w: 62, d: 26, heading: 0 },
  { id: 'aeroporto', name: 'Aeroporto Júlio Belém', kind: 'airport', x: -262, z: 640, w: 60, d: 22, heading: Math.PI, stop: { x: -262, z: 619, heading: Math.PI / 2 } },
  { id: 'francesa', name: 'Porto da Francesa', kind: 'francesa', x: 500, z: 143, w: 80, d: 90, heading: -Math.PI / 2, stop: { x: 497, z: 143, heading: 0 } },
  { id: 'cantagalo', name: 'Balneário Cantagalo', kind: 'beach', x: 330, z: 712, w: 60, d: 20, heading: Math.PI, stop: { x: 330, z: 694, heading: Math.PI / 2 } },
  { id: 'oficina', name: 'Oficina do Seu Zeca', kind: 'garage', x: -21.4, z: 222, w: 26, d: 21, heading: Math.PI / 2 },
  { id: 'deposito_gas', name: 'Depósito Boto Gás', kind: 'gasDepot', x: -134, z: 199, w: 30, d: 22, heading: Math.PI },
  { id: 'posto_centro', name: 'Posto Tucunaré', kind: 'fuel', x: 21.9, z: 300, w: 32, d: 22, heading: -Math.PI / 2 },
  { id: 'posto_baixa', name: 'Posto Boiúna', kind: 'fuel', x: -308, z: 199, w: 32, d: 22, heading: Math.PI },
  { id: 'posto_francesa', name: 'Posto Jaraqui', kind: 'fuel', x: 306, z: 377, w: 32, d: 22, heading: Math.PI },
  { id: 'peixaria', name: 'Peixaria da Dona Socorro', kind: 'food', x: 132, z: 50, w: 15, d: 14, heading: Math.PI },
  { id: 'tacaca', name: 'Tacacá da Tia Nazaré', kind: 'food', x: -132, z: 399, w: 14, d: 14, heading: 0 },
  { id: 'acaiteria', name: 'Açaí do Mano', kind: 'food', x: 218, z: 320, w: 14, d: 14, heading: 0 },
  { id: 'kikao', name: 'Kikão do Bodó', kind: 'food', x: -306, z: 85, w: 14, d: 14, heading: 0 },
  { id: 'gelo', name: 'Gelo Iceberg do Norte', kind: 'ice', x: -306, z: 26, w: 24, d: 18, heading: Math.PI },
  // Farming communities on the dirt roads south of town.
  { id: 'aninga', name: 'Comunidade do Aninga', kind: 'village', x: -524, z: 700, w: 34, d: 20, heading: Math.PI / 2 },
  { id: 'parananema', name: 'Comunidade do Parananema', kind: 'village', x: -124, z: 799, w: 34, d: 20, heading: Math.PI },
  { id: 'macurany', name: 'Comunidade do Macurany', kind: 'village', x: 137.5, z: 714.8, w: 34, d: 20, heading: 3.68 },
];

/** Grid cells wholly owned by a landmark, keyed "i,j" (column, row). */
const CELL_OWNER: Record<string, string> = {
  '4,1': 'catedral', '5,1': 'catedral',
  '4,5': 'bumbodromo', '5,5': 'bumbodromo', '4,6': 'bumbodromo', '5,6': 'bumbodromo',
  '0,3': 'curral_garantido', '1,3': 'curral_garantido',
  '8,3': 'curral_caprichoso', '9,3': 'curral_caprichoso',
  '2,5': 'galpao_garantido', '7,5': 'galpao_caprichoso',
  '7,1': 'hospital', '2,1': 'praca_cristo', '6,4': 'praca_bois', '1,5': 'campinho',
};

/** Edges removed to merge cells into super-blocks. "h i j" = east-west edge from column i, "v i j" = north-south. */
const REMOVED = new Set(['v 5 1', 'v 5 5', 'v 5 6', 'h 4 6', 'h 5 6', 'v 1 3', 'v 9 3']);

// ------------------------------------------------------------ layout

export interface RoutePoint {
  x: number;
  z: number;
  /** Off the public road; no lane offset in an aisle or on a narrow gangway. */
  driveIn?: boolean;
}

export interface Route {
  points: RoutePoint[];
  length: number;
}

export class Layout {
  /** Temporary local activity. A closed block is still accessible to its residents. */
  streetEvent: {
    kind: 'rehearsal' | 'procession' | 'boat' | 'football' | 'heat' | 'friday';
    x: number;
    z: number;
    edge?: number;
    team?: Team;
  } | null = null;
  nodes: RoadNode[] = [];
  edges: RoadEdge[] = [];
  blocks: Block[] = [];
  lots: Lot[] = [];
  places: Place[] = [];
  shops: Shop[] = [];
  trees: TreeSpot[] = [];
  poles: PoleSpot[] = [];
  readonly rehearsalEdges = new Set<number>();
  /** Sidewalk spots where passengers wait. */
  hails: (Stop & { px: number; pz: number })[] = [];
  bumps: Bump[] = [];
  private placeMap = new Map<string, Place>();
  private drives: DriveIn[];
  private edgeGrid = new Map<number, number[]>();
  private blockGrid = new Map<number, number[]>();
  private bumpGrid = new Map<number, Bump[]>();
  private static CELL = 24;

  constructor(public seed = 1913) {
    this.buildRoads();
    this.indexEdges();
    this.buildBlocks();
    this.buildPlaces(PLACE_SEEDS);
    for (const place of this.places) if (place.kind === 'curral') {
      this.rehearsalEdges.add(this.nearestEdge(place.stop.x, place.stop.z).edge);
    }
    this.buildLots();
    this.buildStreetSlots();
    this.addParish();
    this.nameShops();
    this.buildBumps();
    this.drives = driveIns(this);
  }

  place(id: string): Place {
    const p = this.placeMap.get(id);
    if (!p) throw new Error(`Unknown place ${id}`);
    return p;
  }

  // ---- roads

  private addNode(x: number, z: number): number {
    this.nodes.push({ id: this.nodes.length, x, z, edges: [] });
    return this.nodes.length - 1;
  }

  private addEdge(a: number, b: number, o: { name: string; width: number; surface?: Surface; city?: boolean; median?: boolean; pts?: P2[] }): RoadEdge {
    const A = this.nodes[a];
    const B = this.nodes[b];
    const pts: P2[] = o.pts ?? [[A.x, A.z], [B.x, B.z]];
    const e: RoadEdge = {
      id: this.edges.length, a, b, name: o.name, width: o.width, surface: o.surface ?? 'asphalt',
      city: o.city ?? true, median: o.median ?? false, pts, length: polyLength(pts),
    };
    this.edges.push(e);
    A.edges.push(e.id);
    B.edges.push(e.id);
    return e;
  }

  private buildRoads() {
    const grid: number[][] = [];
    for (let j = 0; j < RZ.length; j++) {
      grid.push([]);
      for (let i = 0; i < CX.length; i++) {
        if (i === 5 && j === 6) {
          grid[j].push(-1);
          continue;
        }
        const [x, z] = warp(CX[i], RZ[j]);
        grid[j].push(this.addNode(x, z));
      }
    }
    const T = [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1];
    const line = (x0: number, z0: number, x1: number, z1: number) => T.map((t) => warp(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t));

    for (let j = 0; j < RZ.length; j++) {
      for (let i = 0; i < CX.length - 1; i++) {
        if (REMOVED.has(`h ${i} ${j}`)) continue;
        const outskirts = (i <= 1 && (j === 1 || j === 2)) || (j === 6 && (i <= 1 || i >= 8));
        this.addEdge(grid[j][i], grid[j][i + 1], {
          name: EW_NAMES[j],
          width: j === 0 ? 11 : j === 5 ? 12 : j === 3 ? 9 : 8,
          surface: outskirts ? 'dirt' : 'asphalt',
          pts: line(CX[i], RZ[j], CX[i + 1], RZ[j]),
        });
      }
    }
    for (let i = 0; i < CX.length; i++) {
      for (let j = 0; j < RZ.length - 1; j++) {
        if (REMOVED.has(`v ${i} ${j}`)) continue;
        const main = i === 5 && j >= 2;
        this.addEdge(grid[j][i], grid[j + 1][i], {
          name: NS_NAMES[i],
          width: main ? 17 : i === 0 || i === 10 ? 9 : 8,
          surface: (i === 1 && j <= 1) || (i === 9 && j === 6) || (i === 0 && j === 6) ? 'dirt' : 'asphalt',
          median: main,
          pts: line(CX[i], RZ[j], CX[i], RZ[j + 1]),
        });
      }
    }

    const curve = (...p: P2[]): P2[] => {
      // Catmull-Rom through the control points for soft rural bends.
      const out: P2[] = [];
      for (let i = 0; i < p.length - 1; i++) {
        const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
        for (let k = 0; k < 7; k++) {
          const t = k / 7, t2 = t * t, t3 = t2 * t;
          const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
          out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
        }
      }
      out.push(p[p.length - 1]);
      return out;
    };
    const at = (n: number): P2 => [this.nodes[n].x, this.nodes[n].z];
    const rural = (a: number, b: number, name: string, mid: P2[], width = 7.5, surface: Surface = 'dirt') =>
      this.addEdge(a, b, { name, width, surface, city: false, pts: curve(at(a), ...mid, at(b)) });

    // Outer dirt loop around the airfield.
    const w1 = this.addNode(-498, 660);
    const w2 = this.addNode(-470, 742);
    const w3 = this.addNode(-210, 768);
    const w4 = this.addNode(76, 722);
    const e1 = this.addNode(182, 664);
    rural(grid[7][0], w1, 'Ramal do Aninga', [[-470, 610]]);
    rural(w1, w2, 'Ramal do Aninga', [[-506, 706]]);
    rural(w2, w3, 'Ramal do Aninga', [[-400, 776], [-300, 762]]);
    rural(w3, w4, 'Estrada do Macurany', [[-120, 782], [-10, 752]]);
    rural(w4, e1, 'Estrada do Macurany', [[130, 700]]);
    rural(e1, grid[7][6], 'Estrada do Macurany', [[128, 624]]);

    // Lake road.
    const l1 = this.addNode(292, 690);
    const l2 = this.addNode(438, 664);
    rural(grid[7][8], l1, 'Estrada do Cantagalo', [[266, 628]]);
    rural(e1, l1, 'Estrada do Cantagalo', [[236, 684]]);
    rural(l1, l2, 'Estrada do Cantagalo', [[366, 694]]);
    rural(l2, grid[7][10], 'Estrada do Cantagalo', [[458, 616]]);

    // Airport: forecourt road plus the runway itself.
    const ap = this.addNode(-262, 619);
    const r0 = this.addNode(-150, 690);
    const r1 = this.addNode(30, 690);
    const r2 = this.addNode(-440, 690);
    rural(grid[7][2], ap, 'Acesso ao Aeroporto', [], 8, 'asphalt');
    rural(ap, r0, 'Pátio do Aeroporto', [[-206, 621], [-164, 650]], 9, 'asphalt');
    rural(r0, r1, 'Pista de Pouso', [], 24, 'asphalt');
    rural(r2, r0, 'Pista de Pouso', [], 24, 'asphalt');
    rural(r1, w4, 'Ramal da Pista', [[56, 700]]);
    rural(w1, r2, 'Ramal da Pista', [[-470, 676]]);

    // Stilt village boardwalk over the Francesa lagoon.
    const f1 = this.addNode(496, 104);
    const f2 = this.addNode(496, 184);
    const walk = { name: 'Trapiche da Francesa', width: 6, surface: 'wood' as Surface, city: false };
    this.addEdge(grid[1][10], f1, walk);
    this.addEdge(f1, f2, walk);
    this.addEdge(f2, grid[2][10], walk);

    // Port ramp down to the floating dock.
    const p1 = this.addNode(-170, -8);
    this.addEdge(grid[0][3], p1, { name: 'Rampa do Porto', width: 12, surface: 'concrete', city: false });
  }

  private key(cx: number, cz: number) {
    return (cx + 512) * 1024 + (cz + 512);
  }

  private indexEdges() {
    const C = Layout.CELL;
    for (const e of this.edges) {
      const seen = new Set<number>();
      for (let s = 0; s <= e.length; s += 6) {
        const p = alongPoly(e.pts, s);
        const cx = Math.floor(p.x / C), cz = Math.floor(p.z / C);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) seen.add(this.key(cx + i, cz + j));
      }
      for (const k of seen) {
        const a = this.edgeGrid.get(k);
        if (a) a.push(e.id);
        else this.edgeGrid.set(k, [e.id]);
      }
    }
  }

  // ---- blocks

  private buildBlocks() {
    const city = new Set(this.edges.filter((e) => e.city).map((e) => e.id));
    // Outgoing half-edges sorted by angle at each node.
    const out = this.nodes.map((n) =>
      n.edges
        .filter((id) => city.has(id))
        .map((id) => {
          const e = this.edges[id];
          const fwd = e.a === n.id;
          const p = fwd ? e.pts : [...e.pts].reverse();
          return { id, fwd, to: fwd ? e.b : e.a, ang: Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]), pts: p };
        })
        .sort((a, b) => a.ang - b.ang),
    );
    const used = new Set<string>();
    for (const n of this.nodes) {
      for (const start of out[n.id]) {
        if (used.has(`${n.id}:${start.id}`)) continue;
        const ring: P2[] = [];
        const half: number[] = [];
        const isNode: boolean[] = [];
        let u = n.id;
        let h = start;
        for (let guard = 0; guard < 200; guard++) {
          const k = `${u}:${h.id}`;
          if (used.has(k)) break;
          used.add(k);
          const e = this.edges[h.id];
          for (let i = 0; i < h.pts.length - 1; i++) {
            ring.push(h.pts[i]);
            half.push(e.width / 2);
            isNode.push(i === 0);
          }
          const v = h.to;
          const list = out[v];
          const back = list.findIndex((o) => o.id === h.id);
          h = list[(back + 1) % list.length];
          u = v;
        }
        const area = signedArea(ring);
        // The outer face winds the other way round and is enormous.
        if (ring.length < 8 || Math.abs(area) > 60000 || area > 0) continue;
        this.addBlock(ring, half, isNode);
      }
    }
  }

  private addBlock(ring: P2[], half: number[], isNode: boolean[]) {
    const curb = insetRing(ring, half, 0, CORNER_R, isNode);
    const inner = insetRing(ring, half, SIDEWALK_W, 2.6, isNode);
    let cx = 0, cz = 0;
    for (const [x, z] of ring) { cx += x; cz += z; }
    cx /= ring.length;
    cz /= ring.length;
    const xs = curb.pts.map((p) => p[0]);
    const zs = curb.pts.map((p) => p[1]);
    let i = 0, j = 0;
    while (i < CX.length - 2 && cx > CX[i + 1]) i++;
    while (j < RZ.length - 2 && cz > RZ[j + 1]) j++;
    const placeId = CELL_OWNER[`${i},${j}`];
    const central = Math.abs(i - 4.5) <= 2 && j <= 4;
    const kind: BlockKind = placeId
      ? placeId.startsWith('praca') ? 'park' : placeId === 'campinho' ? 'pitch' : 'landmark'
      : central || j === 0 ? 'commerce' : 'houses';
    const b: Block = {
      id: this.blocks.length, kind, placeId, curb: curb.pts, inner: inner.pts, cx, cz,
      bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
    };
    this.blocks.push(b);
    const C = Layout.CELL;
    for (let gx = Math.floor(b.bb[0] / C); gx <= Math.floor(b.bb[2] / C); gx++) {
      for (let gz = Math.floor(b.bb[1] / C); gz <= Math.floor(b.bb[3] / C); gz++) {
        const k = this.key(gx, gz);
        const a = this.blockGrid.get(k);
        if (a) a.push(b.id);
        else this.blockGrid.set(k, [b.id]);
      }
    }
  }

  // ---- places and lots

  private buildPlaces(seeds: PlaceSeed[]) {
    for (const s of seeds) {
      const p: Place = { ...s, y: 0, stop: s.stop ?? { x: 0, z: 0, heading: 0 } };
      // Ordinary street-front places slide so the facade sits exactly on the building line.
      if (!s.stop) {
        const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
        const hit = this.nearestEdge(p.x + fx * (p.d / 2 + 6), p.z + fz * (p.d / 2 + 6));
        const e = this.edges[hit.edge];
        const riverside = p.kind === 'port' || p.kind === 'market';
        const owned = Object.values(CELL_OWNER).includes(p.id);
        if (!owned && !riverside) {
          const want = e.width / 2 + SIDEWALK_W + 0.3 + p.d / 2;
          p.x = hit.x - fx * want;
          p.z = hit.z - fz * want;
          // Follow the street's slight bend.
          const out = headingOf(-(hit.dz), hit.dx);
          p.heading = Math.cos(out - p.heading) > 0 ? out : out + Math.PI;
        }
        p.stop = this.roadStop(hit.x, hit.z, hit.dx, hit.dz, e.width, p.x, p.z);
      }
      p.y = terrainHeight(p.x, p.z);
      this.places.push(p);
      this.placeMap.set(p.id, p);
    }
  }

  /** Redevelop only this frontage, without rerolling the seeded lots and street furniture beyond it. */
  private addParish() {
    this.buildPlaces([{ id: 'sao_jose', name: 'Igreja de São José Operário', kind: 'cathedral', x: -309, z: 398, w: 21, d: 20, heading: 0 }]);
    const p = this.place('sao_jose');
    const site = lotCorners({ x: p.x, z: p.z + p.d / 2, heading: p.heading, width: p.w, depth: p.d }, 0.6);
    this.lots = this.lots.filter((l) => !convexOverlap(lotCorners(l), site));
    this.trees = this.trees.filter((t) => !pointInPoly(t.x, t.z, site) && Math.hypot(t.x - p.stop.x, t.z - p.stop.z) >= 13);
    this.hails = this.hails.filter((h) => Math.hypot(h.px - p.stop.x, h.pz - p.stop.z) >= 16);
  }

  /** Parking spot by the curb on the side of the road nearest to (px, pz), respecting right-hand traffic. */
  private roadStop(x: number, z: number, dx: number, dz: number, width: number, px: number, pz: number): Stop {
    const side = -dz * (px - x) + dx * (pz - z) > 0 ? 1 : -1; // +1: target is on the right of travel direction
    const off = width / 2 - 2;
    return { x: x - dz * side * off, z: z + dx * side * off, heading: side > 0 ? headingOf(dx, dz) : headingOf(-dx, -dz) };
  }

  private buildLots() {
    const rng = new Rng(this.seed);
    for (const b of this.blocks) {
      if (b.kind !== 'houses' && b.kind !== 'commerce') continue;
      const taken: P2[][] = this.places
        .filter((p) => Math.abs(p.x - b.cx) < 80 && Math.abs(p.z - b.cz) < 80)
        .map((p) => lotCorners({ x: p.x + Math.sin(p.heading) * (p.d / 2), z: p.z + Math.cos(p.heading) * (p.d / 2), heading: p.heading, width: p.w, depth: p.d }, 0.6));
      const n = b.inner.length;
      const sgn = Math.sign(signedArea(b.inner));
      // Split the ring into sides at sharp turns.
      const sides: P2[][] = [];
      let cur: P2[] = [];
      const ang = (i: number) => {
        const a = b.inner[i % n], c = b.inner[(i + 1) % n];
        return Math.atan2(c[1] - a[1], c[0] - a[0]);
      };
      let startI = 0;
      for (let i = 0; i < n; i++) if (Math.abs(Math.sin(ang(i) - ang(i + n - 1))) > 0.12) { startI = i; break; }
      for (let q = 0; q <= n; q++) {
        const i = (startI + q) % n;
        cur.push(b.inner[i]);
        if (q > 0 && Math.abs(Math.sin(ang(i) - ang(i + n - 1))) > 0.12) {
          if (polyLength(cur) > 14) sides.push(cur);
          cur = [b.inner[i]];
        }
      }
      if (polyLength(cur) > 14) sides.push(cur);
      sides.sort((p, q) => polyLength(q) - polyLength(p));

      for (const side of sides) {
        const L = polyLength(side);
        let s = 0.3;
        while (s < L - 6) {
          const commerce = b.kind === 'commerce';
          let w = commerce ? rng.range(8.5, 15) : rng.range(7.5, 12.5);
          if (L - s - w < 6.5) w = L - s - 0.3;
          if (w > 17) w = w / 2;
          const p = alongPoly(side, s + w / 2);
          // Outward normal of the block outline.
          const nx = p.dz * sgn, nz = -p.dx * sgn;
          const heading = headingOf(nx, nz);
          const depth = Math.min(rng.range(12, commerce ? 20 : 17), 25);
          const cand = { x: p.x, z: p.z, heading, width: w - 0.12, depth };
          const poly = lotCorners(cand);
          s += w;
          if (taken.some((t) => convexOverlap(poly, t))) {
            s -= w * 0.75;
            if (w > 9.5) s += w * 0.4;
            continue;
          }
          taken.push(poly);
          const hit = this.nearestEdge(p.x + nx * 5, p.z + nz * 5);
          const e = this.edges[hit.edge];
          const red = clamp(0.5 - teamBias(p.x) * 0.42, 0.06, 0.94);
          const r = rng.next();
          const kind: LotKind = r < (commerce ? 0.03 : 0.07) ? 'vacant' : commerce ? (r < 0.62 ? 'shop' : r < 0.86 ? 'sobrado' : 'house') : r < 0.2 ? 'sobrado' : r < 0.3 ? 'shop' : 'house';
          const corner = s - w < 1 || s > L - 3;
          this.lots.push({
            id: this.lots.length, blockId: b.id, kind, ...cand, edge: hit.edge, corner,
            team: rng.next() < red ? 'garantido' : 'caprichoso', seed: rng.int(1, 1e9),
            number: Math.round((hit.s + (hit.side > 0 ? 0 : 1)) * 2 + 100) , stop: this.roadStop(hit.x, hit.z, hit.dx, hit.dz, e.width, p.x, p.z),
          });
        }
      }
    }
  }

  /** Hands the names of SHOPS to shops that already exist, so the rest of the city never notices. */
  private nameShops() {
    for (const { id, name, x, z, kind } of SHOPS) {
      let lot: Lot | null = null, best = Infinity;
      for (const l of this.lots) {
        const d = Math.hypot(l.x - x, l.z - z);
        if (l.kind === 'shop' && !l.shop && d < best) {
          best = d;
          lot = l;
        }
      }
      if (!lot) continue;
      lot.shop = id;
      this.shops.push({ id, name, kind: kind ?? 'food', x: lot.x - Math.sin(lot.heading) * (lot.depth / 2), z: lot.z - Math.cos(lot.heading) * (lot.depth / 2), lot });
    }
  }

  // ---- street furniture slots

  private buildStreetSlots() {
    const rng = new Rng(this.seed + 7);
    const nearPlaceStop = (x: number, z: number, r: number) => this.places.some((p) => Math.hypot(p.stop.x - x, p.stop.z - z) < r);
    for (const e of this.edges) {
      if (!e.city) continue;
      const poleSide = rng.sign();
      const rehearsal = this.rehearsalEdges.has(e.id);
      const place = (s: number, side: number, margin = 0.55) => {
        const p = alongPoly(e.pts, s);
        const off = e.width / 2 + margin;
        return { x: p.x - p.dz * side * off, z: p.z + p.dx * side * off, p };
      };
      const n = Math.max(1, Math.round((e.length - 24) / 30));
      for (let i = 0; i <= n; i++) {
        const s = 12 + ((e.length - 24) * i) / n;
        const q = place(s, poleSide, rehearsal ? SIDEWALK_W - 0.3 : 0.55);
        this.poles.push({ x: q.x, z: q.z, heading: headingOf(q.p.dz * poleSide, -q.p.dx * poleSide), edge: e.id });
      }
      if (e.median) {
        for (let s = 14; s < e.length - 12; s += 15) {
          const p = alongPoly(e.pts, s);
          this.trees.push({ x: p.x, z: p.z, kind: 'palm', scale: rng.range(0.95, 1.2), seed: rng.int(1, 1e9) });
        }
      }
      for (const side of [-1, 1]) {
        for (let s = 16 + rng.range(0, 8); s < e.length - 14; s += rng.range(15, 30)) {
          if (side === poleSide && Math.abs(((s - 12) % ((e.length - 24) / n)) - (e.length - 24) / n / 2) > ((e.length - 24) / n) * 0.3) continue;
          const q = place(s, side);
          if (nearPlaceStop(q.x, q.z, 13) || rng.chance(e.surface === 'dirt' ? 0.35 : 0.25)) continue;
          const tree: TreeSpot = { x: q.x, z: q.z, kind: rng.chance(0.5) ? 'small' : rng.chance(0.6) ? 'mango' : 'palm', scale: rng.range(0.75, 1.1), seed: rng.int(1, 1e9) };
          if (!rehearsal || Math.abs(s - e.length / 2) > ENSAIO_END + 7) this.trees.push(tree);
        }
        if (e.length > 40 && rng.chance(0.75)) {
          const s = rng.range(18, e.length - 18);
          const p = alongPoly(e.pts, s);
          const o2 = e.width / 2 + 1.3;
          const px = p.x - p.dz * side * o2, pz = p.z + p.dx * side * o2;
          if (!nearPlaceStop(px, pz, 16)) this.hails.push({ ...this.roadStop(p.x, p.z, p.dx, p.dz, e.width, px, pz), px, pz });
        }
      }
    }
    // Backyard trees fill the block interiors.
    for (const b of this.blocks) {
      if (b.kind !== 'houses' && b.kind !== 'commerce') continue;
      const lots = this.lots.filter((l) => l.blockId === b.id && l.kind !== 'vacant').map((l) => lotCorners(l, 1.2));
      const places = this.places.map((p) => lotCorners({ x: p.x + Math.sin(p.heading) * (p.d / 2), z: p.z + Math.cos(p.heading) * (p.d / 2), heading: p.heading, width: p.w, depth: p.d }, 1.5));
      for (let k = 0; k < 14; k++) {
        const x = rng.range(b.bb[0] + 8, b.bb[2] - 8);
        const z = rng.range(b.bb[1] + 8, b.bb[3] - 8);
        if (!pointInPoly(x, z, b.inner) || lots.some((l) => pointInPoly(x, z, l)) || places.some((l) => pointInPoly(x, z, l))) continue;
        this.trees.push({ x, z, kind: rng.pick(['mango', 'mango', 'acai', 'palm', 'small'] as const), scale: rng.range(0.9, 1.35), seed: rng.int(1, 1e9) });
      }
    }
  }

  // ---- lombadas and valetas

  /**
   * Most blocks have a lombada halfway along, many corners a valeta across the street that gives way. Av. Amazonas has
   * neither: it is the route of the parade.
   */
  private buildBumps() {
    const rng = new Rng(this.seed + 61);
    const paved = (e: RoadEdge) => e.city && e.surface === 'asphalt' && !e.median;
    for (const e of this.edges) {
      if (!paved(e) || e.length < 60) continue;
      const q = alongPoly(e.pts, e.length * rng.range(0.42, 0.58));
      // Room for whoever pulls up at a landmark, and for its driveway.
      const busy = this.places.some((p) => Math.hypot(p.stop.x - q.x, p.stop.z - q.z) < clamp(p.w / 2 + 4, 14, 20));
      if (rng.chance(0.8) && !busy) this.addBump({ ...LOMBADA, x: q.x, z: q.z, heading: headingOf(q.dx, q.dz), width: e.width - 0.6 });
    }
    for (const n of this.nodes) {
      const legs = n.edges.map((id) => this.edges[id]).filter((e) => e.city).map((e) => ({ e, d: leaving(e, n) }));
      if (legs.length < 3 || hash(n.id, 11) > 0.6) continue;
      for (const { e, d } of legs) {
        const across = legs.filter((o) => Math.abs(o.d[0] * d[0] + o.d[1] * d[1]) < 0.7);
        if (across.length !== 2 || !paved(e) || across.some((o) => o.e.surface !== 'asphalt')) continue;
        const [p, q] = across, wide = Math.max(p.e.width, q.e.width);
        // The side street is the one that ends at a T, else the narrower one.
        if (legs.length > 3 && (e.width > wide || (e.width === wide && !this.yields(e, n)))) continue;
        // Parallel to the kerb of the street it opens into, just outside its lanes.
        let nx = p.d[1] - q.d[1], nz = q.d[0] - p.d[0];
        const l = Math.hypot(nx, nz) * Math.sign(nx * d[0] + nz * d[1]);
        nx /= l;
        nz /= l;
        const s = (wide / 2 + VALETA.length / 2 + 0.15) / (nx * d[0] + nz * d[1]);
        const x = n.x + d[0] * s, z = n.z + d[1] * s, reach = e.width / 2 + CORNER_R - 1.5;
        if (this.places.some((o) => Math.hypot(o.stop.x - x, o.stop.z - z) < 8)) continue;
        if (this.blockAt(x + nz * reach, z - nx * reach) && this.blockAt(x - nz * reach, z + nx * reach)) this.addBump({ ...VALETA, x, z, heading: headingOf(nx, nz), width: e.width + 2 * CORNER_R });
      }
    }
  }

  private addBump(b: Bump) {
    const C = Layout.CELL, r = Math.hypot(b.width, b.length) / 2;
    this.bumps.push(b);
    for (let i = Math.floor((b.x - r) / C); i <= Math.floor((b.x + r) / C); i++) for (let j = Math.floor((b.z - r) / C); j <= Math.floor((b.z + r) / C); j++) {
      const k = this.key(i, j), a = this.bumpGrid.get(k);
      if (a) a.push(b);
      else this.bumpGrid.set(k, [b]);
    }
  }

  /** The bump at a point of the carriageway: its height there, and how steeply it climbs in the direction of its heading. */
  bumpAt(x: number, z: number): { bump: Bump; rise: number; slope: number } | null {
    for (const bump of this.bumpGrid.get(this.key(Math.floor(x / Layout.CELL), Math.floor(z / Layout.CELL))) ?? []) {
      const fx = Math.sin(bump.heading), fz = Math.cos(bump.heading), dx = x - bump.x, dz = z - bump.z;
      const u = dz * fx - dx * fz, v = dx * fx + dz * fz, rise = bumpRise(bump, u, v);
      if (rise && !this.blockAt(x, z)) return { bump, rise, slope: (-8 * bump.rise * v) / bump.length ** 2 };
    }
    return null;
  }

  // ---- queries

  /** Whether a street gives way at a junction: to a wider one, or to whichever of two equals is luckier. */
  yields(e: RoadEdge, n: RoadNode): boolean {
    const big = Math.max(...n.edges.map((id) => this.edges[id]).filter((o) => o.id === e.id || (o.city && o.length > 4)).map((o) => o.width));
    return big > e.width || (hash(n.id, 7) < 0.6) === (Math.abs(leaving(e, n)[1]) > 0.7);
  }

  /** Closest point on the road network. `side` is +1 when the query lies right of the a->b direction. */
  nearestEdge(x: number, z: number, filter?: (e: RoadEdge) => boolean): { edge: number; x: number; z: number; dx: number; dz: number; s: number; d: number; side: number } {
    const C = Layout.CELL;
    const gx = Math.floor(x / C), gz = Math.floor(z / C);
    let best = { edge: -1, x, z, dx: 1, dz: 0, s: 0, d: Infinity, side: 1 };
    for (let ring = 0; ring < 14; ring++) {
      const ids = new Set<number>();
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        for (const id of this.edgeGrid.get(this.key(gx + i, gz + j)) ?? []) ids.add(id);
      }
      for (const id of ids) {
        const e = this.edges[id];
        if (filter && !filter(e)) continue;
        let acc = 0;
        for (let i = 1; i < e.pts.length; i++) {
          const q = closestOnSeg(x, z, e.pts[i - 1], e.pts[i]);
          if (q.d < best.d) best = { edge: id, x: q.x, z: q.z, dx: q.dx, dz: q.dz, s: acc + q.t * q.l, d: q.d, side: -q.dz * (x - q.x) + q.dx * (z - q.z) >= 0 ? 1 : -1 };
          acc += q.l;
        }
      }
      if (best.edge >= 0 && best.d < ring * C) break;
    }
    return best;
  }

  blockAt(x: number, z: number): Block | null {
    const C = Layout.CELL;
    for (const id of this.blockGrid.get(this.key(Math.floor(x / C), Math.floor(z / C))) ?? []) {
      const b = this.blocks[id];
      if (x > b.bb[0] && x < b.bb[2] && z > b.bb[1] && z < b.bb[3] && pointInPoly(x, z, b.curb)) return b;
    }
    return null;
  }

  /** Walking surface, including the structures used for mission stops. */
  groundAt(x: number, z: number): GroundHit {
    if (z < -25) {
      const p = this.place('porto'), dx = x - p.x;
      if (dx >= DOCK.x0 && dx <= DOCK.x1 && z >= DOCK.z0 && z <= DOCK.z1) {
        return { y: WATER_Y + DOCK.top, surface: 'wood', zone: 'road' };
      }
      if (Math.abs(dx) <= DOCK.halfRamp && z > DOCK.z1 && z <= bankZ(p.x) - QUAY + 0.5) {
        const base = p.y + CURB_H;
        return { y: base + gangwayY(z, bankZ(p.x) - QUAY, WATER_Y - base), surface: 'wood', zone: 'road' };
      }
    }
    if (z >= -7 && z <= 18.4 && Math.abs(x - this.place('mercado').x) < 30) {
      return { y: this.place('mercado').y + CURB_H + MARKET_FLOOR, surface: 'concrete', zone: 'yard' };
    }
    const h = terrainHeight(x, z);
    const b = this.blockAt(x, z);
    if (b) {
      const inner = pointInPoly(x, z, b.inner);
      const soft = inner && (b.kind === 'houses' || b.kind === 'pitch' || b.kind === 'park');
      return { y: h + CURB_H, surface: soft ? (b.kind === 'pitch' ? 'dirt' : 'grass') : 'concrete', zone: inner ? 'yard' : 'sidewalk' };
    }
    const bump = this.bumpAt(x, z);
    if (bump) return { y: h + bump.rise, surface: bump.rise < 0 ? 'concrete' : 'asphalt', zone: 'road' };
    const n = this.nearestEdge(x, z);
    if (n.edge >= 0 && n.d <= this.edges[n.edge].width / 2 + 0.4) {
      const s = this.edges[n.edge].surface;
      return { y: s === 'wood' ? deckHeight(x, z) : h, surface: s, zone: 'road' };
    }
    if (z < orlaZ(x) && z > bankZ(x) - QUAY && x > CX[0] - 20 && x < CX[10] + 20) {
      return { y: terrainHeight(x, Math.max(z, bankZ(x) + 0.05)) + CURB_H, surface: 'concrete', zone: 'sidewalk' };
    }
    return { y: h, surface: h < -0.1 ? 'water' : h < 1.6 ? 'sand' : 'grass', zone: 'wild' };
  }

  /** True when a disc is clear of roads, blocks and water: use it to scatter forest. */
  isWild(x: number, z: number, r = 2): boolean {
    if (isWater(x, z) || this.blockAt(x, z)) return false;
    const n = this.nearestEdge(x, z);
    return n.edge < 0 || n.d > this.edges[n.edge].width / 2 + r;
  }

  /** Distance from the centre line to the middle of the right-hand lane. */
  laneOffset(e: RoadEdge): number {
    return e.median ? e.width / 4 + MEDIAN_W / 4 : (e.width / 2 - parkingWidth(e)) / 2;
  }

  streetName(x: number, z: number): string {
    const n = this.nearestEdge(x, z);
    return n.edge >= 0 ? this.edges[n.edge].name : '';
  }

  /** Name of the shop, or street and number. */
  lotAddress(l: Lot): string {
    return this.shops.find((s) => s.lot === l)?.name ?? `${this.edges[l.edge].name}, ${l.number}`;
  }

  /** Connect an interior position to the street through its own entrance, never through a side wall. */
  private approach(x: number, z: number) {
    for (const { path } of this.drives) {
      const entry = path[0];
      if (Math.hypot(x - entry.x, z - entry.z) < 8) continue;
      let best = 6, segment = 0;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const dx = b.x - a.x, dz = b.z - a.z;
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
        const d = Math.hypot(a.x + t * dx - x, a.z + t * dz - z);
        if (d < best) { best = d; segment = i; }
      }
      if (segment) return { path, i: segment };
    }
  }

  /** Private driveways extend the GPS line in both directions but never become through streets. */
  route(ax: number, az: number, bx: number, bz: number): Route {
    const from = this.approach(ax, az), to = this.approach(bx, bz);
    if (!from && !to) return this.streetRoute(ax, az, bx, bz);
    const start = { x: ax, z: az, driveIn: true }, end = { x: bx, z: bz, driveIn: true };
    let points: RoutePoint[];
    if (from && to && from.path === to.path) {
      const turns = from.path.slice(Math.min(from.i, to.i), Math.max(from.i, to.i));
      points = [start, ...(from.i > to.i ? turns.reverse() : turns), end];
    } else {
      const a = from?.path[0] ?? start, b = to?.path[0] ?? end;
      points = this.streetRoute(a.x, a.z, b.x, b.z).points;
      if (from) points.unshift(start, ...from.path.slice(1, from.i).reverse());
      if (to) points.push(...to.path.slice(1, to.i), end);
    }
    return this.measured(points);
  }

  /** A* over the public road graph. */
  private streetRoute(ax: number, az: number, bx: number, bz: number, closed = this.streetEvent?.edge ?? -1): Route {
    const A = this.nearestEdge(ax, az);
    const B = this.nearestEdge(bx, bz);
    const pts: RoutePoint[] = [{ x: A.x, z: A.z }];
    const slice = (e: RoadEdge, s0: number, s1: number) => {
      const rev = s1 < s0;
      const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
      const seg: RoutePoint[] = [];
      let acc = 0;
      for (let i = 0; i < e.pts.length; i++) {
        if (i > 0) acc += Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]);
        if (acc > lo + 0.5 && acc < hi - 0.5) seg.push({ x: e.pts[i][0], z: e.pts[i][1] });
      }
      if (rev) seg.reverse();
      pts.push(...seg);
    };
    const eA = this.edges[A.edge];
    const eB = this.edges[B.edge];
    // Cut the block at its middle, not at both ends: keep the actual driveway or
    // kerb as the endpoint, reached from its own side of the gathering.
    const access = (e: RoadEdge, a: number, b: number) =>
      e.id === closed && (a - e.length / 2) * (b - e.length / 2) < 0 ? Infinity : Math.abs(a - b);
    if (A.edge === B.edge && (Math.abs(A.s - B.s) < 8 || access(eA, A.s, B.s) < Infinity)) {
      slice(eA, A.s, B.s);
    } else {
      const cost = (e: RoadEdge) => e.length * (e.surface === 'dirt' ? 1.15 : e.surface === 'wood' ? 1.4 : 1) * (e.name === 'Pista de Pouso' ? 1.1 : 1);
      const g = new Float64Array(this.nodes.length).fill(Infinity);
      const from = new Int32Array(this.nodes.length).fill(-1);
      const via = new Int32Array(this.nodes.length).fill(-1);
      const open = new Set<number>();
      g[eA.a] = access(eA, A.s, 0);
      g[eA.b] = access(eA, A.s, eA.length);
      if (g[eA.a] < Infinity) open.add(eA.a);
      if (g[eA.b] < Infinity) open.add(eA.b);
      const H = (n: number) => Math.hypot(this.nodes[n].x - B.x, this.nodes[n].z - B.z);
      const endCost = (n: number) => (n === eB.a ? access(eB, B.s, 0) : n === eB.b ? access(eB, B.s, eB.length) : Infinity);
      let goal = -1, goalCost = Infinity;
      while (open.size) {
        let u = -1, f = Infinity;
        for (const n of open) if (g[n] + H(n) < f) { f = g[n] + H(n); u = n; }
        if (f >= goalCost) break;
        open.delete(u);
        const ec = g[u] + endCost(u);
        if (ec < goalCost) { goalCost = ec; goal = u; }
        for (const id of this.nodes[u].edges) {
          if (id === closed) continue;
          const e = this.edges[id];
          const v = e.a === u ? e.b : e.a;
          const c = g[u] + cost(e);
          if (c < g[v] - 1e-6) { g[v] = c; from[v] = u; via[v] = id; open.add(v); }
        }
      }
      if (goal < 0 && closed >= 0) return this.streetRoute(ax, az, bx, bz, -1);
      if (goal >= 0) {
        const chain: number[] = [goal];
        while (from[chain[0]] >= 0) chain.unshift(from[chain[0]]);
        const first = chain[0];
        slice(eA, A.s, first === eA.a ? 0 : eA.length);
        pts.push({ x: this.nodes[first].x, z: this.nodes[first].z });
        for (let i = 1; i < chain.length; i++) {
          const e = this.edges[via[chain[i]]];
          slice(e, e.a === chain[i - 1] ? 0 : e.length, e.a === chain[i - 1] ? e.length : 0);
          pts.push({ x: this.nodes[chain[i]].x, z: this.nodes[chain[i]].z });
        }
        slice(eB, goal === eB.a ? 0 : eB.length, B.s);
      }
    }
    pts.push({ x: B.x, z: B.z });
    return this.measured(pts);
  }

  private measured(pts: RoutePoint[]): Route {
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return { points: pts, length };
  }
}

/** Unit vector along a street as it leaves one of its junctions. */
function leaving(e: RoadEdge, n: RoadNode): P2 {
  const [p, q] = e.a === n.id ? e.pts : [e.pts[e.pts.length - 1], e.pts[e.pts.length - 2]];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
}

function closestOnSeg(x: number, z: number, a: P2, b: P2) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l = Math.hypot(dx, dz) || 1e-6;
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (l * l));
  const px = a[0] + dx * t;
  const pz = a[1] + dz * t;
  return { x: px, z: pz, dx: dx / l, dz: dz / l, t, l, d: Math.hypot(x - px, z - pz) };
}
