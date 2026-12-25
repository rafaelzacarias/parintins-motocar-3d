/** Photo mode: the shutter, the share button and the album. The game holds still meanwhile; dragging turns the camera. */
import { Album, canSave, canShare, type Photo, save, share } from './album';
import { $, anim, el, html, wait } from './dom';
import { t, type StrKey } from './i18n';
import { icon } from './icons';
import { actions, type Stage } from './stage';

/** Puts a picture in a frame and lets go of the one that was there. */
function hang(frame: HTMLImageElement, p: Photo | null) {
  URL.revokeObjectURL(frame.src);
  if (p) frame.src = URL.createObjectURL(p.blob);
  else frame.removeAttribute('src');
}

export class PhotoMode {
  private readonly album = new Album();
  private node: HTMLElement | null = null;
  /** The newest picture: on the thumbnail, and what the share button sends. */
  private last: Photo | null = null;
  private busy = false;
  private timer = 0;

  /** The album while it is open: what is in it, oldest first, and the picture on show. */
  private pages: HTMLElement | null = null;
  private ids: number[] = [];
  private open: Photo | null = null;
  private turns = 0;

  constructor(private stage: Stage) {}

  show() {
    const sheet = canShare();
    const n = el(html`<section class="scr photo"><i class="cam-flash"></i><i class="pc a"></i><i class="pc b"></i><i class="pc c"></i><i class="pc d"></i>
      <button class="btn sm cam-x" data-a="x"><kbd class="keycap">Esc</kbd>${t('photoExit')}</button><p class="cam-say" role="status">${t('photoHint')}</p>
      <div class="cam-bar"><button class="cam-last" data-a="album" aria-label="${t('photoAlbum')}"><img alt=""></button><button class="cam-shot" data-a="snap" aria-label="${t('photoTake')}">${icon('camera')}</button><button class="cam-send" data-a="send" aria-label="${t(sheet ? 'photoShare' : 'photoSave')}">${icon(sheet ? 'share' : 'download')}</button></div></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.stage.cb.onPhotoMode(false);
    };
    actions(n, { x: back, snap: () => void this.snap(), send: (b) => this.send(b), album: () => void this.browse() });
    // Browsers make no click for a second finger, and the first may well be holding the view.
    $(n, '.cam-shot').addEventListener('touchstart', (e) => {
      if (e.touches.length > 1) void this.snap();
    }, { passive: true });
    this.node = n;
    this.face(this.last);
    if (!this.last) void this.album.newest().then((p) => p && !this.last && this.face(p));
    // Dragging with the mouse takes the focus away; Enter and Space go on taking pictures.
    const nav = (d: string) => d === 'ok' && !n.contains(document.activeElement) && (void this.snap(), true);
    this.stage.mount('photo', n, { back, nav, initial: '.cam-shot' });
  }

  hide() {
    const n = this.node;
    if (!n) return;
    this.node = null;
    clearTimeout(this.timer);
    this.stage.unmount('confirm');
    this.shut();
    URL.revokeObjectURL($<HTMLImageElement>(n, '.cam-last img').src);
    this.stage.unmount('photo');
  }

  private face(p: Photo | null) {
    this.last = p;
    const n = this.node;
    if (!n) return;
    hang($(n, '.cam-last img'), p);
    $<HTMLButtonElement>(n, '.cam-last').disabled = !p;
    $(n, '.cam-send').setAttribute('aria-disabled', String(!p));
  }

  /** News for a moment, then the hint again. */
  private say(k: StrKey) {
    if (!this.node) return;
    const n = $(this.node, '.cam-say');
    n.textContent = t(k);
    anim(n, [{ opacity: 0 }, { opacity: 1 }], 200);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (n.textContent = t('photoHint')), 2600);
  }

  private async snap() {
    const n = this.node;
    if (!n || this.busy) return;
    this.busy = true;
    this.stage.sfx('shutter');
    anim($(n, '.cam-flash'), [{ opacity: 0.9 }, { opacity: 0 }], 450, 'ease-out');
    // Drawing the picture holds everything up for a moment, so the flash goes first.
    await wait(40);
    const blob = await this.stage.cb.onSnap().catch(() => null);
    this.busy = false;
    if (!blob) {
      this.stage.sfx('uiDeny');
      this.say('photoFail');
      return;
    }
    const p = { at: Date.now(), blob };
    this.face(p);
    anim($(n, '.cam-last'), [{ transform: 'scale(2)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420);
    this.say((await this.album.add(p)) ? 'photoKept' : 'photoLoose');
  }

  private send(b: HTMLElement) {
    if (!this.last) {
      this.stage.deny(b);
      this.say('photoNone');
      return;
    }
    this.stage.sfx('uiSelect');
    void share(this.last);
  }

  // ---- album

  /** One picture at a time, starting with the newest. */
  private async browse() {
    this.stage.sfx('uiSelect');
    this.ids = await this.album.list();
    if (!this.node || this.pages) return;
    const sheet = canShare();
    const n = el(html`<section class="scr album"><header><b></b><button class="xbtn" data-a="x" aria-label="${t('close')}">${icon('close')}</button></header>
      <div class="alb-pic"><img><button class="prev" data-a="prev" aria-label="${t('photoPrev')}">${icon('chev')}</button><button data-a="next" aria-label="${t('photoNext')}">${icon('chev')}</button></div>
      <footer>${sheet ? html`<button class="btn sm" data-a="send">${icon('share')}${t('photoShare')}</button>` : ''}${canSave() ? html`<button class="btn sm ${sheet ? 'wood' : ''}" data-a="save">${icon('download')}${t('photoSave')}</button>` : ''}<button class="btn sm red" data-a="erase" aria-label="${t('erase')}">${icon('trash')}</button></footer></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.shut();
    };
    const step = (by: number) => {
      if (!this.open) return;
      this.stage.sfx('uiMove');
      void this.turn(this.ids.indexOf(this.open.at) + by);
    };
    actions(n, {
      x: back, prev: () => step(-1), next: () => step(1), erase: () => void this.erase(),
      send: () => this.open && void share(this.open), save: () => this.open && save(this.open),
    });
    this.pages = n;
    this.stage.mount('album', n, { back, initial: 'footer .btn' });
    void this.turn(this.ids.length - 1);
  }

