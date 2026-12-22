/**
 * The motocar's own surface shader. Roughness, metalness, wear and glow are vertex attributes, so every rigid part of
 * the vehicle shares one material; dirt, rust, scratches and wetness are layered on top from shared grunge maps.
 */
import * as THREE from 'three';
import { G } from '../../gfx/globals';
import { GLOW } from './kit';
import { sharedMaps } from './textures';

/** Per-instance uniforms, written by the model every frame. */
export interface Look {
  uDirt: { value: number };
  uDamage: { value: number };
  /** Corrosion of the painted panels (rusty paint job). */
  uRust: { value: number };
  /** Linear RGB per GLOW channel. */
  uGlow: { value: Float32Array };
  /** Pendulum x, pendulum z, flutter phase, flutter strength. */
  uSoft: { value: THREE.Vector4 };
  uBeat: { value: number };
  uAtlas: { value: THREE.Texture | null };
}

const CHANNELS = Object.keys(GLOW).length;

export const createLook = (): Look => ({
  uDirt: { value: 0 }, uDamage: { value: 0 }, uRust: { value: 0 }, uGlow: { value: new Float32Array(CHANNELS * 3) },
  uSoft: { value: new THREE.Vector4() }, uBeat: { value: 0 }, uAtlas: { value: null },
});

const VERT_PARS = /* glsl */ `
attribute vec4 aMat;
attribute vec4 aFx;
varying vec4 vSurf;
flat varying vec2 vKind;
varying vec3 vRest;
varying vec3 vRestN;
varying vec2 vMuv;
uniform vec4 uSoft;
uniform float uBeat;
uniform float uDamage;
uniform sampler2D uNoise;
`;

const VERT_NORMAL = /* glsl */ `
vec3 objectNormal = vec3( normal );
vec3 softMove = vec3( 0.0 );
{
  float w = aFx.w / 255.0;
  if ( aFx.z > 3.5 ) {
    float k = sin( uSoft.z * 0.55 + position.z * 8.0 + position.x * 4.0 );
    softMove = vec3( uSoft.x * 0.3 + k * 0.014, 0.0, uSoft.y * 0.3 + k * 0.016 ) * w;
  } else if ( aFx.z > 2.5 ) {
    softMove = vec3( 0.0, 0.0, - uBeat * w * 0.013 );
  } else if ( aFx.z > 1.5 ) {
    float d = w * 0.5, calm = 1.0 - min( uSoft.w, 1.0 );
    float ph = uSoft.z - d * 17.0 + position.y * 2.5 + position.x * 3.0;
    float k = 0.12 + 0.16 * uSoft.w;
    softMove = vec3( sin( ph ) * d * k, sin( ph * 0.7 + 1.0 ) * d * k * 0.3 - d * calm * 0.6, d * calm * 0.26 );
    objectNormal = normalize( objectNormal + vec3( 0.0, 0.0, sign( objectNormal.x ) * ( k * sin( ph ) - 17.0 * d * k * cos( ph ) ) * 0.6 ) );
  } else if ( aFx.z > 0.5 ) {
    softMove = vec3( uSoft.x, -0.5 * dot( uSoft.xy, uSoft.xy ), uSoft.y ) * w;
  }
}
vSurf = aMat;
vKind = aFx.xy;
vRest = position;
vRestN = normal;
vMuv = uv;
`;

const VERT_BEGIN = /* glsl */ `
vec3 transformed = position + softMove;
#ifdef MOTO_PAINT
  float dent = smoothstep( 0.55, 0.95, texture2D( uNoise, position.zy * 0.9 + position.x * 0.35 ).r );
  transformed -= normal * dent * uDamage * 0.03;
#endif
`;

