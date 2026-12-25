/**
 * The gear at work: what each straps tier throws over a load, pulled tight over the real shape of whatever stands in the bed.
 * It is built once per load. Every stretch of it is skinned to the things it rests on (bone 0 is the motocar, bone n + 1 the
 * nth piece), so it follows them around for free.
 */
import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { CELL, type Relief } from '../cargo/relief';
import { CARGO, type Load, type Loadout } from '../contracts';
import { W, Y0, ZF, ZR } from './bed';
import { BLACK, ELASTIC, ratchet } from './extras';
import { type Kit, S, SOFT, type V3, vec } from './kit';

const SIDES = [1, -1] as const;
const MID = (ZF + ZR) / 2;
/** Nearest that anything pulled across the bed comes to either end of it. */
const FRONT = ZF - 0.075, REAR = ZR + 0.11;
/** With less room than this behind the load, what would be tied down there goes over the tailgate. */
const ROOM = 0.08;
/** What sticks out further than this over the tailgate leaves no way around it. */
const OVERHANG = 0.1;

const tuple = ({ x, y, z }: THREE.Vector3): V3 => [x, y, z];

// ---------------------------------------------------------------- the load from above

/** The load from above, in the space of the model. */
class Skyline {
  /** The bone of whatever the last answer was about, 0 for the bare floor. */
  bone = 0;

  constructor(readonly load: readonly Load[]) {}

  /** How high it reaches at a point of the bed. */
  at(x: number, z: number): number {
    let y = 0;
    this.bone = 0;
    this.load.forEach(({ obj, home, rest }, n) => {
      const { nx, nz, top } = obj.userData.relief as Relief, i = Math.floor((x - home.x) / CELL + nx / 2), j = Math.floor((z - MID - home.z) / CELL + nz / 2);
      const h = i >= 0 && j >= 0 && i < nx && j < nz ? top[j * nx + i] : 0;
      if (!h || rest + h <= y) return;
      y = rest + h;
      this.bone = n + 1;
    });
    return Y0 + y;
  }

  /** The highest point of it. */
  get peak(): number {
    return Y0 + Math.max(...this.load.map(({ obj, rest }) => rest + (obj.userData.relief as Relief).top.reduce((a, b) => Math.max(a, b))));
  }

  /** Where to come down behind the load, above the height `y`: at the tailgate, or around whatever sticks out a little further. */
  brink(from: number, to: number, y: number): number {
    for (let z = ZR - OVERHANG; z < ZR; z += CELL / 4) for (let x = from; x <= to; x += CELL / 2) if (this.at(x, z) > y) return z > ZR - OVERHANG ? z : ZR;
    return ZR;
  }

  /** From where to where each piece reaches along the bed, or across it, in order. */
  private spans(axis: 'x' | 'z') {
    return this.load.map(({ kind, home }) => {
      const c = axis === 'z' ? MID + home.z : home.x, half = CARGO[kind].size[axis === 'z' ? 2 : 0] / 2;
      return { from: c - half, to: c + half };
    }).sort((a, b) => a.from + a.to - b.from - b.to);
  }

  /** Both ends of all of it. */
  reach(axis: 'x' | 'z'): readonly [from: number, to: number] {
    const all = this.spans(axis);
    return [Math.min(...all.map((s) => s.from)), Math.max(...all.map((s) => s.to))];
  }

  /** Where to pull something over it so that it lies across the middle part of every piece, in as few places as that takes. */
  lanes(axis: 'x' | 'z'): number[] {
    const shared: [from: number, to: number][] = [];
    for (const { from, to } of this.spans(axis)) {
      const a = lerp(from, to, 0.2), b = lerp(from, to, 0.8), last = shared[shared.length - 1];
      if (last && a < last[1] && b > last[0]) shared[shared.length - 1] = [Math.max(a, last[0]), Math.min(b, last[1])];
      else shared.push([a, b]);
    }
    return shared.map(([a, b]) => (a + b) / 2);
  }

