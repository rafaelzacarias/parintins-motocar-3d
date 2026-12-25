/**
 * Likeness bench: everybody under their own portrait, in the light, ink and grading of the game. What one drawing has, the
 * other needs too: hair, hat, print, and above all the face.
 *
 *   __locals(from, count, opts)     the regulars of src/game/cast.ts
 *   __people(looks, opts)           any PersonLook
 *   __drivers(looks, team, opts)    any DriverLook, without the motocar
 *
 * opts: `turn` swings the camera (degrees), `hour`, `anim`, `view`: 'bust' | 'face' | 'body', `bare` leaves the portraits out.
 * All of them draw one frame and return what it took. `__advance(seconds)` lets time pass, `__draw()` draws again.
 */
import * as THREE from 'three';
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import '../src/ui/styles.css';
import { createPeople } from '../src/actors/people';
import type { FrameCtx, PersonAnim, PersonHandle, PersonLook, Quality, Team } from '../src/core/contracts';
import { Engine } from '../src/core/engine';
import { CLIENTS, tint, TOURISTS } from '../src/game/cast';
import { G } from '../src/gfx/globals';
import { driverFace } from '../src/ui/driver';
import { localPortrait } from '../src/ui/faces';
import type { MotocarModel, MotocarPose } from '../src/vehicle/contracts';
import { defaultLook, type DriverLook } from '../src/vehicle/look';
import { createMotocar } from '../src/vehicle/model';
import { STOCK } from '../src/vehicle/tune';
import { Atmosphere } from '../src/world/atmosphere';

interface Opts {
  turn?: number;
  hour?: number;
  anim?: PersonAnim;
  view?: 'bust' | 'face' | 'body';
  bare?: boolean;
}

/** Height of what has to fit, of its middle above the feet, and the room everybody gets, in metres. */
const VIEWS = { bust: [0.7, 1.42, 0.62], face: [0.42, 1.57, 0.42], body: [2.05, 0.95, 0.8] } as const;
/** Height of a grown-up's head. */
const HEAD = 1.55;
/** How much lower somebody in the saddle is. */
const SADDLE = 0.1;
const REST: MotocarPose = {
  steer: 0, wheels: [{ spin: 0, travel: 0, contact: true }, { spin: 0, travel: 0, contact: true }, { spin: 0, travel: 0, contact: true }],
  speed: 0, throttle: 0, brake: 0, reverse: false, boost: false, headlight: false, lean: 0, airborne: false, damage: 0, dirt: 0, horn: false, rpm: 0,
};

document.body.style.cssText = 'margin:0;background:#2c5a44;overflow:hidden';
document.body.insertAdjacentHTML('beforeend', `<div id="view" style="position:fixed;inset:0"></div><div id="faces" style="position:fixed;inset:0 0 auto;display:flex;justify-content:center"></div>
  <style>#faces .face{border-radius:50%;border:4px solid #fff3dc;box-sizing:border-box;background:#fff3dc}#faces span{display:block;text-align:center;font:700 15px "Baloo 2 Variable";color:#fff;text-shadow:0 0 4px #000,0 0 4px #000}</style>`);

const params = new URLSearchParams(location.search);
const engine = new Engine(document.getElementById('view')!, (params.get('q') as Quality) || 'high');
engine.adaptive = false;
const { scene, camera, renderer, quality } = engine;
const sky = new Atmosphere(renderer, scene, quality);
scene.add(sky.group);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9baa0 }));
const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 5, 0.3).translate(0, 2.5, 5), new THREE.MeshStandardMaterial({ color: 0x35a39b }));
floor.receiveShadow = wall.receiveShadow = true;
const people = createPeople(quality);
scene.add(floor, wall, people.group);

const ctx: FrameCtx = { time: 0, dt: 0, camera, player: new THREE.Vector3(1e3, 0, 0), playerVel: new THREE.Vector3(), hour: 9, night: 0, rain: 0, wind: 0.3, festival: 0, quality };
let cast: PersonHandle[] = [];
const cars: MotocarModel[] = [];
let riding = 0;

function tick(dt: number) {
  ctx.dt = dt;
  ctx.time += dt;
  G.uTime.value = ctx.time;
  G.uNight.value = ctx.night;
  people.update(ctx);
  for (const c of cars) c.update(REST, dt, ctx.night);
}

function draw() {
  tick(1e-3);
  engine.render(1 / 60);
  return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
}

