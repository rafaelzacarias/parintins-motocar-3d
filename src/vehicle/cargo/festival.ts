/** Ornaments shared by the festival pieces: plumes, flowers, jewels, ribbons and the decorated float base. */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import type { LabelName } from './labels';
import { GOLD, IRON, RUBBER, satin, sequins, wood } from './model';
import { D, Sculpt, steps, type Skin, type V3 } from './sculpt';

export interface PlumeOpts {
  bend?: number;
  /** Colour of the middle of the vane; defaults to a blend of root and tip. */
  mid?: number;
  /** Peacock-style spot near the tip. */
  eye?: number;
  sway?: number;
  phase?: number;
  /** Position of the root-to-tip colour change, 0..1. */
  cut?: number;
  nv?: number;
  /** Paper-stiff outline (pointed) instead of a rounded tip. */
  sharp?: boolean;
}

/** Festival plume growing along +y and facing +z. */
export function plume(s: Sculpt, len: number, wid: number, root: number, tip: number, o: PlumeOpts = {}) {
  const cut = o.cut ?? 0.6, bend = o.bend ?? 0.35;
  const shape = o.sharp ? (t: number) => Math.min(1, t * 5) ** 0.7 * (1 - t ** 2.4) ** 0.75 : (t: number) => (0.32 + 0.68 * smoothstep(0, 0.45, t)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2));
  s.blade(len, wid, {
    color: root, tint: 0xfff0cf, rough: 0.46, sheen: 0.35, amt: 0.75, phase: o.phase ?? 0,
    sway: o.sway ? (p) => (o.sway ?? 0) * p.v ** 1.5 : 0,
    paint: (p) => {
      if (o.mid !== undefined) p.mix(o.mid, smoothstep(cut - 0.34, cut - 0.2, p.v));
      p.mix(tip, smoothstep(cut - 0.03, cut + 0.05, p.v + 0.03 * Math.abs(p.u)));
      p.mul(0.62 + 0.38 * smoothstep(0, 0.35, p.v)).mul(1 - 0.12 * Math.abs(p.u));
    },
  }, { bend, cup: 0.22, nu: 4, nv: o.nv ?? 9, shape });
  if (o.eye === undefined) return;
  const a = bend * 0.78, b = Math.abs(bend) < 1e-3 ? 1e-3 : bend;
  s.push(0, (len * Math.sin(b * 0.78)) / b, (len * (1 - Math.cos(b * 0.78))) / b, a);
  for (const k of [1, -1]) s.push(0, 0, 0.0035 * k + 0.004, 0, k > 0 ? 0 : Math.PI).grid(steps(10), [1, 0.62, 0.6, 0], (u, r, p) => p.set(Math.sin(u * TAU) * -r * wid * 0.25, Math.cos(u * TAU) * r * wid * 0.36, 0.006 * (1 - r)), {
    color: 0xffc21c, rough: 0.3, metal: 0.3, phase: o.phase ?? 0, sway: (o.sway ?? 0) * 0.69, paint: (p) => { if (p.v < 0.61) { p.set(o.eye!).mul(0.75 + p.v); p.metal = 0; } },
  }, 'out').pop();
  s.pop();
}

export interface FanRow {
  n: number;
  /** Angles from straight up, positive towards +x. */
  a0: number;
  a1: number;
  r: number;
  len: number | ((k: number) => number);
  wid: number;
  z: number;
  /** Lean of the plumes towards +z. */
  lean?: number;
  colors: [root: number, tip: number, mid?: number, eye?: number][];
  o?: PlumeOpts;
}

/** Plumes radiating in the local XY plane around the origin. */
export function fan(s: Sculpt, row: FanRow) {
  for (let i = 0; i < row.n; i++) {
    const k = row.n > 1 ? i / (row.n - 1) : 0.5, a = lerp(row.a0, row.a1, k);
    const [root, tip, mid, eye] = row.colors[i % row.colors.length];
    const len = typeof row.len === 'number' ? row.len : row.len(k);
    s.push(Math.sin(a) * row.r, Math.cos(a) * row.r, row.z + (i % 2) * 0.006, 0, 0, -a).push(0, 0, 0, row.lean ?? 0);
    plume(s, len, row.wid, root, tip, { ...row.o, mid, eye, phase: (i * 0.137) % 1 });
    s.pop().pop();
  }
}

/** Cloth flower facing +z. */
export function flower(s: Sculpt, r: number, petal: number, core: number, n = 6, deep = 0.55) {
  for (let i = 0; i < n; i++) {
    s.push(0, 0, 0, 0, 0, (i / n) * TAU).push(0, 0, (i % 2) * r * 0.05, 0.28);
    s.blade(r, r * (6.4 / n) * 0.9, { color: petal, tint: petal, rough: 0.6, sheen: 0.4, det: D.none, paint: (p) => p.mul(lerp(deep, 1.05, smoothstep(0.05, 0.7, p.v))) }, { bend: 0.7, cup: 0.35, nu: 2, nv: 4, shape: (t) => (0.3 + 0.7 * smoothstep(0, 0.6, t)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.6) / 0.4) ** 2)) });
    s.pop().pop();
  }
  s.bead([0, 0, r * 0.08], [0, 0, 1], r * 0.27, { color: core, tint: 0x7a4a08, rough: 0.7, det: D.grain, amt: 0.5 }, { seg: 8 });
}

