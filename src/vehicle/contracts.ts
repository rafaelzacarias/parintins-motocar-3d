import type * as THREE from 'three';
import type { FxKind, HornType, Team } from '../core/contracts';
import type { DriverLook } from './look';

/** What is bolted onto the motocar. Tiers are 0-based; the model must show every one of them. */
export interface Loadout {
  /** 0..4: rusty 125cc .. turbo 300cc (exhaust, intake, engine block, swing-arm). */
  engine: number;
  /** 0..3: bald, mixed, knobbly, racing. */
  tires: number;
  /** 0..3 */
  brakes: number;
  /** 0..3: taller coloured springs / shocks. */
  suspension: number;
  /** 0..3: bigger tank, side jerrycans. */
  tank: number;
  /** 0..3: short wooden bed, steel bed, wide bed with racks, long chromed bed. */
  bed: number;
  /** 0..3: loose rope, elastic net, ratchet straps, steel cage. */
  straps: number;
  /** 0..3: none, tarp + wooden benches, padded + striped canvas, VIP roof with fringe and LEDs. */
  canopy: number;
  /** 0..3: none .. twin guarana bottles strapped behind the saddle with glowing hoses. */
  guarana: number;
  /** 0..3: none, small box, big box, "paredao" speaker wall. */
  sound: number;
  /** 0..2: none, underglow, full LED + spotlights. */
  lights: number;
  horn: HornType;
  paint: PaintId;
  /** Ornaments on top of all that, in any combination. */
  accessories: readonly AccessoryId[];
  team: Team;
}

/** Saved games name these: never rename one. */
export type AccessoryId = 'penas' | 'sementes' | 'palha' | 'paneiro' | 'grafismo' | 'remos' | 'testeira' | 'arara' | 'leque';

export type PaintId = 'ferrugem' | 'vermelho' | 'azul' | 'amarelo' | 'verde' | 'boto' | 'onca' | 'arara' | 'festival' | 'ouro';

/** Live state fed to the model every frame. */
export interface MotocarPose {
  /** Front wheel steering angle in radians, positive turns LEFT (towards +x when facing +z). */
  steer: number;
  /** front, rear-left, rear-right */
  wheels: [WheelPose, WheelPose, WheelPose];
  /** m/s along the body's forward axis. */
  speed: number;
  throttle: number;
  brake: number;
  reverse: boolean;
  boost: boolean;
  headlight: boolean;
  /** 0..1 lateral g; the rider leans into it. Positive = turning left. */
  lean: number;
  airborne: boolean;
  /** 0 pristine .. 1 wrecked: smoke, dents, dangling parts. */
  damage: number;
  /** 0 clean .. 1 caked in mud. */
  dirt: number;
  horn: boolean;
  /** 0..1 engine revs: vibration. */
  rpm: number;
  /** Where the driver looks instead of at the road: radians from straight ahead, positive to the left. */
  gaze?: number;
}

export interface WheelPose {
  /** Accumulated roll angle, radians. */
  spin: number;
  /** Wheel-centre offset from its rest height: + is compressed (up), - is drooping. */
  travel: number;
  contact: boolean;
}

export interface MotocarModel {
  /** Root; the owner sets its position / quaternion. */
  root: THREE.Group;
  /** Empty group in bed space: origin at the centre of the bed floor. Cargo and passengers hang from it. */
  bed: THREE.Group;
  /** The in-game day selects the lettering on the current bed's tailgate. */
  setLoadout(l: Loadout, pedaling?: boolean, day?: number): void;
  /** Ties down what stands in the bed with whatever the straps upgrade provides, once per frame. Only a change in the load costs anything. */
  lash(load: readonly Load[], dt: number): void;
  /** Dresses whoever is driving. `name` is written on the back, the driver's nickname unless told otherwise. */
  setDriver(d: DriverLook, name?: string): void;
  update(p: MotocarPose, dt: number, night: number): void;
  /** Local-space seat transforms for passengers for the current canopy tier (relative to `bed`). */
  seats(): { x: number; y: number; z: number; heading: number }[];
  exhaustPos(out: THREE.Vector3): THREE.Vector3;
  setRiderVisible(v: boolean): void;
  dispose(): void;
}

// ---------------------------------------------------------------- cargo

