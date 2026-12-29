/** The people behind the wheel: car following, junction manners, overtaking and dodging the player. */
import { clamp, damp, wrapAngle } from '../../core/math';
import type { Rng } from '../../core/rng';
import { sample, speedLimit, type Network, type Pose, type Seg } from './network';
import { KNOCKED, type Vehicle } from './vehicle';

/** Anything on the road that does not follow a lane: the player, wrecks, people on foot. */
export interface Obstacle {
  x: number;
  z: number;
  h: number;
  hw: number;
  hl: number;
  vx: number;
  vz: number;
  player: boolean;
  owner: Vehicle | null;
}

const MAX_BRAKE = 8.5;
const LOOK_AHEAD = 42;
/** Metres before a junction where everybody falls back into single file. */
const MERGE_ZONE = 15;
const pose: Pose = { x: 0, y: 0, z: 0, h: 0, grade: 0, bank: 0 };

export class Drivers {
  readonly obstacles: Obstacle[] = [];
  obstacleCount = 0;
  time = 0;
  rain = 0;
  jamLane = -1;
  /** Where the action is: routes lean gently towards the player so the streets around never empty. */
  hubX = 0;
  hubZ = 0;
  /** Result of the last project(): distance ahead, offset to the right, path heading there. */
  private ahead = 0;
  private side = 0;
  private dir = 0;

  constructor(private net: Network, private active: Vehicle[], private rng: Rng, private honk: (v: Vehicle) => void) {}

  addObstacle(x: number, z: number, h: number, hw: number, hl: number, vx: number, vz: number, player: boolean, owner: Vehicle | null) {
    const i = this.obstacleCount++;
    const o = (this.obstacles[i] ??= { x, z, h, hw, hl, vx, vz, player, owner });
    o.x = x; o.z = z; o.h = h; o.hw = hw; o.hl = hl; o.vx = vx; o.vz = vz; o.player = player; o.owner = owner;
  }

  /** Random route choice at the end of a segment. */
  choose(seg: number): number {
    const segs = this.net.segs;
    const g = segs[seg];
    if (g.conn) return g.to;
    const closed = this.net.layout.streetEvent?.edge;
    const here = Math.hypot(g.x[g.n] - this.hubX, g.z[g.n] - this.hubZ);
    let sum = 0, pick = g.next[0];
    for (let i = 0; i < g.next.length; i++) {
      const out = segs[segs[g.next[i]].to];
      if (out.edge === closed) continue;
      const w = g.weight[i] * (Math.hypot(out.x[out.n] - this.hubX, out.z[out.n] - this.hubZ) < here ? 1.5 : 1);
      sum += w;
      if (this.rng.next() * sum < w) pick = g.next[i];
    }
    return pick;
  }

  /** Intelligent Driver Model acceleration towards `v0` behind something `gap` metres ahead. */
  private idm(v: Vehicle, v0: number, gap: number, closing: number, still = v.spec.gap): number {
    const k = v.spec;
    const r = v.v / Math.max(v0, 0.1);
    const free = Math.max(-2.5, 1 - r * r * r * r);
    const want = still + Math.max(0, v.v * k.headway + (v.v * closing) / (2 * Math.sqrt(k.accel * k.brake)));
    const q = want / Math.max(gap, 0.12);
    return k.accel * (free - q * q);
  }

