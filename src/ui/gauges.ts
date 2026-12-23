/** Bottom-right instrument cluster: speed needle, revs, fuel, bodywork and the guaraná bottle. */
import { $, bindClass, bindNum, bindText, el, html, raw } from './dom';
import { icon } from './icons';
import { t } from './i18n';

const MAX_KMH = 140;
const A0 = 135, SWEEP = 270;

const polar = (r: number, deg: number) => [120 + r * Math.cos((deg * Math.PI) / 180), 120 + r * Math.sin((deg * Math.PI) / 180)] as const;
function arc(r: number, a0: number, a1: number): string {
  const [x0, y0] = polar(r, a0), [x1, y1] = polar(r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function face(): string {
  let ticks = '', labels = '', teeth = '';
  for (let v = 0; v <= MAX_KMH; v += 10) {
    const a = A0 + (v / MAX_KMH) * SWEEP;
    const big = v % 20 === 0;
    const [x0, y0] = polar(77, a), [x1, y1] = polar(big ? 66 : 71, a);
    ticks += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${v >= 110 ? '#ff5a4a' : '#fff3dc'}" stroke-width="${big ? 3.600 : 2}" opacity="${big ? 1 : 0.55}"/>`;
    // 0 and 140 would crowd the digital readout.
    if (big && v > 0 && v < MAX_KMH) {
      const [lx, ly] = polar(53, a);
      labels += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}">${v}</text>`;
    }
  }
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * 360, s = 360 / 88;
    const [x0, y0] = polar(94.500, a - s * 0.8), [x1, y1] = polar(94.500, a + s * 0.8), [x2, y2] = polar(100.500, a);
    teeth += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}z" fill="${Math.cos((a * Math.PI) / 180) < 0 ? '#e01f26' : '#2f7bff'}"/>`;
  }
  return `<circle cx="120" cy="120" r="104" fill="#0b1511"/><circle cx="120" cy="120" r="101" fill="#fff3dc"/>${teeth}<circle cx="120" cy="120" r="94" fill="#0f2219"/><circle cx="120" cy="120" r="94" fill="url(#dg)"/>
    <path d="${arc(85.500, A0, A0 + SWEEP)}" stroke="#ffffff20" stroke-width="9" fill="none" stroke-linecap="round"/>${ticks}<g class="dl">${labels}</g>`;
}

const BOTTLE = 'M22 8h16v14l4 9c10 7 14 15 14 27v72c0 8-5 13-13 13H17c-8 0-13-5-13-13V58c0-12 4-20 14-27l4-9z';

export class Gauges {
  readonly root: HTMLElement;
  private speed;
  private needle;
  private rpm;
  private fuel;
  private health;
  private boost;
  private boostFull;
  private boosting;
  private cruise;
  private lowFuel;
  private lowHealth;
  private red;
  private shown = 0;
  private revs = 0;

