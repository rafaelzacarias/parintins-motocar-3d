/** Street life on the ground: caramel dogs, chickens that run for it, and a sloth on a palm trunk. */
import * as THREE from 'three';
import { TAU, clamp, damp, dampAngle, headingOf, smoothstep } from '../../core/math';
import type { FrameCtx, Quality } from '../../core/contracts';
import { Rng } from '../../core/rng';
import { CURB_H, SIDEWALK_W, alongPoly, type Layout, type P2, type RoadEdge } from '../layout';
import { terrainHeight } from '../terrain';
import { CritterBuilder, Herd } from './critterKit';
import type { V3 } from './plantBuilder';

const CARAMEL = 0xc98d52, CREAM = 0xf0d2a4, NOSE = 0x1c1412, EYE = 0x120c0a;

function dogHead(b: CritterBuilder, y: number, z: number, neck: [number, number, number]) {
  const head = { head: neck };
  b.ball([0, y, z], [0.072, 0.074, 0.088], CARAMEL, head, { seg: 12 });
  b.limb([[0, y - 0.012, z + 0.05], [0, y - 0.03, z + 0.13], [0, y - 0.034, z + 0.172]], [0.05, 0.036, 0.026], [CARAMEL, 0x9a6a40, 0x4a3426], head, 9);
  b.ball([0, y - 0.02, z + 0.178], [0.017, 0.014, 0.014], NOSE, head, { seg: 6 });
  b.both((s) => {
    b.ball([s * 0.036, y + 0.022, z + 0.069], [0.0125, 0.0125, 0.01], EYE, head, { seg: 6 });
    // Half-folded ears, the trademark of the breedless breed.
    b.sheet([[[s * 0.03, y + 0.062, z - 0.01], [s * 0.068, y + 0.05, z - 0.02]], [[s * 0.052, y + 0.108, z - 0.004], [s * 0.084, y + 0.086, z - 0.014]], [[s * 0.078, y + 0.1, z + 0.03], [s * 0.094, y + 0.076, z + 0.022]]], (r) => (r ? 0x99683a : CARAMEL), head);
  });
}

function walkingDog(): THREE.BufferGeometry {
  const b = new CritterBuilder();
  b.ball([0, 0.43, 0.15], [0.088, 0.108, 0.135], CARAMEL, {}, { seg: 12, belly: CREAM });
  b.ball([0, 0.445, -0.03], [0.074, 0.082, 0.17], CARAMEL, {}, { seg: 12, belly: CREAM });
  b.ball([0, 0.445, -0.19], [0.08, 0.092, 0.108], CARAMEL, {}, { seg: 12 });
  b.limb([[0, 0.42, 0.14], [0, 0.5, 0.235], [0, 0.57, 0.3], [0, 0.61, 0.325]], [0.082, 0.071, 0.056, 0.05], CARAMEL, { head: [0.6, 0.47, 0.22] }, 10);
  dogHead(b, 0.645, 0.345, [1, 0.47, 0.22]);
  b.both((s) => {
    b.limb([[s * 0.05, 0.44, 0.16], [s * 0.06, 0.21, 0.175], [s * 0.06, 0.035, 0.16], [s * 0.06, 0.018, 0.2]], [0.046, 0.024, 0.018, 0.021], [CARAMEL, CARAMEL, CREAM, CREAM], { leg: [s, 0.4, 0.17] }, 6);
    b.limb([[s * 0.056, 0.42, -0.2], [s * 0.062, 0.26, -0.17], [s * 0.062, 0.14, -0.245], [s * 0.062, 0.03, -0.225], [s * 0.062, 0.018, -0.185]], [0.058, 0.04, 0.02, 0.018, 0.021], [CARAMEL, CARAMEL, CARAMEL, CREAM, CREAM], { leg: [-s, 0.42, -0.2] }, 6);
  });
  b.limb([[0, 0.5, -0.28], [0, 0.6, -0.37], [0, 0.7, -0.37], [0, 0.74, -0.31]], [0.024, 0.02, 0.016, 0.007], [CARAMEL, CARAMEL, CARAMEL, CREAM], {}, 6);
  return b.build();
}

