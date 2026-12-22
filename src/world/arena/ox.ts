/** Life-sized-and-a-half festival ox: velvet skirt to the ground, embroidery, ribbons, flowers and a proud head. */
import * as THREE from 'three';
import type { Team } from '../../core/contracts';
import type { V3 } from '../../gfx/batcher';
import { artUv } from './art';
import { HUE, mix, type Paint, PAT, type Sculpt, spline, teamShape } from './kit';
import { oxHead } from './oxhead';
import { cap, ell, meshSdf, smin } from './sdf';

/** Adds an ox about 3.6 units long at the current frame, facing +Z. `sign` receives the embroidered band (same frame). */
export function festivalOx(s: Sculpt, sign: Sculpt, team: Team, cell = 0.04) {
  const red = team === 'garantido';
  const skin = red ? 0xfbf6ea : 0x1c2133;
  const main = red ? HUE.red : 0x1f6bff;
  const body = (x: number, y: number, z: number) => {
    const a = Math.abs(x);
    let d = cap(a, y, z, 0, 1.36, -1.2, 0, 1.44, 0.72, 0.52, 0.56);
    d = smin(d, ell(a, y, z, 0, 1.92, 0.5, 0.27, 0.28, 0.42), 0.22);
    d = smin(d, cap(a, y, z, 0, 1.56, 0.8, 0, 2.02, 1.42, 0.5, 0.33), 0.2);
    d = smin(d, ell(a, y, z, 0, 1.4, 1.3, 0.13, 0.4, 0.3), 0.16);
    return smin(d, ell(a, y, z, 0.2, 1.5, -1.3, 0.34, 0.42, 0.36), 0.2);
  };
  s.add(meshSdf(body, [-0.8, 0.86, -1.95], [0.8, 2.4, 1.95], 0.11), { c: skin, pat: PAT.velvet });

  // Skirt: a flaring curtain with folds all the way round.
  const COLS = 132, FOLDS = 22;
  const at = (u: number, v: number, lift: number, out: THREE.Vector3) => {
    const a = u * Math.PI * 2;
    const c = Math.cos(a), k = Math.sin(a);
    const f = 1 + 0.3 * v;
    const w = Math.sin(a * FOLDS) * (0.014 + 0.05 * v) + lift;
    const px = Math.sign(c) * Math.abs(c) ** 0.62, pz = Math.sign(k) * Math.abs(k) ** 0.62;
    const l = Math.hypot(c, k);
    return out.set(px * 0.575 * f + (c / l) * w, 1.36 * (1 - v) + 0.02, -0.26 + pz * (1.46 + 0.17 * v) + (k / l) * w);
  };
  const q = new THREE.Vector3();
  const grid = (to: Sculpt, v0: number, v1: number, rows: number, lift: number, uv: (u: number, t: number) => [number, number], paint: (u: number, t: number) => Paint) => {
    const g = new THREE.PlaneGeometry(1, 1, COLS, rows);
    const P = g.getAttribute('position'), T = g.getAttribute('uv');
    const U: number[] = [], V: number[] = [];
    for (let i = 0; i < P.count; i++) {
      // Clockwise from above so the outside is the front face.
      const u = 0.5 - P.getX(i), t = 0.5 - P.getY(i);
      at(u, v0 + (v1 - v0) * t, lift, q);
      P.setXYZ(i, q.x, q.y, q.z);
      T.setXY(i, ...uv(1 - u, t));
      U.push(u);
      V.push(t);
    }
    g.computeVertexNormals();
    let i = 0;
    to.add(g, () => paint(U[i], V[i++]));
  };
  const fold = (u: number) => Math.max(0, -Math.sin(u * Math.PI * 2 * FOLDS));
  const dark = red ? 0xd3c2ac : 0x0a0d1a;
  grid(s, 0, 0.62, 5, 0, (u, t) => [u, t], (u) => ({ c: mix(skin, dark, fold(u) * 0.8), pat: PAT.velvet }));
  const [u0, v0, u1, v1] = artUv(red ? 'bandG' : 'bandC');
  grid(sign, 0.62, 0.93, 3, 0.012, (u, t) => [u0 + (u1 - u0) * ((u * 2) % 1.0001), v1 + (v0 - v1) * t], () => ({ c: 0xffffff, glow: 0.35 }));
  grid(s, 0.93, 1, 1, 0.012, (u, t) => [u, t], (u) => ({ c: Math.floor(u * COLS) % 2 ? HUE.gold : 0xd98f12, metal: 0.7, glow: 0.15 }));
  for (const [v, r] of [[0.0, 0.05], [0.62, 0.028], [0.93, 0.028]]) {
    const pts = Array.from({ length: 53 }, (_, i) => at(i / 52, v, 0.03, new THREE.Vector3()));
    s.tube(pts, () => r, 4, (t) => ({ c: v ? HUE.gold : Math.floor(t * 52) % 2 ? main : HUE.gold, metal: v ? 1 : 0.3, glow: 0.35 }));
  }

  // Emblems: one big on each flank, small ones along the skirt.
  for (const k of [-1, 1]) {
    s.push(k * 0.58, 1.6, -0.35, (k * Math.PI) / 2, -0.32).emblem(teamShape(team, 0.86), 0.05, 0.03, { c: HUE.gold, metal: 1, glow: 0.25 }, { c: HUE.gold, metal: 1 }, 7).push(0, 0, 0.07).emblem(teamShape(team, 0.66), 0.05, 0.03, { c: main, glow: 0.8, pat: PAT.sequin }, { c: mix(main, 0xffffff, 0.3) }, 7).pop().pop();
    for (let i = 0; i < 6; i++) {
      const u = (Math.round((0.055 + i * 0.078) * FOLDS) + 0.25) / FOLDS;
      at(k > 0 ? (u + 0.75) % 1 : (0.75 - u + 1 + 0.5 / FOLDS) % 1, 0.33, 0.05, q);
      if (Math.abs(q.x) < 0.45) continue;
      s.push(q.x, q.y, q.z, (k * Math.PI) / 2, -0.12).emblem(teamShape(team, 0.28), 0.02, 0.012, { c: main, glow: 0.6, pat: PAT.sequin }, { c: HUE.gold, metal: 1 }, 3).pop();
    }
  }
  // Tail with a tuft.
  s.tube(spline([[0, 1.62, -1.62], [0.05, 1.5, -1.95], [0.1, 0.95, -2.12], [0.02, 0.5, -2.1]], 12), (t) => 0.06 * (1 - t * 0.55), 7, () => ({ c: skin }));
  for (let i = 0; i < 7; i++) s.push(0.02, 0.56, -2.1, i * 0.9, Math.PI - 0.24).feather(0.46, 0.13, [skin, mix(skin, main, 0.4), main], { bend: 0.4, seg: 3 }).pop();
  // Flower garland along the spine and round the neck.
  const hues = [0xff4f8b, HUE.gold, 0xffffff, 0xff7a1c, 0x3fd07a, 0x9b4bff];
  for (let i = 0; i < 17; i++) {
    const a = -2.5 + (i / 16) * 5;
    s.push(Math.sin(a) * 0.5, 1.72 + Math.cos(a) * 0.42 - 0.08, 0.98 + Math.cos(a) * -0.2, a * 0.5, -0.5 * Math.cos(a), -a);
    for (let p = 0; p < 6; p++) s.push(0, 0, 0, 0, 0, p * 1.047).plate(0.1, 0.09, 0.025, { c: mix(hues[i % 6], 0xffffff, 0.4) }, { c: hues[i % 6], glow: 0.1 }).pop();
    s.pop();
  }

  s.push(0, 2.13, 1.62, 0, 0.1, 0, 0.98);
  oxHead(s, { team: () => team, cell, detail: 0.8, eyeGlow: 1.6, flowers: true });
  const w = teamShape(team, 0.27);
  s.push(0, 0.345, 0.335, 0, -0.42).emblem(w, 0.02, 0.012, { c: HUE.gold, metal: 1, glow: 0.3 }, { c: HUE.gold, metal: 1 }, 8).push(0, 0, 0.03).emblem(teamShape(team, 0.215), 0.022, 0.014, { c: main, glow: 1.1 }, { c: mix(main, 0xffffff, 0.35) }, 8).pop().pop();
  // Satin ribbons tied to the horns.
  const satin = [HUE.red, HUE.gold, 0x2fa05a, HUE.white, 0x1f6bff, 0xff4f8b];
  for (const k of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = k * (0.36 + i * 0.045), z = -0.08 + (i % 2) * 0.05;
    const p: V3[] = [[x, 0.52, z], [x + k * 0.05, 0.3, z - 0.1], [x + k * (0.09 + i * 0.02), -0.05 - (i % 3) * 0.08, z - 0.03], [x + k * (0.05 + i * 0.035), -0.42 - (i % 3) * 0.12, z - 0.12]];
    s.tube(spline(p, 9), () => 0.026, 4, () => ({ c: satin[(i + (k > 0 ? 2 : 0)) % 6], pat: PAT.velvet }), { flat: 0.2 });
  }
  s.pop();
}

/** Round stepped pedestal with a brass plaque, sized for the statue at the given scale. */
export function pedestalProfile(r: number, h: number): [number, number][] {
  return [[r + 0.5, 0], [r + 0.5, h * 0.25], [r + 0.12, h * 0.25], [r + 0.12, h * 0.42], [r - 0.1, h * 0.5], [r - 0.1, h * 0.86], [r + 0.14, h * 0.92], [r + 0.14, h], [0, h]];
}
