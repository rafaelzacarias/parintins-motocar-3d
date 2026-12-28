/** Knockable street furniture: instanced visuals driven by sleeping Rapier bodies. */
import * as THREE from 'three';
import type { DynPropSpec, FrameCtx } from '../core/contracts';
import { hash } from '../core/rng';
import { Batcher } from '../gfx/batcher';
import { mat, type MatName } from '../gfx/materials';
import { GROUP, type Physics, RAPIER, groups } from '../physics/physics';
import { WATER_Y } from './terrain';

export type PropSound = 'light' | 'wood' | 'metal' | 'plastic';

export interface PropKind {
  /** Geometry per material; origin on the ground, front towards +z. */
  parts: Map<MatName, THREE.BufferGeometry>;
  /** Collision shape, centred half its height above the ground. */
  shape: 'box' | 'cyl';
  /** Collision size: width, height, depth (a cylinder uses width as its diameter). */
  size: [number, number, number];
  mass: number;
  sound: PropSound;
  /** Material that takes DynPropSpec.color. */
  tint: MatName | null;
}

function define(shape: 'box' | 'cyl', size: [number, number, number], mass: number, sound: PropSound, tint: MatName | null, model: (b: Batcher) => void): PropKind {
  const b = new Batcher(0);
  model(b);
  return { parts: b.geometries(), shape, size, mass, sound, tint };
}

const WHITE = 0xffffff;

/** Plastic lattice crate standing on y. */
function crate(b: Batcher, y: number, w: number, h: number, d: number, m: MatName) {
  const t = 0.025;
  b.box(m, 0, y + 0.02, 0, w - 0.02, 0.02, d - 0.02, { bottom: true });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box(m, (x * (w - 0.05)) / 2, y, (z * (d - 0.05)) / 2, 0.05, h, 0.05);
  for (const k of [0.02, 0.4, 0.8]) {
    const hh = h * 0.16;
    for (const s of [-1, 1]) {
      b.box(m, 0, y + h * k, (s * (d - t)) / 2, w - 0.06, hh, t, { bottom: true });
      b.box(m, (s * (w - t)) / 2, y + h * k, 0, t, hh, d - 0.06, { bottom: true });
    }
  }
}

