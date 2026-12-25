/**
 * The face of the portraits (ui/portraits.ts) for the models: the people in the street, the driver and whoever else is on the
 * road wear the one that looks out of the dialogue panel. Their heads are eggs of the same proportions, and the features are
 * painted on them from the front: a few strokes instead of sculpted eyes, lids and lips.
 *
 * Measures are in units of the portraits, a square of 200 x 200 with y pointing down. Whoever changes a portrait changes them
 * here as well; ui.test.ts tells.
 */

/** The egg: its widest point, half its width, and how far the crown and the chin are from there. */
export const HEAD = { x: 100, y: 84, w: 49, up: 50, down: 66 } as const;
/** Half axes of an eye, how far it is from the middle, and the light in it: offset and radius. */
export const EYE = { x: 21, y: 95, rx: 6, ry: 7.5, light: [2.5, -3, 2.2] } as const;
/** An ear seen from the front, on the edge of the head. */
export const EAR = { x: 50, y: 100, rx: 10, ry: 14 } as const;
/** Corners of the mouth, and how far down the upper lip and the open jaw hang between them. */
export const MOUTH = { x: 20, y: 121, lip: 9.75, jaw: 21 } as const;

/** Height above the eyes. */
const up = (y: number) => EYE.y - y;
/** Centre of the egg, from the eyes. */
export const EGG_Y = up(HEAD.y);

/** Exponent of the egg: a little fuller than an ellipse. */
const FULL = 2.2;
/**
 * Distance from the centre of the egg to the skin: `phi` is the azimuth (0 ahead, positive to the left), `th` the angle from
 * the crown. `jaw` widens the lower half, `front` and `back` are the half depths.
 */
export function egg(phi: number, th: number, jaw = 0, front = 46, back = 52): number {
  const s = Math.sin(th), c = Math.cos(th), z = s * Math.cos(phi), low = Math.max(0, -c);
  const f = (v: number, r: number) => Math.pow(Math.abs(v) / r, FULL);
  return Math.pow(f(s * Math.sin(phi), HEAD.w + jaw * low * (2 - low)) + f(c, c < 0 ? HEAD.down : HEAD.up) + f(z, z > 0 ? front : back), -1 / FULL);
}

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encoded = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** Gain per channel, k * v ^ p. */
const FILM = [[0.72, 0.08], [0.627, -0.069], [0.574, -0.134]] as const;
/**
 * Sunlight and film make skin and hair paler and more orange than they are on paper. This is the colour to give a model so that
 * by day it looks the way `c` does in a portrait: a little lighter in the sun, a little darker in the shade. Fitted to what
 * comes out on the screen. Black stays black.
 */
export function onModel(c: number): number {
  const rgb = [16, 8, 0].map((s) => linear(((c >> s) & 255) / 255)), w = Math.min(1, (rgb[0] * 0.21 + rgb[1] * 0.72 + rgb[2] * 0.07) / 0.05);
  return rgb.reduce((o, v, i) => o * 256 + Math.round(255 * encoded(v * (1 + (FILM[i][0] * Math.max(v, 1e-4) ** FILM[i][1] - 1) * w))), 0);
}

const n = (v: number) => (Number.isInteger(v) ? `${v}.` : `${v}`);

/**
 * `drawFace` paints brows, eyes, nose and mouth over the skin, in the ink of the outlines. Needs nothing but these lines.
 *
 *   q     where on the face, from the point between the eyes, y up
 *   px    how many units one pixel covers
 *   who   lashes and thin brows; a child; a mouth inside a full beard; a gold tooth. 0 or 1 each
 *   mood  eyelids (0 shut, 1 open), where the eyes look (-1..1 across and up), mouth (0 closed, 1 the grin of the portraits)
 *   cheer smile and brows, -1..1
 */
export const faceGlsl = /* glsl */ `
const vec3 FACE_INK = vec3(.0123, .0065, .0044);
float fill(float d, float w) { return clamp(.5 - d / max(w, 1e-5), 0., 1.); }
float seg(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }

vec3 drawFace(vec2 q, float px, vec3 c, vec3 brow, vec4 who, vec4 mood, vec2 cheer, out float light) {
  light = 0.;
  // Down the bridge and around the tip.
  float nose = min(seg(q, vec2(-1., -1.), vec2(-6., -16.5)), seg(q, vec2(-5.5, -18.3), vec2(4.5, -18.8)));
  c *= mix(vec3(1.), vec3(.61, .51, .42), fill(nose - 2.7, px));

  if (q.y > -13.) {
    vec2 b = vec2(abs(q.x) - 22., q.y - 18.9 - 4. * who.y - 4. * cheer.y);
    b.y += .0275 * (b.x + 1.5) * (b.x + 1.5);
    b.x = max(abs(b.x) - 11., 0.);
    c = mix(c, brow, fill(length(b) - 3.4 + 1.1 * who.x, px));

    // Children are all eyes. Shut ones bend upwards, as if laughing.
    vec2 e = q / mix(vec2(1.), vec2(1.12, 1.28), who.y);
    float lash = seg(vec2(abs(e.x), e.y), vec2(29., 5.), vec2(36., 9.)) - 2.;
    e -= vec2(sign(q.x) * ${n(EYE.x)}, 0.) + mood.yz * vec2(2.4, 1.6);
    float shut = 1. - min(mood.x, 1.15);
    vec2 r = vec2(${n(EYE.rx)} + 2.5 * shut, max(${n(EYE.ry)} * (1. - shut), 2.3));
    e.y -= shut * (2. - .07 * e.x * e.x);
    float eye = (length(e / r) - 1.) * min(r.x, r.y);
    c = mix(c, FACE_INK, fill(min(eye, lash + 1e3 * (1. - who.x)), px));
    light = fill(length(e - vec2(${n(EYE.light[0])}, ${n(-EYE.light[1])})) - ${n(EYE.light[2])}, px) * step(shut, .5);
    return mix(c, vec3(1.), light);
  }

  // A smile hangs from the corners of the mouth, a scream stands on them.
  float w = mix(13., ${n(MOUTH.x)} - 4. * who.z, smoothstep(-.4, .3, cheer.x));
  float sag = ${n(MOUTH.lip)} * clamp(cheer.x * 2., -.7, 1.), t = q.x / w, y = q.y + ${n(-up(MOUTH.y))};
  float lip = -sag * (1. - t * t), slope = 2. * sag * t / w;
  vec2 r = vec2(w, max(abs(sag), 3.) + mood.w * ${n(MOUTH.jaw - MOUTH.lip)}), p = vec2(q.x, y) / r;
  float k = length(p), jaw = k * (k - 1.) / max(length(p / r), 1e-4);
  float gap = max((y - lip) / sqrt(1. + slope * slope), jaw);
  c = mix(c, FACE_INK, fill(gap - 2., px));
  vec3 inner = mix(vec3(.202, .0137, .0116), vec3(1.), fill(lip - 5.2 - y, px) * (1. - who.z));
  inner = mix(inner, vec3(1., .445, .012), who.w * fill(max(abs(q.x - 8.) - 3., lip - 5.2 - y), px));
  return mix(c, inner, fill(gap + 2., px));
}`;
