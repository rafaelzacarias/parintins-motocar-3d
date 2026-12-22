/**
 * Everybody in town. Individuals share two instanced meshes (close-up and distant model); each person is a record of
 * 40 floats (matrix, clip phases, body shape, part bits, packed colours) and all posing happens in the vertex shader.
 *
 * Placement: `pos` is the ground under the feet, also for 'sit' (a bench 0.44 m high is assumed). With `matrix` set the
 * origin is the seat surface under the hips for 'sit', 'hold', 'wave', 'cheer' and 'panic', and the feet for the rest.
 */
import * as THREE from 'three';
import type { CrowdHandle, CrowdPoint, FrameCtx, PeopleSystem, PersonAnim, PersonHandle, PersonLook, Quality } from '../../core/contracts';
import { angleDiff, clamp, damp, headingOf } from '../../core/math';
import { hash } from '../../core/rng';
import { body } from './body';
import { CLIP_ID, CLIP_LIST, type ClipName } from './clips';
import { Crowd } from './crowd';
import { head } from './head';
import { design, type Design } from './looks';
import { peopleMaterials } from './material';
import { P } from './parts';
import { props } from './props';
import { RIG } from './rig';
import { buildGeometry, type Sculpt } from './sculpt';

const FLOATS = 40;
const POOL = 256;

/** Radius of the detailed model, of shadows, and of everything. */
const NEAR: Record<Quality, number> = { low: 12, medium: 18, high: 25, ultra: 45 };
const SHADOW: Record<Quality, number> = { low: 22, medium: 38, high: 55, ultra: 85 };
const FAR: Record<Quality, number> = { low: 95, medium: 125, high: 160, ultra: 220 };

const hiBit = (p: number) => 1 << (p - 24);
const PROPS = hiBit(P.pompoms) | hiBit(P.flag) | hiBit(P.cane);
const PHONE = hiBit(P.phone);
const BOX = hiBit(P.box);
const FLAG_ARM = CLIP_ID.flagArm;
/** Clips whose hands are busy: what they hide and what they add. */
const HANDS = new Map<number, [hide: number, show: number]>();
for (const [n, hide, show] of [
  ['idlePhone', PROPS, PHONE], ['idlePhoto', PROPS, PHONE], ['carryStand', PROPS, BOX], ['carryWalk', PROPS, BOX],
  ['sitA', PROPS, 0], ['sitB', PROPS, 0], ['holdA', PROPS, 0], ['holdB', PROPS, 0], ['ridePanic', PROPS, 0], ['panicStand', PROPS, 0], ['panicRun', PROPS, 0],
  ['talkC', hiBit(P.flag) | hiBit(P.pompoms), 0], ['idleC', hiBit(P.flag) | hiBit(P.pompoms), 0],
] as [ClipName, number, number][]) HANDS.set(CLIP_ID[n], [hide, show]);

class Person implements PersonHandle {
  look: PersonLook = { seed: 0 };
  pos = new THREE.Vector3();
  heading = 0;
  anim: PersonAnim = 'idle';
  speed = 0;
  visible = true;
  matrix: THREE.Matrix4 | null = null;
  d!: Design;
  slot = 0;
  /** Current clip and phase, the clip being faded in, and the fade (0 = settled). */
  a = -1;
  pa = 0;
  b = 0;
  pb = 0;
  k = 0;
  fade = 0.3;
  yaw = 0;
  pitch = 0;
  gaze = 0;
  /** Per-person constants in 0..1. */
  r1 = 0;
  r2 = 0;
  near = false;
  constructor(readonly id: number) {}
}

/** One instanced draw: a model plus the list of data rows to draw it with. */
class Batch {
  readonly mesh: THREE.Mesh;
  private rows = new THREE.InstancedBufferAttribute(new Float32Array(POOL), 1);
  private geo = new THREE.InstancedBufferGeometry();
  private n = 0;