  constructor() {
    this.root = el(html`<div class="h-br">
      <div class="bottle" role="img">
        <i class="halo"></i>
        <svg viewBox="0 0 60 150" aria-hidden="true"><defs><clipPath id="bt"><path d="${raw(BOTTLE)}"/></clipPath><linearGradient id="bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe45c"/><stop offset="1" stop-color="#ff8a12"/></linearGradient></defs>
          <path d="${raw(BOTTLE)}" fill="#12301f" stroke="#0b1511" stroke-width="7"/>
          <g clip-path="url(#bt)"><g class="liq"><path d="M-30 14c10-6 20-6 30 0s20 6 30 0 20-6 30 0 20 6 30 0v150H-30z" fill="url(#bl)"/><circle cx="18" cy="40" r="3" fill="#fff" opacity=".7"/><circle cx="38" cy="62" r="4" fill="#fff" opacity=".5"/><circle cx="24" cy="92" r="2.500" fill="#fff" opacity=".6"/><circle cx="40" cy="112" r="3" fill="#fff" opacity=".5"/></g></g>
          <path d="M12 60c0-10 3-16 9-21" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>
          <path d="${raw(BOTTLE)}" fill="none" stroke="#fff3dc" stroke-width="3"/><path d="M19 3h22v10H19z" fill="#e01f26" stroke="#0b1511" stroke-width="3"/>
          <path d="M7 74h46v36H7z" fill="#fff3dc" stroke="#0b1511" stroke-width="3"/><path d="M34 77 21 94h8l-3 13 14-18h-8z" fill="#e01f26"/></svg>
      </div>
      <div class="dial">
        <svg viewBox="0 0 240 240" aria-hidden="true"><defs><radialGradient id="dg" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#1f4a34"/><stop offset="1" stop-color="#0b1812"/></radialGradient><linearGradient id="rg" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stop-color="#ffe45c"/><stop offset=".55" stop-color="#ff9d12"/><stop offset="1" stop-color="#ff3b2e"/></linearGradient></defs>
          ${raw(face())}
          <path class="rpm" d="${raw(arc(85.500, A0, A0 + SWEEP))}" pathLength="100" stroke="url(#rg)" stroke-width="9" fill="none"/>
          <path d="${raw(arc(112, 124, 212))}" class="gt"/><path d="${raw(arc(112, 124, 212))}" class="gv fuel" pathLength="100"/>
          <path d="${raw(arc(112, 56, -32))}" class="gt"/><path d="${raw(arc(112, 56, -32))}" class="gv hp" pathLength="100"/>
        </svg>
        <span class="gi f">${icon('fuel')}</span><span class="gi h">${icon('garage')}</span><span class="gi l">${icon('lock')}</span>
        <i class="needle"></i><i class="hub"></i>
        <div class="kmh"><b>0</b><small>km/h</small></div>
      </div>
    </div>`);
    const r = this.root;
    this.speed = bindText<number>($(r, '.kmh b'));
    const needleEl = $(r, '.needle');
    this.needle = bindNum(0.4, (v) => (needleEl.style.transform = `rotate(${v.toFixed(1)}deg)`));
    const dash = (sel: string) => {
      const n = $<SVGElement>(r, sel);
      return bindNum(0.5, (v) => (n.style.strokeDasharray = `${v.toFixed(1)} 200`));
    };
    this.rpm = dash('.rpm');
    this.fuel = dash('.fuel');
    this.health = dash('.hp');
    const liq = $<SVGElement>(r, '.liq');
    this.boost = bindNum(0.01, (v) => (liq.style.transform = `translateY(${(132 * (1 - v) - 10).toFixed(1)}px)`));
    this.boostFull = bindClass($(r, '.bottle'), 'full');
    this.boosting = bindClass(r, 'boosting');
    this.cruise = bindClass(r, 'cruising');
    this.lowFuel = bindClass(r, 'lowf');
    this.lowHealth = bindClass(r, 'lowh');
    this.red = bindClass(r, 'red');
    this.relabel();
  }

  relabel() {
    $(this.root, '.bottle').setAttribute('aria-label', t('boost'));
    $(this.root, '.gi.f').title = t('fuel');
    $(this.root, '.gi.h').title = t('health');
    $(this.root, '.gi.l').title = t('gasLocked');
  }

  /** `kmh` as sent in HudState.speed. */
  update(kmh: number, rpm: number, fuel: number, health: number, boost: number, boosting: boolean, cruise: boolean, dt: number) {
    const k = Math.min(1, dt * 14);
    this.shown += (Math.abs(kmh) - this.shown) * k;
    this.revs += (rpm - this.revs) * k;
    this.speed(Math.round(this.shown));
    this.needle(A0 + Math.min(1.03, this.shown / MAX_KMH) * SWEEP);
    this.rpm(Math.max(0, Math.min(1, this.revs)) * 100);
    this.fuel(Math.max(0, Math.min(1, fuel)) * 100);
    this.health(Math.max(0, Math.min(1, health)) * 100);
    this.boost(Math.max(0, Math.min(1, boost)));
    this.boostFull(boost > 0.985);
    this.boosting(boosting);
    this.cruise(cruise);
    this.lowFuel(fuel < 0.18);
    this.lowHealth(health < 0.28);
    this.red(this.revs > 0.88);
  }
}
