/** Bake recipes for walls and roofs. Alpha is the vertex-tint mask: 1 = painted, 0 = bare substrate. v runs upwards. */
import type { Recipe } from './bake';

/** Hollow clay block courses ("tijolo baiano", 20 cm module): ribbed faces, sloppy mortar. Shared by brick and plasterOld. */
const BRICK = /* glsl */ `
void bricks(vec2 t, vec2 n, inout S s) {
  vec2 g = t * n;
  float row = floor(g.y);
  g.x += 0.5 * mod(row, 2.0);
  vec2 id = wr(floor(g), n), q = fract(g);
  vec3 r = h3(id, 71.0), r2 = h3(id, 72.0);
  float fi = fb(t, n * 7.0, 3, 73.0), md = fb(t, n * 1.0, 4, 74.0);
  vec2 e2 = (0.5 - abs(q - 0.5)) * 0.2;
  float e = min(e2.x - 0.003 * r2.x, e2.y - 0.003 * r2.y) + md * 0.009 + fi * 0.004;
  float br = ss(0.0075, 0.0115, e);
  float rib = abs(fract(q.y * 7.0 + 0.5) - 0.5) * 2.0;
  float groove = ss(0.42, 0.08, rib) * ss(0.012, 0.02, e2.x);
  vec3 c = mix(C(0xc2653a), C(0xd8854f), r.x);
  c = mix(c, C(0xa04f30), step(0.92, r.y) * 0.65);
  c = mix(c, C(0xdda273), step(r.y, 0.12) * 0.5);
  c *= 1.0 + fi * 0.45 + md * 0.35;
  c *= 1.0 - 0.4 * groove;
  float smear = ss(0.12, 0.26, md + 0.25 * ss(0.035, 0.0, e) - 0.07);
  vec3 mo = mix(C(0x968c7d), C(0xbab0a0), ss(-0.3, 0.3, md + fi)) * (1.0 + fi * 0.4);
  float m = max(1.0 - br, smear * 0.85);
  s.c = mix(c, mo, m);
  s.h = mix(-0.0022 * groove + 0.004 + dot(q - 0.5, r2.xy - 0.5) * 0.007, 0.001 + 0.007 * ss(-0.1, 0.3, md) + fi * 0.002, 1.0 - br) + smear * 0.002 * br;
  s.r = 0.94;
}
`;

/** Painted stucco: neutral white with hand-trowelled relief so any tint reads true. */
export const plaster: Recipe = {
  size: [4, 4], px: 1024, bump: 1.5, ao: 0.5,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  vec2 w = fb2(t, vec2(4), 3, 1.0);
  float tr = fb(t + w * 0.09, vec2(7, 11), 4, 3.0);
  float arc = fb(t + w * 0.16, vec2(26, 40), 3, 4.0);
  float fi = fb(t, vec2(150), 3, 5.0), lo = fb(t, vec2(2), 4, 6.0);
  vec3 c = C(0xf3f0ea) * (1.0 + tr * 0.1 + arc * 0.05 + fi * 0.1 + lo * 0.08);
  V k = vor(t * 3.0 + fb2(t, vec2(7), 4, 8.0) * 0.5, vec2(3), 0.95, 9.0);
  float cr = ss(0.005, 0.0015, k.e) * ss(0.0, 0.2, fb(t, vec2(2), 2, 10.0));
  c *= 1.0 - 0.26 * cr;
  V v = vor(t * 34.0, vec2(34), 1.0, 11.0);
  float pock = ss(0.16, 0.08, v.d) * step(0.93, h3(v.id, 12.0).x);
  c *= 1.0 - 0.18 * pock;
  s.c = c;
  s.h = tr * 0.0042 + arc * 0.0016 + fi * 0.0005 - cr * 0.002 - pock * 0.0015;
  s.r = 0.86 + tr * 0.1;
}`,
};

/** Humid-tropics facade: tinted paint flaking off an older coat, cement render and, where it is worst, the brick. */
export const plasterOld: Recipe = {
  size: [4, 4], px: 1024, bump: 1.2, ao: 1,
  glsl: BRICK + /* glsl */ `
