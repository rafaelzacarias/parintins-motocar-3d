/** Everything that fills a hole in a wall: windows, doors, roll-up shutters, glazing, iron gates and grilles. */
import type { Rng } from '../../core/rng';
import type { Batcher } from '../../gfx/batcher';
import { arc, bx, face, type Hole, type Kit, plate, ringOf, rod, rodPath, strip, stripPath, surround } from './kit';
import { type Look, mix, shade } from './palette';

/** Dark pane; the random colour seeds the shader that lights windows at night. */
export function pane(k: Kit, rng: Rng, x0: number, x1: number, y0: number, y1: number, z: number) {
  k.base.quad('windowDark', [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], { color: rng.int(0, 0xffffff) });
}

/** Iron bars over an area: 0 bars, 1 diamonds, 2 sunrise, 3 bars with a team emblem, 4 nested squares. */
export function grille(b: Batcher, x0: number, x1: number, y0: number, y1: number, z: number, color: number, kind: number, emblem: 'heart' | 'star' = 'heart') {
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const r = 0.014, m = 'metalPaint' as const;
  const line = (a: number, c: number, d: number, e: number) => strip(b, m, a, c, d, e, z, r, color);
  stripPath(b, m, [[x0, y0 + 0.02], [x1, y0 + 0.02], [x1, y1 - 0.02], [x0, y1 - 0.02]], z, 0.02, color, true);
  if (kind === 1) {
    const n = Math.max(2, Math.round(w / 0.42)), s = w / n, rows = Math.max(1, Math.round(h / (s * 1.3))), t = h / rows;
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const a = x0 + i * s, c = y0 + j * t;
      line(a, c, a + s, c + t);
      line(a, c + t, a + s, c);
    }
  } else if (kind === 2) {
    const R = Math.min(w / 2, h) * 0.55;
    for (const f of [0.42, 1]) stripPath(b, m, arc(cx, y0, R * f, R * f, Math.PI, 0, 6), z, r, color);
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI, c = Math.cos(a), s = Math.sin(a);
      const L = Math.min(Math.abs(c) > 1e-3 ? w / 2 / Math.abs(c) : 9, h / s);
      line(cx + c * R * 0.42, y0 + s * R * 0.42, cx + c * L, y0 + s * L);
    }
  } else if (kind === 4) {
    for (const f of [0.68, 0.36]) stripPath(b, m, [[cx - (w / 2) * f, cy - (h / 2) * f], [cx + (w / 2) * f, cy - (h / 2) * f], [cx + (w / 2) * f, cy + (h / 2) * f], [cx - (w / 2) * f, cy + (h / 2) * f]], z, r, color, true);
    for (const s of [-1, 1]) for (const t of [-1, 1]) line(cx + s * w * 0.18, cy + t * h * 0.18, cx + (s * w) / 2, cy + (t * h) / 2);
  } else {
    const n = Math.max(2, Math.round(w / 0.19));
    for (let i = 1; i < n; i++) {
      const x = x0 + (w * i) / n;
      if (kind === 3 && Math.abs(x - cx) < 0.17) { line(x, y0, x, cy - 0.17); line(x, cy + 0.17, x, y1); } else line(x, y0, x, y1);
    }
    if (kind === 3) { stripPath(b, m, ringOf(cx, cy, 0.19, 7), z, r, color, true); plate(b, m, emblem === 'heart' ? 'heartFlat' : 'starFlat', cx, cy, z, 0.26, 0.26, 0.01, color); }
    else line(x0, cy, x1, cy);
  }
}

export type WinStyle = 'louver' | 'casement' | 'slide' | 'grid' | 'closed';

export interface WinOpts {
  style: WinStyle;
  grille?: number;
  /** Surround thickness; 0 leaves the opening bare. */
  trim?: number;
  hood?: boolean;
  flowers?: boolean;
}

