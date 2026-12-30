/** Driving HUD. `update` runs every frame: it compares values and touches the DOM only when they change. */
import { getLang, tr } from '../core/lang';
import { SPEAKERS } from '../game/data';
import type { Layout } from '../world/layout';
import { Balloon } from './balloon';
import { CityBase, hexOf, lum, MiniMap } from './citymap';
import type { HudState, JobHud } from './contracts';
import { $, anim, bindClass, bindNum, bindText, clock, dec, el, html, money, num, raw, reducedMotion, signed } from './dom';
import { Gauges } from './gauges';
import { KEEP_KEYS, t, type StrKey } from './i18n';
import { icon } from './icons';

const RING = 2 * Math.PI * 45;
const MOOD = ['M34 70c10-12 22-12 32 0', 'M35 68c10-6 20-6 30 0', 'M35 64h30', 'M34 60c10 9 22 9 32 0', 'M31 56c10 20 28 20 38 0z'];
const MOOD_KEYS: StrKey[] = ['mood0', 'mood1', 'mood2', 'mood3', 'mood4'];
const WARN: Record<NonNullable<HudState['warning']>, { key: StrKey; ic: string }> = {
  fuel: { key: 'warnFuel', ic: 'fuel' }, damage: { key: 'warnDamage', ic: 'garage' }, time: { key: 'warnTime', ic: 'clock' }, wrongWay: { key: 'warnWay', ic: 'wrongWay' }, cargo: { key: 'warnCargo', ic: 'box' },
};
const MAX_STOPS = 4;

export class Hud {
  readonly root: HTMLElement;
  readonly gauges = new Gauges();
  readonly balloon = new Balloon();
  readonly map: MiniMap;
  last: HudState | null = null;
  onMap = () => {};
  /** See `Stage.compact`. */
  compact = false;
  private prev = 0;
  private visible = false;
  private cashShown = NaN;
  private cashTarget = NaN;
  private objIcon = '';
  private objColor = -1;
  private stopsSig: { label: string; done: boolean }[] = [];
  private stopsKind = '';
  private goalsSig: { text: string; value: number; done: boolean }[] = [];
  private pipSig = -1;
  private pipIcon = '';
  private moodAt = -1;
  private freshIcon = '';
  private street = '';
  private streetAt = 0;
  private song: HudState['nowPlaying'];
  private creditUntil = 0;
  private bulletinTimer = 0;
  private warn: HudState['warning'] = null;
  private promptKey = '';
  private promptIcon = '';
  private mult = 0;
  private comboPts = 0;
  private lvl = -1;
  private sky = '';
  private mapSize = 0;
  private n;

