/** Vultures, macaws, parakeets and egrets. Perched birds flush when something loud or fast comes near. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep, wrapAngle } from '../../core/math';
import type { FrameCtx, Quality } from '../../core/contracts';
import { Rng } from '../../core/rng';
import { CURB_H, type Layout } from '../layout';
import { bankZ, lagoonX, terrainHeight } from '../terrain';
import { CritterBuilder, Herd, taper } from './critterKit';
import type { V3 } from './plantBuilder';

interface Plumage {
  body: number;
  belly: number;
  head: number;
  beak: number;
  /** Wing colours from shoulder to tip. */
  wing: [number, number, number, number];
  tail: number;
  /** Half wingspan, chord, body length, tail length. */
  span: number;
  chord: number;
  length: number;
  tailLen: number;
  tailWide: number;
  neck: number;
  hooked?: boolean;
}

const VULTURE: Plumage = { body: 0x1a1817, belly: 0x1f1c1b, head: 0x4a4440, beak: 0x8c8378, wing: [0x191716, 0x1d1a19, 0x2a2624, 0xb9b2a6], tail: 0x1a1817, span: 0.74, chord: 0.3, length: 0.3, tailLen: 0.16, tailWide: 0.1, neck: 0.1 };
const RED_MACAW: Plumage = { body: 0xc8171b, belly: 0xb81518, head: 0xd01c1f, beak: 0xe8dcc6, wing: [0xc8171b, 0xf2b61c, 0x1f55b8, 0x173f96], tail: 0xb81a22, span: 0.55, chord: 0.2, length: 0.24, tailLen: 0.52, tailWide: 0.05, neck: 0.03, hooked: true };
const BLUE_MACAW: Plumage = { body: 0x1660b4, belly: 0xf2ab18, head: 0x1a72b8, beak: 0x24211f, wing: [0x1766bb, 0x1f7cc8, 0x1a58a8, 0x123f86], tail: 0x144f9e, span: 0.55, chord: 0.2, length: 0.24, tailLen: 0.5, tailWide: 0.05, neck: 0.03, hooked: true };
const PARAKEET: Plumage = { body: 0x3f8f2a, belly: 0x7fb53a, head: 0x57a531, beak: 0xe3cfa4, wing: [0x3f8f2a, 0x4a9a2e, 0xd6c63a, 0x2b6d5c], tail: 0x3c8a35, span: 0.25, chord: 0.1, length: 0.12, tailLen: 0.13, tailWide: 0.025, neck: 0.012, hooked: true };
const EGRET: Plumage = { body: 0xf6f4ee, belly: 0xe9e7e0, head: 0xf6f4ee, beak: 0xe9a92a, wing: [0xf6f4ee, 0xf6f4ee, 0xf1efe8, 0xe8e6de], tail: 0xf1efe8, span: 0.68, chord: 0.26, length: 0.26, tailLen: 0.14, tailWide: 0.06, neck: 0.1 };

function flying(p: Plumage, legs = 0): THREE.BufferGeometry {
  const b = new CritterBuilder(p.span);
  const L = p.length, r = L * 0.36;
  b.ball([0, 0, 0], [r * 0.9, r * 0.85, L * 0.72], p.body, {}, { seg: 8, belly: p.belly });
  const hz = L * 0.72 + p.neck;
  b.limb([[0, r * 0.1, L * 0.45], [0, r * 0.22, hz]], [r * 0.62, r * 0.42], p.head, {}, 6);
  b.ball([0, r * 0.25, hz + r * 0.2], [r * 0.46, r * 0.48, r * 0.6], p.head, {}, { seg: 7 });
  b.limb([[0, r * 0.2, hz + r * 0.6], [0, r * (p.hooked ? -0.02 : 0.12), hz + r * (p.hooked ? 1.15 : 1.9)]], [r * 0.26, r * 0.05], p.beak, {}, 5);
  b.sheet(taper(-L * 0.55, -L * 0.62 - p.tailLen, p.tailWide * 0.7, p.tailWide, r * 0.1, -r * 0.1), () => p.tail);
  if (legs) b.both((s) => b.limb([[s * r * 0.3, -r * 0.3, -L * 0.5], [s * r * 0.3, -r * 0.35, -L * 0.5 - legs]], [0.012, 0.01], 0x2b2825, {}, 4));
  b.both((s) => {
    const cols = [0, 0.3, 0.62, 0.86, 1];
    const chord = [1, 0.98, 0.9, 0.66, 0.24], sweep = [0, 0.12, 0.02, -0.22, -0.5];
    const rows: V3[][] = [0, 0.38, 1].map((c) => cols.map((t, i) => {
      const lead = L * 0.36 + sweep[i] * p.chord;
      return [s * lerp(r * 0.5, p.span, t), r * 0.35 + (c === 0.38 ? 0.012 : 0), lead - c * p.chord * chord[i]] as V3;
    }));
    // Inner coverts carry the body colour, flight feathers the brighter bands.
    b.sheet(rows, (row, col) => (row === 0 ? p.wing[Math.min(1, col > 2 ? 1 : 0)] : p.wing[Math.min(3, col)]), { wing: true });
  });
  return b.build();
}

