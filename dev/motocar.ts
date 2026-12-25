/**
 * Motocar bench. `__view` draws whatever is parked; `__car(slot, loadout, pose, x)` changes or adds a motocar.
 * `__shot(name, { night, hour })` frames it: see VIEWS for the names. `rear` and `chase` are what the player sees all game.
 * `__carry(slot, ['cama', 'geladeira'])` loads it and ties the load down, `load` frames a tall one. `[]` takes everything off.
 * `__driver(slot, look)` dresses whoever sits on it, and `__cast(looks, team, pose)` lines up drivers without their motocars:
 * frame them with `__line(view, first, count)`: front, bust, face, back, nape, or side for one at a time.
 */
import type * as THREE from 'three';
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import { createCargo } from '../src/vehicle/cargo';
import { CargoBay } from '../src/vehicle/cargobay';
import { createMotocar } from '../src/vehicle/model';
import type { CargoKind, Loadout, MotocarModel, MotocarPose } from '../src/vehicle/contracts';
import { defaultLook, type DriverLook } from '../src/vehicle/look';
import { harness } from './harness';

const STOCK: Loadout = { engine: 0, tires: 0, brakes: 0, suspension: 0, tank: 0, bed: 0, straps: 0, canopy: 0, guarana: 0, sound: 0, lights: 0, horn: 'bibi', paint: 'ferrugem', accessories: [], team: 'garantido' };
const MAX: Loadout = { engine: 4, tires: 3, brakes: 3, suspension: 3, tank: 3, bed: 3, straps: 3, canopy: 3, guarana: 3, sound: 3, lights: 2, horn: 'toada', paint: 'festival', accessories: [], team: 'caprichoso' };
const MID: Loadout = { engine: 2, tires: 1, brakes: 2, suspension: 1, tank: 1, bed: 1, straps: 1, canopy: 0, guarana: 1, sound: 1, lights: 1, horn: 'boi', paint: 'vermelho', accessories: [], team: 'garantido' };
const REST: MotocarPose = {
  steer: 0, wheels: [{ spin: 0.3, travel: 0, contact: true }, { spin: 0.5, travel: 0, contact: true }, { spin: 1.1, travel: 0, contact: true }],
  speed: 0, throttle: 0, brake: 0, reverse: false, boost: false, headlight: false, lean: 0, airborne: false, damage: 0, dirt: 0, horn: false, rpm: 0.15,
};

type View = (p: number[], l: number[], q?: object) => { calls: number; tris: number };