export const PROP_KINDS: Record<string, PropKind> = {
  cone: define('cyl', [0.34, 0.7, 0.34], 3, 'plastic', null, (b) => {
    b.box('plastic', 0, 0, 0, 0.4, 0.04, 0.4, { color: 0x26262a, rotY: 0.1 });
    const c = (y0: number, y1: number, color: number) => { const r = (y: number) => 0.155 - y * 0.175; b.cyl('plastic', 0, y0, 0, r(y0), r(y1), y1 - y0, 12, { color, caps: y1 > 0.69 }); };
    c(0.04, 0.22, 0xf2601a);
    c(0.22, 0.34, 0xf8f4ec);
    c(0.34, 0.47, 0xf2601a);
    c(0.47, 0.57, 0xf8f4ec);
    c(0.57, 0.71, 0xf2601a);
  }),
  chair: define('box', [0.52, 0.84, 0.54], 2.6, 'plastic', 'plastic', (b) => {
    // The stackable white bar chair of every Brazilian sidewalk.
    for (const [x, z, h] of [[-0.21, 0.2, 0.62], [0.21, 0.2, 0.62], [-0.2, -0.21, 0.42], [0.2, -0.21, 0.42]]) b.tube('plastic', [x * 1.12, 0, z * 1.15], [x, h, z], 0.026, 5, { color: WHITE });
    b.box('plastic', 0, 0.41, 0.01, 0.44, 0.03, 0.44, { bottom: true });
    for (const s of [-1, 1]) {
      b.box('plastic', s * 0.225, 0.6, 0.0, 0.045, 0.03, 0.44, { bottom: true });
      b.tube('plastic', [s * 0.2, 0.42, -0.2], [s * 0.19, 0.86, -0.29], 0.024, 5);
    }
    b.push(0, 0.5, -0.225, 0, -0.2);
    for (let i = -2; i <= 2; i++) b.box('plastic', i * 0.075, 0, 0, 0.05, 0.3, 0.018, { bottom: true });
    b.box('plastic', 0, 0.29, 0, 0.42, 0.08, 0.024, { bottom: true });
    b.pop();
  }),
  table: define('box', [0.74, 0.72, 0.74], 6, 'plastic', 'plastic', (b) => {
    b.box('plastic', 0, 0.69, 0, 0.74, 0.035, 0.74, { bottom: true });
    b.box('plastic', 0, 0.64, 0, 0.66, 0.05, 0.66, { skip: '+y' });
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.tube('plastic', [x * 0.33, 0, z * 0.33], [x * 0.28, 0.66, z * 0.28], 0.03, 6);
    b.cyl('plastic', 0.1, 0.725, -0.08, 0.036, 0.034, 0.17, 8, { color: 0x6a3c10 }).cyl('plastic', 0.1, 0.895, -0.08, 0.034, 0.014, 0.08, 8, { color: 0x6a3c10 });
    b.cyl('plastic', -0.14, 0.725, 0.12, 0.028, 0.032, 0.1, 8, { color: 0xd8e6ea });
  }),
  fruitCrate: define('box', [0.56, 0.38, 0.4], 9, 'wood', null, (b) => {
    for (const s of [-1, 1]) {
      b.box('woodPlank', s * 0.265, 0, 0, 0.025, 0.3, 0.38, { color: 0xf2dcb4 });
      for (const y of [0.02, 0.12, 0.22]) b.box('woodPlank', 0, y, s * 0.188, 0.56, 0.075, 0.014, { color: 0xfbe8c4 });
    }
    b.box('woodPlank', 0, 0.02, 0, 0.52, 0.2, 0.36, { color: 0x8a6a40 });
    const cols = [0xf6a21c, 0xf07818, 0xe8c22a, 0x9ab82c, 0xd8321e];
    for (let i = 0; i < 15; i++) {
      const x = -0.2 + (i % 5) * 0.1 + (Math.floor(i / 5) % 2) * 0.03, z = -0.12 + Math.floor(i / 5) * 0.12;
      b.sphere('matte', x, 0.25 + hash(i, 3) * 0.06, z, 0.062, 0.058, 0.062, 7, { color: cols[Math.floor(hash(i, 7) * 5)] });
    }
  }),
  crate: define('box', [0.52, 0.32, 0.36], 3.5, 'plastic', 'plastic', (b) => crate(b, 0, 0.52, 0.32, 0.36, 'plastic')),
  bottleCrate: define('box', [0.42, 0.31, 0.32], 11, 'plastic', 'plastic', (b) => {
    crate(b, 0, 0.42, 0.25, 0.32, 'plastic');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.cyl('metalPaint', -0.145 + i * 0.097, 0.05, -0.095 + j * 0.095, 0.036, 0.014, 0.27, 6, { color: (i + j) % 5 ? 0x5a3010 : 0x1f5a26 });
  }),
  box: define('box', [0.5, 0.42, 0.42], 3, 'light', null, (b) => {
    b.box('cardboard', 0, 0, 0, 0.5, 0.42, 0.42, { bottom: true });
    b.box('cardboard', 0, 0.421, 0, 0.5, 0.002, 0.055, { color: 0xffe2a8, skip: '+x-x+z-z' });
    for (const s of [-1, 1]) b.quad('cardboard', [-0.12 * s, 0.1, 0.2115 * s], [0.1 * s, 0.1, 0.2115 * s], [0.1 * s, 0.24, 0.2115 * s], [-0.12 * s, 0.24, 0.2115 * s], { color: s > 0 ? 0xf6efe0 : 0xb93a2a });
  }),
  bigBox: define('box', [0.72, 0.62, 0.6], 5, 'light', null, (b) => {
    b.box('cardboard', 0, 0, 0, 0.72, 0.6, 0.6, { bottom: true, color: 0xf0e2cc });
    b.push(0.36, 0.6, 0, 0, 0, -0.5).box('cardboard', 0.12, 0, 0, 0.24, 0.006, 0.6, { bottom: true }).pop();
    b.push(-0.36, 0.6, 0, 0, 0, 0.35).box('cardboard', -0.12, 0, 0, 0.24, 0.006, 0.6, { bottom: true }).pop();
    b.box('cardboard', 0.1, 0.18, 0.301, 0.26, 0.16, 0.003, { color: 0x3f7ad8 });
  }),
  barrel: define('cyl', [0.58, 0.88, 0.58], 17, 'metal', 'metalPaint', (b) => {
    const p: [number, number][] = [[0.27, 0], [0.285, 0.02], [0.282, 0.28], [0.296, 0.3], [0.282, 0.32], [0.282, 0.56], [0.296, 0.58], [0.282, 0.6], [0.282, 0.86], [0.29, 0.88], [0.265, 0.875], [0.262, 0.85], [0, 0.85]];
    b.lathe('metalPaint', 0, 0, 0, p, 16);
    b.cyl('metalPaint', 0.14, 0.85, 0.05, 0.03, 0.03, 0.02, 8, { color: 0x8a8a8a });
  }),
  bin: define('cyl', [0.5, 0.86, 0.5], 7, 'metal', 'metalPaint', (b) => {
    // Oil drum reborn as a painted litter bin.
    const p: [number, number][] = [[0.24, 0], [0.25, 0.02], [0.25, 0.4], [0.262, 0.42], [0.25, 0.44], [0.25, 0.83], [0.262, 0.85], [0.245, 0.86], [0.235, 0.62], [0, 0.6]];
    b.lathe('metalPaint', 0, 0, 0, p, 14);
    for (const s of [0, 1, 2]) b.push(0, 0, 0, s * 2.1).box('matte', 0, 0.52, 0.2485, 0.2, 0.18, 0.006, { color: 0xfdf6e6 }).pop();
    for (let i = 0; i < 5; i++) b.sphere('matte', hash(i, 1) * 0.24 - 0.12, 0.64, hash(i, 2) * 0.24 - 0.12, 0.08, 0.07, 0.09, 6, { color: [0xf2efe6, 0x2a2a30, 0x9fb7c8, 0xe0c890, 0x3a6a3a][i] });
  }),
  aboard: define('box', [0.6, 0.95, 0.5], 7, 'wood', 'woodPainted', (b) => {
    for (const s of [1, -1]) {
      b.push(0, 0, s * 0.23, s > 0 ? 0 : Math.PI, -0.23);
      b.box('woodPainted', 0, 0.02, 0, 0.6, 0.95, 0.03, { bottom: true });
      b.box('matte', 0, 0.12, 0.016, 0.5, 0.74, 0.003, { color: 0x25302a });
      for (let i = 0; i < 4; i++) b.box('matte', (hash(i, s) - 0.5) * 0.08, 0.66 - i * 0.14, 0.0195, 0.3 + hash(s, i) * 0.12, i ? 0.035 : 0.085, 0.002, { color: i ? 0xf3eee0 : 0xffc63a });
      b.pop();
    }
  }),
  tyre: define('cyl', [0.62, 0.2, 0.62], 8, 'plastic', null, (b) => {
    b.lathe('rubber', 0, 0, 0, [[0.19, 0.04], [0.24, 0.0], [0.29, 0.02], [0.31, 0.06], [0.31, 0.14], [0.29, 0.18], [0.24, 0.2], [0.19, 0.16], [0.18, 0.1], [0.19, 0.04]], 18, { color: 0xffffff });
  }),
  tyrePaint: define('cyl', [0.62, 0.2, 0.62], 8, 'plastic', 'matte', (b) => {
    b.lathe('matte', 0, 0, 0, [[0.19, 0.04], [0.24, 0.0], [0.29, 0.02], [0.31, 0.06], [0.31, 0.14], [0.29, 0.18], [0.24, 0.2], [0.19, 0.16], [0.18, 0.1], [0.19, 0.04]], 18);
  }),
  bucket: define('cyl', [0.32, 0.32, 0.32], 1.2, 'plastic', 'plastic', (b) => {
    b.lathe('plastic', 0, 0, 0, [[0, 0.002], [0.115, 0], [0.15, 0.3], [0.165, 0.305], [0.165, 0.32], [0.145, 0.32], [0.112, 0.03], [0, 0.03]], 14);
    for (const s of [-1, 1]) b.tube('plastic', [s * 0.16, 0.3, 0], [s * 0.1, 0.35, 0.09], 0.007, 4, { color: 0x9a9ea2 }).tube('plastic', [s * 0.1, 0.35, 0.09], [0, 0.36, 0.12], 0.007, 4, { color: 0x9a9ea2 });
  }),
  stool: define('cyl', [0.36, 0.46, 0.36], 2, 'plastic', 'plastic', (b) => {
    b.cyl('plastic', 0, 0.42, 0, 0.17, 0.165, 0.04, 14, { bottomCap: true });
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; b.tube('plastic', [Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18], [Math.cos(a) * 0.12, 0.43, Math.sin(a) * 0.12], 0.024, 5); }
    b.cyl('plastic', 0, 0.16, 0, 0.158, 0.155, 0.03, 12, { caps: false });
  }),
  cooler: define('box', [0.62, 0.46, 0.4], 9, 'plastic', 'plastic', (b) => {
    b.box('plastic', 0, 0, 0, 0.6, 0.34, 0.38);
    b.box('plastic', 0, 0.34, 0, 0.64, 0.1, 0.42, { color: 0xfafafa, bottom: true });
    b.box('plastic', 0, 0.2, 0.2, 0.24, 0.07, 0.02, { color: 0xf4f4f4, bottom: true });
    for (const s of [-1, 1]) b.box('plastic', s * 0.315, 0.2, 0, 0.03, 0.05, 0.18, { color: 0xf4f4f4, bottom: true });
  }),
  sack: define('box', [0.5, 0.62, 0.36], 14, 'light', 'fabric', (b) => {
    b.lathe('fabric', 0, 0, 0, [[0, 0], [0.2, 0.01], [0.245, 0.12], [0.235, 0.36], [0.2, 0.5], [0.07, 0.56], [0.05, 0.59], [0.09, 0.65], [0, 0.63]], 9);
    b.cyl('fabric', 0, 0.555, 0, 0.066, 0.066, 0.03, 7, { caps: false, color: 0x8a6a3a });
  }),
};

