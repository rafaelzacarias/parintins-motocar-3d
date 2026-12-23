/** Just enough canvas for world modules to paint their signs into the void when running in Node. */
function context(canvas: { width: number; height: number }): unknown {
  /** Text shrinks with its font, or lettering that keeps shrinking until it fits would never stop. */
  const wide = (s: string) => s.length * 0.6 * Number(/([\d.]+)px/.exec(String(state.font))?.[1] ?? 16);
  const state: Record<string | symbol, unknown> = {
    canvas,
    measureText: (s: string) => ({ width: wide(s), actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: wide(s) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  };
  const gradient = () => ({ addColorStop() {} });
  return new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : String(k).startsWith('create') ? gradient : () => undefined),
    set: (t, k, v) => ((t[k] = v), true),
  });
}

function canvas() {
  const c = { width: 300, height: 150, style: {}, getContext: () => ctx, toDataURL: () => '' };
  const ctx = context(c);
  return c;
}

export function installFakeDom() {
  const g = globalThis as Record<string, unknown>;
  g.document ??= { createElement: canvas, createElementNS: canvas, fonts: { check: () => true, load: () => Promise.resolve([]), ready: Promise.resolve() } };
  g.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} arc() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} addPath() {} ellipse() {} roundRect() {} };
  g.OffscreenCanvas ??= class { constructor(w: number, h: number) { return Object.assign(canvas(), { width: w, height: h }); } };
}
