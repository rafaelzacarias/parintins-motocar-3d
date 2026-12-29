/** Thin Rapier wrapper: static world, ray queries, contact reporting, fixed stepping. */
import RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderSpec, Surface } from '../core/contracts';
import { alongPoly, BOUNDS, type Layout, CURB_H, ENSAIO_END } from '../world/layout';
import { terrainHeight, terrainNormal } from '../world/terrain';

export { RAPIER };

/** Collision groups. */
export const GROUP = { TERRAIN: 1, STATIC: 2, PLAYER: 4, TRAFFIC: 8, PROP: 16, CARGO: 32, RIVAL: 64, BARRIER: 128 } as const;
/** Packs membership + filter for Rapier. */
export const groups = (member: number, filter: number) => ((member & 0xffff) << 16) | (filter & 0xffff);

export const STEP = 1 / 60;

export interface ColliderInfo {
  surface: Surface;
  tag: string;
  /** Owner object for dynamic things (traffic car, prop, cargo item). */
  owner?: unknown;
}

export interface RayHit {
  dist: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  info: ColliderInfo;
  collider: RAPIER.Collider;
}

export interface Contact {
  a: ColliderInfo;
  b: ColliderInfo;
  /** Peak force magnitude in newtons. */
  force: number;
  /** Unit direction of the strongest force. */
  dir: { x: number; y: number; z: number };
  aCollider: RAPIER.Collider;
  bCollider: RAPIER.Collider;
}

const NO_ROT = { x: 0, y: 0, z: 0, w: 1 };
const DEFAULT_INFO: ColliderInfo = { surface: 'concrete', tag: 'static' };
let ready: Promise<void> | null = null;

export class Physics {
  readonly world: RAPIER.World;
  readonly fixed: RAPIER.RigidBody;
  private queue = new RAPIER.EventQueue(true);
  private info = new Map<number, ColliderInfo>();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  private listeners: ((c: Contact) => void)[] = [];
  private layout: Layout | null = null;
  private closedEdge?: number;
  private barrier?: RAPIER.Collider;