  constructor(base: CityBase, layout: Layout, private notify: (text: string, icon: string) => void) {
    this.map = new MiniMap(base, layout);
    const r = (this.root = el(html`<div class="hud off">
      <div class="h-tl">
        <div class="obj plate hide">
          <div class="med"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" class="r0"/><circle cx="50" cy="50" r="45" class="r1"/></svg><span class="mi"></span><b class="tm"></b></div>
          <div class="ob"><b class="ot"></b><span class="od"></span></div>
          <div class="om"><b></b><small></small></div>
        </div>
        <div class="job plate hide">
          <div class="jh"><span class="jc"></span><span class="jp"><b></b><small></small></span></div>
          <ol class="js"></ol>
          <div class="jr cg"><span class="pips"></span><span class="bar it"><i></i></span></div>
          <div class="jr md"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><path class="ey" d="M36 34v10M64 34v10"/><path class="mo"/></svg><span class="lab"></span><span class="bar"><i></i></span></div>
          <div class="jr fr"><span class="fi"></span><span class="lab"></span><span class="bar"><i></i></span></div>
          <div class="jr rc"><span class="pl"><b></b><small></small></span><span class="gt"></span><span class="bar"><i></i></span></div>
        </div>
        <div class="on-air hide" role="status" aria-atomic="true">${icon('sound')}<span><b></b><small></small></span></div>
        <aside class="bulletin hide" role="status" aria-atomic="true"><b>${icon('radio')}<span></span></b><p></p></aside>
      </div>
      <div class="h-tc">
        <div class="warn hide" role="status"><span class="wi"></span><b></b></div>
        <div class="combo hide"><b class="cx"></b><div class="ci"><span class="cl"></span><b class="cp"></b><span class="cb"><i></i></span></div></div>
      </div>
      <div class="h-tr">
        <div class="purse plate">
          <div class="sky"><svg viewBox="0 0 100 58" aria-hidden="true"><path class="sk0" d="M8 50a42 42 0 0 1 84 0"/><path class="sk1" d="M8 50a42 42 0 0 1 84 0" pathLength="100"/><path class="sk2" d="M2 52h96"/></svg><span class="orb">${icon('sun')}</span><b class="hh"></b><span class="dd"></span></div>
          <div class="pv"><div class="mn">${icon('coin')}<b class="mv"></b></div>
          <div class="lv"><b class="lb"></b><div class="lx"><span class="lt"></span><span class="fb"><i></i></span></div></div></div>
        </div>
        <div class="floats"></div>
        <div class="goals"><b class="gh"></b><ul></ul></div>
      </div>
      <div class="h-bl"><div class="mm" role="button"></div><div class="sign hide"><b></b><small></small></div></div>
      <div class="h-bc"><button class="prompt hide" tabindex="-1" type="button"><span class="key"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/></svg><b></b><span class="ki"></span></span><span class="pt"></span></button></div>
    </div>`));
    r.append(this.gauges.root, this.balloon.root);
    $(r, '.mm').append(this.map.canvas, el<SVGElement>(html`<svg class="rim" viewBox="0 0 200 200" aria-hidden="true">${rim()}</svg>`));

    // Not a click: on a touchscreen the HUD swallows those, and a thumb on the gas would prevent them anyway.
    $(r, '.mm').addEventListener('pointerup', () => this.onMap());

    const q = (s: string) => $(r, s);
    const w = (s: string, step = 0.005) => {
      const e = q(s);
      return bindNum(step, (v) => (e.style.transform = `scaleX(${v.toFixed(3)})`));
    };
    const ring = $<SVGElement>(r, '.med .r1');
    const pr = $<SVGElement>(r, '.key circle');
    const orb = q('.orb'), sk1 = $<SVGElement>(r, '.sk1');
    this.n = {
      hide: bindClass(r, 'off'),
      obj: bindClass(q('.obj'), 'hide'), ot: bindText<string>(q('.ot')), od: bindText<string>(q('.od')), om: bindText<string>(q('.om b')), ou: bindText<string>(q('.om small')), noDist: bindClass(q('.obj'), 'nodist'), dare: bindClass(q('.obj'), 'dare'),
      tm: bindText<number>(q('.tm'), clock), noTime: bindClass(q('.med'), 'free'), hurry: bindClass(q('.med'), 'hurry'),
      ring: bindNum(0.004, (v) => (ring.style.strokeDashoffset = (RING * (1 - v)).toFixed(1))),
      job: bindClass(q('.job'), 'hide'), jc: bindText<string>(q('.jc')), jp: bindText<number>(q('.jp b'), money),
      cg: bindClass(q('.cg'), 'hide'), it: w('.it i'), itLow: bindClass(q('.it'), 'low'),
      md: bindClass(q('.md'), 'hide'), mb: w('.md .bar i'),
      fr: bindClass(q('.fr'), 'hide'), fb: w('.fr .bar i'), fl: bindText<string>(q('.fr .lab')), fLow: bindClass(q('.fr'), 'low'),
      rc: bindClass(q('.rc'), 'hide'), pl: bindText<string>(q('.pl b')), po: bindText<string>(q('.pl small')), gt: bindText<string>(q('.gt')), gb: w('.rc .bar i'),
      mv: bindText<number>(q('.mv'), money), lb: bindText<number>(q('.lb')), lt: bindText<string>(q('.lt')), fame: w('.fb i'),
      hh: bindText<string>(q('.hh')), dd: bindText<number>(q('.dd'), (v) => t('day', { n: v })),
      sun: bindNum(0.004, (v) => {
        const a = Math.PI * (1 - v);
        orb.style.transform = `translate(-50%,-50%) translate(${(Math.cos(a) * 2.62).toFixed(2)}rem,${(-Math.sin(a) * 2.62).toFixed(2)}rem)`;
        sk1.style.strokeDasharray = `${(v * 100).toFixed(1)} 200`;
      }),
      combo: bindClass(q('.combo'), 'hide'), cl: bindText<string>(q('.cl')), cp: bindText<number>(q('.cp'), num), cb: w('.cb i', 0.01), cx: bindText<string>(q('.cx')),
      prompt: bindClass(q('.prompt'), 'hide'), tip: bindClass(q('.h-bc'), 'tip'), pt: bindText<string>(q('.pt')), pk: bindText<string>(q('.key b')),
      pr: bindNum(0.01, (v) => (pr.style.strokeDashoffset = (RING * (1 - v)).toFixed(1))), prOn: bindClass(q('.key'), 'load'), prWord: bindClass(q('.key'), 'word'), prBare: bindClass(q('.key'), 'bare'),
      sign: bindClass(q('.sign'), 'hide'),
      credit: bindClass(q('.on-air'), 'hide'),
    };
    this.relabel();
  }

