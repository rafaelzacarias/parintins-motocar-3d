/** Oriented-rectangle helpers on the ground plane. Headings follow the game convention (0 faces +z). */

/** Result axis of the last separation() call, pointing from A towards B. */
export const axis = { x: 0, z: 0 };

/** Separating-axis distance between two rectangles: negative when they overlap. */
export function separation(ax: number, az: number, ah: number, ahw: number, ahl: number, bx: number, bz: number, bh: number, bhw: number, bhl: number): number {
  const dx = bx - ax, dz = bz - az;
  const as = Math.sin(ah), ac = Math.cos(ah), bs = Math.sin(bh), bc = Math.cos(bh);
  let best = -Infinity;
  for (let i = 0; i < 4; i++) {
    const nx = i === 0 ? as : i === 1 ? ac : i === 2 ? bs : bc;
    const nz = i === 0 ? ac : i === 1 ? -as : i === 2 ? bc : -bs;
    const d = dx * nx + dz * nz;
    const ra = ahl * Math.abs(as * nx + ac * nz) + ahw * Math.abs(ac * nx - as * nz);
    const rb = bhl * Math.abs(bs * nx + bc * nz) + bhw * Math.abs(bc * nx - bs * nz);
    const gap = Math.abs(d) - ra - rb;
    if (gap > best) {
      best = gap;
      const s = d < 0 ? -1 : 1;
      axis.x = nx * s;
      axis.z = nz * s;
    }
  }
  return best;
}

function cornersTo(ax: number, az: number, ah: number, ahw: number, ahl: number, bx: number, bz: number, bh: number, bhw: number, bhl: number): number {
  const as = Math.sin(ah), ac = Math.cos(ah), bs = Math.sin(bh), bc = Math.cos(bh);
  let best = Infinity;
  for (let i = 0; i < 4; i++) {
    const l = i & 1 ? bhl : -bhl, w = i & 2 ? bhw : -bhw;
    const dx = bx + bs * l + bc * w - ax, dz = bz + bc * l - bs * w - az;
    const u = Math.max(0, Math.abs(dx * as + dz * ac) - ahl), v = Math.max(0, Math.abs(dx * ac - dz * as) - ahw);
    best = Math.min(best, u * u + v * v);
  }
  return best;
}

/** Shortest distance between two disjoint rectangles. */
export function clearance(ax: number, az: number, ah: number, ahw: number, ahl: number, bx: number, bz: number, bh: number, bhw: number, bhl: number): number {
  return Math.sqrt(Math.min(cornersTo(ax, az, ah, ahw, ahl, bx, bz, bh, bhw, bhl), cornersTo(bx, bz, bh, bhw, bhl, ax, az, ah, ahw, ahl)));
}