  private async turn(i: number) {
    const run = ++this.turns, p = await this.album.get(this.ids[i]), n = this.pages;
    if (!p || !n || run !== this.turns) return;
    this.open = p;
    const title = t('photoN', { n: i + 1, m: this.ids.length }), img = $<HTMLImageElement>(n, 'img');
    hang(img, p);
    img.alt = $(n, 'header b').textContent = title;
    $<HTMLButtonElement>(n, '[data-a="prev"]').disabled = i === 0;
    $<HTMLButtonElement>(n, '[data-a="next"]').disabled = i === this.ids.length - 1;
  }

  private async erase() {
    const p = this.open;
    if (!p || !(await this.stage.confirm({ title: t('photoEraseQ'), text: t('photoEraseText'), yes: t('erase'), no: t('eraseNo'), careful: true }))) return;
    await this.album.remove(p.at);
    const i = this.ids.indexOf(p.at);
    this.ids = this.ids.filter((at) => at !== p.at);
    if (p.at === this.last?.at) this.face(await this.album.newest());
    if (this.ids.length) void this.turn(Math.min(i, this.ids.length - 1));
    else this.shut();
  }

  private shut() {
    const n = this.pages;
    if (!n) return;
    this.pages = this.open = null;
    URL.revokeObjectURL($<HTMLImageElement>(n, 'img').src);
    this.stage.unmount('album');
    // The thumbnail that opened it is gone with the last picture.
    if (!this.last) this.stage.focus.refocus('.cam-shot');
  }
}