const FRAG_PARS = /* glsl */ `
varying vec4 vSurf;
flat varying vec2 vKind;
varying vec3 vRest;
varying vec3 vRestN;
varying vec2 vMuv;
uniform float uDirt, uDamage, uRust, uRain, uTime;
uniform vec3 uGlow[ ${CHANNELS} ];
uniform sampler2D uNoise;
uniform highp sampler2DArray uDetail;
#ifdef MOTO_SOLID
uniform sampler2D uAtlas;
#endif

// Tiles per metre; normal, albedo and roughness strength of every detail layer.
const float D_SCALE[ 8 ] = float[ 8 ]( 4.5, 3.4, 9.0, 1.7, 7.0, 16.0, 9.0, 12.0 );
const vec3 D_AMP[ 8 ] = vec3[ 8 ]( vec3( 0.12, 0.6, 0.5 ), vec3( 0.14, 0.7, 0.45 ), vec3( 0.3, 1.0, 0.45 ), vec3( 0.8, 1.0, 0.5 ), vec3( 1.0, 1.0, 0.8 ), vec3( 0.5, 0.9, 0.0 ), vec3( 0.55, 0.9, 0.5 ), vec3( 1.0, 1.0, 0.0 ) );

float sRough, sMetal, sAo, sMud, sGloss;
vec3 sNormal;
vec2 sGx, sGy;

vec3 motoNormal( vec3 eye, vec3 n ) {
  vec3 q0 = dFdx( eye ), q1 = dFdy( eye ), a = cross( q1, n ), b = cross( n, q0 );
  vec3 T = a * sGx.x + b * sGy.x, B = a * sGx.y + b * sGy.y;
  float d = max( dot( T, T ), dot( B, B ) );
  float s = d == 0.0 ? 0.0 : inversesqrt( d );
  return normalize( mat3( T * s, B * s, n ) * sNormal );
}
`;