void surf(vec2 t, inout S s) {
  vec2 w = fb2(t, vec2(4), 3, 1.0);
  float tr = fb(t + w * 0.09, vec2(7, 11), 4, 3.0), fi = fb(t, vec2(130), 3, 5.0), lo = fb(t, vec2(2), 4, 6.0), md = fb(t, vec2(18), 4, 7.0);
  float f = fb(t + w * 0.05, vec2(3), 3, 8.0) + fb(t, vec2(17), 4, 9.0) * 0.36;

  vec3 paint = C(0xefeae0) * (1.0 + tr * 0.12 + lo * 0.2 + fi * 0.12);
  float mould = ss(0.02, 0.3, fb(t, vec2(3), 4, 14.0) + md * 0.4);
  paint = mix(paint, paint * C(0xb3ae98), mould * 0.6);
  V k = vor(t * 11.0 + fb2(t, vec2(14), 3, 10.0) * 0.8, vec2(11), 0.95, 11.0);
  float cr = ss(0.02, 0.006, k.e) * ss(0.0, 0.12, f);
  paint *= 1.0 - 0.5 * cr;

  vec3 coat = C(0xd3c4a2) * (1.0 + md * 0.35);
  vec3 cement = mix(C(0x8f8474), C(0xb1a593), ss(-0.25, 0.25, md + lo)) * (1.0 + fi * 0.5);

  float curl = ss(0.09, 0.148, f);
  float a = ss(0.153, 0.157, f), b = ss(0.17, 0.176, f + md * 0.03), d = ss(0.31, 0.325, f + fi * 0.03);
  float ph = tr * 0.0035 + fi * 0.0005 + 0.0045 + curl * 0.0022 - cr * 0.002;
  s.c = mix(paint * (1.0 + 0.08 * curl), coat, a);
  s.c = mix(s.c, cement, b);
  s.h = mix(mix(ph, 0.0028, a), md * 0.0025 + fi * 0.001, b);
  s.r = mix(0.86, 0.95, a);
  s.a = mix(mix(1.0, 0.3, a), 0.0, b);
  S o = s;
  bricks(t, vec2(20), o);
  s.c = mix(s.c, o.c * 0.92, d);
  s.h = mix(s.h, o.h - 0.012, d);
  s.a = mix(s.a, 0.0, d);
}`,
};

/** 20 x 20 blocks, so shuffled courses do not repeat the same mortar smears within one wall. */
export const brick: Recipe = {
  size: [4, 4], px: 1024, bump: 1, ao: 1,
  glsl: BRICK + /* glsl */ `
void surf(vec2 t, inout S s) {
  bricks(t, vec2(20), s);
}`,
};

/** Small glazed ceramic tiles, 10 cm, each with its own tone and tilt so the wall glitters unevenly. */
export const tileWall: Recipe = {
  size: [1, 1], px: 512, bump: 1, ao: 0.7,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  vec2 g = t * 10.0, id = floor(g), q = g - id;
  vec3 r = h3(id, 1.0), r2 = h3(id, 2.0);
  float fi = fb(t, vec2(60), 3, 3.0), md = fb(t, vec2(6), 4, 4.0);
  float e = -rbox((q - 0.5) * 0.1, vec2(0.0478), 0.004);
  float in_ = ss(0.0, 0.0012, e);
  vec3 c = C(0xf5f3ee) * (0.92 + 0.08 * r.x + md * 0.06);
  c = mix(c, c * C(0xf3f0e6), step(0.92, r.y));
  c *= 0.86 + 0.14 * ss(0.0, 0.007, e);
  vec3 gr = mix(C(0x6f675b), C(0xaaa191), ss(-0.25, 0.25, md)) * (1.0 + fi * 0.4);
  s.c = mix(gr, c, in_);
  s.h = in_ * (0.0016 + 0.0009 * ss(0.0, 0.01, e)) + dot(q - 0.5, r2.xy - 0.5) * 0.0026 * in_;
  s.r = mix(0.92, 0.17 + 0.1 * r.z + max(0.0, md) * 0.25, in_);
  s.a = mix(0.15, 1.0, in_);
}`,
};