/** A piece of cargo in the bed, as far as the ropes over it are concerned. */
export interface Load {
  kind: CargoKind;
  /** Its model as `createCargo` makes it, a child of `MotocarModel.bed`. */
  obj: THREE.Object3D;
  /** Where it stands in bed space, and at what height once whatever went missing under it has let it down. */
  home: THREE.Vector3;
  rest: number;
}

export type CargoKind =
  | 'botijao' | 'galao' | 'engradado' | 'caixaPeixe' | 'pirarucu' | 'acai' | 'gelo' | 'caixa' | 'farinha' | 'frutas' | 'remedio' | 'mala'
  | 'pacova' | 'tacaca' | 'piracui' | 'bodo' | 'flau' | 'caboquinho' | 'verdura' | 'castanha' | 'mel'
  | 'geladeira' | 'sofa' | 'tv' | 'colchao' | 'fogao' | 'cama' | 'arCondicionado' | 'ventilador' | 'rede' | 'tamborBatucada' | 'tamborMarujada' | 'caixaSom'
  | 'alegoriaOnca' | 'alegoriaArara' | 'alegoriaCobra' | 'boiGarantido' | 'boiCaprichoso';

export interface CargoSpec {
  /** Bounding size: width (x), height (y), depth (z). Models have their origin at the centre of the base. */
  size: [number, number, number];
  mass: number;
  /** Shape used once it falls off the motocar. */
  shape: 'box' | 'cyl';
  /** A round one ('cyl') that lands on its side and rolls away down the road. */
  rolls?: boolean;
  /** Bed slots it occupies. */
  slots: number;
  /** What it is made of when it is not flat on top, so that things can stand on a mattress or a seat: [x0, x1, z0, z1, height] of each part. */
  parts?: readonly (readonly [number, number, number, number, number])[];
  /** Goes against the rail instead of in the middle, to leave room beside it. */
  aside?: boolean;
  /** Damage taken per knock, relative to the others (default 0.6). */
  fragile?: number;
  /** Share of it lost in a fall, when that is worse than any knock in the bed: glass. */
  smash?: number;
  /** Open to the sky: hard corners slosh some of it out long before it falls. */
  spills?: boolean;
  /** What flies out when it hits the road or breaks; splinters by default. */
  burst?: { fx: FxKind; color?: number };
}

const JUICE = { fx: 'acai' } as const, CHIPS = { fx: 'ice' } as const, PLUMES = { fx: 'feathers' } as const;

