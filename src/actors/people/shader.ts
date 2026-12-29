/** GLSL for the people: skeletal vertex stage and procedurally drawn skin, faces, hair and clothes in flat colours. */
import { faceGlsl, onModel } from '../../gfx/face';
import { CLIP_LIST, FRAMES } from './clips';
import { UNIT } from './head';
import { P, S } from './parts';
import { J, RIG, ROWS } from './rig';

const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`);
const slot = (n: keyof typeof S) => `vPk.w == ${S[n]}.`;

/** Packed sRGB hex to linear, and the screen pattern two levels of detail share to dissolve into each other. */
export const sharedGlsl = /* glsl */ `
vec3 hexc(float v) {
  vec3 c = vec3(floor(v / 65536.), floor(mod(v, 65536.) / 256.), mod(v, 256.)) / 255.;
  return c * (c * (c * .305306011 + .682171111) + .012522878);
}
float dissolve(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;

/** Signed distance to the heart of Garantido (team 1) or the star of Caprichoso (team 2). */
export const crestGlsl = /* glsl */ `
// A square on its corner plus two discs.
float heart(vec2 p, float a) { p.x = abs(p.x); return min((p.x + abs(p.y) - a) * .7071, length(p - a * .5) - a * .7071); }
float star(vec2 p, float r) {
  float k = 1.2566, a = abs(mod(atan(p.x, p.y) + k * .5, k) - k * .5);
  vec2 q = length(p) * vec2(sin(a), cos(a)) - vec2(0., r);
  vec2 e = r * .44 * vec2(sin(k * .5), cos(k * .5)) - vec2(0., r);
  return dot(q, normalize(vec2(-e.y, e.x)));
}
float crest(vec2 p, float r, float team) { return team < 1.5 ? heart(p + vec2(0., r * .1), r * .82) : star(p, r); }`;

/**
 * Per vertex: position, normal, aNor (feminine normal, octahedral), aFem (morph, occlusion), aFat (morph, spine
 * weight), aW (chain weights), aCode (part + 64 slot + 4096 limb, own-proportions flag, uv).
 * Per person, ten texels of uPeople: iM0..2 (matrix rows), iAnim (clip + phase, next clip + phase, cross-fade,
 * right-arm layer), iMix (head yaw / pitch, seed, eyelids), iShape (feminine, heavy, legs, arms), iBody (head size,
 * shoulder offset, share of pixels drawn), iMask (part bits x2, skin, hair), iCol (shirt, lower, accent, shoe), iFace (gaze x / y, face
 * digits, cloth digits).
 */
export const vertexPars = /* glsl */ `
attribute vec2 aNor;
attribute vec4 aFem, aFat, aW, aCode;
attribute float iRow;
uniform highp sampler2D uPeople;
uniform highp sampler2D uClips;
vec4 iM0, iM1, iM2, iAnim, iMix, iShape, iBody, iMask, iCol, iFace;
uniform float uTime;
#ifndef PEOPLE_DEPTH
varying vec4 vRest;
varying vec2 vSt;
flat varying vec4 vPk, vF0, vF1;
flat varying float vSolid, vStage;
#endif
vec3 pplPos, pplNor;

vec4 pplRow(int i) { return texelFetch(uPeople, ivec2(i, int(iRow)), 0); }
vec3 pplRot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 pplOct(vec2 e) {
  vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y));
  if (v.z < 0.) v.xy = (1. - abs(v.yx)) * vec2(v.x < 0. ? -1. : 1., v.y < 0. ? -1. : 1.);
  return normalize(v);
}
vec4 pplClip(float c, float row) {
  return textureLod(uClips, vec2(fract(c) + ${f(0.5 / FRAMES)}, (floor(c) * ${f(ROWS)} + row + .5) / ${f(ROWS * CLIP_LIST.length)}), 0.);
}
vec4 pplBlend(float row) {
  vec4 a = pplClip(iAnim.x, row);
  return iAnim.z > 0. ? mix(a, pplClip(iAnim.y, row), iAnim.z) : a;
}
vec4 pplJoint(float row) {
  if (iAnim.w > 0. && row >= ${f(J.armR)} && row < ${f(J.armR + 4)}) return pplClip(iAnim.w, row);
  vec4 a = pplClip(iAnim.x, row);
  if (iAnim.z > 0.) {
    vec4 b = pplClip(iAnim.y, row);
    a = mix(a, dot(a, b) < 0. ? -b : b, iAnim.z);
  }
  a = normalize(a);
  return a.w < 0. ? -a : a;
}
// Turns by a fraction of the joint's rotation: tubes bend like rubber instead of collapsing.
void pplBend(inout vec3 p, inout vec3 n, vec4 q, float w, vec3 c) {
  q = normalize(vec4(q.xyz * w, mix(1., q.w, w)));
  p = c + pplRot(q, p - c);
  n = pplRot(q, n);
}

bool people() {
  float part = mod(aCode.x, 64.);
  float slot = floor(mod(aCode.x, 4096.) / 64.);
  int limb = int(aCode.x / 4096.);
  iMask = pplRow(7);
  uint bits = uint(part < 24. ? iMask.x : iMask.y);
  if (((bits >> uint(part < 24. ? part : part - 24.)) & 1u) == 0u) return false;
  iM0 = pplRow(0);
  iM1 = pplRow(1);
  iM2 = pplRow(2);
  iAnim = pplRow(3);
  iMix = pplRow(4);
  iShape = pplRow(5);
  iBody = pplRow(6);

  vec3 p = position + aFem.xyz * iShape.x + aFat.xyz * iShape.y;
  vec3 n = normalize(mix(normal, pplOct(aNor), iShape.x));
  float legL = iShape.z, armL = iShape.w;
  // Inside a sleeve the arm is thinner, or it would come through the cloth when it goes up.
  if (part == ${f(P.arms)} && abs(position.x) < .3 && (uint(iMask.x) & ${(1 << P.sleeve) | (1 << P.longSleeve)}u) != 0u) p -= n * .016;
#ifdef PEOPLE_DEPTH
  // The caster is the coarse model: slimmed so it never pokes through the detailed one.
  p -= n * .008;
#endif
  float up = (legL - 1.) * ${f(RIG.hipY)};
  bool low = p.y < ${f(RIG.hipY)} && limb != 1 && limb != 2 && limb != 5;
  p.y = low ? p.y * legL : p.y + up;

  if (slot == ${f(S.flag)}) {
    float w = aCode.z * 7. - uTime * 8.5 + iMix.z * 20., w2 = aCode.z * 12. + aCode.w * 4. - uTime * 13.;
    p.x += aCode.z * (sin(w) * .045 + sin(w2) * .014);
    p.z -= aCode.z * aCode.z * .05;
    n = normalize(n - vec3(0., cos(w) * .6 * sign(n.x), 0.));
  } else if (slot == ${f(S.feather)}) {
    float k = aCode.w * aCode.w;
    p.xz += k * vec2(sin(uTime * 5. + position.x * 40. + iMix.z * 9.), sin(uTime * 6.3 + position.x * 60.)) * .006;
  } else if (slot == ${f(S.tinsel)}) {
    p += n * sin(uTime * 21. + position.z * 160. + position.y * 90.) * .007;
  }

  if (limb == 1 || limb == 2) {
    float s = limb == 1 ? 1. : -1., r = limb == 1 ? ${f(J.armL)} : ${f(J.armR)};
    vec3 sh = vec3(s * (${f(RIG.shX)} + iBody.y), ${f(RIG.shY)} + up, ${f(RIG.shZ)});
    if (aCode.y > .5) {
      p.x = sh.x + s * (abs(p.x) - ${f(RIG.shX)}) * armL;
      if (aW.w > 0.) pplBend(p, n, pplJoint(r + 3.), aW.w, sh + vec3(s * ${f(RIG.upper + RIG.fore + 0.08)} * armL, -.004, 0.));
      if (aW.z > 0.) pplBend(p, n, pplJoint(r + 2.), aW.z, sh + vec3(s * ${f(RIG.upper + RIG.fore)} * armL, 0., 0.));
      if (aW.y > 0.) pplBend(p, n, pplJoint(r + 1.), aW.y, sh + vec3(s * ${f(RIG.upper)} * armL, 0., 0.));
    }
    if (aW.x > 0.) pplBend(p, n, pplJoint(r), aW.x, sh);
  } else if (limb == 3 || limb == 4) {
    float s = limb == 3 ? ${f(RIG.hipX)} : ${f(-RIG.hipX)}, r = limb == 3 ? ${f(J.legL)} : ${f(J.legR)};
    if (aW.z > 0.) pplBend(p, n, pplJoint(r + 2.), aW.z, vec3(s, ${f(RIG.ankleY)} * legL, 0.));
    if (aW.y > 0.) pplBend(p, n, pplJoint(r + 1.), aW.y, vec3(s, ${f(RIG.kneeY)} * legL, 0.));
    pplBend(p, n, pplJoint(r), aW.x, vec3(s, ${f(RIG.hipY)} * legL, 0.));
  } else if (limb == 5) {
    vec3 nk = vec3(0., ${f(RIG.neckY)} + up, ${f(RIG.neckZ)});
    if (aCode.y > .5) p = nk + (p - nk) * iBody.x;
    vec4 q = pplJoint(${f(J.head)}), g = normalize(vec4(iMix.y, iMix.x, 0., 1.));
    q = vec4(q.w * g.xyz + g.w * q.xyz + cross(q.xyz, g.xyz), q.w * g.w - dot(q.xyz, g.xyz));
    pplBend(p, n, q.w < 0. ? -q : q, aW.x, nk);
  } else if (limb == 6 && aW.x > 0.) {
    vec4 a = pplJoint(${f(J.legL)}), b = pplJoint(${f(J.legR)});
    pplBend(p, n, normalize(mix(a, dot(a, b) < 0. ? -b : b, aW.y)), aW.x, vec3(${f(RIG.hipX)} * (1. - 2. * aW.y), ${f(RIG.hipY)} * legL, 0.));
  }
  if (aFat.w > 0.) pplBend(p, n, pplJoint(${f(J.spine)}), aFat.w, vec3(0., ${f(RIG.spineY)} + up, 0.));
  pplBend(p, n, pplJoint(${f(J.pelvis)}), 1., vec3(0., ${f(RIG.hipY)} * legL, 0.));
  p += pplBlend(${f(J.root)}).xyz * legL;

  vec4 h = vec4(p, 1.);
  pplPos = vec3(dot(iM0, h), dot(iM1, h), dot(iM2, h));
  pplNor = normalize(vec3(dot(iM0.xyz, n), dot(iM1.xyz, n), dot(iM2.xyz, n)));

#ifndef PEOPLE_DEPTH
  bool onHead = limb == 5 && aCode.y > .5;
  iCol = pplRow(8);
  iFace = pplRow(9);
  vRest = vec4(position - vec3(0., onHead ? ${f(RIG.headY)} : 0., 0.), aFem.w);
  vSt = aCode.zw;
  vSolid = iBody.z;
  vStage = iBody.w;
  float skin = iMask.z, hair = iMask.w, shirt = iCol.x, lower = iCol.y, accent = iCol.z, shoe = iCol.w;
  vec3 c = vec3(accent, shirt, slot == ${f(S.cap)} ? hair : lower);
  if (slot == ${f(S.skin)}) c = vec3(skin, accent, hair);
  else if (slot == ${f(S.face)}) c = vec3(skin, hair, accent);
  else if (slot == ${f(S.shirt)} || slot == ${f(S.sleeve)} || slot == ${f(S.trim)}) c = vec3(shirt, mod(iFace.w, 32.) == 7. ? lower : accent, skin);
  else if (slot == ${f(S.lower)} || slot == ${f(S.skirt)}) c = vec3(lower, accent, shirt);
  else if (slot == ${f(S.hair)}) c = vec3(hair, accent, skin);
  else if (slot == ${f(S.shoe)}) c = vec3(shoe, accent, lower);
  else if (slot == ${f(S.sole)}) c = vec3(part == ${f(P.flipflop)} ? shoe : 15526876., accent, shoe);
  vPk = vec4(c, slot);
  vF1 = vec4(0., 0., iFace.zw);
  vF0 = vec4(1., 0., 0., 0.);
  if (slot == ${f(S.face)}) {
    vec4 e = pplBlend(${f(J.face)});
    vF0 = vec4(iMix.w * e.w, iFace.x, iFace.y, max(0., e.x));
    vF1.xy = e.yz;
  }
#endif
  return true;
}
`;

export const fragmentPars = /* glsl */ `
varying vec4 vRest;
varying vec2 vSt;
flat varying vec4 vPk, vF0, vF1;
flat varying float vSolid, vStage;
uniform float uTime, uNight;
vec3 pGlow = vec3(0.);
// Metres of the rest pose covered by one pixel.
float pPx;

${sharedGlsl}
float hash2(vec2 p) { return fract(sin(dot(p, vec2(41.317, 289.13))) * 43758.5453); }
float gauss2(vec2 p, vec2 s) { p /= s; return exp(-dot(p, p)); }
${faceGlsl}
${crestGlsl}
float digit(float v, float b) { return mod(floor(v / b), 16.); }
// 0 none, 1 Garantido, 2 Caprichoso
float iTeam() { return mod(floor(vF1.w / 512.), 4.); }

// Portrait units in a metre of the head.
const float UNITS = ${f(1 / UNIT)};
const vec3 GOLD = vec3(1., .54, .012), WHITE = vec3(.92, .88, .8), SHADE = vec3(.61, .51, .42);

/** What sets one face apart from the next, in the words of ui/faces.ts. The features themselves are in gfx/face.ts. */
vec3 paintFace(vec3 f, vec3 skin, vec3 hair, vec3 team) {
  if (f.z < 0.) return skin;
  vec3 c = skin;
  float px = pPx * UNITS, D = vF1.z;
  vec2 q = f.xy * UNITS, m = vec2(abs(q.x), q.y);
  float makeup = digit(D, 1.), age = digit(D, 16.), beard = digit(D, 256.), paint = digit(D, 4096.);
  float her = step(9., makeup), child = step(10., digit(D, 65536.));

  // Rosy cheeks. On tourists it was the sun, and it got the nose too.
  if (paint == 5.) {
    float k = min((length((m - vec2(33., -17.)) / vec2(m.x > 33. ? 7. : 11., 8.)) - 1.) * 8., (length((q + vec2(3., 13.)) / vec2(9., 6.)) - 1.) * 6.);
    c = mix(c, vec3(.785, .063, .042), .4 * fill(k, px));
  } else if (makeup > 3.) c = mix(c, vec3(.745, .136, .102), .3 * fill(length((m - vec2(34., -18.)) * vec2(m.x > 34. ? 1.5 : 1., 1.)) - 8., px));

  // Years of sun and laughter.
  if (age > 5.) {
    float l = min(seg(m, vec2(40., 4.), vec2(45., 7.)), seg(m, vec2(40., -3.), vec2(45., -5.)));
    l = min(l, seg(m, vec2(32., -15.), vec2(30., -29.)));
    if (digit(D, 1048576.) > 0.) l = min(l, length(vec2(max(m.x - 18., 0.), q.y - 31. + .005 * q.x * q.x)));
    c = mix(c, skin * SHADE, fill(l - 1.75, px));
  }

  // Beard: 1-4 stubble, 5-9 goatee, 10+ full.
  if (beard > 4. && beard < 10.) {
    float d = max(q.y + 50.2 - .016 * q.x * q.x, length(vec2(q.x, q.y + 45.)) - 18.);
    c = mix(c, hair, fill(min(d, length(vec2(max(m.x - 18., 0.), q.y + 16.7 + .013 * q.x * q.x)) - 2.5), px));
  } else if (beard > 0.) {
    float x = m.x / 28., d = q.y + 20.2 - (x < 1. ? 6.6 * (1. - x * x) : 8. * pow2(max(0., x * 2.5 - 3.2)));
    c = mix(c, hair, fill(d, px) * (beard < 5. ? .3 : 1.));
    if (beard > 9.) c = mix(c, FACE_INK, fill(abs(d) - 2., px));
  }

  // Festival face paint.
  if (paint > 0. && paint < 5.) {
    float a = 1e3, b = 1e3;
    if (paint == 1.) {
      a = seg(m, vec2(42., -15.), vec2(24., -19.)) - 3.;
      b = seg(m, vec2(41., -24.), vec2(25., -28.)) - 2.5;
    } else if (paint == 2.) {
      a = crest((m - vec2(34., -22.)) * vec2(1.1, 1.), 8.5, iTeam());
      c = mix(c, WHITE, fill(a - 2., px));
    } else if (paint == 3.) {
      a = abs(q.y - 4.5 + .002 * q.x * q.x) - 9.;
      b = length(vec2(abs(m.x - 32.) - 8. * step(4., abs(m.x - 32.)), q.y + 17.)) - 2.6;
    } else {
      a = seg(m, vec2(42., -21.), vec2(24., -16.)) - 3.;
      b = seg(m, vec2(40., -30.), vec2(24., -25.)) - 2.;
    }
    c = mix(mix(c, team, .92 * fill(a, px)), WHITE, fill(b, px));
  }

  // Old men smile with their lips closed until something is really funny. Brows only follow hair that is lighter than ink.
  vec4 mood = vF0;
  if (age > 5. && her < .5) mood.w = max(0., mood.w * 2. - 2.);
  float light;
  c = drawFace(q, px, c, vPk.y > ${f(onModel(0x707070))} ? hair : FACE_INK, vec4(her, child, step(10., beard), 0.), mood, vF1.xy, light);
  // The light in the eyes is drawn, not reflected: it has to survive the night.
  pGlow += light * .3 * uNight;
  return c;
}

vec3 flowers(vec2 p, vec3 base, vec3 a, vec3 b) {
  vec2 i = floor(p), f = fract(p) - .5;
  float h = hash2(i);
  f += (vec2(h, hash2(i + 7.)) - .5) * .35;
  float t = atan(f.y, f.x) + h * 6., r = length(f), w = fwidth(p.x) + 1e-4;
  vec3 c = mix(base, b, fill(length(vec2(f.x + f.y * .6, f.y - f.x * .4) * vec2(1., 2.4) - .18) - .24, w));
  c = mix(c, a * (.7 + r), fill(r - .3 - .1 * cos(t * 5.), w));
  return mix(c, vec3(.9, .62, .08), fill(r - .08, w));
}

vec3 paintShirt(vec3 p, vec3 c, vec3 c2, vec3 skin, bool sleeve) {
  float pat = mod(vF1.w, 32.), team = iTeam(), ax = abs(p.x), px = pPx;
  bool front = p.z > 0.;
  float az = atan(p.x, p.z);
  if (pat == 1.) c = mix(c, c2, fill(abs(mod((sleeve ? ax * 1. : p.y) + .017, .07) - .035) - .0155, px));
  else if (pat == 2. && !sleeve) {
    float d = crest(vec2(p.x, p.y - 1.185), .062, team);
    if (front) c = mix(mix(c, vec3(.88, .86, .82), fill(d - .0075, px)), c2, fill(d, px));
    else c = mix(c, c2, max(fill(abs(p.y - 1.2) - .017, px), fill(abs(p.y - 1.15) - .007, px)) * step(ax, .1));
  } else if (pat == 2.) c = mix(c, c2, fill(.292 - ax, px));
  else if (pat == 3.) {
    c = flowers(sleeve ? vec2(ax, p.y + p.z) * 11. : vec2(az * 1.7, p.y * 11.), c, c2, c * .45 + vec3(.0, .06, .03));
    if (!sleeve && front) c = mix(c, c * .5, fill(ax - .0016, px));
  } else if (pat == 4.) {
    float s = sleeve ? fill(.285 - ax, px) : fill(abs(mod(az * .16 + .0225, .045) - .0225) - .0112, px);
    c = mix(c, c2, s);
  } else if (pat == 5. && !sleeve && front) {
    c *= 1. - .35 * fill(abs(ax - .0135) - .0007, px);
    float d = length(vec2(p.x, mod(p.y + .02, .074) - .037)) - .0048;
    c = mix(c, c * .35 + .4, fill(d, px));
    vec2 q = vec2(p.x - .068, p.y - 1.195);
    float k = max(abs(q.x) - .033, max(q.y - .036, -q.y - .036 + abs(q.x) * .3));
    c *= 1. - .4 * fill(abs(k) - .0009, px);
    c *= 1. - .3 * fill(max(abs(q.y - .022) - .0007, abs(q.x) - .033), px);
  } else if (pat == 6.) c = mix(c, c2, sleeve ? 1. : fill((1.27 - p.y) + (.075 - ax) * 1.5, px));
  else if (pat == 7. && !sleeve) {
    float top = front ? mix(1.235, 1.02, smoothstep(.085, .125, ax)) : mix(1.13, 1.02, smoothstep(.05, .13, ax));
    float bib = p.y - top;
    bib = min(bib, max(abs(ax - (front ? .078 : .078 - max(0., p.y - 1.13) * .1)) - .0165, 1.0 - p.y));
    float in7 = fill(bib, px);
    c = mix(c, c2, in7);
    c = mix(c, c2 * 1.7 + .02, in7 * fill(abs(bib + .0055) - .0008, px));
    if (front) {
      vec2 q = vec2(p.x, p.y - 1.135);
      float k = max(abs(q.x) - .05, abs(q.y) - .04);
      c = mix(c, c2 * 1.7 + .02, fill(abs(k) - .0008, px));
      float btn = length(vec2(ax - .078, p.y - 1.217)) - .0085;
      if (btn < .001) { c = vec3(.75, .5, .16); }
    }
  } else if (pat == 8. && !sleeve) {
    float vest = max(p.y - 1.4, front ? (.012 + max(0., p.y - 1.13) * .33) - ax : -1.);
    float k = fill(vest, px);
    vec3 v = c2;
    float band = min(abs(p.y - 1.0), abs(p.y - 1.1)) - .0165;
    band = min(band, max(abs(ax - .095) - .0165, 1.1 - p.y));
    v = mix(v, vec3(.95, .85, .05), fill(band - .009, px));
    v = mix(v, vec3(.72, .74, .76), fill(band, px));
    c = mix(c, v, k);
  } else if (pat == 9.) {
    // Vest top: straps over bare shoulders.
    float dip = front ? 1.285 : 1.32;
    float neckHole = p.y - dip - ax * ax * 9.;
    float armHole = 1.235 - p.y + pow2(max(0., .158 - ax)) * 34.;
    float skinK = max(fill(-neckHole, px), fill(armHole, px));
    if (sleeve) skinK = 1.;
    c = mix(mix(c, c * .6, fill(abs(max(-neckHole, armHole) - .006) - .001, px) * (1. - skinK)), skin, skinK);
  } else if (pat == 10.) {
    c = skin;
    if (front) {
      c = mix(c, skin * vec3(.6, .38, .35), fill(length(vec2(ax - .072, p.y - 1.21)) - .0085, .004));
      c *= 1. - .5 * gauss2(vec2(p.x, p.y - .985), vec2(.005, .007));
      c *= 1. - .1 * gauss2(vec2(ax - .06, p.y - 1.165), vec2(.045, .009));
    }
  } else if (pat == 11. && !sleeve) {
    c = mix(c, c2, fill(abs(p.y - 1.13) - .03, px));
    c = mix(c, vec3(.88, .86, .82), fill(abs(abs(p.y - 1.13) - .037) - .0035, px));
  } else if (pat == 12.) {
    // Dress: small print and an open neckline.
    vec2 q = sleeve ? vec2(ax, p.y + p.z) * 26. : vec2(az * 4., p.y * 26.);
    q.x += .5 * mod(floor(q.y), 2.);
    c = mix(c, c2, fill(length(fract(q) - .5) - .2, fwidth(q.y)));
  }
  if ((pat == 12. || pat == 13.) && !sleeve && front) {
    float k = fill(1.29 + ax * ax * 12. - p.y, px);
    c = mix(c, skin, k);
  }
  return c;
}

vec3 paintLower(vec3 p, vec3 c, vec3 c2, bool skirt) {
  float pat = digit(vF1.w, 32.), px = pPx, u = vSt.x;
  if (skirt) {
    if (pat == 1.) c = flowers(vec2(u * 13., p.y * 12.), c, c2, c * .5);
    else if (pat == 2.) {
      float k = mod(p.y, .11);
      c = mix(c, c2, fill(abs(k - .012) - .006, px));
    } else if (pat == 3.) {
      vec2 q = vec2(u * 24., p.y * 24.);
      q.x += .5 * mod(floor(q.y), 2.);
      c = mix(c, c2, fill(length(fract(q) - .5) - .24, fwidth(q.y)));
    } else c = mix(c, c2, fill(abs(p.y - .56) - .013, px));
    return c;
  }
  if (pat == 1.) c = mix(c, c2, fill(abs(u - .25) * .42 - .014, px));
  else if (pat == 2.) {
    c = mix(c, c * 1.35 + .01, .6 * fill(length(vec2((abs(u - .5) - .5) * .42, p.y - .6) / vec2(.055, .13)) - 1., .06));
    c = mix(c, vec3(.62, .36, .1), .8 * fill(abs(abs(u - .25) * .42 - .004) - .0006, px));
  } else if (pat == 3.) {
    c = mix(c, c2, fill(abs(p.y - .545) - .01, px));
    c = mix(c, c2, .9 * fill(abs(u - .25) * .5 - .02 - (p.y - .5) * .05, px));
  } else if (pat == 4.) c = flowers(vec2(u * 6., p.y * 13.), c, c2, c * .5);
  return c;
}

void paintPeople(inout vec3 col) {
  vec3 p = vRest.xyz;
  vec3 c1 = hexc(vPk.x), c2 = hexc(vPk.y), c3 = hexc(vPk.z);
  vec3 c = c1;
  if (${slot('face')}) {
    c = paintFace(p, c1, c2, c3);
  } else if (${slot('skin')}) {
    if (vSt.y >= 4.) c *= mix(vec3(1.), SHADE, .6);
    else if (vSt.y >= 2.) {
      float nail = max(abs(vSt.x - .25) - .115, .82 - (vSt.y - 2.));
      c = mix(c * vec3(1., .93, .9), mix(c * 1.1 + vec3(.1, .06, .05), c2, step(12., digit(vF1.z, 1.))), fill(nail, .06));
    } else if (p.y < .19 && abs(p.x) < .2 && mod(floor(vF1.w / 2048.), 2.) > .5) {
      // White socks. With sandals. On purpose.
      c = mix(vec3(.82, .8, .76), vec3(.7, .1, .08), fill(abs(p.y - .165) - .006, pPx));
    } else {
      c *= 1. - .1 * gauss2(vec2(p.y - .46, max(0., -p.z)), vec2(.035, .05));
      float toe = abs(p.x) - .094;
      if (p.y < .06 && p.z > .11) {
        float g = min(min(abs(toe + .016), abs(toe - .0005)), min(abs(toe - .0125), abs(toe - .0235)));
        c *= 1. - .5 * fill(g - .0008, .002) * smoothstep(.12, .135, p.z);
      }
    }
  } else if (${slot('hair')}) {
    // One flat tone with a single gleam over the forehead; curls stay matt.
    float a = vSt.x > 180. ? vSt.x - 360. : vSt.x;
    float gleam = length(vec2(max(abs(a + 6.) - 34., 0.) * .46, (vSt.y - .47 - .00007 * a * a) * 60.)) - 2.4;
    c = mix(c1, c1 * 1.5 + .03, fill(gleam, pPx * UNITS));
  } else if (${slot('shirt')} || ${slot('sleeve')}) {
    c = paintShirt(p, c1, c2, c3, ${slot('sleeve')});
  } else if (${slot('trim')}) {
    float pat = mod(vF1.w, 32.);
    c = pat == 2. || pat == 4. || pat == 6. ? c2 : pat == 9. || pat == 10. || pat > 11. ? c3 : c1 * mix(vec3(1.), SHADE, vSt.y > 3. ? .25 : .8);
  } else if (${slot('lower')} || ${slot('skirt')}) {
    c = paintLower(p, c1, c2, ${slot('skirt')});
  } else if (${slot('shoe')}) {
    c = mix(c1, c2, .85 * fill(abs(p.z - .02 - (p.y - .06) * .6) - .009, pPx) * step(.03, p.y) * step(p.y, .085));
    float lace = max(abs(mod(p.z, .017) - .0085) - .0022, abs(abs(p.x) - .094) - .02);
    c = mix(c, vec3(.85), fill(lace, pPx) * step(.045, p.z) * step(p.z, .105) * step(.06, p.y));
  } else if (${slot('sole')}) {
    c *= p.y < .003 ? .5 : 1.;
  } else if (${slot('straw')}) {
    float px = pPx * UNITS, r = vSt.x, band = max(abs(p.y * UNITS - 45.) - 7.5, r - 51.5);
    c = mix(vec3(.79, .527, .195), vec3(.888, .665, .305), step(51.5, r));
    c = mix(c, vec3(.584, .328, .077), max(fill(abs(r - 71.) - 1.3, px) * step(vSt.y, .5), .55 * step(2.5, vSt.y)));
    c = mix(mix(c, vec3(.479, .03, .012), fill(band, px)), FACE_INK, fill(abs(band) - 1., px));
  } else if (${slot('feather')}) {
    // Five of them: team, white, gold, white, team.
    float i = floor(vSt.x * .25 + .5), x = abs(vSt.x - i * 4.);
    c = i == 2. ? GOLD : i == 1. || i == 3. ? WHITE : c1;
    c = mix(c, FACE_INK, step(.84, x) + step(.965, vSt.y));
  } else if (${slot('cloth')}) {
    // Zigzag of a head band.
    if (vSt.y > 19.) c = mix(c, WHITE, fill(abs((vSt.y - 20.5) * 48. - abs(fract(vSt.x) * 2. - 1.) * 6. + 3.) * .8 - 1.7, pPx * UNITS));
  } else if (${slot('dark')}) { c = vec3(.018, .018, .021); }
  else if (${slot('glass')}) { c = mix(vec3(.012, .017, .021), vec3(.45), step(seg(vSt, vec2(-.6, .3), vec2(-.15, .48)), .1)); }
  else if (${slot('screen')}) {
    vec2 q = vec2(p.x * 40., p.z * 60.);
    vec3 s = mix(vec3(.2, .5, .9), vec3(.95, .8, .5), step(.5, hash2(floor(q))));
    c = s * .5;
    pGlow = s * mix(.25, 1.1, uNight);
  } else if (${slot('metal')}) { c = vec3(.78, .72, .6); }
  else if (${slot('wood')}) { c = vec3(.27, .12, .045); }
  else if (${slot('flag')}) {
    vec2 q = vec2(vSt.x * .5, vSt.y * .34);
    float w = fwidth(q.x) + 1e-5;
    c = mix(c1, vec3(.9, .87, .82), fill(abs(q.y - .17) - .032, w));
    float k = crest(q - vec2(.25, .17), .088, iTeam());
    c = mix(mix(c, vec3(.9, .87, .82), fill(k - .013, w)), c1, fill(k, w));
  } else if (${slot('tinsel')}) {
    float h = hash2(floor(vSt * 2.));
    c = mix(c1, vec3(.92, .9, .86), step(.66, h)) * (h < .33 ? .75 : 1.1);
  } else if (${slot('cardboard')}) {
    float k = abs(mod(p.y - .935, .067) - .0335);
    c = vec3(.47, .27, .11);
    c *= 1. - .75 * fill(k - .0035, pPx);
  } else if (${slot('fruit')}) {
    float i = mod(vSt.x, 4.);
    c = i < .9 ? vec3(.85, .3, .03) : i < 1.9 ? vec3(.8, .56, .04) : i < 2.9 ? vec3(.22, .4, .05) : vec3(.62, .07, .04);
  } else if (${slot('cap')}) {
    float px = pPx * UNITS;
    vec2 q = p.xy * UNITS;
    if (vSt.y >= 2.) c *= SHADE;
    else if (p.z > 0.) {
      if (mod(floor(vF1.w / 4096.), 2.) > .5) {
        // Worn backwards: the strap, and the hair in the half-moon above it.
        float gap = max((length((q - vec2(0., 29.)) / vec2(19., 13.)) - 1.) * 13., 29. - q.y);
        c = mix(c * mix(vec3(1.), SHADE, fill(q.y - 30., px)), c3, fill(gap, px));
        c = mix(c, FACE_INK, fill(abs(gap) - 1.6, px));
      } else {
        float d = length(q - vec2(0., 53.)) - 10.;
        c = mix(c, WHITE, fill(d, px));
        if (iTeam() > 0.) c = mix(c, c1, fill(crest(q - vec2(0., 53.), 7., iTeam()), px));
        c = mix(c, FACE_INK, fill(abs(d) - 1.8, px));
      }
    }
  } else if (${slot('beads')}) {
    // A string of gold with one red stone.
    c = mix(GOLD, vec3(.745, .014, .02), step(min(vSt.x, 1. - vSt.x), .018));
  } else if (${slot('petal')}) { c = mix(vec3(1., .114, .275), FACE_INK, step(.9, vSt.y)); }
  else if (${slot('plastic')}) {
    // Gold: ties, earrings, and the hard hat with its two ribs.
    c = vSt.y >= 4. ? vec3(1., .32, .006) : mix(GOLD, vec3(.745, .254, 0.), vSt.y >= 1. ? fill(abs(abs(p.x * UNITS) - 13.) - 3., pPx * UNITS) : 0.);
  }
  else if (${slot('pack')}) {
    if (vSt.x < 2.) {
      float k = max(abs(p.x) - .085, abs(p.y - 1.1) - .06);
      c *= 1. - .55 * fill(abs(k) - .002, pPx) * step(p.z, -.2);
      c = mix(c, vec3(.05), .8 * fill(abs(p.y - 1.215 + p.x * p.x * 1.5) - .004, pPx));
    } else c *= .55;
  }
  // Open edges of hair, hats and collars are inked, as in the portraits: whoever sculpted them left no light there.
  col = mix(c, FACE_INK, step(vRest.w, .085));
}
`;