function perchedVulture(): THREE.BufferGeometry {
  const b = new CritterBuilder();
  b.ball([0, 0.34, -0.02], [0.13, 0.2, 0.15], 0x1b1918, {}, { seg: 9, pitch: 0.45 });
  b.both((s) => b.ball([s * 0.11, 0.33, -0.05], [0.055, 0.2, 0.15], 0x141211, {}, { seg: 7, pitch: 0.5 }));
  b.sheet(taper(-0.14, -0.32, 0.05, 0.075, 0.2, 0.1), () => 0x171514);
  b.limb([[0, 0.42, 0.05], [0, 0.5, 0.1], [0, 0.55, 0.12], [0, 0.6, 0.14]], [0.085, 0.066, 0.04, 0.035], [0x1b1918, 0x1b1918, 0x3f3a36, 0x4a4540], { head: [1, 0.48, 0.08] }, 8);
  b.ball([0, 0.61, 0.15], [0.036, 0.041, 0.052], 0x4a4540, { head: [1, 0.48, 0.08] }, { seg: 7 });
  b.limb([[0, 0.605, 0.19], [0, 0.58, 0.265]], [0.02, 0.007], 0xa39a8c, { head: [1, 0.48, 0.08] }, 5);
  b.both((s) => b.limb([[s * 0.06, 0.2, 0], [s * 0.065, 0.02, 0.02], [s * 0.07, 0.012, 0.1]], [0.017, 0.0095, 0.006], 0x8f887c, {}, 5));
  return b.build();
}

function standingEgret(): THREE.BufferGeometry {
  const W = 0xf7f5ef;
  const b = new CritterBuilder();
  b.ball([0, 0.56, -0.04], [0.085, 0.1, 0.21], W, {}, { seg: 10, pitch: -0.4 });
  b.both((s) => b.ball([s * 0.06, 0.565, -0.07], [0.04, 0.085, 0.2], 0xefede6, {}, { seg: 8, pitch: -0.36 }));
  b.sheet(taper(-0.2, -0.36, 0.05, 0.022, 0.5, 0.42), () => 0xefede6);
  const head = { head: [1, 0.66, 0.1] as [number, number, number] };
  b.limb([[0, 0.6, 0.06], [0, 0.68, 0.15], [0, 0.77, 0.17], [0, 0.86, 0.125], [0, 0.96, 0.115], [0, 1.02, 0.16]], [0.066, 0.044, 0.03, 0.025, 0.023, 0.025], W, head, 8);
  b.ball([0, 1.03, 0.19], [0.027, 0.03, 0.05], W, head, { seg: 7 });
  b.limb([[0, 1.025, 0.225], [0, 1.0, 0.36]], [0.015, 0.004], 0xe9a92a, head, 5);
  b.both((s) => b.limb([[s * 0.035, 0.5, -0.04], [s * 0.035, 0.27, -0.01], [s * 0.035, 0, -0.02], [s * 0.035, 0.005, 0.06]], [0.013, 0.01, 0.009, 0.006], 0x24211f, {}, 4));
  return b.build();
}

interface Flock {
  herd: Herd;
  first: number;
  n: number;
  /** Path through the sky. */
  x: number;
  z: number;
  dir: number;
  speed: number;
  height: number;
  span: number;
  offset: number;
  beat: number;
  slots: Float32Array;
  scale: number;
}

interface Percher {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Seconds into the escape flight; negative while still sitting out a delay; NaN when perched. */
  t: number;
  dur: number;
  out: number;
  turn: number;
  scale: number;
  seed: number;
}

const BURST = 18;

