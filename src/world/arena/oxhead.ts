/**
 * The boi's head, sculpted once and used from the 20 m gate down to the curral statues.
 * Unit space: +Z is the way it looks, +Y up, about one unit from chin to poll; +X is the ox's left side.
 */
import * as THREE from 'three';
import type { Team } from '../../core/contracts';
import type { V3 } from '../../gfx/batcher';
import { HUE, mix, type Paint, PAT, type Sculpt, spline, teamShape } from './kit';
import { cap, ell, type Field, meshSdf, smax, smin } from './sdf';

export const oxField: Field = (x, y, z) => {
  const a = Math.abs(x);
  let d = ell(a, y, z, 0, 0.22, -0.02, 0.36, 0.3, 0.3);
  d = smin(d, ell(a, y, z, 0, 0.31, 0.13, 0.3, 0.22, 0.19), 0.12);
  d = smin(d, ell(a, y, z, 0.235, -0.04, 0.06, 0.145, 0.24, 0.22), 0.14);
  d = smin(d, cap(a, y, z, 0, 0.12, 0.2, 0, -0.26, 0.46, 0.21, 0.185), 0.11);
  d = smin(d, ell(a, y, z, 0, -0.32, 0.5, 0.275, 0.165, 0.2), 0.09);
  d = smin(d, cap(a, y, z, 0, -0.1, 0, 0, -0.45, 0.36, 0.18, 0.13), 0.1);
  d = smin(d, ell(a, y, z, 0.12, -0.38, 0.575, 0.135, 0.1, 0.12), 0.05);
  d = smin(d, ell(a, y, z, 0, -0.485, 0.44, 0.165, 0.07, 0.145), 0.035);
  d = smin(d, cap(a, y, z, 0.1, 0.215, 0.3, 0.31, 0.185, 0.17, 0.062, 0.058), 0.07);
  d = smin(d, ell(a, y, z, 0, 0.5, -0.04, 0.22, 0.1, 0.15), 0.1);
  d = smin(d, ell(a, y, z, 0.27, 0.45, -0.05, 0.13, 0.115, 0.13), 0.08);
  d = smax(d, -ell(a, y, z, 0.295, 0.085, 0.265, 0.112, 0.092, 0.095), 0.045);
  d = smax(d, -ell(a, y, z, 0.125, -0.27, 0.69, 0.05, 0.036, 0.055), 0.03);
  return d;
};

const probe = new THREE.Vector3();
/** Outward normal of a field at p. */
export function fieldNormal(f: Field, p: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.004;
  return out.set(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize();
}
/** Slides a point onto the surface. */
export function snap(f: Field, p: THREE.Vector3, lift = 0): THREE.Vector3 {
  for (let i = 0; i < 5; i++) p.addScaledVector(fieldNormal(f, p, probe), -f(p.x, p.y, p.z));
  return lift ? p.addScaledVector(fieldNormal(f, p, probe), lift) : p;
}

const heads = new Map<number, THREE.BufferGeometry>();
/** Polygonised once per resolution: four of these stand around town. */
function headMesh(cell: number) {
  let g = heads.get(cell);
  if (!g) heads.set(cell, (g = meshSdf(oxField, [-0.62, -0.66, -0.46], [0.62, 0.74, 0.86], cell)));
  return g;
}

export interface OxLook {
  /** Which ox a point of the head belongs to; the gate is half and half. */
  team(x: number): Team;
  cell: number;
  /** Radial detail multiplier for horns and eyes. */
  detail?: number;
  /** Strength of the glowing iris. */
  eyeGlow: number;
  flowers?: boolean;
}

const SKIN = { garantido: 0xfbf6ea, caprichoso: 0x1c2133 } as const;
const MUZZLE = { garantido: 0xd99c8c, caprichoso: 0x3d4660 } as const;
const EYE = { garantido: 0xff5a1c, caprichoso: 0x35c8ff } as const;

/** Flower with pointed petals facing +Z. */
export function flower(s: Sculpt, r: number, petal: number, core: number, n = 7, glow = 0) {
  for (let i = 0; i < n; i++) s.push(0, 0, 0, 0, 0, (i / n) * Math.PI * 2).plate(r, r * 0.86, r * 0.22, { c: mix(petal, 0xffffff, 0.35), glow }, { c: petal, glow }).pop();
  s.ball(0, 0, r * 0.14, r * 0.24, { c: core, glow: glow * 1.5 }, 7);
}

function ear(s: Sculpt, k: 1 | -1, team: Team) {
  const base = new THREE.Vector3(k * 0.33, 0.33, -0.07);
  const dir = new THREE.Vector3(k * 0.95, -0.16, 0.16).normalize();
  const fwd = new THREE.Vector3(k * 0.1, 0.12, 1).normalize();
  s.aim(base, dir, fwd);
  const L = 0.44, W = 0.125;
  const shell = (inner: boolean) => {
    const g = new THREE.PlaneGeometry(1, 1, 8, 9);
    const P = g.getAttribute('position');
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) * 2, t = P.getY(i) + 0.5;
      const w = W * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.2 + t * 0.79)), 0.75) * (inner ? 0.88 : 1);
      const cup = 0.085 * (1 - u * u) * Math.sin(Math.PI * (0.15 + t * 0.8));
      P.setXYZ(i, u * w, t * L, -cup + (inner ? 0.014 : 0) - t * t * 0.05);
    }
    g.computeVertexNormals();
    return g;
  };
  s.add(shell(false), { c: mix(SKIN[team], 0x8a8078, 0.12), pat: PAT.velvet });
  s.add(shell(true), (_x, y) => ({ c: mix(team === 'garantido' ? 0xe08f86 : 0x47527a, SKIN[team], Math.min(1, (y / L) * 0.7)), pat: PAT.velvet }));
  s.pop();
}

