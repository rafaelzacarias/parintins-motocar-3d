/**
 * Animation clips. Each one is a function of its phase (0..1, looping) that poses the skeleton; `bakeClips` samples
 * them into a half-float texture (x = time, y = clip * ROWS + joint) that the vertex shader reads.
 */
import * as THREE from 'three';
import type { Percussion } from '../../core/contracts';
import { clamp, lerp, smoothstep as ss } from '../../core/math';
import { J, Pose, RECEIVE, RIG, ROWS, type Side, type V3 } from './rig';

export const FRAMES = 96;
const TAU = Math.PI * 2;
const D = Math.PI / 180;

/** Personal loops run in seconds (or metres for a gait), choreography in musical beats. */
type ClipDef = ({ dur: number; stride?: number; beats?: never } | { beats: number; dur?: never; stride?: never }) & {
  /** The origin is the seat, not the ground. */
  seated?: boolean;
  pose(p: Pose, t: number): void;
};

const S = (t: number, k = 1, ph = 0) => Math.sin(TAU * (k * t + ph));
const C = (t: number, k = 1, ph = 0) => Math.cos(TAU * (k * t + ph));
/** Rectified pulse: 0 most of the time, a soft bump around `at`. */
const bump = (t: number, at: number, w: number) => {
  const d = Math.abs(((t - at + 1.5) % 1) - 0.5);
  return ss(w, 0, d);
};