  /** The lanes across the bed, front to back: two at least, and not all of them at the front of a long load. */
  get rows(): number[] {
    const [rear, front] = this.reach('z'), z = this.lanes('z').reverse(), near = z.length > 1 ? z : [z[0] + 0.09, z[0] - 0.09], last = near[near.length - 1];
    return (last - rear > 0.5 ? [...near, lerp(last, rear, 0.65)] : near).map((v) => clamp(v, Math.max(REAR, rear), Math.min(FRONT, front)));
  }
}

// ---------------------------------------------------------------- ropes

interface Job {
  k: Kit;
  sky: Skyline;
  l: Loadout;
  /** In the way of anything that would go over the rails. */
  benches: boolean;
}

interface Cord {
  /** From the middle of it to what it lies on. */
  lift: number;
  /** Half the width of what lies there. */
  half: number;
  /** How much it hangs between two corners. */
  sag?: number;
  /** Goes over the side straight down instead of to the nearest hook. */
  straight?: boolean;
}

/** The top of the side of the bed: a rail, or the edge of a board. */
const edge = (l: Loadout) => (l.bed ? { x: W + 0.02, y: Y0 + 0.345, r: l.bed === 3 ? 0.021 : 0.017 } : { x: W + 0.0105, y: Y0 + 0.2595, r: 0.0105 });

/**
 * Where the way over the load starts on either side: on the edge of the bed, or on the benches. What does not reach that high,
 * `top` being the highest point of it, is tied down to the floor instead.
 */
function rim({ l, benches }: Job, lift: number, top: number) {
  const e = edge(l), high = benches ? { x: 0.53, y: Y0 + 0.35 } : { x: e.x - 0.4 * (e.r + lift), y: e.y + e.r + lift };
  return top > high.y ? { ...high, low: false } : { x: W - 0.006 - lift, y: Y0 + 0.01 + lift, low: true };
}

/** How far the height at `q` stands above a straight line from the one at `p` to the one at `i`; the heights `y` are `step` apart. */
function above(y: readonly number[], step: number, p: number, q: number, i: number): number {
  const dx = (i - p) * step, dy = y[i] - y[p];
  return ((y[q] - y[p]) * dx - dy * (q - p) * step) / Math.hypot(dx, dy);
}

/** Which of the heights something pulled tight over them all touches. */
function touched(y: readonly number[], step: number): number[] {
  const out: number[] = [];
  y.forEach((_, i) => {
    while (out.length > 1 && above(y, step, out[out.length - 2], out[out.length - 1], i) <= 0) out.pop();
    out.push(i);
  });
  return out;
}

/** The same, less the corners nobody would miss: none of those left out stands more than `fine` above what remains. */
function outline(y: readonly number[], step: number, fine: number): number[] {
  const [first, ...rest] = touched(y, step), out = [first];
  let skipped: number[] = [];
  for (const i of rest) {
    if (skipped.some((q) => above(y, step, out[out.length - 1], q, i) > fine)) {
      out.push(skipped[skipped.length - 1]);
      skipped = [];
    }
    skipped.push(i);
  }
  return [...out, ...skipped.slice(-1)];
}

/** A piece holds up whatever comes this close to it. */
const CONTACT = 0.004;

/** The bones that hold point `i` of a line, and the share of the second: `bones` says what each point lies on, and in between it takes after both neighbours. */
function between(bones: readonly number[], i: number): readonly [number, number, number] | null {
  let a = i, b = i;
  while (a > 0 && !bones[a]) a--;
  while (b < bones.length - 1 && !bones[b]) b++;
  return bones[a] || bones[b] ? [bones[a], bones[b], b > a ? (i - a) / (b - a) : 0] : null;
}

/** `y` pulled tight: straight between the points that hold it up. */
function tight(y: readonly number[], step: number): number[] {
  const at = touched(y, step), out = [...y];
  for (let n = 1; n < at.length; n++) for (let i = at[n - 1] + 1; i < at[n]; i++) out[i] = lerp(y[at[n - 1]], y[at[n]], (i - at[n - 1]) / (at[n] - at[n - 1]));
  return out;
}

/** Samples along a rope. */
const N = 120;

