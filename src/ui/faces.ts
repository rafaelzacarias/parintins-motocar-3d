/**
 * Portraits of ordinary people. The same casting department that dresses the 3D models (actors/people/looks.ts) decides
 * skin, hair, hat and shirt, so whoever talks in the panel is recognisably the one standing next to the motocar.
 */
import { design, has, TEAM_COLOR, type Design } from '../actors/people/looks';
import type { PersonLook, Team } from '../core/contracts';
import { hex, type Raw } from './dom';
import { HEART, starPath } from './icons';
import { brows, BUST, eyes, face, K, poster, smile } from './portraits';

const ink = (d: string, w = 5, fill = 'none') => `<path d="${d}" fill="${fill}" stroke="${K}" stroke-width="${w}"/>`;
const line = (d: string, c: string, w: number, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const dot = (x: number, y: number, r: number, c: string, w = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"${w ? ` stroke="${K}" stroke-width="${w}"` : ''}/>`;
/** The same thing on both sides of the face. */
const pair = (s: string) => `${s}<g transform="matrix(-1 0 0 1 200 0)">${s}</g>`;
/** Darker and warmer, the way skin and cloth fall into shade. */
const shade = (c: number, k = 0.8) => hex([16, 8, 0].reduce((o, b, i) => o + (Math.round(((c >> b) & 255) * k * (1 - i * 0.08)) << b), 0));
const digit = (v: number, base: number) => Math.floor(v / base) % 16;

const WHITE = '#fff7e8';
const GOLD = '#ffc21c';

/** What shows behind the head: long hair, buns, tails and the plumes of the fans. */
function behind(d: Design, hair: string): string {
  let s = '';
  if (has(d, 'feathers')) {
    const c = [hex(d.accent), WHITE, GOLD, WHITE, hex(d.accent)];
    s += c.map((f, i) => `<g transform="translate(100 84) rotate(${(i - 2) * 19})">${ink('M0 0C-9-30-13-62-8-82-5-90 5-90 8-82c5 20 1 52-8 82z', 4, f)}</g>`).join('');
  }
  if (has(d, 'hairLong')) s += ink('M42 84C32 34 62 16 100 16s68 18 58 68c-2 30 2 54 12 80-16 12-36 10-44 2H74c-8 8-28 10-44-2 10-26 14-50 12-80z', 5, hair);
  if (has(d, 'hairBob')) s += ink('M41 90C31 36 60 16 100 16s69 20 59 74c0 22-4 36-10 48-10 6-22 4-30-4H81c-8 8-20 10-30 4-6-12-10-26-10-48z', 5, hair);
  if (has(d, 'bun')) s += dot(100, 20, 21, hair, 5) + line('M88 14c7-6 17-6 24 0', '#fff', 4, 0.25);
  if (has(d, 'pony')) s += ink('M140 48c28-12 50 12 44 52-3 24-14 38-28 44 3-20 2-62-16-96z', 5, hair);
  if (has(d, 'braids')) s += pair([0, 1, 2, 3].map((i) => dot(41 - i * 3, 122 + i * 15, 10 - i, hair, 4)).join('') + dot(30, 180, 6, GOLD, 4));
  return s;
}

/** Hair over the forehead, or what a hat leaves of it. */
function fringe(d: Design, hair: string, hat: boolean): string {
  if (hat) return has(d, 'hairBuzz') || has(d, 'hairSides') ? pair(`<path d="M53 106c-6-10-8-22-6-34h10c1 12 0 24-4 34z" fill="${hair}" stroke="${K}" stroke-width="3"/>`) : '';
  if (has(d, 'hairCurly')) {
    const curls = Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI * (1.06 - (i / 8) * 1.12);
      return [100 + Math.cos(a) * 49, 78 - Math.sin(a) * 47];
    });
    return curls.map(([x, y]) => dot(x, y, 16, hair, 5)).join('') + curls.map(([x, y]) => dot(x, y, 14, hair)).join('') + `<path d="M58 72C56 44 74 32 100 32s44 12 42 40c-10-12-20-15-42-15s-32 3-42 15z" fill="${hair}"/>`;
  }
  if (has(d, 'hairShort')) return ink('M48 90C40 42 62 20 100 20s60 22 52 70c-4-4-7-12-9-21-10-10-22-14-34-12-16 6-34 6-46-1-7 8-10 22-15 34z', 5, hair) + line('M74 32c14-7 34-8 48-2', '#fff', 5, 0.16);
  if (has(d, 'hairBuzz')) return `<path d="M51 84C46 48 66 30 100 30s54 18 49 54c-5-10-9-17-15-21-20-8-48-8-68 0-6 4-10 11-15 21z" fill="${hair}" opacity=".9"/>`;
  if (has(d, 'hairSleek')) return ink('M46 92C36 40 60 22 100 22s64 18 54 70c-8-18-19-30-32-35-18 10-44 14-60 8-7 6-12 14-16 27z', 5, hair) + line('M122 56c-6-10-14-18-26-24', '#fff', 4, 0.16);
  if (has(d, 'hairBob')) return ink('M47 92C41 46 62 22 100 22s59 24 53 70c-6-10-12-18-18-24-22 8-52 8-70 0-6 6-12 14-18 24z', 5, hair) + line('M72 36c14-8 36-9 52-2', '#fff', 5, 0.16);
  const shine = line('M80 48c9-6 22-8 32-5', '#fff', 5, 0.35);
  return has(d, 'hairSides') ? pair(ink('M52 106c-10-8-11-32-3-48 6-2 11 2 11 9-1 14-3 27-8 39z', 4, hair)) + shine : shine;
}