export class Birds {
  readonly group = new THREE.Group();
  private vultures: Herd;
  private circles: { x: number; z: number; r: number; y: number; w: number; p: number; s: number }[] = [];
  private flocks: Flock[] = [];
  private colonies: { sit: Herd; fly: Herd; birds: Percher[] }[] = [];
  private herds: Herd[] = [];
  private burst: { herd: Herd; first: number; t: number; x: number; y: number; z: number; v: Float32Array };
  private wary = new THREE.Vector3();

  constructor(layout: Layout, quality: Quality) {
    const rng = new Rng(808);
    const k = quality === 'low' ? 0.6 : 1;
    const market = layout.place('mercado');

    const soar = Math.round(15 * k);
    this.vultures = this.herd(flying(VULTURE), soar, 'vultures', false);
    const thermals: [number, number][] = [[market.x, market.z - 6], [-190, 30], [-120, 640], [250, 520]];
    for (let i = 0; i < soar; i++) {
      const [x, z] = thermals[i % thermals.length];
      this.circles.push({ x: x + rng.range(-26, 26), z: z + rng.range(-26, 26), r: rng.range(17, 46), y: rng.range(38, 86), w: rng.range(0.16, 0.26) * rng.sign(), p: rng.range(0, TAU), s: rng.range(1.25, 1.6) });
    }

    const red = this.herd(flying(RED_MACAW), 8, 'red macaws', false);
    const blue = this.herd(flying(BLUE_MACAW), 8, 'blue macaws', false);
    const green = this.herd(flying(PARAKEET), Math.round(42 * k) + BURST, 'parakeets', false);
    // Macaws travel in pairs and small parties, parakeets in noisy swarms.
    for (const h of [red, blue]) for (let f = 0; f < 3; f++) this.flock(rng, h, [0, 3, 5][f], [3, 2, 3][f], { height: rng.range(24, 40), speed: 11, spread: 2.6, beat: 13, scale: 1.55 });
    const swarm = Math.round(14 * k);
    for (let f = 0; f < 3; f++) this.flock(rng, green, f * swarm, swarm, { height: rng.range(17, 28), speed: 14, spread: 1.7, beat: 27, scale: 1.7 });
    this.burst = { herd: green, first: Math.round(42 * k), t: -1, x: 0, y: 0, z: 0, v: new Float32Array(BURST * 4) };

    this.colony(rng, perchedVulture(), flying(VULTURE), 'urubus', this.vulturePerches(rng, market.x), 1.5);
    this.colony(rng, standingEgret(), flying(EGRET, 0.26), 'egrets', this.egretPerches(rng, Math.round(26 * k)), 1.35);
  }

  private herd(geo: THREE.BufferGeometry, n: number, name: string, cast: boolean): Herd {
    const h = new Herd(geo, n, name, cast);
    this.herds.push(h);
    this.group.add(h.mesh);
    return h;
  }

