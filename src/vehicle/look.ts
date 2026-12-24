/**
 * Who is driving: everything the player can choose about the character. The lists feed the mirror (src/ui/mirror.ts), the
 * dice and the check on old saves; the rider (model/rider.ts) and the portrait (src/ui/portraits.ts) draw what they name.
 *
 * Saves keep these ids. Add as many as you like, never rename one: an id nobody knows turns into the default.
 */
import type { Team } from '../core/contracts';
import type { Txt } from '../core/lang';
import type { Rng } from '../core/rng';

const T = (pt: string, en: string): Txt => ({ pt, en });

export interface Option {
  id: string;
  name: Txt;
  /** How often the dice pick it, for him and for her. Everybody may choose anything. */
  odds: readonly [him: number, her: number];
}
export interface Swatch extends Option {
  /** Colour, or one for each side of town. */
  hex: number | Readonly<Record<Team, number>>;
}

export const SEXES = [
  { id: 'm', name: T('Curumim', 'Curumim (boy)'), odds: [1, 1] },
  { id: 'f', name: T('Cunhantã', 'Cunhantã (girl)'), odds: [1, 1] },
] as const satisfies readonly Option[];

const tone = <I extends string>(id: I, n: number, hex: number) => ({ id, name: T(`Tom ${n}`, `Tone ${n}`), odds: [1, 1] as const, hex });
export const SKINS = [
  tone('p1', 1, 0xf0c39f), tone('p2', 2, 0xdba373), tone('p3', 3, 0xc58a5a), tone('p4', 4, 0xb57646),
  tone('p5', 5, 0xa9673c), tone('p6', 6, 0x8f5430), tone('p7', 7, 0x6f4026), tone('p8', 8, 0x4f2c1a),
] as const satisfies readonly Swatch[];

export const HAIRS = [
  { id: 'curto', name: T('Curto', 'Short'), odds: [4, 1] },
  { id: 'raspado', name: T('Raspado', 'Buzz cut'), odds: [3, 0.5] },
  { id: 'cacheado', name: T('Cacheado', 'Curly'), odds: [3, 3] },
  { id: 'black', name: T('Black power', 'Afro'), odds: [2, 2] },
  { id: 'chanel', name: T('Chanel', 'Bob'), odds: [0.5, 3] },
  { id: 'liso', name: T('Comprido', 'Long'), odds: [1, 4] },
  { id: 'rabo', name: T('Rabo de cavalo', 'Ponytail'), odds: [0.5, 3] },
  { id: 'trancas', name: T('Tranças', 'Braids'), odds: [0.5, 3] },
  { id: 'coque', name: T('Coque', 'Bun'), odds: [1, 3] },
  { id: 'careca', name: T('Careca', 'Bald'), odds: [1, 0.2] },
] as const satisfies readonly Option[];

/** The ox's own colour, and a lighter one from the same side: nobody here wears the colour of "o contrário". */
const OX = { garantido: 0xdc1820, caprichoso: 0x1557d0 } as const;
const LIGHT = { garantido: 0xff86b4, caprichoso: 0x6fc3ee } as const;

export const DYES = [
  { id: 'preto', name: T('Preto', 'Black'), odds: [6, 5], hex: 0x120c09 },
  { id: 'castanho', name: T('Castanho', 'Brown'), odds: [3, 3], hex: 0x4a2814 },
  { id: 'mel', name: T('Mel', 'Honey'), odds: [1, 2], hex: 0x9a622c },
  { id: 'loiro', name: T('Loiro', 'Blond'), odds: [1, 1.5], hex: 0xe0b75c },
  { id: 'ruivo', name: T('Ruivo', 'Ginger'), odds: [0.5, 1], hex: 0xa53c14 },
  { id: 'grisalho', name: T('Grisalho', 'Grey'), odds: [0.5, 0.5], hex: 0xb3aca3 },
  { id: 'boi', name: T('Cor do boi', "The ox's colour"), odds: [1, 1.5], hex: OX },
  { id: 'acai', name: T('Roxo açaí', 'Açaí purple'), odds: [0.5, 1], hex: 0x6a34a8 },
] as const satisfies readonly Swatch[];

export const HATS = [
  { id: 'capacete', name: T('Capacete', 'Helmet'), odds: [4, 4] },
  { id: 'bone', name: T('Boné', 'Cap'), odds: [2, 1.5] },
  { id: 'palha', name: T('Chapéu de palha', 'Straw hat'), odds: [1, 1] },
  { id: 'faixa', name: T('Faixa da galera', 'Fan headband'), odds: [1, 1.5] },
  { id: 'nada', name: T('Cabelo ao vento', 'Wind in the hair'), odds: [1.5, 1.5] },
] as const satisfies readonly Option[];

export const TOPS = [
  { id: 'boi', name: T('Camisa do boi', 'Ox jersey'), odds: [2, 2] },
  { id: 'camiseta', name: T('Camiseta', 'T-shirt'), odds: [2, 2] },
  { id: 'regata', name: T('Regata', 'Tank top'), odds: [1.5, 2] },
  { id: 'florida', name: T('Florida', 'Floral shirt'), odds: [1, 1.5] },
  { id: 'pesca', name: T('Camisa de pesca', 'Fishing shirt'), odds: [1.5, 1] },
  { id: 'colete', name: T('Colete de praça', 'Taxi-rank vest'), odds: [1.5, 1.5] },
] as const satisfies readonly Option[];

