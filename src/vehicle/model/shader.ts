/**
 * The motocar's own surface shader. Metal, wear, occlusion and glow are vertex attributes, so every rigid part of the
 * vehicle shares one material; rust, scratches and mud are flat patches cut out of a shared noise map.
 */
import * as THREE from 'three';
import { faceGlsl } from '../../gfx/face';
import { G } from '../../gfx/globals';
import { GLARE, inkShare } from '../../gfx/ink';
import { D, GLOW } from './kit';
import { grunge } from './textures';

/** Per-instance uniforms, written by the model every frame. */
export interface Look {
  uDirt: { value: number };
  uDamage: { value: number };
  /** Corrosion of the painted panels (rusty paint job). */
  uRust: { value: number };
  /** 1 when the livery is polished metal. */
  uShine: { value: number };
  /** Linear RGB per GLOW channel. */
  uGlow: { value: Float32Array };
  /** Pendulum x, pendulum z, flutter phase, flutter strength. */
  uSoft: { value: THREE.Vector4 };
  uBeat: { value: number };
  /** How far up in the air, in metres, ropes are that have just been thrown over the load. */
  uThrown: { value: number };
  uAtlas: { value: THREE.Texture | null };
  /** The driver's eyelids, where the eyes look (x, y) and the mouth, see gfx/face.ts. */
  uMood: { value: THREE.Vector4 };
  /** Linear colour of the eyebrows; w = 1 for a woman. */
  uBrow: { value: THREE.Vector4 };
}

const CHANNELS = Object.keys(GLOW).length;

