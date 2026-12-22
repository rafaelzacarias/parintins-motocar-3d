/** Illustrations: painted logo, ox heads, feathers and the little side-view motocar. All inline SVG. */
import type { Team } from '../core/contracts';
import { raw, type Raw } from './dom';
import { HEART, starPath } from './icons';

export const INK = '#10201a';
let uid = 0;

/** One plume standing on (x, y), rotated `deg` clockwise from straight up. */
function plume(x: number, y: number, deg: number, len: number, w: number, c: string, dark: string, tip: string): string {
  const p = (v: number) => v.toFixed(1);
  const L = -len;
  const side = (s: number) => `M0 0C${p(s * w * 0.5)} ${p(L * 0.25)} ${p(s * w)} ${p(L * 0.6)} ${p(s * w * 0.72)} ${p(L * 0.84)}Q${p(s * w * 0.3)} ${p(L)} 0 ${p(L)}z`;
  const half = (s: number) => `M0 ${p(L * 0.68)}L${p(s * w * 0.8)} ${p(L * 0.725)}C${p(s * w * 0.8)} ${p(L * 0.77)} ${p(s * w * 0.78)} ${p(L * 0.8)} ${p(s * w * 0.72)} ${p(L * 0.84)}Q${p(s * w * 0.3)} ${p(L)} 0 ${p(L)}z`;
  return `<g transform="translate(${p(x)} ${p(y)}) rotate(${p(deg)})"><path d="${side(-1)}${side(1)}" fill="${c}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="${side(1)}" fill="${dark}"/><path d="${half(-1)}${half(1)}" fill="${tip}"/><path d="${half(1)}" fill="#000" opacity=".14"/><path d="M0 0V${p(L * 0.9)}" stroke="${INK}" stroke-width="2.200" opacity=".55"/></g>`;
}

/** Feather headdress fan, red on the left and blue on the right. */
export function plumes(cx: number, cy: number, n: number, len: number, w: number, spread: number, team?: Team): string {
  const red = [['#e01f26', '#a80f16', '#ffc21c'], ['#fff3dc', '#e5cfa5', '#e01f26'], ['#ff7a1f', '#d14f0c', '#fff3dc']];
  const blue = [['#1463d8', '#0b3f9c', '#ffc21c'], ['#fff3dc', '#e5cfa5', '#1463d8'], ['#19a5d8', '#0d78ab', '#fff3dc']];
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
  let back = '', front = '';
  for (const i of order) {
    const k = n > 1 ? i / (n - 1) - 0.5 : 0;
    const mid = Math.abs(k) < 0.001;
    const set = team ? (team === 'garantido' ? red : blue) : k < 0 ? red : blue;
    const c = mid && !team ? ['#ffc21c', '#e08a00', '#fff3dc'] : set[Math.round(Math.abs(k) * (n - 1)) % 3];
    const odd = i % 2;
    const s = plume(cx, cy, k * spread, len * (odd ? 0.86 : 1), w * (odd ? 0.92 : 1), c[0], c[1], c[2]);
    if (odd) back += s;
    else front += s;
  }
  return back + front;
}

// ------------------------------------------------------------ motocar

export interface RideColors {
  body: string;
  bodyDark: string;
  shirt: string;
  cap: string;
}
const RIDE: RideColors = { body: '#ffc21c', bodyDark: '#e08a00', shirt: '#fff3dc', cap: '#e01f26' };

