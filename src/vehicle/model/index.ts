/** The motocar: the hero of the game, assembled from bolt-on parts that follow the loadout. */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { G } from '../../gfx/globals';
import type { Load, Loadout, MotocarModel, MotocarPose } from '../contracts';
import { defaultLook, type DriverLook, NICKNAME } from '../look';
import { MOTOCAR as M } from '../spec';
import { ATLAS_H, ATLAS_W, drawAtlas } from './atlas';
import { bakeOcclusion, skinnedMesh, toGeometry } from './assemble';
import { BENCH } from './canopy';
import { Painter, withFonts } from './canvas';
import { OUTLETS } from './engine';
import { type Chunk, GLOW, Kit, type Layer, LAYERS, type Part } from './kit';
import { lash } from './lashing';
import { drawPaint, FINISH, PAINT_H, PAINT_W, tailgateSlogan } from './paint';
import { BODY_PARTS, WHEEL_PARTS } from './parts';
import { Rider } from './rider';
import { B, REST, Rig } from './rig';
import { BEAM, createBeamMaterial, createLook, createSkins, createUnderglowMaterial } from './shader';
import { TRICYCLE } from './tricycle';

interface Built {
  key: string;
  chunks: Record<Layer, Chunk>;
}

const LAMP = new THREE.Vector3(0, 0.982, 0.955);
/** Headlight output, warmth (green, blue) and shaft strength per lights tier. */
const LAMP_POWER = [0.55, 1, 1.25];
const LAMP_GREEN = [0.76, 0.93, 0.93];
const LAMP_BLUE = [0.42, 0.78, 1.08];
const BEAM_POWER = [0.09, 0.15, 0.19];

/** Decaying drum hit at beat `at` of the current bar. */
const drum = (bar: number, at: number, k: number) => (bar >= at ? Math.exp(-(bar - at) * k) : 0);

/** Seconds it takes to throw the ropes over a load and pull them tight, and how high they fly. */
const THROW = 0.4, ARC = 0.55;
const IDENTITY = new THREE.Matrix4();

type Seat = ReturnType<MotocarModel['seats']>[number];