function sittingDog(): THREE.BufferGeometry {
  const b = new CritterBuilder();
  b.ball([0, 0.35, 0.045], [0.09, 0.16, 0.105], CARAMEL, {}, { seg: 12, pitch: 0.25 });
  b.ball([0, 0.36, 0.098], [0.056, 0.115, 0.062], CREAM, {}, { seg: 10, pitch: 0.2 });
  b.ball([0, 0.19, -0.07], [0.102, 0.145, 0.125], CARAMEL, {}, { seg: 12, pitch: 0.5 });
  b.limb([[0, 0.38, 0.05], [0, 0.47, 0.09], [0, 0.55, 0.125], [0, 0.595, 0.14]], [0.088, 0.074, 0.056, 0.05], CARAMEL, { head: [0.6, 0.46, 0.09] }, 10);
  dogHead(b, 0.635, 0.155, [1, 0.46, 0.09]);
  b.both((s) => {
    b.limb([[s * 0.046, 0.4, 0.075], [s * 0.056, 0.19, 0.125], [s * 0.058, 0.03, 0.12], [s * 0.058, 0.016, 0.165]], [0.044, 0.026, 0.019, 0.022], [CARAMEL, CARAMEL, CREAM, CREAM], {}, 6);
    b.ball([s * 0.08, 0.12, -0.045], [0.048, 0.1, 0.112], CARAMEL, {}, { seg: 10 });
    b.limb([[s * 0.09, 0.05, -0.08], [s * 0.095, 0.022, 0.06]], [0.028, 0.022], CREAM, {}, 6);
  });
  b.limb([[0, 0.09, -0.19], [0.05, 0.035, -0.29], [0.13, 0.025, -0.33], [0.19, 0.03, -0.3]], [0.026, 0.02, 0.016, 0.007], [CARAMEL, CARAMEL, CARAMEL, CREAM], {}, 6);
  return b.build();
}

/** White-based hen; the instance colour turns it brown, black or speckled red. */
function hen(): THREE.BufferGeometry {
  const W = 0xffffff;
  const b = new CritterBuilder(0.17);
  b.ball([0, 0.205, 0], [0.078, 0.082, 0.118], W, {}, { seg: 9, pitch: 0.2 });
  b.sheet([0, 0.5, 1].map((t) => [-1, -0.4, 0.4, 1].map((k) => [k * 0.05 * (1 + t * 0.7), 0.235 + t * 0.155 - Math.abs(k) * 0.03 * t, -0.085 - t * (0.085 - Math.abs(k) * 0.02)] as V3)), (r) => (r === 2 ? 0x7a7672 : 0xdedad4));
  const head: { head: [number, number, number] } = { head: [1, 0.24, 0.07] };
  b.limb([[0, 0.235, 0.07], [0, 0.31, 0.108], [0, 0.345, 0.118]], [0.05, 0.029, 0.026], W, head, 7);
  b.ball([0, 0.36, 0.125], [0.026, 0.028, 0.032], W, head, { seg: 7 });
  b.limb([[0, 0.357, 0.15], [0, 0.348, 0.18]], [0.011, 0.002], 0xe8a530, head, 5);
  b.sheet([[[0, 0.38, 0.1], [0, 0.383, 0.125], [0, 0.378, 0.147]], [[0, 0.402, 0.094], [0, 0.413, 0.122], [0, 0.398, 0.146]]], () => 0xd21f1c, head);
  b.ball([0, 0.328, 0.146], [0.007, 0.016, 0.009], 0xd21f1c, head, { seg: 5 });
  b.both((s) => {
    b.ball([s * 0.0225, 0.366, 0.135], [0.005, 0.005, 0.005], EYE, head, { seg: 5 });
    b.sheet([[[s * 0.05, 0.248, 0.062], [s * 0.1, 0.236, 0.045], [s * 0.17, 0.226, 0.0]], [[s * 0.052, 0.22, -0.085], [s * 0.1, 0.206, -0.098], [s * 0.155, 0.2, -0.085]]], (_r, c) => (c === 2 ? 0xc9c4bd : W), { wing: true });
    b.limb([[s * 0.034, 0.145, 0.0], [s * 0.036, 0.075, 0.005], [s * 0.036, 0.008, -0.004], [s * 0.036, 0.007, 0.038]], [0.022, 0.0085, 0.007, 0.005], [W, 0xe8a530, 0xe8a530, 0xe8a530], { leg: [s, 0.145, 0] }, 5);
  });
  return b.build();
}

