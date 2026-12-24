/** Everything the game logic needs from the outside world. Tests pass stubs, the app passes the real systems. */
import type * as THREE from 'three';
import type { AudioSystem, FxSystem, PeopleSystem, PersonLook, SoundPoint, Team, TrafficSource } from '../core/contracts';
import type { Emitter } from '../core/events';
import type { DriveInput } from '../vehicle/sim';
import type { Physics } from '../physics/physics';
import type { GameUi } from '../ui/contracts';
import type { CargoKind, Loadout, MotocarModel } from '../vehicle/contracts';
import type { DriverLook } from '../vehicle/look';
import type { Layout } from '../world/layout';
import type { PropSystem } from '../world/props';
import type { Store } from './progress';

export interface TrafficPort {
  density: number;
  list(): readonly TrafficSource[];
  events: Emitter<{
    nearMiss: { kind: string; pos: THREE.Vector3; dist: number; speed: number };
    hit: { kind: string; pos: THREE.Vector3; force: number };
    honk: { kind: string; pos: THREE.Vector3 };
  }>;
  step(dt: number, p: { pos: THREE.Vector3; vel: THREE.Vector3; heading: number; honking: boolean; hornPower: number }): void;
  clearAround(x: number, z: number, r: number): void;
}

export interface PedsPort {
  density: number;
  events: Emitter<{ dodge: { pos: THREE.Vector3; team: Team | null }; cheer: { pos: THREE.Vector3; team: Team | null } }>;
  step(dt: number, p: { pos: THREE.Vector3; vel: THREE.Vector3; honking: boolean }): void;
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
  traffic: TrafficPort | null;
  peds: PedsPort | null;
  props: PropsPort | null;
  river: { bell: THREE.Vector3; boats: readonly SoundPoint[] };
  arena: { finish: { x: number; y: number; z: number; heading: number }; stage: THREE.Vector3; setShow(level: number): void };
  garage: { spot: { x: number; y: number; z: number; heading: number }; camera: { pos: [number, number, number]; look: [number, number, number] } };
  store: Store | null;
}

export type { PersonLook };