/** Louvred leaf standing on (x, y), hinge on the left when `s` > 0. */
function leaf(b: Batcher, x: number, y: number, w: number, h: number, z: number, color: number, dir: number) {
  const x0 = dir > 0 ? x : x - w, x1 = x0 + w;
  bx(b, 'woodPainted', x0, x1, y, y + h, z, z + 0.045, color, dir > 0 ? 'fr' : 'fl');
  const dark = shade(color, -0.11);
  const n = Math.max(4, Math.round(h / 0.27));
  for (let i = 0; i < n; i++) {
    const yy = y + 0.08 + ((i + 0.5) * (h - 0.16)) / n;
    strip(b, 'woodPainted', x0 + 0.06, yy, x1 - 0.06, yy, z + 0.058, 0.042, dark);
  }
}

export function windowAt(k: Kit, rng: Rng, h: Hole, z: number, lk: Look, o: WinOpts, depth = 0.14) {
  const l = h.x - h.w / 2, r = h.x + h.w / 2, t = h.y + h.h, top = t + (h.arch ?? 0);
  const b = k.det, zi = z - depth;
  if (o.trim !== 0) surround(b, 'plaster', h, z, lk.trim, o.trim ?? 0.07, 0.045, true, o.style !== 'louver');
  if (o.hood) {
    bx(b, 'plaster', l - 0.2, r + 0.2, top + 0.16, top + 0.25, z, z + 0.2, lk.trim, 'flrtb');
  }
  if (o.style === 'closed') {
    face(k.base, 'woodPainted', l, r, h.y, top, zi, shade(lk.accent, -0.05));
    leaf(b, l + 0.02, h.y + 0.02, h.w / 2 - 0.03, top - h.y - 0.04, zi, lk.accent, 1);
    leaf(b, r - 0.02, h.y + 0.02, h.w / 2 - 0.03, top - h.y - 0.04, zi, lk.accent, -1);
  } else {
    pane(k, rng, l, r, h.y, top, zi);
    const f = o.style === 'slide' ? (rng.chance(0.6) ? 0xe9ecee : 0x4a4038) : lk.frame;
    const m = o.style === 'slide' || o.style === 'grid' ? ('metalPaint' as const) : ('woodPainted' as const);
    const rr = o.style === 'grid' ? 0.02 : 0.035, zf = zi + 0.025;
    const bar = (x0: number, y0: number, x1: number, y1: number, q = rr) => strip(b, m, x0, y0, x1, y1, zf, q, f);
    stripPath(b, m, [[l + rr, h.y + rr], [r - rr, h.y + rr], [r - rr, t - rr], [l + rr, t - rr]], zf, rr, f, true);
    if (o.style === 'grid') {
      const n = Math.max(2, Math.round(h.w / 0.42)), v = Math.max(2, Math.round(h.h / 0.42));
      for (let i = 1; i < n; i++) bar(l + (h.w * i) / n, h.y, l + (h.w * i) / n, t, 0.014);
      for (let i = 1; i < v; i++) bar(l, h.y + (h.h * i) / v, r, h.y + (h.h * i) / v, 0.014);
    } else {
      const n = h.w > 1.7 ? 3 : 2;
      for (let i = 1; i < n; i++) bar(l + (h.w * i) / n, h.y, l + (h.w * i) / n, t);
      if (o.style !== 'slide') bar(l, h.y + h.h * 0.66, r, h.y + h.h * 0.66, 0.02);
    }
    if (o.style === 'louver') {
      const w = h.w / 2 - 0.02;
      for (const s of [-1, 1]) {
        const a = rng.range(0.06, 0.4);
        b.push(h.x + s * (h.w / 2 + 0.03), h.y, z + 0.03, -s * a);
        leaf(b, 0, 0, w, h.h, 0, lk.accent, s);
        b.pop();
      }
    }
  }
  if (o.grille !== undefined) grille(b, l + 0.02, r - 0.02, h.y + 0.02, top - 0.02, z - 0.045, lk.iron, o.grille, lk.team === 'garantido' ? 'heart' : 'star');
  if (o.flowers) {
    bx(b, 'woodPainted', l + 0.05, r - 0.05, h.y - 0.02, h.y + 0.16, z + 0.03, z + 0.24, lk.accent, 'flrb');
    const n = Math.round(h.w / 0.2);
    for (let i = 0; i < n; i++) {
      const x = l + 0.12 + (i * (h.w - 0.24)) / (n - 1), y = h.y + 0.16;
      b.triangle('fabric', [x - 0.1, y, z + 0.13], [x + 0.1, y, z + 0.15], [x + rng.range(-0.08, 0.08), y + rng.range(0.14, 0.26), z + 0.2], { color: rng.pick([0x2f8a3a, 0x3fa34a, 0x1f6b30]) });
      if (i % 2) plate(b, 'fabric', 'dot', x, y + 0.13, z + 0.2, 0.11, 0.11, 0.02, rng.pick([0xff4f6a, 0xffc21c, 0xffffff, 0xff7a1c]));
    }
  }
}

