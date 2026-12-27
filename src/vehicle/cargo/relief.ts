/** The shape of a thing from above, for whatever is pulled over it. */
import type { Part } from './model';
import type { V3 } from './sculpt';

/** Side of a cell, metres. */
export const CELL = 0.025;

export interface Relief {
  /** Cells across and along, around the middle of the thing. */
  nx: number;
  nz: number;
  /** How high it reaches above each, 0 where there is nothing. */
  top: Float32Array;
}

/** Rest the next tray on the food, not on the few cells occupied by a handle or a garnish. */
export function stackHeight(relief: Relief | undefined, fallback: number): number {
  const heights = relief?.top.filter((y) => y > 0).sort();
  return heights?.length ? heights[Math.floor(heights.length * 0.95)] : fallback;
}

/** `size` is the room it takes up; what sticks out of that, or up above `tied`, does not count. */
export function relief(parts: readonly Part[], [w, , d]: readonly [number, number, number], tied = Infinity): Relief {
  const nx = Math.ceil(w / CELL) + 4, nz = Math.ceil(d / CELL) + 4, top = new Float32Array(nx * nz), pivots: Record<string, V3> = {};
  for (const { geo, pos = [0, 0, 0], name, parent } of parts) {
    const [ox, oy, oz] = parent ? pivots[parent].map((v, i) => v + pos[i]) : pos, p = geo.attributes.position.array, idx = geo.index!.array;
    if (name) pivots[name] = [ox, oy, oz];
    const put = (x: number, y: number, z: number) => {
      const i = Math.floor((x + ox) / CELL + nx / 2), j = Math.floor((z + oz) / CELL + nz / 2);
      if (i >= 0 && j >= 0 && i < nx && j < nz) top[j * nx + i] = Math.max(top[j * nx + i], Math.min(tied, y + oy));
    };
    for (let i = 0; i < p.length; i += 3) put(p[i], p[i + 1], p[i + 2]);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const far = Math.max(Math.abs(p[b] - p[a]), Math.abs(p[c] - p[a]), Math.abs(p[c] - p[b]), Math.abs(p[b + 2] - p[a + 2]), Math.abs(p[c + 2] - p[a + 2]), Math.abs(p[c + 2] - p[b + 2]));
      // Small faces are covered by their corners.
      if (far < CELL) continue;
      const n = Math.ceil(far / (CELL * 0.7));
      for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
        const s = u / n, r = v / n, q = 1 - s - r;
        put(p[a] * q + p[b] * s + p[c] * r, p[a + 1] * q + p[b + 1] * s + p[c + 1] * r, p[a + 2] * q + p[b + 2] * s + p[c + 2] * r);
      }
    }
  }
  return { nx, nz, top };
}
