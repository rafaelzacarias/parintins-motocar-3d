import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { LOCALS, Pedestrians } from '../src/actors/pedestrians';
import type { PeopleSystem, PersonHandle, PersonLook } from '../src/core/contracts';
import { angleDiff } from '../src/core/math';
import { G } from '../src/gfx/globals';
import { createCurrais } from '../src/world/arena';
import { Layout } from '../src/world/layout';
import { installFakeDom } from './fakeDom';

installFakeDom();

/** Stand-in for the renderer: only keeps the handles. */
function fakePeople() {
  const alive = new Set<PersonHandle>();
  let id = 0;
  const people: PeopleSystem = {
    group: new THREE.Group(),
    spawn(look: PersonLook) {
      const h: PersonHandle = { id: ++id, look, pos: new THREE.Vector3(), heading: 0, anim: 'idle', speed: 0, visible: true, matrix: null };
      alive.add(h);
      return h;
    },
    receive: () => { throw new Error('Unexpected delivery to a pedestrian'); },
    remove: (h) => void alive.delete(h),
    addCrowd: () => ({ excitement: 0, density: 0, visible: true }),
    update() {},
  };
  return { people, alive };
}

let layout: Layout;
beforeAll(() => {
  layout = new Layout();
});

const DT = 1 / 60;