function hat(d: Design, hair: string): string {
  const c = hex(d.accent), dark = shade(d.accent, 0.78);
  if (has(d, 'straw')) return ink('M60 60C57 24 72 10 100 10s43 14 40 50z', 5, '#e6c07a') + ink('M59 58c24-8 58-8 82 0V44c-24-8-58-8-82 0z', 4, '#b8301c') + ink('M16 66c20-16 148-16 168 0 2 8-10 13-26 14-30-8-86-8-116 0-16-1-28-6-26-14z', 5, '#f2d596') + line('M40 68c30-8 90-8 120 0', '#c99b4e', 3);
  if (has(d, 'helmet')) return ink('M49 74C43 34 66 16 100 16s57 18 51 58z', 5, GOLD) + line('M87 19v50M113 19v50', '#e08a00', 6) + ink('M39 76c36-11 86-11 122 0 4 3 5 6 5 10-42-10-90-10-132 0 0-4 1-7 5-10z', 5, '#ff9a12');
  if (has(d, 'brim')) return ink('M47 76C42 36 64 18 100 18s58 18 53 58c-32-12-74-12-106 0z', 5, c) + ink('M42 78c34-19 82-19 116 0 6 4 8 8 8 12-40-14-92-14-132 0 0-4 2-8 8-12z', 5, dark) + dot(100, 42, 10, WHITE, 4);
  if (has(d, 'cap')) return ink('M47 78C41 36 62 18 100 18s59 18 53 60c-32-14-74-14-106 0z', 5, c) + ink('M80 68c4-17 36-17 40 0-13-3-27-3-40 0z', 4, hair) + line('M50 72c12-5 24-7 32-8M150 72c-12-5-24-7-32-8', dark, 7);
  if (has(d, 'band')) return ink('M49 74c32-14 70-14 102 0v13c-32-13-70-13-102 0z', 4, c) + line('M56 79l8-6 8 5 8-6 8 5 8-6 8 6 8-6 8 5 8-5 8 6 8-5', WHITE, 3.5);
  return '';
}

