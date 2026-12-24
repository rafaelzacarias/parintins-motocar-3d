/** The player's character in flat ink: the face, the clothes on their hangers and the figure in the saddle of the little motocar. */
import type { Team } from '../core/contracts';
import { colorsOf, type DriverLook, pale } from '../vehicle/look';
import { hex, raw, type Raw } from './dom';
import { starPath } from './icons';

const K = '#1d130e';
const INK = '#10201a';
const OX = { garantido: { main: '#dc1820', dark: '#7d0b11' }, caprichoso: { main: '#1557d0', dark: '#0a2a70' } } as const;

let uid = 0;

/** `k` below 1 darkens, above 1 lightens towards white. */
function tone(c: number, k: number): string {
  const f = (v: number) => Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1));
  return hex((f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255));
}

const line = (d: string, w = 5, c = K) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const fill = (d: string, c: string, w = 5) => `<path d="${d}" fill="${c}" stroke="${K}" stroke-width="${w}"/>`;
/** Discs melted into one outline: curls, puffs. */
const puffs = (list: [number, number, number][], c: string) =>
  `<g fill="${K}">${list.map(([x, y, r]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r + 4.5}"/>`).join('')}</g><g fill="${c}">${list.map(([x, y, r]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>`).join('')}</g>`;
/** `n` discs along an arc around the head, from `a0` to `a1` degrees (0 = straight up). */
const arc = (n: number, a0: number, a1: number, cx: number, cy: number, rx: number, ry: number, r: number): [number, number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / (n - 1)) * Math.PI) / 180;
    return [cx + Math.sin(a) * rx, cy - Math.cos(a) * ry, r];
  });
const mirror = (s: string) => `${s}<g transform="matrix(-1 0 0 1 200 0)">${s}</g>`;

type Hair = { back?: string; front?: string; over?: string };