/** Periodic monotone cubic through [time, value] keys: flat keys stay flat, which keeps planted feet planted. */
function kf(t: number, k: readonly (readonly [number, number])[]): number {
  const n = k.length;
  t -= Math.floor(t);
  let i = n - 1;
  for (let j = 0; j < n; j++) if (t >= k[j][0]) i = j;
  if (t < k[0][0]) i = n - 1;
  const at = (j: number) => k[((j % n) + n) % n][0] + Math.floor(j / n);
  const v = (j: number) => k[((j % n) + n) % n][1];
  if (t < k[0][0]) t += 1;
  const slope = (j: number) => {
    const a = (v(j) - v(j - 1)) / (at(j) - at(j - 1));
    const b = (v(j + 1) - v(j)) / (at(j + 1) - at(j));
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = at(i + 1) - at(i);
  const x = (t - at(i)) / h;
  const x2 = x * x, x3 = x2 * x;
  return v(i) * (2 * x3 - 3 * x2 + 1) + slope(i) * h * (x3 - 2 * x2 + x) + v(i + 1) * (3 * x2 - 2 * x3) + slope(i + 1) * h * (x3 - x2);
}

// ---------------------------------------------------------------- locomotion

interface Gait {
  stride: number;
  /** Fraction of the cycle a foot spends on the ground. */
  duty: number;
  front: number;
  width: number;
  lift: number;
  heel: number;
  toe: number;
  kick: number;
  drop: number;
  bob: number;
  low: number;
  sway: number;
  tilt: number;
  turn: number;
  lean: number;
  out: number;
}

/** Ankle path of one foot; u = 0 at heel strike. */
function stride(p: Pose, s: Side, g: Gait, u: number) {
  u -= Math.floor(u);
  const zs = g.stride * g.duty * 0.5 + g.front;
  const toe = (k: number, deg: number): [number, number] => {
    const c = Math.cos(deg * D), n = Math.sin(deg * D);
    return [zs - g.stride * k + 0.115 + 0.07 * n - 0.115 * c, 0.02 + 0.07 * c + 0.115 * n];
  };
  const heel = (deg: number): [number, number] => {
    const c = Math.cos(deg * D), n = Math.sin(deg * D);
    return [0.05 * c - 0.09 * n - 0.05, 0.09 * c + 0.05 * n - 0.09];
  };
  let z: number, y: number, pitch: number;
  if (u < g.duty) {
    const roll = g.toe * ss(g.duty * 0.55, g.duty, u);
    const strike = g.heel * (1 - ss(0, g.duty * 0.2, u));
    [z, y] = toe(u, roll);
    const h = heel(strike);
    z += h[0];
    y += h[1];
    pitch = roll - strike;
  } else {
    const k = (u - g.duty) / (1 - g.duty);
    const [z0, y0] = toe(g.duty, g.toe);
    const h = heel(g.heel);
    const v = -g.stride * (1 - g.duty);
    const k2 = k * k, k3 = k2 * k;
    z = z0 * (2 * k3 - 3 * k2 + 1) + v * 0.55 * (k3 - 2 * k2 + k) + (zs + h[0]) * (3 * k2 - 2 * k3) + v * 0.25 * (k3 - k2);
    y = lerp(y0, 0.09 + h[1], ss(0, 1, k)) + g.lift * Math.sin(Math.PI * Math.pow(k, 0.8));
    pitch = k < 0.3 ? lerp(g.toe, g.kick, ss(0, 0.3, k)) : lerp(g.kick, -g.heel, ss(0.3, 1, k));
  }
  p.foot(s, s * g.width, y, z, pitch, g.out);
}

function gait(p: Pose, t: number, g: Gait) {
  p.hips(
    g.sway * S(t, 1, 0.03), -g.drop - g.bob * C(t, 2, -2 * g.low), 0,
    g.lean * 0.35, -g.turn * C(t), g.tilt * S(t, 1, 0.05),
  );
  p.spine(g.lean * 0.65 + 0.8 * C(t, 2), g.turn * 1.7 * C(t), -g.tilt * 1.15 * S(t, 1, 0.05));
  p.head(-g.lean * 0.7 - 1.2 * C(t, 2, -0.1), -g.turn * 0.65 * C(t), g.tilt * 0.2 * S(t));
  stride(p, 1, g, t);
  stride(p, -1, g, t + 0.5);
}

const WALK_M: Gait = { stride: 1.18, duty: 0.61, front: -0.01, width: 0.085, lift: 0.05, heel: 20, toe: 48, kick: 42, drop: 0.03, bob: 0.019, low: 0.04, sway: 0.014, tilt: 2.6, turn: 6, lean: 3, out: 9 };
const WALK_F: Gait = { ...WALK_M, stride: 1.1, width: 0.052, sway: 0.021, tilt: 6, turn: 8, lean: 1, out: 4, toe: 50 };
const WALK_KID: Gait = { ...WALK_M, stride: 1.24, width: 0.075, lift: 0.085, bob: 0.03, tilt: 4, turn: 9, lean: 4 };
const WALK_OLD: Gait = { ...WALK_M, stride: 0.8, duty: 0.67, width: 0.095, lift: 0.025, heel: 9, toe: 28, kick: 24, drop: 0.045, bob: 0.009, sway: 0.024, tilt: 3, turn: 4, lean: 17, out: 14 };
const RUN: Gait = { stride: 2.25, duty: 0.34, front: 0.02, width: 0.06, lift: 0.17, heel: 6, toe: 58, kick: 88, drop: 0.05, bob: 0.034, low: 0.15, sway: 0.008, tilt: 4, turn: 10, lean: 13, out: 4 };

function swing(p: Pose, t: number, amp: number, bias: number, abd: number, flex: number, bend: number, twist: number, pron: number, curl: number) {
  for (const s of [1, -1] as Side[]) {
    const w = -s * C(t, 1, -0.02);
    p.arm(s, abd + 2 * w, bias + amp * w, flex + bend * (0.5 + 0.5 * -s * C(t, 1, -0.07)), twist, pron, curl);
  }
}

// ---------------------------------------------------------------- standing

const stand = (p: Pose, w = 0.105, z = 0.02, out = 11) => {
  p.foot(1, w, RIG.ankleY, z, 0, out);
  p.foot(-1, -w, RIG.ankleY, -z, 0, out + 3);
};
const breathe = (t: number) => S(t, 2);
/** Weight rocking from one leg to the other. */
const settle = (p: Pose, t: number, amt = 1) => {
  const w = kf(t, [[0, -1], [0.38, -1], [0.5, 1], [0.88, 1]]);
  p.hips(0.026 * w * amt, -0.014 - 0.004 * Math.abs(w), 0, 0, 3 * w * amt, 3.4 * w * amt);
  p.spine(1 + 1.1 * breathe(t), -3 * w * amt, -3.6 * w * amt);
  return w;
};

const handsUp = (p: Pose, abd: number, flex: number, wob: number, curl: number) => {
  for (const s of [1, -1] as Side[]) p.arm(s, abd + wob * s, 8, flex - wob * 0.8 * s, -70, 0, curl);
};

// ---------------------------------------------------------------- dance

/** "Dois pra lá, dois pra cá": step-close, step-tap, then mirror. Lead foot lands on the beat. */
export function danceStep(phase: number) {
  const t = (phase + 1 / 8) % 1;
  const b = t * 8;
  const L = kf(t, [[0, -0.15], [1 / 8, 0.11], [2 / 8, 0.11], [3 / 8, 0.33], [5 / 8, 0.33], [6 / 8, 0.05], [7 / 8, 0.05]]);
  const R = kf(t, [[1 / 8, -0.33], [2 / 8, -0.05], [3 / 8, -0.05], [4 / 8, 0.15], [5 / 8, -0.11], [6 / 8, -0.11], [7 / 8, -0.33]]);
  const x = kf(t, [[0, -0.25], [1 / 8, -0.08], [2 / 8, 0.03], [3 / 8, 0.17], [4 / 8, 0.25], [5 / 8, 0.08], [6 / 8, -0.03], [7 / 8, -0.17]]);
  const up = (from: number) => Math.sin(Math.PI * clamp(b - from));
  const left = Math.max(up(0), up(2), up(5), up(7) * 0.7);
  const right = Math.max(up(1), up(3) * 0.7, up(4), up(6));
  return { t, L, R, x, left, right };
}

function dance(p: Pose, phase: number, style: 0 | 1) {
  const { t, L, R, x, left, right } = danceStep(phase);
  const lift = style ? 0.1 : 0.055;
  const ly = lift * left, ry = lift * right;
  const hit = (0.5 + 0.5 * C(t, 8)) * (0.75 + 0.25 * C(phase, 4));
  const side = S(t);
  const hip = S(t, 4);
  p.hips(x, -0.05 - 0.03 * hit, 0, style ? 6 : 0, 8 * side + 5 * hip, (style ? 3 : 7) * hip);
  p.spine(style ? 5 + 3 * hit : 1 + 2 * hit, 6 * side - 6 * hip, (style ? -4 : -8) * hip - 4 * side);
  p.head(-3 + 5 * hit, 9 * side, 5 * hip);
  p.foot(1, L, RIG.ankleY + ly, 0.03, ly * 200, 14, 0.3);
  p.foot(-1, R, RIG.ankleY + ry, 0.03, ry * 200, 14, 0.3);
  if (style) {
    // Bent arms punching up and down against each other, like the tribal rows of the arena.
    const k = S(t, 4, 0.1);
    for (const s of [1, -1] as Side[]) {
      const w = s * k;
      p.reach(s, [s * 0.33, 1.32 + 0.17 * w, 0.2], [s, -0.6, -0.2], [s * 0.1, 0.9, 0.2], [-s * 0.2, -0.1, 1], 45);
    }
  } else {
    // Both arms sweep towards the travelling side, wrists rolling.
    const w = kf(t, [[0.02, -1], [0.44, 1], [0.52, 1], [0.94, -1]]);
    for (const s of [1, -1] as Side[]) {
      const lead = 0.5 + 0.5 * s * w;
      p.reach(s, [s * 0.2 + 0.2 * w, 1.24 + 0.24 * lead + 0.04 * C(t, 8), 0.26 - 0.05 * lead], [s * 0.7, -0.8, -0.2], [s * 0.35 + 0.4 * w, 0.75, 0.25], [-0.3 * w, 0.2 * S(t, 4), 1], 14);
    }
  }
  p.face = [1 + 0.25 * hit, 0.9, 0.35, 1];
}

/** The sticks follow the same stroke as the baked hands. Zero is contact with the skin. */
export function drumLift(beat: number, side: Side, roll: boolean) {
  const phase = beat * (roll ? 2 : 1);
  return Math.pow(0.5 + 0.5 * side * Math.cos(Math.PI * phase), 0.65) * (roll ? 0.68 : 1);
}

/** Centre of the rocar frame or a wooden palminha, shared with the instrument renderer. */
export function percussionGrip(beat: number, side: Side, rocar: boolean, out: THREE.Vector3) {
  const swing = Math.sin(Math.PI * beat);
  if (rocar) {
    return out.set(0.052 * swing + side * 0.215, 1.27 + 0.09 * Math.sin(TAU * beat) + 0.055 * swing,
      0.422 + 0.046 * Math.cos(TAU * beat * 2));
  }
  const gap = 0.5 - 0.5 * Math.cos(beat * TAU * 2);
  return out.set(side * (0.024 + 0.19 * gap), 1.19 + 0.105 * swing, 0.41 - 0.06 * gap);
}

const grip = new THREE.Vector3();
function percussion(p: Pose, t: number, instrument: Percussion) {
  const sway = S(t), dip = 0.5 + 0.5 * C(t, 2);
  p.hips(0.025 * sway, -0.04 - 0.045 * dip, 0, 0, 3 * sway, -2 * sway);
  p.spine(4 + 4 * dip, -6 * sway, 3 * sway);
  p.head(-3 + 6 * dip, 9 * sway, 0);
  for (const s of [1, -1] as const) {
    const step = Math.max(0, s * sway);
    p.foot(s, s * 0.16, RIG.ankleY + 0.09 * step, 0.08 * step, 10 * step, 12);
    if (instrument === 'rocar' || instrument === 'palminha') {
      const shake = instrument === 'rocar';
      const { x, y, z } = percussionGrip(2 * t, s, shake, grip);
      p.reach(s, [x + s * (shake ? 0.03 : 0.075), y - 0.02, z - 0.068], [s, -0.6, -0.2],
        [shake ? -s * 0.35 : 0, 0.25, 1], [-s, 0, 0], shake ? 85 : 34, true);
    } else {
      const lift = drumLift(2 * t, s, instrument === 'caixa');
      p.reach(s, [s * 0.24, 1.03 + 0.3 * lift, 0.255], [s, -0.8, -0.25], [-s * 0.2, 0.1, 1], [-s, -0.5, 0], 80, true);
    }
  }
  p.face = [0.4 + 0.6 * dip, 0.95, 0.18, 1];
}

const SEAT_Y = RIG.seat - RIG.hipY;
const seatLegs = (p: Pose, drop: number, z = 0.37, w = 0.12, out = 6) => {
  p.foot(1, w, RIG.ankleY - drop, z, 0, out, 0.1);
  p.foot(-1, -w, RIG.ankleY - drop, z - 0.03, 0, out, 0.1);
};
/** Feet on the bed floor: roughly a plank bench. */
const BED = 0.345;
const rattle = (t: number) => S(t, 6) * 0.007 + S(t, 11, 0.3) * 0.005 + bump(t, 0.62, 0.06) * 0.035;

export const CLIPS = {
  idleA: { dur: 7, pose(p, t) {
    const w = settle(p, t);
    p.head(2 + 2 * S(t, 1, 0.2), 9 * S(t, 1, 0.1), -1.5 * w);
    stand(p);
    p.arm(1, 9 + breathe(t), -1, 14 + 3 * S(t), 12);
    p.arm(-1, 9 + breathe(t), 1, 17 - 3 * S(t), 12);
  } },
  idleB: { dur: 6.5, pose(p, t) {
    const w = settle(p, t, 1.2);
    p.head(-1 + 2 * S(t, 2), -8 * S(t, 1, 0.3), 2 * w);
    stand(p, 0.13, 0.03, 15);
    for (const s of [1, -1] as Side[]) p.reach(s, [s * 0.205, 0.985 + 0.004 * breathe(t), -0.015], [s, -0.05, -0.55], [-s * 0.25, -0.5, 0.85], [-s, -0.2, -0.15], 20);
  } },
  idleC: { dur: 7.5, pose(p, t) {
    const w = settle(p, t, 0.9);
    p.head(1 + 2 * S(t, 2, 0.1), 12 * S(t, 1, 0.55), -2 * w);
    stand(p, 0.12, 0.035, 12);
    const y = 0.006 * breathe(t);
    p.reach(1, [-0.075, 1.145 + y, 0.175], [0.7, -0.8, 0.1], [-1, 0.22, -0.25], [0, -0.1, -1], 18);
    p.reach(-1, [0.07, 1.105 + y, 0.155], [-0.7, -0.8, 0.1], [1, 0.3, -0.15], [0, -0.1, -1], 30);
  } },
  idlePhone: { dur: 6, pose(p, t) {
    settle(p, t, 0.8);
    p.head(24 + 2 * S(t, 2), -4 + 2 * S(t), 2);
    stand(p, 0.1, 0.03, 10);
    p.reach(-1, [-0.075, 1.12 + 0.004 * S(t, 5), 0.27], [-0.6, -1, -0.1], [0.35, 0.8, 0.25], [0.1, 0.25, -1], 38);
    p.arm(1, 9, 2, 22, 14);
    p.face = [0, 0.4 + 0.2 * S(t), 0.1, 0.72];
  } },
  idlePhoto: { dur: 5, pose(p, t) {
    settle(p, t, 0.6);
    p.spine(-3, 3 * S(t));
    p.head(-2, 2 * S(t));
    stand(p, 0.13, 0.05, 14);
    const y = 0.006 * S(t, 2);
    p.reach(-1, [-0.075, 1.4 + y, 0.33], [-0.8, -0.8, 0], [0.25, 0.9, 0.15], [0.1, 0.05, -1], 34);
    p.reach(1, [0.1, 1.37 + y, 0.31], [0.8, -0.8, 0], [-0.35, 0.85, 0.2], [0, 0.1, -1], 30);
    p.face = [0.6, 0.7, 0.3, 0.9];
  } },
  photo: { dur: 6.4, pose(p, t) {
    // Leans back to fit it all in, then lowers the phone to see how it came out.
    const k = kf(t, [[0, 0], [0.1, 1], [0.62, 1], [0.74, 0]]), w = S(t, 1, 0.1);
    const mix = (low: V3, high: V3) => low.map((v, i) => lerp(v, high[i], k)) as V3;
    p.hips(0.03 * w * k, -0.02 - 0.05 * k, -0.03 * k, -5 * k, 5 * w, 3 * w * k);
    p.spine(3 - 8 * k, -3 * w, -3 * w * k);
    p.head(24 - 22 * k, 0, 6 * w * k);
    stand(p, 0.12 + 0.04 * k, 0.03 + 0.06 * k, 14);
    p.reach(-1, mix([-0.075, 1.12, 0.27], [-0.13, 1.46, 0.33]), [-0.9, -0.6, 0], mix([0.35, 0.8, 0.25], [0.25, 0.9, 0.15]), mix([0.1, 0.25, -1], [0.1, 0.05, -1]), 36);
    p.reach(1, mix([0.09, 1.07, 0.23], [0.13, 1.43, 0.32]), [0.9, -0.6, 0], mix([-0.6, 0.5, 0.3], [-0.35, 0.85, 0.2]), mix([-0.2, 0.3, -1], [0, 0.1, -1]), 30);
    p.face = [1 - 0.5 * k, 0.6, 0.35 * k, 0.9];
  } },
  pose: { dur: 6, pose(p, t) {
    // Hip out, hand on it, the other one up for the camera.
    const w = 0.03 + 0.006 * S(t), up = 0.03 * S(t, 2);
    p.hips(w, -0.016, 0, 0, -8, 4);
    p.spine(-2, 5, -5);
    p.head(-3, 4, 7 + 2 * S(t, 2, 0.2));
    stand(p, 0.12, 0.05, 15);
    p.reach(1, [0.205, 0.985 + 0.004 * breathe(t), -0.015], [1, -0.05, -0.55], [-0.25, -0.5, 0.85], [-1, -0.2, -0.15], 20);
    p.reach(-1, [-0.36, 1.43 + up, 0.17], [-0.7, -1, -0.1], [-0.15, 0.95, 0.15], [0.1, 0, 1], 12);
    p.face = [1.1, 1, 0.5, 1];
  } },
  selfie: { dur: 5, pose(p, t) {
    const w = S(t);
    p.hips(-0.02 + 0.01 * w, -0.016, 0, 0, 6, -3);
    p.spine(-3, -5, 4 + w);
    p.head(-7, -6 + 2 * w, -8);
    stand(p, 0.11, 0.05, 13);
    p.reach(-1, [-0.13, 1.53 + 0.01 * S(t, 2), 0.4], [-0.9, -0.7, 0], [0.25, 0.9, 0.15], [0.1, 0.05, -1], 34);
    p.reach(1, [0.26, 1.4, 0.18], [0.8, -1, -0.1], [-0.1, 0.95, 0.2], [0, 0, 1], 14);
    p.face = [1.15, 1, 0.45, 1];
  } },
  idleOld: { dur: 8, pose(p, t) {
    const w = S(t);
    p.hips(-0.02 + 0.008 * w, -0.035, -0.02, 6, 2, 1.5 * w);
    p.spine(13 + 1.2 * breathe(t), -2, -1.5 * w);
    p.head(-13 + 2 * S(t, 2, 0.2), 10 * S(t, 1, 0.2));
    stand(p, 0.11, 0.03, 14);
    p.arm(1, 10, 4, 26, 15);
    p.reach(-1, [-0.25, 0.86, 0.16], [-0.7, -0.2, -0.8], [0.12, -0.08, 1], [0, -1, 0], 70, true);
    p.face = [1, 0.5, 0.1, 0.9];
  } },
  walkM: { dur: 1, stride: WALK_M.stride, pose(p, t) {
    gait(p, t, WALK_M);
    swing(p, t, 22, 1, 11, 14, 18, 10, 24, 36);
    p.face = [0, 0.5, 0.05, 1];
  } },
  walkF: { dur: 1, stride: WALK_F.stride, pose(p, t) {
    gait(p, t, WALK_F);
    swing(p, t, 20, -1, 14, 18, 14, 8, 10, 20);
    p.face = [0, 0.5, 0.05, 1];
    p.wrist(1, -14);
    p.wrist(-1, -14);
  } },
  walkKid: { dur: 1, stride: WALK_KID.stride, pose(p, t) {
    gait(p, t, WALK_KID);
    swing(p, t, 34, 4, 16, 26, 26, 10, 10, 24);
    p.face = [1, 0.8, 0.2, 1];
  } },
  walkOld: { dur: 1, stride: WALK_OLD.stride, pose(p, t) {
    gait(p, t, WALK_OLD);
    p.arm(1, 11, 4 - 12 * C(t), 30, 14);
    const u = (t + 0.56) % 1;
    const z = u < 0.46 ? 0.24 - WALK_OLD.stride * u : lerp(0.24 - WALK_OLD.stride * 0.46, 0.24, ss(0.46, 1, u));
    const y = u < 0.46 ? 0 : 0.045 * Math.sin((Math.PI * (u - 0.46)) / 0.54);
    p.reach(-1, [-0.25, 0.86 + y, z], [-0.7, -0.2, -0.8], [0.1, -0.05, 1], [0, -1, 0.02], 70, true);
    p.face = [0, 0.5, 0.1, 0.9];
  } },
  run: { dur: 1, stride: RUN.stride, pose(p, t) {
    gait(p, t, RUN);
    swing(p, t, 40, -2, 15, 82, 22, 22, 0, 62);
    p.face = [0.7, 0.4, 0.2, 1];
  } },
  sitA: { dur: 7, seated: true, pose(p, t) {
    p.hips(0, SEAT_Y, 0, -7, 0, 0.8 * S(t));
    p.spine(12 + 1.2 * breathe(t), 3 * S(t));
    p.head(-4 + 2 * S(t, 2), 14 * S(t, 1, 0.2));
    seatLegs(p, RIG.bench);
    for (const s of [1, -1] as Side[]) p.reach(s, [s * 0.135, 0.2, 0.25], [s, -0.2, -0.4], [-s * 0.2, -0.25, 1], [0, -1, -0.1], 24, true);
  } },
  sitB: { dur: 6, seated: true, pose(p, t) {
    p.hips(0, SEAT_Y, 0.01, -14, 0, 0);
    p.spine(3 + 1.2 * breathe(t), 9 * S(t));
    p.head(4 + 3 * S(t, 3), 13 * S(t, 1, 0.06), 3 * S(t, 2));
    seatLegs(p, RIG.bench, 0.4, 0.15, 12);
    const k = S(t, 2);
    p.reach(1, [0.22 + 0.05 * k, 1.12 + 0.06 * S(t, 3), 0.25], [0.8, -0.8, -0.2], [0.1, 0.35, 0.9], [-0.5, 0.75, 0.1], 18);
    p.reach(-1, [-0.14, 0.2, 0.24], [-1, -0.2, -0.4], [0.2, -0.25, 1], [0, -1, -0.1], 24, true);
    p.face = [0.1 + ss(-0.2, 0.7, S(t, 9) * S(t, 2, 0.1)), 0.6, 0.2 + 0.3 * k, 1];
  } },
  holdA: { dur: 2.4, seated: true, pose(p, t) {
    const y = rattle(t);
    p.hips(0.012 * S(t, 2), SEAT_Y + y, 0, -4, 3 * S(t), 3 * S(t, 2, 0.1));
    // Bent forward, because the canopy is low. Tall heads and hats still come through it.
    p.spine(22 + 130 * y, -4 * S(t), -4 * S(t, 2, 0.05));
    p.head(-17 - 160 * rattle(t + 0.96), 10 * S(t, 1, 0.3), 4 * S(t, 2, 0.2));
    seatLegs(p, BED, 0.35, 0.14, 8);
    for (const s of [1, -1] as Side[]) p.reach(s, [s * 0.255, 0.15, 0.09], [s, 0.1, -0.7], [s * 0.15, -0.75, 0.55], [-s * 0.4, -0.55, -0.6], 80, true);
    p.face = [1 + 0.35 * bump(t, 0.66, 0.16), 0.75, 0.3 + 0.6 * bump(t, 0.64, 0.12), 1];
  } },
  holdB: { dur: 2.8, seated: true, pose(p, t) {
    const y = rattle(t + 0.3);
    p.hips(-0.014 * S(t, 2), SEAT_Y + y, 0, -6, 4 * S(t), -3 * S(t, 2, 0.1));
    p.spine(20 + 130 * y, 7 * S(t), 5 * S(t, 2, 0.05));
    p.head(-16 - 130 * rattle(t + 0.26), -12 * S(t, 1, 0.1), -4 * S(t, 2, 0.2));
    seatLegs(p, BED, 0.36, 0.13, 8);
    p.reach(-1, [-0.255, 0.15, 0.07], [-1, 0.1, -0.7], [-0.15, -0.75, 0.55], [0.4, -0.55, -0.6], 80, true);
    p.reach(1, [0.33, 1.52 + 0.03 * S(t, 2), 0.13], [0.9, -0.7, -0.2], [0.15, 0.95, 0.1], [-0.3, 0, 1], 12 + 8 * S(t, 4));
    p.face = [1.05 + 0.3 * bump(t, 0.36, 0.2), 1, 0.5, 1];
  } },
  ridePanic: { dur: 0.7, seated: true, pose(p, t) {
    p.hips(0.01 * S(t, 2), SEAT_Y + 0.01 * S(t, 3), 0, -12, 3 * S(t), 3 * S(t, 2));
    p.spine(4, 5 * S(t, 2));
    p.head(-6, 10 * S(t, 2, 0.2), 5 * S(t, 3));
    seatLegs(p, BED, 0.38, 0.17, 14);
    handsUp(p, 122, 72, 9 * S(t, 3), 8);
    p.face = [1.1, -0.55, 1, 1.15];
  } },
  rideCheer: { beats: 2, seated: true, pose(p, t) {
    const y = Math.abs(S(t)) * 0.045;
    p.hips(0.02 * S(t), SEAT_Y + y, 0, -8, 4 * S(t), 5 * S(t));
    p.spine(2, 6 * S(t), -6 * S(t));
    p.head(-9, -5 * S(t), 5 * S(t));
    seatLegs(p, BED, 0.36, 0.14, 9);
    handsUp(p, 150, 34, 14 * S(t), 18);
    p.face = [1.3, 1, 0.7, 1];
  } },
  waveHigh: { dur: 0.95, pose(p, t) {
    p.hips(0.018, -0.014 + 0.006 * C(t, 2), 0, 0, -4, 3);
    p.spine(0, -3, -6 + 2 * S(t));
    p.head(-4, -3, 5 - 2 * S(t));
    stand(p, 0.12, 0.03, 13);
    // Clear of whatever is on the head.
    p.arm(-1, 122 + 4 * S(t), 10, 48 + 26 * S(t), -88, 0, 6);
    p.wrist(-1, 0, 16 * S(t, 1, -0.12));
    p.arm(1, 11, -3, 22, 12);
    p.face = [1.1, 1, 0.75, 1];
  } },
  waveHail: { dur: 1.1, pose(p, t) {
    const k = S(t);
    p.hips(-0.03, -0.016, 0.03, 3, 8, -2);
    p.spine(4, 10, 3 + k);
    p.head(-4, -10, -2);
    stand(p, 0.12, 0.07, 12);
    p.reach(-1, [-0.36, 1.44 + 0.07 * k, 0.33], [-0.4, -1, 0], [-0.35, 0.25 + 0.55 * S(t, 1, -0.12), 0.85], [-0.1, -0.85, 0.5], 8);
    p.arm(1, 12, -4, 24, 12);
    p.face = [1, 0.85, 0.8, 1];
  } },
  cheerA: { beats: 2, pose(p, t) {
    const y = kf(t, [[0, -0.105], [0.2, -0.012], [0.5, 0.19], [0.8, -0.012]]);
    const air = Math.max(0, y + 0.012);
    p.hips(0, y, 0, 4 - 30 * air, 4 * S(t), 0);
    p.spine(2 - 40 * air);
    p.head(-8 - 30 * air, 4 * S(t));
    const toe = 230 * air;
    p.foot(1, 0.12, RIG.ankleY + air * 1.08 + toe * 0.0012, -0.05 * air * 5, Math.min(42, toe), 10, 0.25);
    p.foot(-1, -0.12, RIG.ankleY + air * 1.02 + toe * 0.0012, -0.08 * air * 5, Math.min(42, toe), 10, 0.25);
    const up = kf(t, [[0, 128], [0.3, 160], [0.62, 162]]);
    p.arm(1, up, 10, 38 - 26 * ss(0, 0.19, air), -75, 0, 28);
    p.arm(-1, up - 4, 12, 44 - 30 * ss(0, 0.19, air), -75, 0, 28);
    p.face = [1.35, 1, 0.8, 1];
  } },
  cheerB: { beats: 2, pose(p, t) {
    const k = kf(t, [[0, 1], [0.42, -1], [0.6, -1]]);
    p.hips(0.02 * S(t), -0.045 - 0.022 * C(t, 2), 0, 2, 8 * k, 3 * S(t));
    p.spine(3 - 3 * k, 10 * k, -4 * S(t));
    p.head(-8, -10 * k, 3 * S(t));
    p.foot(1, 0.15, RIG.ankleY + 0.02 * Math.max(0, C(t, 1, 0.5)), 0.05, 12 * Math.max(0, C(t, 1, 0.5)), 15, 0.25);
    p.foot(-1, -0.15, RIG.ankleY + 0.02 * Math.max(0, C(t)), -0.03, 12 * Math.max(0, C(t)), 15, 0.25);
    p.reach(-1, [-0.26, 1.56 + 0.17 * k, 0.17 + 0.05 * k], [-0.7, -0.6, 0.4], [-0.02, 0.95, 0.15], [0.35, -0.1, 0.9], 95);
    p.reach(1, [0.31, 1.18 - 0.05 * k, 0.2], [0.8, -0.7, -0.3], [0.05, 0.8, 0.5], [-0.9, 0.1, 0.2], 90);
    p.face = [1.2 + 0.15 * k, 0.9, 0.5, 1];
  } },
  cheerC: { beats: 4, pose(p, t) {
    const k = S(t);
    p.hips(0.05 * k, -0.035 - 0.02 * C(t, 4), 0, 0, 5 * k, -4 * k);
    p.spine(-2, 6 * k, 9 * k * -1);
    p.head(-7, 0, 5 * k);
    stand(p, 0.15, 0.03, 14);
    for (const s of [1, -1] as Side[]) p.reach(s, [s * 0.17 + 0.17 * k, 1.735 - 0.05 * Math.abs(k) + 0.02 * C(t, 4), 0.1], [s, -0.2, 0.5], [0.3 * k + s * 0.08, 0.95, 0.05], [-s * 0.45, -0.1, 0.9], 40);
    p.face = [1.25, 1, 0.5, 1];
  } },
  danceF: { beats: 4, pose: (p, t) => dance(p, t, 0) },
  danceM: { beats: 4, pose: (p, t) => dance(p, t, 1) },
  surdo: { beats: 2, pose: (p, t) => percussion(p, t, 'surdo') },
  caixa: { beats: 2, pose: (p, t) => percussion(p, t, 'caixa') },
  rocar: { beats: 2, pose: (p, t) => percussion(p, t, 'rocar') },
  palminha: { beats: 2, pose: (p, t) => percussion(p, t, 'palminha') },
  talkA: { dur: 5.2, pose(p, t) {
    settle(p, t, 0.7);
    p.head(1 + 5 * S(t, 3) * S(t, 1, 0.1), 7 * S(t, 2, 0.4), 4 * S(t, 1, 0.3));
    stand(p, 0.11, 0.03, 12);
    const a = kf(t, [[0, 0], [0.12, 1], [0.3, 0.75], [0.42, 1.1], [0.55, 0.1], [0.75, 0.55], [0.9, 0]]);
    const b2 = kf(t, [[0.05, 0.2], [0.2, 0.9], [0.36, 0.2], [0.6, 0.15], [0.72, 1], [0.86, 0.8]]);
    p.reach(1, [0.21 + 0.09 * a, 1.0 + 0.17 * a, 0.2 + 0.07 * a], [0.8, -0.9, -0.4], [-0.15 + 0.35 * a, 0.15 + 0.35 * a, 0.9], [-0.6, 0.75 * a, 0.15], 22);
    p.reach(-1, [-0.21 - 0.07 * b2, 0.99 + 0.19 * b2, 0.2 + 0.07 * b2], [-0.8, -0.9, -0.4], [0.2 - 0.3 * b2, 0.1 + 0.45 * b2, 0.9], [0.6, 0.6 * b2, 0.15], 22);
    p.face = [0.1 + 1.1 * ss(-0.35, 0.8, S(t, 13) * (0.55 + 0.45 * S(t, 3))), 0.55, 0.15 + 0.45 * a, 1];
  } },
  talkB: { dur: 4.6, pose(p, t) {
    settle(p, t);
    p.head(-1 + 4 * S(t, 3, 0.2), 9 * S(t, 1, 0.7), -5 * S(t, 1, 0.2));
    stand(p, 0.12, 0.03, 13);
    const a = kf(t, [[0, 0.2], [0.16, 1], [0.28, 0.6], [0.4, 1.05], [0.62, 0.2], [0.78, 0.8]]);
    p.reach(-1, [-0.17 - 0.11 * a, 1.05 + 0.2 * a, 0.23 + 0.05 * a], [-0.7, -1, -0.3], [-0.1 - 0.2 * a, 0.3 + 0.5 * a, 0.8], [0.4, 0.5, -0.5 + a], 20);
    p.reach(1, [0.205, 0.985, -0.015], [1, -0.05, -0.55], [-0.25, -0.5, 0.85], [-1, -0.2, -0.15], 20);
    p.face = [0.1 + 1.05 * ss(-0.35, 0.8, S(t, 11, 0.1) * (0.6 + 0.4 * S(t, 2))), 0.7, 0.3 * a, 1];
  } },
  talkC: { dur: 5.6, pose(p, t) {
    // The listener: arms crossed, nodding, then a good laugh.
    const laugh = ss(0.55, 0.65, t) * (1 - ss(0.88, 0.97, t));
    const shake = laugh * S(t, 22);
    settle(p, t, 0.7);
    p.spine(2 - 7 * laugh + 1.4 * shake, 0, -2);
    p.head(2 + 5 * bump(t, 0.16, 0.07) + 6 * bump(t, 0.32, 0.07) - 12 * laugh + 2 * shake, 5 * S(t), 4 * laugh);
    stand(p, 0.12, 0.035, 12);
    p.reach(1, [-0.075, 1.145, 0.175], [0.7, -0.8, 0.1], [-1, 0.22, -0.25], [0, -0.1, -1], 18);
    p.reach(-1, [0.07, 1.105, 0.155], [-0.7, -0.8, 0.1], [1, 0.3, -0.15], [0, -0.1, -1], 30);
    p.face = [1.3 * laugh, 0.5 + 0.5 * laugh, 0.3 * laugh, 1 - 0.9 * laugh];
  } },
  panicStand: { dur: 0.6, pose(p, t) {
    p.hips(0.012 * S(t, 2), -0.07 + 0.01 * S(t, 3), -0.02, -3, 4 * S(t), 3 * S(t, 2));
    p.spine(-4, 6 * S(t, 2));
    p.head(-3, 9 * S(t, 2, 0.2), 4 * S(t, 3));
    p.foot(1, 0.17, RIG.ankleY, 0.03, 0, 18, 0.3);
    p.foot(-1, -0.17, RIG.ankleY, -0.05, 0, 18, 0.3);
    handsUp(p, 120, 74, 9 * S(t, 3), 6);
    p.face = [1.1, -0.55, 1, 1.15];
  } },
  panicRun: { dur: 1, stride: RUN.stride * 0.86, pose(p, t) {
    gait(p, t, { ...RUN, stride: RUN.stride * 0.86, lean: 7, turn: 7, lift: 0.2 });
    handsUp(p, 128, 60, 16 * S(t, 2), 6);
    p.head(-6, 8 * S(t, 2, 0.2), 5 * S(t));
    p.face = [1.1, -0.5, 1, 1.15];
  } },
  receive: { dur: 4.8, pose(p, t) {
    // Brace the load with both palms level, even while nodding and chatting.
    p.hips(0, -0.02, 0);
    p.spine(-6 + breathe(t));
    p.head(5 + 5 * bump(t, 0.32, 0.08), 6 * S(t), 3 * S(t, 2));
    stand(p, 0.14, 0.045, 12);
    for (const s of [1, -1] as Side[]) {
      p.reach(s, [s * 0.145, RECEIVE.y, RECEIVE.z], [s * 0.7, -1, -0.4], [-s * 0.4, 0, 1], [0, 1, 0], 4, true);
    }
    p.face = [0.2 + 0.9 * ss(-0.3, 0.8, S(t, 9)) * ss(-0.8, 0, S(t, 2)), 0.8, 0.35, 1];
  } },
  carryStand: { dur: 6, pose(p, t) {
    const w = S(t);
    p.hips(0.01 * w, -0.02, -0.03, -3, 0, 1.5 * w);
    p.spine(-5 + breathe(t), 0, -1.5 * w);
    p.head(3, 10 * S(t, 1, 0.2));
    stand(p, 0.13, 0.03, 12);
    boxArms(p);
  } },
  carryWalk: { dur: 1, stride: 1.02, pose(p, t) {
    gait(p, t, { ...WALK_M, stride: 1.02, drop: 0.045, turn: 3, lean: -6, tilt: 3.5, sway: 0.022 });
    boxArms(p);
    p.face = [0, 0.4, -0.1, 0.9];
  } },
  /** Right arm only, layered over any other clip by people with a flag. */
  flagArm: { beats: 4, pose(p, t) {
    const a = 0.55 * S(t);
    p.reach(-1, [-0.27 - 0.1 * S(t), 1.4 + 0.05 * C(t, 2), 0.2], [-0.8, -0.8, -0.1], [0, 0.05, 1], [Math.cos(a), Math.sin(a), -0.1], 105);
  } },
} satisfies Record<string, ClipDef>;

function boxArms(p: Pose) {
  for (const s of [1, -1] as Side[]) p.reach(s, [s * 0.2, 1.0, 0.21], [s * 0.8, -0.5, -0.9], [-s * 0.12, 0.05, 1], [-s, 0.35, 0], 34);
}

export type ClipName = keyof typeof CLIPS;
export const CLIP_NAMES = Object.keys(CLIPS) as ClipName[];
export const CLIP_ID = Object.fromEntries(CLIP_NAMES.map((n, i) => [n, i])) as Record<ClipName, number>;
export const CLIP_LIST: ClipDef[] = CLIP_NAMES.map((n) => CLIPS[n]);

let baked: THREE.DataTexture | null = null;

export function clipTexture(): THREE.DataTexture {
  if (baked) return baked;
  const data = new Uint16Array(FRAMES * ROWS * CLIP_LIST.length * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const pose = new Pose();
  const prev = new THREE.Quaternion();
  CLIP_LIST.forEach((clip, c) => {
    const last = Array.from({ length: J.root }, () => new THREE.Quaternion());
    for (let i = 0; i < FRAMES; i++) {
      pose.reset();
      clip.pose(pose, i / FRAMES);
      const put = (row: number, x: number, y: number, z: number, w: number) => {
        const o = ((c * ROWS + row) * FRAMES + i) * 4;
        data[o] = half(x);
        data[o + 1] = half(y);
        data[o + 2] = half(z);
        data[o + 3] = half(w);
      };
      pose.q.forEach((q, j) => {
        // Neighbouring frames must sit in the same hemisphere or the filtering takes the long way round.
        if (i === 0 ? q.w < 0 : prev.copy(last[j]).dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        last[j].copy(q);
        put(j, q.x, q.y, q.z, q.w);
      });
      put(J.root, pose.root.x, pose.root.y, pose.root.z, 0);
      put(J.face, ...pose.face);
    }
  });
  baked = new THREE.DataTexture(data, FRAMES, ROWS * CLIP_LIST.length, THREE.RGBAFormat, THREE.HalfFloatType);
  baked.wrapS = THREE.RepeatWrapping;
  baked.magFilter = baked.minFilter = THREE.LinearFilter;
  baked.needsUpdate = true;
  return baked;
}
