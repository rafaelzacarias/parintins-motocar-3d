import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Pedestrians } from '../src/actors/pedestrians';
import type { PeopleSystem, PersonHandle, PersonLook } from '../src/core/contracts';
import { G } from '../src/gfx/globals';
import { Layout } from '../src/world/layout';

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