/** Cut stone in a beaded gold setting, facing +z. */
export function jewel(s: Sculpt, r: number, color: number, phase = 0, beads = 0) {
  s.push(0, 0, 0, Math.PI / 2);
  s.lathe([[r * 1.32, -r * 0.3], [r * 1.34, r * 0.06], [r * 1.16, r * 0.2], [r * 0.98, r * 0.1]], 18, GOLD);
  s.push(0, r * 0.04, 0).gem(r, r * 0.55, color, 8, phase).pop();
  s.pop();
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * TAU;
    s.bead([Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5, 0], [0, 0, 1], r * 0.2, { color: 0xfff8e8, rough: 0.2, sheen: 0.4, tint: 0xffffff }, { seg: 6, rows: 2 });
  }
}

/** Satin ribbon falling from `from`, pushed outwards along `out`; free to flutter at its end. */
export function streamer(s: Sculpt, from: V3, out: V3, len: number, w: number, color: number, phase: number, o: { wave?: number; side?: V3; trail?: V3; n?: number } = {}) {
  const wave = o.wave ?? 0.022, t = o.trail ?? [0, -1, 0];
  const path = steps(5).map((k): V3 => {
    const b = 0.03 * Math.sin(k * Math.PI) + wave * Math.sin(k * 7 + phase * 9) * k;
    return [from[0] + out[0] * b + t[0] * len * k, from[1] + out[1] * b + t[1] * len * k, from[2] + out[2] * b + t[2] * len * k];
  });
  const side = o.side ?? [out[2], 0, -out[0]];
  s.ribbon(path, side, (v) => w * (1 - 0.12 * Math.sin(v * 5 + phase * 6)), { ...satin(color), phase, sway: (p) => 0.85 * p.v, paint: (p) => p.mul(0.72 + 0.34 * (0.5 + 0.5 * Math.cos(p.v * 11 + phase * 9))) }, o.n ?? 9);
}

/** Points of a closed rounded rectangle, starting at the front centre and turning towards +x. */
export function track(w: number, d: number, r: number, n: number): { x: number; z: number; nx: number; nz: number }[] {
  const a = w / 2 - r, b = d / 2 - r, arc = (Math.PI / 2) * r, per = 4 * (a + b + arc);
  return steps(n).slice(0, n).map((t) => {
    let q = t * per;
    const legs: [number, (k: number) => [number, number, number, number]][] = [
      [a, (k) => [k, b + r, 0, 1]],
      [arc, (k) => [a + Math.sin(k / r) * r, b + Math.cos(k / r) * r, Math.sin(k / r), Math.cos(k / r)]],
      [2 * b, (k) => [a + r, b - k, 1, 0]],
      [arc, (k) => [a + Math.cos(k / r) * r, -b - Math.sin(k / r) * r, Math.cos(k / r), -Math.sin(k / r)]],
      [2 * a, (k) => [a - k, -b - r, 0, -1]],
      [arc, (k) => [-a - Math.sin(k / r) * r, -b - Math.cos(k / r) * r, -Math.sin(k / r), -Math.cos(k / r)]],
      [2 * b, (k) => [-a - r, -b + k, -1, 0]],
      [arc, (k) => [-a - Math.cos(k / r) * r, b + Math.sin(k / r) * r, -Math.cos(k / r), Math.sin(k / r)]],
      [a, (k) => [-a + k, b + r, 0, 1]],
    ];
    for (const [l, f] of legs) {
      if (q <= l + 1e-9) {
        const [x, z, nx, nz] = f(q);
        return { x, z, nx, nz };
      }
      q -= l;
    }
    return { x: 0, z: b + r, nx: 0, nz: 1 };
  });
}

