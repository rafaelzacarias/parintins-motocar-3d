import type { HornType, MarkerSpec, Quality, Team } from '../core/contracts';
import type { Lang, Txt } from '../core/lang';
import type { Saver } from '../core/pace';
import type { AccessoryId, CargoKind, Loadout, PaintId } from '../vehicle/contracts';
import type { DriverLook } from '../vehicle/look';
import type { CityHistory } from './history';
import type { RequestKind } from './requests';

export type JobKind = 'gas' | 'express' | 'feira' | 'bebida' | 'fish' | 'ice' | 'lanche' | 'pax' | 'acai' | 'race' | 'tourist' | 'move' | 'float' | 'boi';

/** What time takes away from the cargo: freshness, frost or heat. */
export type Keep = 'fresh' | 'cold' | 'hot';
export type Difficulty = 'normal' | 'hard';

export interface JobKindDef {
  kind: JobKind;
  icon: MarkerSpec['icon'];
  /** Accent colour for markers, minimap blips and cards. */
  color: number;
  name: Txt;
  blurb: Txt;
  /** Fame level at which it unlocks. */
  level: number;
  /** Upgrade tiers the motocar needs. */
  needs?: Partial<Record<UpgradeId, number>>;
}

/** An entry on the job board. */
export interface JobOffer {
  id: string;
  kind: JobKind;
  icon: MarkerSpec['icon'];
  title: string;
  client: string;
  from: string;
  to: string;
  stops: number;
  /** Total route length in metres. */
  distance: number;
  pay: number;
  /** Seconds allowed. */
  time: number;
  cargo: { kind: CargoKind; n: number }[];
  passengers: number;
  /** Short tags: fragile, heavy, wide... already localised. */
  tags: string[];
  story: boolean;
  /** Localised reason when it cannot be accepted yet (missing upgrade). */
  locked: string | null;
  /** Pickup position, for the map. */
  x: number;
  z: number;
}

export type UpgradeId = 'engine' | 'tires' | 'brakes' | 'suspension' | 'tank' | 'bed' | 'straps' | 'canopy' | 'guarana' | 'sound' | 'lights';

export interface UpgradeTier {
  name: Txt;
  effect: Txt;
  cost: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  icon: string;
  name: Txt;
  /** What this part does, in one sentence. */
  desc: Txt;
  /** tiers[0] is the stock part (cost 0). */
  tiers: UpgradeTier[];
}

export interface PaintDef {
  id: PaintId;
  name: Txt;
  cost: number;
  /** Two swatch colours. */
  swatch: [string, string];
}

export interface HornDef {
  id: HornType;
  name: Txt;
  cost: number;
}

export interface AccessoryDef {
  id: AccessoryId;
  name: Txt;
  /** What it is made of, and what for. */
  desc: Txt;
  cost: number;
}

/** 0..100 bars shown in the garage. */
export interface VehicleStats {
  speed: number;
  accel: number;
  grip: number;
  braking: number;
  stability: number;
  capacity: number;
  protection: number;
  comfort: number;
}

/** Fractions of the space a button can travel inside the safe area. */
export type TouchLayout = Record<string, { x: number; y: number }>;

export interface Settings {
  lang: Lang;
  quality: Quality | 'auto';
  master: number;
  music: number;
  sfx: number;
  /** Mouse / right-stick camera sensitivity multiplier. */
  cameraShake: boolean;
  invertY: boolean;
  analytics: boolean;
  /** 'kmh' only for now; kept for saves. */
  units: 'kmh';
  fov: number;
  touch: 'auto' | 'on' | 'off';
  touchLayouts?: { portrait?: TouchLayout; landscape?: TouchLayout };
  /** How the rival races: `classic` waits and catches up a little, `pure` drives his own race. */
  rival: 'classic' | 'pure';
  /** Customers put up with much longer delays. */
  relaxed: boolean;
  /** How hard to save battery, see core/pace.ts. */
  saver: Saver;
}

export interface DayGoal {
  text: string;
  value: number;
  target: number;
  done: boolean;
  reward: number;
}

export interface SaveData {
  v: 1;
  team: Team;
  readonly difficulty: Difficulty;
  look: DriverLook;
  day: number;
  newsRead: { great: number; ok: number; bad: number };
  history?: CityHistory;
  frontPage?: Txt;
  lastRequest?: RequestKind;
  money: number;
  fame: number;
  level: number;
  storyDone: number;
  pedalDone: number;
  loadout: Loadout;
  ownedPaints: PaintId[];
  ownedHorns: HornType[];
  /** Bought, whether worn or not; `loadout.accessories` lists the worn ones. */
  ownedAccessories: AccessoryId[];
  fuel: number;
  health: number;
  feathers: number[];
  stats: LifeStats;
  finished: boolean;
  /** Tutorial hints already learned. */
  hints: string[];
  /** Shown in vain: they come back once, after the mistake they warn about. */
  hintsMissed: string[];
}

export interface LifeStats {
  jobs: number;
  perfect: number;
  earned: number;
  distance: number;
  bestCombo: number;
  bestAir: number;
  topSpeed: number;
  smashed: number;
  gas: number;
  pax: number;
  playSeconds: number;
}