  /** Language or viewport changed: rewrite fixed labels and forget cached text. */
  relabel() {
    const r = this.root;
    $(r, '.jp small').textContent = t('payNow');
    $(r, '.gh').textContent = t('goals');
    $(r, '.mm').setAttribute('aria-label', t('openMap'));
    $(r, '.sign small').textContent = t('street');
    $(r, '.bulletin span').textContent = tr(SPEAKERS.radio.name);
    for (const b of [this.n.dd, this.n.mv, this.n.jp, this.n.cp]) b.reset();
    this.stopsSig = [];
    this.stopsKind = '';
    this.goalsSig = [];
    this.moodAt = -1;
    this.freshIcon = '';
    this.warn = null;
    $(r, '.warn').classList.add('hide');
    this.gauges.relabel();
    this.measure();
  }

  measure() {
    this.mapSize = $(this.root, '.mm').clientWidth;
    this.map.resize(this.mapSize);
    this.balloon.reset();
  }

  update(h: HudState) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.prev) / 1000 || 0.016);
    this.prev = now;
    const first = !this.visible && h.visible;
    this.last = h;
    this.visible = h.visible;
    const n = this.n;
    n.hide(!h.visible);
    if (!h.visible) return;
    if (!this.mapSize) this.measure();

    this.cash(h.money, first, dt);
    this.objective(h);
    this.job(h.job);
    this.level(h, first);
    n.hh(h.clock);
    n.dd(h.day);
    n.sun(Math.max(0, Math.min(1, h.dayProgress)));
    const hr = parseInt(h.clock, 10);
    const sky = hr >= 18 || hr < 5 ? 'moon' : 'sun';
    if (sky !== this.sky) {
      this.sky = sky;
      const o = $(this.root, '.orb');
      o.innerHTML = icon(sky).s;
      o.classList.toggle('night', sky === 'moon');
    }
    this.gauges.update(h.speed, h.rpm, h.fuel, h.health, h.boost, h.boosting, h.cruise, dt);
    this.streetFlash(h.street, now);
    this.songFlash(h.nowPlaying, now);
    this.warning(h.warning);
    this.combo(h.combo);
    this.prompt(h.prompt);
    this.goals(h.goals);
    this.balloon.update(h.speech, this.compact);
    this.map.rest = this.compact ? 30 : 0;
    this.map.draw(h.map, h.speed, now, dt);
  }

  private cash(v: number, first: boolean, dt: number) {
    if (first || Number.isNaN(this.cashShown)) this.cashShown = this.cashTarget = v;
    if (v !== this.cashTarget) {
      const d = v - this.cashTarget;
      this.cashTarget = v;
      const f = el(html`<b class="${d > 0 ? 'up' : 'down'}">${signed(d)}</b>`);
      const box = $(this.root, '.floats');
      while (box.childElementCount > 2) box.firstElementChild!.remove();
      box.append(f);
      setTimeout(() => f.remove(), 1700);
      anim($(this.root, '.mn'), [{ transform: 'scale(1.140)' }, { transform: 'scale(1)' }], 380, 'cubic-bezier(.2,1.6,.4,1)');
    }
    const gap = this.cashTarget - this.cashShown;
    this.cashShown = Math.abs(gap) < 1 || reducedMotion() ? this.cashTarget : this.cashShown + gap * Math.min(1, dt * 7);
    this.n.mv(Math.round(this.cashShown));
  }

  private objective(h: HudState) {
    const o = h.objective, n = this.n;
    n.obj(!o);
    if (!o) return;
    if (o.icon !== this.objIcon || o.color !== this.objColor) {
      const swap = this.objIcon !== '';
      this.objIcon = o.icon;
      this.objColor = o.color;
      const m = $(this.root, '.med');
      const c = hexOf(o.color);
      m.style.setProperty('--jc', c);
      $(this.root, '.obj').style.setProperty('--jc', c);
      m.classList.toggle('lite', lum(c) > 0.6);
      $(this.root, '.mi').innerHTML = icon(o.icon).s;
      if (swap) anim(m, [{ transform: 'scale(.6) rotate(-20deg)' }, { transform: 'none' }], 420, 'cubic-bezier(.2,1.7,.4,1)');
    }
    n.ot(o.title);
    n.od(o.detail);
    n.noDist(o.distance === null);
    n.dare(!!o.dare);
    if (o.distance !== null) {
      const d = o.distance;
      if (d >= 1000) {
        n.om(dec(Math.round(d / 100) / 10));
        n.ou('km');
      } else {
        n.om(String(d > 100 ? Math.round(d / 10) * 10 : Math.round(d)));
        n.ou('m');
      }
    }
    const j = h.job;
    const timed = !!j && j.timeTotal > 0 && Number.isFinite(j.timeTotal);
    n.noTime(!timed);
    if (timed) {
      n.tm(Math.max(0, Math.ceil(j.timeLeft)));
      n.ring(Math.max(0, Math.min(1, j.timeLeft / j.timeTotal)));
      n.hurry(j.timeLeft < 15);
    }
  }

  private job(j: JobHud | null) {
    const n = this.n;
    n.job(!j);
    if (!j) return;
    n.jc(j.client || j.title);
    n.jp(Math.round(j.pay));
    this.stops(j);
    n.cg(!j.cargo);
    if (j.cargo) {
      const c = j.cargo;
      const sig = c.total * 10000 + c.aboard * 100 + c.delivered;
      if (sig !== this.pipSig || j.icon !== this.pipIcon) this.pips(c, sig, j.icon);
      n.it(c.integrity);
      n.itLow(c.integrity < 0.45);
    }
    n.md(j.mood === null);
    if (j.mood !== null) {
      const m = Math.max(0, Math.min(4, Math.floor(j.mood * 5)));
      if (m !== this.moodAt) {
        const f = $(this.root, '.md');
        const up = m > this.moodAt;
        const was = this.moodAt;
        this.moodAt = m;
        f.dataset.m = String(m);
        $(f, '.mo').setAttribute('d', MOOD[m]);
        $(f, '.lab').textContent = t(MOOD_KEYS[m]);
        if (was >= 0) anim($(f, 'svg'), up ? [{ transform: 'scale(1.5) rotate(8deg)' }, { transform: 'none' }] : [{ transform: 'translateX(-.4rem)' }, { transform: 'translateX(.4rem)' }, { transform: 'none' }], 380);
      }
      n.mb(j.mood);
    }
    n.fr(j.fresh === null);
    if (j.fresh !== null) {
      if (j.icon !== this.freshIcon) {
        this.freshIcon = j.icon;
        $(this.root, '.fi').innerHTML = icon(j.icon).s;
        this.n.fl(t(KEEP_KEYS[j.keep]));
      }
      n.fb(j.fresh);
      n.fLow(j.fresh < 0.35);
    }
    n.rc(!j.race);
    if (j.race) {
      n.pl(ordinal(j.race.place));
      n.po(`/${j.race.of}`);
      n.gt(`${t('gate')} ${Math.min(j.race.gate, j.race.gates)}/${j.race.gates}`);
      n.gb(j.race.gates ? j.race.gate / j.race.gates : 0);
    }
  }

  private pips(c: NonNullable<JobHud['cargo']>, sig: number, ic: JobHud['icon']) {
    const box = $(this.root, '.pips');
    const drop = sig < this.pipSig && ic === this.pipIcon;
    this.pipSig = sig;
    this.pipIcon = ic;
    box.classList.toggle('many', c.total > 8);
    box.innerHTML = Array.from({ length: c.total }, (_, i) => `<span class="${i < c.delivered ? 'done' : i < c.delivered + c.aboard ? 'on' : 'none'}">${(i < c.delivered ? icon('check') : icon(ic)).s}</span>`).join('');
    if (drop) anim(box, [{ transform: 'translateX(-.4rem)' }, { transform: 'translateX(.4rem)' }, { transform: 'translateX(-.2rem)' }, { transform: 'none' }], 320);
  }

  private stops(j: JobHud) {
    const a = this.stopsSig, b = j.stops;
    let same = a.length === b.length && j.kind === this.stopsKind;
    for (let i = 0; same && i < b.length; i++) same = a[i].done === b[i].done && a[i].label === b[i].label;
    if (same) return;
    this.stopsKind = j.kind;
    const was = a.filter((s) => s.done).length;
    this.stopsSig = b.map((s) => ({ label: s.label, done: s.done }));
    const cur = b.findIndex((s) => !s.done);
    const from = Math.max(0, Math.min(b.length - MAX_STOPS, (cur < 0 ? b.length : cur) - 1));
    const view = b.slice(from, from + MAX_STOPS);
    const rest = b.length - from - view.length;
    const ol = $(this.root, '.js');
    ol.innerHTML = view.map((s, i) => html`<li class="${s.done ? 'done' : from + i === cur ? 'cur' : ''}"><span>${s.done ? icon('check') : from + i === cur ? icon('chev') : ''}</span><em>${s.label}</em></li>`.s).join('') + (rest > 0 ? html`<li class="rest"><span></span><em>+ ${t('more', { n: rest })}</em></li>`.s : '');
    if (b.filter((s) => s.done).length > was && a.length) ol.querySelectorAll('.done').forEach((e) => anim(e, [{ transform: 'translateX(.6rem)', color: '#7dffb0' }, { transform: 'none' }], 450));
  }

  private level(h: HudState, first: boolean) {
    const n = this.n;
    const max = !Number.isFinite(h.fameTo);
    n.lb(h.level);
    n.lt(h.title);
    n.fame(max ? 1 : Math.max(0.02, Math.min(1, (h.fame - h.fameFrom) / Math.max(1, h.fameTo - h.fameFrom))));
    if (h.level !== this.lvl) {
      if (this.lvl >= 0 && !first) anim($(this.root, '.lb'), [{ transform: 'scale(2) rotate(-14deg)' }, { transform: 'none' }], 600, 'cubic-bezier(.2,1.7,.4,1)');
      this.lvl = h.level;
    }
  }

  private streetFlash(s: string, now: number) {
    if (s && s !== this.street) {
      this.street = s;
      this.streetAt = now;
      const e = $(this.root, '.sign');
      $(e, 'b').textContent = s;
      this.n.sign(false);
      anim(e, [{ transform: 'translateX(-1.2rem) rotate(-3deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420, 'cubic-bezier(.2,1.5,.4,1)');
    } else if (now - this.streetAt > 4200) this.n.sign(true);
  }

  private songFlash(song: HudState['nowPlaying'], now: number) {
    if (song?.title !== this.song?.title || song?.composer !== this.song?.composer) {
      this.song = song;
      if (song) {
        const tag = $(this.root, '.on-air');
        $(tag, 'b').textContent = song.title;
        $(tag, 'small').textContent = song.composer;
        this.creditUntil = now + 6000;
        anim(tag, [{ transform: 'translateX(-1rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
      }
    }
    this.n.credit(!song || now >= this.creditUntil);
  }

  bulletin(text: string) {
    this.hideBulletin();
    const n = $(this.root, '.bulletin');
    $(n, 'p').textContent = text;
    n.classList.remove('hide');
    this.bulletinTimer = window.setTimeout(() => this.hideBulletin(), 2500 + text.length * 48);
  }

  hideBulletin() {
    if (!this.bulletinTimer) return;
    clearTimeout(this.bulletinTimer);
    this.bulletinTimer = 0;
    $(this.root, '.bulletin').classList.add('hide');
  }

  private warning(w: HudState['warning']) {
    if (w === this.warn) return;
    this.warn = w;
    // Compact has no banner: the timer and the objective already shout, the small lamps on the dial need a word once.
    if (this.compact && (w === 'fuel' || w === 'damage')) this.notify(t(WARN[w].key), WARN[w].ic);
    const e = $(this.root, '.warn');
    e.classList.toggle('hide', !w);
    if (!w) return;
    $(e, 'b').textContent = t(WARN[w].key);
    $(e, '.wi').innerHTML = icon(WARN[w].ic).s;
    anim(e, [{ transform: 'translateY(-1.500rem) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, 'cubic-bezier(.2,1.6,.4,1)');
  }

  private combo(c: HudState['combo']) {
    const n = this.n;
    n.combo(!c);
    if (!c) {
      this.mult = this.comboPts = 0;
      return;
    }
    n.cl(c.label);
    n.cp(Math.round(c.points));
    n.cb(Math.max(0, Math.min(1, c.timeLeft / this.comboSpan(c))));
    if (c.mult !== this.mult) {
      const up = c.mult > this.mult && this.mult > 0;
      this.mult = c.mult;
      n.cx(`×${dec(c.mult, Number.isInteger(c.mult) ? 0 : 1)}`);
      $(this.root, '.combo').dataset.x = String(Math.min(5, Math.floor(c.mult)));
      if (up) anim($(this.root, '.cx'), [{ transform: 'scale(1.700) rotate(-10deg)' }, { transform: 'none' }], 420, 'cubic-bezier(.2,1.7,.4,1)');
    } else if (c.points > this.comboPts + 40) anim($(this.root, '.cp'), [{ transform: 'scale(1.250)' }, { transform: 'none' }], 220);
    this.comboPts = c.points;
  }

  /** The combo window is not part of the contract, so the bar scales to the longest time seen in this combo. */
  private span = 0;
  private comboSpan(c: NonNullable<HudState['combo']>) {
    if (this.mult === 0) this.span = 0;
    return (this.span = Math.max(this.span, c.timeLeft, 0.5));
  }

  private prompt(p: HudState['prompt']) {
    const n = this.n;
    n.prompt(!p);
    if (!p) {
      this.promptKey = '';
      return;
    }
    if (p.text !== this.promptKey) {
      this.promptKey = p.text;
      anim($(this.root, '.prompt'), [{ transform: 'translateY(.8rem) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260, 'cubic-bezier(.2,1.5,.4,1)');
    }
    n.tip(!p.act);
    n.pt(p.text);
    n.pk(p.key);
    // One or two characters sit in a round cap, words in a wide one; no key means "hold still, working on it".
    n.prWord(p.key.length > 2);
    n.prBare(p.key === '');
    if (p.key === '' && this.promptIcon !== this.objIcon) {
      this.promptIcon = this.objIcon;
      $(this.root, '.ki').innerHTML = icon(this.objIcon || 'box').s;
    }
    n.prOn(p.progress !== undefined && p.progress > 0);
    n.pr(p.progress ?? 0);
  }

  private goals(g: HudState['goals']) {
    const a = this.goalsSig;
    let same = a.length === g.length;
    for (let i = 0; same && i < g.length; i++) same = a[i].done === g[i].done && a[i].value === g[i].value && a[i].text === g[i].text;
    if (same) return;
    const box = $(this.root, '.goals');
    box.classList.toggle('hide', !g.length);
    $(box, 'ul').innerHTML = g.map((x) => html`<li class="${x.done ? 'done' : ''}"><span class="gs">${icon(x.done ? 'check' : 'star')}</span><em>${x.text}</em><b>${num(Math.min(x.value, x.target))}/${num(x.target)}</b><i style="--p:${Math.min(1, x.target ? x.value / x.target : 0).toFixed(3)}"></i></li>`.s).join('');
    g.forEach((x, i) => {
      if (a[i] && !a[i].done && x.done) anim(box.querySelectorAll('li')[i], [{ transform: 'scale(1.150)' }, { transform: 'none' }], 600, 'cubic-bezier(.2,1.7,.4,1)');
    });
    this.goalsSig = g.map((x) => ({ text: x.text, value: x.value, done: x.done }));
  }
}

const ordinal = (n: number) => (getLang() === 'pt' ? `${n}º` : `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`);

/** Woven ring around the minimap: red teeth on the west half, blue on the east half. */
function rim() {
  let s = '<circle cx="100" cy="100" r="96" fill="none" stroke="#0b1511" stroke-width="8"/><circle cx="100" cy="100" r="94.500" fill="none" stroke="#fff3dc" stroke-width="7"/>';
  const N = 40;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * Math.PI, w = Math.PI / N;
    const p = (r: number, b: number) => `${(100 + r * Math.cos(b)).toFixed(1)} ${(100 + r * Math.sin(b)).toFixed(1)}`;
    s += `<path d="M${p(91.500, a - w * 0.85)}L${p(98, a)}L${p(91.500, a + w * 0.85)}z" fill="${Math.cos(a) < 0 ? '#e01f26' : '#1463d8'}"/>`;
  }
  return raw(s);
}
