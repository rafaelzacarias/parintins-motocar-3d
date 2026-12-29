import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { Traffic } from '../src/actors/traffic';
import { MOTORBIKE, POPULATION } from '../src/actors/traffic/kinds';
import type { CrowdHandle, CrowdPoint, FrameCtx } from '../src/core/contracts';
import { Physics } from '../src/physics/physics';
import { alongPoly, Layout, type RoutePoint } from '../src/world/layout';
import { createStreetEvents, streetEvent } from '../src/world/streetEvent';

const layout = new Layout();
const route = (a: RoutePoint, b: RoutePoint) => layout.route(a.x, a.z, b.x, b.z);
afterEach(() => { layout.streetEvent = null; });

describe('temporary street events', () => {
  it.each([
    ['rehearsal', 'garantido'], ['rehearsal', 'caprichoso'], ['procession', 'garantido'],
  ] as const)('routes around the %s (%s) in both directions and restores the block', (kind, team) => {
    const event = streetEvent(layout, kind, team);
    const block = layout.edges[event.edge!];
    const a = layout.nodes[block.a], b = layout.nodes[block.b];
    const before = route(a, b);
    layout.streetEvent = event;
    const detour = route(a, b);
    expect(detour.length).toBeGreaterThan(before.length + 100);
    for (const [i, p] of detour.points.entries()) {
      if (!i) continue;
      const q = detour.points[i - 1];
      const n = layout.nearestEdge((p.x + q.x) / 2, (p.z + q.z) / 2, (e) => e.id !== block.id);
      expect(n.d).toBeLessThan(0.1);
    }
    const left = alongPoly(block.pts, 7), right = alongPoly(block.pts, block.length - 8);
    expect(route(right, left).length).toBeCloseTo(detour.length + 15);
    expect(route(left, alongPoly(block.pts, 24)).length).toBeCloseTo(17);
    layout.streetEvent = null;
    expect(route(a, b)).toEqual(before);
  });

  it('keeps the curral driveway accessible through its gate, not across the site', () => {
    const event = layout.streetEvent = streetEvent(layout, 'rehearsal', 'caprichoso');
    const drive = layout.place('curral_caprichoso').driveIn!;
    const far = layout.nodes[layout.edges[event.edge!].b];
    const path = route(far, drive);
    expect(path.length).toBeGreaterThan(200);
    expect(path.points.slice(-2)).toEqual(drive.path);
    expect(route(drive, far).length).toBeCloseTo(path.length);
  });

  it('shows only local spectators and gates, reusing them when the event returns', () => {
    const camera = new PerspectiveCamera();
    const crowds: (CrowdHandle & { points: CrowdPoint[] })[] = [];
    const world = createStreetEvents(layout, (points) => {
      const h = { visible: false, density: 1, excitement: 0, points };
      crowds.push(h);
      return h;
    });
    const update = () => world.update!({ camera } as FrameCtx);
    const event = layout.streetEvent = streetEvent(layout, 'rehearsal', 'garantido');
    update();
    expect(crowds).toHaveLength(0);
    camera.position.set(event.x, 2, event.z);
    update();
    expect(world.colliders).toHaveLength(0);
    expect(world.group.children[0].children.length).toBeGreaterThan(0);
    expect(crowds[0].points.every((p) => p.team === event.team)).toBe(true);
    for (const kind of ['boat', 'football', 'heat', 'friday'] as const) {
      const site = layout.streetEvent = streetEvent(layout, kind, 'caprichoso');
      expect(site.edge).toBeUndefined();
      camera.position.set(site.x, 2, site.z);
      update();
      expect(world.group.children[0].visible).toBe(false);
      const visible = crowds.filter((h) => h.visible);
      expect(visible).toHaveLength(1);
      expect(visible[0].points.length).toBeGreaterThan(10);
      expect(visible[0].points.every((p) => Math.hypot(p.x - site.x, p.z - site.z) < 35)).toBe(true);
    }
    layout.streetEvent = streetEvent(layout, 'rehearsal', 'garantido');
    camera.position.set(event.x, 2, event.z);
    update();
    expect(crowds[0].visible).toBe(true);
    expect(world.group.children).toHaveLength(1);
    layout.streetEvent = null;
    update();
    expect(crowds.some((h) => h.visible)).toBe(false);
    expect(world.group.children[0].visible).toBe(false);
  });

  it('redirects planned turns, lets vehicles already inside leave, then reopens both lanes', async () => {
    const physics = await Physics.create();
    const traffic = new Traffic(layout, physics, 'low');
    const event = streetEvent(layout, 'procession', 'garantido');
    const segs = traffic['net'].segs;
    const lane = segs.find((s) => s.edge === event.edge)!;
    const turn = segs.find((s) => s.conn && s.to === lane.id)!;
    traffic.density = 2 / POPULATION.low;
    traffic['spawn'](MOTORBIKE, turn.from, 5, turn.id);
    traffic['spawn'](MOTORBIKE, lane.id, lane.len / 2);
    const [approaching, inside] = traffic['active'];
    const probe = { pos: new Vector3(event.x, 0, event.z + 20), vel: new Vector3(), heading: 0, honking: false, hornPower: 1 };
    layout.streetEvent = event;
    traffic.step(1 / 60, probe);
    expect(segs[approaching.n2].edge).not.toBe(event.edge);
    expect(inside.seg).toBe(lane.id);
    expect(inside.s).toBeGreaterThan(lane.len / 2);
    for (let i = 0; i < 12 * 60; i++) traffic.step(1 / 60, probe);
    expect(traffic.list()).toContain(inside);
    expect(segs[inside.seg].edge).not.toBe(event.edge);
    const choices = (from: number) => Array.from({ length: 30 }, () => traffic['drivers'].choose(from));
    const entries = segs.filter((s) => s.conn && segs[s.to].edge === event.edge);
    for (const entry of entries) expect(choices(entry.from)).not.toContain(entry.id);
    layout.streetEvent = null;
    for (const entry of entries) expect(choices(entry.from)).toContain(entry.id);
  });

  it('clears traffic caught inside the rehearsal but lets vehicles past the exit keep driving', async () => {
    const physics = await Physics.create();
    const traffic = new Traffic(layout, physics, 'low');
    const event = streetEvent(layout, 'rehearsal', 'garantido');
    const lane = traffic['net'].segs.find(s => s.edge === event.edge)!;
    traffic.density = 1 / POPULATION.low;
    traffic['spawn'](MOTORBIKE, lane.id, lane.len / 2);
    traffic['spawn'](MOTORBIKE, lane.id, lane.len - 3);
    const [, leaving] = traffic.list();
    layout.streetEvent = event;
    traffic.step(1 / 60, { pos: new Vector3(event.x, 0, event.z + 25), vel: new Vector3(), heading: 0, honking: false, hornPower: 1 });
    expect(traffic.list()).toHaveLength(1);
    expect(traffic.list()[0]).toBe(leaving);
  });
});