/** One rope over the load, straight from `a` to `b` as seen from above. */
class Run {
  /** The corners it makes. */
  private readonly bends: THREE.Vector3[];
  /** What each sample of it moves with. */
  private readonly held: readonly (readonly [number, number, number])[];
  /** All of it, along with whatever leads up to it on both ends. */
  readonly way: V3[];
  /** Level, and square to the rope. */
  readonly side: THREE.Vector3;
  private readonly along: THREE.Vector3;

  constructor(sky: Skyline, private readonly a: THREE.Vector3, b: THREE.Vector3, { lift, half, sag = 0 }: Cord, ends: readonly [V3[], V3[]] = [[], []]) {
    const d = b.clone().sub(a).setY(0), at = (i: number, y: number) => a.clone().addScaledVector(d, i / N).setY(y), bones = Array<number>(N + 1).fill(0);
    this.along = d.clone().divideScalar(d.lengthSq());
    this.side = new THREE.Vector3(d.z, 0, -d.x).normalize();
    const y = Array.from({ length: N + 1 }, (_, i) => {
      if (!(i % N)) return i ? b.y : a.y;
      let best = -Infinity;
      for (const o of [-half, 0, half]) {
        const { x, z } = at(i, 0).addScaledVector(this.side, o), h = sky.at(x, z) + lift;
        if (h > best) [best, bones[i]] = [h, sky.bone];
      }
      return best;
    });
    const step = d.length() / N, lies = tight(y, step).map((h, i) => (h - y[i] < CONTACT ? bones[i] : 0));
    this.held = lies.map((_, i) => between(lies, i) ?? [0, 0, 0]);
    this.bends = outline(y, step, 0.002).map((i) => at(i, y[i]));
    const over = [this.bends[0]];
    for (const to of this.bends.slice(1)) {
      const from = over[over.length - 1], l = from.distanceTo(to), m = sag ? Math.ceil(l / 0.08) : 1;
      for (let j = 1; j < m; j++) {
        const t = j / m, p = from.clone().lerp(to, t), i = clamp(Math.round(this.share(p) * N), 1, N - 1);
        // It hangs until it lies on something.
        p.y = Math.max(p.y - 4 * t * (1 - t) * Math.min(0.06, sag * l * l), Math.min(p.y, Math.max(y[i - 1], y[i], y[i + 1])));
        over.push(p);
      }
      over.push(to);
    }
    this.way = [...ends[0], ...over.map(tuple), ...ends[1]];
  }

  /** How far along it a point is, 0..1. */
  private share(p: THREE.Vector3) {
    return clamp((p.x - this.a.x) * this.along.x + (p.z - this.a.z) * this.along.z);
  }

  /** Has whatever is drawn next move with the rope: with the things under it, and through the air while it is thrown over them. */
  hold(k: Kit): Kit {
    return k.skin((p) => this.held[Math.round(this.share(p) * N)]).soft(SOFT.thrown, (p) => Math.sin(Math.PI * this.share(p)));
  }

  /** Half way. */
  get middle(): THREE.Vector3 {
    const i = Math.max(1, this.way.findIndex((p, n) => n > 0 && this.share(vec(p)) >= 0.5)), a = vec(this.way[i - 1]), b = vec(this.way[i]);
    return a.lerp(b, clamp((0.5 - this.share(a)) / (this.share(b) - this.share(a) || 1)));
  }

  /** Where the thing that tightens it goes, on its last straight stretch or, out of the way of whatever crosses it there, on its longest: +y down the rope, +x away from the load. */
  frame(last: boolean): THREE.Matrix4 {
    const legs = this.bends.slice(1).map((b, i) => [this.bends[i], b] as const);
    const [a, b] = last ? legs[legs.length - 1] : legs.reduce((p, q) => (q[0].distanceTo(q[1]) > p[0].distanceTo(p[1]) ? q : p));
    const Y = b.clone().sub(a).normalize(), Z = new THREE.Vector3(Y.z, 0, -Y.x).normalize();
    return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z).setPosition(a.clone().lerp(b, last ? 0.5 : 0.28));
  }

  /** Corners sharp enough to cut into what they go around: a little before, the corner itself and a little after. */
  get corners(): V3[][] {
    return this.bends.slice(1, -1).flatMap((p, i) => {
      const a = this.bends[i].clone().sub(p), b = this.bends[i + 2].clone().sub(p);
      return a.angleTo(b) < 2.7 ? [[tuple(a.setLength(Math.min(a.length() * 0.4, 0.06)).add(p)), tuple(p), tuple(b.setLength(Math.min(b.length() * 0.4, 0.06)).add(p))]] : [];
    });
  }
}

