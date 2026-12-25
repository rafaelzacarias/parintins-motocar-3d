/** What the driver wears on the head, in the head's frame. Hats are fitted to the bare skull; hair makes room for them. */
import * as THREE from 'three';
import { clamp, smoothstep as ss } from '../../core/math';
import { EGG_Y } from '../../gfx/face';
import { decalUv } from './atlas';
import { deg, key, type Keys, RIM } from './hair';
import { type Kit, S, SOFT, type V3 } from './kit';
import { CY, CZ, EDGE, skull, U } from './riderHead';

const RAD = Math.PI / 180, TAU = Math.PI * 2;

/** `inv` takes a point of the body back to the head's frame. */
export function helmet(k: Kit, inv: THREE.Matrix4, team: number) {
  const C = [0, CY + 0.004, 0.006] as const, rad = [0.117, 0.119, 0.13] as const, LIM = 2.18, v = new THREE.Vector3();
  // Edge polar angle: above the brow, low over ears and nape.
  const edge = (a: number) => 1.2 + (2.12 - 1.2) * ss(0.78, 1.2, a) + 0.08 * ss(1.6, Math.PI, a);
  const at = (a: number, p: number, s: number, f = 1) => new THREE.Vector3(C[0] + s * Math.sin(p) * Math.sin(a) * rad[0] * f, C[1] + Math.cos(p) * rad[1] * f, C[2] + Math.sin(p) * Math.cos(a) * rad[2] * f);
  const H = 20;
  for (const s of [1, -1]) {
    const grid = (f: number, from: number, N: number) => Array.from({ length: N + 1 }, (_, i) => Array.from({ length: H + 1 }, (_, j) => {
      const a = (j / H) * Math.PI, e = edge(a);
      const q = at(a, 0.0001 + (from + (1 - from) * (i / N)) * e, s, f * (1 + 0.012 * ss(0.8, 1, i / N)));
      if (j === 0 || j === H) q.x = 0;
      return q;
    }));
    k.map((p) => {
      v.copy(p).applyMatrix4(inv);
      const a = Math.atan2(Math.abs(v.x - C[0]) / rad[0], (v.z - C[2]) / rad[2]);
      const pol = Math.acos(clamp((v.y - C[1]) / (rad[1] * 1.012), -1, 1));
      return decalUv('helmet', 0.5 + (s * a) / (2 * Math.PI), 1 - pol / LIM);
    });
    k.use({ ...S.decal, r: 0.16 }).loft(grid(1, 0, 11), { open: true, sym: true, flip: s > 0 }).map(null);
    k.use(S.cloth, 0x1a1a1c).loft(grid(0.93, 0.62, 4), { open: true, sym: true, flip: s < 0 });
  }
  const rim: V3[] = [];
  for (let j = 0; j < 36; j++) {
    const a = (j / 36) * Math.PI * 2, b = a > Math.PI ? 2 * Math.PI - a : a;
    const q = at(b, edge(b), a > Math.PI ? -1 : 1, 0.99);
    rim.push([q.x, q.y, q.z]);
  }
  k.use(S.rubber).tube(rim, 0.0062, { loop: true, seg: 40, sides: 5 });
  // Smoked visor flipped up, with its pivots and peak.
  const vis = (f: number) => Array.from({ length: 6 }, (_, i) => Array.from({ length: 17 }, (_, j) => {
    const u = (j / 16) * 2 - 1, a = u * 1.28;
    return at(Math.abs(a), 0.56 + (i / 5) * 0.62 + Math.abs(u) ** 3 * 0.34, Math.sign(a) || 1, f + 0.055 * (1 - Math.abs(u) ** 4) * (0.45 + (i / 5) * 0.55));
  }));
  const smoke = { r: 0.07, m: 0.55, d: 0, c: 0x3b2a4a };
  k.use(smoke).loft(vis(1.035), { open: true, flip: true }).loft(vis(1.018), { open: true });
  for (const s of [1, -1]) {
    const q = at(1.42, 1.46, s, 1.0);
    k.use(S.gloss).lathe([q.x - s * 0.003, q.y, q.z], [s, 0.05, 0.12], [[0.0165, 0], [0.0165, 0.006], [0.0125, 0.0095], [0, 0.0095]], { seg: 16 }).use(S.chrome).lathe([q.x + s * 0.0065, q.y, q.z], [s, 0.05, 0.12], [[0.005, 0], [0.004, 0.002], [0, 0.002]], { seg: 8 });
    // Chin strap, casually loose.
    k.use(S.cloth, 0x17181a).ribbon([[s * 0.103, CY - 0.056, 0.022], [s * 0.079, CY - 0.1, 0.036], [s * 0.038, CY - 0.124, 0.048], [0, CY - 0.129, 0.05]], [0.2 * s, 0.25, -0.9], 0.0145, { seg: 10 });
  }
  k.use(S.coat, team).box(0, CY - 0.129, 0.051, 0.021, 0.013, 0.015, { b: 0.004 });
}

