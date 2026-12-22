/** Outline helpers for landmarks that own a whole city block. */
import type { Layout, P2 } from '../../layout';
import type { Site } from './site';

/** Building line of the block, in the place's frame (these places are all axis-aligned). */
export function innerOf(layout: Layout, s: Site): P2[] {
  const b = layout.blocks.find((q) => q.placeId === s.place.id)!;
  return b.inner.map(([x, z]) => [x - s.place.x, z - s.place.z]);
}

/** Moves every vertex of a closed ring inwards by `d`, following the edge normals. */
export function insetRing(ring: P2[], d: number): P2[] {
  const n = ring.length;
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  const q = Math.sign(area);
  return ring.map(([x, z], i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [x - (dz / l) * q * d, z + (dx / l) * q * d];
  });
}

/** Splits a closed ring into open runs where `keep` holds, sampling edges every metre or so. */
export function runs(ring: P2[], keep: (x: number, z: number) => boolean, step = 1): P2[][] {
  const pts: P2[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const n = pts.length;
  let start = pts.findIndex((p, i) => keep(...p) && !keep(...pts[(i + n - 1) % n]));
  if (start < 0) return keep(...pts[0]) ? [[...pts, pts[0]]] : [];
  const out: P2[][] = [];
  let cur: P2[] = [];
  for (let k = 0; k < n; k++) {
    const p = pts[(start + k) % n];
    if (keep(...p)) cur.push(p);
    else {
      if (cur.length > 1) out.push(simplify(cur));
      cur = [];
    }
  }
  if (cur.length > 1) out.push(simplify(cur));
  return out;
}

/** Drops nearly collinear points so long straight runs stay cheap. */
function simplify(p: P2[]): P2[] {
  const out: P2[] = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = out[out.length - 1], b = p[i], c = p[i + 1];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 0.02 * Math.hypot(c[0] - a[0], c[1] - a[1]) * Math.hypot(b[0] - a[0], b[1] - a[1])) out.push(b);
  }
  out.push(p[p.length - 1]);
  return out;
}
