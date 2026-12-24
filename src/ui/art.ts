/** Illustrations: painted logo, ox heads, feathers and the little side-view motocar. All inline SVG. */
import type { Team } from '../core/contracts';
import { boiFaceSvg } from '../gfx/boiface';
import type { DriverLook } from '../vehicle/look';
import { raw, type Raw } from './dom';
import { type Figure, figure } from './driver';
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
export function plumes(cx: number, cy: number, n: number, len: number, w: number, spread: number): string {
  const red = [['#e01f26', '#a80f16', '#ffc21c'], ['#fff3dc', '#e5cfa5', '#e01f26'], ['#ff7a1f', '#d14f0c', '#fff3dc']];
  const blue = [['#1463d8', '#0b3f9c', '#ffc21c'], ['#fff3dc', '#e5cfa5', '#1463d8'], ['#19a5d8', '#0d78ab', '#fff3dc']];
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
  let back = '', front = '';
  for (const i of order) {
    const k = n > 1 ? i / (n - 1) - 0.5 : 0;
    const mid = Math.abs(k) < 0.001;
    const set = k < 0 ? red : blue;
    const c = mid ? ['#ffc21c', '#e08a00', '#fff3dc'] : set[Math.round(Math.abs(k) * (n - 1)) % 3];
    const odd = i % 2;
    const s = plume(cx, cy, k * spread, len * (odd ? 0.86 : 1), w * (odd ? 0.92 : 1), c[0], c[1], c[2]);
    if (odd) back += s;
    else front += s;
  }
  return back + front;
}

// ------------------------------------------------------------ motocar

/** Whoever rides on the logo and on the loading screen, before anybody has been chosen. */
const SOMEBODY: Figure = {
  leg: `<path d="M150 92 190 104 182 138" fill="none" stroke="${INK}" stroke-width="22"/><path d="M150 92 190 104 182 138" fill="none" stroke="#3a5f94" stroke-width="15"/>
    <path d="M176 144h24" stroke="${INK}" stroke-width="11"/><path d="M177 143h20" stroke="#b97a4c" stroke-width="6"/>`,
  torso: `<path d="M133 97c-4-24 4-47 23-53 14-3 22 7 20 21-2 14-6 26-12 34z" fill="#fff3dc" stroke="${INK}" stroke-width="4"/><path d="M160 46c10 0 16 8 15 19-2 14-6 26-12 34h-9c8-18 10-36 6-53z" fill="#000" opacity=".13"/>`,
  arm: `<path d="M163 62 188 77 209 57" fill="none" stroke="${INK}" stroke-width="17"/><path d="M163 62 188 77 209 57" fill="none" stroke="#b97a4c" stroke-width="10"/><path d="M161 60 174 68.500" stroke="${INK}" stroke-width="21"/><path d="M160 59.500 173 68" stroke="#fff3dc" stroke-width="14"/>`,
  head: `<path d="M157 32c-2 14 5 24 17 24 11 0 17-9 16-24z" fill="#b97a4c" stroke="${INK}" stroke-width="4"/><path d="M156 31c-1-15 8-22 18-22s17 7 18 17l14 3c1 5-10 6-18 5z" fill="#e01f26" stroke="${INK}" stroke-width="4"/>
    <circle cx="183" cy="39" r="2.300" fill="${INK}"/><path d="M179 47c4 2 7 1 9-2" fill="none" stroke="${INK}" stroke-width="2.800"/>`,
};
let driver = SOMEBODY;
/** From now on the player's character is in the saddle, in every drawing but the logo. */
export const setDriver = (l: DriverLook, team: Team) => void (driver = figure(l, team));

/** Side view facing right, 300 x 190, wheels touching y = 178. Wheels carry the class `whl` so they can spin. */
export function motocar(who: Figure = SOMEBODY, load: 'gas' | 'none' = 'gas'): string {
  const body = '#ffc21c', bodyDark = '#e08a00';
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
    ${who.leg}${who.torso}
    <path d="M228 78 219 57 208 55" fill="none" stroke="${INK}" stroke-width="9"/><path d="M228 78 219 57 208 55" fill="none" stroke="#c9ced0" stroke-width="4"/>
    <path d="M219 57 226 42" stroke="${INK}" stroke-width="4"/><ellipse cx="228" cy="38" rx="7" ry="9" fill="#bfe6f5" stroke="${INK}" stroke-width="3.500"/>
    ${who.arm}
    <circle cx="238" cy="84" r="11" fill="#fff3a8" stroke="${INK}" stroke-width="4"/>
    ${who.head}
  </g>`;
}

export const motocarSvg = (cls: string, load?: 'gas' | 'none'): Raw =>
  raw(`<svg class="${cls}" viewBox="-38 0 322 182" aria-hidden="true">${motocar(driver, load)}</svg>`);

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

export const oxSvg = (team: Team, cls = 'ox'): Raw => raw(`<svg class="${cls}" viewBox="-6 20 412 388" aria-hidden="true">${boiFaceSvg(team)}</svg>`);

/** Sunburst used behind heroic moments. */
export function rays(n: number, a: string, b: string): Raw {
  let s = '';
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI * 2, t1 = ((i + 0.5) / n) * Math.PI * 2;
    s += `M0 0L${(Math.cos(t0) * 100).toFixed(2)} ${(Math.sin(t0) * 100).toFixed(2)}L${(Math.cos(t1) * 100).toFixed(2)} ${(Math.sin(t1) * 100).toFixed(2)}z`;
  }
  return raw(`<svg class="rays" viewBox="-70 -70 140 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-100-100h200v200h-200z" fill="${a}"/><path d="${s}" fill="${b}"/></svg>`);
}