const FRAG_SURFACE = /* glsl */ `
#include <color_fragment>
{
  int id = int( vKind.x + 0.5 );
  bool own = id > 7 && id != 16;
  int lay = id == 16 ? 0 : id % 8;
  vec3 an = abs( vRestN ), dx = dFdx( vRest ), dy = dFdy( vRest );
  vec2 buv, bdx, bdy, mdx = dFdx( vMuv ), mdy = dFdy( vMuv );
  if ( an.x > an.y && an.x > an.z ) { buv = vRest.zy; bdx = dx.zy; bdy = dy.zy; }
  else if ( an.y > an.z ) { buv = vRest.zx; bdx = dx.zx; bdy = dy.zx; }
  else { buv = vRest.xy; bdx = dx.xy; bdy = dy.xy; }
  sGx = own ? mdx : bdx;
  sGy = own ? mdy : bdy;
  float sc = D_SCALE[ lay ];
  vec3 amp = D_AMP[ lay ];
  vec4 det = textureGrad( uDetail, vec3( ( own ? vMuv : buv + vRest.yzx.xy * 0.13 ) * sc, float( lay ) ), sGx * sc, sGy * sc );
  vec4 n1 = textureGrad( uNoise, buv * 1.35, bdx * 1.35, bdy * 1.35 );
  vec4 n2 = textureGrad( uNoise, buv * 5.1 + 0.37, bdx * 5.1, bdy * 5.1 );

  vec3 c = diffuseColor.rgb;
  sAo = vSurf.w;
  #ifdef MOTO_SOLID
    vec3 art = texture2D( uAtlas, vMuv ).rgb;
    if ( id == 16 ) c *= art;
  #endif
  c *= mix( 1.0, det.b * 2.0, amp.y );
  sRough = vSurf.x;
  sMetal = vSurf.y;
  sGloss = 1.0;
  #ifdef MOTO_PAINT
    // The livery decides the finish; painted boards stay duller than painted steel.
    sRough = roughness + vSurf.x - 0.32;
    sMetal = metalness;
    if ( lay == 3 ) sGloss = 0.2;
  #endif
  sRough = clamp( sRough + ( det.a - 0.5 ) * amp.z * ( 0.35 + sRough ), 0.03, 1.0 );
  sNormal = vec3( ( det.xy * 2.0 - 1.0 ) * amp.x, 1.0 );

  // Rust eats metals and paint, everything else bleaches.
  float wear = vSurf.z;
  #ifdef MOTO_PAINT
    wear = min( 1.0, wear + uRust * ( lay == 3 ? 0.1 : 0.27 ) + uDamage * 0.2 );
  #endif
  if ( wear > 0.0 ) {
    #ifdef MOTO_PAINT
      float k = n1.g * 0.68 + n2.r * 0.32 + ( 1.0 - sAo ) * 0.25;
    #else
      float k = n1.g * 0.3 + n2.g * 0.5 + n2.a * 0.2 + ( 1.0 - sAo ) * 0.25;
    #endif
    float eaten = smoothstep( 1.0 - wear - 0.05, 1.0 - wear + 0.05, k );
    float halo = smoothstep( 1.0 - wear - 0.24, 1.0 - wear, k );
    #ifdef MOTO_PAINT
      vec3 under = lay == 3 ? vec3( 0.26, 0.15, 0.075 ) * ( 0.5 + det.b * 1.4 ) : mix( vec3( 0.13, 0.042, 0.014 ), vec3( 0.36, 0.13, 0.04 ), n2.g );
      c = mix( c, lay == 3 ? c * 0.8 : mix( c, vec3( 0.42, 0.17, 0.06 ), 0.55 ), halo * 0.7 );
      c = mix( c, under, eaten );
      sRough = mix( sRough, 0.94, max( eaten, halo * 0.5 ) );
      sGloss *= 1.0 - max( eaten, halo * 0.6 );
      sNormal.xy += ( n2.ra - 0.5 ) * eaten * 0.5;
    #else
      if ( sMetal > 0.3 ) {
        vec3 rust = mix( vec3( 0.10, 0.034, 0.013 ), vec3( 0.40, 0.15, 0.045 ), n2.g );
        c = mix( c * mix( vec3( 1.0 ), vec3( 0.75, 0.5, 0.36 ), halo ), rust, eaten );
        sRough = mix( mix( sRough, 0.65, halo ), 0.95, eaten );
        sMetal *= 1.0 - eaten * 0.9;
        sNormal.xy += ( n2.ra - 0.5 ) * eaten * 0.45;
      } else {
        c = mix( c, c * 0.7 + vec3( 0.05, 0.043, 0.035 ), halo * 0.6 );
        sRough = mix( sRough, 0.95, halo * 0.8 );
      }
    #endif
  }

  // Oily grime settles where little light gets in.
  c *= mix( 1.0, 0.42 + 0.3 * n1.g, ( 1.0 - sAo ) * 0.75 );
  sRough = mix( sRough, 0.85, ( 1.0 - sAo ) * 0.35 );

  #ifndef MOTO_RIDER
  if ( uDamage > 0.0 ) {
    float hit = smoothstep( 1.0 - uDamage * 0.85, 1.12 - uDamage * 0.85, n1.r );
    float scratch = max( n2.b, n1.b ) * hit;
    #ifdef MOTO_PAINT
      c = mix( c, vec3( 0.5, 0.49, 0.47 ), scratch * 0.85 );
      sGloss *= 1.0 - max( scratch, hit * 0.7 );
      sRough = mix( sRough, 0.7, hit * 0.7 );
    #else
      c = mix( c, c * 0.5 + 0.12, scratch * 0.8 );
      sRough = mix( sRough, 0.7, hit * 0.4 );
    #endif
    c *= 1.0 - hit * 0.28 * uDamage;
  }
  #endif

  // Mud climbs from the wheels upwards.
  sMud = 0.0;
  if ( uDirt > 0.0 ) {
    float low = 1.0 - smoothstep( 0.1, 1.15, vRest.y );
    float need = n1.r * 0.6 + n2.g * 0.4;
    float mudAmount = uDirt * ( 0.08 + 1.2 * low );
    sMud = smoothstep( need - 0.06, need + 0.1, mudAmount ) * smoothstep( 0.0, 0.06, uDirt );
    float dust = uDirt * ( 0.16 + 0.4 * low ) * ( 0.6 + 0.4 * n1.g );
    vec3 mud = mix( vec3( 0.19, 0.078, 0.03 ), vec3( 0.40, 0.19, 0.082 ), n2.r * 0.7 + n1.a * 0.3 );
    c = mix( mix( c, vec3( 0.42, 0.25, 0.14 ), dust ), mud, sMud );
    sRough = mix( mix( sRough, 0.9, dust ), 0.96, sMud );
    sMetal *= 1.0 - max( sMud, dust * 0.8 );
    sGloss *= 1.0 - max( sMud, dust );
    sNormal.xy = mix( sNormal.xy, ( n2.rg - 0.5 ) * 0.9, sMud );
  }

  c *= 1.0 - uRain * 0.22 * ( 1.0 - sMetal ) * smoothstep( 0.3, 0.8, sRough );
  sRough = mix( sRough, sRough * 0.45 + 0.03, uRain * 0.75 );
  diffuseColor.rgb = c;

  int g = int( vKind.y + 0.5 );
  if ( g > 0 ) {
    vec3 e = uGlow[ g ];
    if ( g == ${GLOW.ledA} ) e *= 0.62 + 0.38 * sin( uTime * 5.0 - ( vRest.x + vRest.z ) * 9.0 );
    else if ( g == ${GLOW.ledB} ) e *= 0.4 + 0.6 * step( 0.0, sin( uTime * 4.0 + ( vRest.x - vRest.z ) * 22.0 ) );
    else if ( g == ${GLOW.guarana} ) e *= 0.7 + 0.5 * n2.g + 0.3 * sin( uTime * 7.0 - vRest.y * 40.0 );
    totalEmissiveRadiance += e * mix( vColor.rgb, c, 0.3 ) * ( 1.0 - sMud * 0.85 );
  }
}
`;