/** Float base: planked deck on castors, swagged skirt with fringe, running lights, name plaques front and back. */
export function floatBase(s: Sculpt, w: number, d: number, h: number, plaque: LabelName, main: number, accent: number, seed: number) {
  const rng = new Rng(seed);
  for (const x of [1, -1]) for (const z of [1, -1]) {
    s.push(x * (w / 2 - 0.16), 0.034, z * (d / 2 - 0.18), 0, 0, Math.PI / 2).lathe([[0, -0.018], [0.03, -0.018], [0.034, -0.012], [0.034, 0.012], [0.03, 0.018], [0, 0.018]], 16, RUBBER).pop();
    s.rbox(x * (w / 2 - 0.16), 0.06, z * (d / 2 - 0.18), 0.06, 0.03, 0.07, 0.006, IRON, { round: 1 });
  }
  const planks = 9;
  for (let i = 0; i < planks; i++) {
    const z = ((i + 0.5) / planks - 0.5) * (d - 0.02);
    s.rbox(0, h - 0.03, z, w - 0.02 + rng.range(-0.012, 0.012), 0.03, d / planks - 0.006, 0.004, wood(rng.pick([0xc98f55, 0xb97f47, 0xd49c60])), { round: 1 });
  }
  s.rbox(0, 0.075, 0, w - 0.06, h - 0.1, d - 0.06, 0.01, wood(0x6b4426), { round: 1 });

  const N = 216, ring = track(w + 0.012, d + 0.012, 0.09, N);
  const swags = 18;
  const loop = (y: (u: number) => number, off: (u: number) => number) => (u: number, v: number, p: THREE.Vector3, i: number, y0: number, out: number) => {
    const q = ring[i % N], o = off(u) * v + out;
    p.set(q.x + q.nx * o, lerp(y0, y(u), v), q.z + q.nz * o);
  };
  const sag = (u: number) => Math.abs(Math.sin(u * Math.PI * swags));
  const skirt = loop((u) => 0.052 - 0.022 * sag(u), (u) => 0.012 + 0.009 * Math.cos(u * TAU * swags * 3));
  s.grid(steps(N), [1, 0.5, 0], (u, v, p, i) => skirt(u, v, p, i, h - 0.012, 0.004), {
    ...satin(main), paint: (p) => p.mul(0.62 + 0.42 * (0.5 + 0.5 * Math.cos(p.u * TAU * swags * 3))).mix(accent, Math.floor(p.u * swags) % 2 ? 1 : 0),
  }, 'keep');
  const hem = loop((u) => 0.026 - 0.022 * sag(u), () => 0.022);
  s.grid(steps(N), [1, 0.35, 0], (u, v, p, i) => hem(u, v, p, i, 0.056 - 0.022 * sag(u), 0.012), { ...GOLD, metal: 0.4, tint: 0x8a5208, det: D.straw, amt: 0.9, turn: true, rep: [(w + d) * 2, 0.05] }, 'keep');
  // Gilded rail with running lights.
  const rail = (y: number, out: number, r: number, skin: Skin) => s.tube(ring.filter((_, i) => i % 6 === 0).map((q): V3 => [q.x + q.nx * out, y, q.z + q.nz * out]), r, skin, { closed: true, seg: 6, n: 72 });
  rail(h - 0.008, 0.012, 0.013, GOLD);
  rail(h - 0.05, 0.016, 0.006, GOLD);
  const bulbs = 40;
  for (let i = 0; i < bulbs; i++) {
    const q = ring[Math.floor(((i + 0.5) / bulbs) * N)];
    s.bead([q.x + q.nx * 0.024, h - 0.028, q.z + q.nz * 0.024], [q.nx, 0.15, q.nz], 0.0125, { color: i % 2 ? 0xffe2a0 : 0xffb347, rough: 0.2, glow: 1, pulse: 0.75, phase: (i / bulbs) * 4 % 1 }, { seg: 8 });
  }
  for (const a of [0, Math.PI]) {
    s.push(0, 0, 0, 0, a);
    const pw = Math.min(w * 0.62, 0.86), ph = pw * 0.2;
    s.rbox(0, h * 0.5 - ph / 2 + 0.012, d / 2 + 0.026, pw + 0.024, ph + 0.02, 0.018, 0.008, GOLD, { round: 2 });
    s.push(0, h * 0.5 + 0.022, d / 2 + 0.0455).decal(plaque, pw, ph, { color: accent, rough: 0.35 }).pop();
    s.pop();
  }
}

/** Broad tropical leaf used around the scenery. */
export function leaf(s: Sculpt, len: number, wid: number, color: number, bend = 0.9) {
  s.blade(len, wid, { color, tint: 0xc4df7a, rough: 0.42, amt: 0.7, paint: (p) => p.mul(0.75 + 0.35 * p.v).mix(0x9ccf4a, 0.25 * Math.abs(p.u) ** 3) }, { bend, cup: 0.22, nu: 4, nv: 7, shape: (t) => Math.sin(Math.PI * t ** 0.75) ** 0.75 });
}

/** Eyelid blink curve: 0 open .. 1 shut. One quick blink per cycle, now and then two. */
export function blink(time: number, every = 4.1): number {
  const t = (time % every) - every * 0.55, twice = Math.floor(time / every) % 3 === 2;
  const lid = (c: number) => clamp(1 - Math.abs(t - c) / 0.11);
  return smoothstep(0, 1, Math.max(lid(0), twice ? lid(0.34) : 0));
}

/** Ropes go around the foot of a festival piece, just clear of the sides of the bed, and leave alone what everybody came to see. */
export const FOOT = 0.4;

export const goldSequins = sequins(0xffc030, 0.8);
