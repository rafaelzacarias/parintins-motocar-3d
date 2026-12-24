/**
 * Motocar bench. `__view` draws whatever is parked; `__car(slot, loadout, pose, x)` changes or adds a motocar.
 * `__shot(name, { night, hour })` frames it: see VIEWS for the names. `rear` and `chase` are what the player sees all game.
 */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import { createMotocar } from '../src/vehicle/model';
import type { Loadout, MotocarModel, MotocarPose } from '../src/vehicle/contracts';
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
  w.__hide = (slot: number, hidden: boolean) => { cars[slot].m.root.visible = !hidden; };
  w.__cars = cars;
  h.onTick((c) => {
    for (const { m, pose } of cars) m.update(pose, c.dt, c.night);
  });
  const VIEWS: Record<string, [number[], number[], number]> = {
    rear: [[2.7, 2.5, -4.7], [0, 0.88, -0.25], 30], chase: [[0, 2.6, -5.4], [0, 0.95, 0], 38], front: [[2.6, 1.6, 3.7], [0, 0.86, -0.2], 32], side: [[5.6, 1.2, -0.2], [0, 0.9, -0.2], 32],
    right: [[-5.6, 1.2, -0.2], [0, 0.9, -0.2], 32], engine: [[-1.25, 0.72, 1.1], [0, 0.52, 0.42], 38], engineL: [[1.25, 0.72, 1.1], [0, 0.52, 0.42], 38],
    rider: [[0.95, 1.7, 1.9], [0, 1.28, 0.32], 32], face: [[0.35, 1.6, 1.25], [0, 1.5, 0.3], 24], back: [[0.9, 1.95, -1.5], [0, 1.25, 0.25], 34], low: [[1.7, 0.45, -3.2], [0, 0.5, -0.9], 32], tail: [[0.35, 1.15, -3.7], [0, 0.72, -1.5], 28],
    versus: [[0.4, 2.7, -7.2], [0, 0.85, -0.2], 34], versusF: [[0.6, 2.1, 7.0], [0, 0.85, 0], 34], cockpit: [[0.3, 1.95, -0.5], [0, 1.05, 0.8], 50],
  };
  w.__shot = (name: string, q: object = {}) => (w.__view as View)(VIEWS[name][0], VIEWS[name][1], { fov: VIEWS[name][2], shadow: 5, ...q });
  (w.__car as (s: number, b: string) => unknown)(0, 'STOCK');
}, { ground: true });
