/** Bake recipes for horizontal surfaces. Alpha is the normalised height, used at runtime to collect puddles. */
import type { Recipe } from './bake';

/** Old warm-grey asphalt: aggregate, hairline and alligator cracks, tar-sealed seams. */
export const asphalt: Recipe = {
  size: [5, 5], px: 1024, bump: 1.3, ao: 0.8,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 4, 1.0), md = fb(t, vec2(16), 4, 2.0);
  V g = vor(t * 300.0, vec2(300), 1.0, 3.0);
  vec3 n = h3(g.id, 4.0);
  float st = ss(0.6, 0.25, g.d);
  vec3 c = mix(C(0x45423f), mix(C(0x625e59), C(0xaaa297), n.x * n.x), st * (0.4 + 0.6 * n.z));
  c = mix(c, C(0x8f7355), st * step(0.92, n.y) * 0.6);
  c *= 1.0 + lo * 0.55 + md * 0.4;
  s.h = st * 0.0016 * (0.4 + n.z) + lo * 0.012 + md * 0.003;
  s.r = 0.94 - st * 0.1 - ss(0.05, 0.3, lo) * 0.12;

  vec2 w = fb2(t, vec2(8), 3, 5.0);
  float bad = fb(t, vec2(2), 3, 8.0);
  float cm = ss(0.0, 0.16, bad);
  V k = vor(t * 5.0 + w * 0.55, vec2(5), 0.95, 21.0);
  float cr = ss(0.0095, 0.003, k.e - 0.003 * cm) * cm;
  V k2 = vor(t * 24.0 + w * 1.6, vec2(24), 0.9, 9.0);
  cr = max(cr, ss(0.14, 0.22, bad + 0.25 * md) * ss(0.07, 0.02, k2.e) * 0.9);
  c = mix(c, C(0x262320), cr * 0.8);
  s.h -= cr * 0.006;

  // Sealed seam: iso-line of a slow noise, divided by its gradient so the bead keeps a constant width.
  vec2 sp = t * 2.0 + w * 0.3;
  float s0 = gn(sp, vec2(2), 12.0);
  float sg = length(vec2(gn(sp + vec2(0.02, 0), vec2(2), 12.0), gn(sp + vec2(0, 0.02), vec2(2), 12.0)) - s0) / 0.02;
  float sl = abs(s0 - 0.06) / max(sg, 0.4) * 2.5;
  float sm = ss(0.03, 0.021, sl + md * 0.012) * ss(-0.12, -0.02, fb(t, vec2(3), 2, 13.0));
  c = mix(c, C(0x232123) * (1.0 + md), sm * 0.92);
  s.r = mix(s.r, 0.46, sm);
  s.h = mix(s.h, lo * 0.012 + 0.003, sm);
  s.c = c;
  s.a = 0.5 + lo * 1.2 + st * 0.08 - cr * 0.3;
}`,
};

/** Orange-red Amazon clay: compacted swirls, dusty crests, pebbles, damp hollows. */
export const dirt: Recipe = {
  size: [5, 5], px: 1024, bump: 1.25, ao: 1,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(2), 4, 1.0), md = fb(t, vec2(11), 5, 2.0), fi = fb(t, vec2(70), 4, 3.0);
  vec2 w = fb2(t, vec2(3), 3, 4.0);
  float sk = fb(t + w * 0.2, vec2(6, 22), 4, 6.0);
  float tone = lo * 0.55 + md * 0.3 + sk * 0.42;
  vec3 c = mix(C(0xa15f38), C(0xb9754a), ss(-0.28, 0.22, tone));
  c = mix(c, C(0xcb9364), ss(0.08, 0.38, tone + fi * 0.5) * 0.65);
  c = mix(c, C(0x82492d), ss(-0.12, -0.42, tone) * 0.55);
  V g = vor(t * 260.0, vec2(260), 1.0, 30.0);
  vec3 gr = h3(g.id, 31.0);
  c *= (1.0 + fi * 0.7 + md * 0.22) * (0.8 + 0.4 * gr.x);
  s.h = lo * 0.035 + md * 0.02 + sk * 0.01 + fi * 0.005 + ss(0.5, 0.2, g.d) * gr.y * 0.0018;
  s.r = 0.98;

  V k = vor(t * 17.0 + w * 2.0 + fb2(t, vec2(30), 2, 32.0) * 0.5, vec2(17), 0.95, 22.0);
  float dry = ss(0.04, 0.2, fb(t, vec2(3), 3, 23.0));
  float cr = ss(0.035, 0.008, k.e) * dry;
  c *= 1.0 - 0.5 * cr;
  s.h -= cr * 0.005;

  float gm = fb(t, vec2(4), 3, 9.0);
  for (int i = 0; i < 2; i++) {
    float f = i == 0 ? 46.0 : 130.0;
    V v = vor(t * f + w * 2.0, vec2(f), 0.85, 10.0 + float(i));
    vec3 n = h3(v.id, 12.0 + float(i));
    float on = step(i == 0 ? 0.88 : 0.56, n.x + gm * 0.5);
    float R = mix(0.14, 0.36, n.y * n.y);
    float p = ss(R, R * 0.7, v.d * (1.0 + 0.35 * gn(t * f * 2.0, vec2(f * 2.0), 14.0))) * on;
    float dome = sqrt(max(0.0, 1.0 - v.d * v.d / (R * R)));
    c = mix(c, mix(C(0x74402a), C(0xc99b72), n.z * n.z) * (0.7 + 0.35 * dome), p * 0.9);
    s.h = mix(s.h, s.h + dome * R * 5.0 / f * 0.55, p);
    s.r = mix(s.r, 0.86, p);
  }
  s.c = c;
  s.a = 0.5 + lo * 0.9 + md * 0.35 + sk * 0.3;
}`,
};

