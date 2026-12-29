/**
 * Street life around the player: walkers on the sidewalks, chatting groups, vendors, a kick-about at the campinho, fans
 * dancing outside the currais and visitors taking pictures inside. Runs without a renderer. Nobody is ever run over: people
 * leap aside, and as a last resort they are moved out of the vehicle's path.
 */
import * as THREE from 'three';
import type { Bystander, ColliderSpec, CrowdPoint, Doing, PeopleSystem, PersonAnim, PersonHandle, PersonKind, Quality, Team } from '../../core/contracts';
import { Emitter } from '../../core/events';
import { angleDiff, clamp, damp, dampAngle, headingOf } from '../../core/math';
import { Rng } from '../../core/rng';
import { G } from '../../gfx/globals';
import { CURB_H, type Layout, SIDEWALK_W } from '../../world/layout';
import { teamBias, terrainHeight } from '../../world/terrain';
import { buildRings, type Corner, type Ring, type RingPoint } from './paths';

type Mode = 'walk' | 'cross' | 'stay' | 'play' | 'visit' | 'dodge' | 'recover' | 'return';

interface Ped {
  h: PersonHandle;
  mode: Mode;
  /** What to go back to after an interruption. */
  duty: 'walk' | 'stay' | 'play' | 'visit';
  team: Team | null;
  ring: Ring | null;
  s: number;
  dir: number;
  off: number;
  pace: number;
  /** Post of people who stay put; where a visitor is heading and will turn to. */
  hx: number;
  hz: number;
  hh: number;
  anim: PersonAnim;
  tx: number;
  tz: number;
  to: Corner | null;
  t: number;
  /** Seconds left of a wave or cheer. */
  greet: number;
  /** Seconds before they have something new to say to the driver, and metres from which they say it. */
  quiet: number;
  reach: number;
  crossed: number;
  /** The statue a visitor came to see, who came along, and the seconds left at this spot. */
  statue: { x: number; z: number; r: number } | null;
  mate: Ped | null;
  stay: number;
}

/** A spot that comes alive while the player is around. */
interface Scene {
  x: number;
  z: number;
  r: number;
  when(): boolean;
  fill(): void;
  peds: Ped[];
}

const COUNT: Record<Quality, number> = { low: 26, medium: 46, high: 70, ultra: 92 };
const SPAWN_MIN = 35;
const SPAWN_MAX = 118;
const FORGET = 135;
/** Vehicle footprint plus a body. */
const HALF_W = 1.2;
const HALF_L = 2.15;

/** Who hangs around the places out of town, in each one's own frame: metres along its front and towards the road, and where they face. */
export const LOCALS: Record<string, [kind: PersonKind, x: number, z: number, face: number, anim: PersonAnim][]> = {
  aeroporto: [['worker', -14.6, 10.2, -0.3, 'idle'], ['tourist', -5.4, 11, 0.9, 'talk'], ['tourist', -4.5, 11.6, -2.2, 'wave'], ['elder', 6.2, 8.53, 0, 'sit']],
  cantagalo: [['vendor', -9.2, 13.6, 0.2, 'wave'], ['tourist', 8.6, 13.8, 0.4, 'idle'], ['kid', 16.6, 11.6, -0.5, 'cheer'], ['woman', 17.6, 12.2, -1.6, 'talk']],
  aninga: [['vendor', 8.9, -1.6, -2.03, 'idle'], ['man', 5.45, -2.1, 1.7, 'talk'], ['elder', -4.6, 4.6, 0.7, 'talk'], ['woman', -3.8, 5.3, -2.4, 'talk'], ['kid', 3, 5.6, 0.4, 'cheer']],
  parananema: [['vendor', 8.4, 4.95, 0, 'wave'], ['worker', 6.9, -3.75, 1.5, 'talk'], ['woman', 0.2, 0.2, 2.6, 'idle'], ['kid', -2.6, 5.2, 0.3, 'cheer']],
  macurany: [['vendor', 8.6, 1.9, 0, 'wave'], ['man', 4.2, 4.8, 3, 'idle'], ['elder', 0.4, 3.4, 0.9, 'talk'], ['woman', 1.3, 4, -2.2, 'talk'], ['kid', -9.6, 4.6, 0.5, 'cheer']],
};

/** Seconds somebody keeps quiet after speaking to the driver, and seconds between two shouts from a crowd. */
const SPOKEN = 45, CROWD_SPOKEN = 6;
/** Metres from which people speak up in town, and out where they stand well back from the road and a motocar is an event. */
const REACH = 8.5, FAR_REACH = 22;
const DOING: Partial<Record<PersonAnim, Doing>> = { walk: 'walk', carry: 'carry', talk: 'chat', sit: 'sit', dance: 'dance', cheer: 'dance', photo: 'photo', pose: 'photo', selfie: 'photo' };
/** These carry on with it while they talk; everybody else turns to the driver. */
const BUSY: readonly Doing[] = ['sit', 'dance', 'photo', 'play', 'cross'];

/** From this much festival on, the sidewalks of the avenue are packed with the parade crowd. */
const PARADE = 0.3;

