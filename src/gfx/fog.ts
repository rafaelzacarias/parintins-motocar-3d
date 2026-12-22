/**
 * Exponential height fog with sun in-scattering for every material that honours `scene.fog`.
 * Import this module before any material compiles; it replaces the four fog shader chunks.
 *
 * `scene.fog` (FogExp2) carries the horizon colour and the ground density. The directional part lives in
 * `fogParams`: a typed array is passed by reference when three clones uniforms, so every built-in material reads
 * the same numbers and one write per frame (done by Atmosphere) updates them all. While the array is zero the
 * result is plain exponential fog in the scene colour.
 *
 * Custom shaders, two options:
 *  - ShaderMaterial with `fog: true`, uniforms merged with `THREE.UniformsLib.fog`, and the usual four
 *    `#include <fog_*>` lines. `mvPosition` (view space) must exist in the vertex shader.
 *  - paste `fogGlsl` in a fragment shader and call `fogHaze(dir)` / `fogAmount(ray)` directly.
 */
import * as THREE from 'three';

/**
 * vec4[3]:
 *  0  xyz direction towards the sun or moon, w height falloff in 1/m
 *  1  rgb horizon colour on the sun side,    w strength of the sun side, 0..1
 *  2  rgb glow around the sun (HDR),         w tightness of the glow
 */
export const fogParams = new Float32Array(12);

export const fogGlsl = /* glsl */ `
uniform vec3 fogColor;
uniform float fogDensity;
uniform vec4 fogSun[ 3 ];

// 0 opposite the sun, 1 below it.
float fogSunSide( vec3 dir ) {
	float side = dot( dir.xz, fogSun[ 0 ].xz ) / max( length( dir.xz ) * length( fogSun[ 0 ].xz ), 1e-4 );
	side = 0.5 + 0.5 * side;
	return side * side * side * fogSun[ 1 ].w;
}

vec3 fogGlow( vec3 dir ) {
	float mu = max( dot( dir, fogSun[ 0 ].xyz ), 1e-3 );
	float m2 = mu * mu;
	return fogSun[ 2 ].rgb * ( 0.2 * m2 * m2 + 0.8 * pow( mu, fogSun[ 2 ].w ) );
}

// Light scattered towards the eye by an infinitely long horizontal ray: the sky at the horizon.
vec3 fogHazeFrom( vec3 base, vec3 dir ) {
	return mix( base, fogSun[ 1 ].rgb, fogSunSide( dir ) ) + fogGlow( dir );
}

vec3 fogHaze( vec3 dir ) {
	return fogHazeFrom( fogColor, dir );
}

// Opacity of the fog between the camera and camera + ray (world axes, metres).
float fogAmount( vec3 ray ) {
	float dist = length( ray );
	float k = clamp( fogSun[ 0 ].w * ray.y, - 16.0, 16.0 );
	float slope = abs( k ) > 1e-3 ? ( 1.0 - exp( - k ) ) / k : 1.0 - 0.5 * k;
	float depth = dist * dist / ( dist + 60.0 );
	return 1.0 - exp( - fogDensity * depth * slope * exp( - fogSun[ 0 ].w * max( cameraPosition.y, 0.0 ) ) );
}
`;

const chunks = {
  fog_pars_vertex: /* glsl */ `
#ifdef USE_FOG
	varying vec3 vFogRay;
#endif
`,
  // Rigid view matrix: multiplying from the left applies its inverse rotation, giving a camera-to-vertex ray in world axes.
  fog_vertex: /* glsl */ `
#ifdef USE_FOG
	vFogRay = mvPosition.xyz * mat3( viewMatrix );
#endif
`,
  fog_pars_fragment: /* glsl */ `
#ifdef USE_FOG
	varying vec3 vFogRay;
	uniform float fogNear;
	uniform float fogFar;
	${fogGlsl}
#endif
`,
  fog_fragment: /* glsl */ `
#ifdef USE_FOG
	{
		#ifdef FOG_EXP2
			float fogFactor = fogAmount( vFogRay );
		#else
			float fogFactor = smoothstep( fogNear, fogFar, length( vFogRay ) );
		#endif
		vec3 fogDir = normalize( vFogRay );
		// Straight to the screen, three has already tone mapped and encoded both the pixel and fogColor.
		if ( linearToOutputTexel( vec4( 0.5 ) ).r > 0.6 ) {
			vec3 fogLight = fogHazeFrom( sRGBTransferEOTF( vec4( fogColor, 1.0 ) ).rgb, fogDir );
			#ifdef TONE_MAPPING
				fogLight = toneMapping( fogLight );
			#endif
			gl_FragColor.rgb = mix( gl_FragColor.rgb, linearToOutputTexel( vec4( fogLight, 1.0 ) ).rgb, fogFactor );
		} else {
			gl_FragColor.rgb = mix( gl_FragColor.rgb, fogHaze( fogDir ), fogFactor );
		}
	}
#endif
`,
};
Object.assign(THREE.ShaderChunk, chunks);

const uniform = { value: fogParams };
Object.assign(THREE.UniformsLib.fog, { fogSun: uniform });
for (const shader of Object.values(THREE.ShaderLib)) {
  if (shader.uniforms.fogColor) shader.uniforms.fogSun = uniform;
}

// Shadows dissolve towards the border of the shadow map instead of ending in a hard line.
// (Three tabs: the planar shadow functions only, not the cube lookups of point lights.)
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /^\t\t\treturn mix\( 1\.0, shadow, shadowIntensity \);/gm,
  `vec2 shadowEdge = abs( shadowCoord.xy * 2.0 - 1.0 );
			return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.82, 0.99, max( shadowEdge.x, shadowEdge.y ) ) ) );`,
);