/** From the left side at `z0` to the right one at `z1`, hooked on outside. */
function across(job: Job, z0: number, z1: number, cord: Cord): Run {
  const { sky, l, benches } = job, { lift } = cord, e = edge(l), up = e.r + lift;
  let top = 0;
  for (let i = 1; i < N; i++) for (const o of [-cord.half, 0, cord.half]) top = Math.max(top, sky.at(lerp(W, -W, i / N), lerp(z0, z1, i / N) + o) + lift);
  const { x, y, low } = rim(job, lift, top);
  // Steel beds come with hooks; on a wooden one there is a bent nail wherever one is needed.
  const outside = (s: 1 | -1, z: number): V3[] => {
    if (benches) return [];
    const hook = l.bed && !cord.straight ? [ZF - 0.165, ZF - 0.52, ZR + 0.52, ZR + 0.165].reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a)) : z;
    return [[s * (e.x + 0.02 + lift), Y0 + 0.045, hook], [s * (e.x + up), e.y + up, z], ...(low ? [[s * x, e.y + up, z] as const] : [])];
  };
  return new Run(sky, vec([x, y, z0]), vec([-x, y, z1]), cord, [outside(1, z0), outside(-1, z1).reverse()]);
}

/** From the floor in front of the load to the floor behind it, or to the tailgate when there is no room left. Null for what is longer than the bed. */
function lengthwise({ sky, l }: Job, x: number, cord: Cord): Run | null {
  const under = sky.load.filter(({ kind, home }) => Math.abs(home.x - x) < CARGO[kind].size[0] / 2).map(({ kind, home }) => [MID + home.z, CARGO[kind].size[2] / 2]);
  const front = Math.max(...under.map(([z, half]) => z + half)), rear = Math.min(...under.map(([z, half]) => z - half)), y = Y0 + 0.01 + cord.lift, a = vec([x, y, Math.min(ZF - 0.012, front + 0.09)]);
  if (ZR - rear > OVERHANG) return null;
  const gate = Y0 + (l.bed ? 0.353 : 0.282) + cord.lift, z = Math.min(ZR - 0.016, sky.brink(x - cord.half, x + cord.half, gate) - cord.lift);
  if (rear - ZR > ROOM || sky.at(x, Math.max(rear, ZR) + 0.05) < gate) return new Run(sky, a, vec([x, y, Math.max(ZR + 0.012, rear - 0.12)]), cord);
  return new Run(sky, a, vec([x, gate, z]), cord, [[], [[x, gate - 0.02, ZR - 0.038 - cord.lift], [x, gate - 0.09, ZR - 0.038 - cord.lift]]]);
}

