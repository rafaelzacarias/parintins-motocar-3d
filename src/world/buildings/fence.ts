/** What stands on the building line in front of a set-back house: low walls, iron railings, pickets and gates. */
import type { Rng } from '../../core/rng';
import { plant } from './clutter';
import { emblemOf, frieze, segGround, teamColor } from './fronts';
import { balustrade, bx, type Kit, plate, rod, type Seg } from './kit';
import { cobogo, gate, grille } from './openings';
import { type Look, mix } from './palette';
import type { Site } from './site';

export type FenceKind = 'grille' | 'picket' | 'solid' | 'baluster';

export interface GateSpec {
  x: number;
  w: number;
}

function pillar(k: Kit, rng: Rng, x: number, y: number, h: number, w: number, color: number, cap: number, lamp: boolean) {
  bx(k.base, 'plaster', x - w / 2, x + w / 2, y - 1, y + h, -w + 0.03, 0.03, color, 'flrk');
  bx(k.det, 'plaster', x - w / 2 - 0.04, x + w / 2 + 0.04, y + h, y + h + 0.07, -w - 0.01, 0.07, cap, 'flrt');
  if (lamp) {
    bx(k.det, 'lampGlow', x - 0.08, x + 0.08, y + h + 0.09, y + h + 0.3, -w / 2 - 0.05, -w / 2 + 0.11, 0xffffff, 'flrk');
    k.det.cyl('metalPaint', x, y + h + 0.3, -w / 2 + 0.03, 0.15, 0, 0.1, 4, { color: 0x2a2a2e, rotY: Math.PI / 4 });
  } else if (rng.chance(0.3)) k.det.cyl('plaster', x, y + h + 0.07, -w / 2 + 0.03, w * 0.55, 0, 0.14, 4, { color: cap, rotY: Math.PI / 4 });
}

/** One run of fence between x0 and x1 at local ground y. */
function run(k: Kit, rng: Rng, lk: Look, kind: FenceKind, x0: number, x1: number, y: number, h: number, pattern: number) {
  const w = x1 - x0;
  if (w < 0.12) return;
  if (kind === 'picket') {
    const c = rng.chance(0.5) ? 0xfffaf0 : lk.accent, n = Math.max(1, Math.round(w / 0.24));
    for (const v of [0.28, h - 0.26]) bx(k.base, 'woodPainted', x0, x1, y + v, y + v + 0.08, -0.07, -0.03, mix(c, 0x6b4a2c, 0.25), 'fkt');
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.5) * w) / n, t = y + h + rng.range(-0.05, 0.03);
      bx(k.det, 'woodPainted', x - 0.075, x + 0.075, y - 0.15, t - 0.08, -0.03, 0, c, 'f');
      k.det.triangle('woodPainted', [x - 0.075, t - 0.08, 0], [x + 0.075, t - 0.08, 0], [x, t, 0], { color: c });
    }
    return;
  }
  if (kind === 'baluster') {
    bx(k.base, 'plaster', x0, x1, y - 1, y + 0.3, -0.16, 0, lk.base, 'fkt');
    balustrade(k, x0, x1, y + 0.3, h - 0.3, -0.08, lk.trim, lk.trim);
    return;
  }
  const low = kind === 'solid' ? h : Math.min(0.72, h * 0.4);
  bx(k.base, 'plaster', x0, x1, y - 1, y + low, -0.14, 0, kind === 'solid' ? lk.wall : lk.base, 'fk');
  bx(k.base, 'plaster', x0, x1, y + low, y + low + 0.07, -0.19, 0.05, lk.trim, 'fkt');
  if (kind === 'grille') {
    grille(k.det, x0, x1, y + low + 0.1, y + h, -0.06, lk.iron, pattern, emblemOf(lk));
    if (pattern === 0) for (let i = 0, n = Math.round(w / 0.27); i < n; i++) { const x = x0 + ((i + 0.5) * w) / n; k.det.triangle('metalPaint', [x - 0.035, y + h, -0.05], [x + 0.035, y + h, -0.05], [x, y + h + 0.12, -0.05], { color: lk.iron }); }
    return;
  }
  const cx = (x0 + x1) / 2;
  if (w > 1.6 && pattern < 2) cobogo(k, cx - Math.min(0.8, w * 0.3), cx + Math.min(0.8, w * 0.3), y + h * 0.42, y + h * 0.88, 0, lk.trim);
  else if (w > 2.4 && pattern === 2) frieze(k, rng, lk, x0 + 0.1, x1 - 0.1, y + h * 0.42, 0.34, 0.03);
  else if (w > 1.2) {
    plate(k.det, 'plaster', emblemOf(lk), cx, y + h * 0.55, 0, 0.6, 0.6, 0.05, teamColor(lk));
    for (const q of [-1, 1]) rod(k.det, 'plaster', cx + q * 0.5, y + h * 0.55, cx + q * (w / 2 - 0.2), y + h * 0.55, 0, 0.03, 0.035, lk.trim);
  }
}

