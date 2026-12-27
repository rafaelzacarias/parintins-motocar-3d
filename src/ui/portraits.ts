/** Dialogue portraits: flat poster faces built from one skeleton plus per-character layers. Ordinary people: faces.ts. */
import type { Team } from '../core/contracts';
import { oppositeTeam, SPEAKERS, TEAM_INFO, type Speaker } from '../game/data';
import { boiFaceSvg } from '../gfx/boiface';
import { raw, type Raw } from './dom';
import { HEART, starPath } from './icons';

export const K = '#1d130e';

export interface Face {
  skin: string;
  dark: string;
  shirt: string;
  /** Print, straps and whatever else is worn below the neck. */
  cloth?: string;
  brow: string;
  behind?: string;
  over: string;
  eyes?: string;
  mouth?: string;
}

/** Shoulders and chest: clothes are cut to it. */
export const BUST = 'M22 204c2-38 34-50 78-50s76 12 78 50z';

export const eyes = (l = '') => `<ellipse cx="79" cy="95" rx="6" ry="7.500" fill="${K}"/><ellipse cx="121" cy="95" rx="6" ry="7.500" fill="${K}"/><circle cx="81.500" cy="92" r="2.200" fill="#fff"/><circle cx="123.500" cy="92" r="2.200" fill="#fff"/>${l}`;
const closed = `<path d="M70 96c5-7 14-7 19 0M111 96c5-7 14-7 19 0" fill="none" stroke="${K}" stroke-width="5"/>`;
export const smile = `<path d="M80 121c12 13 28 13 40 0-3 17-11 21-20 21s-17-4-20-21z" fill="#7c1f1c" stroke="${K}" stroke-width="4"/><path d="M84 123.500c10 7 22 7 32 0l-1.500 5c-9 4-20 4-29 0z" fill="#fff"/>`;

export function face(f: Face): string {
  return `${f.behind ?? ''}
  <path d="${BUST}" fill="${f.shirt}" stroke="${K}" stroke-width="5"/>${f.cloth ?? ''}
  <path d="M80 132h40v24c-4 11-12 16-20 16s-16-5-20-16z" fill="${f.dark}" stroke="${K}" stroke-width="4"/>
  <ellipse cx="50" cy="100" rx="10" ry="14" fill="${f.dark}" stroke="${K}" stroke-width="4"/><ellipse cx="150" cy="100" rx="10" ry="14" fill="${f.dark}" stroke="${K}" stroke-width="4"/>
  <path d="M51 84c0-34 21-50 49-50s49 16 49 50c0 38-18 66-49 66S51 122 51 84z" fill="${f.skin}" stroke="${K}" stroke-width="5"/>
  <path d="M121 39c17 8 26 23 26 45 0 38-18 64-47 64 24-14 30-40 30-66 0-18-3-32-9-43z" fill="${f.dark}" opacity=".75"/>
  ${f.eyes ?? eyes()}
  <path d="M99 96c-3 9-7 13-5 17 3 3 8 3 11 0" fill="none" stroke="${f.dark}" stroke-width="5.500"/>
  ${f.brow}${f.mouth ?? smile}${f.over}`;
}

export const brows = (c: string, w = 6, dy = 0) => `<path d="M67 ${81 + dy}c6-6 15-7 22-3M133 ${81 + dy}c-6-6-15-7-22-3" fill="none" stroke="${c}" stroke-width="${w}"/>`;

