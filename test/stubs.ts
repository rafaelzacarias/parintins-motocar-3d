import * as THREE from 'three';
import type { AudioSystem, ColliderSpec, FxSystem, PeopleSystem, PersonHandle, Team } from '../src/core/contracts';
import { tr } from '../src/core/lang';
import { RouteBot } from '../src/game/bot';
import { PROLOGUE, SPEAKERS } from '../src/game/data';
import type { Game } from '../src/game/game';
import type { World } from '../src/game/ports';
import { newSave, type Store } from '../src/game/progress';
import { Physics, STEP } from '../src/physics/physics';
import type { GameUi } from '../src/ui/contracts';
import type { MotocarModel } from '../src/vehicle/contracts';
import { MOTOCAR } from '../src/vehicle/spec';
import { dancingOx } from '../src/world/dancingOx';
import { Layout } from '../src/world/layout';
import { createRiverLandmarks } from '../src/world/landmarks/river';
import { installFakeDom } from './fakeDom';

/** Object whose every method is a no-op returning undefined (or a resolved promise for `async` names). */
function noop<T extends object>(over: Partial<T>, asyncNames: string[] = []): T {
  return new Proxy(over as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (t[k] = asyncNames.includes(k) ? () => Promise.resolve() : () => undefined)),
  }) as unknown as T;
}

export class MemoryStore implements Store {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

/** Keep steering along the current route until the job starts pointing at a new stop. */
export function routeDriver(g: Game, cruise = 19) {
  let bot: RouteBot | undefined;
  let goal = { x: Infinity, z: Infinity };
  return (x: number, z: number, stop = 2) => {
    if (!bot || Math.hypot(goal.x - x, goal.z - z) > 2) {
      goal = { x, z };
      const s = g.sim.pos;
      const route = g.w.layout.route(s.x, s.z, x, z);
      route.points.push({ x, z });
      bot = new RouteBot(route, { cruise: Math.min(cruise, g.sim.tune.topSpeed * 0.86), stopRadius: stop, lane: 1.4 });
    }
    return bot.drive(g.sim, STEP);
  };
}

/** Begin at the first gas run for tests that require the motor, workshop or passenger seats. */
export function startMotocar(g: Game, team: Team = 'garantido') {
  g.progress.start({ ...newSave(team), pedalDone: PROLOGUE.length }, 0);
  g.progress.save();
  void g.startDay();
}

export function stubMotocar(): MotocarModel {
  const root = new THREE.Group();
  const bed = new THREE.Group();
  bed.position.set(0, MOTOCAR.bed.floorY, MOTOCAR.bed.z);
  root.add(bed);
  return {
    root, bed, setLoadout() {}, lash() {}, setDriver() {}, update() {}, exhaustPos: (o) => o, setRiderVisible() {}, dispose() {},
    seats: () => [0, 1, 2, 3].map((i) => ({ x: i % 2 ? 0.4 : -0.4, y: 0.4, z: i > 1 ? 0.4 : -0.4, heading: 0 })),
  };
}

/** The bare heightfield ends at the riverbank. Jobs at the port need the real gangway and deck. */
let river: ColliderSpec[] | undefined;
export async function riverWorld(log?: string[]) {
  const w = await makeWorld(log);
  installFakeDom();
  river ??= createRiverLandmarks(w.layout, 'low').colliders;
  w.physics.addStatic(river);
  return w;
}

export async function makeWorld(log: string[] = []): Promise<World> {
  const layout = new Layout();
  const physics = await Physics.create();
  physics.addGround(layout);
  let pid = 0;
  const people: PeopleSystem = {
    group: new THREE.Group(),
    spawn: (look) => ({ id: pid++, look, pos: new THREE.Vector3(), heading: 0, anim: 'idle', speed: 0, visible: true, matrix: null }) as PersonHandle,
    receive: (h) => h.pos.clone().add(new THREE.Vector3(Math.sin(h.heading) * 0.4, 1, Math.cos(h.heading) * 0.4)),
    remove() {}, addCrowd: () => ({ excitement: 0, density: 1, visible: true }), update() {},
  };
  const o = layout.place('oficina');
  const b = layout.place('bumbodromo');
  return {
    layout, physics, people, dynamic: new THREE.Group(), camera: new THREE.PerspectiveCamera(),
    fx: noop<FxSystem>({ group: new THREE.Group() }), audio: noop<AudioSystem>({ nowPlaying: null, musicBeat: undefined }, ['unlock']),
    ui: noop<GameUi>({ blocking: false, touch: { active: false } as GameUi['touch'], toast: (t: string) => void log.push(`toast ${t}`), jobResult: (r) => void log.push(`${r.ok ? 'OK' : 'FAIL'} ${r.kind} ${r.stars}* R$${r.total} fame ${r.fame} | ${r.comment}`), levelUp: (l) => void log.push(`LEVEL ${l.level} ${l.title}`), pop: () => {},
      request: async () => false,
      dialogue: async (lines, vars) => { for (const l of lines) log.push(`SAYS ${tr((typeof l.who === 'string' ? SPEAKERS[l.who] : l.who).name)}: ${tr(l.text, vars)}`); } } as Partial<GameUi>, ['chapter', 'summary', 'ending', 'fade']),
    input: { drive: { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false }, horn: false, lookBack: false, interactHeld: false, lookX: 0, lookY: 0, looking: false, usingPad: false, cruise: false, rumble() {} },
    model: stubMotocar(), makeMotocar: stubMotocar, makeCargo: () => new THREE.Object3D(), makeOx: dancingOx, traffic: null, peds: null, props: null,
    river: { bell: new THREE.Vector3(), boats: [] },
    arena: { finish: { x: 0, y: b.y, z: b.z - 6, heading: 0 }, stage: new THREE.Vector3(0, b.y, b.z + 40), setShow() {} },
    garage: { spot: { x: o.x, y: o.y, z: o.z, heading: o.heading }, camera: { pos: [o.stop.x, o.y + 2, o.stop.z], look: [o.x, o.y + 1, o.z] } },
    store: new MemoryStore(),
  };
}