  think(v: Vehicle, dt: number) {
    const segs = this.net.segs;
    const g = segs[v.seg];
    const closed = this.net.layout.streetEvent?.edge;
    // Rethink a planned turn, but never switch paths in the middle of a crossing.
    // Vehicles already committed to the block roll out slowly.
    if (closed !== undefined && !g.conn && segs[v.n2].edge === closed && v.resv !== v.n1) {
      v.n1 = this.choose(v.seg);
      v.n2 = segs[v.n1].to;
      v.reqT = -1;
      v.denied = false;
    }
    const n1 = segs[v.n1];
    const k = v.spec;
    const rem = g.len - v.s;
    let want = v.cruise * g.speed * (1 - 0.18 * this.rain);
    if (g.edge === closed || n1.edge === closed) want = Math.min(want, 4);
    if (v.yieldT > 0) want *= 0.5;
    want = Math.min(want, speedLimit(g, v.s), Math.sqrt(n1.vlim[0] ** 2 + 4.4 * Math.max(0, rem)));

    // Own half of the road.
    const lo = Math.min(0, -(g.roomL - k.hw - 0.12));
    const hi = Math.max(0, g.roomR - k.hw - 0.12);
    let target = g.conn ? clamp(v.home, -0.3, 0.3) : clamp(v.yieldT > 0 ? hi : v.home, lo, hi);
    let minLat = -99, maxLat = 99;
    let acc = this.idm(v, want, 1e3, 0);
    let still = false;

    // ---- vehicles on the same path
    const single = g.conn || rem < MERGE_ZONE;
    let lead: Vehicle | null = null;
    let leadGap = Infinity;
    for (const o of this.active) {
      if (o === v || o.state >= KNOCKED) continue;
      let d: number;
      const same = o.seg === v.seg;
      if (same) d = o.s - v.s;
      else if (o.seg === v.n1) d = rem + o.s;
      else if (o.seg === v.n2) d = rem + n1.len + o.s;
      else {
        // Peeling off from my lane towards another exit: in the way until the paths have parted.
        const og = segs[o.seg];
        const mine = g.conn ? g : n1;
        if (!og.conn || og.from !== mine.from || o.s > mine.len) continue;
        sample(mine, Math.max(0, o.s - o.spec.hl), pose);
        if (Math.hypot(o.x - pose.x, o.z - pose.z) > k.hw + o.spec.hl + 0.5) continue;
        d = g.conn ? o.s - v.s : rem + o.s;
      }
      if (d > LOOK_AHEAD || d < -10) continue;
      const len = k.hl + o.spec.hl, width = k.hw + o.spec.hw;
      const dl = o.lat - v.lat;
      const behind = d < 0 || (d === 0 && o.id > v.id);
      const apart = same && !single && Math.abs(dl) > width + 0.18;
      // Keep clear of whoever is alongside, and of the slower one being overtaken.
      if (Math.abs(d) < len + (behind ? 1.4 : 0.3) || (apart && !behind && d < 20 && o.v < want - 0.5)) {
        if (dl > 0) maxLat = Math.min(maxLat, o.lat - width - 0.25);
        else minLat = Math.max(minLat, o.lat + width + 0.25);
      }
      if (behind || apart) continue;
      const gap = d - len;
      acc = Math.min(acc, this.idm(v, want, gap, v.v - o.v));
      if (gap < leadGap) {
        leadGap = gap;
        lead = o;
      }
    }
    if (lead && leadGap < 2.5 && lead.v < 0.3) still = true;
    if (lead && !single && lead.seg === v.seg && rem > 34 && leadGap < 18 && want - lead.v > 1.2) {
      const pass = lead.lat - (k.hw + lead.spec.hw + 0.42);
      if (pass >= lo) target = Math.min(target, pass);
    }

    // ---- junction ahead
    if (!g.conn && v.resv !== v.n1) {
      const stop = rem - k.hl - 0.3;
      if (stop < 6 + v.v * 0.8 + (v.v * v.v) / 4.8) {
        if (v.reqT < 0) v.reqT = this.time;
        if (this.reserve(v)) v.resv = v.n1;
        else {
          acc = Math.min(acc, this.idm(v, want, stop, v.v, 0.35));
          if (stop < 3) still = true;
        }
      }
    }

    // ---- everything that is not in a lane
    let pushy = false;
    for (let i = 0; i < this.obstacleCount; i++) {
      const o = this.obstacles[i];
      const dx = o.x - v.x, dz = o.z - v.z;
      if (o.owner === v || dx * dx + dz * dz > 1700) continue;
      this.project(v, o.x, o.z);
      const fx = Math.sin(this.dir), fz = Math.cos(this.dir);
      const c = Math.abs(Math.cos(o.h - this.dir)), s = Math.abs(Math.sin(o.h - this.dir));
      const ohl = o.hl * c + o.hw * s, ohw = o.hw * c + o.hl * s;
      const d = this.ahead, dl = this.side;
      if (d < -(ohl + k.hl + 1.2) || d > LOOK_AHEAD) continue;
      const vo = o.vx * fx + o.vz * fz;
      const drift = o.vz * fx - o.vx * fz;
      const gap = d - ohl - k.hl;
      const need = k.hw + ohw;

      if (o.player && vo < -3 && gap > 0) {
        const ttc = gap / (v.v - vo);
        const at = dl + clamp(drift * ttc, -2, 2);
        if (ttc < 2.4 && Math.abs(at - v.lat) < need + 0.7) {
          const left = at - need - 0.5;
          target = at < v.lat + 0.6 || left < lo ? Math.min(hi + 0.45, Math.max(at + need + 0.5, v.lat)) : left;
          v.panic = 0.7;
          if (v.v > 2.5) acc = Math.min(acc, -4.8);
          if (v.honkT <= 0) this.beep(v, 2.5);
        }
        continue;
      }

      const off = dl - v.lat;
      const clear = Math.abs(off) >= need + 0.22;
      if (clear || Math.abs(d) < ohl + k.hl) {
        if (d < 18 && vo < want - 0.8) {
          if (off > 0) maxLat = Math.min(maxLat, dl - need - 0.28);
          else minLat = Math.max(minLat, dl + need + 0.28);
        }
        if (clear) continue;
      }
      let room = gap;
      if (vo < Math.max(2.2, want - 3)) {
        const pass = this.wayAround(v, g, i, dl, need, gap, ohl, lo, hi, vo, rem);
        if (pass === pass) {
          target = pass;
          minLat = Math.max(-99, Math.min(minLat, pass));
          maxLat = Math.max(maxLat, pass);
          // Creep closer than usual while steering out.
          room = gap + 2.2;
          want = Math.min(want, 4.5);
        }
      }
      acc = Math.min(acc, this.idm(v, want, room, v.v - vo, k.gap + 1.5));
      if (gap < 5 && vo < 1) {
        still = true;
        if (o.player) pushy = true;
      }
    }

    if (minLat > maxLat) target = v.lat;
    else target = clamp(clamp(target, minLat, maxLat), Math.min(lo, v.lat, target), Math.max(hi, v.lat, target));
    v.latT = target;
    v.acc = clamp(acc, -MAX_BRAKE, k.accel);

    if (v.v < 0.35 && still) v.wait += dt;
    else if (v.v > 1) v.wait = 0;
    v.stalled = v.wait > 4;
    if (pushy && v.wait > 3 && v.honkT <= 0) this.beep(v, this.rng.range(2.5, 6));
  }