export const CLOTHS = [
  { id: 'boi', name: T('Cor do boi', "The ox's colour"), odds: [2, 2], hex: OX },
  { id: 'claro', name: T('Tom claro do boi', "The ox's lighter shade"), odds: [1, 1.5], hex: LIGHT },
  { id: 'branco', name: T('Branco', 'White'), odds: [1.5, 1.5], hex: 0xf4efe4 },
  { id: 'preto', name: T('Preto', 'Black'), odds: [1, 1], hex: 0x26262c },
  { id: 'amarelo', name: T('Amarelo tucupi', 'Tucupi yellow'), odds: [1, 1], hex: 0xf6bf2c },
  { id: 'laranja', name: T('Laranja tucumã', 'Tucumã orange'), odds: [1, 1], hex: 0xf0801c },
  { id: 'verde', name: T('Verde mata', 'Forest green'), odds: [1, 1], hex: 0x2b9450 },
  { id: 'roxo', name: T('Roxo açaí', 'Açaí purple'), odds: [1, 1], hex: 0x6a3aa6 },
] as const satisfies readonly Swatch[];

export const BOTTOMS = [
  { id: 'bermuda', name: T('Bermuda', 'Long shorts'), odds: [3, 2] },
  { id: 'jeans', name: T('Calça jeans', 'Jeans'), odds: [2, 2] },
  { id: 'short', name: T('Short jeans', 'Denim shorts'), odds: [0.5, 3] },
  { id: 'legging', name: T('Legging', 'Leggings'), odds: [0.3, 2] },
] as const satisfies readonly Option[];

type Id<L extends readonly Option[]> = L[number]['id'];

export interface DriverLook {
  sex: Id<typeof SEXES>;
  skin: Id<typeof SKINS>;
  hair: Id<typeof HAIRS>;
  /** Colour of the hair. */
  dye: Id<typeof DYES>;
  hat: Id<typeof HATS>;
  top: Id<typeof TOPS>;
  /** Colour of the top. The ox jersey only comes in the ox's own. */
  cloth: Id<typeof CLOTHS>;
  bottom: Id<typeof BOTTOMS>;
}

export const LOOKS: { readonly [K in keyof DriverLook]: readonly Option[] } = {
  sex: SEXES, skin: SKINS, hair: HAIRS, dye: DYES, hat: HATS, top: TOPS, cloth: CLOTHS, bottom: BOTTOMS,
};
const KEYS = Object.keys(LOOKS) as (keyof DriverLook)[];

/** The driver the game was written for: what you get by skipping the mirror, and what older saves have always shown. */
export const defaultLook = (team: Team): DriverLook => ({
  sex: 'm', skin: team === 'garantido' ? 'p5' : 'p6', hair: 'curto', dye: 'preto', hat: 'capacete', top: 'boi', cloth: 'boi', bottom: 'bermuda',
});

/** Whatever a save says about the driver, with the default in place of anything missing or unknown. */
export function fixLook(saved: unknown, team: Team): DriverLook {
  const o: Record<string, string> = { ...defaultLook(team) }, s = (saved ?? {}) as Record<string, unknown>;
  for (const k of KEYS) if (LOOKS[k].some((x) => x.id === s[k])) o[k] = s[k] as string;
  return o as unknown as DriverLook;
}

export const sameLook = (a: DriverLook, b: DriverLook) => KEYS.every((k) => a[k] === b[k]);

/** Rolls the dice. Never lands on `not`, so every press shows somebody new. */
export function randomLook(r: Pick<Rng, 'next'>, not?: DriverLook): DriverLook {
  const roll = (list: readonly Option[], i: 0 | 1) => {
    let t = r.next() * list.reduce((s, x) => s + x.odds[i], 0);
    return (list.find((x) => (t -= x.odds[i]) < 0) ?? list[0]).id;
  };
  for (;;) {
    const sex = roll(SEXES, 0), her = sex === 'f' ? 1 : 0;
    const o = Object.fromEntries(KEYS.map((k) => [k, k === 'sex' ? sex : roll(LOOKS[k], her)])) as unknown as DriverLook;
    if (!not || !sameLook(o, not)) return o;
  }
}

/** Colour of a swatch on this side of town. */
export const shade = (s: Swatch, team: Team) => (typeof s.hex === 'number' ? s.hex : s.hex[team]);

export interface Colors {
  skin: number;
  hair: number;
  cloth: number;
}
export const colorsOf = (l: DriverLook, team: Team): Colors => ({
  skin: SKINS.find((x) => x.id === l.skin)!.hex,
  hair: shade(DYES.find((x) => x.id === l.dye)!, team),
  cloth: l.top === 'boi' ? OX[team] : shade(CLOTHS.find((x) => x.id === l.cloth)!, team),
});

/** Bright enough to need dark print? */
export const pale = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 > 150;

/** What is written across the driver's back. */
export const NICKNAME: Record<DriverLook['sex'], string> = { m: 'CURUMIM', f: 'CUNHANTÃ' };