  /** @param caster exists only for the shadow pass, so close-ups can cast the cheap model's shadow. */
  constructor(base: THREE.InstancedBufferGeometry, mats: ReturnType<typeof peopleMaterials>, caster: boolean, name: string) {
    const g = this.geo;
    g.setIndex(base.getIndex());
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.getAttribute(k));
    g.setAttribute('iRow', this.rows.setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    const m = (this.mesh = new THREE.Mesh(g, mats.main));
    m.name = name;
    m.customDepthMaterial = mats.depth;
    m.castShadow = caster;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.raycast = () => {};
    if (caster) {
      m.onBeforeShadow = () => { g.instanceCount = this.n; };
      m.onBeforeRender = () => { g.instanceCount = 0; };
    }
  }

  clear() {
    this.n = 0;
  }

  add(row: number) {
    this.rows.array[this.n++] = row;
  }

  flush() {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.rows.needsUpdate = this.n > 0;
  }
}

const everyone = (s: Sculpt) => {
  body(s);
  head(s);
  props(s);
};
let models: [THREE.InstancedBufferGeometry, THREE.InstancedBufferGeometry] | null = null;

const frustum = new THREE.Frustum();
const pv = new THREE.Matrix4();
const ball = new THREE.Sphere();

class People implements PeopleSystem {
  readonly group = new THREE.Group();
  private list: Person[] = [];
  private free: Person[] = [];
  private crowds: Crowd[] = [];
  private near: Batch;
  private far: Batch;
  private caster: Batch;
  /** One row per drawn person, rewritten every frame. */
  private data = new Float32Array(POOL * FLOATS);
  private tex = new THREE.DataTexture(this.data, FLOATS / 4, POOL, THREE.RGBAFormat, THREE.FloatType);
  private rows = 0;
  private ids = 0;

  constructor(private quality: Quality) {
    this.group.name = 'people';
    models ??= [buildGeometry(everyone, 0.82, true), buildGeometry(everyone, 0.34, false)];
    const mats = peopleMaterials(this.tex);
    this.near = new Batch(models[0], mats, false, 'people-near');
    this.far = new Batch(models[1], mats, false, 'people-far');
    this.caster = new Batch(models[1], mats, true, 'people-shadow');
    this.group.add(this.near.mesh, this.far.mesh, this.caster.mesh);
  }

  spawn(look: PersonLook): PersonHandle {
    const p = this.free.pop() ?? new Person(++this.ids);
    p.look = look;
    p.d = design(look);
    p.pos.set(0, 0, 0);
    p.heading = p.speed = p.k = p.yaw = p.pitch = p.gaze = 0;
    p.anim = 'idle';
    p.visible = true;
    p.matrix = null;
    p.a = -1;
    p.near = false;
    p.r1 = hash(look.seed, 11.3);
    p.r2 = hash(look.seed, 47.9);
    p.slot = this.list.push(p) - 1;
    return p;
  }

  remove(h: PersonHandle) {
    const p = h as Person;
    if (this.list[p.slot] !== p) return;
    const last = this.list.pop()!;
    if (last !== p) {
      this.list[p.slot] = last;
      last.slot = p.slot;
    }
    this.free.push(p);
  }

  addCrowd(points: CrowdPoint[], opts: { seated?: boolean } = {}): CrowdHandle {
    const c = new Crowd(points, !!opts.seated, this.quality);
    this.crowds.push(c);
    this.group.add(c.group);
    return c;
  }