/** Fences every street segment of a site; gates belong to the main facade. */
export function fence(k: Kit, s: Site, kind: FenceKind, h: number, gates: GateSpec[]) {
  const rng = s.rng, lk = s.look, pattern = rng.int(0, 4), lamps = rng.chance(0.35);
  const colors: [number, number] = rng.chance(0.5) ? [lk.wall, lk.trim] : [lk.trim, lk.accent];
  const pw = kind === 'picket' ? 0.12 : 0.3;
  s.segs.forEach((g: Seg, i) => {
    k.onSeg(g);
    const L = g.len, list = i === s.front ? [...gates].sort((a, b) => a.x - b.x) : [];
    const post = (x: number) => { const y = segGround(s, g, x); kind === 'picket' ? bx(k.base, 'woodPainted', x - 0.06, x + 0.06, y - 0.5, y + h + 0.12, -0.12, 0.01, 0x8a6034, 'flrkt') : pillar(k, rng, x, y, h + 0.12, pw, ...colors, lamps); };
    let cur = -L / 2 + pw / 2;
    post(cur);
    const fill = (a: number, b: number) => {
      const n = Math.max(1, Math.round((b - a) / 2.7)), st = (b - a) / n;
      for (let j = 0; j < n; j++) {
        const x0 = a + j * st + pw / 2, x1 = a + (j + 1) * st - pw / 2, y = Math.max(segGround(s, g, x0), segGround(s, g, x1));
        run(k, rng, lk, kind, x0, x1, y, h, pattern);
        if (j < n - 1) post(a + (j + 1) * st);
      }
    };
    for (const q of list) {
      const a = Math.max(cur, q.x - q.w / 2 - pw / 2), b = Math.min(L / 2 - pw / 2, q.x + q.w / 2 + pw / 2);
      if (b - a < 0.6) continue;
      if (a - cur > pw * 0.9) { fill(cur, a); post(a); }
      const y = segGround(s, g, (a + b) / 2) + 0.05, a1 = (a - cur > pw * 0.9 ? a : cur) + pw / 2;
      if (kind === 'picket') { run(k, rng, lk, kind, a1, b - pw / 2, y, h - 0.05, pattern); rod(k.det, 'woodPainted', a1, y + 0.3, b - pw / 2, y + h - 0.2, 0, 0.045, 0.03, lk.accent); }
      else gate(k, a1 + 0.02, b - pw / 2 - 0.02, y, y + h + (kind === 'baluster' ? 0.1 : 0.05), -0.06, lk, pattern, q.w > 2 ? rng.pick([0, 0.9, h * 0.6]) : rng.pick([0, 0.8]));
      post(b);
      cur = b;
    }
    if (L / 2 - pw / 2 - cur > 0.2) { fill(cur, L / 2 - pw / 2); post(L / 2 - pw / 2); }
    const base = s.lo - 0.5;
    k.solid(0, base, -0.09, L, s.fhi + h + 0.16 - base, 0.2);
    if (kind !== 'solid' && L > 5) for (let j = 0, n = rng.int(0, 2); j < n; j++) { const x = rng.range(-L / 2 + 0.5, L / 2 - 0.5); if (!list.some((q) => Math.abs(q.x - x) < q.w / 2 + 0.3)) plant(k, rng, x, segGround(s, g, x), -0.5, rng.range(1, 1.7)); }
    k.pop();
  });
}