interface Prop {
  kind: string;
  body: RAPIER.RigidBody;
  handle: number;
  home: { x: number; y: number; z: number; qy: number; qw: number };
  h: number;
  m: THREE.Matrix4;
  color: number;
  /** Set by the first hard hit, cleared when the thing has come to rest. */
  hit: boolean;
  /** Seconds since it left its place; -1 at home. */
  away: number;
  slot: number;
  /** Everything stacked on or around it (itself included): scenes are restored whole. */
  scene: Prop[];
  /** Rapier wakes bodies that were just created or moved by hand; for a few frames they are put back to sleep. */
  hush: number;
}

interface Batch {
  meshes: THREE.InstancedMesh[];
  tint: number;
  props: Prop[];
}

const VIEW = 170;
const RESPAWN = 40;
const HUSH = 4;
const ONE = new THREE.Vector3(1, 1, 1);

export class PropSystem {
  readonly group = new THREE.Group();
  /** First hard knock on a prop; `byPlayer` is false when traffic did it. */
  onSmash: ((kind: string, pos: THREE.Vector3, force: number, byPlayer: boolean, sound: PropSound) => void) | null = null;
  private props: Prop[] = [];
  private batches: Batch[] = [];
  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  private sphere = new THREE.Sphere(new THREE.Vector3(), 1.2);
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private seen = new THREE.Vector3(1e9, 0, 0);
  private wait = 0;