const FRAG_AO = /* glsl */ `
reflectedLight.indirectDiffuse *= sAo;
reflectedLight.directDiffuse *= 0.55 + 0.45 * sAo;
{
  float occ = computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), sAo, material.roughness );
  reflectedLight.indirectSpecular *= occ;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= occ;
  #endif
}
`;

type Kind = 'solid' | 'rider' | 'paint' | 'glass';

function patch(m: THREE.MeshStandardMaterial, look: Look, kind: Kind) {
  const maps = sharedMaps();
  m.vertexColors = true;
  m.defines = { ...m.defines, MOTO: '', ...(kind === 'paint' ? { MOTO_PAINT: '' } : kind === 'glass' ? { MOTO_GLASS: '' } : { MOTO_SOLID: '' }), ...(kind === 'rider' ? { MOTO_RIDER: '' } : {}) };
  m.customProgramCacheKey = () => `motocar-${kind}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, look, { uNoise: { value: maps.noise }, uDetail: { value: maps.detail }, uTime: G.uTime, uRain: G.uRain });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_BEGIN);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = motoNormal( - vViewPosition, normal );')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= sGloss;
        #endif`)
      .replace('#include <aomap_fragment>', FRAG_AO);
    if (kind === 'glass') {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        diffuseColor.a = clamp( opacity + pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 3.0 ) * 0.7 + sMud * 0.6 + dot( totalEmissiveRadiance, vec3( 0.2 ) ), 0.0, 1.0 );
        #include <opaque_fragment>`);
    }
  };
}

export interface Skins {
  solid: THREE.MeshStandardMaterial;
  rider: THREE.MeshStandardMaterial;
  paint: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshStandardMaterial;
  dispose(): void;
}

export function createSkins(look: Look): Skins {
  const solid = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const rider = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const paint = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05 });
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.22, depthWrite: false });
  patch(solid, look, 'solid');
  patch(rider, look, 'rider');
  patch(paint, look, 'paint');
  patch(glass, look, 'glass');
  return {
    solid, rider, paint, glass,
    dispose() {
      for (const m of [solid, rider, paint, glass]) m.dispose();
    },
  };
}

/** Headlight shaft: a cone along +Z, `BEAM.length` long. */
export const BEAM = { length: 7.5, near: 0.075, far: 1.75 } as const;

/** Soft-edged additive shaft; the falloff is worked out per pixel from the true cone normal. `strength` follows darkness. */
export const createBeamMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { strength: { value: 0 }, tint: { value: new THREE.Color(1, 0.86, 0.62) } },
    vertexShader: `varying vec3 vP; flat varying vec3 vEye;
      void main() { vP = position; vEye = ( inverse( modelViewMatrix ) * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: `uniform float strength; uniform vec3 tint; varying vec3 vP; flat varying vec3 vEye;
      void main() {
        vec3 n = normalize( vec3( normalize( vP.xy ), -${((BEAM.far - BEAM.near) / BEAM.length).toFixed(4)} ) ), v = vEye - vP;
        float t = vP.z / ${BEAM.length.toFixed(1)}, d = length( v );
        float a = pow( abs( dot( n, v / d ) ), 2.4 ) * pow( max( 0.0, 1.0 - t ), 2.6 ) * smoothstep( 0.0, 0.02, t ) * strength * smoothstep( 0.4, 2.0, d );
        gl_FragColor = vec4( tint * a, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/** Neon glow painted on the road under the chassis. */
export const createUnderglowMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { strength: { value: 0 }, tint: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform float strength; uniform vec3 tint; varying vec2 vP;
      void main() {
        vec2 q = max( abs( vP ) - vec2( 0.42, 0.5 ), 0.0 ) / vec2( 0.58, 0.5 );
        float a = pow( max( 0.0, 1.0 - length( q ) ), 2.2 ) * strength;
        gl_FragColor = vec4( tint * a, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