/** Wood grain running along u, bent around knots. x: grain tone, y: knot core, z: end-to-end tone drift. */
const WOOD = /* glsl */ `
vec3 grain(vec2 t, float row, float rows, vec2 per, float seed) {
  float k = 0.0, bend = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 r = h3(vec2(row, i), seed);
    vec2 d = wd(t, vec2(r.x, (row + 0.25 + 0.5 * r.y) / rows)) * uM;
    float R = 0.004 + 0.022 * r.z;
    float l = length(d * vec2(0.45, 1.0));
    if (r.z > 0.58) {
      k = max(k, ss(R, R * 0.7, l));
      bend += sign(d.y) * R * 0.9 * exp(-l * l / (R * R * 5.0));
    }
  }
  float y = t.y - bend / uM.y + fb(t, vec2(3.0, rows * 0.5), 3, seed + 3.0) * 0.012;
  float a = fb(vec2(t.x + row * 0.37, y), per, 4, seed + 5.0);
  float b = fb(vec2(t.x + row * 0.61, y), per * vec2(3.0, 3.0), 2, seed + 6.0);
  return vec3(a + b * 0.5, k, fb(vec2(t.x + row * 0.29, t.y), vec2(3.0, rows), 2, seed + 8.0));
}
`;

/** Raw weathered boards, 20 cm, silvered by sun and rain, gaps between them. */
export const woodPlank: Recipe = {
  size: [3, 2], px: 512, bump: 1, ao: 1.1,
  glsl: WOOD + /* glsl */ `
void surf(vec2 t, inout S s) {
  float row = floor(t.y * 10.0), q = t.y * 10.0 - row;
  vec3 r = h3(vec2(row, 0), 1.0), r2 = h3(vec2(row, 1), 1.0);
  vec3 g = grain(t, row, 10.0, vec2(4, 190), 20.0);
  float fi = fb(t, vec2(60, 200), 2, 2.0);
  float jx = abs(wd(t, vec2(r.x, 0)).x) * uM.x;
  float ev = min(q, 1.0 - q) * 0.2 + g.z * 0.004;
  float e = min(ev, jx + 0.002);
  vec3 c = mix(C(0x7d5e42), C(0xa9835a), r.y);
  c = mix(c, C(0x9c9181), r.z * 0.55 + ss(-0.05, 0.3, g.z) * 0.3);
  c = mix(c, C(0x6a4327), step(0.85, r2.x) * 0.55);
  c *= 1.0 + g.x * 1.15 + fi * 0.25;
  c = mix(c, C(0x4a2d1a), g.y * 0.8);
  c *= 0.78 + 0.22 * ss(0.0, 0.03, ev);
  float gap = ss(0.0055, 0.0025, e);

  vec2 nq = vec2(jx - 0.045, (q - (q > 0.5 ? 0.77 : 0.23)) * 0.2);
  float nail = ss(0.0065, 0.004, length(nq));
  float rs = ss(0.016, 0.003, abs(nq.x)) * ss(-0.045, 0.0, nq.y) * step(nq.y, 0.003);
  c = mix(c, c * C(0x8a5a3c), rs * 0.5);
  c = mix(c, C(0x33241b), nail * 0.9);
  s.c = mix(c, C(0x150d07), gap * 0.95);
  s.h = 0.012 + g.x * 0.0035 - g.y * 0.001 + (r2.y - 0.5) * 0.007 * (q - 0.5) + r2.z * 0.004 - gap * 0.014 - ss(0.012, 0.0, ev) * 0.003;
  s.r = 0.9;
  s.a = 1.0 - gap * 0.8;
}`,
};

