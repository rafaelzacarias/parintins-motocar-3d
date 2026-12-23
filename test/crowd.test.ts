import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPeople } from '../src/actors/people';
import { LIMITS } from '../src/actors/people/closeups';
import { BAND, type Crowd, STRIDE } from '../src/actors/people/crowd';
import type { CrowdPoint, FrameCtx } from '../src/core/contracts';
import { hash } from '../src/core/rng';

/** What the tests read from the renderer: the crowd's instance data and the rows of full characters. */
interface Insides {
  data: Float32Array;
  rows: number;
  closeUps: { swap: { radius: { value: number }; eye: { value: THREE.Vector3 } } } | null;
}
const FLOATS = 40;

const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 500);
const ctx: FrameCtx = {
  time: 0, dt: 1 / 60, camera, player: new THREE.Vector3(), playerVel: new THREE.Vector3(0, 0, 9), hour: 20, night: 1, rain: 0, wind: 0.3, festival: 1, quality: 'high',
};
const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
  ctx.time += ctx.dt;
};

/** Two rows of fans on both sides of a street along z. */
const street: CrowdPoint[] = [];
for (const side of [-1, 1]) for (let z = 0; z < 200; z += 0.95) for (let row = 0; row < 2; row++) {
  if (hash(side, z, row) > 0.3) street.push({ x: side * (9 + row * 0.75), y: 0.14, z, heading: (-side * Math.PI) / 2, team: side < 0 ? 'garantido' : 'caprichoso' });
}
const square: CrowdPoint[] = Array.from({ length: 900 }, (_, i) => ({ x: (hash(i, 1) - 0.5) * 40, y: 0, z: (hash(i, 2) - 0.5) * 40, heading: hash(i, 3) * 6, team: 'garantido' }));

/** Checks one frame: each figure in view is either low-poly, a character, or both in complementary parts. */
function census(crowd: Crowd, inside: Insides) {
  const { all, live } = crowd;
  const people = new Map<string, number>();
  for (let r = 0; r < inside.rows; r++) {
    const o = r * FLOATS;
    people.set(`${inside.data[o + 3]} ${inside.data[o + 11]}`, r);
  }
  expect(people.size).toBe(inside.rows);
  const { radius, eye } = inside.closeUps!.swap;
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const ball = new THREE.Sphere(new THREE.Vector3(), 0.9);
  let matched = 0;
  for (let i = 0; i < live; i++) {
    const o = i * STRIDE;
    ball.center.set(all[o], all[o + 1] + 0.9, all[o + 2]);
    const gone = Math.min(1, Math.max(0, (radius.value - ball.center.distanceTo(eye.value)) / BAND));
    const row = people.get(`${all[o]} ${all[o + 2]}`);
    if (gone <= 0) expect(row).toBeUndefined();
    else if (frustum.intersectsSphere(ball)) {
      expect(row).toBeDefined();
      const p = row! * FLOATS;
      expect(inside.data[p + 26]).toBeCloseTo(gone, 4);
      // Same skin, shirt, trousers and size on both sides of the swap.
      const shirtless = inside.data[p + 39] % 32 === 10;
      for (const [k, j] of [[30, 8], [shirtless ? 30 : 32, 9], [33, 10]]) expect(inside.data[p + k]).toBe(Math.abs(all[o + j]));
      expect(inside.data[p + 5]).toBeCloseTo(all[o + 7] % 4, 4);
      matched++;
    }
  }
  return matched;
}

describe('crowd close-ups', () => {
  it('drives along a parade without gaps, doubles or a change of clothes', () => {
    const people = createPeople('high');
    const crowd = people.addCrowd(street, { near: true }) as Crowd;
    const inside = people as unknown as Insides;
    crowd.excitement = 0.8;
    let most = 0;
    for (let i = 0; i < 300; i++) {
      const z = 10 + i * 0.5;
      look(4.6, 2.6, z, 4.8, 1.2, z + 6);
      ctx.player.set(4.8, 0.5, z + 5);
      people.update(ctx);
      if (i % 5 === 0) most = Math.max(most, census(crowd, inside));
      expect(inside.rows).toBeLessThanOrEqual(LIMITS.high.count + 6);
    }
    expect(most).toBeGreaterThan(30);
  });

  it('pulls the radius in when the crowd is too dense for the budget', () => {
    const people = createPeople('high');
    const crowd = people.addCrowd(square, { near: true }) as Crowd;
    const inside = people as unknown as Insides;
    ctx.player.set(60, 0, 60);
    for (let i = 0; i < 120; i++) {
      look(0, 2.4, 0, Math.sin(i / 20) * 5, 1.4, Math.cos(i / 20) * 5);
      people.update(ctx);
      expect(inside.rows).toBeLessThanOrEqual(LIMITS.high.count + 6);
      if (i % 10 === 0) census(crowd, inside);
    }
    expect(inside.closeUps!.swap.radius.value).toBeLessThan(LIMITS.high.radius);
    expect(inside.rows).toBeGreaterThan(LIMITS.high.count * 0.7);
  });

  it('keeps ordinary crowds low-poly', () => {
    const people = createPeople('high');
    people.addCrowd(square);
    look(0, 2.4, 0, 5, 1.4, 5);
    people.update(ctx);
    expect((people as unknown as Insides).rows).toBe(0);
  });

  it('leaves out who is behind the camera, never who is in the picture', () => {
    const people = createPeople('low');
    const crowd = people.addCrowd(square) as Crowd;
    const frustum = new THREE.Frustum(), feet = new THREE.Vector3();
    let most = 0;
    for (let i = 0; i < 200; i++) {
      // Turns on the spot, faster and faster, while drifting across the square.
      const a = (i / 40) ** 2;
      look(Math.sin(i / 30) * 12, 2.4, i * 0.05 - 5, Math.sin(i / 30) * 12 + Math.sin(a), 2.2, i * 0.05 - 5 + Math.cos(a));
      people.update(ctx);
      frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const drawn = new Set<string>();
      for (const m of crowd.group.children as THREE.Mesh<THREE.InstancedBufferGeometry>[]) {
        const at = m.geometry.getAttribute('iPos').array;
        if (m.visible) for (let k = 0; k < m.geometry.instanceCount; k++) drawn.add(`${at[k * 4]} ${at[k * 4 + 2]}`);
      }
      most = Math.max(most, drawn.size);
      for (let k = 0; k < crowd.live; k++) {
        const o = k * STRIDE;
        const seen = [0, 1.7].some((h) => frustum.containsPoint(feet.set(crowd.all[o], crowd.all[o + 1] + h, crowd.all[o + 2])));
        if (seen) expect(drawn.has(`${crowd.all[o]} ${crowd.all[o + 2]}`)).toBe(true);
      }
    }
    expect(most).toBeLessThan(square.length * 0.9);
  });
});
