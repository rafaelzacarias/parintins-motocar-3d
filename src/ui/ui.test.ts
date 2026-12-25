import { afterAll, describe, expect, it } from 'vitest';
import { getLang, setLang } from '../core/lang';
import { EAR, EYE, HEAD, MOUTH } from '../gfx/face';
import { clock, dist, html, money, raw, signed } from './dom';
import { face } from './portraits';

const before = getLang();
afterAll(() => setLang(before));

describe('html template', () => {
  it('escapes game text in content and in attributes', () => {
    const evil = `"><img src=x onerror='a()'>&`;
    expect(html`<b title="${evil}">${evil}</b>`.s).toBe(
      '<b title="&quot;&gt;&lt;img src=x onerror=&#39;a()&#39;&gt;&amp;">&quot;&gt;&lt;img src=x onerror=&#39;a()&#39;&gt;&amp;</b>',
    );
  });
  it('keeps nested templates and lists, drops empty values', () => {
    expect(html`<ul>${['<a>', 'b'].map((x) => html`<li>${x}</li>`)}${null}${false}${raw('<hr>')}${0}</ul>`.s).toBe('<ul><li>&lt;a&gt;</li><li>b</li><hr>0</ul>');
  });
});

describe('formatters', () => {
  it('follow the language', () => {
    setLang('pt');
    expect([money(12500), signed(-15), dist(1240), dist(347), dist(86)]).toEqual(['R$ 12.500', '−R$ 15', '1,2 km', '350 m', '86 m']);
    setLang('en');
    expect([money(12500), dist(1240)]).toEqual(['R$ 12,500', '1.2 km']);
  });
  it('never show a negative or fractional clock', () => {
    expect([clock(84.2), clock(9), clock(-3)]).toEqual(['1:25', '0:09', '0:00']);
  });
});

describe('portraits', () => {
  it('have the measures the faces of the models are made with', () => {
    const svg = face({ skin: '#fff', dark: '#fff', shirt: '#fff', brow: '', over: '' });
    const round = (tag: string, keys: string[]) => [...svg.matchAll(new RegExp(`<${tag} ${keys.map((k) => `${k}="([\\d.]+)"`).join(' ')}`, 'g'))].map((m) => m.slice(1).map(Number));
    const { x, y, w, up, down } = HEAD, [lx, ly, lr] = EYE.light;
    expect(round('ellipse', ['cx', 'cy', 'rx', 'ry'])).toEqual([
      [EAR.x, EAR.y, EAR.rx, EAR.ry], [2 * x - EAR.x, EAR.y, EAR.rx, EAR.ry], [x - EYE.x, EYE.y, EYE.rx, EYE.ry], [x + EYE.x, EYE.y, EYE.rx, EYE.ry],
    ]);
    expect(round('circle', ['cx', 'cy', 'r'])).toEqual([[x - EYE.x + lx, EYE.y + ly, lr], [x + EYE.x + lx, EYE.y + ly, lr]]);
    // From the widest point over the crown, and around the chin.
    expect(svg).toMatch(new RegExp(`M${x - w} ${y}c\\S+ \\d+-${up} ${w}-${up}s${w} \\d+ ${w} ${up}c\\d+ \\d+-\\d+ ${down}-${w} ${down}`));
    // A curve hangs three quarters as deep as its handles.
    expect(svg).toContain(`M${x - MOUTH.x} ${MOUTH.y}c12 ${MOUTH.lip / 0.75} 28 ${MOUTH.lip / 0.75} ${2 * MOUTH.x} 0`);
  });
});