function slothOn(radius: number): THREE.BufferGeometry {
  const FUR = 0x8a7a62, PALE = 0xc9b693, DARK = 0x3a2d22;
  const b = new CritterBuilder();
  const z = radius + 0.1;
  b.ball([0, 0, z], [0.17, 0.27, 0.135], FUR, {}, { seg: 10 });
  b.ball([0, -0.14, z + 0.01], [0.16, 0.16, 0.13], 0x7c6d56, {}, { seg: 9 });
  b.ball([0, 0.04, z + 0.1], [0.09, 0.17, 0.05], 0x9b8a6e, {}, { seg: 8 });
  // The head looks back over the shoulder at the street.
  const head: { head: [number, number, number] } = { head: [1, 0.25, z] };
  b.ball([0.02, 0.33, z + 0.02], [0.098, 0.092, 0.096], FUR, head, { seg: 9 });
  b.ball([0.03, 0.325, z + 0.078], [0.074, 0.064, 0.05], PALE, head, { seg: 9 });
  b.ball([0.034, 0.306, z + 0.122], [0.026, 0.019, 0.018], DARK, head, { seg: 7 });
  b.both((s) => {
    b.ball([0.03 + s * 0.036, 0.334, z + 0.112], [0.024, 0.0125, 0.016], 0x5a4633, head, { seg: 6 });
    b.ball([0.03 + s * 0.031, 0.336, z + 0.123], [0.0095, 0.0095, 0.008], EYE, head, { seg: 6 });
    // Long arms and legs wrap around the trunk and end in hooked claws.
    const wrap = (y0: number, y1: number, r: number) => {
      const pts: V3[] = [[s * 0.13, y0, z]];
      for (let i = 1; i <= 4; i++) {
        const a = Math.PI / 2 - s * (0.45 + i * 0.42);
        pts.push([Math.cos(a) * (radius + 0.055), y0 + ((y1 - y0) * i) / 4, Math.sin(a) * (radius + 0.055)]);
      }
      b.limb(pts, [r, r * 0.92, r * 0.8, r * 0.7, r * 0.62], FUR, {}, 7);
      const e = pts[4];
      for (const k of [-1, 0, 1]) b.limb([[e[0], e[1] + k * 0.018, e[2]], [e[0] * 0.8, e[1] + k * 0.018 - 0.02, e[2] - 0.06]], [0.01, 0.003], 0xe9dcc0, {}, 4);
    };
    wrap(0.16, s > 0 ? 0.46 : 0.3, 0.058);
    wrap(-0.2, s > 0 ? -0.12 : -0.26, 0.062);
  });
  return b.build();
}

interface Dog {
  e: RoadEdge;
  side: number;
  off: number;
  s: number;
  a: number;
  b: number;
  dir: number;
  wait: number;
  heading: number;
  gait: number;
  speed: number;
  scale: number;
  x: number;
  y: number;
  z: number;
}

interface Hen {
  hx: number;
  hz: number;
  x: number;
  z: number;
  y: number;
  tx: number;
  tz: number;
  heading: number;
  speed: number;
  panic: number;
  rest: number;
  gait: number;
  scale: number;
}

const VIEW = 110;

const spot = { x: 0, z: 0, dx: 0, dz: 0 };

/** alongPoly without the garbage. */
function follow(p: P2[], s: number) {
  for (let i = 1; i < p.length; i++) {
    const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1];
    const l = Math.hypot(dx, dz) || 1;
    if (s <= l || i === p.length - 1) {
      const t = clamp(s / l);
      spot.x = p[i - 1][0] + dx * t;
      spot.z = p[i - 1][1] + dz * t;
      spot.dx = dx / l;
      spot.dz = dz / l;
      return spot;
    }
    s -= l;
  }
  return spot;
}