/** Old ropes crossed over the load, with one more for each row between the first and the last, and a knot nobody will ever undo. */
function sisal(job: Job) {
  const { k, sky, benches } = job, r = 0.018, cord = { lift: r + 0.002, half: r * 0.8, sag: 0.16 }, [rear, front] = sky.reach('z');
  const z0 = Math.min(FRONT, front - 0.04), z1 = Math.max(REAR, Math.min(rear - 0.14, z0 - 0.3));
  const cross = [across(job, z0, z1, cord), across(job, z1, z0, cord)];
  k.use(S.sisal);
  for (const run of [...cross, ...sky.rows.slice(1, -1).map((z) => across(job, z, z, cord))]) {
    run.hold(k).laid(run.way, r, { bend: 0.04, sides: 7, caps: true });
    if (benches) continue;
    // What is left over dangles from the hooks.
    for (const [x, y, z] of [run.way[0], run.way[run.way.length - 1]]) {
      const s = Math.sign(x);
      k.skin(null).on(0).soft(SOFT.hang, (p) => (y - p.y) * 1.3).ball(x, y, z, r * 1.5, r * 1.8, r * 1.8, { seg: 7 });
      k.laid([[x, y, z], [x + s * 0.02, y - 0.06, z + 0.03], [x + s * 0.012, y - 0.17, z + 0.045]], r * 0.8, { bend: 0.05, sides: 6, caps: true });
    }
  }
  const top = cross[0].middle.y > cross[1].middle.y ? cross[0] : cross[1], { x, y, z } = top.middle;
  top.hold(k).push(x, y + r * 0.6, z, 0, 0.6).ball(0, 0, 0, r * 2.2, r * 1.6, r * 1.9, { seg: 9 });
  for (const s of SIDES) {
    k.laid([[0, 0, 0], [s * r * 3, r * 1.8, r * 1.6], [s * r * 4.4, r, -r * 0.6], [s * r * 2.6, r * 0.5, -r * 2], [0, r * 0.3, 0]], r * 0.75, { bend: 0.02, sides: 6 });
    k.laid([[0, r, 0], [s * r * 1.4, r * 3, -s * r * 2], [s * r * 2.4, r * 3.4, -s * r * 5]], r * 0.75, { bend: 0.03, sides: 6, caps: true });
  }
  k.pop();
}

/** The runs of the better gear: over every row, and lengthwise over the middle one of three columns or over all there are. */
function grid(job: Job, cord: Cord, thick: number): { run: Run; last: boolean }[] {
  const cols = job.sky.lanes('x');
  return [
    ...job.sky.rows.map((z) => ({ run: across(job, z, z, cord), last: false })),
    ...(cols.length === 3 ? [cols[1]] : cols).flatMap((x) => lengthwise(job, clamp(x, -0.5, 0.5), { ...cord, lift: cord.lift + thick }) ?? []).map((run) => ({ run, last: true })),
  ];
}

/** Ratchet straps. */
function webbing(job: Job) {
  const { k } = job;
  for (const { run, last } of grid(job, { lift: 0.007, half: 0.03, straight: true }, 0.008)) {
    const side = tuple(run.side);
    run.hold(k).use(S.webbing).band(run.way, side, 0.064, 0.006).use(S.webbing, BLACK).band(run.way, side, 0.009, 0.0078);
    ratchet(k.pushM(run.frame(last)));
    k.pop();
  }
}

/** Steel cable, each with a turnbuckle to tighten it and plastic corners to spare the furniture. */
function cable(job: Job) {
  const { k } = job, r = 0.0135;
  for (const { run, last } of grid(job, { lift: r + 0.003, half: 0.04 }, r)) {
    run.hold(k).use(S.cable).laid(run.way, r, { bend: 0.03, sides: 6, caps: true }).use(S.coat, 0xffc21c);
    for (const c of run.corners) k.band(c, tuple(run.side), 0.085, 0.01, 0.025);
    k.pushM(run.frame(last)).use(S.coat, 0xd8171e);
    for (const s of SIDES) k.box(0, 0, s * 0.02, 0.018, 0.14, 0.012, { b: 0.003 }).box(0, s * 0.066, 0, 0.024, 0.02, 0.05, { b: 0.004 });
    k.use(S.polished).cyl([0, -0.11, 0], [0, -0.025, 0], 0.0095).cyl([0, 0.025, 0], [0, 0.11, 0], 0.0095).pop();
  }
}

// ---------------------------------------------------------------- the net