  private beep(v: Vehicle, pause: number) {
    v.honkT = pause;
    this.honk(v);
  }

  /** Asks for the next connector. First come, first served; one vehicle per crossing path at a time. */
  private reserve(v: Vehicle): boolean {
    // Wait at the stop line without claiming priority over cross traffic.
    if (v.seg === this.jamLane) {
      v.denied = false;
      return false;
    }
    const segs = this.net.segs;
    const c = segs[v.n1];
    const len = v.spec.hl;
    // After a long wait politeness gives way to common sense: only what physically blocks the path counts.
    const impatient = v.wait > 10;
    v.denied = false;
    let free = true;
    for (const o of this.active) {
      if (o === v || o.state >= KNOCKED) continue;
      if (o.resv >= 0) {
        const oc = segs[o.resv];
        if (oc.node === c.node && (c.conflict >> oc.bit) & 1 && !o.stalled && !(impatient && o.v < 0.3)) {
          v.denied = true;
          return false;
        }
      } else if (o.reqT >= 0 && o.reqT < v.reqT && o.denied && !impatient) {
        const oc = segs[o.n1];
        if (oc.conn && oc.node === c.node && (c.conflict >> oc.bit) & 1) return false;
      }
      // Never stop inside the junction: the exit must have room.
      if (o.seg === v.n2 && o.v < 2 && o.s - o.spec.hl < 2 * len + 2) free = false;
    }
    return free;
  }