export type DoorStyle = 'panel' | 'double' | 'iron' | 'louver';

export function doorAt(k: Kit, rng: Rng, h: Hole, z: number, lk: Look, style: DoorStyle, depth = 0.16, trim = true) {
  const l = h.x - h.w / 2, r = h.x + h.w / 2, t = h.y + h.h, top = t + (h.arch ?? 0), zi = z - depth;
  const b = k.det;
  if (trim) surround(b, 'plaster', h, z, lk.trim, 0.075, 0.05, false);
  // Fanlight or transom above tall doors.
  const door = Math.min(h.h, 2.2);
  if (top - h.y > door + 0.1) {
    pane(k, rng, l, r, h.y + door, top, zi);
    rod(b, 'woodPainted', l, h.y + door, r, h.y + door, zi, 0.045, 0.05, lk.accent);
    if (h.arch) for (let i = 1; i < 5; i++) { const a = (i / 5) * Math.PI; strip(b, 'woodPainted', h.x, h.y + door, h.x + Math.cos(a) * h.w * 0.48, h.y + door + Math.sin(a) * (top - h.y - door), zi + 0.02, 0.016, lk.accent); }
    else strip(b, 'woodPainted', h.x, h.y + door, h.x, top, zi + 0.02, 0.018, lk.accent);
  }
  const y1 = h.y + door;
  const m = style === 'iron' ? ('metalPaint' as const) : ('woodPainted' as const);
  const col = style === 'iron' ? lk.iron : lk.accent;
  face(k.base, m, l, r, h.y, y1, zi, col);
  const lite = mix(col, 0xffffff, 0.16), dark = shade(col, -0.1);
  const leaves = h.w > 1.15 ? 2 : 1, w = h.w / leaves;
  for (let i = 0; i < leaves; i++) {
    const a = l + i * w + 0.09, c = l + (i + 1) * w - 0.09;
    if (style === 'louver') for (let y = h.y + 0.2; y < y1 - 0.15; y += 0.2) strip(b, m, a, y, c, y, zi + 0.015, 0.05, dark);
    else if (style === 'iron') {
      pane(k, rng, a, c, h.y + 1.05, y1 - 0.16, zi + 0.02);
      grille(b, a, c, h.y + 1.05, y1 - 0.16, zi + 0.035, lite, rng.pick([0, 4]));
      face(b, m, a, c, h.y + 0.18, h.y + 0.9, zi + 0.015, lite);
      face(b, m, a + 0.05, c - 0.05, h.y + 0.23, h.y + 0.85, zi + 0.028, col);
    } else for (const [y, e] of [[0.14, 0.75], [0.87, 1.3], [1.42, door - 0.12]]) {
      face(b, m, a, c, h.y + y, h.y + e, zi + 0.014, lite);
      face(b, m, a + 0.045, c - 0.045, h.y + y + 0.045, h.y + e - 0.045, zi + 0.026, dark);
    }
  }
  if (leaves === 2) rod(b, m, h.x, h.y, h.x, y1, zi, 0.03, 0.035, lite);
  const kx = leaves === 2 ? h.x + 0.09 : r - 0.1;
  bx(b, 'metalPaint', kx - 0.02, kx + 0.02, h.y + 0.95, h.y + 1.12, zi + 0.02, zi + 0.07, 0xe8c878, 'flr');
}