export class Animals {
  readonly group = new THREE.Group();
  private walkers: Herd;
  private sitters: Herd;
  private hens: Herd;
  private sloth: Herd | null = null;
  private dogs: Dog[] = [];
  private seats: { x: number; y: number; z: number; h: number; s: number; p: number }[] = [];
  private flock: Hen[] = [];
  private slothAt = { x: 0, y: 0, z: 0, h: 0 };

  constructor(private layout: Layout, quality: Quality) {
    const rng = new Rng(4242);
    const k = quality === 'low' ? 0.6 : 1;
    const streets = layout.edges.filter((e) => e.city && !e.median && e.length > 50);
    const clear = (x: number, z: number) => layout.places.every((p) => Math.hypot(p.stop.x - x, p.stop.z - z) > 9);

    const walkers = Math.round(12 * k);
    for (let guard = 0; guard < 400 && this.dogs.length < walkers; guard++) {
      const e = rng.pick(streets), side = rng.sign();
      const off = e.width / 2 + SIDEWALK_W - 0.75;
      const a = rng.range(13, e.length * 0.4), b = rng.range(e.length * 0.6, e.length - 13);
      const p = alongPoly(e.pts, (a + b) / 2);
      const x = p.x - p.dz * side * off, z = p.z + p.dx * side * off;
      const g = layout.groundAt(x, z);
      if (g.zone !== 'sidewalk') continue;
      this.dogs.push({ e, side, off, s: (a + b) / 2, a, b, dir: rng.sign(), wait: 0, heading: 0, gait: 0, speed: 0, scale: rng.range(0.98, 1.22), x, y: g.y, z });
    }
    const seats = Math.round(22 * k);
    for (let guard = 0; guard < 600 && this.seats.length < seats; guard++) {
      const e = rng.pick(streets), side = rng.sign();
      const off = e.width / 2 + rng.range(0.9, SIDEWALK_W - 0.5);
      const p = alongPoly(e.pts, rng.range(14, e.length - 14));
      const x = p.x - p.dz * side * off, z = p.z + p.dx * side * off;
      const g = layout.groundAt(x, z);
      if (g.zone !== 'sidewalk' || !clear(x, z) || layout.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.2) || layout.poles.some((q) => Math.hypot(q.x - x, q.z - z) < 1)) continue;
      this.seats.push({ x, y: g.y, z, h: headingOf(p.dz * side, -p.dx * side) + rng.range(-0.9, 0.9), s: rng.range(0.98, 1.22), p: rng.range(0, TAU) });
    }

    const brood = (hx: number, hz: number) => {
      for (let q = 0, n = rng.int(3, 5); q < n; q++) {
        const x = hx + rng.range(-2.4, 2.4), z = hz + rng.range(-2.4, 2.4);
        this.flock.push({ hx, hz, x, z, y: 0, tx: x, tz: z, heading: rng.range(0, TAU), speed: 0, panic: 0, rest: rng.range(0, 4), gait: 0, scale: rng.range(1.05, 1.4) });
      }
    };
    const clay = layout.edges.filter((e) => e.city && e.surface === 'dirt');
    const groups = Math.round(9 * k);
    for (let i = 0; i < groups; i++) {
      const e = clay[(i * 5) % clay.length];
      const p = alongPoly(e.pts, rng.range(18, e.length - 18));
      const side = rng.sign();
      brood(p.x - p.dz * side * (e.width / 2 - 1.2), p.z + p.dx * side * (e.width / 2 - 1.2));
    }
    // Every yard out in the country keeps its own, halfway between the door and the road.
    for (const p of layout.places) if (p.kind === 'village') brood(p.x + Math.sin(p.heading) * 5, p.z + Math.cos(p.heading) * 5);

