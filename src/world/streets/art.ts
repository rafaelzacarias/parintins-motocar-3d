/** Street paintings on the way to the Bumbódromo and outside the currais and galpões. */
import type { Team } from '../../core/contracts';
import { type Layout, MEDIAN_GAP, type P2, alongPoly } from '../layout';
import type { Ground } from './ground';
import { TEAM } from './kit';
import { Painter, heartShape, starShape } from './painter';

const emblem = (team: Team, size: number) => team === 'garantido' ? heartShape(size) : starShape(size * 0.56);

/** A white wave edged in the boi's colour. The signed width runs from the kerb towards the lane. */
function wave(p: Painter, team: Team, width: number, length: number) {
  const { main, pale } = TEAM[team];
  const segments = 24;
  const stroke = (depth: number) => Array.from({ length: segments + 1 }, (_, i): P2 => {
    const t = (2 * i) / segments - 1;
    return [width * depth * (1 - t * t) ** 3, t * length / 2];
  });
  p.shape(stroke(1), main);
  p.shape(stroke(0.84), pale, 1);
  // Stretch the symbol along the street so it reads from the chase camera.
  const mark = emblem(team, Math.abs(width) * 0.62);
  p.moved(width * 0.42, 0).shape(mark.map(([u, v]) => [u, v * 1.5]), main, 2);
}

/** A shared roundel between the two traffic lanes. Each half faces its own approaching drivers. */
function roundel(g: Ground, x: number, z: number) {
  for (const team of ['garantido', 'caprichoso'] as const) {
    const p = new Painter(g, x, z, team === 'garantido' ? 0 : Math.PI);
    const { main, pale } = TEAM[team];
    p.disc(0, 0, 3.7, pale, 0, 18, -Math.PI / 2, Math.PI / 2);
    p.disc(0.08, 0, 3.36, main, 1, 18, -Math.PI / 2, Math.PI / 2);
    p.moved(1.64, 0).shape(emblem(team, 2.4), pale, 2);
  }
}

export function buildStreetArt(layout: Layout, g: Ground) {
  const avenue = layout.edges.filter((e) => e.median);
  const inset = MEDIAN_GAP + 6; // Leave the zebra crossing and stop line on bare asphalt.
  avenue.forEach((e, k) => {
    const [x, z] = e.pts[0];
    const offset = layout.laneOffset(e);
    const edge = e.width / 2 - offset - 0.12;
    const span = (e.length - inset * 2) / 3;
    const west = new Painter(g, x - offset, z, 0);
    const east = new Painter(g, x + offset, z + e.length, Math.PI);
    // Alternate kerb and median, leaving 2.2 m of asphalt along each GPS line.
    for (let i = 0; i < 3; i++) {
      const side = i === 1 ? -1 : 1;
      const v = inset + (i + 0.5) * span;
      const width = -side * (edge - 1.1);
      wave(west.moved(side * edge, v), 'garantido', width, span);
      wave(east.moved(side * edge, v), 'caprichoso', width, span);
    }
    if (k > 0) roundel(g, x, z);
  });

  // Shorter strokes beside the clubs, clear of the centre line and mid-block speed bumps.
  for (const e of layout.edges) {
    const curral = e.name === 'Rua Clarindo Chaves' || e.name === 'Rua Jonathas Pedrosa';
    if (!curral && e.name !== 'Rua Paraíba') continue;
    const mid = alongPoly(e.pts, e.length / 2);
    const kind = curral ? 'curral' : 'warehouse';
    const place = layout.places.find((p) => p.kind === kind && Math.abs(p.x - mid.x) < p.w / 2);
    if (!place?.team) continue;
    for (const reverse of [false, true]) {
      const q = alongPoly(e.pts, e.length * (reverse ? 0.7 : 0.3));
      const p = new Painter(g, q.x, q.z, Math.atan2(q.dx, q.dz) + (reverse ? Math.PI : 0));
      wave(p.moved(e.width / 2 - 0.12, 0), place.team, -(layout.laneOffset(e) - 0.85), 10);
    }
  }
}