/** `hat`: something covers the crown. */
function hair(l: DriverLook, team: Team, hat: boolean): Hair {
  const c = colorsOf(l, team).hair, h = tone(c, 1.06), lit = tone(c, c < 0x303030 ? 1.24 : 1.3), low = tone(c, 0.72), tie = OX[team].main;
  const side = mirror(fill('M50 104c-3-14-2-30 5-42l9 3c-5 11-8 24-7 39z', h, 4));
  const slick = hat ? side : fill('M49 88c-6-42 18-68 51-68s57 26 51 68c-7-23-22-39-51-42-29 3-44 19-51 42z', h) + line('M66 48c8-10 18-15 30-16M136 50c-6-8-13-13-22-15', 4.5, lit);
  switch (l.hair) {
    case 'careca': return { front: hat ? '' : line('M72 52c7-7 15-10 25-10', 6, '#ffffff66') };
    case 'raspado': return { front: hat ? side : `<path d="M51 82c-1-33 20-50 49-50s50 17 49 50c-5-13-10-18-17-21-20-6-44-6-64 0-7 3-12 8-17 21z" fill="${h}" opacity=".82"/>${line('M51 82c-1-33 20-50 49-50s50 17 49 50')}` };
    case 'curto': return {
      front: hat ? side : fill('M50 86c-9-32 1-56 30-64 14-11 46-9 60 5 14 13 16 38 10 59-5-13-9-19-17-24-14-1-27-4-36-10-7 7-15 10-25 11-11 4-18 11-22 23z', h) + line('M82 32c12-7 30-7 42 2M97 43c9-6 21-6 31 0', 4.5, lit),
    };
    case 'cacheado': return hat ? { back: puffs([...arc(4, -122, -78, 100, 88, 54, 50, 12), ...arc(4, 78, 122, 100, 88, 54, 50, 12)], h) } : {
      back: puffs(arc(13, -118, 118, 100, 84, 53, 56, 15), h), front: puffs([...arc(9, -76, 76, 100, 88, 44, 54, 12.5), ...arc(6, -46, 46, 100, 80, 32, 56, 11)], h) + arc(5, -60, 60, 98, 84, 46, 58, 0).map(([x, y]) => line(`M${x.toFixed(1)} ${y.toFixed(1)}c-4-5 2-10 6-6`, 3.5, lit)).join(''),
    };
    case 'black': return hat ? { back: puffs([...arc(6, -128, -70, 100, 88, 60, 52, 17), ...arc(6, 70, 128, 100, 88, 60, 52, 17)], h) } : {
      back: puffs([[100, 62, 58], ...arc(19, -122, 122, 100, 72, 66, 64, 15)], h), front: `<path d="M51 88c0-14 5-26 14-33 20-9 50-9 70 0 9 7 14 19 14 33 4-46-14-66-49-66S47 42 51 88z" fill="${h}"/>${line('M52 86c1-14 6-25 14-31 20-9 48-9 68 0 8 6 13 17 14 31', 4.5)}${line('M58 26c8-9 18-14 30-16M46 44c2-5 5-9 8-13', 4.5, lit)}`,
    };
    case 'chanel': return {
      back: fill('M40 86c-4-44 22-68 60-68s64 24 60 68c-1 20 0 40 4 56-18 8-110 8-128 0 4-16 5-36 4-56z', low),
      front: hat ? mirror(fill('M46 134c-6-22-5-50 6-72l12 3c-6 18-7 44-1 69z', h, 4)) : fill('M44 136c-8-26-9-58 2-82 10-22 30-32 54-32s44 10 54 32c11 24 10 56 2 82-8 1-14 0-20-3 6-18 8-36 5-54-24-7-58-7-82 0-3 18-1 36 5 54-6 3-12 4-20 3z', h) + line('M64 46c10-9 22-12 34-12', 4.5, lit),
    };
    case 'liso': return {
      back: fill('M40 84c-3-42 22-66 60-66s63 24 60 66c0 40 8 76 16 116H24c8-40 16-76 16-116z', low),
      front: hat ? mirror(fill('M46 146c-7-28-6-60 5-84l12 3c-6 20-6 48-4 78z', h, 4)) : fill('M46 150c-10-34-10-70 2-96 11-23 30-33 48-33-1 20-14 38-32 50-6 24-7 50-5 76z', h) + fill('M154 150c10-34 10-70-2-96-12-23-34-34-58-33 8 22 28 40 44 50 5 24 6 50 4 76z', h) + line('M58 66c4-12 11-20 20-26M140 62c-4-8-10-15-17-20', 4.5, lit),
    };
    case 'rabo': return {
      back: (hat ? fill('M134 118c18 8 28 26 22 50-3 13-9 22-16 28-1-22-7-42-20-58z', h) : fill('M128 26c30-16 60 2 60 40 0 32-12 58-26 74 1-34-8-62-38-86z', h) + line('M152 36c14 8 20 24 18 44', 4.5, lit)) + (hat ? '' : fill('M124 24l14-6 8 16-13 9z', tie, 4)), front: slick,
    };
    case 'trancas': {
      const plait = (s: number) => Array.from({ length: 6 }, (_, i) => `<ellipse cx="${100 + s * (54 + Math.sin(i * 0.8) * 4)}" cy="${120 + i * 13}" rx="10.500" ry="8.500" fill="${i % 2 ? low : h}" stroke="${K}" stroke-width="4" transform="rotate(${s * (i % 2 ? 24 : -24)} ${100 + s * 54} ${120 + i * 13})"/>`).join('') + `<rect x="${100 + s * 56 - 9}" y="191" width="18" height="8" rx="3" fill="${tie}" stroke="${K}" stroke-width="3.500"/>`;
      return { front: hat ? side : fill('M49 90c-6-44 18-69 50-69-1 14-3 24-8 32-18 4-34 16-42 37z', h) + fill('M151 90c6-44-18-69-52-69 2 14 4 24 9 32 18 4 35 16 43 37z', h), over: plait(-1) + plait(1) };
    }
    case 'coque': return {
      back: hat ? '' : `<circle cx="100" cy="17" r="21" fill="${h}" stroke="${K}" stroke-width="5"/>${line('M88 14c3-9 18-11 23-3 3 8-6 13-12 9', 4, lit)}${fill('M84 31h32v8H84z', tie, 4)}`, front: slick,
    };
  }
}

