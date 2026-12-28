/**
 * Everything the motocar can carry. Geometry is built once per (kind, variant) and shared; every created object is a
 * light Group of 1-4 meshes with its origin at the centre of the base, facing +z.
 */
import * as THREE from 'three';
import { CARGO, type CargoKind } from '../contracts';
import { alegoriaArara } from './arara';
import { boiCaprichoso, boiGarantido } from './boi';
import { alegoriaCobra } from './cobra';
import { acai, caixaPeixe, frutas, gelo, pirarucu } from './food';
import { botijao, caixa, engradado, farinha, galao, mala, remedio } from './goods';
import { alegoriaOnca } from './onca';
import { caixaSom, colchao, fogao, geladeira, sofa, tambor, tv } from './home';
import { cargoMat, clearMat, ghostMats, gust } from './material';
import type { Model, Rig } from './model';
import { arCondicionado, cama, rede, ventilador } from './mudanca';
import { bodo, caboquinho, flau, pacova, piracui, tacaca } from './quitutes';
import { relief, type Relief } from './relief';
import { castanha, mel, verdura } from './roca';

/** [number of distinct variants, builder] */
const BUILDERS: Record<CargoKind, [number, (variant: number) => Model]> = {
  botijao: [8, botijao], galao: [1, galao], engradado: [2, engradado], caixa: [3, caixa], farinha: [2, farinha], remedio: [1, remedio], mala: [4, mala],
  caixaPeixe: [2, caixaPeixe], pirarucu: [1, pirarucu], acai: [2, acai], gelo: [2, gelo], frutas: [2, frutas],
  pacova: [2, pacova], tacaca: [2, tacaca], piracui: [2, piracui], bodo: [2, bodo], flau: [2, flau], caboquinho: [2, caboquinho],
  verdura: [2, verdura], castanha: [2, castanha], mel: [2, mel],
  geladeira: [4, geladeira], sofa: [3, sofa], tv: [2, tv], colchao: [2, colchao], fogao: [3, fogao],
  cama: [4, cama], arCondicionado: [2, arCondicionado], ventilador: [3, ventilador], rede: [3, rede],
  tamborBatucada: [1, () => tambor('garantido')], tamborMarujada: [1, () => tambor('caprichoso')], caixaSom: [2, caixaSom],
  alegoriaOnca: [1, alegoriaOnca], alegoriaArara: [1, alegoriaArara], alegoriaCobra: [1, alegoriaCobra],
  boiGarantido: [1, boiGarantido], boiCaprichoso: [1, boiCaprichoso],
};

const cache = new Map<string, Model & { relief: Relief }>();

function model(kind: CargoKind, seed: number) {
  const [n, build] = BUILDERS[kind];
  const variant = ((Math.floor(seed) % n) + n) % n;
  const key = `${kind}${variant}`;
  let m = cache.get(key);
  if (!m) {
    const built = build(variant);
    cache.set(key, (m = { ...built, relief: relief(built.parts, CARGO[kind].size, built.tied) }));
  }
  return m;
}

/** Small trims are too tiny to matter in the shadow map: draw only the large parts, which come first in the index. */
const trimShadow: THREE.Object3D['onBeforeShadow'] = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(0, geometry.userData.shadowCount as number);
const restore: THREE.Object3D['onAfterShadow'] = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(0, Infinity);

/** `seed` picks colours, labels and wear. Shared geometry and materials: never dispose or mutate them. `userData.relief` is its shape from above. */
export function createCargo(kind: CargoKind, seed = 0): THREE.Object3D {
  const m = model(kind, seed);
  const g = new THREE.Group();
  g.name = `cargo:${kind}`;
  const parts: Rig['parts'] = {};
  for (const p of m.parts) {
    const mesh = new THREE.Mesh(p.geo, p.clear ? clearMat() : cargoMat());
    mesh.name = p.name ?? kind;
    if (p.pos) mesh.position.set(...p.pos);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.onBeforeShadow = trimShadow;
    mesh.onAfterShadow = restore;
    if (p.name) parts[p.name] = mesh;
    else {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
    }
    (p.parent ? parts[p.parent] : g).add(mesh);
  }
  g.userData.relief = m.relief;
  if (m.animate) g.userData.rig = { parts, animate: m.animate, phase: (seed * 0.37) % 1, last: new THREE.Vector3(), moved: false, draught: 0, blown: 0 } satisfies Rig;
  return g;
}

const vel = new THREE.Vector3();
const inv = new THREE.Matrix3();

/** Per-frame animation (wings, eyelids, nodding heads, ribbons and fans in the slipstream). No-op for inanimate goods. */
export function updateCargo(obj: THREE.Object3D, dt: number, time: number, night: number): void {
  const rig = obj.userData.rig as Rig | undefined;
  if (!rig) return;
  const e = obj.matrixWorld.elements;
  if (rig.moved && dt > 0) {
    // Slipstream seen from the prop: ribbons trail behind the direction of travel.
    vel.set(rig.last.x - e[12], rig.last.y - e[13], rig.last.z - e[14]).divideScalar(dt);
    vel.applyMatrix3(inv.setFromMatrix4(obj.matrixWorld).transpose());
    rig.draught += (THREE.MathUtils.clamp(-vel.z, -30, 30) - rig.draught) * (1 - Math.exp(-1.6 * dt));
    rig.blown += rig.draught * dt;
    gust.value.lerp(vel.multiplyScalar(0.012).clampLength(0, 0.17), 1 - Math.exp(-5 * dt));
  }
  rig.last.set(e[12], e[13], e[14]);
  rig.moved = true;
  rig.animate(rig, time + rig.phase * 7, night);
}

/** Glowing silhouette of an item, for highlighting it on the road. Static; casts no shadow. */
export function createGhost(kind: CargoKind): THREE.Object3D {
  const g = new THREE.Group();
  g.name = `ghost:${kind}`;
  const [depth, glow] = ghostMats();
  const nodes: Record<string, THREE.Object3D> = {};
  for (const p of model(kind, 0).parts) {
    const node = new THREE.Group();
    if (p.pos) node.position.set(...p.pos);
    for (const [mat, order] of [[depth, 1], [glow, 2]] as const) {
      const mesh = new THREE.Mesh(p.geo, mat);
      mesh.renderOrder = order;
      node.add(mesh);
    }
    if (p.name) nodes[p.name] = node;
    (p.parent ? nodes[p.parent] : g).add(node);
  }
  return g;
}
