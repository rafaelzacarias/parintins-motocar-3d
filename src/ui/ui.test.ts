import { afterAll, describe, expect, it } from 'vitest';
import { getLang, setLang } from '../core/lang';
import { clock, dist, html, money, raw, signed } from './dom';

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