function hat(l: DriverLook, team: Team): { on: string; behind?: string } {
  const { main, dark } = OX[team];
  const crest = (x: number, y: number, s: number, c: string) => (team === 'garantido' ? `<path transform="translate(${x - 16 * s} ${y - 17 * s}) scale(${s})" d="M16 28.200C8.300 22.600 3.200 18 3.200 11.900 3.200 7.900 6.200 5 9.900 5c2.500 0 4.700 1.300 6.100 3.600C17.400 6.300 19.600 5 22.100 5c3.700 0 6.700 2.900 6.700 6.900 0 6.100-5.100 10.700-12.800 16.300z" fill="${c}"/>` : `<path d="${starPath(x, y, 14 * s, 6.3 * s)}" fill="${c}"/>`);
  switch (l.hat) {
    case 'nada': return { on: '' };
    case 'capacete': return {
      on: `${line('M50 122c8 26 26 42 50 42s42-16 50-42', 4.5)}<rect x="91" y="158" width="18" height="11" rx="3" fill="${main}" stroke="${K}" stroke-width="4"/>
        ${fill('M36 118c-10-66 16-106 64-106s74 40 64 106c-2 8-14 8-17 1 1-22-1-38-7-52-20-9-60-9-80 0-6 14-8 30-7 52-3 7-15 7-17-1z', '#f6f3ea')}
        <path d="M37 86c-2 12-2 22-1 32 2 8 14 8 17 1-1-22 1-38 7-52l-3-3zM163 86c2 12 2 22 1 32-2 8-14 8-17 1 1-22-1-38-7-52l3-3z" fill="${main}" stroke="${K}" stroke-width="4"/>
        <path d="M91 13h18v28H91z" fill="${main}"/><path d="M97.500 13h5v28h-5z" fill="#ffc62e"/>${line('M36 118c-10-66 16-106 64-106s74 40 64 106')}
        ${fill('M47 66c8-26 28-34 53-34s45 8 53 34c-4 9-9 10-16 7-24-8-50-8-74 0-7 3-12 2-16-7z', '#4a3560')}${line('M66 50c9-6 18-8 28-8', 5, '#ffffff66')}`,
    };
    case 'bone': return {
      on: `${fill('M49 72c-7-2-7-13-2-20 4-27 24-40 53-40s49 13 53 40c5 7 5 18-2 20-30-12-72-12-102 0z', main)}${fill('M41 74c30-19 88-19 118 0 5 3 8 7 9 12-42-15-94-15-136 0 1-5 4-9 9-12z', dark)}<rect x="80" y="25" width="40" height="30" rx="6" fill="#fff8ea" stroke="${K}" stroke-width="4"/>${crest(100, 40, 0.78, main)}`,
    };
    case 'palha': return {
      on: `${fill('M57 58c-1-32 7-46 43-46s44 14 43 46c-26 9-60 9-86 0z', '#e6c680')}${fill('M57 46c27 9 59 9 86 0v15c-27 9-59 9-86 0z', main, 4)}${fill('M4 64c18-7 36-9 53-9 27 9 59 9 86 0 17 0 35 2 53 9-20 13-58 19-96 19S24 77 4 64z', '#efd596')}${line('M28 66c14 6 34 9 52 9M120 75c18 0 36-3 50-9', 3.5, '#b98f48')}`,
    };
    case 'faixa': return {
      behind: fill('M150 66l30 22-8 2 6 14-32-26z', main, 4) + fill('M150 70l20 38-9-3-2 13-16-38z', '#fff8ea', 4),
      on: `${fill('M49 60c31-13 71-13 102 0 1 6 1 10 0 15-31-13-71-13-102 0-1-5-1-9 0-15z', main)}${line('M51 68c30-12 68-12 98 0', 3.5, '#fff8ea')}`,
    };
  }
}

