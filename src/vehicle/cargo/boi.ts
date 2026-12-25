/**
 * The two festival oxen on their way to the arena: the shared model from gfx/boi.ts in cargo finish. Body, head and
 * eyelids are separate meshes so the head can sway to the drums and the eyes can blink.
 */
import type { Team } from '../../core/contracts';
import { clamp } from '../../core/math';
import { boiBody, boiHead, EYES, HEAD_ON_BODY, type BoiPart, type BoiStuff } from '../../gfx/boi';
import { blink, FOOT } from './festival';
import type { Model, Rig } from './model';
import { Sculpt, type Skin, type V3 } from './sculpt';

const FINISH: Partial<Record<BoiStuff, Skin>> = { emblem: { glow: 0.1 }, ribbon: { sway: (p) => 0.3 * (1 - clamp((p.y - 0.55) / 0.4)) } };

function cast(s: Sculpt, parts: BoiPart[]): Sculpt {
  for (const { stuff, geo, paint } of parts) s.geo(geo, { ...FINISH[stuff], paint: (p) => p.set(paint(p.lx, p.ly, p.lz, p.u, p.v)) });
  return s;
}

function sway(rig: Rig, time: number): void {
  const { head, lids } = rig.parts;
  // A calm two-beat dance, like the ox answering the drums.
  head.rotation.set(0.045 * Math.sin(time * 2.1) - 0.01, 0.1 * Math.sin(time * 1.05), 0.055 * Math.sin(time * 1.05 + 0.6));
  lids.rotation.x = blink(time);
}

function boi(team: Team): Model {
  const { at, tilt, scale } = HEAD_ON_BODY, c = Math.cos(tilt), n = Math.sin(tilt);
  const pivot: V3 = [0, scale * (EYES[1] * c - EYES[2] * n), scale * (EYES[1] * n + EYES[2] * c)];
  const face = boiHead(team), frame = (p: V3) => new Sculpt().push(-p[0], -p[1], -p[2]).push(0, 0, 0, tilt, 0, 0, scale);
  return {
    parts: [
      { geo: cast(new Sculpt(), boiBody(team)).build({ reach: 0.05, ao: 0.5, shadow: 0.2 }) },
      { geo: cast(frame([0, 0, 0]), face.filter((p) => p.stuff !== 'lid')).build({ reach: 0.03, ao: 0.4, shadow: 0.1 }), name: 'head', pos: at },
      { geo: cast(frame(pivot), face.filter((p) => p.stuff === 'lid')).build({ ao: 0 }), name: 'lids', pos: pivot, parent: 'head' },
    ],
    animate: sway,
    tied: FOOT,
  };
}

export const boiGarantido = (): Model => boi('garantido');
export const boiCaprichoso = (): Model => boi('caprichoso');