/** Benches face inwards; without a canopy one friend perches on the side rail. */
function seatPlan({ canopy, bed }: Loadout): Seat[] {
  if (!canopy) return [{ x: 0.62, y: bed ? 0.36 : 0.28, z: 0.3, heading: -Math.PI / 2 }];
  const y = BENCH.top[canopy as 1 | 2 | 3], at = (s: 1 | -1, z: number): Seat => ({ x: s * BENCH.x, y, z, heading: (-s * Math.PI) / 2 });
  return canopy === 1 ? [at(1, 0.3), at(-1, -0.12)] : [at(1, 0.36), at(-1, 0.36), at(1, -0.34), at(-1, -0.34)];
}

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
  /** The gear while it holds a load, and what it was last pulled over. */
  private readonly ropes: THREE.SkinnedMesh;
  private tied: readonly Load[] | null = null;
  private thrown = 1;
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly under: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly lampLocal: THREE.Vector3;
  private readonly tmp = new THREE.Vector3();
  private readonly headlight = { x: 0, y: LAMP.y, z: LAMP.z };
  private loadout: Loadout | null = null;
  /** What the rider and the printed surfaces were last made for. */
  private worn = '';
  private printed = '';
  private lettered = '';
  private slogan = '';
  private places: Seat[] = [];
  private alive = true;
  private puff = 0;
  private heat = 0;
  private pedaling = false;
  private crank = 0;
  private beat = 0;
  private t = 0;

  constructor(l: Loadout, private driver: DriverLook, private name?: string) {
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
      gear: skinnedMesh('gear', this.skins.solid, this.rig.skeleton, bounds),
    };
    this.ropes = skinnedMesh('ropes', this.skins.solid, new THREE.Skeleton(), new THREE.Sphere(new THREE.Vector3(0, 1.7, M.bed.z), 2));
    // With the attributes of a real one, or a shader would be compiled for a mesh without any.
    this.ropes.geometry = toGeometry([]);
    this.root.add(this.ropes);
    this.meshes.glass.castShadow = false;
    this.meshes.glass.renderOrder = 2;
    for (const n of LAYERS) this.root.add(this.meshes[n]);
    this.rider = new Rider(this.rig.bone('body'), this.skins.rider, bounds, this.look);
    this.root.add(this.rider.mesh);
    this.skins.paint.map = this.paint.texture;
    this.look.uAtlas.value = this.atlas.texture;

    const steer = this.rig.bone('steer'), toSteer = REST[B.steer].clone().invert();
    this.lampLocal = LAMP.clone().applyMatrix4(toSteer);
    const cone = new THREE.CylinderGeometry(BEAM.far, BEAM.near, BEAM.length, 32, 1, true).translate(0, BEAM.length / 2, 0).rotateX(Math.PI / 2);
    this.beam = new THREE.Mesh(cone, createBeamMaterial());
    toSteer.multiply(new THREE.Matrix4().makeRotationX(0.055).setPosition(LAMP)).decompose(this.beam.position, this.beam.quaternion, this.beam.scale);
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

  setDriver(d: DriverLook, name?: string) {
    this.driver = d;
    this.name = name;
    this.dress();
  }

  /** Rebuilds the rider, the prints and the lettering, whichever of them changed. */
  private dress() {
    const { team, paint, bed, accessories } = this.loadout!, { sex, top, cloth, skin } = this.driver;
    const worn = [team, ...Object.values(this.driver)].join(), name = this.name ?? NICKNAME[sex];
    const printed = [team, name, sex, top, cloth, top === 'regata' ? skin : ''].join(), lettered = [team, paint, bed, sex, accessories.includes('grafismo'), this.slogan].join();
    if (worn !== this.worn) this.rider.dress(this.driver, team);
    if (printed !== this.printed) withFonts(() => drawAtlas(this.atlas, { look: this.driver, team: this.loadout!.team, name: this.name ?? NICKNAME[this.driver.sex] }), () => this.alive);
    if (lettered !== this.lettered) {
      withFonts(() => drawPaint(this.paint, this.loadout!, this.driver.sex, this.slogan), () => this.alive);
      const f = FINISH[paint];
      this.look.uShine.value = f.metal;
      this.look.uRust.value = f.rust;
    }
    [this.worn, this.printed, this.lettered] = [worn, printed, lettered];
  }

  setLoadout(l: Loadout, pedaling = false, day = 1) {
    this.slogan = tailgateSlogan(l.bed, day);
    const switched = pedaling !== this.pedaling;
    this.pedaling = pedaling;
    this.loadout = { ...l };
    // Whatever is in the bed gets tied down again, with what there is now.
    this.tied = null;
    this.places = pedaling ? [] : seatPlan(l);
    const dirty = new Set<Layer>();
    const body = pedaling ? [TRICYCLE] : BODY_PARTS;
    const fresh = body.filter((p) => this.rebuild(p, l, dirty, false));
    // Big silhouettes shade the whole vehicle; a small bolt-on only needs its own shading refreshed.
    const wide = fresh.some((p) => p.id === 'bed' || p.id === 'canopy');
    if (fresh.length) {
      const all = body.map((p) => this.built.get(p.id)!.chunks);
      const targets = wide ? all : fresh.map((p) => this.built.get(p.id)!.chunks);
      bakeOcclusion(targets.flatMap((c) => LAYERS.map((n) => c[n])), all.flatMap((c) => [c.solid, c.paint, c.roof]), true);
    }
    // Wheels spin, so they only occlude themselves.
    if (!pedaling) for (const p of WHEEL_PARTS) this.rebuild(p, l, dirty, true);
    for (const n of switched || wide ? LAYERS : dirty) this.merge(n);

    this.dress();
  }

  lash(load: readonly Load[], dt: number) {
    this.thrown = Math.min(1, this.thrown + dt / THROW);
    this.look.uThrown.value = ARC * (1 - this.thrown) ** 2;
    const { tied, ropes } = this;
    if (load.length === tied?.length && load.every((i, n) => i === tied[n])) return;
    this.tied = [...load];
    this.thrown = 0;
    this.look.uThrown.value = ARC;
    ropes.visible = load.length > 0;
    if (!ropes.visible) return;
    const kit = new Kit(), { bed } = this;
    lash(kit, this.loadout!, load, this.root.userData.canopy === false);
    ropes.geometry.dispose();
    ropes.geometry = toGeometry([kit.build().solid]);
    // Anything with a matrix can be a bone: the pieces of the load move the ropes themselves.
    ropes.skeleton.dispose();
    ropes.bind(new THREE.Skeleton([this.rig.bone('body'), ...load.map((i) => i.obj)] as THREE.Bone[], [IDENTITY, ...load.map(({ home, rest }) => new THREE.Matrix4().makeTranslation(-bed.position.x - home.x, -bed.position.y - rest, -bed.position.z - home.z))]), IDENTITY);
  }

  private rebuild(p: Part, l: Loadout, dirty: Set<Layer>, own: boolean): boolean {
    const key = p.key(l), was = this.built.get(p.id);
    if (was?.key === key) return false;
    const kit = new Kit();
    p.build(kit, l);
    const chunks = kit.build();
    if (own) bakeOcclusion([chunks.solid], [chunks.solid], false);
    this.built.set(p.id, { key, chunks });
    for (const n of LAYERS) if (chunks[n].n || was?.chunks[n].n) dirty.add(n);
    return true;
  }

  private merge(n: Layer) {
    // Shadow casters first, so the shadow pass can stop before the small stuff.
    const m = this.meshes[n], big: Chunk[] = [], small: Chunk[] = [];
    for (const p of this.pedaling ? [TRICYCLE] : [...BODY_PARTS, ...WHEEL_PARTS]) {
      const c = this.built.get(p.id)!.chunks[n];
      if (c.n) (p.noShadow ? small : big).push(c);
    }
    m.geometry.dispose();
    m.geometry = toGeometry([...big, ...small]);
    m.visible = big.length + small.length > 0;
    m.userData.used = m.visible;
    m.userData.casters = big.reduce((s, c) => s + c.idx.length, 0);
  }

  update(p: MotocarPose, dt: number, night: number) {
    const l = this.loadout!, look = this.look;
    this.t += dt;
    if (this.pedaling && (p.throttle > 0.01 || p.reverse)) this.crank = (this.crank + dt * clamp(p.speed * 1.4, -6, 11)) % (2 * Math.PI);
    const crank = this.pedaling ? this.crank : undefined;
    this.rig.update(p, dt, G.uWind.value, crank);
    look.uDirt.value = clamp(p.dirt);
    look.uDamage.value = clamp(p.damage);
    look.uSoft.value.copy(this.rig.soft);
    this.heat = damp(this.heat, p.boost ? 1 : p.throttle * p.rpm * 0.16, p.boost ? 9 : 2.5, dt);
    // Toada drum pattern: two strong beats and a skip.
    const bar = (this.t * 2.1) % 2;
    this.beat = drum(bar, 0, 7) + drum(bar, 0.75, 9) * 0.6 + drum(bar, 1, 7) + drum(bar, 1.5, 9) * 0.7;
    look.uBeat.value = l.sound ? this.beat : 0;

    const fest = G.uFestival.value, blink = Math.sin(this.t * 9.4) > 0 ? 1 : 0;
    const lamp = p.headlight ? LAMP_POWER[l.lights] * (1.3 + night * 7) : 0;
    this.glow(GLOW.head, lamp, lamp * LAMP_GREEN[l.lights], lamp * LAMP_BLUE[l.lights]);
    this.glow(GLOW.tail, (p.headlight ? 0.2 + night * 0.35 : 0) + (p.brake > 0.05 ? 2.3 : 0));
    this.glow(GLOW.reverse, p.reverse ? 2.4 : 0);
    this.glow(GLOW.indL, p.steer > 0.2 ? blink * 2.4 : 0);
    this.glow(GLOW.indR, p.steer < -0.2 ? blink * 2.4 : 0);
    const led = (l.lights > 0 || l.bed === 3 ? 0.45 + night * 1.25 + fest * 0.5 : 0) * (0.85 + this.beat * 0.2);
    const red = l.team === 'garantido';
    this.glow(GLOW.ledA, led * (red ? 1.25 : 0.05), led * (red ? 0.07 : 0.36), led * (red ? 0.06 : 1.35));
    this.glow(GLOW.ledB, led * 1.05, led * 0.62, led * 0.1);
    this.glow(GLOW.heat, this.heat * 4.2, this.heat * 1.15, this.heat * 0.22);
    const g = 0.5 + night * 0.25 + this.heat * 1.7;
    this.glow(GLOW.guarana, g * 0.3, g, g * 0.08);
    this.glow(GLOW.dial, 0.16 + night * 1.1);
    this.glow(GLOW.spot, p.headlight && l.lights === 2 ? 1.6 + night * 7 : 0);

    const beam = p.headlight ? night * BEAM_POWER[l.lights] : 0;
    this.beam.material.uniforms.strength.value = beam;
    this.beam.visible = beam > 0.004;
    const under = l.lights ? (0.01 + night * 0.34) * (p.airborne ? 0.35 : 1) * (0.85 + this.beat * 0.18) : 0;
    const uu = this.under.material.uniforms;
    uu.strength.value = under;
    this.under.visible = under > 0.01;
    const mixG = l.lights === 2 ? 0.5 + 0.5 * Math.sin(this.t * 1.7) : 0;
    if (red) (uu.tint.value as THREE.Color).setRGB(1, 0.02 + mixG * 0.26, 0.03);
    else (uu.tint.value as THREE.Color).setRGB(0.01, 0.13 + mixG * 0.4, 1);

    const steer = this.rig.bone('steer');
    steer.updateMatrix();
    this.tmp.copy(this.lampLocal).applyMatrix4(steer.matrix);
    this.headlight.x = this.tmp.x;
    this.headlight.y = this.tmp.y;
    this.headlight.z = this.tmp.z;
    this.rider.update(p, dt, steer.matrix, l.sound / 3, this.beat, crank);
    this.meshes.roof.visible = this.meshes.roof.userData.used === true && this.root.userData.canopy !== false;
    this.meshes.gear.visible = this.meshes.gear.userData.used === true && !this.ropes.visible;
  }

  private glow(ch: number, r: number, g = r, b = r) {
    const a = this.look.uGlow.value;
    a[ch * 3] = r;
    a[ch * 3 + 1] = g;
    a[ch * 3 + 2] = b;
  }

  /** y is the top of the seat cushion. Asked for every frame, so it only changes with the loadout. */
  seats() {
    return this.places;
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
    for (const m of [...Object.values(this.meshes), this.ropes]) m.geometry.dispose();
    this.ropes.skeleton.dispose();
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

export const createMotocar = (loadout: Loadout, driver: DriverLook = defaultLook(loadout.team), name?: string): MotocarModel => new Motocar(loadout, driver, name);