/** Chest up, seen between the hem of the picture and the neck. */
function chest(l: DriverLook, team: Team): string {
  const { skin, cloth } = colorsOf(l, team), c = hex(cloth), d = tone(cloth, 0.72), body = 'M22 204c2-38 34-50 78-50s76 12 78 50z';
  const id = `dv${++uid}`, base = (f: string, inner = '') => `<clipPath id="${id}"><path d="${body}"/></clipPath><path d="${body}" fill="${f}"/><g clip-path="url(#${id})">${inner}</g><path d="${body}" fill="none" stroke="${K}" stroke-width="5"/>`;
  const ring = (k: string) => line('M70 156c4 14 15 21 30 21s26-7 30-21', 13) + line('M70 156c4 14 15 21 30 21s26-7 30-21', 6.5, k);
  switch (l.top) {
    case 'boi': return base(c, [30, 58, 86, 114, 142, 170].map((x) => `<path d="M${x} 150h13v56h-13z" fill="${d}" opacity=".6"/>`).join('')) + ring('#fff');
    case 'camiseta': return base(c, `<path d="M58 190h84" stroke="${pale(cloth) ? OX[team].main : '#fff6e2'}" stroke-width="13" stroke-dasharray="14 4"/>`) + ring(d);
    case 'regata': return base(hex(skin), `<path d="M52 210l6-60h15c1 24 12 36 27 36s26-12 27-36h15l6 60z" fill="${c}" stroke="${K}" stroke-width="4"/>`);
    case 'florida': return base(c, [[44, 184], [78, 196], [128, 192], [160, 178]].map(([x, y]) => [0, 72, 144, 216, 288].map((a) => `<ellipse cx="${x}" cy="${y - 7}" rx="5" ry="7" fill="${pale(cloth) ? '#e8432f' : '#fff3dc'}" transform="rotate(${a} ${x} ${y})"/>`).join('') + `<circle cx="${x}" cy="${y}" r="3" fill="#ffc21c"/>`).join('')) + fill('M72 152l28 34-22 6-16-34zM128 152l-28 34 22 6 16-34z', c, 4);
    case 'pesca': return base(c, `<path d="M22 204c1-22 11-34 28-41l4 41zM178 204c-1-22-11-34-28-41l-4 41z" fill="${d}"/><path d="M100 164v40" stroke="${d}" stroke-width="6"/><path d="M96 184h8v10h-8z" fill="#e8ecef"/>`) + fill('M75 146h50l5 18c-16 9-44 9-60 0z', d, 4.5);
    case 'colete': return base(c, `<path d="M36 210l12-52 26-6 26 40 26-40 26 6 12 52z" fill="#ff7a12" stroke="${K}" stroke-width="4"/><path d="M38 190h124" stroke="#d8f02a" stroke-width="15"/><path d="M38 190h124" stroke="#eef3f2" stroke-width="9"/><path d="M98 188h4v20h-4z" fill="#c9500a"/>`);
  }
}