/** Everybody faces north, towards the camera; in the morning the light comes from the left of the picture, as in the portraits. */
function frame(n: number, faces: string[], o: Opts, low = 0) {
  const { turn = 0, hour = 9, view = 'bust', bare = false } = o, [tall, mid, gap] = VIEWS[view];
  const strip = document.getElementById('faces')!, high = bare ? 0 : Math.min(innerHeight * 0.4, innerWidth / n);
  strip.innerHTML = bare ? '' : faces.map((f) => `<div style="width:${innerWidth / n}px;text-align:center">${f}</div>`).join('');
  strip.querySelectorAll<SVGElement>('.face').forEach((s) => (s.style.width = `${high * 0.86}px`));
  // The portraits take the upper part of the picture, the people all of what is left.
  const share = 1 - high / innerHeight, fov = 18, half = Math.tan((fov * Math.PI) / 360);
  const h = Math.max(tall / share, (n * gap) / camera.aspect), d = h / (2 * half), a = Math.PI + (turn * Math.PI) / 180;
  const y = mid - low + (h * (1 - share)) / 2;
  // Seen from behind, the wall would be in the way.
  wall.visible = Math.cos(a) < 0;
  camera.fov = fov;
  camera.position.set(Math.sin(a) * d, y + 0.1, Math.cos(a) * d);
  camera.lookAt(0, y, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  ctx.hour = hour;
  sky.setTime(hour, 0);
  ctx.night = sky.night;
  sky.follow(new THREE.Vector3(), new THREE.Vector3(0, 0, 1), 0);
  sky.update(ctx);
  engine.exposureScale = 1.27 - 0.3 * sky.night;
  engine.exposure = sky.exposure;
  engine.setLook({ night: sky.night });
  return draw();
}

function clear() {
  for (const p of cast) people.remove(p);
  cast = [];
  for (const c of cars) c.root.visible = false;
  riding = 0;
}

const place = (i: number, n: number, o: Opts) => ((n - 1) / 2 - i) * VIEWS[o.view ?? 'bust'][2];

function show(looks: PersonLook[], o: Opts = {}, names: string[] = []) {
  clear();
  cast = looks.map((look, i) => {
    const p = people.spawn(look);
    // Heads line up: children get something to stand on.
    p.pos.set(place(i, looks.length, o), o.view === 'body' ? 0 : HEAD * (1 - (p as unknown as { d: { scale: number } }).d.scale), 0);
    p.heading = Math.PI;
    p.anim = o.anim ?? 'talk';
    return p;
  });
  tick(0.7);
  return frame(looks.length, looks.map((l, i) => localPortrait(l, tint(l)).s + (names[i] ? `<span>${names[i]}</span>` : '')), o);
}

function drivers(looks: Partial<DriverLook>[], team: Team = 'garantido', o: Opts = {}) {
  clear();
  riding = looks.length;
  const full = looks.map((l): DriverLook => ({ ...defaultLook(team), ...l }));
  full.forEach((l, i) => {
    if (!cars[i]) {
      cars[i] = createMotocar({ ...STOCK, team });
      cars[i].root.traverse((c) => { if ((c as THREE.Mesh).isMesh && c.name !== 'rider') c.layers.disableAll(); });
      cars[i].root.rotation.y = Math.PI;
      scene.add(cars[i].root);
    }
    cars[i].setLoadout({ ...STOCK, team });
    cars[i].setDriver(l);
    cars[i].root.position.set(place(i, riding, o), 0, 0.22);
    cars[i].root.visible = true;
  });
  tick(0.5);
  return frame(riding, full.map((l) => driverFace(l, team).s), o, SADDLE);
}

const LOCALS = [...CLIENTS, ...TOURISTS];
Object.assign(window, {
  __locals: (from = 0, count = 5, o: Opts = {}) => {
    const some = LOCALS.slice(from, from + count);
    return show(some.map((l) => l.look), o, some.map((l) => l.name));
  },
  __people: show, __drivers: drivers, __draw: draw, __engine: engine, __cast: () => cast, __cars: cars,
  __advance: (s: number) => { for (let t = 0; t < s; t += 1 / 30) tick(1 / 30); },
});
await Promise.all([document.fonts.load("40px 'Bungee'"), document.fonts.load("800 40px 'Baloo 2 Variable'")]);
show(LOCALS.slice(0, 5).map((l) => l.look));
(window as unknown as { __ready: boolean }).__ready = true;