const FACES: Record<Exclude<Speaker, 'radio' | 'boi'>, Face> = {
  avo: {
    skin: '#b87848', dark: '#935932', shirt: '#236f5c', brow: brows('#fff1de', 6, -2),
    cloth: `<path d="M64 163l24 40m48-40-24 40" fill="none" stroke="#ffe7a1" stroke-width="7"/>`,
    over: `<path d="M48 94Q32 44 72 36h55q38 7 25 58l-13-25H61z" fill="#ede2ce" stroke="${K}" stroke-width="4"/>
      <path d="M45 58L61 23Q100 6 139 23l16 35" fill="#ecc379" stroke="${K}" stroke-width="5"/>
      <path d="M53 43Q100 32 147 43l5 13H48z" fill="#285842"/>
      <ellipse cx="100" cy="57" rx="80" ry="11" fill="#ffda8a" stroke="${K}" stroke-width="5"/>
      <g stroke="${K}" stroke-width="3" fill="none"><circle cx="79" cy="99" r="16"/><circle cx="121" cy="99" r="16"/><path d="M95 98q5-4 10 0M62 97l-12-4m88 4 12-4"/></g>
      <path d="M100 114q-17-6-30 12 15 4 30-3 15 7 30 3-13-18-30-12" fill="#fff1de" stroke="${K}" stroke-width="3"/>`,
  },
  zeca: {
    skin: '#b9794a', dark: '#96592f', shirt: '#2f6c8f', brow: brows('#e8e2d4', 8),
    mouth: `<path d="M68 119c8-13 25-13 32-4 7-9 24-9 32 4 3 6-3 11-10 8-8-4-15-3-22 1-7-4-14-5-22-1-7 3-13-2-10-8z" fill="#f2ecdf" stroke="${K}" stroke-width="4"/><path d="M91 134c6 4 12 4 18 0" fill="none" stroke="${K}" stroke-width="4"/>`,
    over: `<path d="M50 74c-8-2-8-14-2-22 4-26 24-38 52-38s48 12 52 38c6 8 6 20-2 22-30-12-70-12-100 0z" fill="#ff8a1f" stroke="${K}" stroke-width="5"/><path d="M42 74c30-18 86-18 116 0l10 9c-40-14-96-14-136 0z" fill="#d9650a" stroke="${K}" stroke-width="5"/><circle cx="100" cy="42" r="15" fill="#fff3dc" stroke="${K}" stroke-width="4"/><path d="M93 48l12-12M94 37l11 10" stroke="#d9650a" stroke-width="5"/><path d="M129 108l12 5M128 115l9 5" stroke="#3c2a20" stroke-width="4.500" opacity=".7"/><path d="M58 158l12 46M142 158l-12 46" stroke="#1d4a63" stroke-width="10"/>`,
  },
  socorro: {
    skin: '#a9683f', dark: '#85492a', shirt: '#fff3dc', brow: brows('#23130d', 5),
    behind: `<path d="M150 44c26 0 40 16 36 38-10-6-18-4-24 2 2-14-4-26-12-40z" fill="#1d9aad" stroke="${K}" stroke-width="5"/>`,
    eyes: eyes(`<path d="M70 90l-6-4M130 90l6-4" stroke="${K}" stroke-width="4"/>`),
    over: `<path d="M48 80c-6-44 22-66 52-66s58 22 52 66c-12-22-32-32-52-32s-40 10-52 32z" fill="#35c3d6" stroke="${K}" stroke-width="5"/><path d="M58 52l8 9M76 34l6 11M100 26v12M124 34l-6 11M142 52l-8 9" stroke="#fff3dc" stroke-width="6"/><circle cx="48" cy="122" r="8" fill="none" stroke="#ffc21c" stroke-width="5"/><circle cx="152" cy="122" r="8" fill="none" stroke="#ffc21c" stroke-width="5"/><path d="M66 204c2-20 12-34 34-34s32 14 34 34z" fill="#35c3d6" stroke="${K}" stroke-width="4"/><circle cx="64" cy="113" r="7" fill="#e0675a" opacity=".45"/><circle cx="136" cy="113" r="7" fill="#e0675a" opacity=".45"/>`,
  },
  nazare: {
    skin: '#b57648', dark: '#92552f', shirt: '#ff7a4c', brow: brows('#ded6c8', 6, -5),
    behind: `<circle cx="100" cy="20" r="24" fill="#efe8dc" stroke="${K}" stroke-width="5"/><path d="M84 14c10-8 24-8 32 2" stroke="#b9ae9c" stroke-width="4" fill="none"/>`,
    over: `<path d="M46 86c-8-40 18-58 54-58s62 18 54 58c-6-20-18-32-32-36-14 12-46 14-60 6-8 6-13 16-16 30z" fill="#efe8dc" stroke="${K}" stroke-width="5"/><g fill="#fff" fill-opacity=".28" stroke="${K}" stroke-width="5"><circle cx="78" cy="96" r="17"/><circle cx="122" cy="96" r="17"/></g><path d="M95 95c3-3 7-3 10 0" fill="none" stroke="${K}" stroke-width="5"/><path d="M60 122c4 3 6 7 6 12M140 122c-4 3-6 7-6 12" stroke="#92552f" stroke-width="4" fill="none"/><path d="M60 162c22 18 58 18 80 0" fill="none" stroke="#fff3dc" stroke-width="7" stroke-dasharray="1 11"/><circle cx="50" cy="118" r="5" fill="#ffc21c" stroke="${K}" stroke-width="3"/><circle cx="150" cy="118" r="5" fill="#ffc21c" stroke="${K}" stroke-width="3"/><path d="M132 40c10-12 24-10 28 2-8 8-20 8-28-2z" fill="#e01f26" stroke="${K}" stroke-width="4"/>`,
  },
  rival: {
    skin: '#c08a5c', dark: '#9a6438', shirt: 'currentColor', brow: brows('#16110e', 7, -2),
    eyes: '',
    mouth: `<path d="M84 128c10 5 22 4 34-6" fill="none" stroke="${K}" stroke-width="5"/><path d="M90 141h20l-10 12z" fill="#16110e"/>`,
    over: `<path d="M46 82c-10-30 0-58 34-68 40-10 84 8 78 40 0 12-4 20-6 28-6-14-12-22-22-26-18 8-50 4-62-4-10 6-18 16-22 30z" fill="#16110e" stroke="${K}" stroke-width="5"/><path d="M76 26c18-8 44-6 58 6" stroke="#4b4038" stroke-width="6" fill="none"/><path d="M58 88h84l-3 15c-3 10-10 14-19 14-10 0-15-7-17-17h-6c-2 10-7 17-17 17-9 0-16-4-19-14z" fill="currentColor" stroke="${K}" stroke-width="5"/><path d="M66 94l16 0-12 16zM112 94h16l-13 17z" fill="#fff"/><path d="M50 114l-7 12h6l-4 12" fill="none" stroke="#ffc21c" stroke-width="5"/><path d="M72 158q28 26 56 0" stroke="#fff3dc" stroke-width="6" fill="none"/>`,
  },
  'pajé': {
    skin: '#a8693e', dark: '#824826', shirt: '#824826', brow: brows('#16110e', 5),
    behind: ['#e01f26', '#ffc21c', '#1463d8', '#ffc21c', '#e01f26', '#fff3dc', '#1f9d4d', '#fff3dc', '#e01f26', '#ffc21c', '#1463d8', '#ffc21c', '#e01f26'].map((c, i) => `<g transform="translate(100 88) rotate(${(i - 6) * 14})"><path d="M0 0C-9-30-13-62-8-82-5-90 5-90 8-82c5 20 1 52-8 82z" fill="${c}" stroke="${K}" stroke-width="4"/></g>`).join(''),
    mouth: `<path d="M84 128c9 6 23 6 32 0" fill="none" stroke="${K}" stroke-width="5"/>`,
    over: `<path d="M48 84c-6-26 8-46 52-46s58 20 52 46c-4-8-8-14-12-18H60c-4 4-8 10-12 18z" fill="#16110e" stroke="${K}" stroke-width="5"/><path d="M47 62c34-14 72-14 106 0v14c-34-13-72-13-106 0z" fill="#fff3dc" stroke="${K}" stroke-width="5"/><path d="M54 71l8-8 8 6 8-8 8 6 8-8 8 6 8-6 8 8 8-6 8 8 8-4" fill="none" stroke="#e01f26" stroke-width="4"/><path d="M58 104h84" stroke="#c0221c" stroke-width="9" opacity=".85"/><path d="M58 111h84" stroke="#16110e" stroke-width="3"/><path d="M54 162c26 28 66 28 92 0" fill="none" stroke="#fff3dc" stroke-width="9" stroke-dasharray="4 9"/><path d="M100 184l-6 16h12z" fill="#e01f26" stroke="${K}" stroke-width="3"/>`,
    eyes: `<ellipse cx="79" cy="94" rx="5.500" ry="7" fill="${K}"/><ellipse cx="121" cy="94" rx="5.500" ry="7" fill="${K}"/>`,
  },
  capitao: {
    skin: '#c48a5a', dark: '#9d6638', shirt: '#fffaf0', brow: brows('#f5efe2', 7),
    eyes: closed,
    mouth: `<path d="M53 108c2 34 20 54 47 54s45-20 47-54c-6 6-12 8-20 6-14-10-40-10-54 0-8 2-14 0-20-6z" fill="#f5efe2" stroke="${K}" stroke-width="5"/><path d="M84 126c10 8 22 8 32 0-3 10-9 13-16 13s-13-3-16-13z" fill="#7c1f1c" stroke="${K}" stroke-width="4"/>`,
    over: `<path d="M40 56c-6-24 22-44 60-44s66 20 60 44c-10 10-20 14-24 18H64c-4-4-14-8-24-18z" fill="#fffaf0" stroke="${K}" stroke-width="5"/><path d="M58 60h84l2 18H56z" fill="#0f4fc4" stroke="${K}" stroke-width="5"/><path d="M52 78c30-10 66-10 96 0l-4 10c-28-9-60-9-88 0z" fill="#16202e" stroke="${K}" stroke-width="4"/><circle cx="100" cy="46" r="14" fill="#ffc21c" stroke="${K}" stroke-width="4"/><path d="M100 38v16M94 43h12M92 48c2 6 14 6 16 0" fill="none" stroke="${K}" stroke-width="3.500"/><path d="M30 178l26-10M170 178l-26-10" stroke="#ffc21c" stroke-width="8"/>`,
  },
  mano: {
    skin: '#a56a43', dark: '#824c2b', shirt: '#6f2bb8', brow: brows('#16110e', 6),
    behind: `<path d="M44 58c-10 4-16 14-14 26l18-4z" fill="#5a1f9b" stroke="${K}" stroke-width="5"/>`,
    mouth: `<path d="M78 119c13 14 31 14 44 0-2 18-12 24-22 24s-20-6-22-24z" fill="#7c1f1c" stroke="${K}" stroke-width="4"/><path d="M83 122c10 7 24 7 34 0l-2 5c-9 4-21 4-30 0z" fill="#fff"/><path d="M90 134c5-4 15-4 20 0-2 6-6 8-10 8s-8-2-10-8z" fill="#8d3bd1"/>`,
    over: `<path d="M48 76c-6-40 20-60 52-60s58 20 52 60c-32-14-72-14-104 0z" fill="#8d3bd1" stroke="${K}" stroke-width="5"/><path d="M50 70c32-14 68-14 100 0" stroke="#5a1f9b" stroke-width="9" fill="none"/><path d="M76 40c4-10 14-12 24-12" stroke="#c79bf0" stroke-width="7" fill="none"/><path d="M42 146c14 26 30 34 58 34s44-8 58-34" fill="none" stroke="${K}" stroke-width="13"/><path d="M42 146c14 26 30 34 58 34s44-8 58-34" fill="none" stroke="#ffc21c" stroke-width="6"/><rect x="32" y="126" width="18" height="30" rx="8" fill="#ffc21c" stroke="${K}" stroke-width="5"/><rect x="150" y="126" width="18" height="30" rx="8" fill="#ffc21c" stroke="${K}" stroke-width="5"/>`,
  },
};