/** Head and shoulders in the style of the dialogue portraits. */
function bust(l: DriverLook, team: Team): string {
  const { skin: s, hair: hc } = colorsOf(l, team), her = l.sex === 'f', skin = hex(s), dark = tone(s, 0.76);
  const covered = l.hat === 'capacete' || l.hat === 'bone' || l.hat === 'palha', h = hair(l, team, covered), top = hat(l, team), brow = tone(hc, hc < 0x303030 ? 1 : 0.7);
  const head = her ? 'M53 84c0-34 20-50 47-50s47 16 47 50c0 35-20 62-47 66-27-4-47-31-47-66z' : 'M51 84c0-34 21-50 49-50s49 16 49 50c0 38-18 66-49 66S51 122 51 84z';
  const eye = (x: number) => `<ellipse cx="${x}" cy="95" rx="${her ? 6.6 : 6}" ry="${her ? 8.4 : 7.5}" fill="${K}"/><circle cx="${x + 2.5}" cy="92" r="2.400" fill="#fff"/>`;
  const smile = her ? `<path d="M83 122c10 11 24 11 34 0-2 14-9 18-17 18s-15-4-17-18z" fill="#7c1f1c" stroke="${tone(s, 0.5)}" stroke-width="4"/><path d="M86 124.500c9 6 19 6 28 0l-1.500 4c-8 3-17 3-25 0z" fill="#fff"/>`
    : `<path d="M80 121c12 13 28 13 40 0-3 17-11 21-20 21s-17-4-20-21z" fill="#7c1f1c" stroke="${K}" stroke-width="4"/><path d="M84 123.500c10 7 22 7 32 0l-1.500 5c-9 4-20 4-29 0z" fill="#fff"/><path d="M105 127.500h6v4h-6z" fill="#ffb21c"/>`;
  const drop = (x: number) => `<circle cx="${x}" cy="118" r="3.500" fill="#ffc21c" stroke="${K}" stroke-width="2.500"/><ellipse cx="${x}" cy="129" rx="5" ry="7.500" fill="#c22b34" stroke="${K}" stroke-width="3"/>`;
  return `${h.back ?? ''}${top.behind ?? ''}${chest(l, team)}
    <path d="M82 132h36v24c-4 10-10 14-18 14s-14-4-18-14z" fill="${dark}" stroke="${K}" stroke-width="4"/>
    <ellipse cx="51" cy="100" rx="9" ry="13" fill="${dark}" stroke="${K}" stroke-width="4"/><ellipse cx="149" cy="100" rx="9" ry="13" fill="${dark}" stroke="${K}" stroke-width="4"/>
    <path d="${head}" fill="${skin}" stroke="${K}" stroke-width="5"/>
    <path d="M121 39c17 8 26 23 26 45 0 36-18 62-46 65 23-14 29-41 29-67 0-18-3-32-9-43z" fill="${dark}" opacity=".7"/>
    ${eye(79)}${eye(121)}${her ? mirror(line('M70 90c3-6 13-8 19-3M70 90l-6-4', 4)) + `<circle cx="65" cy="114" r="7" fill="#e0675a" opacity=".4"/><circle cx="135" cy="114" r="7" fill="#e0675a" opacity=".4"/>` : ''}
    ${line('M99 96c-3 9-7 13-5 17 3 3 8 3 11 0', her ? 4.5 : 5.5, dark)}${mirror(line(her ? 'M68 79c6-6 14-7 21-4' : 'M67 81c6-6 15-7 22-3', her ? 4 : 6, brow))}${smile}
    ${h.front ?? ''}${her && l.hat !== 'capacete' ? drop(50) + drop(150) : ''}${h.over ?? ''}${top.on}`;
}

const burst = (() => {
  let s = '';
  for (let i = 0; i < 12; i++) s += `<path d="M100 100 ${(100 + 150 * Math.cos((i * Math.PI) / 6)).toFixed(1)} ${(100 + 150 * Math.sin((i * Math.PI) / 6)).toFixed(1)} ${(100 + 150 * Math.cos(((i + 0.5) * Math.PI) / 6)).toFixed(1)} ${(100 + 150 * Math.sin(((i + 0.5) * Math.PI) / 6)).toFixed(1)}z"/>`;
  return s;
})();

/** Portrait to stand beside those of portraits.ts. Without a background it goes on a button. */
export const driverFace = (l: DriverLook, team: Team, bare = false): Raw =>
  raw(`<svg class="face" viewBox="${bare ? '14 -8 172 172' : '0 0 200 200'}" aria-hidden="true">${bare ? '' : `<rect width="200" height="200" fill="#ffc21c"/><g fill="#fff" opacity=".25">${burst}</g>`}<g stroke-linecap="round" stroke-linejoin="round">${bust(l, team)}</g></svg>`);