/** Painted lapped clapboard, 16 cm exposure. Chips along the edges show bare wood, which ignores the tint. */
export const woodPainted: Recipe = {
  size: [3.2, 1.92], px: 512, bump: 1, ao: 1.2,
  glsl: WOOD + /* glsl */ `
void surf(vec2 t, inout S s) {
  float row = floor(t.y * 12.0), q = t.y * 12.0 - row;
  vec3 r = h3(vec2(row, 0), 1.0), r2 = h3(vec2(row, 1), 1.0);
  vec3 g = grain(t, row, 12.0, vec2(4, 190), 30.0);
  float jx = abs(wd(t, vec2(r.x, 0)).x) * uM.x;
  float br = fb(vec2(t.x + row * 0.21, t.y), vec2(5, 260), 3, 2.0), lo = fb(t, vec2(3, 2), 4, 3.0);
  vec3 paint = C(0xf2eee5) * (0.95 + 0.08 * r.y) * (1.0 + br * 0.16 + lo * 0.12 + g.x * 0.12);
  vec3 wood = mix(C(0x8b6846), C(0xa58c70), r.z) * (1.0 + g.x * 1.1);

  float edge = ss(0.14, 0.0, q) * 0.13 + ss(0.06, 0.0, jx) * 0.14;
  float n = fb(t, vec2(7, 26), 5, 4.0) + fb(t, vec2(40, 90), 2, 5.0) * 0.25;
  float chip = ss(0.4, 0.415, n + edge + step(0.75, r2.x) * 0.06 + max(0.0, lo) * 0.2);
  float dirt = ss(0.7, 1.0, q) * (0.5 + lo);
  s.c = mix(paint, wood, chip);
  s.c = mix(s.c, s.c * C(0xa39781), clamp(dirt, 0.0, 1.0) * 0.5);

  float lip = ss(0.965, 0.985, q);
  float jt = ss(0.004, 0.0015, jx);
  s.c = mix(s.c, C(0x2a231c), max(lip * 0.85, jt * 0.85));
  s.h = 0.014 * (1.0 - q) + g.x * 0.0012 + br * 0.0006 - chip * 0.0013 - jt * 0.006 - lip * 0.004;
  s.r = mix(0.62, 0.92, chip);
  s.a = (1.0 - chip) * (1.0 - 0.7 * max(lip, jt));
}`,
};

/** Boardwalk: grey hardwood planks along u, 15 cm, open gaps, nail pairs over the joists every 80 cm. */
export const woodDeck: Recipe = {
  size: [2.4, 2.4], px: 512, bump: 1, ao: 1.2,
  glsl: WOOD + /* glsl */ `
void surf(vec2 t, inout S s) {
  float row = floor(t.y * 16.0), q = t.y * 16.0 - row;
  vec3 r = h3(vec2(row, 0), 1.0), r2 = h3(vec2(row, 1), 1.0);
  vec3 g = grain(t, row, 16.0, vec2(4, 230), 40.0);
  float joist = (floor(r.x * 3.0) + 0.5) / 3.0;
  float jx = abs(wd(t, vec2(joist, 0)).x) * uM.x;
  float ev = min(q, 1.0 - q) * 0.15 + g.z * 0.003;
  float lo = fb(t, vec2(3), 4, 2.0);
  vec3 c = mix(C(0x7f7464), C(0xada08a), r.y);
  c = mix(c, C(0x8f6f50), r.z * r.z * 0.6);
  c *= 1.0 + g.x * 1.1 + lo * 0.3;
  c = mix(c, C(0x4a3a2a), g.y * 0.75);
  c = mix(c, C(0x6a7040), ss(0.05, 0.35, lo) * ss(0.05, 0.0, ev) * 0.6);
  c *= 0.75 + 0.25 * ss(0.0, 0.025, ev);
  float gap = max(ss(0.0085, 0.005, ev), ss(0.004, 0.002, jx));
  float nx = abs(fract(t.x * 3.0) - 0.5) / 3.0 * uM.x;
  nx = jx < 0.1 ? jx - 0.022 : nx;
  float nd = length(vec2(nx, (abs(q - 0.5) - 0.24) * 0.15));
  float nail = ss(0.0062, 0.004, nd);
  c = mix(c, c * C(0x7a5238), ss(0.03, 0.006, nd) * 0.55);
  c = mix(c, C(0x2c2622), nail * 0.9);
  s.c = mix(c, C(0x0d0906), gap);
  s.h = 0.012 + g.x * 0.003 + (r2.y - 0.5) * 0.008 * (q - 0.5) + r2.z * 0.004 - gap * 0.02 - ss(0.014, 0.0, ev) * 0.003;
  s.r = 0.88;
  s.a = 0.55 + g.x * 0.5 - gap * 0.5;
}`,
};