/** Shirt print, straps and collar. `team` puts the ox's emblem on the chest. */
function cloth(d: Design, team: Team | null): string {
  const c = hex(d.shirt), c2 = hex(d.accent), pattern = d.cloth & 31;
  let s = '';
  if (pattern === 9 || pattern === 12 || pattern === 13) {
    // Straps over bare shoulders, or the neckline of a dress.
    s += `<path d="${BUST}" fill="${hex(d.skin)}"/>` + (pattern === 9 ? ink('M44 206l12-44 12-4c6 20 58 20 64 0l12 4 12 44z', 4, c) : ink('M20 206c2-30 26-42 42-48 8 30 68 30 76 0 16 6 40 18 42 48z', 4, c));
  }
  if (pattern === 1 || pattern === 11) s += line(pattern === 1 ? 'M10 172h180M10 186h180M10 200h180' : 'M10 188h180', c2, pattern === 1 ? 6 : 13);
  if (pattern === 4) s += line('M46 150v60M64 150v60M136 150v60M154 150v60', c2, 7);
  if (pattern === 6) s += line('M20 210c0-34 22-48 44-54M180 210c0-34-22-48-44-54', c2, 34);
  if (pattern === 3 || pattern === 12) s += [[44, 178], [62, 194], [84, 188], [118, 190], [140, 192], [158, 178]].map(([x, y]) => dot(x, y, pattern === 3 ? 7 : 4, c2) + (pattern === 3 ? dot(x, y, 2.5, GOLD) : '')).join('');
  if (pattern === 8) s += ink('M18 210c0-34 22-50 52-54l16 54zM182 210c0-34-22-50-52-54l-16 54z', 4, '#f06a10') + line('M52 162l12 46M148 162l-12 46', '#f4f0d0', 8);
  // Overalls are of one piece with the trousers.
  if (pattern === 7) s += line('M58 158l10 50M142 158l-10 50', hex(d.lower), 12) + ink('M64 192h72v18H64z', 4, hex(d.lower));
  if (has(d, 'apron')) s += line('M66 156l8 34M134 156l-8 34', c2, 8) + ink('M66 184h68v26H66z', 4, c2);
  if (pattern === 2 && team) s += crest(team, 100, 188, 1.15);
  if (has(d, 'collar')) s += ink('M80 156l20 24-24 12-12-28zM120 156l-20 24 24 12 12-28z', 4, pattern === 3 ? c : shade(d.shirt, 0.96));
  else if (pattern < 7) s += line('M74 158c6 18 46 18 52 0', pattern === 2 || pattern === 4 || pattern === 6 ? c2 : shade(d.shirt), 7);
  if (has(d, 'necklace')) s += line('M64 164c18 20 54 20 72 0', GOLD, 6) + dot(100, 180, 5, '#e01f26', 3);
  if (has(d, 'camera')) s += line('M60 158l26 40M140 158l-26 40', '#2b2320', 6) + ink('M80 192h40v18H80z', 4, '#3b4147');
  if (has(d, 'backpack')) s += line('M50 160c-4 16-4 32 0 48M150 160c4 16 4 32 0 48', '#7a4a2a', 9);
  return `<clipPath id="bust"><path d="${BUST}"/></clipPath><g clip-path="url(#bust)">${s}</g>${ink(BUST)}`;
}

/** The emblem a fan wears: a heart or a star, never anything else. */
const crest = (team: Team, x: number, y: number, k: number) =>
  `<g transform="translate(${x} ${y}) scale(${k}) translate(-16 -16)"><path d="${team === 'garantido' ? HEART : starPath(16, 17, 14, 6.3)}" fill="${hex(TEAM_COLOR[team])}" stroke="${WHITE}" stroke-width="4" paint-order="stroke"/></g>`;

/** Festival make-up, see paintFace() in actors/people/shader.ts. */
function makeup(d: Design, team: Team | null): string {
  const paint = digit(d.face, 4096);
  if (paint === 5) return pair(`<ellipse cx="66" cy="112" rx="11" ry="8" fill="#e5473a" opacity=".5"/>`) + `<ellipse cx="97" cy="108" rx="9" ry="6" fill="#e5473a" opacity=".45"/>`;
  if (!paint || !team) return '';
  const c = hex(TEAM_COLOR[team]);
  if (paint === 1) return pair(line('M58 110l18 4', c, 6) + line('M59 119l16 4', WHITE, 5));
  if (paint === 2) return crest(team, 66, 117, 0.62) + crest(team, 134, 117, 0.62);
  if (paint === 3) return `<path d="M52 86c30-6 66-6 96 0l-1 18c-30-6-64-6-94 0z" fill="${c}" opacity=".88"/>` + pair(dot(60, 112, 2.6, WHITE) + dot(68, 111, 2.6, WHITE) + dot(76, 112, 2.6, WHITE));
  return pair(line('M58 116l18-5', c, 6) + line('M60 125l16-5', WHITE, 4));
}

