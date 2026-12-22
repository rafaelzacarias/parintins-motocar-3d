/** South stage: two lobed decks around the exit portal, jungle set, video walls, river waves and the allegories. */
import * as THREE from 'three';
import type { V3 } from '../../gfx/batcher';
import { artUv } from './art';
import { jaguar, macaw } from './beasts';
import { boiuna, featherSun, type FloatPart } from './boiuna';
import { doorway, LIVERY, type Parts, speaker } from './bowl';
import { face, HUE, mix, Sculpt } from './kit';
import type { LightRig } from './lit';
import { EXIT_HW, LOWER, type Side, stations, pt } from './plan';

export const DECK = 1.5;
const BACK = 60;
const CLEAR = 5.7;

export interface Stage {
  floats: FloatPart[];
  /** Jungle flats and waves: rigid, sculpt material. */
  set: Sculpt;
  jets: { p: V3; color: number; smoke?: boolean }[];
}

/** Outline of the west deck, clockwise from the portal; the east one mirrors it. */
const LOBE: [number, number][] = (() => {
  const c = new THREE.CatmullRomCurve3([[-EXIT_HW - 0.2, 34.6], [-8, 32.4], [-12.5, 30.6], [-18, 30.3], [-23, 32], [-26, 35.4], [-28.2, 40]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  return c.getSpacedPoints(18).map((v) => [v.x, v.z] as [number, number]);
})();

export function buildStage(p: Parts, rig: LightRig): Stage {
  const { b } = p;
  const set = new Sculpt();
  const jets: Stage['jets'] = [];
  b.at(0, 0, 0);
  for (const side of [-1, 1] as Side[]) {
    const c = LIVERY[side];
    const X = (x: number) => -side * x;
    const ring = [...LOBE, [-30.5, 46], [-31, BACK], [-EXIT_HW - 0.2, BACK]].map(([x, z]) => [X(x), z] as [number, number]);
    b.poly('woodDeck', ring, DECK, { color: 0x6a4a38 });
    // Front in two steps with light edges.
    const front = LOBE.map(([x, z]) => [X(x), z] as [number, number]);
    const step = front.map(([x, z]) => {
      const dx = x - X(-16.5), dz = z - 44, l = Math.hypot(dx, dz);
      const nx = x + (dx / l) * 1.3;
      return [Math.sign(nx) * Math.max(EXIT_HW + 0.15, Math.abs(nx)), z + (dz / l) * 1.3] as [number, number];
    });
    for (let i = 0; i < front.length - 1; i++) {
      const [ax, az] = front[i], [bx, bz] = front[i + 1], [cx, cz] = step[i], [dx, dz] = step[i + 1];
      const out: V3 = [(cx + dx - ax - bx) / 2, 0, (cz + dz - az - bz) / 2];
      face(b, 'metalPaint', [[ax, 0.72, az], [bx, 0.72, bz], [bx, DECK, bz], [ax, DECK, az]], out, { color: c.deep });
      face(b, 'metalPaint', [[cx, 0, cz], [dx, 0, dz], [dx, 0.72, dz], [cx, 0.72, cz]], out, { color: c.main });
      face(b, 'woodDeck', [[ax, 0.72, az], [bx, 0.72, bz], [dx, 0.72, dz], [cx, 0.72, cz]], [0, 1, 0], { color: 0x8a6248 });
    }
    p.led.line(front.map(([x, z]) => [x, DECK + 0.03, z] as V3), 0.08, { c: HUE.gold, glow: 1 });
    p.led.line(step.map(([x, z]) => [x, 0.75, z] as V3), 0.07, { c: c.hot, glow: 1 });
    for (let i = 3; i < step.length - 1; i++) p.solids.wall(front[i][0], front[i][1] + 0.3, front[i + 1][0], front[i + 1][1] + 0.3, 0, DECK, 2.2, 'stage');
    p.solids.box(X(-(EXIT_HW + 0.2 + 5) + 2.3), 0, 35.6, 4.6, DECK, 5.4, 0, 'wood', 'stage');
    p.solids.box(X(-(EXIT_HW + 30) / 2 + 0.2), 0, 48, 30 - EXIT_HW, DECK, 24, 0, 'wood', 'stage');

    // River waves rolling along the front of the deck.
    for (let i = 1; i < front.length - 1; i++) {
      const [x, z] = front[i];
      const a = Math.atan2(x - X(-16), z - 44);
      if (z > 38) continue;
      set.push(x, DECK - 0.55, z - 0.15, a).emblem(waveShape(1.5 + (i % 3) * 0.28, side), 0.16, 0.05, { c: i % 2 ? 0x12a7a0 : 0x1b7be0, glow: 0.35 }, { c: 0xe9ffff, glow: 0.5 }, 5).pop();
    }

    // Portal wall and the drum that carries each beast.
    b.box('plaster', side * (EXIT_HW + 0.75), 0, 49.6, 1.3, CLEAR + 0.9, 20.8, { color: mix(c.deep, 0x000000, 0.2), skip: '' });
    p.sign.push(side * (EXIT_HW + 0.06), 2.9, 49, -side * Math.PI / 2).poster(16.5, 2.2, artUv(c.art.band), { c: 0xffffff, glow: 0.7 }).pop();
    p.solids.box(side * (EXIT_HW + 0.75), 0, 49.8, 1.3, CLEAR + 0.9, 21, 0, 'concrete', 'stage');
    const bx = side < 0 ? -17.6 : 17.6;
    b.cyl('metalPaint', bx, DECK, 45.5, 7.4, 7, 0.9, 36, { color: c.deep }).cyl('metalPaint', bx, DECK + 0.9, 45.5, 6.2, 5.9, 0.7, 36, { color: HUE.gold });
    for (const [r, y] of [[7.42, DECK + 0.08], [7.02, DECK + 0.92], [6, DECK + 1.62]] as [number, number][]) p.led.line(Array.from({ length: 37 }, (_, i) => [bx + Math.cos((i / 36) * 6.2832) * r, y, 45.5 + Math.sin((i / 36) * 6.2832) * r] as V3), 0.07, { c: y > 2.8 ? HUE.gold : c.hot, glow: 1 });
    p.solids.cyl(bx, DECK, 45.5, 7, 9, 'stage');

    // Video wall on a truss frame, angled to the middle of the floor.
    const sx = side * 34.2, sz = 52.6;
    const yaw = Math.atan2(-sx, -14 - sz);
    b.at(sx, 0, sz, yaw);
    for (const x of [-5.6, 5.6]) for (const zz of [-1.3, -0.4]) b.tube('metalPaint', [x, 0, zz], [x, 15.4, zz], 0.13, 6, { color: 0xc9ced6 });
    for (let i = 0; i < 8; i++) for (const x of [-5.6, 5.6]) b.tube('metal', [x, i * 1.9, i % 2 ? -1.3 : -0.4], [x, (i + 1) * 1.9, i % 2 ? -0.4 : -1.3], 0.06, 4);
    b.box('metalPaint', 0, 6.1, -0.25, 13, 8.4, 0.5, { color: 0x17191f, bottom: true }).box('metalPaint', 0, 14.5, -0.3, 13.6, 0.9, 1.6, { color: c.main, bottom: true });
    b.at(0, 0, 0);
    p.screen.push(sx, 10.3, sz, yaw).panel([-6.2, -3.9, 0.03], [6.2, -3.9, 0.03], [6.2, 3.9, 0.03], [-6.2, 3.9, 0.03], [0, 0, 1, 1], { c: 0xffffff, glow: side < 0 ? 0 : 1, metal: 12.4 / 7.8 }).pop();
    p.led.push(sx, 0, sz, yaw).line([[-6.45, 6.15, 0.05], [6.45, 6.15, 0.05], [6.45, 14.45, 0.05], [-6.45, 14.45, 0.05], [-6.45, 6.15, 0.05]], 0.08, { c: HUE.gold, glow: 1 }).pop();
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const k of [-1, 1]) speaker(b, [sx + right.x * k * 7.6, 13.6, sz + right.z * k * 7.6], yaw, 9);
    for (const k of [-1, 1]) b.tube('metalPaint', [sx + right.x * k * 5.6, 14.9, sz + right.z * k * 5.6 - 0.3], [sx + right.x * k * 7.8, 14.9, sz + right.z * k * 7.8 - 0.3], 0.1, 5, { color: 0xc9ced6 });
    p.solids.box(sx, 0, sz - 0.5, 12, 15, 1.8, yaw, 'metal', 'stage');

    // Side wing between the deck and the stand.
    const end = stations(LOWER.thN, LOWER.thS).at(-1)!;
    const e0 = pt(side, end, 0.4, 0), e1 = pt(side, end, 18.8, 0);
    b.poly('concrete', [[X(-28.2), 40], [e0[0] + side * 0.5, e0[2] + 0.4], [e1[0], e1[2] + 0.3], [side * 41, BACK], [X(-31), BACK], [X(-30.5), 46]], 0.02, { color: 0x8d867b });
    // Low gate closing the gap at the floor's edge.
    const g0: V3 = [side * 26.1, 0, 33.7], g1: V3 = [X(-26.6), 0, 36.6];
    b.tube('metal', [g0[0], 1, g0[2]], [g1[0], 1, g1[2]], 0.05, 5);

    // South front towards Estrada Odovaldo Novo.
    const w = 34 - EXIT_HW;
    const mx = side * (EXIT_HW + w / 2);
    b.box('plaster', mx, 0, BACK + 0.8, w, 10.4, 1.4, { color: c.main }).box('tileWall', mx, 0, BACK + 1.56, w, 1.1, 0.12, { color: c.deep }).box('metalPaint', mx, 10.4, BACK + 0.8, w, 0.5, 1.8, { color: HUE.gold, bottom: true });
    b.box('plaster', side * 37.8, 0, BACK - 2.2, 7.4, 8.4, 1.2, { color: c.deep, rotY: side * 0.62 });
    for (let i = 0; i < 5; i++) b.box('concrete', side * (EXIT_HW + 1.2 + i * 6.7), 0, BACK + 1.75, 0.9, 11.4, 0.9, { color: HUE.white });
    p.sign.push(side * 13.1, 5.6, BACK + 1.64).poster(5.6, 7.6 * 0.55, artUv(c.art.mural), { c: 0xffffff, glow: 0.35 }).pop();
    p.sign.push(side * 26.6, 5.6, BACK + 1.64).poster(5.6, 7.6 * 0.55, artUv('muralN'), { c: 0xffffff, glow: 0.35 }).pop();
    p.sign.push(side * 19.8, 7.6, BACK + 1.64).poster(5.4, 1.35, artUv('camarote'), { c: 0xffffff, glow: 0.6 }).pop();
    doorway(p, [side * 19.8, 0, BACK + 1.54], 0, 3.4, 4.2, null);
    p.led.line([[side * (EXIT_HW + 0.4), 10.95, BACK + 1.72], [side * 34, 10.95, BACK + 1.72]], 0.08, { c: c.hot, glow: 1 });
    p.solids.box(mx, 0, BACK + 0.8, w, 10.4, 1.5, 0, 'concrete', 'stage');
    p.solids.box(side * 37.8, 0, BACK - 2.2, 7.4, 8.4, 1.2, side * 0.62, 'concrete', 'stage');

    jets.push({ p: [side * 8.4, DECK, 33.2], color: 0xffc860 }, { p: [side * 14.6, DECK, 31.6], color: side < 0 ? 0xff5a30 : 0x58a8ff }, { p: [side * 22, DECK, 32.6], color: 0xffc860 }, { p: [side * 27.4, DECK, 38.6], color: side < 0 ? 0xffb0a0 : 0xa0c8ff, smoke: true });
    p.beams.push(
      { p: [side * 24, 10.6, 58], yaw: Math.PI + side * 0.5, pitch: 0.72, sweep: 0.45, color: HUE.gold, len: 90, speed: 0.9 },
      { p: [side * 11, 10.6, 58], yaw: Math.PI + side * 0.2, pitch: 1.0, sweep: 0.4, color: 0xffd98a, len: 100, speed: 0.7 },
      { p: [side * 27, 2, 36], yaw: Math.PI - side * 0.4, pitch: 0.5, sweep: 0.5, color: c.hot, len: 80, speed: 1.1 },
    );
  }

  // Bridge over the exit with its sign, and the vault of the tunnel.
  b.box('concrete', 0, CLEAR, 50, EXIT_HW * 2 + 2.8, 0.9, 20.4, { color: 0x3a3440, bottom: true });
  for (let i = 0; i < 5; i++) {
    const z = 40.6 + i * 4.7;
    p.led.line([[-EXIT_HW + 0.08, 0.1, z], [-EXIT_HW + 0.08, CLEAR - 0.1, z], [EXIT_HW - 0.08, CLEAR - 0.1, z], [EXIT_HW - 0.08, 0.1, z]], 0.09, { c: i % 2 ? HUE.gold : 0x35e0a0, glow: 1 });
  }
  p.solids.box(0, CLEAR, 50, EXIT_HW * 2 + 2.8, 0.9, 21, 0, 'concrete', 'stage');
  b.box('plaster', 0, CLEAR + 0.9, BACK + 0.8, EXIT_HW * 2 + 0.4, 3.8, 1.4, { color: 0x123c22, bottom: true }).box('metalPaint', 0, 10.4, BACK + 0.8, EXIT_HW * 2, 0.5, 1.8, { color: HUE.gold, bottom: true });
  p.sign.push(0, 8.5, BACK + 1.56).poster(10.6, 10.6 / 16, artUv('festival'), { c: 0xffffff, glow: 1 }).pop();
  p.sign.push(0, 6.2, BACK + 1.0).poster(3.2, 0.8, artUv('entrada'), { c: 0xffffff, glow: 1 }).pop();
  p.sign.push(0, 6.15, 39.52, Math.PI).poster(3.4, 0.85, artUv('saida'), { c: 0xffffff, glow: 1.2 }).pop();
  p.solids.box(0, CLEAR + 0.9, BACK + 0.8, EXIT_HW * 2 + 0.4, 3.8, 1.4, 0, 'concrete', 'stage');

  // Medallion on the back of the sun, for whoever arrives from the south.
  const seal = new THREE.CircleGeometry(4.3, 36);
  const uv = seal.getAttribute('uv');
  const [u0, v0, u1, v1] = artUv('seal');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
  p.sign.push(0, 17.6, 57.7).add(seal, { c: 0xffffff, glow: 0.5 }).pop();
  jungle(set);
  return {
    floats: [featherSun(rig), boiuna(rig), jaguar(rig, -17.6, DECK + 1.6, 45.5, Math.PI - 0.24), macaw(rig, 17.6, DECK + 1.6, 45.8, Math.PI + 0.2)],
    set, jets,
  };
}

/** Curling crest, about s metres long. */
function waveShape(s: number, side: Side): THREE.Shape {
  const h = new THREE.Shape();
  const k = side;
  h.moveTo(-0.75 * s * k, 0);
  h.bezierCurveTo(-0.45 * s * k, 0.05 * s, -0.35 * s * k, 0.85 * s, 0.2 * s * k, 0.85 * s);
  h.bezierCurveTo(0.62 * s * k, 0.85 * s, 0.66 * s * k, 0.38 * s, 0.36 * s * k, 0.36 * s);
  h.bezierCurveTo(0.5 * s * k, 0.52 * s, 0.24 * s * k, 0.66 * s, 0.12 * s * k, 0.46 * s);
  h.bezierCurveTo(0.02 * s * k, 0.26 * s, 0.35 * s * k, 0.02 * s, 0.8 * s * k, 0);
  h.closePath();
  return h;
}

/** Giant leaves and blossoms massed behind the floats, darkest at the back. */
function jungle(s: Sculpt) {
  const tone: [number, number, number][] = [[0x0c3a22, 0x14603a, 0x2c9a4a], [0x0a4038, 0x0f7a66, 0x35c79a], [0x20481a, 0x3a8a2c, 0xa4d84a]];
  for (let layer = 0; layer < 3; layer++) {
    const n = 34 - layer * 5;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const x = (u - 0.5) * (66 - layer * 4);
      const mid = Math.abs(x);
      if (mid < 6.6 && layer > 0) continue;
      const lean = (u - 0.5) * 1.5 + Math.sin(i * 2.4) * 0.28;
      const len = (12 - layer * 2.6) * (0.82 + 0.3 * Math.abs(Math.sin(i * 1.7))) * (mid > 27 ? 0.8 : 1);
      s.push(x, mid < 6.6 ? 9.5 : DECK, 58.8 - layer * 1.7, Math.PI, 0.12 + layer * 0.12, lean).feather(len, 2.6 - layer * 0.3, tone[(i + layer) % 3], { bend: -0.55 - layer * 0.15, seg: 6, tipGlow: 0.25, blunt: 0.1 }).pop();
    }
  }
  for (let i = 0; i < 22; i++) {
    const x = ((i + 0.5) / 22 - 0.5) * 58;
    if (Math.abs(x) < 7) continue;
    const y = 4 + 4.5 * Math.abs(Math.sin(i * 2.1));
    const hue = [0xff4f8b, 0xffc21c, 0xff6a1a, 0xc24bff, 0xffffff][i % 5];
    s.push(x, y, 54.2 - (i % 3) * 0.5, Math.PI + Math.sin(i) * 0.4, -0.2);
    for (let q = 0; q < 6; q++) s.push(0, 0, 0, 0, 0.35, (q / 6) * Math.PI * 2).feather(1.55, 0.95, [mix(hue, 0x000000, 0.3), hue, mix(hue, 0xffffff, 0.4)], { bend: 0.7, seg: 4, glow: 0.25 }).pop();
    s.ball(0, 0, 0.25, 0.3, { c: HUE.gold, glow: 1 }, 7).pop();
  }
}