  /** Lateral offset that gets past a slow obstacle, or NaN when it has to wait. */
  private wayAround(v: Vehicle, g: Seg, index: number, dl: number, need: number, gap: number, ohl: number, lo: number, hi: number, vo: number, rem: number): number {
    if (gap > 24) return NaN;
    const right = dl + need + 0.4, left = dl - need - 0.4;
    if (g.conn) {
      const r = right <= 1.3, l = left >= -1.6;
      return r && (!l || Math.abs(right - v.lat) < Math.abs(left - v.lat)) ? right : l ? left : NaN;
    }
    const r = right <= hi + 0.1;
    let l = left >= lo - 0.05;
    if (!r && !l && g.oppo > 0 && left >= -(g.roomL + g.oppo - v.spec.hw - 0.3)) {
      const reach = Math.max(0, gap) + 2 * ohl + 2 * v.spec.hl + 5;
      l = vo < 1.5 && (rem > reach || v.lat < lo) && this.oncomingClear(v, g, index, reach);
    }
    if (r && (!l || Math.abs(right - v.lat) <= Math.abs(left - v.lat))) return right;
    return l ? left : NaN;
  }

  private oncomingClear(v: Vehicle, g: Seg, index: number, reach: number): boolean {
    const t = reach / Math.max(v.v, 3.5);
    for (const o of this.active) {
      if (o === v || o.state >= KNOCKED) continue;
      if (o.seg === g.rev) {
        const d = g.len - o.s - v.s;
        if (d > -4 && d < reach + o.v * t + 4) return false;
      } else if (o.resv >= 0 && this.net.segs[o.resv].to === g.rev && g.len - v.s < reach + o.v * t) return false;
    }
    for (let i = 0; i < this.obstacleCount; i++) {
      const o = this.obstacles[i];
      if (i === index || o.owner === v || Math.abs(o.x - v.x) + Math.abs(o.z - v.z) > 90) continue;
      this.project(v, o.x, o.z);
      const speed = Math.hypot(o.vx, o.vz);
      if (this.side < -0.6 && this.side > -(g.roomL + g.oppo) && this.ahead > -4 && this.ahead < reach + speed * t) return false;
    }
    return true;
  }

  /** Locates a world point relative to the path ahead (writes ahead / side / dir). */
  private project(v: Vehicle, x: number, z: number) {
    const segs = this.net.segs;
    let best = Infinity, bi = 0, bg = segs[v.seg], bs = 0;
    let base = -v.s;
    for (let k = 0; k < 3; k++) {
      const g = segs[k === 0 ? v.seg : k === 1 ? v.n1 : v.n2];
      const from = k === 0 ? Math.max(0, Math.floor((v.s - 6) / g.ds)) : 0;
      for (let i = from; i <= g.n; i += 2) {
        const at = base + i * g.ds;
        if (at > LOOK_AHEAD) break;
        const dx = x - g.x[i], dz = z - g.z[i];
        const d2 = dx * dx + dz * dz;
        if (d2 < best) {
          best = d2;
          bi = i;
          bg = g;
          bs = at;
        }
      }
      base += g.len;
      if (base > LOOK_AHEAD) break;
    }
    const h = bg.h[bi];
    const fx = Math.sin(h), fz = Math.cos(h);
    const dx = x - bg.x[bi], dz = z - bg.z[bi];
    this.ahead = bs + dx * fx + dz * fz;
    this.side = dz * fx - dx * fz;
    this.dir = h;
  }

