/** The motocar: the hero of the game, assembled from bolt-on parts that follow the loadout. */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { G } from '../../gfx/globals';
import type { Loadout, MotocarModel, MotocarPose } from '../contracts';
import { MOTOCAR as M } from '../spec';
import { ATLAS_H, ATLAS_W, drawAtlas } from './atlas';
import { bakeOcclusion, skinnedMesh, toGeometry } from './assemble';
import { BED_PARTS } from './bed';
import { BIKE_PARTS } from './bike';
import { BENCH, CANOPY_PARTS } from './canopy';
import { Painter, withFonts } from './canvas';
import { ENGINE_PARTS, OUTLETS } from './engine';
import { EXTRA_PARTS } from './extras';
import { FRONT_PARTS } from './front';
import { type Chunk, GLOW, Kit, type Layer, LAYERS, type Part } from './kit';
import { drawPaint, FINISH, PAINT_H, PAINT_W } from './paint';
import { Rider } from './rider';
import { B, REST, Rig } from './rig';
import { createBeamMaterial, createLook, createSkins, createUnderglowMaterial } from './shader';
import { UNDER_PARTS } from './under';
import { WHEEL_PARTS } from './wheels';

const PARTS: readonly Part[] = [...FRONT_PARTS, ...BIKE_PARTS, ...ENGINE_PARTS, ...UNDER_PARTS, ...BED_PARTS, ...EXTRA_PARTS, ...CANOPY_PARTS];

interface Built {
  key: string;
  chunks: Record<Layer, Chunk>;
}

const LAMP = new THREE.Vector3(0, 0.982, 0.955);

class Motocar implements MotocarModel {
  readonly root = new THREE.Group();
  readonly bed = new THREE.Group();
  private readonly look = createLook();
  private readonly skins = createSkins(this.look);
  private readonly rig = new Rig(this.root);
  private readonly built = new Map<string, Built>();
  private readonly rider: Rider;
  private readonly paint = new Painter(PAINT_W, PAINT_H);
  private readonly atlas = new Painter(ATLAS_W, ATLAS_H);
  private readonly meshes: Record<Layer, THREE.SkinnedMesh>;
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly under: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly lampLocal: THREE.Vector3;
  private readonly tmp = new THREE.Vector3();
  private readonly headlight = { x: 0, y: LAMP.y, z: LAMP.z };
  private loadout: Loadout | null = null;
  private alive = true;
  private puff = 0;
  private heat = 0;
  private beat = 0;
  private t = 0;