/** Lush ground cover: six layers of curved blades over dark soil, plus round-leaf weeds. */
export const grass: Recipe = {
  size: [3, 3], px: 1024, bump: 0.55, ao: 0.7,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 3, 1.0), md = fb(t, vec2(7), 3, 2.0);
  vec3 c = mix(C(0x27380f), C(0x5a4122), ss(0.16, 0.32, md));
  float h = 0.0;
  for (int L = 0; L < 6; L++) {
    float n = 23.0 + 3.0 * float(L);
    vec2 q = t * n, b = floor(q), f = q - b;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(i, j), id = wr(b + g, vec2(n));
      vec3 r = h3(id, 20.0 + float(L)), r2 = h3(id, 40.0 + float(L));
      if (md > 0.2 && r2.y > 0.4) continue;
      vec2 o = f - g - r.yz;
      float a = r.x * TAU;
      vec2 d = vec2(cos(a), sin(a));
      float u = dot(o, d), len = 0.7 + 0.55 * r2.x, k = clamp(u / len, 0.0, 1.0);
      float x = dot(o, vec2(-d.y, d.x)) - (r2.y - 0.5) * 0.7 * u * u;
      float w = 0.075 * (1.0 - k * k) * (0.7 + 0.6 * r2.z);
      if (u > 0.0 && u < len && abs(x) < w) {
        vec3 tip = mix(C(0x68aa2c), C(0xb0d24c), r2.z);
        tip = mix(tip, C(0xcdbb62), step(0.93, r2.x));
        c = mix(C(0x2c5a16), tip, 0.2 + 0.8 * k) * (0.72 + 0.056 * float(L)) * (x > 0.0 ? 1.0 : 0.82);
        h = 0.004 * float(L) + 0.012 * k;
      }
    }
  }
  V v = vor(t * 15.0, vec2(15), 0.9, 60.0);
  vec3 r = h3(v.id, 61.0);
  if (r.x + lo > 0.74) {
    float a = atan(v.r.y, v.r.x) + r.y * TAU;
    float leaf = 0.12 + 0.07 * r.z + 0.08 * abs(cos(a * 1.5));
    float m = ss(leaf, leaf - 0.03, v.d);
    float vein = ss(0.05, 0.0, abs(sin(a * 1.5)) * v.d);
    c = mix(c, mix(C(0x3d7a24), C(0x7db441), r.z) * (0.75 + v.d * 1.5) * (1.0 + 0.25 * vein), m);
    h = mix(h, 0.03 + 0.012 * v.d, m);
  }
  s.c = c * (1.0 + lo * 0.35);
  s.h = h;
  s.r = 0.86;
  s.a = 0.5 + lo;
}`,
};

/** River beach sand: soft wind ripples, grain, scattered dark debris. */
export const sand: Recipe = {
  size: [3, 3], px: 512, ao: 0.6,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(2), 3, 1.0), md = fb(t, vec2(8), 4, 2.0), fi = fb(t, vec2(90), 3, 3.0);
  float rp = sin(TAU * (t.y * 24.0 + 1.7 * gn(t * 3.0, vec2(3), 5.0) + 0.5 * gn(t * 7.0, vec2(7), 6.0)));
  float rm = ss(-0.2, 0.2, lo);
  vec3 c = mix(C(0xcaa877), C(0xecd9b2), ss(-0.35, 0.3, md + lo * 0.8 + rp * 0.14 * rm));
  c *= 1.0 + fi * 0.45;
  V v = vor(t * 60.0, vec2(60), 1.0, 7.0);
  vec3 n = h3(v.id, 8.0);
  float d = ss(0.3, 0.18, v.d) * step(0.9, n.x);
  c = mix(c, mix(C(0x6d5436), C(0xf6efe0), step(0.6, n.y)), d * 0.8);
  s.c = c;
  s.h = rp * 0.0045 * rm + md * 0.014 + fi * 0.0012 + d * 0.003;
  s.r = 0.96;
  s.a = 0.5 + lo * 0.9 + md * 0.4;
}`,
};

