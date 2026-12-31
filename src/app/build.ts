/** Assembles every module into one running world, yielding between steps so the loading screen stays alive. */
import * as THREE from 'three';
import { Pedestrians } from '../actors/pedestrians';
import { createPeople } from '../actors/people';
import { createParked, Traffic } from '../actors/traffic';
import type { AudioSystem, CrowdHandle, CrowdPoint, FrameCtx, Team, WorldModule } from '../core/contracts';
import { TIERS, type Engine } from '../core/engine';
import type { Input } from '../core/input';
import { clamp, damp } from '../core/math';
import { Rng } from '../core/rng';
import { createFx } from '../fx';
import { SlicedMesh } from '../gfx/slices';
import { Visibility } from '../gfx/visibility';
import type { World } from '../game/ports';
import { Physics } from '../physics/physics';
import type { GameUi } from '../ui/contracts';
import { createCargo, updateCargo } from '../vehicle/cargo';
import { createMotocar } from '../vehicle/model';
import { STOCK } from '../vehicle/tune';
import { createArena, createCurrais } from '../world/arena';
import { insideHall } from '../world/arena/currais';
import { Atmosphere, createWater, Rain } from '../world/atmosphere';
import { createBuildings } from '../world/buildings';
import { createCityLandmarks } from '../world/landmarks/city';
import { createRiverLandmarks } from '../world/landmarks/river';
import { dancingOx, type DancingOx } from '../world/dancingOx';
import type { Layout } from '../world/layout';
import { createFauna, createTerrain, createVegetation } from '../world/nature';
import { PropSystem } from '../world/props';
import { createRehearsals } from '../world/rehearsal';
import { createStreetEvents } from '../world/streetEvent';
import { createStreets } from '../world/streets';
import { LampPool } from './lamps';

export interface Built {
  world: World;
  atmosphere: Atmosphere;
  /** Runs every visual system for this frame. */
  update(ctx: FrameCtx): void;
  /** Real headlight beam; `tier` is the lights upgrade. */
  headlight(on: boolean, tier: number, dt: number): void;
}

const frame = () => new Promise<void>((r) => setTimeout(r, 0));

/** Fans lining Av. Amazonas on festival nights. */
function avenueCrowd(layout: Layout): CrowdPoint[] {
  const rng = new Rng(35);
  const pts: CrowdPoint[] = [];
  const solid = [...layout.trees, ...layout.poles].filter((t) => Math.abs(t.x) < 12 && t.z > 190 && t.z < 412);
  for (const side of [-1, 1]) {
    for (let z = 194; z < 408; z += 0.95) {
      // Leave junctions open.
      if ([260, 338].some((j) => Math.abs(z - j) < 11)) continue;
      for (let row = 0; row < 2; row++) {
        if (rng.chance(0.3)) continue;
        const x = side * (9 + row * 0.75 + rng.range(-0.12, 0.12));
        const zz = z + rng.range(-0.3, 0.3);
        // Room for a trunk or a lamp post.
        if (solid.some((t) => Math.hypot(t.x - x, t.z - zz) < 0.55)) continue;
        pts.push({ x, y: layout.groundAt(x, zz).y, z: zz, heading: side < 0 ? Math.PI / 2 : -Math.PI / 2, team: side < 0 ? 'garantido' : 'caprichoso' });
      }
    }
  }
  return pts;
}