  constructor(private physics: Physics, specs: DynPropSpec[]) {
    this.group.name = 'props';
    const byKind = new Map<string, Prop[]>();
    for (const s of specs) {
      const p = this.spawn(s);
      if (!p) continue;
      this.props.push(p);
      const a = byKind.get(s.kind);
      if (a) a.push(p);
      else byKind.set(s.kind, [p]);
    }
    for (const p of this.props) {
      const near = this.props.find((o) => o.scene.length && Math.hypot(o.home.x - p.home.x, o.home.z - p.home.z) < 1.1);
      p.scene = near ? near.scene : [];
      p.scene.push(p);
    }
    for (const [kind, props] of byKind) this.batches.push(this.batch(PROP_KINDS[kind], kind, props));
    physics.onContact((c) => {
      const p = (c.a.owner instanceof PropRef ? c.a.owner : c.b.owner instanceof PropRef ? c.b.owner : null)?.prop;
      if (!p || p.hit) return;
      const other = p.handle === c.aCollider.handle ? c.bCollider : c.aCollider;
      const who = other.collisionGroups() >>> 16;
      if (!(who & (GROUP.PLAYER | GROUP.RIVAL | GROUP.TRAFFIC))) return;
      p.hit = true;
      const t = p.body.translation();
      this.onSmash?.(p.kind, this.p.set(t.x, t.y, t.z), c.force, (who & GROUP.PLAYER) !== 0, PROP_KINDS[p.kind].sound);
    });
  }