/** Side view facing right, 300 x 190, wheels touching y = 178. Wheels carry the class `whl` so they can spin. */
export function motocar(c: Partial<RideColors> = {}, load: 'gas' | 'none' = 'gas'): string {
  const { body, bodyDark, shirt, cap } = { ...RIDE, ...c };
  const wheel = (x: number) => {
    let sp = '';
    for (let i = 0; i < 6; i++) sp += `<path d="M0 0V-19" transform="rotate(${i * 60})"/>`;
    return `<g transform="translate(${x} 150)"><circle r="28" fill="${INK}"/><circle r="22.500" fill="#2f3b37"/><g class="whl"><circle r="19" fill="#d9d2c0"/><circle r="15.500" fill="#46524d"/><g stroke="#d9d2c0" stroke-width="3">${sp}</g><circle r="5.500" fill="${body}"/></g></g>`;
  };
  const can = (x: number, col: string, dark: string) =>
    `<g transform="translate(${x} 0)"><path d="M7 45V36a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3v9" fill="none" stroke="${INK}" stroke-width="4.500"/><path d="M0 57c0-9 6-13 16.500-13S33 48 33 57v38H0z" fill="${col}" stroke="${INK}" stroke-width="3.500"/><path d="M22 45c7 1.500 11 5.500 11 12v38H22z" fill="${dark}"/><path d="M1.700 66h29.600v7H1.700z" fill="#fff3dc"/></g>`;
  return `
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M20 84V8" stroke="${INK}" stroke-width="7"/><path d="M20 84V8" stroke="#d9d2c0" stroke-width="3"/>
    <path d="M17 10C2 6-14 16-34 9l9 11-9 13c18 6 34-4 51 0z" fill="#e01f26" stroke="${INK}" stroke-width="3.500"/><path d="M17 10C10 8 2 9-8 11v23c9-2 17-3 25-1z" fill="#1463d8"/>
    ${load === 'gas' ? can(28, '#4b8fd6', '#2f6cae') + can(64, '#ff8a1f', '#d9650a') + can(100, '#4b8fd6', '#2f6cae') : ''}
    <path d="M108 148c26 4 44-2 66-14" fill="none" stroke="${INK}" stroke-width="12"/><path d="M108 148c26 4 44-2 66-14" fill="none" stroke="#c9ced0" stroke-width="6.500"/>
    <path d="M138 118l40 16 42-12 12-40-30 14-64 6z" fill="#26332e" stroke="${INK}" stroke-width="4"/>
    <path d="M170 106h36v30a6 6 0 0 1-6 6h-24a6 6 0 0 1-6-6z" fill="#8b9693" stroke="${INK}" stroke-width="3.500"/><path d="M171 114h34M171 121h34M171 128h34" stroke="${INK}" stroke-width="2.500"/>
    ${wheel(80)}${wheel(246)}
    <path d="M10 80h134v40H10z" fill="${body}" stroke="${INK}" stroke-width="4.500"/><path d="M10 104h134v16H10z" fill="${bodyDark}"/>
    <path d="M12 92h130" stroke="#fff3dc" stroke-width="7"/><path d="M16 95.500l6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7 6-7 6 7" fill="none" stroke="#e01f26" stroke-width="2.200"/>
    <path d="M46 80v40M78 80v40M110 80v40" stroke="${INK}" stroke-width="3"/>
    <path d="M52 122a29 29 0 0 1 56 0" fill="none" stroke="${INK}" stroke-width="9"/>
    <path d="M228 74 246 150" stroke="${INK}" stroke-width="11"/><path d="M228 74 246 150" stroke="#c9ced0" stroke-width="5"/>
    <path d="M214 146a33 33 0 0 1 60-14" fill="none" stroke="${INK}" stroke-width="13"/><path d="M214 146a33 33 0 0 1 60-14" fill="none" stroke="${body}" stroke-width="7"/>
    <path d="M130 98c2-9 20-12 40-6l2 9-40 4z" fill="#3b2a22" stroke="${INK}" stroke-width="3.500"/>
    <path d="M166 98c4-18 28-25 48-19 11 3 13 13 3 19-14 8-38 8-51 0z" fill="${body}" stroke="${INK}" stroke-width="4"/><path d="M176 92c8-7 20-9 32-7" fill="none" stroke="#fff3dc" stroke-width="4"/>
    <path d="M150 92 190 104 182 138" fill="none" stroke="${INK}" stroke-width="22"/><path d="M150 92 190 104 182 138" fill="none" stroke="#3a5f94" stroke-width="15"/>
    <path d="M176 144h24" stroke="${INK}" stroke-width="11"/><path d="M177 143h20" stroke="#b97a4c" stroke-width="6"/>
    <path d="M133 97c-4-24 4-47 23-53 14-3 22 7 20 21-2 14-6 26-12 34z" fill="${shirt}" stroke="${INK}" stroke-width="4"/><path d="M160 46c10 0 16 8 15 19-2 14-6 26-12 34h-9c8-18 10-36 6-53z" fill="#000" opacity=".13"/>
    <path d="M228 78 219 57 208 55" fill="none" stroke="${INK}" stroke-width="9"/><path d="M228 78 219 57 208 55" fill="none" stroke="#c9ced0" stroke-width="4"/>
    <path d="M219 57 226 42" stroke="${INK}" stroke-width="4"/><ellipse cx="228" cy="38" rx="7" ry="9" fill="#bfe6f5" stroke="${INK}" stroke-width="3.500"/>
    <path d="M163 62 188 77 209 57" fill="none" stroke="${INK}" stroke-width="17"/><path d="M163 62 188 77 209 57" fill="none" stroke="#b97a4c" stroke-width="10"/><path d="M161 60 174 68.500" stroke="${INK}" stroke-width="21"/><path d="M160 59.500 173 68" stroke="${shirt}" stroke-width="14"/>
    <circle cx="238" cy="84" r="11" fill="#fff3a8" stroke="${INK}" stroke-width="4"/>
    <path d="M157 32c-2 14 5 24 17 24 11 0 17-9 16-24z" fill="#b97a4c" stroke="${INK}" stroke-width="4"/><path d="M156 31c-1-15 8-22 18-22s17 7 18 17l14 3c1 5-10 6-18 5z" fill="${cap}" stroke="${INK}" stroke-width="4"/>
    <circle cx="183" cy="39" r="2.300" fill="${INK}"/><path d="M179 47c4 2 7 1 9-2" fill="none" stroke="${INK}" stroke-width="2.800"/>
  </g>`;
}

