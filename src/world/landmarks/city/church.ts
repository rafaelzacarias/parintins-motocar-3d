import type { Site } from './site';

/** São José Operário on Av. Nações Unidas, dressed in white and gold for the Festa do Carmo. */
export function buildSaoJose(s: Site) {
  const { a, d } = s;
  const cream = 0xfff1cb, white = 0xfffaf0, green = 0x24695f, gold = 0xffbc24, tile = 0xb75033;
  const floor = s.g(0, 6);
  s.pad('concrete', -10, -10, 10, 10, 0.02, { tint: () => 0xe6c9a0 });
  s.block(a, 'plaster', -1, floor - 0.65, -1.5, 14, 7.35, 15, { color: cream });
  a.gable('roofTile', -1, floor + 6.7, -1.5, 14, 3, 15, { alongZ: true, color: tile, end: 'plaster', endColor: cream });
  a.box('plaster', -1, floor + 6.4, 6.05, 14.4, 0.32, 0.32, { color: green });
  for (const x of [-6, -1, 4]) {
    const r = x === -1 ? 1.48 : 0.95;
    for (const [extra, color] of [[0.24, green], [0.12, white], [0, 0x623420]]) {
      const z = 6.18 - extra * 0.5;
      d.box('plaster', x, floor, z, 2 * (r + extra), 3.1, 0.07, { color });
      const arch = (t: number): [number, number, number] => [x + (r + extra) * Math.cos(t), floor + 3.1 + (r + extra) * Math.sin(t), z + 0.035];
      for (let i = 0; i < 12; i++) d.triangle('plaster', [x, floor + 3.1, z + 0.035], arch(i * Math.PI / 12), arch((i + 1) * Math.PI / 12), { color });
    }
    d.box('metalPaint', x, floor, 6.23, 0.055, 3.1 + r, 0.03, { color: gold });
    for (const side of [-1, 1]) {
      d.box('plaster', x + side * 2, floor, 6.14, 0.36, 6.4, 0.37, { color: white });
      d.box('metalPaint', x + side * 0.18, floor + 1.32, 6.27, 0.07, 0.38, 0.1, { color: gold });
    }
  }
  d.tube('metalPaint', [-1, floor + 7.85, 6], [-1, floor + 7.85, 6.15], 0.86, 18, { color: green, caps: true });
  for (let i = 0; i < 8; i++) {
    const t = i * Math.PI / 4;
    d.sphere('lampGlow', -1 + Math.cos(t) * 0.48, floor + 7.85 + Math.sin(t) * 0.48, 6.19, 0.16, 0.16, 0.04, 6, { color: i % 2 ? gold : 0x57cbb9 });
  }
  s.sign('sao_jose', -1, floor + 5.6, 6.4, 9.2, 1.15, { glow: 0.7 });

  s.block(a, 'plaster', 7.6, floor - 0.7, 4.1, 3.2, 9.2, 3.8, { color: green });
  for (const x of [6.26, 8.94]) for (const z of [2.5, 5.7]) a.box('plaster', x, floor + 8.5, z, 0.48, 3.15, 0.48, { color: white });
  for (const y of [8.4, 11.6]) a.box('plaster', 7.6, floor + y, 4.1, 3.7, 0.32, 4.2, { color: cream });
  a.hip('roofTile', 7.6, floor + 11.9, 4.1, 3.7, 1.8, 4.2, { color: tile });
  d.cyl('metalPaint', 7.6, floor + 9.35, 4.1, 0.85, 0.38, 1.4, 12, { color: 0xc88826 });
  d.cyl('metalPaint', 7.6, floor + 10.75, 4.1, 0.08, 0.08, 1, 8, { color: green });
  d.sphere('metalPaint', 7.6, floor + 9.28, 4.1, 0.19, 0.22, 0.19, 8, { color: gold });
  a.box('plaster', 7.6, floor + 13.5, 4.1, 0.19, 2.3, 0.19, { color: white });
  a.box('plaster', 7.6, floor + 14.95, 4.1, 1.5, 0.19, 0.19, { color: white });
  for (let i = 0; i < 24; i++) {
    const x = -8 + i * 0.71, y = floor + 6.7 - Math.sin(i * Math.PI / 24) * 1.75;
    const next = floor + 6.7 - Math.sin((i + 1) * Math.PI / 24) * 1.75;
    d.triangle('metalPaint', [x, y, 7.3], [x + 0.32, y - 0.62, 7.3], [x + 0.65, next, 7.3], { color: i % 2 ? white : gold });
  }
  for (const x of [-7, 5]) {
    d.sphere('lampGlow', x, floor + 4.65, 6.5, 0.15, 0.25, 0.15, 8, { color: 0xffecae });
    s.halo(x, floor + 4.65, 6.58, 1.8);
    s.groundPool(x, 7, 3);
  }
}
