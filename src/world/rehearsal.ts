/** Batucada and Marujada de Guerra, on the palco and out in the street. */
import * as THREE from 'three';
import { danceStep, drumLift, percussionGrip } from '../actors/people/clips';
import type { FrameCtx, PeopleSystem, Percussion, PersonHandle, Team, WorldModule } from '../core/contracts';
import { smoothstep, TAU } from '../core/math';
import { Batcher } from '../gfx/batcher';
import { boiCostume, boiGeometry, boiHead, HEAD_ON_BODY, tripaLeg } from '../gfx/boi';
import { mat, matClone } from '../gfx/materials';
import type { Visibility } from '../gfx/visibility';
import { MIKES, MIKES_Z, PALCO_Z, STAGE_H } from './arena/currais';
import { alongPoly, CURB_H, type Layout } from './layout';
import { groundY } from './streets/ground';
import { heartShape, starShape } from './streets/painter';

const IVORY = 0xfff3dc, GOLD = 0xffc32b;
const main = (team: Team) => team === 'garantido' ? 0xe01f26 : 0x1562ed;

/** The rim is at the same height on surdos and caixinhas. */
function drumKit(team: Team) {
  const b = new Batcher(0);
  const red = team === 'garantido', color = main(team);
  const radius = 0.278, top = 0.86, depth = 0.46, z = 0.42;
  b.cyl('matte', 0, top - depth, z, radius, radius, depth, 16, { color, bottomCap: true });
  for (const y of [top - depth, top - 0.042]) {
    b.cyl('matte', 0, y, z, 0.293, 0.293, 0.042, 16, { color: GOLD });
    b.cyl('matte', 0, y + 0.012, z, 0.296, 0.296, 0.018, 16, { color: IVORY });
  }
  b.cyl('matte', 0, top, z, 0.27, 0.27, 0.008, 16, { color: IVORY });
  for (let i = 1; i < 8; i++) {
    const a = i * TAU / 8;
    b.cyl('matte', 0.283 * Math.sin(a), top - depth, z + 0.283 * Math.cos(a), 0.011, 0.011, depth, 4, { color: IVORY });
  }
  const emblem = red ? heartShape(0.29, 18) : starShape(0.17, 0.48);
  for (const [i, [x, y]] of emblem.entries()) {
    const [u, v] = emblem[(i + 1) % emblem.length];
    b.triangle('matte', [0, 0.63, 0.703], [u, 0.63 + v, 0.703], [x, 0.63 + y, 0.703], { color: IVORY });
  }
  return b;
}

function mallets(roll: boolean) {
  const b = new Batcher(0);
  b.cyl('matte', 0, -0.09, 0, 0.016, roll ? 0.008 : 0.012, 0.39, 6, { color: 0xffcb76 });
  const r = roll ? 0.014 : 0.036;
  b.sphere('matte', 0, 0.3, 0, r, r * 1.15, r, 8, { color: IVORY });
  return b;
}

function rocar(team: Team) {
  const b = new Batcher(0);
  for (const end of [-1, 1]) {
    b.box('matte', end * 0.31, -0.128, 0, 0.028, 0.256, 0.04, { color: main(team), bottom: true });
    b.box('matte', end * 0.215, -0.11, 0, 0.035, 0.22, 0.046, { color: 0x472713, bottom: true });
    b.box('matte', 0, end * 0.118 - 0.014, 0, 0.64, 0.028, 0.04, { color: main(team), bottom: true });
  }
  for (const i of [-4, -2, -1, 0, 1, 2, 4]) {
    const x = i * 0.066;
    b.cyl('matte', x, -0.11, 0, 0.006, 0.006, 0.22, 4, { color: GOLD });
    for (const y of [-0.068, -0.005, 0.058]) {
      b.cyl('matte', x, y, 0, 0.034, 0.021, 0.015, 7, { color: 0xeaf4ff, bottomCap: true });
      b.cyl('matte', x, y - 0.017, 0, 0.022, 0.034, 0.015, 7, { color: 0xb7c4cf, bottomCap: true });
    }
  }
  return b;
}

