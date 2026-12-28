/** Short, private approaches beyond the public street network. */
import { headingOf } from '../core/math';
import type { Layout, P2, RoutePoint, Stop } from './layout';
import { DOCK } from './terrain';

export interface DriveIn extends Stop {
  /** Where the passengers or supplier wait, clear of the vehicle. */
  px: number;
  pz: number;
  /** From the public road to the parking spot, including any bends. */
  path: RoutePoint[];
}

/** Offsets from the landmark centre, with +z towards the street. */
export function driveIns(layout: Layout): DriveIn[] {
  const drives: DriveIn[] = [];
  function add(id: string, [x, z]: P2, [px, pz]: P2, entryX = x, bend?: P2) {
    const p = layout.place(id);
    const s = Math.sin(p.heading), c = Math.cos(p.heading);
    const at = (u: number, v: number) => ({ x: p.x + u * c + v * s, z: p.z - u * s + v * c });
    const curb = at(entryX, (p.stop.x - p.x) * s + (p.stop.z - p.z) * c);
    const road = layout.nearestEdge(curb.x, curb.z);
    const dest = { ...at(x, z), driveIn: true }, person = at(px, pz);
    const path: RoutePoint[] = [{ x: road.x, z: road.z }];
    if (bend) path.push({ ...at(...bend), driveIn: true });
    const prev = path[path.length - 1];
    path.push(dest);
    p.driveIn = { ...dest, heading: headingOf(dest.x - prev.x, dest.z - prev.z), px: person.x, pz: person.z, path };
    drives.push(p.driveIn);
  }

  // Down the centre of the gangway, then left alongside the Estrela's boarding plank.
  const port = layout.place('porto'), deck = (DOCK.z0 + DOCK.z1) / 2 - port.z;
  add('porto', [-9, deck], [-8.9, DOCK.z0 + 2.1 - port.z], 0, [0, deck]);
  add('mercado', [0, 8], [3.5, 8]);
  for (const team of ['garantido', 'caprichoso']) {
    add(`curral_${team}`, [7.5, 13], [7.5, 9]);
    add(`galpao_${team}`, [0, 14], [3.8, 14]);
  }
  add('hospital', [0, 10.5], [3.5, 9]);
  add('deposito_gas', [0, 0], [0, -3.9]);
  add('praca_cristo', [1, 6], [1, 2]);
  add('praca_bois', [-2, 1], [1.8, 1], 0);
  add('campinho', [-4, 21], [-4, 17.4]);
  add('cantagalo', [6, 3.6], [9, 1.4]);
  return drives;
}