export async function buildWorld(engine: Engine, layout: Layout, ui: GameUi, input: Input, audio: AudioSystem, step: (progress: number, key: string) => void): Promise<Built> {
  const { scene, renderer, camera, quality } = engine;
  const outside = 1;
  const yards = layout.places.filter(p => p.kind === 'curral');
  camera.layers.enable(outside);
  const updates: ((c: FrameCtx) => void)[] = [];
  /** Everything but animals, people and vehicles. */
  const still: THREE.Object3D[] = [];
  let done = 0;
  const TOTAL = 15;
  const mark = async (key: string) => {
    step(done++ / TOTAL, key);
    await frame();
  };

  await mark('physics');
  const physics = await Physics.create();
  physics.addGround(layout);
  const visibility = new Visibility();
  const add = (m: WorldModule, name: string) => {
    m.group.name = name;
    scene.add(m.group);
    if (name !== 'fauna') still.push(m.group);
    const exterior = ['streets', 'buildings', 'river', 'places', 'parked', 'arena'].includes(name);
    m.group.traverse(o => {
      if (o instanceof SlicedMesh) o.visibility = visibility;
      if (exterior && o instanceof THREE.Mesh) o.layers.set(outside);
    });
    if (m.colliders.length) physics.addStatic(m.colliders);
    if (m.update) updates.push((c) => m.update!(c));
    return m;
  };

  await mark('sky');
  const atmosphere = new Atmosphere(renderer, scene, quality);
  // The camera may not see outdoors, but outside objects still cast shadows.
  atmosphere.sun.shadow.camera.layers.enable(outside);
  scene.add(atmosphere.group);
  await mark('river');
  const water = createWater();
  scene.add(water.mesh);
  add(createTerrain(layout, quality), 'terrain');
  await mark('streets');
  const streets = createStreets(layout, quality);
  add(streets, 'streets');
  await mark('houses');
  add(createBuildings(layout, quality, visibility), 'buildings');
  await mark('arena');
  const arena = createArena(layout, quality);
  add(arena, 'arena');
  const currais = createCurrais(layout, quality);
  add(currais, 'currais');
  await mark('port');
  const river = createRiverLandmarks(layout, quality);
  add(river, 'river');
  await mark('places');
  const city = createCityLandmarks(layout, quality);
  add(city, 'places');
  await mark('forest');
  add(createVegetation(layout, quality), 'vegetation');
  await mark('animals');
  const fauna = createFauna(layout, quality);
  add(fauna, 'fauna');
  await mark('people');
  const people = createPeople(quality, visibility);
  people.group.name = 'people';
  scene.add(people.group);
  const parade = avenueCrowd(layout);
  /** `talk`: the motocar can get close to them, so they have something to say. */
  const crowds: { h: CrowdHandle; talk?: CrowdPoint[]; at: (c: FrameCtx) => number; mood?: (c: FrameCtx) => number; x: number; z: number; r: number }[] = [
    { h: people.addCrowd(arena.crowd, { seated: true }), at: (c) => clamp(c.festival * 1.5 - 0.35 + c.festival * 0.2), x: 0, z: 495, r: 330 },
    ...currais.gatherings.map((g) => ({ h: people.addCrowd(g.points, { near: true }), talk: g.points, at: g.density, mood: g.mood, x: 0, z: 300, r: 9999 })),
    { h: people.addCrowd(parade, { near: true }), talk: parade, at: (c) => clamp(c.festival * 1.7 - 0.5), x: 0, z: 300, r: 330 },
  ];
  const peds = new Pedestrians(layout, people, quality);
  peds.useBenches(streets.colliders);
  // With part of a crowd still missing, the voice could come from an empty spot.
  for (const { h, talk } of crowds) if (talk) peds.useCrowd(talk, () => h.visible && h.density > 0.98);
  add(createStreetEvents(layout, (points) => {
    const crowd = people.addCrowd(points, { near: true });
    peds.useCrowd(points, () => crowd.visible, true);
    return crowd;
  }), 'street-events');
  add(createRehearsals(layout, people, visibility), 'ensaios');
  peds.useStatues(currais.colliders);
  atmosphere.onLightning = (delay) => void setTimeout(() => audio.play('thunder', { gain: 0.9 - Math.min(0.5, delay * 0.12) }), delay * 1000);
  await mark('traffic');
  const traffic = new Traffic(layout, physics, quality);
  traffic.group.name = 'traffic';
  scene.add(traffic.group);
  add(createParked(layout, streets.props), 'parked');
  const props = new PropSystem(physics, streets.props ?? []);
  props.group.name = 'props';
  scene.add(props.group);
  await mark('motocar');
  const fx = createFx(quality);
  fx.group.name = 'fx';
  scene.add(fx.group);
  const rain = new Rain(quality);
  scene.add(rain.group);
  const model = createMotocar({ ...STOCK, team: 'garantido' });
  model.root.name = 'motocar';
  scene.add(model.root);
  const dynamic = new THREE.Group();
  scene.add(dynamic);

  // The arena only lights its own materials: real lights over the floor pick up the motocar, the ox and the fans.
  const f = arena.finish;
  const flood = [[-9, -9], [9, -9], [-9, 9], [9, 9], [0, 18], [0, -20], [-20, 4], [20, 4]].map(([x, z]) => new THREE.Vector3(f.x + x, f.y + 8, f.z + z));
  const lamps = new LampPool([...streets.lamps, ...flood], TIERS[quality].lamps);
  scene.add(lamps.group);
  const beam = new THREE.SpotLight(0xfff0d0, 0, 60, 0.52, 0.65, 1.2);
  const hl = (model.root.userData.headlight as { x: number; y: number; z: number } | undefined) ?? { x: 0, y: 1, z: 1.2 };
  beam.position.set(hl.x, hl.y, hl.z + 0.12);
  beam.target.position.set(0, -0.6, 14);
  model.root.add(beam, beam.target);

  const cargoCache: THREE.Object3D[] = [];
  const oxen = new Map<Team, DancingOx>();
  const makeOx: World['makeOx'] = (team) => {
    let boi = oxen.get(team);
    if (!boi) {
      oxen.set(team, (boi = dancingOx(team)));
      boi.ox.traverse((m) => (m.castShadow = true));
    }
    return boi;
  };
  const makeCargo: World['makeCargo'] = (k, seed) => {
    const o = createCargo(k, seed);
    cargoCache.push(o);
    if (cargoCache.length > 48) cargoCache.shift();
    return o;
  };

  const world: World = {
    layout, physics, dynamic, camera, people, fx, audio, ui, input, model, makeMotocar: createMotocar, makeCargo, makeOx, traffic, peds, props, river,
    arena: { finish: arena.finish, stage: arena.stage, setShow: (l) => arena.setShow(l) }, garage: city.garage,
    store: storage(),
  };

  const sunDir = new THREE.Vector3();
  let excitement = 0;
  const update = (c: FrameCtx) => {
    if (yards.some(y => insideHall(c.camera, y))) camera.layers.disable(outside);
    else camera.layers.enable(outside);
    visibility.update(c.camera);
    peds.density = (1 - c.rain * 0.6) * (0.75 + c.festival * 0.5);
    for (const u of updates) u(c);
    sunDir.copy(atmosphere.sun.position).sub(atmosphere.sun.target.position).normalize();
    water.update(c, sunDir, atmosphere.sun.color);
    rain.update(c);
    excitement = damp(excitement, clamp(c.festival * 0.8), 1, c.dt);
    for (const k of crowds) {
      const d = k.at(c);
      k.h.density = d;
      k.h.excitement = k.mood?.(c) ?? excitement;
      k.h.visible = d > 0.02 && Math.hypot(c.camera.position.x - k.x, c.camera.position.z - k.z) < k.r;
    }
    traffic.update(c);
    props.update(c);
    people.update(c);
    for (const o of cargoCache) if (o.parent) updateCargo(o, c.dt, c.time, c.night);
    fx.update(c);
    lamps.update(c.dt, c.player.x, c.player.z, c.night);
  };

  await mark('lights');
  // Weak machines draw the shadows of whatever stands still less often than those of whatever moves.
  if (quality === 'low' || quality === 'medium') atmosphere.layerShadows(renderer, scene, still);
  const headlight = (on: boolean, tier: number, dt: number) => {
    beam.intensity = damp(beam.intensity, on ? [70, 150, 230][tier] : 0, 10, dt);
  };
  return { world, atmosphere, update, headlight };

  function storage(): Storage | null {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
}
