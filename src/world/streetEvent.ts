/** Short-lived gatherings on the public streets. Rehearsal gates are enforced by Physics. */
import { Group } from 'three';
import type { CrowdHandle, CrowdPoint, Team, WorldModule } from '../core/contracts';
import { Rng } from '../core/rng';
import { Batcher } from '../gfx/batcher';
import { alongPoly, ENSAIO_END, type Layout, type RoadEdge } from './layout';

type StreetEvent = NonNullable<Layout['streetEvent']>;

/** Both approaches need another turn for traffic, and a public route around the block. */
function bypassable(layout: Layout, block: RoadEdge): boolean {
  const street = (id: number) => {
    const e = layout.edges[id];
    return e.city && e.surface === 'asphalt' && e.id !== block.id;
  };
  if ([block.a, block.b].some((n) => layout.nodes[n].edges.filter(street).length < 2)) return false;
  const reached = new Set([block.a]);
  for (const n of reached) for (const id of layout.nodes[n].edges) {
    if (!street(id)) continue;
    const e = layout.edges[id], next = e.a === n ? e.b : e.a;
    if (next === block.b) return true;
    reached.add(next);
  }
  return false;
}

export function streetEvent(layout: Layout, kind: StreetEvent['kind'], team: Team): StreetEvent {
  const id = kind === 'rehearsal' || kind === 'friday'
    ? `curral_${team}`
    : { procession: 'catedral', boat: 'porto', football: 'campinho', heat: 'gelo' }[kind];
  const place = layout.place(id);
  const { x, z } = kind === 'boat' ? place : kind === 'football' ? place.driveIn! : place.stop;
  const event: StreetEvent = { kind, x, z };
  if (place.team) event.team = place.team;
  if (kind === 'rehearsal' || kind === 'procession') {
    const block = layout.edges[layout.nearestEdge(x, z).edge];
    if (block.city && !block.median && block.surface === 'asphalt' && block.length >= 60 && bypassable(layout, block)) {
      const mid = alongPoly(block.pts, block.length / 2);
      return { ...event, x: mid.x, z: mid.z, edge: block.id };
    }
  }
  return event;
}

function gathering(layout: Layout, event: StreetEvent): CrowdPoint[] {
  const { x, z, kind, team, edge } = event;
  const rng = new Rng(91);
  const points: CrowdPoint[] = [];
  const put = (px: number, pz: number, tx: number, tz: number, shirt = team) => {
    px += rng.range(-0.12, 0.12);
    pz += rng.range(-0.12, 0.12);
    points.push({ x: px, y: layout.groundAt(px, pz).y, z: pz, heading: Math.atan2(tx - px, tz - pz) + rng.range(-0.3, 0.3), team: shirt });
  };
  if (edge !== undefined) {
    const e = layout.edges[edge];
    for (let i = -14; i <= 14; i++) {
      const p = alongPoly(e.pts, e.length / 2 + i * 1.05);
      for (const side of [-1, 1]) {
        const offset = side * (e.width / 2 - (team ? 0.8 : 0.45));
        put(p.x - p.dz * offset, p.z + p.dx * offset, p.x, p.z);
      }
    }
  } else if (kind === 'boat') {
    // Two lines looking down the gangway, clear of the entrance pillars and the ramp.
    for (const side of [-1, 1]) for (let i = -9; i <= 10; i++) put(x + side * 5, z + i * 1.1, x, z - 17);
  } else if (kind === 'football') {
    // The two sets of supporters share the open touchline, with a gap for the motocar.
    for (const side of [-1, 1]) for (let i = 4; i <= 20; i++) {
      put(x + side * i, z - 1.5, x, z - 19, side < 0 ? 'garantido' : 'caprichoso');
    }
  } else {
    // Outside the curral gates or in the queue at the ice factory, on the pavement.
    const n = layout.nearestEdge(x, z);
    const off = n.side * (layout.edges[n.edge].width / 2 + 1.25);
    const obstacles = [...layout.trees, ...layout.poles].filter((t) => Math.hypot(t.x - x, t.z - z) < 34);
    for (const side of [-1, 1]) for (let i = kind === 'heat' ? 4 : 12; i <= (kind === 'heat' ? 11 : 30); i++) {
      const px = n.x + side * i * n.dx - off * n.dz, pz = n.z + side * i * n.dz + off * n.dx;
      if (obstacles.some((t) => Math.hypot(t.x - px, t.z - pz) < 0.8)) continue;
      put(px, pz, x - off * n.dz * 2, z + off * n.dx * 2);
    }
  }
  return points;
}