export const CARGO: Record<CargoKind, CargoSpec> = {
  botijao: { size: [0.36, 0.5, 0.36], mass: 26, shape: 'cyl', rolls: true, slots: 1, fragile: 0.55 },
  galao: { size: [0.28, 0.5, 0.28], mass: 20, shape: 'cyl', rolls: true, slots: 1, burst: { fx: 'splash' } },
  engradado: { size: [0.5, 0.29, 0.36], mass: 25, shape: 'box', slots: 1, fragile: 1.1, smash: 0.4, burst: { fx: 'acai', color: 0xf2b43c } },
  caixaPeixe: { size: [0.6, 0.36, 0.42], mass: 22, shape: 'box', slots: 1, fragile: 0.7 },
  pirarucu: { size: [0.42, 0.34, 2.1], mass: 60, shape: 'box', slots: 3, fragile: 0.35 },
  acai: { size: [0.44, 0.44, 0.44], mass: 18, shape: 'cyl', slots: 1, fragile: 1, spills: true, burst: JUICE },
  gelo: { size: [0.5, 0.3, 0.36], mass: 20, shape: 'box', slots: 1, fragile: 0.9, burst: CHIPS },
  caixa: { size: [0.46, 0.4, 0.46], mass: 10, shape: 'box', slots: 1 },
  mel: { size: [0.5, 0.26, 0.36], mass: 9, shape: 'box', slots: 1, fragile: 0.85 },
  farinha: { size: [0.42, 0.62, 0.36], mass: 30, shape: 'box', slots: 1, fragile: 0.45 },
  frutas: { size: [0.56, 0.36, 0.4], mass: 16, shape: 'box', slots: 1 },
  remedio: { size: [0.42, 0.32, 0.32], mass: 5, shape: 'box', slots: 1, fragile: 0.8 },
  mala: { size: [0.5, 0.68, 0.26], mass: 14, shape: 'box', slots: 1 },
  pacova: { size: [0.48, 0.42, 0.72], mass: 22, shape: 'box', slots: 1, fragile: 0.5 },
  tacaca: { size: [0.52, 0.25, 0.52], mass: 9, shape: 'box', slots: 1, fragile: 1, spills: true, burst: { fx: 'acai', color: 0xf0b81c } },
  piracui: { size: [0.54, 0.24, 0.4], mass: 6, shape: 'box', slots: 1, fragile: 0.7, burst: { fx: 'debris', color: 0xd9922e } },
  bodo: { size: [0.6, 0.32, 0.6], mass: 20, shape: 'cyl', slots: 1, fragile: 0.3, burst: { fx: 'splash' } },
  flau: { size: [0.52, 0.42, 0.42], mass: 14, shape: 'box', slots: 1, fragile: 0.5, burst: CHIPS },
  caboquinho: { size: [0.52, 0.3, 0.4], mass: 6, shape: 'box', slots: 1, fragile: 0.6 },
  verdura: { size: [0.58, 0.42, 0.42], mass: 8, shape: 'box', slots: 1, fragile: 0.5, burst: { fx: 'leaves' } },
  castanha: { size: [0.54, 0.4, 0.3], mass: 24, shape: 'box', slots: 1, fragile: 0.35, burst: { fx: 'debris', color: 0x6b3f1f } },
  geladeira: { size: [0.62, 1.6, 0.62], mass: 55, shape: 'box', slots: 3, fragile: 0.9, aside: true },
  sofa: {
    size: [1.3, 0.8, 0.72], mass: 40, shape: 'box', slots: 4, fragile: 0.4,
    parts: [[-0.65, 0.65, -0.36, -0.13, 0.8], [-0.47, 0.47, -0.13, 0.36, 0.44], [-0.65, -0.47, -0.13, 0.36, 0.55], [0.47, 0.65, -0.13, 0.36, 0.55]],
  },
  tv: { size: [0.9, 0.6, 0.18], mass: 12, shape: 'box', slots: 1, fragile: 1.5 },
  colchao: { size: [1.2, 0.2, 1.58], mass: 15, shape: 'box', slots: 2, fragile: 0.15 },
  fogao: { size: [0.52, 0.88, 0.56], mass: 35, shape: 'box', slots: 2, aside: true },
  cama: {
    size: [0.78, 0.92, 1.6], mass: 34, shape: 'box', slots: 3, fragile: 0.35, aside: true,
    parts: [[-0.39, 0.39, 0.74, 0.8, 0.92], [-0.39, 0.39, 0.5, 0.74, 0.6], [-0.39, 0.39, -0.74, 0.5, 0.46], [-0.39, 0.39, -0.8, -0.74, 0.56]],
  },
  arCondicionado: { size: [0.82, 0.8, 0.36], mass: 38, shape: 'box', slots: 2, fragile: 0.8 },
  ventilador: { size: [0.44, 1.19, 0.34], mass: 5, shape: 'box', slots: 1, fragile: 0.9 },
  rede: { size: [0.5, 0.22, 0.26], mass: 3, shape: 'box', slots: 1, fragile: 0.1 },
  tamborBatucada: { size: [0.56, 0.52, 0.56], mass: 9, shape: 'cyl', slots: 1 },
  tamborMarujada: { size: [0.56, 0.52, 0.56], mass: 9, shape: 'cyl', slots: 1 },
  caixaSom: { size: [0.6, 1.05, 0.55], mass: 38, shape: 'box', slots: 2 },
  alegoriaOnca: { size: [1.7, 1.75, 2.0], mass: 70, shape: 'box', slots: 6, fragile: 1.1, burst: PLUMES },
  alegoriaArara: { size: [2.2, 2.0, 1.7], mass: 60, shape: 'box', slots: 6, fragile: 1.1, burst: PLUMES },
  alegoriaCobra: { size: [1.6, 2.1, 2.1], mass: 75, shape: 'box', slots: 6, fragile: 1.1, burst: PLUMES },
  boiGarantido: { size: [1.1, 1.65, 2.1], mass: 60, shape: 'box', slots: 6, burst: PLUMES },
  boiCaprichoso: { size: [1.1, 1.65, 2.1], mass: 60, shape: 'box', slots: 6, burst: PLUMES },
};
