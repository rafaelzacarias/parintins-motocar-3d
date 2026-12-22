/** GLSL for the people: skeletal vertex stage and procedurally painted skin, faces, hair and clothes. */
import { CLIP_LIST, FRAMES } from './clips';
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
flat varying float vSolid;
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
flat varying float vSolid;
uniform float uTime, uNight;
float pRough = .8, pMetal = 0., pBump = 0., pSkin = 0.;
vec3 pGlow = vec3(0.);
// Metres of the rest pose covered by one pixel.
float pPx;

${sharedGlsl}
float hash2(vec2 p) { return fract(sin(dot(p, vec2(41.317, 289.13))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1., 1.)), f.x), f.y);
}
float noise3(vec3 p) {
  float z = floor(p.z), t = fract(p.z);
  t *= t * (3. - 2. * t);
  return mix(noise2(p.xy + z * vec2(37.1, 17.7)), noise2(p.xy + (z + 1.) * vec2(37.1, 17.7)), t);
}
// Distance to the nearest of a jittered set of points: tight round curls.
float curls3(vec3 p) {
  vec3 i = floor(p - .5), f = p - i;
  float d = 9.;
  for (int k = 0; k < 8; k++) {
    vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2));
    float h = hash2(i.xy + o.xy + (i.z + o.z) * vec2(13.7, 5.3));
    vec3 q = o + .06 + .88 * vec3(h, fract(h * 57.), fract(h * 113.)) - f;
    d = min(d, dot(q, q));
  }
  return sqrt(d);
}
float fill(float d, float w) { return clamp(.5 - d / max(w, 1e-5), 0., 1.); }
float gauss2(vec2 p, vec2 s) { p /= s; return exp(-dot(p, p)); }
float seg(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }
${crestGlsl}
float digit(float v, float b) { return mod(floor(v / b), 16.); }
// 0 none, 1 Garantido, 2 Caprichoso
float iTeam() { return mod(floor(vF1.w / 512.), 4.); }

