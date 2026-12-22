/**
 * Workbench of one landmark: a coarse batch that is always drawn, a fine batch that disappears with distance,
 * and the colliders and lamps authored in the same local frames.
 */
import * as THREE from 'three';
import type { ColliderSpec, Surface } from '../../../core/contracts';
import { Batcher } from '../../../gfx/batcher';
import type { MatName } from '../../../gfx/materials';
import type { Lamp, NightLights } from './lights';
import type { Signs } from './signs';

/** The Batcher only knows registry materials: painted signs travel under this alias and get the atlas on build. */
export const SIGN: MatName = 'cardboard';

const NO_SHADOW = new Set<MatName>(['calcadao', 'grass', 'dirt', 'tileWall', 'woodDeck', 'plastic', 'flag', 'lampGlow', 'windowDark', SIGN]);
/** Of the small things only lamp posts, benches, awnings and cloth are missed when they throw no shadow. */
const FINE_SHADOW = new Set<MatName>(['metalPaint', 'woodPainted', 'fabric']);

/** Brick courses are baked 20 cm tall; stretched like this they read as slim facing bricks. */
const BRICK_V = 2.5;

export interface SolidOpts {
  rotY?: number;
  surface?: Surface;
  tag?: string;
}

export class Site {
  readonly main = new Batcher(0);
  readonly fine = new Batcher(0);
  readonly colliders: ColliderSpec[] = [];
  readonly lamps: Lamp[] = [];
  private halos: [number, number, number, number, number][] = [];

  constructor(readonly signs: Signs) {}

  at(x: number, y: number, z: number, rotY = 0): this {
    this.main.at(x, y, z, rotY);
    this.fine.at(x, y, z, rotY);
    return this;
  }

  /** Runs `fn` inside a nested frame. */
  in(x: number, y: number, z: number, rotY: number, fn: () => void): this {
    this.main.push(x, y, z, rotY);
    this.fine.push(x, y, z, rotY);
    fn();
    this.main.pop();
    this.fine.pop();
    return this;
  }

  private heading(): number {
    const o = this.main.world(0, 0, 0), f = this.main.world(0, 0, 1);
    return Math.atan2(f.x - o.x, f.z - o.z);
  }

  /** Box collider; (x, y, z) is the centre of its base, like Batcher.box. */
  solid(x: number, y: number, z: number, w: number, h: number, d: number, o: SolidOpts = {}): this {
    const c = this.main.world(x, y + h / 2, z);
    const rotY = this.heading() + (o.rotY ?? 0);
    this.colliders.push({ kind: 'box', pos: [c.x, c.y, c.z], half: [w / 2, h / 2, d / 2], rotY, surface: o.surface, tag: o.tag });
    return this;
  }

  post(x: number, y: number, z: number, r: number, h: number, o: SolidOpts = {}): this {
    const c = this.main.world(x, y + h / 2, z);
    this.colliders.push({ kind: 'cyl', pos: [c.x, c.y, c.z], halfH: h / 2, r, surface: o.surface, tag: o.tag });
    return this;
  }

  /** Triangle soup in the local frame, three numbers per vertex. */
  mesh(verts: number[], idx: number[], o: SolidOpts = {}): this {
    const out = new Float32Array(verts.length);
    for (let i = 0; i < verts.length; i += 3) this.main.world(verts[i], verts[i + 1], verts[i + 2]).toArray(out, i);
    this.colliders.push({ kind: 'mesh', verts: out, idx: Uint32Array.from(idx), surface: o.surface, tag: o.tag });
    return this;
  }

  /** Glow around a bulb drawn at the same spot. */
  halo(x: number, y: number, z: number, size = 1.4, color = 0xffc98a): this {
    const p = this.main.world(x, y, z);
    this.halos.push([p.x, p.y, p.z, size, color]);
    return this;
  }

  lamp(x: number, y: number, z: number, radius = 13, color = 0xffc27a, power = 1): this {
    const p = this.main.world(x, y, z);
    this.lamps.push({ x: p.x, y: p.y, z: p.z, radius, color: new THREE.Color(color).multiplyScalar(power) });
    return this;
  }

  /** `floodlit` surfaces are washed from below at night. */
  build(night: NightLights, floodlit = false): { group: THREE.Group; fine: THREE.Group } {
    const group = new THREE.Group();
    const main = dress(this.main.build({ cast: (m) => !NO_SHADOW.has(m) }), this.signs, night, floodlit);
    const fine = dress(this.fine.build({ cast: (m) => FINE_SHADOW.has(m) }), this.signs, night, false);
    group.add(main, fine);
    night.add(this.lamps);
    for (const h of this.halos) night.halo(...h);
    return { group, fine };
  }
}

export function dress(g: THREE.Group, signs: Signs, night: NightLights, floodlit: boolean): THREE.Group {
  g.matrixAutoUpdate = false;
  for (const o of g.children) {
    const mesh = o as THREE.Mesh;
    const name = mesh.name.split('|')[1] as MatName;
    if (name === 'brick') {
      const uv = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * BRICK_V);
    }
    mesh.material = name === SIGN ? signs.material : night.material(name, floodlit);
  }
  return g;
}