  private clip(p: Person, time: number): number {
    const d = p.d;
    const pick = (l: readonly ClipName[], every: number) => l[Math.floor(hash(p.r1, Math.floor(time / every + p.r2 * 9)) * l.length)];
    if (p.matrix) {
      if (p.anim === 'sit' || p.anim === 'hold') return CLIP_ID[d.hold];
      if (p.anim === 'panic') return CLIP_ID.ridePanic;
      if (p.anim === 'cheer' || p.anim === 'wave') return CLIP_ID.rideCheer;
    }
    switch (p.anim) {
      case 'walk': return p.speed > 0.08 ? CLIP_ID[d.walk] : CLIP_ID[pick(d.idle, 14)];
      case 'run': return p.speed > 0.4 ? CLIP_ID.run : CLIP_ID.idleA;
      case 'sit': return CLIP_ID[d.sit];
      case 'hold': return CLIP_ID[d.hold];
      case 'wave': return CLIP_ID[pick(d.wave, 5)];
      case 'cheer': return CLIP_ID[pick(d.cheer, 6)];
      case 'dance': return CLIP_ID[d.dance];
      case 'talk': return CLIP_ID[pick(d.talk, 7)];
      case 'panic': return p.speed > 0.6 ? CLIP_ID.panicRun : CLIP_ID.panicStand;
      case 'carry': return p.speed > 0.08 ? CLIP_ID.carryWalk : CLIP_ID.carryStand;
      default: return CLIP_ID[pick(d.idle, 14)];
    }
  }

  private phase(p: Person, c: number, ph: number, dt: number, time: number): number {
    const def = CLIP_LIST[c];
    if (def.beat) ph = time / def.dur + p.r1 * 0.035;
    else ph += dt * (def.stride ? p.speed / (def.stride * p.d.scale * p.d.legs) : (0.93 + p.r1 * 0.14) / def.dur);
    return ph - Math.floor(ph);
  }

  update(ctx: FrameCtx) {
    const { camera, dt, time } = ctx;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.near.clear();
    this.far.clear();
    this.caster.clear();
    this.rows = 0;
    const nearD = NEAR[this.quality], farD = FAR[this.quality], shadowD = SHADOW[this.quality];
    for (const p of this.list) {
      this.animate(p, dt, time, ctx.player);
      if (!p.visible) continue;
      if (p.matrix) ball.center.setFromMatrixPosition(p.matrix);
      else ball.center.copy(p.pos).y += 0.9 * p.d.scale;
      const dist = ball.center.distanceTo(camera.position);
      if (dist > farD) continue;
      // The margin keeps shadows of people just outside the frame.
      ball.radius = 3;
      if (!frustum.intersectsSphere(ball)) continue;
      p.near = dist < nearD * (p.near ? 1.08 : 1);
      if (this.rows >= POOL) continue;
      (p.near ? this.near : this.far).add(this.rows);
      if (dist < shadowD) this.caster.add(this.rows);
      this.write(p, this.rows++, time);
    }
    this.tex.needsUpdate = this.rows > 0;
    this.near.flush();
    this.far.flush();
    this.caster.flush();
    for (const c of this.crowds) c.update(ctx);
  }

