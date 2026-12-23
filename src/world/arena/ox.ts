/** The two oxen (gfx/boi.ts) in the festival's sculpture finish. */
import type { Team } from '../../core/contracts';
import { boiBody, boiHead, boiNeck, HEAD_ON_BODY, type BoiPart, type BoiStuff } from '../../gfx/boi';
import { type Paint, PAT, type Sculpt } from './kit';

const FINISH: Partial<Record<BoiStuff, Omit<Paint, 'c'>>> = {
  hide: { pat: PAT.velvet }, lid: { pat: PAT.velvet }, eye: { glow: 0.25 }, emblem: { glow: 0.8 }, cord: { glow: 0.1 }, ribbon: { glow: 0.1 },
};

function cast(s: Sculpt, parts: BoiPart[]) {
  for (const { stuff, geo, paint } of parts) s.add(geo, (x, y, z, _nx, _ny, _nz, u, v) => ({ ...FINISH[stuff], c: paint(x, y, z, u, v) }));
}

/** Head at the current frame, one unit from chin to poll, looking along +Z. */
export const oxHead = (s: Sculpt, team: Team, cell: number) => cast(s, boiHead(team, cell));

/** Head and neck, for a bust rising out of a roof. */
export const oxBust = (s: Sculpt, team: Team, neck: number, cell: number) => cast(s, [...boiNeck(team, neck), ...boiHead(team, cell)]);

/** The whole ox at the current frame, about two units long, facing +Z. */
export function festivalOx(s: Sculpt, team: Team, skirt = true) {
  cast(s, skirt ? boiBody(team) : boiBody(team).filter((p) => p.stuff === 'hide'));
  s.push(...HEAD_ON_BODY.at, 0, HEAD_ON_BODY.tilt, 0, HEAD_ON_BODY.scale);
  oxHead(s, team, 0.034);
  s.pop();
}

/** Round stepped pedestal with a brass plaque, sized for the statue at the given scale. */
export function pedestalProfile(r: number, h: number): [number, number][] {
  return [[r + 0.5, 0], [r + 0.5, h * 0.25], [r + 0.12, h * 0.25], [r + 0.12, h * 0.42], [r - 0.1, h * 0.5], [r - 0.1, h * 0.86], [r + 0.14, h * 0.92], [r + 0.14, h], [0, h]];
}
