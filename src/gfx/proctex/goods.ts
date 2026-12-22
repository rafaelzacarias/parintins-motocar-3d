/** Bake recipes for hard and soft goods. Alpha is the vertex-tint mask. */
import type { Recipe } from './bake';

/** Worn mill-finish steel: long scratches, thumbed smudges. */
export const metal: Recipe = {
  size: [1, 1], px: 512, metal: true, bump: 1, ao: 0.3,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 5, 1.0), br = fb(t, vec2(3, 180), 3, 2.0), sc = fb(t + fb2(t, vec2(3), 2, 3.0) * 0.1, vec2(120, 3), 2, 4.0);
  float scr = ss(0.3, 0.36, sc);
  s.c = C(0xbfc3c7) * (1.0 + br * 0.2 + lo * 0.16) * (1.0 + 0.14 * scr);
  float grime = ss(0.12, 0.4, lo);
  s.c = mix(s.c, C(0x9a9084), grime * 0.3);
  s.h = br * 0.0002 - scr * 0.0001;
  s.r = 0.36 + lo * 0.16 + br * 0.08 + grime * 0.12;
  s.m = 0.96 - grime * 0.12;
}`,
};

/** Enamelled steel: neutral paint, faint orange peel, a few chips ringed with primer and rust. */
export const metalPaint: Recipe = {
  size: [1.5, 1.5], px: 512, metal: true, bump: 1, ao: 0.6,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 4, 1.0), md = fb(t, vec2(17), 5, 2.0), fi = fb(t, vec2(80), 2, 3.0);
  vec3 c = C(0xf4f2ee) * (1.0 + lo * 0.1 + fi * 0.04);
  float n = md + ss(-0.05, 0.3, lo) * 0.14;
  float ring = ss(0.465, 0.485, n), chip = ss(0.495, 0.51, n);
  float halo = ss(0.4, 0.48, n);
  c = mix(c, c * C(0xe0c4a4), halo * 0.5);
  c = mix(c, C(0x8c3f24), ring);
  c = mix(c, mix(C(0x5d4437), C(0x8b8580), ss(-0.1, 0.2, fi)), chip);
  float sc = ss(0.34, 0.38, fb(t + fb2(t, vec2(4), 2, 5.0) * 0.12, vec2(90, 3), 2, 6.0)) * ss(0.0, 0.2, lo);
  c *= 1.0 - 0.22 * sc;
  s.c = c;
  s.h = fi * 0.00012 - ring * 0.0004 - chip * 0.0003;
  s.r = mix(0.4 + lo * 0.12 + sc * 0.2, 0.8, ring);
  s.m = chip * 0.45;
  s.a = 1.0 - ring;
}`,
};

/** Flaking rust. */
export const rust: Recipe = {
  size: [1.5, 1.5], px: 512, metal: true, bump: 1.2, ao: 1,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 5, 1.0), md = fb(t, vec2(14), 4, 2.0), fi = fb(t, vec2(80), 3, 3.0);
  vec3 c = mix(C(0x74432b), C(0x9c5f3a), ss(-0.35, 0.3, lo + md * 0.6));
  c = mix(c, C(0xb87a48), ss(0.08, 0.4, md + fi * 0.6) * 0.45);
  c *= 1.0 + fi * 0.5;
  float bare = ss(0.24, 0.3, lo + md * 0.4);
  c = mix(c, C(0x77706a), bare * 0.6);
  s.c = c;
  s.h = md * 0.0016 + fi * 0.0012 - bare * 0.001;
  s.r = 0.9 - bare * 0.25;
  s.m = 0.08 + bare * 0.55;
}`,
};

/** Plain weave, threads 5 mm; also used by flags and awnings. */
export const fabric: Recipe = {
  size: [0.32, 0.32], px: 512, bump: 0.5, ao: 0.5,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  vec2 g = t * 64.0, id = floor(g), q = (g - id) * 2.0 - 1.0;
  float over = mod(id.x + id.y, 2.0);
  float a = over > 0.5 ? q.y : q.x, l = over > 0.5 ? q.x : q.y;
  float th = sqrt(max(0.0, 1.0 - a * a)) * (0.72 + 0.28 * cos(l * 1.57));
  float tone = h3(over > 0.5 ? vec2(0, id.y) : vec2(id.x, 1), 1.0).x;
  float lo = fb(t, vec2(4), 3, 2.0);
  s.c = C(0xf5f2ec) * (0.74 + 0.26 * th) * (0.95 + 0.07 * tone) * (1.0 + lo * 0.08);
  s.h = th * 0.0011;
  s.r = 0.93;
}`,
};

/** Dark pebbled hide with rubbed highlights. */
export const leather: Recipe = {
  size: [0.4, 0.4], px: 256, bump: 1, ao: 1,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  V v = vor(t * 48.0 + fb2(t, vec2(12), 2, 1.0), vec2(48), 0.95, 2.0);
  float lo = fb(t, vec2(4), 4, 3.0), p = ss(0.0, 0.22, v.e);
  s.c = mix(C(0x181310), C(0x2f2621), p) * (1.0 + 0.5 * lo);
  s.h = p * 0.0004 + lo * 0.0008;
  s.r = 0.64 - 0.12 * ss(0.0, 0.3, lo) + 0.15 * (1.0 - p);
}`,
};

/** Three-strand laid rope: u around, v along. */
export const rope: Recipe = {
  size: [0.12, 0.12], px: 256, bump: 0.8, ao: 1,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float g = (t.x + t.y) * 4.0, i = floor(g), q = (g - i) * 2.0 - 1.0;
  float fi = fb(vec2(t.x - t.y * 2.0, t.x + t.y), vec2(6, 40), 3, 1.0);
  float st = sqrt(max(0.0, 1.0 - q * q));
  s.c = mix(C(0x6f5330), C(0xdcc48f), st) * (1.0 + fi * 0.7);
  s.h = st * 0.004 + fi * 0.0008;
  s.r = 0.95;
}`,
};

/** Shipping carton: faint flutes, scuffs, a water stain or two. */
export const cardboard: Recipe = {
  size: [1, 1], px: 512, bump: 1, ao: 0.5,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 4, 1.0), md = fb(t, vec2(14), 4, 2.0), fi = fb(t, vec2(140, 60), 2, 3.0);
  float fl = sin(TAU * t.x * 110.0);
  vec3 c = C(0xb99468) * (1.0 + lo * 0.2 + md * 0.14 + fi * 0.22 + fl * 0.025);
  float sf = ss(0.2, 0.32, md + fi * 0.3);
  c = mix(c, C(0xcbaa80), sf * 0.35);
  float w = fb(t, vec2(2), 4, 4.0);
  c *= 1.0 - 0.12 * ss(0.1, 0.13, w) * ss(0.4, 0.13, w) - 0.1 * ss(0.12, 0.3, w);
  s.c = c;
  s.h = fl * 0.00012 + md * 0.0006 + lo * 0.001;
  s.r = 0.93;
}`,
};