const HORN: V3[] = [[0.25, 0.42, -0.05], [0.42, 0.53, -0.08], [0.68, 0.555, -0.08], [0.97, 0.63, -0.02], [1.19, 0.83, 0.06], [1.21, 1.06, 0.12], [1.09, 1.27, 0.16]];

/** Builds the complete head into `s` at the current frame (scale it with push). */
export function oxHead(s: Sculpt, o: OxLook) {
  const T = (x: number) => o.team(x);
  const det = o.detail ?? 1;
  s.add(headMesh(o.cell), (x, y, z, _nx, ny): Paint => {
    const t = T(x), a = Math.abs(x);
    const m = Math.min(ell(a, y, z, 0, -0.31, 0.56, 0.3, 0.155, 0.19), ell(a, y, z, 0, -0.47, 0.46, 0.19, 0.09, 0.17));
    let c: number = SKIN[t];
    c = mix(MUZZLE[t], c, Math.max(0, Math.min(1, (m + 0.012) / 0.035)));
    const n = ell(a, y, z, 0.125, -0.27, 0.69, 0.055, 0.042, 0.06);
    if (n < 0.012) c = mix(0x120c10, c, Math.max(0, n / 0.012 + 0.35));
    const e = Math.hypot(a - 0.278, y - 0.085, z - 0.232);
    if (e < 0.16) c = mix(t === 'garantido' ? 0x8a5c50 : 0x05060a, c, Math.max(0, Math.min(1, (e - 0.115) / 0.04)));
    if (ny < -0.2) c = mix(c, t === 'garantido' ? 0xd8cbb8 : 0x0a0c14, Math.min(0.7, -ny));
    return { c, pat: PAT.velvet };
  });

  for (const k of [1, -1] as const) {
    const t = T(k);
    const white = t === 'garantido';
    ear(s, k, t);

    // Horn: ivory, ridged near the base, gold ferrules and a gilt tip.
    const path = spline(HORN.map(([x, y, z]) => [k * x, y, z] as V3), Math.round(34 * det));
    const seg = Math.round(12 * det);
    const rad = (q: number) => (0.112 * Math.pow(1 - q, 0.62) + 0.008) * (1 + (q < 0.42 ? 0.055 * Math.sin(q * 96) * (1 - q / 0.42) : 0));
    s.tube(path, rad, seg, (q) => {
      const gold = (q > 0.13 && q < 0.17) || (q > 0.44 && q < 0.475) || q > 0.86;
      if (gold) return { c: HUE.gold, metal: 1, glow: 0.35 };
      return { c: q < 0.13 ? mix(0x6b5236, HUE.ivory, q / 0.13) : mix(HUE.ivory, 0xc9a56a, Math.max(0, (q - 0.55) / 0.31)) };
    });

    // Eye: ball, iris, pupil, glint; heavy upper lid with festival lashes.
    const c = new THREE.Vector3(k * 0.278, 0.085, 0.232);
    const look = new THREE.Vector3(k * 0.2, -0.16, 0.95).normalize();
    const capTo = (r: number, th: number, axis: THREE.Vector3, p: Paint, seg2 = 18) =>
      s.add(new THREE.SphereGeometry(r, Math.round(seg2 * det), 6, 0, Math.PI * 2, 0, th), p, new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)).setPosition(c));
    s.ball(c.x, c.y, c.z, 0.1, { c: 0xfff8ee, glow: o.eyeGlow * 0.12 }, Math.round(14 * det));
    capTo(0.102, 0.78, look, { c: mix(EYE[t], 0x20100a, 0.25), glow: o.eyeGlow * 0.8, metal: 0.25 });
    capTo(0.1035, 0.62, look, { c: EYE[t], glow: o.eyeGlow, metal: 0.2 });
    capTo(0.105, 0.33, look, { c: 0x07060a });
    capTo(0.1065, 0.13, look.clone().add(new THREE.Vector3(-k * 0.28, 0.34, 0)).normalize(), { c: 0xffffff, glow: 0.9 }, 8);
    const lid = new THREE.Vector3(-k * 0.05, 0.93, 0.1).normalize();
    capTo(0.112, 1.16, lid, { c: mix(SKIN[t], white ? 0xc8a898 : 0x2c3350, 0.45), pat: PAT.velvet });
    capTo(0.109, 0.9, new THREE.Vector3(k * 0.1, -1, 0.05).normalize(), { c: mix(SKIN[t], white ? 0xc8a898 : 0x2c3350, 0.3), pat: PAT.velvet });
    const side = new THREE.Vector3().crossVectors(lid, look).normalize();
    const front = new THREE.Vector3().crossVectors(side, lid).normalize();
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.32;
      const rim = front.clone().multiplyScalar(Math.cos(a) * Math.sin(1.16)).addScaledVector(side, Math.sin(a) * Math.sin(1.16)).addScaledVector(lid, Math.cos(1.16));
      const p0 = c.clone().addScaledVector(rim, 0.11);
      const p1 = c.clone().addScaledVector(rim, 0.158).addScaledVector(lid, 0.012);
      const p2 = c.clone().addScaledVector(rim, 0.188).addScaledVector(lid, 0.062);
      s.tube([p0, p1, p2], (q) => 0.0105 * (1 - q * 0.85), 5, () => ({ c: white ? 0x3a2320 : 0x6f8fff, glow: white ? 0 : 0.25 }));
    }
  }

  // Lip line, drawn on the surface.
  const lip: THREE.Vector3[] = [];
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22 - 0.5) * 2.7;
    lip.push(snap(oxField, new THREE.Vector3(Math.sin(a) * 0.27, -0.44 + Math.abs(Math.sin(a)) ** 2 * 0.045, 0.42 + Math.cos(a) * 0.27), 0.002));
  }
  s.tube(lip, () => 0.0085, 5, () => ({ c: 0x1a1014 }));
  if (o.flowers) {
    const hues = [0xff4f8b, HUE.gold, 0xffffff, 0xff7a1c, 0x9b4bff];
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) / 4;
      const p = snap(oxField, new THREE.Vector3(a * 0.25, 0.56 - a * a * 0.03, 0.09 - Math.abs(a) * 0.05), 0.02);
      s.aim(p, new THREE.Vector3(0, 1, -0.6), fieldNormal(oxField, p));
      flower(s, 0.075 + (i % 2) * 0.018, hues[i % hues.length], i % 2 ? HUE.gold : 0x7a3a10, 7, 0.12);
      s.pop();
    }
  }
}

/** Raised forehead badge at x on the brow. */
export function foreheadEmblem(s: Sculpt, team: Team, x: number, y: number, size: number, depth: number) {
  const p = snap(oxField, new THREE.Vector3(x, y, 0.4));
  const n = fieldNormal(oxField, p);
  n.x *= 0.7;
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y);
  s.aim(p.addScaledVector(n, -depth * 0.4), up, n);
  const main = team === 'garantido' ? HUE.red : 0x1f6bff;
  s.emblem(teamShape(team, size), depth, depth * 0.3, { c: HUE.gold, metal: 1, glow: 0.25 }, { c: HUE.gold, metal: 1 });
  s.push(0, 0, depth * 1.2).emblem(teamShape(team, size * 0.78), depth, depth * 0.45, { c: main, glow: 1 }, { c: mix(main, 0xffffff, 0.3), glow: 0.7 }).pop();
  s.pop();
}