/** Corrugated roll-up door. `open` 0 closed .. 1 fully rolled; the zinc ribs run horizontally. */
export function shutterAt(k: Kit, h: Hole, z: number, color: number, open: number, depth = 0.16) {
  const l = h.x - h.w / 2, r = h.x + h.w / 2, t = h.y + h.h, y = h.y + h.h * open, zi = z - depth;
  if (open < 0.93) {
    k.base.quad('zinc', [r, y, zi], [r, t, zi], [l, t, zi], [l, y, zi], { color, uv: [y, 0, t, h.w] });
    bx(k.det, 'metalPaint', l, r, y, y + 0.1, zi, zi + 0.05, shade(color, -0.14), 'fb');
  }
  for (const x of [l, r - 0.07]) bx(k.det, 'metalPaint', x, x + 0.07, h.y, t, zi, zi + 0.09, 0x8d949a, x === l ? 'fr' : 'fl');
  if (open > 0) bx(k.det, 'metalPaint', l, r, t - 0.32, t, zi - 0.05, zi + 0.12, shade(color, -0.06), 'fb');
  if (open < 0.05) strip(k.det, 'metalPaint', h.x - 0.3, y + 0.16, h.x + 0.3, y + 0.16, zi + 0.06, 0.03, 0x55595e);
}

/** Shop window wall: big panes with slim frames and an optional glass door. */
export function glazingAt(k: Kit, rng: Rng, h: Hole, z: number, frame: number, door: boolean, depth = 0.14) {
  const l = h.x - h.w / 2, r = h.x + h.w / 2, t = h.y + h.h, zi = z - depth;
  const n = Math.max(1, Math.round(h.w / 1.35)), w = h.w / n, d = door ? rng.int(0, n - 1) : -1;
  for (let i = 0; i < n; i++) {
    const a = l + i * w;
    if (i === d) {
      pane(k, rng, a, a + w, h.y, t, zi);
      strip(k.det, 'metalPaint', a, h.y + 2.1, a + w, h.y + 2.1, zi + 0.03, 0.035, frame);
      strip(k.det, 'metalPaint', a + w / 2, h.y, a + w / 2, h.y + 2.1, zi + 0.03, 0.03, frame);
      for (const s of [-0.1, 0.1]) strip(k.det, 'metalPaint', a + w / 2 + s, h.y + 0.85, a + w / 2 + s, h.y + 1.25, zi + 0.06, 0.015, 0xd8dadb);
    } else {
      face(k.base, 'tileWall', a, a + w, h.y, h.y + 0.35, zi, 0xf2efe6);
      pane(k, rng, a, a + w, h.y + 0.35, t, zi);
      rod(k.det, 'metalPaint', a, h.y + 0.35, a + w, h.y + 0.35, zi, 0.035, 0.05, frame);
    }
  }
  for (let i = 0; i <= n; i++) rod(k.det, 'metalPaint', l + i * w, h.y, l + i * w, t, zi, 0.035, 0.045, frame);
  rod(k.det, 'metalPaint', l, t - 0.03, r, t - 0.03, zi, 0.04, 0.045, frame);
}

/** Tall ornamental gate or fence panel between posts, with an optional sheet-metal lower half. */
export function gate(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, lk: Look, kind: number, sheet: number, color = lk.iron) {
  const b = k.det, m = 'metalPaint' as const, w = x1 - x0;
  const leaves = w > 1.6 ? 2 : 1;
  if (sheet > 0) bx(k.base, m, x0, x1, y0, y0 + sheet, z - 0.02, z + 0.01, color, 'fkt');
  for (let i = 0; i < leaves; i++) {
    const a = x0 + (w * i) / leaves + 0.02, c = x0 + (w * (i + 1)) / leaves - 0.02;
    for (const x of [a, c]) bx(b, m, x - 0.025, x + 0.025, y0, y1, z - 0.025, z + 0.03, color, 'flr');
    if (sheet > 0.4) {
      const e = 0.09, lite = mix(color, 0xffffff, 0.12), zz = z + 0.024;
      stripPath(b, m, [[a + e, y0 + e], [c - e, y0 + e], [c - e, y0 + sheet - e], [a + e, y0 + sheet - e]], zz, 0.02, lite, true);
      strip(b, m, a + e, y0 + e, c - e, y0 + sheet - e, zz, 0.018, lite);
      strip(b, m, a + e, y0 + sheet - e, c - e, y0 + e, zz, 0.018, lite);
    }
    grille(b, a, c, y0 + sheet + 0.04, y1, z + 0.01, color, kind, lk.team === 'garantido' ? 'heart' : 'star');
    if (kind === 0) for (let j = 0, n = Math.round((c - a) / 0.19); j < n; j++) {
      const x = a + ((c - a) * (j + 0.5)) / n;
      b.triangle(m, [x - 0.035, y1, z + 0.01], [x + 0.035, y1, z + 0.01], [x, y1 + 0.13, z + 0.01], { color });
    }
  }
}