/** Clay barrel tiles ("capa e canal"): 20 cm columns, 40 cm courses, the lower end of each cover riding over the next. */
export const roofTile: Recipe = {
  size: [2, 2], px: 1024, bump: 0.95, ao: 1,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float col = floor(t.x * 10.0), q = t.x * 10.0 - col;
  float jit = (h3(vec2(col, 0), 1.0).x - 0.5) * 0.09;
  float cx = (q - 0.33) / 0.33;
  bool cover = abs(cx) < 1.0;
  float y = t.y * 5.0 + (cover ? jit : 0.5 - jit);
  float row = floor(y), f = y - row;
  vec2 id = vec2(col + (cover ? 0.0 : 10.0), wr(vec2(row), vec2(5)).x);
  vec3 r = h3(id, 2.0), r2 = h3(id, 3.0);
  float md = fb(t, vec2(14), 4, 4.0), fi = fb(t, vec2(90), 3, 5.0), lo = fb(t, vec2(3), 4, 6.0);

  float cap = sqrt(max(0.0, 1.0 - cx * cx));
  float vx = (q - 0.83) / 0.17;
  float h = cover ? 0.012 + 0.05 * cap : 0.012 * vx * vx;
  h += (1.0 - f) * (cover ? 0.017 : 0.009);
  float lipShade = ss(0.86, 1.0, f);

  vec3 c = mix(C(0xbd6236), C(0xdc8a52), r.x);
  c = mix(c, C(0xe6b083), step(0.84, r.y) * 0.75);
  c = mix(c, C(0x96503a), step(r.y, 0.18) * 0.7);
  c *= 1.0 + md * 0.45 + fi * 0.35;
  c *= cover ? 0.86 + 0.2 * cap : 0.62;
  float soot = ss(-0.05, 0.3, lo + md * 0.5 + r2.x * 0.2 - 0.1);
  c = mix(c, C(0x4a3b30), soot * (cover ? 0.34 : 0.55));
  float moss = ss(0.1, 0.24, fb(t, vec2(8), 4, 7.0) + (cover ? 0.0 : 0.07) + 0.08 * (1.0 - f));
  c = mix(c, mix(C(0x4d5526), C(0x8a8f4a), 0.5 + fi), moss * 0.7);
  V v = vor(t * 40.0, vec2(40), 1.0, 8.0);
  float lich = ss(0.32, 0.22, v.d + md * 0.4) * step(0.9, h3(v.id, 9.0).x);
  c = mix(c, C(0xb9b59c), lich * 0.55);
  c *= 1.0 - 0.72 * lipShade * lipShade;
  c = mix(c, c * 1.22, ss(0.05, 0.0, f) * (cover ? 1.0 : 0.0));
  s.c = c;
  s.h = h + md * 0.002 + moss * 0.002;
  s.r = 0.88;
  s.m = 1.0 - 0.45 * lipShade - (cover ? 0.0 : 0.25);
  s.a = 1.0 - moss * 0.6;
}`,
};

/** Corrugated galvanised sheets, ridges along v: dull spangle, screws on the crests, rust bleeding from laps and holes. */
export const zinc: Recipe = {
  size: [2.28, 4.5], px: 1024, metal: true, bump: 1, ao: 0.8,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float col = floor(t.x * 2.0), qx = t.x * 2.0 - col;
  float y = t.y * 2.0 + (h3(vec2(col, 0), 1.0).x - 0.5) * 0.04;
  float row = floor(y), f = y - row;
  vec2 id = vec2(col, wr(vec2(row), vec2(2)).x);
  vec3 r = h3(id, 2.0);
  float lo = fb(t, vec2(2, 3), 4, 3.0), md = fb(t, vec2(12, 20), 4, 4.0), fi = fb(t, vec2(90, 140), 3, 5.0);
  float ph = t.x * 30.0, wv = 0.5 + 0.5 * cos(TAU * ph);

  float sp = h3(vor(t * vec2(70, 138), vec2(70, 138), 1.0, 6.0).id, 7.0).x;
  vec3 c = mix(C(0xa9b0b3), C(0xd2d7d8), r.x) * (0.94 + 0.12 * sp) * (1.0 + lo * 0.35 + md * 0.25);
  float dull = ss(-0.1, 0.3, lo + md * 0.6);
  c = mix(c, C(0x9b9c98), dull * 0.55);
  float me = mix(0.82, 0.5, dull), ro = mix(0.4, 0.62, dull) + sp * 0.05;

  float st = fb(vec2(t.x, t.y), vec2(60, 3), 3, 8.0);
  float lap = ss(0.42, 0.0, 1.0 - f) * 0.25 + ss(0.05, 0.0, f) * 0.22;
  float ed = ss(0.05, 0.0, min(qx, 1.0 - qx)) * 0.1;

  float rid = floor(ph + 0.5), sy = t.y * 6.0;
  float on = step(0.5, 1.0 - mod(rid, 3.0));
  vec2 sq = vec2((ph - rid) / 30.0 * uM.x, (fract(sy) - 0.5) / 6.0 * uM.y);
  float sd = length(sq) + (1.0 - on);
  float hr = h3(wr(vec2(rid, floor(sy)), vec2(30, 6)), 9.0).x;
  float drip = on * ss(0.022, 0.004, abs(sq.x + st * 0.02)) * ss(-0.36 * hr - 0.02, 0.0, sq.y) * step(sq.y, 0.004) * step(0.5, hr);
  float bleed = max(drip * 0.42, ss(0.045, 0.012, sd) * 0.4 * step(0.35, hr));
  float n = lo * 0.45 + st * 0.75 + md * 0.35 + lap + ed + bleed;
  float rust = ss(0.23, 0.36, n);
  vec3 rc = mix(C(0xa8602f), C(0x6a3219), ss(0.28, 0.5, n + fi * 0.5)) * (1.0 + fi * 0.5);
  c = mix(c, c * C(0xd8b48c), ss(0.1, 0.25, n) * 0.6);
  c = mix(c, rc, rust * 0.92);
  float sc = ss(0.012, 0.009, sd);
  c = mix(c, C(0x7f7f7c), sc);
  c *= 0.74 + 0.26 * wv;
  c *= 1.0 - 0.45 * ss(0.985, 1.0, f);

  s.c = c;
  s.h = 0.0095 * wv + (1.0 - f) * 0.006 + ss(0.055, 0.045, qx) * 0.002 + sc * 0.004 + md * 0.0006;
  s.r = mix(ro, 0.92, rust);
  s.m = me * (1.0 - rust * 0.95);
  s.a = 1.0 - rust * 0.9;
}`,
};