vec3 paintFace(vec3 f, vec3 skin, vec3 hair, vec3 team) {
  vec3 c = skin;
  float px = pPx, ax = abs(f.x), sd = f.x < 0. ? -1. : 1.;
  float D = vF1.z;
  float fem = digit(D, 1.) / 15., age = digit(D, 16.) / 15., beard = digit(D, 256.), paint = digit(D, 4096.), es = .84 + digit(D, 65536.) * .03;
  float open = vF0.x, mouth = vF0.w, smile = vF1.x, brow = vF1.y;
  float front = smoothstep(.0, .03, f.z);

  // Blood under the skin: cheeks, nose, chin; darker sockets and temples.
  float blush = gauss2(vec2(ax - .055, f.y + .04 - smile * .006), vec2(.023, .018)) + .55 * gauss2(vec2(f.x, f.y + .037), vec2(.017, .014)) + .3 * gauss2(vec2(f.x, f.y + .122), vec2(.02, .014));
  float burn = paint == 5. ? .9 : 0.;
  c = mix(c, c * vec3(1.1, .68, .62), clamp(front * blush * (.42 + .16 * fem + burn), 0., .95));
  if (burn > 0.) c = mix(c, c * vec3(1.08, .7, .66), .5 * front * gauss2(vec2(f.x, f.y - .062), vec2(.06, .025)));
  c *= 1. - front * .17 * gauss2(vec2(ax - .041, f.y - .001), vec2(.027, .02));
  c *= mix(vec3(1.), vec3(.93, .87, .85), front * gauss2(vec2(f.x, f.y + .056), vec2(.016, .005)));
  if (front <= 0.) return c;

  // Years of sun and laughter.
  if (age > .35) {
    float l = 0.;
    for (float i = 0.; i < 3.; i++) l = max(l, fill(abs(f.y - .058 - i * .0125 + ax * ax * 1.8) - .0004, .0016) * smoothstep(.052, .03, ax));
    l = max(l, fill(seg(vec2(ax, f.y), vec2(.0225, -.045), vec2(.0375, -.074)) - .0005, .002));
    for (float i = -1.; i < 2.; i++) l = max(l, .8 * fill(seg(vec2(ax, f.y), vec2(.0715, -.001 + i * .004), vec2(.0835, -.001 + i * .0115)) - .0003, .0013));
    l = max(l, .7 * fill(abs(length(vec2((ax - .043) * .8, f.y + .0085)) - .0165) - .0004, .0018) * step(f.y, -.014));
    c *= 1. - .34 * age * l;
  }

  // Beard: 1-4 stubble, 5-9 goatee, 10+ full.
  vec2 m = vec2(f.x, f.y + .0795);
  if (beard > 0.) {
    float lipHole = length(vec2(f.x / .0275, (m.y + .001) / .0115)) - 1.;
    float edge = -.0575 + smoothstep(.026, .09, ax) * .068;
    float d = max(f.y - edge, -lipHole * .012);
    d = max(d, .0095 - length(vec2(f.x * .55, f.y + .0495)));
    if (beard > 4. && beard < 10.) d = max(d, ax - .034 + smoothstep(-.09, -.06, f.y) * .004);
    float n = noise2(f.xy * 900.) * .5 + noise2(f.xy * 380.) * .5;
    float k = smoothstep(.004, -.007, d + (n - .5) * .006);
    c = mix(c, hair * (.75 + .6 * n), k * (beard < 5. ? .2 + beard * .055 : .9));
  }

  // Festival face paint.
  if (paint > 0. && paint < 5.) {
    vec3 white = vec3(.86, .84, .8);
    float a1 = 0., a2 = 0.;
    if (paint == 1.) {
      a1 = fill(seg(vec2(ax, f.y), vec2(.037, -.026), vec2(.08, -.012)) - .0042, px);
      a2 = fill(seg(vec2(ax, f.y), vec2(.039, -.0385), vec2(.082, -.0255)) - .0042, px);
    } else if (paint == 2.) {
      float k = crest(vec2(ax - .06, f.y + .04) * vec2(1.25, 1.), .0135, iTeam());
      a2 = fill(k - .0028, px);
      a1 = fill(k, px);
    } else if (paint == 3.) {
      a1 = fill(abs(f.y + .002 - ax * .06) - .0165, px) * smoothstep(.098, .09, ax);
      float dots = length(vec2(mod(ax, .0115) - .00575, f.y + .0225 - ax * .06)) - .0026;
      a2 = fill(dots, px) * step(.012, ax) * step(ax, .08);
    } else {
      a1 = fill(abs(f.y - .058 + ax * ax * 2.) - .0055, px);
      a2 = max(fill(abs(f.y - .0665 + ax * ax * 2.) - .0016, px), fill(seg(vec2(ax, f.y), vec2(.04, -.055), vec2(.085, -.034)) - .0017, px));
      a2 = max(a2, fill(seg(vec2(ax, f.y), vec2(.041, -.063), vec2(.085, -.043)) - .0017, px));
      a1 = max(a1, fill(abs(f.x) - .0045, px) * step(f.y, -.092));
    }
    float rub = .86 + .14 * noise2(f.xy * 300.);
    c = mix(c, team, a1 * rub);
    c = mix(c, white, a2 * rub);
  }

  // Eyebrows.
  float bt = digit(D, 1048576.) / 15.;
  vec2 b = vec2(ax - .0445, f.y - .0345 - brow * .0085 - (es - 1.) * .012);
  float t = clamp(b.x / .0265, -1., 1.);
  float by = .0042 * (1. - t * t) - .0018 * t - brow * .0022 * t;
  float bh = mix(.0050, .0031, fem) * (.75 + .6 * bt) * mix(1., .35, smoothstep(.0, 1., t)) * mix(.72, 1., smoothstep(-1., -.6, t));
  float bd = max(abs(b.y - by) - bh, abs(b.x) - .0265);
  c = mix(c, hair * .85, fill(bd, max(px, .0016)) * (.93 - .15 * age));

  // Mouth. The lips part along yT / yB.
  float mw = mix(.0265, .0238, fem) * (1. + .16 * max(smile, 0.) + .1 * mouth);
  float mt = min(ax / mw, 1.), arch = 1. - mt * mt;
  float ys = smile * .0105 * (mt * mt - .38) - (smile < 0. ? .003 : 0.);
  float yT = ys + .0012 * arch * mouth, yB = yT - mouth * .0275 * sqrt(max(arch, 0.));
  float full = mix(.86, 1.12, fem);
  float bow = 1. - .3 * exp(-pow2(f.x / .0048)) + .12 * exp(-pow2((ax - .0085) / .005));
  float upper = max(yT - m.y, m.y - yT - .0062 * full * arch * bow);
  float lower = max(m.y - yB, yB - .0085 * full * arch - m.y);
  float side = ax - mw;
  float polish = fem * digit(D, 1.) > 9. ? step(.5, hash2(vec2(floor(D * .37), 3.1))) : 0.;
  vec3 lip = mix(skin * vec3(.86, .5, .46), mix(vec3(.5, .035, .05), team, .25), polish * .8);
  c = mix(c, lip * .84, fill(max(upper, side), max(px, .0012)) * .9);
  c = mix(c, lip * 1.12 + .012, fill(max(lower, side), max(px, .0012)) * .9);
  float gap = max(max(m.y - yT, yB - m.y), side);
  if (mouth > .015) {
    vec3 inner = vec3(.075, .012, .014);
    inner = mix(inner, vec3(.55, .13, .12), fill(length(vec2(f.x / .0135, (m.y - yB) / (.004 + .009 * mouth))) - 1., .25));
    float teeth = max(yT - min(.0066, .2 * (yT - yB) + .0035) - m.y, ax - mw * .86);
    inner = mix(inner, vec3(.84, .82, .77) * (1. - .22 * smoothstep(.55, 1., mt)), fill(teeth, px));
    c = mix(c, inner, fill(gap, px));
    pRough = mix(pRough, .3, fill(gap, px));
  }
  float seam = abs(m.y - (mouth > .015 ? yT : ys)) - .00085 * (1. - .4 * mt);
  c = mix(c, skin * vec3(.26, .11, .1), fill(max(seam, ax - mw * 1.03), max(px, .001)) * (mouth > .015 ? .5 : .85));
  // Corner dimples deepen with a smile.
  c *= 1. - .3 * max(smile, 0.) * gauss2(vec2(ax - mw * 1.09, m.y - smile * .0068), vec2(.0032, .0042));
  c *= 1. - .16 * gauss2(vec2(f.x, m.y - yB + .0125), vec2(.014, .0032));

  // Nostrils.
  c = mix(c, skin * vec3(.3, .16, .14), .75 * gauss2(vec2(ax - .0078, f.y + .0478), vec2(.0034, .0021)));

  // Eyes: almond opening between two parabolas; e.x grows towards the temple.
  vec2 e = vec2(ax - .0438, f.y + .0012);
  e.y -= e.x * .13;
  vec2 r = vec2(.0232, .0178) * vec2(mix(1., es, .6), es);
  float x = e.x / r.x, x2 = x * x, lid = 1. - x2 * (.72 + .28 * x2);
  float lowY = -.70 * r.y * lid, topY = r.y * lid, dy = r.y / r.x * (1.44 * x + 1.12 * x2 * x);
  float o1 = clamp(open * .86, 0., 1.15);
  float upY = mix(lowY, topY, o1);
  float kU = sqrt(1. + dy * dy * o1 * o1), kL = sqrt(1. + dy * dy * .5);
  float dU = (e.y - upY) / kU, dL = (lowY - e.y) / kL;
  float eye = max(dU, dL);
  // Skin of the lids, crease, and the shadow it casts.
  float inOpen = fill(max((e.y - topY) / kL, dL), .0012);
  c = mix(c, skin * mix(vec3(.80, .70, .68), team * .8 + skin * .25, fem > .6 ? polish * .55 : 0.), inOpen * .9);
  c = mix(c, skin * .52, .55 * fill(abs((e.y - topY - .0046 * es) / kL) - .0006, .0014) * smoothstep(1.02, .8, abs(x)));
  vec2 g = vec2(sd * e.x, e.y);
  float rI = .0124 * es;
  vec2 ic = vec2(vF0.y * .0062, vF0.z * .0038 + .0012);
  float di = length(g - ic);
  vec3 white = vec3(.83, .80, .76) * mix(.55, 1., smoothstep(0., .0062, -dU)) * mix(vec3(1.), vec3(.93, .72, .66), smoothstep(.62, 1., abs(x)));
  vec3 irisC = mix(vec3(.115, .043, .014), vec3(.21, .1, .032), step(.8, hash2(vec2(D, 7.7))));
  float glowI = smoothstep(.2, 1.1, (ic.y - g.y) / rI + .35);
  vec3 iris = irisC * (.42 + 1.9 * glowI) * (.85 + .3 * noise2(vec2(atan(g.y - ic.y, g.x - ic.x) * 6., 1.)));
  iris *= mix(.35, 1., fill(di - rI * .84, .0018));
  vec3 ball = mix(white, iris * mix(.45, 1., smoothstep(0., .005, -dU)), fill(di - rI, max(px, .0009)));
  ball = mix(ball, vec3(.006), fill(di - rI * .47, max(px, .0007)));
  float inEye = fill(eye, px);
  // Catch lights are drawn, not reflected: they have to survive any lighting.
  float hi = fill(length(g - ic - vec2(.0036, .0044) * es) - .0031 * es, px) + .55 * fill(length(g - ic + vec2(.0037, .0040) * es) - .0015 * es, px);
  c = mix(c, ball, inEye);
  pGlow += vec3(1., .97, .92) * hi * inEye * mix(.55, .2, uNight);
  pRough = mix(pRough, .16, inEye);
  pSkin *= 1. - inEye;
  // Lash line, thicker and winged on women.
  float lash = mix(.0015, .0025, fem) * es * smoothstep(-1.1, -.3, x);
  float wing = fem > .5 ? fill(seg(e, vec2(r.x * .8, r.y * .30 * o1), vec2(r.x * 1.22, r.y * (.42 * o1 + .02))) - .0011, px) : 0.;
  float line = max(fill(max(abs(dU - lash * .3) - lash, abs(e.x) - r.x * 1.03), max(px, .0008)), wing);
  c = mix(c, vec3(.012, .007, .006), line * .95);
  c = mix(c, skin * .4, .5 * fill(max(abs(dL) - .0006, abs(e.x) - r.x * .96), max(px, .001)));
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
      if (btn < .001) { c = vec3(.75, .5, .16); pMetal = .8; pRough = .35; }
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
    pRough = mix(pRough, .5, k);
  } else if (pat == 9.) {
    // Vest top: straps over bare shoulders.
    float dip = front ? 1.285 : 1.32;
    float neckHole = p.y - dip - ax * ax * 9.;
    float armHole = 1.235 - p.y + pow2(max(0., .158 - ax)) * 34.;
    float skinK = max(fill(-neckHole, px), fill(armHole, px));
    if (sleeve) skinK = 1.;
    c = mix(mix(c, c * .6, fill(abs(max(-neckHole, armHole) - .006) - .001, px) * (1. - skinK)), skin, skinK);
    pSkin = max(pSkin, skinK);
    pRough = mix(pRough, .56, skinK);
  } else if (pat == 10.) {
    c = skin;
    pSkin = 1.;
    pRough = .55;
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
    pSkin = max(pSkin, k);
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
      pBump += .003 * smoothstep(.0, .11, k);
    } else if (pat == 3.) {
      vec2 q = vec2(u * 24., p.y * 24.);
      q.x += .5 * mod(floor(q.y), 2.);
      c = mix(c, c2, fill(length(fract(q) - .5) - .24, fwidth(q.y)));
    } else c = mix(c, c2, fill(abs(p.y - .56) - .013, px));
    return c;
  }
  if (pat == 1.) c = mix(c, c2, fill(abs(u - .25) * .42 - .014, px));
  else if (pat == 2.) {
    c *= .86 + .3 * noise2(vec2(u * 170., p.y * 26.));
    c = mix(c, c * 1.55 + .01, .5 * gauss2(vec2((abs(u - .5) - .5) * .42, p.y - .6), vec2(.05, .14)));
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
  float cloth = 0.;
  if (${slot('face')}) {
    pSkin = 1.;
    pRough = .54;
    c = paintFace(p, c1, c2, c3);
  } else if (${slot('skin')}) {
    pSkin = 1.;
    pRough = .56;
    if (vSt.y >= 4.) c *= vec3(1., .82, .78);
    else if (vSt.y >= 2.) {
      float nail = max(abs(vSt.x - .25) - .115, .82 - (vSt.y - 2.));
      c = mix(c * vec3(1., .93, .9), mix(c * 1.1 + vec3(.1, .06, .05), c2, step(12., digit(vF1.z, 1.))), fill(nail, .06));
    } else if (p.y < .19 && abs(p.x) < .2 && mod(floor(vF1.w / 2048.), 2.) > .5) {
      // White socks. With sandals. On purpose.
      c = mix(vec3(.82, .8, .76), vec3(.7, .1, .08), fill(abs(p.y - .165) - .006, pPx));
      cloth = 1.;
      pSkin = 0.;
    } else {
      c *= 1. - .1 * gauss2(vec2(p.y - .46, max(0., -p.z)), vec2(.035, .05));
      float toe = abs(p.x) - .094;
      if (p.y < .06 && p.z > .11) {
        float g = min(min(abs(toe + .016), abs(toe - .0005)), min(abs(toe - .0125), abs(toe - .0235)));
        c *= 1. - .5 * fill(g - .0008, .002) * smoothstep(.12, .135, p.z);
      }
    }
  } else if (${slot('hair')}) {
    bool curls = vSt.y > 5.;
    float v = curls ? vSt.y - 10. : vSt.y, s;
    if (curls) {
      s = 1. - smoothstep(.1, .85, curls3(p * 62.)) * smoothstep(.012, .004, pPx);
      c = c1 * (.55 + .75 * s) + .008 * s;
      pBump = s * .0065;
      pRough = .66;
    } else {
      float fine = smoothstep(.0032, .0012, pPx), broad = smoothstep(.009, .003, pPx);
      s = .5 + (noise2(vec2(vSt.x * 2.4, v * 2.6)) - .5) * .75 * broad + (noise2(vec2(vSt.x * 7., v * 1.7)) - .5) * .45 * fine;
      c = c1 * (.6 + .85 * s) + .007 * s;
      pBump = s * .0016;
      pRough = .46;
    }
    c = mix(c, c * .6 + c3 * .22, .55 * smoothstep(.93, 1., v) * step(v, 1.));
  } else if (${slot('shirt')} || ${slot('sleeve')}) {
    cloth = 1.;
    c = paintShirt(p, c1, c2, c3, ${slot('sleeve')});
  } else if (${slot('trim')}) {
    float pat = mod(vF1.w, 32.);
    c = pat == 2. || pat == 4. || pat == 6. ? c2 : pat == 9. || pat == 10. || pat > 11. ? c3 : c1 * .84;
    if (pat == 9. || pat == 10. || pat > 11.) pSkin = 1.;
    cloth = 1.;
  } else if (${slot('lower')} || ${slot('skirt')}) {
    cloth = 1.;
    c = paintLower(p, c1, c2, ${slot('skirt')});
  } else if (${slot('cloth')}) cloth = 1.;
  else if (${slot('shoe')}) {
    pRough = .5;
    c = mix(c1, c2, .85 * fill(abs(p.z - .02 - (p.y - .06) * .6) - .009, pPx) * step(.03, p.y) * step(p.y, .085));
    float lace = max(abs(mod(p.z, .017) - .0085) - .0022, abs(abs(p.x) - .094) - .02);
    c = mix(c, vec3(.85), fill(lace, pPx) * step(.045, p.z) * step(p.z, .105) * step(.06, p.y));
  } else if (${slot('sole')}) {
    pRough = .75;
    c *= p.y < .003 ? .5 : 1.;
  } else if (${slot('straw')}) {
    float r = vSt.y > 2.5 ? vSt.y - 3. : vSt.y;
    float w = sin(vSt.x * 565. + floor(r * 34.) * 3.14159) * sin(r * 107.);
    float fade = smoothstep(.006, .002, pPx);
    c = vec3(.66, .46, .2) * (.88 + .22 * w * fade) * (.9 + .2 * noise2(vec2(vSt.x * 60., r * 9.)));
    pBump = w * fade * .0012;
    float rib = fill(abs(p.y - .073) - .0135, pPx) * step(r, 1.05) * step(vSt.y, 2.5);
    c = mix(c, c1, rib);
    pRough = .85;
  } else if (${slot('feather')}) {
    bool odd = vSt.x > 2.;
    float x = odd ? vSt.x - 4. : vSt.x, v = vSt.y;
    c = odd ? vec3(.86, .82, .74) : c1;
    c = mix(c, odd ? c1 : vec3(.95, .55, .05), smoothstep(.70, .74, v + abs(x) * .06));
    c *= .82 + .18 * sin((v * 1.2 - abs(x) * .22) * 150.) * smoothstep(.004, .0015, pPx);
    c = mix(c, vec3(.9, .85, .7), fill(abs(x) - .09 * (1. - v), .08));
    pRough = .6;
  } else if (${slot('dark')}) { c = vec3(.018, .018, .021); pRough = .38; }
  else if (${slot('glass')}) { c = vec3(.012, .016, .024) + .05 * smoothstep(.2, 1., p.y * 12.); pRough = .07; pMetal = .25; }
  else if (${slot('screen')}) {
    vec2 q = vec2(p.x * 40., p.z * 60.);
    vec3 s = mix(vec3(.2, .5, .9), vec3(.95, .8, .5), step(.5, hash2(floor(q))));
    c = s * .5;
    pGlow = s * mix(.25, 1.1, uNight);
    pRough = .15;
  } else if (${slot('metal')}) { c = vec3(.78, .72, .6); pRough = .28; pMetal = .9; }
  else if (${slot('wood')}) { c = vec3(.27, .12, .045) * (.75 + .5 * noise2(vec2(vSt.x * 9., p.y * 40. + p.z * 40.))); pRough = .5; }
  else if (${slot('flag')}) {
    vec2 q = vec2(vSt.x * .5, vSt.y * .34);
    float w = fwidth(q.x) + 1e-5;
    c = mix(c1, vec3(.9, .87, .82), fill(abs(q.y - .17) - .032, w));
    float k = crest(q - vec2(.25, .17), .088, iTeam());
    c = mix(mix(c, vec3(.9, .87, .82), fill(k - .013, w)), c1, fill(k, w));
    cloth = .6;
  } else if (${slot('tinsel')}) {
    float h = hash2(floor(vSt * 2.));
    c = mix(c1, vec3(.92, .9, .86), step(.66, h)) * (.7 + .6 * hash2(floor(vSt * vec2(9., 5.))));
    pRough = .3;
    pMetal = .35;
  } else if (${slot('cardboard')}) {
    float k = abs(mod(p.y - .935, .067) - .0335);
    c = vec3(.47, .27, .11) * (.75 + .45 * noise3(p * vec3(16., 130., 16.)));
    c *= 1. - .75 * fill(k - .0035, pPx);
    pRough = .8;
  } else if (${slot('fruit')}) {
    float i = mod(vSt.x, 4.);
    c = i < .9 ? vec3(.85, .3, .03) : i < 1.9 ? vec3(.8, .56, .04) : i < 2.9 ? vec3(.22, .4, .05) : vec3(.62, .07, .04);
    c *= .85 + .3 * noise3(p * 70.);
    pRough = .45;
  } else if (${slot('cap')}) {
    cloth = 1.;
    if (vSt.y < 1.5) {
      float k = abs(fract(vSt.x * 6. + .5) - .5) / 6. * .6;
      c *= 1. - .35 * fill(k - .0008, pPx);
      float team = iTeam();
      if (mod(floor(vF1.w / 4096.), 2.) > .5) {
        // Worn backwards: the strap and the half-moon gap show at the front.
        float gap = max(length(vec2(p.x, p.y - .072)) - .027, .076 - p.y);
        if (p.z > 0.) c = mix(mix(c, c * .55, fill(gap - .003, pPx)), c3 * .8, fill(gap, pPx));
      } else if (p.z > 0.) {
        float d = team > 0. ? crest(vec2(p.x, p.y - .089), .0175, team) : max(abs(p.x) - .026, abs(p.y - .088) - .011);
        c = mix(c, vec3(.9, .87, .8), fill(d, pPx));
      }
    } else c *= 1. - .25 * fill(abs(mod(vSt.y * 5., 1.) - .5) - .06, .12);
  } else if (${slot('beads')}) {
    float i = floor(vSt.x * 40.);
    float h = mod(i, 5.);
    c = h < 1. ? vec3(.8, .06, .03) : h < 2. ? vec3(.9, .85, .75) : h < 3. ? c1 : h < 4. ? vec3(.02) : vec3(.9, .6, .06);
    c *= .55 + .45 * smoothstep(.0, .25, .5 - abs(fract(vSt.x * 40.) - .5));
    pRough = .35;
  } else if (${slot('petal')}) { c = mix(c1 * vec3(.55, .3, .4), c1 * 1.1 + .04, smoothstep(0., .6, vSt.y)); pRough = .6; }
  else if (${slot('plastic')}) { c = vec3(.88, .5, .02); pRough = .3; }
  else if (${slot('pack')}) {
    cloth = 1.;
    if (vSt.x < 2.) {
      float k = max(abs(p.x) - .085, abs(p.y - 1.1) - .06);
      c *= 1. - .55 * fill(abs(k) - .002, pPx) * step(p.z, -.2);
      c = mix(c, vec3(.05), .8 * fill(abs(p.y - 1.215 + p.x * p.x * 1.5) - .004, pPx));
    } else c *= .55;
  }
  if (cloth > 0. && pSkin < .5) {
    // Soft creases plus a hint of weave.
    float n = noise3(p * vec3(15., 11., 15.)) + .5 * noise3(p * vec3(31., 19., 31.) + 5.);
    pBump += n * .0052 * cloth;
    c *= .93 + .1 * n + .05 * (hash2(floor(p.xy * 900.)) - .5) * smoothstep(.002, .0008, pPx);
    pRough = max(pRough, .84);
  }
  col = c;
}
`;