  /** Integrates speed, lane position and path progress. */
  advance(v: Vehicle, dt: number) {
    const segs = this.net.segs;
    v.v = Math.max(0, v.v + v.acc * dt);
    const rate = v.panic > 0 ? 3.4 : v.v < 0.05 ? 0 : Math.min(1.6, 0.15 + 0.7 * v.v);
    const want = clamp((v.latT - v.lat) * 2.2, -rate, rate);
    v.latV += clamp(want - v.latV, -7 * dt, 7 * dt);
    v.lat += v.latV * dt;
    v.s += v.v * dt;
    while (v.s >= segs[v.seg].len) {
      v.s -= segs[v.seg].len;
      v.seg = v.n1;
      v.n1 = v.n2;
      v.n2 = this.choose(v.n1);
    }
    const g = segs[v.seg];
    if (!g.conn && v.resv >= 0 && v.resv !== v.n1 && v.s > v.spec.hl + 0.4) {
      v.resv = -1;
      v.reqT = -1;
    }
    v.err *= Math.exp(-(0.5 + 0.35 * v.v) * dt);
    // Indicate from well before the junction until the turn is done.
    const turn = g.conn ? g.turn : g.len - v.s < 26 ? segs[v.n1].turn : 0;
    v.signal = turn > 0.5 ? 1 : turn < -0.5 ? -1 : 0;
    v.dive = damp(v.dive, clamp(v.acc, -6, 3), 6, dt);
    v.honkT -= dt;
    v.yieldT -= dt;
    v.panic -= dt;
    v.spin = (v.spin + (v.v / v.spec.wheelR) * dt) % (Math.PI * 200);
  }

  /** World pose on the road for the current path position. */
  place(v: Vehicle, dt: number) {
    const p = sample(this.net.segs[v.seg], v.s, pose);
    const sin = Math.sin(p.h), cos = Math.cos(p.h);
    v.x = p.x - cos * v.lat;
    v.z = p.z + sin * v.lat;
    v.y = p.y + p.bank * v.lat;
    const heading = p.h - Math.atan2(v.latV, Math.max(v.v, 0.9)) + v.err;
    if (dt > 0) {
      const rate = clamp(wrapAngle(heading - v.heading) / dt, -3, 3);
      v.yawRate = damp(v.yawRate, rate, 9, dt);
      const k = v.spec;
      v.lean = k.lean ? damp(v.lean, clamp(Math.atan((v.v * v.yawRate) / 9.81) * 1.15, -0.6, 0.6), 7, dt) : 0;
      v.steer = damp(v.steer, clamp(Math.atan((k.wheelbase * v.yawRate) / Math.max(v.v, 1.6)), -0.6, 0.6), 10, dt);
    }
    v.heading = wrapAngle(heading);
    v.speed = v.v;
    // Each axle climbs over lombadas and drops into valetas in its turn.
    const { layout } = this.net, half = v.spec.wheelbase / 2, dx = Math.sin(v.heading) * half, dz = Math.cos(v.heading) * half;
    const front = layout.bumpAt(v.x + dx, v.z + dz)?.rise ?? 0, back = layout.bumpAt(v.x - dx, v.z - dz)?.rise ?? 0;
    v.y += (front + back) / 2;
    // Yaw, pitch with the road, and roll with its camber (bikes stay upright).
    const hy = v.heading / 2, hp = -Math.atan(p.grade + (front - back) / v.spec.wheelbase) / 2, hr = v.spec.lean ? 0 : -Math.atan(p.bank) / 2;
    const sy = Math.sin(hy), cy = Math.cos(hy), sp = Math.sin(hp), cp = Math.cos(hp), sr = Math.sin(hr), cr = Math.cos(hr);
    v.qx = cy * sp * cr + sy * cp * sr;
    v.qy = sy * cp * cr - cy * sp * sr;
    v.qz = cy * cp * sr - sy * sp * cr;
    v.qw = cy * cp * cr + sy * sp * sr;
  }
}