export const createLook = (): Look => ({
  uDirt: { value: 0 }, uDamage: { value: 0 }, uRust: { value: 0 }, uShine: { value: 0 }, uGlow: { value: new Float32Array(CHANNELS * 3) },
  uSoft: { value: new THREE.Vector4() }, uBeat: { value: 0 }, uThrown: { value: 0 }, uAtlas: { value: null }, uMood: { value: new THREE.Vector4(1, 0, 0, 1) }, uBrow: { value: new THREE.Vector4() },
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
uniform float uThrown;
uniform float uDamage;
uniform sampler2D uNoise;
`;

const VERT_NORMAL = /* glsl */ `
vec3 objectNormal = vec3( normal );
vec3 softMove = vec3( 0.0 );
{
  float w = aFx.w / 255.0;
  if ( aFx.z > 5.5 ) {
    softMove = vec3( 0.0, uThrown * w, 0.0 );
  } else if ( aFx.z > 4.5 ) {
    // Hair: lifts and streams behind with the wind of the ride.
    float gust = min( uSoft.w, 1.1 ), ph = uSoft.z * 0.7 + position.y * 16.0 + position.x * 9.0;
    softMove = vec3( sin( ph ) * 0.05 * gust - uSoft.x * 0.1, ( 0.17 + 0.05 * sin( ph * 0.8 + 1.0 ) ) * gust, -0.26 * gust ) * w;
  } else if ( aFx.z > 3.5 ) {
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
uniform float uDirt, uDamage, uRust, uShine, uTime;
uniform vec3 uGlow[ ${CHANNELS} ];
uniform sampler2D uNoise;
#ifdef MOTO_SOLID
uniform sampler2D uAtlas;
#endif
#ifdef MOTO_RIDER
uniform vec4 uMood, uBrow;
uniform float uNight;
${faceGlsl}
#endif
float sMetal, sMud = 0.0;
`;

const FRAG_COLOR = /* glsl */ `
#include <color_fragment>
{
  int id = int( vKind.x + 0.5 );
  bool wood = id != 16 && id % 8 == 3;
  vec3 an = abs( vRestN );
  vec2 q = an.x > an.y && an.x > an.z ? vRest.zy : an.y > an.z ? vRest.zx : vRest.xy;
  // A fixed blurry level: a few large patches with clean outlines, and no seam where the projection turns a corner.
  vec4 blot = textureLod( uNoise, q * 0.9 + 0.21, 4.0 ), fine = textureLod( uNoise, q * 1.7, 2.6 );

  vec3 c = diffuseColor.rgb;
  #ifdef MOTO_SOLID
    if ( id == 16 ) c *= textureGrad( uAtlas, vMuv, dFdx( vMuv ), dFdy( vMuv ) ).rgb;
    else if ( id == ${D.strand} ) {
      // The shade between two strands, until they are too fine to tell apart.
      float lay = ( vMuv.x + vMuv.y ) * 3.0;
      c *= 1.0 - 0.45 * toonStep( 0.17 - abs( fract( lay ) - 0.5 ) ) * clamp( 1.7 - fwidth( lay ) * 2.5, 0.0, 1.0 );
    }
  #endif
  #ifdef MOTO_RIDER
    float unit = max( length( dFdx( vMuv ) ), length( dFdy( vMuv ) ) );
    if ( id == ${D.face} && vRestN.z > 0.0 ) {
      float light;
      c = mix( c, vec3( 0.745, 0.136, 0.102 ), 0.35 * uBrow.w * fill( length( vec2( abs( vMuv.x ) - 35.0, vMuv.y + 19.0 ) ) - 7.0, unit ) );
      c = drawFace( vMuv, unit, c, uBrow.rgb, vec4( uBrow.w, 0.0, 0.0, 1.0 - uBrow.w ), uMood, vec2( 0.6, 0.0 ), light );
      totalEmissiveRadiance += light * 0.3 * uNight;
    }
  #endif
  sMetal = vSurf.y;
  float wear = vSurf.z;
  #ifdef MOTO_PAINT
    sMetal = uShine;
    wear = min( 1.0, wear + uRust * ( wood ? 0.1 : 0.27 ) + uDamage * 0.2 );
  #endif

  // Rust eats metals and paint, everything else bleaches.
  float k = blot.g * 0.8 + fine.r * 0.2 + ( 1.0 - vSurf.w ) * 0.2 - 0.86 + wear * 0.7;
  float worn = step( 0.03, wear ), eaten = toonStep( k - 0.05 ) * worn, halo = toonStep( k ) * worn;
  #ifdef MOTO_PAINT
    c = mix( c, mix( c, vec3( 0.42, 0.17, 0.06 ), wood ? 0.15 : 0.5 ), halo );
    c = mix( c, wood ? vec3( 0.33, 0.19, 0.095 ) : vec3( 0.25, 0.085, 0.027 ), eaten );
    sMetal *= 1.0 - halo;
  #else
    if ( sMetal > 0.3 ) {
      c = mix( mix( c, c * vec3( 0.78, 0.56, 0.42 ), halo ), vec3( 0.27, 0.095, 0.03 ), eaten );
      sMetal *= 1.0 - eaten;
    } else c = mix( c, c * 0.75 + vec3( 0.045, 0.04, 0.03 ), halo * 0.6 );
  #endif

  #ifndef MOTO_RIDER
    // Dented panels darken; past half damage the scratches show bare metal, or pale wood.
    float hit = toonStep( blot.r - 0.92 + uDamage * 0.6 ) * step( 0.02, uDamage );
    c = mix( c, mix( c * 0.78, wood ? c * 1.25 : vec3( 0.5, 0.49, 0.47 ), toonStep( fine.b - 0.3 ) * step( 0.45, uDamage ) ), hit );
  #endif

  // Dust, then mud, climbs from the wheels upwards.
  float low = 1.0 - smoothstep( 0.1, 1.15, vRest.y ), need = blot.r * 0.75 + fine.g * 0.25, dirty = step( 0.001, uDirt );
  sMud = toonStep( uDirt * ( 0.08 + 1.2 * low ) - need ) * dirty;
  c = mix( c, vec3( 0.42, 0.25, 0.14 ), 0.4 * dirty * toonStep( uDirt * ( 0.2 + 1.5 * low ) - need ) );
  c = mix( c, vec3( 0.25, 0.11, 0.045 ), sMud );
  sMetal *= 1.0 - sMud;
  diffuseColor.rgb = c;

  int g = int( vKind.y + 0.5 );
  if ( g > 0 ) {
    vec3 e = uGlow[ g ];
    if ( g == ${GLOW.ledA} ) e *= 0.62 + 0.38 * sin( uTime * 5.0 - ( vRest.x + vRest.z ) * 9.0 );
    else if ( g == ${GLOW.ledB} ) e *= 0.4 + 0.6 * step( 0.0, sin( uTime * 4.0 + ( vRest.x - vRest.z ) * 22.0 ) );
    else if ( g == ${GLOW.guarana} ) e *= 0.7 + 0.5 * fine.g + 0.3 * sin( uTime * 7.0 - vRest.y * 40.0 );
    totalEmissiveRadiance += e * mix( vColor.rgb, c, 0.3 ) * ( 1.0 - sMud * 0.85 );
  }
}
`;

type Kind = 'solid' | 'rider' | 'paint' | 'glass';

function patch(m: THREE.MeshStandardMaterial, look: Look, kind: Kind) {
  m.vertexColors = true;
  m.defines = { ...m.defines, MOTO: '', ...(kind === 'paint' ? { MOTO_PAINT: '' } : kind === 'glass' ? { MOTO_GLASS: '' } : { MOTO_SOLID: '' }), ...(kind === 'rider' ? { MOTO_RIDER: '' } : {}) };
  m.customProgramCacheKey = () => `motocar-${kind}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, look, { uNoise: { value: grunge() }, uTime: G.uTime, uNight: G.uNight });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_BEGIN);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <emissivemap_fragment>', `toonOcclusion = ${kind === 'rider' ? `vKind.x > ${D.face}.0 - 0.5 ? 1.0 : ` : ''}vSurf.w;\nif ( sMetal > 0.5 ) diffuseColor.rgb *= toonMetal( normal );`);
    if (kind === 'solid') s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', inkShare(`vKind.x > ${D.strand}.0 - 0.5 ? 0.4 : 1.0`));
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
  paint: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  dispose(): void;
}

export function createSkins(look: Look): Skins {
  const solid = new THREE.MeshStandardMaterial();
  const rider = new THREE.MeshStandardMaterial();
  const paint = new THREE.MeshStandardMaterial();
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
    transparent: true, depthWrite: false, ...GLARE, side: THREE.DoubleSide,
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
    transparent: true, depthWrite: false, ...GLARE, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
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