  private flock(rng: Rng, herd: Herd, first: number, n: number, o: { height: number; speed: number; spread: number; beat: number; scale: number }) {
    const slots = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const rank = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      slots.set([rank * o.spread * rng.range(0.7, 1.2), rng.range(-0.8, 0.8) * o.spread * 0.7, -Math.abs(rank) * o.spread * rng.range(0.5, 1.1), rng.range(0, TAU)], i * 4);
    }
    this.flocks.push({ herd, first, n, x: rng.range(-260, 260), z: rng.range(60, 640), dir: rng.range(0, TAU), speed: o.speed * rng.range(0.9, 1.1), height: o.height, span: 1500, offset: rng.range(0, 1500), beat: o.beat, slots, scale: o.scale });
  }

  private colony(rng: Rng, sit: THREE.BufferGeometry, fly: THREE.BufferGeometry, name: string, spots: V3[], scale: number) {
    this.colonies.push({
      sit: this.herd(sit, spots.length, name, true),
      fly: this.herd(fly, spots.length, `${name} aloft`, false),
      birds: spots.map(([x, y, z]) => ({ x, y, z, heading: rng.range(0, TAU), t: NaN, dur: 1, out: 0, turn: 1, scale: scale * rng.range(0.88, 1.12), seed: rng.range(0, 100) })),
    });
  }

  /** Urubus wait for fish scraps on the quay in front of the market. */
  private vulturePerches(rng: Rng, mx: number): V3[] {
    return Array.from({ length: 11 }, () => {
      const x = mx + rng.range(-34, 34);
      const z = bankZ(x) + rng.range(-0.7, 1.3);
      return [x, terrainHeight(x, Math.max(z, bankZ(x))) + CURB_H, z] as V3;
    });
  }

  private egretPerches(rng: Rng, n: number): V3[] {
    const out: V3[] = [];
    for (let guard = 0; guard < 900 && out.length < n; guard++) {
      let x: number, z: number;
      if (out.length < n * 0.6) {
        x = rng.range(-690, 440);
        if ((x > -262 && x < -78) || (x > 24 && x < 146)) continue;
        z = bankZ(x) - rng.range(2.5, 8);
      } else if (out.length < n * 0.8) {
        z = rng.range(220, 700);
        x = lagoonX(z) + rng.range(-2, 12);
      } else {
        const a = rng.range(0, TAU);
        x = 330 + Math.cos(a) * 92 * rng.range(0.95, 1.12);
        z = 770 + Math.sin(a) * 52 * rng.range(0.95, 1.12);
      }
      const y = terrainHeight(x, z);
      if (y > 0.35 || y < -0.28) continue;
      out.push([x, Math.max(y, -0.2), z]);
    }
    return out;
  }

  /** A bang flushes everything within `radius`; `loud` also sends parakeets bursting out of the nearest crowns. */
  scare(pos: THREE.Vector3, radius = 46, loud = true) {
    for (const c of this.colonies) for (const b of c.birds) {
      if (!Number.isNaN(b.t)) continue;
      const d = Math.hypot(b.x - pos.x, b.z - pos.z);
      if (d > radius) continue;
      b.t = -d * 0.018 - Math.random() * 0.25;
      b.dur = 13 + Math.random() * 7;
      b.out = Math.atan2(b.x - pos.x, b.z - pos.z) + (Math.random() - 0.5) * 0.9;
      b.turn = Math.random() < 0.5 ? -1 : 1;
    }
    if (loud && this.burst.t < 0) {
      const u = this.burst, a = Math.random() * TAU;
      u.t = 0;
      u.x = pos.x + Math.cos(a) * 9;
      u.z = pos.z + Math.sin(a) * 9;
      u.y = terrainHeight(u.x, u.z) + 5.5;
      const away = Math.atan2(u.x - pos.x, u.z - pos.z);
      for (let i = 0; i < BURST; i++) u.v.set([away + (Math.random() - 0.5) * 1.7, 8 + Math.random() * 5, 3.2 + Math.random() * 3, Math.random() * TAU], i * 4);
    }
  }

  update(ctx: FrameCtx) {
    const t = ctx.time;
    const awake = 1 - smoothstep(0.35, 0.8, ctx.night);
    this.circles.forEach((c, i) => {
      if (awake < 0.05) return this.vultures.hide(i);
      const a = c.p + t * c.w;
      // Wingbeats come in rare short bursts between long glides.
      const effort = Math.max(0, Math.sin(t * 0.31 + c.p * 7) - 0.86) * 7;
      this.vultures.place(i, c.x + Math.cos(a) * c.r, c.y + Math.sin(t * 0.13 + c.p) * 7, c.z + Math.sin(a) * c.r, Math.atan2(-Math.sin(a) * c.w, Math.cos(a) * c.w), c.s, 0.02, -Math.sign(c.w) * 0.32);
      this.vultures.pose(i, 0.13 + Math.sin(t * 8.5 + c.p) * 0.22 * effort, 0.05, 0, 0);
    });

    for (const f of this.flocks) {
      const s = ((t * f.speed + f.offset) % f.span) - f.span / 2;
      const sway = Math.sin(t * 0.21 + f.offset) * 26;
      const fx = Math.sin(f.dir), fz = Math.cos(f.dir);
      const cx = f.x + fx * s - fz * sway, cz = f.z + fz * s + fx * sway;
      const head = f.dir - Math.cos(t * 0.21 + f.offset) * 0.38;
      const hx = Math.sin(head), hz = Math.cos(head);
      const base = Math.max(4, terrainHeight(clamp(cx, -760, 700), clamp(cz, -60, 1000))) + f.height;
      const show = awake * smoothstep(f.span / 2, f.span / 2 - 60, Math.abs(s));
      for (let i = 0; i < f.n; i++) {
        const id = f.first + i;
        if (show < 0.03) {
          f.herd.hide(id);
          continue;
        }
        const o = i * 4, p = f.slots[o + 3];
        const side = f.slots[o] + Math.sin(t * 0.9 + p) * 0.6, back = f.slots[o + 2] + Math.sin(t * 0.7 + p * 2) * 0.8;
        const beat = Math.sin(t * f.beat + p);
        f.herd.place(id, cx - hz * side + hx * back, base + f.slots[o + 1] + Math.sin(t * 1.3 + p) * 0.5 - beat * 0.05, cz + hx * side + hz * back, head + Math.sin(t * 0.9 + p) * 0.08, f.scale * show, 0.03, Math.sin(t * 0.5 + p) * 0.12);
        f.herd.pose(id, 0.05 + beat * 0.34, Math.sin(t * f.beat + p - 0.9) * 0.16, 0, 0);
      }
    }

    this.updateBurst(ctx.dt, t);
    this.updateColonies(ctx);
    // Silhouettes against the sky carry much further than dogs on a pavement.
    for (const h of this.herds) h.commit(330);
  }

  private updateBurst(dt: number, t: number) {
    const u = this.burst;
    if (u.t < 0) return;
    u.t += dt;
    const done = u.t > 7;
    for (let i = 0; i < BURST; i++) {
      const id = u.first + i;
      if (done) {
        u.herd.hide(id);
        continue;
      }
      const o = i * 4, a = u.v[o] + Math.sin(u.t * 1.6 + u.v[o + 3]) * 0.35;
      const go = u.t * u.v[o + 1];
      const beat = Math.sin(t * 30 + u.v[o + 3]);
      u.herd.place(id, u.x + Math.sin(a) * go, u.y + u.v[o + 2] * u.t * (1 - u.t * 0.045) + beat * 0.03, u.z + Math.cos(a) * go, a, 1.7 * smoothstep(0, 0.25, u.t) * smoothstep(7, 5.8, u.t), 0.3 * smoothstep(2.4, 0.4, u.t));
      u.herd.pose(id, 0.05 + beat * 0.42, Math.sin(t * 30 + u.v[o + 3] - 0.9) * 0.2, 0, 0);
    }
    if (done) u.t = -1;
  }

  private updateColonies(ctx: FrameCtx) {
    const p = ctx.player, fast = ctx.playerVel.lengthSq() > 9;
    for (const c of this.colonies) {
      c.birds.forEach((b, i) => {
        if (Number.isNaN(b.t)) {
          c.fly.hide(i);
          const near = Math.abs(b.x - p.x) + Math.abs(b.z - p.z);
          if (near < (fast ? 17 : 5) && ctx.time > 1) this.scare(this.wary.copy(p), 13, false);
          // Slow glances and pecks.
          const glance = Math.sin(ctx.time * 0.35 + b.seed) * 0.5;
          const peck = Math.max(0, Math.sin(ctx.time * 0.8 + b.seed * 3) - 0.82) * 3.4;
          b.heading = wrapAngle(damp(b.heading, b.heading + glance * 0.12, 1, ctx.dt));
          c.sit.place(i, b.x, b.y, b.z, b.heading, b.scale);
          c.sit.pose(i, 0, 0, 0, peck);
          return;
        }
        b.t += ctx.dt;
        if (b.t < 0) return;
        c.sit.hide(i);
        const k = b.t / b.dur;
        if (k >= 1) {
          b.t = NaN;
          return;
        }
        // One wide loop that starts and ends at the perch.
        const R = 26 + (b.seed % 12);
        const cx = b.x + Math.sin(b.out + b.turn * 1.45) * R, cz = b.z + Math.cos(b.out + b.turn * 1.45) * R;
        const a0 = b.out + b.turn * 1.45 + Math.PI;
        const a = a0 + b.turn * k * TAU;
        const x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R;
        const lift = Math.sin(Math.PI * Math.pow(k, 0.8));
        const y = b.y + 0.4 * smoothstep(0, 0.05, k) + lift * (9 + (b.seed % 5));
        const head = Math.atan2(Math.cos(a) * b.turn, -Math.sin(a) * b.turn);
        const work = 0.35 + 0.65 * smoothstep(0.55, 0.05, k) + 0.5 * smoothstep(0.86, 1, k);
        const beat = Math.sin(ctx.time * 9.5 + b.seed);
        c.fly.place(i, x, y, z, head, b.scale, 0.35 * smoothstep(0.3, 0.02, k) - 0.12 * smoothstep(0.6, 0.9, k) + 0.3 * smoothstep(0.95, 1, k), -b.turn * 0.25);
        c.fly.pose(i, 0.06 + beat * 0.3 * work, Math.sin(ctx.time * 9.5 + b.seed - 0.9) * 0.14 * work, 0, 0);
      });
    }
  }
}
