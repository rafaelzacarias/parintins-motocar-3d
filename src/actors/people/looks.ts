/** Casting department: turns a `PersonLook` (seed, kind, team) into a body, an outfit, a face and a set of moves. */
import type { PersonKind, PersonLook, Team } from '../../core/contracts';
import { clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import { onModel } from '../../gfx/face';
import type { ClipName } from './clips';
import { P, type PartName } from './parts';

export interface Design {
  kind: PersonKind;
  scale: number;
  fem: number;
  fat: number;
  legs: number;
  arms: number;
  head: number;
  shoulder: number;
  lo: number;
  hi: number;
  /** As in the portrait, and what the model gets to look like it in the sun. */
  skin: number;
  hair: number;
  skinLit: number;
  hairLit: number;
  shirt: number;
  lower: number;
  accent: number;
  shoe: number;
  /** Packed 4-bit digits: make-up (9 and up: a woman), age, beard, face paint, eye size (10 and up: a child), bare forehead. */
  face: number;
  /** Packed: shirt pattern (5 bits), trouser or skirt pattern (4), team (2), socks (1), cap worn backwards (1). */
  cloth: number;
  idle: readonly ClipName[];
  walk: ClipName;
  talk: readonly ClipName[];
  cheer: readonly ClipName[];
  wave: readonly ClipName[];
  dance: ClipName;
  hold: ClipName;
  sit: ClipName;
  /** Holds a flag up while doing anything else. */
  flag: boolean;
}

export const TEAM_COLOR: Record<Team, number> = { garantido: 0xd7141a, caprichoso: 0x0f4fc4 };

const SKINS = [0xe6b189, 0xd99e70, 0xcd8d5e, 0xbf7d4e, 0xae6d42, 0x995b36, 0x7f4a2b, 0x65391f, 0x502c19];
const SKIN_W = [0.05, 0.14, 0.21, 0.21, 0.15, 0.1, 0.06, 0.05, 0.03];
const DARK_HAIR = [0x14100e, 0x14100e, 0x1b1411, 0x241812, 0x33200f, 0x4a2a14];
const GREY_HAIR = [0x77726c, 0x9b9690, 0xbdb8b0, 0xdcd8d0];
const FAIR_HAIR = [0xc9a15a, 0x9a6b35, 0x6a4322, 0xa8481f];
const BRIGHT = [0xe2483a, 0xf0861c, 0xf6bf2c, 0x2f9e55, 0x1f9f9b, 0x2f7ccb, 0x6b4dbb, 0xd64e90, 0xf1ece0, 0x2a2d35, 0x86c1e0, 0xf0a097, 0x9ccc70, 0x994829, 0x35573d, 0xfbdc84];
const REDDISH = new Set([0xe2483a, 0xd64e90, 0xf0a097]);
const BLUISH = new Set([0x2f7ccb, 0x86c1e0, 0x1f9f9b]);
const TROUSERS = [0x2b4266, 0x3a5a87, 0x1c2840, 0xa3875b, 0x24242a, 0x5d6168, 0x585f3e, 0x57392a];
const LIGHT_PANTS = [0xe6e0d2, 0xc9b48a, 0x86c1e0, 0xf0a097];
const SHOES = [0xeeeae2, 0xeeeae2, 0x2a2a2e, 0x2a2a2e, 0xc23a30, 0x2d5fb0, 0x6b4a30, 0xf0861c];
const FLIPS = [0x2d5fb0, 0x2f9e55, 0xf6bf2c, 0xd64e90, 0x24242a, 0xeeeae2, 0xe2483a];

const weighted = <T>(r: Rng, items: readonly (readonly [T, number])[]): T => {
  let t = r.next() * items.reduce((s, i) => s + i[1], 0);
  for (const [v, w] of items) if ((t -= w) < 0) return v;
  return items[0][0];
};

const KINDS: readonly (readonly [PersonKind, number])[] = [['man', 0.35], ['woman', 0.38], ['kid', 0.14], ['elder', 0.13]];

type HairStyle = 'short' | 'buzz' | 'curly' | 'bald' | 'long' | 'bun' | 'pony' | 'braids' | 'bob' | 'sides';
const HAIR_PARTS: Record<HairStyle, PartName[]> = {
  short: ['hairShort'], buzz: ['hairBuzz'], curly: ['hairCurly'], bald: [], long: ['hairSleek', 'hairLong'], bun: ['hairSleek', 'bun'],
  pony: ['hairSleek', 'pony'], braids: ['hairSleek', 'braids'], bob: ['hairBob'], sides: ['hairSides'],
};

/** Part bits as the two 24-bit words of the shader. */
function mask(parts: Iterable<PartName>) {
  let lo = 0, hi = 0;
  for (const p of parts) P[p] < 24 ? (lo |= 1 << P[p]) : (hi |= 1 << (P[p] - 24));
  return { lo, hi };
}

export function design(look: PersonLook): Design {
  const r = new Rng(Math.imul(look.seed | 0, 0x9e3779b1) ^ 0x5bd1e995);
  const kind = look.kind ?? weighted(r, KINDS);
  const team = look.team ?? null;
  const female = kind === 'woman' || (kind !== 'man' && r.chance(kind === 'worker' ? 0.22 : 0.5));
  const parts = new Set<PartName>(['head', 'arms', 'torso', 'rib']);
  const add = (...p: PartName[]) => p.forEach((x) => parts.add(x));

  // Nobody wears the colour of "o contrario".
  const bright = () => {
    for (;;) {
      const c = r.pick(BRIGHT);
      if ((team === 'garantido' && BLUISH.has(c)) || (team === 'caprichoso' && REDDISH.has(c))) continue;
      return c;
    }
  };
  const other = (c: number) => {
    let d = bright();
    while (d === c) d = bright();
    return d;
  };

  let skin = weighted(r, SKINS.map((c, i) => [c, SKIN_W[i]] as const));
  let hair = r.pick(DARK_HAIR);
  let scale = female ? r.range(0.905, 0.985) : r.range(0.955, 1.045);
  let fem = female ? r.range(0.86, 1) : r.range(0, 0.12);
  let fat = r.next() ** 2.2 * 0.95;
  let legs = r.range(0.92, 0.985);
  let arms = r.range(0.98, 1.03);
  let head = r.range(1.06, 1.12);
  let shoulder = female ? -0.027 : r.range(-0.014, 0.002);
  let eyes = female ? r.int(6, 8) : r.int(4, 6);
  let age = r.chance(0.2) ? r.int(3, 7) : 0;
  let beard = 0;
  let paint = 0;
  let makeup = female ? r.pick([11, 11, 13, 15]) : 0;
  let shirt = bright();
  let accent = other(shirt);
  let lower = r.pick(TROUSERS);
  let shoe = r.pick(SHOES);
  let pattern = 0;
  let lowerPattern = 0;
  let socks = false;
  let style: HairStyle = female
    ? weighted(r, [['long', 0.27], ['bun', 0.17], ['pony', 0.17], ['braids', 0.1], ['bob', 0.13], ['curly', 0.16]])
    : weighted(r, [['short', 0.52], ['buzz', 0.13], ['curly', 0.17], ['bald', 0.06], ['long', 0.04], ['bob', 0.08]]);
  let hat: 'cap' | 'capBack' | 'straw' | 'helmet' | 'band' | null = null;

  const footwear = (flip: number, bare = 0) => {
    if (r.chance(bare)) return add('feet');
    if (r.chance(flip)) {
      shoe = r.pick(FLIPS);
      return add('feet', 'flipflop');
    }
    add('shoe');
  };
  const jeans = () => {
    add('pants', 'ankles');
    lowerPattern = lower < 0x400000 ? 2 : r.chance(0.2) ? 1 : 0;
  };
  const shorts = () => {
    add('shorts', 'legs');
    if (r.chance(0.35)) lower = r.pick(LIGHT_PANTS);
    lowerPattern = r.pick([0, 0, 1, 3, 3]);
  };
  const skirt = () => {
    add('skirt', 'legs');
    lower = r.chance(0.5) ? other(shirt) : r.pick(TROUSERS);
    lowerPattern = r.int(0, 3);
  };
  const dress = () => {
    add('skirt', 'legs', 'sleeve');
    parts.delete('rib');
    lower = shirt;
    pattern = r.pick([3, 12, 12, 13]);
    lowerPattern = pattern === 3 ? 1 : pattern === 12 ? 3 : 2;
  };
  const casualTop = () => {
    const c = r.next();
    if (c < (female ? 0.24 : 0.14)) pattern = 9;
    else {
      add('sleeve');
      pattern = c < 0.45 ? 0 : c < 0.6 ? 1 : c < 0.74 ? 6 : c < 0.87 ? 11 : 4;
      if (team && r.chance(0.3)) {
        pattern = 2;
        shirt = r.chance(0.55) ? 0xf1ece0 : TEAM_COLOR[team];
        accent = shirt === 0xf1ece0 ? TEAM_COLOR[team] : 0xf1ece0;
      }
    }
  };
  const shirtWithCollar = () => {
    add('collar', r.chance(0.25) ? 'longSleeve' : 'sleeve');
    parts.delete('rib');
    pattern = 5;
  };
  const jewels = (p: number) => {
    if (r.chance(p)) add('earrings');
    if (r.chance(p * 0.5)) add('necklace');
  };

  switch (kind) {
    case 'man':
      if (r.chance(0.16)) shirtWithCollar();
      else casualTop();
      r.chance(0.55) ? shorts() : jeans();
      footwear(0.5);
      beard = weighted(r, [[0, 0.42], [2, 0.14], [4, 0.14], [7, 0.13], [12, 0.17]]);
      if (r.chance(0.08)) add('moustache');
      if (r.chance(0.2)) hat = r.chance(0.7) ? 'cap' : 'capBack';
      else if (r.chance(0.05)) hat = 'straw';
      break;
    case 'woman':
      if (r.chance(0.26)) dress();
      else {
        casualTop();
        r.chance(0.36) ? skirt() : r.chance(0.5) ? shorts() : jeans();
      }
      footwear(0.55);
      jewels(0.6);
      if (r.chance(0.17)) add('flower');
      break;
    case 'kid':
      scale = r.range(0.6, 0.705);
      fem = female ? 0.55 : 0.3;
      fat = r.chance(0.2) ? 0.5 : r.range(0, 0.15);
      legs = 0.9;
      arms = 0.95;
      head = r.range(1.42, 1.52);
      shoulder = -0.03;
      eyes = r.int(10, 12);
      age = 0;
      makeup = female ? 9 : 4;
      style = female ? weighted(r, [['braids', 0.26], ['pony', 0.24], ['bob', 0.3], ['long', 0.1], ['curly', 0.1]]) : weighted(r, [['short', 0.42], ['bob', 0.24], ['curly', 0.18], ['buzz', 0.16]]);
      if (!female && r.chance(0.1)) pattern = 10;
      else if (female && r.chance(0.35)) dress();
      else casualTop();
      if (pattern === 10) parts.delete('rib');
      if (!parts.has('skirt')) shorts();
      footwear(0.7, 0.2);
      if (!female && r.chance(0.25)) hat = 'capBack';
      if (r.chance(0.18)) add('backpack');
      break;
    case 'elder':
      scale *= 0.945;
      fat = r.range(0.15, 0.8);
      legs = 0.94;
      age = r.int(11, 15);
      hair = r.pick(GREY_HAIR);
      makeup = female ? 10 : 0;
      eyes = 4;
      style = female ? weighted(r, [['bun', 0.6], ['curly', 0.25], ['bob', 0.15]]) : weighted(r, [['sides', 0.42], ['short', 0.38], ['buzz', 0.2]]);
      if (female && r.chance(0.65)) dress();
      else {
        shirtWithCollar();
        shirt = r.pick([0xf1ece0, 0x86c1e0, 0xfbdc84, 0x9ccc70, 0xc9b48a]);
        female ? skirt() : jeans();
      }
      footwear(0.55);
      add('cane');
      if (r.chance(0.5)) add('glasses');
      if (!female && r.chance(0.35)) add('moustache');
      if (!female && r.chance(0.42)) hat = r.chance(0.6) ? 'straw' : 'cap';
      jewels(female ? 0.4 : 0);
      break;
    case 'tourist':
      skin = r.pick([0xf0c2a0, 0xf3cbad, 0xe9b592, 0xf0c2a0, 0x65391f]);
      hair = r.pick(FAIR_HAIR);
      scale = female ? r.range(0.96, 1.02) : r.range(1.02, 1.09);
      paint = skin === 0x65391f ? 0 : 5;
      shirt = other(0xf1ece0);
      accent = r.pick([0xf6bf2c, 0xf1ece0, 0xf0861c]);
      if (accent === shirt) accent = 0xf1ece0;
      if (female && r.chance(0.35)) dress();
      else {
        add('collar', 'sleeve');
        parts.delete('rib');
        pattern = 3;
        shorts();
        lower = r.pick([0xb39a6c, 0xc9b48a, 0x7d8260, 0xe6e0d2]);
        lowerPattern = 0;
      }
      add('feet', 'flipflop', 'camera');
      shoe = 0x5b3d26;
      socks = r.chance(0.75);
      if (r.chance(0.5)) add('backpack');
      if (r.chance(0.62)) add('glasses', 'shades');
      hat = r.chance(0.62) ? 'straw' : r.chance(0.5) ? 'cap' : null;
      beard = female ? 0 : r.pick([0, 3, 12]);
      break;
    case 'fan': {
      const t = team ?? 'garantido';
      const white = 0xf4efe4;
      const main = TEAM_COLOR[t];
      if (look.drum || look.onStage) {
        // Match the wrist targets and the separately instanced instruments.
        scale = arms = legs = 1;
        shoulder = 0;
        shirt = look.drum ? main : white;
        accent = main;
        lower = look.drum ? white : main;
        shoe = white;
        pattern = 2;
        hat = look.drum === 'surdo' ? 'cap' : 'band';
        add('pants', 'ankles', 'shoe', 'sleeve');
        paint = r.pick([1, 2, 3]);
        break;
      }
      const inTeam = r.chance(0.62);
      shirt = inTeam ? main : white;
      accent = main;
      pattern = weighted(r, [[2, 0.62], [0, 0.18], [9, 0.2]]);
      if (pattern !== 9) add('sleeve');
      if (female && r.chance(0.45)) {
        skirt();
        lower = inTeam ? white : main;
        accent = main;
        lowerPattern = r.pick([0, 2]);
      } else if (r.chance(0.6)) {
        shorts();
        lower = r.pick([white, 0x24242a, 0x2b4266]);
        lowerPattern = 1;
      } else jeans();
      footwear(0.4);
      if (r.chance(0.12)) paint = 0;
      else paint = r.pick([1, 1, 2, 3, 4]);
      const c = r.next();
      if (c < 0.6) {
        hat = 'band';
        if (c < 0.42) add('feathers');
      } else if (c < 0.75) hat = 'cap';
      if (r.chance(0.4)) add('pompoms');
      else if (r.chance(0.6)) add('flag');
      jewels(female ? 0.7 : 0.2);
      break;
    }
    case 'worker':
      style = female ? r.pick(['bun', 'pony'] as const) : r.pick(['short', 'buzz', 'curly'] as const);
      pattern = r.chance(0.5) ? 7 : 8;
      shirt = r.pick([0xf1ece0, 0x86c1e0, 0x5d6168, 0xf6bf2c, 0x9ccc70]);
      add(r.chance(0.35) ? 'longSleeve' : 'sleeve');
      lower = pattern === 7 ? r.pick([0x2b4266, 0x35557f, 0x7a4a2a]) : r.pick(TROUSERS);
      accent = pattern === 8 ? 0xf06a10 : r.pick([0xf6bf2c, 0xe2483a, 0x2f7ccb]);
      add('pants', 'ankles');
      lowerPattern = pattern === 7 ? 2 : 0;
      hat = r.chance(0.35) ? 'helmet' : 'cap';
      shoe = r.pick([0x2a2a2e, 0x6b4a30, 0xeeeae2]);
      add('shoe');
      if (r.chance(0.55)) add('boot');
      beard = female ? 0 : r.pick([0, 3, 4, 7, 12]);
      break;
    case 'vendor':
      if (female && r.chance(0.5)) dress();
      else {
        casualTop();
        if (pattern === 9) add('sleeve');
        if (pattern === 9 || pattern === 2) pattern = 0;
        female ? skirt() : jeans();
      }
      accent = team ? TEAM_COLOR[team] : r.pick([0xf1ece0, 0x2f9e55, 0xf0861c, 0xf6bf2c, 0xd64e90]);
      if (accent === shirt) shirt = 0xf1ece0;
      if (lower === accent) lower = 0x2b4266;
      add('apron');
      footwear(0.5);
      style = female ? r.pick(['bun', 'pony', 'bun'] as const) : style;
      hat = r.chance(0.45) ? 'cap' : r.chance(0.35) ? 'band' : r.chance(0.3) ? 'straw' : null;
      jewels(female ? 0.7 : 0);
      beard = female ? 0 : r.pick([0, 0, 4, 12]);
      if (r.chance(0.3)) age = r.int(6, 10);
      if (!female && r.chance(0.25)) add('moustache');
      break;
  }

  if (hat && hat !== 'band') {
    // Hair has to fit under the hat.
    if (style === 'long' || style === 'braids') parts.add(style === 'long' ? 'hairLong' : 'braids');
    if (style === 'pony' || style === 'bun') parts.add('pony');
    if (style !== 'bald' && style !== 'sides') parts.add('hairBuzz');
    if (style === 'sides') parts.add('hairSides');
    if (hat === 'straw') add('straw');
    else if (hat === 'helmet') add('helmet');
    else add('cap', hat === 'cap' ? 'brim' : 'brimBack');
    parts.delete('flower');
    parts.delete('glasses');
    if (parts.has('shades')) add('glasses');
  } else {
    HAIR_PARTS[style].forEach((p) => parts.add(p));
    if (hat === 'band') add('band');
  }
  if (!parts.has('hairBob')) add('ears');
  if (!female && fem < 0.2) fem = clamp(fem + (kind === 'kid' ? 0 : r.range(0, 0.1)));

  const { lo, hi } = mask(parts);
  const cane = parts.has('cane');
  // Once the weight of the brows. The roll stays, or everybody would sit and hold on differently.
  r.next();
  return {
    kind, scale, fem, fat, legs, arms, head, shoulder, lo, hi, skin, hair, skinLit: onModel(skin), hairLit: onModel(hair), shirt, lower, accent, shoe,
    face: makeup + 16 * age + 256 * beard + 4096 * paint + 65536 * eyes + 1048576 * +(!hat && !parts.has('hairSleek')),
    cloth: pattern + 32 * lowerPattern + 512 * (team === 'garantido' ? 1 : team === 'caprichoso' ? 2 : 0) + 2048 * +socks + 4096 * +(hat === 'capBack'),
    idle: cane ? ['idleOld'] : kind === 'tourist' ? ['idlePhoto', 'idleA', 'idleB', 'idlePhoto'] : kind === 'kid' ? ['idleA', 'idleB'] : female ? ['idleA', 'idleB', 'idlePhone', 'idleA'] : ['idleA', 'idleC', 'idlePhone', 'idleB'],
    walk: cane ? 'walkOld' : kind === 'kid' ? 'walkKid' : fem > 0.5 ? 'walkF' : 'walkM',
    talk: cane ? ['idleOld'] : ['talkA', 'talkC', 'talkB'],
    cheer: parts.has('pompoms') ? ['cheerC', 'cheerA'] : parts.has('flag') ? ['cheerA', 'cheerB'] : ['cheerA', 'cheerB', 'cheerC'],
    wave: ['waveHigh', 'waveHail'],
    dance: fem > 0.5 ? 'danceF' : 'danceM',
    hold: r.chance(0.68) ? 'holdA' : 'holdB',
    sit: r.chance(0.6) ? 'sitA' : 'sitB',
    flag: parts.has('flag'),
  };
}

// ---------------------------------------------------------------- spectators

/** Everything a spectator may wear. Their draw skips all other parts of the model. */
export const CROWD_PARTS: readonly PartName[] = [
  'head', 'ears', 'arms', 'torso', 'sleeve', 'rib', 'legs', 'ankles', 'pants', 'shorts', 'skirt', 'shoe', 'hairShort', 'hairBuzz', 'hairCurly',
  'hairSleek', 'pony', 'hairLong', 'hairBob', 'cap', 'brim', 'brimBack', 'band', 'feathers', 'pompoms', 'flag', 'phone',
];
const WARDROBE = mask(CROWD_PARTS);
const HAIR = mask(['hairShort', 'hairBuzz', 'hairCurly', 'hairSleek', 'hairLong', 'hairBob']);
export const has = (d: Design, p: PartName) => ((P[p] < 24 ? d.lo >> P[p] : d.hi >> (P[p] - 24)) & 1) === 1;
const swap = (d: Design, from: PartName, to: PartName) => {
  if (has(d, from)) P[to] < 24 ? (d.lo |= 1 << P[to]) : (d.hi |= 1 << (P[to] - 24));
};

/** Somebody in the crowd: a fan (or a child, or a neutral passer-by) dressed from the reduced wardrobe. */
export function spectator(seed: number, team: Team | null, kid: boolean): Design {
  const d = design({ seed, team, kind: kid ? 'kid' : team ? 'fan' : seed % 2 ? 'man' : 'woman' });
  swap(d, 'feet', 'shoe');
  swap(d, 'braids', 'hairLong');
  swap(d, 'bun', 'pony');
  swap(d, 'collar', 'rib');
  swap(d, 'longSleeve', 'sleeve');
  d.lo &= WARDROBE.lo;
  d.hi &= WARDROBE.hi;
  return d;
}

/**
 * What the low-poly figure shows of a design: skin, shirt, lower and hair or hat colours. A negative sign adds a flag
 * (skin), bare arms (shirt) or bare legs (lower).
 */
export function sketch(d: Design): [skin: number, shirt: number, lower: number, hair: number] {
  const pattern = d.cloth & 31;
  const shirt = pattern === 10 ? d.skinLit : d.shirt;
  const bald = !(d.lo & HAIR.lo) && !(d.hi & HAIR.hi);
  return [
    d.flag ? -d.skinLit : d.skinLit,
    pattern === 9 || pattern === 10 ? -shirt : shirt,
    has(d, 'shorts') || has(d, 'skirt') ? -d.lower : d.lower,
    has(d, 'cap') ? d.accent : bald ? d.skinLit : d.hairLit,
  ];
}