// ------------------------------------------------------------ clothes

/** A top on its hanger. */
export function topSvg(l: DriverLook, team: Team): Raw {
  const { cloth } = colorsOf(l, team), c = hex(cloth), d = tone(cloth, 0.72), light = pale(cloth), ox = OX[team].main;
  const tee = 'M34 14 12 26l9 20 11-5v45h36V41l11 5 9-20-22-12c-5 8-27 8-32 0z', long = 'M34 14 14 24 8 78l13 2 9-34v40h40V46l9 34 13-2-6-54-20-10c-5 8-27 8-32 0z', tank = 'M35 13h8c1 13 13 13 14 0h8c0 15 4 24 9 28v45H26V41c5-4 9-13 9-28z';
  const path = l.top === 'regata' ? tank : l.top === 'pesca' ? long : tee;
  const text = (s: string, y: number, size: number, f: string) => `<text x="50" y="${y}" font-size="${size}" text-anchor="middle" fill="${f}" style="font-family:Bungee,sans-serif">${s}</text>`;
  const inner = {
    boi: `<path d="M34 10h7v80h-7zM47 10h7v80h-7zM60 10h7v80h-7z" fill="${d}" opacity=".55"/>${text('13', 66, 27, '#fff')}`,
    camiseta: text('ÉGUA!', 60, 11.5, light ? ox : '#fff6e2'),
    regata: `${text('TACACÁ', 60, 9.5, light ? ox : '#fff6e2')}${text('CURA', 70, 8, light ? ox : '#fff6e2')}`,
    florida: [[25, 32], [44, 40], [62, 30], [40, 66], [62, 60], [76, 30], [52, 82]].map(([x, y]) => [0, 72, 144, 216, 288].map((a) => `<ellipse cx="${x}" cy="${y - 4.500}" rx="3.300" ry="4.700" fill="${light ? '#e8432f' : '#fff3dc'}" transform="rotate(${a} ${x} ${y})"/>`).join('') + `<circle cx="${x}" cy="${y}" r="2" fill="#ffc21c"/>`).join(''),
    pesca: `<g transform="translate(50 58)"><path d="M-17 0c8-10 24-10 34 0-10 10-26 10-34 0l-7-6v12z" fill="#d6bd2c" stroke="${K}" stroke-width="2.500"/><path d="M-6-6v7M1-7v8M8-6v7" stroke="#28331a" stroke-width="3"/><circle cx="12" cy="-1" r="1.800" fill="#e5231c"/></g><path d="M30 76q5-4 10 0t10 0 10 0 10 0" fill="none" stroke="#fff" stroke-width="2.500" opacity=".7"/>`,
    colete: `<path d="M32 12l18 28 18-28 6 30v48H26V42z" fill="#ff7a12" stroke="${K}" stroke-width="3"/><path d="M26 54h48M26 74h48" stroke="#d8f02a" stroke-width="10"/><path d="M26 54h48M26 74h48" stroke="#eef3f2" stroke-width="6"/>`,
  }[l.top];
  const id = `dv${++uid}`;
  return raw(`<svg class="garb" viewBox="0 4 100 90" aria-hidden="true"><clipPath id="${id}"><path d="${path}"/></clipPath><path d="${path}" fill="${c}"/><g clip-path="url(#${id})">${inner}</g><path d="${path}" fill="none" stroke="${K}" stroke-width="5" stroke-linejoin="round"/></svg>`);
}