export const motocarSvg = (cls: string, c?: Partial<RideColors>, load?: 'gas' | 'none'): Raw =>
  raw(`<svg class="${cls}" viewBox="-38 0 322 182" aria-hidden="true">${motocar(c, load)}</svg>`);

// ------------------------------------------------------------ logo

/** Painted-boat lettering: letters swell towards both ends, as on the bow of an Amazon riverboat. */
export function logo(): Raw {
  const id = `lg${++uid}`;
  const size = [214, 184, 164, 157, 164, 184, 214];
  const base = [372, 360, 353, 351, 353, 360, 372];
  // Bungee advance widths, tightened a touch.
  const adv = [0.835, 0.722, 0.642, 0.722, 0.614, 0.716, 0.728];
  const widths = size.map((s, i) => s * adv[i]);
  const total = widths.reduce((a, b) => a + b, 0);
  let x = 500 - total / 2;
  const letters = [...'MOTOCAR'].map((ch, i) => {
    const s = `<text x="${x.toFixed(1)}" y="${base[i]}" font-size="${size[i]}">${ch}</text>`;
    x += widths[i];
    return s;
  }).join('');
  let ext = '';
  for (let i = 9; i > 0; i--) ext += `<use href="#${id}t" x="${(i * 1.5).toFixed(1)}" y="${(i * 2.300).toFixed(1)}"/>`;
  const curl = (sx: number, tx: number) => `<g transform="translate(${tx} 0) scale(${sx} 1)" fill="none" stroke-linecap="round"><path d="M0 452c-40-16-92-8-104 22-8 20 12 36 28 26 14-9 6-27-8-23M-28 462c-26 6-44 18-54 40M-52 446c-14-16-36-18-50-8" stroke="${INK}" stroke-width="15"/><path d="M0 452c-40-16-92-8-104 22-8 20 12 36 28 26 14-9 6-27-8-23M-28 462c-26 6-44 18-54 40M-52 446c-14-16-36-18-50-8" stroke="#ffc21c" stroke-width="7"/></g>`;
  return raw(`<svg class="logo" viewBox="0 0 1000 540" role="img" aria-label="Motocar Parintins">
  <defs>
    <linearGradient id="${id}a" x1="0" y1="200" x2="0" y2="380" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff8cf"/><stop offset=".36" stop-color="#ffdb45"/><stop offset=".56" stop-color="#ffc21c"/><stop offset=".565" stop-color="#ff9a12"/><stop offset="1" stop-color="#ee5a0a"/></linearGradient>
    <linearGradient id="${id}b" x1="0" x2="1000" gradientUnits="userSpaceOnUse"><stop offset=".5" stop-color="#8f0d14"/><stop offset=".5" stop-color="#0a2f78"/></linearGradient>
    <linearGradient id="${id}c" x1="0" x2="1000" gradientUnits="userSpaceOnUse"><stop offset=".5" stop-color="#e01f26"/><stop offset=".5" stop-color="#1463d8"/></linearGradient>
    <g id="${id}t" style="font-family:Bungee,'Arial Black',sans-serif">${letters}</g>
    <clipPath id="${id}k" style="font-family:Bungee,'Arial Black',sans-serif">${letters}</clipPath>
  </defs>
  ${plumes(500, 372, 17, 352, 34, 158)}
  <g transform="translate(352 41) scale(1.02)">${motocar()}</g>
  <g stroke="${INK}" stroke-width="34" stroke-linejoin="round" fill="${INK}"><use href="#${id}t"/><use href="#${id}t" x="14" y="21"/></g>
  <g stroke="url(#${id}b)" stroke-width="15" stroke-linejoin="round" fill="url(#${id}b)">${ext}</g>
  <use href="#${id}t" stroke="#fff3dc" stroke-width="15" stroke-linejoin="round" fill="#fff3dc"/>
  <use href="#${id}t" fill="url(#${id}a)"/>
  <g clip-path="url(#${id}k)"><use href="#${id}t" fill="none" stroke="#fffdf0" stroke-width="9" x="3" y="4"/><use href="#${id}t" fill="url(#${id}a)" x="4.500" y="5.500"/></g>
  ${curl(1, 168)}${curl(-1, 832)}
  <g stroke-linejoin="round">
    <path d="M168 418 118 440l26 22-30 26 74 6zM832 418l50 22-26 22 30 26-74 6z" fill="url(#${id}b)" stroke="${INK}" stroke-width="9"/>
    <path d="M160 404C330 432 670 432 840 404v88c-170 28-510 28-680 0z" fill="${INK}" stroke="${INK}" stroke-width="20"/>
    <path d="M160 404C330 432 670 432 840 404v88c-170 28-510 28-680 0z" fill="url(#${id}c)" stroke="#ffc21c" stroke-width="7"/>
    <path d="M172 417C340 443 660 443 828 417" fill="none" stroke="#fff" stroke-width="3.500" opacity=".5"/>
  </g>
  <path id="${id}p" d="M176 479C340 505 660 505 824 479" fill="none"/>
  <g style="font-family:Bungee,'Arial Black',sans-serif" font-size="71" text-anchor="middle" letter-spacing="11"><text fill="${INK}" stroke="${INK}" stroke-width="9" stroke-linejoin="round" transform="translate(3 5)"><textPath href="#${id}p" startOffset="50.500%">PARINTINS</textPath></text><text fill="#fff3dc"><textPath href="#${id}p" startOffset="50.500%">PARINTINS</textPath></text></g>
  <g transform="translate(116 424) rotate(-10) scale(2.500)"><path d="${HEART}" fill="#e01f26" stroke="${INK}" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/><path d="${HEART}" fill="none" stroke="#fff3dc" stroke-width="2.200"/><path d="M8 11.500c.2-1.700 1.400-2.700 2.900-2.700" stroke="#fff" stroke-width="2.200" fill="none" stroke-linecap="round"/></g>
  <g transform="translate(806 420) rotate(10) scale(2.500)"><path d="${starPath(16, 17, 15, 6.900)}" fill="#1463d8" stroke="${INK}" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/><path d="${starPath(16, 17, 15, 6.900)}" fill="none" stroke="#fff3dc" stroke-width="2.200" stroke-linejoin="round"/></g>
</svg>`);
}