void harness(async (h) => {
  await Promise.all([document.fonts.load("40px 'Bungee'"), document.fonts.load("800 40px 'Baloo 2 Variable'")]);
  const cars: { m: MotocarModel; pose: MotocarPose }[] = [];
  const w = window as unknown as Record<string, unknown>;
  const presets = { STOCK, MID, MAX };
  w.__car = (slot: number, base: keyof typeof presets, over: Partial<Loadout> = {}, pose: Partial<MotocarPose> = {}, x = 0) => {
    const l = { ...presets[base], ...over };
    const t0 = performance.now();
    if (cars[slot]) cars[slot].m.setLoadout(l);
    else {
      cars[slot] = { m: createMotocar(l), pose: REST };
      h.scene.add(cars[slot].m.root);
    }
    cars[slot].pose = { ...REST, ...pose };
    cars[slot].m.root.position.x = x;
    return { ms: Math.round(performance.now() - t0) };
  };
  w.__carry = (slot: number, kinds: CargoKind[], { seed = 0, open = false } = {}) => {
    const { m } = cars[slot];
    m.bed.clear();
    m.root.userData.canopy = !open;
    // Packing is plain arithmetic: nothing here ever steps the physics.
    const bay = new CargoBay(null as never, m.bed, m.bed, createCargo);
    const load = kinds.map((k, i) => bay.load(k, m.bed.position, seed + i));
    for (const { obj, home } of load) obj.position.copy(home);
    m.root.updateMatrixWorld(true);
    m.lash([], 1);
    const t0 = performance.now();
    m.lash(load, 0);
    const ms = performance.now() - t0;
    m.lash(load, 1);
    return { ms: Math.round(ms * 10) / 10, tris: ((m.root.getObjectByName('ropes') as THREE.Mesh).geometry.index?.count ?? 0) / 3 };
  };
  w.__driver = (slot: number, look: Partial<DriverLook>, team: Loadout['team'] = 'garantido', name?: string) => {
    const t0 = performance.now();
    cars[slot].m.setDriver({ ...defaultLook(team), ...look }, name);
    const g = (cars[slot].m.root.getObjectByName('rider') as THREE.SkinnedMesh).geometry;
    return { ms: Math.round(performance.now() - t0), tris: g.index!.count / 3 };
  };
  const GAP = 1.15;
  w.__cast = (looks: Partial<DriverLook>[], team: Loadout['team'] = 'garantido', pose: Partial<MotocarPose> = {}) => looks.map((l, i) => {
    (w.__car as (s: number, b: string, o: object, p: object, x: number) => unknown)(i, 'STOCK', { team }, pose, i * GAP);
    cars[i].m.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.name !== 'rider') o.layers.disableAll(); });
    return (w.__driver as (s: number, l: object, t: string) => { tris: number })(i, l, team).tris;
  });
  w.__line = (view: string, first = 0, count = 4, q: object = {}) => {
    // [height of what has to fit, height of the middle, swing around it in degrees, lift of the camera]
    const [tall, mid, swing, lift] = ({ front: [1.5, 0.82, 14, 0.25], bust: [0.82, 1.32, 14, 0.12], face: [0.42, 1.52, 16, 0.03], back: [1.5, 0.82, 196, 0.4], nape: [0.82, 1.3, 200, 0.3], side: [0.82, 1.3, 96, 0.1], sideR: [0.82, 1.3, -96, 0.1] } as Record<string, number[]>)[view];
    const fov = 24, half = Math.tan((fov * Math.PI) / 360), a = (swing * Math.PI) / 180, x = (first + (count - 1) / 2) * GAP, z = 0.22;
    const lone = Math.abs(Math.cos(a)) < 0.5, d = Math.max(tall, lone ? 0 : (count * GAP) / (innerWidth / innerHeight)) / (2 * half);
    cars.forEach((c, i) => (c.m.root.visible = i >= first && i < first + count));
    return (w.__view as View)([x + Math.sin(a) * d, mid + lift * d * 0.3, z + Math.cos(a) * d], [x, mid, z], { fov, shadow: 5, ...q });
  };
  w.__hide = (slot: number, hidden: boolean) => { cars[slot].m.root.visible = !hidden; };
  w.__cars = cars;
  h.onTick((c) => {
    for (const { m, pose } of cars) m.update(pose, c.dt, c.night);
  });
  const VIEWS: Record<string, [number[], number[], number]> = {
    rear: [[2.7, 2.5, -4.7], [0, 0.88, -0.25], 30], chase: [[0, 2.6, -5.4], [0, 0.95, 0], 38], front: [[2.6, 1.6, 3.7], [0, 0.86, -0.2], 32], side: [[5.6, 1.2, -0.2], [0, 0.9, -0.2], 32],
    right: [[-5.6, 1.2, -0.2], [0, 0.9, -0.2], 32], engine: [[-1.25, 0.72, 1.1], [0, 0.52, 0.42], 38], engineL: [[1.25, 0.72, 1.1], [0, 0.52, 0.42], 38],
    rider: [[0.95, 1.7, 1.9], [0, 1.28, 0.32], 32], face: [[0.35, 1.6, 1.25], [0, 1.5, 0.3], 24], back: [[0.9, 1.95, -1.5], [0, 1.25, 0.25], 34], low: [[1.7, 0.45, -3.2], [0, 0.5, -0.9], 32], tail: [[0.35, 1.15, -3.7], [0, 0.72, -1.5], 28],
    load: [[3.0, 2.9, -5.4], [0, 1.25, -0.6], 34], loadR: [[-3.0, 2.9, -5.4], [0, 1.25, -0.6], 34], loadF: [[2.6, 2.6, 3.4], [0, 1.2, -0.8], 36], bed: [[-1.4, 2.6, -2.7], [0, 0.95, -0.7], 32],
    versus: [[0.4, 2.7, -7.2], [0, 0.85, -0.2], 34], versusF: [[0.6, 2.1, 7.0], [0, 0.85, 0], 34], cockpit: [[0.3, 1.95, -0.5], [0, 1.05, 0.8], 50],
  };
  w.__shot = (name: string, q: object = {}) => (w.__view as View)(VIEWS[name][0], VIEWS[name][1], { fov: VIEWS[name][2], shadow: 5, ...q });
  (w.__car as (s: number, b: string) => unknown)(0, 'STOCK');
}, { ground: true });