/** Light railing for balconies and terraces. */
export function railing(b: Batcher, x0: number, x1: number, y: number, h: number, z: number, color: number, kind: number) {
  const m = 'metalPaint' as const, w = x1 - x0;
  bx(b, m, x0, x1, y + h - 0.05, y + h, z - 0.03, z + 0.03, color, 'fkt');
  strip(b, m, x0, y + 0.08, x1, y + 0.08, z, 0.016, color);
  if (kind === 1) {
    const n = Math.max(1, Math.round(w / 0.9)), s = w / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * s;
      strip(b, m, a, y + 0.08, a + s, y + h - 0.05, z, 0.014, color);
      strip(b, m, a, y + h - 0.05, a + s, y + 0.08, z, 0.014, color);
      strip(b, m, a, y, a, y + h, z, 0.022, color);
      stripPath(b, m, ringOf(a + s / 2, y + h / 2, 0.14, 7), z + 0.01, 0.014, color, true);
    }
    return;
  }
  const n = Math.max(2, Math.round(w / 0.23));
  for (let i = 0; i <= n; i++) strip(b, m, x0 + (w * i) / n, y, x0 + (w * i) / n, y + h - 0.04, z, i % 6 ? 0.013 : 0.024, color);
  if (kind === 2) for (let i = 3; i < n; i += 6) stripPath(b, m, ringOf(x0 + (w * i) / n, y + h * 0.62, 0.13, 7), z + 0.01, 0.013, color, true);
}

/** Fabric awning. `drop` is how far the front edge falls; the valance adds a scalloped fringe. */
export function awning(b: Batcher, x0: number, x1: number, y: number, z: number, out: number, drop: number, c1: number, c2: number, curved = false) {
  const n = Math.max(3, Math.round((x1 - x0) / 0.5) | 1), s = (x1 - x0) / n;
  const steps = curved ? 3 : 1;
  const prof = Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((i / steps) * Math.PI) / 2;
    return curved ? [Math.sin(a) * out, -(1 - Math.cos(a)) * drop] : [(i / steps) * out, -(i / steps) * drop];
  });
  for (let i = 0; i < n; i++) {
    const a = x0 + i * s, c = a + s, o = { color: i % 2 ? c2 : c1 };
    for (let j = 0; j < steps; j++) {
      const [z0, y0] = prof[j], [z1, y1] = prof[j + 1];
      b.quad('fabric', [a, y + y1, z + z1], [c, y + y1, z + z1], [c, y + y0, z + z0], [a, y + y0, z + z0], o);
    }
    const yb = y - drop, f = z + out + 0.004;
    b.quad('fabric', [a, yb - 0.17, f], [c, yb - 0.17, f], [c, yb, f], [a, yb, f], o);
    b.triangle('fabric', [a, yb - 0.17, f], [(a + c) / 2, yb - 0.29, f], [c, yb - 0.17, f], o);
  }
  for (const x of [x0, x1]) for (let j = 0; j < steps; j++) b.triangle('fabric', [x, y - drop, z], [x, y + prof[j + 1][1], z + prof[j + 1][0]], [x, y + prof[j][1], z + prof[j][0]], { color: c1 });
}

/** Pierced concrete block screen ("cobogó"). */
export function cobogo(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, color: number) {
  face(k.base, 'plaster', x0, x1, y0, y1, z - 0.1, 0x3a332c);
  const nx = Math.max(2, Math.round((x1 - x0) / 0.26)), ny = Math.max(2, Math.round((y1 - y0) / 0.26));
  for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx; bx(k.det, 'plaster', x - 0.03, x + 0.03, y0, y1, z - 0.1, z, color, 'flr'); }
  for (let i = 0; i <= ny; i++) { const y = y0 + ((y1 - y0) * i) / ny; bx(k.det, 'plaster', x0, x1, y - 0.03, y + 0.03, z - 0.1, z - 0.005, color, 'ftb'); }
}