/** One-metre cement slabs, 4 x 4 per tile; the runtime shuffles them per world cell. Joints sit on the cell borders. */
export const sidewalk: Recipe = {
  size: [4, 4], px: 1024, bump: 1.1, ao: 1.1,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  vec2 g = t * 4.0, id = floor(g), q = g - id;
  vec3 r = h3(id, 1.0), r2 = h3(id, 2.0);
  float lo = fb(t, vec2(4), 4, 3.0), md = fb(t, vec2(18), 4, 4.0), fi = fb(t, vec2(110), 3, 5.0);
  vec2 e2 = min(q, 1.0 - q);
  float e = min(e2.x, e2.y) + fb(t, vec2(38), 3, 6.0) * 0.016;
  float jt = ss(0.013, 0.006, e);
  float rim = ss(0.062, 0.07, e);

  vec3 c = mix(C(0xa79c8c), C(0xc9c0b0), r.x);
  c = mix(c, C(0xb99f80), r.y * 0.45);
  c *= 1.0 + lo * 0.4 + md * 0.35 + fi * 0.28;
  c *= mix(1.07, 1.0, rim);
  float broom = r.z < 0.5 ? fb(t, vec2(9, 170), 2, 7.0) : fb(t, vec2(170, 9), 2, 8.0);
  c *= 1.0 + broom * 0.22 * rim;
  s.h = broom * 0.0022 * rim + md * 0.0018 + lo * 0.004 + dot(q - 0.5, r2.xy - 0.5) * 0.012;
  s.h -= ss(0.03, 0.0, e) * 0.003;
  s.r = 0.9 - ss(0.1, 0.3, lo) * 0.14;

  vec2 w = fb2(t, vec2(9), 4, 9.0);
  V k = vor(t * 5.0 + w * 0.7, vec2(5), 1.0, 11.0);
  float cr = step(0.56, r2.z) * ss(0.012, 0.004, k.e);
  c = mix(c, C(0x4a4238), cr * 0.85);
  s.h -= cr * 0.004;

  float chip = ss(0.27, 0.31, fb(t, vec2(14), 4, 12.0) + ss(0.1, 0.0, e) * 0.17);
  c = mix(c, C(0x978a77) * (1.0 + fi * 0.6), chip * 0.75);
  s.h -= chip * 0.0035;

  float damp = ss(0.05, 0.34, fb(t, vec2(3), 4, 14.0));
  c *= 1.0 - 0.24 * damp;
  V gum = vor(t * 13.0, vec2(13), 1.0, 15.0);
  c *= 1.0 - 0.42 * step(0.93, h3(gum.id, 16.0).x) * ss(0.17, 0.12, gum.d);

  c = mix(c, C(0x3f372c), jt * 0.92);
  s.h -= jt * 0.009;
  float moss = ss(-0.1, 0.25, fb(t, vec2(6), 4, 17.0)) * ss(0.055, 0.004, e + fb(t, vec2(70), 2, 18.0) * 0.05);
  c = mix(c, mix(C(0x4b5a22), C(0x7d8c37), 0.5 + fi), moss * 0.85);
  s.h += moss * 0.005;
  s.r = mix(s.r, 0.98, max(moss, jt));
  s.c = c;
  s.a = 0.5 + lo * 0.8 + dot(q - 0.5, r2.xy - 0.5) * 0.5 - jt * 0.4;
}`,
};

/** Cast kerb stones, one metre long, chipped along the joints. */
export const curb: Recipe = {
  size: [2, 2], px: 512, ao: 1,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float id = floor(t.x * 2.0), q = fract(t.x * 2.0);
  vec3 r = h3(vec2(id, 0), 1.0);
  float lo = fb(t, vec2(4), 4, 2.0), md = fb(t, vec2(18), 4, 3.0), fi = fb(t, vec2(90), 3, 4.0);
  float e = min(q, 1.0 - q) + fb(t, vec2(24), 4, 5.0) * 0.03;
  vec3 c = mix(C(0xc3bbab), C(0xdad4c6), r.x) * (1.0 + lo * 0.35 + md * 0.35 + fi * 0.3);
  V v = vor(t * 40.0, vec2(40), 1.0, 6.0);
  float pit = ss(0.22, 0.12, v.d) * step(0.86, h3(v.id, 7.0).x);
  c *= 1.0 - 0.35 * pit;
  float jt = ss(0.014, 0.007, e);
  c = mix(c, C(0x4d4336), jt * 0.9);
  float chip = ss(0.27, 0.31, fb(t, vec2(12), 4, 8.0) + ss(0.08, 0.0, e) * 0.22);
  c = mix(c, C(0x9d917e), chip * 0.7);
  s.c = c;
  s.h = md * 0.003 + fi * 0.0008 - pit * 0.002 - jt * 0.01 - chip * 0.004;
  s.r = 0.88;
  s.a = 0.6 + lo * 0.6 - jt * 0.5;
}`,
};