/** The procession has an open centre. Only the boi gets a fenced performance area. */
function barricades(layout: Layout, block: RoadEdge, team?: Team): Group {
  const b = new Batcher(0);
  const color = team === 'garantido' ? 0xe61932 : team === 'caprichoso' ? 0x145bf3 : 0xffb511;
  const span = block.width / 2 - (team ? 0.1 : 0.35);
  if (team) {
    for (const side of [-1, 1]) {
      let last: [number, number, number] | undefined;
      for (let s = -ENSAIO_END; s <= ENSAIO_END; s += 3) {
        const q = alongPoly(block.pts, block.length / 2 + s);
        const x = q.x + side * q.dz * span, z = q.z - side * q.dx * span;
        const y = layout.groundAt(x, z).y;
        b.cyl('metalPaint', x, y, z, 0.045, 0.045, 1.04, 6, { color });
        if (last) for (const h of [0.38, 0.92]) {
          b.tube('metalPaint', [last[0], last[1] + h, last[2]], [x, y + h, z], 0.035, 5, { color: h > 0.5 ? 0xfff5e1 : color });
        }
        last = [x, y, z];
      }
    }
  }
  for (const end of [-1, 1]) {
    const p = alongPoly(block.pts, block.length / 2 + end * ENSAIO_END);
    b.at(p.x, layout.groundAt(p.x, p.z).y, p.z, Math.atan2(p.dx, p.dz));
    if (team) {
      b.box('metalPaint', 0, 0.26, 0, 2 * span, 0.15, 0.11, { color, bottom: true });
      b.box('plastic', 0, 0.62, 0, 2 * span, 0.42, 0.14, { color: 0xff5416, bottom: true });
      b.box('metalPaint', 0, 1.04, 0, 2 * span, 0.09, 0.15, { color, bottom: true });
      for (const x of [-1, 1]) {
        b.box('metalPaint', x, 0, 0, 0.085, 1.1, 0.085, { color: 0x383541 });
        b.box('metalPaint', x, 0, 0, 0.22, 0.1, 0.74, { color: 0x383541 });
      }
      for (const face of [-1, 1]) {
        b.push(0, 0.62, face * 0.074, face < 0 ? Math.PI : 0);
        for (let x = -span; x < span - 0.44; x += 0.46) {
          b.quad('plastic', [x, 0, 0], [x + 0.22, 0, 0], [x + 0.44, 0.42, 0], [x + 0.22, 0.42, 0], { color: 0xfff6e1 });
        }
        b.box('metalPaint', 0, -0.085, 0.035, 1.3, 0.59, 0.08, { color: 0xbc0c12, bottom: true });
        b.box('matte', 0, 0.135, 0.085, 0.91, 0.15, 0.015, { color: 0xffffff });
        b.pop();
      }
    }
    for (const side of [-1, 1]) {
      const x = side * (span - 0.9);
      b.box('metalPaint', side * span, -0.06, 0, 0.09, 4.9, 0.09, { color });
      for (const foot of [-0.68, 0.68]) {
        b.box('metalPaint', x + foot, 0, 0, 0.15, 0.1, 0.75, { color: 0x383541 });
        b.box('metalPaint', x + foot, 0.08, 0, 0.12, 0.89, 0.12);
      }
      if (team) continue;
      b.box('plastic', x, 0.62, 0, 1.9, 0.42, 0.14, { color: 0xff5416, bottom: true });
      for (const face of [-1, 1]) {
        b.push(x, 0.62, face * 0.074, face < 0 ? Math.PI : 0);
        for (let i = -0.9; i < 0.6; i += 0.45) {
          b.quad('plastic', [i, 0, 0], [i + 0.22, 0, 0], [i + 0.45, 0.42, 0], [i + 0.23, 0.42, 0]);
        }
        b.pop();
      }
    }
    const height = (u: number) => 4.7 - 0.4 * (1 - (u / span) ** 2);
    for (let i = 0; i < 10; i++) {
      const a = span * (i / 5 - 1), c = a + span / 5;
      b.tube('rope', [a, height(a), 0], [c, height(c), 0], 0.024, 4);
      b.triangle('flag', [a, height(a), 0], [c, height(c), 0], [(a + c) / 2, height(a) - 0.85, 0], { color: i % 2 ? 0xfffaed : color });
    }
    if (!team) {
      b.box('metalPaint', 0, 4.28, 0, 0.15, 1.5, 0.15, { color });
      b.box('metalPaint', 0, 5.18, 0, 0.95, 0.14, 0.14, { color, bottom: true });
    }
  }
  return b.build({ cast: false });
}

/** Crowd handles are permanent. Allocate each site once, only on its first visit. */
export function createStreetEvents(layout: Layout, addCrowd: (points: CrowdPoint[]) => CrowdHandle): WorldModule {
  const group = new Group();
  const sites: { event: StreetEvent; crowd: CrowdHandle; gates?: Group }[] = [];
  return {
    group, colliders: [],
    update({ camera }) {
      const e = layout.streetEvent;
      const near = e && Math.hypot(camera.position.x - e.x, camera.position.z - e.z) < 180;
      let shown = false;
      for (const site of sites) {
        const here = !!near && site.event.kind === e.kind && site.event.team === e.team;
        site.crowd.visible = here;
        if (site.gates) site.gates.visible = here;
        if (here) shown = true;
      }
      if (!near || shown) return;
      const crowd = addCrowd(gathering(layout, e));
      crowd.visible = true;
      crowd.excitement = e.team || e.kind === 'football' ? 0.88 : 0.12;
      const gates = e.edge === undefined ? undefined : barricades(layout, layout.edges[e.edge], e.team);
      if (gates) group.add(gates);
      sites.push({ event: e, crowd, gates });
    },
  };
}
