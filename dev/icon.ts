/**
 * The icon of the installed game, put together from the art of the logo. The files in public/icons are pictures of this page:
 *   for s in 180 192 512; do node tools/shot.mjs --url /dev/icon.html --size ${s}x$s --out public/icons/$s.png; done
 *   ?mask=1 shows how Android may cut it: whatever matters has to stay inside the circle.
 */
import { INK, motocar } from '../src/ui/art';
import { HEART, starPath } from '../src/ui/icons';

const PAPER = '#fff3dc';
/** Every other ray of a sunburst rising behind the motocar. */
let rays = '';
for (let i = 0; i < 16; i++) {
  const at = (k: number) => `${(256 + Math.cos((k / 8) * Math.PI) * 520).toFixed(1)} ${(300 + Math.sin((k / 8) * Math.PI) * 520).toFixed(1)}`;
  rays += `M256 300L${at(i - 0.25)}L${at(i + 0.25)}z`;
}
const side = (x: number, dark: string, light: string) => `<svg x="${x}" width="256" height="512" viewBox="${x} 0 256 512"><path fill="${dark}" d="M0 0h512v512H0z"/><path fill="${light}" d="${rays}"/></svg>`;
const badge = (x: number, tilt: number, d: string) => `<path transform="translate(${x} 116) rotate(${tilt}) scale(2.4) translate(-16 -16.5)" d="${d}" fill="${PAPER}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" paint-order="stroke"/>`;

document.body.style.cssText = 'margin:0;background:#0d1a14';
document.body.innerHTML = `<style>
  body > svg { display: block; width: 100vmin; height: 100vmin; }
  .rim * { fill: ${PAPER}; stroke: ${PAPER}; stroke-width: 15px; opacity: 1; }
</style>
<svg viewBox="0 0 512 512">${side(0, '#c4121a', '#e32a2d')}${side(256, '#0f4fc4', '#1f69e2')}
  ${badge(172, -12, HEART)}${badge(340, 12, starPath(16, 17, 15, 6.9))}
  <path d="M0 379h512v133H0z" fill="#27312d"/><path d="M0 379h512" stroke="${INK}" stroke-width="12"/><path d="M-10 437h74m42 0h74m42 0h74m42 0h74m42 0h74" stroke="#ffc21c" stroke-width="15"/>
  <g transform="translate(113 172) scale(1.16)"><g class="rim">${motocar()}</g>${motocar()}</g>
  ${new URLSearchParams(location.search).has('mask') ? '<path d="M0 0h512v512H0zM256 51a205 205 0 1 0 .1 0z" fill="#0d1a14" opacity=".8" fill-rule="evenodd"/>' : ''}
</svg>`;
Object.assign(window, { __ready: true });