  static async create(): Promise<Physics> {
    ready ??= RAPIER.init();
    await ready;
    return new Physics();
  }

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  }

  /** Heightfield terrain plus raised sidewalks. */
  addGround(layout: Layout) {
    this.layout = layout;
    const pad = 40;
    const x0 = BOUNDS.minX - pad, x1 = BOUNDS.maxX + pad, z0 = BOUNDS.minZ - pad, z1 = BOUNDS.maxZ + pad;
    const cell = 3;
    const nx = Math.round((x1 - x0) / cell), nz = Math.round((z1 - z0) / cell);
    const h = new Float32Array((nx + 1) * (nz + 1));
    // Column-major: rows run along z, columns along x.
    for (let c = 0; c <= nx; c++) for (let r = 0; r <= nz; r++) h[c * (nz + 1) + r] = terrainHeight(x0 + ((x1 - x0) * c) / nx, z0 + ((z1 - z0) * r) / nz);
    const desc = RAPIER.ColliderDesc.heightfield(nz, nx, h, { x: x1 - x0, y: 1, z: z1 - z0 })
      .setTranslation((x0 + x1) / 2, 0, (z0 + z1) / 2)
      .setFriction(0.9)
      .setCollisionGroups(groups(GROUP.TERRAIN, 0xffff));
    this.terrain = this.world.createCollider(desc, this.fixed);
    this.register(this.terrain, { surface: 'asphalt', tag: 'terrain' });

    for (const b of layout.blocks) {
      const n = b.curb.length;
      const verts: number[] = [];
      const idx: number[] = [];
      // Sidewalk ring, plus a bevelled curb so wheels ride up it.
      for (let i = 0; i < n; i++) {
        const [cx, cz] = b.curb[i];
        const dx = b.cx - cx, dz = b.cz - cz;
        const l = Math.hypot(dx, dz) || 1;
        const y = terrainHeight(cx, cz);
        verts.push(cx, y - 0.25, cz, cx + (dx / l) * 0.12, y + CURB_H, cz + (dz / l) * 0.12);
        const ix = cx + (dx / l) * 6, iz = cz + (dz / l) * 6;
        verts.push(ix, terrainHeight(ix, iz) + CURB_H, iz);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const a = i * 3, c = j * 3;
        idx.push(a, c, a + 1, c, c + 1, a + 1, a + 1, c + 1, a + 2, c + 1, c + 2, a + 2);
      }
      this.addStatic([{ kind: 'mesh', verts: new Float32Array(verts), idx: new Uint32Array(idx), surface: 'concrete', tag: 'sidewalk' }], GROUP.TERRAIN);
    }
  }

  addStatic(specs: ColliderSpec[], member: number = GROUP.STATIC): RAPIER.Collider[] {
    const out: RAPIER.Collider[] = [];
    for (const s of specs) {
      let d: RAPIER.ColliderDesc;
      if (s.kind === 'box') {
        d = RAPIER.ColliderDesc.cuboid(...s.half).setTranslation(...s.pos);
        if (s.quat) d.setRotation({ x: s.quat[0], y: s.quat[1], z: s.quat[2], w: s.quat[3] });
        else if (s.rotY) d.setRotation({ x: 0, y: Math.sin(s.rotY / 2), z: 0, w: Math.cos(s.rotY / 2) });
      } else if (s.kind === 'cyl') {
        d = RAPIER.ColliderDesc.cylinder(s.halfH, s.r).setTranslation(...s.pos);
      } else {
        d = RAPIER.ColliderDesc.trimesh(s.verts, s.idx);
      }
      d.setFriction(0.35).setRestitution(0.05).setCollisionGroups(groups(member, 0xffff));
      const c = this.world.createCollider(d, this.fixed);
      this.register(c, { surface: s.surface ?? 'concrete', tag: s.tag ?? 'static' });
      out.push(c);
    }
    return out;
  }

  register(c: RAPIER.Collider, info: ColliderInfo) {
    this.info.set(c.handle, info);
  }

  infoOf(c: RAPIER.Collider): ColliderInfo {
    return this.info.get(c.handle) ?? DEFAULT_INFO;
  }

  removeBody(b: RAPIER.RigidBody) {
    for (let i = 0; i < b.numColliders(); i++) this.info.delete(b.collider(i).handle);
    this.world.removeRigidBody(b);
  }

  /** Terrain hits resolve to the real surface (dirt street, asphalt, grass...) from the city plan. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, exclude?: RAPIER.RigidBody, filter = 0xffff): RayHit | null {
    this.ray.origin.x = ox; this.ray.origin.y = oy; this.ray.origin.z = oz;
    this.ray.dir.x = dx; this.ray.dir.y = dy; this.ray.dir.z = dz;
    const hit = this.world.castRayAndGetNormal(this.ray, max, true, undefined, groups(0xffff, filter), undefined, exclude);
    if (!hit) return dy < -0.9 && filter & GROUP.TERRAIN ? this.seamHit(ox, oy, oz, max) : null;
    const t = hit.timeOfImpact;
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    const info = this.infoOf(hit.collider);
    const out: RayHit = { dist: t, x, y, z, nx: hit.normal.x, ny: hit.normal.y, nz: hit.normal.z, info, collider: hit.collider };
    if (info.tag !== 'terrain' || !this.layout) return out;
    out.info = { surface: this.layout.groundAt(x, z).surface, tag: 'terrain' };
    return this.sink(out, dy, max);
  }

  /** The heightfield is too coarse for a valeta, so a ray that ends in one travels on to the bottom of the gutter. */
  private sink(h: RayHit, dy: number, max: number): RayHit | null {
    const dip = dy < -0.5 ? this.layout!.bumpAt(h.x, h.z) : null;
    if (!dip || dip.rise > 0) return h;
    h.dist += dip.rise / dy;
    h.y += dip.rise;
    const l = h.ny || 1, nx = h.nx / l - dip.slope * Math.sin(dip.bump.heading), nz = h.nz / l - dip.slope * Math.cos(dip.bump.heading), k = 1 / Math.hypot(nx, 1, nz);
    h.nx = nx * k;
    h.ny = k;
    h.nz = nz * k;
    return h.dist > max ? null : h;
  }

  /** Bodies roll over a valeta as if it were level: what lies in one has to be drawn this much lower. */
  dip(x: number, z: number): number {
    return Math.min(0, this.layout?.bumpAt(x, z)?.rise ?? 0);
  }

  /** Rays falling exactly on a heightfield grid line can miss every triangle: answer from the analytic terrain. */
  private seamHit(x: number, y: number, z: number, max: number): RayHit | null {
    const h = terrainHeight(x, z);
    if (!this.layout || !this.terrain || y - h > max || y < h) return null;
    const [nx, ny, nz] = terrainNormal(x, z);
    return this.sink({ dist: y - h, x, y: h, z, nx, ny, nz, info: { surface: this.layout.groundAt(x, z).surface, tag: 'terrain' }, collider: this.terrain }, -1, max);
  }
  private terrain: RAPIER.Collider | null = null;

  /** Distance a ball can travel before touching something, or `max`. */
  sweep(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, radius: number, filter: number): number {
    this.ball ??= new RAPIER.Ball(radius);
    this.ball.radius = radius;
    const hit = this.world.castShape({ x: ox, y: oy, z: oz }, NO_ROT, { x: dx, y: dy, z: dz }, this.ball, 0, max, true, undefined, groups(0xffff, filter));
    return hit ? hit.time_of_impact : max;
  }
  private ball: RAPIER.Ball | null = null;

  /** Reports contacts whose colliders opted in with ActiveEvents.CONTACT_FORCE_EVENTS. */
  onContact(fn: (c: Contact) => void) {
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  /** The boi and crowd occupy the whole fenced strip. Never tie collision to camera distance. */
  private syncBarrier() {
    const layout = this.layout, e = layout?.streetEvent;
    const edge = e?.kind === 'rehearsal' ? e.edge : undefined;
    if (edge === this.closedEdge) return;
    this.closedEdge = edge;
    if (this.barrier) {
      this.info.delete(this.barrier.handle);
      this.world.removeCollider(this.barrier, true);
      this.barrier = undefined;
    }
    if (!layout || edge === undefined) return;
    const block = layout.edges[edge], mid = alongPoly(block.pts, block.length / 2);
    this.barrier = this.addStatic([{
      kind: 'box', half: [block.width / 2, 1.1, ENSAIO_END + 0.08],
      pos: [mid.x, layout.groundAt(mid.x, mid.z).y + 0.8, mid.z],
      rotY: Math.atan2(mid.dx, mid.dz), surface: 'metal', tag: 'rehearsal',
    }], GROUP.BARRIER)[0];
  }

  step() {
    this.syncBarrier();
    this.world.step(this.queue);
    this.queue.drainContactForceEvents((e) => {
      const a = this.world.getCollider(e.collider1());
      const b = this.world.getCollider(e.collider2());
      if (!a || !b) return;
      const c: Contact = { a: this.infoOf(a), b: this.infoOf(b), force: e.maxForceMagnitude(), dir: e.maxForceDirection(), aCollider: a, bCollider: b };
      for (const fn of this.listeners) fn(c);
    });
  }
}