/** `cross`: the delivery went wrong, and one eyebrow says so. */
export function localFace(look: PersonLook, cross = false): string {
  const d = design(look), team = look.team ?? null, kid = look.kind === 'kid';
  const hair = hex(d.hair), skin = hex(d.skin), dark = shade(d.skin);
  const beard = digit(d.face, 256), age = digit(d.face, 16), fem = d.fem > 0.4;
  const covered = has(d, 'cap') || has(d, 'straw') || has(d, 'helmet');
  const browColor = d.hair > 0x707070 ? hair : '#1c1310';
  let over = '';
  if (fem || kid) over += pair(`<circle cx="64" cy="113" r="8" fill="#e0675a" opacity=".34"/>`);
  if (age > 5) over += pair(line('M60 91l-5-3M60 98l-5 2M68 110c-3 6-2 11 2 15', dark, 3.5)) + (covered || has(d, 'hairSleek') || has(d, 'band') ? '' : line('M80 66c12-3 28-3 40 0', dark, 3.5));
  over += fringe(d, hair, covered) + hat(d, hair);
  if (has(d, 'glasses')) over += has(d, 'shades')
    ? pair(ink('M60 86h34v12c0 9-7 14-16 14s-18-6-18-14z', 5, '#1d2328') + line('M67 92l8-3', '#fff', 4, 0.6)) + ink('M94 90c4-3 8-3 12 0')
    : `<g fill="#fff" fill-opacity=".26" stroke="${K}" stroke-width="4.500">${pair('<circle cx="78" cy="96" r="16"/>')}</g>` + line('M94 95c4-3 8-3 12 0M62 94l-10-3M138 94l10-3', K, 4.5);
  if (has(d, 'earrings')) over += pair(dot(50, 120, 6, GOLD, 3));
  if (has(d, 'flower')) over += [0, 72, 144, 216, 288].map((a) => `<g transform="rotate(${a} 146 50)">${dot(146, 39, 8, '#ff5f8f', 3.5)}</g>`).join('') + dot(146, 50, 6, GOLD, 3);

  let mouth = cross ? line('M83 131c10 3 24-1 35-7', K, 5.5) : age > 5 && !fem ? line('M78 122c13 13 31 13 44 0', K, 5.5) + line('M74 119l5 5M126 119l-5 5', dark, 3.5) : smile;
  if (beard >= 10) mouth = ink('M53 107c2 35 20 55 47 55s45-20 47-55c-6 8-12 11-19 8-14-9-42-9-56 0-7 3-13 0-19-8z', 5, hair) + (cross ? line('M86 132c8 2 20-1 29-6', '#7c1f1c', 6) : `<path d="M84 126c10 8 22 8 32 0-3 11-9 14-16 14s-13-3-16-14z" fill="#7c1f1c" stroke="${K}" stroke-width="4"/>`);
  else if (beard > 4) mouth = `<path d="M82 140c4 15 11 18 18 18s14-3 18-18c-10 7-26 7-36 0z" fill="${hair}"/>` + line('M80 117c12-7 28-7 40 0', hair, 5) + mouth;
  else if (beard) mouth = `<path d="M54 110c4 32 20 48 46 48s42-16 46-48c-6 6-12 8-18 6-14-8-42-8-56 0-6 2-12 0-18-6z" fill="${hair}" opacity=".24"/>` + mouth;
  if (has(d, 'moustache')) mouth += ink('M70 121c8-13 24-13 30-5 6-8 22-8 30 5 3 6-3 10-10 7-7-3-13-3-20 1-7-4-13-4-20-1-7 3-13-1-10-7z', 4, hair);

  const gaze = eyes(fem ? line('M70 90l-6-4M130 90l6-4', K, 4) : '');
  return face({
    skin, dark, shirt: hex(d.shirt), cloth: cloth(d, team), behind: behind(d, hair), over, mouth,
    // Children are all eyes.
    eyes: makeup(d, team) + (kid ? `<g transform="translate(100 95) scale(1.12 1.28) translate(-100 -95)">${gaze}</g>` : gaze),
    brow: cross ? line('M66 81c7-2 15-1 23 3M134 73c-6-7-15-9-23-4', browColor, fem ? 4.5 : 7) : brows(browColor, fem ? 4.5 : 7, kid ? -4 : 0),
  });
}

/** A framed portrait, like those of the story characters. */
export const localPortrait = (look: PersonLook, bg: string, cross = false): Raw => poster(bg, localFace(look, cross));
