/**
 * The driver's face, and the skull that hair and hats are fitted to. Everything about the head is authored in its own frame:
 * origin on top of the neck, +Y up, +Z ahead. The egg and what is drawn on it are those of the portrait, see gfx/face.ts; the
 * shader paints the features.
 */
import * as THREE from 'three';
import { EAR, egg, EGG_Y, EYE } from '../../gfx/face';
import type { DriverLook } from '../look';
import { type Kit, S } from './kit';

/** Metres in a unit of the portraits, and the middle of the egg. */
export const U = 0.0018;
export const CY = 0.149, CZ = 0.01;
/** The head is as large as those of the people in the street, who are drawn like the portraits: it reads well from the chase camera. */
export const SIZE = { m: 1.4, f: 1.36 } as const;
/** Colour of the outlines that are part of the model: where hair ends, under a hat, around a collar. */
export const EDGE = 0x1d130e;

/**
 * Point `t` metres off the bare skull: `a` is the azimuth (0 front, positive to the left), `p` the angle from the crown.
 * Below the widest point `hang` (a half width) makes it fall straight down instead of following the jaw.
 */
export function skull(a: number, p: number, t = 0, hang = 0, jaw = 0): THREE.Vector3 {
  const sp = Math.sin(p), sa = Math.sin(a), ca = Math.cos(a);
  let r = egg(a, p, jaw) * U + t;
  if (hang && p > 1.45) r = Math.max(r, hang / (Math.hypot(sa, ca * 0.9) * sp));
  return new THREE.Vector3(sp * sa * r, CY + Math.cos(p) * r, CZ + sp * ca * r);
}

const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

/** `inv` takes a point of the body back to the head's frame. `bare`: no helmet hides the ears. */
export function face(k: Kit, l: DriverLook, tone: number, inv: THREE.Matrix4, bare: boolean) {
  const her = l.sex === 'f', rows = 16, cols = 24, v = new THREE.Vector3();
  // Where on the portrait each point is. The shader leaves the back of the head alone.
  k.map((p) => {
    v.copy(p).applyMatrix4(inv);
    return [v.x / U, (v.y - CY) / U + EGG_Y];
  });
  k.use(S.face, tone).loft(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols }, (_, j) => {
    const a = (j / cols) * Math.PI * 2, q = skull(a, 0.03 + (i / rows) * (Math.PI - 0.06), 0, 0, her ? -4 : 0);
    // The tip of the nose, for whoever sees him from the side.
    const y = (q.y - CY) / U + EGG_Y;
    if (q.z > CZ) q.z += 0.0105 * Math.exp(-((q.x / U / 7) ** 2) - ((y + 16) / 7.5) ** 2);
    return q;
  })), { cap0: true, cap1: true }).map(null);
  if (!bare) return;
  const y = CY + (EYE.y - EAR.y - EGG_Y) * U;
  for (const s of [1, -1]) {
    k.use(S.skin, mix(tone, 0x2a120a, 0.12)).ball(s * EAR.x * U, y, CZ - 0.004, 5.5 * U, EAR.ry * U, EAR.rx * U, { seg: 10, rows: 7 });
    // Hers wear the seed earrings every craft stall in town sells.
    if (her) k.use(S.cloth, 0xffc21c).ball(s * 0.0925, y - 0.029, CZ + 0.002, 0.0062, 0.0062, 0.0062, { seg: 7 }).use(S.cloth, 0xb3202a).ball(s * 0.0925, y - 0.047, CZ + 0.002, 0.0088, 0.0135, 0.0088, { seg: 8 });
  }
}
