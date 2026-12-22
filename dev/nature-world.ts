/** Stand-ins for the parts of the island other modules build: roads, blocks, houses and water. */
import * as THREE from 'three';
import { Batcher } from '../src/gfx/batcher';
import { lotCorners, type Layout } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

const COLORS = [0xe8b04a, 0xd9734e, 0x6fb7a8, 0xf2e3c6, 0x7fa9d6, 0xe69aa6, 0xb7cf7a];

export function standIns(layout: Layout): THREE.Group {
  const out = new THREE.Group();
  const b = new Batcher();
  for (const e of layout.edges) {
    if (e.surface === 'wood') continue;
    const name = e.surface === 'dirt' ? 'dirt' : 'asphalt';
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i];
      const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 3));
      const nx = (-(bz - az) / l) * (e.width / 2), nz = ((bx - ax) / l) * (e.width / 2);
      for (let k = 0; k < n; k++) {
        const p = [k / n, (k + 1) / n].map((t) => [ax + (bx - ax) * t, az + (bz - az) * t]);
        const v = (q: number[], s: number): [number, number, number] => [q[0] + nx * s, terrainHeight(q[0] + nx * s, q[1] + nz * s) + 0.01, q[1] + nz * s];
        b.at(p[0][0], 0, p[0][1]);
        b.setMatrix(new THREE.Matrix4());
        b.quad(name, v(p[0], 1), v(p[1], 1), v(p[1], 0), v(p[0], 0)).quad(name, v(p[0], 0), v(p[1], 0), v(p[1], -1), v(p[0], -1));
      }
    }
  }
  for (const k of layout.blocks) b.poly('sidewalk', k.curb, (x, z) => terrainHeight(x, z) + 0.14);
  for (const l of layout.lots) {
    if (l.kind === 'vacant') continue;
    const h = l.kind === 'sobrado' ? 6.6 : 3.4;
    const y = Math.min(...lotCorners(l).map(([x, z]) => terrainHeight(x, z)));
    b.at(l.x, y, l.z, l.heading).box('plaster', 0, 0, -l.depth / 2, l.width, h, l.depth, { color: COLORS[l.id % COLORS.length], top: 'roofTile' });
  }
  out.add(b.build());
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.16, metalness: 0 }));
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = true;
  out.add(water);
  return out;
}