/**
 * Portuguese pavement with the black and white waves of Manaus ("encontro das aguas"). Stone courses follow the wave,
 * so every course is a single colour and the band edges stay crisp.
 */
export const calcadao: Recipe = {
  size: [3, 3], px: 1024, bump: 1.1, ao: 1.2,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  const float R = 54.0;
  float wave = 0.3 * sin(TAU * t.x) + 0.055 * sin(TAU * 2.0 * t.x + 0.6);
  vec2 p = vec2(t.x * R, (t.y + wave / uM.y) * R + 0.5);
  V k = vor(p, vec2(R), 0.55, 1.0);
  vec3 r = h3(k.id, 2.0), r2 = h3(k.id, 3.0);
  float white = step(0.5, fract((k.id.y + 0.5) / (R * 0.5)));
  float fi = fb(t, vec2(130), 3, 4.0), lo = fb(t, vec2(3), 4, 5.0);

  vec3 w = mix(C(0xd6cbb4), C(0xf4eee0), r.x);
  w = mix(w, C(0xcfae8a), step(0.9, r.y) * 0.6);
  vec3 b = mix(C(0x242427), C(0x4d4c50), r.x * r.x);
  vec3 c = mix(b, w, white) * (1.0 + fi * 0.35 + lo * 0.25);
  float e = k.e + fi * 0.05;
  float top = ss(0.03, 0.13, e);
  c = mix(mix(C(0x7a6b54), C(0x5c5142), ss(-0.2, 0.3, lo)), c, top);
  float gone = step(0.988, r2.z);
  c = mix(c, C(0x5f4a33), gone * 0.85);
  s.c = c;
  s.h = ss(0.0, 0.3, e) * 0.006 + dot(k.r, r2.xy - 0.5) * 0.0045 + lo * 0.008 - gone * 0.012;
  s.r = mix(0.95, mix(0.5, 0.66, r.z), top) + gone * 0.3;
  s.a = 0.5 + lo * 1.1 + (top - 0.5) * 0.25 - gone * 0.4;
}`,
};

/** Poured concrete: blotches, bug holes, the odd hairline crack. Used on floors, plinths and columns. */
export const concrete: Recipe = {
  size: [3, 3], px: 512, ao: 0.9,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 5, 1.0), md = fb(t, vec2(14), 4, 2.0), fi = fb(t, vec2(90), 3, 3.0);
  vec3 c = mix(C(0x989184), C(0xc2bbac), ss(-0.35, 0.3, lo + md * 0.4));
  c *= 1.0 + fi * 0.3;
  float st = ss(0.06, 0.32, fb(t, vec2(2, 5), 4, 4.0));
  c = mix(c, c * C(0xc9b9a0), st * 0.7);
  V v = vor(t * 46.0, vec2(46), 1.0, 5.0);
  vec3 n = h3(v.id, 6.0);
  float pit = ss(0.08 + 0.2 * n.y * n.y, 0.03 + 0.12 * n.y * n.y, v.d) * step(0.8, n.x + md * 0.5);
  c *= 1.0 - 0.42 * pit;
  vec2 w = fb2(t, vec2(8), 4, 7.0);
  V k = vor(t * 3.0 + w * 0.5, vec2(3), 0.95, 9.0);
  float cr = ss(0.007, 0.0025, k.e) * ss(0.0, 0.12, fb(t, vec2(3), 2, 10.0));
  c = mix(c, C(0x4c453b), cr * 0.8);
  s.c = c;
  s.h = lo * 0.004 + md * 0.002 + fi * 0.0009 - pit * 0.003 - cr * 0.004;
  s.r = 0.9 - ss(0.1, 0.35, lo) * 0.12;
  s.a = 0.5 + lo * 1.1;
}`,
};

