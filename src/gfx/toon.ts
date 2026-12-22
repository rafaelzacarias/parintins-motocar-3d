/**
 * The look of the whole game: flat colours with one hard edge between light and shade.
 * Import this module before any material compiles. It replaces the fragment stage of MeshStandardMaterial, so every
 * material is lit the same way and only has to provide a colour; roughness, metalness and reflections do not exist.
 *
 * Places a material patch (onBeforeCompile) can hook into, in order of execution:
 *   common, map_fragment, color_fragment     write `diffuseColor`
 *   alphatest_fragment
 *   normal_fragment_begin                    declares `normal` (view space)
 *   emissivemap_fragment                     add to `totalEmissiveRadiance`, set `toonOcclusion` (0 hidden .. 1 open)
 *   lights_fragment_end                      `toonLight` holds the light received so far
 *   opaque_fragment                          `outgoingLight` is final
 *   dithering_fragment                       `gl_FragColor.a` is the share of ink, see ink.ts
 */
import * as THREE from 'three';

/** Shared helpers: also usable by plain ShaderMaterials. */
export const toonGlsl = /* glsl */ `
// 0 below zero, 1 above, with an edge about one pixel wide.
float toonStep( float x ) {
	float w = clamp( fwidth( x ), 1e-4, 0.25 );
	return smoothstep( - w, w, x );
}
// Light that fades with distance lands in flat rings.
float toonRings( float e ) {
	return 0.1 * toonStep( e - 0.06 ) + 0.17 * toonStep( e - 0.2 ) + 0.24 * toonStep( e - 0.5 ) + 0.26 * toonStep( e - 1.1 );
}
`;

const PARS = /* glsl */ `
${toonGlsl}
float toonOcclusion = 1.0;

// Polished metal mirrors a bright sky over a dark ground. Returns a multiplier for its colour.
float toonMetal( vec3 n ) {
	vec3 r = reflect( - normalize( vViewPosition ), n );
	float up = dot( r, viewMatrix[ 1 ].xyz );
	return 0.6 + 0.4 * toonStep( up + 0.12 ) + 0.55 * toonStep( up - 0.62 ) * toonStep( 0.86 - up );
}

#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
// Four fixed taps give a smooth ramp, which is then cut into one clean edge. Needs PCFShadowMap.
float toonShadow() {
	DirectionalLightShadow s = directionalLightShadows[ 0 ];
	vec3 c = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
	vec2 rim = abs( c.xy * 2.0 - 1.0 );
	float reach = max( rim.x, rim.y );
	if ( reach >= 1.0 || c.z > 1.0 ) return 1.0;
	c.z += s.shadowBias;
	vec2 o = 1.0 / s.shadowMapSize;
	float open = 0.25 * (
		texture( directionalShadowMap[ 0 ], vec3( c.xy + vec2( 0.9, 0.35 ) * o, c.z ) ) + texture( directionalShadowMap[ 0 ], vec3( c.xy + vec2( - 0.35, 0.9 ) * o, c.z ) ) +
		texture( directionalShadowMap[ 0 ], vec3( c.xy - vec2( 0.9, 0.35 ) * o, c.z ) ) + texture( directionalShadowMap[ 0 ], vec3( c.xy - vec2( - 0.35, 0.9 ) * o, c.z ) ) );
	// Dissolves towards the border of the shadow map instead of ending in a line.
	return mix( 1.0, smoothstep( 0.3, 0.7, open ), s.shadowIntensity * ( 1.0 - smoothstep( 0.82, 0.99, reach ) ) );
}
#endif

vec3 toonLighting( vec3 n ) {
	vec3 light = ambientLightColor;
	#if NUM_HEMI_LIGHTS > 0
		light += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, 0.5 * dot( n, hemisphereLights[ 0 ].direction ) + 0.5 );
	#endif
	#if NUM_DIR_LIGHTS > 0
	{
		float lit = toonStep( dot( n, directionalLights[ 0 ].direction ) - 0.05 );
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
			if ( receiveShadow && lit > 0.0 ) lit *= toonShadow();
		#endif
		light += directionalLights[ 0 ].color * lit * 0.72;
	}
	#endif
	light *= RECIPROCAL_PI * mix( 0.7, 1.0, toonStep( toonOcclusion - 0.42 ) );
	#if NUM_POINT_LIGHTS > 0
		for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
			vec3 d = pointLights[ i ].position + vViewPosition;
			float far = length( d ), power = max( pointLights[ i ].color.r, 1e-3 );
			float e = power * getDistanceAttenuation( far, pointLights[ i ].distance, pointLights[ i ].decay ) * RECIPROCAL_PI;
			light += pointLights[ i ].color / power * toonRings( e * smoothstep( - 0.1, 0.3, dot( n, d ) / far ) );
		}
	#endif
	#if NUM_SPOT_LIGHTS > 0
		for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
			vec3 d = spotLights[ i ].position + vViewPosition;
			float far = length( d ), power = max( spotLights[ i ].color.r, 1e-3 );
			float cone = getSpotAttenuation( spotLights[ i ].coneCos, spotLights[ i ].penumbraCos, dot( d / far, spotLights[ i ].direction ) );
			float e = power * cone * getDistanceAttenuation( far, spotLights[ i ].distance, spotLights[ i ].decay ) * RECIPROCAL_PI;
			light += spotLights[ i ].color / power * toonRings( e * smoothstep( - 0.1, 0.3, dot( n, d ) / far ) );
		}
	#endif
	return light;
}
`;

const fragmentShader = /* glsl */ `
#define STANDARD
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphatest_pars_fragment>
#include <emissivemap_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <shadowmap_pars_fragment>
${PARS}
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	vec3 totalEmissiveRadiance = emissive;
	#include <map_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <normal_fragment_begin>
	#include <emissivemap_fragment>
	vec3 toonLight = toonLighting( normal );
	#include <lights_fragment_end>
	// One broken pixel would be smeared over the whole screen by the bloom: keep the range sane.
	vec3 outgoingLight = clamp( diffuseColor.rgb * toonLight + totalEmissiveRadiance, 0.0, 48.0 );
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}
`;

THREE.ShaderLib.standard.fragmentShader = fragmentShader;
THREE.ShaderLib.physical.fragmentShader = fragmentShader;