function palminha(team: Team) {
  const b = new Batcher(0);
  b.box('matte', 0, -0.11, 0, 0.046, 0.26, 0.12, { color: 0xa85d2e, bottom: true });
  for (const y of [-0.105, 0.114]) {
    b.box('matte', 0, y, 0, 0.047, 0.03, 0.122, { color: main(team), bottom: true });
    b.box('matte', 0, y + 0.012, 0, 0.048, 0.007, 0.123, { color: IVORY });
  }
  return b;
}

function band(team: Team, count: number, street: boolean) {
  const group = new THREE.Group();
  const finish = street ? mat('matte') : matClone('matte', { color: 0xffffff });
  group.name = team === 'garantido' ? 'batucada' : 'marujada';
  const instances = (name: string, b: Batcher, n = count) => {
    const mesh = new THREE.InstancedMesh(b.geometries().get('matte')!, finish, n);
    mesh.name = name;
    return mesh;
  };
  const drums = instances('drums', drumKit(team)), sticks = instances('mallets', mallets(false), count * 2);
  const snares = instances('baquetas', mallets(true), count * 2);
  const shakers = instances('rocar', rocar(team)), blocks = instances('palminhas', palminha(team), count * 2);
  const straps = new Batcher(0);
  for (const side of [-1, 1]) {
    straps.tube('matte', [side * 0.15, 1.31, 0.055], [side * 0.225, 0.83, 0.26], 0.027, 5, { color: GOLD });
  }
  const harnesses = instances('straps', straps);
  const shadow = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x09091b, opacity: 0.42, transparent: true, depthWrite: false }), count + 1);
  shadow.name = 'footprints';
  const meshes = [drums, sticks, snares, shakers, blocks, harnesses, shadow];
  const formation = street
    ? new THREE.Sphere(new THREE.Vector3(0, 1, -1.5), 5.5)
    : new THREE.Sphere(new THREE.Vector3(0, 1, 0), 9.5);
  for (const m of meshes) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The performers stay in formation. Bound all poses, including the boi's moving footprint.
    m.boundingSphere = street && m === shadow ? new THREE.Sphere(new THREE.Vector3(), 9) : formation;
    group.add(m);
  }
  const base = new THREE.Matrix4(), pose = new THREE.Matrix4(), tip = new THREE.Vector3();
  const rot = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const stamp = (i: number, x: number, y: number, z: number, w: number, d: number) =>
    shadow.setMatrixAt(i, pose.makeScale(w, 1, d).setPosition(x, y + 0.028, z));
  return {
    group,
    setGround(y: number) {
      formation.center.y = 1 + y;
      shadow.boundingSphere!.center.y = 1 + y;
    },
    begin(night: number) {
      if (!street) finish.color.setScalar(1 + night * 2.7);
      for (const m of meshes) m.count = 0;
    },
    player(i: number, x: number, y: number, z: number, turn: number, beat: number, instrument: Percussion) {
      const dip = 0.018 * (1 + Math.cos(TAU * beat));
      base.makeRotationY(turn).setPosition(x, y, z);
      stamp(i, x, y, z + 0.12, 0.42, 0.46);
      if (instrument === 'rocar') {
        percussionGrip(beat, 1, true, tip);
        pose.makeRotationX(Math.sin(beat * TAU * 2) * 0.36).setPosition(tip.x - 0.215, tip.y, tip.z);
        shakers.setMatrixAt(shakers.count++, pose.premultiply(base));
        return;
      }
      if (instrument === 'palminha') {
        for (const side of [-1, 1] as const) {
          percussionGrip(beat, side, false, tip);
          pose.makeRotationZ(-side * (Math.abs(tip.x) - 0.024) * 1.7).setPosition(tip);
          blocks.setMatrixAt(blocks.count++, pose.premultiply(base));
        }
        return;
      }
      const roll = instrument === 'caixa', pair = roll ? snares : sticks;
      harnesses.setMatrixAt(harnesses.count++, base);
      // The shallower caixas sit higher on the strap, keeping both rims within reach.
      const height = roll ? 0.46 : 1;
      pose.makeScale(roll ? 0.85 : 1, height, 1).setPosition(0, 0.86 * (1 - height) - dip, 0);
      drums.setMatrixAt(drums.count++, pose.premultiply(base));
      for (const side of [-1, 1] as const) {
        const lift = drumLift(beat, side, roll);
        const height = 1.035 + 0.3 * lift;
        const rise = THREE.MathUtils.lerp(0.868 - dip + (roll ? 0.01 : 0.035) - height, 0.25, lift);
        tip.set(-side * 0.11, rise, Math.sqrt(0.3 ** 2 - 0.11 ** 2 - rise ** 2)).normalize();
        rot.setFromUnitVectors(up, tip);
        pose.makeRotationFromQuaternion(rot).setPosition(side * 0.225, height, 0.315);
        pair.setMatrixAt(pair.count++, pose.premultiply(base));
      }
    },
    finish(pos?: THREE.Vector3) {
      shadow.count = count + (pos ? 1 : 0);
      if (pos) stamp(count, pos.x, pos.y, pos.z, 0.84, 1.05);
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function dancingOx(team: Team) {
  const ox = new THREE.Group(), cloth = new THREE.Group();
  ox.name = `boi-${team}`;
  const fabric = mat('matte');
  const body = new THREE.Mesh(boiGeometry(boiCostume(team, 0.06)), fabric);
  const head = new THREE.Mesh(boiGeometry(boiHead(team, 0.05)), fabric);
  const left = new THREE.Mesh(boiGeometry(tripaLeg(team, 1)), fabric);
  const right = new THREE.Mesh(boiGeometry(tripaLeg(team, -1)), fabric);
  const hip = 0.86;
  body.position.y = -hip;
  head.name = 'head';
  head.position.set(...HEAD_ON_BODY.at);
  head.position.y -= hip;
  head.scale.setScalar(HEAD_ON_BODY.scale);
  cloth.add(body, head);
  ox.add(cloth, left, right);
  ox.scale.setScalar(1.24);
  return {
    ox,
    dance(beat: number) {
      const cycle = THREE.MathUtils.euclideanModulo(beat, 16);
      const step = danceStep((cycle % 4) / 4);
      const swing = Math.sin(beat * Math.PI / 2), strike = Math.cos(beat * TAU);
      // Alternate two side steps, a bow to the crowd and a full pirouette.
      const bow = smoothstep(7, 8.4, cycle) * (1 - smoothstep(8.4, 10, cycle));
      const spin = smoothstep(12, 14, cycle) * TAU;
      ox.rotation.y = swing * 0.68 + (team === 'garantido' ? spin : -spin);
      cloth.position.set(step.x * 0.32, hip - 0.04 * strike - 0.17 * bow, 0);
      cloth.rotation.set(0.07 * strike + 0.5 * bow, 0, 0.13 * Math.sin(beat * Math.PI));
      head.rotation.set(HEAD_ON_BODY.tilt + 0.13 * strike + 0.23 * bow, 0.3 * swing, -0.16 * swing);
      left.position.set(step.L - step.x - 0.19, step.left * 0.18, -0.12 + step.left * 0.15);
      right.position.set(step.R - step.x + 0.19, step.right * 0.18, 0.12 + step.right * 0.15);
      left.scale.y = 1 - step.left * 0.2;
      right.scale.y = 1 - step.right * 0.2;
      return step.x;
    },
  };
}

function ensemble(team: Team, people: PeopleSystem, street: boolean, visibility?: Visibility) {
  const group = new THREE.Group(), count = street ? 16 : 18, drums = band(team, count, street);
  const boi = street ? dancingOx(team) : null;
  group.name = `${street ? 'ensaio' : 'palco'}-${team}`;
  group.add(drums.group);
  if (boi) group.add(boi.ox);
  const players: PersonHandle[] = [];
  const sections: Percussion[] = ['surdo', 'caixa', 'rocar', 'palminha'];
  group.visible = false;
  return {
    group,
    show(x: number, y: number, z: number, heading: number) {
      group.position.set(x, y, z);
      group.rotation.y = heading;
      if (street) drums.setGround(groundY(x, z));
      group.updateMatrix();
      group.visible = true;
      for (let i = 0; i < count; i++) {
        const instrument = sections[street ? Math.floor(i / 4) : (i % 9 + Math.floor(i / 9) * 2) % 4];
        const h = people.spawn({ kind: 'fan', seed: (street ? 182 : 420) + i * 37, team, drum: instrument, onStage: !street });
        const col = street ? i % 4 - 1.5 : i % 9 - 4;
        const row = street ? Math.floor(i / 4) : Math.floor(i / 9);
        const px = street ? col * 1.34 : col * 1.88 + (row ? 0.38 : -0.38);
        const pz = street ? 0.85 - 1.63 * row - Math.abs(col) * (team === 'garantido' ? 0.42 : -0.32) : 1.25 - 2.4 * row;
        const turn = street ? -col * 0.105 : -col * 0.036;
        h.pos.set(px, 0, pz).applyMatrix4(group.matrix);
        if (street) h.pos.y = groundY(h.pos.x, h.pos.z);
        h.heading = heading + turn;
        players.push(h);
      }
      if (!street) for (const [i, mx] of MIKES.entries()) {
        const singer = people.spawn({ kind: 'fan', seed: 193 + i * 13, team, onStage: true });
        singer.pos.set(x + mx, y, z + MIKES_Z - PALCO_Z - 0.35);
        singer.anim = 'talk';
        players.push(singer);
      }
    },
    hide() {
      group.visible = false;
      for (const h of players) people.remove(h);
      players.length = 0;
    },
    update(ctx: FrameCtx) {
      const beat = ctx.musicBeat ?? ctx.time * 2;
      const a = group.rotation.y, cos = Math.cos(a), sin = Math.sin(a);
      if (boi) {
        const x = boi.dance(beat) * 2.8 + 0.82 * Math.sin(beat * TAU / 8);
        const z = 5 + Math.sin(beat * TAU / 8) * 0.85;
        boi.ox.position.set(x, groundY(group.position.x + x * cos + z * sin, group.position.z - x * sin + z * cos), z);
      }
      const { x, y, z } = group.position;
      drums.group.visible = street || !visibility?.hidden(x - 9, y - 0.1, z - 3, x + 9, y + 2.5, z + 3);
      if (!drums.group.visible) return;
      drums.begin(ctx.night);
      for (let i = 0; i < count; i++) {
        const h = players[i];
        const dx = h.pos.x - group.position.x, dz = h.pos.z - group.position.z;
        drums.player(i, dx * cos - dz * sin, h.pos.y - group.position.y, dx * sin + dz * cos, h.heading - a, beat, h.look.drum!);
      }
      drums.finish(boi?.ox.position);
    },
  };
}

/** Lazily build each side once. Release the actors back to the town on departure. */
export function createRehearsals(layout: Layout, people: PeopleSystem, visibility?: Visibility): WorldModule {
  const group = new THREE.Group();
  const stages = (['garantido', 'caprichoso'] as const).map(team => {
    const yard = layout.place(`curral_${team}`);
    const z = yard.z + PALCO_Z;
    let stage: ReturnType<typeof ensemble> | undefined;
    return (ctx: FrameCtx) => {
      if (Math.hypot(ctx.camera.position.x - yard.x, ctx.camera.position.z - z) > 74) {
        if (stage?.group.visible) stage.hide();
        return;
      }
      if (!stage) {
        stage = ensemble(team, people, false, visibility);
        group.add(stage.group);
      }
      if (!stage.group.visible) stage.show(yard.x, yard.y + CURB_H + STAGE_H, z, 0);
      stage.update(ctx);
    };
  });
  const sides = new Map<Team, ReturnType<typeof ensemble>>();
  let active: ReturnType<typeof ensemble> | undefined;
  return {
    group, colliders: [],
    update(ctx) {
      for (const stage of stages) stage(ctx);
      const event = layout.streetEvent;
      const live = event?.kind === 'rehearsal' && event.team && event.edge !== undefined &&
        Math.hypot(ctx.camera.position.x - event.x, ctx.camera.position.z - event.z) < 80;
      const team = live ? event.team : undefined;
      if (active && (!team || active !== sides.get(team))) {
        active.hide();
        active = undefined;
      }
      if (!team || !event) return;
      if (!active) {
        active = sides.get(team);
        if (!active) {
          active = ensemble(team, people, true);
          sides.set(team, active);
          group.add(active.group);
        }
        const edge = layout.edges[event.edge!], mid = alongPoly(edge.pts, edge.length / 2);
        active.show(event.x, 0, event.z, Math.atan2(-mid.dx, -mid.dz));
      }
      active.update(ctx);
    },
  };
}