/** Hand-cut granite setts ("paralelepipedo") in staggered courses, earth and tufts in the joints. */
export const cobble: Recipe = {
  size: [2, 2], px: 512, bump: 1, ao: 1.3,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  vec2 n = vec2(9, 14), g = t * n;
  float row = floor(g.y);
  g.x += 0.5 * mod(row, 2.0) + (h3(vec2(wr(vec2(row), n.yy).x, 0), 1.0).x - 0.5) * 0.25;
  vec2 id = wr(floor(g), n), q = fract(g) - 0.5;
  vec3 r = h3(id, 2.0), r2 = h3(id, 3.0);
  float md = fb(t, vec2(12), 4, 4.0), fi = fb(t, vec2(70), 3, 5.0);
  vec2 cell = uM / n, p = q * cell;
  float a = (r.x - 0.5) * 0.09;
  p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
  float d = rbox(p, cell * 0.5 - 0.0075 - 0.009 * r.yz, 0.024) + md * 0.012;
  float top = ss(0.002, -0.007, d);
  vec3 c = mix(C(0x7d766c), C(0xb0a797), r2.x);
  c = mix(c, C(0x8c6f5c), step(0.78, r2.y) * 0.7);
  c = mix(c, C(0x5f5c5a), step(r2.y, 0.16) * 0.8);
  V gr = vor(t * 170.0, vec2(170), 1.0, 6.0);
  c *= 1.0 + md * 0.35 + (h3(gr.id, 7.0).x - 0.5) * 0.3;
  c *= 0.82 + 0.25 * ss(0.0, -0.045, d);
  vec3 soil = mix(C(0x5b3f28), C(0x4e5c25), ss(-0.05, 0.12, fb(t, vec2(5), 4, 8.0)) * (0.6 + fi));
  s.c = mix(soil * (1.0 + fi * 0.6), c, top);
  s.h = top * (0.004 + 0.012 * ss(0.0, -0.05, d)) + dot(q, r2.xy - 0.5) * 0.006 * top + fi * 0.0014;
  s.r = mix(0.98, 0.72 + 0.12 * r.z, top);
  s.a = 0.25 + 0.5 * top + md * 0.4;
}`,
};

/** Road marking paint. Alpha is coverage: it wears off in flakes and along aggregate-sized pits. */
export const roadPaint: Recipe = {
  size: [2, 2], px: 512, ao: 0.6,
  glsl: /* glsl */ `
void surf(vec2 t, inout S s) {
  float lo = fb(t, vec2(3), 4, 1.0), md = fb(t, vec2(12), 4, 2.0), fi = fb(t, vec2(70), 3, 3.0);
  V g = vor(t * 110.0, vec2(110), 1.0, 4.0);
  float pit = ss(0.35, 0.55, g.d);
  vec2 w = fb2(t, vec2(8), 3, 5.0);
  V k = vor(t * 6.0 + w * 0.6, vec2(6), 0.95, 7.0);
  float wear = lo * 0.9 + md * 0.9 + fi * 0.4 + pit * 0.12;
  float cov = 0.5 + (0.27 - wear) * 6.0;
  cov = min(cov, 0.5 + (k.e - 0.012) * 40.0);
  vec3 c = C(0xf4f0e6) * (1.0 - 0.18 * ss(-0.1, 0.35, lo + md * 0.6)) * (1.0 + fi * 0.2);
  c = mix(c, C(0x8d877e), ss(0.12, 0.28, wear) * 0.55);
  s.c = c;
  s.h = 0.0014 * ss(0.4, 0.7, cov) - pit * 0.0008 + fi * 0.0005;
  s.r = 0.72;
  s.a = cov;
}`,
};
