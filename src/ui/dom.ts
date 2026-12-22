/** Tiny DOM toolkit: auto-escaping templates, change-only bindings and formatters. */
import { getLang } from '../core/lang';

/** Markup that is already safe to insert. */
export class Raw {
  constructor(readonly s: string) {}
  toString() {
    return this.s;
  }
}
export const raw = (s: string) => new Raw(s);

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => ESC[c]);

const part = (v: unknown): string =>
  v === null || v === undefined || typeof v === 'boolean' ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : esc(v);

/** Template tag: every interpolation is escaped unless it is itself `Raw`. */
export function html(s: TemplateStringsArray, ...v: unknown[]): Raw {
  let o = s[0];
  for (let i = 0; i < v.length; i++) o += part(v[i]) + s[i + 1];
  return new Raw(o);
}

export function el<T extends Element = HTMLElement>(content: Raw): T {
  const t = document.createElement('template');
  t.innerHTML = content.s.trim();
  return t.content.firstElementChild as unknown as T;
}

export function $<T extends Element = HTMLElement>(root: ParentNode, sel: string): T {
  const n = root.querySelector<T>(sel);
  if (!n) throw new Error(`UI: missing ${sel}`);
  return n;
}

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Runs a Web Animation, or jumps to its last frame when motion is unwelcome. */
export function anim(n: Element, frames: Keyframe[], ms: number, easing = 'cubic-bezier(.16,1,.3,1)', delay = 0): Animation {
  return n.animate(frames, { duration: reducedMotion() ? 1 : ms, easing, delay: reducedMotion() ? 0 : delay, fill: 'backwards' });
}

// ------------------------------------------------------------ change-only bindings

export type Setter<T> = (v: T) => void;

/** Text that is formatted and written only when its source value changes. */
export function bindText<T extends string | number>(n: Element, fmt?: (v: T) => string): Setter<T> & { reset(): void } {
  let last: T | undefined;
  const set = ((v: T) => {
    if (v === last) return;
    last = v;
    n.textContent = fmt ? fmt(v) : String(v);
  }) as Setter<T> & { reset(): void };
  set.reset = () => (last = undefined);
  return set;
}

export function bindClass(n: Element, cls: string): Setter<boolean> {
  let last: boolean | undefined;
  return (v) => {
    if (v === last) return;
    last = v;
    n.classList.toggle(cls, v);
  };
}

/** Numeric style / attribute, quantised so sub-pixel noise never reaches the DOM. */
export function bindNum(step: number, write: (v: number) => void): Setter<number> {
  let last = NaN;
  return (v) => {
    const q = Math.round(v / step) * step;
    if (q === last) return;
    last = q;
    write(q);
  };
}

// ------------------------------------------------------------ formatters

const grouped = { pt: new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), en: new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }) };
export const num = (v: number) => grouped[getLang()].format(Math.round(v));
export const money = (v: number) => `${v < 0 ? '−' : ''}R$ ${num(Math.abs(v))}`;
export const signed = (v: number) => `${v < 0 ? '−' : '+'}R$ ${num(Math.abs(v))}`;
export const dec = (v: number, d = 1) => v.toFixed(d).replace('.', getLang() === 'pt' ? ',' : '.');

export function dist(m: number): string {
  if (m >= 1000) return `${dec(m / 1000)} km`;
  return `${m >= 100 ? Math.round(m / 10) * 10 : Math.round(m)} m`;
}

export function clock(s: number): string {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function hours(s: number): string {
  const m = Math.round(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

/** Counts a number up inside a node; resolves instantly under reduced motion. */
export function roll(n: Element, from: number, to: number, ms: number, fmt: (v: number) => string, delay = 0) {
  if (reducedMotion()) {
    n.textContent = fmt(to);
    return;
  }
  n.textContent = fmt(from);
  const t0 = performance.now() + delay;
  const step = (now: number) => {
    if (!n.isConnected) return;
    const k = Math.min(1, Math.max(0, (now - t0) / ms));
    n.textContent = fmt(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