export function bottomSvg(l: DriverLook, team: Team): Raw {
  const skin = hex(colorsOf(l, team).skin), ox = OX[team].main, belt = (c: string) => `<path d="M26 12h48v10H26z" fill="${c}" stroke="${K}" stroke-width="4.500"/>`;
  const legs = `<path d="M30 40h16v50H30zM54 40h16v50H54z" fill="${skin}" stroke="${K}" stroke-width="4.500"/>`;
  const art = {
    bermuda: `${legs}<path d="M26 12h48l5 50H54l-4-24-4 24H21z" fill="${team === 'garantido' ? '#f3efe6' : '#23252e'}" stroke="${K}" stroke-width="5"/><path d="M22 57h23M55 57h23" stroke="${ox}" stroke-width="6"/>${belt(ox)}`,
    jeans: `<path d="M26 12h48l5 78H57l-7-48-7 48H21z" fill="#34507f" stroke="${K}" stroke-width="5"/><path d="M23 85h20M57 85h20" stroke="#7d9ac6" stroke-width="7"/><path d="M34 26l-4 10M66 26l4 10" stroke="#7d9ac6" stroke-width="3"/>${belt('#7a4a24')}`,
    short: `${legs}<path d="M26 12h48l5 34H54l-4-10-4 10H21z" fill="#44679d" stroke="${K}" stroke-width="5"/><path d="M22 44h23M55 44h23" stroke="#dfe7f1" stroke-width="5" stroke-dasharray="4 2"/>${belt('#7a4a24')}`,
    legging: `${legs}<path d="M28 12h44l1 66H55l-5-36-5 36H27z" fill="#1d1e25" stroke="${K}" stroke-width="5"/><path d="M28 74h17M55 74h17" stroke="${ox}" stroke-width="6"/>${belt('#33353f')}`,
  }[l.bottom];
  return raw(`<svg class="garb" viewBox="0 4 100 92" aria-hidden="true"><g stroke-linejoin="round">${art}</g></svg>`);
}

// ------------------------------------------------------------ in the saddle

/** Layers of the rider in art.ts `motocar`, facing right: from the back of the drawing to the front. */
export interface Figure {
  leg: string;
  torso: string;
  arm: string;
  head: string;
}