/** An elastic net from side to side, as long as the load. One over something small on the floor is no wider than that takes. */
function net(job: Job) {
  const { k, sky, l, benches } = job, r = 0.0088, lift = r + 0.003, [from, to] = sky.reach('z'), [near, far] = sky.reach('x'), { x, y: foot, low } = rim(job, lift, sky.peak + lift);
  const front = Math.min(ZF - 0.012, to + 0.13), rear = !low && from - ZR < ROOM ? Math.min(ZR - 0.03, sky.brink(-W, W, foot) - lift) : Math.max(ZR + 0.02, from - 0.13);
  const left = low ? Math.min(x, far + 0.13) : x, right = low ? Math.max(-x, near - 0.13) : -x;
  // Meshes along the bed, and how many points of the surface there are to each.
  const F = 4, V = Math.max(2, Math.round((front - rear) / 0.2)), J = V * F, I = 48, dz = (front - rear) / J, dx = (left - right) / I, hem = (i: number, j: number) => !(i % I) || !(j % J);
  const seen = Array.from({ length: J + 1 }, (_, j) => Array.from({ length: I + 1 }, (_, i) => ({ y: sky.at(left - i * dx, front - j * dz) + lift, bone: sky.bone }))), ground = seen.map((row, j) => row.map(({ y }, i) => (hem(i, j) ? foot : y)));
  // Lengthwise first, then across: it comes down like a tent from whatever it rests on.
  const long = ground[0].map((_, i) => tight(ground.map((row) => row[i]), dz)), sheet = ground.map((_, j) => tight(long.map((col) => col[j]), dx));
  const bones = sheet.map((row, j) => row.map((y, i) => (y - ground[j][i] < CONTACT && !hem(i, j) ? seen[j][i].bone : 0))), cols = bones[0].map((_, i) => bones.map((row) => row[i]));
  const held = bones.map((row, j) => row.map((_, i) => between(row, i) ?? between(cols[i], j) ?? ([0, 0, 0] as const)));

  // Every mesh takes the same length of cord, stretched or not.
  const U = Math.max(2, Math.round((left - right) / 0.2)), knots = sheet.map((row, j) => {
    const pts = row.map((y, i) => new THREE.Vector3(left - i * dx, y, front - j * dz)), len = [0];
    for (let i = 1; i <= I; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
    let i = 1;
    return Array.from({ length: U * F + 1 }, (_, u) => {
      const s = (len[I] * u) / (U * F);
      while (i < I && len[i] < s) i++;
      return pts[i - 1].clone().lerp(pts[i], (s - len[i - 1]) / (len[i] - len[i - 1]));
    });
  });
  k.skin(({ x, z }) => held[clamp(Math.round((front - z) / dz), 0, J)][clamp(Math.round((left - x) / dx), 0, I)]);
  k.soft(SOFT.thrown, ({ x, z }) => Math.sin(Math.PI * clamp((left - x) / (left - right))) * Math.sqrt(Math.sin(Math.PI * clamp((front - z) / (front - rear)))));
  k.use(S.webbing, ELASTIC);
  for (let c = 1 - V; c < U; c++) for (const mirror of [false, true]) {
    const line: THREE.Vector3[] = [];
    for (let j = Math.max(0, -c * F); j <= J && j + c * F <= U * F; j++) line.push(knots[j][mirror ? (U - c) * F - j : j + c * F]);
    k.path(line, r, { sides: 4 });
  }
  k.use(S.webbing, BLACK).path([...knots[0], ...knots.slice(1, J).map((row) => row[U * F]), ...[...knots[J]].reverse(), ...knots.slice(1, J).map((row) => row[0]).reverse()], r * 1.2, { loop: true, sides: 5 });
  if (low || benches) return;
  const e = edge(l), out = e.x + e.r + 0.006;
  k.soft(0).skin(null).on(0).use(S.steel, BLACK);
  for (const s of SIDES) for (let v = 0; v <= V; v++) {
    const z = clamp(front - v * F * dz, ZR + 0.06, ZF - 0.05);
    k.pipe([[s * x, foot, z], [s * out, e.y + e.r + 0.006, z], [s * out, e.y - 0.05, z], [s * (out - 0.016), e.y - 0.055, z]], 0.006, { bend: 0.02, sides: 5, caps: true });
  }
}

/** By tier. */
const GEAR = [sisal, net, webbing, cable];

/** Draws the gear of `l` over `load`, with the canopy and its benches in place or taken off (`open`). */
export function lash(k: Kit, l: Loadout, load: readonly Load[], open: boolean) {
  GEAR[l.straps]({ k, sky: new Skyline(load), l, benches: l.canopy > 0 && !open });
}
