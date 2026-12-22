/** Top-down debug view of the city plan. */
import { Layout, lotCorners } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

const cv = document.querySelector('canvas')!;
const g = cv.getContext('2d')!;
cv.width = innerWidth;
cv.height = innerHeight;
const t0 = performance.now();
const L = new Layout();
const ms = performance.now() - t0;
const S = Math.min(innerWidth / 1140, innerHeight / 910);
const X = (x: number) => (x + 580) * S;
const Z = (z: number) => (z + 70) * S;
for (let px = 0; px < cv.width; px += 3) for (let py = 0; py < cv.height; py += 3) {
  const h = terrainHeight(px / S - 580, py / S - 70);
  g.fillStyle = h < 0 ? `rgb(120,95,60)` : `hsl(${100 - h * 3},35%,${14 + h * 3.2}%)`;
  g.fillRect(px, py, 3, 3);
}
const path = (p: [number, number][], close = true) => { g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); if (close) g.closePath(); };
for (const e of L.edges) { path(e.pts, false); g.lineWidth = e.width * S; g.strokeStyle = e.surface === 'dirt' ? '#a5602f' : e.surface === 'wood' ? '#c9a36a' : '#555'; g.lineCap = 'round'; g.stroke(); }
for (const b of L.blocks) { path(b.curb); g.fillStyle = '#b9b4a8'; g.fill(); path(b.inner); g.fillStyle = b.kind === 'landmark' ? '#8a8' : b.kind === 'park' ? '#5b5' : '#776a50'; g.fill(); }
for (const l of L.lots) { path(lotCorners(l)); g.fillStyle = l.kind === 'vacant' ? '#442' : l.team === 'garantido' ? (l.kind === 'shop' ? '#f77' : '#c33') : l.kind === 'shop' ? '#7af' : '#36c'; g.fill(); g.lineWidth = 0.5; g.strokeStyle = '#000'; g.stroke(); }
for (const t of L.trees) { g.fillStyle = t.kind === 'palm' ? '#3f8' : '#1a5'; g.beginPath(); g.arc(X(t.x), Z(t.z), 2 * S, 0, 7); g.fill(); }
for (const p of L.poles) { g.fillStyle = '#ff0'; g.fillRect(X(p.x) - 1, Z(p.z) - 1, 2, 2); }
for (const h of L.hails) { g.fillStyle = '#f0f'; g.fillRect(X(h.px) - 1.5, Z(h.pz) - 1.5, 3, 3); }
for (const p of L.places) {
  path(lotCorners({ x: p.x + Math.sin(p.heading) * p.d / 2, z: p.z + Math.cos(p.heading) * p.d / 2, heading: p.heading, width: p.w, depth: p.d }));
  g.fillStyle = '#fc3c'; g.fill(); g.strokeStyle = '#000'; g.stroke();
  g.fillStyle = '#fff'; g.font = '9px sans-serif'; g.fillText(p.name, X(p.x) - 28, Z(p.z));
  g.fillStyle = '#0ff'; g.beginPath(); g.arc(X(p.stop.x), Z(p.stop.z), 3, 0, 7); g.fill();
  g.strokeStyle = '#0ff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(p.stop.x), Z(p.stop.z)); g.lineTo(X(p.stop.x + Math.sin(p.stop.heading) * 9), Z(p.stop.z + Math.cos(p.stop.heading) * 9)); g.stroke();
}
const r = L.route(L.place('oficina').stop.x, L.place('oficina').stop.z, L.place('cantagalo').stop.x, L.place('cantagalo').stop.z);
path(r.points.map((p) => [p.x, p.z]), false); g.strokeStyle = '#0f0'; g.lineWidth = 2; g.stroke();
(window as any).__info = { ms, nodes: L.nodes.length, edges: L.edges.length, blocks: L.blocks.length, lots: L.lots.length, trees: L.trees.length, poles: L.poles.length, hails: L.hails.length, route: r.length, kinds: L.lots.reduce((a: any, l) => ((a[l.kind] = (a[l.kind] || 0) + 1), a), {}) };
(window as any).__ready = true;
