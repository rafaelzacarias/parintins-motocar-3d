/**
 * Character bench. Everything lives on one page so a single load serves every shot:
 *   z = 0     twelve different people, close together
 *   z = -12   the same cast in every animation
 *   z = -45   a stand with 1500 fans, red against blue
 *   z = 60    a parade row facing the camera whose nearest members are full characters
 *   __street  pedestrians on the real sidewalks around any point; look there once before advancing time
 */
import * as THREE from 'three';
import { createPeople } from '../src/actors/people';
import { Pedestrians } from '../src/actors/pedestrians';
import type { CrowdPoint, PersonAnim, PersonHandle, PersonKind, Team } from '../src/core/contracts';
import { hash } from '../src/core/rng';
import { harness, type Harness } from './harness';

const CAST: [PersonKind, number, Team | null][] = [
  ['man', 3, null], ['woman', 5, null], ['kid', 2, null], ['elder', 4, null], ['tourist', 1, null], ['fan', 6, 'garantido'],
  ['fan', 3, 'caprichoso'], ['worker', 2, null], ['vendor', 7, null], ['woman', 12, null], ['kid', 9, null], ['man', 14, null],
];
const ANIMS: PersonAnim[] = ['idle', 'walk', 'run', 'sit', 'hold', 'wave', 'cheer', 'dance', 'talk', 'panic', 'carry', 'photo', 'pose', 'selfie'];
const SPEED: Partial<Record<PersonAnim, number>> = { walk: 1.35, run: 3.8 };

/** Terraces 60 m wide: west half red, east half blue. */
function stand(scene: THREE.Scene): CrowdPoint[] {
  const pts: CrowdPoint[] = [];
  const step = new THREE.InstancedMesh(new THREE.BoxGeometry(60, 0.45, 0.85), new THREE.MeshStandardMaterial({ color: 0xb9b2a6 }), 15);
  for (let row = 0; row < 15; row++) {
    const y = (row + 1) * 0.45, z = -45 - row * 0.85;
    step.setMatrixAt(row, new THREE.Matrix4().makeTranslation(0, y - 0.225, z));
    for (let i = 0; i < 100; i++) {
      const x = (i - 49.5) * 0.58 + (hash(i, row, 1) - 0.5) * 0.14;
      if (Math.abs(x) > 0.8) pts.push({ x, y, z: z + (hash(i, row, 2) - 0.5) * 0.12, heading: (hash(i, row, 3) - 0.5) * 0.3, team: x < 0 ? 'garantido' : 'caprichoso' });
    }
  }
  step.receiveShadow = true;
  scene.add(step);
  return pts;
}

/** Fans two deep along a kerb, like Av. Amazonas on the big night. */
function parade(): CrowdPoint[] {
  const pts: CrowdPoint[] = [];
  for (let i = 0; i < 74; i++) for (let row = 0; row < 2; row++) {
    if (hash(i, row, 9) < 0.28) continue;
    const x = (i - 36.5) * 0.95 + (hash(i, row, 4) - 0.5) * 0.5;
    pts.push({ x, y: 0, z: 60 + row * 0.75 + (hash(i, row, 5) - 0.5) * 0.24, heading: Math.PI, team: x < 0 ? 'garantido' : 'caprichoso' });
  }
  return pts;
}

/** The ground around a junction, painted by zone: enough to judge how people use the sidewalks. */
function street(h: Harness, cx: number, cz: number) {
  const g = new THREE.PlaneGeometry(130, 130, 160, 160).rotateX(-Math.PI / 2).translate(cx, 0, cz);
  const p = g.getAttribute('position');
  const color = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const q = h.layout.groundAt(p.getX(i), p.getZ(i));
    p.setY(i, q.y);
    c.set(q.zone === 'road' ? 0x5b5b60 : q.zone === 'sidewalk' ? 0xcabda6 : 0x7f9556).toArray(color, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true }));
  m.receiveShadow = true;
  h.scene.add(m);
}

harness((h) => {
  const t0 = performance.now();
  const people = createPeople(h.ctx.quality);
  const w = window as unknown as Record<string, unknown>;
  w.__buildMs = Math.round(performance.now() - t0);
  h.scene.add(people.group);
  let peds: Pedestrians | null = null;
  const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), honking: false };
  h.onTick((c) => {
    player.pos.copy(c.player);
    peds?.step(c.dt, player);
    people.update(c);
  });

  const line: PersonHandle[] = [];
  const cast = (list: [PersonKind, number, Team | null][], anim: PersonAnim = 'idle', speed = 0, heading = 0) => {
    for (const p of line.splice(0)) people.remove(p);
    list.forEach(([kind, seed, team], i) => {
      const p = people.spawn({ seed, kind, team });
      p.pos.set((i - (list.length - 1) / 2) * 0.92, 0, 0);
      p.heading = heading;
      p.anim = anim;
      p.speed = speed;
      line.push(p);
    });
  };
  cast(CAST);
  ANIMS.forEach((anim, i) => {
    for (let k = 0; k < 2; k++) {
      const [kind, seed, team] = CAST[(i * 5 + k * 7) % CAST.length];
      const p = people.spawn({ seed: seed + 20 + k, kind, team });
      p.pos.set((i - (ANIMS.length - 1) / 2) * 1.35, 0, -12 - k * 1.8);
      p.anim = anim;
      p.speed = SPEED[anim] ?? 0;
    }
  });
  const crowd = people.addCrowd(stand(h.scene), { seated: true });
  const row = people.addCrowd(parade(), { near: true });
  row.excitement = 0.8;
  Object.assign(w, {
    __cast: cast,
    __crowd: crowd,
    __row: row,
    __street(x = 0, z = 260) {
      street(h, x, z);
      peds ??= new Pedestrians(h.layout, people, h.ctx.quality);
    },
    __honk(on: boolean) {
      player.honking = on;
    },
  });
}, { ground: true });
