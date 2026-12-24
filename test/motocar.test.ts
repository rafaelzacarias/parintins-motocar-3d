import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACCESSORIES } from '../src/game/data';
import type { AccessoryId, Loadout, MotocarPose } from '../src/vehicle/contracts';
import { defaultLook, type DriverLook, HAIRS, HATS, LOOKS, SEXES, TOPS, BOTTOMS } from '../src/vehicle/look';
import { createMotocar } from '../src/vehicle/model';
import { ACCESSORY_PARTS } from '../src/vehicle/model/accessories';
import { Kit, LAYERS } from '../src/vehicle/model/kit';
import { BODY_PARTS, WHEEL_PARTS } from '../src/vehicle/model/parts';
import { B, GRIP, REST } from '../src/vehicle/model/rig';
import { buildDriver, Rider } from '../src/vehicle/model/rider';
import { J, JOINTS, restState, RiderPose, SHOULDER } from '../src/vehicle/model/riderPose';
import { shirt } from '../src/vehicle/model/wardrobe';
import { MOTOCAR as M } from '../src/vehicle/spec';

const STOCK: Loadout = { engine: 0, tires: 0, brakes: 0, suspension: 0, tank: 0, bed: 0, straps: 0, canopy: 0, guarana: 0, sound: 0, lights: 0, horn: 'bibi', paint: 'ferrugem', accessories: [], team: 'garantido' };
const MAX: Loadout = { ...STOCK, engine: 4, tires: 3, brakes: 3, suspension: 3, tank: 3, bed: 3, straps: 3, canopy: 3, guarana: 3, sound: 3, lights: 2, horn: 'toada', team: 'caprichoso' };
const TIERS = { engine: 5, tires: 4, brakes: 4, suspension: 4, tank: 4, bed: 4, straps: 4, canopy: 4, guarana: 4, sound: 4, lights: 3 } as const;

/** Just enough of a canvas for the livery painters to run headless. */
const ctx = new Proxy({} as Record<string, unknown>, {
  get: (t, k: string) => t[k] ?? (k === 'measureText' ? () => ({ width: 100 }) : k.startsWith('create') ? () => ({ addColorStop() {} }) : () => undefined),
  set: (t, k: string, v) => ((t[k] = v), true),
});
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });

/** Most triangles a driver may have, whatever the hair and the hat. */
const DRIVER_TRIS = 13000;
const PARTS = [...BODY_PARTS, ...WHEEL_PARTS];
const build = (l: Loadout, parts = PARTS) => parts.map((p) => {
  const k = new Kit();
  p.build(k, l);
  const out = k.build();
  return { id: p.id, chunks: LAYERS.map((n) => out[n]) };
});
const tris = (parts: ReturnType<typeof build>) => parts.reduce((s, p) => s + p.chunks.reduce((t, c) => t + c.idx.length / 3, 0), 0);

/** Every tier of every category, on a stock and on a maxed vehicle. */
const variants: Loadout[] = [STOCK, MAX];
for (const base of [STOCK, MAX]) for (const [k, n] of Object.entries(TIERS)) for (let t = 0; t < n; t++) variants.push({ ...base, [k]: t });

/** Every accessory at once, on everything that can stand where they go. */
const ALL = ACCESSORIES.map((a) => a.id);
const dressed: Loadout[] = [];
for (const bed of [0, 1, 2, 3]) for (const canopy of [0, 1, 2, 3]) for (const straps of [0, 3]) for (const sound of [0, 3]) dressed.push({ ...STOCK, bed, canopy, straps, sound, accessories: ALL });