const pt: RingPoint = { x: 0, z: 0, dx: 0, dz: 0, nx: 0, nz: 0 };
const evening = () => G.uNight.value > 0.35 || G.uFestival.value > 0.3;

export class Pedestrians {
  density = 1;
  readonly events = new Emitter<{ dodge: { who: PersonHandle; pos: THREE.Vector3; team: Team | null }; cheer: { who: PersonHandle; pos: THREE.Vector3; team: Team | null } }>();
  private readonly list: Ped[] = [];
  private readonly rings: Ring[];
  private readonly scenes: Scene[] = [];
  /** Crowds drawn by the graphics card: they cannot turn or wave at anybody, but they can shout. */
  private readonly crowds: { points: CrowdPoint[]; there: () => boolean; event: boolean }[] = [];
  private crowdQuiet = 0;
  private readonly rng: Rng;
  private readonly max: number;
  /** Where the player was last step; a jump means a teleport and a fresh cast. */
  private readonly last = new THREE.Vector3(1e9, 0, 0);
  private wasHonking = false;
  private honkT = 0;
  private spawnT = 0;
  private readonly ball: THREE.Mesh;
  private readonly bv = new THREE.Vector3();
  private readonly pitch: { x: number; z: number; w: number; d: number; y: number };
  /** Strip taken by the avenue and its sidewalks. */
  private readonly avenue = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };

  constructor(private layout: Layout, private people: PeopleSystem, quality: Quality, seed = 7) {
    this.rng = new Rng(seed);
    this.max = COUNT[quality];
    this.rings = buildRings(layout);
    for (const e of layout.edges) if (e.median) for (const [x, z] of e.pts) {
      const w = e.width / 2 + SIDEWALK_W, a = this.avenue;
      a.x0 = Math.min(a.x0, x - w);
      a.x1 = Math.max(a.x1, x + w);
      a.z0 = Math.min(a.z0, z);
      a.z1 = Math.max(a.z1, z);
    }
    const c = layout.place('campinho');
    this.pitch = { x: c.x, z: c.z, w: c.w, d: c.d, y: c.y + CURB_H };
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 2), new THREE.MeshStandardMaterial({ color: 0xf4efe2 }));
    this.ball.castShadow = true;
    this.ball.visible = false;
    people.group.add(this.ball);
    this.buildScenes();
  }

  // ---------------------------------------------------------------- casting

  private team(x: number): Team {
    return this.rng.next() < clamp(0.5 - teamBias(x) * 0.42, 0.06, 0.94) ? 'garantido' : 'caprichoso';
  }

  private kind(x: number, z: number): PersonKind {
    const r = this.rng, u = r.next();
    if (evening() && u < 0.4) return 'fan';
    if (z < 70 && Math.abs(x) < 220 && u < 0.24) return 'tourist';
    const v = r.next();
    return v < 0.33 ? 'man' : v < 0.68 ? 'woman' : v < 0.79 ? 'kid' : v < 0.89 ? 'elder' : v < 0.95 ? 'worker' : 'fan';
  }

  private add(x: number, z: number, heading: number, o: Partial<Ped> & { kind?: PersonKind; anim?: PersonAnim }): Ped {
    const r = this.rng, team = o.team ?? this.team(x);
    const kind = o.kind ?? this.kind(x, z);
    const h = this.people.spawn({ seed: r.int(1, 1e6), kind, team });
    h.pos.set(x, this.layout.groundAt(x, z).y, z);
    h.heading = heading;
    h.anim = o.anim ?? 'idle';
    const p: Ped = {
      h, mode: o.mode ?? 'stay', duty: o.duty ?? 'stay', team, ring: o.ring ?? null, s: o.s ?? 0, dir: o.dir ?? 1, off: o.off ?? 0,
      pace: (kind === 'elder' ? 0.72 : kind === 'kid' ? 1.05 : 1.28) * r.range(0.88, 1.14), hx: x, hz: z, hh: heading, anim: h.anim,
      tx: x, tz: z, to: null, t: r.range(0, 4), greet: 0, quiet: 0, reach: o.reach ?? REACH, crossed: 0, statue: o.statue ?? null, mate: null, stay: 0,
    };
    this.list.push(p);
    return p;
  }

  private drop(i: number) {
    const p = this.list[i];
    this.people.remove(p.h);
    // Whoever is left behind goes on alone.
    if (p.mate) Object.assign(p.mate, { mate: null, stay: 0 });
    for (const s of this.scenes) {
      const k = s.peds.indexOf(p);
      if (k >= 0) s.peds.splice(k, 1);
    }
    this.list[i] = this.list[this.list.length - 1];
    this.list.pop();
  }

  private buildScenes() {
    const r = this.rng;
    const scene = (x: number, z: number, radius: number, when: () => boolean, fill: (s: Scene) => void) => {
      const s: Scene = { x, z, r: radius, when, peds: [], fill: () => fill(s) };
      this.scenes.push(s);
    };
    const always = () => true;

    // A stall keeper in front of every eatery, market and depot.
    for (const p of this.layout.places) {
      if (!['food', 'market', 'ice', 'gasDepot', 'garage', 'fuel'].includes(p.kind)) continue;
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      const crew: PersonKind[] = p.kind === 'food' || p.kind === 'market' ? ['vendor', 'vendor'] : ['worker'];
      scene(p.x, p.z, 0, always, (s) => crew.forEach((kind, i) => {
        const a = (i ? 1 : -1) * p.w * 0.27, d = p.d / 2 + 1.1;
        s.peds.push(this.add(p.x + fx * d + fz * a, p.z + fz * d - fx * a, p.heading + r.range(-0.3, 0.3), { kind, anim: i ? 'talk' : 'idle' }));
      }));
    }

    for (const [id, crew] of Object.entries(LOCALS)) {
      const p = this.layout.place(id), fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      scene(p.x, p.z, 0, always, (s) => {
        for (const [kind, a, d, face, anim] of crew) s.peds.push(this.add(p.x + fz * a + fx * d, p.z - fx * a + fz * d, p.heading + face, { kind, anim, reach: FAR_REACH }));
      });
    }

    // Kick-about.
    const f = this.pitch;
    scene(f.x, f.z, 40, () => G.uNight.value < 0.75 && G.uRain.value < 0.5, (s) => {
      this.ball.position.set(f.x, f.y + 0.13, f.z);
      this.bv.set(2, 0, 1);
      for (let i = 0; i < 7; i++) {
        const x = f.x + r.range(-0.3, 0.3) * f.w, z = f.z + r.range(-0.3, 0.3) * f.d;
        s.peds.push(this.add(x, z, r.range(-3, 3), { kind: 'kid', mode: 'play', duty: 'play', team: i % 2 ? 'garantido' : 'caprichoso', anim: 'idle' }));
      }
    });

    // Rehearsals: rows of fans facing the street, outside both currais at any hour and along Av. Amazonas after dark.
    const troupe = (ring: Ring, s0: number, n: number, team: Team | null, when: () => boolean) => {
      const c = ring.at(s0, { ...pt });
      scene(c.x, c.z, 0, when, (s) => {
        for (let i = 0; i < n; i++) {
          const row = i % 2, q = ring.at(s0 + (Math.floor(i / 2) - (n / 2 - 1) / 2) * 1.15 + row * 0.55, pt);
          const off = row ? -0.55 : 0.75;
          s.peds.push(this.add(q.x + q.nx * off, q.z + q.nz * off, headingOf(q.nx, q.nz), { kind: 'fan', team: team ?? undefined, anim: i % 5 === 4 ? 'cheer' : 'dance' }));
        }
      });
    };
    for (const id of ['curral_garantido', 'curral_caprichoso']) {
      const p = this.layout.place(id);
      const ring = this.rings.find((q) => q.block.placeId === id);
      if (ring) troupe(ring, ring.nearest(p.stop.x, p.stop.z).s, 14, p.team ?? null, always);
    }
    for (const e of this.layout.edges) {
      if (!e.median) continue;
      const m = e.pts[Math.floor(e.pts.length / 2)];
      const near = this.rings.map((q) => ({ q, n: q.nearest(m[0], m[1]) })).filter((v) => v.n.d < 14);
      for (const { q, n } of near) troupe(q, n.s, 8, q.block.cx < 0 ? 'garantido' : 'caprichoso', () => evening() && G.uFestival.value <= PARADE);
    }
  }

  /**
   * Visitors of the boi in the forecourt of each curral: pass the colliders tagged 'statue'. Nobody lines up around it. They
   * drift about, chat, and take pictures of each other with the boi in the background.
   */
  useStatues(colliders: readonly ColliderSpec[]) {
    const r = this.rng;
    for (const c of colliders) {
      if (c.kind !== 'cyl' || c.tag !== 'statue') continue;
      const [x, , z] = c.pos, statue = { x, z, r: c.r + 0.5 }, team: Team = x < 0 ? 'garantido' : 'caprichoso';
      const s: Scene = {
        x, z, r: 12, peds: [], when: () => true,
        fill: () => {
          const come = (kind: PersonKind) => {
            const p = this.add(x, z, r.range(-3, 3), { kind, team, mode: 'visit', duty: 'visit', statue });
            s.peds.push(p);
            return p;
          };
          const arrive = (p: Ped) => {
            this.roam(p);
            for (const q of [p, p.mate]) q?.h.pos.set(q.hx, this.layout.groundAt(q.hx, q.hz).y, q.hz);
          };
          const couples = this.max < 60 ? 2 : 3;
          for (let i = 0; i < couples; i++) {
            const model = come(r.pick(['fan', 'woman', 'tourist'])), friend = come(r.pick(['tourist', 'man', 'fan']));
            model.mate = friend;
            friend.mate = model;
            arrive(model);
          }
          for (const kind of (['kid', 'fan', 'tourist', 'kid', 'woman', 'fan', 'man', 'elder'] as const).slice(0, clamp(this.max / 8, 4, 8))) arrive(come(kind));
        },
      };
      // First in line: a curral is never empty, however crowded the street.
      this.scenes.unshift(s);
    }
  }

  /** Sends a visitor, and whoever came along, to another spot of the forecourt. */
  private roam(p: Ped) {
    const taken = this.list.filter((q) => q.statue === p.statue && q !== p && q !== p.mate);
    for (let tries = 0; tries < 6; tries++) {
      this.choose(p);
      if (taken.every((q) => [p, p.mate].every((o) => !o || Math.hypot(o.hx - q.hx, o.hz - q.hz) > 1))) break;
    }
  }

  private choose(p: Ped) {
    const r = this.rng, { x, z, r: edge } = p.statue!, { mate } = p;
    /** Open ground at an angle and a distance: the hall begins behind the boi, the gate is in front of it. */
    const at = (a: number, d: number): [number, number] => [x + Math.sin(a) * d, z + clamp(Math.cos(a) * d, -11.5, 9.5)];
    const send = (q: Ped, [sx, sz]: [number, number], heading: number, anim: PersonAnim, stay: number) => {
      q.hx = sx;
      q.hz = sz;
      q.hh = heading;
      q.anim = anim;
      q.stay = stay;
      q.t = 0;
    };
    const here = Math.atan2(p.h.pos.x - x, p.h.pos.z - z), linger = r.range(6, 13), u = r.next();
    if (mate) {
      // One of the two decides when to move on.
      const a = here + r.range(-1, 1);
      if (u < 0.3) {
        const [sx, sz] = at(a, r.range(7, 11)), b = r.range(-3, 3);
        send(p, [sx, sz], b, 'talk', linger);
        send(mate, [sx + Math.sin(b) * 0.9, sz + Math.cos(b) * 0.9], b + Math.PI, 'talk', Infinity);
        return;
      }
      // Back to the boi, face to the camera.
      const d = edge + r.range(0.7, 1.4), me = at(a, d), lens = at(a + r.range(-0.12, 0.12), d + r.range(3, 4)), h = headingOf(lens[0] - me[0], lens[1] - me[1]);
      send(p, me, h, 'pose', linger);
      send(mate, lens, h + Math.PI, 'photo', Infinity);
      return;
    }
    const a = here + r.range(-1.9, 1.9);
    if (p.h.look.kind === 'kid') send(p, at(a, r.range(6.5, 12)), r.range(-3, 3), 'idle', r.range(0.2, 2.5));
    else if (u < 0.2) send(p, at(a, r.range(6.2, 8)), a + r.range(-0.4, 0.4), 'selfie', linger);
    else if (u < 0.36) send(p, at(a, r.range(9.5, 12)), a + Math.PI, 'photo', linger);
    else send(p, at(a, r.range(6.5, 12.5)), a + r.range(-1.7, 1.7), 'idle', r.range(1, 6));
  }

  /** Seats people on street benches: pass the colliders tagged 'bench'. Without a rotation they face the river. */
  useBenches(colliders: readonly ColliderSpec[]) {
    for (const c of colliders) {
      if (c.kind !== 'box' || c.tag !== 'bench' || !this.rng.chance(0.4)) continue;
      const [x, cy, z] = c.pos, y = cy - c.half[1], face = c.rotY ?? Math.PI;
      const n = this.rng.chance(0.45) ? 2 : 1;
      const s: Scene = {
        x, z, r: 0, peds: [], when: () => G.uRain.value < 0.6,
        fill: () => {
          for (let i = 0; i < n; i++) {
            const a = n > 1 ? (i ? 0.36 : -0.36) : this.rng.range(-0.35, 0.35);
            const p = this.add(x + Math.cos(face) * a + Math.sin(face) * 0.03, z - Math.sin(face) * a + Math.cos(face) * 0.03, face, { anim: 'sit' });
            p.h.pos.y = y;
            s.peds.push(p);
          }
        },
      };
      this.scenes.push(s);
    }
  }

  /** People drawn as a crowd who speak up like anybody else. `there`: they have all turned up. */
  useCrowd(points: CrowdPoint[], there: () => boolean, event = false) {
    this.crowds.push({ points, there, event });
  }

  // ---------------------------------------------------------------- population

  /** True where the parade crowd stands: nobody strolls through it. */
  private packed(x: number, z: number) {
    const a = this.avenue;
    return G.uFestival.value > PARADE && x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1;
  }

  private populate(px: number, pz: number, vx: number, vz: number, first: boolean) {
    for (const s of this.scenes) {
      const d = Math.hypot(s.x - px, s.z - pz);
      if (s.peds.length) {
        if (d < FORGET + s.r && s.when()) continue;
        if (d < 60) continue;
        for (let i = this.list.length - 1; i >= 0; i--) if (s.peds.includes(this.list[i])) this.drop(i);
      } else if (s.when() && d < SPAWN_MAX && (first || d > SPAWN_MIN + s.r) && this.list.length < this.max * 1.35) s.fill();
    }
    const want = Math.round(this.max * clamp(this.density, 0, 1.4));
    let budget = first ? want : 2;
    const v = Math.hypot(vx, vz) || 1;
    for (let tries = 0; tries < budget * 14 && this.list.length < want; tries++) {
      const ring = this.rng.pick(this.rings);
      const b = ring.block.bb;
      const dx = Math.max(b[0] - px, 0, px - b[2]), dz = Math.max(b[1] - pz, 0, pz - b[3]);
      if (dx * dx + dz * dz > SPAWN_MAX * SPAWN_MAX) continue;
      const s = this.rng.range(0, ring.length);
      const q = ring.at(s, pt);
      const ex = q.x - px, ez = q.z - pz, d = Math.hypot(ex, ez);
      if (d > SPAWN_MAX || d < (first ? 9 : SPAWN_MIN) || this.packed(q.x, q.z)) continue;
      // Most of the cast stays within a block or so, where it can be seen.
      if (d > 70 && this.rng.chance(0.6)) continue;
      // Pop up behind the camera, or far enough ahead not to be noticed.
      if (!first && d < 80 && (ex * vx + ez * vz) / (d * v) > 0.1) continue;
      this.rng.chance(0.27) ? this.chat(ring, s) : this.walker(ring, s);
      if (--budget <= 0) break;
    }
  }

  private walker(ring: Ring, s: number) {
    const r = this.rng, dir = r.sign();
    const off = dir * 0.35 + r.range(-0.3, 0.3);
    const q = ring.at(s, pt);
    const p = this.add(q.x + q.nx * off, q.z + q.nz * off, headingOf(q.dx * dir, q.dz * dir), { mode: 'walk', duty: 'walk', ring, s, dir, off });
    if (r.chance(0.07) && p.h.look.kind !== 'elder' && p.h.look.kind !== 'kid') p.anim = 'carry';
    else p.anim = 'walk';
  }

  private chat(ring: Ring, s: number) {
    const r = this.rng, n = r.int(2, 4);
    const q = ring.at(s, pt);
    const cx = q.x - q.nx * 0.25, cz = q.z - q.nz * 0.25, a0 = r.range(0, 6), rad = 0.42 + n * 0.07;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2 + r.range(-0.2, 0.2);
      this.add(cx + Math.sin(a) * rad, cz + Math.cos(a) * rad, a + Math.PI, { anim: i === n - 1 && r.chance(0.4) ? 'idle' : 'talk' });
    }
  }

  clearAround(x: number, z: number, r: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i].h.pos;
      if (Math.hypot(p.x - x, p.z - z) < r) this.drop(i);
    }
  }

  // ---------------------------------------------------------------- small talk

  private bystander(p: Ped): Bystander {
    const strolling = p.mode === 'visit' && p.h.speed > 0;
    return { who: p.h, team: p.team, doing: p.mode === 'play' || p.mode === 'cross' ? p.mode : strolling ? 'walk' : (DOING[p.anim] ?? 'stand') };
  }

  private spectator(c: CrowdPoint): Bystander {
    const team = c.team ?? null;
    return { team, doing: 'dance', who: { id: -1, look: { seed: 0, kind: 'fan', team }, pos: new THREE.Vector3(c.x, c.y, c.z), heading: c.heading, anim: 'cheer', speed: 0, visible: true, matrix: null } };
  }

  /**
   * Whoever the driver is closing in on and has not spoken lately. They turn towards the motocar and then have nothing to
   * add for a while. The faster it goes the further ahead, or it would be gone before anybody opens their mouth. `wide` is
   * how many metres the picture shows to either side for each metre ahead.
   */
  engage(pos: THREE.Vector3, heading: number, speed: number, wide: number): Bystander | null {
    const fx = Math.sin(heading), fz = Math.cos(heading), v = Math.abs(speed);
    let near = Infinity;
    const closer = (x: number, z: number, reach = REACH) => {
      const rx = x - pos.x, rz = z - pos.z, d = Math.hypot(rx, rz);
      if (d >= Math.min(near, reach + v * 0.8)) return false;
      // In front of the lens, which hangs a few metres behind the motocar.
      const ahead = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx);
      if (ahead < v * 0.45 - 1 || side > (ahead + 5) * Math.min(wide, 0.9) || side > reach + 1.5) return false;
      near = d;
      return true;
    };
    let best: Ped | null = null;
    for (const p of this.list) if (p.quiet <= 0 && p.mode !== 'dodge' && p.mode !== 'recover' && p.mode !== 'return' && closer(p.h.pos.x, p.h.pos.z, p.reach)) best = p;
    if (!best) {
      if (this.crowdQuiet > 0) return null;
      let c: CrowdPoint | null = null;
      // A call from the gathering carries past the trestles to the approaching driver.
      for (const k of this.crowds) if (k.there()) for (const q of k.points) if (closer(q.x, q.z, k.event ? 18 : REACH)) c = q;
      if (!c) return null;
      this.crowdQuiet = CROWD_SPOKEN;
      return this.spectator(c);
    }
    best.quiet = SPOKEN;
    const said = this.bystander(best);
    if (!BUSY.includes(said.doing)) {
      best.greet = 2.2;
      best.h.anim = this.rng.chance(0.5) ? 'wave' : 'talk';
      best.tx = pos.x;
      best.tz = pos.z;
    }
    return said;
  }

  /** Whoever stands closest to where something just happened. */
  witness(x: number, z: number, r: number): Bystander | null {
    let best: Ped | null = null;
    for (const p of this.list) {
      const d = Math.hypot(p.h.pos.x - x, p.h.pos.z - z);
      if (d < r) {
        best = p;
        r = d;
      }
    }
    return best && this.bystander(best);
  }

  // ---------------------------------------------------------------- behaviour

  step(dt: number, player: { pos: THREE.Vector3; vel: THREE.Vector3; honking: boolean }) {
    const { pos, vel } = player;
    if (Math.hypot(pos.x - this.last.x, pos.z - this.last.z) > 45) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const q = this.list[i].h.pos;
        if (Math.hypot(q.x - pos.x, q.z - pos.z) > SPAWN_MAX) this.drop(i);
      }
      this.populate(pos.x, pos.z, vel.x, vel.z, true);
    }
    this.last.copy(pos);
    this.crowdQuiet -= dt;
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 0.25;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const p = this.list[i];
        if (!this.scenes.some((s) => s.peds.includes(p)) && Math.hypot(p.h.pos.x - pos.x, p.h.pos.z - pos.z) > FORGET) this.drop(i);
      }
      this.populate(pos.x, pos.z, vel.x, vel.z, false);
    }

    this.honkT -= dt;
    if (player.honking && (!this.wasHonking || this.honkT <= 0)) this.honk(pos);
    this.wasHonking = player.honking;
    this.kickabout(dt);

    const speed = Math.hypot(vel.x, vel.z);
    const ux = speed > 0.1 ? vel.x / speed : 0, uz = speed > 0.1 ? vel.z / speed : 0;
    for (const p of this.list) {
      const rx = p.h.pos.x - pos.x, rz = p.h.pos.z - pos.z;
      const d2 = rx * rx + rz * rz;
      if (d2 < 900 && speed > 3 && p.mode !== 'dodge') {
        const along = rx * ux + rz * uz, side = rx * uz - rz * ux;
        if (along > -1 && along / speed < 1.05 && Math.abs(side) < 1.55) this.leap(p, side, ux, uz, along / speed);
      }
      this.move(p, dt);
      if (d2 < 36) this.keepClear(p, pos, speed, ux, uz);
    }
  }

  private leap(p: Ped, side: number, ux: number, uz: number, time: number) {
    // Away from the centre line of the vehicle; into the road only when a wall is in the way.
    let k = side >= 0 ? 1 : -1;
    const reach = 2.5 - Math.abs(side) * 0.4;
    const free = (sign: number) => {
      const zone = this.layout.groundAt(p.h.pos.x + uz * sign * reach, p.h.pos.z - ux * sign * reach).zone;
      return zone !== 'yard' || p.duty === 'play';
    };
    if (!free(k) && Math.abs(side) < 0.6 && time > 0.4 && free(-k)) k = -k;
    p.tx = p.h.pos.x + uz * k * reach + ux * 0.6;
    p.tz = p.h.pos.z - ux * k * reach + uz * 0.6;
    p.mode = 'dodge';
    p.t = 0;
    p.greet = 0;
    p.to = null;
    p.h.anim = 'panic';
    p.h.speed = clamp(reach / Math.max(0.18, time * 0.75), 4.6, 9.5);
    p.h.heading = headingOf(p.tx - p.h.pos.x, p.tz - p.h.pos.z);
    this.events.emit('dodge', { who: p.h, pos: p.h.pos, team: p.team });
  }

  /** Hard guarantee: a body never overlaps the vehicle's box. */
  private keepClear(p: Ped, pos: THREE.Vector3, speed: number, ux: number, uz: number) {
    const rx = p.h.pos.x - pos.x, rz = p.h.pos.z - pos.z;
    if (speed < 0.6) {
      const d = Math.hypot(rx, rz);
      if (d < 1.55 && d > 1e-3) {
        p.h.pos.x = pos.x + (rx / d) * 1.55;
        p.h.pos.z = pos.z + (rz / d) * 1.55;
      }
      return;
    }
    const along = rx * ux + rz * uz, side = rx * uz - rz * ux;
    if (Math.abs(along) > HALF_L || Math.abs(side) > HALF_W) return;
    const push = (side >= 0 ? HALF_W : -HALF_W) - side;
    p.h.pos.x += uz * push;
    p.h.pos.z -= ux * push;
  }

  private honk(pos: THREE.Vector3) {
    this.honkT = 1.7;
    let shouts = 0;
    if (this.layout.streetEvent && this.crowdQuiet <= 0) {
      let closest: CrowdPoint | undefined, distance = 24;
      for (const k of this.crowds) if (k.event && k.there()) for (const q of k.points) {
        const d = Math.hypot(q.x - pos.x, q.z - pos.z);
        if (d < distance) { closest = q; distance = d; }
      }
      if (closest) {
        const { who, team } = this.spectator(closest);
        this.events.emit('cheer', { who, team, pos: who.pos });
        this.crowdQuiet = CROWD_SPOKEN;
        shouts++;
      }
    }
    for (const p of this.list) {
      const dx = pos.x - p.h.pos.x, dz = pos.z - p.h.pos.z;
      if (dx * dx + dz * dz > 24 * 24 || p.greet > 0 || p.mode === 'dodge' || p.mode === 'recover' || p.mode === 'cross') continue;
      const fan = p.h.look.kind === 'fan';
      if (!fan && this.rng.chance(0.3)) continue;
      p.greet = this.rng.range(1.5, 2.8);
      if (p.duty !== 'stay' && p.duty !== 'visit') p.hh = p.h.heading;
      p.h.anim = fan || this.rng.chance(0.25) ? 'cheer' : 'wave';
      if (shouts++ < 3) this.events.emit('cheer', { who: p.h, pos: p.h.pos, team: p.team });
      p.tx = pos.x;
      p.tz = pos.z;
    }
  }

  private go(p: Ped, x: number, z: number, speed: number, dt: number, anim: PersonAnim): boolean {
    const dx = x - p.h.pos.x, dz = z - p.h.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.12) return true;
    const st = Math.min(speed * dt, d);
    p.h.pos.x += (dx / d) * st;
    p.h.pos.z += (dz / d) * st;
    p.h.heading = dampAngle(p.h.heading, headingOf(dx, dz), 9, dt);
    p.h.speed = speed;
    p.h.anim = anim;
    return false;
  }

  private settle(p: Ped, dt: number, rate = 12) {
    p.h.pos.y = damp(p.h.pos.y, this.layout.groundAt(p.h.pos.x, p.h.pos.z).y, rate, dt);
  }

  private move(p: Ped, dt: number) {
    const h = p.h, r = this.rng;
    p.t += dt;
    p.crossed -= dt;
    p.quiet -= dt;
    if (p.greet > 0) {
      p.greet -= dt;
      h.speed = 0;
      h.heading = dampAngle(h.heading, headingOf(p.tx - h.pos.x, p.tz - h.pos.z), 7, dt);
      return;
    }
    switch (p.mode) {
      case 'walk': {
        const ring = p.ring!;
        const before = p.s;
        p.s = ring.wrap(p.s + p.dir * p.pace * dt);
        if (p.crossed <= 0) for (const c of ring.corners) {
          if ((before - c.s) * (p.s - c.s) > 0 || Math.abs(before - c.s) > 2) continue;
          p.crossed = 6;
          if (!r.chance(0.42)) continue;
          const to = r.pick(c.links);
          if (this.packed(to.x, to.z)) continue;
          p.to = to;
          p.mode = 'cross';
          break;
        }
        const q = ring.at(p.s, pt);
        const x = q.x + q.nx * p.off, z = q.z + q.nz * p.off;
        if (this.packed(x, z) && !this.packed(h.pos.x, h.pos.z)) {
          p.dir = -p.dir;
          p.s = before;
          break;
        }
        // The offset path cuts corners smoothly instead of snapping to each vertex.
        h.pos.x = damp(h.pos.x, x, 10, dt);
        h.pos.z = damp(h.pos.z, z, 10, dt);
        h.pos.y = terrainHeight(h.pos.x, h.pos.z) + CURB_H;
        h.heading = dampAngle(h.heading, headingOf(q.dx * p.dir, q.dz * p.dir), 6, dt);
        h.speed = p.pace;
        h.anim = p.anim;
        break;
      }
      case 'cross': {
        const c = p.to!;
        this.settle(p, dt);
        if (!this.go(p, c.x, c.z, p.pace * 1.15, dt, p.anim)) break;
        p.ring = c.ring;
        p.s = c.s;
        p.dir = r.sign();
        p.off = p.dir * 0.35 + r.range(-0.3, 0.3);
        p.to = null;
        p.crossed = 14;
        p.mode = 'walk';
        break;
      }
      case 'stay':
        h.speed = 0;
        h.anim = p.anim;
        if (Math.abs(angleDiff(h.heading, p.hh)) > 0.02) h.heading = dampAngle(h.heading, p.hh, 4, dt);
        break;
      case 'play':
        this.play(p, dt);
        break;
      case 'visit':
        this.visit(p, dt);
        break;
      case 'dodge':
        this.settle(p, dt, 18);
        if (this.go(p, p.tx, p.tz, h.speed, dt, 'panic') || p.t > 1.1) {
          p.mode = 'recover';
          p.t = 0;
          h.speed = 0;
        }
        break;
      case 'recover':
        // Catch your breath, then tell the driver what you think.
        this.settle(p, dt);
        h.anim = p.t < 0.7 ? 'panic' : 'talk';
        if (p.t > 2.6) {
          p.mode = 'return';
          p.t = 0;
        }
        break;
      case 'return': {
        this.settle(p, dt);
        if (p.duty === 'walk') {
          const n = p.ring!.nearest(h.pos.x, h.pos.z);
          const q = p.ring!.at(n.s, pt);
          if (this.go(p, q.x + q.nx * p.off, q.z + q.nz * p.off, p.pace, dt, 'walk') || n.d < Math.abs(p.off) + 0.15) {
            p.s = n.s;
            p.mode = 'walk';
          }
        } else if (p.duty === 'play' || p.duty === 'visit') p.mode = p.duty;
        else if (this.go(p, p.hx, p.hz, p.pace, dt, 'walk') || p.t > 20) p.mode = 'stay';
        break;
      }
    }
  }

  private visit(p: Ped, dt: number) {
    const h = p.h, { x, z, r } = p.statue!;
    this.settle(p, dt);
    // Walk round the pedestal when it is in the way.
    const ax = h.pos.x - x, az = h.pos.z - z, dx = p.hx - h.pos.x, dz = p.hz - h.pos.z;
    const k = clamp(-(ax * dx + az * dz) / (dx * dx + dz * dz || 1));
    let tx = p.hx, tz = p.hz;
    if (Math.hypot(ax + dx * k, az + dz * k) < r) {
      const a = Math.atan2(ax, az), b = a + Math.sign(angleDiff(a, Math.atan2(p.hx - x, p.hz - z))) * 0.5;
      tx = x + Math.sin(b) * (r + 0.6);
      tz = z + Math.cos(b) * (r + 0.6);
    }
    const kid = h.look.kind === 'kid';
    if (this.go(p, tx, tz, kid ? 2.7 : p.pace, dt, kid ? 'run' : 'walk')) {
      h.speed = 0;
      h.anim = p.anim;
      h.heading = dampAngle(h.heading, p.hh, 5, dt);
      p.stay -= dt;
    }
    // Moves on when done, or when something keeps the way blocked.
    if (p.stay <= 0 || (p.t > 30 && p.stay < Infinity)) this.roam(p);
  }

  // ---------------------------------------------------------------- football

  private chaser: Ped | null = null;

  private kickabout(dt: number) {
    const f = this.pitch, b = this.ball.position;
    let best = Infinity;
    this.chaser = null;
    for (const p of this.list) {
      if (p.mode !== 'play') continue;
      const d = Math.hypot(p.h.pos.x - b.x, p.h.pos.z - b.z);
      if (d < best) {
        best = d;
        this.chaser = p;
      }
    }
    this.ball.visible = !!this.chaser;
    if (!this.chaser) return;
    const drag = Math.exp(-0.75 * dt);
    this.bv.x *= drag;
    this.bv.z *= drag;
    this.bv.y -= 9.8 * dt;
    b.addScaledVector(this.bv, dt);
    const floor = terrainHeight(b.x, b.z) + CURB_H + 0.13;
    if (b.y < floor) {
      b.y = floor;
      this.bv.y = this.bv.y < -1 ? -this.bv.y * 0.55 : 0;
    }
    if (Math.abs(b.x - f.x) > f.w * 0.42) this.bv.x = -Math.sign(b.x - f.x) * Math.max(2, Math.abs(this.bv.x) * 0.6);
    if (Math.abs(b.z - f.z) > f.d * 0.4) this.bv.z = -Math.sign(b.z - f.z) * Math.max(2, Math.abs(this.bv.z) * 0.6);
    this.ball.rotation.x += this.bv.z * dt * 7;
    this.ball.rotation.z -= this.bv.x * dt * 7;
    if (best < 0.55 && this.bv.lengthSq() < 30) {
      const a = this.rng.range(0, Math.PI * 2), k = this.rng.range(5, 9);
      const tx = f.x + Math.sin(a) * f.w * 0.3 - b.x, tz = f.z + Math.cos(a) * f.d * 0.3 - b.z, l = Math.hypot(tx, tz) || 1;
      this.bv.set((tx / l) * k, this.rng.range(0.5, 3.4), (tz / l) * k);
    }
  }

  private play(p: Ped, dt: number) {
    const f = this.pitch, b = this.ball.position, h = p.h;
    if (p === this.chaser) this.go(p, b.x, b.z, 3.9, dt, 'run');
    else {
      // Everybody else drifts between their own patch and the ball.
      const x = f.x + (p.hx - f.x) * 0.75 + (b.x - f.x) * 0.3, z = f.z + (p.hz - f.z) * 0.75 + (b.z - f.z) * 0.3;
      const d = Math.hypot(x - h.pos.x, z - h.pos.z);
      if (d > 1.6 || (d > 0.5 && h.speed > 0)) this.go(p, x, z, d > 4 ? 3.2 : 1.7, dt, d > 4 ? 'run' : 'walk');
      else {
        h.speed = 0;
        h.anim = 'idle';
        h.heading = dampAngle(h.heading, headingOf(b.x - h.pos.x, b.z - h.pos.z), 5, dt);
      }
    }
    h.pos.y = terrainHeight(h.pos.x, h.pos.z) + CURB_H;
  }
}