const radio = `<path d="M128 62 164 8" stroke="${K}" stroke-width="9"/><path d="M128 62 164 8" stroke="#d9d2c0" stroke-width="4"/><circle cx="165" cy="8" r="7" fill="#e01f26" stroke="${K}" stroke-width="4"/>
  <path d="M62 60c0-26 76-26 76 0" fill="none" stroke="${K}" stroke-width="11"/><rect x="22" y="58" width="156" height="108" rx="16" fill="#ffc21c" stroke="${K}" stroke-width="6"/><path d="M22 128h156v22a16 16 0 0 1-16 16H38a16 16 0 0 1-16-16z" fill="#e08a00"/>
  <circle cx="72" cy="112" r="34" fill="#3b2a22" stroke="${K}" stroke-width="5"/><circle cx="72" cy="112" r="24" fill="none" stroke="#7a5a44" stroke-width="5"/><circle cx="72" cy="112" r="13" fill="#7a5a44"/><circle cx="72" cy="112" r="5" fill="#ffc21c"/>
  <rect x="116" y="76" width="50" height="26" rx="5" fill="#d6f2e0" stroke="${K}" stroke-width="5"/><path d="M122 92h38M130 84v8M138 86v6M146 84v8M154 86v6" stroke="${K}" stroke-width="3"/><path d="M150 80v18" stroke="#e01f26" stroke-width="4"/>
  <circle cx="126" cy="122" r="9" fill="#fff3dc" stroke="${K}" stroke-width="5"/><circle cx="156" cy="122" r="9" fill="#e01f26" stroke="${K}" stroke-width="5"/><path d="M118 148h46" stroke="${K}" stroke-width="5" stroke-dasharray="1 9"/><path d="M50 166v14M150 166v14" stroke="${K}" stroke-width="10"/>`;