/** Baseball cap in the ox's colour with its crest on a white front. */
export function cap(k: Kit, inv: THREE.Matrix4, team: number, dark: number) {
  const C = 32, R = 7, v = new THREE.Vector3();
  const thick = (d: number, w: number) => 0.0165 + 0.007 * ss(0.8, 0.2, w) + 0.009 * Math.exp(-((d / 46) ** 2)) * ss(0.35, 0.7, w) * (1 - 0.45 * ss(0.85, 1, w));
  const rings = Array.from({ length: R + 2 }, (_, i) => Array.from({ length: C }, (_, j) => {
    const a = (j / C) * TAU, d = deg(a), w = Math.min(1, i / R), in_ = i > R;
    return skull(a, Math.max(1.5, key(Math.abs(d), RIM) * w - (in_ ? 1.5 : 0)) * RAD, in_ ? 0.004 : thick(d, w));
  }));
  k.use(S.cloth, team).loft(rings, { cap0: true });
  k.use(S.cloth, dark).ball(0, CY + 50 * U + 0.0245, CZ, 0.0085, 0.005, 0.0085, { seg: 8 });
  // The badge.
  const A = 27, P0 = 28, P1 = 57, rows = 5, cols = 8;
  k.map((p) => {
    v.copy(p).applyMatrix4(inv);
    const dx = v.x, dy = v.y - CY, dz = v.z - CZ;
    const p0 = Math.atan2(Math.hypot(dx, dz), dy) / RAD;
    return decalUv('crest', 0.5 + Math.atan2(dx, dz) / RAD / (2 * A), (P1 + 3 - p0) / (P1 - P0 + 6));
  });
  k.use(S.decal).loft(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => {
    const d = (j / cols) * 2 * A - A, p = P0 + (i / rows) * (P1 - P0);
    return skull(d * RAD, p * RAD, thick(d, p / key(Math.abs(d), RIM)) + 0.0016);
  })), { open: true, flip: true }).map(null);
  // Peak.
  const brim = (dy: number) => Array.from({ length: 5 }, (_, i) => Array.from({ length: 13 }, (_, j) => {
    const u = (j / 12) * 2 - 1, d = u * 62, w = i / 4;
    const b = skull(d * RAD, (key(Math.abs(d), RIM) - 1) * RAD, 0.0175), reach = 0.083 * Math.max(0, 1 - u * u * 0.95) ** 0.42;
    return new THREE.Vector3(b.x * (1 + 0.04 * w), b.y + 0.003 - (0.011 + 0.021 * u * u) * Math.sin((w * Math.PI) / 2) - 0.006 * w * w + dy, b.z + reach * w);
  }));
  k.use(S.cloth, team).loft(brim(0.0022), { open: true, flip: true });
  k.use(S.cloth, dark).loft(brim(-0.0022), { open: true });
  const lip = brim(0)[4];
  k.use(S.cloth, EDGE).path(lip, 0.0026, { sides: 5, caps: true });
}

/** Woven straw with a rippled brim and a ribbon in the ox's colour. */
export function straw(k: Kit, team: number) {
  const C = 32;
  const at = (r: number, y: number, a: number) => new THREE.Vector3(Math.sin(a) * r * U, CY + (y - EGG_Y) * U, CZ + Math.cos(a) * r * U * 1.07);
  // Half width and height above the eyes, in units of the portrait: from the top of the crown, out over the brim and back underneath.
  const P: Keys = [[3, 88], [24, 90], [38, 86], [45, 75], [48.5, 56], [50.5, 41], [53, 36], [68, 31.5], [82, 28.5], [94, 27], [94.5, 24], [74, 27], [52, 32], [49, 40]];
  k.use(S.wood, 0xe6c680).loft(P.map(([r, y]) => Array.from({ length: C }, (_, j) => {
    const a = (j / C) * TAU, out = Math.max(0, r - 53) / 41, dent = r < 32 ? -7 * (1 - r / 32) * Math.abs(Math.cos(a)) : 0;
    return at(r, y + dent + out * (5 * Math.cos(2 * a) + 2 * Math.sin(3 * a + 1)) - 3 * out, a);
  })), { cap0: true, flip: true });
  k.use(S.cloth, team).loft(([[51, 41], [51.8, 42.5], [50, 58], [48, 59]] as const).map(([r, y]) => Array.from({ length: C }, (_, j) => at(r, y, (j / C) * TAU))));
}

/** Twisted cloth across the forehead, knotted behind, with two ends that flutter. `pad` is the room the hair needs. */
export function headband(k: Kit, team: number, dark: number, pad: number) {
  const C = 32, line: Keys = [[0, 66], [60, 71], [90, 79], [180, 93]];
  const at = (d: number, off: number, t: number) => skull(d * RAD, (key(Math.abs(d), line) + off) * RAD, t);
  const room = (d: number) => 0.0045 + (pad - 0.0045) * ss(24, 74, Math.abs(d));
  const ring = (off: number, t: number) => Array.from({ length: C }, (_, j) => {
    const d = deg((j / C) * TAU);
    return at(d, off, room(d) + t);
  });
  k.use(S.cloth, team).loft([ring(-7.5, -0.004), ring(-7, 0.003), ring(0, 0.005), ring(6, 0.003)]).use(S.cloth, EDGE).loft([ring(6, 0.003), ring(8, 0.002), ring(8.5, -0.004)]);
  k.use(S.cloth, 0xffffff).path(ring(0, 0.0058), 0.0026, { loop: true, sides: 4 });
  const q = at(180, 0, pad + 0.006), knot = q.clone().applyMatrix4(k.frame);
  k.use(S.cloth, dark).ball(q.x, q.y, q.z, 0.0135, 0.0115, 0.0095, { seg: 7 });
  k.soft(SOFT.hair, (p) => clamp((p.distanceTo(knot) - 0.02) / 0.17) ** 1.4);
  for (const s of [1, -1]) k.use(S.cloth, s > 0 ? team : 0xffffff).ribbon([[q.x, q.y, q.z - 0.004], [q.x + s * 0.016, q.y - 0.045, q.z - 0.02], [q.x + s * 0.03, q.y - 0.1, q.z - 0.022], [q.x + s * 0.034, q.y - 0.158, q.z - 0.03]], [1, 0, 0.35 * s], 0.021, { seg: 8 });
  k.soft(SOFT.none);
}