/** Layered palm thatch: ragged courses of straw hanging down the slope. */
export const thatch: Recipe = {
  size: [2, 2], px: 1024, bump: 0.75, ao: 1.3,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  vec3 c = C(0x5b4326);
  float h = -0.03;
  for (int L = 0; L < 4; L++) {
    float fl = float(L), n = 74.0 + 13.0 * fl;
    float lean = fb(t, vec2(4, 6), 2, 1.0 + fl) * 0.045 + (fl - 1.5) * 0.004;
    float sx = (t.x + lean) * n, i = floor(sx);
    vec3 r = h3(wr(vec2(i, 0), vec2(n)), 5.0 + fl);
    float y = t.y * 6.0 + 0.25 * fl + (r.x - 0.5) * 0.4 + fb(t, vec2(7, 1), 3, 27.0 + fl) * 0.35;
    float row = floor(y), f = y - row;
    vec3 k = h3(wr(vec2(i, row), vec2(n, 6)), 9.0 + fl);
    float a = abs(fract(sx) - 0.5 + (k.x - 0.5) * 0.3 * f) * 2.0;
    float w = (0.35 + 0.4 * k.y) * (0.45 + 0.55 * ss(0.0, 0.12, f));
    float hh = (1.0 - f) * 0.05 + (1.0 - a * a) * 0.006 + k.z * 0.006;
    if (a < w && hh > h) {
      h = hh;
      c = mix(C(0xb8935a), C(0xead09a), k.z);
      c = mix(c, C(0x9a8762), step(0.8, k.x) * 0.6);
      c *= mix(1.06, 0.5, f * f) * (0.78 + 0.22 * (1.0 - a / w));
    }
  }
  float lo = fb(t, vec2(3), 4, 11.0);
  s.c = mix(c, c * C(0xa8a58c), ss(-0.1, 0.3, lo) * 0.6);
  s.h = h;
  s.r = 0.95;
}`,
};
