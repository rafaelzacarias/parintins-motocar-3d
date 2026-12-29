/**
 * Shared contracts between modules.
 *
 * World conventions
 *  - metres, seconds, radians, Y up. River (north) is -z, forest (south) is +z.
 *  - west (-x) is Garantido territory (red), east (+x) is Caprichoso territory (blue).
 *  - heading = rotation.y. Heading 0 faces +z; forward = (sin h, 0, cos h); right = (-cos h, 0, sin h).
 *  - every vehicle / character model is authored facing +z with its origin on the ground.
 *  - traffic drives on the right (Brazil).
 */
import type * as THREE from 'three';

export type Team = 'garantido' | 'caprichoso';
export type Surface = 'asphalt' | 'dirt' | 'grass' | 'concrete' | 'wood' | 'sand' | 'water' | 'metal';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';

/** Per-frame data handed to every visual system. */
export interface FrameCtx {
  /** Seconds since boot; keeps running in menus. */
  time: number;
  /** Fractional beat heard at this frame, when the sound system is running. */
  musicBeat?: number;
  dt: number;
  camera: THREE.PerspectiveCamera;
  player: THREE.Vector3;
  playerVel: THREE.Vector3;
  /** Hour of day, 0..24 (fractional). */
  hour: number;
  /** 0 = day, 1 = full night. Drives lamps and lit windows. */
  night: number;
  /** 0 = dry, 1 = tropical downpour. */
  rain: number;
  /** 0..1 */
  wind: number;
  /** 0 = ordinary day, 1 = festival night (crowds, light beams, fireworks). */
  festival: number;
  quality: Quality;
}

/** Static collision shapes produced by world modules; consumed by Physics.addStatic(). */
export type ColliderSpec =
  | { kind: 'box'; pos: [number, number, number]; half: [number, number, number]; rotY?: number; quat?: [number, number, number, number]; surface?: Surface; tag?: string }
  | { kind: 'cyl'; pos: [number, number, number]; halfH: number; r: number; surface?: Surface; tag?: string }
  | { kind: 'mesh'; verts: Float32Array; idx: Uint32Array; surface?: Surface; tag?: string };

/** Knockable street furniture. `kind` is a key of PROP_KINDS in src/world/props.ts */
export interface DynPropSpec {
  kind: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  color?: number;
}

/** A chunk of world: visuals + collision. Factories are synchronous. */
export interface WorldModule {
  group: THREE.Group;
  colliders: ColliderSpec[];
  props?: DynPropSpec[];
  update?(ctx: FrameCtx): void;
}

// ---------------------------------------------------------------- people

export type PersonAnim = 'idle' | 'walk' | 'run' | 'sit' | 'hold' | 'wave' | 'cheer' | 'dance' | 'talk' | 'panic' | 'carry' | 'photo' | 'pose' | 'selfie';
export type PersonKind = 'man' | 'woman' | 'kid' | 'elder' | 'tourist' | 'fan' | 'worker' | 'vendor';

export type Percussion = 'surdo' | 'caixa' | 'rocar' | 'palminha';

export interface PersonLook {
  seed: number;
  kind?: PersonKind;
  /** Fans wear their boi's colours. */
  team?: Team | null;
  drum?: Percussion;
  onStage?: boolean;
}

export interface PersonHandle {
  readonly id: number;
  readonly look: PersonLook;
  pos: THREE.Vector3;
  heading: number;
  anim: PersonAnim;
  /** Ground speed in m/s; drives stride rate for walk / run. */
  speed: number;
  visible: boolean;
  /** When set, used verbatim as the world matrix (passengers riding in the bed). */
  matrix: THREE.Matrix4 | null;
}

/** What somebody in the street is up to. */
export type Doing = 'walk' | 'cross' | 'carry' | 'stand' | 'chat' | 'sit' | 'play' | 'dance' | 'photo';

export interface Bystander {
  who: PersonHandle;
  team: Team | null;
  doing: Doing;
}

export interface CrowdPoint {
  x: number;
  y: number;
  z: number;
  heading: number;
  team?: Team | null;
}

export interface CrowdHandle {
  /** 0 = calm / seated, 1 = euphoric. */
  excitement: number;
  /** Fraction of the crowd visible, 0..1. */
  density: number;
  visible: boolean;
}

export interface PeopleSystem {
  group: THREE.Group;
  spawn(look: PersonLook): PersonHandle;
  /** Hold both hands out for a delivery until despawned. Returns the resting point on the palms in world space. */
  receive(h: PersonHandle): THREE.Vector3;
  remove(h: PersonHandle): void;
  /** Thousands of static spectators animated purely on the GPU. */
  addCrowd(points: CrowdPoint[], opts?: { seated?: boolean }): CrowdHandle;
  update(ctx: FrameCtx): void;
}

// ---------------------------------------------------------------- effects

export type FxKind =
  | 'dust' | 'smoke' | 'exhaust' | 'sparks' | 'splash' | 'spray' | 'mud' | 'leaves'
  | 'confetti' | 'boost' | 'gasleak' | 'explosion' | 'hearts' | 'coins' | 'stars' | 'feathers' | 'acai' | 'ice' | 'debris';

