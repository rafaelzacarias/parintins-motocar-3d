/**
 * Periodic noise toolbox shared by every bake recipe.
 *
 * `t` is the tile coordinate (0..1), `per` an integer lattice period, `s` a seed. Everything built from these
 * functions tiles seamlessly. Hashes are integer based, so the result is identical on every GPU.
 */
export const NOISE = /* glsl */ `
precision highp float;
precision highp int;

in vec2 vT;
/** Tile size in metres. */
uniform vec2 uM;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oH;

/** Surface sample: linear albedo, height (m), roughness, AO multiplier or metalness, alpha (height 0..1 or tint mask). */
struct S { vec3 c; float h; float r; float m; float a; };
/** Voronoi sample: distance to the site, distance to the nearest edge, cell id, vector to the site. */
struct V { float d; float e; vec2 id; vec2 r; };

#define ss smoothstep
const float TAU = 6.28318531;

/** sRGB hex to linear. */
vec3 C(int x) {
  vec3 c = vec3(float((x >> 16) & 255), float((x >> 8) & 255), float(x & 255)) / 255.0;
  return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878);
}

uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}

/** Three uniform numbers in [0, 1) for a non-negative integer cell. */
vec3 h3(vec2 c, float s) {
  return vec3(pcg(uvec3(uint(c.x), uint(c.y), uint(s)))) * 2.3283064365386963e-10;
}

/** Wraps a lattice index. The half offset keeps the division away from integers, where GPUs round differently. */
vec2 wr(vec2 i, vec2 per) { return floor(mod(i + 0.5, per)); }

/** Gradient noise, roughly -1..1. The four corners are hashed as one vector: keeps shaders short and quick to compile. */
float gn(vec2 p, vec2 per, float s) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  uvec2 a = uvec2(wr(i, per)), b = uvec2(wr(i + 1.0, per));
  uvec4 h = uvec4(a.x, b.x, a.x, b.x) * 0x8da6b343u + uvec4(a.y, a.y, b.y, b.y) * 0xd8163841u + uint(s) * 0xcb1ab31fu;
  h = (h ^ (h >> 15u)) * 0x2c1b3c6du;
  h = (h ^ (h >> 12u)) * 0x297a2d39u;
  h ^= h >> 15u;
  vec4 gx = vec4(h & 0xffffu) / 32767.5 - 1.0, gy = vec4(h >> 16u) / 32767.5 - 1.0;
  vec4 d = gx * (f.x - vec4(0, 1, 0, 1)) + gy * (f.y - vec4(0, 0, 1, 1));
  vec2 m = mix(d.xz, d.yw, u.x);
  return 1.4 * mix(m.x, m.y, u.y);
}

/** Fractal gradient noise, roughly -0.5..0.5. */
float fb(vec2 t, vec2 per, int oct, float s) {
  float a = 0.5, r = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    r += a * gn(t * per, per, s + float(i) * 17.0);
    per *= 2.0;
    a *= 0.5;
  }
  return r;
}

vec2 fb2(vec2 t, vec2 per, int oct, float s) { return vec2(fb(t, per, oct, s), fb(t, per, oct, s + 7.0)); }

V vor(vec2 p, vec2 per, float jit, float s) {
  vec2 n = floor(p), f = p - n, mg = vec2(0), mr = vec2(9);
  float md = 99.0, e = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j);
    vec2 r = g + 0.5 + (h3(wr(n + g, per), s).xy - 0.5) * jit - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = mg + vec2(i, j);
    vec2 r = g + 0.5 + (h3(wr(n + g, per), s).xy - 0.5) * jit - f;
    vec2 k = r - mr;
    if (dot(k, k) > 1e-5) e = min(e, dot(0.5 * (mr + r), normalize(k)));
  }
  return V(sqrt(md), e, wr(n + mg, per), mr);
}

/** Shortest wrapped offset from a tile point, in tile units. */
vec2 wd(vec2 t, vec2 c) { return fract(t - c + 0.5) - 0.5; }

float rbox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
`;

/** RGBA8 utility noise sampled by the runtime shaders: r, g broad clouds, b fine clouds, a vertical rain streaks. */
export const NOISE_TILE = /* glsl */ `
void main() {
  oA = vec4(
    clamp(0.5 + 1.25 * fb(vT, vec2(4), 5, 1.0), 0.0, 1.0),
    clamp(0.5 + 1.25 * fb(vT, vec2(5), 5, 2.0), 0.0, 1.0),
    clamp(0.5 + 1.25 * fb(vT, vec2(24), 3, 3.0), 0.0, 1.0),
    clamp(0.5 + 1.35 * fb(vT + vec2(fb(vT, vec2(6), 2, 5.0) * 0.012, 0.0), vec2(36, 5), 3, 4.0), 0.0, 1.0));
  oH = vec4(0);
}
`;