/** Frames a face like a festival poster: rays over a flat colour. */
export function poster(bg: string, art: string): Raw {
  let burst = '';
  for (let i = 0; i < 12; i++) burst += `<path d="M100 100 ${(100 + 150 * Math.cos((i * Math.PI) / 6)).toFixed(1)} ${(100 + 150 * Math.sin((i * Math.PI) / 6)).toFixed(1)} ${(100 + 150 * Math.cos(((i + 0.5) * Math.PI) / 6)).toFixed(1)} ${(100 + 150 * Math.sin(((i + 0.5) * Math.PI) / 6)).toFixed(1)}z"/>`;
  return raw(`<svg class="face" viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" fill="${bg}"/><g fill="#fff" opacity=".2">${burst}</g><g stroke-linecap="round" stroke-linejoin="round">${art}</g></svg>`);
}

export function portrait(who: Speaker, player: Team): Raw {
  if (who === 'boi') return poster(TEAM_INFO[player].color, `<g transform="translate(10 4) scale(.45)">${boiFaceSvg(player)}</g>`);
  if (who === 'rival') {
    const team = oppositeTeam(player), { color, dark } = TEAM_INFO[team];
    const mark = team === 'garantido' ? HEART : starPath(16, 17, 14, 6.3);
    return poster(dark, `<g color="${color}">${face(FACES.rival)}<path transform="translate(84 169)" d="${mark}" fill="#fff3dc"/></g>`);
  }
  return poster(SPEAKERS[who].color, who === 'radio' ? radio : face(FACES[who]));
}
