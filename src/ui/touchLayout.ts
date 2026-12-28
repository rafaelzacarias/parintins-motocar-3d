import { clamp } from '../core/math';
import type { Settings, TouchLayout } from '../game/types';
import { $, el, html } from './dom';
import { t } from './i18n';
import { icon } from './icons';
import { actions, type Stage } from './stage';
import type { Touch } from './touch';

const controls = '[data-hold], .mini';
const key = (n: HTMLElement) => n.dataset.hold ?? n.dataset.tap ?? n.dataset.a!;
const orientation = () => matchMedia('(max-aspect-ratio: 1/1)').matches ? 'portrait' : 'landscape';

/** Translate from the CSS position, leaving the other buttons in their original flex slots. */
function place(n: HTMLElement, home: DOMRect, area: DOMRect, point: TouchLayout[string]) {
  const x = area.left + clamp(point.x) * Math.max(0, area.width - home.width);
  const y = area.top + clamp(point.y) * Math.max(0, area.height - home.height);
  n.style.setProperty('--touch-offset', `${x - home.left}px ${y - home.top}px`);
  return new DOMRect(x, y, home.width, home.height);
}

export function placeButtons(root: HTMLElement, layouts: Settings['touchLayouts']) {
  if (!root.classList.contains('on')) return;
  const layout = layouts?.[orientation()];
  const buttons = [...root.querySelectorAll<HTMLElement>(controls)];
  for (const n of buttons) n.style.removeProperty('--touch-offset');
  if (!layout) return;
  const area = $(root, '.touch-area').getBoundingClientRect();
  for (const n of buttons) {
    const p = layout[key(n)];
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) place(n, n.getBoundingClientRect(), area, p);
  }
}

export function editLayout(stage: Stage, touch: Touch) {
  stage.sfx('uiSelect');
  const saved = stage.settings.touchLayouts;
  const draft = { portrait: { ...saved?.portrait }, landscape: { ...saved?.landscape } };
  const screen = el(html`<section class="scr layout-editor">
    <div class="layout-card plate">
      <header><h2>${t('dragLayout')}</h2><span></span></header>
      <div>
        <button class="btn wood" data-a="cancel">${t('layoutCancel')}</button>
        <button class="btn wood" data-a="reset">${t('layoutReset')}</button>
        <button class="btn" data-a="save">${icon('check')}${t('layoutSave')}</button>
      </div>
    </div>
  </section>`);
  // Preview copies have no gameplay listeners. In pause, the real quick tools live in the pause header.
  const preview = touch.root.cloneNode(true) as HTMLElement;
  if (!preview.querySelector('.quick-tools')) $(preview, '.minis').prepend(touch.tools.cloneNode(true));
  preview.className = 'touch live on';
  preview.querySelector('.discover')?.classList.remove('discover');
  screen.append(preview);
  const bounds = $(preview, '.touch-area'), card = $(screen, '.layout-card');
  const title = $(card, 'h2'), label = $(card, 'header span');
  const dial = $(stage.root, '.hud .h-br');
  const buttons = [...preview.querySelectorAll<HTMLElement>(controls)];
  let drag: { n: HTMLElement; id: number; dx: number; dy: number; home: DOMRect; area: DOMRect; obstacles: DOMRect[] } | undefined;

  const refresh = () => {
    drag?.n.classList.remove('dragging', 'blocked');
    drag = undefined;
    title.textContent = t('dragLayout');
    label.textContent = t(orientation() === 'portrait' ? 'layoutPortrait' : 'layoutLandscape');
    placeButtons(preview, draft);
  };
  const resize = new ResizeObserver(() => screen.isConnected ? refresh() : resize.disconnect());
  const close = () => {
    resize.disconnect();
    stage.sfx('uiBack');
    stage.unmount('layout', true);
  };
  actions(card, {
    cancel: close,
    reset: () => {
      draft[orientation()] = {};
      refresh();
      stage.sfx('uiMove');
    },
    save: () => {
      stage.applySettings({ ...stage.settings, touchLayouts: draft }, true);
      close();
    },
  });

  preview.addEventListener('pointerdown', (e) => {
    const n = (e.target as Element).closest<HTMLElement>(controls);
    if (!n || drag || e.button !== 0) return;
    e.preventDefault();
    n.setPointerCapture(e.pointerId);
    const b = n.getBoundingClientRect();
    const obstacles = [card, dial, ...buttons].filter(other => other !== n).map(other => other.getBoundingClientRect());
    n.style.removeProperty('--touch-offset');
    const home = n.getBoundingClientRect(), area = bounds.getBoundingClientRect();
    const p = draft[orientation()][key(n)];
    if (p) place(n, home, area, p);
    drag = { n, id: e.pointerId, dx: e.clientX - b.left, dy: e.clientY - b.top, home, area, obstacles };
    n.classList.add('dragging');
  });
  const move = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { n, area, home, dx, dy, obstacles } = drag;
    const p = {
      x: clamp((e.clientX - dx - area.left) / Math.max(1, area.width - home.width)),
      y: clamp((e.clientY - dy - area.top) / Math.max(1, area.height - home.height)),
    };
    const b = place(n, home, area, p);
    const blocked = obstacles.some(r => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top);
    if (n.classList.contains('blocked') !== blocked) {
      n.classList.toggle('blocked', blocked);
      title.textContent = t(blocked ? 'layoutBlocked' : 'dragLayout');
    }
    if (e.type === 'pointerup') {
      if (!blocked) draft[orientation()][key(n)] = p;
      else stage.sfx('uiDeny');
      refresh();
    }
  };
  preview.addEventListener('pointermove', move);
  preview.addEventListener('pointerup', move);
  preview.addEventListener('lostpointercapture', (e) => { if (e.pointerId === drag?.id) refresh(); });
  stage.mount('layout', screen, { back: close, initial: '[data-a="save"]' });
  refresh();
  resize.observe(bounds);
}
