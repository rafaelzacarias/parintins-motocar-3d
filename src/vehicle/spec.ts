/**
 * Physical dimensions of the motocar, shared by the simulation and the 3D model (metres).
 * Origin: on the ground, halfway between the axles, facing +z.
 */
export const MOTOCAR = {
  wheelbase: 2.05,
  frontZ: 1.12,
  rearZ: -0.93,
  /** Half distance between the rear wheels. */
  rearX: 0.62,
  frontR: 0.3,
  rearR: 0.28,
  /** Cargo bed: inner size, floor height and centre. */
  bed: { w: 1.32, l: 1.62, floorY: 0.66, railH: 0.36, z: -0.86 },
  /** Rider hip position on the saddle. */
  seat: { y: 0.86, z: 0.12 },
  handlebar: { y: 1.12, z: 0.78 },
  halfW: 0.74,
  halfL: 1.72,
  height: 1.35,
};

/** Order used everywhere: front, rear-left (+x when facing +z), rear-right (-x). */
export const WHEELS = [
  { x: 0, z: MOTOCAR.frontZ, r: MOTOCAR.frontR },
  { x: MOTOCAR.rearX, z: MOTOCAR.rearZ, r: MOTOCAR.rearR },
  { x: -MOTOCAR.rearX, z: MOTOCAR.rearZ, r: MOTOCAR.rearR },
] as const;