  private spawn(s: DynPropSpec): Prop | null {
    const k = PROP_KINDS[s.kind];
    if (!k) return null;
    const [w, h, d] = k.size;
    const home = { x: s.x, y: s.y + h / 2 + 0.005, z: s.z, qy: Math.sin(s.rotY / 2), qw: Math.cos(s.rotY / 2) };
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(home.x, home.y, home.z).setRotation({ x: 0, y: home.qy, z: 0, w: home.qw })
        .setLinearDamping(0.12).setAngularDamping(0.35).setSleeping(true),
    );
    const c = this.physics.world.createCollider(
      (k.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(h / 2, w / 2) : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2))
        .setMass(k.mass).setFriction(0.55).setRestitution(k.sound === 'metal' ? 0.18 : 0.28)
        .setCollisionGroups(groups(GROUP.PROP, 0xffff))
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        // Roughly a 1.2 m/s change of speed within one step.
        .setContactForceEventThreshold(k.mass * 72),
      body,
    );
    const p: Prop = { kind: s.kind, body, handle: c.handle, home, h, m: new THREE.Matrix4(), color: s.color ?? 0xffffff, hit: false, away: -1, slot: -1, scene: [], hush: HUSH };
    this.physics.register(c, { surface: k.sound === 'metal' ? 'metal' : 'wood', tag: 'prop', owner: new PropRef(p) });
    this.pull(p);
    return p;
  }

  private batch(k: PropKind, name: string, props: Prop[]): Batch {
    const meshes: THREE.InstancedMesh[] = [];
    let tint = -1;
    for (const [material, geo] of k.parts) {
      const m = new THREE.InstancedMesh(geo, mat(material), props.length);
      m.name = `prop:${name}:${material}`;
      m.castShadow = material !== 'matte';
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      if (meshes.length) m.instanceMatrix = meshes[0].instanceMatrix;
      else m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (material === k.tint) {
        tint = meshes.length;
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(props.length * 3).fill(1), 3);
      }
      meshes.push(m);
      this.group.add(m);
    }
    return { meshes, tint, props };
  }

  /** Copies the body pose into the visual matrix (whose origin is the prop's base). */
  private pull(p: Prop) {
    const t = p.body.translation(), r = p.body.rotation();
    this.q.set(r.x, r.y, r.z, r.w);
    this.p.set(0, -p.h / 2, 0).applyQuaternion(this.q);
    p.m.compose(this.p.set(this.p.x + t.x, this.p.y + t.y + this.physics.dip(t.x, t.z), this.p.z + t.z), this.q, ONE);
  }

  /** Neither the prop (unless it sank) nor its empty place is on screen. */
  private outOfSight(p: Prop): boolean {
    const e = p.m.elements;
    return (e[13] < WATER_Y - 1 || this.hidden(e[12], e[13], e[14])) && this.hidden(p.home.x, p.home.y, p.home.z);
  }

  private hidden(x: number, y: number, z: number): boolean {
    this.sphere.center.set(x, y, z);
    return !this.frustum.intersectsSphere(this.sphere);
  }

  update(ctx: FrameCtx) {
    let ready = false;
    for (const p of this.props) {
      if (p.hush > 0) {
        p.hush--;
        if (!p.hit) p.body.sleep();
      }
      const asleep = p.body.isSleeping();
      if (!asleep) {
        this.pull(p);
        if (p.slot >= 0) this.dirty(p);
        if (p.away < 0) {
          const e = p.m.elements;
          if (Math.hypot(e[12] - p.home.x, e[14] - p.home.z) > 0.4 || e[5] < 0.8) p.away = 0;
        }
      } else p.hit = false;
      if (p.away < 0) continue;
      p.away += ctx.dt;
      if (p.away < RESPAWN) continue;
      if (!ready) {
        this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse));
        ready = true;
      }
      if (p.scene.every((o) => this.outOfSight(o))) for (const o of p.scene) this.restore(o);
    }
    this.wait -= ctx.dt;
    if (this.wait <= 0 || this.seen.distanceToSquared(ctx.camera.position) > 144) this.assign(ctx.camera.position);
    for (const b of this.batches) for (const p of b.props) if (p.slot >= 0 && p.m.elements[15] !== 1) {
      p.m.elements[15] = 1;
      b.meshes[0].setMatrixAt(p.slot, p.m);
      b.meshes[0].instanceMatrix.needsUpdate = true;
    }
  }

  /** The unused w element doubles as an upload flag, so a frame without movement touches no buffers. */
  private dirty(p: Prop) {
    p.m.elements[15] = 0;
  }

  /** Packs the props near the camera into the front of each instance buffer. */
  private assign(eye: THREE.Vector3) {
    this.wait = 0.5;
    this.seen.copy(eye);
    for (const b of this.batches) {
      let n = 0;
      for (const p of b.props) {
        const e = p.m.elements;
        p.slot = -1;
        if (Math.hypot(e[12] - eye.x, e[14] - eye.z) > VIEW) continue;
        p.slot = n++;
        e[15] = 1;
        b.meshes[0].setMatrixAt(p.slot, p.m);
        if (b.tint >= 0) b.meshes[b.tint].setColorAt(p.slot, tmpColor.set(p.color));
      }
      b.meshes[0].instanceMatrix.needsUpdate = true;
      if (b.tint >= 0) b.meshes[b.tint].instanceColor!.needsUpdate = true;
      for (const m of b.meshes) {
        m.count = n;
        m.visible = n > 0;
      }
    }
  }

  private restore(p: Prop) {
    const { home } = p;
    p.body.setTranslation({ x: home.x, y: home.y, z: home.z }, false);
    p.body.setRotation({ x: 0, y: home.qy, z: 0, w: home.qw }, false);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    p.hush = HUSH;
    p.away = -1;
    p.hit = false;
    this.pull(p);
    if (p.slot >= 0) this.dirty(p);
  }

  /** Puts everything back in place (new game, fast travel). */
  reset() {
    for (const p of this.props) this.restore(p);
    this.wait = 0;
  }
}

/** Marks a collider owner as belonging to this system. */
class PropRef {
  constructor(readonly prop: Prop) {}
}

const tmpColor = new THREE.Color();
