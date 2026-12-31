import { Matrix4, PerspectiveCamera, Vector3, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import type { FrameCtx, PersonHandle } from '../src/core/contracts';
import { Game } from '../src/game/game';
import { dancingOx, type DancingOx } from '../src/world/dancingOx';
import { createRehearsals } from '../src/world/rehearsal';
import { streetEvent } from '../src/world/streetEvent';
import { alongPoly, ENSAIO_END } from '../src/world/layout';
import { insideHall, PALCO_Z } from '../src/world/arena/currais';
import { GROUP, groups, RAPIER } from '../src/physics/physics';
import { MOTOCAR } from '../src/vehicle/spec';
import { makeWorld } from './stubs';

it.each(['garantido', 'caprichoso'] as const)('%s dances the same steps in the arena as at the curral', async (team) => {
  const w = await makeWorld(), g = new Game(w), boi = dancingOx(team), twin = dancingOx(team);
  Object.assign(g, { dancer: boi, finaleT: 0.001 });
  const parts = ({ ox }: DancingOx) => { const out: number[] = []; ox.updateMatrixWorld(true); ox.children.forEach((c) => c.traverse((o) => out.push(...o.matrix.elements))); return out; };
  const poses = new Set<string>();
  for (const beat of [0, 0.5, 1.5, 3, 8.4, 13]) {
    Object.assign(w.audio, { musicBeat: beat });
    g['stepShow'](0);
    const at = twin.dance(beat);
    expect(parts(boi)).toEqual(parts(twin));
    expect(boi.ox.rotation.y).toBe(twin.ox.rotation.y);
    expect(boi.ox.position.toArray()).toEqual([at.x, 0, at.z]);
    poses.add(parts(boi).map((v) => v.toFixed(3)).join());
  }
  expect(poses.size).toBe(6);
});

describe.each(['garantido', 'caprichoso'] as const)('%s street ensaio', (team) => {
  it('keeps the outside world in side, wide and elevated views of the hall', async () => {
    const { layout } = await makeWorld(), yard = layout.place(`curral_${team}`);
    const camera = new PerspectiveCamera(49, 16 / 9, 0.12, 4200);
    camera.position.set(yard.x, yard.y + 5.7, yard.z - 9);
    const inside = (x: number) => {
      camera.lookAt(yard.x + x, yard.y + 2.45, yard.z + PALCO_Z);
      camera.updateMatrixWorld();
      return insideHall(camera, yard);
    };
    expect(inside(0)).toBe(true);
    expect(inside(18)).toBe(false);
    camera.aspect = 4;
    camera.updateProjectionMatrix();
    expect(inside(0)).toBe(false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    camera.position.y += 18;
    expect(inside(0)).toBe(false);
  });

  it('plays all four sections in time on stage and in the street and releases actors on departure', async () => {
    const { layout, people } = await makeWorld();
    const troupe = new Set<PersonHandle>(), spawn = people.spawn;
    people.spawn = look => {
      const h = spawn(look);
      troupe.add(h);
      return h;
    };
    people.remove = h => { troupe.delete(h); };
    const stage = createRehearsals(layout, people);
    const camera = new PerspectiveCamera(), player = new Vector3();
    const frame = (musicBeat: number) => stage.update!({ camera, player, musicBeat, time: 0, night: 1 } as FrameCtx);
    const e = layout.streetEvent = streetEvent(layout, 'rehearsal', team);
    frame(0);
    expect(troupe.size).toBe(0);
    camera.position.set(e.x - 12, 3, e.z);
    player.copy(camera.position).x -= 8;
    frame(0);
    const street = stage.group.getObjectByName(`ensaio-${team}`)!;
    const palco = stage.group.getObjectByName(`palco-${team}`)!;
    const sections = new Set(['surdo', 'caixa', 'rocar', 'palminha']);
    const musicians = (onStage: boolean) => [...troupe].filter(h => h.look.onStage === onStage && h.look.drum);
    expect(musicians(false)).toHaveLength(16);
    expect(musicians(true)).toHaveLength(18);
    expect([...troupe].every(h => h.look.team === team)).toBe(true);
    for (const stage of [false, true]) expect(new Set(musicians(stage).map(h => h.look.drum))).toEqual(sections);
    const ox = stage.group.getObjectByName(`boi-${team}`)!;
    const head = ox.getObjectByName('head')!;
    const sticks = street.getObjectByName('mallets') as InstancedMesh;
    const drums = street.getObjectByName('drums') as InstancedMesh;
    const snares = street.getObjectByName('baquetas') as InstancedMesh;
    const shakers = palco.getObjectByName('rocar') as InstancedMesh;
    const blocks = street.getObjectByName('palminhas') as InstancedMesh;
    const matrix = new Matrix4();
    const gap = (i: number) => {
      (i < sticks.count ? sticks : snares).getMatrixAt(i % sticks.count, matrix);
      const tip = new Vector3(0, 0.3, 0).applyMatrix4(matrix);
      drums.getMatrixAt(Math.floor(i / 2), matrix);
      return tip.y - new Vector3(0, 0.868, 0).applyMatrix4(matrix).y;
    };
    const x = ox.position.x, headHeight = head.getWorldPosition(new Vector3()).y;
    const position = (mesh: InstancedMesh, i: number) => {
      mesh.getMatrixAt(i, matrix);
      return new Vector3().setFromMatrixPosition(matrix);
    };
    const clappers = () => position(blocks, 0).distanceTo(position(blocks, 1));
    const atRest = position(shakers, 0);
    expect(clappers()).toBeLessThan(0.05);
    expect(gap(0)).toBeCloseTo(0.035);
    expect(gap(1)).toBeGreaterThan(0.5);
    frame(0.25);
    expect(clappers()).toBeGreaterThan(0.35);
    expect(atRest.distanceTo(position(shakers, 0))).toBeGreaterThan(0.1);
    frame(0.5);
    expect(gap(9)).toBeCloseTo(0.014);
    expect(gap(1)).toBeGreaterThan(0.2);
    frame(1);
    expect(gap(1)).toBeCloseTo(0.035);
    expect(Math.abs(ox.position.x - x)).toBeGreaterThan(0.3);
    frame(8.4);
    expect(head.getWorldPosition(new Vector3()).y).toBeLessThan(headHeight - 0.25);
    layout.streetEvent = streetEvent(layout, 'procession', team);
    const yard = layout.place(`curral_${team}`);
    camera.position.set(yard.x, 3, yard.z + PALCO_Z);
    frame(11);
    expect(musicians(false)).toHaveLength(0);
    expect(musicians(true)).toHaveLength(18);
    expect(street.visible).toBe(false);
    layout.streetEvent = e;
    camera.position.set(e.x - 12, 3, e.z);
    frame(12);
    expect(stage.group.getObjectByName(`boi-${team}`)).toBe(ox);
    expect(musicians(false)).toHaveLength(16);
    camera.position.x += 200;
    frame(13);
    expect(troupe.size).toBe(0);
  });

  it('blocks both ends and side entry only during the ensaio, with room on both sidewalks', async () => {
    const { layout, physics } = await makeWorld();
    const e = streetEvent(layout, 'rehearsal', team), road = layout.edges[e.edge!];
    const car = new RAPIER.Cuboid(MOTOCAR.halfW, 0.55, MOTOCAR.halfL);
    const blocked = (along: number, side: number) => {
      const p = alongPoly(road.pts, road.length / 2 + along);
      const x = p.x - p.dz * side, z = p.z + p.dx * side, a = Math.atan2(p.dx, p.dz) / 2;
      return physics.world.intersectionWithShape({ x, y: layout.groundAt(x, z).y + 0.9, z },
        { x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }, car, undefined, groups(GROUP.PLAYER, GROUP.BARRIER));
    };
    layout.streetEvent = e;
    physics.step();
    for (let d = -ENSAIO_END; d <= ENSAIO_END; d++) {
      for (const side of [-1, 1]) {
        expect(blocked(d, side * 5.1)).toBeNull();
        expect(blocked(d, side * (road.width / 2 - 0.1))).not.toBeNull();
      }
      expect(blocked(d, 0)).not.toBeNull();
    }
    layout.streetEvent = null;
    physics.step();
    expect(blocked(0, 0)).toBeNull();
  });
});
