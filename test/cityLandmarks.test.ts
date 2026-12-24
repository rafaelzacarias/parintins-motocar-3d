import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LOCALS } from '../src/actors/pedestrians';
import { GROUP, groups, Physics, RAPIER } from '../src/physics/physics';
import { MOTOCAR } from '../src/vehicle/spec';
import { createCityLandmarks } from '../src/world/landmarks/city';
import { CURB_H, Layout } from '../src/world/layout';

const layout = new Layout();
const city = createCityLandmarks(layout, 'high');
let physics: Physics;

/** World position of a point in a place's own frame (+z towards the street). */
const at = (id: string, x: number, z: number): [number, number] => {
  const p = layout.place(id), c = Math.cos(p.heading), s = Math.sin(p.heading);
  return [p.x + x * c + z * s, p.z - x * s + z * c];
};

/** Lines a driver takes from the street into each place, in local metres. */
const DRIVES: [string, [number, number][]][] = [
  ['oficina', [[-2.5, 15], [-2.5, 3.4]]],
  ['oficina', [[-5, 14], [-4.6, 6]]],
  ['deposito_gas', [[0.5, 15], [0, 8], [0, -3]]],
  ['posto_centro', [[-9.5, 14], [-8.2, 3], [-7.4, -2.2], [7.4, -2.2], [8.2, 3], [9.5, 14]]],
  ['posto_baixa', [[-9.5, 14], [-8.2, 3], [-7.4, -2.2], [7.4, -2.2], [8.2, 3], [9.5, 14]]],
  ['posto_francesa', [[-9.5, 14], [-8.2, 3], [-7.4, -2.2], [7.4, -2.2], [8.2, 3], [9.5, 14]]],
  ['posto_centro', [[0, 14], [0, -2]]],
  ['hospital', [[0, 41], [0, 10], [9.8, 10], [10.5, 17], [23, 20], [23, 40]]],
  ['praca_cristo', [[0, 33], [1, 9]]],
  ['praca_bois', [[0, 33], [-2, 20], [-2, -12]]],
  ['campinho', [[0, 36], [-4, 12], [-26, 0], [18, -10], [18, 12], [-4, 2]]],
  ['aninga', [[0, 17], [0, 7], [12, 7]]],
  ['parananema', [[2, 17], [2, 6], [-8, 9]]],
  ['macurany', [[-2, 17], [-2, 6], [-11, 8]]],
];

beforeAll(async () => {
  physics = await Physics.create();
  physics.addGround(layout);
  physics.addStatic(city.colliders);
  physics.step();
});

describe('city landmarks', () => {
  it('keeps every drive-in free of obstacles and steps', () => {
    const body = new RAPIER.Cuboid(MOTOCAR.halfW + 0.15, 0.6, MOTOCAR.halfL);
    for (const [id, line] of DRIVES) for (let i = 1; i < line.length; i++) {
      const [ax, az] = at(id, ...line[i - 1]), [bx, bz] = at(id, ...line[i]);
      const len = Math.hypot(bx - ax, bz - az), heading = Math.atan2(bx - ax, bz - az);
      let last = NaN;
      for (let d = 0; d <= len; d += 0.25) {
        const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len;
        const hit = physics.raycast(x, layout.groundAt(x, z).y + 1.6, z, 0, -1, 0, 5)!;
        const where = `${id} leg ${i} at ${d.toFixed(1)} m`;
        expect(Math.abs(hit.y - (Number.isNaN(last) ? hit.y : last)), `step on ${where}`).toBeLessThan(0.17);
        last = hit.y;
        const block = physics.world.intersectionWithShape({ x, y: hit.y + 1, z }, { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, body, undefined, groups(0xffff, GROUP.STATIC));
        expect(block && block.translation(), `obstacle on ${where}`).toBeNull();
      }
    }
  });

  it('keeps the roads out of town clear from edge to edge', () => {
    const ball = new RAPIER.Ball(0.3), upright = { x: 0, y: 0, z: 0, w: 1 };
    for (const id of Object.keys(LOCALS)) for (let a = -26; a <= 26; a += 0.5) for (let d = 6; d <= 24; d += 0.5) {
      const [x, z] = at(id, a, d), { edge, d: off } = layout.nearestEdge(x, z);
      if (off > layout.edges[edge].width / 2 + 0.5) continue;
      const block = physics.world.intersectionWithShape({ x, y: layout.groundAt(x, z).y + 1, z }, upright, ball, undefined, groups(0xffff, GROUP.STATIC));
      expect(block && block.translation(), `on the road by ${id}, ${a} along and ${d} out`).toBeNull();
    }
  });

  it('lets the people out of town stand where nothing else does', () => {
    for (const [id, crew] of Object.entries(LOCALS)) for (const [kind, x, z] of crew) {
      const [wx, wz] = at(id, x, z), chest = layout.groundAt(wx, wz).y + 1.1;
      const wall = physics.world.intersectionWithShape({ x: wx, y: chest, z: wz }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Cylinder(0.3, 0.2), undefined, groups(0xffff, GROUP.STATIC));
      expect(wall && wall.translation(), `${kind} at ${id} ${x},${z}`).toBeNull();
    }
  });

  it('gives the upgrade scene a level floor, 5 x 5 m of room and an unobstructed camera', () => {
    const { spot, camera } = city.garage;
    const place = layout.place('oficina');
    expect(spot.y).toBeCloseTo(place.y + CURB_H, 5);
    const c = Math.cos(spot.heading), s = Math.sin(spot.heading);
    for (let u = -2.4; u <= 2.4; u += 0.6) for (let v = -2.4; v <= 2.4; v += 0.6) {
      const x = spot.x + u * c + v * s, z = spot.z - u * s + v * c;
      expect(physics.raycast(x, spot.y + 3, z, 0, -1, 0, 5)!.y).toBeCloseTo(spot.y, 2);
    }
    const from = new THREE.Vector3(...camera.pos), dir = new THREE.Vector3(spot.x, spot.y + 0.9, spot.z).sub(from);
    const dist = dir.length();
    dir.normalize();
    expect(physics.raycast(from.x, from.y, from.z, dir.x, dir.y, dir.z, dist)).toBeNull();
  });

  it('stays inside the drawing budget near and far', () => {
    let total = 0;
    for (const site of city.group.children) {
      const p = layout.place(site.name);
      const camera = new THREE.PerspectiveCamera();
      const calls = (distance: number) => {
        camera.position.set(p.x + distance, p.y + 2, p.z);
        city.update!({ camera, night: 1, time: 0, dt: 0, wind: 0.3 } as never);
        let n = 0;
        site.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) n++; });
        return n;
      };
      expect(calls(20), `${site.name} near`).toBeLessThan(14);
      expect(calls(400), `${site.name} far`).toBeLessThan(5);
      site.traverse((o) => { if ((o as THREE.Mesh).isMesh) total += (o as THREE.Mesh).geometry.index!.count / 3; });
    }
    expect(total).toBeLessThan(545_000);
  });
});