export interface FxOpts {
  vel?: THREE.Vector3;
  dir?: THREE.Vector3;
  n?: number;
  color?: number;
  size?: number;
  team?: Team;
}

export interface MarkerSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  color: number;
  /** Icon glyph drawn on the floating sign. */
  icon: 'gas' | 'fish' | 'pax' | 'acai' | 'tourist' | 'move' | 'float' | 'express' | 'race' | 'star' | 'garage' | 'fuel' | 'drop' | 'boi' | 'flag' | 'ice' | 'feather'
    | 'feira' | 'banana' | 'tacaca' | 'piracui' | 'flau' | 'caboquinho' | 'agua' | 'cerveja';
  /** Tall light pillar visible from afar (current objective). */
  beam?: boolean;
  /** 0..1 fill of the ground ring while loading / unloading. */
  progress?: number;
  /** Direction of travel through a race gate (`flag`). */
  heading?: number;
}

export interface FxSystem {
  group: THREE.Group;
  update(ctx: FrameCtx): void;
  emit(kind: FxKind, pos: THREE.Vector3, opts?: FxOpts): void;
  /** Continuous tyre marks. Call every frame per wheel slot (0..7); alpha 0 lifts the pen. */
  skid(slot: number, pos: THREE.Vector3, normal: THREE.Vector3, width: number, alpha: number): void;
  setMarker(id: string, m: MarkerSpec | null): void;
  /** Whether rings, floating icons and beams are drawn. Race arches and feathers stand in the street: those always are. */
  signs: boolean;
  firework(pos: THREE.Vector3, color: number, size?: number): void;
  clear(): void;
}

// ---------------------------------------------------------------- audio

export type HornType = 'bibi' | 'boi' | 'barco' | 'toada';
export type MusicTrack = 'none' | 'menu' | 'garage' | 'city' | 'river' | 'festival' | 'race';
export interface SongCredit {
  title: string;
  composer: string;
}
export type SfxName =
  | 'uiMove' | 'uiSelect' | 'uiBack' | 'uiDeny' | 'shutter' | 'cash' | 'levelUp' | 'jobAccept' | 'jobDone' | 'jobFail' | 'starPing'
  | 'load' | 'unload' | 'cargoDrop' | 'cargoCatch' | 'shift' | 'crash' | 'bump' | 'scrape' | 'smash' | 'land' | 'splash' | 'nearMiss'
  | 'combo' | 'boost' | 'refuel' | 'repair' | 'buy' | 'checkpoint' | 'countdown' | 'go' | 'feather' | 'gasleak' | 'explosion'
  | 'firework' | 'crowdCheer' | 'crowdAww' | 'moo' | 'dog' | 'thunder' | 'phone' | 'whistle' | 'shout' | 'boatHorn' | 'bell'
  | 'trafficHorn' | 'cycleBell' | 'clang' | 'plastic' | 'parcelDrop' | 'slosh' | 'tankRoll' | 'jugRoll' | 'bottles' | 'glass';

export type TrafficKind = 'motorbike' | 'motocar' | 'tricycle' | 'bicycle' | 'hatchback' | 'pickup' | 'minibus';

export interface SoundPoint {
  x: number;
  y: number;
  z: number;
}

export interface TrafficSource extends SoundPoint {
  id: number;
  kind: TrafficKind;
  heading: number;
  speed: number;
}

export interface AmbienceMix {
  river: number;
  forest: number;
  city: number;
  crowd: number;
  night: number;
  rain: number;
  wind: number;
  boats?: readonly SoundPoint[];
  traffic?: {
    vehicles: readonly TrafficSource[];
    velocity: Pick<SoundPoint, 'x' | 'z'>;
    rival?: { pos: SoundPoint; heading: number; speed: number } | null;
  };
  curral?: { team: Team; x: number; z: number; near: number; rehearsal: number };
}

export interface AudioSystem {
  readonly nowPlaying: SongCredit | null;
  readonly musicBeat: number | undefined;
  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): Promise<void>;
  setVolumes(v: { master: number; music: number; sfx: number }): void;
  setPaused(p: boolean): void;
  listener(pos: THREE.Vector3, forward: THREE.Vector3): void;
  /** Per-frame engine voice; null silences it. rpm/load/boost are 0..1, level is the engine upgrade tier. */
  engine(s: { rpm: number; load: number; speed: number; boost: number; level: number } | null): void;
  /** Ground wetness persists after rain; in the air only the slipstream should remain. */
  tires(slip: number, surface: Surface, speed: number, wet?: number, contact?: boolean): void;
  horn(on: boolean, type: HornType): void;
  play(name: SfxName, opts?: { pos?: THREE.Vector3; gain?: number; rate?: number }): void;
  music(track: MusicTrack, intensity?: number, speakers?: number): void;
  /** The music-box tune every Brazilian gas truck plays (Fur Elise, public domain). */
  gasJingle(on: boolean): void;
  /** Per-frame ambience levels (0..1) and the world sources behind them. */
  ambience(a: AmbienceMix): void;
}