// ------------------------------------------------------------ the two oxen

/** Front view of the cloth ox, 400 x 430. */
export function oxHead(team: Team): string {
  const g = team === 'garantido';
  const P = g
    ? { face: '#fffaf0', shade: '#e6d6bb', tuft: '#f1e3c9', line: '#2a120c', horn: '#ffd873', horn2: '#d98a1f', tip: '#5a2c10', ear: '#f2e4ca', earIn: '#f09a8b', muz: '#f7b8a6', muz2: '#e58d7c', c: '#e01f26', c2: '#8f0d14', eye: '#23130d', iris: '#6b3513', lid: '#e6d6bb' }
    : { face: '#232a38', shade: '#141926', tuft: '#10141f', line: '#05070d', horn: '#fff0c2', horn2: '#d8b25a', tip: '#3a2a16', ear: '#1b2130', earIn: '#4d6296', muz: '#55617c', muz2: '#39435a', c: '#1f78ff', c2: '#0a2f78', eye: '#05070d', iris: '#2f8bff', lid: '#141926' };
  const mir = (s: string) => `${s}<g transform="translate(400 0) scale(-1 1)">${s}</g>`;
  const horn = `<path d="M136 122C78 116 30 82 34 12c18 40 52 62 118 72z" fill="${P.horn}" stroke="${P.line}" stroke-width="9"/><path d="M134 116C88 108 48 84 38 34c22 38 54 56 106 64z" fill="${P.horn2}"/><path d="M34 12c4 10 10 20 18 29-4 6-8 10-12 11-5-12-7-25-6-40z" fill="${P.tip}"/><path d="M84 76l-14 30M104 86l-10 28" stroke="${P.c}" stroke-width="8"/>`;
  const ear = `<path d="M104 158C66 132 28 144 8 178c30 28 76 28 108 6z" fill="${P.ear}" stroke="${P.line}" stroke-width="9"/><path d="M98 164c-28-16-52-10-70 13 24 15 54 14 76 3z" fill="${P.earIn}"/><path d="M30 186c-4 14-2 26 4 36M44 192c-3 12-1 22 4 30" stroke="${P.c}" stroke-width="7" fill="none"/>`;
  const eye = `<ellipse cx="140" cy="214" rx="23" ry="26" fill="${g ? '#fff' : '#fff8e6'}" stroke="${P.line}" stroke-width="7"/><circle cx="144" cy="217" r="16" fill="${P.iris}"/><circle cx="145" cy="218" r="10.500" fill="${P.eye}"/><circle cx="151" cy="210" r="5.500" fill="#fff"/><path d="M113 204c10-19 36-24 53-8-17-3-33 0-53 8z" fill="${P.lid}" stroke="${P.line}" stroke-width="6"/><path d="M114 202l-12-9M121 193l-9-12" stroke="${P.line}" stroke-width="6"/>`;
  const rosette = (() => {
    let s = '';
    for (let i = 0; i < 8; i++) s += `<ellipse cx="0" cy="-15" rx="8.500" ry="12" transform="rotate(${i * 45})" fill="${i % 2 ? '#fff3dc' : P.c}" stroke="${P.line}" stroke-width="3.500"/>`;
    return `<g transform="translate(126 112)"><path d="M-6 12-24 62l14-7 8 13L6 14zM8 12 14 60l10-10 12 9L18 6z" fill="${P.c}" stroke="${P.line}" stroke-width="4"/>${s}<circle r="9" fill="#ffc21c" stroke="${P.line}" stroke-width="4"/></g>`;
  })();
  const mark = g
    ? `<g transform="translate(200 160) scale(3.350) translate(-16 -16.300)"><path d="${HEART}" fill="${P.c}" stroke="#ffc21c" stroke-width="3.600" stroke-linejoin="round" paint-order="stroke"/><path d="M16 28.200c7.700-5.600 12.800-10.200 12.800-16.300 0-3-1.600-5.300-4-6.300 1.400 8.400-3 15.600-8.800 22.600z" fill="${P.c2}" opacity=".55"/><path d="M7.200 12.300c0-2.300 1.400-3.700 3.200-3.900" stroke="#fff" stroke-width="2.200" fill="none"/></g>`
    : `<g transform="translate(200 158)"><path d="${starPath(0, 2, 58, 25)}" fill="#fff" stroke="#ffc21c" stroke-width="9" paint-order="stroke"/><path d="${starPath(0, 2, 45, 19)}" fill="${P.c}"/><path d="M0 -43 10.500 -13.500 0 2zM42.800 -11.900 18 7.900 0 2zM26.400 38.400 0 21 0 2zM-26.400 38.400 -18 7.900 0 2zM-42.800 -11.900 -11 -13.500 0 2z" fill="${P.c2}" opacity=".5"/></g>`;
  let band = '';
  for (let i = 0; i < 9; i++) band += `<path d="M${132 + i * 15.200} ${283 - 6 * Math.sin((i / 8) * Math.PI) * -1}l7.600-13 7.600 13z" fill="${i % 2 ? '#fff3dc' : P.c}"/>`;
  return `<g stroke-linejoin="round" stroke-linecap="round">
  ${mir(horn)}${mir(ear)}
  <path d="M200 72c50 0 92 14 102 54 8 36-8 72-20 106-10 32-12 70-24 100-10 24-30 38-58 38s-48-14-58-38c-12-30-14-68-24-100-12-34-28-70-20-106 10-40 52-54 102-54z" fill="${P.face}" stroke="${P.line}" stroke-width="10"/>
  <path d="M262 82c22 8 36 22 40 44 8 36-8 72-20 106-10 32-12 70-24 100-10 24-30 38-58 38-6 0-12-.6-17-2 38-4 52-34 57-72 6-44 30-88 34-134 2-30-2-56-12-80z" fill="${P.shade}"/>
  ${g ? '' : `<path d="M112 116c6-20 26-32 54-37" stroke="#4d6cb8" stroke-width="6" fill="none"/><path d="M107 150c1 22 9 44 17 66" stroke="#39508a" stroke-width="5" fill="none"/>`}
  ${mir(eye)}
  <path d="M126 262c46 16 102 16 148 0l-4 32c-42 14-98 14-140 0z" fill="#ffc21c" stroke="${P.line}" stroke-width="7"/>${band}
  <path d="M200 296c40 0 62 16 62 42s-26 48-62 48-62-22-62-48 22-42 62-42z" fill="${P.muz}" stroke="${P.line}" stroke-width="8"/>
  <path d="M222 298c26 5 40 19 40 40 0 26-26 48-62 48 32-18 38-52 22-88z" fill="${P.muz2}" opacity=".7"/>
  <ellipse cx="174" cy="328" rx="10" ry="13" fill="${P.line}"/><ellipse cx="226" cy="328" rx="10" ry="13" fill="${P.line}"/><path d="M168 358c18 14 46 14 64 0" fill="none" stroke="${P.line}" stroke-width="7"/>
  <path d="M146 96c2-34 34-48 54-22 20-26 52-12 54 22-16 16-34 8-54 18-20-10-38-2-54-18z" fill="${P.tuft}" stroke="${P.line}" stroke-width="8"/><path d="M172 74c4 10 12 18 22 24M230 74c-4 10-12 18-22 24" stroke="${P.line}" stroke-width="5" fill="none"/>
  ${mark}${mir(rosette)}
  </g>`;
}

export const oxSvg = (team: Team, cls = 'ox'): Raw => raw(`<svg class="${cls}" viewBox="-6 -6 412 408" aria-hidden="true">${oxHead(team)}</svg>`);

/** Full crest for the team screen: headdress behind the ox. */
export const crest = (team: Team): Raw =>
  raw(`<svg class="crest" viewBox="-130 -190 660 600" aria-hidden="true">${plumes(200, 250, 13, 410, 42, 150, team)}<g>${oxHead(team)}</g></svg>`);

/** Sunburst used behind heroic moments. */
export function rays(n: number, a: string, b: string): Raw {
  let s = '';
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI * 2, t1 = ((i + 0.5) / n) * Math.PI * 2;
    s += `M0 0L${(Math.cos(t0) * 100).toFixed(2)} ${(Math.sin(t0) * 100).toFixed(2)}L${(Math.cos(t1) * 100).toFixed(2)} ${(Math.sin(t1) * 100).toFixed(2)}z`;
  }
  return raw(`<svg class="rays" viewBox="-70 -70 140 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-100-100h200v200h-200z" fill="${a}"/><path d="${s}" fill="${b}"/></svg>`);
}