    this.walkers = new Herd(walkingDog(), this.dogs.length, 'dogs walking');
    this.sitters = new Herd(sittingDog(), this.seats.length, 'dogs sitting');
    this.hens = new Herd(hen(), this.flock.length, 'chickens');
    const plumage = [0xf4efe4, 0xa8541f, 0x7c3d18, 0x2e2622, 0xc98b4e, 0xf4efe4];
    const c = new THREE.Color();
    this.flock.forEach((_, i) => this.hens.mesh.setColorAt(i, c.set(plumage[i % plumage.length])));
    // Every caramel dog has its own shade of caramel.
    for (const h of [this.walkers, this.sitters]) for (let i = 0; i < h.count; i++) h.mesh.setColorAt(i, c.setHSL(0.085 + rng.range(-0.012, 0.02), rng.range(0.05, 0.5), rng.range(0.8, 0.97)));
    for (const h of [this.walkers, this.sitters, this.hens]) this.group.add(h.mesh);
    this.placeSloth(layout);
  }

  private placeSloth(layout: Layout) {
    const plaza = layout.place('praca_cristo');
    let best = Infinity;
    for (const t of layout.trees) {
      if (t.kind !== 'palm') continue;
      const e = layout.nearestEdge(t.x, t.z);
      const d = Math.hypot(t.x - plaza.x, t.z - plaza.z);
      if (d >= best || e.d < 2) continue;
      best = d;
      // Clings to the street side of the trunk, where a driver can spot it.
      const h = headingOf(e.x - t.x, e.z - t.z);
      this.slothAt = { x: t.x, y: layout.groundAt(t.x, t.z).y + 2.15, z: t.z, h };
    }
    if (best === Infinity) return;
    this.sloth = new Herd(slothOn(0.15), 1, 'sloth');
    this.group.add(this.sloth.mesh);
  }

  update(ctx: FrameCtx) {
    const cam = ctx.camera.position;
    const seen = (x: number, z: number) => Math.abs(x - cam.x) < VIEW && Math.abs(z - cam.z) < VIEW;
    const t = ctx.time, dt = Math.min(ctx.dt, 0.1);

    this.dogs.forEach((d, i) => {
      const p = follow(d.e.pts, d.s);
      if (!seen(p.x, p.z)) return this.walkers.hide(i);
      if (d.wait > 0) d.wait -= dt;
      else if ((d.dir > 0 && d.s >= d.b) || (d.dir < 0 && d.s <= d.a)) {
        d.dir *= -1;
        d.wait = 2 + ((i * 7) % 5);
      } else if (Math.sin(t * 0.17 + i * 4.1) > 0.985) d.wait = 3;
      const go = d.wait > 0 ? 0 : 1.05;
      d.speed = damp(d.speed, go, 4, dt);
      d.s += d.dir * d.speed * dt;
      d.heading = dampAngle(d.heading, headingOf(p.dx * d.dir, p.dz * d.dir), 5, dt);
      d.gait += d.speed * dt * 8.4;
      d.x = p.x - p.dz * d.side * d.off;
      d.z = p.z + p.dx * d.side * d.off;
      d.y = terrainHeight(d.x, d.z) + CURB_H;
      const stride = clamp(d.speed);
      this.walkers.place(i, d.x, d.y + Math.abs(Math.sin(d.gait)) * 0.012 * stride, d.z, d.heading, d.scale);
      this.walkers.pose(i, 0, 0, Math.sin(d.gait) * 0.48 * stride, Math.sin(t * 0.7 + i) * 0.14 + (1 - stride) * Math.max(0, Math.sin(t * 0.5 + i * 2)) * 0.5);
    });

    this.seats.forEach((d, i) => {
      if (!seen(d.x, d.z)) return this.sitters.hide(i);
      const near = Math.hypot(ctx.player.x - d.x, ctx.player.z - d.z);
      // Looks up at whoever drives past, otherwise scans the street.
      const look = near < 9 ? -0.22 : Math.sin(t * 0.45 + d.p) * 0.16;
      this.sitters.place(i, d.x, d.y, d.z, d.h + Math.sin(t * 0.21 + d.p) * 0.12, d.s);
      this.sitters.pose(i, 0, 0, 0, look + Math.sin(t * 5.5 + d.p) * 0.012);
    });

    this.flock.forEach((h, i) => {
      if (!seen(h.x, h.z)) return this.hens.hide(i);
      this.stepHen(h, i, ctx, dt);
    });

    if (this.sloth) {
      const s = this.slothAt;
      const visible = seen(s.x, s.z);
      if (visible) this.sloth.place(0, s.x, s.y + Math.sin(t * 0.06) * 0.22, s.z, s.h, 1.05);
      else this.sloth.hide(0);
      this.sloth.pose(0, 0, 0, 0, Math.sin(t * 0.19) * 0.22);
      this.sloth.commit();
    }
    this.walkers.commit();
    this.sitters.commit();
    this.hens.commit();
  }

  private stepHen(h: Hen, i: number, ctx: FrameCtx, dt: number) {
    const px = ctx.player.x, pz = ctx.player.z;
    const dx = h.x - px, dz = h.z - pz;
    const d = Math.hypot(dx, dz);
    const v = Math.hypot(ctx.playerVel.x, ctx.playerVel.z);
    if (d < 3 + v * 0.75 && d < 13) {
      // Sprint sideways out of the path of the wheels, never straight ahead of them.
      const cross = ctx.playerVel.x * dz - ctx.playerVel.z * dx;
      const side = v > 1 ? headingOf(ctx.playerVel.z * -Math.sign(cross || 1), ctx.playerVel.x * Math.sign(cross || 1)) : headingOf(dx, dz);
      const away = headingOf(dx, dz);
      const go = v > 1 ? side + Math.sin(away - side) * 0.5 : away;
      if (h.panic <= 0) h.gait += Math.random();
      h.panic = 1.1 + Math.random() * 0.5;
      h.tx = h.x + Math.sin(go) * 6;
      h.tz = h.z + Math.cos(go) * 6;
    }
    h.panic -= dt;
    const run = h.panic > 0;
    const gx = h.tx - h.x, gz = h.tz - h.z;
    const left = Math.hypot(gx, gz);
    let want = 0;
    if (run) want = 5.2;
    else if (h.rest > 0) h.rest -= dt;
    else if (left > 0.25) want = 0.55;
    else {
      h.rest = 1.5 + Math.random() * 5;
      // Why did the chicken cross the road? Every so often it does.
      const r = Math.random() < 0.2 ? 6.5 : 2.4, a = Math.random() * TAU;
      h.tx = h.hx + Math.cos(a) * r * Math.sqrt(Math.random());
      h.tz = h.hz + Math.sin(a) * r * Math.sqrt(Math.random());
    }
    h.speed = damp(h.speed, want, run ? 12 : 5, dt);
    if (h.speed > 0.05 && left > 0.05) h.heading = dampAngle(h.heading, headingOf(gx, gz), run ? 14 : 5, dt);
    h.x += Math.sin(h.heading) * h.speed * dt;
    h.z += Math.cos(h.heading) * h.speed * dt;
    h.gait += h.speed * dt * (run ? 7 : 19);
    h.y = terrainHeight(h.x, h.z) + (this.layout.blockAt(h.x, h.z) ? CURB_H : 0);
    const hop = run ? Math.abs(Math.sin(h.gait * 0.9)) * 0.16 : 0;
    const stride = smoothstep(0.05, 0.5, h.speed);
    const peck = want === 0 && !run ? Math.max(0, Math.sin(ctx.time * 5.2 + i * 1.7)) * smoothstep(-0.1, 0.5, Math.sin(ctx.time * 0.8 + i)) * 1.5 : Math.sin(h.gait * 2) * 0.12;
    this.hens.place(i, h.x, h.y + hop, h.z, h.heading, h.scale, run ? 0.12 : -peck * 0.1);
    this.hens.pose(i, run ? 0.1 + Math.sin(ctx.time * 34 + i) * 0.11 : -0.045, run ? 0.03 : -0.03, Math.sin(h.gait) * 0.62 * stride, peck);
  }
}