  constructor(l: Loadout) {
    this.root.name = 'motocar';
    this.bed.name = 'bed';
    this.bed.position.set(0, M.bed.floorY, M.bed.z);
    this.root.add(this.bed);
    const bounds = new THREE.Sphere(new THREE.Vector3(0, 0.95, -0.15), 2.5);
    this.meshes = {
      solid: skinnedMesh('solid', this.skins.solid, this.rig.skeleton, bounds),
      paint: skinnedMesh('paint', this.skins.paint, this.rig.skeleton, bounds),
      glass: skinnedMesh('glass', this.skins.glass, this.rig.skeleton, bounds),
      roof: skinnedMesh('roof', this.skins.solid, this.rig.skeleton, bounds),
    };
    this.meshes.glass.castShadow = false;
    this.meshes.glass.renderOrder = 2;
    for (const n of LAYERS) this.root.add(this.meshes[n]);
    this.rider = new Rider(this.rig.bone('body'), this.skins.rider, bounds);
    this.root.add(this.rider.mesh);
    this.skins.paint.map = this.paint.texture;
    this.look.uAtlas.value = this.atlas.texture;

    const steer = this.rig.bone('steer'), toSteer = REST[B.steer].clone().invert();
    this.lampLocal = LAMP.clone().applyMatrix4(toSteer);
    const cone = new THREE.CylinderGeometry(1.75, 0.075, 7.5, 40, 1, true).translate(0, 3.75, 0).rotateX(Math.PI / 2 + 0.055);
    this.beam = new THREE.Mesh(cone, createBeamMaterial());
    toSteer.multiply(new THREE.Matrix4().makeTranslation(LAMP)).decompose(this.beam.position, this.beam.quaternion, this.beam.scale);
    this.beam.renderOrder = 5;
    this.beam.visible = false;
    steer.add(this.beam);
    this.under = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 4.6).rotateX(-Math.PI / 2), createUnderglowMaterial());
    this.under.position.set(0, 0.03, -0.25);
    this.under.renderOrder = 1;
    this.under.visible = false;
    this.root.add(this.under);
    this.root.userData.headlight = this.headlight;
    /** Set to false to take roof and benches off, e.g. for loads taller than the canopy. */
    this.root.userData.canopy = true;
    this.setLoadout(l);
  }

  setLoadout(l: Loadout) {
    const old = this.loadout;
    this.loadout = { ...l };
    const dirty = new Set<Layer>();
    for (const p of PARTS) this.rebuild(p, l, dirty, false);
    if (dirty.size) {
      const all = PARTS.map((p) => this.built.get(p.id)!.chunks);
      bakeOcclusion(all.flatMap((c) => LAYERS.map((n) => c[n])), all.flatMap((c) => [c.solid, c.paint, c.roof]), true);
    }
    // Wheels spin, so they only occlude themselves.
    for (const p of WHEEL_PARTS) this.rebuild(p, l, dirty, true);
    if (dirty.size) for (const n of LAYERS) this.merge(n);

    if (!old || old.team !== l.team) {
      this.rider.dress(l.team);
      withFonts(() => this.loadout && drawAtlas(this.atlas, this.loadout.team), () => this.alive);
    }
    if (!old || old.team !== l.team || old.paint !== l.paint || old.bed !== l.bed) {
      withFonts(() => this.loadout && drawPaint(this.paint, this.loadout.paint, this.loadout.team, this.loadout.bed), () => this.alive);
      const f = FINISH[l.paint], m = this.skins.paint;
      m.roughness = f.rough;
      m.metalness = f.metal;
      // Never exactly zero: that would switch shader programs.
      m.clearcoat = Math.max(0.001, f.coat);
      this.look.uRust.value = f.rust;
    }
  }

  private rebuild(p: Part, l: Loadout, dirty: Set<Layer>, own: boolean) {
    const key = p.key(l), was = this.built.get(p.id);
    if (was?.key === key) return;
    const kit = new Kit();
    p.build(kit, l);
    const chunks = kit.build();
    if (own) bakeOcclusion([chunks.solid], [chunks.solid], false);
    this.built.set(p.id, { key, chunks });
    for (const n of LAYERS) if (chunks[n].n || was?.chunks[n].n) dirty.add(n);
  }

  private merge(n: Layer) {
    const m = this.meshes[n], parts: Chunk[] = [];
    for (const b of this.built.values()) if (b.chunks[n].n) parts.push(b.chunks[n]);
    m.geometry.dispose();
    m.geometry = toGeometry(parts);
    m.visible = parts.length > 0;
    m.userData.used = m.visible;
  }

  update(p: MotocarPose, dt: number, night: number) {
    const l = this.loadout!, look = this.look;
    this.t += dt;
    this.rig.update(p, dt, G.uWind.value);
    look.uDirt.value = clamp(p.dirt);
    look.uDamage.value = clamp(p.damage);
    look.uSoft.value.copy(this.rig.soft);
    this.heat = damp(this.heat, p.boost ? 1 : p.throttle * p.rpm * 0.16, p.boost ? 9 : 2.5, dt);
    // Toada drum pattern: two strong beats and a skip.
    const bar = (this.t * 2.1) % 2, hit = (at: number, k: number) => (bar >= at ? Math.exp(-(bar - at) * k) : 0);
    this.beat = hit(0, 7) + hit(0.75, 9) * 0.6 + hit(1, 7) + hit(1.5, 9) * 0.7;
    look.uBeat.value = l.sound ? this.beat : 0;

    const fest = G.uFestival.value, blink = Math.sin(this.t * 9.4) > 0 ? 1 : 0;
    const lamp = p.headlight ? [0.55, 1, 1.25][l.lights] * (1.3 + night * 7) : 0;
    this.glow(GLOW.head, lamp, lamp * (l.lights ? 0.93 : 0.76), lamp * [0.42, 0.78, 1.08][l.lights]);
    this.glow(GLOW.tail, (p.headlight ? 0.25 + night * 0.7 : 0) + (p.brake > 0.05 ? 5 : 0));
    this.glow(GLOW.reverse, p.reverse ? 4.5 : 0);
    this.glow(GLOW.indL, p.steer > 0.2 ? blink * 5 : 0);
    this.glow(GLOW.indR, p.steer < -0.2 ? blink * 5 : 0);
    const led = (l.lights > 0 || l.bed === 3 ? 0.5 + night * 2.6 + fest : 0) * (0.85 + this.beat * 0.2);
    const red = l.team === 'garantido';
    this.glow(GLOW.ledA, led * (red ? 1 : 0.16), led * (red ? 0.16 : 0.42), led * (red ? 0.14 : 1));
    this.glow(GLOW.ledB, led, led * 0.72, led * 0.2);
    this.glow(GLOW.heat, this.heat * 9, this.heat * 3.2, this.heat * 0.9);
    const g = 0.55 + night * 0.9 + this.heat * 3.4;
    this.glow(GLOW.guarana, g * 0.42, g, g * 0.18);
    this.glow(GLOW.dial, 0.16 + night * 1.1);
    this.glow(GLOW.spot, p.headlight && l.lights === 2 ? 1.6 + night * 7 : 0);

    const beam = p.headlight ? night * [0.13, 0.24, 0.32][l.lights] : 0;
    this.beam.material.uniforms.strength.value = beam;
    this.beam.visible = beam > 0.004;
    const under = l.lights ? (0.012 + night * 0.8) * (p.airborne ? 0.35 : 1) * (0.85 + this.beat * 0.18) : 0;
    const uu = this.under.material.uniforms;
    uu.strength.value = under;
    this.under.visible = under > 0.01;
    const mixG = l.lights === 2 ? 0.5 + 0.5 * Math.sin(this.t * 1.7) : 0;
    (uu.tint.value as THREE.Color).setRGB(red ? 1 : 0.08 + mixG * 0.8, 0.05 + (red ? mixG * 0.5 : 0.2 + mixG * 0.3), red ? 0.08 : 1 - mixG * 0.8);

    const steer = this.rig.bone('steer');
    steer.updateMatrix();
    this.tmp.copy(this.lampLocal).applyMatrix4(steer.matrix);
    this.headlight.x = this.tmp.x;
    this.headlight.y = this.tmp.y;
    this.headlight.z = this.tmp.z;
    this.rider.update(p, dt, steer.matrix, l.sound / 3, this.beat);
    this.meshes.roof.visible = this.meshes.roof.userData.used === true && this.root.userData.canopy !== false;
  }

  private glow(ch: number, r: number, g = r, b = r) {
    const a = this.look.uGlow.value;
    a[ch * 3] = r;
    a[ch * 3 + 1] = g;
    a[ch * 3 + 2] = b;
  }

  /** y is the top of the seat cushion. Benches face inwards; without a canopy one friend perches on the side rail. */
  seats() {
    const { canopy, bed } = this.loadout!, x = BENCH.x, y = BENCH.top[canopy as 0 | 1 | 2 | 3];
    const left = (z: number) => ({ x, y, z, heading: -Math.PI / 2 }), right = (z: number) => ({ x: -x, y, z, heading: Math.PI / 2 });
    if (!canopy) return [{ x: 0.62, y: bed ? 0.36 : 0.28, z: 0.3, heading: -Math.PI / 2 }];
    return canopy === 1 ? [left(0.3), right(-0.12)] : [left(0.36), right(0.36), left(-0.34), right(-0.34)];
  }

  exhaustPos(out: THREE.Vector3) {
    const o = OUTLETS[this.loadout!.engine], p = o[this.puff++ % o.length];
    this.root.updateWorldMatrix(true, false);
    return out.set(p[0], p[1], p[2]).applyMatrix4(this.root.matrixWorld);
  }

  setRiderVisible(v: boolean) {
    this.rider.mesh.visible = v;
  }

  dispose() {
    this.alive = false;
    for (const n of LAYERS) this.meshes[n].geometry.dispose();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    this.under.geometry.dispose();
    this.under.material.dispose();
    this.rider.dispose();
    this.rig.skeleton.dispose();
    this.skins.dispose();
    this.paint.dispose();
    this.atlas.dispose();
    this.root.removeFromParent();
  }
}

export const createMotocar = (loadout: Loadout): MotocarModel => new Motocar(loadout);