export function figure(l: DriverLook, team: Team): Figure {
  const { skin: s, hair: hc, cloth: cc } = colorsOf(l, team), skin = hex(s), cloth = hex(cc), h = tone(hc, 1.06), { main, dark } = OX[team];
  const o = (d: string, w: number, c: string, i: number) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${i}"/>`;
  const leg = 'M150 92 190 104 182 138', cut = { bermuda: ['M150 92 188 103', team === 'garantido' ? '#f3efe6' : '#23252e'], jeans: [leg, '#34507f'], short: ['M150 92 172 98', '#44679d'], legging: ['M150 92 190 104 184 129', '#1d1e25'] }[l.bottom];
  const long = l.top === 'pesca', bare = l.top === 'regata', open = l.hat !== 'capacete';
  const mane: Partial<Record<DriverLook['hair'], string>> = {
    liso: 'M168 16c-16 2-22 14-24 28-3 16-9 30-15 42 12 1 24-5 31-18 5-10 6-22 8-32z', rabo: 'M158 32c-14-2-22 8-24 22-1 10-4 18-9 24 14 0 24-10 27-24 1-7 4-10 8-12z', trancas: 'M164 40c-5 8-6 18-4 28 0 6 2 10 5 14 5-6 6-14 5-22 0-6 1-12 2-18z',
    chanel: 'M170 14c-15 1-20 12-20 24 0 9-1 14-3 18 9 2 18 0 23-8z', black: 'M170 6c-20-4-30 12-26 26-4 12 6 22 18 20z', cacheado: 'M168 10c-14-1-22 9-20 20-4 9 4 18 14 17z', coque: open ? 'M160 10c-10-8-20 0-17 9 2 8 12 9 18 3z' : 'M156 36c-9-3-15 4-12 11 3 6 11 6 15 1z',
  };
  const behind = mane[l.hair] ? `<path d="${mane[l.hair]}" fill="${h}" stroke="${INK}" stroke-width="3.500"/>` : '';
  const top = {
    capacete: `<path d="M152 40c-5-20 6-36 23-36 14 0 23 10 24 24l-13 2c-4 1-5 5-5 12-10 6-22 5-29-2z" fill="#f6f3ea" stroke="${INK}" stroke-width="4"/><path d="M153 41c-2-6-2-10-1-14 10 4 20 5 30 3-1 4-1 7-1 12-10 5-21 5-28-1z" fill="${main}"/><path d="M184 9c9 4 14 11 15 19l-14 2c-2-8-3-15-1-21z" fill="#4a3560" stroke="${INK}" stroke-width="3"/>`,
    bone: `<path d="M156 31c-1-15 8-22 18-22s17 7 18 17l14 3c1 5-10 6-18 5z" fill="${main}" stroke="${INK}" stroke-width="4"/><path d="M190 27l15 3c1 4-9 5-17 4z" fill="${dark}"/>`,
    palha: `<path d="M158 24c-1-12 4-20 17-20s17 8 16 20z" fill="#e6c680" stroke="${INK}" stroke-width="3.500"/><path d="M158 18h33v6h-33z" fill="${main}"/><path d="M138 28c12-7 60-7 74 0-14 7-60 7-74 0z" fill="#efd596" stroke="${INK}" stroke-width="3.500"/>`,
    faixa: `<path d="M157 26c12-5 24-5 35 0v6c-11-5-23-5-35 0z" fill="${main}" stroke="${INK}" stroke-width="3"/><path d="M157 29l-15 9 4 1-3 6 15-9z" fill="#fff8ea" stroke="${INK}" stroke-width="2.500"/>`,
    nada: '',
  }[l.hat];
  const crown = l.hair === 'careca' ? '<path d="M157 34c-3-16 5-25 17-25s19 9 17 25" fill="' + skin + '" stroke="' + INK + '" stroke-width="4"/>' : `<path d="M156 40c-4-20 5-32 19-32 10 0 17 6 18 18-8-2-14-2-19 0-4 4-6 8-7 14z" fill="${h}" stroke="${INK}" stroke-width="4"/>`;
  return {
    leg: `${o(leg, 22, skin, 13)}${o(cut[0], l.bottom === 'jeans' ? 23 : 22, cut[1], l.bottom === 'jeans' ? 16 : 15)}<path d="M176 144h24" stroke="${INK}" stroke-width="11"/><path d="M177 143h20" stroke="${skin}" stroke-width="6"/>`,
    torso: `<path d="M133 97c-4-24 4-47 23-53 14-3 22 7 20 21-2 14-6 26-12 34z" fill="${cloth}" stroke="${INK}" stroke-width="4"/>${l.top === 'colete' ? `<path d="M136 96c-3-22 4-42 20-48l8 2c5 16 3 32-4 47z" fill="#ff7a12"/><path d="M135 78l33-2M135 90l31-2" stroke="#eef3f2" stroke-width="5"/>` : ''}<path d="M160 46c10 0 16 8 15 19-2 14-6 26-12 34h-9c8-18 10-36 6-53z" fill="#000" opacity=".13"/>`,
    arm: `${o('M163 62 188 77 209 57', 17, long ? cloth : skin, 10)}${long ? `<path d="M205 61l4-4" stroke="${skin}" stroke-width="10"/>` : ''}${bare || long ? '' : `<path d="M161 60 174 68.500" stroke="${INK}" stroke-width="21"/><path d="M160 59.500 173 68" stroke="${cloth}" stroke-width="14"/>`}`,
    head: `${behind}<path d="M157 32c-2 14 5 24 17 24 11 0 17-9 16-24z" fill="${skin}" stroke="${INK}" stroke-width="4"/>${open ? crown : ''}${top}<circle cx="183" cy="39" r="2.300" fill="${INK}"/><path d="M179 47c4 2 7 1 9-2" fill="none" stroke="${INK}" stroke-width="2.800"/>`,
  };
}