describe('pedestrians', () => {
  it('nobody is run over by a motocar tearing along the sidewalk', () => {
    const { people, alive } = fakePeople();
    const peds = new Pedestrians(layout, people, 'high', 3);
    let dodges = 0;
    peds.events.on('dodge', () => dodges++);
    const ring = layout.blocks.find((b) => b.kind === 'commerce')!.inner;
    const pos = new THREE.Vector3(ring[0][0], 0, ring[0][1]);
    const vel = new THREE.Vector3();
    let closest = Infinity;
    for (let lap = 0, i = 1; lap < 2 * ring.length; ) {
      const [x, z] = ring[i % ring.length];
      const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.4) {
        i++;
        lap++;
        continue;
      }
      const v = Math.min(14, d / DT);
      vel.set((dx / d) * v, 0, (dz / d) * v);
      pos.addScaledVector(vel, DT);
      peds.step(DT, { pos, vel, honking: false });
      for (const h of alive) closest = Math.min(closest, Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z));
    }
    expect(closest).toBeGreaterThan(1);
    expect(dodges).toBeGreaterThan(3);
  });

  it('keeps the street populated around the player, feet on the ground, and shrinks in the rain', () => {
    const { people, alive } = fakePeople();
    const peds = new Pedestrians(layout, people, 'high', 5);
    const pos = new THREE.Vector3(60, 0, 190), vel = new THREE.Vector3(9, 0, 0);
    for (let i = 0; i < 1500; i++) {
      pos.x = 60 + 170 * Math.sin(i / 500);
      peds.step(DT, { pos, vel, honking: false });
    }
    expect(alive.size).toBeGreaterThan(50);
    for (const h of alive) {
      expect(Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z)).toBeLessThan(150);
      expect(Math.abs(h.pos.y - layout.groundAt(h.pos.x, h.pos.z).y)).toBeLessThan(0.25);
    }
    peds.clearAround(pos.x, pos.z, 200);
    expect(alive.size).toBe(0);
    peds.density = 0.3;
    for (let i = 0; i < 900; i++) peds.step(DT, { pos, vel, honking: false });
    expect(alive.size).toBeLessThan(45);
  });

  it('fills the street at once after a teleport', () => {
    const { people, alive } = fakePeople();
    const peds = new Pedestrians(layout, people, 'high', 11);
    const vel = new THREE.Vector3();
    peds.step(DT, { pos: new THREE.Vector3(-260, 0, 180), vel, honking: false });
    const pos = new THREE.Vector3(170, 0, 260);
    peds.step(DT, { pos, vel, honking: false });
    expect([...alive].filter((h) => Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z) < 120).length).toBeGreaterThan(45);
  });

  it('each person in view has one thing to say to a driver who gets close, and turns to say it', () => {
    const { people } = fakePeople();
    const peds = new Pedestrians(layout, people, 'high', 5);
    const ring = layout.blocks.find((b) => b.kind === 'commerce')!.inner;
    const pos = new THREE.Vector3(ring[0][0], 0, ring[0][1]), vel = new THREE.Vector3(), heading = Math.atan2(ring[1][0] - pos.x, ring[1][1] - pos.z);
    const met = new Set<PersonHandle>();
    for (let i = 0; i < 40 / DT; i++) {
      peds.step(DT, { pos, vel, honking: false });
      const b = peds.engage(pos, heading, 0, 1);
      if (!b) continue;
      const dx = b.who.pos.x - pos.x, dz = b.who.pos.z - pos.z;
      expect(Math.hypot(dx, dz)).toBeLessThan(9);
      expect(dx * Math.sin(heading) + dz * Math.cos(heading), 'not behind the back').toBeGreaterThan(-1.5);
      expect(met.has(b.who), 'again already?').toBe(false);
      met.add(b.who);
      if (b.doing !== 'walk') continue;
      for (let k = 0; k < 40; k++) peds.step(DT, { pos, vel, honking: false });
      expect(Math.cos(b.who.heading - Math.atan2(pos.x - b.who.pos.x, pos.z - b.who.pos.z))).toBeGreaterThan(0.9);
    }
    expect(met.size).toBeGreaterThan(1);
    expect(peds.engage(new THREE.Vector3(0, 0, -200), 0, 0, 1), 'out on the river').toBeNull();
  });

  it.each(Object.entries(LOCALS))('most of the people at %s call out to a motocar that drives by, however far from the road they stand', (id, crew) => {
    const { people } = fakePeople(), peds = new Pedestrians(layout, people, 'low', 4), { stop, x, z, heading } = layout.place(id);
    const posts = crew.map(([, a, d]) => new THREE.Vector3(x + Math.cos(heading) * a + Math.sin(heading) * d, 0, z - Math.sin(heading) * a + Math.cos(heading) * d));
    const pos = new THREE.Vector3(), vel = new THREE.Vector3(), speed = 8, heard = new Set<number>();
    for (let s = -35; s < 0; s += speed * DT) {
      pos.set(stop.x + Math.sin(stop.heading) * s, 0, stop.z + Math.cos(stop.heading) * s);
      peds.step(DT, { pos, vel, honking: false });
      const at = peds.engage(pos, stop.heading, speed, 1)?.who.pos;
      if (at) heard.add(posts.findIndex((p) => Math.hypot(p.x - at.x, p.z - at.z) < 0.5));
    }
    heard.delete(-1);
    expect(heard.size).toBeGreaterThan(crew.length / 2);
  });

  it('a crowd speaks too, one shout at a time and only once everybody has turned up', () => {
    const { people } = fakePeople();
    const peds = new Pedestrians(layout, people, 'high', 5);
    const pos = new THREE.Vector3(0, 0, -200), vel = new THREE.Vector3();
    let there = false;
    peds.useCrowd([{ x: 4, y: 1, z: -194, heading: 0, team: 'garantido' }, { x: 0, y: 1, z: -205, heading: 0, team: 'garantido' }], () => there);
    expect(peds.engage(pos, 0, 0, 1)).toBeNull();
    there = true;
    expect(peds.engage(pos, 0, 0, 1)).toMatchObject({ team: 'garantido', who: { look: { kind: 'fan' }, pos: { x: 4, z: -194 } } });
    expect(peds.engage(pos, 0, 0, 1)).toBeNull();
    for (let i = 0; i < 7 / DT; i++) peds.step(DT, { pos, vel, honking: false });
    expect(peds.engage(pos, 0, 0, 1)).not.toBeNull();
  });

  it('lets a visible event crowd call across a barricade and answer the horn without a nearby walker', () => {
    const city = new Layout(), peds = new Pedestrians(city, fakePeople().people, 'low', 5);
    const pos = new THREE.Vector3(0, 0, -200), vel = new THREE.Vector3();
    const point = { x: 3, y: 1, z: -185, heading: 0 };
    const replies: number[] = [];
    peds.events.on('cheer', ({ who }) => replies.push(who.pos.z));
    peds.useCrowd([point], () => !!city.streetEvent, true);
    peds.step(DT, { pos, vel, honking: true });
    expect(replies).toEqual([]);
    peds.step(DT, { pos, vel, honking: false });
    city.streetEvent = { kind: 'procession', x: point.x, z: point.z };
    peds.step(DT, { pos, vel, honking: true });
    expect(replies).toEqual([point.z]);
    expect(peds.engage(pos, 0, 0, 1)).toBeNull();
    for (let i = 0; i < 7 / DT; i++) peds.step(DT, { pos, vel, honking: false });
    expect(peds.engage(pos, 0, 0, 1)?.who.pos.z).toBe(point.z);
  });

  it.each(['low', 'high'] as const)('nobody lines up around the boi of a curral: visitors move about and take pictures (%s)', (quality) => {
    const { colliders, gatherings } = createCurrais(layout, quality);
    for (const id of ['curral_garantido', 'curral_caprichoso']) {
      const { people, alive } = fakePeople(), peds = new Pedestrians(layout, people, quality, 21);
      peds.useStatues(colliders);
      const place = layout.place(id), { stop } = place, boi = colliders.find((c) => c.tag === 'statue' && Math.sign((c as { pos: number[] }).pos[0]) === Math.sign(place.x)) as { pos: number[]; r: number };
      const from = (p: { x: number; z: number }) => Math.hypot(p.x - boi.pos[0], p.z - boi.pos[2]);
      expect(gatherings.flatMap((g) => g.points).filter((p) => from(p) < 10)).toEqual([]);

      // Arrives along the street rather than out of thin air: they have to be there before anybody can see them pop up.
      const pos = new THREE.Vector3(stop.x - 140, 0, stop.z), vel = new THREE.Vector3(12, 0, 0);
      for (; pos.x < stop.x; pos.x += 12 * DT) peds.step(DT, { pos, vel, honking: false });
      vel.set(0, 0, 0);
      const inside = () => [...alive].filter((h) => from(h.pos) < 14);
      const start = new Map(inside().map((h) => [h, h.pos.clone()])), far = new Map<PersonHandle, number>();
      expect(start.size).toBeGreaterThan(6);
      let staring = 0, seen = 0, shots = 0;
      for (let i = 0; i < 60 / DT; i++) {
        peds.step(DT, { pos, vel, honking: false });
        for (const [h, p] of start) far.set(h, Math.max(far.get(h) ?? 0, h.pos.distanceTo(p)));
        if (i % 30) continue;
        for (const h of inside()) {
          expect(from(h.pos)).toBeGreaterThan(boi.r + 0.2);
          seen++;
          if (h.anim === 'photo') shots++;
          else if (h.speed === 0 && Math.abs(angleDiff(h.heading, Math.atan2(boi.pos[0] - h.pos.x, boi.pos[2] - h.pos.z))) < 0.7) staring++;
        }
      }
      expect(Math.min(...far.values())).toBeGreaterThan(2);
      expect(shots / seen).toBeGreaterThan(0.1);
      expect(shots / seen).toBeLessThan(0.5);
      expect(staring / seen).toBeLessThan(0.1);
    }
  });

  it('whoever is taking a picture of the boi talks about that, without putting the phone down', () => {
    const { people, alive } = fakePeople(), peds = new Pedestrians(layout, people, 'high', 21), { stop } = layout.place('curral_garantido');
    peds.useStatues(createCurrais(layout, 'high').colliders);
    const pos = new THREE.Vector3(stop.x, 0, stop.z), vel = new THREE.Vector3();
    let h: PersonHandle | undefined;
    for (let i = 0; i < 60 / DT && !h; i++) {
      peds.step(DT, { pos, vel, honking: false });
      h = [...alive].find((p) => p.anim === 'photo');
    }
    const b = peds.engage(new THREE.Vector3(h!.pos.x, 0, h!.pos.z - 1), 0, 0, 1);
    expect(b?.who).toBe(h);
    expect(b?.doing).toBe('photo');
    expect(h!.anim).toBe('photo');
  });

  it.each([['at noon', 0], ['after dark', 1]])('greets a honking driver and has dancers outside the currais %s', (_, night) => {
    const { people, alive } = fakePeople();
    G.uNight.value = night;
    try {
      const peds = new Pedestrians(layout, people, 'high', 9);
      const stop = layout.place('curral_garantido').stop;
      const pos = new THREE.Vector3(stop.x, 0, stop.z), vel = new THREE.Vector3();
      let cheers = 0;
      peds.events.on('cheer', () => cheers++);
      peds.step(DT, { pos, vel, honking: false });
      const dancers = [...alive].filter((h) => h.anim === 'dance');
      expect(dancers.length).toBeGreaterThan(6);
      expect(dancers.every((h) => h.look.kind === 'fan' && h.look.team === 'garantido')).toBe(true);
      peds.step(DT, { pos, vel, honking: true });
      expect(cheers).toBeGreaterThan(0);
      expect([...alive].some((h) => h.anim === 'cheer' || h.anim === 'wave')).toBe(true);
    } finally {
      G.uNight.value = 0;
    }
  });
});
