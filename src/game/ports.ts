/** Everything the game logic needs from the outside world. Tests pass stubs, the app passes the real systems. */
import type * as THREE from 'three';
import type { PlayerProbe } from '../actors/traffic';
import type { Motorcade } from '../actors/traffic/motorcade';
import type { AudioSystem, Bystander, FxSystem, PeopleSystem, PersonHandle, PersonLook, SoundPoint, Team, TrafficKind, TrafficSource } from '../core/contracts';
import type { Emitter } from '../core/events';
import type { DriveInput } from '../vehicle/sim';
import type { Physics } from '../physics/physics';
import type { GameUi } from '../ui/contracts';
import type { CargoKind, Loadout, MotocarModel } from '../vehicle/contracts';
import type { DriverLook } from '../vehicle/look';
import type { DancingOx } from '../world/dancingOx';
import type { Layout } from '../world/layout';
import type { PropSystem } from '../world/props';
import type { Store } from './progress';

export type Track = (event: string, properties?: Record<string, string | number | boolean | null>) => void;

export interface TrafficPort {
  density: number;
  motorcade?: Motorcade | null;
  list(): readonly TrafficSource[];
  events: Emitter<{
    nearMiss: { kind: TrafficKind; pos: THREE.Vector3; dist: number; speed: number };
    hit: { kind: TrafficKind; pos: THREE.Vector3; force: number };
    honk: { kind: TrafficKind; pos: THREE.Vector3 };
  }>;
  step(dt: number, p: PlayerProbe): void;
  clearAround(x: number, z: number, r: number): void;
}

export interface PedsPort {
  density: number;
  events: Emitter<{ dodge: { who: PersonHandle; pos: THREE.Vector3; team: Team | null }; cheer: { who: PersonHandle; pos: THREE.Vector3; team: Team | null } }>;
  step(dt: number, p: { pos: THREE.Vector3; vel: THREE.Vector3; honking: boolean }): void;
  /** Somebody the driver is getting close to, with something to say. `wide`: metres in view to either side per metre ahead. */
  engage(pos: THREE.Vector3, heading: number, speed: number, wide: number): Bystander | null;
  /** Whoever stands closest to a point, within `r` metres. */
  witness(x: number, z: number, r: number): Bystander | null;
  clearAround(x: number, z: number, r: number): void;
}

export interface PropsPort {
  onSmash: PropSystem['onSmash'];
  reset(): void;
}

export interface InputPort {
  readonly drive: DriveInput;
  horn: boolean;
  lookBack: boolean;
  interactHeld: boolean;
  lookX: number;
  lookY: number;
  /** A mouse button or a finger holds the view where it is. */
  looking: boolean;
  readonly usingPad: boolean;
  /** The gas is locked. */
  cruise: boolean;
  rumble(strong: number, weak: number, ms: number): void;
}

export interface World {
  layout: Layout;
  physics: Physics;
  /** Parent for loose cargo, rival, delivered pieces. */
  dynamic: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  people: PeopleSystem;
  fx: FxSystem;
  audio: AudioSystem;
  ui: GameUi;
  input: InputPort;
  model: MotocarModel;
  /** `name` is what the driver's jersey says. */
  makeMotocar(l: Loadout, driver?: DriverLook, name?: string): MotocarModel;
  makeCargo(k: CargoKind, seed: number): THREE.Object3D;
  /** The boi that dances in the arena, one per side. */
  makeOx(team: Team): DancingOx;
  traffic: TrafficPort | null;
  peds: PedsPort | null;
  props: PropsPort | null;
  river: { bell: THREE.Vector3; boats: readonly SoundPoint[] };
  arena: { finish: { x: number; y: number; z: number; heading: number }; stage: THREE.Vector3; setShow(level: number): void };
  garage: { spot: { x: number; y: number; z: number; heading: number }; camera: { pos: [number, number, number]; look: [number, number, number] } };
  store: Store | null;
}

export type { PersonLook };