describe('motocar model', () => {
  it('builds finite, well-formed geometry and keeps the cargo box clear at every tier', () => {
    const e = 0.004, half = M.bed.w / 2 - 0.13, back = M.bed.z - M.bed.l / 2 + e, front = M.bed.z + M.bed.l / 2 - e;
    for (const [l, parts] of [...variants.map((v) => [v, PARTS] as const), ...dressed.map((v) => [v, ACCESSORY_PARTS] as const)]) for (const p of build(l, [...parts])) for (const c of p.chunks) {
      const label = `${p.id} ${JSON.stringify(l)}`;
      let bad = 0, inside = 0;
      for (let i = 0; i < c.n; i++) {
        const x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2];
        if (!Number.isFinite(x + y + z + c.nor[i * 3] + c.nor[i * 3 + 1] + c.nor[i * 3 + 2] + c.uv[i * 2] + c.uv[i * 2 + 1])) bad++;
        // Benches may overhang the outer 12 cm at rail height; everything else stays out up to the eaves.
        if (Math.abs(x) < half && z > back && z < front && y > M.bed.floorY + e && y < M.bed.floorY + 1.25) inside++;
      }
      for (const i of c.idx) if (i >= c.n) bad++;
      expect(bad, label).toBe(0);
      expect(inside, label).toBe(0);
    }
  }, 60000);

  it('stays inside the triangle budget, rider included', () => {
    const rider = new Rider(new THREE.Object3D(), new THREE.MeshBasicMaterial(), new THREE.Sphere());
    rider.dress(defaultLook('garantido'), 'garantido');
    expect(rider.mesh.geometry.index!.count / 3).toBeLessThan(DRIVER_TRIS);
    expect(tris(build(STOCK)) + DRIVER_TRIS).toBeLessThan(60000);
    expect(tris(build(MAX)) + DRIVER_TRIS).toBeLessThan(90000);
    expect(tris(build({ ...STOCK, accessories: ALL }, [...ACCESSORY_PARTS]))).toBeLessThan(14000);
  });

  it('shows every accessory while it is worn, and only then', () => {
    const car = createMotocar(STOCK), paint = () => ((car.root.getObjectByName('paint') as THREE.Mesh).material as THREE.MeshStandardMaterial).map!.version;
    const solid = () => (car.root.getObjectByName('solid') as THREE.Mesh).geometry.index!.count;
    const bare = solid();
    for (const id of ALL) {
      const was = paint();
      car.setLoadout({ ...STOCK, accessories: [id] });
      // The painted band is in the livery, everything else is bolted on.
      if (id === 'grafismo') expect([solid(), paint()], id).toEqual([bare, was + 1]);
      else expect(solid(), id).toBeGreaterThan(bare);
      car.setLoadout(STOCK);
      expect(solid(), id).toBe(bare);
    }
    // Saved by another version of the game: nothing to show, no harm done.
    car.setLoadout({ ...STOCK, accessories: ['cocar-de-led' as AccessoryId] });
    expect(solid()).toBe(bare);
    car.dispose();
  });

  it('sculpts every driver there can be out of sound geometry, within the same budget', () => {
    const size = (o: Partial<DriverLook>) => {
      const { solid: c } = buildDriver({ ...defaultLook('garantido'), ...o }, 'garantido'), label = JSON.stringify(o);
      expect(c.pos.every(Number.isFinite) && c.nor.every(Number.isFinite) && c.uv.every(Number.isFinite), label).toBe(true);
      expect(c.idx.every((i) => i < c.n) && c.si.every((b) => b < JOINTS), label).toBe(true);
      return c.idx.length / 3;
    };
    for (const { id: sex } of SEXES) {
      // Head and clothes are built apart: the heaviest of each make the heaviest driver.
      const heads = HAIRS.flatMap(({ id: hair }) => HATS.map(({ id: hat }) => size({ sex, hair, hat })));
      const clothes = TOPS.flatMap(({ id: top }) => BOTTOMS.map(({ id: bottom }) => size({ sex, top, bottom })));
      expect(Math.max(...heads) + Math.max(...clothes) - size({ sex })).toBeLessThan(DRIVER_TRIS);
    }
  }, 60000);

  it('shows every choice about the driver, on the model or in print', () => {
    // What it is made of, and everything that is painted on the shirt.
    const seen = (look: DriverLook) => {
      const { solid: c } = buildDriver(look, 'caprichoso'), ink: unknown[] = [];
      const pen = new Proxy({} as Record<string, unknown>, { get: (_, k: string) => (k === 'measureText' ? () => ({ width: 100 }) : (...a: unknown[]) => void ink.push(k, ...a)), set: (_, k, v) => !!ink.push(k, v) });
      for (const back of [true, false]) shirt(pen as unknown as CanvasRenderingContext2D, 480, 640, { look, team: 'caprichoso', name: 'X' }, back);
      return `${c.idx.length}:${c.col.reduce((a, b) => (a * 31 + b) | 0, 7)}:${c.pos.reduce((a, b) => (a * 31 + Math.round(b * 1e4)) | 0, 7)}:${JSON.stringify(ink)}`;
    };
    const base: DriverLook = { ...defaultLook('caprichoso'), hat: 'nada', top: 'camiseta' };
    for (const k of Object.keys(LOOKS) as (keyof DriverLook)[]) expect(new Set(LOOKS[k].map((o) => seen({ ...base, [k]: o.id }))).size, k).toBe(LOOKS[k].length);
  }, 60000);

  it('makes every upgrade tier visibly different', () => {
    const print = (l: Loadout) => build(l).map((p) => p.chunks.map((c) => `${c.idx.length}:${c.col.reduce((a, b) => (a * 31 + b) | 0, 7)}:${c.pos.reduce((a, b) => (a * 31 + Math.round(b * 1e4)) | 0, 7)}`).join()).join();
    for (const [k, n] of Object.entries(TIERS)) expect(new Set(Array.from({ length: n }, (_, t) => print({ ...STOCK, [k]: t }))).size, k).toBe(n);
  }, 60000);

  it('never lets go of the handlebar', () => {
    const steer = new THREE.Matrix4(), grip = new THREE.Vector3();
    for (const pose of [new RiderPose(SHOULDER.m), new RiderPose(SHOULDER.f)]) for (const angle of [-0.6, 0, 0.6]) for (const o of [{}, { crouch: 1, lean: 1 }, { stand: 1, lean: -1 }, { back: 1 }]) {
      steer.multiplyMatrices(REST[B.steer], new THREE.Matrix4().makeRotationY(angle));
      pose.solve({ ...restState(), steer: angle, ...o }, steer);
      for (const [s, hand, fore] of [[1, J.handL, J.foreL], [-1, J.handR, J.foreR]] as const) {
        grip.set(s * GRIP[0], GRIP[1], GRIP[2]).applyMatrix4(steer);
        expect(pose.pos[hand].distanceTo(grip)).toBeCloseTo(Math.hypot(0.08, 0.021), 3);
        const tip = new THREE.Vector3(0, pose.pos[fore].distanceTo(pose.pos[hand]), 0).applyQuaternion(pose.rot[fore]).add(pose.pos[fore]);
        expect(tip.distanceTo(pose.pos[hand])).toBeLessThan(1e-4);
      }
    }
  });

  it('rebuilds only what a loadout change touches and frees what it replaces', () => {
    const car = createMotocar(STOCK), geo = (n: string) => (car.root.getObjectByName(n) as THREE.SkinnedMesh).geometry;
    const solid = geo('solid'), paint = geo('paint'), rider = geo('rider');
    car.setLoadout({ ...STOCK, paint: 'onca' });
    expect([geo('solid'), geo('paint'), geo('rider')].map((g, i) => g === [solid, paint, rider][i])).toEqual([true, true, true]);
    let freed = 0;
    solid.addEventListener('dispose', () => freed++);
    car.setLoadout({ ...STOCK, paint: 'onca', horn: 'boi' });
    expect(geo('solid')).not.toBe(solid);
    expect(freed).toBe(1);
    expect(geo('paint')).toBe(paint);
    expect(geo('rider')).toBe(rider);
    car.setDriver(defaultLook('garantido'));
    expect(geo('rider')).toBe(rider);
    rider.addEventListener('dispose', () => freed++);
    car.setDriver({ ...defaultLook('garantido'), sex: 'f', hair: 'liso' });
    expect(geo('rider')).not.toBe(rider);
    expect(freed).toBe(2);
    car.dispose();
  });

  it('reports exhaust in world space, benches facing inwards and a headlight that steers', () => {
    const car = createMotocar(MAX);
    car.root.position.set(100, 5, -40);
    car.root.rotation.y = Math.PI / 2;
    // Heading +90 degrees looks along +x, so the tail pipes are on the -x side.
    const a = car.exhaustPos(new THREE.Vector3()), b = car.exhaustPos(new THREE.Vector3());
    for (const p of [a, b]) {
      expect(p.x).toBeLessThan(98.5);
      expect(p.y).toBeGreaterThan(5);
    }
    expect(Math.abs(a.z - b.z)).toBeGreaterThan(0.5);
    expect(car.seats()).toHaveLength(4);
    for (const s of car.seats()) expect(Math.sin(s.heading) * s.x).toBeLessThan(0);

    const wild: MotocarPose = {
      steer: 0.6, wheels: [{ spin: 900, travel: 0.3, contact: false }, { spin: -900, travel: -0.3, contact: false }, { spin: 5, travel: 0.3, contact: true }],
      speed: 40, throttle: 1, brake: 1, reverse: true, boost: true, headlight: true, lean: -1, airborne: true, damage: 1, dirt: 1, horn: true, rpm: 1,
    };
    for (let i = 0; i < 240; i++) car.update(wild, i % 50 ? 1 / 60 : 0.2, 1);
    car.root.updateMatrixWorld(true);
    car.root.traverse((o) => expect(o.matrixWorld.elements.every(Number.isFinite), o.name).toBe(true));
    expect((car.root.userData.headlight as { x: number }).x).toBeGreaterThan(0.03);
    car.dispose();
  });
});
