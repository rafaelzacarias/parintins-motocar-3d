/** Assembles the whole interface behind the `GameUi` contract. */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import './styles.css';
import './hud.css';
import './menus.css';
import './phone.css';
import './shop.css';
import './overlays.css';
import './touch.css';
import './compact.css';
import { getLang, setLang } from '../core/lang';
import type { Settings } from '../game/types';
import type { Layout } from '../world/layout';
import { setDriver } from './art';
import { CityBase } from './citymap';
import type { GameUi, HudState, UiCallbacks } from './contracts';
import { chapterCard, Dialogue } from './dialogue';
import { $, el, html } from './dom';
import { Hud } from './hud';
import { OfflineScreen } from './offline';
import { Overlays } from './overlays';
import { ControlsScreen, Pause, SettingsScreen } from './pause';
import { Phone } from './phone';
import { PhotoMode } from './photo';
import { Shop } from './shop';
import { Stage } from './stage';
import { Ending, Summary } from './summary';
import { Loading, Title } from './title';
import { Touch } from './touch';
import { editLayout, placeButtons } from './touchLayout';

export function createUi(root: HTMLElement, layout: Layout, cb: UiCallbacks, settings: Settings): GameUi {
  setLang(settings.lang);
  const coarse = matchMedia('(pointer: coarse)');
  const small = matchMedia('(max-width: 760px), (max-height: 520px)');
  // Until a pointer moves, show which button Enter or (A) would press.
  const host = el(html`<div class="mpui ${coarse.matches ? '' : 'kb'}"></div>`);
  root.append(host);
  // A full-screen wrapper would otherwise swallow the mouse drags meant for the 3D view.
  if (root !== document.body) root.style.pointerEvents = 'none';
  let sawTouch = coarse.matches;
  let cinema = false;
  let hudOn = false;

  const base = new CityBase(layout, coarse.matches ? 1.3 : 1.7);
  const hud = new Hud(base, layout, (text, ic) => overlays.toast(text, ic));
  const touch = new Touch(cb);
  host.append(hud.root, touch.root);
  touch.bindHud(hud.root);

  const applySettings = (s: Settings, fromUser: boolean) => {
    stage.settings = s;
    syncTouch();
    if (s.lang !== getLang() || host.lang !== s.lang) {
      setLang(s.lang);
      host.lang = s.lang;
      document.documentElement.lang = s.lang === 'pt' ? 'pt-BR' : 'en';
      hud.relabel();
      touch.relabel();
      // Bottom to top, so the focused surface is mounted last.
      for (const x of [loading, title, pause, phone, shop, dialogue, summary, ending, controls, settingsScreen, offline]) x.relang();
    }
    if (fromUser) cb.onSettings(s);
  };
  const stage = new Stage(host, cb, settings, applySettings);
  const overlays = new Overlays(stage);
  const arrange = () => editLayout(stage, touch);
  const settingsScreen = new SettingsScreen(stage, arrange);
  const controls = new ControlsScreen(stage, arrange);
  const loading = new Loading(stage);
  const offline = new OfflineScreen(stage);
  const title = new Title(stage, () => settingsScreen.open(), () => controls.open(), offline);
  const pause = new Pause(stage, () => settingsScreen.open(), () => controls.open(), () => hud.last?.fuel ?? 1, touch.tools);
  const photo = new PhotoMode(stage);
  const phone = new Phone(stage, base, layout, () => hud.last);
  const shop = new Shop(stage);
  const dialogue = new Dialogue(stage);
  const summary = new Summary(stage);
  const ending = new Ending(stage);

  const driving = () => !stage.blocking && !cinema && hudOn;
  const syncTouch = () => {
    const m = stage.settings.touch;
    const want = stage.has('layout') || m === 'on' || (m === 'auto' && sawTouch);
    host.classList.toggle('touching', want);
    stage.compact = hud.compact = host.classList.toggle('compact', want || small.matches);
    const live = driving();
    if (!live) hud.hideBulletin();
    touch.showTools(live);
    touch.setActive(want && live);
    touch.root.classList.toggle('on', want && live);
  };
  const layoutObserver = new ResizeObserver(() => placeButtons(touch.root, stage.settings.touchLayouts));
  layoutObserver.observe($(touch.root, '.touch-area'));
  layoutObserver.observe($(touch.root, '.tb.boost'));
  const syncHud = () => {
    // The phone leaves the left half of the HUD on screen; everything else owns the view.
    const open = host.dataset.open ?? '';
    cb.onTitleScreen(open === 'title');
    host.dataset.hud = cinema || (open !== '' && open !== 'phone') ? 'off' : 'on';
    syncTouch();
  };
  stage.onChange = syncHud;
  hud.onMap = () => {
    if (!driving()) return;
    cb.onPhone(true);
    phone.toMap();
  };

  small.addEventListener('change', () => syncTouch());
  addEventListener('touchstart', () => {
    if (sawTouch) return;
    sawTouch = true;
    syncTouch();
  }, { passive: true });
  let sizing = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(sizing);
    sizing = requestAnimationFrame(() => hud.measure());
  });

  host.lang = settings.lang;
  document.documentElement.lang = settings.lang === 'pt' ? 'pt-BR' : 'en';
  syncHud();

  return {
    touch: touch.pad,
    get blocking() {
      return stage.blocking;
    },
    get covered() {
      return stage.has('album');
    },
    loading: (p, label) => loading.set(p, label),
    setHud(h: HudState) {
      host.classList.toggle('pedaling', !!h.pedaling);
      if (h.visible !== hudOn) {
        hudOn = h.visible;
        if (hudOn) loading.hide();
        syncTouch();
      }
      if (touch.pad.active) touch.tick(h.phoneHint);
      hud.update(h);
    },
    showTitle(o) {
      pause.hide();
      phone.hideRequest();
      phone.hide();
      shop.hide();
      overlays.clear();
      title.show(o);
      loading.hide();
    },
    setOffline(o) {
      offline.set(o);
      settingsScreen.setOffline(o);
    },
    setDriver,
    showPause: (s) => pause.show(s),
    hidePause: () => pause.hide(),
    setRadio(on) {
      touch.setRadio(on);
      if (!on) hud.hideBulletin();
    },
    photoMode(on) {
      // One always opens before the other closes: in between, the thumbs would get their pedals back.
      if (on) photo.show();
      pause.aside(on);
      if (!on) photo.hide();
    },
    showPhone: (o) => phone.show(o),
    hidePhone: () => phone.hide(),
    request: (o) => phone.request(o),
    hideRequest: () => phone.hideRequest(),
    showShop: (s) => shop.show(s),
    hideShop: () => shop.hide(),
    dialogue(lines, vars) {
      // Story jobs are briefed straight from the phone.
      phone.hide();
      return dialogue.play(lines, vars);
    },
    chapter: (k, t, s) => {
      overlays.clear();
      hud.hideBulletin();
      return chapterCard(host, k, t, s);
    },
    jobResult: (r) => void overlays.result(r),
    levelUp: (o) => void overlays.levelUp(o),
    summary: (s) => summary.show(s),
    ending: (o) => ending.show(o),
    pop: (t, tone) => overlays.pop(t, tone),
    toast: (t, i, minor) => overlays.toast(t, i, minor),
    say: (n, t, c) => overlays.say(n, t, c),
    bulletin(text) {
      if (driving()) hud.bulletin(text);
    },
    countdown: (n) => overlays.countdown(n),
    fade: (to, s) => overlays.fade(to, s),
    cinema(on) {
      cinema = on;
      overlays.cinema(on);
      syncHud();
    },
    setSettings: (s) => applySettings(s, false),
    nav: (d) => stage.focus.nav(d),
  };
}