  private animate(p: Person, dt: number, time: number, player: THREE.Vector3) {
    const want = this.clip(p, time);
    if (p.a < 0) {
      p.a = want;
      p.pa = p.r1;
    }
    p.pa = this.phase(p, p.a, p.pa, dt, time);
    if (p.k > 0) {
      p.pb = this.phase(p, p.b, p.pb, dt, time);
      p.k += dt / p.fade;
      if (p.k >= 1) {
        p.a = p.b;
        p.pa = p.pb;
        p.k = 0;
      }
    }
    // One fade at a time: a change of mind waits for the running fade, so poses never pop.
    if (p.k === 0 && want !== p.a) {
      p.b = want;
      p.pb = CLIP_LIST[want].stride ? p.pa : p.r2;
      p.k = 1e-4;
      p.fade = p.anim === 'panic' ? 0.13 : p.matrix || CLIP_LIST[p.a].stride ? 0.24 : 0.42;
    }

    // Heads follow whatever comes close, otherwise they wander; the eyes get there first.
    let yaw = 0, pitch = 0;
    const slot = time / (2.2 + p.r2 * 2.4) + p.r1 * 40;
    const glance = hash(p.r1, Math.floor(slot));
    if (glance > 0.35) yaw = (glance - 0.675) * 1.5;
    if (!p.matrix) {
      const dx = player.x - p.pos.x, dz = player.z - p.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 150 && d2 > 0.3 && p.r2 > 0.15) {
        const a = angleDiff(p.heading, headingOf(dx, dz));
        if (Math.abs(a) < 1.45) {
          yaw = clamp(a, -1.05, 1.05);
          pitch = clamp((p.pos.y + 1.5 * p.d.scale - player.y - 1.1) / Math.sqrt(d2 + 1), -0.3, 0.3);
        }
      }
    }
    if (want === CLIP_ID.idlePhone || want === CLIP_ID.idlePhoto) yaw = pitch = 0;
    p.gaze = damp(p.gaze, clamp((yaw - p.yaw) * 2.2, -1, 1), 16, dt);
    p.yaw = damp(p.yaw, yaw, 4.5, dt);
    p.pitch = damp(p.pitch, pitch, 4.5, dt);
  }

  private write(p: Person, row: number, time: number) {
    const o = row * FLOATS, f = this.data, d = p.d, s = d.scale;
    if (p.matrix) {
      const e = p.matrix.elements;
      for (let r = 0; r < 3; r++) {
        f[o + r * 4] = e[r] * s;
        f[o + r * 4 + 1] = e[r + 4] * s;
        f[o + r * 4 + 2] = e[r + 8] * s;
        f[o + r * 4 + 3] = e[r + 12];
      }
    } else {
      const c = Math.cos(p.heading) * s, n = Math.sin(p.heading) * s;
      const seat = (CLIP_LIST[p.a].seated ? 1 - p.k : 0) + (p.k > 0 && CLIP_LIST[p.b].seated ? p.k : 0);
      f[o] = c;
      f[o + 1] = 0;
      f[o + 2] = n;
      f[o + 3] = p.pos.x;
      f[o + 4] = 0;
      f[o + 5] = s;
      f[o + 6] = 0;
      f[o + 7] = p.pos.y + seat * RIG.bench * s;
      f[o + 8] = -n;
      f[o + 9] = 0;
      f[o + 10] = c;
      f[o + 11] = p.pos.z;
    }
    const k = p.k * p.k * (3 - 2 * p.k);
    const hands = HANDS.get(p.k > 0.5 ? p.b : p.a);
    const hi = hands ? (d.hi & ~hands[0]) | hands[1] : d.hi;
    f[o + 12] = p.a + Math.min(p.pa, 0.99999);
    f[o + 13] = p.b + Math.min(p.pb, 0.99999);
    f[o + 14] = p.k > 0 ? Math.max(k, 1e-4) : 0;
    f[o + 15] = d.flag && hi & hiBit(P.flag) ? FLAG_ARM + this.phase(p, FLAG_ARM, 0, 0, time) : 0;
    // Eyelids: a quick blink every few seconds.
    const bl = (time * (0.21 + p.r1 * 0.12) + p.r2) % 1;
    const lids = bl < 0.036 ? Math.abs(bl / 0.018 - 1) : 1;
    f[o + 16] = Math.tan(p.yaw / 2);
    f[o + 17] = Math.tan(p.pitch / 2);
    f[o + 18] = p.r1;
    f[o + 19] = lids;
    f[o + 20] = d.fem;
    f[o + 21] = d.fat;
    f[o + 22] = d.legs;
    f[o + 23] = d.arms;
    f[o + 24] = d.head;
    f[o + 25] = d.shoulder;
    f[o + 26] = 0;
    f[o + 27] = 0;
    f[o + 28] = d.lo;
    f[o + 29] = hi;
    f[o + 30] = d.skin;
    f[o + 31] = d.hair;
    f[o + 32] = d.shirt;
    f[o + 33] = d.lower;
    f[o + 34] = d.accent;
    f[o + 35] = d.shoe;
    f[o + 36] = p.gaze;
    f[o + 37] = 0;
    f[o + 38] = d.face;
    f[o + 39] = d.cloth;
  }
}

export function createPeople(quality: Quality): PeopleSystem {
  return new People(quality);
}
